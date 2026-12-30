import React, { useMemo, useState } from 'react';
import { Box, Cpu, RotateCcw, Save, Trash2, CircleDot, Battery, Camera, CircuitBoard } from 'lucide-react';
import BuildAssemblyPreview from './BuildAssemblyPreview';
import GuidedSocketPicker from './GuidedSocketPicker';
import { buildReadiness, type BuildMission } from '../game/buildReadiness';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import { suggestBuildCell, suggestGuidedStep, type BuildCell } from '../game/roverBuildPlacement';
import { careerEconomyStore } from '../services/careerEconomyService';
import { canSnapAtCell, createStarterSnapGridBlocks, solveSnapGridEngineering, getSnapGridPartMinStage, SNAP_GRID_PART_CATALOG, type SnapGridBlock, type SnapGridPartId } from '../game/snapGridBuilderEngine';

const parts: {id:SnapGridPartId; label:string; icon:typeof Box; color:string}[] = [
 {id:'frame_beam_1u',label:'Frame',icon:Box,color:'#b69a6a'},
 {id:'field_wheel_std',label:'Wheel',icon:CircleDot,color:'#52616d'},
 {id:'battery_pack_24v',label:'Battery',icon:Battery,color:'#e5b756'},
 {id:'esp32_controller',label:'Controller',icon:Cpu,color:'#65a78b'},
 {id:'opencv_stereo_cam',label:'Camera',icon:Camera,color:'#729ec4'},
 {id:'powered_axle',label:'Motor',icon:CircuitBoard,color:'#bd8668'},
 {id:'laser_zapper_head',label:'Weeder',icon:CircuitBoard,color:'#d77e62'},
];
const core:SnapGridBlock={id:'core',partId:'chassis_core_hub',gx:0,gy:1,gz:0,rotY90:0};
export default function QuickBuild({onClose,onOpenStudio,onTryRover}:{onClose:()=>void;onOpenStudio:()=>void;onTryRover:()=>void}) {
 const [blocks,setBlocks]=useState<SnapGridBlock[]>([core]);
 const [part,setPart]=useState<SnapGridPartId>('frame_beam_1u');
 const [remove,setRemove]=useState(false);
 const [moreParts,setMoreParts]=useState(false);
 const [manual,setManual]=useState(false);
 const [mission,setMission]=useState<BuildMission>('harvest');
 const [guideUnlock,setGuideUnlock]=useState(false);
 const [choosingSocket,setChoosingSocket]=useState(false);
 const [chosenSocket,setChosenSocket]=useState<BuildCell | null>(null);
 const [buying,setBuying]=useState(false);
 const [layer,setLayer]=useState(1);
 const [rotation,setRotation]=useState<0|1|2|3>(0);
 const [name,setName]=useState('My rover');
 const [message,setMessage]=useState('Choose a part, then tap a glowing square.');
 const [history,setHistory]=useState<SnapGridBlock[][]>([]);
 const [saved,setSaved]=useState(false);
 const [designId,setDesignId]=useState<string | null>(null);
 const [dirty,setDirty]=useState(false);
 const snap=careerEconomyStore.getSnapshot();
 const expandedParts=Object.values(SNAP_GRID_PART_CATALOG).filter(item=>item.id!=='chassis_core_hub' && !parts.some(p=>p.id===item.id))
  .map(item=>({id:item.id,label:item.shortName,icon:Box,color:item.colorHex}));
 const palette=moreParts ? [...parts,...expandedParts] : parts;
 const unlocked=snap.career.unlockedParts.includes(part);
 const selectedSpec=SNAP_GRID_PART_CATALOG[part];
 const requiredStage=getSnapGridPartMinStage(part);
 const environment=useMemo(()=>computeEffectiveEnvironment(snap.career.activeRegion,snap.career.activeSeason,snap.career.activeHazard),
  [snap.career.activeRegion,snap.career.activeSeason,snap.career.activeHazard]);
 const checks=useMemo(()=>buildReadiness(blocks,solveSnapGridEngineering(blocks,environment),snap.career.unlockedParts,mission),
  [blocks,environment,snap.career.unlockedParts,mission]);
 const nextCheck=checks.find(check=>!check.passed);
 const guideStep=useMemo(()=>nextCheck ? suggestGuidedStep(blocks,mission) : null,[blocks,mission,!!nextCheck]);
 const suggestedId=guideStep?.part ?? nextCheck?.partId;
 const suggestedPart=[...parts,...expandedParts].find(item=>item.id===suggestedId);
 const recommendedCell=useMemo(()=>guideStep?.cell ?? (suggestedId ? suggestBuildCell(blocks,suggestedId) : null),[blocks,guideStep,suggestedId]);
 const suggestedCell=chosenSocket ?? recommendedCell;
 function resetSocket() {setChosenSocket(null);setChoosingSocket(false);}
 function edit(next:SnapGridBlock[]) {setHistory(h=>[...h.slice(-31),blocks]);setBlocks(next);setSaved(false);setDirty(true);resetSocket();}
 function addSuggested() {
  if(!suggestedPart)return;
  if(!snap.career.unlockedParts.includes(suggestedPart.id)) {
   setPart(suggestedPart.id);setGuideUnlock(true);return;
  }
  if(!suggestedCell || blocks.length>=64)return;
  const {x,y,z}=suggestedCell;
  if(!canSnapAtCell(blocks,x,y,z).ok)return;
  edit([...blocks,{id:crypto.randomUUID(),partId:suggestedPart.id,gx:x,gy:y,gz:z,rotY90:0}]);
  setGuideUnlock(false);setMessage(suggestedPart.label+' attached.'); 
 }
 function place(x:number,z:number) {
  const existing=blocks.find(b=>b.gx===x&&b.gz===z&&b.gy===layer);
  if(remove) {
   if(!existing || existing.partId==='chassis_core_hub'){setMessage('Keep the base in place.');return;}
   const next=blocks.filter(b=>b.id!==existing.id);
   // A removed piece must not leave the rest disconnected.
   const root=next.find(b=>b.partId==='chassis_core_hub');
   const reached=new Set(root ? [root.id] : []);let changed=true;
   while(changed){changed=false;for(const b of next) if(!reached.has(b.id)&&next.some(n=>reached.has(n.id)&&Math.abs(n.gx-b.gx)+Math.abs(n.gz-b.gz)+Math.abs(n.gy-b.gy)===1)){reached.add(b.id);changed=true;}}
   if(reached.size!==next.length){setMessage('Remove the outer pieces first.');return;}
   edit(next);setMessage('Part removed.');return;
  }
  if(!unlocked){setMessage('Unlock this part in the parts shop first.');return;}
  const check=canSnapAtCell(blocks,x,layer,z);
  if(!check.ok){setMessage(check.reason ?? 'Choose a glowing square.');return;}
  if(blocks.length>=64){setMessage('Design limit reached.');return;}
  edit([...blocks,{id:crypto.randomUUID(),partId:part,gx:x,gy:layer,gz:z,rotY90:rotation}]);
  setMessage('Part attached. Add another or save.');
 }
 function useStarter(){
  if(dirty && !window.confirm('Replace this unsaved design with the starter rover?')) return;
  setBlocks(createStarterSnapGridBlocks().map(b=>({...b,id:crypto.randomUUID()})));
  setName('My farm rover');setDesignId(null);setHistory([]);setLayer(1);setSaved(false);setDirty(true);resetSocket();
  setMessage('Starter rover ready. Change its parts, then save your own version.');
 }
 function save(){
  if(!name.trim()||blocks.length<2)return;
  const snapshot=careerEconomyStore.getSnapshot();
  const base=snapshot.designs.find(d=>d.designId===designId) ?? snapshot.activeDesign;
  const savedDesign=careerEconomyStore.saveBotDesign({...base,designId:designId ?? 'design_'+crypto.randomUUID(),name:name.trim(),blocks,deployedToFarm:false,mechacadReport:null});
  setDesignId(savedDesign.designId);setSaved(true);setDirty(false);setMessage('Design saved to Robot Studio.');
 }
 function openDesign(id:string) {
  if(dirty && !window.confirm('Discard your unsaved changes?')) return;
  if(!id) {setBlocks([core]);setName('My rover');setDesignId(null);setSaved(false);}
  else {
   const design=careerEconomyStore.getSnapshot().designs.find(d=>d.designId===id);
   if(!design)return;
   setBlocks(design.blocks.map(b=>({...b})));setName(design.name);setDesignId(id);setSaved(true);
  }
  setHistory([]);setLayer(1);setDirty(false);resetSocket();setMessage(id?'Design opened.':'Choose a part, then tap a glowing square.');
 }
 const supported=(d:typeof snap.activeDesign)=>d.blocks.some(b=>b.partId==='chassis_core_hub') && d.blocks.every(b=>Math.abs(b.gx)<=3 && Math.abs(b.gz)<=3 && b.gy>=0 && b.gy<=3);
 return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#173528]/75 p-2 sm:p-5" role="dialog" aria-modal="true" aria-label="Build your rover">
  <div className="max-h-full w-full max-w-3xl overflow-y-auto rounded-3xl bg-[#f8f5e7] p-4 text-[#203b29] shadow-2xl">
   <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-[#547345]">Workshop</p><h2 className="text-2xl font-black">Build your rover</h2></div>
    <button autoFocus className="rounded-xl bg-white px-4 py-2 font-bold" onClick={()=>{if(!dirty || window.confirm('Discard your unsaved changes?')) onClose();}} aria-label="Close builder">✕</button></div>
   <label className="my-3 block text-sm font-bold">Your designs <select aria-label="Your designs" value={designId ?? ''} onChange={e=>openDesign(e.target.value)} className="ml-2 max-w-[70%] rounded-lg border bg-white p-2"><option value="">New rover</option>{snap.designs.filter(supported).map(d=><option key={d.designId} value={d.designId}>{d.name}</option>)}</select></label>
   <div className="my-2 flex flex-wrap items-center justify-between gap-2">
    <p className="text-sm">{manual?'Pick a part, then tap a square to attach it.':'Build one part at a time. You choose what to add.'}</p>
    <button onClick={useStarter} className="rounded-xl bg-[#f4cf71] px-3 py-2 text-sm font-bold">Start with a rover</button>
   </div>
   <div className="mb-3 flex gap-2" aria-label="Builder mode">
    <button aria-pressed={!manual} onClick={()=>{setManual(false);setGuideUnlock(false);}} className={`rounded-xl px-3 py-2 font-bold ${!manual?'bg-[#28743b] text-white':'bg-white'}`}>Guided</button>
    <button aria-pressed={manual} onClick={()=>{setManual(true);setGuideUnlock(false);resetSocket();}} className={`rounded-xl px-3 py-2 font-bold ${manual?'bg-[#28743b] text-white':'bg-white'}`}>Place manually</button>
   </div>
   <fieldset className="mb-3 flex flex-wrap gap-2" aria-label="Rover job">
    <legend className="mb-1 text-sm font-bold">What should your rover do?</legend>
    {(['harvest','patrol'] as const).map(job=><button key={job} type="button" aria-pressed={mission===job}
      onClick={()=>{setMission(job);setGuideUnlock(false);resetSocket();}}
      className={`min-h-11 rounded-xl px-4 py-2 font-bold ${mission===job?'bg-[#28743b] text-white':'bg-white'}`}>
      {job==='harvest'?'Harvest':'Patrol'}
    </button>)}
   </fieldset>
   <BuildAssemblyPreview blocks={blocks}
    next={!manual && suggestedPart && snap.career.unlockedParts.includes(suggestedPart.id) ? suggestedCell : null}
    nextPart={suggestedPart?.id}/>
   {!manual && <section className="mb-3 grid gap-2 rounded-2xl border-2 border-[#a9bd83] bg-[#e2efc8] p-3" aria-label="Guided assembly">
    <div className="flex items-center justify-between gap-2">
     <p className="text-xs font-bold uppercase tracking-widest text-[#547345]">Assembly guide</p>
     <span className="text-xs font-bold">{checks.filter(c=>c.passed).length}/{checks.length} checks</span>
    </div>
    <div className="h-2 overflow-hidden rounded-full bg-[#c4d6a8]" aria-hidden="true">
     <div className="h-full rounded-full bg-[#28743b]" style={{width:`${checks.filter(c=>c.passed).length/checks.length*100}%`}}/>
    </div>
    <h3 className="text-xl font-black">{suggestedPart ? 'Next: '+suggestedPart.label : nextCheck?.title ?? 'Ready for a field tryout'}</h3>
    <p className="text-sm">{guideStep ? 'Suggested layout. Add the highlighted part or switch to manual placement.' : nextCheck?.detail ?? 'Save your design, then try it in the field.'}</p>
    {suggestedPart && snap.career.unlockedParts.includes(suggestedPart.id) && <>
      {choosingSocket ? <GuidedSocketPicker blocks={blocks} recommended={recommendedCell} selected={chosenSocket}
        onSelect={cell=>setChosenSocket(cell)} onClose={()=>setChoosingSocket(false)} />
        : <button type="button" onClick={()=>setChoosingSocket(true)} className="min-h-10 rounded-xl bg-white px-3 py-2 font-bold">
          {chosenSocket ? 'Change position' : 'Choose my own position'}
        </button>}
      {chosenSocket && <button type="button" onClick={()=>setChosenSocket(null)} className="text-left text-sm font-semibold underline">Use suggested position</button>}
    </>}
    {suggestedPart && <button type="button" onClick={addSuggested}
      disabled={blocks.length>=64 || (!suggestedCell && snap.career.unlockedParts.includes(suggestedPart.id))}
      className="min-h-11 rounded-xl bg-[#edc45e] px-4 py-2 font-bold disabled:opacity-50">
      {snap.career.unlockedParts.includes(suggestedPart.id)?'Add '+suggestedPart.label:'Unlock '+suggestedPart.label} →
    </button>}
    {!suggestedCell && suggestedPart && <p className="text-sm">Use manual placement to expand the assembly.</p>}
    {!nextCheck && <button type="button" onClick={save} disabled={saved || blocks.length<2 || !name.trim()}
     className="min-h-11 rounded-xl bg-[#28743b] px-4 py-2 font-bold text-white disabled:opacity-50">
     {saved?'Design saved':'Save rover'}
    </button>}
   </section>}
  {saved && <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#e2efc8] p-3 text-sm">
   <span className="flex-1">Your rover is saved. Open Robot Studio to inspect and program it.</span>
   <button onClick={()=>{
    const design=careerEconomyStore.getSnapshot().designs.find(d=>d.designId===designId);
    if(!design){setMessage('Save the design before trying it.');return;}
    careerEconomyStore.saveBotDesign({...design,deployedToFarm:true});
    onTryRover();
   }} className="rounded-lg bg-[#28743b] px-4 py-2 font-bold text-white">Try rover in field</button>
   <button onClick={()=>{if(designId) careerEconomyStore.selectActiveBotDesign(designId);onOpenStudio();}} className="rounded-lg bg-[#174D36] px-4 py-2 font-bold text-white">Open Robot Studio</button>
  </div>}
   {manual && <>
   <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="font-bold">Height</span>{[0,1,2,3].map(h=><button key={h} aria-pressed={layer===h} onClick={()=>setLayer(h)} className={`rounded-lg px-3 py-1 font-bold ${layer===h?'bg-[#28743b] text-white':'bg-white'}`}>{h+1}</button>)}<button type="button" className="ml-auto rounded-lg bg-white px-3 py-2 font-bold" onClick={()=>setRotation(((rotation+1)%4) as 0|1|2|3)} aria-label={`Rotate selected part, currently ${rotation*90} degrees`}>Rotate · {rotation*90}°</button></div>
   </>}
   {(manual || guideUnlock) && <section className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 text-sm" aria-label="Selected part">
    <div className="min-w-0 flex-1"><p className="font-bold">{selectedSpec.shortName} {unlocked?'· Owned':`· ${selectedSpec.costFc} coins`}</p>
     <p className="text-xs text-[#52694b]">{selectedSpec.description}</p>
     {!unlocked && requiredStage>snap.career.farmStage && <p className="text-xs font-semibold text-amber-800">Requires farm stage {requiredStage}.</p>}
     {!unlocked && snap.career.coins<selectedSpec.costFc && <p className="text-xs font-semibold text-amber-800">Need {selectedSpec.costFc-snap.career.coins} more coins.</p>}
    </div>
    {!unlocked && <button disabled={buying || requiredStage>snap.career.farmStage || snap.career.coins<selectedSpec.costFc} className="rounded-lg bg-[#f4cf71] px-3 py-2 font-bold disabled:opacity-45" onClick={async()=>{
     setBuying(true);try{const r=await careerEconomyStore.buyPart(part);setMessage(r.ok?'Part unlocked.':r.reason ?? 'Cannot buy part.');if(r.ok)setGuideUnlock(false);}finally{setBuying(false);}
    }}>Unlock</button>}
   </section>}
   {manual && <div className="grid gap-4 sm:grid-cols-[1fr_175px]">
    <div className="order-2 rounded-2xl border-4 border-[#7b9b59] bg-[#aacb79] p-2 sm:order-1">
     <div className="grid grid-cols-7 gap-1">
      {Array.from({length:49},(_,i)=>{
       const x=i%7-3,z=Math.floor(i/7)-3,b=blocks.find(v=>v.gx===x&&v.gz===z&&v.gy===layer);
       const can=canSnapAtCell(blocks,x,layer,z).ok;
       const info=[...parts,...expandedParts].find(p=>p.id===b?.partId);
       const Icon=info?.icon ?? Box;
       return <button key={i} type="button" onClick={()=>place(x,z)} aria-label={b?(info?.label ?? 'Base')+' at '+x+','+z:(can?'Attach':'Empty')+' square '+x+','+z}
        title={b ? `Rotation ${b.rotY90*90} degrees` : undefined}
        className={`relative flex aspect-square items-center justify-center rounded-lg border-2 ${b?'border-[#564b35] shadow-[0_3px_0_#66563e]':can?'border-[#f8e7a4] bg-[#d9e5a5]':'border-[#93b46a] bg-[#a4c776]'}`}
        style={b?{background:info?.color ?? '#d3a550'}:undefined}>
        {b?<><Icon className="h-1/2 w-1/2 text-[#24392e]"/><span aria-hidden="true" className="absolute right-0 top-0 text-[10px] font-black" style={{transform:`rotate(${b.rotY90*90}deg)`}}>↑</span></>:can?<span className="font-black text-[#6d884c]">+</span>:null}
       </button>;
      })}
     </div>
    </div>
    <div className="order-1 flex gap-2 overflow-x-auto pb-1 sm:order-2 sm:max-h-[27rem] sm:block sm:space-y-2 sm:overflow-y-auto">
     {palette.map(p=><button key={p.id} onClick={()=>{setPart(p.id);setRemove(false);}} className={`flex shrink-0 items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold sm:w-full ${part===p.id&&!remove?'border-[#28743b] bg-[#e2efc8]':'border-transparent bg-white'}`}><p.icon size={19}/>{p.label}{!snap.career.unlockedParts.includes(p.id)&&' 🔒'}</button>)}
     <button type="button" onClick={()=>setMoreParts(!moreParts)} className="shrink-0 rounded-xl border border-[#93ac79] bg-white px-3 py-2 text-sm font-bold sm:w-full">{moreParts?'Fewer parts':'More parts'}</button>
    </div>
   </div>}
   {manual && <div className="mt-3 rounded-xl bg-white p-3 text-sm" aria-label="Rover readiness">
   <p className="font-bold">{nextCheck ? 'Next step: '+nextCheck.title : 'Ready for a field tryout'}</p>
   <p className="mt-1 text-[#52694b]">{nextCheck ? nextCheck.detail : 'Your design meets the basic assembly checks. Test and program it in the simulator.'}</p>
   {suggestedPart && <button type="button" className="mt-2 rounded-lg bg-[#e2efc8] px-3 py-2 font-bold text-[#174D36]" onClick={()=>{
    setPart(suggestedPart.id);setRemove(false);if(!parts.some(p=>p.id===suggestedPart.id))setMoreParts(true);
    setMessage(snap.career.unlockedParts.includes(suggestedPart.id) ? `${suggestedPart.label} selected. Tap a glowing square.` : `${suggestedPart.label} selected. Unlock it in the parts list.`);
   }}>Select {suggestedPart.label}</button>}
  </div>}
  <p role="status" className="my-3 text-sm font-semibold">{message}</p>
   <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-wrap gap-2 border-t border-[#c5d5af] bg-[#f8f5e7] p-3 shadow-[0_-4px_12px_#283d1b18]">
    <button className="rounded-xl bg-white px-3 py-2" onClick={()=>{setManual(true);setRemove(manual?!remove:true);setGuideUnlock(false);}} aria-pressed={manual && remove}><Trash2 size={17} className="inline"/> {manual && remove?'Finish removing':'Remove'}</button>
    <button className="rounded-xl bg-white px-3 py-2 disabled:opacity-40" disabled={!history.length} onClick={()=>{setBlocks(history[history.length-1]);setHistory(history.slice(0,-1));setSaved(false);setDirty(true);resetSocket();}}><RotateCcw size={17} className="inline"/> Undo</button>
    <input aria-label="Design name" value={name} maxLength={64} onChange={e=>{setName(e.target.value);setSaved(false);setDirty(true);}} className="min-w-0 flex-1 rounded-xl border border-[#b7c9a0] bg-white px-3"/>
    <button disabled={saved||blocks.length<2||!name.trim()} onClick={save} className="rounded-xl bg-[#28743b] px-4 py-2 font-bold text-white disabled:opacity-50"><Save size={17} className="inline"/> {saved?'Saved':'Save design'}</button>
   </div>
  </div>
 </div>;
}
