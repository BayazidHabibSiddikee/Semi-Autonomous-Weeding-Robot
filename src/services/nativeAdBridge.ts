type NativeBridge = {
  postMessage: (message: string) => void;
  onmessage: ((event: { data: string }) => void) | null;
};
type NativeWindow = Window & { agrifarmaAds?: NativeBridge };
type Pending = { action: 'reward' | 'privacy'; resolve: () => void; reject: (error: Error) => void; timer: number; showing: boolean };
let connected: NativeBridge | undefined;
let sequence = 0;
const pending = new Map<string,Pending>();
function bridge(): NativeBridge | undefined {
  return typeof window === 'undefined' ? undefined : (window as NativeWindow).agrifarmaAds;
}
export function hasNativeAdBridge(): boolean { return Boolean(bridge()?.postMessage); }
function adState(showing: boolean) {
  window.dispatchEvent(new CustomEvent('agrifarma-rewarded-ad-state',{detail:{showing}}));
}
function connect(native: NativeBridge) {
  if (connected === native) return;
  connected = native;
  native.onmessage = event => {
    let response: { id?: string; status?: string };
    try { response = JSON.parse(event.data); } catch { return; }
    if (!response || typeof response.id !== 'string') return;
    const request = pending.get(response.id);
    if (!request) return;
    if (response.status === 'shown' && request.action === 'reward') {
      if (!request.showing) { request.showing=true; adState(true); }
      return;
    }
    if (!['earned','unavailable','done'].includes(response.status ?? '')) return;
    pending.delete(response.id); window.clearTimeout(request.timer);
    if (request.showing) adState(false);
    if ((request.action === 'reward' && response.status === 'earned') ||
        (request.action === 'privacy' && response.status === 'done')) request.resolve();
    else request.reject(new Error(request.action === 'privacy' ? 'Privacy settings are unavailable. Please try again.' :
      'The rewarded ad was unavailable or did not complete. No hint was unlocked.'));
  };
}
export function requestNativeAdAction(action: 'reward' | 'privacy'): Promise<void> {
  const native = bridge();
  if (!native) return Promise.reject(new Error('Native advertising is unavailable.'));
  if ([...pending.values()].some(request => request.action === action)) {
    return Promise.reject(new Error('This advertising request is already in progress.'));
  }
  connect(native);
  const id = `native_${Date.now()}_${++sequence}`;
  return new Promise((resolve,reject) => {
    const timer = window.setTimeout(() => {
      const request = pending.get(id); pending.delete(id);
      if (request?.showing) adState(false);
      reject(new Error('Native advertising did not respond. No hint was unlocked.'));
    },action === 'reward' ? 400000 : 300000);
    pending.set(id,{action,resolve,reject,timer,showing:false});
    try { native.postMessage(JSON.stringify({id,action})); }
    catch {
      window.clearTimeout(timer); pending.delete(id);
      reject(new Error('Native advertising could not be requested.'));
    }
  });
}
