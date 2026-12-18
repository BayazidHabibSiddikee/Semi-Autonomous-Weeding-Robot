import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Compass,
  FileSpreadsheet,
  Lock,
  ShoppingBag,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  CROP_MARKET_QUOTES,
  FARM_CONTRACTS,
  FARM_STAGE_SPECS,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
  getNextFarmStageSpec,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { CareerState, CoinLedgerRecord, careerEconomyStore } from '../services/careerEconomyService';
import { RegionalBiomesPanel } from './RegionalBiomesPanel';

interface Props {
  open: boolean;
  onClose: () => void;
  career: CareerState;
  ledger: CoinLedgerRecord[];
  initialTab?: 'stages' | 'biomes' | 'market' | 'ledger';
  onSelectFieldCrop?: (fieldId: CropFieldId) => void;
  onLogEvent?: (msg: string) => void;
}

export const MarketAndCareerModal: React.FC<Props> = ({
  open,
  onClose,
  career,
  ledger,
  initialTab = 'stages',
  onSelectFieldCrop,
  onLogEvent,
}) => {
  const [tab, setTab] = useState<'stages' | 'biomes' | 'market' | 'ledger'>(initialTab);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const env = computeEffectiveEnvironment(
    career.activeRegion,
    career.activeSeason,
    career.activeHazard,
    career.biomeModifiers
  );
  const nextStage = getNextFarmStageSpec(career.farmStage);

  const handleUnlockNext = () => {
    const res = careerEconomyStore.unlockNextStage();
    if (res.ok) {
      setNotice({ kind: 'ok', text: `Unlocked Stage ${res.unlockedStage}! New crop plots and robot fleet slots opened.` });
      onLogEvent?.(`[Career] Expanded estate to Stage ${res.unlockedStage}!`);
    } else {
      setNotice({ kind: 'err', text: res.reason ?? 'Stage requirements not met yet.' });
    }
  };

  const handleSellCrop = (label: string, priceFc: number) => {
    careerEconomyStore.sellCropCrate(label, priceFc);
    setNotice({ kind: 'ok', text: `Sold 1 ${label} crate (+${priceFc} FC).` });
    onLogEvent?.(`[Market] Sold ${label} crate for +${priceFc} FC.`);
  };

  const handleBuySupply = (kind: 'seeds' | 'water' | 'repair', qty: number, costFc: number, label: string) => {
    const res = careerEconomyStore.buySupplies(kind, qty, costFc);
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
                Farm Expansion, Market &amp; Contracts
              </h3>
              <p className="text-[11px] font-mono tabular-nums text-slate-600">
                Balance: {career.coins} FC · Stage {career.farmStage}/5 · Weeds {career.weedsCleared} · Harvests {career.cropsHarvested} · Intruders Deterred {career.intrudersDeterred}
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
        <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-2 bg-white overflow-x-auto">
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
              className={`px-3 py-2 text-xs font-medium border-b-2 cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                tab === t.id
                  ? 'border-[#174D36] text-[#174D36] font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.id === 'biomes' && <Compass className="w-3.5 h-3.5" />}
              <span>{t.label}</span>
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
          {tab === 'stages' && (
            <div className="space-y-5">
              {nextStage && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      <span>Next Expansion Deed: {nextStage.title}</span>
                    </div>
                    <p className="text-xs text-slate-700">{nextStage.subtitle}</p>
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
                    className="px-4 py-2 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Purchase Deed ({nextStage.unlockCostFc} FC)</span>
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Sell Harvest Crates ({env.region.name} Market)</span>
                </h4>
                <div className="space-y-2">
                  {CROP_MARKET_QUOTES.map((q) => {
                    const isNative = env.region.recommendedCrops.includes(q.cropId);
                    const suit = evaluateCropSuitability(q.cropId, env);
                    const finalPrice = Math.max(
                      12,
                      Math.round(
                        q.basePriceFc *
                          q.demandMultiplier *
                          (isNative ? 1.15 : 1) *
                          (0.8 + suit.yieldMultiplier * 0.25)
                      )
                    );
                    return (
                      <div
                        key={q.cropId}
                        className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {q.label}{' '}
                            {isNative && (
                              <span className="text-[10px] text-emerald-700 font-medium">
                                (Regional Bonus)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">Per {q.unitLabel}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSellCrop(q.label, finalPrice)}
                          className="px-3 py-1.5 rounded bg-[#174D36] hover:bg-[#1f6246] text-white font-semibold cursor-pointer"
                        >
                          Sell +{finalPrice} FC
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
      </div>
    </div>
  );
};
