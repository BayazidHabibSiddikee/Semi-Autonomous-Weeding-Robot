import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {PlayerLanguageProvider} from '../../src/i18n/PlayerLanguage';
import {MarketAndCareerModal} from '../../src/components/MarketAndCareerModal';
import {LearnExploreView} from '../../src/components/LearnExploreView';
import {careerEconomyStore} from '../../src/services/careerEconomyService';

const root=createRoot(document.getElementById('root')!);
const delay=()=>new Promise(resolve=>setTimeout(resolve,50));
const button=(label:string)=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes(label));
const saved=(scope:string)=>JSON.parse(localStorage.getItem('agrifarma_'+scope+'hint_rewards_v1') ?? '[]');
const check=(ok:unknown,msg:string)=>{if (!ok) throw Error(msg);};
const career=careerEconomyStore.getSnapshot().career;
let destination = '';
let closed = 0;
let taskView = 0;
const displayTask = (overrides: Partial<typeof career>) => flushSync(() => root.render(<PlayerLanguageProvider key={++taskView}>
  <MarketAndCareerModal open onClose={() => { closed++; }} onOpenTask={task => { destination = task; }}
    ledger={[]} career={{...career, ...overrides}} />
</PlayerLanguageProvider>));
const display=(view:'lesson'|'career'|'next')=>flushSync(()=>root.render(<PlayerLanguageProvider>
  {view==='lesson' ? <LearnExploreView onOpenLab={()=>{}} onOpenModelLab={()=>{}}/> :
    <MarketAndCareerModal open onClose={()=>{}} ledger={[]} career={{...career,weedsCleared:view==='next'?5:0}} />}
</PlayerLanguageProvider>));

async function run() {
  let shows=0;
  const listeners=new Map<string,(event:unknown)=>void>();
  const slot={addService:()=>slot};
  const emit=(name:string)=>listeners.get('rewardedSlot'+name)?.({slot,makeRewardedVisible:()=>{shows++;return true;}});
  Object.assign(window,{
    __tcfapi:(_cmd:string,_version:number,cb:Function)=>cb({gdprApplies:false,cmpStatus:'loaded',eventStatus:'tcloaded'},true),
    agrifarmaRegionalAdsAllowed:()=>true,
    googletag:{cmd:{push:(fn:Function)=>fn()},enums:{OutOfPageFormat:{REWARDED:1}},
      defineOutOfPageSlot:()=>slot,pubads:()=>({addEventListener:(key:string,fn:(e:unknown)=>void)=>listeners.set(key,fn),
      removeEventListener:(key:string)=>listeners.delete(key)}),enableServices:()=>{},display:()=>emit('Ready'),destroySlots:()=>{}}
  });
  const h5=import.meta.env.VITE_REWARDED_AD_PROVIDER==='h5-games';
  let placement:Parameters<NonNullable<Window['adBreak']>>[0] | undefined;
  if (h5) {
    // Stub the loader before clicking so this fixture cannot request a real ad.
    const append=document.head.appendChild.bind(document.head);
    document.head.appendChild=function<T extends Node>(node:T):T {
      if (node instanceof HTMLScriptElement && node.dataset.agrifarmaAdsense) {
        check(node.dataset.adbreakTest==='on','H5 test mode missing');
        queueMicrotask(()=>node.dispatchEvent(new Event('load')));
        return node;
      }
      return append(node);
    };
    window.adBreak=p=>{
      placement=p;
      const show=()=>{shows++;p.beforeAd();};
      p.beforeReward(show); p.beforeReward(show);
    };
  }
  display('lesson'); await delay();
  const offer=button('Watch ad for one hint');
  check(offer && !offer.disabled,'Lesson offer missing');
  offer!.click(); offer!.click(); await delay();
  check(shows===1,'Duplicate display');
  if (h5) { placement!.adViewed(); placement!.adViewed(); }
  else { emit('Granted'); emit('Granted'); }
  await delay();
  check(!saved('').length,'Early grant');
  display('career');
  if (h5) { placement!.afterAd(); placement!.adBreakDone(); placement!.adBreakDone(); }
  else { emit('Closed'); emit('Closed'); }
  await delay();
  check(JSON.stringify(saved(''))==='["rover-anatomy"]' && !saved('career_').length,'Wrong grant after navigation');
  display('lesson'); await delay();
  check(!button('Watch ad for one hint') && document.body.textContent?.includes('Start with the chassis'),'Lesson did not persist');
  const native={onmessage:null as null|((e:{data:string})=>void),postMessage:(s:string)=>{messages.push(JSON.parse(s).id);}};
  const messages:string[]=[];
  const reply=(status:string,id=messages.at(-1))=>native.onmessage?.({data:JSON.stringify({id,status})});
  Object.assign(window,{agrifarmaAds:native});
  display('career'); await delay();
  const label='Watch one ad for one hint';
  check(button(label),'Career offer missing');
  button(label)!.click(); await delay(); reply('shown'); reply('unavailable'); await delay();
  check(!saved('career_').length && !button(label)?.disabled,'Dismissed rewarded');
  button(label)!.click(); await delay(); reply('shown'); reply('earned',messages[0]); await delay();
  check(!saved('career_').length,'Stale reward');
  reply('earned'); reply('earned'); await delay();
  check(messages.length===2 && JSON.stringify(saved('career_'))==='["level_2_weeds"]','Wrong Android grant');
  check(!button(label) && document.body.textContent?.includes('Solution:'),'Career hint missing');
  display('next'); await delay();
  check(button(label) && !document.body.textContent?.includes('Solution:'),'Next hint should be locked');
  check(careerEconomyStore.getSnapshot().career.coins===career.coins && shows===1,'Unexpected payment or ad');
  displayTask({weedsCleared: 0}); await delay();
  button('Go to task')!.click(); await delay();
  check(destination === 'field' && closed === 1, 'Field task did not open');
  displayTask({weedsCleared: 5, cropsHarvested: 1, totalCropSalesFc: 0}); await delay();
  button('Go to task')!.click(); await delay();
  check(document.body.textContent?.includes('Crop Sales'), 'Market task did not open');
  displayTask({careerLevel: 3, farmStage: 2, weedsCleared: 100, cropsHarvested: 100,
    totalCropSalesFc: 1000, coins: 1000, totalCoinsEarned: 1000, unlockedParts: []}); await delay();
  button('Go to task')!.click(); await delay();
  check(destination === 'studio' && closed === 2, 'Studio task did not open');
  const advance = careerEconomyStore.advanceCareerLevel.bind(careerEconomyStore);
  careerEconomyStore.advanceCareerLevel = async () => ({ok: false, reason: 'Test rejection'});
  displayTask({careerLevel: 1, farmStage: 1, weedsCleared: 5, cropsHarvested: 1,
    totalCropSalesFc: 20, coins: 100, passedCareerChecks: [2]}); await delay();
  button('Complete objectives & advance')!.click(); await delay();
  check(!document.body.textContent?.includes('What you learned'), 'Rejected level showed celebration');
  careerEconomyStore.advanceCareerLevel = async () => ({ok: true, level: 2});
  button('Complete objectives & advance')!.click(); await delay();
  check(document.body.textContent?.includes('What you learned') &&
    document.body.textContent?.includes('45 FC awarded') &&
    document.body.textContent?.includes('Up next'), 'Milestone learning feedback missing');
  localStorage.setItem('agrifarma_player_language_v1', 'bn');
  displayTask({careerLevel: 1, farmStage: 1, weedsCleared: 5, cropsHarvested: 1,
    totalCropSalesFc: 20, coins: 100, passedCareerChecks: [2]}); await delay();
  button('লক্ষ্য পূরণ করে এগিয়ে যান')!.click(); await delay();
  check(document.body.textContent?.includes('যা শিখলেন') &&
    document.body.textContent?.includes('এরপর'), 'Bengali milestone feedback missing');
  localStorage.setItem('agrifarma_player_language_v1', 'en');
  careerEconomyStore.advanceCareerLevel = advance;
  document.getElementById('result')!.textContent='passed';
}
void run().catch(e=>{document.getElementById('result')!.textContent='failed: '+String(e);});
