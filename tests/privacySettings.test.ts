import { describe, expect, it, vi } from 'vitest';
import { openPrivacySettings, type PrivacyWindow } from '../src/services/privacySettings';

describe('privacy settings', () => {
  it('opens Google settings only after the consent API is ready', async () => {
    const show = vi.fn();
    const queue: Array<Record<string, () => void>> = [];
    const host: PrivacyWindow = { googlefc: { callbackQueue: queue, showRevocationMessage: show } };
    const result = openPrivacySettings(host, 'google');
    expect(show).not.toHaveBeenCalled();
    queue[0].CONSENT_API_READY();
    await result;
    expect(show).toHaveBeenCalledOnce();
  });
  it('does not open a stale queued message after a timeout', async () => {
    const show = vi.fn();
    const queue: Array<Record<string, () => void>> = [];
    const host: PrivacyWindow = { googlefc: { callbackQueue: queue, showRevocationMessage: show } };
    await expect(openPrivacySettings(host, 'google', 5)).rejects.toThrow(/did not respond/);
    queue[0].CONSENT_API_READY();
    expect(show).not.toHaveBeenCalled();
  });
  it('supports an operator CMP and reports missing providers', async () => {
    const show = vi.fn();
    await openPrivacySettings({ agrifarmaOpenPrivacySettings: show }, 'custom');
    expect(show).toHaveBeenCalledOnce();
    await expect(openPrivacySettings({}, 'custom')).rejects.toThrow(/unavailable/);
  });
});
