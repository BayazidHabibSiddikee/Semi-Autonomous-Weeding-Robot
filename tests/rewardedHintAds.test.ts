import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const consent = vi.hoisted(() => ({ allowed:true, listener:undefined as ((allowed: boolean) => void) | undefined }));
vi.mock('../src/services/googleAdsConsent', () => ({
  requireGoogleAdsConsent: vi.fn(async () => {}),
  observeGoogleAdsConsent: (listener: (allowed: boolean) => void) => {
    consent.listener = listener; listener(consent.allowed);
    return () => { consent.listener = undefined; };
  },
}));
vi.mock('../src/services/adsenseLoader', () => ({ loadAdsense: vi.fn(async () => {}) }));

type Event = { slot: object; makeRewardedVisible?: () => boolean };
type Listener = (event: Event) => void;
async function flush() { for (let i=0; i<12; i++) await Promise.resolve(); }

function setup(provider: 'gam' | 'h5-games') {
  vi.resetModules();
  consent.allowed = true; consent.listener = undefined;
  vi.stubEnv('VITE_REWARDED_AD_PROVIDER', provider);
  vi.stubEnv('VITE_GAM_REWARDED_AD_UNIT_PATH', '/123/test');
  vi.stubEnv('VITE_H5_GAMES_AD_CLIENT', 'ca-pub-test');
  const listeners = new Map<string,Set<Listener>>();
  const events: boolean[] = [];
  const pubads = {
    addEventListener(name: string, fn: Listener) { const set = listeners.get(name) ?? new Set(); set.add(fn); listeners.set(name,set); },
    removeEventListener(name: string, fn: Listener) { listeners.get(name)?.delete(fn); },
  };
  const slot = { addService: vi.fn() };
  const tag = {
    cmd: { push: (fn: () => void) => fn() }, enums: { OutOfPageFormat: { REWARDED:1 } },
    defineOutOfPageSlot: vi.fn(() => slot), pubads: () => pubads,
    enableServices: vi.fn(), display: vi.fn(), destroySlots: vi.fn(),
  };
  let placement: Record<string, (...args: unknown[]) => void> | undefined;
  const host = {
    googletag:tag, setTimeout, clearTimeout, dispatchEvent: (event: globalThis.Event) => {
      if (event.type === 'agrifarma-rewarded-ad-state') events.push((event as CustomEvent<{ showing:boolean }>).detail.showing);
      return true;
    },
    adBreak: (p: typeof placement) => { placement = p; }, adConfig: vi.fn(),
  };
  vi.stubGlobal('window', host);
  vi.stubGlobal('document', { querySelector: () => ({}) });
  const emit = (name: string, event: Event) => { for (const fn of [...(listeners.get(name) ?? [])]) fn(event); };
  return { slot, tag, events, emit, listeners, getPlacement: () => placement };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('rewarded hint lifecycle', () => {
  it.each(['grant-first','close-first'])('accepts the matching slot with %s events', async order => {
    const host = setup('gam');
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    let resolved = false;
    const request = requestOneHintReward().then(() => { resolved = true; });
    await flush();
    const show = vi.fn(() => true);
    host.emit('rewardedSlotReady',{ slot:{}, makeRewardedVisible:show });
    host.emit('rewardedSlotGranted',{ slot:{} });
    expect(show).not.toHaveBeenCalled();
    host.emit('rewardedSlotReady',{ slot:host.slot, makeRewardedVisible:show });
    host.emit('rewardedSlotReady',{ slot:host.slot, makeRewardedVisible:show });
    expect(show).toHaveBeenCalledTimes(1);
    if (order === 'grant-first') {
      host.emit('rewardedSlotGranted',{ slot:host.slot }); await flush(); expect(resolved).toBe(false);
      host.emit('rewardedSlotClosed',{ slot:host.slot });
    } else {
      host.emit('rewardedSlotClosed',{ slot:host.slot }); await flush(); expect(resolved).toBe(false);
      host.emit('rewardedSlotGranted',{ slot:host.slot });
    }
    await request;
    expect(resolved).toBe(true);
    expect(host.tag.destroySlots).toHaveBeenCalledTimes(1);
    expect([...host.listeners.values()].every(set => set.size === 0)).toBe(true);
    expect(host.events).toContain(true);
    expect(host.events.at(-1)).toBe(false);
  });
  it('does not reward a closed or foreign slot', async () => {
    const host = setup('gam');
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    const result = requestOneHintReward().catch(error => error.message);
    await flush();
    host.emit('rewardedSlotReady',{ slot:host.slot, makeRewardedVisible:() => true });
    host.emit('rewardedSlotGranted',{ slot:{} });
    host.emit('rewardedSlotClosed',{ slot:host.slot });
    await vi.advanceTimersByTimeAsync(2001);
    expect(await result).toMatch(/closed before/);
  });
  it.each(['gam','h5-games'] as const)('cancels %s when consent is withdrawn', async provider => {
    const host = setup(provider);
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    const result = requestOneHintReward().catch(error => error.message);
    await flush();
    if (provider === 'gam') {
      host.emit('rewardedSlotReady',{ slot:host.slot, makeRewardedVisible:() => true });
      host.emit('rewardedSlotGranted',{ slot:host.slot });
    } else {
      host.getPlacement()!.beforeAd(); host.getPlacement()!.adViewed();
    }
    consent.allowed = false; consent.listener?.(false);
    expect(await result).toMatch(/consent changed/);
    expect(host.events.at(-1)).toBe(false);
    expect(consent.listener).toBeUndefined();
    if (provider === 'gam') {
      host.emit('rewardedSlotClosed',{ slot:host.slot });
      expect([...host.listeners.values()].every(set => set.size === 0)).toBe(true);
    } else {
      host.getPlacement()!.adBreakDone();
    }
  });
  it('cancels while the ad script is still loading', async () => {
    const host = setup('h5-games');
    const loader = await import('../src/services/adsenseLoader');
    let completeLoad!: () => void;
    vi.mocked(loader.loadAdsense).mockImplementationOnce(() => new Promise<void>(resolve => { completeLoad = resolve; }));
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    const result = requestOneHintReward().catch(error => error.message);
    await flush();
    consent.allowed = false; consent.listener?.(false);
    expect(await result).toMatch(/consent changed/);
    completeLoad(); await flush();
    expect(host.getPlacement()).toBeUndefined();
    expect(consent.listener).toBeUndefined();
  });
  it('does not request an ad if consent changed before subscription', async () => {
    const host = setup('gam'); consent.allowed = false;
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    await expect(requestOneHintReward()).rejects.toThrow(/consent changed/);
    expect(host.tag.display).not.toHaveBeenCalled();
    expect(consent.listener).toBeUndefined();
  });
  it('waits for H5 completion after the ad ends', async () => {
    const host = setup('h5-games');
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    let resolved = false;
    const request = requestOneHintReward().then(() => { resolved = true; });
    await flush();
    const p = host.getPlacement()!;
    p.beforeAd(); p.adViewed(); await flush();
    expect(resolved).toBe(false);
    p.afterAd(); p.adBreakDone(); await request;
    expect(resolved).toBe(true);
    expect(host.events.at(-1)).toBe(false);
  });
  it('rejects H5 no-fill and ignores late callbacks', async () => {
    const host = setup('h5-games');
    const { requestOneHintReward } = await import('../src/services/rewardedHintAdService');
    const result = requestOneHintReward().catch(error => error.message);
    await flush();
    const p = host.getPlacement()!;
    p.adBreakDone();
    expect(await result).toMatch(/unavailable/);
    const show = vi.fn(); p.beforeReward(show); p.beforeAd();
    expect(show).not.toHaveBeenCalled();
    expect(host.events.at(-1)).toBe(false);
  });
});

describe('web ad to saved hint', () => {
  function storage() {
    const data = new Map<string,string>();
    const setItem = vi.fn((key:string,value:string)=>{ data.set(key,value); });
    vi.stubGlobal('localStorage',{getItem:(key:string)=>data.get(key) ?? null, setItem});
    return {data,setItem};
  }
  it.each(['gam','h5-games'] as const)('persists exactly one selected lesson for %s even after duplicate events', async provider=>{
    const host=setup(provider), store=storage();
    const {unlockHint,unlockedHints}=await import('../src/services/hintUnlocks');
    const pending=unlockHint('lesson','rover-anatomy');
    await expect(unlockHint('career','level_2_weeds')).rejects.toThrow(/already in progress/);
    await flush();
    if (provider==='gam') {
      host.emit('rewardedSlotReady',{slot:host.slot,makeRewardedVisible:()=>true});
      host.emit('rewardedSlotGranted',{slot:host.slot});
      host.emit('rewardedSlotGranted',{slot:host.slot});
      expect(store.setItem).not.toHaveBeenCalled();
      host.emit('rewardedSlotClosed',{slot:host.slot});
      host.emit('rewardedSlotClosed',{slot:host.slot});
    } else {
      const p=host.getPlacement()!, show=vi.fn();
      p.beforeReward(show); p.beforeReward(show); expect(show).toHaveBeenCalledTimes(1);
      p.beforeAd(); p.adViewed(); p.adViewed(); p.afterAd();
      expect(store.setItem).not.toHaveBeenCalled();
      p.adBreakDone(); p.adBreakDone();
    }
    await pending;
    await unlockHint('lesson','rover-anatomy');
    expect(store.setItem).toHaveBeenCalledTimes(1);
    expect(unlockedHints('lesson')).toEqual(['rover-anatomy']);
    expect(unlockedHints('career')).toEqual([]);
    vi.resetModules();
    expect((await import('../src/services/hintUnlocks')).unlockedHints('lesson')).toEqual(['rover-anatomy']);
  });
  it('does not grant if GAM reports a grant but never closes', async()=>{
    const host=setup('gam'), store=storage();
    const {unlockHint}=await import('../src/services/hintUnlocks');
    const pending=unlockHint('career','level_2_weeds').catch(e=>e.message);
    await flush();
    host.emit('rewardedSlotReady',{slot:host.slot,makeRewardedVisible:()=>true});
    host.emit('rewardedSlotGranted',{slot:host.slot});
    await vi.advanceTimersByTimeAsync(300001);
    expect(await pending).toMatch(/did not finish/);
    expect(store.setItem).not.toHaveBeenCalled();
  });
  it('dismissed H5 ad grants nothing and a retry grants only the requested objective',async()=>{
    const host=setup('h5-games'),store=storage();
    const {unlockHint,unlockedHints}=await import('../src/services/hintUnlocks');
    const failed=unlockHint('career','level_2_weeds').catch(e=>e.message);
    await flush();
    const old=host.getPlacement()!;
    old.beforeAd(); old.adDismissed(); old.afterAd(); old.adBreakDone();
    expect(await failed).toMatch(/dismissed/);
    const next=unlockHint('career','level_2_harvests');
    await flush(); old.adViewed(); old.adBreakDone();
    expect(store.setItem).not.toHaveBeenCalled();
    const current=host.getPlacement()!;
    current.beforeAd(); current.adViewed(); current.afterAd(); current.adBreakDone();
    await next;
    expect(unlockedHints('career')).toEqual(['level_2_harvests']);
    expect(unlockedHints('lesson')).toEqual([]);
    expect(store.setItem).toHaveBeenCalledTimes(1);
  });
});

describe('Android bridge to saved hint', () => {
  function nativeHost() {
    vi.resetModules();
    const data=new Map<string,string>();
    const native={onmessage:null as ((event:{data:string})=>void)|null,postMessage:vi.fn()};
    const events:boolean[]=[];
    vi.stubGlobal('window',{agrifarmaAds:native,setTimeout,clearTimeout,addEventListener:vi.fn(),removeEventListener:vi.fn(),
      dispatchEvent:(event:CustomEvent<{showing:boolean}>)=>{events.push(event.detail.showing);return true;}});
    vi.stubGlobal('localStorage',{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)});
    const reply=(status:string)=> {
      const request=JSON.parse(native.postMessage.mock.calls.at(-1)![0] as string);
      native.onmessage?.({data:JSON.stringify({id:request.id,status})});
    };
    return {native,data,reply,events};
  }
  it('saves only the requested hint after an earned response, once',async()=>{
    const host=nativeHost();
    const {unlockHint,unlockedHints}=await import('../src/services/hintUnlocks');
    const pending=unlockHint('lesson','rover-anatomy');
    expect(host.native.postMessage).toHaveBeenCalledTimes(1);
    host.reply('shown');
    expect(unlockedHints('lesson')).toEqual([]);
    await expect(unlockHint('career','level_2_weeds')).rejects.toThrow(/already in progress/);
    host.reply('earned');host.reply('earned');
    await pending;
    await unlockHint('lesson','rover-anatomy');
    expect(host.native.postMessage).toHaveBeenCalledTimes(1);
    expect(unlockedHints('lesson')).toEqual(['rover-anatomy']);
    expect(unlockedHints('career')).toEqual([]);
    expect(host.events).toEqual([true,false]);
  });
  it('does not save a hint after an unavailable or dismissed native ad',async()=>{
    const host=nativeHost();
    const {unlockHint,unlockedHints}=await import('../src/services/hintUnlocks');
    const pending=unlockHint('lesson','rover-anatomy').catch(e=>e.message);
    host.reply('shown');host.reply('unavailable');host.reply('earned');
    expect(await pending).toMatch(/did not complete/);
    expect(unlockedHints('lesson')).toEqual([]);
    expect(host.data.size).toBe(0);
  });
});
