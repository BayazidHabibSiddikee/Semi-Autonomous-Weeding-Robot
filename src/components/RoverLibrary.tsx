import { useState } from 'react';
import { activeRoverOrder, designVerified, roverProductionQuote, type FarmCareer } from '../game/sharedFarm';
import { useDeadlineClock } from '../game/useDeadlineClock';
import { isRoverPart, layoutReady, partCost } from '../game/roverLayout';
import { useFarmText } from '../i18n/farmText';
import RoverPreview from './RoverPreview';

const button='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary=button+' !bg-[#edc45e]';

export default function RoverLibrary({career,disabled,initialId,onNew,onEdit,onProgram,onDelete,onProduce,onCollect}:{
  career:FarmCareer;disabled:boolean;initialId?:number;onNew:()=>void;onEdit:(id:number,copy:boolean)=>void;
  onProgram:(id:number)=>void;onDelete:(id:number)=>boolean;onProduce:(id:number,quantity:number)=>boolean;onCollect:()=>boolean;
}) {
  const ft=useFarmText();
  const designs=career.designs.filter(d=>layoutReady(d.assembly.filter(isRoverPart)) && d.assembly.every(isRoverPart));
  const [selected,setSelected]=useState(()=>initialId??career.active_design_id);
  const [confirm,setConfirm]=useState(false);
  const design=designs.find(d=>d.id===selected)??designs[0];
  const full=career.designs.length>=12;
  const [quantity,setQuantity]=useState(1);
  const order=activeRoverOrder(career);
  const now=useDeadlineClock(order?order.ready_at*1000:undefined);
  const seconds=order?Math.max(0,Math.ceil(order.ready_at-now/1000)):0;
  const quote=design?roverProductionQuote(career,design.id):null;
  const production=order && <section className="grid gap-2 rounded-xl bg-[#dce8bc] p-3 text-[#203829]" aria-label={ft('Rover production')}>
    <h3 className="font-black">{ft('Rover production')} · {order.name}</h3>
    <p className="text-sm">{order.quantity} × · {order.price} {ft('coins')}</p>
    <button className={primary} disabled={disabled || seconds>0} onClick={onCollect}>
      {seconds>0?`${ft('In production')} · ${seconds}s`:ft('Collect rover sale')}
    </button>
  </section>;
  if(!design) return <div className="grid gap-3">{production}
    <button className={primary} disabled={disabled} onClick={onNew}>{ft('Design a rover')}</button></div>;
  const parts=design.assembly.filter(isRoverPart), deployed=career.fleet_ids.includes(design.id);
  const editable=!design.verified && !deployed && !career.fleet_snapshots[String(design.id)];
  return <div className="grid gap-3">
    {designs.length>1 && <label className="grid gap-1 font-bold">{ft('My designs')}
      <select className={button} value={design.id} onChange={e=>{setSelected(Number(e.target.value));setConfirm(false);}}>
        {designs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
    </label>}
    <div className="rounded-xl bg-[#e0e8c8] p-2">
      <p className="px-2 font-black">{design.name}</p>
      <p className="px-2 text-sm">{ft(deployed?'Deployed':designVerified(career,design.id)?'Checked':'Draft')}</p>
      <RoverPreview key={design.id} parts={parts}/>
    </div>
    {production}
    {quote && !order && <section className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <h3 className="font-black">{ft('Produce for sale')}</h3>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <span>{ft('Production cost')} · <strong>{quote.cost*quantity}</strong></span>
          <span>{ft('Sale proceeds')} · <strong>{quote.price*quantity}</strong></span>
          <span>{ft('Sales tax')} · {quote.tax*quantity}</span>
          <label className="flex items-center gap-2">{ft('Copies')}
            <select className={button} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}>
              {[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <button type="button" className={primary} disabled={disabled || career.coins<quote.cost*quantity}
          onClick={()=>onProduce(design.id,quantity)}>{ft('Start production')} · {20*quantity}s</button>
        <p className="text-xs">{ft('Your saved design and deployed rover stay available.')}</p>
        {career.coins<quote.cost*quantity && <p role="status" className="text-sm">{quote.cost*quantity-career.coins} {ft('more coins needed')}</p>}
    </section>}
    {!quote && <p className="text-sm">{ft('Program and check this rover before selling a copy.')}</p>}
    <button className={primary} disabled={disabled} onClick={()=>onProgram(design.id)}>{ft('Program rover')}</button>
    {editable && <button className={button} disabled={disabled} onClick={()=>onEdit(design.id,false)}>{ft('Edit draft')}</button>}
    <button className={button} disabled={disabled || full} onClick={()=>onEdit(design.id,true)}>{ft('Copy design')}</button>
    <button className={button} disabled={disabled || full} onClick={onNew}>{ft('Design a rover')}</button>
    {!deployed && !career.fleet_snapshots[String(design.id)] && <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Remove design')}</summary>
      <p className="my-2 text-sm">{ft(`Refund · ${partCost(parts)} coins`)}</p>
      {confirm ? <div className="flex gap-2">
        <button className={button} disabled={disabled} onClick={()=>{if(onDelete(design.id))setConfirm(false);}}>{ft('Confirm removal')}</button>
        <button className={button} onClick={()=>setConfirm(false)}>{ft('Cancel')}</button>
      </div> : <button className={button} onClick={()=>setConfirm(true)}>{ft('Review removal')}</button>}
    </details>}
    {full && <p className="text-sm">{ft('Design library is full. Remove an unused design to make room.')}</p>}
  </div>;
}
