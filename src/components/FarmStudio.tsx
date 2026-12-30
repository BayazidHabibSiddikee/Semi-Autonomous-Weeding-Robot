import { useState } from 'react';
import { BUILDINGS, CROPS, blendQuote, buildingLevel, level, type BlendRecipe, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BlendPreview from './BlendPreview';

/** One entry point for player made goods and machines. */
export default function FarmStudio({career,onProducts,onWorkshop,onBuilding,onProgress,onRovers,onRepeat,onProduce,onEditProduct,disabled}: {
  career:FarmCareer;onProducts:()=>void;onWorkshop:()=>void;onBuilding:(slot:number)=>void;onProgress:()=>void;
  onRovers:()=>void;onRepeat:()=>boolean;onProduce:(recipe:BlendRecipe)=>boolean;onEditProduct:(recipe:BlendRecipe)=>void;disabled:boolean;
}) {
  const ft=useFarmText();
  const [repeated,setRepeated]=useState(false);
  const [produced,setProduced]=useState('');
  const [allProducts,setAllProducts]=useState(false);
  const workshop=buildingLevel(career,'workshop')>0;
  const pending=career.buildings.find(b=>b.kind==='workshop' && b.level===0 && (b.days_left??0)>0);
  const designs=career.designs.filter(d=>d.assembly.length>0).length;
  const required=BUILDINGS.workshop.level;
  const quote=career.first_blend_started && career.blend_mix
    ?blendQuote(career,career.blend_mix,career.blend_pack,career.blend_process):null;
  const canRepeat=!disabled && !!quote?.available && career.coins>=quote.fee && (career.blend_jobs?.length??0)<3;
  return <div className="grid gap-3">
    <p className="text-sm">{ft('Create products and machines for your farm.')}</p>
    <button type="button" onClick={()=>workshop?onProducts():pending?onBuilding(pending.slot):level(career)<required?onProgress():onWorkshop()}
      className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829]">
      <BlendPreview mix={[1,1,0]} pack="branded" className="h-16 w-16 shrink-0"/>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft(workshop?'Make products':pending?'View construction':
        level(career)<required?'Farm progress':'Build workshop')}</strong>
        <span className="block text-sm">{ft(workshop?'Mix crops and name your products.':pending?'Workshop under construction':
          level(career)<required?`Unlocks at level ${required}`:`${BUILDINGS.workshop.cost} coins · Make crop blends.`)}</span></span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
    {workshop && !!career.blend_recipes?.length && <section className="grid gap-2 rounded-2xl bg-[#e0e8c8] p-3" aria-label={ft('My products')}>
      <h3 className="text-lg font-black">{ft('My products')}</h3>
      {(allProducts?career.blend_recipes:career.blend_recipes.slice(-3)).map(recipe=>{
        const quote=blendQuote(career,recipe.mix,recipe.pack,recipe.process);
        const reason=!quote?.available?ft('Harvest the required crops'):
          career.coins<quote.fee?ft('More processing coins needed'):
          (career.blend_jobs?.length??0)>=3?ft('Collect a production order first'):'';
        return <article key={recipe.name} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f5f0dc] p-2">
          <BlendPreview mix={recipe.mix} pack={recipe.pack} label={recipe.label} name={recipe.name} className="h-16 w-12 shrink-0"/>
          <div className="min-w-0 flex-1">
            <h4 className="font-black">{recipe.name}</h4>
            <p className="text-xs">{recipe.mix.map((n,i)=>n?`${n} ${ft(CROPS[i])}`:'').filter(Boolean).join(' · ')}</p>
            {quote && <p className="text-xs">{ft('Sale')} · {quote.net} {ft('coins')}</p>}
            {reason && <p className="text-xs font-bold">{reason}</p>}
          </div>
          <button type="button" disabled={disabled || !!reason} className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold disabled:opacity-45"
            onClick={()=>{if(onProduce(recipe)) setProduced(recipe.name);}}>
            {ft('Produce')}{quote && <> · {quote.fee} {ft('coins')}</>}
          </button>
          <button type="button" className="min-h-11 rounded-xl bg-[#e5e9d6] px-3 font-bold"
            onClick={()=>onEditProduct(recipe)}>{ft('Edit')}</button>
        </article>;
      })}
      {career.blend_recipes.length>3 && <button type="button" className="min-h-11 rounded-xl bg-[#f5f0dc] px-3 font-bold"
        aria-expanded={allProducts} onClick={()=>setAllProducts(v=>!v)}>
        {ft(allProducts?'Show fewer':'All products')} · {career.blend_recipes.length}
      </button>}
      {produced && <p role="status" className="text-sm font-bold">{produced} · {ft('Production started')}</p>}
    </section>}
    {workshop && career.first_blend_started && !career.blend_recipes?.length && <section className="grid gap-2 rounded-2xl bg-[#e0e8c8] p-3">
      <h3 className="font-black">{ft('Last product')} · {career.blend_name}</h3>
      <button type="button" disabled={!canRepeat} className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold disabled:opacity-45"
        onClick={()=>{if(onRepeat()) setRepeated(true);}}>
        {ft('Repeat production')}{quote && <> · {quote.fee} {ft('coins')}</>}
      </button>
      {!canRepeat && <p className="text-sm">{ft('Check ingredients, processing coins and production slots.')}</p>}
      {repeated && <p role="status" className="text-sm font-bold">{ft('Production started')}</p>}
    </section>}
    <button type="button" onClick={onRovers} className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829]">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#c2d6a3]">
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" stroke="#344b3c" strokeWidth="2" aria-hidden="true">
          <rect x="7" y="15" width="34" height="19" rx="5" fill="#718d78"/>
          <circle cx="15" cy="35" r="5" fill="#455748"/><circle cx="34" cy="35" r="5" fill="#455748"/>
          <path d="M22 15V8h8"/><circle cx="32" cy="8" r="3" fill="#d7ae54"/>
        </svg>
      </span>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft('Robot studio')}</strong>
        <span className="block text-sm">{ft('Design, test and deploy rovers.')}</span>
        {designs>0 && <span className="block text-xs font-bold">{ft('My designs')} · {designs}</span>}</span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
  </div>;
}
