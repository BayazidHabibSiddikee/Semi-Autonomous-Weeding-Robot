import { useEffect, useState } from 'react';
import { projectQuote, type Building, type FarmAction } from '../game/sharedFarm';

const button='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';

export default function ProjectControls({building,coins,disabled,onAction}:{
  building:Building;coins:number;disabled:boolean;onAction:(action:FarmAction)=>boolean;
}) {
  const [now,setNow]=useState(()=>Date.now()/1000);
  const [confirm,setConfirm]=useState(false);
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()/1000),1000);
    return ()=>window.clearInterval(timer);
  },[]);
  const quote=projectQuote(building,now);
  if(!quote) return null;
  const duration=Math.max(60,Number(building.pending_level??1)*60);
  const progress=Math.max(0,Math.min(100,100*(1-quote.seconds/duration)));
  const time=quote.seconds>=60?`${Math.floor(quote.seconds/60)}m ${quote.seconds%60}s`:`${quote.seconds}s`;
  return <div className="grid gap-2">
    <p className="font-bold" role="status">{quote.queued?'Waiting for a builder':quote.seconds?`Finishes in ${time}`:'Finishing…'}</p>
    {!quote.queued && <>
    <div className="h-3 overflow-hidden rounded-full bg-[#cbd8b2]" role="progressbar" aria-label="Construction progress"
      aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-[#78984d]" style={{width:`${progress}%`}}/>
    </div>
    <button className={button+' !bg-[#edc45e]'} disabled={disabled || !quote.seconds || coins<quote.rush}
      onClick={()=>onAction({type:'projectRush',slot:building.slot,approved:quote.rush})}>
      Finish now · {quote.rush} coins
    </button></>}
    <details className="rounded-xl bg-[#e0e8c8] p-2">
      <summary className="cursor-pointer font-bold">Cancel project</summary>
      <p className="my-2 text-sm">Return {quote.refund} coins and cancel this {building.level?'upgrade':'building'}.</p>
      {confirm ? <div className="flex flex-wrap gap-2">
        <button className={button} disabled={disabled || (!quote.queued && !quote.seconds)} onClick={()=>{if(onAction({type:'projectCancel',slot:building.slot})) setConfirm(false);}}>Confirm cancellation</button>
        <button className={button} onClick={()=>setConfirm(false)}>Keep project</button>
      </div> : <button className={button} disabled={disabled} onClick={()=>setConfirm(true)}>Review cancellation</button>}
    </details>
  </div>;
}
