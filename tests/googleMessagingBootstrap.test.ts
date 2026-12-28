import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  load: vi.fn().mockResolvedValue(undefined), observe: vi.fn(), native: vi.fn().mockReturnValue(false),
}));
vi.mock('../src/services/adsenseLoader', () => ({ loadAdsense: mocks.load }));
vi.mock('../src/services/googleAdsConsent', () => ({ observeGoogleAdsConsent: mocks.observe }));
vi.mock('../src/services/nativeAdBridge', () => ({ hasNativeAdBridge: mocks.native }));

describe('Google messaging bootstrap', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); vi.clearAllMocks(); });
  it('loads once only after explicit opt-in and skips the native host', async () => {
    vi.stubGlobal('window', {});
    vi.stubEnv('VITE_PRIVACY_CMP', 'google');
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-8111347450226500');
    vi.stubEnv('VITE_GOOGLE_CMP_TAG_ENABLED', 'false');
    const { initializeGoogleMessaging } = await import('../src/services/googleMessagingBootstrap');
    initializeGoogleMessaging();
    expect(mocks.load).not.toHaveBeenCalled();
    vi.stubEnv('VITE_GOOGLE_CMP_TAG_ENABLED', 'true');
    mocks.native.mockReturnValueOnce(true);
    initializeGoogleMessaging();
    expect(mocks.load).not.toHaveBeenCalled();
    initializeGoogleMessaging(); initializeGoogleMessaging();
    await Promise.resolve();
    expect(mocks.load).toHaveBeenCalledOnce();
    expect(mocks.observe).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
