import { observeHints, unlockedHints, unlockHint } from '../services/hintUnlocks';
import React, { useEffect, useRef, useState } from 'react';
import { CAREER_TASK_DESTINATIONS, type CareerTaskId, type CareerTaskDestination } from '../game/careerTaskNavigation';
import { getCareerCheck } from '../game/careerChecks';
import { careerChecksBn } from '../i18n/careerChecksBn';
import {
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Compass,
  FileSpreadsheet,
  Lock,
  ShoppingBag,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  CROP_MARKET_QUOTES,
  FARM_COUNTRY_ECONOMIES,
  FARM_CONTRACTS,
  FARM_CAREER_LEVELS,
  FARM_STAGE_SPECS,
  computeEffectiveEnvironment,
  estimateFarmMonthlyBill,
  evaluateCropSuitability,
  getNextFarmStageSpec,
  getFarmStageCareerPrerequisite,
  getNextCareerLevel,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { CareerState, CoinLedgerRecord, careerEconomyStore } from '../services/careerEconomyService';
import { SNAP_GRID_PART_LIST } from '../game/snapGridBuilderEngine';
import { auditCareerProgramGraph } from '../game/botLogicGraphEngine';
import { isRewardedHintAdConfigured } from '../services/rewardedHintAdService';
import { RegionalBiomesPanel } from './RegionalBiomesPanel';
import { soundEngine } from '../game/soundEngine';
import { CareerKnowledgeCheck } from './CareerKnowledgeCheck';
import { usePlayerLanguage } from '../i18n/PlayerLanguage';
import { careerLevelsBn, objectiveBn, modalBn, careerHintsBn } from '../i18n/careerBn';
import { cropNamesBn } from '../i18n/playerText';
import { cloudCropPrice } from '../../functions/cropPricing.mjs';
import { cratesToCoverBill } from '../../functions/farmBudget.mjs';

type CareerHintId = CareerTaskId;



function getCareerHint(id: CareerHintId, requiredPartName?: string): string {
  const hints: Record<CareerHintId, string> = {
    farmStage: 'Open Market & Contracts, finish the deed requirements, then choose Purchase Deed. The deed cost comes from Farm Coins.',
    weeds: 'Deploy a rover with a weeding tool on a field with weeds. Start an Auto or Assisted mission; Manual mode lets you steer and hold the tool control yourself.',
    harvests: 'Open the Crop planner, plant an unlocked crop and water it until it is ready. Select the matching field and complete its harvest. Cloud careers use Verified Field.',
    cropSalesFc: 'Harvest crates, then open Market & Contracts → Crop Sales & Supplies and sell the stored produce. Compare regional prices before choosing a crop.',
    cashReserveFc: 'Sell harvested crops or complete an available farm contract, then avoid purchases that would drop your balance below the reserve target.',
    lifetimeEarningsFc: 'Earn Farm Coins from crop sales, contracts, and career or deed rewards. Lifetime earnings are cumulative even after you spend coins.',
    extraParts: 'Open Robot Studio’s parts shop and buy new components with Farm Coins. Starter components do not count toward this milestone.',
    requiredPartId: `Open Robot Studio’s parts shop and buy ${requiredPartName ?? 'the required component'}. Check its stage unlock and price before purchasing.`,
    programWires: 'In Robot Studio, add a sensor and a compatible actuator, then connect the sensor signal through any needed logic node. The connection must use matching port types and reach an actuator.',
  };
  return hints[id];
}

interface Props {
  open: boolean;
  onClose: () => void;
  career: CareerState;
  ledger: CoinLedgerRecord[];
  initialTab?: 'stages' | 'biomes' | 'market' | 'ledger';
  onSelectFieldCrop?: (fieldId: CropFieldId) => void;
  onOpenTask?: (destination: 'field' | 'studio') => void;
  onLogEvent?: (msg: string) => void;
}

export const MarketAndCareerModal: React.FC<Props> = ({
  open,
  onClose,
  career,
  ledger,
  initialTab = 'stages',
  onSelectFieldCrop,
  onOpenTask,
  onLogEvent,
}) => {
  const {language}=usePlayerLanguage();
  const m=(key:string,english:string)=>language==='bn' ? modalBn[key] ?? english : english;
  const [tab, setTab] = useState<'stages' | 'biomes' | 'market' | 'ledger'>(initialTab);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [celebration, setCelebration] = useState<{ title: string; detail: string; learning?: string; next?: string } | null>(null);
  const [levelActionBusy, setLevelActionBusy] = useState(false);
  const [deedBusy, setDeedBusy] = useState(false);
  const deedSection = useRef<HTMLDivElement>(null);
  const openTask = (id: CareerTaskId) => {
    const destination: CareerTaskDestination = CAREER_TASK_DESTINATIONS[id];
    if (destination === 'deed') {
      deedSection.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      deedSection.current?.focus({ preventScroll: true });
    } else if (destination === 'market') {
      setTab('market');
    } else if (onOpenTask) {
      onClose();
      onOpenTask(destination);
    }
  };
  const taskNames: Record<CareerTaskDestination, string> = language === 'bn'
    ? { deed: 'জমি সম্প্রসারণ', field: 'মাঠ', market: 'বাজার', studio: 'রোবট স্টুডিও' }
    : { deed: 'Land expansion', field: 'Field', market: 'Market', studio: 'Robot Studio' };
  const [careerHintRewards, setCareerHintRewards] = useState<string[]>(() => unlockedHints('career'));
  useEffect(() => observeHints(() => setCareerHintRewards(unlockedHints('career'))), []);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintMessage, setHintMessage] = useState('');
  const [budgetCrop, setBudgetCrop] = useState<CropFieldId>('tomato');

  useEffect(() => {
    if (open) { setTab(initialTab); setCelebration(null); }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const env = computeEffectiveEnvironment(
    career.activeRegion,
    career.activeSeason,
    career.activeHazard
  );
  const nextStage = getNextFarmStageSpec(career.farmStage);
  const deedLevel = nextStage ? getFarmStageCareerPrerequisite(nextStage.stage) : 1;
  const deedReady = Boolean(nextStage && career.careerLevel >= deedLevel &&
    career.weedsCleared >= nextStage.requiredWeeds && career.cropsHarvested >= nextStage.requiredHarvests &&
    career.intrudersDeterred >= nextStage.requiredIntruders && career.coins >= nextStage.unlockCostFc);
  const nextLevel = getNextCareerLevel(career.careerLevel);
  const starterPartCount = SNAP_GRID_PART_LIST.filter((part) => part.starterUnlocked).length;
  const countryEconomy = FARM_COUNTRY_ECONOMIES[career.countryId];
  const monthlyBill = estimateFarmMonthlyBill(
    career.countryId,
    FARM_STAGE_SPECS[career.farmStage - 1].maxPlots,
    career.monthlySalesFc,
    career.unlockedParts.length,
    career.expenseArrearsFc
  );
  const cloudPricing=careerEconomyStore.getSnapshot().cloudFieldReady;
  const priceForCrop = (q: (typeof CROP_MARKET_QUOTES)[number]) => {
    if (cloudPricing) return cloudCropPrice(q.basePriceFc,q.demandMultiplier,career.countryId) ?? 0;
    const isNative=env.region.recommendedCrops.includes(q.cropId);
    const suit=evaluateCropSuitability(q.cropId,env);
    return Math.max(12,Math.round(q.basePriceFc*countryEconomy.marketPriceMultiplier*q.demandMultiplier*
      (isNative ? 1.15 : 1)*(.8+suit.yieldMultiplier*.25)));
  };
  const budgetQuote=CROP_MARKET_QUOTES.find(q=>q.cropId===budgetCrop) ?? CROP_MARKET_QUOTES[0];
  const budgetPrice=priceForCrop(budgetQuote);
  const budgetCrates=cratesToCoverBill(career.countryId,FARM_STAGE_SPECS[career.farmStage-1].maxPlots,
    career.monthlySalesFc,career.unlockedParts.length,career.expenseArrearsFc,career.coins,budgetPrice);
  const expansionCost=nextStage ? estimateFarmMonthlyBill(career.countryId,nextStage.maxPlots,0,career.unlockedParts.length).totalDueFc : null;
  const baseCost=estimateFarmMonthlyBill(career.countryId,FARM_STAGE_SPECS[career.farmStage-1].maxPlots,0,career.unlockedParts.length).totalDueFc;
  const cashRecoveryNeeded = career.coins < monthlyBill.totalDueFc || career.expenseArrearsFc > 0;
  const storedCropCount = Object.values(career.cropInventory).reduce((sum, count) => sum + count, 0);
  const activeDesign = careerEconomyStore.getSnapshot().activeDesign;
  const programAudit = auditCareerProgramGraph(activeDesign?.graph);
  const boughtPartCount = Math.max(0, career.unlockedParts.length - starterPartCount);
  const levelObjectives: Array<{ id: CareerHintId; label: string; done: boolean; progress?: string }> = nextLevel ? [
    { id: 'farmStage', label: `Unlock Farm Stage ${nextLevel.requiredFarmStage}`, done: career.farmStage >= nextLevel.requiredFarmStage },
    ...(nextLevel.weeds > 0 ? [{ id: 'weeds' as const, label: `Clear ${nextLevel.weeds} weeds`, done: career.weedsCleared >= nextLevel.weeds, progress: `${career.weedsCleared}/${nextLevel.weeds}` }] : []),
    ...(nextLevel.harvests > 0 ? [{ id: 'harvests' as const, label: `Harvest ${nextLevel.harvests} crates`, done: career.cropsHarvested >= nextLevel.harvests, progress: `${career.cropsHarvested}/${nextLevel.harvests}` }] : []),
    ...(nextLevel.cropSalesFc > 0 ? [{ id: 'cropSalesFc' as const, label: `Sell ${nextLevel.cropSalesFc} FC of crops`, done: career.totalCropSalesFc >= nextLevel.cropSalesFc, progress: `${career.totalCropSalesFc}/${nextLevel.cropSalesFc} FC` }] : []),
    ...(nextLevel.cashReserveFc > 0 ? [{ id: 'cashReserveFc' as const, label: `Keep ${nextLevel.cashReserveFc} FC in reserve`, done: career.coins >= nextLevel.cashReserveFc, progress: `${career.coins}/${nextLevel.cashReserveFc} FC` }] : []),
    ...(nextLevel.lifetimeEarningsFc > 0 ? [{ id: 'lifetimeEarningsFc' as const, label: `Earn ${nextLevel.lifetimeEarningsFc} FC over your career`, done: career.totalCoinsEarned >= nextLevel.lifetimeEarningsFc, progress: `${career.totalCoinsEarned}/${nextLevel.lifetimeEarningsFc} FC` }] : []),
    ...(nextLevel.extraParts > 0 ? [{ id: 'extraParts' as const, label: `Buy ${nextLevel.extraParts} new engineering parts`, done: boughtPartCount >= nextLevel.extraParts, progress: `${boughtPartCount}/${nextLevel.extraParts}` }] : []),
    ...(nextLevel.requiredPartId ? [{ id: 'requiredPartId' as const, label: `Buy ${nextLevel.requiredPartId.replaceAll('_', ' ')}`, done: career.unlockedParts.some((part) => part === nextLevel.requiredPartId) }] : []),
    ...(nextLevel.programWires > 0 ? [{ id: 'programWires' as const, label: `Connect a sensor to an actuator with ${nextLevel.programWires} valid wire(s)`, done: programAudit.validWireCount >= nextLevel.programWires && programAudit.hasSensorToActuatorPath, progress: `${programAudit.validWireCount}/${nextLevel.programWires} valid` }] : []),
  ] : [];
  const checkPassed=Boolean(nextLevel && career.passedCareerChecks.includes(nextLevel.level));
  const levelReady = levelObjectives.every((objective) => objective.done) && checkPassed;
  const currentObjective = levelObjectives.find((objective) => !objective.done);
  const careerHintId = nextLevel && currentObjective ? `level_${nextLevel.level}_${currentObjective.id}` : '';
  const careerHintUnlocked = careerHintId && careerHintRewards.includes(careerHintId);

  const handleUnlockCareerHint = async () => {
    if (!careerHintId || careerHintUnlocked || hintBusy || !isRewardedHintAdConfigured()) return;
    setHintBusy(true);
    setHintMessage('');
    try {
      await unlockHint('career', careerHintId);
      setHintMessage('');
    } catch (error) {
      setHintMessage(error instanceof Error ? error.message : 'The ad did not complete; no hint was unlocked.');
    } finally {
      setHintBusy(false);
    }
  };

  const handleUnlockNext = async () => {
    if (!deedReady || deedBusy) return;
    setDeedBusy(true);
    try {
    const res = await careerEconomyStore.unlockNextStage();
    if (res.ok) {
      setNotice({ kind: 'ok', text: `Unlocked Stage ${res.unlockedStage}! New crop plots and robot fleet slots opened.` });
      setCelebration({ title: `Farm Stage ${res.unlockedStage} unlocked`, detail: 'New land and robot deployment slots are ready.' });
      soundEngine.playMissionComplete();
      onLogEvent?.(`[Career] Expanded estate to Stage ${res.unlockedStage}!`);
    } else {
      setNotice({ kind: 'err', text: res.reason ?? 'Stage requirements not met yet.' });
    }
    } finally {
      setDeedBusy(false);
    }
  };

  const handleAdvanceLevel = async () => {
    if (levelActionBusy || !levelReady) return;
    setLevelActionBusy(true);
    try {
      const res = await careerEconomyStore.advanceCareerLevel();
      if (res.ok) {
        setNotice({ kind: 'ok', text: `Career Level ${res.level} unlocked. New engineering and farm goals are available.` });
        const level = FARM_CAREER_LEVELS.find(item => item.level === res.level);
        const check = res.level ? getCareerCheck(res.level) : undefined;
        const localizedCheck = res.level ? careerChecksBn[res.level] : undefined;
        const following = res.level ? getNextCareerLevel(res.level) : null;
        setCelebration({
          title: language === 'bn' ? `ক্যারিয়ার স্তর ${res.level} · ${res.level ? careerLevelsBn[res.level]?.title : ''}` : `Career Level ${res.level} · ${level?.title ?? 'Unlocked'}`,
          detail: language === 'bn' ? `${level?.rewardFc ?? 0} FC পুরস্কার পেয়েছেন।` : `${level?.rewardFc ?? 0} FC awarded.`,
          learning: language === 'bn' ? localizedCheck?.explanation : check?.explanation,
          next: following ? (language === 'bn' ? careerLevelsBn[following.level]?.description : following.description)
            : (language === 'bn' ? 'সব ক্যারিয়ার স্তর সম্পন্ন।' : 'All career levels completed.'),
        });
        soundEngine.playMissionComplete();
        onLogEvent?.(`[Career] Advanced to Career Level ${res.level}.`);
      } else {
        setNotice({ kind: 'err', text: res.reason ?? 'Complete the current level objectives first.' });
      }
    } finally {
      setLevelActionBusy(false);
    }
  };

  const handleSellCrop = async (cropId: (typeof CROP_MARKET_QUOTES)[number]['cropId'], label: string, priceFc: number) => {
    if (!await careerEconomyStore.sellCropCrate(cropId, label, priceFc)) {
      setNotice({ kind: 'err', text: `No ${label} crates in storage. Harvest that crop first.` });
      return;
    }
    setNotice({ kind: 'ok', text: `Sold 1 ${label} crate (+${priceFc} FC).` });
    onLogEvent?.(`[Market] Sold ${label} crate for +${priceFc} FC.`);
  };

  const handleSettleMonth = async () => {
    const bill = await careerEconomyStore.settleFarmMonth();
    if (!bill.ok) {
      setNotice({ kind: 'err', text: bill.reason ?? 'Unable to settle the farm month.' });
      return;
    }
    setNotice({
      kind: bill.outstandingFc > 0 ? 'err' : 'ok',
      text: `Month ${bill.month} closed: paid ${bill.paidFc} FC${bill.outstandingFc > 0 ? `; ${bill.outstandingFc} FC carried as arrears` : '; all bills settled'}.`,
    });
    onLogEvent?.(`[Economy] Month ${bill.month} bills paid ${bill.paidFc} FC; arrears ${bill.outstandingFc} FC.`);
  };

  const handleBuySupply = async (kind: 'seeds' | 'water' | 'repair', qty: number, costFc: number, label: string) => {
    const res = await careerEconomyStore.buySupplies(kind, qty, costFc);
    if (res.ok) {
      setNotice({ kind: 'ok', text: `Purchased ${label} (-${costFc} FC).` });
      onLogEvent?.(`[Market] Purchased ${label} (-${costFc} FC).`);
    } else {
      setNotice({ kind: 'err', text: res.reason ?? 'Insufficient Farm Coins.' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AgriFarma Expansion, Market and Contracts"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-[#174D36]/20 bg-white text-[#17211D] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAF8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {m('heading','Farm Expansion, Market & Contracts')}
              </h3>
              <p className="text-[11px] font-mono tabular-nums text-slate-600">
                {m('balance','Balance')}: {career.coins} FC · {m('level','Level')} {career.careerLevel}/10 · {m('stage','Stage')} {career.farmStage}/5 · {career.produceCrates}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close market and career modal"
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 bg-white px-2 pt-3 sm:gap-2 sm:px-5">
          {(
            [
              { id: 'stages', label: '5-Stage Farm Expansion & Contracts' },
              { id: 'biomes', label: 'Regional Biomes & Crop Suitability' },
              { id: 'market', label: 'Crop Sales & Supplies' },
              { id: 'ledger', label: `Coin Ledger (${ledger.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              data-gamepad-initial-focus={tab === t.id ? 'true' : undefined}
              aria-label={m(t.id,t.label)}
              title={m(t.id,t.label)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] font-medium cursor-pointer sm:px-2 sm:text-xs md:flex-none md:gap-1.5 md:px-3 ${
                tab === t.id
                  ? 'border-[#174D36] text-[#174D36] font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.id === 'biomes' && <Compass className="w-3.5 h-3.5" />}
              <span className="truncate md:hidden">{m(t.id,t.id === 'stages' ? 'Stages' : t.id === 'biomes' ? 'Biomes' : t.id === 'market' ? 'Market' : 'Ledger')}</span>
              <span className="hidden whitespace-nowrap md:inline">{m(t.id,t.label)}</span>
            </button>
          ))}
        </div>

        {notice && (
          <div
            className={`px-5 py-2 text-xs font-medium border-b ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {celebration && <section role="status" className="rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 p-4 text-emerald-950 motion-safe:animate-[pulse_1s_ease-out_1]">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Milestone reached</p>
              <h4 className="mt-1 text-lg font-semibold">{celebration.title}</h4><p className="mt-1 text-sm">{celebration.detail}</p></div>
              <button type="button" onClick={() => setCelebration(null)} aria-label="Dismiss milestone" className="rounded p-1 hover:bg-emerald-100"><X className="h-4 w-4" /></button></div>
            {celebration.learning && <p className="mt-3 text-sm"><strong>{language === 'bn' ? 'যা শিখলেন' : 'What you learned'} · </strong>{celebration.learning}</p>}
            {celebration.next && <p className="mt-2 text-sm"><strong>{language === 'bn' ? 'এরপর' : 'Up next'} · </strong>{celebration.next}</p>}
          </section>}
          {tab === 'stages' && careerEconomyStore.getSnapshot().cloudFieldReady && <button type="button" onClick={() => {
            onClose(); window.dispatchEvent(new Event('agrifarma-open-verified-field'));
          }} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">Open Verified Field for cloud harvests and patrols</button>}
          {tab === 'stages' && (
            <div className="space-y-5">
              {nextLevel && (
                <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-sky-950">{m('level','Level')} {nextLevel.level} · {m('chapter','Chapter')} {nextLevel.chapter}: {language==='bn' ? careerLevelsBn[nextLevel.level]?.title : nextLevel.title}</div>
                      <p className="mt-1 text-xs text-slate-700">{language==='bn' ? careerLevelsBn[nextLevel.level]?.description : nextLevel.description}</p>
                    </div>
                    <button type="button" disabled={!levelReady || levelActionBusy} onClick={handleAdvanceLevel} className="rounded-md bg-sky-800 px-3 py-2 text-white text-xs font-semibold hover:bg-sky-900 disabled:cursor-not-allowed disabled:opacity-45">{levelActionBusy ? m('advancing','Advancing…') : m('advance','Complete objectives & advance')}</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {levelObjectives.map((objective) => <div key={objective.label} className={`rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 ${objective.done ? 'bg-emerald-100 text-emerald-900' : 'bg-white text-slate-700'}`}><span className="flex items-center gap-1.5"><CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${objective.done ? 'text-emerald-700' : 'text-slate-300'}`} />{language==='bn' ? objectiveBn[objective.id] : objective.label}</span>{objective.progress && <span className="shrink-0 font-mono">{objective.progress}</span>}</div>)}
                  </div>
                  <div className="text-xs text-sky-950">
                    <span>{m('objectivesDone','Objectives completed')} · {levelObjectives.filter(objective => objective.done).length + Number(checkPassed)}/{levelObjectives.length + 1}</span>
                    <progress className="mt-1 block h-2 w-full accent-emerald-700"
                      aria-label={m('objectivesDone','Objectives completed')}
                      max={levelObjectives.length + 1} value={levelObjectives.filter(objective => objective.done).length + Number(checkPassed)} />
                  </div>
                  <CareerKnowledgeCheck key={nextLevel.level} level={nextLevel.level} passed={checkPassed} />
                  {currentObjective && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-amber-950">{language==='bn' ? objectiveBn[currentObjective.id] : 'Next step: '+currentObjective.label}</p>
                        {(CAREER_TASK_DESTINATIONS[currentObjective.id] !== 'field' && CAREER_TASK_DESTINATIONS[currentObjective.id] !== 'studio' || onOpenTask) &&
                          <button type="button" onClick={() => openTask(currentObjective.id)}
                            className="min-h-10 rounded-md border border-amber-800 px-3 py-2 text-xs font-semibold text-amber-950 focus-visible:outline-2 focus-visible:outline-offset-2">
                            {language === 'bn' ? 'কাজের স্থানে যান' : 'Go to task'} · {taskNames[CAREER_TASK_DESTINATIONS[currentObjective.id]]}
                          </button>}
                        {!careerHintUnlocked && isRewardedHintAdConfigured() && (
                          <button type="button" disabled={hintBusy} onClick={() => void handleUnlockCareerHint()} className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-amber-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-950 disabled:cursor-wait disabled:opacity-60">
                            <ShieldCheck className="h-3.5 w-3.5" />{hintBusy ? 'Waiting for ad…' : m('watch','Watch one ad for one hint')}
                          </button>
                        )}
                      </div>
                      {careerHintUnlocked && <p role="status" className="text-xs leading-5 text-amber-950">{language==='bn' ? careerHintsBn[currentObjective.id] : <><span className="font-semibold">Solution:</span> {getCareerHint(currentObjective.id, nextLevel.requiredPartId ? SNAP_GRID_PART_LIST.find((part) => part.id === nextLevel.requiredPartId)?.shortName : undefined)}</>}</p>}
                      {hintMessage && <p role="status" className="text-[11px] text-amber-950">{hintMessage}</p>}
                      <p className="text-[10px] text-amber-900">{m('optional','Hints are optional. You can always solve this goal without watching an ad.')}</p>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-500">{m('inOrder','Complete levels in order. Coins alone cannot skip career or land milestones.')}</p>
                </section>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {FARM_CAREER_LEVELS.map((level) => (
                  <div key={level.level} className={`rounded-lg border p-3 ${career.careerLevel >= level.level ? 'border-sky-200 bg-white' : 'border-slate-200 bg-slate-50/70'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900">{m('level','Level')} {level.level} · {language==='bn' ? careerLevelsBn[level.level]?.title : level.title}</div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${level.level <= career.careerLevel ? 'bg-emerald-100 text-emerald-900' : level.level === career.careerLevel + 1 ? 'bg-sky-100 text-sky-900' : 'bg-slate-200 text-slate-700'}`}>
                        {level.level <= career.careerLevel ? m('completed','Completed') : level.level === career.careerLevel + 1 ? m('nextLevel','Next level') : m('locked','Locked')}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-slate-600">{m('chapter','Chapter')} {level.chapter} · {m('stage','Farm Stage')} {level.requiredFarmStage} · {language==='bn' ? careerLevelsBn[level.level]?.description : level.description}</div>
                  </div>
                ))}
              </div>
              {nextStage && (
                <div ref={deedSection} tabIndex={-1} className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-4 focus-visible:outline-2">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      <span>Next Expansion Deed: {nextStage.title}</span>
                    </div>
                    <p className="text-xs text-slate-700">{nextStage.subtitle}</p>
                    <p className="text-xs font-medium text-emerald-950">
                      {language === 'bn' ? `প্রয়োজনীয় ক্যারিয়ার স্তর: ${deedLevel}` : `Required career level: ${deedLevel}`}
                      {career.careerLevel < deedLevel && (language === 'bn' ? ' · এখনও লক করা' : ' · Locked')}
                    </p>
                    <div className="text-[11px] font-mono tabular-nums text-slate-700 flex flex-wrap gap-3 pt-1">
                      <span>Cost: {nextStage.unlockCostFc} FC</span>
                      <span>Weeds: {career.weedsCleared}/{nextStage.requiredWeeds}</span>
                      <span>Harvests: {career.cropsHarvested}/{nextStage.requiredHarvests}</span>
                      {nextStage.requiredIntruders > 0 && (
                        <span>Deterred: {career.intrudersDeterred}/{nextStage.requiredIntruders}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleUnlockNext}
                    disabled={!deedReady || deedBusy}
                    className="min-h-11 px-4 py-2 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>{m('deed','Purchase Deed')} ({nextStage.unlockCostFc} FC)</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {FARM_STAGE_SPECS.map((s) => {
                  const unlocked = career.farmStage >= s.stage;
                  return (
                    <div
                      key={s.stage}
                      className={`rounded-xl border p-3.5 space-y-1.5 ${
                        unlocked
                          ? 'border-emerald-200 bg-white'
                          : 'border-slate-200 bg-slate-50/75 opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{s.title}</span>
                        {unlocked ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">{s.subtitle}</p>
                      <div className="text-[10px] font-mono text-slate-500">
                        {s.maxPlots} Plot(s) · {s.maxFleetBots} Robot Slot(s) · Grant +{s.completionBonusFc} FC
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Contracts */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Agricultural Contracts
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FARM_CONTRACTS.map((c) => {
                    const done = career.claimedRewardIds.includes(`contract_${c.id}`);
                    const curVal =
                      c.metric === 'weedsCleared'
                        ? career.weedsCleared
                        : c.metric === 'cropsHarvested'
                        ? career.cropsHarvested
                        : c.metric === 'cropsSold'
                        ? career.cropsSold
                        : career.intrudersDeterred;
                    return (
                      <div
                        key={c.id}
                        className={`rounded-lg border p-3 text-xs flex items-center justify-between gap-2 ${
                          done ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-slate-900">{c.title}</div>
                          <div className="text-[11px] text-slate-600">{c.description}</div>
                          <div className="font-mono text-[10px] text-slate-500 mt-1">
                            Progress: {Math.min(curVal, c.targetValue)} / {c.targetValue}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-amber-700 shrink-0">
                          {done ? 'Claimed' : `+${c.rewardFc} FC`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'biomes' && (
            <RegionalBiomesPanel
              career={career}
              onSelectFieldCrop={(fieldId) => {
                onSelectFieldCrop?.(fieldId);
                onClose();
              }}
              onLogEvent={onLogEvent}
            />
          )}

          {tab === 'market' && (
            <div className="space-y-5">
              <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">Farm Month {career.farmMonth} · Operating Budget</h4>
                  <p className="text-[11px] text-slate-600">Country profiles are fictional Farm Coin balance settings, not real tax rates. Daily labour, water, and energy accrue for 30 days; lease, property tax, sales tax, and maintenance are settled here.</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    Country / market
                    <select
                      value={career.countryId}
            onChange={(e) => { void careerEconomyStore.selectFarmCountry(e.target.value as keyof typeof FARM_COUNTRY_ECONOMIES); }}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1.5"
                    >
                      {Object.values(FARM_COUNTRY_ECONOMIES).map((country) => (
                        <option key={country.id} value={country.id}>{country.name} · {country.marketName}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2 text-xs">
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Labour × 30 days</div><strong>{monthlyBill.laborFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Water × 30 days</div><strong>{monthlyBill.waterFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Energy × 30 days</div><strong>{monthlyBill.energyFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Land lease</div><strong>{monthlyBill.landLeaseFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Property tax</div><strong>{monthlyBill.propertyTaxFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Sales tax</div><strong>{monthlyBill.salesTaxFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Equipment care</div><strong>{monthlyBill.equipmentMaintenanceFc} FC</strong></div>
                  <div className="rounded-md bg-white p-2"><div className="text-slate-500">Arrears</div><strong className={career.expenseArrearsFc > 0 ? 'text-rose-700' : ''}>{career.expenseArrearsFc} FC</strong></div>
                </div>
                <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3 text-xs">
                  <h5 className="font-semibold text-slate-900">{language==='bn' ? 'বিক্রির পরিকল্পনা' : 'Sales planning'}</h5>
                  <label className="flex flex-wrap items-center gap-2">
                    {language==='bn' ? 'ফসল বেছে নিন' : 'Choose a crop'}
                    <select value={budgetCrop} onChange={e=>setBudgetCrop(e.target.value as CropFieldId)}
                      className="rounded border border-slate-300 px-2 py-1">
                      {CROP_MARKET_QUOTES.map(q=><option key={q.cropId} value={q.cropId}>{language==='bn' ? cropNamesBn[q.cropId] : q.label}</option>)}
                    </select>
                  </label>
                  <p>{language==='bn' ? 'প্রতি বাক্সের দাম' : 'Price per crate'} {budgetPrice} FC · {language==='bn' ? 'মজুত' : 'In stock'} {career.cropInventory[budgetCrop] ?? 0}</p>
                  <p role="status" className="font-medium text-emerald-900">
                    {budgetCrates===null ? (language==='bn' ? 'হিসাব পাওয়া যাচ্ছে না।' : 'Estimate unavailable.') :
                      budgetCrates===0 ? (language==='bn' ? 'বর্তমান ব্যালেন্সে বিল পরিশোধ সম্ভব।' : 'Current wallet covers the bill.') :
                      language==='bn' ? `বিল ও অতিরিক্ত বিক্রির কর মেটাতে আরও ${budgetCrates} বাক্স বিক্রি করুন।` :
                        `Sell ${budgetCrates} more crates to cover the bill and tax on those sales.`}
                  </p>
                  {budgetCrates!==null && budgetCrates>(career.cropInventory[budgetCrop] ?? 0) &&
                    <p className="text-amber-800">{language==='bn' ? 'আরও সংগ্রহ করতে হবে।' : 'More stock is needed for this estimate.'}</p>}
                  {expansionCost!==null && <p className="text-slate-600">{language==='bn' ? 'সম্প্রসারণে মাসিক স্থির খরচ বাড়বে' : 'Next stage adds fixed monthly costs of'} {expansionCost-baseCost} FC.</p>}
                  <p className="text-slate-500">{language==='bn' ? 'এটি শুধু হিসাব। দাম ও জমির আকার অপরিবর্তিত ধরা হয়েছে।' : 'Planning estimate only. Assumes current prices and plot count stay fixed. No sale is made.'}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-slate-700">Harvest storage: <strong>{career.produceCrates} crates</strong> · Month sales: <strong>{career.monthlySalesFc} FC</strong> · Estimated total due: <strong>{monthlyBill.totalDueFc} FC</strong></div>
                  <button type="button" onClick={handleSettleMonth} className="rounded-md bg-[#174D36] px-3 py-2 text-white font-semibold hover:bg-[#1f6246]">Close month &amp; pay bills</button>
                </div>
              </section>

              {cashRecoveryNeeded && (
                <section className="rounded-xl border border-rose-200 bg-rose-50 p-4" aria-live="polite">
                  <h4 className="text-sm font-semibold text-rose-900">Cash is tight · recovery options</h4>
                  <p className="mt-1 text-xs leading-5 text-rose-900/80">
                    You have {career.coins} FC for an estimated {monthlyBill.totalDueFc} FC bill
                    {career.expenseArrearsFc > 0 ? `, including ${career.expenseArrearsFc} FC already in arrears` : ''}.
                    Selling crops or completing farm work can rebuild your balance before expanding.
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-900/80">
                    {storedCropCount > 0 ? <li>Sell your {storedCropCount} stored crop crate{storedCropCount === 1 ? '' : 's'} using the crop buttons below.</li> : <li>Harvest a crop or complete available field work, then sell the harvested crate here.</li>}
                    <li>Keep the next land deed and optional equipment purchase until you have a reserve.</li>
                    <li>You can select a lower-cost fictional game economy above; this changes game costs only, not real country tax data.</li>
                  </ul>
                </section>
              )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{m('sell','Sell Harvest Crates')} ({countryEconomy.marketName})</span>
                </h4>
                <p className="text-[11px] text-slate-500">Produce in storage: {career.produceCrates} crates. Each crop can only be sold from its own harvested stock.</p>
                <div className="space-y-2">
                  {CROP_MARKET_QUOTES.map((q) => {
                    const isNative = env.region.recommendedCrops.includes(q.cropId);
                    const finalPrice=priceForCrop(q);
                    return (
                      <div
                        key={q.cropId}
                        className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {language==='bn' ? cropNamesBn[q.cropId] : q.label}{' '}
                            {isNative && !cloudPricing && (
                              <span className="text-[10px] text-emerald-700 font-medium">
                                (Regional Bonus)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">Per {q.unitLabel}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSellCrop(q.cropId, q.label, finalPrice)}
                          disabled={(career.cropInventory[q.cropId] ?? 0) < 1}
                          className="px-3 py-1.5 rounded bg-[#174D36] hover:bg-[#1f6246] text-white font-semibold cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                        >
                          {language==='bn' ? 'বিক্রি' : 'Sell'} {career.cropInventory[q.cropId] ?? 0} · +{finalPrice} FC
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-700" />
                  <span>Supplies &amp; Maintenance</span>
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">Seed Pack (20 units)</div>
                      <div className="text-[11px] text-slate-500">In stock: {career.seedsStock} packs</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBuySupply('seeds', 20, 45, '20 Seed Packs')}
                      className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                    >
                      Buy 45 FC
                    </button>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">Irrigation Tank Refill (250 L)</div>
                      <div className="text-[11px] text-slate-500">Reserve: {career.waterReserveL} L</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBuySupply('water', 250, 35, '250L Water Reserve')}
                      className="px-3 py-1.5 rounded bg-sky-700 hover:bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      Buy 35 FC
                    </button>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">Rover Calibration &amp; Bearing Service</div>
                      <div className="text-[11px] text-slate-500">Restores peak optical &amp; axle efficiency</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBuySupply('repair', 1, 30, 'Calibration Service')}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer"
                    >
                      Service 30 FC
                    </button>
                  </div>
                </div>
              </div>
            </div>
            </div>
          )}

          {tab === 'ledger' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold text-slate-700">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Immutable Farm Coin Transaction Ledger</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
                {ledger.map((tx) => (
                  <div key={tx.txId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{tx.summary}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {tx.kind} · {new Date(tx.createdAtIso).toLocaleTimeString()} ·{' '}
                        {tx.syncedToCloud ? 'Synced' : 'Local'}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={tx.deltaCoins >= 0 ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {tx.deltaCoins >= 0 ? `+${tx.deltaCoins}` : tx.deltaCoins} FC
                      </div>
                      <div className="text-[10px] text-slate-500">Bal {tx.balanceAfter}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-2 text-center text-[10px] text-slate-600" aria-label="Controller help">
          Controller: D-pad / left stick move · A select · B close · Esc back
        </div>
      </div>
    </div>
  );
};
