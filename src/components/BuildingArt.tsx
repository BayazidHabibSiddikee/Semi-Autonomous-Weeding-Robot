import { useId } from 'react';
import type { BuildingKind, BlendLot } from '../game/sharedFarm';
import BlendPreview from './BlendPreview';
import irrigationArt from '../assets/building-irrigation.webp';
import harvestArt from '../assets/building-harvest.webp';
import siloArt from '../assets/building-silo.webp';
import workshopArt from '../assets/building-workshop.webp';
import nurseryArt from '../../godot-farm/assets/build-nursery.png';
import nurseryLevel2 from '../../godot-farm/assets/build-nursery-level-2.png';
import nurseryLevel3 from '../../godot-farm/assets/build-nursery-level-3.png';
import seedPress from '../../godot-farm/assets/fitting-seed_press.svg';

const structures: Record<BuildingKind, { art: string; width: number; height: number }> = {
  irrigation: { art: irrigationArt, width: 48, height: 61 },
  harvest: { art: harvestArt, width: 67, height: 56 },
  silo: { art: siloArt, width: 39, height: 68 },
  nursery: { art: nurseryArt, width: 73, height: 65 },
  workshop: { art: workshopArt, width: 67, height: 61 },
};
const finishes: Record<string, string> = {
  original: 'none', leaf: 'hue-rotate(85deg)', ochre: 'hue-rotate(22deg)',
  clay: 'hue-rotate(-14deg)', slate: 'saturate(.4) hue-rotate(165deg)',
};

export function ModuleMark({module}: {module:string}) {
  if(module==='seed_press') return <image href={seedPress} x="-16" y="-16" width="32" height="32" pointerEvents="none"/>;
  if(module==='mixer') return <g stroke="#455b54" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M-13 6 L0 0 13 5 0 12Z" fill="#899b8e"/><path d="M-8 -5 L-8 5 Q0 12 8 5 V-5Z" fill="#6d9294"/>
    <ellipse cy="-5" rx="8" ry="4" fill="#b8cebd"/><path d="M0 -5 V-13 L8 -16 12 -13 5 -10 V-5Z" fill="#d2ab58"/>
  </g>;
  if(module==='packer') return <g stroke="#765638" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M-14 2 L0 -5 14 0 0 8Z" fill="#cba66c"/><path d="M-14 2 V7 L0 13 14 5 V0 L0 8Z" fill="#a17c4e"/>
    <path d="M-7 -5 L0 -9 7 -6 0 -2Z M-7 -5 V1 L0 4 7 0 V-6 L0 -2Z" fill="#e1bc79"/>
    <path d="M0 -9 V-2 L3 2" fill="none"/>
  </g>;
  if(module==='solar') return <g><path d="M-14 4 L-5 -9 L16 -14 L8 1Z" fill="#426b86" stroke="#bdd5d2" strokeWidth="2"/>
    <path d="M-8 0 L12 -5 M-1 -10 L-8 3 M7 -12 L0 2" stroke="#9bbdc7" strokeWidth="1.5"/></g>;
  if(module==='tank') return <g><path d="M-10 -8 V7 Q0 15 10 7 V-8Z" fill="#67969a"/><ellipse cy="-8" rx="10" ry="5" fill="#a3c2bb"/></g>;
  if(module==='conveyor') return <g><path d="M-15 5 L6 -9 L16 -5 L-5 10Z" fill="#596875" stroke="#a8b4a0" strokeWidth="2"/>
    <path d="M-8 4 l5 2 M-1 -1 l5 2 M6 -6 l5 2" stroke="#d1b780" strokeWidth="2"/></g>;
  return <g><path d="M-10 -6 V7 Q0 15 10 7 V-6Z" fill="#788b82"/><ellipse cy="-6" rx="10" ry="5" fill="#b2c0a8"/>
    <path d="M-5 -6 l10 0 M0 -9 v6" stroke="#57665d" strokeWidth="2"/></g>;
}
function UpgradeFittings({kind,level}:{kind:BuildingKind;level:number}) {
  if(level<2 || kind==='nursery') return null;
  const steel='#879a91', edge='#43584c', brass='#d2a951';
  return <g stroke={edge} strokeWidth="1" strokeLinejoin="round" pointerEvents="none">
    {kind==='irrigation' ? <g>
      <path d="M-22 9v-9l7-4 4 2-7 5v8Z" fill={steel}/>
      <circle cx="-20" cy="1" r="3" fill={brass}/>
      {level>=3 && <><path d="M-14 6v-10l5-3 3 2-5 3v8Z" fill={steel}/><circle cx="-9" cy="-6" r="2.5" fill={brass}/></>}
    </g> : kind==='harvest' ? <g>
      <path d="M-31 9l13-8 6 3-13 9Z" fill={steel}/>
      <path d="M-27 8l5 3m0-7 5 3" fill="none"/>
      {level>=3 && <><path d="M15 8l11-5 6 3-11 6Z" fill={steel}/><path d="M19 6l5 3m1-5 4 3" fill="none"/></>}
    </g> : kind==='silo' ? <g>
      <path d="M13 13V-13l4-3 3 2-3 3v23Z" fill={steel}/>
      <path d="M13 1h5m-5 7h5" fill="none"/>
      {level>=3 && <><path d="M-18 9v-8l5-3 5 3v8Z" fill={steel}/><circle cx="-13" cy="4" r="3" fill={brass}/></>}
    </g> : <g>
      <path d="M-31 7l12-7 6 3-12 8Z" fill={steel}/>
      <path d="M-25 4v8m9-10v7" fill="none" strokeWidth="2"/>
      {level>=3 && <><path d="M17 9V-4l5-3 6 3V8l-6 4Z" fill={steel}/><circle cx="23" cy="1" r="3" fill={brass}/></>}
    </g>}
  </g>;
}
export default function BuildingArt({kind,paint='original',modules=[],level=1,stock}: {kind:BuildingKind;paint?:string;modules?:string[];level?:number;stock?:BlendLot[]}) {
  const { art:baseArt, width, height } = structures[kind];
  const art=kind==='nursery' && level>=2 ? (level===2 ? nurseryLevel2 : nurseryLevel3) : baseArt;
  const filterId=`paint-${useId().replace(/[^a-zA-Z0-9_-]/g,'')}`;
  const custom=/^#[0-9a-f]{6}$/i.test(paint);
  const rgb=custom?[1,3,5].map(i=>parseInt(paint.slice(i,i+2),16)/255):[];
  return <g>
    {custom && <defs><filter id={filterId} colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values={rgb.map(c=>`${c*1.5*.2126} ${c*1.5*.7152} ${c*1.5*.0722} 0 0`).join(' ')+' 0 0 0 1 0'}/>
    </filter></defs>}
    <ellipse cy="18" rx={width * .48} ry="9" fill="#384b30" opacity=".28"/>
    {level>=2 && <g pointerEvents="none" stroke="#53604b" strokeWidth="1.2" strokeLinejoin="round">
      <path d={`M${-width*.52} 15 L0 5 ${width*.52} 15 0 26Z`} fill={level>=3?'#aeb4a0':'#aa9c77'}/>
      <path d={`M${-width*.52} 15v3L0 29 0 26Z`} fill="#797657"/>
      <path d={`M0 26L${width*.52} 15v3L0 29Z`} fill="#62674f"/>
      {level>=3 && <path d={`M${-width*.4} 18l6-3 M${width*.3} 20l-5-3 M-7 24l-4-3 M8 24l4-4`}
        fill="none" stroke="#e4d29a" strokeWidth="2"/>}
    </g>}
    <image href={art} x={-width / 2} y={22 - height} width={width} height={height}
      preserveAspectRatio="xMidYMax meet" style={{ filter: custom?`url(#${filterId})`:finishes[paint] ?? 'none' }} pointerEvents="none"/>
    {modules.slice(0,3).map((m,i)=><g key={m} transform={m==='solar'?`translate(${i?8:0} ${28-height}) scale(.8)`:
      `translate(${i===2?0:i===1?width*.38:-width*.38} ${i===2?20:i===1?12:4}) scale(${i===2?'.65':'.85'})`}><ModuleMark module={m}/></g>)}
    <UpgradeFittings kind={kind} level={level}/>
    {level>=3 && <g pointerEvents="none" stroke="#46563e" strokeWidth="1.2" strokeLinejoin="round">
      <path d={`M${width*.47} 15v-21`} fill="none" strokeWidth="2.5"/>
      <path d={`M${width*.47} -6l9 2-3 4 3 3-9-2Z`} fill="#e6b951"/>
      <circle cx={width*.47} cy="-7" r="1.8" fill="#f4d77d"/>
    </g>}
    {kind==='workshop' && stock && stock.length>0 && <g pointerEvents="none">
      <path d="M-20 16l18 8 17-8-18-8Z" fill="#c49b61" stroke="#705133" strokeWidth="1.5"/>
      <path d="M-20 16v5l18 8 17-8v-5l-17 8Z" fill="#92683c" stroke="#705133" strokeWidth="1.5"/>
      {stock.slice(0,3).map((lot,i)=><g key={i} transform={`translate(${-19+i*9} ${3+i*2})`}>
        <BlendPreview mix={lot.mix} pack={lot.pack} label={lot.label} name={lot.name} className="h-5 w-5"/>
      </g>)}
    </g>}
  </g>;
}
