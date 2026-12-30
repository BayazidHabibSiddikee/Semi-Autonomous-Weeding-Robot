import { PartArt } from './RoverPreview';
import { deployedRover, type FarmCareer } from '../game/sharedFarm';

/** Render the actual deployed assembly at a small parking pad beside the barn. */
export default function ParkedRover({career,id}:{career:FarmCareer;id:number}) {
  const rover=deployedRover(career,id);
  if(!rover) return null;
  const parts=rover.assembly.map(p=>({...p,depth:p.x+p.z}))
    .sort((a,b)=>a.depth-b.depth || ['frame','drive','sensor','tool'].indexOf(a.category)-['frame','drive','sensor','tool'].indexOf(b.category));
  return <g pointerEvents="none" aria-hidden="true">
    <path d="M-23 0 L0 -11 L23 0 L0 12Z" fill="#b39a70" stroke="#796b4e" strokeWidth="1.2"/>
    <path d="M-23 0 L0 12 L23 0" fill="none" stroke="#e4c28c" strokeWidth="1.4"/>
    <ellipse cy="3" rx="15" ry="5" fill="#46563a" opacity=".32"/>
    <g transform="translate(0 -3) scale(.36)">
      {parts.map(p=><g key={`${p.category}-${p.x}-${p.z}`}
        transform={`translate(${(p.x-p.z-1)*24} ${(p.x+p.z-3)*10})`}>
        <PartArt part={p}/>
      </g>)}
    </g>
  </g>;
}
