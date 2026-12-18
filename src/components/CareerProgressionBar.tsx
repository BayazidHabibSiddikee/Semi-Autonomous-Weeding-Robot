import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Coins,
  Compass,
  LogIn,
  LogOut,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  EnvironmentalHazardId,
  computeEffectiveEnvironment,
  getFarmStageSpec,
  getNextFarmStageSpec,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { careerEconomyStore } from '../services/careerEconomyService';
import { MarketAndCareerModal } from './MarketAndCareerModal';
import { PWAInstallButton } from './PWAInstallPrompt';

interface Props {
  onLogEvent?: (msg: string) => void;
  onSelectFieldCrop?: (fieldId: CropFieldId) => void;
}

export const CareerProgressionBar: React.FC<Props> = ({ onLogEvent, onSelectFieldCrop }) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<'stages' | 'biomes' | 'market' | 'ledger'>('stages');

  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  useEffect(() => {
    const onOpenBiomes = () => {
      setModalTab('biomes');
      setModalOpen(true);
    };
    window.addEventListener('agrifarma-open-biomes-modal', onOpenBiomes);
    return () => window.removeEventListener('agrifarma-open-biomes-modal', onOpenBiomes);
  }, []);

  const { career, syncStatus } = snap;
  const stageSpec = getFarmStageSpec(career.farmStage);
  const nextStage = getNextFarmStageSpec(career.farmStage);
  const env = computeEffectiveEnvironment(
    career.activeRegion,
    career.activeSeason,
    career.activeHazard,
    career.biomeModifiers
  );

  return (
    <>
      <div className="bg-[#EEF3EC] border-b border-[#174D36]/12 px-3 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Stage + Farm Coins + Market */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setModalTab('stages');
              setModalOpen(true);
            }}
            title="View Farm Coins, Crop Market, Contracts, and Coin Ledger"
            className="px-2.5 py-1 rounded-md border border-amber-400/50 bg-amber-50 hover:bg-amber-100 text-amber-950 font-mono tabular-nums font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Coins className="w-3.5 h-3.5 text-amber-600" />
            <span>{career.coins} FC</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalTab('stages');
              setModalOpen(true);
            }}
            title="Open 5-Stage Farm Expansion & Contracts"
            className="px-2.5 py-1 rounded-md border border-[#174D36]/20 bg-white hover:bg-[#F7FAF7] text-[#174D36] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              Stage {career.farmStage}/5 · {stageSpec.maxPlots} Plot{stageSpec.maxPlots > 1 ? 's' : ''}
            </span>
            {nextStage && (
              <span className="hidden md:inline text-[11px] font-mono text-slate-500">
                (Next: {nextStage.unlockCostFc} FC)
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setModalTab('market');
              setModalOpen(true);
            }}
            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
            <span>Market &amp; Contracts</span>
          </button>
        </div>

        {/* Center: Regional Biome + Season + Environmental Hazard */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-[#174D36] hidden sm:inline" />
          <select
            aria-label="Agricultural Region"
            value={career.activeRegion}
            onChange={(e) => {
              const r = e.target.value as AgriRegionId;
              const res = careerEconomyStore.establishRegionFarm(r);
              if (!res.ok) {
                setModalTab('biomes');
                setModalOpen(true);
                onLogEvent?.(`[Biome] ${res.reason ?? 'Need coins to establish region.'}`);
                return;
              }
              onLogEvent?.(
                res.alreadyEstablished
                  ? `[Environment] Relocated farm telemetry to ${AGRICULTURAL_REGIONS[r].name}.`
                  : `[Biome] Established farm in ${AGRICULTURAL_REGIONS[r].name} (-${res.costFc} FC).`
              );
            }}
            className="bg-white border border-[#174D36]/20 rounded px-2 py-1 text-xs font-medium text-slate-800 cursor-pointer"
          >
            {Object.values(AGRICULTURAL_REGIONS).map((r) => {
              const est = career.establishedRegions.includes(r.id);
              return (
                <option key={r.id} value={r.id}>
                  {r.name} {est ? '· Established' : `(${r.establishCostFc} FC)`}
                </option>
              );
            })}
          </select>

          <select
            aria-label="Season"
            value={career.activeSeason}
            onChange={(e) =>
              careerEconomyStore.setEnvironment({ season: e.target.value as AgriSeasonId })
            }
            className="bg-white border border-[#174D36]/20 rounded px-2 py-1 text-xs font-medium text-slate-800 cursor-pointer"
          >
            <option value="spring">Spring</option>
            <option value="summer">Summer</option>
            <option value="monsoon">Monsoon</option>
            <option value="winter">Winter</option>
          </select>

          <select
            aria-label="Environmental Hazard"
            value={career.activeHazard}
            onChange={(e) =>
              careerEconomyStore.setEnvironment({
                hazard: e.target.value as EnvironmentalHazardId,
              })
            }
            className="bg-white border border-[#174D36]/20 rounded px-2 py-1 text-xs font-medium text-slate-800 cursor-pointer"
          >
            <option value="normal">Normal Weather</option>
            <option value="drought">Drought Stress</option>
            <option value="flood">Flood / Mud</option>
            <option value="heatwave">Heatwave</option>
            <option value="frost">Frost Cold</option>
          </select>

          <span className="hidden xl:inline font-mono tabular-nums text-[11px] text-slate-600 ml-1">
            {env.temperatureC}°C · {env.rainfallMmHr}mm/h · pH {env.soilPh.toFixed(1)} · {env.elevationM}m · Grip {Math.round(env.tractionMultiplier * 100)}%
          </span>

          <button
            type="button"
            onClick={() => {
              setModalTab('biomes');
              setModalOpen(true);
            }}
            title="Inspect temperature, rainfall, soil pH, elevation, battery sag, traction, and crop suitability matrix"
            className="px-2.5 py-1 rounded-md border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-[#174D36] font-semibold cursor-pointer whitespace-nowrap"
          >
            Biomes &amp; Crops
          </button>
        </div>

        {/* Right: PWA Install + Firebase Cloud Sync */}
        <div className="flex items-center gap-1.5">
          <PWAInstallButton />

          {syncStatus.user ? (
            <button
              type="button"
              onClick={() => void careerEconomyStore.signOutCloud()}
              title={syncStatus.lastSyncNote}
              className="px-2.5 py-1 rounded-md border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5 text-emerald-700" />
              <span className="hidden sm:inline max-w-[130px] truncate">
                {syncStatus.user.email ?? 'Synced'}
              </span>
              <LogOut className="w-3 h-3 text-slate-500" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void careerEconomyStore.signInWithGoogle()}
              title="Sign in with Google to sync Farm Coins, Stage unlocks, and Bot Blueprints to Firebase"
              className="px-2.5 py-1 rounded-md border border-[#174D36]/20 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {syncStatus.syncing ? (
                <Cloud className="w-3.5 h-3.5 text-sky-600" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-slate-500" />
              )}
              <LogIn className="w-3 h-3 text-emerald-700" />
              <span>Cloud Sync</span>
            </button>
          )}
        </div>
      </div>

      <MarketAndCareerModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        career={career}
        ledger={snap.ledger}
        initialTab={modalTab}
        onSelectFieldCrop={onSelectFieldCrop}
        onLogEvent={onLogEvent}
      />
    </>
  );
};
