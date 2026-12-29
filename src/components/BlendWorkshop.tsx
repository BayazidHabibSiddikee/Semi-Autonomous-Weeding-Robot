import { useState } from 'react';
import { blendAvailable, blendQuote, blendSettlement, CROPS, type FarmAction, type FarmCareer } from '../game/sharedFarm';

const control='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const colors=['#d94b31','#89ad43','#dfac39'];
export default function BlendWorkshop({career,disabled,onAction}: {career:FarmCareer;disabled:boolean;onAction:(a:FarmAction)=>boolean}) {
  const [name,setName]=useState(career.blend_name ?? 'Farm blend');
  const [mix,setMix]=useState<number[]>(()=>career.blend_mix?.length===3 ? [...career.blend_mix] : [1,1,0]);
  const quote=blendQuote(career,mix), lots=career.blend_lots ?? [], recipes=career.blend_recipes ?? [];
  function change(i:number,delta:number) {setMix(old=>old.map((n,k)=>k===i?n+delta:n));}
  return <div className="grid gap-3">
    <p>Mix at least two crops to make a product. Sell finished batches here.</p>
    <label className="grid gap-1 font-bold">Product name
      <input className="min-h-11 rounded-xl border border-[#a5b392] bg-[#fff8e2] px-3" maxLength={24} value={name} onChange={e=>setName(e.target.value)}/>
    </label>
    {CROPS.map((crop,i)=><div key={crop} className="flex items-center gap-2 rounded-xl bg-[#e0e8c8] p-2">
      <span className="h-8 w-8 rounded-full border-2 border-[#6d713e]" style={{backgroundColor:colors[i]}} aria-hidden="true"/>
      <div className="mr-auto"><strong className="block">{crop}</strong><span className="text-sm">{blendAvailable(career,i)} available</span></div>
      <button className={control} aria-label={`Remove ${crop}`} disabled={mix[i]<=0} onClick={()=>change(i,-1)}>−</button>
      <span className="w-5 text-center font-bold">{mix[i]}</span>
      <button className={control} aria-label={`Add ${crop}`} disabled={mix[i]>=3 || mix.reduce((a,b)=>a+b,0)>=6} onClick={()=>change(i,1)}>+</button>
    </div>)}
    {quote ? <p className="rounded-xl bg-[#e0e8c8] p-3 text-sm">{quote.units} crates · Processing {quote.fee} coins · Sale {quote.net} coins after tax and debt
      {!quote.available && <span className="block font-bold">Harvest more unreserved crops to make this mix.</span>}</p> :
      <p className="text-sm">Choose 2–6 crates across at least two crops.</p>}
    <button className={control+' !bg-[#edc45e]'} disabled={disabled || !quote?.available || !name.trim() || career.coins<(quote?.fee??0) || lots.length>=12}
      onClick={()=>onAction({type:'blendMake',name,mix})}>Make batch</button>
    <button className={control} disabled={disabled || !quote || !name.trim()} onClick={()=>onAction({type:'blendRecipe',name,mix})}>Save recipe</button>
    {recipes.length>0 && <section className="grid gap-2"><h3 className="font-black">Saved recipes</h3>
      {recipes.map((r,i)=><div key={i} className="flex flex-wrap items-center gap-2"><span className="mr-auto font-bold">{r.name}</span>
        <button className={control} onClick={()=>{setName(r.name);setMix([...r.mix]);}}>Load</button>
        <button className={control} disabled={disabled} onClick={()=>onAction({type:'blendDelete',index:i})}>Remove</button></div>)}
    </section>}
    {lots.length>0 && <section className="grid gap-2"><h3 className="font-black">Finished batches</h3>
      {lots.map((lot,i)=><div key={i} className="flex flex-wrap items-center gap-2"><div className="mr-auto"><strong>{lot.name}</strong>
        <span className="block text-sm">{lot.mix.map((n,k)=>n?`${n} ${CROPS[k]}`:'').filter(Boolean).join(' · ')}</span></div>
        <button className={control} disabled={disabled} onClick={()=>onAction({type:'blendSell',index:i})}>Sell · {blendSettlement(career,lot.gross).net} coins</button>
      </div>)}
    </section>}
  </div>;
}
