import { useState } from 'react';
import { activeRoverOrder, blendQuote, buildingLevel, CROPS, roverProductionQuote, type BlendRecipe, type FarmCareer } from '../game/sharedFarm';
import { isRoverPart, layoutReady } from '../game/roverLayout';
import { useFarmText } from '../i18n/farmText';
import BlendPreview from './BlendPreview';
import { RoverThumbnail } from './RoverPreview';

type Creation={kind:'product';recipe:BlendRecipe}|{kind:'rover';design:FarmCareer['designs'][number]};
const button='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 text-sm font-bold text-[#203829] disabled:opacity-45';

/** Saved player designs, with the same production quotes used by the farm. */
export default function CreationShelf({career,disabled,onProduce,onEditProduct,onRover,onProduceRover}:{
  career:FarmCareer;disabled:boolean;onProduce:(recipe:BlendRecipe)=>boolean;onEditProduct:(recipe:BlendRecipe)=>void;
  onRover:(id:number)=>void;onProduceRover:(id:number)=>boolean;
}) {
  const ft=useFarmText();
  const [expanded,setExpanded]=useState(false);
  const [started,setStarted]=useState('');
  const products=[...(career.blend_recipes??[])].reverse();
  const rovers=career.designs.filter(d=>d.assembly.every(isRoverPart) &&
    layoutReady(d.assembly.filter(isRoverPart))).reverse();
  const creations:Creation[]=[];
  for(let i=0;i<Math.max(products.length,rovers.length);i++) {
    if(products[i]) creations.push({kind:'product',recipe:products[i]});
    if(rovers[i]) creations.push({kind:'rover',design:rovers[i]});
  }
  if(!creations.length) return null;
  const workshop=buildingLevel(career,'workshop')>0;
  return <section className="grid gap-2 rounded-2xl bg-[#e0e8c8] p-3" aria-label={ft('My creations')}>
    <h3 className="text-lg font-black">{ft('My creations')} · {creations.length}</h3>
    <div className="grid gap-2 sm:grid-cols-2">
      {(expanded?creations:creations.slice(0,4)).map(item=>{
        if(item.kind==='product') {
          const r=item.recipe, quote=blendQuote(career,r.mix,r.pack,r.process);
          const reason=!workshop?ft('Build workshop'):!quote?.available?ft('Harvest the required crops'):
            career.coins<quote.fee?ft('More processing coins needed'):(career.blend_jobs?.length??0)>=3?ft('Collect a production order first'):'';
          return <article key={'product-'+r.name} className="grid gap-2 rounded-xl bg-[#f5f0dc] p-2">
            <div className="flex items-center gap-2">
              <BlendPreview mix={r.mix} pack={r.pack} label={r.label} name={r.name} className="h-16 w-12 shrink-0"/>
              <div className="min-w-0"><h4 className="font-black">{r.name}</h4>
                <p className="text-xs">{r.mix.map((n,i)=>n?`${n} ${ft(CROPS[i])}`:'').filter(Boolean).join(' · ')}</p>
                {quote && <p className="text-xs">{ft('Sale')} · {quote.net} {ft('coins')}</p>}</div>
            </div>
            {reason && <p className="text-xs font-bold">{reason}</p>}
            <div className="flex flex-wrap gap-1">
              <button className={button+' !bg-[#edc45e]'} disabled={disabled || !!reason}
                onClick={()=>{if(onProduce(r)) setStarted(r.name);}}>{ft('Produce')}{quote && ` · ${quote.fee} ${ft('coins')}`}</button>
              <button className={button} disabled={disabled || !workshop} onClick={()=>onEditProduct(r)}>{ft('Edit')}</button>
            </div>
          </article>;
        }
        const d=item.design, quote=roverProductionQuote(career,d.id), order=activeRoverOrder(career);
        const reason=order?ft('Rover production'):!quote?ft('Program and check this rover before selling a copy.'):
          career.coins<quote.cost?ft('Not enough coins'):'';
        return <article key={'rover-'+d.id} className="grid gap-2 rounded-xl bg-[#f5f0dc] p-2">
          <div className="flex items-center gap-2">
            <RoverThumbnail parts={d.assembly.filter(isRoverPart)} className="h-16 w-20 shrink-0 rounded-lg bg-[#c2d6a3]"/>
            <div className="min-w-0"><h4 className="font-black">{d.name}</h4>
              <p className="text-xs">{ft('Robot studio')} · {ft(career.fleet_ids.includes(d.id)?'Deployed':quote?'Checked':'Draft')}</p>
              {quote && <p className="text-xs">{ft('Sale')} · {quote.price} {ft('coins')}</p>}</div>
          </div>
          {reason && <p className="text-xs font-bold">{reason}</p>}
          <div className="flex flex-wrap gap-1">
            {quote && <button className={button+' !bg-[#edc45e]'} disabled={disabled || !!reason}
              onClick={()=>{if(onProduceRover(d.id)) setStarted(d.name);}}>{ft('Produce') } · {quote.cost} {ft('coins')}</button>}
            <button className={button} onClick={()=>onRover(d.id)}>{ft('Open design')}</button>
          </div>
        </article>;
      })}
    </div>
    {creations.length>4 && <button className={button} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      {ft(expanded?'Show fewer':'All creations')} · {creations.length}
    </button>}
    {started && <p role="status" className="text-sm font-bold">{started} · {ft('Production started')}</p>}
  </section>;
}
