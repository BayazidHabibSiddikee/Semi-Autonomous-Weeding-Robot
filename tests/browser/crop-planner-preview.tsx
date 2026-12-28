import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { CropPlanner } from '../../src/components/CropPlanner';
import { careerEconomyStore } from '../../src/services/careerEconomyService';
import type { VerifiedPlotId } from '../../src/game/verifiedFieldPhysics';
import type { CropFieldId } from '../../src/game/types';
import { getCareerCheck } from '../../src/game/careerChecks';
import { CareerKnowledgeCheck } from '../../src/components/CareerKnowledgeCheck';
import { PlayerLanguageProvider, PlayerLanguageSelect } from '../../src/i18n/PlayerLanguage';
function Preview() {
  const [plot,setPlot]=React.useState<VerifiedPlotId>('north');
  const [crop,setCrop]=React.useState<CropFieldId>('tomato');
  const [passed,setPassed]=React.useState(false);
  React.useEffect(()=>careerEconomyStore.subscribe(()=>setPassed(careerEconomyStore.getSnapshot().career.passedCareerChecks.includes(2))),[]);
  return <><CareerKnowledgeCheck level={2} passed={passed} /><CropPlanner mode="local" plotId={plot} cropId={crop} onSelectLocalCrop={setCrop}
    onSelectLocalPlot={id=>{setPlot(id); const batch=careerEconomyStore.getSnapshot().career.cropBatches[id];
      if (batch) setCrop(batch.cropId as CropFieldId);}} /></>;
}
flushSync(()=>createRoot(document.getElementById('root')!).render(<PlayerLanguageProvider><PlayerLanguageSelect /><Preview /></PlayerLanguageProvider>));
const delay=()=>new Promise(resolve=>setTimeout(resolve,30));
function click(label:string) {
  const button=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes(label));
  if (!button || button.disabled) throw new Error('Unavailable '+label);
  button.click();
}
async function run() {
  await delay();
  const language=document.querySelector<HTMLSelectElement>('select[aria-label=Language]')!;
  language.value='bn'; language.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  if (!document.body.textContent?.includes('জ্ঞান যাচাই') || !document.body.textContent?.includes('ফসল পরিকল্পনা')) throw new Error('Bengali translation missing.');
  if (localStorage.getItem('agrifarma_player_language_v1')!=='bn' || document.documentElement.lang!=='bn') throw new Error('Language not saved.');
  language.value='en'; language.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  const radios=Array.from(document.querySelectorAll<HTMLInputElement>('input[type=radio]'));
  radios[1].click(); await delay(); click('Check answer'); await delay();
  if (!document.body.textContent?.includes('incorrect')) throw new Error('Wrong answer not rejected.');
  radios[0].click(); await delay(); click('Check answer'); await delay();
  if (!careerEconomyStore.getSnapshot().career.passedCareerChecks.includes(2)) throw new Error('Check not saved.');
  click('Plant tomato'); await delay();
  if (careerEconomyStore.getSnapshot().career.seedsStock!==23) throw new Error('Seed not consumed.');
  for (let day=0;day<3;day++) { click('Water and advance day'); await delay(); }
  if (!document.body.textContent?.includes('Ready to harvest')) throw new Error('Crop not ready.');
  if (careerEconomyStore.getSnapshot().career.waterReserveL!==432) throw new Error('Water not consumed.');
  window.confirm=()=>true; click('Clear crop'); await delay();
  if (careerEconomyStore.getSnapshot().career.cropBatches.north) throw new Error('Crop not cleared.');
  await careerEconomyStore.recordGameplayAction({rewardId:'browser_stage',weedsDelta:12,bonusFc:200});
  for (let i=0;i<3;i++) {
    await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'north',cropId:'tomato'});
    for (let d=0;d<3;d++) await careerEconomyStore.performCropCare({command:'water_crop',plotId:'north',litres:6});
    await careerEconomyStore.recordGameplayAction({rewardId:'browser_harvest_'+i,harvestsDelta:1,cropId:'tomato',bonusFc:0});
  }
  await careerEconomyStore.sellCropCrate('tomato','Tomato',28);
  await careerEconomyStore.answerCareerCheck(2,getCareerCheck(2)!.correctId);
  if (!(await careerEconomyStore.advanceCareerLevel()).ok || !(await careerEconomyStore.unlockNextStage()).ok) throw new Error('Stage unlock failed.');
  await delay();
  const plot=document.querySelectorAll('select')[1]!;
  plot.value='east'; plot.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  click('Plant tomato'); await delay();
  if (!careerEconomyStore.getSnapshot().career.cropBatches.east) throw new Error('East plot not planted.');
  plot.value='north'; plot.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  if (!document.body.textContent?.includes('Plant tomato')) throw new Error('North plot should be empty.');
  document.getElementById('result')!.textContent='passed';
}
void run().catch(e=>{document.getElementById('result')!.textContent='failed: '+String(e);});
