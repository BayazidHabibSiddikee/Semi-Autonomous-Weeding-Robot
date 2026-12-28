import React, { useEffect, useRef, useState } from 'react';
import { observeGoogleAdsConsent } from '../services/googleAdsConsent';
import { hasNativeAdBridge } from '../services/nativeAdBridge';
import { loadAdsense } from '../services/adsenseLoader';

const client = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
const slot = import.meta.env.VITE_ADSENSE_LEARNING_SLOT as string | undefined;

/** A single optional display placement on the learning page, away from the game. */
export function LearningDisplayAd() {
  const nativeHost = hasNativeAdBridge();
  const [consent, setConsent] = useState(false);
  const [ready, setReady] = useState(false);
  const pushed = useRef(false);
  useEffect(() => {
    if (nativeHost || !client || !slot) return;
    return observeGoogleAdsConsent(setConsent);
  }, []);
  useEffect(() => {
    if (!consent || !client || !slot) { setReady(false); pushed.current = false; return; }
    let cancelled = false;
    void loadAdsense(client, {
      rewardedSlot: import.meta.env.VITE_H5_GAMES_ADMOB_REWARDED_SLOT,
      test: import.meta.env.VITE_H5_GAMES_TEST_MODE === 'true',
    }).then(() => { if (!cancelled) setReady(true); }).catch(() => { if (!cancelled) setReady(false); });
    return () => { cancelled = true; };
  }, [consent]);
  useEffect(() => {
    if (!ready || !consent || pushed.current) return;
    try { (window.adsbygoogle = window.adsbygoogle ?? []).push({}); pushed.current = true; }
    catch { setReady(false); }
  }, [ready, consent]);
  if (nativeHost || !client || !slot || !consent || !ready) return null;
  return <aside aria-label="Advertisement" className="mx-auto mt-[150px] max-w-3xl border-t border-[#174D36]/15 pt-4">
    <p className="mb-2 text-center text-xs text-[#667368]">Advertisement</p>
    <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={client} data-ad-slot={slot}
      data-ad-format="auto" data-full-width-responsive="true" />
  </aside>;
}
