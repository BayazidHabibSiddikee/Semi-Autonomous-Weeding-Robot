import { recordProductMetric } from './productMetrics';
import { hasNativeAdBridge, requestNativeAdAction } from './nativeAdBridge';
import { observeGoogleAdsConsent, requireGoogleAdsConsent } from './googleAdsConsent';
import { loadAdsense } from './adsenseLoader';
type GoogleRewardedSlotEvent = { slot: GoogleRewardedSlot; makeRewardedVisible?: () => boolean };
type GoogleRewardedSlot = { addService: (service: unknown) => GoogleRewardedSlot };
type GooglePubAdsService = {
  addEventListener: (name: string, callback: (event: GoogleRewardedSlotEvent) => void) => void;
  removeEventListener: (name: string, callback: (event: GoogleRewardedSlotEvent) => void) => void;
};
type GooglePublisherTag = {
  cmd: Array<() => void>;
  enums: { OutOfPageFormat: { REWARDED: unknown } };
  defineOutOfPageSlot: (path: string, format: unknown) => GoogleRewardedSlot | null;
  pubads: () => GooglePubAdsService;
  enableServices: () => void;
  display: (slot: GoogleRewardedSlot) => void;
  destroySlots: (slots: GoogleRewardedSlot[]) => void;
};
type H5RewardPlacement = {
  type: 'reward';
  name: string;
  beforeAd: () => void;
  afterAd: () => void;
  beforeReward: (showAd: () => void) => void;
  adDismissed: () => void;
  adViewed: () => void;
  adBreakDone: () => void;
};
type H5AdApi = {
  adsbygoogle?: Array<H5RewardPlacement | Record<string, unknown>>;
  adBreak?: (placement: H5RewardPlacement) => void;
  adConfig?: (config: { preloadAdBreaks: 'auto'; sound: 'on' | 'off' }) => void;
};

declare global {
  interface Window extends H5AdApi { googletag?: GooglePublisherTag; }
}

const AD_PROVIDER = (import.meta.env.VITE_REWARDED_AD_PROVIDER as string | undefined) ?? 'gam';
const GAM_AD_UNIT_PATH = import.meta.env.VITE_GAM_REWARDED_AD_UNIT_PATH as string | undefined;
const H5_AD_CLIENT = import.meta.env.VITE_H5_GAMES_AD_CLIENT as string | undefined;
const H5_ADMOB_REWARDED_SLOT = import.meta.env.VITE_H5_GAMES_ADMOB_REWARDED_SLOT as string | undefined;
const H5_TEST_MODE = import.meta.env.VITE_H5_GAMES_TEST_MODE === 'true';
let activeRequest = false;
let h5LoadPromise: Promise<void> | undefined;
let h5Configured = false;

function setRewardedAdShowing(showing: boolean) {
  window.dispatchEvent(new CustomEvent('agrifarma-rewarded-ad-state', { detail: { showing } }));
}

function loadGamPublisherTag(): Promise<GooglePublisherTag> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Rewarded ads require a browser.'));
  window.googletag = window.googletag ?? ({ cmd: [] } as unknown as GooglePublisherTag);
  const existing = document.querySelector<HTMLScriptElement>('script[data-agrifarma-gpt]');
  if (!existing) {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    script.dataset.agrifarmaGpt = 'true';
    document.head.appendChild(script);
  }
  return new Promise((resolve, reject) => {
    const tag = window.googletag!;
    const timer = window.setTimeout(() => reject(new Error('Rewarded ad service did not become ready.')), 12000);
    tag.cmd.push(() => {
      window.clearTimeout(timer);
      resolve(tag);
    });
  });
}

function loadH5GamesAdApi(): Promise<void> {
  if (!H5_AD_CLIENT) return Promise.reject(new Error('H5 Games ads are not configured for this deployment.'));
  if (h5LoadPromise) return h5LoadPromise;
  window.adsbygoogle = window.adsbygoogle ?? [];
  window.adBreak = window.adBreak ?? ((placement) => { window.adsbygoogle?.push(placement); });
  window.adConfig = window.adConfig ?? ((config) => { window.adsbygoogle?.push(config); });
  h5LoadPromise = loadAdsense(H5_AD_CLIENT, { rewardedSlot: H5_ADMOB_REWARDED_SLOT, test: H5_TEST_MODE })
    .catch(error => { h5LoadPromise = undefined; throw error; });
  return h5LoadPromise;
}

const consentCancelled = () => new Error('Advertising consent changed. No hint was unlocked.');
function ensureConsent(signal: AbortSignal) { if (signal.aborted) throw consentCancelled(); }
function waitWithConsent<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(consentCancelled()); };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    operation.then(value => { signal.removeEventListener('abort', abort); resolve(value); },
      error => { signal.removeEventListener('abort', abort); reject(error); });
  });
}

async function requestH5GamesReward(signal: AbortSignal): Promise<void> {
  ensureConsent(signal);
  await waitWithConsent(loadH5GamesAdApi(), signal);
  ensureConsent(signal);
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let viewed = false, dismissed = false, requested = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      setRewardedAdShowing(false);
      error ? reject(error) : resolve();
    };
    const onAbort = () => finish(consentCancelled());
    const timer = window.setTimeout(() => finish(new Error('No rewarded ad was completed.')), 90000);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) return onAbort();
    if (!h5Configured) {
      window.adConfig?.({ preloadAdBreaks: 'auto', sound: 'on' });
      h5Configured = true;
    }
    if (!window.adBreak) return finish(new Error('H5 Games rewarded ads are unavailable.'));
    try { window.adBreak({
      type: 'reward',
      name: 'agrifarma_one_hint',
      beforeAd: () => { if (!settled) setRewardedAdShowing(true); },
      afterAd: () => { if (!settled) setRewardedAdShowing(false); },
      // The caller has already shown the player the named one-hint offer and
      // received an explicit opt-in click before this placement is requested.
      beforeReward: (showAd) => {
        if (settled || requested) return;
        requested = true;
        try { showAd(); } catch { finish(new Error('Could not open the rewarded ad.')); }
      },
      adDismissed: () => { if (!settled) dismissed = true; },
      adViewed: () => { if (!settled) viewed = true; },
      // The provider calls this after afterAd, when gameplay can safely resume.
      adBreakDone: () => {
        if (viewed && !dismissed) finish();
        else finish(new Error('A rewarded ad was unavailable or dismissed; no hint was unlocked.'));
      },
    }); } catch { finish(new Error('The rewarded ad could not be requested.')); }
  });
}

async function requestGamReward(signal: AbortSignal): Promise<void> {
  if (!GAM_AD_UNIT_PATH) throw new Error('Rewarded ads are not configured for this deployment.');
  ensureConsent(signal);
  const tag = await waitWithConsent(loadGamPublisherTag(), signal);
  ensureConsent(signal);
  await new Promise<void>((resolve, reject) => {
    let settled = false, granted = false, closed = false, visible = false;
    let slot: GoogleRewardedSlot | null = null;
    let pubads: GooglePubAdsService | null = null;
    let closeGrace: number | undefined;
    const onReady = (event: GoogleRewardedSlotEvent) => {
      if (settled || event.slot !== slot || visible || !event.makeRewardedVisible) return;
      visible = true;
      setRewardedAdShowing(true);
      let opened = false;
      try { opened = event.makeRewardedVisible(); } catch { /* Provider failed to display. */ }
      if (!opened) finish(new Error('Could not open the rewarded ad.'));
      else if (!settled) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => finish(new Error('The rewarded ad did not finish.')), 300000);
      }
    };
    const onGranted = (event: GoogleRewardedSlotEvent) => {
      if (settled || event.slot !== slot || !visible) return;
      granted = true;
      if (closed) finish();
    };
    const onClosed = (event: GoogleRewardedSlotEvent) => {
      if (settled || event.slot !== slot || !visible || closed) return;
      closed = true;
      setRewardedAdShowing(false);
      if (granted) finish();
      else {
        // GPT documents that close can precede grant. Keep the listener briefly.
        closeGrace = window.setTimeout(() => finish(granted ? undefined : new Error('Ad closed before the reward was granted.')), 2000);
      }
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (closeGrace !== undefined) window.clearTimeout(closeGrace);
      if (pubads) {
        pubads.removeEventListener('rewardedSlotReady', onReady);
        pubads.removeEventListener('rewardedSlotGranted', onGranted);
        pubads.removeEventListener('rewardedSlotClosed', onClosed);
      }
      if (slot) { try { tag.destroySlots([slot]); } catch { /* Provider cleanup failed. */ } }
      setRewardedAdShowing(false);
      error ? reject(error) : resolve();
    };
    const onAbort = () => finish(consentCancelled());
    let timer = window.setTimeout(() => finish(new Error('No rewarded ad was available.')), 90000);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) return onAbort();
    tag.cmd.push(() => {
      if (settled) return;
      try {
        slot = tag.defineOutOfPageSlot(GAM_AD_UNIT_PATH, tag.enums.OutOfPageFormat.REWARDED);
        if (!slot) return finish(new Error('A rewarded ad is unavailable right now.'));
        pubads = tag.pubads();
        slot.addService(pubads);
        pubads.addEventListener('rewardedSlotReady', onReady);
        pubads.addEventListener('rewardedSlotGranted', onGranted);
        pubads.addEventListener('rewardedSlotClosed', onClosed);
        tag.enableServices();
        tag.display(slot);
      } catch {
        finish(new Error('The rewarded ad could not be requested.'));
      }
    });
  });
}

/** Resolves only after the selected Google provider confirms the rewarded view. */
export async function requestOneHintReward(): Promise<void> {
  if (activeRequest) throw new Error('A rewarded ad is already in progress.');
  activeRequest = true;
  recordProductMetric('hint_requested');
  let unsubscribe: (() => void) | undefined;
  try {
    // The Android host obtains consent through UMP before loading an AdMob ad.
    if (hasNativeAdBridge()) { await requestNativeAdAction('reward'); }
    else {
    await requireGoogleAdsConsent();
    const controller = new AbortController();
    unsubscribe = observeGoogleAdsConsent(allowed => { if (!allowed) controller.abort(); });
    ensureConsent(controller.signal);
    if (AD_PROVIDER === 'h5-games') await requestH5GamesReward(controller.signal);
    else if (AD_PROVIDER === 'gam') await requestGamReward(controller.signal);
    else throw new Error('The rewarded ad provider is not supported.');
    }
    recordProductMetric('hint_granted');
  } catch (error) {
    recordProductMetric('hint_unavailable');
    throw error;
  } finally {
    unsubscribe?.();
    activeRequest = false;
  }
}

export function isRewardedHintAdConfigured(): boolean {
  if (hasNativeAdBridge()) return true;
  if (AD_PROVIDER === 'h5-games') return Boolean(H5_AD_CLIENT);
  return AD_PROVIDER === 'gam' && Boolean(GAM_AD_UNIT_PATH);
}
