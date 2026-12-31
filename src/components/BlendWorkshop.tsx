import { useMemo, useState } from 'react';
import { blendAvailable, blendDemand, blendQuote, blendSettlement, blendBatchSettlement, blendBatchSeconds, matchesBlendRequest, blendRequestSale, suggestBlend, requestedBlend, CROPS, type BlendPack, type BlendProcess, type BlendRecipe, type FarmAction, type FarmCareer } from '../game/sharedFarm';
import BlendPreview from './BlendPreview';
import BlendBuyerRequest from './BlendBuyerRequest';
import ProductionOrders from './ProductionOrders';
import { BLEND_LABELS, cleanBlendLabel, type BlendLabel } from '../game/blendLabels';
import { useFarmText } from '../i18n/farmText';
import { useDeadlineClock } from '../game/useDeadlineClock';
import { readyProductIdea } from '../game/productJourney';
import tomatoArt from '../assets/flora-tomato.webp';
import beansArt from '../assets/flora-beans.webp';
import riceArt from '../assets/flora-rice.webp';

const control='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const primary=control+' !bg-[#edc45e]';
const cropArt=[tomatoArt,beansArt,riceArt];
type Page='make'|'stock'|'recipes';
type Step='choose'|'edit';
const describe=(mix:number[],ft:(s:string)=>string)=>mix.map((n,i)=>n?`${n} ${ft(CROPS[i])}`:'').filter(Boolean).join(' · ');

function suggestedPairs(career:FarmCareer) {
  return [[0,1],[0,2],[1,2]].filter(([a,b])=>blendAvailable(career,a)>0 && blendAvailable(career,b)>0)
    .map(pair=>{
      const mix=CROPS.map((_,i)=>pair.includes(i)?1:0);
      const quote=blendQuote(career,mix);
      return {pair,mix,quote};
    }).sort((a,b)=>(b.quote?.extraValue??-Infinity)-(a.quote?.extraValue??-Infinity));
}

function quickRecipe(career:FarmCareer) {
  if(!career.first_blend_started && (!career.blend_name || career.blend_name==='Farm blend')) {
    const idea=readyProductIdea(career);
    if(idea) return {name:idea.mix.map((n,i)=>n?CROPS[i]:'').filter(Boolean).join(' + ')+(idea.process==='dried'?' milled':''),
      mix:idea.mix,pack:'standard' as BlendPack,label:'forest' as BlendLabel,process:idea.process};
  }
  const saved=career.blend_mix?blendQuote(career,career.blend_mix,career.blend_pack,career.blend_process):null;
  if(career.blend_mix && career.blend_name && saved?.available && saved.fee<=career.coins)
    return {name:career.blend_name,mix:[...career.blend_mix],pack:career.blend_pack??'standard',label:cleanBlendLabel(career.blend_label),process:career.blend_process??'fresh'};
  const best=suggestBlend(career);
  if(best) return {name:best.mix.map((n,i)=>n?CROPS[i]:'').filter(Boolean).slice(0,2).join(' ')+(best.process==='dried'?' milled':' blend'),mix:best.mix,pack:'standard' as BlendPack,label:'forest' as BlendLabel,process:best.process};
  for(let i=0;i<CROPS.length;i++) {
    const mix=CROPS.map((_,j)=>i===j?Math.min(3,blendAvailable(career,i)):0);
    const quote=blendQuote(career,mix,'standard','dried');
    if(quote?.available && quote.fee<=career.coins)
      return {name:CROPS[i]+' flour',mix,pack:'standard' as BlendPack,label:'forest' as BlendLabel,process:'dried' as BlendProcess};
  }
  return null;
}

// Small, playable choices from unreserved stock. Keep the full editor optional.
function quickChoices(career:FarmCareer) {
  const choices:{name:string;mix:number[];process:BlendProcess;score:number;fee:number;net:number}[]=[];
  const best=suggestBlend(career,'standard');
  if(best?.quote.available) choices.push({name:best.mix.map((n,i)=>n?CROPS[i]:'').filter(Boolean).slice(0,2).join(' + ')+
    (best.process==='dried'?' milled':' blend'),mix:best.mix,process:best.process,score:best.quote.extraValue??0,fee:best.quote.fee,net:best.quote.net});
  for(let i=0;i<CROPS.length;i++) {
    const mix=CROPS.map((_,j)=>i===j?Math.min(3,blendAvailable(career,i)):0);
    const quote=blendQuote(career,mix,'standard','dried');
    if(quote?.available && !choices.some(p=>p.process==='dried' && p.mix.every((n,k)=>n===mix[k])))
      choices.push({name:CROPS[i]+' milled',mix,process:'dried',score:quote.extraValue??0,fee:quote.fee,net:quote.net});
  }
  return choices.sort((a,b)=>Number(a.fee>career.coins)-Number(b.fee>career.coins) || b.score-a.score).slice(0,3);
}

export default function BlendWorkshop({career,disabled,onAction,onMade,onDone,initialRecipe,quickStart=false,showOrders=false}: {career:FarmCareer;disabled:boolean;onAction:(a:FarmAction)=>boolean;onMade?:()=>void;onDone?:()=>void;initialRecipe?:BlendRecipe;quickStart?:boolean;showOrders?:boolean}) {
  const ft=useFarmText();
  const [starter]=useState(()=>initialRecipe?{...initialRecipe,mix:[...initialRecipe.mix],
    pack:initialRecipe.pack??'standard',label:cleanBlendLabel(initialRecipe.label),process:initialRecipe.process??'fresh'}:
    quickStart?quickRecipe(career):null);
  const [page,setPage]=useState<Page>('make');
  const [step,setStep]=useState<Step>(starter?'edit':'choose');
  const [mixExpanded,setMixExpanded]=useState(false);
  const [quickPicksOpen,setQuickPicksOpen]=useState(false);
  const [quickIngredientsOpen,setQuickIngredientsOpen]=useState(false);
  const [quickPackagingOpen,setQuickPackagingOpen]=useState(false);
  const [customizing,setCustomizing]=useState(false);
  const [name,setName]=useState(starter?.name ?? career.blend_name ?? 'Farm blend');
  const [nameEdited,setNameEdited]=useState(!!initialRecipe);
  const [mix,setMix]=useState<number[]>(()=>starter?.mix ?? (career.blend_mix?.length===3 ? [...career.blend_mix] : [1,1,0]));
  const [count,setCount]=useState(1);
  const [pack,setPack]=useState<BlendPack>(starter?.pack ?? (career.blend_pack==='branded'?'branded':'standard'));
  const [process,setProcess]=useState<BlendProcess>(starter?.process ?? career.blend_process ?? 'fresh');
  const [label,setLabel]=useState<BlendLabel>(starter?.label ?? cleanBlendLabel(career.blend_label));
  const [notice,setNotice]=useState('');
  const [queued,setQueued]=useState<{name:string;mix:number[];pack:BlendPack;label:BlendLabel;process:BlendProcess;count:number}|null>(null);
  const [receipt,setReceipt]=useState<{name:string;mix:number[];pack:BlendPack;label:BlendLabel;count:number;stored:number;net:number;buyer:boolean}|null>(null);
  const jobIndex=queued?(career.blend_jobs??[]).reduce((found,job,i)=>
    job.lot.name===queued.name && job.count===queued.count && job.lot.pack===queued.pack && (job.lot.process??'fresh')===queued.process &&
    JSON.stringify(job.lot.mix)===JSON.stringify(queued.mix)?i:found,-1):-1;
  const queuedJob=jobIndex>=0?career.blend_jobs?.[jobIndex]:undefined;
  const now=useDeadlineClock(queuedJob ? queuedJob.ready_at*1000 : undefined);
  const quote=blendQuote(career,mix,pack,process), lots=career.blend_lots ?? [], recipes=career.blend_recipes ?? [];
  const namedRecipe=recipes.find(r=>r.name.toLowerCase()===name.trim().toLowerCase());
  const sameRecipe=!!namedRecipe && namedRecipe.pack===pack && (namedRecipe.process??'fresh')===process &&
    (pack!=='branded' || namedRecipe.label===label) && namedRecipe.mix.every((n,i)=>n===mix[i]);
  const recipeChanged=!!initialRecipe && (name.trim()!==initialRecipe.name ||
    pack!==(initialRecipe.pack??'standard') || process!==(initialRecipe.process??'fresh') ||
    (pack==='branded' && label!==cleanBlendLabel(initialRecipe.label)) ||
    mix.some((n,i)=>n!==initialRecipe.mix[i]));
  const nameCollision=!!initialRecipe && !!namedRecipe &&
    namedRecipe.name.toLowerCase()!==initialRecipe.name.toLowerCase();
  function saveEditedRecipe() {
    if(!initialRecipe || !quote || !name.trim() || nameCollision) return;
    if(onAction({type:'blendRecipe',name,mix,pack,label,process,previousName:initialRecipe.name})) {
      setNotice(ft('Recipe saved.'));onDone?.();
    }
  }
  const stock=CROPS.map((_,i)=>blendAvailable(career,i));
  const capacity=quote?Math.max(0,Math.min(12,Math.floor(career.coins/quote.fee),
    Math.floor(career.crates/quote.units),...mix.map((n,i)=>n?Math.floor(stock[i]/n):12))):0;
  const batches=Math.max(1,Math.min(count,capacity));
  const demand=blendDemand(career,mix,process);
  const suggestions=suggestedPairs(career);
  const requestMix=requestedBlend(career);
  const best=useMemo(()=>suggestBlend(career,pack),[career,pack]);
  const quickPicks=useMemo(()=>quickChoices(career),[career]);
  function choose(title:string,amounts:number[],packaging:BlendPack='standard',color:BlendLabel='forest',edit=false,method:BlendProcess='fresh') {
    setName(title);setNameEdited(false);setMix([...amounts]);setPack(packaging);setProcess(method);setLabel(cleanBlendLabel(color));setCount(1);setStep('edit');setPage('make');setNotice('');setCustomizing(edit);setMixExpanded(quickStart?false:edit);
  }
  function change(i:number,delta:number) {
    const next=mix.map((n,k)=>k===i?n+delta:n);
    const kinds=next.filter(n=>n>0).length;
    setMix(next);
    if(kinds<=1) setProcess('dried');
    else if(mix.filter(n=>n>0).length<=1) setProcess('fresh');
    if(!nameEdited) {
      const crops=CROPS.filter((_,k)=>next[k]>0);
      setName(crops.length===0?'Farm blend':crops.length===1?crops[0]+' milled':crops.slice(0,2).join(' + '));
    }
    setNotice('');
  }
  function queue(single=false) {
    const quantity=single?1:batches;
    if(onAction({type:'blendQueue',name,mix,pack,label,process,count:quantity})) {
      setQueued({name,mix:[...mix],pack,label,process,count:quantity});
    }
  }
  if(queued) {
   const seconds=queuedJob?Math.max(0,Math.ceil((queuedJob.ready_at*1000-now)/1000)):0;
   const payout=queuedJob?blendBatchSettlement(career,queuedJob.lot.gross,queuedJob.count).net:0;
   const collect=(sellNow:boolean,toBuyer=false)=>{
    if(!queuedJob) return;
    const net=toBuyer?blendRequestSale(career,queuedJob.lot).net:sellNow?payout:0;
    const stored=toBuyer?queuedJob.count-1:sellNow?0:queuedJob.count;
    if(jobIndex>=0 && onAction({type:'blendCollect',index:jobIndex,sellNow,toBuyer})) {
     setReceipt({name:queuedJob.lot.name,mix:[...queuedJob.lot.mix],pack:queuedJob.lot.pack??'standard',
       label:cleanBlendLabel(queuedJob.lot.label),count:queuedJob.count,stored,net,buyer:toBuyer});setQueued(null);
    }
   };
   return <section className="grid gap-3" aria-label={ft('Production order')}>
    <div className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-3" role="status">
      <BlendPreview mix={queued.mix} pack={queued.pack} label={queued.label} name={queued.name} className="h-24 w-20 shrink-0"/>
      <div><p className="text-sm font-bold">{ft(seconds?'Production started':'Ready to collect')}</p>
        <h3 className="text-xl font-black">{queued.name}</h3>
        <p className="text-sm">{describe(queued.mix,ft)} · {queued.count} {ft('batches')}</p></div>
    </div>
    {seconds>0 && <p role="status" className="text-sm">{ft('Finishes in')} {seconds}s</p>}
    {queuedJob && !seconds && <>
      {matchesBlendRequest(career,queuedJob.lot) && <button className={primary}
        disabled={disabled || (career.blend_lots?.length??0)+queuedJob.count-1>12} onClick={()=>collect(false,true)}>
        {ft('Deliver 1 to buyer')} · +{blendRequestSale(career,queuedJob.lot).net} {ft('coins')}</button>}
      <button className={primary} disabled={disabled} onClick={()=>collect(true)}>{ft('Collect and sell')} · +{payout} {ft('coins')}</button>
      <button className={control} disabled={disabled || (career.blend_lots?.length??0)+queuedJob.count>12}
        onClick={()=>collect(false)}>{ft('Collect to storage')}</button>
    </>}
    {!queuedJob && <p role="status">{ft('This order is available in production orders.')}</p>}
    <button className={primary} onClick={()=>{
      setQueued(null);
      const next=quickStart?quickRecipe(career):null;
      if(next) choose(next.name,next.mix,next.pack,next.label,false,next.process);
      else {setPage('make');setStep('choose');}
    }}>{ft('Make another product')}</button>
    {onDone && <button className={control} onClick={onDone}>{ft('Return to farm')}</button>}
   </section>;
  }
  if(receipt) return <section className="grid gap-3" aria-label={ft('Production receipt')}>
    <div className="flex items-center gap-3 rounded-2xl bg-[#dce8bc] p-3" role="status">
      <BlendPreview mix={receipt.mix} pack={receipt.pack} label={receipt.label} name={receipt.name} className="h-24 w-20 shrink-0"/>
      <div className="min-w-0"><p className="text-sm font-bold">{ft(receipt.net?'Product sold':'Collected to storage')}</p>
        <h3 className="text-xl font-black">{receipt.name}</h3>
        {receipt.net>0 && <p className="text-lg font-black">+{receipt.net} {ft('coins')}</p>}
        {receipt.stored>0 && <p className="text-sm">{receipt.stored} {ft('batches in storage')}</p>}
        {receipt.buyer && <p className="text-sm">{ft('Delivered to buyer')}</p>}
      </div>
    </div>
    {onDone && <button type="button" className={primary} onClick={onDone}>{ft('Return to farm')}</button>}
    {onMade && <button type="button" className={control} onClick={onMade}>{ft('Open products')}</button>}
    <button type="button" className={control} onClick={()=>{
      setReceipt(null);
      const next=quickStart?quickRecipe(career):null;
      if(next) choose(next.name,next.mix,next.pack,next.label,false,next.process);
      else {setPage('make');setStep('choose');}
    }}>{ft('Make another product')}</button>
  </section>;
  if(quickStart && page==='make' && step==='choose' && !quickRecipe(career)) {
    const full=(career.blend_jobs?.length??0)>=3;
    return <section className="grid gap-3 rounded-2xl bg-[#dce8bc] p-3 text-[#203829]">
      <h3 className="text-lg font-black">{ft(full?'Collect a production order first':'Prepare your ingredients')}</h3>
      <p className="text-sm">{ft(full?'Your workshop has three active orders. Collect a finished batch to free a slot.':
        'Harvest at least two unreserved crates and keep enough coins for processing.')}</p>
      <div className="flex flex-wrap gap-2 text-sm font-bold">{CROPS.map((crop,i)=><span key={crop} className="rounded-lg bg-[#f5f0dc] px-2 py-1">
        {ft(crop)} · {stock[i]}</span>)}<span className="rounded-lg bg-[#f5f0dc] px-2 py-1">{career.coins} {ft('coins')}</span></div>
      {showOrders && <ProductionOrders career={career} disabled={disabled} onAction={onAction}/>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={control} onClick={()=>setPage('stock')}>{ft('Finished batches')} · {lots.length}</button>
        <button type="button" className={control} onClick={()=>setPage('recipes')}>{ft('Recipes')} · {recipes.length}</button>
      </div>
      {onDone && <button type="button" className={primary} onClick={onDone}>{ft('Return to farm')}</button>}
    </section>;
  }
  // Start with a playable order. The detailed editor remains one tap away.
  if(quickStart && page==='make' && step==='edit' && !customizing) {
    const full=(career.blend_jobs?.length??0)>=3;
    return <section className="grid gap-3 text-[#203829]" aria-label={ft('Make a product')}>
      <div className="flex items-center gap-3 rounded-2xl bg-[#dce8bc] p-3">
        <BlendPreview mix={mix} pack={pack} label={label} name={name} className="h-20 w-16 shrink-0"/>
        <div className="min-w-0 flex-1">
          <label className="grid gap-1 text-xs font-bold text-[#536444]">{ft('Product name')}
            <input className="min-h-11 w-full rounded-lg border border-[#a5b392] bg-[#fff8e2] px-2 text-base font-black text-[#203829]"
              maxLength={24} value={name} placeholder={ft('Name your product')}
              onChange={e=>{setName(e.target.value);setNameEdited(true);}}/>
          </label>
          <p className="text-sm">{describe(mix,ft)}</p>
        </div>
      </div>
      <button type="button" className={control+' flex items-center justify-between text-left'}
        aria-expanded={quickIngredientsOpen} aria-controls="quick-ingredients"
        onClick={()=>setQuickIngredientsOpen(v=>!v)}>
        {ft('Customize ingredients')} · {mix.reduce((a,b)=>a+b,0)}/6 <span aria-hidden="true">{quickIngredientsOpen?'−':'＋'}</span>
      </button>
      {quickIngredientsOpen && <fieldset id="quick-ingredients" className="grid gap-2">
        <legend className="mb-1 text-sm font-black">{ft('Ingredients')} · {mix.reduce((a,b)=>a+b,0)}/6</legend>
        <div className="grid grid-cols-3 gap-2">{CROPS.map((crop,i)=><div key={crop}
          className={'grid min-w-0 justify-items-center gap-1 rounded-xl border-2 p-1.5 '+
            (mix[i]?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}>
          <img src={cropArt[i]} alt="" className="h-12 w-12 object-contain"/>
          <strong className="text-sm">{ft(crop)}</strong>
          <span className="text-xs text-[#536444]">{stock[i]} {ft('available')}</span>
          <div className="flex w-full items-center justify-between gap-1">
            <button type="button" className={control+' min-w-0 flex-1 !px-1'} aria-label={ft('Remove')+' '+ft(crop)}
              disabled={!mix[i]} onClick={()=>change(i,-1)}>−</button>
            <span className="font-black" aria-live="polite">{mix[i]}</span>
            <button type="button" className={control+' min-w-0 flex-1 !px-1'} aria-label={ft('Add')+' '+ft(crop)}
              disabled={mix[i]>=Math.min(3,stock[i]) || mix.reduce((a,b)=>a+b,0)>=6}
              onClick={()=>change(i,1)}>+</button>
          </div>
        </div>)}</div>
      </fieldset>}
      {quickPicks.length>0 && <button type="button" className={control+' flex items-center justify-between text-left'}
        aria-expanded={quickPicksOpen} aria-controls="product-suggestions" onClick={()=>setQuickPicksOpen(v=>!v)}>
        {ft('Suggested products')} <span aria-hidden="true">{quickPicksOpen?'−':'＋'}</span>
      </button>}
      {quickPicksOpen && quickPicks.length>0 && <fieldset id="product-suggestions" className="grid gap-2">
        <legend className="mb-1 text-sm font-black">{ft('Choose a product')}</legend>
        <div className="grid grid-cols-3 gap-2">{quickPicks.map(pick=>{
          const selected=process===pick.process && pack==='standard' && mix.every((n,i)=>n===pick.mix[i]);
          return <button key={pick.name} type="button" aria-pressed={selected}
            className={'grid min-h-20 justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-xs font-bold '+
              (selected?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>{setMix([...pick.mix]);setProcess(pick.process);setPack('standard');
              setName(pick.name);setNameEdited(false);setCount(1);setNotice('');}}>
            <BlendPreview mix={pick.mix} className="h-12 w-10"/>
            <span>{ft(pick.name)}</span>
            <span className="font-normal">{pick.fee} → {pick.net} {ft('coins')}</span>
          </button>;
        })}</div>
      </fieldset>}
      <button type="button" className={control+' flex items-center justify-between text-left'}
        aria-expanded={quickPackagingOpen} aria-controls="quick-packaging"
        onClick={()=>setQuickPackagingOpen(v=>!v)}>
        {ft('Packaging')} · {ft(pack==='standard'?'Standard jar':'Branded jar')} <span aria-hidden="true">{quickPackagingOpen?'−':'＋'}</span>
      </button>
      {quickPackagingOpen && <fieldset id="quick-packaging" className="grid gap-2 rounded-xl bg-[#e0e8c8] p-2">
        <legend className="px-1 text-sm font-black">{ft('Packaging')}</legend>
        <div className="grid grid-cols-2 gap-2">{(['standard','branded'] as const).map(p=>{
          const price=blendQuote(career,mix,p,process);
          return <button key={p} type="button" aria-pressed={pack===p}
            className={'flex min-h-12 items-center gap-2 rounded-xl border-2 p-2 text-left text-sm font-bold '+
              (pack===p?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>setPack(p)}><BlendPreview mix={mix} pack={p} label={label} className="h-11 w-10 shrink-0"/>
            <span>{ft(p==='standard'?'Standard jar':'Branded jar')}
              {price && <span className="block text-xs font-normal">{price.fee} → {price.net} {ft('coins')}</span>}</span>
          </button>;
        })}</div>
        {pack==='branded' && <div className="flex flex-wrap gap-2" aria-label={ft('Label color')}>
          {(Object.entries(BLEND_LABELS) as [BlendLabel,typeof BLEND_LABELS[BlendLabel]][]).map(([id,spec])=><button key={id}
            type="button" aria-pressed={label===id} className={'flex min-h-11 items-center gap-1 rounded-lg border-2 px-2 text-sm font-bold '+
              (label===id?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>setLabel(id)}><span className="h-5 w-5 rounded-full" style={{backgroundColor:spec.color}} aria-hidden="true"/>{ft(spec.name)}</button>)}
        </div>}
      </fieldset>}
      {quote && <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div><p className="text-xs">{ft('Processing fee')}</p><strong>{quote.fee} {ft('coins')}</strong></div>
        <div><p className="text-xs">{ft('Sale payout per batch')}</p><strong>{quote.net} {ft('coins')}</strong></div>
        {quote.extraValue!==null && <p className="col-span-2 text-sm font-bold">
          {ft('Compared with selling crops')} · {quote.extraValue>0?'+':''}{quote.extraValue} {ft('coins')}
        </p>}
        <p className="col-span-2 text-xs">{ft(process==='dried'?'Milled':'Fresh blend')} · {ft('Production time')} · {blendBatchSeconds(career,quote.units,process)}s</p>
      </div>}
      {initialRecipe && recipeChanged ? <>
        <button type="button" className={primary} disabled={disabled || !quote || !name.trim() || nameCollision}
          onClick={saveEditedRecipe}>{ft('Save changes')}</button>
        {nameCollision && <p role="status" className="text-sm">{ft('Another saved recipe already uses this name.')}</p>}
      </> : <button type="button" className={primary} disabled={disabled || !quote?.available || career.coins<(quote?.fee??0) || full || !name.trim()}
        onClick={()=>{setCount(1);queue(true);}}>{ft('Start production')}{quote && <> · {quote.fee} {ft('coins')}</>}</button>}
      {!quote ? <p className="text-sm" role="status">{ft('Add at least 2 crates to make a product.')}</p>:
        !quote.available && <p className="text-sm" role="status">{ft('Harvest more unreserved crops for this mix.')}</p>}
      {quote && career.coins<quote.fee && <p className="text-sm">{ft('Not enough coins for processing.')}</p>}
      {full && <p className="text-sm">{ft('Collect a production order first.')}</p>}
      <button type="button" className={control} onClick={()=>{setCustomizing(true);setMixExpanded(false);}}>
        {ft('Processing and batch options')}
      </button>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={control} onClick={()=>setPage('stock')}>{ft('Finished batches')} · {lots.length}</button>
        <button type="button" className={control} onClick={()=>setPage('recipes')}>{ft('Recipes')} · {recipes.length}</button>
      </div>
      {showOrders && <details className="rounded-xl bg-[#e0e8c8] p-2">
        <summary className="cursor-pointer font-bold">{ft('Production orders')}</summary>
        <ProductionOrders career={career} disabled={disabled} onAction={onAction}/>
      </details>}
    </section>;
  }
  return <div className="grid gap-3">
    {showOrders && <ProductionOrders career={career} disabled={disabled} onAction={onAction}/>}
    <nav className="flex flex-wrap gap-1" aria-label="Workshop sections">
      {(['make','stock','recipes'] as const).filter(p=>!quickStart || page!=='make' || p!=='make').map(p=><button key={p}
        className={quickStart?'min-h-9 rounded-lg bg-[#e5e9d6] px-2 text-xs font-bold '+(page===p?'!bg-[#edc45e]':''):(page===p?primary:control)+' flex-1'}
        aria-pressed={page===p} onClick={()=>{setPage(p);setNotice('');}}>
        {p==='make'?ft('Make'):p==='stock'?`${ft('Finished batches')} · ${lots.length}`:ft('Recipes')}</button>)}
    </nav>
    {notice && <p role="status" className="rounded-xl bg-[#e0e8c8] p-3">{notice}</p>}
    {page==='make' && <BlendBuyerRequest career={career}>
      {requestMix && <button className={primary} onClick={()=>choose(
        requestMix.mix.map((n,i)=>n?CROPS[i]:'').filter(Boolean).join(' ')+' blend',requestMix.mix,requestMix.pack)}>
        {ft('Use request mix')}</button>}
    </BlendBuyerRequest>}
    {page==='make' && step==='choose' && <>
      <h3 className="text-xl font-black">{ft('Choose a starting mix')}</h3>
      <p className="text-sm">{ft('Combine at least two crops. You can change quantities and name the product.')}</p>
      <p className="rounded-xl bg-[#e0e8c8] p-3 text-sm font-bold">{ft('Today’s buyers favor')} {ft(CROPS[demand.crop])} · {ft('up to 12% extra on base value')}</p>
      {career.blend_mix && career.blend_name && <button className={primary} onClick={()=>choose(career.blend_name!,career.blend_mix!,career.blend_pack,career.blend_label,false,career.blend_process)}>
        {ft('Use last mix')} · {career.blend_name}</button>}
      {best && <button className={primary+' text-left'} onClick={()=>choose('Farm blend',best.mix,pack,'forest',false,best.process)}>
        {ft('Suggest best mix')} · {describe(best.mix,ft)}
        <span className="block text-xs font-normal">{ft('Value over raw crops')} · {best.quote.extraValue} {ft('coins')}</span>
      </button>}
      {suggestions.map(({pair:[a,b],mix:amounts,quote},index)=>{
        const label=`${CROPS[a]} + ${CROPS[b]}`;
        return <button key={label} className={control+' flex items-center gap-2 text-left'} onClick={()=>choose(label,amounts)}>
          <BlendPreview mix={amounts} className="h-14 w-14 shrink-0"/>
          <span className="flex-1">{ft(CROPS[a])} + {ft(CROPS[b])}<span className="block text-xs font-normal">
            {quote && <>{ft('Estimated payout')} · {quote.net} {ft('coins')} · {ft('Processing fee')} {quote.fee}</>}
          </span></span>{index===0 && <span className="rounded-md bg-[#d4e5b5] px-1 text-xs">{ft('Suggested')}</span>}<span>→</span>
        </button>;
      })}
      {CROPS.map((crop,i)=>blendAvailable(career,i)>=2 && <button key={crop} className={control+' text-left'}
        onClick={()=>choose(crop+' flour',CROPS.map((_,j)=>j===i?2:0),'standard','forest',false,'dried')}>
        {ft('Mill')} {ft(crop)} · 2 {ft('crates')}</button>)}
      {!suggestions.length && !CROPS.some((_,i)=>blendAvailable(career,i)>=2) && <p className="rounded-xl bg-[#e0e8c8] p-3">{ft('Harvest two crates to make a product.')}</p>}
      <button className={control} onClick={()=>choose('Farm blend',[0,0,0],'standard','forest',true)}>{ft('Create a custom mix')}</button>
    </>}
    {page==='make' && step==='edit' && <>
      {quickStart && !customizing && !mixExpanded && quickPicks.length>0 && <details className="rounded-xl bg-[#e0e8c8] p-2">
        <summary className="cursor-pointer text-sm font-bold">{ft('Suggested products')}</summary>
        <div className="grid grid-cols-3 gap-2">{quickPicks.map(pick=>{
          const selected=process===pick.process && pack==='standard' && mix.every((n,i)=>n===pick.mix[i]);
          return <button key={pick.name} type="button" aria-pressed={selected}
            className={'grid justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-xs font-bold '+
              (selected?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>{setMix([...pick.mix]);setProcess(pick.process);setPack('standard');setName(pick.name);setNameEdited(false);setCount(1);setNotice('');}}>
            <BlendPreview mix={pick.mix} className="h-12 w-10"/>
            <span>{ft(pick.name)}</span>
          </button>;
        })}</div>
      </details>}
      <div className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-2">
        <BlendPreview mix={mix} pack={pack} label={label} name={name} className="h-24 w-20 shrink-0"/>
        <div className="min-w-0 flex-1">
          <label className="grid gap-1 text-xs font-bold text-[#536444]">{ft('Product name')}
            <input className="min-h-11 w-full rounded-lg border border-[#a5b392] bg-[#fff8e2] px-2 text-lg font-black text-[#203829]"
              maxLength={24} placeholder={ft('Name your product')} value={name} onChange={e=>{setName(e.target.value);setNameEdited(true);}}/>
          </label>
          <p className="mt-1 text-sm">{describe(mix,ft)||ft('Add crops to fill the jar.')}</p>
        </div>
      </div>
      {quickStart && !customizing && <fieldset className="grid gap-1 rounded-xl bg-[#e0e8c8] p-2">
        <legend className="px-1 text-sm font-black">{ft('Packaging')}</legend>
        <div className="grid grid-cols-2 gap-2">{(['standard','branded'] as const).map(p=>{
          const packQuote=blendQuote(career,mix,p,process);
          return <button key={p} type="button" aria-pressed={pack===p}
            className={'flex min-h-14 items-center gap-1 rounded-xl border-2 p-1 text-left '+
              (pack===p?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>setPack(p)}>
            <BlendPreview mix={mix} pack={p} label={label} className="h-12 w-10 shrink-0"/>
            <span className="min-w-0 text-sm font-bold">{ft(p==='standard'?'Standard jar':'Branded jar')}
              {packQuote && <span className="block text-xs font-normal">{ft('Sell')} · {packQuote.net} {ft('coins')}</span>}
            </span>
          </button>;
        })}</div>
      </fieldset>}
      {quickStart && !mixExpanded && <section className="grid gap-2" aria-label={ft('Mix ingredients')}>
        <h3 className="text-sm font-black">{ft('Tap crops to mix')} · {mix.reduce((a,b)=>a+b,0)}/6</h3>
        <div className="grid grid-cols-3 gap-2">{CROPS.map((crop,i)=>{
          const canAdd=mix[i]<Math.min(3,stock[i]) && mix.reduce((a,b)=>a+b,0)<6;
          return <div key={crop} className={'grid gap-1 rounded-xl border-2 p-2 text-center '+
            (mix[i]?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}>
            <button type="button" className="grid min-h-14 justify-items-center gap-1 font-bold disabled:opacity-50" disabled={!canAdd}
              aria-label={`${ft('Add')} ${ft(crop)}`} onClick={()=>change(i,1)}>
              <img src={cropArt[i]} alt="" className="h-12 w-12 object-contain"/>{ft(crop)}
            </button>
            <div className="flex items-center justify-center gap-1">
              <button type="button" className="min-h-11 min-w-11 rounded-lg bg-[#e5e9d6] font-bold disabled:opacity-40" disabled={!mix[i]}
                aria-label={`${ft('Remove')} ${ft(crop)}`} onClick={()=>change(i,-1)}>−</button>
              <span className="font-black" aria-live="polite">{mix[i]}</span>
            </div>
            <span className="text-xs">{stock[i]} {ft('available')}</span>
          </div>;
        })}</div>
      </section>}
      {!quickStart && <button type="button" className={control+' flex items-center justify-between text-left'} aria-expanded={mixExpanded}
        onClick={()=>{setMixExpanded(v=>!v);setNotice('');}}>{ft(mixExpanded?'Hide ingredients':'Customize ingredients')}
        <span aria-hidden="true">{mixExpanded?'−':'＋'}</span></button>}
      {mixExpanded && <fieldset className="grid gap-2">
        <legend className="mb-2 font-bold">{ft('Ingredients')}</legend>
        {CROPS.map((crop,i)=><div key={crop} className="flex min-w-0 items-center gap-2 rounded-xl bg-[#e0e8c8] p-2">
          <img src={cropArt[i]} alt="" className="h-11 w-11 shrink-0 object-contain"/>
          <div className="min-w-0 flex-1"><strong className="block text-sm">{ft(crop)}</strong><span className="text-xs">{stock[i]} {ft('available')}</span></div>
          <div className="flex items-center justify-center gap-1">
            <button type="button" className="min-h-11 min-w-11 rounded-lg bg-[#fff8e2] font-bold disabled:opacity-40" aria-label={`${ft('Remove')} ${ft(crop)}`} disabled={mix[i]<=0} onClick={()=>change(i,-1)}>−</button>
            <span className="text-sm font-bold" aria-live="polite">{mix[i]}</span>
            <button type="button" className="min-h-11 min-w-11 rounded-lg bg-[#fff8e2] font-bold disabled:opacity-40" aria-label={`${ft('Add')} ${ft(crop)}`} disabled={mix[i]>=Math.min(3,stock[i]) || mix.reduce((a,b)=>a+b,0)>=6} onClick={()=>change(i,1)}>+</button>
          </div>
        </div>)}
      </fieldset>}
      <button type="button" className={control} aria-expanded={customizing}
        onClick={()=>setCustomizing(v=>!v)}>{ft(customizing?'Hide options':'Processing and batch options')}</button>
      {customizing && <>
      <fieldset className="grid grid-cols-2 gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <legend className="font-bold">{ft('Processing')}</legend>
        {(['fresh','dried'] as const).map(method=><button key={method} className={method===process?primary:control}
          aria-pressed={method===process} onClick={()=>setProcess(method)}>{ft(method==='fresh'?'Fresh blend':'Mill / dry')}</button>)}
      </fieldset>
      <details className="rounded-xl bg-[#e0e8c8] p-3">
        <summary className="cursor-pointer font-bold">{ft('Packaging')} · {ft(pack==='standard'?'Standard jar':'Branded jar')}</summary>
      <div className="mt-3 grid gap-3"><div className="grid gap-1">
        <div className="grid grid-cols-2 gap-2">{(['standard','branded'] as BlendPack[]).map(p=><button key={p}
          className={`flex items-center gap-1 rounded-xl border-2 p-2 text-left ${p===pack?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]'}`}
          aria-pressed={pack===p} onClick={()=>setPack(p)}><BlendPreview mix={mix} pack={p} label={label} className="h-12 w-10 shrink-0"/>
          <span className="text-sm font-bold">{ft(p==='standard'?'Standard jar':'Branded jar')}
            {p==='branded' && <span className="block text-xs font-normal">+4 coins · +8% sale value</span>}</span></button>)}</div>
      </div>
      {pack==='branded' && <fieldset className="grid gap-1">
        <legend className="font-bold">{ft('Label color')}</legend>
        <div className="flex flex-wrap gap-2">{(Object.entries(BLEND_LABELS) as [BlendLabel,typeof BLEND_LABELS[BlendLabel]][]).map(([id,spec])=>
          <button key={id} type="button" aria-pressed={label===id}
            className={`flex min-h-11 items-center gap-2 rounded-xl border-2 px-2 font-bold ${label===id?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]'}`}
            onClick={()=>setLabel(id)}><span className="h-5 w-5 rounded-full" style={{backgroundColor:spec.color}} aria-hidden="true"/>{ft(spec.name)}</button>)}</div>
      </fieldset>}
      </div></details>
      </>}
      {!quote && <p className="text-sm">{ft('Choose 2–6 crates across two crops, or mill one crop.')}</p>}
      {quote && !quote.available && <p className="text-sm">{ft('Harvest more unreserved crops for this mix.')}</p>}
      {quote && quote.extraValue!==null && <p className="rounded-xl bg-[#e0e8c8] p-2 text-sm font-bold">
        {ft('Value over raw crops')} · {quote.extraValue>0?'+':''}{quote.extraValue} {ft('coins')}
      </p>}
      {quote && <details className="rounded-xl bg-[#e0e8c8] p-3 text-sm"><summary className="cursor-pointer font-bold">{ft('Price breakdown')}</summary>
        <p>{ft('Processing fee')} · {ft(`${quote.fee*batches} coins`)}</p>
        {quote.routeDiscount>0 && <p className="font-bold text-[#36543a]">{ft('Transfer route savings')} · {quote.routeDiscount*batches} {ft('coins')}</p>}
        <p>{ft('Buyer bonus')} · {ft(CROPS[quote.demand.crop])} · +{quote.demand.bonus}% {ft('of base value')}</p>
        <p>{ft('Sale value per batch')} · {ft(`${quote.gross} coins`)}</p>
        <p>{ft('Tax')} · {ft(`${quote.tax} coins`)}</p>
        <p>{ft('Debt repayment')} · {ft(`${quote.repayment} coins`)}</p>
        <p className="mt-1 text-lg font-black">{ft(`Receive ${quote.net} coins`)} · {ft('per batch before further debt changes')}</p>
      </details>}
      {customizing && capacity>1 && <div className="flex items-center gap-2 rounded-xl bg-[#e0e8c8] p-2">
        <span className="mr-auto font-bold">{ft('Batches')}</span>
        <button className={control} aria-label="Fewer batches" disabled={batches<=1} onClick={()=>setCount(batches-1)}>−</button>
        <span className="font-black">{batches}</span>
        <button className={control} aria-label="More batches" disabled={batches>=capacity} onClick={()=>setCount(batches+1)}>+</button>
        <button className={control} disabled={batches>=capacity} onClick={()=>setCount(capacity)}>{ft('Max')}</button>
      </div>}
      {quote && career.coins<quote.fee && <p className="text-sm">{ft('Not enough coins for processing.')}</p>}
      {lots.length+batches>12 && <p className="text-sm">{ft('Collect and sell, or free storage before collecting.')}</p>}
      {name.trim() && <p className="text-xs font-bold text-[#536444]">
        {sameRecipe ? ft('Recipe already saved') : namedRecipe ? ft('This name is already saved. Rename to keep both designs.') :
          recipes.length>=8 ? ft('Recipe library is full. Remove a recipe to save this design.') :
          ft('Your named recipe will be saved when production starts.')}
      </p>}
      {!initialRecipe && <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">{ft('Save recipe separately')}</summary>
        <button className={control+' mt-2'} disabled={disabled || !quote || !name.trim()} onClick={()=>{
          if(onAction({type:'blendRecipe',name,mix,pack,label,process})) setNotice('Recipe saved.');
        }}>{ft(namedRecipe && !sameRecipe?'Replace saved recipe':'Save this mix')}</button>
      </details>}
      {initialRecipe && <button type="button" className={control} disabled={disabled || !quote || !name.trim() || !recipeChanged || nameCollision}
        onClick={saveEditedRecipe}>
        {ft('Save changes')}
      </button>}
      <button className={control} onClick={()=>setStep('choose')}>{ft('Choose another mix')}</button>
      <div className="sticky bottom-0 z-10 grid gap-1 rounded-xl border border-[#a9bd83] bg-[#f5f0dc] p-2 shadow-md">
        {quote && <p className="text-sm font-bold">{ft('Sale payout per batch')} · {ft(`${quote.net} coins`)}</p>}
        <button className={primary} disabled={disabled || !quote || !quote.available || !name.trim() || capacity<1 || (career.blend_jobs?.length??0)>=3} onClick={()=>queue()}>
          {ft('Start production')} · {batches} {ft('batches')} · {quote?quote.fee*batches:0} {ft('coins')}</button>
        {quote && <p className="text-xs">{ft('Production time')} · {batches*blendBatchSeconds(career,quote.units,process)}s</p>}
        {(career.blend_jobs?.length??0)>=3 && <p role="status" className="text-sm">{ft('Collect a production order first.')}</p>}
      </div>
    </>}
    {page==='stock' && <>
      <h3 className="text-xl font-black">{ft('Finished batches')}</h3>
      {!lots.length && <p>No batches yet. Make a product to fill your stock.</p>}
      {lots.map((lot,i)=><div key={i} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div className="flex items-center gap-2"><BlendPreview mix={lot.mix} pack={lot.pack} label={lot.label} name={lot.name} className="h-14 w-14"/>
          <div><strong className="block">{lot.name}</strong><span className="text-sm">{describe(lot.mix,ft)}</span></div></div>
        <button className={primary} disabled={disabled} onClick={()=>{
          if(onAction({type:'blendSell',index:i})) setNotice(`Sold ${lot.name}.`);
        }}>{ft(`Sell · ${blendSettlement(career,lot.gross).net} coins`)}</button>
      </div>)}
      <button className={control} onClick={()=>{setPage('make');setStep('choose');setNotice('');}}>{ft('Make another product')}</button>
    </>}
    {page==='recipes' && <>
      <h3 className="text-xl font-black">{ft('Saved recipes')}</h3>
      {!recipes.length && <p>Save a mix while editing to reuse it later.</p>}
      {recipes.map((r,i)=>{const recipeQuote=blendQuote(career,r.mix,r.pack,r.process);
       return <div key={i} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div className="flex items-center gap-2"><BlendPreview mix={r.mix} pack={r.pack} label={r.label} name={r.name} className="h-14 w-14"/>
          <div><strong className="block">{r.name}</strong><span className="text-sm">{describe(r.mix,ft)} · {ft(r.pack==='branded'?'Branded jar':'Standard jar')}</span></div></div>
        <div className="flex flex-wrap gap-2">
          <button className={primary} disabled={disabled || !recipeQuote?.available || career.coins<recipeQuote.fee || (career.blend_jobs?.length??0)>=3}
            onClick={()=>{if(onAction({type:'blendQueue',name:r.name,mix:r.mix,pack:r.pack,label:r.label,process:r.process})) setNotice('Production started.');}}>
            {ft('Produce')}{recipeQuote && <> · {recipeQuote.fee} {ft('coins')}</>}
          </button>
          <button className={control} onClick={()=>choose(r.name,r.mix,r.pack,r.label,false,r.process)}>{ft('Use recipe')}</button>
          <button className={control} disabled={disabled} onClick={()=>onAction({type:'blendDelete',index:i})}>{ft('Remove')}</button></div>
      </div>;})}
    </>}
  </div>;
}
