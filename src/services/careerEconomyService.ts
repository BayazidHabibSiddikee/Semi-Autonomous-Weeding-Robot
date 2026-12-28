import { applyCropCare, isCropReady, isUnlockedCropPlot, normalizeCropBatches, type CropBatches, type CropCareCommand } from '../game/cropCare';
import { getCareerCheck, normalizeCareerChecks } from '../game/careerChecks';
import { recordProductMetric } from './productMetrics';
import { isCloudBotDesign } from '../game/cloudBotDesignValidation';
import { mergeBotDesigns } from '../game/mergeBotDesigns';
import { createCareerArchive, downloadCareerArchive, listCareerArchives, readCareerArchive, storeCareerArchive } from '../game/careerArchive';
import type { VerifiedRobotMode } from '../game/verifiedRobot';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  EnvironmentalHazardId,
  estimateFarmMonthlyBill,
  FARM_CONTRACTS,
  FARM_COUNTRY_ECONOMIES,
  FarmCountryId,
  FarmStageNumber,
  getFarmStageSpec,
  getFarmStageCareerPrerequisite,
  getNextCareerLevel,
  getNextFarmStageSpec,
} from '../game/farmCareerCatalog';
import {
  BotLogicGraph,
  auditCareerProgramGraph,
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
  getSnapGridPartMinStage,
  solveSnapGridEngineering,
} from '../game/snapGridBuilderEngine';
import { auth, googleProvider } from '../lib/firebaseApp';
import { CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import { CropFieldId } from '../game/types';
import type { VerifiedPlotId } from '../game/verifiedFieldPhysics';
import type {
  CareerEconomyCommand,
  CareerEconomyResponse,
} from './careerEconomyApi';

export const STARTER_FARM_COINS = 350;
const CAREER_STORAGE_KEY = 'agrifarma_career_state_v1';
const DESIGNS_STORAGE_KEY = 'agrifarma_bot_designs_v1';
const LEDGER_STORAGE_KEY = 'agrifarma_coin_ledger_v1';
const SERVER_ACTIONS_STORAGE_KEY = 'agrifarma_server_actions_v1';
const CLOUD_CHECKPOINT_KEY = 'agrifarma_cloud_checkpoint_v1';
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
  | 'repair'
  | 'farm_expense'
  | 'career_level_reward'
  | 'crop_care'
  | 'career_check'
  | 'building_purchase';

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
  villageShed?: boolean;
  villageShedLocation?: 'east' | 'west' | 'south';
  villageShedName?: string;
  villageShedRoof?: 'red' | 'green' | 'blue';
  coins: number;
  totalCoinsEarned: number;
  farmStage: FarmStageNumber;
  careerLevel: number;
  passedCareerChecks: number[];
  activeRegion: AgriRegionId;
  countryId: FarmCountryId;
  farmMonth: number;
  produceCrates: number;
  cropInventory: Record<CropFieldId, number>;
  monthlySalesFc: number;
  totalCropSalesFc: number;
  expenseArrearsFc: number;
  activeSeason: AgriSeasonId;
  activeHazard: EnvironmentalHazardId;
  establishedRegions: AgriRegionId[];
  weedsCleared: number;
  cropsHarvested: number;
  cropsSold: number;
  intrudersDeterred: number;
  seedsStock: number;
  waterReserveL: number;
  cropBatches: CropBatches;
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

function normalizeCropInventory(value: unknown, legacyTotal = 0): Record<CropFieldId, number> {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const inventory = Object.fromEntries(
    (Object.keys(CROP_FIELD_BY_ID) as CropFieldId[]).map((cropId) => [
      cropId,
      Math.max(0, Math.round(Number(source[cropId] ?? 0))),
    ])
  ) as Record<CropFieldId, number>;
  if (!value && legacyTotal > 0) inventory.tomato = Math.max(0, Math.round(legacyTotal));
  return inventory;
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
    villageShed: false,
    coins: STARTER_FARM_COINS,
    totalCoinsEarned: STARTER_FARM_COINS,
    farmStage: 1,
    careerLevel: 1,
    passedCareerChecks: [],
    activeRegion: 'temperate',
    countryId: 'bangladesh',
    farmMonth: 1,
    produceCrates: 0,
    cropInventory: normalizeCropInventory(null),
    monthlySalesFc: 0,
    totalCropSalesFc: 0,
    expenseArrearsFc: 0,
    activeSeason: 'spring',
    activeHazard: 'normal',
    establishedRegions: ['temperate'],
    weedsCleared: 0,
    cropsHarvested: 0,
    cropsSold: 0,
    intrudersDeterred: 0,
    seedsStock: 24,
    waterReserveL: 450,
    cropBatches: {},
    unlockedParts: getStarterUnlockedParts(),
    claimedRewardIds: ['starter_grant_v1', 'established_farm_temperate'],
    activeBotDesignId: 'design_starter_mk1',
    lastSyncedAtIso: null,
    cloudError: null,
  };
}

const SERVER_ECONOMY_ENABLED = import.meta.env.VITE_SERVER_ECONOMY_ENABLED === 'true';

function careerCheckpoint(career: CareerState): string {
  const { coins, totalCoinsEarned, farmStage, careerLevel, activeRegion, countryId, farmMonth,
    cropInventory, produceCrates, monthlySalesFc, totalCropSalesFc, expenseArrearsFc, weedsCleared,
    cropsHarvested, cropsSold, intrudersDeterred, seedsStock, waterReserveL } = career;
  const state = { coins, totalCoinsEarned, farmStage, careerLevel, activeRegion, countryId, farmMonth,
    cropInventory, produceCrates, monthlySalesFc, totalCropSalesFc, expenseArrearsFc, weedsCleared,
    cropsHarvested, cropsSold, intrudersDeterred, seedsStock, waterReserveL: Math.round(waterReserveL),
    ...(career.villageShed ? {villageShed:true,villageShedLocation:career.villageShedLocation ?? 'east',villageShedName:career.villageShedName ?? 'Supplies',villageShedRoof:career.villageShedRoof ?? 'red'} : {}),
    cropBatches:career.cropBatches, passedCareerChecks:career.passedCareerChecks, unlockedParts: [...career.unlockedParts].sort(), claimedRewardIds: [...career.claimedRewardIds].sort() };
  return JSON.stringify(state, (key, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);
}

function matchesCloudCheckpoint(career: CareerState, uid: string): boolean {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CLOUD_CHECKPOINT_KEY) ?? 'null');
    if (saved?.uid !== uid || typeof saved.state !== 'string') return false;
    const current=careerCheckpoint(career);
    if (saved.state===current) return true;
    // Checkpoints created before crop care existed had no cropBatches field.
    if (Object.keys(career.cropBatches).length===0 || career.passedCareerChecks.length===0) {
      const legacy=JSON.parse(current) as Record<string,unknown>;
      if (Object.keys(career.cropBatches).length===0) delete legacy.cropBatches;
      if (career.passedCareerChecks.length===0) delete legacy.passedCareerChecks;
      if (saved.state===JSON.stringify(legacy)) return true;
      const withoutChecks={...JSON.parse(current)};
      if (career.passedCareerChecks.length===0) delete withoutChecks.passedCareerChecks;
      return saved.state===JSON.stringify(withoutChecks);
    }
    return false;
  } catch { return false; }
}


function newCareerEconomyActionId(): string {
  return globalThis.crypto.randomUUID();
}

function isPristineCareer(career: CareerState): boolean {
  const starter = createDefaultCareerState();
  return !career.villageShed && career.coins === starter.coins
    && career.totalCoinsEarned === starter.totalCoinsEarned
    && career.farmStage === starter.farmStage
    && career.careerLevel === starter.careerLevel
    && career.activeRegion === starter.activeRegion
    && career.countryId === starter.countryId
    && career.farmMonth === starter.farmMonth
    && career.produceCrates === 0
    && career.weedsCleared === 0
    && career.cropsHarvested === 0
    && career.cropsSold === 0
    && career.intrudersDeterred === 0
    && career.monthlySalesFc === 0
    && career.totalCropSalesFc === 0
    && career.expenseArrearsFc === 0
    && career.seedsStock === starter.seedsStock
    && career.waterReserveL === starter.waterReserveL
    && Object.keys(career.cropBatches).length === 0
    && career.passedCareerChecks.length === 0
    && Object.values(career.cropInventory).every((count) => count === 0)
    && career.unlockedParts.join('|') === starter.unlockedParts.join('|')
    && career.claimedRewardIds.join('|') === starter.claimedRewardIds.join('|');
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

// Keep claims for weeds on active plots, even when the ordinary reward history is full.
function retainedRewardIds(ids: string[], batches: CropBatches, recent = 120): string[] {
  const active = new Set(Object.values(batches).flatMap(batch =>
    Array.from({length:5}, (_, i) => `village_weed_${batch.id.slice(0,48)}_${i}`)));
  const keep = ids.filter(id=>active.has(id));
  return Array.from(new Set([...keep,...ids.slice(-recent)]));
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
      ? retainedRewardIds(parsed.claimedRewardIds.filter((id): id is string => typeof id === 'string'),normalizeCropBatches(parsed.cropBatches))
      : ['starter_grant_v1', 'established_farm_temperate'];
    const establishedRegions = deriveEstablishedRegions(
      parsed.establishedRegions,
      claimedRewardIds,
      activeRegion
    );

    return {
      villageShed: parsed.villageShed === true,
      villageShedName: typeof parsed.villageShedName === 'string' ? parsed.villageShedName.trim().slice(0,18) || 'Supplies' : 'Supplies',
      villageShedRoof: parsed.villageShedRoof === 'blue' || parsed.villageShedRoof === 'green' ? parsed.villageShedRoof : 'red',
      villageShedLocation: parsed.villageShedLocation === 'west' || parsed.villageShedLocation === 'south' ? parsed.villageShedLocation : 'east',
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
      careerLevel: Math.max(
        parsed.farmStage === 2 ? 3 : parsed.farmStage === 3 ? 5 : parsed.farmStage === 4 ? 7 : parsed.farmStage === 5 ? 9 : 1,
        Math.min(10, Math.max(1, Math.round(Number(parsed.careerLevel ?? 1))))
      ),
      passedCareerChecks: normalizeCareerChecks(parsed.passedCareerChecks),
      activeRegion,
      countryId:
        typeof parsed.countryId === 'string' && parsed.countryId in FARM_COUNTRY_ECONOMIES
          ? (parsed.countryId as FarmCountryId)
          : fallback.countryId,
      farmMonth: Math.max(1, Math.round(Number(parsed.farmMonth ?? fallback.farmMonth))),
      produceCrates: Math.max(0, Math.round(Number(parsed.produceCrates ?? 0))),
      cropInventory: normalizeCropInventory(parsed.cropInventory, Number(parsed.produceCrates ?? 0)),
      monthlySalesFc: Math.max(0, Math.round(Number(parsed.monthlySalesFc ?? 0))),
      totalCropSalesFc: Math.max(0, Math.round(Number(parsed.totalCropSalesFc ?? 0))),
      expenseArrearsFc: Math.max(0, Math.round(Number(parsed.expenseArrearsFc ?? 0))),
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
      establishedRegions,
      weedsCleared: Math.max(0, Math.round(Number(parsed.weedsCleared ?? 0))),
      cropsHarvested: Math.max(0, Math.round(Number(parsed.cropsHarvested ?? 0))),
      cropsSold: Math.max(0, Math.round(Number(parsed.cropsSold ?? 0))),
      intrudersDeterred: Math.max(0, Math.round(Number(parsed.intrudersDeterred ?? 0))),
      seedsStock: Math.max(0, Math.round(Number(parsed.seedsStock ?? fallback.seedsStock))),
      waterReserveL: Math.max(0, Math.round(Number(parsed.waterReserveL ?? fallback.waterReserveL))),
      cropBatches: normalizeCropBatches(parsed.cropBatches),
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

export class CareerEconomyStore {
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
  private authInitialized = false;
  private serverCareerReady = false;
  private pendingCloudMigration: { uid: string; profile: Record<string, unknown> } | null = null;
  private migrationInFlight = false;
  private cloudCareerIssue: string | null = null;
  private careerArchives: Array<{ key: string; createdAt: string }> = (() => {
    try { return typeof window === 'undefined' ? [] : listCareerArchives(window.localStorage); }
    catch { return []; }
  })();
  private serverCareerOwnerUid: string | null = null;
  private serverCommandQueue: Promise<void> = Promise.resolve();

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
        lastSyncNote: user
          ? `Signed in as ${user.email ?? 'Player'} · career stays on this device`
          : 'Local career save active (sign in to sync designs)',
      };
      this.serverCareerReady = false;
      this.serverCareerOwnerUid = null;
      this.pendingCloudMigration = null;
      this.cloudCareerIssue = null;
      this.emit();
      if (user) {
        void this.reconcileWithCloud(user);
      }
    });
  }

  private updatePendingCount() {
    this.syncStatus = {
      ...this.syncStatus,
      // Local-only entries are not a cloud queue; server-confirmed entries are
      // marked synced as they are committed.
      pendingTransactions: 0,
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

  private adoptServerProfile(profile: Record<string, unknown>) {
    const activeRegion = typeof profile.activeRegion === 'string'
      && ALL_REGION_IDS.includes(profile.activeRegion as AgriRegionId)
      ? profile.activeRegion as AgriRegionId
      : this.career.activeRegion;
    const countryId = typeof profile.countryId === 'string'
      && profile.countryId in FARM_COUNTRY_ECONOMIES
      ? profile.countryId as FarmCountryId
      : this.career.countryId;
    const cropInventory = normalizeCropInventory(profile.cropInventory, Number(profile.produceCrates ?? 0));
    const validParts = Array.isArray(profile.unlockedParts)
      ? profile.unlockedParts.filter((part): part is SnapGridPartId => typeof part === 'string' && part in SNAP_GRID_PART_CATALOG)
      : this.career.unlockedParts;
    const claimedRewardIds = Array.isArray(profile.claimedRewardIds)
      ? profile.claimedRewardIds.filter((id): id is string => typeof id === 'string').slice(-120)
      : this.career.claimedRewardIds;
    this.career = {
      ...this.career,
      coins: Math.max(0, Math.floor(Number(profile.coins ?? 0))),
      totalCoinsEarned: Math.max(0, Math.floor(Number(profile.totalCoinsEarned ?? 0))),
      farmStage: Math.max(1, Math.min(5, Math.floor(Number(profile.farmStage ?? 1)))) as FarmStageNumber,
      careerLevel: Math.max(1, Math.min(10, Math.floor(Number(profile.careerLevel ?? 1)))),
      passedCareerChecks: normalizeCareerChecks(profile.passedCareerChecks),
      activeRegion,
      countryId,
      farmMonth: Math.max(1, Math.floor(Number(profile.farmMonth ?? 1))),
      produceCrates: Object.values(cropInventory).reduce((sum, value) => sum + value, 0),
      cropInventory,
      monthlySalesFc: Math.max(0, Math.floor(Number(profile.monthlySalesFc ?? 0))),
      totalCropSalesFc: Math.max(0, Math.floor(Number(profile.totalCropSalesFc ?? 0))),
      expenseArrearsFc: Math.max(0, Math.floor(Number(profile.expenseArrearsFc ?? 0))),
      weedsCleared: Math.max(0, Math.floor(Number(profile.weedsCleared ?? 0))),
      cropsHarvested: Math.max(0, Math.floor(Number(profile.cropsHarvested ?? 0))),
      cropsSold: Math.max(0, Math.floor(Number(profile.cropsSold ?? 0))),
      intrudersDeterred: Math.max(0, Math.floor(Number(profile.intrudersDeterred ?? 0))),
      seedsStock: Math.max(0, Math.floor(Number(profile.seedsStock ?? 0))),
      waterReserveL: Math.max(0, Number(profile.waterReserveL ?? 0)),
      cropBatches: normalizeCropBatches(profile.cropBatches),
      unlockedParts: validParts,
      claimedRewardIds,
      establishedRegions: deriveEstablishedRegions(undefined, claimedRewardIds, activeRegion),
      lastSyncedAtIso: new Date().toISOString(),
      cloudError: null,
    };
  }

  private saveCloudCheckpoint(uid: string) {
    try { window.localStorage.setItem(CLOUD_CHECKPOINT_KEY, JSON.stringify({ uid, state: careerCheckpoint(this.career) })); }
    catch { /* Cloud remains authoritative when browser storage is unavailable. */ }
  }

  private migrationPreview(profile: Record<string, unknown>) {
    return { level:Number(profile.careerLevel ?? 1), stage:Number(profile.farmStage ?? 1), coins:Number(profile.coins ?? 0) };
  }

  downloadLocalCareerBackup() {
    downloadCareerArchive(createCareerArchive(this.career,this.designs,this.ledger));
  }

  downloadArchivedCareer(key: string) {
    downloadCareerArchive(readCareerArchive(window.localStorage,key));
  }

  deleteArchivedCareer(key: string) {
    readCareerArchive(window.localStorage,key);
    window.localStorage.removeItem(key);
    this.careerArchives = listCareerArchives(window.localStorage);
    this.emit();
  }

  /** The caller must obtain explicit confirmation before invoking this transition. */
  async switchToVerifiedCloudCareer(): Promise<void> {
    const pending = this.pendingCloudMigration;
    const uid = auth.currentUser?.uid;
    if (!SERVER_ECONOMY_ENABLED || !pending || !uid || uid !== pending.uid || !auth.currentUser?.emailVerified) {
      throw new Error('Sign in with the verified account that owns the cloud career.');
    }
    if (this.migrationInFlight) throw new Error('A career switch is already in progress.');
    this.migrationInFlight = true;
    try {
      const { callCareerEconomy } = await import('./careerEconomyApi');
      const fresh = await callCareerEconomy({ command:'bootstrap' });
      if (auth.currentUser?.uid !== uid || this.pendingCloudMigration !== pending) {
        throw new Error('The account changed. Review the career again.');
      }
      if (fresh.profile.economySchemaVersion !== 2 || fresh.profile.ownerId !== uid) throw new Error('The secure cloud profile is unavailable.');
      if (JSON.stringify(fresh.profile) !== JSON.stringify(pending.profile)) {
        this.pendingCloudMigration = { uid, profile:fresh.profile };
        this.emit();
        throw new Error('The cloud career changed. Review the updated values and confirm again.');
      }
      // Store the complete local save before changing any active state.
      const archive = createCareerArchive(this.career,this.designs,this.ledger);
      storeCareerArchive(window.localStorage,archive,globalThis.crypto.randomUUID());
      this.careerArchives = listCareerArchives(window.localStorage);
      this.adoptServerProfile(fresh.profile);
      this.saveCloudCheckpoint(uid);
      this.serverCareerOwnerUid = uid;
      this.serverCareerReady = true;
      this.pendingCloudMigration = null;
      this.ledger = [];
      this.persistLocal();
      this.syncStatus = { ...this.syncStatus, lastSyncNote:'Local career archived; secure cloud career active' };
      this.emit();
    } finally { this.migrationInFlight = false; }
  }

  async prepareVerifiedRobot(designId: string) {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || user.uid !== this.serverCareerOwnerUid) throw new Error('Connect your verified career first.');
    const design = this.designs.find(d => d.designId === designId);
    if (!design) throw new Error('Robot design not found.');
    if (JSON.stringify(design.blocks).length > 32768 || JSON.stringify(design.graph).length > 32768) throw new Error('Robot design exceeds the cloud size limit.');
    await this.pushBotDesignToCloud(user, design, true);
  }

  canHarvestLocalCrop(cropId: CropFieldId, plotId: VerifiedPlotId='north'): boolean {
    const batch=this.career.cropBatches[plotId];
    return Boolean(batch && batch.cropId===cropId && isCropReady(batch));
  }

  async performCropCare(input: { command: CropCareCommand; plotId: string; cropId?: string; litres?: number }, requireCloud=false): Promise<{ok:boolean;reason?:string}> {
    if (requireCloud && !this.serverCareerReady) return {ok:false,reason:'Connect your verified career first.'};
    if (!requireCloud && this.serverCareerReady) return {ok:false,reason:'Use the cloud crop planner for this career.'};
    if (this.serverCareerReady) {
      const actionId=newCareerEconomyActionId();
      const command = input.command==='plant_crop' ? {command:input.command,plotId:input.plotId,cropId:input.cropId ?? '',actionId} :
        input.command==='water_crop' ? {command:input.command,plotId:input.plotId,litres:input.litres ?? 0,actionId} :
        {command:input.command,plotId:input.plotId,actionId};
      const response=await this.submitServerCommand(command,'crop_care');
      return response ? {ok:true} : {ok:false,reason:this.career.cloudError ?? 'Crop care could not be confirmed.'};
    }
    try {
      const next=applyCropCare(this.career,input,{stage:this.career.farmStage,countryId:this.career.countryId,
        validPlot:isUnlockedCropPlot(input.plotId,this.career.farmStage),actionId:newCareerEconomyActionId()});
      this.career={...this.career,...next};
      this.persistLocal(); this.noteLocalCareerSave(); this.emit();
      return {ok:true};
    } catch (error) { return {ok:false,reason:error instanceof Error ? error.message : 'Crop care failed.'}; }
  }

  async startVerifiedField(kind: 'harvest' | 'patrol', cropId: CropFieldId = 'tomato', plotId: VerifiedPlotId = 'north', designId?: string, mode: VerifiedRobotMode = 'manual') {
    if (!this.serverCareerReady || !this.serverCareerOwnerUid || auth.currentUser?.uid !== this.serverCareerOwnerUid) throw new Error('Cloud career is not ready.');
    const { startVerifiedField } = await import('./careerEconomyApi');
    return startVerifiedField(kind, cropId, plotId, designId, mode);
  }

  finishVerifiedField(sessionId: string, trace: Array<[number, number]>) {
    const uid = this.serverCareerOwnerUid;
    const request = this.serverCommandQueue.then(async () => {
      if (!this.serverCareerReady || !uid || auth.currentUser?.uid !== uid) throw new Error('Cloud career is not ready.');
      const { finishVerifiedField } = await import('./careerEconomyApi');
      const response = await finishVerifiedField(sessionId, trace);
      if (auth.currentUser?.uid !== uid) throw new Error('Account changed before field confirmation.');
      this.adoptServerProfile(response.profile);
      this.saveCloudCheckpoint(uid);
      for (const entry of response.ledgerEntries ?? []) {
        this.appendLedger(entry.kind as CoinTxKind, entry.deltaCoins, entry.summary, entry.txId, entry.balanceAfter, true);
      }
      this.persistLocal();
      this.emit();
      return response;
    });
    this.serverCommandQueue = request.then(() => undefined, () => undefined);
    return request;
  }

  private submitServerCommand(
    command: Exclude<CareerEconomyCommand, { command: 'bootstrap' }>,
    kind: CoinTxKind
  ): Promise<CareerEconomyResponse | null> {
    const request = this.serverCommandQueue.then(() => this.runServerCommand(command, kind));
    this.serverCommandQueue = request.then(() => undefined, () => undefined);
    return request;
  }

  private async runServerCommand(
    command: Exclude<CareerEconomyCommand, { command: 'bootstrap' }>,
    kind: CoinTxKind
  ): Promise<CareerEconomyResponse | null> {
    let expectedOwnerUid: string | null = null;
    let actionCommand: typeof command = command;
    try {
      expectedOwnerUid = this.serverCareerOwnerUid;
      if (!this.serverCareerReady || !expectedOwnerUid || auth.currentUser?.uid !== expectedOwnerUid) {
        throw new Error('The secure cloud career is not ready for this account.');
      }
      actionCommand = {
        ...command,
        actionId: this.getPendingServerActionId(expectedOwnerUid, command),
      } as typeof command;
      const { callCareerEconomy } = await import('./careerEconomyApi');
      const response = await callCareerEconomy(actionCommand);
      if (auth.currentUser?.uid !== expectedOwnerUid) {
        this.syncStatus = { ...this.syncStatus, lastSyncNote: 'Account changed before cloud confirmation; reload the career' };
        this.emit();
        return null;
      }
      this.clearPendingServerAction(expectedOwnerUid, command);
      this.adoptServerProfile(response.profile);
      this.saveCloudCheckpoint(expectedOwnerUid);
      if (response.ledgerEntries?.length) {
        for (const entry of response.ledgerEntries) {
          this.appendLedger(
            entry.kind as CoinTxKind,
            Number(entry.deltaCoins),
            String(entry.summary),
            String(entry.txId),
            Number(entry.balanceAfter),
            true
          );
        }
      } else if (!response.duplicate && typeof response.deltaCoins === 'number' && response.deltaCoins !== 0) {
        this.appendLedger(kind, response.deltaCoins, response.summary ?? command.command, actionCommand.actionId, this.career.coins, true);
      }
      this.persistLocal();
      this.syncStatus = { ...this.syncStatus, lastSyncNote: 'Career command confirmed by server' };
      this.emit();
      return response;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Cloud economy command failed.';
      const errorCode = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
      if (expectedOwnerUid && [
        'functions/invalid-argument', 'functions/failed-precondition', 'functions/already-exists',
        'functions/permission-denied', 'functions/unauthenticated', 'functions/resource-exhausted',
      ].includes(errorCode)) {
        this.clearPendingServerAction(expectedOwnerUid, command);
      }
      this.career = { ...this.career, cloudError: reason };
      this.syncStatus = { ...this.syncStatus, lastSyncNote: 'Cloud confirmation unavailable; retry safely to check this action' };
      this.emit();
      return null;
    }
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
    cloudFieldReady: boolean;
    pendingCloudMigration: { level: number; stage: number; coins: number } | null;
    careerArchives: Array<{ key: string; createdAt: string }>;
    cloudCareerIssue: string | null;
  } {
    const activeDesign =
      this.designs.find((d) => d.designId === this.career.activeBotDesignId) ?? this.designs[0];
    return {
      career: { ...this.career },
      designs: this.designs,
      activeDesign,
      ledger: this.ledger,
      syncStatus: { ...this.syncStatus },
      cloudFieldReady: this.serverCareerReady && this.serverCareerOwnerUid === auth.currentUser?.uid,
      pendingCloudMigration: this.pendingCloudMigration && this.pendingCloudMigration.uid === auth.currentUser?.uid
        ? this.migrationPreview(this.pendingCloudMigration.profile) : null,
      careerArchives: this.careerArchives,
      cloudCareerIssue: this.cloudCareerIssue,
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

  private getPendingServerActionId(uid: string, command: Exclude<CareerEconomyCommand, { command: 'bootstrap' }>): string {
    const { actionId: _unused, ...parameters } = command;
    const actionKey = this.getPendingServerActionKey(command, parameters);
    const storageKey = `${SERVER_ACTIONS_STORAGE_KEY}_${uid}`;
    try {
      const pending = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}') as Record<string, string>;
      if (pending[actionKey]) return pending[actionKey];
      const id = newCareerEconomyActionId();
      pending[actionKey] = id;
      window.localStorage.setItem(storageKey, JSON.stringify(pending));
      return id;
    } catch {
      return command.actionId || newCareerEconomyActionId();
    }
  }

  private clearPendingServerAction(uid: string, command: Exclude<CareerEconomyCommand, { command: 'bootstrap' }>) {
    const { actionId: _unused, ...parameters } = command;
    const storageKey = `${SERVER_ACTIONS_STORAGE_KEY}_${uid}`;
    try {
      const pending = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}') as Record<string, string>;
      delete pending[this.getPendingServerActionKey(command, parameters)];
      window.localStorage.setItem(storageKey, JSON.stringify(pending));
    } catch {
      // The action ID still deduplicates retries during this page session.
    }
  }

  private getPendingServerActionKey(
    command: Exclude<CareerEconomyCommand, { command: 'bootstrap' }>,
    parameters: object
  ): string {
    return JSON.stringify(parameters);
  }

  private appendLedger(
    kind: CoinTxKind,
    deltaCoins: number,
    summary: string,
    txId?: string,
    balanceAfter = this.career.coins,
    syncedToCloud = false
  ) {
    const id = txId ?? this.makeTxId(kind);
    if (this.ledger.some((entry) => entry.txId === id)) return;
    const entry: CoinLedgerRecord = {
      txId: id,
      kind,
      deltaCoins,
      balanceAfter,
      summary: summary.slice(0, 120),
      createdAtIso: new Date().toISOString(),
      syncedToCloud,
    };
    this.ledger = [entry, ...this.ledger.slice(0, 119)];
  }

  private grantEligibleContracts(): void {
    for (const contract of FARM_CONTRACTS) {
      if (this.career.farmStage < contract.minStage) continue;
      const rewardKey = `contract_${contract.id}`;
      if (this.career.claimedRewardIds.includes(rewardKey)) continue;
      const progress = contract.metric === 'weedsCleared'
        ? this.career.weedsCleared
        : contract.metric === 'cropsHarvested'
        ? this.career.cropsHarvested
        : contract.metric === 'cropsSold'
        ? this.career.cropsSold
        : this.career.intrudersDeterred;
      if (progress < contract.targetValue) continue;
      this.career = {
        ...this.career,
        coins: this.career.coins + contract.rewardFc,
        totalCoinsEarned: this.career.totalCoinsEarned + contract.rewardFc,
        claimedRewardIds: [...retainedRewardIds(this.career.claimedRewardIds,this.career.cropBatches,119), rewardKey],
      };
      this.appendLedger('contract_reward', contract.rewardFc, `Contract completed: ${contract.title}`);
    }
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
    if (this.serverCareerReady) return false;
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
      claimedRewardIds: [...retainedRewardIds(this.career.claimedRewardIds,this.career.cropBatches,119), cleanKey],
    };
    this.appendLedger(kind, cleanAmount, summary);
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    return true;
  }

  async recordGameplayAction(action: {
    weedsDelta?: number;
    harvestsDelta?: number;
    intrudersDelta?: number;
    rewardId?: string;
    bonusFc?: number;
    summary?: string;
    cropId?: CropFieldId;
    plotId?: VerifiedPlotId;
  }): Promise<number | null> {
    const balanceBefore = this.career.coins;
    const w = Math.max(0, Math.round(action.weedsDelta ?? 0));
    const h = Math.max(0, Math.round(action.harvestsDelta ?? 0));
    if (!this.serverCareerReady && h > 0 && (h!==1 || !this.canHarvestLocalCrop(action.cropId ?? 'tomato',action.plotId))) return null;
    const intr = Math.max(0, Math.round(action.intrudersDelta ?? 0));
    const rId = action.rewardId?.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64);
    if (this.serverCareerReady) {
      this.career = {
        ...this.career,
        cloudError: 'Use Verified Field for cloud career rewards. Farm World actions remain local practice.',
      };
      this.syncStatus = { ...this.syncStatus, lastSyncNote: 'Unverified field report was not credited to cloud progression' };
      this.emit();
      return null;
    }
    const alreadyClaimed = rId ? this.career.claimedRewardIds.includes(rId) : false;
    const creditedWeeds = alreadyClaimed ? 0 : w;
    const creditedHarvests = alreadyClaimed ? 0 : h;
    const creditedIntruders = alreadyClaimed ? 0 : intr;
    const harvestCropId = action.cropId ?? 'tomato';
    const nextCropInventory = { ...this.career.cropInventory };
    nextCropInventory[harvestCropId] += creditedHarvests;
    const nextWeeds = this.career.weedsCleared + creditedWeeds;
    const nextHarvests = this.career.cropsHarvested + creditedHarvests;
    const nextIntruders = this.career.intrudersDeterred + creditedIntruders;

    let earnedFc = 0;

    if (!alreadyClaimed) {
      earnedFc = Math.max(
        0,
        Math.min(1200, Math.round(action.bonusFc ?? creditedWeeds * 10 + creditedIntruders * 40))
      );
    }

    this.career = {
      ...this.career,
      weedsCleared: nextWeeds,
      cropsHarvested: nextHarvests,
      produceCrates: this.career.produceCrates + creditedHarvests,
      cropInventory: nextCropInventory,
      cropBatches: creditedHarvests ? Object.fromEntries(Object.entries(this.career.cropBatches).filter(([key])=>key!==(action.plotId ?? 'north'))) : this.career.cropBatches,
      intrudersDeterred: nextIntruders,
      coins: this.career.coins + earnedFc,
      totalCoinsEarned: this.career.totalCoinsEarned + earnedFc,
      claimedRewardIds:
        rId && !alreadyClaimed
          ? [...retainedRewardIds(this.career.claimedRewardIds,this.career.cropBatches,119), rId]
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
    } else if (creditedHarvests > 0) {
      this.appendLedger('crop_harvest', 0, action.summary ?? `Harvested ${creditedHarvests} crop crate(s)`);
    }

    this.grantEligibleContracts();

    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    return this.career.coins - balanceBefore;
  }

  buildVillageShed(location: 'east' | 'west' | 'south' = 'east'): {ok:boolean;reason?:string} {
    if (this.serverCareerReady) return {ok:false,reason:'Village building is available in a local career.'};
    if (this.career.villageShed) return {ok:false,reason:'Your supply shed is already built.'};
    if (!['east','west','south'].includes(location)) return {ok:false,reason:'Choose a marked location.'};
    const cost=75;
    if (this.career.coins<cost) return {ok:false,reason:'Earn 75 coins to build the supply shed.'};
    const next={...this.career,coins:this.career.coins-cost,villageShed:true,villageShedLocation:location};
    try { window.localStorage.setItem(CAREER_STORAGE_KEY,JSON.stringify(next)); }
    catch { return {ok:false,reason:'Your browser could not save the building. Free storage and try again.'}; }
    this.career=next;
    this.appendLedger('building_purchase',-cost,'Built a supply shed');
    this.persistLocal();this.noteLocalCareerSave();this.emit();
    return {ok:true};
  }

  moveVillageShed(location: 'east' | 'west' | 'south'): {ok:boolean;reason?:string} {
    if (this.serverCareerReady) return {ok:false,reason:'Village building is available in a local career.'};
    if (!this.career.villageShed || !['east','west','south'].includes(location)) return {ok:false,reason:'Choose a marked location for your shed.'};
    const next={...this.career,villageShedLocation:location};
    try { window.localStorage.setItem(CAREER_STORAGE_KEY,JSON.stringify(next)); }
    catch { return {ok:false,reason:'Your browser could not save the new location. Free storage and try again.'}; }
    this.career=next;
    this.persistLocal();this.noteLocalCareerSave();this.emit();
    return {ok:true};
  }

  customizeVillageShed(name: string, roof: 'red' | 'green' | 'blue'): {ok:boolean;reason?:string} {
    if (this.serverCareerReady || !this.career.villageShed) return {ok:false,reason:'Build the shed in a local career first.'};
    const cleanName=name.trim().slice(0,18);
    if (!cleanName || !['red','green','blue'].includes(roof)) return {ok:false,reason:'Enter a name and choose a roof color.'};
    const next={...this.career,villageShedName:cleanName,villageShedRoof:roof};
    try { window.localStorage.setItem(CAREER_STORAGE_KEY,JSON.stringify(next)); }
    catch { return {ok:false,reason:'Your browser could not save the shed design.'}; }
    this.career=next;this.persistLocal();this.noteLocalCareerSave();this.emit();
    return {ok:true};
  }

  async buyPart(partId: SnapGridPartId): Promise<{ ok: boolean; reason?: string }> {
    const spec = SNAP_GRID_PART_CATALOG[partId];
    if (!spec) return { ok: false, reason: 'Unknown hardware part.' };
    if (this.career.unlockedParts.includes(partId)) {
      return { ok: true };
    }
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'buy_part', partId, actionId: newCareerEconomyActionId(),
      }, 'part_purchase');
      return response
        ? { ok: true }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not confirm this purchase.' };
    }
    if (this.career.coins < spec.costFc) {
      return {
        ok: false,
        reason: `Need ${spec.costFc} FC (you have ${this.career.coins} FC). Clear weeds or harvest crops to earn more!`,
      };
    }
    const minStage = getSnapGridPartMinStage(partId);
    if (this.career.farmStage < minStage) {
      return { ok: false, reason: `${spec.shortName} unlocks at Farm Stage ${minStage}. Expand your farm first.` };
    }
    this.career = {
      ...this.career,
      coins: this.career.coins - spec.costFc,
      unlockedParts: [...this.career.unlockedParts, partId].slice(0, 64),
    };
    this.appendLedger('part_purchase', -spec.costFc, `Unlocked ${spec.name}`);
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    return { ok: true };
  }

  async buySupplies(kind: 'seeds' | 'water' | 'repair', qty: number, costFc: number): Promise<{ ok: boolean; reason?: string }> {
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'buy_supply', kind, actionId: newCareerEconomyActionId(),
      }, kind === 'repair' ? 'repair' : 'supply_purchase');
      return response
        ? { ok: true }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not confirm this purchase.' };
    }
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
    this.noteLocalCareerSave();
    this.emit();
    return { ok: true };
  }

  async sellCropCrate(cropId: CropFieldId, cropName: string, priceFc: number): Promise<boolean> {
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'sell_crop', cropId, actionId: newCareerEconomyActionId(),
      }, 'crop_sale');
      return Boolean(response);
    }
    if (this.career.cropInventory[cropId] < 1 || this.career.produceCrates < 1) return false;
    const cleanPrice = Math.max(10, Math.min(250, Math.round(priceFc)));
    this.career = {
      ...this.career,
      produceCrates: this.career.produceCrates - 1,
      cropInventory: { ...this.career.cropInventory, [cropId]: this.career.cropInventory[cropId] - 1 },
      coins: this.career.coins + cleanPrice,
      totalCoinsEarned: this.career.totalCoinsEarned + cleanPrice,
      monthlySalesFc: this.career.monthlySalesFc + cleanPrice,
      totalCropSalesFc: this.career.totalCropSalesFc + cleanPrice,
      cropsSold: this.career.cropsSold + 1,
    };
    this.appendLedger('crop_sale', cleanPrice, `Sold ${cropName} crate at Farm Market`);
    this.grantEligibleContracts();
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    return true;
  }

  async selectFarmCountry(countryId: FarmCountryId): Promise<void> {
    if (!FARM_COUNTRY_ECONOMIES[countryId] || this.career.countryId === countryId) return;
    if (this.serverCareerReady) {
      await this.submitServerCommand({
        command: 'set_country', countryId, actionId: newCareerEconomyActionId(),
      }, 'stage_unlock');
      return;
    }
    this.career = { ...this.career, countryId };
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
  }

  async answerCareerCheck(level:number,answerId:string):Promise<{ok:boolean;reason?:string}> {
    const check=getCareerCheck(level);
    if (!check || level!==this.career.careerLevel+1 || answerId!==check.correctId) return {ok:false,reason:'Try another answer.'};
    if (this.career.passedCareerChecks.includes(level)) return {ok:true};
    if (this.serverCareerReady) {
      const response=await this.submitServerCommand({command:'answer_career_check',actionId:newCareerEconomyActionId(),
        levelId:String(level),answerId},'career_check');
      return response ? {ok:true} : {ok:false,reason:this.career.cloudError ?? 'Could not save the knowledge check.'};
    }
    this.career={...this.career,passedCareerChecks:normalizeCareerChecks([...this.career.passedCareerChecks,level])};
    this.persistLocal(); this.noteLocalCareerSave(); this.emit();
    return {ok:true};
  }

  async advanceCareerLevel(): Promise<{ ok: boolean; reason?: string; level?: number }> {
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'advance_level',
        actionId: newCareerEconomyActionId(),
        designId: this.career.activeBotDesignId,
      }, 'career_level_reward');
      if (response?.level && !response.duplicate) recordProductMetric('career_level_completed',response.level);
      return response
        ? { ok: true, level: response.level }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not confirm level completion.' };
    }
    const next = getNextCareerLevel(this.career.careerLevel);
    if (!next) return { ok: false, reason: 'All ten career levels are complete.' };
    const design = this.designs.find((item) => item.designId === this.career.activeBotDesignId);
    const programAudit = auditCareerProgramGraph(design?.graph);
    const starterPartCount = getStarterUnlockedParts().length;
    const requirements = [
      [this.career.farmStage >= next.requiredFarmStage, `Unlock Farm Stage ${next.requiredFarmStage}.`],
      [this.career.weedsCleared >= next.weeds, `Clear ${next.weeds - this.career.weedsCleared} more weeds.`],
      [this.career.cropsHarvested >= next.harvests, `Harvest ${next.harvests - this.career.cropsHarvested} more crates.`],
      [this.career.totalCropSalesFc >= next.cropSalesFc, `Sell ${Math.max(0, next.cropSalesFc - this.career.totalCropSalesFc)} more FC of produce.`],
      [this.career.coins >= next.cashReserveFc, `Keep ${next.cashReserveFc} FC in reserve.`],
      [this.career.totalCoinsEarned >= next.lifetimeEarningsFc, `Earn ${next.lifetimeEarningsFc} FC over your career.`],
      [Math.max(0, this.career.unlockedParts.length - starterPartCount) >= next.extraParts, `Buy ${next.extraParts} additional engineering parts.`],
      [!next.requiredPartId || this.career.unlockedParts.includes(next.requiredPartId as SnapGridPartId), `Buy ${next.requiredPartId ? SNAP_GRID_PART_CATALOG[next.requiredPartId as SnapGridPartId].shortName : 'the required part'}.`],
      [programAudit.validWireCount >= next.programWires && (next.programWires === 0 || programAudit.hasSensorToActuatorPath), `Create ${next.programWires} valid Robot Studio connection(s) linking a sensor to an actuator.`],
      [this.career.passedCareerChecks.includes(next.level), 'Complete the knowledge check for this level.'],
    ] as Array<[boolean, string]>;
    const unmet = requirements.find(([passed]) => !passed);
    if (unmet) return { ok: false, reason: unmet[1] };

    this.career = {
      ...this.career,
      careerLevel: next.level,
      coins: this.career.coins + next.rewardFc,
      totalCoinsEarned: this.career.totalCoinsEarned + next.rewardFc,
    };
    if (next.rewardFc > 0) this.appendLedger('career_level_reward', next.rewardFc, `Career Level ${next.level} completed: ${next.title}`);
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    recordProductMetric('career_level_completed',next.level);
    return { ok: true, level: next.level };
  }

  async settleFarmMonth(): Promise<{ ok: boolean; reason?: string; paidFc: number; outstandingFc: number; month: number; breakdown: {
    laborFc: number; waterFc: number; energyFc: number; landLeaseFc: number; propertyTaxFc: number; salesTaxFc: number; equipmentMaintenanceFc: number; arrearsFc: number;
  } }> {
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'settle_month', actionId: newCareerEconomyActionId(),
      }, 'farm_expense');
      const values = response?.breakdown ?? {};
      const breakdown = {
        laborFc: Number(values.laborFc ?? 0),
        waterFc: Number(values.waterFc ?? 0),
        energyFc: Number(values.energyFc ?? 0),
        landLeaseFc: Number(values.landLeaseFc ?? 0),
        propertyTaxFc: Number(values.propertyTaxFc ?? 0),
        salesTaxFc: Number(values.salesTaxFc ?? 0),
        equipmentMaintenanceFc: Number(values.equipmentMaintenanceFc ?? 0),
        arrearsFc: Number(values.arrearsFc ?? 0),
      };
      return response
        ? { ok: true, paidFc: Number(response.paidFc ?? 0), outstandingFc: Number(response.outstandingFc ?? 0), month: Number(response.month ?? this.career.farmMonth - 1), breakdown }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not settle the farm month.', paidFc: 0, outstandingFc: 0, month: this.career.farmMonth, breakdown };
    }
    const plots = getFarmStageSpec(this.career.farmStage).maxPlots;
    const estimate = estimateFarmMonthlyBill(
      this.career.countryId,
      plots,
      this.career.monthlySalesFc,
      this.career.unlockedParts.length,
      this.career.expenseArrearsFc
    );
    const { totalDueFc: fullDue, ...breakdown } = estimate;
    const paidFc = Math.min(this.career.coins, fullDue);
    const outstandingFc = fullDue - paidFc;
    const settledMonth = this.career.farmMonth;
    this.career = {
      ...this.career,
      coins: this.career.coins - paidFc,
      expenseArrearsFc: outstandingFc,
      monthlySalesFc: 0,
      farmMonth: settledMonth + 1,
    };
    this.appendLedger('farm_expense', -paidFc, `Month ${settledMonth} farm bills: ${paidFc} FC paid, ${outstandingFc} FC outstanding`);
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
    return { ok: true, paidFc, outstandingFc, month: settledMonth, breakdown };
  }

  async unlockNextStage(): Promise<{ ok: boolean; reason?: string; unlockedStage?: number }> {
    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'unlock_stage', actionId: newCareerEconomyActionId(),
      }, 'stage_unlock');
      return response
        ? { ok: true, unlockedStage: response.unlockedStage }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not confirm the land expansion.' };
    }
    const next = getNextFarmStageSpec(this.career.farmStage);
    if (!next) return { ok: false, reason: 'All 5 industrial farm stages are already unlocked.' };
    const minimumCareerLevel = getFarmStageCareerPrerequisite(next.stage);
    if (this.career.careerLevel < minimumCareerLevel) {
      return { ok: false, reason: `Complete Career Level ${minimumCareerLevel} before buying this land deed.` };
    }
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
    this.noteLocalCareerSave();
    this.emit();
    return { ok: true, unlockedStage: next.stage };
  }

  async establishRegionFarm(
    regionId: AgriRegionId
  ): Promise<{ ok: boolean; alreadyEstablished?: boolean; costFc?: number; reason?: string }> {
    const spec = AGRICULTURAL_REGIONS[regionId];
    if (!spec) return { ok: false, reason: 'Unknown agricultural biome region.' };

    if (this.serverCareerReady) {
      const response = await this.submitServerCommand({
        command: 'establish_region', regionId, actionId: newCareerEconomyActionId(),
      }, 'stage_unlock');
      return response
        ? { ok: true, alreadyEstablished: Boolean(response.alreadyEstablished), costFc: Number(response.costFc ?? 0) }
        : { ok: false, reason: this.career.cloudError ?? 'Server could not confirm this regional farm.' };
    }

    const already = this.career.establishedRegions.includes(regionId);
    if (already) {
      if (this.career.activeRegion !== regionId) {
        this.career = { ...this.career, activeRegion: regionId };
        this.persistLocal();
        this.noteLocalCareerSave();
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
      : [...retainedRewardIds(this.career.claimedRewardIds,this.career.cropBatches,119), token];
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
    this.noteLocalCareerSave();
    this.emit();
    return { ok: true, alreadyEstablished: false, costFc: spec.establishCostFc };
  }

  setEnvironment(patch: {
    region?: AgriRegionId;
    season?: AgriSeasonId;
    hazard?: EnvironmentalHazardId;
  }) {
    const nextRegion = patch.region ?? this.career.activeRegion;
    const token = `established_farm_${nextRegion}`;
    const nextClaimed =
      patch.region && !this.career.claimedRewardIds.includes(token)
        ? [...retainedRewardIds(this.career.claimedRewardIds,this.career.cropBatches,119), token]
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
      establishedRegions: nextRegions,
      claimedRewardIds: nextClaimed,
    };
    this.persistLocal();
    this.noteLocalCareerSave();
    this.emit();
  }

  selectActiveBotDesign(designId: string) {
    if (!this.designs.some((d) => d.designId === designId)) return;
    this.career = { ...this.career, activeBotDesignId: designId };
    this.persistLocal();
    this.noteLocalCareerSave();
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

  private noteLocalCareerSave() {
    if (typeof window === 'undefined') return;
    // Wallet snapshots are intentionally never sent from the client. Until all
    // economy actions use the callable command path, keep this save local-only.
    this.syncStatus = {
      ...this.syncStatus,
      lastSyncNote: auth.currentUser
        ? 'Career changes saved on this device; cloud career is disabled or needs migration.'
        : 'Local career save updated',
    };
  }

  async reconcileWithCloud(user: User): Promise<void> {
    if (!user.emailVerified) {
      this.syncStatus = {
        ...this.syncStatus,
        lastSyncNote: 'Verify Google email to sync designs; career stays on this device',
      };
      this.emit();
      return;
    }

    if (auth.currentUser?.uid !== user.uid) return;
    this.pendingCloudMigration = null;
    this.cloudCareerIssue = null;
    this.serverCareerReady = false;
    this.serverCareerOwnerUid = null;
    this.syncStatus = { ...this.syncStatus, syncing: true, lastSyncNote: 'Syncing cloud designs...' };
    this.emit();

    let careerSyncNote = 'career stays local';
    try {
      if (SERVER_ECONOMY_ENABLED) {
        try {
          const { callCareerEconomy } = await import('./careerEconomyApi');
          const bootstrap = await callCareerEconomy({ command: 'bootstrap' });
          if (auth.currentUser?.uid !== user.uid) throw new Error('Account changed during cloud career setup.');
          if (bootstrap.profile.economySchemaVersion !== 2 || bootstrap.profile.ownerId !== user.uid) {
            throw new Error('The secure cloud profile is unavailable for this account.');
          }
          const matchedCheckpoint = matchesCloudCheckpoint(this.career, user.uid);
          if (isPristineCareer(this.career) || matchedCheckpoint) {
            if (!matchedCheckpoint) this.ledger = [];
            this.pendingCloudMigration = null;
            this.adoptServerProfile(bootstrap.profile);
            this.saveCloudCheckpoint(user.uid);
            this.serverCareerReady = true;
            this.serverCareerOwnerUid = user.uid;
            careerSyncNote = 'career synced with secure server';
          } else {
            this.serverCareerReady = false;
            this.pendingCloudMigration = { uid:user.uid, profile:bootstrap.profile };
            careerSyncNote = 'local career kept pending migration';
            this.syncStatus = {
              ...this.syncStatus,
              lastSyncNote: 'Existing local career kept; secure cloud career needs migration',
            };
          }
        } catch (error) {
          if (auth.currentUser?.uid !== user.uid) return;
          this.serverCareerReady = false;
          this.pendingCloudMigration = null;
          this.cloudCareerIssue = error instanceof Error ? error.message : 'Secure cloud career is unavailable.';
          this.syncStatus = {
            ...this.syncStatus,
            lastSyncNote: error instanceof Error
              ? `Secure cloud career unavailable: ${error.message}`
              : 'Secure cloud career unavailable; local career kept',
          };
          careerSyncNote = 'local career kept; secure cloud career unavailable';
        }
      }

      // Load saved designs from Firestore
      const [{ collection, getDocs, limit, orderBy, query, where }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('../lib/firebase'),
      ]);
      const designsQ = query(
        collection(db, 'users', user.uid, 'botDesigns'),
        where('ownerId', '==', user.uid),
        orderBy('updatedAt', 'desc'),
        limit(20)
      );
      const designSnaps = await getDocs(designsQ);
      if (auth.currentUser?.uid !== user.uid) return;
      const cloudDesigns: SavedBotDesign[] = [];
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
          if (isCloudBotDesign(record)) cloudDesigns.push(record);
        } catch {
          // skip malformed cloud entry
        }
      });
      const merged = mergeBotDesigns(this.designs,cloudDesigns,() => globalThis.crypto.randomUUID());
      const activeId = merged.remapped.get(this.career.activeBotDesignId);
      this.designs = merged.designs;
      if (activeId) this.career = { ...this.career, activeBotDesignId:activeId };

      for (const d of this.designs.slice(0, 6)) {
        if (auth.currentUser?.uid !== user.uid) return;
        await this.pushBotDesignToCloud(user, d, false, true);
      }
      if (auth.currentUser?.uid !== user.uid) return;

      this.career.lastSyncedAtIso = new Date().toISOString();
      this.career.cloudError = null;
      this.persistLocal();
      this.syncStatus = {
        ...this.syncStatus,
        syncing: false,
        lastSyncNote: `Cloud designs synced; ${careerSyncNote} (${new Date().toLocaleTimeString()})`,
      };
      this.emit();
    } catch (err) {
      if (auth.currentUser?.uid !== user.uid) return;
      const msg = err instanceof Error ? err.message : 'Firebase sync unavailable';
      this.career.cloudError = msg;
      this.syncStatus = {
        ...this.syncStatus,
        syncing: false,
        lastSyncNote: this.serverCareerReady ? 'Cloud career is active; design sync unavailable' : 'Cloud design sync unavailable; career remains local',
      };
      this.emit();
    }
  }

  private async pushBotDesignToCloud(user: User, design: SavedBotDesign, throwOnError = false, onlyCreate = false): Promise<void> {
    const path = `users/${user.uid}/botDesigns/${design.designId}`;
    try {
      const [{ doc, getDoc, serverTimestamp, setDoc }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('../lib/firebase'),
      ]);
      const ref = doc(db, 'users', user.uid, 'botDesigns', design.designId);
      const snap = await getDoc(ref);
      // Reconciliation must not overwrite an existing cloud design, including one
      // outside the current query window or one that could not be decoded.
      if (onlyCreate && snap.exists()) return;
      const blocksJson = JSON.stringify(design.blocks);
      const graphJson = JSON.stringify(design.graph);
      const circuitJson = JSON.stringify(design.circuit);
      if (blocksJson.length > 32768 || graphJson.length > 32768 || circuitJson.length > 16384) {
        throw new Error('This design exceeds the cloud storage limit. Export a local backup.');
      }
      await setDoc(ref, {
        ownerId: user.uid,
        designId: design.designId,
        name: design.name.slice(0, 64),
        regionTag: design.regionTag,
        blocksJson,
        graphJson,
        circuitJson,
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
      if (throwOnError) throw err;
    }
  }

  getStageProgress() {
    const currentSpec = getFarmStageSpec(this.career.farmStage);
    const nextSpec = getNextFarmStageSpec(this.career.farmStage);
    return { currentSpec, nextSpec };
  }
}

export const careerEconomyStore = new CareerEconomyStore();
