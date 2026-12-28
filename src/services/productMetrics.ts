import { hasNativeAdBridge } from './nativeAdBridge';

const KEY='agrifarma_product_metrics_consent_v1';
export const productMetricsConfigured = import.meta.env.VITE_PRODUCT_METRICS_ENABLED === 'true';
export type ProductMetric = 'session_started' | 'hint_requested' | 'hint_granted' | 'hint_unavailable' | 'career_level_completed';
let consent=false;
let sessionId: string | null=null;
let generation=0;
const consentListeners=new Set<(value: boolean) => void>();
let observingStorage=false;
export function observeProductMetricsConsent(listener: (value: boolean) => void): () => void {
  consentListeners.add(listener);
  if (!observingStorage && typeof window !== 'undefined') {
    observingStorage=true;
    window.addEventListener('storage',event=>{
      if (event.key !== KEY && event.key !== null) return;
      const next=getProductMetricsConsent();
      if (next !== consent) {
        generation++; sessionId=null; consent=next;
        if (next) recordProductMetric('session_started');
      }
      for (const fn of consentListeners) fn(next);
    });
  }
  listener(getProductMetricsConsent());
  return () => { consentListeners.delete(listener); };
}

export function getProductMetricsConsent(): boolean {
  if (!productMetricsConfigured) return false;
  try { return localStorage.getItem(KEY)==='yes'; } catch { return false; }
}
/** Explicit, separate opt-in. No identifier is persisted across page loads. */
export function setProductMetricsConsent(allowed: boolean) {
  consent=productMetricsConfigured && allowed;
  generation++;
  sessionId=null;
  try { localStorage.setItem(KEY,consent ? 'yes' : 'no'); } catch { /* Session preference still works. */ }
  for (const fn of consentListeners) fn(consent);
  if (consent) recordProductMetric('session_started');
}
export function resumeProductMetrics() {
  if (getProductMetricsConsent()) {
    consent=true;
    recordProductMetric('session_started');
  }
}
export function recordProductMetric(event: ProductMetric, level?: number) {
  if (!productMetricsConfigured || !consent) return;
  const current=generation;
  void (async()=>{
    try {
      sessionId ??= crypto.randomUUID();
      const id=sessionId, eventId=crypto.randomUUID();
      const [{ ensureAppCheck }, { getFunctions, httpsCallable }, { app }] = await Promise.all([
        import('./careerEconomyApi'), import('firebase/functions'), import('../lib/firebaseApp'),
      ]);
      await ensureAppCheck();
      if (!consent || current!==generation || id!==sessionId) return;
      const call=httpsCallable(getFunctions(app,'us-central1'),'recordProductMetric');
      await call({sessionId:id,eventId,event,platform:hasNativeAdBridge() ? 'android' : 'web',
        ...(level === undefined ? {} : {level})});
    } catch { /* Metrics never block play, rewards or navigation. */ }
  })();
}
