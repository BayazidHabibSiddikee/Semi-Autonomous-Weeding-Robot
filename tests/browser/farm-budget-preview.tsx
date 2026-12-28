import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MarketAndCareerModal } from '../../src/components/MarketAndCareerModal';
import { careerEconomyStore } from '../../src/services/careerEconomyService';
import { PlayerLanguageProvider } from '../../src/i18n/PlayerLanguage';
import { cratesToCoverBill } from '../../functions/farmBudget.mjs';

const base=careerEconomyStore.getSnapshot().career;
const career={...base,coins:0,monthlySalesFc:100,cropInventory:{...base.cropInventory,tomato:1}};
flushSync(()=>createRoot(document.getElementById('root')!).render(
  <PlayerLanguageProvider><MarketAndCareerModal open onClose={()=>{}} career={career} ledger={[]} initialTab="market" /></PlayerLanguageProvider>
));
const delay=()=>new Promise(resolve=>setTimeout(resolve,60));
async function run() {
  await delay();
  const panel=Array.from(document.querySelectorAll('h5')).find(e=>e.textContent==='Sales planning')?.parentElement;
  if (!panel) throw new Error('Budget planner missing.');
  function verifyEstimate() {
    const price=Number(panel!.textContent?.match(/Price per crate (\d+) FC/)?.[1]);
    const expected=cratesToCoverBill(career.countryId,1,career.monthlySalesFc,career.unlockedParts.length,
      career.expenseArrearsFc,career.coins,price);
    if (expected===null || !panel!.textContent?.includes('Sell '+expected+' more crates')) throw new Error('Incorrect sales estimate.');
  }
  verifyEstimate();
  if (!panel.textContent?.includes('More stock is needed')) throw new Error('Stock shortage missing.');
  const select=panel.querySelector('select')!;
  select.value='corn'; select.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  if (panel.querySelector('select')?.value!=='corn' || !panel.textContent?.includes('Price per crate')) throw new Error('Crop selection failed.');
  verifyEstimate();
  if (careerEconomyStore.getSnapshot().career.coins!==base.coins) throw new Error('Planning changed wallet.');
  document.getElementById('result')!.textContent='passed';
}
void run().catch(e=>{document.getElementById('result')!.textContent='failed: '+String(e);});
