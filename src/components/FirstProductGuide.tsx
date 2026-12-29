import { firstProductStage, type ProductStage } from '../game/productJourney';
import { blendAvailable, CROPS, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';

const step:Record<ProductStage,number>={unlock:1,build:1,gather:2,make:3,wait:4,sell:5,done:5};
const title:Record<ProductStage,string>={unlock:'Reach farm level 2',build:'Build your workshop',
  gather:'Harvest two different crops',make:'Design your first product',wait:'Wait for production',
  sell:'Collect and sell your product',done:'First product sold'};
const detail:Record<ProductStage,string>={unlock:'Sell crops to unlock the produce workshop.',
  build:'Place a produce workshop in the yard to combine crops.',
  gather:'Plant two crop types, water them and harvest them. Keep the crates for your mix.',
  make:'Choose a mix, name it and start production.',wait:'Your order is running. Collect it when the timer finishes.',
  sell:'Collect the finished batch and sell it in Products.',done:'Your product has been sold.'};
export default function FirstProductGuide({career,onBuild,onFarm,onSeeds,onMake,onProducts}: {
  career:FarmCareer;onBuild?:()=>void;onFarm?:()=>void;onSeeds?:()=>void;onMake?:()=>void;onProducts?:()=>void;
}) {
  const ft=useFarmText(), stage=firstProductStage(career);
  if(stage==='done') return null;
  const pending=career.buildings.some(b=>b.kind==='workshop' && (b.days_left??0)>0);
  const action=stage==='unlock'?onFarm:stage==='build'?(pending?onFarm:onBuild):
    stage==='gather'?(onSeeds??onFarm):stage==='make'?onMake:stage==='sell'?onProducts:undefined;
  const label=stage==='unlock'||(stage==='build' && pending)?'Return to farm':stage==='build'?'Place workshop':
    stage==='gather'?(onSeeds?'Choose seeds':'Return to farm'):stage==='make'?'Make a product':'Open products';
  return <section aria-label={ft('First product guide')} className="grid gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829]">
    <p className="text-xs font-bold uppercase tracking-wider text-[#536444]">{ft('First product')} · {step[stage]}/5</p>
    <div className="flex gap-1" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i} className={'h-1.5 flex-1 rounded-full '+(i<step[stage]?'bg-[#527648]':'bg-[#b5c99a]')}/>)}</div>
    <h3 className="text-lg font-black">{ft(stage==='build' && pending?'Workshop under construction':title[stage])}</h3>
    <p className="text-sm">{ft(stage==='build' && pending?'The workshop will open when construction finishes.':detail[stage])}</p>
    {stage==='gather' && <div className="flex flex-wrap gap-2 text-xs font-bold">{CROPS.map((crop,i)=><span key={crop} className="rounded-lg bg-[#f5f0dc] px-2 py-1">{ft(crop)} · {blendAvailable(career,i)}</span>)}</div>}
    {action && <button type="button" className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold" onClick={action}>{ft(label)}</button>}
  </section>;
}
