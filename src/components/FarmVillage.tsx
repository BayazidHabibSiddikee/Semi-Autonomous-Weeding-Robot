import React, { useEffect, useState } from 'react';
import { careerEconomyStore } from '../services/careerEconomyService';
import { cropRequirements, isCropReady } from '../game/cropCare';
import { VERIFIED_CROP_CATALOG, CROP_MARKET_QUOTES } from '../game/farmCareerCatalog';
import { cropMarketPrice } from '../game/cropMarketPrice';
import { SNAP_GRID_PART_CATALOG, type SnapGridBlock } from '../game/snapGridBuilderEngine';
import plots from '../../functions/fieldPlots.json';

const weedKey=(batchId:string,index:number)=>`village_weed_${batchId.slice(0,48)}_${index}`;
const positions: [number,number][] = [[4,1],[6,1],[6,3],[6,5],[4,5],[2,5],[2,3],[2,1],[5,0],[8,3],[4,7],[0,3]];
const point=(x:number,y:number)=>[470+(x-y)*47,72+(x+y)*24];
const diamond=(x:number,y:number)=>{const a=point(x,y),b=point(x+1,y),c=point(x+1,y+1),d=point(x,y+1);return [a,b,c,d].map(p=>p.join(',')).join(' ');};
function Tree({x,y,scale=1}:{x:number;y:number;scale?:number}) {
 return <g transform={`translate(${x} ${y}) scale(${scale})`}>
  <ellipse cx="9" cy="3" rx="24" ry="8" fill="#54773c" opacity=".38"/>
  <path d="M-4 2 L-3 -31 L4 -31 L6 2 Z" fill="#895633"/>
  <circle cx="-12" cy="-34" r="19" fill="#438948"/><circle cx="13" cy="-34" r="20" fill="#509b48"/>
  <circle cx="0" cy="-49" r="23" fill="#72b552"/><ellipse cx="-8" cy="-58" rx="12" ry="6" fill="#91c969"/>
 </g>;
}
function VillageRover({blocks}:{blocks:SnapGridBlock[]}) {
 const projected=blocks.map(b=>({...b,x:(b.gx-b.gz)*8,y:(b.gx+b.gz)*4-b.gy*8}));
 const extent=Math.max(35,...projected.map(b=>Math.abs(b.x)+12),...projected.map(b=>Math.abs(b.y)+12));
 const scale=Math.min(1,42/extent);
 return <g transform={`scale(${scale})`}>
  {[...projected].sort((a,b)=>(a.gx+a.gz+a.gy)-(b.gx+b.gz+b.gy)).map(b=>{
   const spec=SNAP_GRID_PART_CATALOG[b.partId];
   const wheel=b.partId.includes('wheel') || b.partId.includes('track');
   return <g key={b.id} transform={`translate(${b.x} ${b.y})`} stroke="#344c3b" strokeWidth="1">
    {wheel ? <><circle r="7" fill={spec?.colorHex ?? '#36483e'}/><circle r="2" fill="#c3c9ab"/></> : <>
     <path d="M-7 0 L0 4 L0 12 L-7 8Z" fill="#617a65"/><path d="M0 4 L7 0 L7 8 L0 12Z" fill="#819580"/>
     <path d="M-7 0 L0 -4 L7 0 L0 4Z" fill={spec?.colorHex ?? '#d3a550'}/></>}
   </g>;
  })}
 </g>;
}
function Barn({x,y}:{x:number;y:number}) {
 return <g transform={`translate(${x} ${y})`}>
  <ellipse cx="22" cy="9" rx="71" ry="17" fill="#526f3b" opacity=".32"/>
  <path d="M-50 -42 L0 -19 L0 10 L-50 -13Z" fill="#b95239"/>
  <path d="M0 -19 L55 -47 L55 -16 L0 10Z" fill="#d9754b"/>
  <path d="M-57 -43 L-33 -78 L9 -98 L-5 -20Z" fill="#763c34"/>
  <path d="M-33 -78 L19 -53 L65 -77 L9 -98Z" fill="#ab4936"/>
  <path d="M-33 -78 L19 -53 L0 -19 L-57 -43Z" fill="#934638"/>
  <path d="M13 -16 L36 -28 L36 -7 L13 5Z" fill="#673c2a" stroke="#f5d49b" strokeWidth="3"/>
  <path d="M15 -14 L34 -8 M34 -26 L15 2" stroke="#f5d49b" strokeWidth="2"/>
 </g>;
}
export default function FarmVillage({onPlay3D,onBuild,onSimulator,onCareer,onMarket,onCloud}:{onPlay3D:()=>void;onBuild:()=>void;onSimulator:()=>void;onCareer:()=>void;onMarket:()=>void;onCloud:()=>void}) {
 const [snap,setSnap]=useState(()=>careerEconomyStore.getSnapshot());
 const [selected,setSelected]=useState('north');
 const [crop,setCrop]=useState('tomato');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const [placingShed,setPlacingShed]=useState(false);
 const [editingShed,setEditingShed]=useState(false);
 const [shedName,setShedName]=useState('Supplies');
 const [shedRoof,setShedRoof]=useState<'red'|'green'|'blue'>('red');
 useEffect(()=>careerEconomyStore.subscribe(()=>setSnap(careerEconomyStore.getSnapshot())),[]);
 const c=snap.career, batch=c.cropBatches[selected], need=cropRequirements(batch?.cropId ?? crop,batch?.countryId ?? c.countryId);
 const ready=isCropReady(batch);
 const needsSeeds=!batch && c.seedsStock<1;
 const needsWater=Boolean(batch && !ready && need && c.waterReserveL<need.dailyLitres);
 const starterNeed=cropRequirements('tomato',c.countryId);
 const canRecover=!snap.cloudFieldReady && Object.keys(c.cropBatches).length===0 && Boolean(starterNeed) &&
   (c.seedsStock<1 || c.waterReserveL<(starterNeed?.dailyLitres ?? 0)*(starterNeed?.days ?? 0));
 const saleQuote=CROP_MARKET_QUOTES.find(q=>c.cropInventory[q.cropId]>0);
 const salePrice=saleQuote ? cropMarketPrice(saleQuote,c,snap.cloudFieldReady) : 0;
 const remainingWeeds=batch ? Array.from({length:5},(_,i)=>i).filter(i=>!c.claimedRewardIds.includes(weedKey(batch.id,i))) : [];
 const choose=(id:string)=>{setSelected(id);setNotice('');};
 const act=async()=>{
  if(busy)return;
  if(snap.cloudFieldReady){onCloud();return;}
  setBusy(true);
  try{
   if(ready && batch){
    await careerEconomyStore.recordGameplayAction({harvestsDelta:1,cropId:batch.cropId as never,plotId:selected as never,rewardId:'village_'+batch.id,bonusFc:0});
    setNotice('Harvest collected. Sell your crate at the market.');
   } else {
    const result=await careerEconomyStore.performCropCare(batch ? {command:'water_crop',plotId:selected,litres:need?.dailyLitres ?? 0} : {command:'plant_crop',plotId:selected,cropId:crop});
    setNotice(result.ok ? (batch?'Crop watered.':'Crop planted. Clear weeds on the map or with the button below.') : result.reason ?? 'Action unavailable.');
   }
  } finally {setBusy(false);}
 };
 const clearWeed=async (plotId:string, batchId:string, index:number)=>{
  if(snap.cloudFieldReady){onCloud();return;}
  const rewardId=weedKey(batchId,index);
  const result=await careerEconomyStore.recordGameplayAction({weedsDelta:1,rewardId,summary:'Cleared a weed in the village'});
  setNotice(result===null?'Weed could not be cleared.':result>0?`Weed cleared! +${result} coins.`:'This weed is already cleared.');
 };
 const shedSites = [{id:'east',label:'East',x:650,y:270},{id:'west',label:'West',x:278,y:275},{id:'south',label:'South',x:470,y:404}] as const;
 const buildShed=(location:'east'|'west'|'south')=>{
  const result=c.villageShed ? careerEconomyStore.moveVillageShed(location) : careerEconomyStore.buildVillageShed(location);
  setNotice(result.ok?(c.villageShed?'Supply shed moved.':'Supply shed built! Tap it to open the market.'):result.reason ?? 'Could not place shed.');
  if(result.ok)setPlacingShed(false);
 };
 const shedSite=shedSites.find(site=>site.id===(c.villageShedLocation ?? 'east')) ?? shedSites[0];
 const btn='rounded-xl px-4 py-3 font-bold shadow-sm transition active:translate-y-px disabled:opacity-50';
 return <section className="h-full overflow-y-auto bg-[#eaf2da] text-[#203b29]">
  <div className="mx-auto max-w-[1200px] p-3 sm:p-6">
   <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
    <div><p className="text-xs font-bold uppercase tracking-widest text-[#547345]">Lightweight farm · separate save</p><h1 className="text-2xl font-black sm:text-3xl">Your farm</h1></div>
    <div className="flex flex-wrap gap-2"><button className={btn+' bg-[#28743b] text-white'} onClick={onPlay3D}>Play 3D farm</button><span className="rounded-full bg-[#fff1ba] px-4 py-2 font-bold">● {c.coins} coins</span>
    <button className={btn+' bg-white'} onClick={onCareer}>Level {c.careerLevel} · Upgrade</button></div>
   </div>
   <div className="overflow-hidden rounded-[24px] border-4 border-[#759a4f] bg-[#a7cf72] shadow-lg">
    <svg viewBox="0 0 940 460" className="block w-full" aria-label="Interactive farm map">
     <defs><linearGradient id="grass" x2=".8" y2="1"><stop stopColor="#c1df89"/><stop offset="1" stopColor="#87b75f"/></linearGradient></defs>
     <rect width="940" height="460" fill="url(#grass)"/>
     {Array.from({length:100},(_,i)=><path key={i} d={`M${(i*137+23)%930} ${(i*71+19)%450} l3 -5 l2 5`} fill="none" stroke="#729e4d" strokeWidth="2" opacity=".48"/>)}
     <path d="M470 82 L830 266 L470 449 L110 266Z" fill="#b4d77a" stroke="#81ae55" strokeWidth="5"/>
     <path d="M468 103 L778 266 L468 425 L158 266Z" fill="#bcd980" stroke="#d7bf7b" strokeWidth="13"/>
     {plots.map((p,i)=>{
      const [gx,gy]=positions[i]; const [cx,cy]=point(gx+.5,gy+.5);
      const unlocked=p.minStage<=c.farmStage, b=c.cropBatches[p.id];
      return <g key={p.id} role={unlocked?'button':undefined} tabIndex={unlocked?0:undefined} aria-label={`${p.id} plot${unlocked?'':' locked'}`} onClick={()=>unlocked&&choose(p.id)} onKeyDown={e=>{if(unlocked&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(p.id)}}} style={{cursor:unlocked?'pointer':'default'}}>
       <g transform={`translate(${cx} ${cy}) scale(1.7)`}>
        <path d="M-47 0 L0 -24 L47 0 L0 24Z" fill={unlocked?'#ad7844':'#91b360'} stroke={selected===p.id?'#fff0a1':'#78934c'} strokeWidth={selected===p.id?4:2}/>
        {unlocked && [0,1,2,3].map(j=><path key={j} d={`M${-34+j*15} ${-6-j*3} l33 17`} stroke="#80512f" strokeWidth="3" strokeLinecap="round"/>)}
        {b && Array.from({length:6},(_,j)=><g key={j} transform={`translate(${-26+(j%3)*18+Math.floor(j/3)*12} ${-5+(j%3)*5-Math.floor(j/3)*8})`}><ellipse rx="7" ry="4" fill="#387f3c"/><path d="M0 0 v-9" stroke="#39773b" strokeWidth="2"/>{isCropReady(b)&&<circle cy="-7" r="4" fill="#e9603c"/>}</g>)}
        {b && Array.from({length:5},(_,j)=>{
         const weedId=weedKey(b.id,j);
         if(c.claimedRewardIds.includes(weedId)) return null;
         return <g key={weedId} role="button" tabIndex={0} aria-label={`Clear weed ${j+1} in ${p.id} plot`}
          onClick={e=>{e.stopPropagation();void clearWeed(p.id,b.id,j);}}
          onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();void clearWeed(p.id,b.id,j);}}}
          transform={`translate(${-20+j*10} ${9-Math.abs(2-j)*3})`}>
          <circle r="7" fill="#f9eab4" stroke="#527c3e" strokeWidth="1"/>
          <path d="M0 4 V-3 M0 0 Q-5 -1 -4 -5 M0 0 Q5 -1 4 -5" fill="none" stroke="#39753a" strokeWidth="2" strokeLinecap="round"/>
         </g>;
        })}
        {!unlocked && <text textAnchor="middle" y="5" fontSize="10" fontWeight="bold" fill="#4c6537">Stage {p.minStage}</text>}
       </g>
      </g>;
     })}
     <g role="button" tabIndex={0} aria-label="Open rover workshop" onClick={onBuild} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onBuild();}}} style={{cursor:'pointer'}}>
      <Barn x={468} y={252}/>
      <text x="468" y="183" textAnchor="middle" fill="#23462d" fontSize="15" fontWeight="bold" stroke="#fff9dc" strokeWidth="4" paintOrder="stroke">WORKSHOP</text>
     </g>
     {placingShed && shedSites.map(site=><g key={site.id} role="button" tabIndex={0} aria-label={`Place shed at ${site.label}`} onClick={()=>buildShed(site.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();buildShed(site.id);}}} transform={`translate(${site.x} ${site.y})`} style={{cursor:'pointer'}}>
       <ellipse rx="39" ry="19" fill="#fff2ad" stroke="#a67b29" strokeWidth="4"/><text y="5" textAnchor="middle" fontWeight="bold" fontSize="13" fill="#4d5b2b">{site.label}</text>
      </g>)}
     {c.villageShed && <g transform={`translate(${shedSite.x} ${shedSite.y})`} role="button" tabIndex={0} aria-label="Open market from supply shed" onClick={onMarket} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onMarket();}}} style={{cursor:'pointer'}}>
       <ellipse cy="13" rx="38" ry="10" fill="#506c3c" opacity=".35"/>
       <path d="M-27 -12 L0 1 L0 25 L-27 12Z" fill="#ab7545"/><path d="M0 1 L28 -13 L28 11 L0 25Z" fill="#d5a567"/>
       <path d="M-32 -13 L-19 -33 L11 -47 L33 -18 L0 -1Z" fill={c.villageShedRoof==='blue'?'#467f9b':c.villageShedRoof==='green'?'#55834d':'#9b5940'}/>
       <text y="-52" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#23462d" stroke="#fff9dc" strokeWidth="3" paintOrder="stroke">{c.villageShedName ?? 'Supplies'}</text>
      </g>}
     {snap.activeDesign.deployedToFarm && <g role="button" tabIndex={0} aria-label={`Try ${snap.activeDesign.name} in the field`}
       onClick={onSimulator} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSimulator();}}}
       transform="translate(530 335)" style={{cursor:'pointer'}}>
       <ellipse cx="2" cy="18" rx="34" ry="10" fill="#4d733e" opacity=".35"/>
       <VillageRover blocks={snap.activeDesign.blocks}/>
       <text y="-39" textAnchor="middle" fill="#23462d" fontSize="11" fontWeight="bold" stroke="#fff9dc" strokeWidth="4" paintOrder="stroke">YOUR ROVER</text>
      </g>}
     <Tree x={75} y={155}/><Tree x={115} y={125} scale={.8}/><Tree x={847} y={157}/><Tree x={883} y={198} scale={.8}/>
     <Tree x={87} y={350} scale={.85}/><Tree x={846} y={363}/><Tree x={804} y={397} scale={.8}/>
    </svg>
   </div>
   <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
    <div className="rounded-2xl border border-[#c0d3a1] bg-[#fffdf1] p-4">
     <label className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#657d50]">
      Selected plot
      <select aria-label="Select farm plot" value={selected} onChange={e=>choose(e.target.value)} className="min-h-10 rounded-lg border border-[#a9bb8f] bg-white px-3 text-sm font-bold normal-case text-[#203b29]">
       {plots.filter(p=>p.minStage<=c.farmStage).map(p=><option key={p.id} value={p.id}>{p.id.replaceAll('_',' ')} · {isCropReady(c.cropBatches[p.id])?'Ready':c.cropBatches[p.id]?'Growing':'Empty'}</option>)}
      </select>
     </label>
     <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-black capitalize">{selected.replaceAll('_',' ')}</h2>
      {!batch && <select aria-label="Crop to plant" value={crop} onChange={e=>setCrop(e.target.value)} className="rounded-lg border border-[#a9bb8f] bg-white px-3 py-2">
       {VERIFIED_CROP_CATALOG.filter(p=>p.minStage<=c.farmStage).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
      </select>}
      {batch && <span className="font-semibold capitalize">{batch.cropId} · {ready?'Ready to harvest':'Growing'}</span>}
     </div>
     {batch && remainingWeeds.length>0 && <p className="mt-2 text-sm font-semibold text-[#725222]">{remainingWeeds.length} weeds on this plot</p>}
     {batch&&need&&<div className="mt-2">
      <progress aria-label="Crop growth" className="h-3 w-full accent-green-700" value={batch.growth} max={need.days*need.dailyLitres}/>
      <p className="text-xs font-semibold text-[#52694b]">{ready?'Ready to harvest':Math.ceil((need.days*need.dailyLitres-batch.growth)/need.dailyLitres)+' watering steps left'}</p>
     </div>}
     <p role="status" className="mt-1 text-sm">{notice || 'Choose a plot to grow crops, or tap the workshop to build a rover.'}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">
     {batch && remainingWeeds.length>0 && <button disabled={busy} className={btn+' bg-[#e7daa0]'} onClick={()=>void clearWeed(selected,batch.id,remainingWeeds[0])}>Clear weed ({remainingWeeds.length})</button>}
     {needsWater && c.coins<35 && !snap.cloudFieldReady && <button disabled={busy} className={btn+' bg-white'} onClick={async()=>{
      if(!window.confirm('Remove this crop? Its progress will be lost.')) return;
      setBusy(true);try{const r=await careerEconomyStore.performCropCare({command:'clear_crop',plotId:selected});setNotice(r.ok?'Crop removed. Restore starter supplies if your farm is empty.':r.reason ?? 'Could not remove crop.');}finally{setBusy(false);}
     }}>Remove crop</button>}
     {canRecover && <button disabled={busy} className={btn+' bg-[#e7daa0]'} onClick={async()=>{
      setBusy(true);try{const r=await careerEconomyStore.performCropCare({command:'nursery_rescue',plotId:selected});
       setNotice(r.ok?'Starter seeds and water restored.':r.reason ?? 'Recovery unavailable.');}finally{setBusy(false);}
     }}>Restore starter supplies</button>}
     {!snap.cloudFieldReady && (needsSeeds || needsWater) && <button disabled={busy || snap.cloudFieldReady} className={btn+' bg-[#f4cf71]'} onClick={async()=>{
      setBusy(true);try{const kind=needsSeeds?'seeds':'water';const r=await careerEconomyStore.buySupplies(kind,needsSeeds?20:250,needsSeeds?45:35);
       setNotice(r.ok ? (needsSeeds?'Seeds added.':'Water refilled.') : r.reason ?? 'Purchase unavailable.');}finally{setBusy(false);}
     }}>{needsSeeds?'Buy 20 seeds · 45 coins':'Refill water · 35 coins'}</button>}
     <button disabled={busy || (!snap.cloudFieldReady && (needsSeeds || needsWater))} className={btn+' bg-[#28743b] text-white'} onClick={()=>void act()}>{snap.cloudFieldReady?'Open Field Lab':ready?'Harvest':batch?'Water crop':'Plant crop'}</button>
     {saleQuote && <button disabled={busy} className={btn+' bg-[#f4cf71]'} onClick={async()=>{
      setBusy(true);
      try {const ok=await careerEconomyStore.sellCropCrate(saleQuote.cropId,saleQuote.label,salePrice);
       setNotice(ok?`Sold ${saleQuote.label} for ${salePrice} coins.`:'Sale could not be completed.');}
      finally {setBusy(false);}
     }}>Sell {saleQuote.label} · {salePrice} coins</button>}
     <button className={btn+' bg-[#28743b] text-white'} onClick={onBuild}>Build a product</button>
    </div>
   </div>
   <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
    <span>Seeds {c.seedsStock} · Water {c.waterReserveL} L · Crates {c.produceCrates}</span>
   </div>
   <details className="mt-3 rounded-xl bg-[#fffdf1] p-3 text-sm">
    <summary className="cursor-pointer font-bold text-[#36543a]">Farm tools and buildings</summary>
    <div className="mt-3 flex flex-wrap items-center gap-2">
    <button className={btn+' bg-white'} onClick={onMarket}>Market</button>
    {snap.activeDesign.deployedToFarm && <button className="rounded-xl bg-white px-3 py-2 font-semibold" onClick={onSimulator}>Try {snap.activeDesign.name}</button>}
    {!c.villageShed && !snap.cloudFieldReady && !placingShed && <button className={btn+' bg-[#f4cf71]'} onClick={()=>{setPlacingShed(true);setNotice('Choose a marked location for your shed.');}}>Build supply shed · 75 coins</button>}
    {c.villageShed && !snap.cloudFieldReady && !editingShed && <button className={btn+' bg-white'} onClick={()=>{setShedName(c.villageShedName ?? 'Supplies');setShedRoof(c.villageShedRoof ?? 'red');setEditingShed(true);}}>Customize shed</button>}
    {editingShed && <form className="flex flex-wrap items-end gap-2 rounded-xl bg-[#fffdf1] p-3" onSubmit={e=>{e.preventDefault();const result=careerEconomyStore.customizeVillageShed(shedName,shedRoof);setNotice(result.ok?'Shed design saved.':result.reason ?? 'Could not save design.');if(result.ok)setEditingShed(false);}}>
     <label className="text-sm font-bold">Shed name<input maxLength={18} required value={shedName} onChange={e=>setShedName(e.target.value)} className="ml-2 w-32 rounded-lg border p-2"/></label>
     <label className="text-sm font-bold">Roof<select value={shedRoof} onChange={e=>setShedRoof(e.target.value as typeof shedRoof)} className="ml-2 rounded-lg border bg-white p-2"><option value="red">Red</option><option value="green">Green</option><option value="blue">Blue</option></select></label>
     <button className="rounded-lg bg-[#28743b] px-3 py-2 font-bold text-white">Save</button><button type="button" className="px-2 py-2 underline" onClick={()=>setEditingShed(false)}>Cancel</button>
    </form>}
    {c.villageShed && !snap.cloudFieldReady && !placingShed && <button className={btn+' bg-white'} onClick={()=>{setPlacingShed(true);setNotice('Choose a new shed location. Moving is free.');}}>Move supply shed</button>}
    {placingShed && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#fffdf1] p-2" aria-label="Choose shed location"><span className="font-bold">Choose a location</span>{shedSites.map(site=><button key={site.id} className="rounded-lg bg-[#f4cf71] px-3 py-2 font-bold" onClick={()=>buildShed(site.id)}>{site.label}</button>)}<button className="px-2 py-2 underline" onClick={()=>setPlacingShed(false)}>Cancel</button></div>}
    <button className="underline" onClick={onSimulator}>Open advanced simulator</button>
    </div>
   </details>
  </div>
 </section>;
}
