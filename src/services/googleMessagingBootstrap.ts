import { loadAdsense } from './adsenseLoader';
import { observeGoogleAdsConsent } from './googleAdsConsent';
import { hasNativeAdBridge } from './nativeAdBridge';

let started = false;

/** Opt-in bootstrap for a published Google Privacy & Messaging configuration. */
export function initializeGoogleMessaging(): void {
  if (started || typeof window === 'undefined' || hasNativeAdBridge() ||
      import.meta.env.VITE_PRIVACY_CMP !== 'google' ||
      import.meta.env.VITE_GOOGLE_CMP_TAG_ENABLED !== 'true') return;
  const client = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
  if (!client || !/^ca-pub-\d{16}$/.test(client)) return;
  started = true;
  // Google's standard tag also bootstraps published messaging. Keep its H5
  // options consistent with the later rewarded placement loader.
  const h5 = import.meta.env.VITE_REWARDED_AD_PROVIDER === 'h5-games';
  void loadAdsense(client, {
    rewardedSlot: h5 ? import.meta.env.VITE_H5_GAMES_ADMOB_REWARDED_SLOT : undefined,
    test: h5 && import.meta.env.VITE_H5_GAMES_TEST_MODE === 'true',
  }).then(() => {
    // Keep listening for the CMP API as it may become available after the tag.
    observeGoogleAdsConsent(() => {});
  }).catch(() => {
    started = false;
    // Advertising remains unavailable; normal gameplay continues.
  });
}
