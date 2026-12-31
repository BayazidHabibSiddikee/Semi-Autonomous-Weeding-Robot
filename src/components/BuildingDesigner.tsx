import { useEffect, useRef, useState } from 'react';
import { BUILDINGS, BUILD_EFFECTS, buildingImpact, type FarmCareer, type BuildingKind } from '../game/sharedFarm';
import { BUILD_MODULES, buildPartLimit, type BuildPlan } from '../game/buildingCatalog';
import { useFarmText } from '../i18n/farmText';
import BuildingArt from './BuildingArt';
import BuildingPresets from './BuildingPresets';
import BuildingOptions from './BuildingOptions';
import BuildingPartPicker from './BuildingPartPicker';
import BuildingMounts from './BuildingMounts';

type Draft = {kind:BuildingKind;paint:string;modules:string[];rotation:number};
const control='min-h-11 rounded-xl bg-[#e0e8c8] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary=control+' !bg-[#edc45e]';

// Preview the base price before offering optional fittings.
function starterDraft(kind:BuildingKind):Draft {
  return {kind,paint:'original',modules:[],rotation:0};
}

/** Choose a purpose, then assemble a building before choosing its yard position. */
export default function BuildingDesigner({kinds,coins,farmLevel,suggested,suggestionReason,initialKind,initialPlan,career,disabled,onBack,onPlace,onChooseKind,onSavePlan,plans=[]}: {
  kinds:BuildingKind[];coins:number;farmLevel:number;suggested?:BuildingKind;suggestionReason?:string;disabled:boolean;
  initialKind?:BuildingKind;initialPlan?:BuildPlan;career?:FarmCareer;onBack?:()=>void;
  onPlace:(draft:Draft,name:string)=>void;
  onChooseKind?:(kind:BuildingKind)=>void;
  onSavePlan?:(plan:BuildPlan,replace?:number)=>boolean; plans?:BuildPlan[];
}) {
  const ft=useFarmText();
  const [draft,setDraft]=useState<Draft|null>(()=>initialPlan?{kind:initialPlan.kind,paint:initialPlan.paint,
    modules:[...initialPlan.modules],rotation:initialPlan.rotation}:initialKind?starterDraft(initialKind):null);
  const [name,setName]=useState(initialPlan?.name??'');
  const [showAll,setShowAll]=useState(false);
  const [planResult,setPlanResult]=useState<'saved'|'failed'|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const returnKind=useRef<BuildingKind|null>(null);
  const cards=useRef<Partial<Record<BuildingKind,HTMLButtonElement>>>({});
  useEffect(()=>{
    if(draft) heading.current?.focus();
    else if(returnKind.current) {
      cards.current[returnKind.current]?.focus();
      returnKind.current=null;
    }
  },[draft?.kind]);
  useEffect(()=>{setPlanResult(null);},[draft,name]);
  function buildingCard(kind:BuildingKind,featured=false) {
    const hero=featured && !!onChooseKind;
    return <article key={kind}
        className={'flex min-w-0 flex-col rounded-2xl border-2 p-2 '+(hero?'col-span-2 border-[#829d62] bg-[#dce8bc]':featured?'border-[#829d62] bg-[#e0e8c8]':'border-[#b9c99c] bg-[#fff8e2]')}>
        <button type="button" ref={el=>{if(el) cards.current[kind]=el;else delete cards.current[kind];}}
          disabled={disabled || farmLevel<BUILDINGS[kind].level || (!onChooseKind && coins<BUILDINGS[kind].cost)}
          className={'flex flex-1 justify-start rounded-xl text-left '+(hero?'items-center gap-3':'flex-col items-stretch')}
          onClick={()=>{if(onChooseKind) onChooseKind(kind); else {setDraft(starterDraft(kind));setName('');}}}>
          <svg viewBox="-36 -48 72 74" className={hero?'h-24 w-24 shrink-0 rounded-xl bg-[#c9dca9]':'mx-auto h-24 w-full rounded-xl bg-[#dce8bc]'} aria-hidden="true">
            <BuildingArt kind={kind}/>
          </svg>
          <span className="min-w-0 flex-1"><strong className="mt-1 block">{ft(BUILDINGS[kind].name)}</strong>
          <span className="block text-xs">{ft(BUILD_EFFECTS[kind][0])}</span>
          <span className="mt-1 block text-sm font-bold">{farmLevel<BUILDINGS[kind].level
            ?`${ft('Unlock at level')} ${BUILDINGS[kind].level}`: `${ft(`${BUILDINGS[kind].cost} coins`)}`}</span>
          <span className="mt-1 text-sm font-bold text-[#36543a]">{featured && <>{ft('Suggested')} · </>}{ft(onChooseKind?'Preview':'Design')} →</span>
          {coins<BUILDINGS[kind].cost && farmLevel>=BUILDINGS[kind].level && <span className="block text-xs">
            {ft(`${BUILDINGS[kind].cost-coins} more coins needed`)}</span>}</span>
        </button>
        {featured && suggestionReason && <p className="mt-1 text-xs font-semibold text-[#36543a]">{ft(suggestionReason)}</p>}
      </article>;
  }
  const unlocked=kinds.filter(k=>farmLevel>=BUILDINGS[k].level);
  const featured=suggested && unlocked.includes(suggested)?suggested:onChooseKind?unlocked[0]:undefined;
  if(!draft) return <section className="grid gap-2" aria-label={ft('New building')}>
    <h3 className="text-lg font-black">{ft('Choose a building')}</h3>
    {onChooseKind && <p className="text-sm text-[#536444]">{ft('Choose a building to preview it in your yard. Add fittings before you build.')}</p>}
    <div className="grid grid-cols-2 gap-2">
      {onChooseKind && featured && buildingCard(featured,true)}
      {(!onChooseKind || showAll) && (onChooseKind?unlocked.filter(k=>k!==featured):kinds)
        .map(k=>buildingCard(k,k===featured))}
    </div>
    {onChooseKind && unlocked.length>1 && <button type="button" className={control}
      aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>
      {ft(showAll?'Show suggested building':'All buildings')} {showAll?'▴':'▾'}
    </button>}
    {onChooseKind && kinds.some(k=>farmLevel<BUILDINGS[k].level) && <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Unlock later')}</summary>
      <div className="mt-2 grid gap-1">{kinds.filter(k=>farmLevel<BUILDINGS[k].level).map(k=><p key={k} className="text-sm">
        {ft(BUILDINGS[k].name)} · Lv {BUILDINGS[k].level}
      </p>)}</div>
    </details>}
    {!kinds.length && <p className="text-sm">{ft('Farm buildings unlock at level 2.')}</p>}
  </section>;
  const specs=BUILD_MODULES[draft.kind];
  const total=BUILDINGS[draft.kind].cost+draft.modules.reduce((sum,id)=>sum+specs[id].cost,0);
  return <section className="grid gap-3" aria-label={ft('Design building')}>
    <button type="button" className={control+' justify-self-start'} onClick={()=>{
      if(onBack) onBack(); else {returnKind.current=draft.kind;setDraft(null);}
    }}>← {ft(onBack?'Back':'Buildings')}</button>
    <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl bg-[#f5f0dc] py-1">
      <svg viewBox="-70 -65 140 105" className="h-28 w-36 shrink-0 rounded-xl bg-[#dce8bc]" role="img" aria-label={ft('Building preview')}>
        <path d="M-58 13 L0 -13 58 13 0 38Z" fill="#b6cb91" stroke="#91ad70" strokeWidth="1.5"/>
        <path d="M-39 5 L19 31 M-19 -4 L39 22 M-39 22 L19 -4 M-19 31 L39 5" stroke="#9cb67c" strokeWidth="1"/>
        <BuildingArt kind={draft.kind} paint={draft.paint} modules={draft.modules}/>
      </svg>
      <div><h3 ref={heading} tabIndex={-1} className="text-xl font-black">{ft(BUILDINGS[draft.kind].name)}</h3>
        <p className="text-sm">{ft(BUILD_EFFECTS[draft.kind][0])}</p></div>
    </div>
    <label className="grid gap-1 text-sm font-bold">{ft('Building name')}
      <input className="min-h-11 rounded-lg border border-[#a9bb8f] bg-white px-3" maxLength={32} value={name}
        placeholder={ft(BUILDINGS[draft.kind].name)} onChange={e=>setName(e.target.value)}/>
    </label>
    <section className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
      <p className="text-xs text-[#536444]">{ft('Pick a design or choose individual parts below.')}</p>
      <div className="grid gap-3">
        <BuildingPresets kind={draft.kind} parts={draft.modules} coins={coins} disabled={disabled} compact
          onSelect={modules=>setDraft({...draft,modules})}/>
        <details><summary className="cursor-pointer text-sm font-bold">{ft('Choose individual parts')} · {draft.modules.length}/{buildPartLimit(draft.kind)}</summary>
        <div className="mt-2"><BuildingPartPicker kind={draft.kind} parts={draft.modules} disabled={disabled}
          onToggle={id=>setDraft(d=>d?{...d,modules:d.modules.includes(id)?d.modules.filter(m=>m!==id):[...d.modules,id]}:d)}/>
        </div></details>
        {draft.modules.length>1 && <details><summary className="cursor-pointer text-sm font-bold">{ft('Arrange fittings')}</summary>
          <div className="mt-2"><BuildingMounts kind={draft.kind} parts={draft.modules} disabled={disabled}
            onChange={modules=>setDraft(d=>d?{...d,modules}:d)}/></div>
        </details>}
      </div>
    </section>
    {career && <div role="status" className="rounded-xl bg-[#dce8bc] p-3 text-sm">
      <strong>{ft('Farm impact')}</strong>
      <p>{buildingImpact(career,draft.kind,draft.modules).join(' · ') || ft('No additional fitting bonuses')}</p>
    </div>}
    <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Building finish')}</summary>
      <div className="mt-3 grid gap-3">
        <BuildingOptions kind={draft.kind} paint={draft.paint} parts={draft.modules} coins={coins}
          showParts={false} showPreview={false} disabled={disabled} onPaint={paint=>setDraft({...draft,paint})} onToggle={()=>{}}/>
      </div>
    </details>
    {onSavePlan && <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Save reusable design')}</summary>
      <div className="mt-2 grid gap-2">
        <p className="text-sm">{ft('Save this name, finish and parts to build it again later.')}</p>
        <button type="button" className={control} disabled={disabled || !name.trim()}
          onClick={()=>{
            const index=plans.findIndex(p=>p.name.toLowerCase()===name.trim().toLowerCase());
            setPlanResult(onSavePlan({...draft,name:name.trim()},index<0?undefined:index)?'saved':'failed');
          }}>{plans.some(p=>p.name.toLowerCase()===name.trim().toLowerCase())?ft('Update saved design'):ft('Save design')}</button>
        {planResult && <p role="status" className="text-sm font-bold">{planResult==='saved'?ft('Design saved.'):
          ft((plans.length>=8 && !plans.some(p=>p.name.toLowerCase()===name.trim().toLowerCase()))?'Design library is full. Remove a saved design first.':'Could not save the design. Try again.')}</p>}
        {!name.trim() && <p className="text-xs">{ft('Enter a building name first.')}</p>}
      </div>
    </details>}
    <div className="sticky bottom-0 grid gap-1 rounded-xl bg-[#f5f0dc] p-2 shadow-md">
      {coins<total && <p role="status" className="text-sm">{ft('Not enough coins')} · {total-coins} {ft('coins')}</p>}
      <button type="button" className={primary} disabled={disabled || coins<total}
        onClick={()=>onPlace(draft,name)}>{ft('Place building')} · {ft(`${total} coins`)} →</button>
    </div>
  </section>;
}
