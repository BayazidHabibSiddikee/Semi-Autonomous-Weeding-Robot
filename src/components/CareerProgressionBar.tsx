import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Coins,
  Compass,
  LogIn,
  LogOut,
  Target,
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
  getFarmStageCareerPrerequisite,
  getNextCareerLevel,
  getNextFarmStageSpec,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { careerEconomyStore } from '../services/careerEconomyService';
import { SNAP_GRID_PART_LIST } from '../game/snapGridBuilderEngine';
import { auditCareerProgramGraph } from '../game/botLogicGraphEngine';
import { PWAInstallButton } from './PWAInstallPrompt';
import { CloudCareerMigrationPanel } from './CloudCareerMigrationPanel';
import { CareerKnowledgeCheck } from './CareerKnowledgeCheck';

const MarketAndCareerModal = lazy(() => import('./MarketAndCareerModal').then((module) => ({ default: module.MarketAndCareerModal })));

interface Props {
  compact?: boolean;
  onLogEvent?: (msg: string) => void;
  onOpenWorkshops?: () => void;
  onOpenTask?: (destination: 'field' | 'studio') => void;
  onSelectFieldCrop?: (fieldId: CropFieldId) => void;
}

export const CareerProgressionBar: React.FC<Props> = ({ compact, onLogEvent, onSelectFieldCrop, onOpenWorkshops, onOpenTask }) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [levelMessage,setLevelMessage] = useState('');
  const [levelBusy,setLevelBusy] = useState(false);
  const [modalTab, setModalTab] = useState<'stages' | 'biomes' | 'market' | 'ledger'>('stages');

  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  useEffect(() => {
    const onOpenBiomes = () => {
      setModalTab('biomes');
      setModalOpen(true);
    };
    const onOpenMarket = () => {
      setModalTab('market');
      setModalOpen(true);
    };
    const onOpenCareer=()=>{setShowAdvanced(false);setLevelMessage('');setModalTab('stages');setModalOpen(true);};
    window.addEventListener('agrifarma-open-career-modal',onOpenCareer);
    window.addEventListener('agrifarma-open-biomes-modal', onOpenBiomes);
    window.addEventListener('agrifarma-open-market-modal', onOpenMarket);
    return () => {
      window.removeEventListener('agrifarma-open-career-modal',onOpenCareer);
      window.removeEventListener('agrifarma-open-biomes-modal', onOpenBiomes);
      window.removeEventListener('agrifarma-open-market-modal', onOpenMarket);
    };
  }, []);

  const { career, syncStatus } = snap;
  const stageSpec = getFarmStageSpec(career.farmStage);
  const nextStage = getNextFarmStageSpec(career.farmStage);
  const nextCareerLevel = getNextCareerLevel(career.careerLevel);
  const starterPartCount = SNAP_GRID_PART_LIST.filter((part) => part.starterUnlocked).length;
  const boughtPartCount = Math.max(0, career.unlockedParts.length - starterPartCount);
  const programAudit = auditCareerProgramGraph(snap.activeDesign?.graph);
  const objectiveChecks = nextCareerLevel ? [
    { label: `Unlock Farm Stage ${nextCareerLevel.requiredFarmStage}`, progress: `Stage ${career.farmStage}/${nextCareerLevel.requiredFarmStage}`, done: career.farmStage >= nextCareerLevel.requiredFarmStage },
    ...(nextCareerLevel.weeds > 0 ? [{ label: `Clear ${nextCareerLevel.weeds} weeds`, progress: `${career.weedsCleared}/${nextCareerLevel.weeds}`, done: career.weedsCleared >= nextCareerLevel.weeds }] : []),
    ...(nextCareerLevel.harvests > 0 ? [{ label: `Harvest ${nextCareerLevel.harvests} crop crates`, progress: `${career.cropsHarvested}/${nextCareerLevel.harvests}`, done: career.cropsHarvested >= nextCareerLevel.harvests }] : []),
    ...(nextCareerLevel.cropSalesFc > 0 ? [{ label: `Sell ${nextCareerLevel.cropSalesFc} FC of crops`, progress: `${career.totalCropSalesFc}/${nextCareerLevel.cropSalesFc} FC`, done: career.totalCropSalesFc >= nextCareerLevel.cropSalesFc }] : []),
    ...(nextCareerLevel.cashReserveFc > 0 ? [{ label: `Keep ${nextCareerLevel.cashReserveFc} FC in reserve`, progress: `${career.coins}/${nextCareerLevel.cashReserveFc} FC`, done: career.coins >= nextCareerLevel.cashReserveFc }] : []),
    ...(nextCareerLevel.lifetimeEarningsFc > 0 ? [{ label: `Earn ${nextCareerLevel.lifetimeEarningsFc} FC over your career`, progress: `${career.totalCoinsEarned}/${nextCareerLevel.lifetimeEarningsFc} FC`, done: career.totalCoinsEarned >= nextCareerLevel.lifetimeEarningsFc }] : []),
    ...(nextCareerLevel.extraParts > 0 ? [{ label: `Buy ${nextCareerLevel.extraParts} new engineering parts`, progress: `${boughtPartCount}/${nextCareerLevel.extraParts}`, done: boughtPartCount >= nextCareerLevel.extraParts }] : []),
    ...(nextCareerLevel.requiredPartId ? [{ label: `Buy ${nextCareerLevel.requiredPartId.replaceAll('_', ' ')}`, progress: career.unlockedParts.includes(nextCareerLevel.requiredPartId as (typeof career.unlockedParts)[number]) ? 'Complete' : 'Not yet', done: career.unlockedParts.includes(nextCareerLevel.requiredPartId as (typeof career.unlockedParts)[number]) }] : []),
    ...(nextCareerLevel.programWires > 0 ? [{ label: `Program a sensor-to-actuator connection`, progress: `${programAudit.validWireCount}/${nextCareerLevel.programWires} valid wires`, done: programAudit.validWireCount >= nextCareerLevel.programWires && programAudit.hasSensorToActuatorPath }] : []),
    { label: 'Complete the knowledge check', progress: career.passedCareerChecks.includes(nextCareerLevel.level) ? 'Complete' : 'Not yet', done: career.passedCareerChecks.includes(nextCareerLevel.level) },
  ] : [];
  const currentObjective = objectiveChecks.find((objective) => !objective.done);
  const env = computeEffectiveEnvironment(
    career.activeRegion,
    career.activeSeason,
    career.activeHazard
  );

  return (
    <>
      <CloudCareerMigrationPanel key={syncStatus.user?.uid ?? 'local'} pending={snap.pendingCloudMigration} archives={snap.careerArchives} issue={snap.cloudCareerIssue} syncing={syncStatus.syncing} />
      {!compact && <>
      <div className="bg-[#EEF3EC] border-b border-[#174D36]/12 px-3 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Stage + Farm Coins + Market */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setModalTab('stages');
              setModalOpen(true);
            }}
            title="Open sequential ten-level career objectives"
            className="px-2.5 py-1 rounded-md border border-sky-300/70 bg-sky-50 hover:bg-sky-100 text-sky-950 font-mono tabular-nums font-semibold cursor-pointer whitespace-nowrap"
          >
            Career {career.careerLevel}/10
          </button>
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

          {onOpenWorkshops && <button type="button" onClick={onOpenWorkshops}
            className="rounded-md border border-[#174D36]/20 bg-white px-2.5 py-1 font-medium text-[#174D36] hover:bg-[#F7FAF7]">
            Career workshops
          </button>}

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
            onChange={async (e) => {
              const r = e.target.value as AgriRegionId;
              const res = await careerEconomyStore.establishRegionFarm(r);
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

      </>}
      <button
        type="button"
        onClick={() => { setShowAdvanced(false); setLevelMessage(''); setModalTab('stages'); setModalOpen(true); }}
        title={nextCareerLevel ? `${currentObjective ? `${currentObjective.label} · ${currentObjective.progress}` : `All objectives complete for Level ${nextCareerLevel.level}; open the career panel to advance.`}` : 'All ten career levels completed.'}
        aria-label={nextCareerLevel ? `Current career objective: ${currentObjective?.label ?? `advance to Level ${nextCareerLevel.level}`}. ${currentObjective?.progress ?? 'All objectives complete'}. Open career objectives.` : 'All ten career levels completed. Open career objectives.'}
        className="flex min-h-10 w-full items-center gap-2 border-b border-[#174D36]/10 bg-white px-3 py-2 text-left text-xs text-[#25392D] hover:bg-[#F7FAF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#174D36] sm:px-6"
      >
        <Target className="h-4 w-4 shrink-0 text-[#174D36]" />
        <span className="shrink-0 font-semibold">{nextCareerLevel ? `Level ${nextCareerLevel.level} goal` : 'Career complete'}</span>
        <span className="min-w-0 flex-1 truncate">{nextCareerLevel ? currentObjective?.label ?? 'Objectives complete — advance to the next level' : 'You completed all ten career levels.'}</span>
        {currentObjective && <span className="hidden shrink-0 font-mono text-[11px] text-slate-500 sm:inline">{currentObjective.progress}</span>}
        <span className="hidden shrink-0 text-[11px] font-semibold text-[#174D36] md:inline">View goals</span>
      </button>

      {modalOpen && compact && modalTab==='stages' && !showAdvanced && <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Level goals">
       <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#f9f8ed] p-5 text-[#203b29] shadow-xl">
        <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-[#547345]">Your progress</p><h2 className="text-2xl font-black">{nextCareerLevel ? `Level ${nextCareerLevel.level}` : 'Career complete'}</h2></div>
         <button className="rounded-lg bg-white px-4 py-2 font-bold" onClick={()=>setModalOpen(false)} aria-label="Close level goals">✕</button></div>
        {nextCareerLevel ? <>
         <p className="my-3 text-sm">Complete each goal to unlock the next level.</p>
         <ul className="space-y-2">{objectiveChecks.filter(o=>o.label!=='Complete the knowledge check').map(o=><li key={o.label} className="flex items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm"><span>{o.done?'✓':'○'} {o.label}</span><span className="font-bold">{o.progress}</span></li>)}</ul>
         <div className="mt-3"><CareerKnowledgeCheck key={nextCareerLevel.level} level={nextCareerLevel.level} passed={career.passedCareerChecks.includes(nextCareerLevel.level)}/></div>
         <button disabled={levelBusy || objectiveChecks.some(o=>!o.done)} className="mt-3 w-full rounded-xl bg-[#28743b] p-3 font-bold text-white disabled:opacity-45" onClick={async()=>{setLevelBusy(true);try{const result=await careerEconomyStore.advanceCareerLevel();setLevelMessage(result.ok?`Level ${result.level} unlocked!`:result.reason ?? 'Complete the goals first.');}finally{setLevelBusy(false);}}}>Unlock level {nextCareerLevel.level}</button>
         <p role="status" className="mt-2 text-sm">{levelMessage}</p>
         {career.farmStage<nextCareerLevel.requiredFarmStage && nextStage && <section className="mt-4 rounded-xl border border-[#c8d7b0] bg-white p-3 text-sm">
          <h3 className="font-bold">Expand to farm stage {nextStage.stage}</h3>
          <p className="mt-1">Land costs {nextStage.unlockCostFc} coins{nextStage.completionBonusFc>0 ? ` and awards a ${nextStage.completionBonusFc}-coin grant` : ''}. It unlocks more plots.</p>
          <p className="mt-1">Requirements: level {getFarmStageCareerPrerequisite(nextStage.stage)}, {nextStage.requiredWeeds} weeds, {nextStage.requiredHarvests} harvests{nextStage.requiredIntruders>0 ? `, ${nextStage.requiredIntruders} intruders` : ''}.</p>
          <button disabled={levelBusy} className="mt-2 rounded-lg bg-[#f4cf71] px-4 py-2 font-bold disabled:opacity-45" onClick={async()=>{setLevelBusy(true);try{const result=await careerEconomyStore.unlockNextStage();setLevelMessage(result.ok?`Farm stage ${result.unlockedStage} unlocked!`:result.reason ?? 'Expansion unavailable.');}finally{setLevelBusy(false);}}}>Buy land · {nextStage.unlockCostFc} coins</button>
         </section>}
        </> : <p className="mt-4">You have completed all ten career levels.</p>}
       </div>
      </div>}
      {modalOpen && (!compact || modalTab!=='stages' || showAdvanced) && <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" role="status" aria-live="polite"><div className="rounded-xl bg-white px-5 py-4 text-sm font-medium text-[#174D36] shadow-xl">Loading farm career…</div></div>}>
        <MarketAndCareerModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          career={career}
          ledger={snap.ledger}
          initialTab={modalTab}
          onSelectFieldCrop={onSelectFieldCrop}
          onOpenTask={onOpenTask}
          onLogEvent={onLogEvent}
        />
      </Suspense>}
    </>
  );
};
