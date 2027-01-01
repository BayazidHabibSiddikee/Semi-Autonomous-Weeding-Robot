import ToolBench from './ToolBench';
import { useState } from 'react';
import { BUILDINGS, blendSettlement, blendStockSettlement, blendRequestSale, matchesBlendRequest, buildingLevel, refineQuote, CROPS, level, type BlendRecipe, type FarmAction, type FarmCareer } from '../game/sharedFarm';
import CropMarket from './CropMarket';
import CropOrders from './CropOrders';
import BlendWorkshop from './BlendWorkshop';
import BlendPreview from './BlendPreview';
import ProductionOrders from './ProductionOrders';
import BlendBuyerRequest from './BlendBuyerRequest';
import FirstProductGuide from './FirstProductGuide';
import { useFarmText } from '../i18n/farmText';

const tab='min-h-11 flex-1 rounded-xl bg-[#e5e9d6] px-2 font-bold text-[#203829]';
type Section='crops'|'products'|'workshop';

export default function FarmMarket({career,disabled,onAction,onBuildWorkshop,onDone,onSeeds,initialSection,initialRecipe}: {
  career:FarmCareer;disabled:boolean;onAction:(action:FarmAction)=>boolean;onBuildWorkshop:()=>void;onDone?:()=>void;onSeeds?:()=>void;initialSection?:Section;initialRecipe?:BlendRecipe;
}) {
  const ft=useFarmText();
  const lots=career.blend_lots??[], workshop=buildingLevel(career,'workshop')>0;
  const pending=career.buildings.some(b=>b.kind==='workshop' && (b.days_left??0)>0);
  const studio=initialSection==='workshop';
  const [section,setSection]=useState<Section>(()=>initialSection??(lots.length || career.blend_jobs?.some(j=>j.ready_at<=Date.now()/1000)?'products':'crops'));
  return <div className="grid gap-3">
    {!studio && <nav className="flex gap-1" aria-label="Market sections">
      {([['crops','Crops'],['products',`Products · ${lots.length}`],['workshop','Make']] as const).map(([id,label])=><button key={id}
        className={tab+(section===id?' !bg-[#edc45e]':'')} aria-pressed={section===id} onClick={()=>setSection(id)}>{ft(label)}</button>)}
    </nav>}
    {!studio && <ToolBench market career={career} disabled={disabled} onAction={onAction}/>}
    {section!=='crops' && (!studio || !workshop) && <FirstProductGuide career={career} onFarm={onDone} onSeeds={onSeeds}
      onBuild={section==='products' && !disabled?onBuildWorkshop:undefined}
      onMake={section==='products'?()=>setSection('workshop'):undefined}
      onProducts={section==='workshop'?()=>setSection('products'):undefined}/>}
    {section==='crops' && <>
      <CropOrders career={career} disabled={disabled} onAction={onAction}/>
      <CropMarket career={career} disabled={disabled} onSell={units=>onAction({type:'marketSell',units})}/>
    </>}
    {section==='products' && <>
      <BlendBuyerRequest career={career}/>
      <ProductionOrders career={career} disabled={disabled} onAction={onAction}/>
      <h3 className="text-xl font-black">{ft('Finished products')}</h3>
      {!lots.length && <p className="rounded-xl bg-[#e0e8c8] p-3">{ft('Your finished batches will appear here.')}</p>}
      {[...lots.entries()].sort((a,b)=>Number(matchesBlendRequest(career,b[1]))-Number(matchesBlendRequest(career,a[1]))).map(([i,lot])=>{const quote=blendSettlement(career,lot.gross), refine=refineQuote(career,lot);return <article key={`${lot.name}-${lot.day}-${i}`} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div className="flex items-center gap-2"><BlendPreview mix={lot.mix} pack={lot.pack} label={lot.label} name={lot.name} className="h-16 w-16 shrink-0"/>
          <div><h4 className="font-black">{lot.name}</h4>
          <p className="text-sm">{lot.mix.map((n,k)=>n?`${n} ${CROPS[k]}`:'').filter(Boolean).join(' · ')} · {ft(lot.pack==='branded'?'Branded jar':'Standard jar')} · {ft(lot.refined?'Refined':lot.process==='dried'?'Dried':'Fresh')} · Day {lot.day}</p></div></div>
        <p className="text-xs">Gross {lot.gross} · Tax {quote.tax} · Debt {quote.repayment} coins</p>
        {matchesBlendRequest(career,lot) && <button className={tab+' !bg-[#edc45e] disabled:opacity-40'} disabled={disabled}
          onClick={()=>onAction({type:'blendDeliver',index:i})}>{ft('Deliver to buyer')} · +{blendRequestSale(career,lot).net} {ft('coins')}</button>}
        <button className={tab+(matchesBlendRequest(career,lot)?'':' !bg-[#edc45e]')+' disabled:opacity-40'} disabled={disabled} onClick={()=>onAction({type:'blendSell',index:i})}>
          {ft(`Sell · +${quote.net} coins`)}</button>
        {refine ? <div className="grid gap-1 rounded-lg bg-[#f5f0dc] p-2">
          <p className="text-sm">{ft('Second stage: dry and refine')} · {refine.seconds}s · {ft('extra net')} {refine.extra>=0?'+':''}{refine.extra} {ft('coins')}</p>
          <button className={tab+' disabled:opacity-40'} disabled={disabled || !refine.available}
            onClick={()=>onAction({type:'blendRefine',index:i})}>{ft('Refine batch')} · {refine.fee} {ft('coins')}</button>
          {!refine.available && <p className="text-xs">{ft('Requires processing coins and a free production slot.')}</p>}
        </div> : !lot.refined && (lot.process??'fresh')==='fresh' && <p className="text-xs text-[#536444]">{ft('Refining unlocks at workshop level 2.')}</p>}
      </article>;})}
      {lots.length>1 && <button className={tab+' disabled:opacity-40'} disabled={disabled}
        onClick={()=>onAction({type:'blendSellAll'})}>{ft(`Sell all ${lots.length} batches · +${blendStockSettlement(career).net} coins`)}</button>}
      <button className={tab} onClick={()=>setSection('workshop')}>{ft('Make a product')}</button>
    </>}
    {section==='workshop' && (workshop ? <>
      <BlendWorkshop career={career} disabled={disabled} onAction={onAction} quickStart initialRecipe={initialRecipe} showOrders={studio} onDone={onDone} onMade={()=>setSection('products')}/>
      {!studio && <ProductionOrders career={career} disabled={disabled} onAction={onAction}/>}
    </> : <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
      <h3 className="text-xl font-black">{ft('Produce workshop')}</h3>
      <p className="text-sm">{ft('Build a workshop to combine crops into products for sale.')}</p>
      <button className={tab+' !bg-[#edc45e] disabled:opacity-40'} disabled={disabled || level(career)<BUILDINGS.workshop.level || pending} onClick={onBuildWorkshop}>
        {pending?ft('Workshop under construction'):level(career)<BUILDINGS.workshop.level?ft(`Unlocks at level ${BUILDINGS.workshop.level}`):
          `${ft('Place workshop')} · ${ft(`${BUILDINGS.workshop.cost} coins`)}`}</button>
    </div>)}
  </div>;
}
