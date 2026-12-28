import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Check,
  CloudRain,
  Compass,
  Coins,
  FastForward,
  Gauge,
  MapPin,
  Mountain,
  Play,
  Pause,
  Sprout,
  Thermometer,
  X,
} from 'lucide-react';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  CROP_AGRONOMY_PROFILES,
  EnvironmentalHazardId,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { CareerState, careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  open: boolean;
  onClose: () => void;
  career: CareerState;
  activeFieldType: CropFieldId;
  autoCycleSeasons: boolean;
  onToggleAutoCycleSeasons: () => void;
  onSelectFieldCrop: (fieldId: CropFieldId) => void;
  onOpenFullMatrix?: () => void;
  onLogEvent?: (msg: string) => void;
}

const SEASON_ORDER: AgriSeasonId[] = ['spring', 'summer', 'monsoon', 'winter'];
const REGION_ORDER: AgriRegionId[] = ['temperate', 'himalayan', 'tropical', 'arid'];

export const FarmWorldBiomeSelector: React.FC<Props> = ({
  open,
  onClose,
  career,
  activeFieldType,
  autoCycleSeasons,
  onToggleAutoCycleSeasons,
  onSelectFieldCrop,
  onOpenFullMatrix,
  onLogEvent,
}) => {
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const activeEnv = useMemo(
    () =>
      computeEffectiveEnvironment(
        career.activeRegion,
        career.activeSeason,
        career.activeHazard
      ),
    [career.activeRegion, career.activeSeason, career.activeHazard]
  );

  const activeCropEval = useMemo(
    () => evaluateCropSuitability(activeFieldType, activeEnv),
    [activeFieldType, activeEnv]
  );

  const bestFieldCropForBiome = useMemo(() => {
    const fieldCrops = Object.values(CROP_AGRONOMY_PROFILES)
      .filter((c) => c.isFieldCrop)
      .map((c) => evaluateCropSuitability(c.cropId, activeEnv))
      .sort((a, b) => b.scorePct - a.scorePct);
    return fieldCrops[0] ?? activeCropEval;
  }, [activeEnv, activeCropEval]);

  if (!open) return null;

  const handleEstablishOrSwitch = async (regionId: AgriRegionId) => {
    const reg = AGRICULTURAL_REGIONS[regionId];
    const result = await careerEconomyStore.establishRegionFarm(regionId);
    if (!result.ok) {
      setFeedback({ kind: 'err', text: result.reason ?? 'Unable to establish regional farm.' });
      return;
    }
    if (result.alreadyEstablished) {
      setFeedback({ kind: 'ok', text: `Relocated Farm World operations to ${reg.name}.` });
      onLogEvent?.(
        `[Biome] Relocated active farm site to ${reg.name} (${reg.elevationM}m · pH ${reg.soilPh.toFixed(1)}).`
      );
    } else {
      setFeedback({
        kind: 'ok',
        text: `Established new farm in ${reg.name} (-${result.costFc} FC). Terrain and sensors updated.`,
      });
      onLogEvent?.(
        `[Biome] Established farm in ${reg.name} for ${result.costFc} FC (${reg.elevationM}m · pH ${reg.soilPh.toFixed(1)}).`
      );
    }
  };

  const handleAdvanceSeason = () => {
    const idx = SEASON_ORDER.indexOf(career.activeSeason);
    const nextSeason = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
    careerEconomyStore.setEnvironment({ season: nextSeason });
    setFeedback({
      kind: 'ok',
      text: `Season advanced to ${nextSeason.charAt(0).toUpperCase() + nextSeason.slice(1)}.`,
    });
    onLogEvent?.(`[Climate] Season shifted to ${nextSeason} in ${activeEnv.region.name}.`);
  };

  return (
    <section
      aria-label="Regional Agricultural Biome Selector"
      className="pointer-events-auto absolute top-16 left-4 right-4 lg:left-4 lg:right-auto z-30 w-auto lg:w-[min(860px,calc(100vw-2rem))] max-h-[calc(100%-88px)] overflow-y-auto rounded-xl border border-white/15 bg-[#0d1714]/95 backdrop-blur-md text-white shadow-2xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
            <h3 className="text-sm font-semibold text-white">
              Regional Agricultural Biome Selector
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Establish farms across 4 climate regions · {career.establishedRegions.length}/4 regions established ·{' '}
            <span className="font-mono tabular-nums text-amber-300">{career.coins} FC available</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenFullMatrix && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullMatrix();
              }}
              className="px-2.5 py-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] font-medium text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              Full Crop Matrix
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Regional Biome Selector"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {feedback && (
          <div
            role="status"
            className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              feedback.kind === 'err'
                ? 'border-rose-400/50 bg-rose-500/15 text-rose-100'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="text-white/70 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Dynamic Season & Weather Controls */}
        <div className="rounded-lg border border-white/10 bg-white/5 p-3 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-[11px] text-slate-300">
              <span className="block mb-1 font-medium text-slate-200">Season</span>
              <select
                aria-label="Farm World Season"
                value={career.activeSeason}
                onChange={(e) =>
                  careerEconomyStore.setEnvironment({ season: e.target.value as AgriSeasonId })
                }
                className="rounded-md border border-white/15 bg-[#162420] px-2.5 py-1.5 text-xs text-white cursor-pointer"
              >
                <option value="spring">Spring (Baseline)</option>
                <option value="summer">Summer (+7°C, Solar +)</option>
                <option value="monsoon">Monsoon (2.35× Rain)</option>
                <option value="winter">Winter (-10°C, Cold Sag)</option>
              </select>
            </label>

            <label className="text-[11px] text-slate-300">
              <span className="block mb-1 font-medium text-slate-200">Dynamic Weather Event</span>
              <select
                aria-label="Farm World Environmental Hazard"
                value={career.activeHazard}
                onChange={(e) =>
                  careerEconomyStore.setEnvironment({
                    hazard: e.target.value as EnvironmentalHazardId,
                  })
                }
                className="rounded-md border border-white/15 bg-[#162420] px-2.5 py-1.5 text-xs text-white cursor-pointer"
              >
                <option value="normal">Normal Seasonal Cycle</option>
                <option value="drought">Drought Stress (0 mm/h rain)</option>
                <option value="flood">Flood Saturation (&gt;28 mm/h)</option>
                <option value="heatwave">Heatwave (+10°C Thermal)</option>
                <option value="frost">Frost Snap (-12°C Battery Sag)</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAdvanceSeason}
              className="px-2.5 py-1.5 rounded-md border border-white/15 bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5 text-amber-300" />
              <span>Next Season</span>
            </button>
            <button
              type="button"
              onClick={onToggleAutoCycleSeasons}
              aria-pressed={autoCycleSeasons}
              className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                autoCycleSeasons
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-white/8 hover:bg-white/15 text-slate-200'
              }`}
            >
              {autoCycleSeasons ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{autoCycleSeasons ? 'Auto-Cycle On' : 'Auto-Cycle'}</span>
            </button>
          </div>
        </div>

        {/* 4 Regional Biome Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {REGION_ORDER.map((regionId) => {
            const reg = AGRICULTURAL_REGIONS[regionId];
            const simEnv = computeEffectiveEnvironment(
              regionId,
              career.activeSeason,
              career.activeHazard
            );
            const isActive = career.activeRegion === regionId;
            const isEstablished = career.establishedRegions.includes(regionId);
            const canAfford = career.coins >= reg.establishCostFc;
            const suit = evaluateCropSuitability(activeFieldType, simEnv);

            return (
              <div
                key={regionId}
                className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  isActive
                    ? 'border-emerald-400/80 bg-emerald-950/45'
                    : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.07]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <h4 className="text-xs font-semibold text-white">{reg.name}</h4>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300">
                        {reg.climateTag} · {reg.soilType} ·{' '}
                        <span className={isEstablished ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                          {isActive ? 'Active Farm Site' : isEstablished ? 'Established' : 'Unclaimed Frontier'}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {reg.elevationM}m · {reg.slopeDeg}°
                    </span>
                  </div>

                  {/* Dynamic Environmental Parameters Strip */}
                  <div className="grid grid-cols-4 gap-1.5 text-[10.5px] font-mono tabular-nums border-y border-white/10 py-2">
                    <div>
                      <div className="text-[9.5px] text-slate-400">Temp</div>
                      <div className="text-white font-semibold">{simEnv.temperatureC}°C</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-slate-400">Rain</div>
                      <div className="text-sky-200 font-semibold">{simEnv.rainfallMmHr}mm/h</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-slate-400">Soil pH</div>
                      <div className="text-emerald-200 font-semibold">{simEnv.soilPh.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-slate-400">Grip / Bat</div>
                      <div className="text-amber-200 font-semibold">
                        {Math.round(simEnv.tractionMultiplier * 100)}%/{Math.round(simEnv.batteryEfficiencyFactor * 100)}%
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-snug">
                    {reg.engineeringSummary}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-mono tabular-nums text-slate-300">
                    Plot Fit ({CROP_AGRONOMY_PROFILES[activeFieldType]?.label ?? activeFieldType}):{' '}
                    <span className="text-white font-semibold">
                      {suit.scorePct}% ({suit.yieldMultiplier.toFixed(2)}×)
                    </span>
                  </span>

                  {isActive ? (
                    <span className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>Active Farm</span>
                    </span>
                  ) : isEstablished ? (
                    <button
                      type="button"
                      onClick={() => handleEstablishOrSwitch(regionId)}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      Deploy to Farm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEstablishOrSwitch(regionId)}
                      disabled={!canAfford}
                      className={`px-3 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-400 border border-white/10 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Establish Farm ({reg.establishCostFc} FC)</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Telemetry & Active Crop Recommendation */}
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tabular-nums text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5 text-amber-300" />
              {activeEnv.temperatureC}°C ({activeEnv.humidityPct}% RH)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CloudRain className="w-3.5 h-3.5 text-sky-300" />
              {activeEnv.rainfallMmHr} mm/hr · Moist {activeEnv.soilMoisturePct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mountain className="w-3.5 h-3.5 text-slate-300" />
              {activeEnv.elevationM}m · {activeEnv.slopeDeg}°
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-300" />
              Bat {Math.round(activeEnv.batteryEfficiencyFactor * 100)}% (-{activeEnv.batteryVoltageSagV.toFixed(2)}V)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-cyan-300" />
              Grip {Math.round(activeEnv.tractionMultiplier * 100)}% · Torque {activeEnv.torqueDemandMultiplier.toFixed(2)}×
            </span>
          </div>

          {bestFieldCropForBiome.cropId !== activeFieldType && (
            <button
              type="button"
              onClick={() => {
                onSelectFieldCrop(bestFieldCropForBiome.cropId as CropFieldId);
                setFeedback({
                  kind: 'ok',
                  text: `Planted ${bestFieldCropForBiome.label} (${bestFieldCropForBiome.scorePct}% fit) in ${activeEnv.region.name}.`,
                });
              }}
              className="px-2.5 py-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sprout className="w-3.5 h-3.5" />
              <span>
                Plant Optimal: {bestFieldCropForBiome.label} ({bestFieldCropForBiome.scorePct}%)
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
