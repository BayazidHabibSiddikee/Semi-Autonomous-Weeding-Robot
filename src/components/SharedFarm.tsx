import { useEffect, useRef, useState } from 'react';
import { requestOneHintReward } from '../services/rewardedHintAdService';
import RoverAssembler from './RoverAssembler';
import RoverProgrammer from './RoverProgrammer';
import YardPicker from './YardPicker';
import BuildingArt from './BuildingArt';
import BlendWorkshop from './BlendWorkshop';
import { yardCenter, yardMapPosition } from '../game/farmYard';
import { isRoverPart, layoutIssue, starterLayout } from '../game/roverLayout';
import { applyFarmAction, BUILDINGS, buildingLevel, CROPS, level, LEVELS, PLOT_COSTS, PLOT_LEVELS, REGIONS,
  readShared, resolveShared, sale, upkeep, weather, writeShared, finishProjects, delivery, deliveryOffer, deliveryReady, holdingDelivery, workPlan, roverCanWork,
  type BuildingKind, type FarmAction, type FarmCareer, type FarmWork } from '../game/sharedFarm';

const button = 'min-h-11 rounded-xl bg-[#e5e9d6] px-4 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary = button + ' !bg-[#edc45e]';
const panel = 'rounded-2xl border border-[#c3d0ab] bg-[#f5f0dc] p-4 text-[#203829]';
const modules: Record<BuildingKind, Record<string,number>> = {
  irrigation:{solar:25,tank:35}, harvest:{conveyor:30,sorter:40},
  silo:{dryer:35,solar:25}, workshop:{solar:25},
};
const nice = (s: string) => s[0].toUpperCase()+s.slice(1);
function Interactive({x,y,label,onClick,children}: {x:number;y:number;label:string;onClick:()=>void;children:React.ReactNode}) {
  return <g transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={label}
    onClick={onClick} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick();}}}
    style={{cursor:'pointer'}}>{children}</g>;
}
function Plot({state,selected,crop}: {state:string;selected:boolean;crop:number}) {
  const locked=state==='locked';
  return <>
    <path d="M-47 0 L0 23 L47 0 L0 -23Z" fill={locked?'#81a765':'#8c603d'}
      stroke={selected?'#ffdf75':locked?'#72945a':'#b28b59'} strokeWidth={selected?5:3}/>
    {!locked && [0,1,2].map(row=><g key={row}>
      <path d={`M${-32+row*11} ${-5+row*5} l32 -16`} stroke="#68482e" strokeWidth="3" strokeLinecap="round"/>
      {['planted','watered','ripe'].includes(state) && [0,1,2].map(n=><g key={n} transform={`translate(${-29+row*11+n*12} ${-7+row*5-n*6})`}>
        <path d="M0 0 v-12 M0 -5 q-10 -9 -12 -5 q3 7 12 5 M0 -7 q7 -9 11 -6 q-2 7 -11 6" fill="#58883a" stroke="#416c31" strokeWidth="1.5"/>
        {state==='ripe' && <circle cy="-9" r="3.5" fill={['#d94b31','#89ad43','#dfac39'][crop]}/>}
      </g>)}
    </g>)}
    {locked && <path d="M-9 -2 v-6 q9 -13 18 0 v6" fill="none" stroke="#527648" strokeWidth="3"/>}
    {state==='planted' && <path d="M34 -19 q-9 10 -9 15 a9 9 0 0 0 18 0 q0 -5 -9 -15Z" fill="#61adcf" stroke="#376c83" strokeWidth="2"/>}
    {state==='ripe' && <g><circle cx="35" cy="-12" r="10" fill="#ffdf75" stroke="#805d2f" strokeWidth="2"/>
      <path d="M35 -18 v12 M29 -12 h12" stroke="#805d2f" strokeWidth="2.5"/></g>}
  </>;
}
function FarmMap({career,selected,onPlot,onBuilding}: {career:FarmCareer;selected:number;onPlot:(i:number)=>void;onBuilding:(i:number)=>void}) {
  return <svg viewBox="0 0 620 350" className="block w-full rounded-2xl" aria-label="Farm map">
    <rect width="620" height="350" rx="18" fill="#a9c58a"/>
    <path d="M0 282 Q150 244 290 290 T620 278 V318 Q460 345 290 321 T0 320Z" fill="#c1a377"/>
    {(()=>{const back=Number(career.yard_expansions??0)>0?-10.85:-7.8;
      const corners=[[-5.6,back],[5.6,back],[5.6,-4.7],[-5.6,-4.7]] as [number,number][];
      return <polygon points={corners.map(p=>yardMapPosition(p).join(',')).join(' ')} fill="#b3a579" stroke="#8e855b" strokeWidth="2"/>;})()}
    {[25,75,545,594].map((x,i)=><g key={x} transform={`translate(${x} ${50+(i%2)*35})`}>
      <ellipse cy="7" rx="22" ry="7" fill="#78965b"/><path d="M-3 5 l1 -24 h5 l3 24Z" fill="#775339"/>
      <circle cx="-9" cy="-23" r="15" fill="#507b42"/><circle cx="8" cy="-25" r="16" fill="#638c49"/>
      <circle cy="-36" r="15" fill="#78a14e"/>
    </g>)}
    <g transform="translate(130 81)">
      <path d="M-39 -17 L0 2 V30 L-39 10Z" fill="#9d4933"/><path d="M0 2 L40 -19 V10 L0 30Z" fill="#c46c42"/>
      <path d="M-44 -18 L-23 -43 L17 -61 L44 -20 L0 4Z" fill="#714431"/>
      <path d="M9 5 l18 -9 v18 l-18 9Z" fill="#603e2c"/>
    </g>
    {[...career.buildings].sort((a,b)=>yardCenter(a)[1]-yardCenter(b)[1]).map(b=><Interactive key={b.slot} x={yardMapPosition(yardCenter(b))[0]} y={yardMapPosition(yardCenter(b))[1]}
      label={BUILDINGS[b.kind]?.name ?? 'Building'} onClick={()=>onBuilding(b.slot)}>
      <BuildingArt kind={b.kind} paint={b.paint}/>
      {(b.days_left??0)>0 && <text y="-45" fontSize="10" textAnchor="middle" fill="#203829">Building</text>}
    </Interactive>)}
    {career.plots.map((state,i)=>{
      const row=Math.floor(i/4), col=i%4;
      return <Interactive key={i} x={117+col*111+(row%2)*15} y={163+row*48}
        label={`Plot ${i+1}: ${state}`} onClick={()=>onPlot(i)}>
        <Plot state={state} selected={selected===i} crop={career.plot_crops[i]}/>
        <text y="5" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#fff7d9" stroke="#445536" strokeWidth="3" paintOrder="stroke">{i+1}</text>
      </Interactive>;
    })}
  </svg>;
}
function recommended(c:FarmCareer, selected:number): number {
  if (c.crates && !holdingDelivery(c)) return selected;
  for (const s of ['ripe','planted','watered','empty']) {
    const i=c.plots.indexOf(s); if(i>=0) return i;
  }
  return selected;
}
export default function SharedFarm({onPlay3D,onLearn,onLegacy}: {onPlay3D:()=>void;onLearn:()=>void;onLegacy:()=>void}) {
  const [save,setSave]=useState(readShared);
  const [selected,setSelected]=useState(()=>recommended(save.data,0));
  const [sheet,setSheet]=useState<'build'|'move'|'rover'|'program'|'blends'|'office'|'menu'|null>(null);
  const [kind,setKind]=useState<BuildingKind>('irrigation');
  const [paint,setPaint]=useState('original');
  const [parts,setParts]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const [hint,setHint]=useState('');
  const [adBusy,setAdBusy]=useState(false);
  const [tick,setTick]=useState(0);
  const [buildingSlot,setBuildingSlot]=useState<number|null>(null);
  const [legacyAvailable]=useState(()=>{try{return !!localStorage.getItem('agrifarma_career_state_v1');}catch{return false;}});
  const dialog=useRef<HTMLDialogElement>(null);
  const c=save.data;
  // Time based construction is displayed without loading the 3D engine.
  const view=structuredClone(c); finishProjects(view);
  useEffect(()=>{
    const refresh=()=>setSave(readShared());
    window.addEventListener('storage',refresh);
    const timer=window.setInterval(()=>setTick(n=>n+1),15000);
    return ()=>{window.removeEventListener('storage',refresh);window.clearInterval(timer);};
  },[]);
  useEffect(()=>{
    if(sheet && !dialog.current?.open) dialog.current?.showModal();
    if(!sheet && dialog.current?.open) dialog.current?.close();
  },[sheet]);
  function act(action:FarmAction): boolean {
    const result=applyFarmAction(c,action);
    setNotice(result.message);
    if(!result.changed) return false;
    if(!writeShared(save,result.data)) {setSave(readShared());setNotice('The save changed in another tab. Review it before continuing.');return false;}
    setSave(readShared());
    if(action.type!=='crop') setSelected(recommended(result.data,selected));
    return true;
  }
  function openRover() {setSheet('rover');}
  function resolve(useLight:boolean) {
    try {resolveShared(useLight);setSave(readShared());setNotice('Save choice applied.');}
    catch {setNotice('Browser storage is unavailable.');}
  }
  const state=c.plots[selected] ?? 'empty';
  const nextLocked=c.plots.indexOf('locked');
  const q=sale(c);
  const order=delivery(c);
  const seedCost = [4,6,5][c.selected_crop] * ([1,2,4,8,16,32,64,96,128,160,192,224][selected] ?? 1);
  const readyLevel=level(c)<7 && c.sales>=LEVELS[level(c)];
  let action:FarmAction={type:'day'};
  let actionText='Advance day';
  if(readyLevel) {action={type:'level'};actionText=`Level up · ${level(c)+1}`;}
  else if(deliveryReady(c)) {action={type:'deliver'};actionText='Deliver crop order';}
  else if(c.crates>0 && !holdingDelivery(c)) {action={type:'sell'};actionText=`Sell ${c.crates} crates · +${q.net} coins`;}
  else if(state==='empty') {action={type:'plant',index:selected};actionText=`Plant ${CROPS[c.selected_crop]} · ${seedCost} coins`;}
  else if(state==='planted') {action={type:'water',index:selected};actionText='Water plot';}
  else if(state==='ripe') {action={type:'harvest',index:selected};actionText='Harvest crop';}
  else if(state==='locked' && selected===nextLocked) {action={type:'expand',index:selected};actionText=`Expand · ${PLOT_COSTS[selected]} coins`;}
  else if(state==='locked') {action={type:'day'};actionText='Advance day';}
  const stranded=c.coins<5 && c.crates===0 && !c.plots.some(p=>['planted','watered','ripe'].includes(p));
  const tasks=(['harvest','water','plant'] as FarmWork[]).map(work=>({work,...workPlan(c,work)})).filter(t=>t.indices.length>=2);
  const marketAction=['level','sell','deliver'].includes(action.type);
  function tapPlot(i:number) {
    setHint(''); setNotice(''); setSelected(i);
    if(c.plots[i]==='planted') {act({type:'water',index:i});return;}
    if(c.plots[i]==='ripe') {act({type:'harvest',index:i});return;}
    if(i===selected && c.plots[i]==='empty' && !save.conflict && save.available) act({type:'plant',index:i});
  }
  const disabled = !save.available || save.conflict || (!stranded && (
    (action.type==='plant' && c.coins<seedCost) ||
    (action.type==='expand' && (c.coins<PLOT_COSTS[selected] || level(c)<PLOT_LEVELS[selected] || c.sales<1))));
  const hintKey = c.crates && !holdingDelivery(c) ? 'sell' : `plot_${selected}_${state}`;
  async function getHint() {
    const hints=Array.isArray(c.hints)?c.hints as string[]:[];
    const text=c.crates && !holdingDelivery(c)?'Sell stored crates using the main action.':state==='locked'?'Expand plots in order after selling crops and reaching the required level.':
      state==='empty'?'Plant seeds, water the plot, then advance the day.':state==='planted'?'Water the plot, then advance the day.':
      state==='watered'?'Advance the day to grow the crop. Upkeep is charged.':'Harvest the ripe crop, then sell your crates.';
    if(hints.includes(hintKey)){setHint(text);return;}
    setAdBusy(true);setNotice('');
    try {
      await requestOneHintReward();
      const updated={...c,hints:[...hints,hintKey]};
      if(writeShared(save,updated)){setSave(readShared());setHint(text);}
      else setNotice('Save changed. Reopen the hint to try again.');
    } catch {setNotice('Rewarded ad unavailable. You can keep farming without it.');}
    finally {setAdBusy(false);}
  }
  const selectedBuilding=view.buildings.find(b=>b.slot===buildingSlot);
  let otherSave: Partial<FarmCareer> = {};
  if(save.conflict && save.snapshot) {try {otherSave=JSON.parse(save.snapshot) as Partial<FarmCareer>;} catch { /* Keep the comparison unavailable. */ }}
  const activeDesign=c.designs.find(d=>d.id===c.active_design_id);
  const editable=activeDesign && activeDesign.assembly.length>0 && !activeDesign.verified &&
    !c.fleet_ids.includes(activeDesign.id) && !c.fleet_snapshots[String(activeDesign.id)] && !layoutIssue(activeDesign.assembly)
    ? activeDesign : undefined;
  return <main className="min-h-0 flex-1 overflow-auto bg-[#e8edd7] p-2 sm:p-4">
    <div className="mx-auto max-w-4xl space-y-3">
      <header className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#243c30] p-3 text-[#fff1c6]">
        <h1 className="mr-auto text-xl font-black">AgriFarma</h1>
        <span className="font-bold">Level {level(c)} · Day {c.day}</span>
        <span className="rounded-lg bg-[#edc45e] px-3 py-1 font-black text-[#203829]">{c.coins} coins</span>
        <button className={button} onClick={()=>setSheet('menu')}>Menu</button>
      </header>
      {save.conflict && <section role="alert" className={panel}>
        <p className="font-bold">Two farm saves changed independently. Choose which to keep.</p>
        <p className="text-sm">Lightweight: day {c.day}, {c.coins} coins · 3D: {otherSave.day ? `day ${otherSave.day}, ${otherSave.coins} coins` : 'unavailable'}</p>
        <p className="text-sm">The other save will be replaced.</p>
        <div className="mt-2 flex flex-wrap gap-2"><button className={primary} onClick={()=>resolve(true)}>Keep lightweight save</button>
          <button className={button} onClick={()=>resolve(false)}>Keep 3D save</button></div>
      </section>}
      {!save.available && <p role="alert" className={panel}>Browser storage is unavailable. Enable it to save and play.</p>}
      {legacyAvailable && !save.snapshot && !save.pending && <section className={panel}>
        <p>Your previous lightweight village is available in its original save.</p>
        <button className={button} onClick={onLegacy}>Open previous village</button>
      </section>}
      <FarmMap career={view} selected={selected} onPlot={i=>{if(!save.conflict && save.available) tapPlot(i);}} onBuilding={slot=>{setBuildingSlot(slot);setSheet('build');}}/>
      <section className={panel}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-xl font-black">{marketAction?'Farm market':`Plot ${selected+1} · ${nice(state)}`}</h2>
          <button className={button} onClick={()=>setSheet('build')}>Build</button>
          <button className={button} disabled={adBusy || save.conflict || !save.available} onClick={()=>void getHint()}>{adBusy?'Opening ad…':'Hint · ad'}</button>
        </div>
        {!marketAction && state==='empty' && <label className="mt-2 flex items-center gap-2">Seeds
          <select className={button} value={c.selected_crop} onChange={e=>act({type:'crop',crop:Number(e.target.value)})}>
            {CROPS.map((name,i)=><option key={name} value={i} disabled={level(c)<i+1}>{name}{level(c)<i+1?' · locked':''}</option>)}
          </select></label>}
        <p className="my-2 text-sm" role="status">{notice || (state==='locked' ? `Level ${PLOT_LEVELS[selected]} · ${PLOT_COSTS[selected]} coins. Open plots in order.` :
          state==='watered'?'Advance the day to grow your crop.':state==='planted'?'Tap a planted plot to water it.':'Tap a planted or ripe plot to work it. Select an empty plot, then tap again to plant.')}</p>
        {order && <p className="mb-2 text-sm font-semibold">Order: {c.crop_stock[String(order.crop)]??0}/{order.units} {CROPS[order.crop]} · due day {order.due}</p>}
        <button className={primary+' w-full'} disabled={disabled} onClick={()=>act(stranded?{type:'recover'}:action)}>{stranded?'Claim starter supplies · +12 coins':actionText}</button>
        {tasks.length>0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Farm tasks">
          {tasks.map(t=><button key={t.work} className={button} disabled={!save.available || save.conflict}
            onClick={()=>{setHint('');act({type:'work',work:t.work});}}>
            {{harvest:'Harvest',water:'Water',plant:'Plant'}[t.work]} {t.indices.length} plots{t.cost?` · ${t.cost} coins`:''}
          </button>)}
        </div>}
        {c.fleet_ids.length>0 && <details className="mt-3 rounded-xl bg-[#e0e8c8] p-3">
          <summary className="cursor-pointer font-bold">Send a rover</summary>
          <div className="mt-2 flex flex-wrap gap-2">{c.fleet_ids.flatMap(id=>(['plant','water','harvest'] as FarmWork[])
            .filter(work=>roverCanWork(c,id,work) && workPlan(c,work).indices.length>0)
            .map(work=><button key={`${id}-${work}`} className={button} disabled={save.conflict || !save.available}
              onClick={()=>act({type:'roverWork',id,work})}>
              {c.designs.find(d=>d.id===id)?.name ?? 'Rover'} · {nice(work)}</button>))}</div>
          {!c.fleet_ids.some(id=>(['plant','water','harvest'] as FarmWork[]).some(w=>roverCanWork(c,id,w) && workPlan(c,w).indices.length>0)) &&
            <p className="mt-2 text-sm">No matching plots are ready.</p>}
        </details>}
        {hint && <p className="mt-2 rounded-lg bg-[#e0e8c8] p-3" role="status">{hint}</p>}
      </section>
      <dialog ref={dialog} onClose={()=>{setSheet(null);setBuildingSlot(null);}} className="m-auto max-h-[85vh] w-[min(94vw,540px)] overflow-auto rounded-2xl bg-[#f5f0dc] p-5 text-[#203829] backdrop:bg-black/50">
        <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto text-xl font-black">{sheet==='build'?'Farm buildings':sheet==='move'?'Move building':sheet==='rover'?'Design a rover':sheet==='program'?'Rover behavior':sheet==='blends'?'Produce workshop':sheet==='office'?'Farm office':'Farm menu'}</h2>
          <button className={button} onClick={()=>setSheet(null)}>Close</button></div>
        {sheet==='menu' && <div className="grid gap-2">
          <button className={primary} onClick={onPlay3D}>Open 3D farm</button>
          <button className={button} onClick={openRover}>Robot studio</button>
          <button className={button} onClick={()=>setSheet('program')}>Rover programs</button>
          <button className={button} onClick={()=>setSheet('blends')}>Produce workshop</button>
          <button className={button} onClick={()=>setSheet('office')}>Farm office</button>
          <button className={button} onClick={onLearn}>Learning library</button>
          <button className={button} onClick={onLegacy}>Previous lightweight village</button>
        </div>}
        {sheet==='office' && <div className="grid gap-3">
          <label>Region <select className={button} value={c.region} disabled={c.day!==1 || c.sales>0 || c.crates>0 || c.plots.filter(p=>p==='empty').length!==1 || c.designs.some(d=>d.assembly.length>0)} onChange={e=>act({type:'region',region:e.target.value})}>{REGIONS.map(r=><option key={r}>{r}</option>)}</select></label>
          <p>Day {c.day} · {['Clear','Rain','Hot and dry'][weather(c)]} · Upkeep {upkeep(c)} coins</p>
          <p>Debt {c.debt} · Sold {c.sales} crates</p>
          <p>Next level: {level(c)<7?`${c.sales}/${LEVELS[level(c)]} crates`:'Maximum level'}</p>
          <button className={button} disabled={save.conflict} onClick={()=>act({type:'day'})}>Advance day</button>
          {order ? <button className={button} disabled={save.conflict} onClick={()=>act({type:'cancel'})}>Cancel crop order</button> : level(c)>=2 && c.day>=Number(c.delivery_next_day??1) && <fieldset className="grid gap-2">
            <legend className="font-bold">Crop orders</legend>
            {CROPS.map((name,i)=>{const offer=deliveryOffer(c,i);return <button key={name} className={button} disabled={save.conflict || level(c)<i+1} onClick={()=>act({type:'offer',crop:i})}>
              {name} · {offer.units} crates · due day {offer.due}</button>;})}
          </fieldset>}
        </div>}
        {sheet==='blends' && (buildingLevel(view,'workshop')>0 ?
          <BlendWorkshop career={view} disabled={save.conflict || !save.available} onAction={act}/> :
          <div className="grid gap-3"><svg viewBox="-45 -52 90 82" className="mx-auto h-24 w-28" aria-hidden="true"><BuildingArt kind="workshop"/></svg>
            <p>Build a produce workshop to mix crops into products and sell batches.</p>
            <p className="text-sm">Level 3 · 90 coins</p>
            <button className={primary} disabled={level(c)<3} onClick={()=>{setKind('workshop');setParts([]);setBuildingSlot(null);setSheet('build');}}>
              {level(c)<3?'Unlock at level 3':'Build workshop'}</button></div>)}
        {sheet==='build' && <div className="grid gap-3">
          {selectedBuilding && <div className={panel}>
            <svg viewBox="-45 -52 90 82" className="mx-auto h-20 w-24" aria-hidden="true"><BuildingArt kind={selectedBuilding.kind} paint={selectedBuilding.paint}/></svg>
            <strong>{BUILDINGS[selectedBuilding.kind]?.name} · Level {selectedBuilding.level}</strong>
            <p>{(selectedBuilding.days_left??0)>0?`Construction · ${selectedBuilding.days_left} days`:'Ready'}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={button} disabled={save.conflict} onClick={()=>act({type:'upgrade',slot:selectedBuilding.slot})}>Upgrade</button>
              <button className={button} disabled={save.conflict} onClick={()=>setSheet('move')}>Move or rotate</button>
              {selectedBuilding.kind==='workshop' && selectedBuilding.level>0 && <button className={primary} onClick={()=>setSheet('blends')}>Make products</button>}
              <button className={button} onClick={()=>setBuildingSlot(null)}>Build another</button>
            </div>
          </div>}
          {!selectedBuilding && <>
          <div className="grid grid-cols-2 gap-2" aria-label="Choose a building">
            {(Object.entries(BUILDINGS) as [BuildingKind,typeof BUILDINGS[BuildingKind]][]).map(([id,b])=><button key={id}
              className={'rounded-xl border-2 p-2 text-left disabled:opacity-50 '+(kind===id?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]')}
              aria-pressed={kind===id} disabled={level(c)<b.level} onClick={()=>{setKind(id);setParts([]);}}>
              <svg viewBox="-45 -52 90 82" className="mx-auto h-16 w-20" aria-hidden="true"><BuildingArt kind={id} paint={paint}/></svg>
              <span className="block font-black">{b.name}</span><span className="text-sm">{level(c)<b.level?`Level ${b.level}`:`${b.cost} coins`}</span>
            </button>)}
          </div>
          <button className={button} onClick={openRover}>Design a rover →</button>
          <p>{BUILDINGS[kind].effect}</p>
          <label>Finish <select className={button} value={paint} onChange={e=>setPaint(e.target.value)}>{['original','leaf','ochre','clay','slate'].map(p=><option key={p} value={p}>{nice(p)}</option>)}</select></label>
          <fieldset><legend className="font-bold">Parts</legend>{Object.entries(modules[kind]).map(([m,cost])=><label key={m} className="mr-3 inline-flex items-center gap-1">
            <input type="checkbox" checked={parts.includes(m)} onChange={e=>setParts(e.target.checked?[...parts,m]:parts.filter(p=>p!==m))}/>{nice(m)} +{cost}</label>)}</fieldset>
          <p className="font-bold">Total · {BUILDINGS[kind].cost+parts.reduce((n,p)=>n+(modules[kind][p]??0),0)} coins</p>
          <YardPicker buildings={view.buildings} expanded={Number(c.yard_expansions??0)>0} paint={paint}
            disabled={save.conflict || !save.available || level(c)<BUILDINGS[kind].level}
            onConfirm={(position,rotation)=>{if(act({type:'build',kind,paint,modules:parts,position,rotation})){setSheet(null);setBuildingSlot(null);}}}/>
          <button className={button} onClick={()=>act({type:'yard'})} disabled={save.conflict}>Expand yard · {[110,180][Number(c.yard_expansions??0)]??'full'}</button>
          </>}
        </div>}
        {sheet==='move' && selectedBuilding && <YardPicker buildings={view.buildings} expanded={Number(c.yard_expansions??0)>0}
          moving={selectedBuilding} paint={selectedBuilding.paint} disabled={save.conflict || !save.available}
          onConfirm={(position,rotation)=>{if(act({type:'move',slot:selectedBuilding.slot,position,rotation})){setSheet(null);setBuildingSlot(null);}}}/>}
        {sheet==='rover' && <RoverAssembler
          initialName={editable?.name ?? 'My rover'}
          initialParts={editable ? editable.assembly.filter(isRoverPart) : starterLayout()}
          initialEditId={editable?.id} coins={c.coins} disabled={save.conflict || !save.available}
          onSave={(name,parts,editId)=>act({type:'layout',name,parts,editId})} onOpen3D={onPlay3D}
          onProgram={()=>{setNotice('');setSheet('program');}} />}
        {sheet==='program' && <RoverProgrammer career={c} disabled={save.conflict || !save.available}
          onSave={(id,blocks,controller)=>act({type:'program',id,blocks,controller})}
          onFleet={(type,id)=>act({type,id})} onOpen3D={onPlay3D}/>}
        {notice && <p className="mt-3 rounded-lg bg-[#e0e8c8] p-2" role="status">{notice}</p>}
      </dialog>
    </div>
  </main>;
}
