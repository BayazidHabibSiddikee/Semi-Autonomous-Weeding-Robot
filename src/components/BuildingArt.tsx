import type { BuildingKind } from '../game/sharedFarm';
import irrigationArt from '../assets/building-irrigation.webp';
import harvestArt from '../assets/building-harvest.webp';
import siloArt from '../assets/building-silo.webp';
import workshopArt from '../assets/building-workshop.webp';

const structures: Record<BuildingKind, { art: string; width: number; height: number }> = {
  irrigation: { art: irrigationArt, width: 48, height: 61 },
  harvest: { art: harvestArt, width: 67, height: 56 },
  silo: { art: siloArt, width: 39, height: 68 },
  workshop: { art: workshopArt, width: 67, height: 61 },
};
const finishes: Record<string, string> = {
  original: 'none', leaf: 'hue-rotate(85deg)', ochre: 'hue-rotate(22deg)',
  clay: 'hue-rotate(-14deg)', slate: 'saturate(.4) hue-rotate(165deg)',
};

export function ModuleMark({module}: {module:string}) {
  if(module==='solar') return <g><path d="M-14 4 L-5 -9 L16 -14 L8 1Z" fill="#426b86" stroke="#bdd5d2" strokeWidth="2"/>
    <path d="M-8 0 L12 -5 M-1 -10 L-8 3 M7 -12 L0 2" stroke="#9bbdc7" strokeWidth="1.5"/></g>;
  if(module==='tank') return <g><path d="M-10 -8 V7 Q0 15 10 7 V-8Z" fill="#67969a"/><ellipse cy="-8" rx="10" ry="5" fill="#a3c2bb"/></g>;
  if(module==='conveyor') return <g><path d="M-15 5 L6 -9 L16 -5 L-5 10Z" fill="#596875" stroke="#a8b4a0" strokeWidth="2"/>
    <path d="M-8 4 l5 2 M-1 -1 l5 2 M6 -6 l5 2" stroke="#d1b780" strokeWidth="2"/></g>;
  return <g><path d="M-10 -6 V7 Q0 15 10 7 V-6Z" fill="#788b82"/><ellipse cy="-6" rx="10" ry="5" fill="#b2c0a8"/>
    <path d="M-5 -6 l10 0 M0 -9 v6" stroke="#57665d" strokeWidth="2"/></g>;
}
export default function BuildingArt({kind,paint='original',modules=[]}: {kind:BuildingKind;paint?:string;modules?:string[]}) {
  const { art, width, height } = structures[kind];
  return <g>
    <ellipse cy="18" rx={width * .48} ry="9" fill="#384b30" opacity=".28"/>
    <image href={art} x={-width / 2} y={22 - height} width={width} height={height}
      preserveAspectRatio="xMidYMax meet" style={{ filter: finishes[paint] ?? 'none' }} pointerEvents="none"/>
    {modules.slice(0,2).map((m,i)=><g key={m} transform={m==='solar'?`translate(${i?8:0} ${28-height}) scale(.8)`:
      `translate(${i?width*.38:-width*.38} ${i?12:4}) scale(.85)`}><ModuleMark module={m}/></g>)}
  </g>;
}
