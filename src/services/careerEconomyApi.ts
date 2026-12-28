import type { VerifiedRobot, VerifiedRobotMode } from '../game/verifiedRobot';
import type { VerifiedPlotId } from '../game/verifiedFieldPhysics';
import type { FarmCountryId } from '../game/farmCareerCatalog';
import type { CropFieldId } from '../game/types';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebaseApp';

let appCheckReady: Promise<void> | undefined;

export async function ensureAppCheck() {
  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
  if (!siteKey) throw new Error('Cloud play requires a configured App Check site key.');
  if (!appCheckReady) {
    appCheckReady = import('firebase/app-check').then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
      initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true });
    }).catch((error) => { appCheckReady = undefined; throw error; });
  }
  await appCheckReady;
}

export interface VerifiedFieldSession {
  sessionId: string;
  seed: number;
  version: number;
  startedAtMs: number;
  expiresAtMs: number;
  kind: 'harvest' | 'patrol';
  cropId: CropFieldId;
  plotId: VerifiedPlotId;
  countryId: FarmCountryId;
  robot: VerifiedRobot | null;
}

export async function startVerifiedField(kind: 'harvest' | 'patrol', cropId: CropFieldId = 'tomato', plotId: VerifiedPlotId = 'north',
  designId?: string, mode: VerifiedRobotMode = 'manual'): Promise<VerifiedFieldSession> {
  await ensureAppCheck();
  const call = httpsCallable<{ kind: 'harvest' | 'patrol'; cropId: CropFieldId; plotId: VerifiedPlotId; designId?: string; mode: VerifiedRobotMode }, VerifiedFieldSession>(getFunctions(app, 'us-central1'), 'startVerifiedFieldMission');
  return (await call({ kind, cropId, plotId, ...(designId ? { designId } : {}), mode })).data;
}

export async function cancelVerifiedField(sessionId: string): Promise<void> {
  await ensureAppCheck();
  const call = httpsCallable<{ sessionId: string }, { cancelled: boolean }>(getFunctions(app, 'us-central1'), 'cancelVerifiedFieldMission');
  await call({ sessionId });
}

export async function finishVerifiedField(sessionId: string, trace: Array<[number, number]>): Promise<CareerEconomyResponse> {
  await ensureAppCheck();
  const call = httpsCallable<{ sessionId: string; trace: Array<[number, number]> }, CareerEconomyResponse>(getFunctions(app, 'us-central1'), 'finishVerifiedFieldMission');
  return (await call({ sessionId, trace })).data;
}

export type CareerEconomyCommand =
  | { command: 'answer_career_check'; levelId: string; answerId: string; actionId: string }
  | { command: 'bootstrap' }
  | { command: 'plant_crop'; plotId: string; cropId: string; actionId: string }
  | { command: 'water_crop'; plotId: string; litres: number; actionId: string }
  | { command: 'clear_crop' | 'nursery_rescue'; plotId: string; actionId: string }
  | { command: 'buy_part'; partId: string; actionId: string }
  | { command: 'buy_supply'; kind: 'seeds' | 'water' | 'repair'; actionId: string }
  | { command: 'sell_crop'; cropId: string; actionId: string }
  | { command: 'set_country'; countryId: string; actionId: string }
  | { command: 'unlock_stage'; actionId: string }
  | { command: 'advance_level'; actionId: string; designId?: string }
  | { command: 'settle_month'; actionId: string }
  | { command: 'establish_region'; regionId: string; actionId: string };

export interface CareerEconomyResponse {
  profile: Record<string, unknown>;
  created?: boolean;
  duplicate?: boolean;
  deltaCoins?: number;
  summary?: string;
  unlockedStage?: number;
  level?: number;
  regionId?: string;
  alreadyEstablished?: boolean;
  costFc?: number;
  month?: number;
  paidFc?: number;
  outstandingFc?: number;
  breakdown?: Record<string, number>;
  ledgerEntries?: Array<{
    txId: string;
    kind: string;
    deltaCoins: number;
    balanceAfter: number;
    summary: string;
  }>;
}

export function createCareerEconomyActionId(): string {
  return globalThis.crypto.randomUUID();
}

export async function callCareerEconomy(command: CareerEconomyCommand): Promise<CareerEconomyResponse> {
  await ensureAppCheck();
  const functions = getFunctions(app, 'us-central1');
  const apply = httpsCallable<CareerEconomyCommand, CareerEconomyResponse>(functions, 'applyCareerEconomyCommand');
  return (await apply(command)).data;
}
