import { useState } from 'react';
import { designVerified, type FarmCareer } from '../game/sharedFarm';
import { isRoverPart, layoutReady, partCost } from '../game/roverLayout';
import { useFarmText } from '../i18n/farmText';
import RoverPreview from './RoverPreview';

const button='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary=button+' !bg-[#edc45e]';

export default function RoverLibrary({career,disabled,onNew,onEdit,onProgram,onDelete}:{
  career:FarmCareer;disabled:boolean;onNew:()=>void;onEdit:(id:number,copy:boolean)=>void;
  onProgram:(id:number)=>void;onDelete:(id:number)=>boolean;
}) {
  const ft=useFarmText();
  const designs=career.designs.filter(d=>layoutReady(d.assembly.filter(isRoverPart)) && d.assembly.every(isRoverPart));
  const [selected,setSelected]=useState(()=>career.active_design_id);
  const [confirm,setConfirm]=useState(false);
  const design=designs.find(d=>d.id===selected)??designs[0];
  const full=career.designs.length>=12;
  if(!design) return <button className={primary} disabled={disabled} onClick={onNew}>{ft('Design a rover')}</button>;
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
