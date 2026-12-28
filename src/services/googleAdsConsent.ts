type TCData = {
  cmpStatus?: string;
  gdprApplies?: boolean;
  eventStatus?: string;
  purpose?: { consents?: Record<string, boolean> };
  vendor?: { consents?: Record<string, boolean> };
};
type TcfApi = (command: 'addEventListener', version: 2, callback: (data: TCData, success: boolean) => void) => void;

let listening = false;
let allowed = false;
let lastData: TCData | undefined;
let lastSuccess = false;
const listeners = new Set<(value: boolean) => void>();

/** Require an explicit CMP signal before loading Google advertising code. */
export function hasGoogleAdsConsent(data: TCData, success: boolean, regionalPermission = false): boolean {
  if (!success || data?.cmpStatus !== 'loaded' ||
      (data.eventStatus !== 'tcloaded' && data.eventStatus !== 'useractioncomplete')) return false;
  // Outside GDPR, require a separate affirmative decision from the configured regional CMP.
  if (data.gdprApplies === false) return regionalPermission === true;
  return Boolean(data.vendor?.consents?.['755'] === true &&
    data.purpose?.consents?.['1'] === true && data.purpose?.consents?.['2'] === true);
}

function refreshConsent() {
  let regionalPermission = false;
  try {
    const host = window as unknown as { agrifarmaRegionalAdsAllowed?: () => boolean };
    regionalPermission = host.agrifarmaRegionalAdsAllowed?.() === true;
  } catch { /* An unavailable regional decision keeps ads off. */ }
  allowed = Boolean(lastData && hasGoogleAdsConsent(lastData, lastSuccess, regionalPermission));
  for (const listener of listeners) listener(allowed);
}

function connect(): boolean {
  if (listening) return true;
  const api = (window as unknown as { __tcfapi?: TcfApi }).__tcfapi;
  if (!api) return false;
  listening = true;
  try {
    api('addEventListener', 2, (data, success) => {
      lastData = data; lastSuccess = success;
      refreshConsent();
    });
  } catch { listening = false; allowed = false; return false; }
  window.addEventListener('agrifarma-ad-privacy-changed', refreshConsent);
  return true;
}

export function observeGoogleAdsConsent(listener: (value: boolean) => void): () => void {
  if (typeof window === 'undefined') { listener(false); return () => {}; }
  listeners.add(listener); connect(); listener(allowed);
  const retry = window.setInterval(() => { if (connect()) window.clearInterval(retry); }, 1000);
  return () => { listeners.delete(listener); window.clearInterval(retry); };
}

export async function requireGoogleAdsConsent(): Promise<void> {
  if (typeof window === 'undefined' || !connect()) throw new Error('Advertising consent is unavailable. Use your privacy settings to enable ads.');
  if (allowed) return;
  await new Promise<void>((resolve, reject) => {
    const listener = (value: boolean) => {
      if (value) { clearTimeout(timer); listeners.delete(listener); resolve(); }
    };
    const timer = window.setTimeout(() => { listeners.delete(listener); reject(new Error('Advertising consent was not granted.')); }, 2000);
    listeners.add(listener);
    if (allowed) listener(true);
  });
}
