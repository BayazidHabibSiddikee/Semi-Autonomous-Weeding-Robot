import { useState } from 'react';
import { blendAvailable, blendDemand, blendQuote, blendSettlement, CROPS, type FarmAction, type FarmCareer } from '../game/sharedFarm';
import BlendPreview from './BlendPreview';

const control='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const primary=control+' !bg-[#edc45e]';
const colors=['#d94b31','#89ad43','#dfac39'];
type Page='make'|'stock'|'recipes';
type Step='choose'|'edit';
const describe=(mix:number[])=>mix.map((n,i)=>n?`${n} ${CROPS[i]}`:'').filter(Boolean).join(' · ');

export default function BlendWorkshop({career,disabled,onAction,onMade}: {career:FarmCareer;disabled:boolean;onAction:(a:FarmAction)=>boolean;onMade?:()=>void}) {
  const [page,setPage]=useState<Page>('make');
  const [step,setStep]=useState<Step>('choose');
  const [name,setName]=useState(career.blend_name ?? 'Farm blend');
  const [mix,setMix]=useState<number[]>(()=>career.blend_mix?.length===3 ? [...career.blend_mix] : [1,1,0]);
  const [notice,setNotice]=useState('');
  const quote=blendQuote(career,mix), lots=career.blend_lots ?? [], recipes=career.blend_recipes ?? [];
  const stock=CROPS.map((_,i)=>blendAvailable(career,i));
  const demand=blendDemand(career,mix);
  const suggestions=[[0,1],[0,2],[1,2]].filter(([a,b])=>stock[a]>0 && stock[b]>0)
    .sort((a,b)=>Number(b.includes(demand.crop))-Number(a.includes(demand.crop)));
  function choose(label:string,amounts:number[]) {
    setName(label);setMix([...amounts]);setStep('edit');setPage('make');setNotice('');
  }
  function change(i:number,delta:number) {setMix(old=>old.map((n,k)=>k===i?n+delta:n));}
  function make() {
    if(onAction({type:'blendMake',name,mix})) {
      setNotice('Batch made. Sell it from your stock when you are ready.');
      setPage('stock');setStep('choose');
      onMade?.();
    }
  }
  return <div className="grid gap-3">
    <nav className="flex gap-1" aria-label="Workshop sections">
      {(['make','stock','recipes'] as const).map(p=><button key={p} className={(page===p?primary:control)+' flex-1'}
        aria-pressed={page===p} onClick={()=>{setPage(p);setNotice('');}}>
        {p==='make'?'Make':p==='stock'?`Stock · ${lots.length}`:'Recipes'}</button>)}
    </nav>
    {notice && <p role="status" className="rounded-xl bg-[#e0e8c8] p-3">{notice}</p>}
    {page==='make' && step==='choose' && <>
      <h3 className="text-xl font-black">Choose a starting mix</h3>
      <p className="text-sm">Combine at least two crops. You can change quantities and name the product.</p>
      <p className="rounded-xl bg-[#e0e8c8] p-3 text-sm font-bold">Today’s buyers favor {CROPS[demand.crop]} · up to 12% extra on base value</p>
      {suggestions.map(([a,b])=>{
        const amounts=CROPS.map((_,i)=>i===a||i===b?1:0), label=`${CROPS[a]} + ${CROPS[b]}`;
        return <button key={label} className={control+' flex items-center gap-2 text-left'} onClick={()=>choose(label,amounts)}>
          <BlendPreview mix={amounts} className="h-14 w-14 shrink-0"/>
          <span className="flex-1">{label}<span className="block text-xs font-normal">2 crates</span></span><span>→</span>
        </button>;
      })}
      {!suggestions.length && <p className="rounded-xl bg-[#e0e8c8] p-3">Harvest two different crops to make a batch.</p>}
      <button className={control} onClick={()=>choose('Farm blend',[0,0,0])}>Create a custom mix</button>
    </>}
    {page==='make' && step==='edit' && <>
      <div className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-2">
        <BlendPreview mix={mix} className="h-24 w-20 shrink-0"/>
        <div><h3 className="text-xl font-black">Mix your product</h3>
          <p className="text-sm">{describe(mix)||'Add crops to fill the jar.'}</p></div>
      </div>
      <label className="grid gap-1 font-bold">Product name
        <input className="min-h-11 rounded-xl border border-[#a5b392] bg-[#fff8e2] px-3" maxLength={24} value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      {CROPS.map((crop,i)=><div key={crop} className="flex items-center gap-2 rounded-xl bg-[#e0e8c8] p-2">
        <span className="h-8 w-8 rounded-full border-2 border-[#6d713e]" style={{backgroundColor:colors[i]}} aria-hidden="true"/>
        <div className="mr-auto"><strong className="block">{crop}</strong><span className="text-sm">{stock[i]} available</span></div>
        <button className={control} aria-label={`Remove ${crop}`} disabled={mix[i]<=0} onClick={()=>change(i,-1)}>−</button>
        <span className="w-5 text-center font-bold">{mix[i]}</span>
        <button className={control} aria-label={`Add ${crop}`} disabled={mix[i]>=Math.min(3,stock[i]) || mix.reduce((a,b)=>a+b,0)>=6} onClick={()=>change(i,1)}>+</button>
      </div>)}
      {!quote && <p className="text-sm">Choose 2–6 crates across at least two crops.</p>}
      {quote && !quote.available && <p className="text-sm">Harvest more unreserved crops for this mix.</p>}
      {quote && <div className="rounded-xl bg-[#e0e8c8] p-3 text-sm">
        <p>Processing fee · {quote.fee} coins</p>
        <p>Buyer bonus · {CROPS[quote.demand.crop]} · +{quote.demand.bonus}% of base value</p>
        <p>Sale value · {quote.gross} coins</p>
        <p>Tax · {quote.tax} coins</p>
        <p>Debt repayment · {quote.repayment} coins</p>
        <p className="mt-1 text-lg font-black">Receive {quote.net} coins when sold</p>
      </div>}
      <button className={primary} disabled={disabled || !quote || !name.trim() || !quote.available || career.coins<quote.fee || lots.length>=12} onClick={make}>
        {quote?`Make batch · ${quote.fee} coins`:'Make batch'}</button>
      {quote && career.coins<quote.fee && <p className="text-sm">Not enough coins for processing.</p>}
      {lots.length>=12 && <p className="text-sm">Sell a batch to free storage.</p>}
      <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">Save recipe</summary>
        <button className={control+' mt-2'} disabled={disabled || !quote || !name.trim()} onClick={()=>{
          if(onAction({type:'blendRecipe',name,mix})) setNotice('Recipe saved.');
        }}>Save this mix</button>
      </details>
      <button className={control} onClick={()=>setStep('choose')}>Back to mixes</button>
    </>}
    {page==='stock' && <>
      <h3 className="text-xl font-black">Finished batches</h3>
      {!lots.length && <p>No batches yet. Make a product to fill your stock.</p>}
      {lots.map((lot,i)=><div key={i} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div className="flex items-center gap-2"><BlendPreview mix={lot.mix} className="h-14 w-14"/>
          <div><strong className="block">{lot.name}</strong><span className="text-sm">{describe(lot.mix)}</span></div></div>
        <button className={primary} disabled={disabled} onClick={()=>{
          if(onAction({type:'blendSell',index:i})) setNotice(`Sold ${lot.name}.`);
        }}>Sell · {blendSettlement(career,lot.gross).net} coins</button>
      </div>)}
      <button className={control} onClick={()=>{setPage('make');setStep('choose');setNotice('');}}>Make another product</button>
    </>}
    {page==='recipes' && <>
      <h3 className="text-xl font-black">Saved recipes</h3>
      {!recipes.length && <p>Save a mix while editing to reuse it later.</p>}
      {recipes.map((r,i)=><div key={i} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <strong>{r.name}</strong><span className="text-sm">{describe(r.mix)}</span>
        <div className="flex gap-2"><button className={primary} onClick={()=>choose(r.name,r.mix)}>Use recipe</button>
          <button className={control} disabled={disabled} onClick={()=>onAction({type:'blendDelete',index:i})}>Remove</button></div>
      </div>)}
    </>}
  </div>;
}
