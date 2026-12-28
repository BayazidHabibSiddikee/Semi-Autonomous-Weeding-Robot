import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({check:vi.fn(),call:vi.fn(),native:vi.fn(()=>false)}));
vi.mock('../src/services/careerEconomyApi',()=>({ensureAppCheck:mocks.check}));
vi.mock('../src/services/nativeAdBridge',()=>({hasNativeAdBridge:mocks.native}));
vi.mock('../src/lib/firebaseApp',()=>({app:{}}));
vi.mock('firebase/functions',()=>({getFunctions:()=>({}),httpsCallable:()=>mocks.call}));
const key='agrifarma_product_metrics_consent_v1';
let storage:Map<string,string>;
let host:EventTarget;
beforeEach(()=>{
  vi.resetModules(); vi.stubEnv('VITE_PRODUCT_METRICS_ENABLED','true');
  storage=new Map(); host=new EventTarget();
  vi.stubGlobal('window',host);
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k) ?? null,setItem:(k:string,v:string)=>storage.set(k,v)});
  mocks.check.mockReset().mockResolvedValue(undefined); mocks.call.mockReset().mockResolvedValue({});
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe('optional product metrics',()=>{
  it('sends nothing before opt-in and sends only the allowed fields afterward',async()=>{
    const m=await import('../src/services/productMetrics');
    m.recordProductMetric('hint_requested');
    expect(mocks.check).not.toHaveBeenCalled();
    m.setProductMetricsConsent(true);
    await vi.waitFor(()=>expect(mocks.call).toHaveBeenCalledTimes(1));
    expect(mocks.call.mock.calls[0][0]).toMatchObject({event:'session_started',platform:'web'});
    expect(Object.keys(mocks.call.mock.calls[0][0]).sort()).toEqual(['event','eventId','platform','sessionId']);
    m.recordProductMetric('career_level_completed',3);
    await vi.waitFor(()=>expect(mocks.call).toHaveBeenCalledTimes(2));
    expect(mocks.call.mock.calls[1][0].sessionId).toBe(mocks.call.mock.calls[0][0].sessionId);
    m.setProductMetricsConsent(false);
    m.recordProductMetric('hint_requested');
    expect(storage.get(key)).toBe('no');
    expect(mocks.call).toHaveBeenCalledTimes(2);
  });
  it('drops pending sends after withdrawal, including from another tab',async()=>{
    let release!:()=>void;
    mocks.check.mockImplementation(()=>new Promise<void>(resolve=>{release=resolve;}));
    const m=await import('../src/services/productMetrics');
    const stop=m.observeProductMetricsConsent(()=>{});
    m.setProductMetricsConsent(true);
    await vi.waitFor(()=>expect(release).toBeTypeOf('function'));
    storage.set(key,'no');
    const event=new Event('storage'); Object.defineProperty(event,'key',{value:key}); host.dispatchEvent(event);
    release();
    await new Promise(r=>setTimeout(r,20));
    expect(mocks.call).not.toHaveBeenCalled();
    stop();
  });
  it('cannot opt in when the deployment has disabled metrics',async()=>{
    vi.stubEnv('VITE_PRODUCT_METRICS_ENABLED','false');
    const m=await import('../src/services/productMetrics');
    m.setProductMetricsConsent(true);
    expect(m.getProductMetricsConsent()).toBe(false);
    expect(mocks.check).not.toHaveBeenCalled();
  });
});
