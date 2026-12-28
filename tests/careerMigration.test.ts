import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAREER_ARCHIVE_PREFIX, createCareerArchive, listCareerArchives, readCareerArchive, storeCareerArchive } from '../src/game/careerArchive';

const mocks = vi.hoisted(() => ({
  auth:{currentUser:null as null | {uid:string; emailVerified:boolean; email:string}},
  bootstrap:vi.fn(),
}));
vi.mock('../src/lib/firebaseApp', () => ({ auth:mocks.auth, googleProvider:{} }));
vi.mock('firebase/auth', () => ({ onAuthStateChanged:vi.fn(), signInWithPopup:vi.fn(), signOut:vi.fn() }));
vi.mock('../src/services/careerEconomyApi', () => ({ callCareerEconomy:mocks.bootstrap }));
vi.mock('../src/lib/firebase', () => ({ db:{} }));
vi.mock('firebase/firestore', () => ({
  collection:vi.fn(), query:vi.fn(), where:vi.fn(), orderBy:vi.fn(), limit:vi.fn(),
  getDocs:vi.fn(async () => ({forEach:() => {}})), doc:vi.fn(),
  getDoc:vi.fn(async () => ({exists:() => false})), setDoc:vi.fn(async () => {}),
  serverTimestamp:vi.fn(() => 0),
}));
class MemoryStorage {
  data=new Map<string,string>();
  failArchive=false;
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string,value: string) {
    if (this.failArchive && key.startsWith(CAREER_ARCHIVE_PREFIX)) throw new Error('Storage full');
    this.data.set(key,value);
  }
  removeItem(key: string) { this.data.delete(key); }
}
let storage: MemoryStorage;
const user={uid:'player_one',emailVerified:true,email:'player@example.org'};
const profile=() => ({economySchemaVersion:2,ownerId:user.uid,coins:350,totalCoinsEarned:350,
  farmStage:1,careerLevel:1,activeRegion:'temperate',countryId:'bangladesh',farmMonth:1,
  cropInventory:{},unlockedParts:[],claimedRewardIds:[],seedsStock:24,waterReserveL:450});
beforeEach(() => {
  vi.resetModules(); vi.stubEnv('VITE_SERVER_ECONOMY_ENABLED','true');
  storage=new MemoryStorage(); mocks.auth.currentUser=null;
  mocks.bootstrap.mockReset(); mocks.bootstrap.mockResolvedValue({profile:profile(),created:true});
  vi.stubGlobal('window',{localStorage:storage});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function progressedStore() {
  const { CareerEconomyStore }=await import('../src/services/careerEconomyService');
  const store=new CareerEconomyStore();
  store.claimUniqueReward('local_test_reward','contract_reward',100,'Local practice');
  mocks.auth.currentUser=user;
  await store.reconcileWithCloud(user as never);
  expect(store.getSnapshot().pendingCloudMigration).toMatchObject({level:1,coins:350});
  return store;
}
describe('career archives and secure switching', () => {
  it('keeps a complete local archive before adopting server values', async () => {
    const store=await progressedStore();
    const before=store.getSnapshot().career.coins;
    expect(before).toBe(450);
    await store.switchToVerifiedCloudCareer();
    const snapshot=store.getSnapshot();
    expect(snapshot.cloudFieldReady).toBe(true);
    expect(snapshot.career.coins).toBe(350);
    expect(snapshot.pendingCloudMigration).toBeNull();
    expect(snapshot.ledger).toEqual([]);
    expect(snapshot.careerArchives).toHaveLength(1);
    const archive=readCareerArchive(storage,snapshot.careerArchives[0].key);
    expect(archive.career).toMatchObject({coins:450});
    expect(archive.ledger).toEqual(expect.arrayContaining([expect.objectContaining({deltaCoins:100})]));
    expect((archive.designs as unknown[]).length).toBeGreaterThan(0);
  });
  it('keeps the local career active when archive storage fails', async () => {
    const store=await progressedStore(); storage.failArchive=true;
    await expect(store.switchToVerifiedCloudCareer()).rejects.toThrow('Storage full');
    expect(store.getSnapshot().career.coins).toBe(450);
    expect(store.getSnapshot().cloudFieldReady).toBe(false);
    expect(store.getSnapshot().pendingCloudMigration).not.toBeNull();
  });
  it('requires another review when the cloud profile changes', async () => {
    const store=await progressedStore();
    mocks.bootstrap.mockResolvedValue({profile:{...profile(),coins:420}});
    await expect(store.switchToVerifiedCloudCareer()).rejects.toThrow(/changed/);
    expect(store.getSnapshot().pendingCloudMigration?.coins).toBe(420);
    expect(listCareerArchives(storage)).toHaveLength(0);
    await store.switchToVerifiedCloudCareer();
    expect(store.getSnapshot().career.coins).toBe(420);
  });
  it('rejects switching after an account change during the request', async () => {
    const store=await progressedStore();
    mocks.bootstrap.mockImplementationOnce(async () => {
      mocks.auth.currentUser={...user,uid:'other_player'};
      return {profile:profile()};
    });
    await expect(store.switchToVerifiedCloudCareer()).rejects.toThrow(/account changed/i);
    expect(store.getSnapshot().career.coins).toBe(450);
    expect(listCareerArchives(storage)).toHaveLength(0);
  });
  it('never overwrites an existing archive', () => {
    const archive=createCareerArchive({coins:1},[],[],new Date('2026-01-01T00:00:00Z'));
    const key=storeCareerArchive(storage,archive,'archive_123');
    expect(() => storeCareerArchive(storage,archive,'archive_123')).toThrow(/already exists/);
    expect(readCareerArchive(storage,key)).toEqual(archive);
    expect(() => readCareerArchive(storage,'other')).toThrow();
  });
});
