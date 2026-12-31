import { BUILD_MODULES, buildPartLimit } from '../game/buildingCatalog';
import type { BuildingKind } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import { ModuleMark } from './BuildingArt';

/** Quick choices for the yard preview. Each part changes the building's actual output. */
export default function BuildingPartPicker({kind,parts,disabled,onToggle,compact=false}: {
  kind:BuildingKind;parts:string[];disabled:boolean;onToggle:(id:string)=>void;compact?:boolean;
}) {
  const ft=useFarmText();
  const selected=Object.entries(BUILD_MODULES[kind]).filter(([id])=>parts.includes(id));
  return <fieldset className="grid gap-1">
    <legend className="text-sm font-black">{ft('Add a part (optional)')}</legend>
    <div className={compact?'flex snap-x gap-2 overflow-x-auto pb-1':'grid grid-cols-2 gap-2'}>
      {Object.entries(BUILD_MODULES[kind]).map(([id,spec])=>{
        const active=parts.includes(id);
        return <button key={id} type="button" aria-pressed={active} disabled={disabled || (!active && parts.length>=buildPartLimit(kind))}
          className={'flex min-h-16 items-start gap-1 rounded-xl border-2 px-2 py-2 text-left text-sm disabled:opacity-50 '+
            (compact?'w-40 shrink-0 snap-start ':'')+
            (active?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
          onClick={()=>onToggle(id)}>
          <svg viewBox="-20 -18 40 36" className="h-9 w-9 shrink-0" aria-hidden="true"><ModuleMark module={id}/></svg>
          <span className="min-w-0"><strong className="block leading-tight">{ft(spec.name)}</strong>
            <span className="block text-xs">{active?ft('Added')+' · ':''}+{spec.cost} {ft('coins')}</span>
            <span className="mt-1 block text-xs text-[#536444]">{ft(spec.effect)}</span></span>
        </button>;
      })}
    </div>
    {!compact && selected.length>0 && <p className="text-xs text-[#536444]" role="status">{selected.map(([,spec])=>ft(spec.effect)).join(' ')}</p>}
  </fieldset>;
}
