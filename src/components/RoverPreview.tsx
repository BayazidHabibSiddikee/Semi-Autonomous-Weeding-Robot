import { useState } from 'react';
import { ROVER_PARTS, type RoverPart } from '../game/roverLayout';

const rotate=(x:number,z:number,turn:number):[number,number] =>
  turn===1?[-z,x]:turn===2?[-x,-z]:turn===3?[z,-x]:[x,z];
const project=(x:number,z:number,turn:number):[number,number]=>{
  const [a,b]=rotate(x-2,z-1,turn);
  return [160+(a-b)*24,86+(a+b)*10];
};
export function PartArt({part}:{part:RoverPart}) {
  if(part.category==='frame') {
    const steel=part.choice===1;
    return <g stroke={steel?'#40545a':'#675037'} strokeWidth="1.4" strokeLinejoin="round">
      <path d="M-23 0 L0 11 V20 L-23 9Z" fill={steel?'#596d71':'#89613b'}/>
      <path d="M0 11 L23 0 V9 L0 20Z" fill={steel?'#718589':'#a07849'}/>
      <path d="M-23 0 L0 -11 L23 0 L0 11Z" fill={steel?'#9caeb0':'#c89d65'}/>
      <path d="M-15 -4 L8 7 M-7 -8 L16 3 M-18 3 L4 -8" fill="none" stroke={steel?'#71888b':'#a77d4d'} strokeWidth="1.2"/>
      {[-16,0,16].map((x,i)=><circle key={x} cx={x} cy={i===1?-8:0} r="1.7" fill="#d5c7a3"/>)}
    </g>;
  }
  if(part.category==='drive') return <g stroke="#34463e" strokeWidth="1.4">
    <path d="M-10 -6 Q-5 -15 5 -13 L12 -8 V8 L5 14 Q-6 16 -11 6Z" fill="#3e4b43"/>
    <ellipse cx="-3" cy="1" rx={part.choice?10:8} ry={part.choice?14:12} fill="#536157"/>
    <path d="M-10 -6 l5 2 M-11 1 l5 2 M-8 8 l5 2 M5 -11 l5 3 M7 -5 l5 3 M7 3 l5 3"
      stroke="#788477" strokeWidth={part.choice?2.5:1.6}/>
    <ellipse cx="-3" cy="1" rx="4.5" ry="7" fill="#a0a99a"/><ellipse cx="-3" cy="1" rx="2" ry="3" fill="#5e6b61"/>
  </g>;
  if(part.category==='sensor') return part.choice===1 ? <g stroke="#40575a" strokeWidth="1.5">
    <path d="M-4 0 V-18 H4 V0 Q0 4 -4 0Z" fill="#758e8d"/>
    <path d="M-10 -20 V-13 Q0 -7 10 -13 V-20Z" fill="#42727c"/>
    <ellipse cy="-20" rx="10" ry="5" fill="#82b4bd"/>
    <path d="M-7 -16 Q0 -12 7 -16" fill="none" stroke="#a1ced0"/>
  </g> : <g stroke="#40575a" strokeWidth="1.5">
    <path d="M-3 0 V-9 H3 V0Z" fill="#718787"/>
    <path d="M-10 -18 L5 -23 L11 -17 L-3 -11Z" fill="#8eb0b1"/>
    <path d="M-10 -18 V-10 L-3 -5 V-11Z" fill="#507d86"/>
    <path d="M-3 -11 L11 -17 V-9 L-3 -5Z" fill="#608d95"/>
    <ellipse cx="5" cy="-11" rx="4" ry="3.5" fill="#263f4b"/><circle cx="6" cy="-12" r="1.3" fill="#a2d5dd"/>
  </g>;
  if(part.choice===0) return <g stroke="#58624d" strokeWidth="1.5">
    <path d="M-5 0 V-12 L9 -17 L13 -13 L1 -8 V2Z" fill="#bc8a45"/>
    <path d="M10 -14 l9 3 -1 5 -8 -4Z" fill="#6f8172"/>
    <path d="M17 -5 l-2 4 M20 -4 l-1 3" stroke="#68a9bd"/>
  </g>;
  if(part.choice===1) return <g stroke="#65513b" strokeWidth="1.6" fill="none">
    <path d="M-4 1 V-12 L9 -19 L15 -13" stroke="#b67b38" strokeWidth="5"/>
    <path d="M15 -13 l-5 8 4 3 M15 -13 l7 4 -1 6" stroke="#80603a" strokeWidth="3"/>
    <circle cx="9" cy="-19" r="2.5" fill="#e2b76c"/>
  </g>;
  return <g stroke="#735c38" strokeWidth="1.5">
    <path d="M-12 -18 L0 -24 L13 -17 L0 -10Z" fill="#e0b86e"/>
    <path d="M-12 -18 L0 -10 V1 L-8 -4Z" fill="#ad7b3e"/>
    <path d="M0 -10 L13 -17 L9 -5 L0 1Z" fill="#c99851"/>
    <path d="M-8 -18 L0 -22 L9 -17 L0 -13Z" fill="#876438"/>
  </g>;
}

/** Lightweight view of the actual assembled parts moving along the check track. */
export function RoverTrackPreview({parts,progress}:{parts:RoverPart[];progress:number}) {
  const position=24+Math.max(0,Math.min(1,progress))*250;
  const ordered=[...parts].sort((a,b)=>(a.x+a.z)-(b.x+b.z) ||
    ['frame','drive','sensor','tool'].indexOf(a.category)-['frame','drive','sensor','tool'].indexOf(b.category));
  return <svg viewBox="0 0 320 100" className="w-full rounded-lg bg-[#a9c58a]" role="img"
    aria-label="Estimated movement of the assembled rover along the check track">
    <path d="M0 55 H320" stroke="#96794f" strokeWidth="35"/>
    <path d="M0 55 H320" stroke="#bda179" strokeWidth="29"/>
    <path d="M0 55 H320" stroke="#e2cda2" strokeWidth="1.5" strokeDasharray="6 8"/>
    <path d="M284 32 V61" stroke="#70563a" strokeWidth="3"/>
    <path d="M285 32 H303 L299 39 H285Z" fill="#e7b34e" stroke="#70563a"/>
    <ellipse cx={position} cy="63" rx="21" ry="5" fill="#536c45" opacity=".35"/>
    <g transform={`translate(${position} 50) scale(.55) translate(-160 -86)`}>
      {ordered.map(p=>{const [x,y]=project(p.x,p.z,0);return <g key={`${p.category}-${p.x}-${p.z}`}
        transform={`translate(${x} ${y})`}><PartArt part={p}/></g>;})}
    </g>
  </svg>;
}

/** Static thumbnail of a saved assembly, fitted to its actual part bounds. */
export function RoverThumbnail({parts,className}:{parts:RoverPart[];className?:string}) {
  const ordered=[...parts].sort((a,b)=>(a.x+a.z)-(b.x+b.z) ||
    ['frame','drive','sensor','tool'].indexOf(a.category)-['frame','drive','sensor','tool'].indexOf(b.category));
  const points=ordered.map(p=>({p,at:project(p.x,p.z,0)}));
  const left=Math.min(140,...points.map(({at})=>at[0]-26));
  const top=Math.min(60,...points.map(({at})=>at[1]-28));
  const right=Math.max(180,...points.map(({at})=>at[0]+26));
  const bottom=Math.max(105,...points.map(({at})=>at[1]+23));
  return <svg viewBox={`${left} ${top} ${right-left} ${bottom-top}`} className={className} aria-hidden="true">
    {points.map(({p,at})=><g key={`${p.category}-${p.x}-${p.z}`} transform={`translate(${at[0]} ${at[1]})`}>
      <PartArt part={p}/>
    </g>)}
  </svg>;
}

export default function RoverPreview({parts,onCell,selectedCell,available,editing=false}:{parts:RoverPart[];
  onCell?:(x:number,z:number)=>void;selectedCell?:{x:number;z:number};available?:(x:number,z:number)=>boolean;editing?:boolean;
}) {
  const [turn,setTurn]=useState(0);
  const point=(x:number,z:number)=>project(x,z,turn).join(',');
  const ordered=parts.map(p=>({p,depth:rotate(p.x-2,p.z-1,turn).reduce((a,b)=>a+b,0)}))
    .sort((a,b)=>a.depth-b.depth || ['frame','drive','sensor','tool'].indexOf(a.p.category)-['frame','drive','sensor','tool'].indexOf(b.p.category));
  const extent=parts.reduce((e,p)=>{
    const [x,y]=project(p.x,p.z,turn);
    return {x:Math.max(e.x,Math.abs(x-160)+25),y:Math.max(e.y,Math.abs(y-86)+27)};
  },{x:1,y:1});
  const scale=onCell?1.05:parts.length?Math.min(1.5,145/extent.x,65/extent.y):1;
  return <div className="overflow-hidden rounded-xl border border-[#a5b392] bg-[#dce5c5]">
    <svg viewBox={onCell?'40 16 240 132':'0 0 320 150'} className="block w-full" role={onCell?'group':'img'} aria-label={`Rover assembly, view ${turn+1} of 4`}>
      <g transform={`translate(160 86) scale(${scale}) translate(-160 -86)`}>
      <polygon points={[[ -.5,-.5],[4.5,-.5],[4.5,2.5],[-.5,2.5]].map(([x,z])=>point(x,z)).join(' ')}
        fill="#b5c69c" stroke="#91a77c"/>
      {Array.from({length:6},(_,i)=><polyline key={i} points={`${point(i-.5,-.5)} ${point(i-.5,2.5)}`} stroke="#9caf89" fill="none"/>)}
      {Array.from({length:4},(_,i)=><polyline key={i} points={`${point(-.5,i-.5)} ${point(4.5,i-.5)}`} stroke="#9caf89" fill="none"/>)}
      {ordered.map(({p})=>{const [x,y]=project(p.x,p.z,turn);return <g key={`${p.category}-${p.x}-${p.z}`} transform={`translate(${x} ${y})`}
        onClick={onCell?()=>onCell(p.x,p.z):undefined} style={onCell?{cursor:'pointer'}:undefined}>
        <ellipse cy="9" rx="20" ry="6" fill="#536c45" opacity=".25"/>
        <g transform={turn%2?'scale(-1 1)':undefined}><PartArt part={p}/></g>
      </g>;})}
      {onCell && Array.from({length:15},(_,n)=>{
        const x=n%5,z=Math.floor(n/5),here=parts.filter(p=>p.x===x && p.z===z);
        const valid=available?.(x,z)??false, selected=selectedCell?.x===x && selectedCell.z===z;
        const corners=[[x-.5,z-.5],[x+.5,z-.5],[x+.5,z+.5],[x-.5,z+.5]].map(([a,b])=>point(a,b)).join(' ');
        const label=`Position ${x+1}, row ${z+1}: ${here.map(p=>ROVER_PARTS[p.category][p.choice].name).join(', ')||'empty'}${valid?', available':''}`;
        return <polygon key={n} points={corners} role="button" tabIndex={0} aria-label={label} aria-pressed={selected}
          onClick={()=>onCell(x,z)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onCell(x,z);}}}
          fill={selected?'#edc45e':valid?'#edc45e':'transparent'} fillOpacity={selected?.28:valid?.22:0}
          stroke={selected?'#315a3e':valid?'#c39436':editing&&here.length?'#668254':'transparent'} strokeWidth={selected?2.5:1.5}
          className="outline-none focus-visible:stroke-[#315a3e] focus-visible:stroke-[3]"
          style={{cursor:'pointer',pointerEvents:'all'}}><title>{label}</title></polygon>;
      })}
      </g>
    </svg>
    <div className="flex items-center justify-center gap-3 bg-[#c7d5ae] px-2 py-1">
      <button type="button" className="min-h-10 min-w-10 rounded-lg bg-[#e5e9d6] font-bold" aria-label="Rotate view left"
        onClick={()=>setTurn(t=>(t+3)%4)}>↶</button>
      <span className="text-xs font-bold">View {turn+1} / 4</span>
      <button type="button" className="min-h-10 min-w-10 rounded-lg bg-[#e5e9d6] font-bold" aria-label="Rotate view right"
        onClick={()=>setTurn(t=>(t+1)%4)}>↷</button>
    </div>
  </div>;
}
