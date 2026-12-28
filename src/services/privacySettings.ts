import { hasNativeAdBridge, requestNativeAdAction } from './nativeAdBridge';
type GooglePrivacy = {
  callbackQueue?: { push: (item: Record<string, () => void>) => unknown };
  showRevocationMessage?: () => void;
};

export type PrivacyWindow = {
  googlefc?: GooglePrivacy;
  agrifarmaOpenPrivacySettings?: () => void | Promise<void>;
};

/** Open the configured CMP only in response to a user action. */
export async function openPrivacySettings(host: PrivacyWindow, provider: string, timeoutMs = 2500): Promise<void> {
  if (hasNativeAdBridge()) return requestNativeAdAction('privacy');
  if (provider === 'custom' && typeof host.agrifarmaOpenPrivacySettings === 'function') {
    await host.agrifarmaOpenPrivacySettings();
    return;
  }
  if (provider !== 'google') throw new Error('Privacy settings are unavailable until a consent provider is configured.');
  await new Promise<void>((resolve, reject) => {
    let finished = false;
    const timer = setTimeout(() => {
      finished = true;
      reject(new Error('The consent provider did not respond. Please try again.'));
    }, timeoutMs);
    const show = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        if (!host.googlefc?.showRevocationMessage) throw new Error('The consent provider is unavailable.');
        host.googlefc.showRevocationMessage();
        resolve();
      } catch (error) { reject(error); }
    };
    try {
      const googlefc: GooglePrivacy = host.googlefc ?? {};
      if (!googlefc.callbackQueue) googlefc.callbackQueue = [] as Array<Record<string, () => void>>;
      host.googlefc = googlefc;
      googlefc.callbackQueue.push({ CONSENT_API_READY: show });
    } catch (error) {
      finished = true;
      clearTimeout(timer);
      reject(error);
    }
  });
}
