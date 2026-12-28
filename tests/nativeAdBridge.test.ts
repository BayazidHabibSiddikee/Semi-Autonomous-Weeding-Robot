import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function setup() {
  const messages: string[] = [], states: boolean[] = [];
  const native = { postMessage:vi.fn((value: string) => messages.push(value)), onmessage:null as null | ((event: {data:string}) => void) };
  const host = { agrifarmaAds:native, setTimeout, clearTimeout,
    dispatchEvent:vi.fn((event: CustomEvent<{showing:boolean}>) => { states.push(event.detail.showing); return true; }) };
  vi.stubGlobal('window',host);
  const respond = (status: string, id = JSON.parse(messages.at(-1)!).id) => native.onmessage?.({data:JSON.stringify({id,status})});
  return { native, messages, states, respond };
}
beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Android ad bridge', () => {
  it('only rewards the matching request and resumes after dismissal', async () => {
    const host=setup();
    const { requestNativeAdAction }=await import('../src/services/nativeAdBridge');
    let resolved=false;
    const result=requestNativeAdAction('reward').then(() => { resolved=true; });
    host.respond('earned','other'); await Promise.resolve(); expect(resolved).toBe(false);
    host.respond('shown'); host.respond('shown');
    expect(host.states).toEqual([true]);
    host.respond('earned'); await result;
    expect(host.states).toEqual([true,false]);
    host.respond('earned'); expect(host.states).toEqual([true,false]);
  });
  it('routes the game hint offer to the native host', async () => {
    const host=setup();
    const { isRewardedHintAdConfigured, requestOneHintReward }=await import('../src/services/rewardedHintAdService');
    expect(isRewardedHintAdConfigured()).toBe(true);
    const result=requestOneHintReward();
    expect(JSON.parse(host.messages[0]).action).toBe('reward');
    host.respond('shown'); host.respond('earned');
    await result;
    expect(host.states).toEqual([true,false]);
  });
  it('rejects unavailable and duplicate requests without granting', async () => {
    const host=setup();
    const { requestNativeAdAction }=await import('../src/services/nativeAdBridge');
    const result=requestNativeAdAction('reward').catch(e => e.message);
    await expect(requestNativeAdAction('reward')).rejects.toThrow(/already in progress/);
    host.respond('shown'); host.respond('unavailable');
    expect(await result).toMatch(/No hint/);
    expect(host.states).toEqual([true,false]);
  });
  it('supports privacy settings and times out stale requests', async () => {
    const host=setup();
    const { requestNativeAdAction }=await import('../src/services/nativeAdBridge');
    const privacy=requestNativeAdAction('privacy');
    expect(JSON.parse(host.messages[0]).action).toBe('privacy');
    host.respond('done'); await privacy;
    const reward=requestNativeAdAction('reward').catch(e => e.message);
    await vi.advanceTimersByTimeAsync(400001);
    expect(await reward).toMatch(/did not respond/);
    host.respond('earned'); expect(host.states).toEqual([]);
  });
  it('waits for privacy completion and reports an unavailable form separately', async () => {
    const host=setup();
    const { requestNativeAdAction }=await import('../src/services/nativeAdBridge');
    let settled=false;
    const privacy=requestNativeAdAction('privacy').catch(e=>e.message).then(value=>{ settled=true; return value; });
    await vi.advanceTimersByTimeAsync(20000);
    expect(settled).toBe(false);
    host.respond('unavailable');
    expect(await privacy).toMatch(/Privacy settings are unavailable/);
    expect(host.states).toEqual([]);
  });
});

describe('Android ad to saved hint',()=>{
  it.each([['career','level_2_weeds'],['lesson','field-sensing']] as const)('grants one %s hint and ignores stale responses', async(scope,id)=>{
    const host=setup(), saved=new Map<string,string>();
    const setItem=vi.fn((k:string,v:string)=>{saved.set(k,v);});
    vi.stubGlobal('localStorage',{getItem:(k:string)=>saved.get(k) ?? null,setItem});
    const {unlockHint,unlockedHints}=await import('../src/services/hintUnlocks');
    const dismissed=unlockHint(scope,id).catch(e=>e.message);
    const oldId=JSON.parse(host.messages[0]).id;
    host.respond('shown'); host.respond('unavailable');
    expect(await dismissed).toMatch(/No hint/);
    const pending=unlockHint(scope,id);
    await expect(unlockHint('lesson','collision-basics')).rejects.toThrow(/already in progress/);
    host.respond('shown'); host.respond('earned',oldId);
    expect(setItem).not.toHaveBeenCalled();
    host.respond('earned'); host.respond('earned');
    await pending;
    await unlockHint(scope,id);
    expect(host.messages).toHaveLength(2);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(unlockedHints(scope)).toEqual([id]);
    expect(unlockedHints(scope==='career'?'lesson':'career')).toEqual([]);
    expect(host.states).toEqual([true,false,true,false]);
    vi.resetModules();
    expect((await import('../src/services/hintUnlocks')).unlockedHints(scope)).toEqual([id]);
  });
});
