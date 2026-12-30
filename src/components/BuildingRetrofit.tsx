import { useState } from 'react';
import { buildingEditQuote, buildingImpact, type Building, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BuildingArt from './BuildingArt';
import BuildingPartPicker from './BuildingPartPicker';

/** Fit a completed building in place, with the actual refund and farm effect. */
export default function BuildingRetrofit({career,building,disabled,onApply}: {
  career:FarmCareer;building:Building;disabled:boolean;onApply:(modules:string[])=>boolean;
}) {
  const ft=useFarmText();
  const [open,setOpen]=useState(false);
  const [parts,setParts]=useState<string[]>([]);
  const current=building.modules??(typeof building.module==='string' && building.module?[building.module]:[]);
  const quote=buildingEditQuote(career,building.slot,parts,building.paint);
  const changed=parts.length!==current.length || parts.some(p=>!current.includes(p));
  if(building.level<1 || (building.days_left??0)>0) return null;
  return <section className="mt-2 grid gap-2">
    <button type="button" className="min-h-11 justify-self-start rounded-xl bg-[#e5e9d6] px-3 font-bold"
      aria-expanded={open} onClick={()=>{if(!open)setParts([...current]);setOpen(v=>!v);}}>
      {ft(open?'Close fittings':'Fit parts')}
    </button>
    {open && <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-2">
      <div className="flex items-center gap-2">
        <svg viewBox="-50 -56 100 86" className="h-16 w-20 shrink-0 rounded-lg bg-[#dce8bc]" aria-hidden="true">
          <BuildingArt kind={building.kind} paint={building.paint} modules={parts} level={building.level}/>
        </svg>
        <div><strong>{ft('Fitting preview')}</strong>
          <p className="text-xs">{ft('Changes apply to this building.')}</p></div>
      </div>
      <BuildingPartPicker kind={building.kind} parts={parts} disabled={disabled}
        onToggle={id=>setParts(p=>p.includes(id)?p.filter(m=>m!==id):[...p,id])}/>
      {changed && <div className="rounded-lg bg-[#dce8bc] p-2 text-sm" role="status">
        <strong>{ft('Farm impact')}</strong>
        <p>{buildingImpact(career,building.kind,parts,building.slot).join(' · ') || ft('No additional fitting bonuses')}</p>
        {quote && <p className="mt-1 font-bold">{ft('Parts')} · {quote.cost} {ft('coins')} · {ft('Refund')} {quote.refund} {ft('coins')}</p>}
      </div>}
      <button type="button" className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold disabled:opacity-45"
        disabled={disabled || !changed || !quote?.affordable} onClick={()=>{if(onApply(parts))setOpen(false);}}>
        {ft('Apply changes')}
      </button>
      {quote && !quote.affordable && <p className="text-sm">{ft('Not enough coins')}</p>}
    </div>}
  </section>;
}
