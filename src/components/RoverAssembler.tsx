import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import Preview, { PartArt } from './RoverPreview';
import { useFarmText } from '../i18n/farmText';
import { roverProfile } from '../game/roverProgram';
import { clearRoverDraft, readRoverDraft, roverBaseline, writeRoverDraft } from '../game/roverDraft';
import { CATEGORIES, CATEGORY_LABELS, ROVER_PARTS, layoutReady, partCost, placementIssue,
  guidedPlacement, removePart, moveRoverPart, starterLayout, setPrimaryTool, extraToolSocket, extraFrameSocket, type Category, type RoverPart } from '../game/roverLayout';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const active=btn+' !bg-[#edc45e]';
const colors: Record<Category,string> = {frame:'#a88453',drive:'#46554c',sensor:'#4b899c',tool:'#bd783b'};
function PartGlyph({category}:{category:Category}) {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {category==='frame'?<><path d="M3 10 12 5l9 5-9 5-9-5Z M3 10v4l9 5 9-5v-4"/><path d="m8 8 9 5"/></>:
      category==='drive'?<><ellipse cx="12" cy="12" rx="7" ry="9"/><ellipse cx="12" cy="12" rx="3" ry="5"/></>:
      category==='sensor'?<><rect x="3" y="7" width="18" height="12" rx="3"/><circle cx="12" cy="13" r="3"/><path d="M8 7 10 4h4l2 3"/></>:
      <><path d="M6 20v-7l7-8 5 3-4 5 M13 5l4-2 4 4-3 1 M14 13l5 3-2 4 M14 13l-3 5"/><circle cx="6" cy="20" r="2"/></>}
  </svg>;
}
const prompts:Record<Category,string> = {
  frame:'Choose the base of your rover.',
  drive:'Choose the wheels for both sides.',
  sensor:'Choose how your rover observes the field.',
  tool:'Choose the farm job your rover can do.',
};
const partNotes:Record<Category,readonly string[]> = {
  frame:['Light frame','More load capacity, heavier'],
  drive:['Light wheels','More grip and torque, heavier'],
  sensor:['Visual target scan','Range sensing for target scans'],
  tool:['Water planted crops','Collect ripe crops','Plant seeds'],
};
function requiredParts(parts:RoverPart[]):Record<Category,boolean> {
  return {frame:parts.some(p=>p.category==='frame'),
    drive:new Set(parts.filter(p=>p.category==='drive').map(p=>p.z)).size>=2,
    sensor:parts.some(p=>p.category==='sensor'),tool:parts.some(p=>p.category==='tool')};
}
function addRequired(parts:RoverPart[],category:Category,choice=0):RoverPart[]|null {
  const next=[...parts];
  const cells=Array.from({length:15},(_,i)=>({x:i%5,z:Math.floor(i/5)}))
    .sort((a,b)=>(Math.abs(a.x-2)+Math.abs(a.z-1))-(Math.abs(b.x-2)+Math.abs(b.z-1)));
  while(!requiredParts(next)[category]) {
    const wheelRows=new Set(next.filter(p=>p.category==='drive').map(p=>p.z));
    const cell=cells.find(c=>(category!=='drive' || !wheelRows.has(c.z)) &&
      !placementIssue(next,{category,choice,...c}));
    if(!cell || next.length>=45) return null;
    next.push({category,choice,...cell});
  }
  return next;
}
// Fill only missing essentials, preserving the player's design.
function completeRequired(parts:RoverPart[]):RoverPart[]|null {
  let next=parts;
  for(const category of CATEGORIES) {
    const filled=addRequired(next,category);
    if(!filled) return null;
    next=filled;
  }
  return next;
}
function RoverLoad({parts,onFix}:{parts:RoverPart[];onFix:(parts:RoverPart[])=>void}) {
  const ft=useFarmText(), profile=roverProfile(parts,'steady');
  const fixes=(['frame','drive'] as const).map(category=>({category,
    parts:parts.map(p=>p.category===category?{...p,choice:category==='frame'?1:0}:p)}))
    .filter(f=>partCost(f.parts)!==partCost(parts) && !roverProfile(f.parts,'steady').overloaded);
  return <div className={'rounded-xl p-3 text-sm '+(profile.overloaded?'bg-[#f4e4bb]':'bg-[#e0e8c8]')}>
    <p className="font-bold">{ft('Frame load')} · {profile.payload}/{profile.capacity} kg</p>
    <p>{profile.mass} kg · {profile.acceleration.toFixed(1)} m/s²</p>
    {profile.overloaded && <><p className="mt-1 font-bold" role="status">{ft('The frame cannot carry these parts.')}</p>
      <div className="mt-2 flex flex-wrap gap-2">{fixes.map(f=><button key={f.category} className={btn}
        onClick={()=>onFix(f.parts)}>{ft(f.category==='frame'?'Steel frame':'Small wheels')} · {partCost(f.parts)} {ft('coins')}</button>)}</div>
      {!fixes.length && <p>{ft('Remove some attachments or add a frame.')}</p>}</>}
  </div>;
}
function ExtraTools({parts,onChange}:{parts:RoverPart[];onChange:(parts:RoverPart[])=>void}) {
  const ft=useFarmText();
  const tools=parts.filter(p=>p.category==='tool');
  if(!tools.length) return null;
  const primary=tools[0].choice, socket=extraToolSocket(parts,0), frame=extraFrameSocket(parts);
  return <details className="rounded-xl bg-[#e0e8c8] p-3">
    <summary className="cursor-pointer font-bold">{ft('Additional farm tools')} · {tools.length-1}/2</summary>
    <div className="mt-2 grid gap-2">
      <p className="text-sm">{ft('Each extra tool needs a free frame socket. A rover can do more than one job.')}</p>
      {['Water crops','Harvest crops','Plant seeds'].map((job,choice)=>{
        if(choice===primary)return null;
        const installed=tools.some(t=>t.choice===choice), target=extraToolSocket(parts,choice);
        return <button key={job} type="button" className={btn} aria-pressed={installed}
          disabled={!installed && !target} onClick={()=>{
            if(installed) onChange(parts.filter(p=>!(p.category==='tool' && p.choice===choice)));
            else if(target) onChange([...parts,target]);
          }}>{ft(job)} · {installed?ft('Remove'):`+${ROVER_PARTS.tool[choice].cost} ${ft('coins')}`}</button>;
      })}
      {new Set(tools.map(t=>t.choice)).size<3 && !socket && <button type="button" className={btn} disabled={!frame}
        onClick={()=>{if(frame)onChange([...parts,frame]);}}>
        {ft('Add frame')} {frame && `· +${ROVER_PARTS.frame[frame.choice].cost} ${ft('coins')}`}
      </button>}
      {new Set(tools.map(t=>t.choice)).size<3 && !socket && !frame && <p className="text-sm">{ft('No free frame socket. Use Arrange parts to change the layout.')}</p>}
    </div>
  </details>;
}
const buildStyles=[
  {name:'Light',frame:0,drive:0,sensor:0,note:'Lower cost and mass'},
  {name:'Field grip',frame:1,drive:1,sensor:0,note:'More grip and frame capacity'},
  {name:'Range sensing',frame:1,drive:1,sensor:1,note:'Wide wheels and lidar'},
] as const;
function styleParts(parts:RoverPart[],style:typeof buildStyles[number]):RoverPart[] {
  return parts.map(p=>p.category==='frame'||p.category==='drive'||p.category==='sensor'
    ? {...p,choice:style[p.category]}:p);
}
export default function RoverAssembler({initialName,initialParts,initialEditId,suggestedJob,coins,disabled,onSave,onProgram}: {
  initialName:string; initialParts:RoverPart[]; initialEditId?:number; suggestedJob?:number; coins:number; disabled:boolean;
  onSave:(name:string,parts:RoverPart[],editId?:number)=>boolean; onProgram:()=>void;
}) {
  const ft=useFarmText();
  const baseline=initialEditId===undefined?'':roverBaseline(initialParts);
  const [savedDraft]=useState(()=>readRoverDraft(initialEditId,baseline));
  const [draftChoice,setDraftChoice]=useState<'pending'|'editing'>(savedDraft?'pending':'editing');
  const [draftStorage,setDraftStorage]=useState(true);
  const committed=useRef(false);
  const [path,setPath]=useState<'choose'|'review'|'parts'>(initialEditId===undefined?'choose':'parts');
  const [customizing,setCustomizing]=useState(false);
  const editorHeading=useRef<HTMLHeadingElement>(null);
  const lastCustomizing=useRef(false);
  useEffect(()=>{
    if(lastCustomizing.current!==customizing) {
      lastCustomizing.current=customizing;
      editorHeading.current?.focus();
      editorHeading.current?.scrollIntoView({block:'nearest'});
    }
  },[customizing]);
  const [name,setName]=useState(initialName);
  const [assembly,setAssembly]=useState<{parts:RoverPart[];history:RoverPart[][];future:RoverPart[][]}>(
    ()=>({parts:structuredClone(initialParts),history:[],future:[]}));
  const {parts,history,future}=assembly;
  // Every part edit, including guided choices and load fixes, shares one history.
  const setParts:Dispatch<SetStateAction<RoverPart[]>>=useCallback(update=>{
    setAssembly(old=>{
      const next=typeof update==='function'?update(old.parts):update;
      if(JSON.stringify(next)===JSON.stringify(old.parts)) return old;
      return {parts:next,history:[...old.history.slice(-31),old.parts],future:[]};
    });
  },[]);
  const undo=()=>{
    setAssembly(old=>old.history.length?{parts:old.history[old.history.length-1],
      history:old.history.slice(0,-1),future:[old.parts,...old.future]}:old);
    setPendingMove(null);setMessage('Part change undone.');
  };
  const redo=()=>{
    setAssembly(old=>old.future.length?{parts:old.future[0],history:[...old.history.slice(-31),old.parts],
      future:old.future.slice(1)}:old);
    setPendingMove(null);setMessage('Part change restored.');
  };
  const [editId,setEditId]=useState(initialEditId);
  const [guided,setGuided]=useState(initialEditId===undefined);
  const [quickCategory,setQuickCategory]=useState<'frame'|'drive'|'sensor'|null>(null);
  const [step,setStep]=useState(0);
  const [category,setCategory]=useState<Category>('frame');
  const [choices,setChoices]=useState<Record<Category,number>>({frame:0,drive:0,sensor:0,tool:0});
  const [removing,setRemoving]=useState(false);
  const [moving,setMoving]=useState(false);
  const [pendingMove,setPendingMove]=useState<number|null>(null);
  const [cell,setCell]=useState({x:2,z:1});
  const [message,setMessage]=useState('');
  const historyControls=<div className="flex flex-wrap gap-2" aria-label={ft('Part history')}>
    <button type="button" className={btn} disabled={!history.length} onClick={undo}>{ft('Undo part change')}</button>
    <button type="button" className={btn} disabled={!future.length} onClick={redo}>{ft('Redo')}</button>
  </div>;
  const [credit,setCredit]=useState(()=>initialEditId===undefined?0:partCost(initialParts));
  const cost=partCost(parts), ready=layoutReady(parts), overloaded=roverProfile(parts,'steady').overloaded;
  const initialLayout=roverBaseline(initialParts);
  useEffect(()=>{
    if(draftChoice!=='editing' || committed.current) return;
    if(name===initialName && roverBaseline(parts)===initialLayout && editId===initialEditId) {
      clearRoverDraft(initialEditId);return;
    }
    setDraftStorage(writeRoverDraft(initialEditId,{version:1,baseline,name,parts,forked:initialEditId!==undefined && editId===undefined}));
  },[draftChoice,name,parts,editId,initialEditId,initialName,initialLayout,baseline]);
  function resumeDraft() {
    if(!savedDraft) return;
    setName(savedDraft.name);setAssembly({parts:savedDraft.parts,history:[],future:[]});
    if(savedDraft.forked) {setEditId(undefined);setCredit(0);}
    if(layoutReady(savedDraft.parts)) {setPath('review');setStep(4);setGuided(true);}
    else {setPath('parts');setGuided(false);}
    setDraftChoice('editing');
  }
  const place=(x:number,z:number)=>{
    setCell({x,z});
    if(moving) {
      if(pendingMove===null) return;
      const result=moveRoverPart(parts,pendingMove,x,z);
      if(result.issue) {setMessage(result.issue);return;}
      setParts(result.parts);setPendingMove(null);setMessage('Part moved. Select another part or switch to Place.');return;
    }
    if(removing)return;
    const p:RoverPart={category,choice:choices[category],x,z};
    const issue=placementIssue(parts,p);
    if(issue){setMessage(issue);return;}
    setParts([...parts,p]);setMessage(`${ROVER_PARTS[category][p.choice].name} placed.`);
    // Guide new builders to the next required part while allowing free selection.
    if(category==='frame' && !parts.some(q=>q.category==='frame')) setCategory('drive');
    else if(category==='drive' && new Set([...parts,p].filter(q=>q.category==='drive').map(q=>q.z)).size>=2) setCategory('sensor');
    else if(category==='sensor') setCategory('tool');
  };
  const atCell=parts.map((p,i)=>({...p,index:i})).filter(p=>p.x===cell.x&&p.z===cell.z);
  const startOver=(starter:boolean,newDesign=false)=>{
    const next=starter?starterLayout():[];
    if(newDesign) setAssembly({parts:next,history:[],future:[]}); else setParts(next);
    if(newDesign){setEditId(undefined);setCredit(0);setName('My rover');}
    setCategory('frame');setRemoving(false);setMoving(false);setPendingMove(null);setCell({x:2,z:1});setMessage(starter?'Starter layout loaded.':'Start with the center frame.');
  };
  function saveAndProgram() {
    if(onSave(name,parts,editId)) {
      committed.current=true;clearRoverDraft(initialEditId);onProgram();
    }
  }
  if(draftChoice==='pending' && savedDraft) return <section className="grid gap-3 rounded-xl bg-[#e0e8c8] p-3">
    <h3 className="text-xl font-black">{ft('Unfinished rover')}</h3>
    <Preview parts={savedDraft.parts}/>
    <p className="font-bold">{savedDraft.name || ft('My rover')} · {partCost(savedDraft.parts)} {ft('coins')}</p>
    <button type="button" className={active} onClick={resumeDraft}>{ft('Resume draft')}</button>
    <button type="button" className={btn} onClick={()=>{clearRoverDraft(initialEditId);setDraftChoice('editing');}}>{ft('Start fresh')}</button>
  </section>;
  const draftWarning=!draftStorage && <p role="status" className="rounded-lg bg-[#f4e4bb] p-2 text-sm">{ft('Draft storage is unavailable on this device.')}</p>;
  if(path==='choose' && !customizing) {
    const tool=parts.find(p=>p.category==='tool')?.choice;
    const total=Math.max(0,cost-credit);
    const affordable=buildStyles.map(style=>styleParts(parts,style))
      .filter(p=>partCost(p)<=coins+credit && !roverProfile(p,'steady').overloaded)
      .sort((a,b)=>partCost(a)-partCost(b))[0];
    return <section className="grid gap-3" aria-label={ft('Build a rover')}>
      {draftWarning}
      <div>
        <h3 ref={editorHeading} tabIndex={-1} className="text-xl font-black">{ft('Build a rover')}</h3>
        <p className="text-sm">{ft('Choose its job, then build and program it.')}</p>
      </div>
      <Preview parts={parts}/>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-black">{ft('Rover job')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {['Water crops','Harvest crops','Plant seeds'].map((job,i)=>
            <button key={job} type="button" disabled={tool===undefined} aria-pressed={tool===i}
              className={'grid min-h-20 justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-sm font-bold '+
                (tool===i?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
              onClick={()=>setParts(old=>setPrimaryTool(old,i))}>
              <svg viewBox="-30 -30 60 52" className="h-10 w-12" aria-hidden="true">
                <PartArt part={{category:'tool',choice:i,x:2,z:1}}/>
              </svg>
              {ft(job)}
              {suggestedJob===i && <span className="text-xs font-semibold text-[#36543a]">{ft('Suggested for your farm')}</span>}
            </button>)}
        </div>
      </fieldset>
      <details className="rounded-xl bg-[#e0e8c8] p-3">
        <summary className="cursor-pointer font-bold">{ft('Rover name')}</summary>
        <label className="mt-2 grid gap-1 text-sm font-bold">{ft('Rover name')}
          <input className="min-h-11 rounded-lg border border-[#a9bb8f] bg-white px-3 text-base"
            maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
        </label>
      </details>
      <details className="rounded-xl bg-[#e0e8c8] p-2">
        <summary className="cursor-pointer font-bold">{ft('Your rover parts')}</summary>
        <div className="mt-2 grid grid-cols-2 gap-2">{CATEGORIES.map((k,index)=>{
          const installed=parts.filter(p=>p.category===k), spec=installed[0] && ROVER_PARTS[k][installed[0].choice];
          const complete=requiredParts(parts)[k];
          return <button key={k} type="button" className="flex min-h-16 min-w-0 items-center gap-2 rounded-xl border-2 border-[#b9c99c] bg-[#e0e8c8] p-2 text-left"
            onClick={()=>{setStep(index);setGuided(true);setPath('parts');setMessage('');}}>
            <svg viewBox="-30 -30 60 52" className="h-11 w-11 shrink-0 rounded-lg bg-[#cbdab4]" aria-hidden="true">
              <PartArt part={{category:k,choice:installed[0]?.choice??0,x:2,z:1}}/>
            </svg>
            <span className="min-w-0"><strong className="block text-sm">{ft(CATEGORY_LABELS[k])}</strong>
              <span className="block text-xs">{complete && spec?ft(spec.name):ft('Missing')} {k==='drive' && complete?`×${installed.length}`:''}</span>
              <span className="block text-xs font-bold text-[#36543a]">{ft('Change')} →</span></span>
          </button>;
        })}</div>
      </details>
      <button type="button" className={btn+' text-left'} onClick={()=>setCustomizing(true)}>
        {ft('Customize rover')} →
      </button>
      {!ready && <section className="grid gap-2 rounded-xl bg-[#f4e4bb] p-3">
        <p role="status">{ft('Add a frame, wheels on both sides, a sensor and a farm tool.')}</p>
        {completeRequired(parts) && <button className={btn} onClick={()=>{const next=completeRequired(parts);if(next) setParts(next);}}>
          {ft('Add missing essentials')}</button>}
        <button className={btn} onClick={()=>{setStep(0);setGuided(false);setPath('parts');}}>{ft('Arrange parts manually')}</button>
      </section>}
      {overloaded && <RoverLoad parts={parts} onFix={setParts}/>}
      {total>coins && <div className="grid gap-2 rounded-xl bg-[#f4e4bb] p-3">
        <p role="status" className="text-sm">{ft('Sell crops to earn more coins.')} · {total-coins} {ft('coins')}</p>
        {affordable && <button className={btn} onClick={()=>setParts(affordable)}>{ft('Use affordable design')} · {Math.max(0,partCost(affordable)-credit)} {ft('coins')}</button>}
      </div>}
      <div className="sticky bottom-0 grid gap-2 rounded-xl bg-[#f5f0dc] p-2 shadow-md">
        <p className="text-sm font-bold">{name || ft('My rover')} · {total} {ft('coins')}</p>
        {!name.trim() && <p role="status" className="text-sm">{ft('Enter a rover name first.')}</p>}
        <button type="button" className={active} disabled={disabled || !ready || overloaded || !name.trim() || total>coins}
          onClick={saveAndProgram}>{ft('Build & program')} · {total} {ft('coins')}</button>
      </div>
    </section>;
  }
  if(path==='choose') {
    const selected=parts.find(p=>p.category==='tool')?.choice??0;
    const profile=roverProfile(parts,'steady');
    const completion=!ready?completeRequired(parts):null;
    const affordableStyles=buildStyles.map(style=>({style,parts:styleParts(parts,style)}))
      .filter(option=>partCost(option.parts)<=coins+credit && !roverProfile(option.parts,'steady').overloaded)
      .sort((a,b)=>partCost(a.parts)-partCost(b.parts));
    return <div className="grid gap-3">
      {draftWarning}
      <h3 ref={editorHeading} tabIndex={-1} className="text-xl font-black">{ft('Customize rover')}</h3>
      <button type="button" className={btn+' justify-self-start'} onClick={()=>setCustomizing(false)}>← {ft('Simple build')}</button>
      <div className="sticky top-0 z-10 rounded-xl bg-[#f5f0dc] pb-1">
        <Preview parts={parts}/>
      </div>
      {overloaded && <RoverLoad parts={parts} onFix={setParts}/>}
      {!ready && <section className="grid gap-2 rounded-xl bg-[#f4e4bb] p-3" role="status">
        <strong>{ft('Finish these parts before programming')}</strong>
        <p className="text-sm">{ft('Add a frame, wheels on both sides, a sensor and a farm tool.')}</p>
        {completion && <button type="button" className={btn} onClick={()=>setParts(completion)}>
          {ft('Add missing essentials')} · +{partCost(completion)-cost} {ft('coins')}
        </button>}
        <button type="button" className={btn} onClick={()=>{setStep(0);setGuided(false);setPath('parts');}}>
          {ft('Arrange parts manually')}
        </button>
      </section>}
      <div><h3 className="text-xl font-black">{ft('Choose a rover job')}</h3>
        <p className="text-sm">{ft('Pick a tool for your rover. You can change any part before buying.')}</p></div>
      <div className="grid grid-cols-3 gap-2">{['Water crops','Harvest crops','Plant seeds'].map((job,i)=><button key={job}
        className={`grid min-h-20 content-start justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-sm font-bold ${selected===i?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]'}`}
        aria-pressed={selected===i && parts.some(p=>p.category==='tool')}
        disabled={!parts.some(p=>p.category==='tool')} onClick={()=>setParts(old=>setPrimaryTool(old,i))}>
        <svg viewBox="-30 -30 60 52" className="h-10 w-12 shrink-0 rounded-lg bg-[#cbdab4]" aria-hidden="true">
        <PartArt part={{category:'tool',choice:i,x:2,z:1}}/>
        </svg><span>{ft(job)}<span className="block text-xs font-normal">{ft('Tool')} · {ROVER_PARTS.tool[i].cost} {ft('coins')}
          {suggestedJob===i && <span className="block font-bold text-[#36543a]">{ft('Suggested for your farm')}</span>}</span></span>
      </button>)}</div>
      <label className="grid gap-1 text-sm font-bold">{ft('Rover name')}
        <input className="min-h-11 w-full rounded-lg border border-[#a9bb8f] bg-white px-3 text-base" maxLength={32}
          value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      <section className="grid gap-2" aria-label={ft('Customize parts')}>
        <h4 className="font-black">{ft('Customize parts')}</h4>
        <div className="grid grid-cols-3 gap-2">{(['frame','drive','sensor'] as const).map(k=>{
          const choice=parts.find(p=>p.category===k)?.choice??0;
          const installed=parts.some(p=>p.category===k);
          return <button key={k} type="button" aria-expanded={quickCategory===k} disabled={!installed}
            className={'grid justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-sm '+
              (quickCategory===k?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>setQuickCategory(v=>v===k?null:k)}>
            <svg viewBox="-30 -30 60 52" className="h-10 w-12" aria-hidden="true">
              <PartArt part={{category:k,choice,x:2,z:1}}/>
            </svg>
            <strong>{ft(CATEGORY_LABELS[k])}</strong>
            <span className="text-xs">{installed?ft(ROVER_PARTS[k][choice].name)+' ▾':ft('Missing')}</span>
          </button>;
        })}</div>
        {quickCategory && <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-2">
          {ROVER_PARTS[quickCategory].map((spec,i)=>{
            const k=quickCategory, selected=parts.find(p=>p.category===k)?.choice===i;
            const candidate=parts.map(p=>p.category===k?{...p,choice:i}:p);
            return <button key={spec.name} type="button" aria-pressed={selected}
              className={'flex min-h-12 items-center gap-2 rounded-xl border-2 p-2 text-left '+
                (selected?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
              onClick={()=>setParts(candidate)}>
              <svg viewBox="-30 -30 60 52" className="h-10 w-12 shrink-0" aria-hidden="true">
                <PartArt part={{category:k,choice:i,x:2,z:1}}/>
              </svg>
              <span className="min-w-0 flex-1"><strong className="block">{ft(spec.name)}</strong>
                <span className="text-xs">{ft(partNotes[k][i])}</span></span>
              <span className="text-xs font-bold">{ft('Total')} {Math.max(0,partCost(candidate)-credit)} {ft('coins')}</span>
            </button>;
          })}
          {historyControls}
        </div>}
      </section>
      <details className="rounded-xl bg-[#e0e8c8] p-3">
        <summary className="cursor-pointer font-bold">{ft('Build style')}</summary>
        <div className="mt-2">
        <div className="grid grid-cols-3 gap-2">{buildStyles.map(style=>{
          const candidate=styleParts(parts,style), selectedStyle=JSON.stringify(candidate)===JSON.stringify(parts);
          const performance=roverProfile(candidate,'steady');
          return <button key={style.name} type="button" aria-pressed={selectedStyle}
            className={'grid justify-items-center gap-1 rounded-xl border-2 p-2 text-center text-sm '+
              (selectedStyle?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
            onClick={()=>setParts(candidate)}>
            <svg viewBox="-32 -25 64 50" className="h-12 w-14" aria-hidden="true">
              <PartArt part={{category:'frame',choice:style.frame,x:2,z:1}}/>
              <g transform="translate(-16 6) scale(.65)"><PartArt part={{category:'drive',choice:style.drive,x:2,z:1}}/></g>
              <g transform="translate(3 -7) scale(.65)"><PartArt part={{category:'sensor',choice:style.sensor,x:2,z:1}}/></g>
            </svg>
            <strong>{ft(style.name)}</strong>
            <span className="text-xs">{partCost(candidate)} {ft('coins')}</span>
            <span className="text-xs text-[#536444]">{ft(style.note)}</span>
            <span className="text-xs font-bold">{performance.acceleration.toFixed(1)} m/s²</span>
          </button>;
        })}</div>
        </div>
      </details>
      <details className="rounded-xl bg-[#e0e8c8] p-2">
      <summary className="cursor-pointer font-bold">{ft('Rover performance')}</summary>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center" aria-label={ft('Rover performance')}>
        <div><p className="text-xs">{ft('Mass')}</p><strong>{profile.mass} kg</strong></div>
        <div><p className="text-xs">{ft('Payload')}</p><strong>{profile.payload}/{profile.capacity} kg</strong></div>
        <div><p className="text-xs">{ft('Acceleration')}</p><strong>{profile.acceleration.toFixed(1)} m/s²</strong></div>
      </div>
      </details>
      <ExtraTools parts={parts} onChange={setParts}/>
      <details className="rounded-xl bg-[#e0e8c8] p-3">
        <summary className="cursor-pointer font-bold">{ft('More rover options')}</summary>
        <div className="mt-3 grid gap-2">
          <button type="button" className={btn} onClick={()=>{setStep(4);setGuided(true);setPath('review');}}>{ft('Review design')}</button>
          <button type="button" className={btn} onClick={()=>{setStep(0);setGuided(true);setPath('parts');}}>{ft('Place parts by hand')}</button>
        </div>
      </details>
      <div className="sticky bottom-0 grid gap-2 rounded-xl bg-[#f5f0dc] p-2 shadow-md">
        {cost>coins+credit && <p className="rounded-lg bg-[#f4e4bb] p-2 text-sm" role="status">
          {ft('Sell crops to earn more coins.')} · {ft(`${cost-coins-credit} coins`)}
        </p>}
        {cost>coins+credit && affordableStyles.length>0 && <button type="button" className={btn}
          onClick={()=>setParts(affordableStyles[0].parts)}>
          {ft('Use affordable design')} · {Math.max(0,partCost(affordableStyles[0].parts)-credit)} {ft('coins')}
        </button>}
        {!name.trim() && <p role="status" className="text-sm">{ft('Enter a rover name first.')}</p>}
        <p className="text-sm font-bold">{name} · {ft('Total')} {Math.max(0,cost-credit)} {ft('coins')}</p>
        <button className={active} disabled={disabled || !ready || overloaded || !name.trim() || cost>coins+credit}
          onClick={saveAndProgram}>{ft('Build & program')} · {ft(`${Math.max(0,cost-credit)} coins`)}</button>
      </div>
    </div>;
  }
  if(guided) {
    const current=CATEGORIES[step];
    const selectedChoice=current ? parts.find(p=>p.category===current)?.choice ?? 0 : 0;
    const essentials=requiredParts(parts);
    const completion=!ready && CATEGORIES.some(k=>!essentials[k]) ? completeRequired(parts) : null;
    return <div className="grid gap-3">
      {draftWarning}
      <button type="button" className={btn+' justify-self-start'}
        onClick={()=>{setPath('choose');setCustomizing(false);setMessage('');}}>
        ← {ft('Simple build')}
      </button>
      <div className="flex gap-1" aria-label={step<4?`Step ${step+1} of 4`:'Review rover'}>
        {CATEGORIES.map((k,i)=><span key={k} className={`h-2 flex-1 rounded-full ${i<=step?'bg-[#78984d]':'bg-[#d2d9c0]'}`}/>)}
      </div>
      <Preview parts={parts.filter(p=>CATEGORIES.indexOf(p.category)<=step)}
        onCell={current?(x,z)=>{
          const next=guidedPlacement(parts,current,x,z);
          if(next) {setParts(next);setMessage(current==='frame'?'Frame added.':'Position updated.');}
          else setMessage('Choose a highlighted position.');
        }:undefined}
        available={(x,z)=>!!current && !!guidedPlacement(parts,current,x,z)}/>
      {historyControls}
      {current ? <>
        <div><p className="text-xs font-bold text-[#536444]">{ft(`Step ${step+1} of 4`)}</p>
          <h3 className="text-xl font-black">{ft(CATEGORY_LABELS[current])}</h3>
          <p className="text-sm">{ft(prompts[current])}</p></div>
        <p className="text-sm text-[#536444]">{ft(current==='frame'
          ?'Tap a highlighted square to extend the frame, or keep the compact base.'
          :`Tap a highlighted square to move ${current==='drive'?'a wheel':`the ${current}`}. You can keep the current position.`)}</p>
        {current==='frame' && parts.filter(p=>p.category==='frame').length>1 && <button className={btn} onClick={()=>{
          const index=parts.map(p=>p.category).lastIndexOf('frame'), result=removePart(parts,index);
          setParts(result.parts);setMessage(result.issue||'Frame removed.');
        }}>Remove last frame</button>}
        {message && <p role="status" className="text-sm">{message}</p>}
        <div className="grid gap-2">
          {ROVER_PARTS[current].map((spec,i)=>{
            const changed=current==='tool'?setPrimaryTool(parts,i):parts.map(p=>p.category===current?{...p,choice:i}:p);
            const candidate=essentials[current]?changed:addRequired(changed,current,i);
            const selected=essentials[current] && selectedChoice===i;
            return <button key={spec.name} type="button" aria-pressed={selected} disabled={!candidate}
            className={`flex min-h-12 items-center gap-2 rounded-xl border-2 p-3 text-left font-bold disabled:opacity-45 ${selected?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]'}`}
            onClick={()=>{if(candidate) setParts(candidate);}}>
            <svg viewBox="-30 -30 60 52" className="h-12 w-12 shrink-0 rounded-lg bg-[#cbdab4]" aria-hidden="true">
              <PartArt part={{category:current,choice:i,x:2,z:1}}/>
            </svg>
            <span className="mr-auto">{ft(spec.name)}<span className="block text-xs font-normal">{ft(partNotes[current][i])}</span></span>
            {candidate && <span className="text-right text-sm">{ft('Total')}<span className="block">{Math.max(0,partCost(candidate)-credit)} {ft('coins')}</span></span>}
          </button>;})}
        </div>
      </> : <>
        <h3 className="text-xl font-black">{ft('Review your rover')}</h3>
        {!ready && <div className="grid gap-2 rounded-xl bg-[#f4e4bb] p-3" role="status">
          <p className="font-bold">{ft('Finish these parts before programming')}</p>
          {CATEGORIES.filter(k=>!essentials[k]).map(k=><p key={k} className="text-sm">
            {ft(k==='drive'?'Wheels on both sides':CATEGORY_LABELS[k])}
          </p>)}
          {completion && <button className={btn} onClick={()=>{setParts(completion);setMessage('');}}>
            {ft('Add missing essentials')} · {ft(`${partCost(completion)-cost} coins`)}
          </button>}
          <button className={btn} onClick={()=>{setPath('parts');setGuided(false);setMessage('');}}>
            {ft('Arrange parts manually')}
          </button>
        </div>}
        <RoverLoad parts={parts} onFix={setParts}/>
        <ExtraTools parts={parts} onChange={setParts}/>
        <label className="grid gap-1 font-bold">{ft('Rover name')}
          <input className="rounded-lg border border-[#a9bb8f] bg-white p-2" maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
        </label>
        <p className="text-sm">{CATEGORIES.map(k=>ft(ROVER_PARTS[k][parts.find(p=>p.category===k)?.choice ?? 0].name)).join(' · ')}</p>
      </>}
      <p className="font-bold">{ft('Total')} · {ft(`${cost} coins`)}</p>
      {cost>coins+credit && <p className="text-sm">Need {cost-coins-credit} more coins. Sell crops to earn them.</p>}
      <div className="flex gap-2">
        {(step>0 || initialEditId===undefined) && <button className={btn} onClick={()=>{
          if(path==='review' || step===0) setPath('choose'); else setStep(step-1);
        }}>{ft('Back')}</button>}
        {current ? <button className={active+' flex-1'} disabled={!essentials[current]} onClick={()=>{setStep(step+1);setMessage('');}}>{ft('Next')}</button> :
          <button className={active+' flex-1'} disabled={disabled || !ready || overloaded || !name.trim() || cost>coins+credit}
            onClick={saveAndProgram}>{ft('Save & program')} · {ft(`${Math.max(0,cost-credit)} coins`)}</button>}
      </div>
      <button className={btn} onClick={()=>{
        if(path==='review') {setPath('parts');setStep(0);} else {setGuided(false);setMessage('');}
      }}>{ft(path==='review'?'Change parts':'Arrange parts')}</button>
    </div>;
  }
  return <div className="grid gap-3">
    {draftWarning}
    <label className="grid gap-1 font-bold">Rover name
      <input className="rounded-lg border border-[#a9bb8f] bg-white p-2" maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
    </label>
    <div className="flex flex-wrap gap-2">
      <button aria-pressed={!removing && !moving} className={!removing && !moving?active:btn} onClick={()=>{setRemoving(false);setMoving(false);setPendingMove(null);setMessage('Tap a gold position on the model to place the part.');}}>Place</button>
      <button aria-pressed={removing} className={removing?active:btn} onClick={()=>{setRemoving(true);setMoving(false);setPendingMove(null);setMessage('Tap a part on the model to change or remove it.');}}>Edit parts</button>
      <button aria-pressed={moving} className={moving?active:btn} onClick={()=>{setMoving(true);setRemoving(false);setPendingMove(null);setMessage('Select a part, then tap its new position.');}}>Move parts</button>
    </div>
    {!removing && !moving && <>
      <div className="grid grid-cols-4 gap-1">
        {CATEGORIES.map(k=><button key={k} className={category===k?active:btn} onClick={()=>{setCategory(k);setMessage('');}}>{CATEGORY_LABELS[k]}</button>)}
      </div>
      <label className="flex flex-wrap items-center gap-2">Part
        <select className={btn+' bg-white'} value={choices[category]} onChange={e=>setChoices({...choices,[category]:Number(e.target.value)})}>
          {ROVER_PARTS[category].map((p,i)=><option key={p.name} value={i}>{p.name} · {p.cost} coins</option>)}
        </select>
      </label>
    </>}
    <Preview parts={parts} onCell={place} selectedCell={cell} editing={removing || moving}
      available={(x,z)=>moving?pendingMove!==null && !moveRoverPart(parts,pendingMove,x,z).issue:
        !removing && !placementIssue(parts,{category,choice:choices[category],x,z})}/>
    {historyControls}
    <RoverLoad parts={parts} onFix={setParts}/>
    <p className="text-sm">{moving?'Select a part on the model, then tap a gold destination. Frames carry their attachments.':
      removing?'Tap a part on the model to edit it.':'Tap a gold position on the model to attach the selected part.'}</p>
    <details className="rounded-xl bg-[#e0e8c8] p-2"><summary className="cursor-pointer text-sm font-bold">Select by position</summary>
    <div className="mt-2 grid grid-cols-5 gap-1" aria-label="Rover assembly grid">
      {Array.from({length:15},(_,n)=>{
        const x=n%5,z=Math.floor(n/5), here=parts.filter(p=>p.x===x&&p.z===z);
        const valid=moving?pendingMove!==null && !moveRoverPart(parts,pendingMove,x,z).issue:
          !removing && !placementIssue(parts,{category,choice:choices[category],x,z});
        const selected=cell.x===x&&cell.z===z;
        return <button key={n} type="button" onClick={()=>place(x,z)}
          aria-label={`Square ${x+1}, row ${z+1}: ${here.map(p=>ROVER_PARTS[p.category][p.choice].name).join(', ')||'empty'}${valid?', available':''}`}
          className={`min-h-12 rounded-lg border-2 p-1 text-xs font-bold ${selected&&removing?'border-[#315a3e]':'border-transparent'} ${valid?'bg-[#f4d57d]':'bg-[#dce5c8]'}`}>
          <span className="flex flex-wrap justify-center gap-1">{here.length?here.map(p=><span key={p.category} className="rounded p-0.5 text-white" style={{backgroundColor:colors[p.category]}}><PartGlyph category={p.category}/></span>):<span className="text-[#637951]">{valid?'+':'·'}</span>}</span>
        </button>;
      })}
    </div></details>
    {moving && (pendingMove!==null && parts[pendingMove] ? <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#e0e8c8] p-3">
      <span className="mr-auto font-bold">Moving {ROVER_PARTS[parts[pendingMove].category][parts[pendingMove].choice].name}</span>
      <button className={btn} onClick={()=>setPendingMove(null)}>Cancel move</button>
    </div> : <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
      <p className="text-sm font-bold">Choose a part at the selected position</p>
      {atCell.map(p=><button key={p.index} className={btn} onClick={()=>{setPendingMove(p.index);setMessage('Tap a gold destination.');}}>
        Move {ROVER_PARTS[p.category][p.choice].name}</button>)}
      {!atCell.length && <p className="text-sm">Select a position containing a part.</p>}
    </div>)}
    {removing && <div className="grid gap-2">
      {atCell.length ? atCell.map(p=><div key={p.index} className="flex flex-wrap items-center gap-2">
        <label>{CATEGORY_LABELS[p.category]} <select className={btn+' bg-white'} value={p.choice} onChange={e=>{
          setParts(parts.map((part,i)=>i===p.index?{...part,choice:Number(e.target.value)}:part));setMessage('Part updated.');
        }}>{ROVER_PARTS[p.category].map((spec,i)=><option key={spec.name} value={i}>{spec.name} · {spec.cost}</option>)}</select></label>
        <button className={btn} onClick={()=>{const result=removePart(parts,p.index);setParts(result.parts);setMessage(result.issue||'Part removed.');}}>Remove</button>
      </div>) : <span className="text-sm">This square is empty.</span>}
    </div>}
    <p role="status" className="text-sm text-[#536444]">{message || (ready?'Layout ready to save.':'Add a frame, wheels on both sides, a sensor and a farm tool.')}</p>
    <div className="flex flex-wrap gap-2">
      <button className={btn} onClick={()=>startOver(false)}>Empty grid</button>
      <button className={btn} onClick={()=>startOver(true)}>Starter layout</button>
      {editId!==undefined && <button className={btn} onClick={()=>startOver(true,true)}>New design</button>}
    </div>
    <p className="font-bold">Parts: {cost} coins{credit>0?` · ${credit} credit from draft`:''}</p>
    <button className={active} disabled={disabled || !ready || overloaded || !name.trim() || cost>coins+credit}
      onClick={saveAndProgram}>{ft('Save & program')} · {Math.max(0,cost-credit)} coins</button>
    {cost>coins+credit && <p className="text-sm">Need {cost-coins-credit} more coins.</p>}
  </div>;
}
