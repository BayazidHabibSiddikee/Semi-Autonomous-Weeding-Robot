import type {FarmAction} from '../game/sharedFarm';
import ToolBench from './ToolBench';
import { useState } from 'react';
import { BUILDINGS, blendQuote, buildingLevel, level, type BlendRecipe, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BlendPreview from './BlendPreview';
import CreationShelf from './CreationShelf';

/** One entry point for player made goods and machines. */
export default function FarmStudio({career,onAction,onProducts,onWorkshop,onBuilding,onProgress,onRovers,onRoverDesign,onProduceRover,onRepeat,onProduce,onEditProduct,disabled}: {
  career:FarmCareer;onAction:(a:FarmAction)=>boolean;onProducts:()=>void;onWorkshop:()=>void;onBuilding:(slot:number)=>void;onProgress:()=>void;
  onRovers:()=>void;onRoverDesign:(id:number)=>void;onProduceRover:(id:number)=>boolean;onRepeat:()=>boolean;onProduce:(recipe:BlendRecipe)=>boolean;onEditProduct:(recipe:BlendRecipe)=>void;disabled:boolean;
}) {
  const ft=useFarmText();
  const [repeated,setRepeated]=useState(false);
  const workshop=buildingLevel(career,'workshop')>0;
  const pending=career.buildings.find(b=>b.kind==='workshop' && b.level===0 && (b.days_left??0)>0);
  const designs=career.designs.filter(d=>d.assembly.length>0).length;
  const required=BUILDINGS.workshop.level;
  const quote=career.first_blend_started && career.blend_mix
    ?blendQuote(career,career.blend_mix,career.blend_pack,career.blend_process):null;
  const canRepeat=!disabled && !!quote?.available && career.coins>=quote.fee && (career.blend_jobs?.length??0)<3;
  return <div className="grid gap-3">
    <p className="text-sm">{ft('Farm simulation · Designs cannot control real equipment.')}</p>
    <button type="button" onClick={()=>workshop?onProducts():pending?onBuilding(pending.slot):level(career)<required?onProgress():onWorkshop()}
      className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829]">
      <BlendPreview mix={[1,1,0]} pack="branded" className="h-16 w-16 shrink-0"/>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft(workshop?'Make products':pending?'View construction':
        level(career)<required?'Farm progress':'Build workshop')}</strong>
        <span className="block text-sm">{ft(workshop?'Mix crops and name your products.':pending?'Workshop under construction':
          level(career)<required?`Unlocks at level ${required}`:`${BUILDINGS.workshop.cost} coins · Make crop blends.`)}</span></span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
    {workshop && career.first_blend_started && !career.blend_recipes?.length && <section className="grid gap-2 rounded-2xl bg-[#e0e8c8] p-3">
      <h3 className="font-black">{ft('Last product')} · {career.blend_name}</h3>
      <button type="button" disabled={!canRepeat} className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold disabled:opacity-45"
        onClick={()=>{if(onRepeat()) setRepeated(true);}}>
        {ft('Repeat production')}{quote && <> · {quote.fee} {ft('coins')}</>}
      </button>
      {!canRepeat && <p className="text-sm">{ft('Check ingredients, processing coins and production slots.')}</p>}
      {repeated && <p role="status" className="text-sm font-bold">{ft('Production started')}</p>}
    </section>}
    <button type="button" onClick={onRovers} disabled={designs>=12}
      className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829] disabled:opacity-45">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#c2d6a3]">
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" stroke="#344b3c" strokeWidth="2" aria-hidden="true">
          <rect x="7" y="15" width="34" height="19" rx="5" fill="#718d78"/>
          <circle cx="15" cy="35" r="5" fill="#455748"/><circle cx="34" cy="35" r="5" fill="#455748"/>
          <path d="M22 15V8h8"/><circle cx="32" cy="8" r="3" fill="#d7ae54"/>
        </svg>
      </span>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft('Design a rover')}</strong>
        <span className="block text-sm">{ft(designs>=12?'Design library is full.':'Choose a job and assemble your rover.')}</span></span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
    {workshop && <ToolBench career={career} disabled={disabled} onAction={onAction}/>}
    <CreationShelf career={career} disabled={disabled} onProduce={onProduce} onEditProduct={onEditProduct}
      onRover={onRoverDesign} onProduceRover={onProduceRover}/>
  </div>;
}
