import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { PrivacyFooter } from '../../src/components/PrivacyFooter';
import { observeGoogleAdsConsent } from '../../src/services/googleAdsConsent';
import type { PrivacyWindow } from '../../src/services/privacySettings';

let shown = 0;
const host = window as unknown as PrivacyWindow;
host.googlefc = {
  callbackQueue: { push: item => item.CONSENT_API_READY() },
  showRevocationMessage: () => { shown++; },
};
const root = createRoot(document.getElementById('root')!);
flushSync(() => root.render(<PrivacyFooter />));
const delay = () => new Promise(resolve => setTimeout(resolve, 30));
async function run() {
  let regional = false;
  const consentHost = window as unknown as {
    __tcfapi: (command: string, version: number, callback: (data: unknown, success: boolean) => void) => void;
    agrifarmaRegionalAdsAllowed: () => boolean;
  };
  consentHost.__tcfapi = (_command, _version, callback) => callback({ cmpStatus:'loaded', eventStatus:'tcloaded', gdprApplies:false },true);
  consentHost.agrifarmaRegionalAdsAllowed = () => regional;
  const decisions: boolean[] = [];
  const stop = observeGoogleAdsConsent(value => decisions.push(value));
  regional = true; window.dispatchEvent(new Event('agrifarma-ad-privacy-changed'));
  regional = false; window.dispatchEvent(new Event('agrifarma-ad-privacy-changed'));
  stop();
  if (!decisions.includes(true) || decisions.at(-1) !== false) throw new Error('Regional consent did not update.');
  await delay();
  const link = document.querySelector<HTMLAnchorElement>('a[href="#privacy"]')!;
  link.click();
  await delay();
  const dialog = document.querySelector('dialog')!;
  if (!dialog.open) throw new Error('Privacy dialog did not open.');
  const exportButton = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('Export cloud data'));
  if (!exportButton) throw new Error('Cloud export entry point is missing.');
  exportButton.click();
  for (let i = 0; i < 50 && !dialog.textContent?.includes('Sign in to export your cloud data.'); i++) await delay();
  if (!dialog.textContent?.includes('Sign in to export your cloud data.')) throw new Error('Signed-out export did not explain sign-in.');
  const button = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('Manage advertising privacy'))!;
  button.click();
  await delay();
  if (shown !== 1 || dialog.open) throw new Error('Consent settings did not open and close correctly.');
  if (location.hash) throw new Error('Privacy hash remained after closing.');
  location.hash = '#privacy';
  await delay();
  if (!dialog.open) throw new Error('Privacy deep link did not open.');
  dialog.close();
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
