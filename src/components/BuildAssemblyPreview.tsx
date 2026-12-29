import React from 'react';
import { SNAP_GRID_PART_CATALOG, type SnapGridBlock, type SnapGridPartId } from '../game/snapGridBuilderEngine';

type Cell = { x: number; y: number; z: number };

/** A lightweight isometric view shared by the guided and manual builders. */
export default function BuildAssemblyPreview({ blocks, next, nextPart }: {
 blocks: SnapGridBlock[]; next: Cell | null; nextPart?: SnapGridPartId;
}) {
 const project = (x:number,y:number,z:number) => ({x:(x-z)*17,y:(x+z)*8-(y-1)*16});
 const points = blocks.map(b=>project(b.gx,b.gy,b.gz));
 if(next) points.push(project(next.x,next.y,next.z));
 const minX = Math.min(0,...points.map(p=>p.x))-25;
 const maxX = Math.max(0,...points.map(p=>p.x))+25;
 const minY = Math.min(0,...points.map(p=>p.y))-16;
 const maxY = Math.max(0,...points.map(p=>p.y))+32;
 const width = Math.max(160,maxX-minX), height = Math.max(90,maxY-minY);
 const viewBox = `${(minX+maxX-width)/2} ${(minY+maxY-height)/2} ${width} ${height}`;
 const nextPoint = next ? project(next.x,next.y,next.z) : null;
 return <figure className="my-3 overflow-hidden rounded-2xl border border-[#bbcea2] bg-[#dfe9cc]">
  <svg viewBox={viewBox} className="h-44 w-full sm:h-52" role="img" aria-label={nextPoint?'Rover assembly with the next attachment highlighted':'Current rover assembly'}>
   {[...blocks].sort((a,b)=>(a.gx+a.gz+a.gy*2)-(b.gx+b.gz+b.gy*2)).map(b=>{
    const p=project(b.gx,b.gy,b.gz);
    return <g key={b.id} transform={`translate(${p.x} ${p.y})`} stroke="#354333" strokeWidth="1">
     <path d="M-17 0 L0 8 L0 24 L-17 16Z" fill="#697b60"/>
     <path d="M0 8 L17 0 L17 16 L0 24Z" fill="#839574"/>
     <path d="M-17 0 L0 -8 L17 0 L0 8Z" fill={SNAP_GRID_PART_CATALOG[b.partId]?.colorHex ?? '#d3a550'}/>
    </g>;
   })}
   {nextPoint && <g transform={`translate(${nextPoint.x} ${nextPoint.y})`} fill="#f4cf71" fillOpacity=".65" stroke="#916018" strokeWidth="1.5" strokeDasharray="3 2">
    <path d="M-17 0 L0 8 L0 24 L-17 16Z"/><path d="M0 8 L17 0 L17 16 L0 24Z"/>
    <path d="M-17 0 L0 -8 L17 0 L0 8Z"/>
   </g>}
  </svg>
  <figcaption className="px-3 pb-2 text-center text-xs font-semibold text-[#52694b]">
   {nextPoint ? `Gold marks the next attachment${nextPart ? ': '+SNAP_GRID_PART_CATALOG[nextPart].shortName : ''}.` : 'Live assembly preview'}
  </figcaption>
 </figure>;
}
