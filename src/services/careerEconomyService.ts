import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  BiomeAdjustmentModifiers,
  DEFAULT_BIOME_MODIFIERS,
  EnvironmentalHazardId,
  FARM_CONTRACTS,
  FarmStageNumber,
  getFarmStageSpec,
  getNextFarmStageSpec,
} from '../game/farmCareerCatalog';
import {
  BotLogicGraph,
  createStarterWeederGraph,
} from '../game/botLogicGraphEngine';
import {
  CircuitSchematicConfig,
  MechaCadVerificationReport,
  MechaCadVerificationStatus,
  computeDesignRevisionHash,
  createDefaultCircuitSchematic,
} from '../game/mechacadIntegration';
import {
  SNAP_GRID_PART_CATALOG,
  SNAP_GRID_PART_LIST,
  SnapGridBlock,
  SnapGridPartId,
  createStarterSnapGridBlocks,
  solveSnapGridEngineering,
} from '../game/snapGridBuilderEngine';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';

export const STARTER_FARM_COINS = 350;
const CAREER_STORAGE_KEY = 'agrifarma_career_state_v1';
const DESIGNS_STORAGE_KEY = 'agrifarma_bot_designs_v1';
const LEDGER_STORAGE_KEY = 'agrifarma_coin_ledger_v1';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export type CoinTxKind =
  | 'starter_grant'
  | 'weed_clear'
  | 'crop_harvest'
  | 'crop_sale'
  | 'intruder_deter'
  | 'contract_reward'
  | 'stage_unlock'
  | 'part_purchase'
  | 'supply_purchase'
  | 'repair';

export interface CoinLedgerRecord {
  txId: string;
  kind: CoinTxKind;
  deltaCoins: number;
  balanceAfter: number;
  summary: string;
  createdAtIso: string;
  syncedToCloud: boolean;
}

export interface SavedBotDesign {
  designId: string;
  name: string;
  regionTag: AgriRegionId;
  blocks: SnapGridBlock[];
  graph: BotLogicGraph;
  circuit: CircuitSchematicConfig;
  revisionSha256: string;
  mechacadStatus: MechaCadVerificationStatus;
  mechacadReport: MechaCadVerificationReport | null;
  totalMassKg: number;
  powerDrawW: number;
  deployedToFarm: boolean;
  updatedAtIso: string;
}

export interface CareerState {
  coins: number;
  totalCoinsEarned: number;
  farmStage: FarmStageNumber;
  activeRegion: AgriRegionId;
  activeSeason: AgriSeasonId;
  activeHazard: EnvironmentalHazardId;
  biomeModifiers: BiomeAdjustmentModifiers;
  establishedRegions: AgriRegionId[];
  weedsCleared: number;
  cropsHarvested: number;
  intrudersDeterred: number;
  seedsStock: number;
  waterReserveL: number;
  unlockedParts: SnapGridPartId[];
  claimedRewardIds: string[];
  activeBotDesignId: string;
  lastSyncedAtIso: string | null;
  cloudError: string | null;
}

export interface CareerSyncStatus {
  authReady: boolean;
  user: User | null;
  syncing: boolean;
  pendingTransactions: number;
  lastSyncNote: string;
}

function getStarterUnlockedParts(): SnapGridPartId[] {
  return SNAP_GRID_PART_LIST.filter((p) => p.starterUnlocked).map((p) => p.id);
}

const ALL_REGION_IDS: AgriRegionId[] = ['temperate', 'himalayan', 'tropical', 'arid'];

function deriveEstablishedRegions(
  explicit?: unknown,
  claimed?: unknown,
  activeRegion?: AgriRegionId
): AgriRegionId[] {
  const set = new Set<AgriRegionId>(['temperate']);
  if (activeRegion && ALL_REGION_IDS.includes(activeRegion)) {
    set.add(activeRegion);
  }
  if (Array.isArray(explicit)) {
    for (const r of explicit) {
      if (typeof r === 'string' && ALL_REGION_IDS.includes(r as AgriRegionId)) {
        set.add(r as AgriRegionId);
      }
    }
  }
  if (Array.isArray(claimed)) {
    for (const token of claimed) {
      if (typeof token === 'string' && token.startsWith('established_farm_')) {
        const reg = token.replace('established_farm_', '') as AgriRegionId;
        if (ALL_REGION_IDS.includes(reg)) set.add(reg);
      }
    }
  }
  return Array.from(set);
}

function createDefaultCareerState(): CareerState {
  return {
    coins: STARTER_FARM_COINS,
    totalCoinsEarned: STARTER_FARM_COINS,
    farmStage: 1,
    activeRegion: 'temperate',
    activeSeason: 'spring',
    activeHazard: 'normal',
    biomeModifiers: { ...DEFAULT_BIOME_MODIFIERS },
    establishedRegions: ['temperate'],
    weedsCleared: 0,
    cropsHarvested: 0,
    intrudersDeterred: 0,
    seedsStock: 24,
    waterReserveL: 450,
    unlockedParts: getStarterUnlockedParts(),
    claimedRewardIds: ['starter_grant_v1', 'established_farm_temperate'],
    activeBotDesignId: 'design_starter_mk1',
    lastSyncedAtIso: null,
    cloudError: null,
  };
}

function createDefaultBotDesign(): SavedBotDesign {
  const blocks = createStarterSnapGridBlocks();
  const graph = createStarterWeederGraph();
  const circuit = createDefaultCircuitSchematic();
  const physics = solveSnapGridEngineering(blocks);
  return {
    designId: 'design_starter_mk1',
    name: 'Starter Laser Weeder Mk-I',
    regionTag: 'temperate',
    blocks,
    graph,
    circuit,
    revisionSha256: computeDesignRevisionHash(blocks, circuit, graph),
    mechacadStatus: 'unverified',
    mechacadReport: null,
    totalMassKg: physics.totalMassKg,
    powerDrawW: physics.continuousPowerDrawW,
    deployedToFarm: true,
    updatedAtIso: new Date().toISOString(),
  };
}

function loadLocalCareer(): CareerState {
  const fallback = createDefaultCareerState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CareerState>;
    const starter = getStarterUnlockedParts();
    const mergedParts = Array.from(
      new Set([
        ...starter,
        ...(Array.isArray(parsed.unlockedParts)
          ? parsed.unlockedParts.filter((id): id is SnapGridPartId => id in SNAP_GRID_PART_CATALOG)
          : []),
      ])
    );
    const activeRegion: AgriRegionId =
      parsed.activeRegion === 'himalayan' ||
      parsed.activeRegion === 'tropical' ||
      parsed.activeRegion === 'arid' ||
      parsed.activeRegion === 'temperate'
        ? parsed.activeRegion
        : 'temperate';
    const claimedRewardIds = Array.isArray(parsed.claimedRewardIds)
      ? parsed.claimedRewardIds.slice(-120)
      : ['starter_grant_v1', 'established_farm_temperate'];
    const establishedRegions = deriveEstablishedRegions(
      parsed.establishedRegions,
      claimedRewardIds,
      activeRegion
    );

    return {
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.round(parsed.coins) : fallback.coins,
      totalCoinsEarned:
        typeof parsed.totalCoinsEarned === 'number' && parsed.totalCoinsEarned >= 0
          ? Math.round(parsed.totalCoinsEarned)
          : fallback.totalCoinsEarned,
      farmStage:
        parsed.farmStage === 1 ||
        parsed.farmStage === 2 ||
        parsed.farmStage === 3 ||
        parsed.farmStage === 4 ||
        parsed.farmStage === 5
          ? parsed.farmStage
          : 1,
      activeRegion,
      activeSeason:
        parsed.activeSeason === 'summer' ||
        parsed.activeSeason === 'monsoon' ||
        parsed.activeSeason === 'winter' ||
        parsed.activeSeason === 'spring'
          ? parsed.activeSeason
          : 'spring',
      activeHazard:
        parsed.activeHazard === 'drought' ||
        parsed.activeHazard === 'flood' ||
        parsed.activeHazard === 'heatwave' ||
        parsed.activeHazard === 'frost' ||
        parsed.activeHazard === 'normal'
          ? parsed.activeHazard
          : 'normal',
      biomeModifiers: {
        tempOffsetC: Number(parsed.biomeModifiers?.tempOffsetC ?? 0) || 0,
        phOffset: Number(parsed.biomeModifiers?.phOffset ?? 0) || 0,
        elevationOffsetM: Number(parsed.biomeModifiers?.elevationOffsetM ?? 0) || 0,
        rainfallOffsetMmHr: Number(parsed.biomeModifiers?.rainfallOffsetMmHr ?? 0) || 0,
        irrigationBoostPct: Number(parsed.biomeModifiers?.irrigationBoostPct ?? 0) || 0,
      },
      establishedRegions,
      weedsCleared: Math.max(0, Math.round(Number(parsed.weedsCleared ?? 0))),
      cropsHarvested: Math.max(0, Math.round(Number(parsed.cropsHarvested ?? 0))),
      intrudersDeterred: Math.max(0, Math.round(Number(parsed.intrudersDeterred ?? 0))),
      seedsStock: Math.max(0, Math.round(Number(parsed.seedsStock ?? fallback.seedsStock))),
      waterReserveL: Math.max(0, Math.round(Number(parsed.waterReserveL ?? fallback.waterReserveL))),
      unlockedParts: mergedParts.slice(0, 64),
      claimedRewardIds,
      activeBotDesignId:
        typeof parsed.activeBotDesignId === 'string' && SAFE_ID_REGEX.test(parsed.activeBotDesignId)
          ? parsed.activeBotDesignId
          : fallback.activeBotDesignId,
      lastSyncedAtIso: typeof parsed.lastSyncedAtIso === 'string' ? parsed.lastSyncedAtIso : null,
      cloudError: null,
    };
  } catch {
    return fallback;
  }
}

function loadLocalDesigns(): SavedBotDesign[] {
  const starter = createDefaultBotDesign();
  if (typeof window === 'undefined') return [starter];
  try {
    const raw = window.localStorage.getItem(DESIGNS_STORAGE_KEY);
    if (!raw) return [starter];
    const parsed = JSON.parse(raw) as SavedBotDesign[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [starter];
    return parsed;
  } catch {
    return [starter];
  }
}

function loadLocalLedger(): CoinLedgerRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) {
      return [
        {
          txId: 'tx_starter_grant_v1',
          kind: 'starter_grant',
          deltaCoins: STARTER_FARM_COINS,
          balanceAfter: STARTER_FARM_COINS,
          summary: 'Starter Farm Coin grant for Backyard Micro-Plot',
          createdAtIso: new Date().toISOString(),
          syncedToCloud: false,
        },
      ];
    }
    const parsed = JSON.parse(raw) as CoinLedgerRecord[];
    return Array.isArray(parsed) ? parsed.slice(0, 120) : [];
  } catch {
    return [];
  }
}

class CareerEconomyStore {
  private career: CareerState = loadLocalCareer();
  private designs: SavedBotDesign[] = loadLocalDesigns();
  private ledger: CoinLedgerRecord[] = loadLocalLedger();
  private syncStatus: CareerSyncStatus = {
    authReady: false,
    user: null,
    syncing: false,
    pendingTransactions: 0,
    lastSyncNote: 'Local save active',
  };
  private listeners = new Set<() => void>();
  private syncTimer: number | null = null;
  private authInitialized = false;

  constructor() {
    this.updatePendingCount();
    this.initAuthListener();
  }

  private initAuthListener() {
    if (this.authInitialized || typeof window === 'undefined') return;
    this.authInitialized = true;
    onAuthStateChanged(auth, (user) => {
      this.syncStatus = {
        ...this.syncStatus,
        authReady: true,
        user,
        lastSyncNote: user ? `Signed in as ${user.email ?? 'Player'}` : 'Local save active (Sign in to sync)',
      };
      this.emit();
      if (user) {
        void this.reconcileWithCloud(user);
      }
    });
  }

  private updatePendingCount() {
    this.syncStatus = {
      ...this.syncStatus,
      pendingTransactions: this.ledger.filter((tx) => !tx.syncedToCloud).length,
    };
  }

  private persistLocal() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(this.career));
      window.localStorage.setItem(DESIGNS_STORAGE_KEY, JSON.stringify(this.designs.slice(0, 24)));
      window.localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(this.ledger.slice(0, 120)));
    } catch {
      // ignore storage quota overflow
    }
    this.updatePendingCount();
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): {
    career: CareerState;
    designs: SavedBotDesign[];
    activeDesign: SavedBotDesign;
    ledger: CoinLedgerRecord[];
    syncStatus: CareerSyncStatus;
  } {
    const activeDesign =
      this.designs.find((d) => d.designId === this.career.activeBotDesignId) ?? this.designs[0];
    return {
      career: { ...this.career },
      designs: this.designs,
      activeDesign,
      ledger: this.ledger,
      syncStatus: { ...this.syncStatus },
    };
  }

  async signInWithGoogle(): Promise<boolean> {
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      this.career.cloudError = err instanceof Error ? err.message : 'Google sign-in failed.';
      this.emit();
      return false;
    }
  }

  async signOutCloud(): Promise<void> {
    await signOut(auth);
  }

  private makeTxId(prefix: string): string {
    const rand = Math.random().toString(36).slice(2, 8);
    return `tx_${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64);
  }

  private appendLedger(kind: CoinTxKind, deltaCoins: number, summary: string, txId?: string) {
    const id = txId ?? this.makeTxId(kind);
    const entry: CoinLedgerRecord = {
      txId: id,
      kind,
      deltaCoins,
      balanceAfter: this.career.coins,
      summary: summary.slice(0, 120),
      createdAtIso: new Date().toISOString(),
      syncedToCloud: false,
    };
    this.ledger = [entry, ...this.ledger.slice(0, 119)];
  }

  /**
   * Idempotent server-authoritative reward claim (rejects duplicate rewardKey).
   */
  claimUniqueReward(
    rewardKey: string,
    kind: CoinTxKind,
    amountFc: number,
    summary: string
  ): boolean {
    const cleanKey = rewardKey.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 72);
    const cleanAmount = Math.max(0, Math.min(2500, Math.round(amountFc)));
    if (cleanAmount <= 0) return false;
    if (this.career.claimedRewardIds.includes(cleanKey)) {
      return false;
    }
    this.career = {
      ...this.career,
      coins: this.career.coins + cleanAmount,
      totalCoinsEarned: this.career.totalCoinsEarned + cleanAmount,
      claimedRewardIds: [...this.career.claimedRewardIds.slice(-119), cleanKey],
    };
    this.appendLedger(kind, cleanAmount, summary);
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return true;
  }

  recordGameplayAction(action: {
    weedsDelta?: number;
    harvestsDelta?: number;
    intrudersDelta?: number;
    rewardId?: string;
    bonusFc?: number;
    summary?: string;
  }) {
    const w = Math.max(0, Math.round(action.weedsDelta ?? 0));
    const h = Math.max(0, Math.round(action.harvestsDelta ?? 0));
    const intr = Math.max(0, Math.round(action.intrudersDelta ?? 0));
    const nextWeeds = this.career.weedsCleared + w;
    const nextHarvests = this.career.cropsHarvested + h;
    const nextIntruders = this.career.intrudersDeterred + intr;

    let earnedFc = 0;
    const rId = action.rewardId?.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 72);
    const alreadyClaimed = rId ? this.career.claimedRewardIds.includes(rId) : false;

    if (!alreadyClaimed) {
      earnedFc = Math.max(
        0,
        Math.min(1200, Math.round(action.bonusFc ?? w * 10 + h * 28 + intr * 40))
      );
    }

    this.career = {
      ...this.career,
      weedsCleared: nextWeeds,
      cropsHarvested: nextHarvests,
      intrudersDeterred: nextIntruders,
      coins: this.career.coins + earnedFc,
      totalCoinsEarned: this.career.totalCoinsEarned + earnedFc,
      claimedRewardIds:
        rId && !alreadyClaimed
          ? [...this.career.claimedRewardIds.slice(-119), rId]
          : this.career.claimedRewardIds,
    };

    if (earnedFc > 0) {
      const kind: CoinTxKind =
        intr > 0 ? 'intruder_deter' : h > 0 ? 'crop_harvest' : 'weed_clear';
      this.appendLedger(
        kind,
        earnedFc,
        action.summary ?? (h > 0 ? `Harvested ${h} crop crate(s)` : w > 0 ? `Cleared ${w} weed(s)` : 'Deterred crop intruder')
      );
    }

    // Evaluate milestone contracts automatically (once per contract ID)
    for (const c of FARM_CONTRACTS) {
      if (this.career.farmStage < c.minStage) continue;
      const claimKey = `contract_${c.id}`;
      if (this.career.claimedRewardIds.includes(claimKey)) continue;
      const metricVal =
        c.metric === 'weedsCleared'
          ? this.career.weedsCleared
          : c.metric === 'cropsHarvested'
          ? this.career.cropsHarvested
          : this.career.intrudersDeterred;
      if (metricVal >= c.targetValue) {
        this.career = {
          ...this.career,
          coins: this.career.coins + c.rewardFc,
          totalCoinsEarned: this.career.totalCoinsEarned + c.rewardFc,
          claimedRewardIds: [...this.career.claimedRewardIds.slice(-119), claimKey],
        };
        this.appendLedger('contract_reward', c.rewardFc, `Contract completed: ${c.title}`);
      }
    }

    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
  }

  buyPart(partId: SnapGridPartId): { ok: boolean; reason?: string } {
    const spec = SNAP_GRID_PART_CATALOG[partId];
    if (!spec) return { ok: false, reason: 'Unknown hardware part.' };
    if (this.career.unlockedParts.includes(partId)) {
      return { ok: true };
    }
    if (this.career.coins < spec.costFc) {
      return {
        ok: false,
        reason: `Need ${spec.costFc} FC (you have ${this.career.coins} FC). Clear weeds or harvest crops to earn more!`,
      };
    }
    this.career = {
      ...this.career,
      coins: this.career.coins - spec.costFc,
      unlockedParts: [...this.career.unlockedParts, partId].slice(0, 64),
    };
    this.appendLedger('part_purchase', -spec.costFc, `Unlocked ${spec.name}`);
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return { ok: true };
  }

  buySupplies(kind: 'seeds' | 'water' | 'repair', qty: number, costFc: number): { ok: boolean; reason?: string } {
    if (this.career.coins < costFc) {
      return { ok: false, reason: `Insufficient Farm Coins (${this.career.coins}/${costFc} FC).` };
    }
    this.career = {
      ...this.career,
      coins: this.career.coins - costFc,
      seedsStock: kind === 'seeds' ? this.career.seedsStock + qty : this.career.seedsStock,
      waterReserveL: kind === 'water' ? this.career.waterReserveL + qty : this.career.waterReserveL,
    };
    this.appendLedger(
      kind === 'repair' ? 'repair' : 'supply_purchase',
      -costFc,
      kind === 'seeds'
        ? `Purchased ${qty} seed packs`
        : kind === 'water'
        ? `Refilled ${qty}L irrigation tank`
        : 'Field rover maintenance & calibration'
    );
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return { ok: true };
  }

  sellCropCrate(cropName: string, priceFc: number): boolean {
    const cleanPrice = Math.max(10, Math.min(250, Math.round(priceFc)));
    this.career = {
      ...this.career,
      cropsHarvested: this.career.cropsHarvested + 1,
      coins: this.career.coins + cleanPrice,
      totalCoinsEarned: this.career.totalCoinsEarned + cleanPrice,
    };
    this.appendLedger('crop_sale', cleanPrice, `Sold ${cropName} crate at Farm Market`);
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return true;
  }

  unlockNextStage(): { ok: boolean; reason?: string; unlockedStage?: number } {
    const next = getNextFarmStageSpec(this.career.farmStage);
    if (!next) return { ok: false, reason: 'All 5 industrial farm stages are already unlocked.' };
    if (this.career.weedsCleared < next.requiredWeeds) {
      return {
        ok: false,
        reason: `Clear ${next.requiredWeeds - this.career.weedsCleared} more weeds to qualify for Stage ${next.stage}.`,
      };
    }
    if (this.career.cropsHarvested < next.requiredHarvests) {
      return {
        ok: false,
        reason: `Harvest ${next.requiredHarvests - this.career.cropsHarvested} more crop crates for Stage ${next.stage}.`,
      };
    }
    if (this.career.intrudersDeterred < next.requiredIntruders) {
      return {
        ok: false,
        reason: `Deter ${next.requiredIntruders - this.career.intrudersDeterred} more border intruders for Stage ${next.stage}.`,
      };
    }
    if (this.career.coins < next.unlockCostFc) {
      return {
        ok: false,
        reason: `Need ${next.unlockCostFc} FC (have ${this.career.coins} FC) to purchase land deed.`,
      };
    }

    const netDelta = -next.unlockCostFc + next.completionBonusFc;
    this.career = {
      ...this.career,
      farmStage: next.stage,
      coins: Math.max(0, this.career.coins + netDelta),
      totalCoinsEarned: this.career.totalCoinsEarned + next.completionBonusFc,
    };
    this.appendLedger('stage_unlock', -next.unlockCostFc, `Land expansion deed: ${next.title}`);
    if (next.completionBonusFc > 0) {
      this.appendLedger('contract_reward', next.completionBonusFc, `Expansion grant: ${next.title}`);
    }
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return { ok: true, unlockedStage: next.stage };
  }

  establishRegionFarm(
    regionId: AgriRegionId
  ): { ok: boolean; alreadyEstablished?: boolean; costFc?: number; reason?: string } {
    const spec = AGRICULTURAL_REGIONS[regionId];
    if (!spec) return { ok: false, reason: 'Unknown agricultural biome region.' };

    const already = this.career.establishedRegions.includes(regionId);
    if (already) {
      if (this.career.activeRegion !== regionId) {
        this.career = { ...this.career, activeRegion: regionId };
        this.persistLocal();
        this.scheduleCloudSync();
        this.emit();
      }
      return { ok: true, alreadyEstablished: true, costFc: 0 };
    }

    if (this.career.coins < spec.establishCostFc) {
      return {
        ok: false,
        reason: `Need ${spec.establishCostFc} FC (you have ${this.career.coins} FC) to establish a farm in ${spec.name}.`,
      };
    }

    const token = `established_farm_${regionId}`;
    const nextClaimed = this.career.claimedRewardIds.includes(token)
      ? this.career.claimedRewardIds
      : [...this.career.claimedRewardIds.slice(-119), token];
    const nextRegions = deriveEstablishedRegions(
      [...this.career.establishedRegions, regionId],
      nextClaimed,
      regionId
    );

    this.career = {
      ...this.career,
      coins: Math.max(0, this.career.coins - spec.establishCostFc),
      activeRegion: regionId,
      establishedRegions: nextRegions,
      claimedRewardIds: nextClaimed,
    };
    if (spec.establishCostFc > 0) {
      this.appendLedger(
        'stage_unlock',
        -spec.establishCostFc,
        `Established farm estate in ${spec.name} (${spec.elevationM}m · pH ${spec.soilPh.toFixed(1)})`
      );
    }
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return { ok: true, alreadyEstablished: false, costFc: spec.establishCostFc };
  }

  setEnvironment(patch: {
    region?: AgriRegionId;
    season?: AgriSeasonId;
    hazard?: EnvironmentalHazardId;
    modifiers?: Partial<BiomeAdjustmentModifiers>;
  }) {
    const nextRegion = patch.region ?? this.career.activeRegion;
    const token = `established_farm_${nextRegion}`;
    const nextClaimed =
      patch.region && !this.career.claimedRewardIds.includes(token)
        ? [...this.career.claimedRewardIds.slice(-119), token]
        : this.career.claimedRewardIds;
    const nextRegions = deriveEstablishedRegions(
      this.career.establishedRegions,
      nextClaimed,
      nextRegion
    );
    this.career = {
      ...this.career,
      activeRegion: nextRegion,
      activeSeason: patch.season ?? this.career.activeSeason,
      activeHazard: patch.hazard ?? this.career.activeHazard,
      biomeModifiers: patch.modifiers
        ? { ...this.career.biomeModifiers, ...patch.modifiers }
        : patch.region && patch.region !== this.career.activeRegion
        ? { ...DEFAULT_BIOME_MODIFIERS }
        : this.career.biomeModifiers,
      establishedRegions: nextRegions,
      claimedRewardIds: nextClaimed,
    };
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
  }

  setBiomeModifiers(patch: Partial<BiomeAdjustmentModifiers>) {
    this.career = {
      ...this.career,
      biomeModifiers: {
        ...this.career.biomeModifiers,
        ...patch,
      },
    };
    this.persistLocal();
    this.emit();
  }

  resetBiomeModifiers() {
    this.career = {
      ...this.career,
      biomeModifiers: { ...DEFAULT_BIOME_MODIFIERS },
    };
    this.persistLocal();
    this.emit();
  }

  applyBiomeFieldAction(
    action: 'irrigate_surge' | 'amend_lime' | 'amend_sulfur' | 'drainage_trench'
  ): { ok: boolean; summary?: string; costFc?: number; reason?: string } {
    const cur = this.career.biomeModifiers;
    if (action === 'irrigate_surge') {
      const hasWater = this.career.waterReserveL >= 40;
      const costFc = hasWater ? 10 : 18;
      if (this.career.coins < costFc) {
        return { ok: false, reason: `Need ${costFc} FC for drip irrigation surge.` };
      }
      this.career = {
        ...this.career,
        coins: this.career.coins - costFc,
        waterReserveL: hasWater ? this.career.waterReserveL - 40 : this.career.waterReserveL,
        biomeModifiers: {
          ...cur,
          rainfallOffsetMmHr: Math.min(35, cur.rainfallOffsetMmHr + 4),
          irrigationBoostPct: Math.min(40, cur.irrigationBoostPct + 14),
        },
      };
      const summary = `Irrigated plot (+14% soil moisture, +4 mm/h eq.)`;
      this.appendLedger('supply_purchase', -costFc, summary);
      this.persistLocal();
      this.scheduleCloudSync();
      this.emit();
      return { ok: true, summary, costFc };
    }

    if (action === 'amend_lime') {
      const costFc = 20;
      if (this.career.coins < costFc) {
        return { ok: false, reason: `Need ${costFc} FC for agricultural lime amendment.` };
      }
      this.career = {
        ...this.career,
        coins: this.career.coins - costFc,
        biomeModifiers: {
          ...cur,
          phOffset: Number(Math.min(2.0, cur.phOffset + 0.5).toFixed(1)),
        },
      };
      const summary = `Applied agricultural lime (+0.5 soil pH)`;
      this.appendLedger('supply_purchase', -costFc, summary);
      this.persistLocal();
      this.scheduleCloudSync();
      this.emit();
      return { ok: true, summary, costFc };
    }

    if (action === 'amend_sulfur') {
      const costFc = 20;
      if (this.career.coins < costFc) {
        return { ok: false, reason: `Need ${costFc} FC for elemental sulfur amendment.` };
      }
      this.career = {
        ...this.career,
        coins: this.career.coins - costFc,
        biomeModifiers: {
          ...cur,
          phOffset: Number(Math.max(-2.0, cur.phOffset - 0.5).toFixed(1)),
        },
      };
      const summary = `Applied elemental sulfur (-0.5 soil pH)`;
      this.appendLedger('supply_purchase', -costFc, summary);
      this.persistLocal();
      this.scheduleCloudSync();
      this.emit();
      return { ok: true, summary, costFc };
    }

    // drainage_trench
    const costFc = 24;
    if (this.career.coins < costFc) {
      return { ok: false, reason: `Need ${costFc} FC to cut storm drainage trenches.` };
    }
    this.career = {
      ...this.career,
      coins: this.career.coins - costFc,
      biomeModifiers: {
        ...cur,
        rainfallOffsetMmHr: Math.max(-35, cur.rainfallOffsetMmHr - 16),
        irrigationBoostPct: Math.max(-30, cur.irrigationBoostPct - 18),
      },
    };
    const summary = `Cut drainage trench (-16 mm/h runoff, -18% excess mud moisture)`;
    this.appendLedger('supply_purchase', -costFc, summary);
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
    return { ok: true, summary, costFc };
  }

  selectActiveBotDesign(designId: string) {
    if (!this.designs.some((d) => d.designId === designId)) return;
    this.career = { ...this.career, activeBotDesignId: designId };
    this.persistLocal();
    this.scheduleCloudSync();
    this.emit();
  }

  saveBotDesign(design: SavedBotDesign): SavedBotDesign {
    const cleanId = design.designId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64) || 'design_custom_1';
    const revisionSha256 = computeDesignRevisionHash(design.blocks, design.circuit, design.graph);
    const physics = solveSnapGridEngineering(design.blocks);

    // Maintain MechaCAD verification ONLY if existing report matches exact revision hash!
    const mechacadStatus: MechaCadVerificationStatus =
      design.mechacadReport &&
      design.mechacadReport.revisionSha256 === revisionSha256 &&
      design.mechacadReport.drcPassed &&
      design.mechacadReport.ercPassed
        ? 'verified_matching_revision'
        : 'unverified';

    const saved: SavedBotDesign = {
      ...design,
      designId: cleanId,
      name: design.name.trim().slice(0, 64) || 'Custom Rover',
      revisionSha256,
      mechacadStatus,
      totalMassKg: physics.totalMassKg,
      powerDrawW: physics.continuousPowerDrawW,
      updatedAtIso: new Date().toISOString(),
    };

    const idx = this.designs.findIndex((d) => d.designId === cleanId);
    if (idx >= 0) {
      this.designs = this.designs.map((d, i) => (i === idx ? saved : d));
    } else {
      this.designs = [saved, ...this.designs.slice(0, 23)];
    }

    this.career = { ...this.career, activeBotDesignId: cleanId };
    this.persistLocal();
    this.emit();

    const user = auth.currentUser;
    if (user && user.emailVerified) {
      void this.pushBotDesignToCloud(user, saved);
    }
    return saved;
  }

  duplicateBotDesign(sourceDesignId: string): SavedBotDesign | null {
    const src = this.designs.find((d) => d.designId === sourceDesignId);
    if (!src) return null;
    const copyId = `design_${Date.now().toString(36)}`;
    return this.saveBotDesign({
      ...src,
      designId: copyId,
      name: `${src.name.slice(0, 52)} (Copy)`,
      deployedToFarm: false,
      mechacadReport: null,
      mechacadStatus: 'unverified',
    });
  }

  private scheduleCloudSync() {
    if (typeof window === 'undefined') return;
    if (this.syncTimer !== null) {
      window.clearTimeout(this.syncTimer);
    }
    this.syncTimer = window.setTimeout(() => {
      this.syncTimer = null;
      const user = auth.currentUser;
      if (user && user.emailVerified) {
        void this.pushCareerAndLedgerToCloud(user);
      }
    }, 1500);
  }

  async reconcileWithCloud(user: User): Promise<void> {
    if (!user.emailVerified) {
      this.syncStatus = {
        ...this.syncStatus,
        lastSyncNote: 'Verify Google email to enable Firestore sync',
      };
      this.emit();
      return;
    }

    this.syncStatus = { ...this.syncStatus, syncing: true, lastSyncNote: 'Syncing with Firebase...' };
    this.emit();

    try {
      const profileRef = doc(db, 'users', user.uid, 'careerProfiles', 'main');
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const remote = snap.data() as Partial<CareerState>;
        // Merge offline progress conservatively: take max stage, union parts & claimed rewards
        const unionParts = Array.from(
          new Set([
            ...this.career.unlockedParts,
            ...(Array.isArray(remote.unlockedParts)
              ? remote.unlockedParts.filter((id): id is SnapGridPartId => id in SNAP_GRID_PART_CATALOG)
              : []),
          ])
        ).slice(0, 64);
        const unionRewards = Array.from(
          new Set([
            ...this.career.claimedRewardIds,
            ...(Array.isArray(remote.claimedRewardIds) ? remote.claimedRewardIds : []),
          ])
        ).slice(-120);

        const unionEstablished = deriveEstablishedRegions(
          this.career.establishedRegions,
          unionRewards,
          this.career.activeRegion
        );
        this.career = {
          ...this.career,
          farmStage: Math.max(
            this.career.farmStage,
            typeof remote.farmStage === 'number' ? remote.farmStage : 1
          ) as FarmStageNumber,
          coins: Math.max(this.career.coins, typeof remote.coins === 'number' ? remote.coins : 0),
          totalCoinsEarned: Math.max(
            this.career.totalCoinsEarned,
            typeof remote.totalCoinsEarned === 'number' ? remote.totalCoinsEarned : 0
          ),
          establishedRegions: unionEstablished,
          weedsCleared: Math.max(this.career.weedsCleared, Number(remote.weedsCleared ?? 0)),
          cropsHarvested: Math.max(this.career.cropsHarvested, Number(remote.cropsHarvested ?? 0)),
          intrudersDeterred: Math.max(
            this.career.intrudersDeterred,
            Number(remote.intrudersDeterred ?? 0)
          ),
          unlockedParts: unionParts,
          claimedRewardIds: unionRewards,
        };
      }

      // Load saved designs from Firestore
      const designsQ = query(
        collection(db, 'users', user.uid, 'botDesigns'),
        where('ownerId', '==', user.uid),
        orderBy('updatedAt', 'desc'),
        limit(20)
      );
      const designSnaps = await getDocs(designsQ);
      const mergedMap = new Map<string, SavedBotDesign>();
      for (const d of this.designs) mergedMap.set(d.designId, d);
      designSnaps.forEach((docSnap) => {
        const data = docSnap.data();
        try {
          const blocks = JSON.parse(String(data.blocksJson)) as SnapGridBlock[];
          const graph = JSON.parse(String(data.graphJson)) as BotLogicGraph;
          const circuit = JSON.parse(String(data.circuitJson)) as CircuitSchematicConfig;
          const record: SavedBotDesign = {
            designId: String(data.designId),
            name: String(data.name),
            regionTag: data.regionTag as AgriRegionId,
            blocks,
            graph,
            circuit,
            revisionSha256: String(data.revisionSha256),
            mechacadStatus:
              data.mechacadStatus === 'verified_matching_revision'
                ? 'verified_matching_revision'
                : 'unverified',
            mechacadReport: null,
            totalMassKg: Number(data.totalMassKg ?? 0),
            powerDrawW: Number(data.powerDrawW ?? 0),
            deployedToFarm: Boolean(data.deployedToFarm),
            updatedAtIso: new Date().toISOString(),
          };
          mergedMap.set(record.designId, record);
        } catch {
          // skip malformed cloud entry
        }
      });
      this.designs = Array.from(mergedMap.values()).slice(0, 24);

      await this.pushCareerAndLedgerToCloud(user);
      for (const d of this.designs.slice(0, 6)) {
        await this.pushBotDesignToCloud(user, d);
      }

      this.career.lastSyncedAtIso = new Date().toISOString();
      this.career.cloudError = null;
      this.persistLocal();
      this.syncStatus = {
        ...this.syncStatus,
        syncing: false,
        lastSyncNote: `Synced to Firebase (${new Date().toLocaleTimeString()})`,
      };
      this.emit();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firebase sync unavailable';
      this.career.cloudError = msg;
      this.syncStatus = {
        ...this.syncStatus,
        syncing: false,
        lastSyncNote: 'Offline / Pending Firestore sync',
      };
      this.emit();
    }
  }

  private async pushCareerAndLedgerToCloud(user: User): Promise<void> {
    const profilePath = `users/${user.uid}/careerProfiles/main`;
    try {
      const profileRef = doc(db, 'users', user.uid, 'careerProfiles', 'main');
      const existingSnap = await getDoc(profileRef);
      const payload = {
        ownerId: user.uid,
        coins: Math.max(0, Math.round(this.career.coins)),
        totalCoinsEarned: Math.max(0, Math.round(this.career.totalCoinsEarned)),
        farmStage: this.career.farmStage,
        activeRegion: this.career.activeRegion,
        activeSeason: this.career.activeSeason,
        weedsCleared: this.career.weedsCleared,
        cropsHarvested: this.career.cropsHarvested,
        intrudersDeterred: this.career.intrudersDeterred,
        seedsStock: this.career.seedsStock,
        waterReserveL: this.career.waterReserveL,
        unlockedParts: this.career.unlockedParts.slice(0, 64),
        claimedRewardIds: this.career.claimedRewardIds.slice(-120),
        activeBotDesignId: this.career.activeBotDesignId,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, payload, { merge: true });

      const unsynced = this.ledger.filter((tx) => !tx.syncedToCloud).slice(0, 12);
      for (const tx of unsynced) {
        const txPath = `users/${user.uid}/coinLedger/${tx.txId}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'coinLedger', tx.txId), {
            ownerId: user.uid,
            txId: tx.txId,
            kind: tx.kind,
            deltaCoins: tx.deltaCoins,
            balanceAfter: tx.balanceAfter,
            summary: tx.summary,
            createdAt: serverTimestamp(),
          });
          tx.syncedToCloud = true;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, txPath);
        }
      }
      this.persistLocal();
    } catch (err) {
      // Do not throw unhandled rejection in background debounce; surface cleanly in career.cloudError
      this.career.cloudError = err instanceof Error ? err.message : 'Cloud sync skipped';
      this.emit();
    }
  }

  private async pushBotDesignToCloud(user: User, design: SavedBotDesign): Promise<void> {
    const path = `users/${user.uid}/botDesigns/${design.designId}`;
    try {
      const ref = doc(db, 'users', user.uid, 'botDesigns', design.designId);
      const snap = await getDoc(ref);
      await setDoc(ref, {
        ownerId: user.uid,
        designId: design.designId,
        name: design.name.slice(0, 64),
        regionTag: design.regionTag,
        blocksJson: JSON.stringify(design.blocks).slice(0, 32768),
        graphJson: JSON.stringify(design.graph).slice(0, 32768),
        circuitJson: JSON.stringify(design.circuit).slice(0, 16384),
        revisionSha256: design.revisionSha256.slice(0, 64),
        mechacadStatus:
          design.mechacadStatus === 'verified_matching_revision'
            ? 'verified_matching_revision'
            : 'unverified',
        totalMassKg: design.totalMassKg,
        powerDrawW: design.powerDrawW,
        deployedToFarm: design.deployedToFarm,
        createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      this.career.cloudError =
        err instanceof Error ? err.message : `Failed saving ${path} to Firestore.`;
      this.emit();
    }
  }

  getStageProgress() {
    const currentSpec = getFarmStageSpec(this.career.farmStage);
    const nextSpec = getNextFarmStageSpec(this.career.farmStage);
    return { currentSpec, nextSpec };
  }
}

export const careerEconomyStore = new CareerEconomyStore();
