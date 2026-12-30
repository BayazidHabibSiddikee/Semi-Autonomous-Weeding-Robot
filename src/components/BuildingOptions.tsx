import { BUILD_MODULES, BUILD_PAINTS, buildPartLimit } from '../game/buildingCatalog';
import type { BuildingKind } from '../game/sharedFarm';
import BuildingArt, { ModuleMark } from './BuildingArt';
import BuildingMounts from './BuildingMounts';
import { useFarmText } from '../i18n/farmText';

export default function BuildingOptions({kind,paint,parts,editing=false,showParts=true,showPreview=true,disabled,onPaint,onToggle,onReorder}: {
  kind:BuildingKind; paint:string; parts:string[]; coins:number; editing?:boolean; disabled:boolean;
  showParts?:boolean;showPreview?:boolean;
  onPaint:(paint:string)=>void; onToggle:(module:string)=>void;
  onReorder?:(parts:string[])=>void;
}) {
  const ft=useFarmText();
  const swatches:Record<string,string>={original:'#98583b',leaf:'#577b42',ochre:'#c18b38',clay:'#a65035',slate:'#596875'};
  return <div className="grid gap-3">
    {showPreview && <svg viewBox="-65 -60 130 95" className="mx-auto h-28 w-40 rounded-xl bg-[#dce8bc]" role="img" aria-label="Building preview">
      <BuildingArt kind={kind} paint={paint} modules={parts}/>
    </svg>}
    <fieldset><legend className="mb-1 font-black">{ft('Finish')}</legend><div className="flex flex-wrap gap-2">
      {BUILD_PAINTS.map(p=><button key={p} disabled={disabled} aria-label={`${p} finish`} aria-pressed={paint===p}
        className={'min-h-10 min-w-10 rounded-lg border-2 '+(paint===p?'border-[#203829]':'border-transparent')}
        style={{backgroundColor:swatches[p]}} onClick={()=>onPaint(p)}><span className="sr-only">{p}</span></button>)}
      <label className="flex min-h-10 items-center gap-1 rounded-lg bg-[#e0e8c8] px-2 text-sm font-bold">Custom
        <input type="color" aria-label="Custom building color" disabled={disabled}
          value={paint.startsWith('#')?paint:'#98583b'} onChange={e=>onPaint(e.target.value)} />
      </label>
    </div></fieldset>
    {showParts && <fieldset className="grid gap-2"><legend className="mb-1 font-black">{ft('Parts')} · {parts.length}/{buildPartLimit(kind)}</legend>
      {Object.entries(BUILD_MODULES[kind]).map(([id,spec])=>{const fitted=parts.includes(id), refund=Math.floor(spec.cost/2);
        return <div key={id} className="flex items-center gap-2 rounded-xl bg-[#e0e8c8] p-2">
          <svg viewBox="-20 -18 40 36" className="h-10 w-12 shrink-0" aria-hidden="true"><ModuleMark module={id}/></svg>
          <div className="mr-auto"><strong className="block">{ft(spec.name)}</strong><span className="text-xs">{ft(spec.effect)}</span></div>
          <button className="min-h-11 rounded-lg bg-[#f5f0dc] px-2 font-bold disabled:opacity-40" aria-pressed={fitted}
            disabled={disabled || (!fitted && parts.length>=buildPartLimit(kind))} onClick={()=>onToggle(id)}>
            {ft(fitted?(editing?`Remove +${refund}`:'Remove'):`Add ${spec.cost}`)}</button>
        </div>;
      })}
    </fieldset>}
    {showParts && onReorder && <BuildingMounts kind={kind} parts={parts} disabled={disabled} onChange={onReorder}/>}
  </div>;
}
