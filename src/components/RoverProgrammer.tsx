import { useEffect, useState } from 'react';
import { isRoverPart, layoutReady, ROVER_PARTS, roverJobOrder } from '../game/roverLayout';
import { BLOCK_NAMES, BLOCKS, cleanBlocks, previewRun, validBlocks, type Block, type Controller } from '../game/roverProgram';
import { designVerified, type FarmCareer, type FarmWork } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import RoverJobIcon from './RoverJobIcon';
import RoverPreview, { RoverTrackPreview } from './RoverPreview';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const primary=btn+' !bg-[#edc45e]';
const presets:{name:string; detail:string; blocks:Block[]}[]=[
  {name:'Automatic daily',detail:'The rover uses its fitted tool when you advance the day. Fuel and seeds are charged when needed.',blocks:['drive','scan','work','stop']},
  {name:'Pause and work',detail:'Pause after scanning before using the tool.',blocks:['drive','scan','wait','work','stop']},
  {name:'Pause before scan',detail:'Settle after driving, then scan and work.',blocks:['drive','wait','scan','work','stop']},
  {name:'Send manually',detail:'The rover waits until you send it from the farm.',blocks:['drive','scan','stop']},
];
type Design=FarmCareer['designs'][number];
type Save=(id:number,blocks:Block[],controller:Controller,jobOrder:FarmWork[])=>boolean;
function Editor({design,disabled,verified,deployed,fleetFull,onSave,onBench,onCommission,onFleet,onOpen3D,onEdit}: {design:Design;disabled:boolean;verified:boolean;deployed:boolean;
  fleetFull:boolean;onSave:Save;onBench:Save;onCommission:Save;onFleet:(type:'deploy'|'recall',id:number)=>void;onOpen3D:()=>void;onEdit:(id:number,copy:boolean)=>void}) {
  const ft=useFarmText();
  const [blocks,setBlocks]=useState<Block[]>(()=>cleanBlocks(design.program));
  const [mode,setMode]=useState<Controller>(design.controller==='eco'?'eco':'steady');
  const [result,setResult]=useState<ReturnType<typeof previewRun>|null>(null);
  const [frame,setFrame]=useState(0), [running,setRunning]=useState(false);
  const [checkSaved,setCheckSaved]=useState(true);
  const parts=design.assembly.filter(isRoverPart), valid=validBlocks(blocks);
  const tools=parts.filter(p=>p.category==='tool');
  const [jobs,setJobs]=useState(()=>roverJobOrder(parts,design.jobOrder));
  const motionDirty=mode!==design.controller || JSON.stringify(blocks)!==JSON.stringify(cleanBlocks(design.program));
  const orderDirty=JSON.stringify(jobs)!==JSON.stringify(roverJobOrder(parts,design.jobOrder));
  const dirty=motionDirty || orderDirty;
  const preset=presets.findIndex(p=>JSON.stringify(p.blocks)===JSON.stringify(blocks));
  useEffect(()=>{
    if(!running || !result) return;
    const timer=window.setInterval(()=>setFrame(f=>Math.min(f+2,result.trace.length-1)),100);
    return ()=>window.clearInterval(timer);
  },[running,result]);
  useEffect(()=>{if(result && frame>=result.trace.length-1 && running) setRunning(false);},[frame,result,running]);
  function reset() {setRunning(false);setResult(null);setFrame(0);setCheckSaved(true);}
  function change(next:Block[]) {reset();setBlocks(next);}
  function move(i:number,delta:number) {
    const next=[...blocks], to=i+delta;
    if(to<0 || to>=next.length-1) return;
    [next[i],next[to]]=[next[to],next[i]];change(next);
  }
  function save(open=false) {if(onSave(design.id,blocks,mode,jobs) && open) onOpen3D();}
  function moveJob(i:number,delta:number) {
    const next=[...jobs], to=i+delta;
    if(to<0 || to>=next.length)return;
    [next[i],next[to]]=[next[to],next[i]];setJobs(next);
  }
  return <div className="grid gap-3">
    {!result && <RoverPreview parts={parts}/>}
    <div className="rounded-xl bg-[#e0e8c8] p-3">
      <p className="font-black">{design.name}</p>
      <p className="text-sm">{ft(verified && !motionDirty?(design.verification_method==='bench'?'Functional check passed':'Drive test passed'):dirty?'Changes need a new check':'Ready for a functional check')}</p>
    </div>
    <div className="grid gap-1 rounded-xl bg-[#e0e8c8] p-2">
      {tools.map(tool=><div key={tool.choice} className="flex items-center gap-2">
        <RoverJobIcon job={tool.choice}/><span className="font-bold">{ft('Fitted tool')} · {ft(ROVER_PARTS.tool[tool.choice].name)}</span>
      </div>)}
      {tools.length>1 && <fieldset className="mt-2 grid gap-1">
        <legend className="font-bold">{ft('Daily job priority')}</legend>
        <p className="text-xs">{ft('Jobs run in this order when daily work is enabled. Each job uses fuel.')}</p>
        {deployed && <p className="text-xs">{ft('Update the farm rover after saving a new priority.')}</p>}
        {jobs.map((job,i)=><div key={job} className="flex items-center gap-2">
          <span className="mr-auto font-bold">{i+1}. {ft({harvest:'Harvest crops',water:'Water crops',plant:'Plant seeds'}[job])}</span>
          <button type="button" className={btn} aria-label={`Move ${job} earlier`} disabled={i===0} onClick={()=>moveJob(i,-1)}>↑</button>
          <button type="button" className={btn} aria-label={`Move ${job} later`} disabled={i===jobs.length-1} onClick={()=>moveJob(i,1)}>↓</button>
        </div>)}
      </fieldset>}
    </div>
    <fieldset><legend className="mb-1 font-black">{ft('When should it work?')}</legend><div className="grid grid-cols-2 gap-2">
      {[0,3].map(i=><button key={presets[i].name} className={'text-left '+(preset===i?primary:btn)} aria-pressed={preset===i}
        onClick={()=>change([...presets[i].blocks])}>{ft(presets[i].name)}
        <span className="mt-1 block text-xs font-normal">{ft(presets[i].detail)}</span></button>)}
    </div>{preset<0 && <p className="mt-1 text-sm">{ft('Custom behavior')}</p>}</fieldset>
    {result && <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
      <RoverTrackPreview parts={parts} progress={(result.trace[frame]??0)/4.3}/>
      <p role="status" className="font-bold">{running?'Preview running…':`${result.distance.toFixed(1)} m · ${result.reason}`}</p>
      {!running && !checkSaved && <p role="alert" className="text-sm">{ft('The check could not be saved. Try again before deploying.')}</p>}
      {running && <button className={btn} onClick={()=>{setFrame(result.trace.length-1);setRunning(false);}}>{ft('Skip preview')}</button>}
      <p className="text-sm">{result.profile.mass} kg · {result.profile.acceleration.toFixed(1)} m/s² estimated · {result.profile.payload}/{result.profile.capacity} kg payload</p>
      <p className="text-xs">This check estimates motion and sensor detection on a flat track. Use the 3D test to explore terrain and handling.</p>
      {!running && !result.success && <button className={btn} disabled={disabled || (dirty && !valid)} onClick={()=>{
        if(!dirty || onSave(design.id,blocks,mode,jobs)) onEdit(design.id,verified || deployed);
      }}>{ft(dirty?'Save program and edit parts':'Edit rover parts')}</button>}
    </div>}
    {verified && orderDirty && !motionDirty && <button className={primary} disabled={disabled || running}
      onClick={()=>save()}>{ft('Save job priority')}</button>}
    {(!verified || dirty) && <button className={primary} disabled={disabled || !valid || running || (fleetFull && !deployed)} onClick={()=>{
      const check=previewRun(parts,mode,blocks);
      if(check.success) {
        if(onCommission(design.id,blocks,mode,jobs)) return;
        setResult(check);setFrame(check.trace.length-1);setRunning(false);
      } else {
        setResult(check);setFrame(0);setRunning(true);
      }
    }}>{ft('Check & deploy')}</button>}
    {fleetFull && !deployed && <p role="status" className="text-sm">{ft('The farm already has three rovers. Recall one to deploy another.')}</p>}
    {(!verified || motionDirty) && <button className={btn} disabled={disabled || !valid || running} onClick={()=>{
      const r=previewRun(parts,mode,blocks);setResult(r);setFrame(0);setRunning(true);
      setCheckSaved(!r.success || onBench(design.id,blocks,mode,jobs));
    }}>{ft('Check rover')}</button>}
    {verified && !dirty && <button className={primary} disabled={disabled || running || (fleetFull && !deployed)} onClick={()=>onFleet('deploy',design.id)}>
      {ft(running?'Checking rover…':deployed?'Update farm rover':'Deploy to farm')}</button>}
    {verified && !dirty && !running && <p className="text-sm text-[#36543a]">{ft('Check passed. Deploy when you are ready to use this program on the farm.')}</p>}
    <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">{ft('Behavior settings')}</summary>
    <div className="mt-3 grid gap-3">
    <div className="grid grid-cols-2 gap-2">{[1,2].map(i=><button key={i} className={preset===i?primary:btn} aria-pressed={preset===i}
      onClick={()=>change([...presets[i].blocks])}>{presets[i].name}</button>)}</div>
    <fieldset><legend className="mb-1 font-black">Travel speed</legend><div className="flex gap-2">
      {(['steady','eco'] as const).map(m=><button key={m} className={mode===m?primary:btn} aria-pressed={mode===m}
        onClick={()=>{reset();setMode(m);}}>{m==='steady'?'Steady':'Eco'}</button>)}
    </div></fieldset>
    <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">{ft('Advanced · edit blocks')}</summary>
      <div className="mt-2 grid gap-2">
        <button className={btn} disabled={disabled || !valid || running} onClick={()=>{
          const r=previewRun(parts,mode,blocks);setResult(r);setFrame(0);setRunning(true);
          if(r.success) onBench(design.id,blocks,mode,jobs);
        }}>{ft('Check only')}</button>
        {blocks.map((b,i)=><div key={i} className="flex flex-wrap items-center gap-1"><span className="mr-auto font-bold">{i+1}. {BLOCK_NAMES[b]}</span>
          {b!=='stop' && <><button className={btn} aria-label={`Move block ${i+1} up`} disabled={i===0} onClick={()=>move(i,-1)}>↑</button>
          <button className={btn} aria-label={`Move block ${i+1} down`} disabled={i>=blocks.length-2} onClick={()=>move(i,1)}>↓</button>
          <button className={btn} onClick={()=>change(blocks.filter((_,k)=>k!==i))}>Remove</button></>}
        </div>)}
        <div className="flex flex-wrap gap-1">{BLOCKS.filter(b=>b!=='stop').map(b=><button key={b} className={btn} disabled={blocks.length>=6}
          onClick={()=>change([...blocks.slice(0,-1),b, 'stop'])}>+ {BLOCK_NAMES[b]}</button>)}</div>
      </div>
    </details>
    <p className="text-xs">{blocks.map(b=>BLOCK_NAMES[b]).join(' → ')}</p>
    <p className="text-sm">{blocks.includes('work')
      ?'Daily work is enabled in the farm simulation. Rover tasks use virtual battery units and route fuel coins; the battery recharges each farm day.'
      :'Daily work is off. You can send this rover manually from the farm.'}</p>
    </div></details>
    {!valid && <p role="status">Drive before Scan, put Work after Scan, and finish with one Stop.</p>}
    <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">More test options</summary>
      <div className="mt-2 grid gap-2">
        <button className={btn} disabled={disabled || !valid || running} onClick={()=>{if(onSave(design.id,blocks,mode,jobs)) onOpen3D();}}>Open 3D drive test</button>
        <button className={btn} disabled={disabled || !valid || !dirty} onClick={()=>save()}>Save program</button>
      </div>
    </details>
    {deployed && <button className={btn} disabled={disabled} onClick={()=>onFleet('recall',design.id)}>Recall farm rover</button>}
    {!verified && <p className="text-sm">Pass the functional check or 3D drive test to deploy.</p>}
  </div>;
}
export default function RoverProgrammer({career,disabled,initialId,onSave,onBench,onCommission,onFleet,onOpen3D,onEdit}: {career:FarmCareer;disabled:boolean;initialId?:number;onSave:Save;onBench:Save;onCommission:Save;
  onFleet:(type:'deploy'|'recall',id:number)=>void;onOpen3D:()=>void;onEdit:(id:number,copy:boolean)=>void}) {
  const designs=career.designs.filter(d=>d.assembly.every(isRoverPart) && layoutReady(d.assembly.filter(isRoverPart)));
  const [id,setId]=useState(()=>designs.find(d=>d.id===(initialId??career.active_design_id))?.id ?? designs[0]?.id);
  const design=designs.find(d=>d.id===id);
  if(!design) return <p>Save a complete rover in Robot studio first.</p>;
  return <div className="grid gap-3">
    {designs.length>1 && <label className="grid gap-1 font-bold">Rover<select className={btn} value={id} onChange={e=>setId(Number(e.target.value))}>
      {designs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>}
    <Editor key={design.id} design={design} disabled={disabled} verified={designVerified(career,design.id)}
      deployed={career.fleet_ids.includes(design.id)} fleetFull={career.fleet_ids.length>=3} onSave={onSave} onBench={onBench} onCommission={onCommission} onFleet={onFleet} onOpen3D={onOpen3D} onEdit={onEdit}/>
  </div>;
}
