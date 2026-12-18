import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Check,
  CloudRain,
  Compass,
  Coins,
  Droplets,
  FastForward,
  FlaskConical,
  Gauge,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sprout,
  Thermometer,
  X,
} from 'lucide-react';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  BIOME_TUNING_PRESETS,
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

  const baselineEnv = useMemo(
    () => computeEffectiveEnvironment(career.activeRegion, career.activeSeason, career.activeHazard),
    [career.activeRegion, career.activeSeason, career.activeHazard]
  );

  const activeEnv = useMemo(
    () =>
      computeEffectiveEnvironment(
        career.activeRegion,
        career.activeSeason,
        career.activeHazard,
        career.biomeModifiers
      ),
    [career.activeRegion, career.activeSeason, career.activeHazard, career.biomeModifiers]
  );

  const baselineCropEval = useMemo(
    () => evaluateCropSuitability(activeFieldType, baselineEnv),
    [activeFieldType, baselineEnv]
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

  const mods = career.biomeModifiers;
  const hasModifiers =
    mods.tempOffsetC !== 0 ||
    mods.phOffset !== 0 ||
    mods.elevationOffsetM !== 0 ||
    mods.rainfallOffsetMmHr !== 0 ||
    mods.irrigationBoostPct !== 0;

  const tractionDeltaPct = Math.round((activeEnv.tractionMultiplier - baselineEnv.tractionMultiplier) * 100);
  const yieldDeltaPct = activeCropEval.scorePct - baselineCropEval.scorePct;
  const harvestFc = Math.max(12, Math.round(28 * activeCropEval.yieldMultiplier));

  const handleEstablishOrSwitch = (regionId: AgriRegionId) => {
    const reg = AGRICULTURAL_REGIONS[regionId];
    const result = careerEconomyStore.establishRegionFarm(regionId);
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

  const handleFieldAction = (
    action: 'irrigate_surge' | 'amend_lime' | 'amend_sulfur' | 'drainage_trench'
  ) => {
    const res = careerEconomyStore.applyBiomeFieldAction(action);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.reason ?? 'Insufficient Farm Coins.' });
      return;
    }
    setFeedback({
      kind: 'ok',
      text: `${res.summary} (-${res.costFc} FC). Live traction & crop yield updated.`,
    });
    onLogEvent?.(`[Agronomy] ${res.summary} (-${res.costFc} FC).`);
  };

  return (
    <section
      aria-label="Regional Agricultural Biome Selector"
      className="pointer-events-auto absolute top-16 left-4 right-4 lg:left-4 lg:right-auto z-30 w-auto lg:w-[min(920px,calc(100vw-2rem))] max-h-[calc(100%-88px)] overflow-y-auto rounded-xl border border-white/15 bg-[#0d1714]/96 backdrop-blur-md text-white shadow-2xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
            <h3 className="text-sm font-semibold text-white">
              Regional Agricultural Biome &amp; Agronomy Studio
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-300">
            {career.establishedRegions.length}/4 regions established · Water Reserve{' '}
            <span className="font-mono tabular-nums text-sky-300">{career.waterReserveL} L</span> ·{' '}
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
              {autoCycleSeasons ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoCycleSeasons ? 'Auto-Cycle On' : 'Auto-Cycle'}</span>
            </button>
          </div>
        </div>

        {/* Regional Parameter Presets, Field Amendments & Sliders */}
        <div className="rounded-lg border border-emerald-400/25 bg-emerald-950/25 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="text-xs font-semibold text-white">
                Biome Parameter Tuning, Irrigation &amp; Soil Amendments
              </span>
            </div>

            {hasModifiers && (
              <button
                type="button"
                onClick={() => {
                  careerEconomyStore.resetBiomeModifiers();
                  setFeedback({
                    kind: 'ok',
                    text: `Reset climate & soil offsets back to ${activeEnv.region.name} baseline.`,
                  });
                }}
                className="px-2 py-1 rounded border border-white/15 bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Baseline</span>
              </button>
            )}
          </div>

          {/* Preset Selector Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {BIOME_TUNING_PRESETS.map((preset) => {
              const isSelected =
                mods.tempOffsetC === preset.modifiers.tempOffsetC &&
                mods.phOffset === preset.modifiers.phOffset &&
                mods.elevationOffsetM === preset.modifiers.elevationOffsetM &&
                mods.rainfallOffsetMmHr === preset.modifiers.rainfallOffsetMmHr &&
                mods.irrigationBoostPct === preset.modifiers.irrigationBoostPct;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    careerEconomyStore.setBiomeModifiers(preset.modifiers);
                    setFeedback({ kind: 'ok', text: `Applied preset: ${preset.label}.` });
                  }}
                  title={preset.summary}
                  className={`text-left px-2.5 py-2 rounded-md border text-[11px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                      : 'border-white/12 bg-white/[0.04] hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <div className="truncate">{preset.label}</div>
                  <div className="text-[10px] text-slate-400 font-normal truncate mt-0.5">
                    {preset.summary}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Agronomic Field Actions (Cost FC / Water Reserve) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handleFieldAction('irrigate_surge')}
              className="px-2.5 py-1.5 rounded-md border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Droplets className="w-3.5 h-3.5 text-sky-300" />
              <span>Drip Irrigation (+14% Moist · {career.waterReserveL >= 40 ? '10 FC + 40L' : '18 FC'})</span>
            </button>
            <button
              type="button"
              onClick={() => handleFieldAction('amend_lime')}
              className="px-2.5 py-1.5 rounded-md border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5 text-emerald-300" />
              <span>Apply Lime (+0.5 pH · 20 FC)</span>
            </button>
            <button
              type="button"
              onClick={() => handleFieldAction('amend_sulfur')}
              className="px-2.5 py-1.5 rounded-md border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5 text-amber-300" />
              <span>Apply Sulfur (-0.5 pH · 20 FC)</span>
            </button>
            <button
              type="button"
              onClick={() => handleFieldAction('drainage_trench')}
              className="px-2.5 py-1.5 rounded-md border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CloudRain className="w-3.5 h-3.5 text-cyan-300" />
              <span>Drainage Trench (-16 mm/h · 24 FC)</span>
            </button>
          </div>

          {/* 4 Live Sliders: Temperature, Soil pH, Elevation, Rainfall */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <label className="rounded-md border border-white/10 bg-black/25 p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span className="text-slate-300 inline-flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-amber-300" />
                  Temperature
                </span>
                <span className="font-semibold text-white">
                  {activeEnv.temperatureC}°C ({mods.tempOffsetC >= 0 ? `+${mods.tempOffsetC}` : mods.tempOffsetC})
                </span>
              </div>
              <input
                aria-label="Adjust biome temperature offset"
                type="range"
                min={-14}
                max={14}
                step={1}
                value={mods.tempOffsetC}
                onChange={(e) => careerEconomyStore.setBiomeModifiers({ tempOffsetC: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="rounded-md border border-white/10 bg-black/25 p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span className="text-slate-300 inline-flex items-center gap-1">
                  <FlaskConical className="w-3 h-3 text-emerald-300" />
                  Soil pH
                </span>
                <span className="font-semibold text-emerald-200">
                  {activeEnv.soilPh.toFixed(1)} ({mods.phOffset >= 0 ? `+${mods.phOffset.toFixed(1)}` : mods.phOffset.toFixed(1)})
                </span>
              </div>
              <input
                aria-label="Adjust soil pH offset"
                type="range"
                min={-1.8}
                max={1.8}
                step={0.1}
                value={mods.phOffset}
                onChange={(e) => careerEconomyStore.setBiomeModifiers({ phOffset: Number(e.target.value) })}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </label>

            <label className="rounded-md border border-white/10 bg-black/25 p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span className="text-slate-300 inline-flex items-center gap-1">
                  <Mountain className="w-3 h-3 text-slate-300" />
                  Elevation
                </span>
                <span className="font-semibold text-white">
                  {activeEnv.elevationM} m ({mods.elevationOffsetM >= 0 ? `+${mods.elevationOffsetM}` : mods.elevationOffsetM})
                </span>
              </div>
              <input
                aria-label="Adjust biome elevation offset"
                type="range"
                min={-500}
                max={1200}
                step={50}
                value={mods.elevationOffsetM}
                onChange={(e) => careerEconomyStore.setBiomeModifiers({ elevationOffsetM: Number(e.target.value) })}
                className="w-full accent-slate-300 cursor-pointer"
              />
            </label>

            <label className="rounded-md border border-white/10 bg-black/25 p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span className="text-slate-300 inline-flex items-center gap-1">
                  <CloudRain className="w-3 h-3 text-sky-300" />
                  Rainfall
                </span>
                <span className="font-semibold text-sky-200">
                  {activeEnv.rainfallMmHr} mm/h ({mods.rainfallOffsetMmHr >= 0 ? `+${mods.rainfallOffsetMmHr}` : mods.rainfallOffsetMmHr})
                </span>
              </div>
              <input
                aria-label="Adjust biome rainfall offset"
                type="range"
                min={-35}
                max={30}
                step={1}
                value={mods.rainfallOffsetMmHr}
                onChange={(e) =>
                  careerEconomyStore.setBiomeModifiers({ rainfallOffsetMmHr: Number(e.target.value) })
                }
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Live Impact Readout: Rover Traction vs Crop Yield */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-[11px] font-mono tabular-nums">
            <div className="rounded-md border border-white/10 bg-black/30 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-300">Rover Traction Impact</span>
              <span className="font-semibold text-cyan-200">
                {Math.round(activeEnv.tractionMultiplier * 100)}%
                {tractionDeltaPct !== 0 && (
                  <span className={tractionDeltaPct > 0 ? ' text-emerald-300' : ' text-rose-300'}>
                    {' '}
                    ({tractionDeltaPct > 0 ? `+${tractionDeltaPct}` : tractionDeltaPct}%)
                  </span>
                )}
              </span>
            </div>
            <div className="rounded-md border border-white/10 bg-black/30 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-300">{activeCropEval.label} Yield Fit</span>
              <span className="font-semibold text-emerald-200">
                {activeCropEval.scorePct}% ({activeCropEval.yieldMultiplier.toFixed(2)}× · {harvestFc} FC)
                {yieldDeltaPct !== 0 && (
                  <span className={yieldDeltaPct > 0 ? ' text-emerald-300' : ' text-rose-300'}>
                    {' '}
                    ({yieldDeltaPct > 0 ? `+${yieldDeltaPct}` : yieldDeltaPct}%)
                  </span>
                )}
              </span>
            </div>
            <div className="rounded-md border border-white/10 bg-black/30 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-300">Limiting Factor</span>
              <span className="font-semibold text-amber-200">{activeCropEval.limitingFactor}</span>
            </div>
          </div>
        </div>

        {/* 4 Regional Biome Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {REGION_ORDER.map((regionId) => {
            const reg = AGRICULTURAL_REGIONS[regionId];
            const simEnv = computeEffectiveEnvironment(
              regionId,
              career.activeSeason,
              career.activeHazard,
              career.activeRegion === regionId ? career.biomeModifiers : undefined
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
                      {simEnv.elevationM}m · {reg.slopeDeg}°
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

                  <p className="text-[11px] text-slate-300 leading-snug">{reg.engineeringSummary}</p>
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
