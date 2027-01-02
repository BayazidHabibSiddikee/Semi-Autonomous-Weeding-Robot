import { useEffect, useRef } from 'react';
import { PartArt } from './RoverPreview';
import { deployedRover, type FarmCareer, type FarmWork } from '../game/sharedFarm';

function Machine({career,id}:{career:FarmCareer;id:number}) {
  const rover=deployedRover(career,id);
  if(!rover) return null;
  const parts=rover.assembly.map(p=>({...p,depth:p.x+p.z}))
    .sort((a,b)=>a.depth-b.depth || ['frame','drive','sensor','tool'].indexOf(a.category)-['frame','drive','sensor','tool'].indexOf(b.category));
  return <g pointerEvents="none" aria-hidden="true">
    <ellipse cy="3" rx="15" ry="5" fill="#46563a" opacity=".32"/>
    <g transform="translate(0 -3) scale(.36)">
      {parts.map(p=><g key={`${p.category}-${p.x}-${p.z}`}
        transform={`translate(${(p.x-p.z-1)*24} ${(p.x+p.z-3)*10})`}>
        <PartArt part={p}/>
      </g>)}
    </g>
  </g>;
}

export function parkingSpot(index:number,compact:boolean):[number,number] {
  return [(compact?106:162)+index*(compact?38:42),compact?123:101];
}

export default function ParkedRover({career,id,moving}:{career:FarmCareer;id:number;moving:boolean}) {
  return <g pointerEvents="none" aria-hidden="true">
    <path d="M-23 0 L0 -11 L23 0 L0 12Z" fill="#b39a70" stroke="#796b4e" strokeWidth="1.2"/>
    <path d="M-23 0 L0 12 L23 0" fill="none" stroke="#e4c28c" strokeWidth="1.4"/>
    <g className={moving?'farm-rover-away':undefined}><Machine career={career} id={id}/></g>
  </g>;
}

export type RoverRoute={id:number;work:FarmWork;indices:number[]};

/** Only replay a committed job. Rendering never owns crop or battery state. */
export function RoverTrip({career,route,compact,plotPosition}:{
  career:FarmCareer;route:RoverRoute;compact:boolean;plotPosition:(index:number)=>[number,number];
}) {
  const motion=useRef<SVGAnimateMotionElement>(null);
  const start=parkingSpot(career.fleet_ids.indexOf(route.id),compact);
  const plots=route.indices.map(plotPosition);
  const color={plant:'#bef696',water:'#9ee9ff',harvest:'#ffda70'}[route.work];
  const path=`M${start} L${plots.join(' L')} L${start}`;
  useEffect(()=>{
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) motion.current?.beginElement?.();
  },[path]);
  return <g data-rover-route={route.work} pointerEvents="none" aria-hidden="true">
    <path d={path} fill="none" stroke="#264733" strokeWidth="5" strokeLinejoin="round" opacity=".65"/>
    <path d={path} fill="none" stroke={color} strokeWidth="3" strokeDasharray="7 5"/>
    {plots.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="6" fill={color} stroke="#264733" strokeWidth="2"/>)}
    <g className="farm-rover-trip">
      <animateMotion ref={motion} begin="indefinite" path={path} dur="1.65s" fill="freeze" calcMode="paced"/>
      <g transform="scale(1.6)"><Machine career={career} id={route.id}/></g>
    </g>
  </g>;
}
