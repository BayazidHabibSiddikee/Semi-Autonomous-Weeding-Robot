import { useState } from 'react';
import { BUILD_MODULES, buildPartLimit } from '../game/buildingCatalog';
import type { BuildingKind } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import { ModuleMark } from './BuildingArt';

/** Mount order matches the front, back and side positions in the 3D farm. */
export default function BuildingMounts({kind,parts,disabled,onChange}:{
  kind:BuildingKind;parts:string[];disabled:boolean;onChange:(parts:string[])=>void;
}) {
  const ft=useFarmText();
  const [selected,setSelected]=useState<number|null>(null);
  const [message,setMessage]=useState('');
  const names=['Front','Back','Side'];
  const active=selected!==null && selected<parts.length?selected:null;
  function choose(index:number) {
    if(active===null || active===index) {setSelected(active===index?null:index);setMessage('');return;}
    const next=[...parts];
    [next[active],next[index]]=[next[index],next[active]];
    onChange(next);setSelected(null);setMessage('Fittings swapped.');
  }
  if(parts.length<2) return null;
  return <fieldset className="grid gap-2 rounded-xl bg-[#e0e8c8] p-2">
    <legend className="text-sm font-black">{ft('Arrange fittings')}</legend>
    <p className="text-xs text-[#536444]">{ft('Select two mounts to swap their fittings.')}</p>
    <div className="grid grid-cols-3 gap-1">{Array.from({length:buildPartLimit(kind)},(_,i)=>{
      const id=parts[i], spec=id?BUILD_MODULES[kind][id]:undefined;
      return <button key={i} type="button" disabled={disabled || !spec} aria-pressed={active===i}
        className={'grid min-h-16 min-w-0 justify-items-center rounded-lg border-2 p-1 text-xs font-bold disabled:opacity-50 '+
          (active===i?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
        onClick={()=>choose(i)}>
        <span>{ft(names[i])}</span>
        {id && spec?<><svg viewBox="-20 -18 40 36" className="h-8 w-9" aria-hidden="true"><ModuleMark module={id}/></svg><span>{ft(spec.name)}</span></>:<span>{ft('Empty')}</span>}
      </button>;
    })}</div>
    {message && <p role="status" className="text-xs font-bold">{ft(message)}</p>}
  </fieldset>;
}
