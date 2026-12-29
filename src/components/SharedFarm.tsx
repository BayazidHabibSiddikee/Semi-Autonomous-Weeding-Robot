import { useEffect, useRef, useState } from 'react';
import barnArt from '../assets/farm-barn.webp';
import { isRewardedHintAdConfigured, requestOneHintReward } from '../services/rewardedHintAdService';
import RoverAssembler from './RoverAssembler';
import RoverProgrammer from './RoverProgrammer';
import BuildingArt from './BuildingArt';
import ConstructionArt from './ConstructionArt';
import BuildingOptions from './BuildingOptions';
import { BUILD_MODULES } from '../game/buildingCatalog';
import BlendWorkshop from './BlendWorkshop';
import CropMarket from './CropMarket';
import FarmPath from './FarmPath';
import FarmDock from './FarmDock';
import { FarmGamepadNavigator } from './FarmGamepadNavigator';
import { yardCenter, yardMapPosition, mapYardPosition, yardHalf, yardValid, nearestYard, snapYard, type YardPoint } from '../game/farmYard';
import { GUIDE_STEPS, guideStage, guideTarget } from '../game/farmGuide';
import { isRoverPart, layoutIssue, starterLayout } from '../game/roverLayout';
import { applyFarmAction, BUILDINGS, BUILD_EFFECTS, buildingLevel, upgradeQuote, CROPS, level, LEVELS, PLOT_COSTS, PLOT_LEVELS, REGIONS,
  readShared, resolveShared, sale, upkeep, weather, writeShared, finishProjects, delivery, deliveryOffer, deliveryReady, holdingDelivery, workPlan, roverCanWork, roverWorkQuote, farmExpenses, landUnits,
  type BuildingKind, type FarmAction, type FarmCareer, type FarmWork } from '../game/sharedFarm';

const button = 'min-h-11 rounded-xl bg-[#e5e9d6] px-4 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary = button + ' !bg-[#edc45e]';
const panel = 'rounded-2xl border border-[#c3d0ab] bg-[#f5f0dc] p-4 text-[#203829]';
const nice = (s: string) => s[0].toUpperCase()+s.slice(1);
function Interactive({x,y,label,onClick,onFocus,children}: {x:number;y:number;label:string;onClick:()=>void;onFocus?:()=>void;children:React.ReactNode}) {
  return <g transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={label}
    onClick={onClick} onFocus={onFocus} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick();}}}
    style={{cursor:'pointer'}}>{children}</g>;
}
function CropSprites() {
  return <>
    <g id="farm-seedling">
      <path d="M0 0 Q-1 -7 0 -12" fill="none" stroke="#46723a" strokeWidth="2"/>
      <path d="M0 -5 Q-10 -15 -12 -9 Q-9 -3 0 -5 M0 -8 Q5 -17 11 -14 Q9 -8 0 -8" fill="#78a84e" stroke="#4e7839" strokeWidth="1"/>
    </g>
    <g id="farm-tomato">
      <path d="M0 0 L0 -20 M0 -8 L-7 -15 M0 -12 L7 -19" stroke="#52713a" strokeWidth="2" fill="none"/>
      <path d="M-1 -11 Q-13 -21 -14 -14 Q-10 -8 -1 -11 M0 -17 Q4 -25 12 -23 Q10 -16 0 -17 M-2 -5 Q-10 -12 -12 -7 Q-8 -2 -2 -5" fill="#6c9c42" stroke="#486e32" strokeWidth="1"/>
      <circle cx="-6" cy="-12" r="4.2" fill="#d95132"/><circle cx="6" cy="-17" r="4.3" fill="#e36c39"/>
      <path d="M-8 -14 l2 -1 2 1 M4 -19 l2 -1 2 1" stroke="#f6a258" strokeWidth="1.4" fill="none"/>
    </g>
    <g id="farm-beans">
      <path d="M0 0 Q-3 -10 1 -23 M-1 -8 L-8 -16 M0 -14 L8 -19" stroke="#4d7236" strokeWidth="2" fill="none"/>
      <path d="M-1 -8 Q-14 -10 -13 -18 Q-5 -20 -1 -8 M0 -14 Q7 -26 13 -22 Q12 -15 0 -14 M1 -20 Q-4 -27 -8 -24 Q-7 -18 1 -20" fill="#80a84d" stroke="#54783a" strokeWidth="1"/>
      <path d="M-6 -13 q-4 8 -1 11 M7 -17 q3 8 0 12" stroke="#a9bd59" strokeWidth="3" strokeLinecap="round" fill="none"/>
    </g>
    <g id="farm-rice">
      <path d="M0 0 Q-2 -13 -9 -22 M0 0 Q0 -15 3 -25 M0 0 Q4 -14 11 -21 M0 0 Q-5 -10 -12 -14" stroke="#628540" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
      <path d="M3 -25 q6 1 8 9 M-9 -22 q-3 3 -3 8" stroke="#c7a546" strokeWidth="3" fill="none" strokeLinecap="round"/>
    </g>
  </>;
}
function Plot({state,selected,crop,expandable}: {state:string;selected:boolean;crop:number;expandable:boolean}) {
  const locked=state==='locked';
  if(locked) return <>
    <path d="M-47 0 L0 23 L47 0 L0 -23Z" fill="#91b472" fillOpacity={expandable || selected?'.45':'.15'}
      stroke={selected?'#ffdf75':expandable?'#70935b':'#819f65'} strokeOpacity={expandable || selected?1:.55}
      strokeWidth={selected?4:2} strokeDasharray="5 4"/>
    {expandable ? <g><circle r="10" fill="#d2dd9b" stroke="#66844f" strokeWidth="2"/>
      <path d="M0 -5 v10 M-5 0 h10" stroke="#526e43" strokeWidth="2.5"/></g> :
      <path d="M-18 1 l-3 -5 m3 5 l3 -6 M13 4 l-3 -5 m3 5 l3 -6" stroke="#6d9456" strokeWidth="2" fill="none"/>}
  </>;
  return <>
    <path d="M-49 5 L0 31 L51 5 L47 0 L0 23 L-47 0Z" fill="#415738" opacity=".25"/>
    <path d="M-47 0 L0 23 L47 0 V5 L0 28 L-47 5Z" fill={locked?'#638451':'#6d4931'}/>
    <path d="M-47 0 L0 23 L47 0 L0 -23Z" fill={state==='watered'?'#684a35':'#976b46'}
      stroke={selected?'#ffdf75':locked?'#72945a':'#b28b59'} strokeWidth={selected?5:3}/>
    <path d="M-43 1 L0 23 L43 1" stroke="#d3a577" strokeWidth="1.4" fill="none" opacity=".75"/>
    <path d="M-39 0 L0 19 L39 0" stroke="#b78b5c" strokeWidth="2" fill="none" opacity=".8"/>
    {!locked && [0,1,2].map(row=><g key={row}>
      <path d={`M${-32+row*11} ${-5+row*5} l32 -16`} stroke="#68482e" strokeWidth="3" strokeLinecap="round"/>
      <path d={`M${-32+row*11} ${-7+row*5} l32 -16`} stroke="#ad8053" strokeWidth="1.5" strokeLinecap="round"/>
      {['planted','watered','ripe'].includes(state) && [0,1,2].map(n=><use key={n}
        href={state==='ripe'?`#farm-${['tomato','beans','rice'][crop]??'tomato'}`:'#farm-seedling'}
        transform={`translate(${-29+row*11+n*12} ${-7+row*5-n*6}) scale(${state==='planted'?.55:state==='watered'?.85:.72})`}/>)}
    </g>)}
    {state==='planted' && <path d="M35 -18 q-7 8 -7 12 a7 7 0 0 0 14 0 q0 -4 -7 -12Z" fill="#76b9d3" stroke="#376c83" strokeWidth="2"/>}
    {state==='ripe' && <g><circle cx="35" cy="-12" r="10" fill="#ffdf75" stroke="#805d2f" strokeWidth="2"/>
      <path d="M35 -18 v12 M29 -12 h12" stroke="#805d2f" strokeWidth="2.5"/></g>}
  </>;
}
function Meadow({x,y}: {x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none">
    <path d="M-16 3 l-3 -7 m3 7 l4 -9 M0 0 l-3 -6 m3 6 l4 -8 M12 5 l-2 -6 m2 6 l4 -8" stroke="#688f4b" strokeWidth="2" fill="none" strokeLinecap="round"/>
    <circle cx="-7" cy="-3" r="2.3" fill="#f4d47b"/><circle cx="8" cy="-5" r="2" fill="#f6e8b2"/>
  </g>;
}
function Shrub({x,y,scale=1}: {x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} pointerEvents="none">
    <path d="M-17 1 Q-2 -5 17 0 L26 6 Q4 12 -15 6Z" fill="#547445" opacity=".35"/>
    <path d="M-19 0 Q-20 -8 -12 -9 Q-8 -18 0 -12 Q9 -19 14 -10 Q23 -8 19 0 Q12 7 0 4 Q-11 8 -19 0Z" fill="#527d41"/>
    <path d="M-16 -5 Q-13 -11 -7 -9 Q-3 -15 4 -10 Q12 -14 16 -6 Q8 -4 2 -6 Q-6 -1 -16 -5Z" fill="#759a4d"/>
    <path d="M-8 -8 q4 -4 7 -2 M6 -9 l5 -2" stroke="#a0b96c" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
  </g>;
}
function Fence({x,y,length}: {x:number;y:number;length:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none">
    <path d={`M0 -7 H${length} M0 -1 H${length}`} stroke="#89633f" strokeWidth="4"/>
    <path d={`M0 -9 H${length}`} stroke="#c6a26d" strokeWidth="2"/>
    {Array.from({length:Math.floor(length/18)+1},(_,i)=><path key={i} d={`M${i*18-2} 3 v-17 l3 -3 3 3 v17Z`}
      fill="#aa8051" stroke="#775638" strokeWidth="1.2"/>)}
  </g>;
}
function Pond({x,y}: {x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none">
    <path d="M-35 2 Q-30 -14 -7 -13 Q20 -17 35 -3 Q41 8 18 14 Q-12 20 -33 11Z" fill="#78965c"/>
    <path d="M-30 1 Q-25 -10 -6 -9 Q18 -13 30 -2 Q34 6 15 10 Q-9 14 -28 8Z" fill="#609ca0"/>
    <path d="M-18 1 q9 -5 20 -3 M1 6 q10 -4 19 -3" stroke="#a2c8b5" strokeWidth="2" fill="none" strokeLinecap="round"/>
    <path d="M-28 5 l-4 -14 m4 14 l2 -17 m-1 16 l7 -11 M28 5 l3 -13 m-3 13 l8 -8" stroke="#557c42" strokeWidth="2.5"/>
    <ellipse cx="-8" cy="5" rx="5" ry="2.5" fill="#789d58"/>
  </g>;
}
type Camera={zoom:number;cx:number;cy:number};
type Placement={kind:BuildingKind;paint:string;modules:string[];rotation:number;position:YardPoint;movingSlot?:number};
function homeCamera(width:number,height:number):Camera {return {zoom:1,cx:width/2,cy:height/2};}
function cameraAt(zoom:number,cx:number,cy:number,width:number,height:number):Camera {
  const z=Math.max(1,Math.min(2.5,zoom)), w=width/z,h=height/z;
  return {zoom:z,cx:Math.max(w/2,Math.min(width-w/2,cx)),cy:Math.max(h/2,Math.min(height-h/2,cy))};
}
function Tree({x,y,scale=1}: {x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} pointerEvents="none">
    <path d="M-23 4 Q-5 -5 17 1 L38 13 Q10 20 -19 12Z" fill="#527343" opacity=".38"/>
    <path d="M-5 6 Q-1 -7 -3 -24 L4 -26 Q1 -7 6 6Z" fill="#765238"/>
    <path d="M0 -9 l-11 -10 M1 -12 l11 -11" stroke="#765238" strokeWidth="3"/>
    <path d="M-26 -23 Q-31 -33 -19 -39 Q-17 -51 -4 -48 Q5 -56 15 -47 Q29 -45 28 -33 Q35 -23 21 -17 Q12 -10 1 -16 Q-13 -10 -19 -18Z" fill="#4e7943"/>
    <path d="M-24 -30 Q-28 -38 -16 -43 Q-12 -51 -3 -47 Q6 -53 16 -44 Q27 -42 26 -33 Q18 -28 10 -31 Q1 -23 -8 -30 Q-18 -25 -24 -30Z" fill="#67934e"/>
    <path d="M-15 -41 q5 -6 12 -5 M3 -46 q7 -2 12 3 M-19 -33 q4 -4 9 -4" fill="none" stroke="#91b46a" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M-3 -25 q5 -5 10 -4 M12 -22 q6 0 9 -5" fill="none" stroke="#416b3b" strokeWidth="2" strokeLinecap="round"/>
  </g>;
}
function FarmMap({career,selected,onPlot,onBuilding,placement,onPlacementPoint}: {career:FarmCareer;selected:number;
  onPlot:(i:number)=>void;onBuilding:(i:number)=>void;placement:Placement|null;onPlacementPoint:(p:YardPoint)=>void}) {
  const [camera,setCamera]=useState(()=>homeCamera(620,350));
  const [compact,setCompact]=useState(false);
  const width=compact?440:620,height=compact?450:350;
  const projectYard=(p:[number,number]):[number,number]=>{
    const [x,y]=yardMapPosition(p); return compact ? [160+(x-200)*.73,y*.85+5] : [x,y];
  };
  function plotPosition(i:number):[number,number] {
    const columns=compact?3:4,row=Math.floor(i/columns),col=i%columns;
    return compact ? [85+col*125+(row%2)*5,170+row*70] : [140+col*105+(row%2)*10,163+row*48];
  }
  const container=useRef<HTMLElement>(null);
  const svg=useRef<SVGSVGElement>(null);
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  const dragged=useRef(false);
  const {zoom,cx,cy}=camera, w=width/zoom,h=height/zoom;
  const placing=!!placement;
  function zoomBy(factor:number) {
    setCamera(c=>{const [x,y]=plotPosition(selected);
      return cameraAt(c.zoom*factor,c.zoom===1 && factor>1?x:c.cx,c.zoom===1 && factor>1?y:c.cy,width,height);});
  }
  function focusAt(x:number,y:number) {
    setCamera(c=>{
      const halfW=width/c.zoom/2,halfH=height/c.zoom/2;
      return x<c.cx-halfW+45 || x>c.cx+halfW-45 || y<c.cy-halfH+25 || y>c.cy+halfH-25
        ? cameraAt(c.zoom,x,y,width,height) : c;
    });
  }
  useEffect(()=>{
    const el=container.current; if(!el) return;
    const observer=new ResizeObserver(([entry])=>{
      const next=entry.contentRect.width<560;
      setCompact(next);
    });
    observer.observe(el); return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{setCamera(homeCamera(width,height));},[width,height]);
  useEffect(()=>{
    if(placing) {
      const [x,y]=projectYard([0,-6.25]);
      setCamera(cameraAt(1.6,x,y,width,height));
    } else setCamera(homeCamera(width,height));
  },[placing,width,height]);
  useEffect(()=>{
    const el=svg.current;
    if(!el) return;
    const wheel=(e:WheelEvent)=>{
      if(!e.ctrlKey && zoom===1 && e.deltaY>0) return;
      e.preventDefault();
      const r=el.getBoundingClientRect(), fx=(e.clientX-r.left)/r.width-.5, fy=(e.clientY-r.top)/r.height-.5;
      setCamera(c=>{const next=Math.max(1,Math.min(2.5,c.zoom*Math.exp(-e.deltaY*.002)));
        return cameraAt(next,c.cx+fx*(width/c.zoom-width/next),c.cy+fy*(height/c.zoom-height/next),width,height);});
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[zoom,width,height]);
  return <section ref={container} className="relative overflow-hidden rounded-2xl border border-[#78945f] bg-[#a9c58a]">
    <svg ref={svg} viewBox={`${cx-w/2} ${cy-h/2} ${w} ${h}`} className="block w-full" aria-label="Farm map"
      style={{aspectRatio:`${width} / ${height}`,maxHeight:placing?'min(48vh, 420px)':undefined,touchAction:zoom>1?'none':'pan-y'}}
      onPointerDown={e=>{if(!pointers.current.size) dragged.current=false; pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});}}
      onPointerMove={e=>{
        const old=pointers.current.get(e.pointerId); if(!old) return;
        const before=[...pointers.current.values()];
        pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(zoom===1) return;
        const dx=e.clientX-old.x,dy=e.clientY-old.y;
        if(Math.abs(dx)+Math.abs(dy)<2 && !dragged.current) return;
        dragged.current=true; e.currentTarget.setPointerCapture(e.pointerId);
        const r=e.currentTarget.getBoundingClientRect();
        if(before.length===2) {
          const other=before.find(p=>p!==old)!;
          const start=Math.hypot(old.x-other.x,old.y-other.y), end=Math.hypot(e.clientX-other.x,e.clientY-other.y);
          if(start>4) setCamera(c=>cameraAt(c.zoom*end/start,c.cx,c.cy,width,height));
        } else if(before.length===1) setCamera(c=>cameraAt(c.zoom,c.cx-dx/r.width*width/c.zoom,c.cy-dy/r.height*height/c.zoom,width,height));
      }}
      onPointerUp={e=>{pointers.current.delete(e.pointerId);}}
      onPointerCancel={e=>{pointers.current.delete(e.pointerId);}}
      onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)) pointers.current.delete(e.pointerId);}}
      onClickCapture={e=>{
        if(dragged.current){e.preventDefault();e.stopPropagation();dragged.current=false;return;}
        if(!placement) return;
        e.preventDefault();e.stopPropagation();
        const matrix=e.currentTarget.getScreenCTM();
        if(!matrix || e.detail===0) return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const raw: [number,number]=compact?[(p.x-160)/.73+200,(p.y-5)/.85]:[p.x,p.y];
        const [x,z]=mapYardPosition(raw);
        onPlacementPoint(snapYard(x,z));
      }}>
    <defs>
      <CropSprites/>
      <linearGradient id="farm-grass" x2=".75" y2="1"><stop stopColor="#bad395"/><stop offset="1" stopColor="#91b675"/></linearGradient>
      <pattern id="farm-grass-specks" width="43" height="31" patternUnits="userSpaceOnUse">
        <path d="M5 9 l-2 -3 m2 3 l2 -4 M27 23 l-2 -3 m2 3 l2 -4" stroke="#608c50" strokeWidth="1.2" opacity=".27"/>
        <circle cx="17" cy="15" r="1.1" fill="#d5dfa1"/><circle cx="37" cy="5" r="1" fill="#d5dfa1"/>
      </pattern>
    </defs>
    <rect width={width} height={height} fill="url(#farm-grass)"/>
    <path d={compact?'M0 135 Q80 111 155 145 T440 123 V155 Q285 169 166 157 T0 163Z':
      'M0 121 Q100 105 209 132 T620 118 V145 Q405 157 224 145 T0 150Z'} fill="#a5bd80" opacity=".65"/>
    <path d={compact?'M0 331 Q87 308 185 337 T440 327 V367 Q314 382 188 358 T0 362Z':
      'M0 258 Q93 241 220 269 T620 250 V282 Q431 300 227 286 T0 286Z'} fill="#84a86a" opacity=".35"/>
    <rect width={width} height={height} fill="url(#farm-grass-specks)" pointerEvents="none"/>
    <path d={compact?'M76 100 Q101 128 151 130 L382 121 L392 132 Q248 143 141 144 Q90 139 65 113Z':
      'M130 98 Q157 130 220 136 L576 132 L585 142 Q360 148 210 148 Q150 143 117 111Z'} fill="#c7ab7d" opacity=".85"/>
    <path d={compact?'M0 423 Q115 409 220 426 T440 420 V444 Q325 456 220 446 T0 447Z':
      'M0 302 Q150 288 290 308 T620 300 V330 Q460 347 290 332 T0 333Z'} fill="#c1a377"/>
    <path d={compact?'M0 430 Q115 416 220 433 T440 427':'M0 309 Q150 295 290 315 T620 307'}
      stroke="#d6bb8d" strokeWidth="3" fill="none" opacity=".7"/>
    {(compact?[[20,437],[98,426],[206,438],[317,436],[410,429]]:[[25,318],[92,311],[180,310],[275,319],[367,326],[475,317],[570,312]])
      .map(([x,y])=><g key={x} transform={`translate(${x} ${y})`} pointerEvents="none" fill="#9e805b" opacity=".65">
        <ellipse rx="3" ry="1.4"/><ellipse cx="7" cy="3" rx="2" ry="1"/><ellipse cx="-5" cy="4" rx="1.8" ry="1"/>
      </g>)}
    {(()=>{const back=Number(career.yard_expansions??0)>0?-10.85:-7.8;
      const corners=[[-5.6,back],[5.6,back],[5.6,-4.7],[-5.6,-4.7]] as [number,number][];
      return <polygon points={corners.map(p=>projectYard(p).join(',')).join(' ')} fill={level(career)>=2?'#b3a579':'#a5b57c'} stroke="#8e855b" strokeWidth="2"/>;})()}
    {(compact?[[20,48,.85],[122,46,.8],[385,42,.85],[424,87,.8],[14,310,.65],[425,315,.7]]:
      [[25,50,.9],[75,85,1],[545,50,.85],[594,85,.95],[24,245,.75],[590,260,.8]]).map(([x,y,s])=><Tree key={`${x}-${y}`} x={x} y={y} scale={s}/>)}
    <Pond x={compact?285:445} y={compact?36:35}/>
    {(compact?[[20,120,.8],[408,120,.7],[23,382,1],[48,391,.7],[389,393,.85],[362,402,.65]]:
      [[22,111,.8],[51,116,.65],[594,112,.8],[32,275,.85],[58,284,.65],[562,285,.9],[587,276,.7]])
      .map(([x,y,s])=><Shrub key={`${x}-${y}`} x={x} y={y} scale={s}/>)}
    <g transform={compact?'translate(75 88) scale(.9)':'translate(130 81)'}>
      <path d="M-45 11 L-1 36 L52 12 L39 4 L-4 25Z" fill="#435535" opacity=".3"/>
      <image href={barnArt} x="-46" y="-60" width="92" height="90" preserveAspectRatio="xMidYMax meet" pointerEvents="none"/>
    </g>
    <Fence x={compact?151:220} y={compact?75:76} length={compact?248:350}/>
    {(compact?[[28,145],[411,148],[25,211],[410,267],[23,355],[412,385],[157,285],[279,338],[160,405]]:
      [[26,135],[203,55],[594,134],[24,205],[585,222],[40,325],[305,244],[420,300]]).map(([x,y])=><Meadow key={`${x}-${y}`} x={x} y={y}/>)}
    {[...career.buildings].filter(b=>b.slot!==placement?.movingSlot).sort((a,b)=>yardCenter(a)[1]-yardCenter(b)[1]).map(b=>{
      const building=(b.days_left??0)>0;
      const remaining=Math.max(0,Number(b.ready_at??(Date.now()/1000+(b.days_left??0)*60))-Date.now()/1000);
      const progress=1-remaining/(Math.max(1,Number(b.pending_level??1))*60);
      return <Interactive key={b.slot} x={projectYard(yardCenter(b))[0]} y={projectYard(yardCenter(b))[1]}
        label={`${BUILDINGS[b.kind]?.name ?? 'Building'}${building?', under construction':''}`} onClick={()=>onBuilding(b.slot)} onFocus={()=>focusAt(...projectYard(yardCenter(b)))}>
        <rect x="-31" y="-57" width="62" height="81" rx="5" fill="transparent" pointerEvents="all"/>
        <g transform={`scale(${b.rotation%2?-1:1} 1)`}>
          {(!building || b.level>0) && <BuildingArt kind={b.kind} paint={b.paint} modules={b.modules}/>}
        </g>
        {building && <ConstructionArt progress={progress} remaining={remaining} upgrade={b.level>0}/>}
      </Interactive>;
    })}
    {career.plots.map((state,i)=>{
      const [x,y]=plotPosition(i);
      return <Interactive key={i} x={x} y={y}
        label={`Plot ${i+1}: ${state}`} onClick={()=>onPlot(i)} onFocus={()=>focusAt(x,y)}>
        <Plot state={state} selected={selected===i} crop={career.plot_crops[i]} expandable={i===career.plots.indexOf('locked')}/>
        {state!=='locked' && <text y="5" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#fff7d9" stroke="#445536" strokeWidth="3" paintOrder="stroke">{i+1}</text>}
      </Interactive>;
    })}
    {placement && (()=>{
      const {position,rotation}=placement, [x,z]=position, [hx,hz]=yardHalf(rotation);
      const valid=yardValid(position,rotation,career.buildings,Number(career.yard_expansions??0)>0,placement.movingSlot??-1);
      const outline=([[x-hx,z-hz],[x+hx,z-hz],[x+hx,z+hz],[x-hx,z+hz]] as YardPoint[])
        .map(p=>projectYard(p).join(',')).join(' ');
      const [px,py]=projectYard(position);
      return <g pointerEvents="none" opacity=".9">
        <polygon points={outline} fill={valid?'#c9db88':'#ce6850'} fillOpacity=".55" stroke={valid?'#ffdf75':'#9f3029'} strokeWidth="3" strokeDasharray="5 3"/>
        <g transform={`translate(${px} ${py}) scale(${rotation%2?-1:1} 1)`}><BuildingArt kind={placement.kind} paint={placement.paint} modules={placement.modules}/></g>
      </g>;
    })()}
    </svg>
    <div className="flex items-center gap-1 bg-[#243c30] px-2 text-[#fff1c6]">
      <span className="mr-auto text-xs font-semibold">{zoom>1?'Drag to explore':'Zoom to explore'}</span>
      <button className="min-h-10 min-w-10 rounded-lg font-black disabled:opacity-40" aria-label="Zoom out" disabled={zoom<=1} onClick={()=>zoomBy(1/1.4)}>−</button>
      <button className="min-h-10 min-w-10 rounded-lg text-sm font-bold" aria-label="Reset farm view" onClick={()=>setCamera(homeCamera(width,height))}>{Math.round(zoom*100)}%</button>
      <button className="min-h-10 min-w-10 rounded-lg font-black disabled:opacity-40" aria-label="Zoom in" disabled={zoom>=2.5} onClick={()=>zoomBy(1.4)}>+</button>
    </div>
  </section>;
}
function recommended(c:FarmCareer, selected:number): number {
  if (c.crates && !holdingDelivery(c)) return selected;
  for (const s of ['ripe','planted','watered','empty']) {
    const i=c.plots.indexOf(s); if(i>=0) return i;
  }
  return selected;
}
export default function SharedFarm({onPlay3D,onLearn,onLegacy}: {onPlay3D:()=>void;onLearn:()=>void;onLegacy:()=>void}) {
  const [save,setSave]=useState(readShared);
  const [selected,setSelected]=useState(()=>recommended(save.data,0));
  const [sheet,setSheet]=useState<'build'|'customize'|'rover'|'program'|'blends'|'market'|'path'|'office'|'guide'|'menu'|null>(null);
  const [kind,setKind]=useState<BuildingKind>('irrigation');
  const [paint,setPaint]=useState('original');
  const [parts,setParts]=useState<string[]>([]);
  const [buildRotation,setBuildRotation]=useState(0);
  const [buildStep,setBuildStep]=useState<'choose'|'place'>('choose');
  const [placement,setPlacement]=useState<Placement|null>(null);
  const [planName,setPlanName]=useState('');
  const [notice,setNotice]=useState('');
  const [hint,setHint]=useState('');
  const [adBusy,setAdBusy]=useState(false);
  const [tick,setTick]=useState(0);
  const [buildingSlot,setBuildingSlot]=useState<number|null>(null);
  const [legacyAvailable]=useState(()=>{try{return !!localStorage.getItem('agrifarma_career_state_v1');}catch{return false;}});
  const dialog=useRef<HTMLDialogElement>(null);
  const actionPanel=useRef<HTMLElement>(null);
  const mapPanel=useRef<HTMLDivElement>(null);
  const mainPanel=useRef<HTMLElement>(null);
  const c=save.data;
  // Time based construction is displayed without loading the 3D engine.
  const view=structuredClone(c); finishProjects(view);
  useEffect(()=>{
    const refresh=()=>setSave(readShared());
    window.addEventListener('storage',refresh);
    return ()=>window.removeEventListener('storage',refresh);
  },[]);
  useEffect(()=>{
    // Refresh only when a construction countdown changes.
    const now=Date.now();
    const waits=c.buildings.flatMap(b=>{
      const remaining=(Number(b.ready_at??0)*1000)-now;
      if(!(Number(b.days_left??0)>0) || remaining<=0) return [];
      return [remaining%60000 || 60000];
    });
    if(!waits.length) return;
    const timer=window.setTimeout(()=>setTick(n=>n+1),Math.min(15000,...waits)+30);
    const resume=()=>{if(document.visibilityState==='visible') setTick(n=>n+1);};
    document.addEventListener('visibilitychange',resume);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[c.buildings,tick]);
  useEffect(()=>{
    if(sheet==='build') setBuildStep('choose');
    if(sheet && !dialog.current?.open) dialog.current?.showModal();
    if(!sheet && dialog.current?.open) dialog.current?.close();
  },[sheet]);
  function act(action:FarmAction): boolean {
    const result=applyFarmAction(c,action);
    setNotice(result.message);
    if(!result.changed) return false;
    if(!writeShared(save,result.data)) {setSave(readShared());setNotice('The save changed in another tab. Review it before continuing.');return false;}
    setSave(readShared());
    if(action.type!=='crop') setSelected(recommended(result.data,selected));
    return true;
  }
  function openRover() {
    if(guideStage(c)===6 && !save.conflict && save.available) act({type:'guideStudio'});
    setNotice('');setSheet('rover');
  }
  function resolve(useLight:boolean) {
    try {resolveShared(useLight);setSave(readShared());setNotice('Save choice applied.');}
    catch {setNotice('Browser storage is unavailable.');}
  }
  function beginPlacement(draft={kind,paint,modules:parts,rotation:buildRotation}) {
    if(view.buildings.length>=4+2*Number(c.yard_expansions??0)) {setNotice('The yard is full. Expand it first.');return;}
    const position=nearestYard(view.buildings,Number(c.yard_expansions??0)>0,draft.rotation);
    if(!position) {setNotice('The yard is full. Expand it or move a building first.');return;}
    setKind(draft.kind);setPaint(draft.paint);setParts([...draft.modules]);setBuildRotation(draft.rotation);
    setPlacement({...draft,modules:[...draft.modules],position});
    setSheet(null);setNotice('');
    window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));
  }
  function beginMove() {
    if(!selectedBuilding) return;
    const b=selectedBuilding;
    setPlacement({kind:b.kind,paint:b.paint,modules:b.modules??[],rotation:b.rotation,position:yardCenter(b),movingSlot:b.slot});
    setSheet(null);setNotice('');
    window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));
  }
  function movePlacement(dx:number,dz:number) {
    setPlacement(p=>p ? {...p,position:snapYard(p.position[0]+dx*.5,p.position[1]+dz*.5)} : p);
  }
  const state=c.plots[selected] ?? 'empty';
  const readyLevel=level(c)<7 && c.sales>=LEVELS[level(c)];
  const rank=level(c), goal=rank<7?LEVELS[rank]:LEVELS[6], start=LEVELS[rank-1]??0;
  const progress=rank===7?100:Math.max(0,Math.min(100,(c.sales-start)/(goal-start)*100));
  const guide=guideStage(c);
  const guideTitle=guide===3 && !c.plots.includes('ripe') ?
    (c.plots.includes('planted')?'Water the crop':'Advance until crops ripen') :
    guide===5 && readyLevel ? 'Level up to expand' : GUIDE_STEPS[guide]?.[0];
  function showGuideStep() {
    if(guide===6) {openRover();return;}
    if(guide===7) {
      if(c.designs.some(d=>d.assembly.length>0)) {setNotice('');setSheet('program');} else openRover();
      return;
    }
    const target=guideTarget(c,guide);
    if(target>=0) setSelected(target);
    setNotice('');setHint('');actionPanel.current?.scrollIntoView({block:'center'});
  }
  const nextLocked=c.plots.indexOf('locked');
  const q=sale(c);
  const order=delivery(c);
  const seedCost = [4,6,5][c.selected_crop] * ([1,2,4,8,16,32,64,96,128,160,192,224][selected] ?? 1);
  let action:FarmAction={type:'day'};
  let actionText='Advance day';
  if(readyLevel) {action={type:'level'};actionText=`Level up · ${level(c)+1}`;}
  else if(deliveryReady(c)) {action={type:'deliver'};actionText='Deliver crop order';}
  else if(c.crates>0 && !holdingDelivery(c)) {action={type:'sell'};actionText=`Sell ${c.crates} crates · +${q.net} coins`;}
  else if(state==='empty') {action={type:'plant',index:selected};actionText=`Plant ${CROPS[c.selected_crop]} · ${seedCost} coins`;}
  else if(state==='planted') {action={type:'water',index:selected};actionText='Water plot';}
  else if(state==='ripe') {action={type:'harvest',index:selected};actionText='Harvest crop';}
  else if(state==='locked' && selected===nextLocked) {action={type:'expand',index:selected};actionText=`Expand · ${PLOT_COSTS[selected]} coins`;}
  else if(state==='locked') {action={type:'day'};actionText=nextLocked>=0?`Select plot ${nextLocked+1}`:'All plots open';}
  const stranded=c.coins<5 && c.crates===0 && !c.plots.some(p=>['planted','watered','ripe'].includes(p));
  const tasks=(['harvest','water','plant'] as FarmWork[]).map(work=>({work,...workPlan(c,work)})).filter(t=>t.indices.length>=2);
  const marketAction=['level','sell','deliver'].includes(action.type);
  function tapPlot(i:number) {
    setHint(''); setNotice(''); setSelected(i);
    if(c.plots[i]==='planted') {act({type:'water',index:i});return;}
    if(c.plots[i]==='ripe') {act({type:'harvest',index:i});return;}
    if(i===selected && c.plots[i]==='empty' && !save.conflict && save.available) act({type:'plant',index:i});
  }
  const disabled = !save.available || save.conflict || (!stranded && (
    (action.type==='plant' && c.coins<seedCost) ||
    (action.type==='expand' && (c.coins<PLOT_COSTS[selected] || level(c)<PLOT_LEVELS[selected] || c.sales<1))));
  const hintKey = c.crates && !holdingDelivery(c) ? 'sell' : `plot_${selected}_${state}`;
  const hintUnlocked=Array.isArray(c.hints) && (c.hints as string[]).includes(hintKey);
  const hintAdsReady=isRewardedHintAdConfigured();
  async function getHint() {
    const hints=Array.isArray(c.hints)?c.hints as string[]:[];
    const text=c.crates && !holdingDelivery(c)?'Sell stored crates using the main action.':state==='locked'?'Expand plots in order after selling crops and reaching the required level.':
      state==='empty'?'Plant seeds, water the plot, then advance the day.':state==='planted'?'Water the plot, then advance the day.':
      state==='watered'?'Advance the day to grow the crop. Upkeep is charged.':'Harvest the ripe crop, then sell your crates.';
    if(hints.includes(hintKey)){setHint(text);return;}
    setAdBusy(true);setNotice('');
    try {
      await requestOneHintReward();
      const updated={...c,hints:[...hints,hintKey]};
      if(writeShared(save,updated)){setSave(readShared());setHint(text);}
      else setNotice('Save changed. Reopen the hint to try again.');
    } catch {setNotice('Rewarded ad unavailable. You can keep farming without it.');}
    finally {setAdBusy(false);}
  }
  const selectedBuilding=view.buildings.find(b=>b.slot===buildingSlot);
  const selectedUpgrade=selectedBuilding ? upgradeQuote(view,selectedBuilding) : null;
  const selectedParts=selectedBuilding?.modules??(typeof selectedBuilding?.module==='string' && selectedBuilding.module?[selectedBuilding.module]:[]);
  let otherSave: Partial<FarmCareer> = {};
  if(save.conflict && save.snapshot) {try {otherSave=JSON.parse(save.snapshot) as Partial<FarmCareer>;} catch { /* Keep the comparison unavailable. */ }}
  const activeDesign=c.designs.find(d=>d.id===c.active_design_id);
  const editable=activeDesign && activeDesign.assembly.length>0 && !activeDesign.verified &&
    !c.fleet_ids.includes(activeDesign.id) && !c.fleet_snapshots[String(activeDesign.id)] && !layoutIssue(activeDesign.assembly)
    ? activeDesign : undefined;
  return <main ref={mainPanel} className="min-h-0 flex-1 overflow-auto scroll-pb-20 bg-[#e8edd7] p-2 sm:p-4">
    <FarmGamepadNavigator root={mainPanel}/>
    <div className="mx-auto flex min-h-full max-w-[1050px] flex-col gap-3">
      <header className="flex items-center gap-2 rounded-2xl bg-[#243c30] p-3 text-[#fff1c6]">
        <div className="mr-auto"><h1 className="text-xl font-black leading-tight">AgriFarma</h1>
          <button className="block text-left text-xs font-bold" onClick={()=>{setNotice('');setSheet('path');}} aria-label={`Level ${rank}, day ${c.day}. Open farm path`}>
            Level {rank} · Day {c.day}
            <span className="mt-1 block h-1.5 w-full rounded-full bg-[#536a56]" role="progressbar" aria-label="Level progress" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full bg-[#edc45e]" style={{width:`${progress}%`}}/>
            </span>
          </button></div>
        <span className="rounded-lg bg-[#edc45e] px-3 py-1 font-black text-[#203829]">{c.coins} coins</span>
        <button className={button} onClick={()=>setSheet('menu')}>Menu</button>
      </header>
      {save.conflict && <section role="alert" className={panel}>
        <p className="font-bold">Two farm saves changed independently. Choose which to keep.</p>
        <p className="text-sm">Lightweight: day {c.day}, {c.coins} coins · 3D: {otherSave.day ? `day ${otherSave.day}, ${otherSave.coins} coins` : 'unavailable'}</p>
        <p className="text-sm">The other save will be replaced.</p>
        <div className="mt-2 flex flex-wrap gap-2"><button className={primary} onClick={()=>resolve(true)}>Keep lightweight save</button>
          <button className={button} onClick={()=>resolve(false)}>Keep 3D save</button></div>
      </section>}
      {!save.available && <p role="alert" className={panel}>Browser storage is unavailable. Enable it to save and play.</p>}
      {guide<GUIDE_STEPS.length && !c.lesson_hidden && <section className="flex items-center gap-3 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829]" aria-label="Farm guide">
        <div className="min-w-0 flex-1"><button className="text-left text-xs font-bold text-[#536444] underline" onClick={()=>setSheet('guide')}>Farm guide · {guide+1}/{GUIDE_STEPS.length}</button>
          <p className="font-black leading-tight">{guideTitle}</p></div>
        <button className={primary} disabled={save.conflict || !save.available} onClick={showGuideStep}>{guide===6?'Open studio':guide===7?'Continue':'Show me'}</button>
      </section>}
      {legacyAvailable && !save.snapshot && !save.pending && <section className={panel}>
        <p>Your previous lightweight village is available in its original save.</p>
        <button className={button} onClick={onLegacy}>Open previous village</button>
      </section>}
      <div ref={mapPanel} className="min-w-0"><FarmMap career={view} selected={selected} placement={placement}
        onPlacementPoint={position=>setPlacement(p=>p?{...p,position}:p)}
        onPlot={i=>{if(!save.conflict && save.available) tapPlot(i);}} onBuilding={slot=>{setBuildingSlot(slot);setSheet('build');}}/></div>
      {placement ? (()=>{
        const moving=placement.movingSlot!==undefined;
        const cost=moving?0:BUILDINGS[placement.kind].cost+placement.modules.reduce((n,m)=>n+(BUILD_MODULES[placement.kind][m]?.cost??0),0);
        const valid=yardValid(placement.position,placement.rotation,view.buildings,Number(c.yard_expansions??0)>0,placement.movingSlot??-1);
        return <section className="sticky bottom-0 z-[9] grid gap-2 rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg" aria-label="Place building on farm">
          <div className="flex items-center gap-2"><h2 className="min-w-0 flex-1 text-lg font-black">{moving?'Move':'Place'} {BUILDINGS[placement.kind].name}</h2>
            <button className={primary} disabled={!valid || c.coins<cost || save.conflict || !save.available} onClick={()=>{
              const action:FarmAction=placement.movingSlot!==undefined
                ? {type:'move',slot:placement.movingSlot,position:placement.position,rotation:placement.rotation}
                : {type:'build',kind:placement.kind,paint:placement.paint,modules:placement.modules,position:placement.position,rotation:placement.rotation};
              if(act(action)) setPlacement(null);
            }}>{moving?'Confirm move':`Build · ${cost} coins`}</button></div>
          <div className="flex items-center gap-2"><p role="status" className="flex-1 text-sm">{!valid?'Choose a clear yard spot.':c.coins<cost?'Not enough coins.':'Tap the yard to position the preview.'}</p>
            <button className={button} onClick={()=>setPlacement(p=>p?{...p,rotation:(p.rotation+1)%4}:p)}>Rotate</button></div>
          <details><summary className="cursor-pointer text-sm font-bold">Position and options</summary>
          <div className="mt-2 grid max-h-[40vh] gap-2 overflow-auto">
          <div className="flex flex-wrap gap-2">
            <button className={button} aria-label="Move left" onClick={()=>movePlacement(-1,0)}>←</button>
            <button className={button} aria-label="Move back" onClick={()=>movePlacement(0,-1)}>↑</button>
            <button className={button} aria-label="Move forward" onClick={()=>movePlacement(0,1)}>↓</button>
            <button className={button} aria-label="Move right" onClick={()=>movePlacement(1,0)}>→</button>
          </div>
          {!moving && <BuildingOptions kind={placement.kind} paint={placement.paint} parts={placement.modules} coins={c.coins}
            disabled={false} onPaint={paint=>setPlacement(p=>p?{...p,paint}:p)}
            onToggle={m=>setPlacement(p=>p?{...p,modules:p.modules.includes(m)?p.modules.filter(x=>x!==m):[...p.modules,m]}:p)}/>}
          </div></details>
          <button className="justify-self-start text-sm font-bold underline" onClick={()=>{setBuildingSlot(placement.movingSlot??null);setPlacement(null);setSheet('build');}}>Cancel</button>
        </section>;
      })() :
      <section ref={actionPanel} className="sticky z-[9] min-w-0 rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg"
        style={{bottom:'calc(70px + env(safe-area-inset-bottom, 0px))'}} aria-label="Current farm action">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-base font-black leading-tight sm:text-xl">{marketAction?'Farm market':`Plot ${selected+1} · ${nice(state)}`}</h2>
          <button data-gamepad-initial-focus className={primary+' shrink-0 text-sm sm:text-base'} disabled={disabled || (state==='locked' && nextLocked<0)}
            onClick={()=>{if(state==='locked' && selected!==nextLocked && !marketAction){setSelected(nextLocked);setNotice('');return;}
              act(stranded?{type:'recover'}:action);}}>{stranded?'Claim supplies · +12':actionText}</button>
        </div>
        {(notice || state==='locked' || state==='watered') && <p className="mt-1 text-sm" role="status">{notice || (state==='locked' ? `Level ${PLOT_LEVELS[selected]} · ${PLOT_COSTS[selected]} coins. Open plots in order.` : 'Advance the day to grow your crop.')}</p>}
        {order && <p className="mt-1 text-sm font-semibold">Order: {c.crop_stock[String(order.crop)]??0}/{order.units} {CROPS[order.crop]} · due day {order.due}</p>}
        {((!marketAction && state==='empty') || hintUnlocked || hintAdsReady || c.crates>0 || tasks.length>0 || c.fleet_ids.length>0 || hint) && <details className="mt-1">
          <summary className="cursor-pointer text-sm font-bold text-[#536444]">Farm options</summary>
          <div className="mt-2 grid max-h-[45vh] gap-2 overflow-auto">
            {!marketAction && state==='empty' && <label className="flex items-center gap-2">Seeds
              <select className={button} value={c.selected_crop} onChange={e=>act({type:'crop',crop:Number(e.target.value)})}>
                {CROPS.map((name,i)=><option key={name} value={i} disabled={level(c)<i+1}>{name}{level(c)<i+1?' · locked':''}</option>)}
              </select></label>}
            {(hintUnlocked || hintAdsReady) && <button className={button} disabled={adBusy || save.conflict || !save.available}
              onClick={()=>void getHint()}>{adBusy?'Opening ad…':hintUnlocked?'Show hint':'Watch ad · 1 hint'}</button>}
            {c.crates>0 && <button className={button} onClick={()=>{setNotice('');setSheet('market');}}>Open crop market</button>}
            {tasks.length>0 && <div className="flex flex-wrap gap-2" aria-label="Farm tasks">
              {tasks.map(t=><button key={t.work} className={button} disabled={!save.available || save.conflict}
                onClick={()=>{setHint('');act({type:'work',work:t.work});}}>
                {{harvest:'Harvest',water:'Water',plant:'Plant'}[t.work]} {t.indices.length} plots{t.cost?` · ${t.cost} coins`:''}
              </button>)}
            </div>}
            {c.fleet_ids.length>0 && <details className="rounded-xl bg-[#e0e8c8] p-3">
              <summary className="cursor-pointer font-bold">Send a rover</summary>
              <p className="mt-2 text-xs">Rovers programmed for daily work also run when you advance the day.</p>
              <div className="mt-2 grid gap-2">{c.fleet_ids.flatMap(id=>(['plant','water','harvest'] as FarmWork[])
                .filter(work=>roverCanWork(c,id,work) && workPlan(c,work).indices.length>0)
                .map(work=>{const quote=roverWorkQuote(c,id,work);return <div key={`${id}-${work}`}>
                  <button className={button+' w-full'} disabled={save.conflict || !save.available || !quote.indices.length}
                    onClick={()=>act({type:'roverWork',id,work})}>
                    {c.designs.find(d=>d.id===id)?.name ?? 'Rover'} · {nice(work)}</button>
                  <p className="mt-1 text-xs">{quote.reason || `${quote.indices.length} plots · ${quote.fuelCost} fuel coins${quote.seedCost?` · ${quote.seedCost} seed coins`:''} · ~${quote.seconds}s route`}</p>
                </div>; }))}</div>
              {!c.fleet_ids.some(id=>(['plant','water','harvest'] as FarmWork[]).some(w=>roverCanWork(c,id,w) && workPlan(c,w).indices.length>0)) &&
                <p className="mt-2 text-sm">No matching plots are ready.</p>}
            </details>}
            {hint && <p className="rounded-lg bg-[#e0e8c8] p-3" role="status">{hint}</p>}
          </div>
        </details>}
      </section>}
      {!placement && <FarmDock crates={c.crates} onSelect={destination=>{
        setNotice('');setHint('');
        if(destination==='farm') mainPanel.current?.scrollTo({top:0});
        else if(destination==='build') {setBuildingSlot(null);setSheet('build');}
        else if(destination==='market') setSheet('market');
        else openRover();
      }}/>}
      <dialog ref={dialog} onClose={()=>{setSheet(null);setBuildingSlot(null);}} className="m-auto max-h-[85vh] w-[min(94vw,540px)] overflow-auto rounded-2xl bg-[#f5f0dc] p-5 text-[#203829] backdrop:bg-black/50">
        <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto text-xl font-black">{sheet==='build'?'Farm buildings':sheet==='customize'?'Customize building':sheet==='rover'?'Design a rover':sheet==='program'?'Rover behavior':sheet==='blends'?'Produce workshop':sheet==='market'?'Crop market':sheet==='path'?'Farm path':sheet==='guide'?'Farm guide':sheet==='office'?'Farm office':'Farm menu'}</h2>
          <button className={button} onClick={()=>setSheet(null)}>Close</button></div>
        {sheet==='menu' && <div className="grid gap-2">
          <button className={primary} onClick={onPlay3D}>Open 3D farm</button>
          <button className={button} onClick={openRover}>Robot studio</button>
          <button className={button} onClick={()=>setSheet('program')}>Rover programs</button>
          <button className={button} onClick={()=>setSheet('blends')}>Produce workshop</button>
          <button className={button} onClick={()=>setSheet('market')}>Crop market</button>
          <button className={button} onClick={()=>setSheet('path')}>Farm path</button>
          <button className={button} onClick={()=>setSheet('office')}>Farm office</button>
          <button className={button} onClick={()=>setSheet('guide')}>Farm guide</button>
          <button className={button} onClick={onLearn}>Learning library</button>
          <details className="rounded-xl bg-[#e0e8c8] p-3">
            <summary className="cursor-pointer font-bold">Controller controls</summary>
            <p className="mt-2 text-sm">Use the stick or D-pad to move focus. A selects and B closes a menu. Move through seed choices with left and right.</p>
          </details>
          <button className={button} onClick={onLegacy}>Previous lightweight village</button>
        </div>}
        {sheet==='market' && <CropMarket career={view} disabled={save.conflict || !save.available}
          onSell={units=>act({type:'marketSell',units})}/>}
        {sheet==='path' && <FarmPath career={view} disabled={save.conflict || !save.available}
          onLevel={()=>act({type:'level'})} onMarket={()=>setSheet('market')}
          onBuild={()=>{setBuildingSlot(null);setKind('irrigation');setParts([]);setSheet('build');}}
          onPlot={i=>{setSelected(i);setNotice('');setSheet(null);window.requestAnimationFrame(()=>actionPanel.current?.scrollIntoView({block:'nearest'}));}}/>}
        {sheet==='guide' && <div className="grid gap-3">
          {GUIDE_STEPS.map(([title,detail],i)=><div key={title} className={'rounded-xl p-3 '+(i===guide?'bg-[#dce8bc]':'bg-[#e9e8d5]')}>
            <p className="font-black">{i<guide?'✓':i+1}. {title}</p>{i===guide && <p className="mt-1 text-sm">{detail}</p>}
          </div>)}
          {guide<GUIDE_STEPS.length && <button className={primary} disabled={save.conflict || !save.available} onClick={()=>{
            if(act({type:'guideVisibility',hidden:!c.lesson_hidden})) setSheet(null);
          }}>{c.lesson_hidden?'Show guide':'Hide guide'}</button>}
        </div>}
        {sheet==='office' && <div className="grid gap-3">
          <label>Region <select className={button} value={c.region} disabled={c.day!==1 || c.sales>0 || c.crates>0 || c.plots.filter(p=>p==='empty').length!==1 || c.designs.some(d=>d.assembly.length>0)} onChange={e=>act({type:'region',region:e.target.value})}>{REGIONS.map(r=><option key={r}>{r}</option>)}</select></label>
          <p>Day {c.day} · {['Clear','Rain','Hot and dry'][weather(c)]} · Upkeep {upkeep(c)} coins</p>
          <p>Debt {c.debt} · Sold {c.sales} crates</p>
          <p>Farm area · {landUnits(c)*.25} ha</p>
          <div className="rounded-xl bg-[#e0e8c8] p-3 text-sm">
            <p className="font-black">Farm expenses</p>
            <p>Today’s upkeep · {farmExpenses(c).today} coins</p>
            <p>Daily · {farmExpenses(c).daily} coins</p>
            <p>Monthly · +{farmExpenses(c).monthly} coins on day {farmExpenses(c).nextMonthly}</p>
            <p>Crop sales tax · {farmExpenses(c).tax}%</p>
          </div>
          <p>Next level: {level(c)<7?`${c.sales}/${LEVELS[level(c)]} crates`:'Maximum level'}</p>
          <button className={button} disabled={save.conflict} onClick={()=>act({type:'day'})}>Advance day</button>
          {order ? <button className={button} disabled={save.conflict} onClick={()=>act({type:'cancel'})}>Cancel crop order</button> : level(c)>=2 && c.day>=Number(c.delivery_next_day??1) && <fieldset className="grid gap-2">
            <legend className="font-bold">Crop orders</legend>
            {CROPS.map((name,i)=>{const offer=deliveryOffer(c,i);return <button key={name} className={button} disabled={save.conflict || level(c)<i+1} onClick={()=>act({type:'offer',crop:i})}>
              {name} · {offer.units} crates · due day {offer.due}</button>;})}
          </fieldset>}
        </div>}
        {sheet==='blends' && (buildingLevel(view,'workshop')>0 ?
          <BlendWorkshop career={view} disabled={save.conflict || !save.available} onAction={act}/> :
          <div className="grid gap-3"><svg viewBox="-45 -52 90 82" className="mx-auto h-24 w-28" aria-hidden="true"><BuildingArt kind="workshop"/></svg>
            <p>Build a produce workshop to mix crops into products and sell batches.</p>
            <p className="text-sm">Level 3 · 90 coins</p>
            <button className={primary} disabled={level(c)<3} onClick={()=>{setBuildingSlot(null);beginPlacement({kind:'workshop',paint:'original',modules:[],rotation:0});}}>
              {level(c)<3?'Unlock at level 3':'Build workshop'}</button></div>)}
        {sheet==='build' && <div className="grid gap-3">
          {selectedBuilding && <div className={panel}>
            <svg viewBox="-50 -56 100 86" className="mx-auto h-20 w-24" aria-hidden="true"><BuildingArt kind={selectedBuilding.kind} paint={selectedBuilding.paint} modules={selectedBuilding.modules}/></svg>
            <strong>{BUILDINGS[selectedBuilding.kind]?.name} · Level {selectedBuilding.level}</strong>
            <p>{(selectedBuilding.days_left??0)>0?`Construction · ${selectedBuilding.days_left} days`:'Ready'}</p>
            {selectedBuilding.level>0 && <p className="text-sm">{BUILD_EFFECTS[selectedBuilding.kind][selectedBuilding.level-1]}</p>}
            {selectedUpgrade && <p className="mt-2 text-sm">Next upgrade: {selectedUpgrade.effect} · {selectedUpgrade.cost} coins
              {!selectedUpgrade.unlocked && ` · Farm level ${selectedUpgrade.required}`}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={button} disabled={save.conflict || !save.available || !selectedUpgrade?.unlocked || !selectedUpgrade.affordable}
                onClick={()=>act({type:'upgrade',slot:selectedBuilding.slot})}>
                {selectedUpgrade ? `Upgrade · ${selectedUpgrade.cost} coins` : selectedBuilding.level>=3?'Max level':'Under construction'}</button>
              <button className={button} disabled={save.conflict || !save.available} onClick={beginMove}>Move or rotate</button>
              <button className={button} disabled={save.conflict || (selectedBuilding.days_left??0)>0 || selectedBuilding.level<1}
                onClick={()=>{setPlanName('');setNotice('');setSheet('customize');}}>Customize</button>
              {selectedBuilding.kind==='workshop' && selectedBuilding.level>0 && <button className={primary} onClick={()=>setSheet('blends')}>Make products</button>}
              <button className={button} onClick={()=>{setBuildingSlot(null);setBuildStep('choose');}}>Build another</button>
            </div>
          </div>}
          {!selectedBuilding && buildStep==='choose' && <>
          <p className="text-sm">Choose a building for your farm. You can place it and add optional parts next.</p>
          {!!c.build_plans?.length && <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">Saved building plans</summary>
            <div className="mt-2 grid gap-2">{c.build_plans.map((p,i)=><div key={p.name} className="flex flex-wrap items-center gap-2">
              <span className="mr-auto font-bold">{p.name}</span>
              <button className={button} disabled={level(c)<BUILDINGS[p.kind].level} onClick={()=>{
                setPlanName(p.name);beginPlacement({kind:p.kind,paint:p.paint,modules:p.modules,rotation:p.rotation});
              }}>Load</button><button className={button} disabled={save.conflict} onClick={()=>act({type:'planDelete',index:i})}>Remove</button>
            </div>)}</div></details>}
          <div className="grid grid-cols-2 gap-2" aria-label="Choose a building">
            {(Object.entries(BUILDINGS) as [BuildingKind,typeof BUILDINGS[BuildingKind]][]).map(([id,b])=><button key={id}
              className="rounded-xl border-2 border-[#c3d0ab] bg-[#fff8e2] p-2 text-left hover:border-[#527648] disabled:opacity-50"
              disabled={level(c)<b.level || save.conflict || !save.available} onClick={()=>beginPlacement({kind:id,paint:'original',modules:[],rotation:0})}>
              <svg viewBox="-45 -52 90 82" className="mx-auto h-16 w-20" aria-hidden="true"><BuildingArt kind={id} paint={paint}/></svg>
              <span className="block font-black">{b.name}</span><span className="text-sm">{level(c)<b.level?`Level ${b.level}`:`${b.cost} coins`}</span>
              <span className="mt-1 block text-xs">{b.effect}</span>
            </button>)}
          </div>
          <button className={button} onClick={openRover}>Design a rover →</button>
          <button className={button} onClick={()=>act({type:'yard'})} disabled={save.conflict}>Expand yard · {[110,180][Number(c.yard_expansions??0)]??'full'}</button>
          </>}
          {!selectedBuilding && buildStep==='place' && <>
          <button className={button} onClick={()=>setBuildStep('choose')}>← Choose building</button>
          <div className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-3">
            <svg viewBox="-45 -52 90 82" className="h-16 w-20 shrink-0" aria-hidden="true"><BuildingArt kind={kind} paint={paint} modules={parts}/></svg>
            <div><p className="font-black">{BUILDINGS[kind].name}</p><p className="text-sm">{BUILDINGS[kind].effect}</p>
              <p className="font-bold">Total · {BUILDINGS[kind].cost+parts.reduce((n,p)=>n+(BUILD_MODULES[kind][p]?.cost??0),0)} coins</p></div>
          </div>
          <details className="rounded-xl bg-[#e0e8c8] p-3">
            <summary className="cursor-pointer font-bold">Customize finish and parts</summary>
            <div className="mt-3"><BuildingOptions kind={kind} paint={paint} parts={parts} coins={c.coins} disabled={false} onPaint={setPaint}
              onToggle={m=>setParts(old=>old.includes(m)?old.filter(p=>p!==m):[...old,m])}/></div>
          </details>
          <button className={primary} disabled={save.conflict || !save.available || level(c)<BUILDINGS[kind].level ||
            c.coins<BUILDINGS[kind].cost+parts.reduce((n,p)=>n+(BUILD_MODULES[kind][p]?.cost??0),0)}
            onClick={()=>beginPlacement()}>Place on farm →</button>
          {notice && <p role="status" className="text-sm">{notice}</p>}
          <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-bold">Save this plan</summary>
            <label className="mt-2 grid gap-1">Plan name <input className="rounded-lg bg-white p-2" value={planName} maxLength={32} onChange={e=>setPlanName(e.target.value)}/></label>
            <button className={button+' mt-2'} disabled={!planName.trim() || save.conflict || !save.available} onClick={()=>act({type:'planSave',plan:{name:planName,kind,paint,modules:parts,rotation:buildRotation}})}>Save plan</button>
          </details>
          </>}
        </div>}
        {sheet==='customize' && selectedBuilding && <div className="grid gap-3">
          <BuildingOptions kind={selectedBuilding.kind} paint={selectedBuilding.paint}
            parts={selectedParts}
            coins={c.coins} editing disabled={save.conflict || !save.available || (selectedBuilding.days_left??0)>0}
            onPaint={paint=>act({type:'paint',slot:selectedBuilding.slot,paint})}
            onToggle={module=>act({type:selectedParts.includes(module)?'unfit':'fit',slot:selectedBuilding.slot,module})}/>
          <label className="grid gap-1">Plan name <input className="rounded-lg bg-white p-2" value={planName} maxLength={32} onChange={e=>setPlanName(e.target.value)}/></label>
          <button className={button} disabled={!planName.trim() || save.conflict || !save.available} onClick={()=>act({type:'planSave',plan:{
            name:planName,kind:selectedBuilding.kind,paint:selectedBuilding.paint,modules:selectedParts,rotation:selectedBuilding.rotation}})}>Save building plan</button>
        </div>}
        {sheet==='rover' && <RoverAssembler
          initialName={editable?.name ?? 'My rover'}
          initialParts={editable ? editable.assembly.filter(isRoverPart) : starterLayout()}
          initialEditId={editable?.id} coins={c.coins} disabled={save.conflict || !save.available}
          onSave={(name,parts,editId)=>act({type:'layout',name,parts,editId})} onOpen3D={onPlay3D}
          onProgram={()=>{setNotice('');setSheet('program');}} />}
        {sheet==='program' && <RoverProgrammer career={c} disabled={save.conflict || !save.available}
          onSave={(id,blocks,controller)=>act({type:'program',id,blocks,controller})}
          onBench={(id,blocks,controller)=>act({type:'bench',id,blocks,controller})}
          onFleet={(type,id)=>{if(act({type,id})) {setSheet(null);window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));}}} onOpen3D={onPlay3D}/>}
        {notice && <p className="mt-3 rounded-lg bg-[#e0e8c8] p-2" role="status">{notice}</p>}
      </dialog>
    </div>
  </main>;
}
