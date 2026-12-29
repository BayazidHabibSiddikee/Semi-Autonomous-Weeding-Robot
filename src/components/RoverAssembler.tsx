import { useState } from 'react';
import { CATEGORIES, CATEGORY_LABELS, ROVER_PARTS, layoutReady, partCost, placementIssue,
  removePart, starterLayout, type Category, type RoverPart } from '../game/roverLayout';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-45';
const active=btn+' !bg-[#edc45e]';
const colors: Record<Category,string> = {frame:'#a88453',drive:'#46554c',sensor:'#4b899c',tool:'#bd783b'};
const short: Record<Category,string> = {frame:'F',drive:'W',sensor:'S',tool:'T'};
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
function Preview({parts}:{parts:RoverPart[]}) {
  const project=(x:number,z:number)=>[160+(x-z-1)*25,52+(x+z)*11];
  const ordered=[...parts].sort((a,b)=>(a.x+a.z)-(b.x+b.z) ||
    ['frame','drive','sensor','tool'].indexOf(a.category)-['frame','drive','sensor','tool'].indexOf(b.category));
  return <svg viewBox="0 0 320 170" className="w-full rounded-xl bg-[#dce5c5]" role="img" aria-label="Rover layout preview">
    <ellipse cx="160" cy="115" rx="112" ry="28" fill="#a6b98c"/>
    {ordered.map((p,i)=>{
      const [x,y]=project(p.x,p.z), color=colors[p.category];
      if(p.category==='drive') return <g key={i} transform={`translate(${x} ${y})`}>
        <ellipse rx={p.choice?13:10} ry={p.choice?15:12} fill={color}/><ellipse rx="4" ry="5" fill="#aab2a4"/>
      </g>;
      if(p.category==='sensor'||p.category==='tool') return <g key={i} transform={`translate(${x+(p.category==='tool'?11:0)} ${y-(p.category==='sensor'?19:7)})`}>
        <rect x="-8" y="-8" width="16" height="13" rx={p.category==='sensor'?5:2} fill={color} stroke="#405345"/>
      </g>;
      return <g key={i} transform={`translate(${x} ${y})`}>
        <path d="M-23 0 L0 10 V19 L-23 9Z" fill="#735b39"/><path d="M0 10 L23 0 V9 L0 19Z" fill="#806845"/>
        <path d="M-23 0 L0 -11 L23 0 L0 11Z" fill={p.choice?'#839293':color} stroke="#665638"/>
      </g>;
    })}
  </svg>;
}
export default function RoverAssembler({initialName,initialParts,initialEditId,coins,disabled,onSave,onOpen3D,onProgram}: {
  initialName:string; initialParts:RoverPart[]; initialEditId?:number; coins:number; disabled:boolean;
  onSave:(name:string,parts:RoverPart[],editId?:number)=>boolean; onOpen3D:()=>void; onProgram:()=>void;
}) {
  const [name,setName]=useState(initialName);
  const [parts,setParts]=useState<RoverPart[]>(()=>structuredClone(initialParts));
  const [editId,setEditId]=useState(initialEditId);
  const [guided,setGuided]=useState(initialEditId===undefined);
  const [step,setStep]=useState(0);
  const [category,setCategory]=useState<Category>('frame');
  const [choices,setChoices]=useState<Record<Category,number>>({frame:0,drive:0,sensor:0,tool:0});
  const [removing,setRemoving]=useState(false);
  const [cell,setCell]=useState({x:2,z:1});
  const [message,setMessage]=useState('');
  const [saved,setSaved]=useState(false);
  const [credit,setCredit]=useState(()=>initialEditId===undefined?0:partCost(initialParts));
  const cost=partCost(parts), ready=layoutReady(parts);
  const place=(x:number,z:number)=>{
    setCell({x,z});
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
    setParts(starter?starterLayout():[]);
    if(newDesign){setEditId(undefined);setCredit(0);setName('My rover');}
    setCategory('frame');setRemoving(false);setCell({x:2,z:1});setMessage(starter?'Starter layout loaded.':'Start with the center frame.');
  };
  if(saved) return <div className="grid gap-3">
    <p role="status" className="rounded-xl bg-[#e0e8c8] p-3">Rover draft saved. Set its behavior or run a 3D drive test.</p>
    <button className={active} onClick={onProgram}>Program rover</button>
    <button className={btn} onClick={onOpen3D}>Open 3D drive test</button>
    <button className={btn} onClick={()=>{setSaved(false);startOver(true,true);setGuided(true);setStep(0);}}>Design another rover</button>
  </div>;
  if(guided) {
    const current=CATEGORIES[step];
    const selectedChoice=current ? parts.find(p=>p.category===current)?.choice ?? 0 : 0;
    return <div className="grid gap-3">
      <div className="flex gap-1" aria-label={step<4?`Step ${step+1} of 4`:'Review rover'}>
        {CATEGORIES.map((k,i)=><span key={k} className={`h-2 flex-1 rounded-full ${i<=step?'bg-[#78984d]':'bg-[#d2d9c0]'}`}/>)}
      </div>
      <Preview parts={parts.filter(p=>CATEGORIES.indexOf(p.category)<=step)}/>
      {current ? <>
        <div><p className="text-xs font-bold text-[#536444]">Step {step+1} of 4</p>
          <h3 className="text-xl font-black">{CATEGORY_LABELS[current]}</h3>
          <p className="text-sm">{prompts[current]}</p></div>
        <div className="grid gap-2">
          {ROVER_PARTS[current].map((spec,i)=><button key={spec.name} type="button" aria-pressed={selectedChoice===i}
            className={`flex min-h-12 items-center gap-2 rounded-xl border-2 p-3 text-left font-bold ${selectedChoice===i?'border-[#527648] bg-[#e0e8c8]':'border-[#c3d0ab] bg-[#fff8e2]'}`}
            onClick={()=>setParts(old=>old.map(p=>p.category===current?{...p,choice:i}:p))}>
            <span className="mr-auto">{spec.name}<span className="block text-xs font-normal">{partNotes[current][i]}</span></span>
            <span className="text-sm">{spec.cost*(current==='drive'?parts.filter(p=>p.category==='drive').length:1)} coins</span>
          </button>)}
        </div>
      </> : <>
        <h3 className="text-xl font-black">Review your rover</h3>
        <label className="grid gap-1 font-bold">Rover name
          <input className="rounded-lg border border-[#a9bb8f] bg-white p-2" maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
        </label>
        <p className="text-sm">{CATEGORIES.map(k=>ROVER_PARTS[k][parts.find(p=>p.category===k)?.choice ?? 0].name).join(' · ')}</p>
      </>}
      <p className="font-bold">Total · {cost} coins</p>
      {cost>coins+credit && <p className="text-sm">Need {cost-coins-credit} more coins. Sell crops to earn them.</p>}
      <div className="flex gap-2">
        {step>0 && <button className={btn} onClick={()=>setStep(step-1)}>Back</button>}
        {current ? <button className={active+' flex-1'} onClick={()=>setStep(step+1)}>Next</button> :
          <button className={active+' flex-1'} disabled={disabled || !ready || !name.trim() || cost>coins+credit}
            onClick={()=>{if(onSave(name,parts,editId))setSaved(true);}}>Save rover draft · {Math.max(0,cost-credit)} coins</button>}
      </div>
      <button className={btn} onClick={()=>{setGuided(false);setMessage('');}}>Custom layout</button>
    </div>;
  }
  return <div className="grid gap-3">
    <label className="grid gap-1 font-bold">Rover name
      <input className="rounded-lg border border-[#a9bb8f] bg-white p-2" maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
    </label>
    <Preview parts={parts}/>
    <div className="flex flex-wrap gap-2">
      <button className={removing?btn:active} onClick={()=>{setRemoving(false);setMessage('Tap a highlighted square to place the selected part.');}}>Place</button>
      <button className={removing?active:btn} onClick={()=>{setRemoving(true);setMessage('Select a square to change or remove a part.');}}>Edit parts</button>
    </div>
    {!removing && <>
      <div className="grid grid-cols-4 gap-1">
        {CATEGORIES.map(k=><button key={k} className={category===k?active:btn} onClick={()=>{setCategory(k);setMessage('');}}>{CATEGORY_LABELS[k]}</button>)}
      </div>
      <label className="flex flex-wrap items-center gap-2">Part
        <select className={btn+' bg-white'} value={choices[category]} onChange={e=>setChoices({...choices,[category]:Number(e.target.value)})}>
          {ROVER_PARTS[category].map((p,i)=><option key={p.name} value={i}>{p.name} · {p.cost} coins</option>)}
        </select>
      </label>
    </>}
    <p className="text-sm">F frame · W wheel · S sensor · T tool. {removing?'Select a square to edit its parts.':'Tap a gold square to place the selected part.'}</p>
    <div className="grid grid-cols-5 gap-1" aria-label="Rover assembly grid">
      {Array.from({length:15},(_,n)=>{
        const x=n%5,z=Math.floor(n/5), here=parts.filter(p=>p.x===x&&p.z===z);
        const valid=!removing && !placementIssue(parts,{category,choice:choices[category],x,z});
        const selected=cell.x===x&&cell.z===z;
        return <button key={n} type="button" onClick={()=>place(x,z)}
          aria-label={`Square ${x+1}, row ${z+1}: ${here.map(p=>ROVER_PARTS[p.category][p.choice].name).join(', ')||'empty'}${valid?', available':''}`}
          className={`min-h-12 rounded-lg border-2 p-1 text-xs font-bold ${selected&&removing?'border-[#315a3e]':'border-transparent'} ${valid?'bg-[#f4d57d]':'bg-[#dce5c8]'}`}>
          <span className="flex flex-wrap justify-center gap-1">{here.length?here.map(p=><span key={p.category} className="rounded px-1 text-white" style={{backgroundColor:colors[p.category]}}>{short[p.category]}</span>):<span className="text-[#637951]">·</span>}</span>
        </button>;
      })}
    </div>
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
    <button className={active} disabled={disabled || !ready || !name.trim() || cost>coins+credit}
      onClick={()=>{if(onSave(name,parts,editId))setSaved(true);}}>Save rover draft · {Math.max(0,cost-credit)} coins</button>
    {cost>coins+credit && <p className="text-sm">Need {cost-coins-credit} more coins.</p>}
  </div>;
}
