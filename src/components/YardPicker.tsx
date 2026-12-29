import { useState } from 'react';
import { nearestYard, snapYard, yardCenter, yardHalf, yardValid, type YardPoint } from '../game/farmYard';
import type { Building } from '../game/sharedFarm';

const control='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const px=(x:number)=>(x+5.6)*50;
const py=(z:number)=>(z+10.85)*50;
export default function YardPicker({buildings,expanded,moving,paint,disabled,onConfirm,rotation:chosenRotation,onRotationChange}: {
  buildings: Building[]; expanded:boolean; moving?:Building; paint:string; disabled:boolean;
  rotation?:number; onRotationChange?:(rotation:number)=>void;
  onConfirm:(position:YardPoint,rotation:number)=>void;
}) {
  const [localRotation,setRotation]=useState(moving?.rotation ?? 0);
  const rotation=chosenRotation ?? localRotation;
  const [point,setPoint]=useState<YardPoint>(()=>moving ? yardCenter(moving) :
    nearestYard(buildings,expanded) ?? [-4.5,-6.25]);
  const valid=yardValid(point,rotation,buildings,expanded,moving?.slot ?? -1);
  const [hx,hz]=yardHalf(rotation);
  function step(dx:number,dz:number) { setPoint(p=>snapYard(p[0]+dx*.5,p[1]+dz*.5)); }
  const colors:Record<string,string>={original:'#965a3b',leaf:'#577b42',ochre:'#c18b38',clay:'#a65035',slate:'#596875'};
  return <section className="grid gap-2" aria-label="Building placement">
    <h3 className="font-black">Choose a spot</h3>
    <p className="text-sm">Tap the yard to move the preview. Rotate it to fit.</p>
    <svg viewBox="0 0 560 310" className="block w-full rounded-xl border border-[#69804d]" aria-label="Yard placement map"
      onClick={e=>{const r=e.currentTarget.getBoundingClientRect();
        setPoint(snapYard((e.clientX-r.left)/r.width*11.2-5.6,(e.clientY-r.top)/r.height*6.2-10.85));}}>
      <rect width="560" height="310" fill="#94ad70"/>
      {!expanded && <g><rect width="560" height={py(-7.8)} fill="#718458"/>
        <text x="280" y="75" textAnchor="middle" fill="#ecf0d9" fontSize="17">Expand yard to unlock</text></g>}
      {Array.from({length:23},(_,i)=><path key={`x${i}`} d={`M${i*25} 0 V310`} stroke="#52683f" opacity=".24"/>)}
      {Array.from({length:13},(_,i)=><path key={`z${i}`} d={`M0 ${i*25} H560`} stroke="#52683f" opacity=".24"/>)}
      {buildings.filter(b=>b.slot!==moving?.slot).map(b=>{const [x,z]=yardCenter(b),[a,d]=yardHalf(b.rotation);
        return <g key={b.slot}><rect x={px(x-a)} y={py(z-d)} width={a*100} height={d*100} rx="8" fill={colors[b.paint]??colors.original} stroke="#493d2e" strokeWidth="3"/>
          <path d={`M${px(x-a)+7} ${py(z)} H${px(x+a)-7}`} stroke="#e6d4a2" strokeWidth="3" opacity=".7"/>
          <text x={px(x)} y={py(z)+18} textAnchor="middle" fontSize="12" fill="#fff5d5">{b.kind}</text></g>;})}
      <rect x={px(point[0]-hx)} y={py(point[1]-hz)} width={hx*100} height={hz*100} rx="8"
        fill={valid?colors[paint]??colors.original:'#a44132'} fillOpacity=".85" stroke={valid?'#ffdf75':'#ffb4a0'} strokeWidth="5" strokeDasharray="9 5"/>
    </svg>
    <div className="flex flex-wrap gap-2">
      <button className={control} onClick={()=>step(-1,0)} aria-label="Move left">←</button>
      <button className={control} onClick={()=>step(0,-1)} aria-label="Move back">↑</button>
      <button className={control} onClick={()=>step(0,1)} aria-label="Move forward">↓</button>
      <button className={control} onClick={()=>step(1,0)} aria-label="Move right">→</button>
      <button className={control} onClick={()=>{const next=(rotation+1)%4;setRotation(next);onRotationChange?.(next);}}>Rotate {rotation*90}°</button>
    </div>
    <p className="text-sm" role="status">{valid?'Clear spot':'Outside the yard or overlapping another building.'}</p>
    <button className={control+' !bg-[#edc45e]'} disabled={!valid || disabled} onClick={()=>onConfirm(point,rotation)}>
      {moving?'Move building':'Start construction'}</button>
  </section>;
}
