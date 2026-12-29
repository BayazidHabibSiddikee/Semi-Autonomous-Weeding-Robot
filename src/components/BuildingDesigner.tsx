import { useState } from 'react';
import { BUILDINGS, BUILD_EFFECTS, type BuildingKind } from '../game/sharedFarm';
import { BUILD_MODULES } from '../game/buildingCatalog';
import { useFarmText } from '../i18n/farmText';
import BuildingArt from './BuildingArt';
import BuildingOptions from './BuildingOptions';
import BuildingPartPicker from './BuildingPartPicker';

type Draft = {kind:BuildingKind;paint:string;modules:string[];rotation:number};
const control='min-h-11 rounded-xl bg-[#e0e8c8] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary=control+' !bg-[#edc45e]';

/** Choose a purpose, then assemble a building before choosing its yard position. */
export default function BuildingDesigner({kinds,coins,farmLevel,suggested,disabled,onPlace}: {
  kinds:BuildingKind[];coins:number;farmLevel:number;suggested?:BuildingKind;disabled:boolean;
  onPlace:(draft:Draft,name:string)=>void;
}) {
  const ft=useFarmText();
  const [draft,setDraft]=useState<Draft|null>(null);
  const [name,setName]=useState('');
  if(!draft) return <section className="grid gap-2" aria-label={ft('New building')}>
    <h3 className="text-lg font-black">{ft('Choose a building')}</h3>
    <div className="grid grid-cols-2 gap-2">
      {kinds.map(kind=><article key={kind}
        className="flex min-w-0 flex-col rounded-2xl border-2 border-[#b9c99c] bg-[#fff8e2] p-2">
        <button type="button" disabled={disabled || farmLevel<BUILDINGS[kind].level || coins<BUILDINGS[kind].cost}
          className="flex flex-1 flex-col items-stretch justify-start rounded-xl text-left"
          onClick={()=>onPlace({kind,paint:'original',modules:[],rotation:0},'')}>
          <svg viewBox="-36 -48 72 74" className="mx-auto h-24 w-full rounded-xl bg-[#dce8bc]" aria-hidden="true">
            <BuildingArt kind={kind}/>
          </svg>
          <strong className="mt-1 block">{ft(BUILDINGS[kind].name)}</strong>
          <span className="block text-xs">{ft(BUILD_EFFECTS[kind][0])}</span>
          <span className="mt-1 block text-sm font-bold">{farmLevel<BUILDINGS[kind].level
            ?`${ft('Unlock at level')} ${BUILDINGS[kind].level}`: `${ft(`${BUILDINGS[kind].cost} coins`)} · →`}</span>
          {kind===suggested && farmLevel>=BUILDINGS[kind].level && <span className="text-xs font-bold text-[#36543a]">{ft('Suggested')}</span>}
        </button>
        <button type="button" disabled={disabled || farmLevel<BUILDINGS[kind].level}
          className="mt-2 min-h-10 rounded-lg bg-[#e0e8c8] px-2 text-sm font-bold disabled:opacity-45"
          onClick={()=>{setDraft({kind,paint:'original',modules:[],rotation:0});setName('');}}>
          {ft('Customize')}
        </button>
      </article>)}
    </div>
    {!kinds.length && <p className="text-sm">{ft('Farm buildings unlock at level 2.')}</p>}
  </section>;
  const specs=BUILD_MODULES[draft.kind];
  const total=BUILDINGS[draft.kind].cost+draft.modules.reduce((sum,id)=>sum+specs[id].cost,0);
  return <section className="grid gap-3" aria-label={ft('Design building')}>
    <button type="button" className={control+' justify-self-start'} onClick={()=>setDraft(null)}>← {ft('Buildings')}</button>
    <div className="flex items-center gap-3">
      <svg viewBox="-50 -56 100 86" className="h-24 w-28 shrink-0 rounded-xl bg-[#dce8bc]" role="img" aria-label={ft('Building preview')}>
        <BuildingArt kind={draft.kind} paint={draft.paint} modules={draft.modules}/>
      </svg>
      <div><h3 className="text-xl font-black">{ft(BUILDINGS[draft.kind].name)}</h3>
        <p className="text-sm">{ft(BUILD_EFFECTS[draft.kind][0])}</p></div>
    </div>
    <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Add parts')} · {draft.modules.length}/2</summary>
      <div className="mt-3 grid gap-3">
        <BuildingPartPicker kind={draft.kind} parts={draft.modules} disabled={disabled}
          onToggle={id=>setDraft(d=>d?{...d,modules:d.modules.includes(id)?d.modules.filter(m=>m!==id):[...d.modules,id]}:d)}/>
        <button type="button" className={control} disabled={disabled} onClick={()=>{
          let remaining=coins-BUILDINGS[draft.kind].cost;
          const modules:string[]=[];
          for(const [id,spec] of Object.entries(specs)) if(spec.cost<=remaining && modules.length<2) {
            modules.push(id);remaining-=spec.cost;
          }
          setDraft({...draft,modules});
        }}>{ft('Fit affordable parts')}</button>
      </div>
    </details>
    <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Finish and name')}</summary>
      <div className="mt-3 grid gap-3">
        <BuildingOptions kind={draft.kind} paint={draft.paint} parts={draft.modules} coins={coins}
          showParts={false} disabled={disabled} onPaint={paint=>setDraft({...draft,paint})} onToggle={()=>{}}/>
        <label className="grid gap-1 text-sm font-bold">{ft('Building name')}
          <input className="min-h-11 rounded-lg bg-white px-3" maxLength={32} value={name}
            placeholder={ft(BUILDINGS[draft.kind].name)} onChange={e=>setName(e.target.value)}/>
        </label>
      </div>
    </details>
    <div className="sticky bottom-0 grid gap-1 rounded-xl bg-[#f5f0dc] p-2 shadow-md">
      {coins<total && <p role="status" className="text-sm">{ft('Not enough coins')} · {total-coins} {ft('coins')}</p>}
      <button type="button" className={primary} disabled={disabled || coins<total}
        onClick={()=>onPlace(draft,name)}>{ft('Place building')} · {ft(`${total} coins`)} →</button>
    </div>
  </section>;
}
