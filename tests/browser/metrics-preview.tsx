import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { PrivacyFooter } from '../../src/components/PrivacyFooter';

flushSync(()=>createRoot(document.getElementById('root')!).render(<PrivacyFooter />));
const delay=()=>new Promise(resolve=>setTimeout(resolve,30));
async function run() {
  document.querySelector<HTMLAnchorElement>('a[href="#privacy"]')!.click(); await delay();
  const checkbox=document.querySelector<HTMLInputElement>('input[type=checkbox]');
  if (!checkbox || checkbox.checked) throw new Error('Metrics must default off.');
  checkbox.click(); await delay();
  const key='agrifarma_product_metrics_consent_v1';
  if (!checkbox.checked || localStorage.getItem(key)!=='yes') throw new Error('Opt-in was not saved.');
  localStorage.setItem(key,'no');
  window.dispatchEvent(new StorageEvent('storage',{key,newValue:'no'})); await delay();
  if (checkbox.checked) throw new Error('Cross-tab withdrawal was not reflected.');
  checkbox.click(); await delay(); checkbox.click(); await delay();
  if (localStorage.getItem(key)!=='no') throw new Error('Withdrawal was not saved.');
  document.getElementById('result')!.textContent='passed';
}
void run().catch(e=>{document.getElementById('result')!.textContent='failed: '+String(e);});
