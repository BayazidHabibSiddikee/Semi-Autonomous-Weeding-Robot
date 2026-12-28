import { describe, expect, it } from 'vitest';
import { hasGoogleAdsConsent } from '../src/services/googleAdsConsent';

describe('Google advertising consent gate', () => {
  const consent = { cmpStatus: 'loaded', eventStatus: 'tcloaded',
    purpose: { consents: { '1': true, '2': true } }, vendor: { consents: { '755': true } } };
  it('requires a completed CMP signal and Google vendor and purpose consent', () => {
    expect(hasGoogleAdsConsent(consent, true)).toBe(true);
    expect(hasGoogleAdsConsent({ ...consent, eventStatus: 'useractioncomplete' }, true)).toBe(true);
    expect(hasGoogleAdsConsent(consent, false)).toBe(false);
    expect(hasGoogleAdsConsent({ ...consent, eventStatus: 'cmpuishown' }, true)).toBe(false);
    expect(hasGoogleAdsConsent({ ...consent, vendor: { consents: {} } }, true)).toBe(false);
    expect(hasGoogleAdsConsent({ ...consent, purpose: { consents: { '1': true } } }, true)).toBe(false);
    expect(hasGoogleAdsConsent({}, true)).toBe(false);
  });
  it('requires a separate regional decision when GDPR does not apply', () => {
    const outside = { ...consent, gdprApplies: false };
    expect(hasGoogleAdsConsent(outside, true)).toBe(false);
    expect(hasGoogleAdsConsent(outside, true, true)).toBe(true);
    expect(hasGoogleAdsConsent({ ...outside, eventStatus:'cmpuishown' }, true, true)).toBe(false);
    expect(hasGoogleAdsConsent({ ...consent, gdprApplies:true, vendor:{consents:{}} }, true, true)).toBe(false);
  });
});
