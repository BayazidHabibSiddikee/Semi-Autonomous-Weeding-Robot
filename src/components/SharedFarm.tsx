import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import barnArt from '../assets/farm-barn.webp';
import treeArt from '../assets/flora-tree.webp';
import shrubArt from '../assets/flora-shrub.webp';
import tomatoArt from '../assets/flora-tomato.webp';
import beansArt from '../assets/flora-beans.webp';
import riceArt from '../assets/flora-rice.webp';
import meadowArt from '../assets/flora-meadow.webp';
import stoneMeadowArt from '../assets/flora-stone-meadow.webp';
import paintedMeadow from '../assets/farm-meadow-painted.webp';
import tilledSoil from '../assets/farm-tilled-soil.webp';
import grassTexture from '../assets/farm-meadow-texture.webp';
import gravelTexture from '../assets/farm-gravel-texture.webp';
import { isRewardedHintAdConfigured, requestOneHintReward } from '../services/rewardedHintAdService';
import BuildingArt from './BuildingArt';
import BlendPreview from './BlendPreview';
import ConstructionArt from './ConstructionArt';
import ParkedRover from './ParkedRover';
import ProjectControls from './ProjectControls';
import { PlayerLanguageSelect } from '../i18n/PlayerLanguage';
import { useFarmText } from '../i18n/farmText';
import BuildingOptions from './BuildingOptions';
import BuildingPartPicker from './BuildingPartPicker';
import BuildingPresets from './BuildingPresets';
import BuildingMounts from './BuildingMounts';
import BuildingRetrofit from './BuildingRetrofit';
import YardDecorArt from './YardDecorArt';
import { BUILD_MODULES, recentBuildDesigns, validModules, type BuildPlan } from '../game/buildingCatalog';
import YardDesignShelf from './YardDesignShelf';
import PlotExpansionPreview from './PlotExpansionPreview';
import FarmDock from './FarmDock';
import { firstProductStage, readyProductIdea } from '../game/productJourney';
import { useDeadlineClock } from '../game/useDeadlineClock';
import { FarmGamepadNavigator } from './FarmGamepadNavigator';
import { yardCenter, yardMapPosition, mapYardPosition, yardHalf, yardValid, yardPositions, nearestYard, nextYardSpot, linkedYard, snapYard, snapClearYard, yardPartnerNeighbor, yardPartnerKind, fieldServiceRoutes, yardActiveLinks, placementRouteBenefit, type YardPoint } from '../game/farmYard';
import { GUIDE_STEPS, guideStage, guideTarget } from '../game/farmGuide';
import { isRoverPart, layoutIssue, layoutReady, starterLayout } from '../game/roverLayout';
import { buildingLevel, buildingImpact, applyFarmAction, buildingEditQuote, builderCapacity, nextBuilderQuote, buildersAvailable, seedQuote, cropForPlot, forecastCropDay, BUILDINGS, BUILD_EFFECTS, upgradeQuote, projectQuote, CROPS, level, LEVELS, PLOT_COSTS, PLOT_LEVELS, REGIONS, regionRates, canChooseRegion, careerStep, CAREER_STEPS, blendBatchSettlement, ROVER_BATTERY_CAPACITY, roverEnergy,
  readShared, resolveShared, sale, upkeep, weather, writeShared, finishProjects, delivery, deliveryOffer, deliveryReady, holdingDelivery, workPlan, tendQuote, roverCanWork, roverWorkQuote, farmExpenses, landUnits, matchesBlendRequest, blendRequestSale, activeRoverOrder, roverProductionQuote,
  type BlendRecipe, type BuildingKind, type FarmAction, type FarmCareer, type FarmWork } from '../game/sharedFarm';

// Load specialized workspaces only when the player opens them.
const RoverAssembler=lazy(()=>import('./RoverAssembler'));
const RoverProgrammer=lazy(()=>import('./RoverProgrammer'));
const RoverLibrary=lazy(()=>import('./RoverLibrary'));
const YardDecorEditor=lazy(()=>import('./YardDecorEditor'));
const BuildingDesigner=lazy(()=>import('./BuildingDesigner'));
const FarmMarket=lazy(()=>import('./FarmMarket'));
const FarmPath=lazy(()=>import('./FarmPath'));
const FarmStudio=lazy(()=>import('./FarmStudio'));

const button = 'min-h-11 rounded-xl bg-[#e5e9d6] px-4 py-2 font-bold text-[#203829] disabled:opacity-45';
const primary = button + ' !bg-[#edc45e]';
const panel = 'rounded-2xl border border-[#c3d0ab] bg-[#f5f0dc] p-4 text-[#203829]';
const nice = (s: string) => s[0].toUpperCase()+s.slice(1);
function ReadyProduction({career,disabled,onCollect,onStore,onBuyer,onOrders}: {
  career:FarmCareer;disabled:boolean;onCollect:(index:number)=>void;onStore:(index:number)=>void;onBuyer:(index:number)=>void;onOrders:()=>void;
}) {
  const ft=useFarmText();
  const jobs=career.blend_jobs??[];
  const next=jobs.filter(job=>job.ready_at*1000>Date.now()).sort((a,b)=>a.ready_at-b.ready_at)[0];
  const hasReady=jobs.some(job=>job.ready_at*1000<=Date.now());
  const now=useDeadlineClock(!hasReady && next ? next.ready_at*1000:undefined);
  const index=jobs.findIndex(job=>job.ready_at*1000<=Math.max(now,Date.now()));
  const job=career.blend_jobs?.[index];
  if(!job) return next ? <section className="flex items-center gap-2 rounded-xl bg-[#e0e8c8] p-2 text-[#203829]" aria-label={ft('Production in progress')}>
    <BlendPreview mix={next.lot.mix} pack={next.lot.pack} label={next.lot.label} name={next.lot.name} className="h-12 w-12 shrink-0"/>
    <div className="min-w-0 flex-1"><strong className="block text-sm">{next.lot.name}</strong>
      <span className="text-xs">{ft('Finishes in')} {Math.max(0,Math.ceil((next.ready_at*1000-now)/1000))}s</span></div>
    <button className={button} onClick={onOrders}>{ft('Orders')} · {jobs.length}</button>
  </section> : null;
  const buyer=matchesBlendRequest(career,job.lot), room=(career.blend_lots?.length??0)+job.count<=12;
  const buyerRoom=(career.blend_lots?.length??0)+job.count-1<=12;
  const payout=blendBatchSettlement(career,job.lot.gross,job.count).net;
  return <section aria-label={ft('Ready to collect')} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-2 text-[#203829]">
    <BlendPreview mix={job.lot.mix} pack={job.lot.pack} label={job.lot.label} name={job.lot.name} className="h-14 w-14 shrink-0"/>
    <div className="min-w-0 flex-1"><p className="text-xs font-bold">{ft('Ready to collect')}</p>
      <p className="font-black">{job.lot.name} · {job.count}</p></div>
    {buyer && <button className={primary} disabled={disabled || !buyerRoom} onClick={()=>onBuyer(index)}>{ft('Deliver 1 to buyer')} · +{blendRequestSale(career,job.lot).net}</button>}
    <button className={buyer && buyerRoom?button:primary} disabled={disabled} onClick={()=>onCollect(index)}>{ft('Collect and sell')} · +{payout} {ft('coins')}</button>
    {!buyer && <button className={button} disabled={disabled || !room} onClick={()=>onStore(index)}>{ft('Collect to storage')}</button>}
    {jobs.length>1 && <button className={button} onClick={onOrders}>{ft('Orders')} · {jobs.length}</button>}
  </section>;
}
function Interactive({x,y,label,description,onClick,onFocus,onHold,pressed,children}: {x:number;y:number;label:string;description?:string;onClick:()=>void;onFocus?:()=>void;onHold?:()=>void;pressed?:boolean;children:React.ReactNode}) {
  const hold=useRef<{timer:number;x:number;y:number}|null>(null);
  function cancelHold() {if(hold.current) window.clearTimeout(hold.current.timer);hold.current=null;}
  useEffect(()=>()=>{if(hold.current) window.clearTimeout(hold.current.timer);},[]);
  return <g transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={label}
    aria-pressed={pressed} aria-description={description}
    onPointerDown={onHold?e=>{if(e.button!==0)return;cancelHold();
      hold.current={x:e.clientX,y:e.clientY,timer:window.setTimeout(()=>{hold.current=null;onHold();},550)};
    }:undefined}
    onPointerMove={onHold?e=>{const h=hold.current;if(h && Math.hypot(e.clientX-h.x,e.clientY-h.y)>8) cancelHold();}:undefined}
    onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold}
    onContextMenu={onHold?e=>e.preventDefault():undefined}
    onClick={onClick} onFocus={e=>{if(e.currentTarget.matches(':focus-visible')) onFocus?.();}}
    onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick();}}}
    style={{cursor:'pointer'}}>{children}</g>;
}
function PlotActionMark({work,label,cost,onAction,disabled}:{work:FarmWork;label:string;cost?:number;onAction:()=>void;disabled:boolean}) {
  const coinRadius=cost===undefined?0:Math.max(8,String(cost).length*3.2+3);
  const width=Math.min(150,Math.max(64,label.length*6.3+28+(cost!==undefined?coinRadius*2+8:0)));
  return <g data-plot-action={work} role="button" tabIndex={disabled?-1:0} aria-disabled={disabled}
    aria-label={cost===undefined?label:`${label} · ${cost} coins`} transform="translate(0 -40)"
    style={{cursor:disabled?'default':'pointer',opacity:disabled ? 0.65 : 1}}
    onClick={()=>{if(!disabled) onAction();}}
    onKeyDown={e=>{if(!disabled && (e.key==='Enter'||e.key===' ')){e.preventDefault();onAction();}}}>
    <rect x={-width/2-3} y="-21" width={width+6} height="38" fill="transparent"/>
    <path d="M-7 10 L0 17 L7 10Z" fill="#f4cb69" stroke="#72552d" strokeWidth="1.5"/>
    <rect x={-width/2} y="-13" width={width} height="25" rx="12" fill="#f4cb69" stroke="#72552d" strokeWidth="1.5"/>
    <g transform={`translate(${-width/2+13} 0)`} stroke="#354630" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {work==='plant'?<><path d="M0 7 V-1 M0 3 Q-7 3 -7 -4 Q-1 -4 0 3 M0 0 Q0 -7 7 -8 Q7 -2 0 0" fill="#719544"/></>:
        work==='water'?<path d="M0 -9 Q-7 0 -6 3 Q-5 8 0 8 Q6 8 6 3 Q7 0 0 -9Z" fill="#7aaeb9"/>:
        <><path d="M-4 8 L4 -7 M-1 3 Q-7 1 -6 -4 Q0 -3 -1 3 M2 -2 Q1 -8 6 -9 Q7 -4 2 -2" fill="#ac8038"/></>}
    </g>
    <text x={-width/2+25} y="4" fontSize="11" fontWeight="bold" fill="#283a2a">{label}</text>
    {cost!==undefined && <g transform={`translate(${width/2-coinRadius-5} 0)`}>
      <circle r={coinRadius} fill="#dfac36" stroke="#72552d" strokeWidth="1"/>
      <text y="3.5" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#493b23">{cost}</text>
    </g>}
  </g>;
}
function CropSprites() {
  return <>
    <g id="farm-seedling">
      <path d="M0 0 Q-1 -7 0 -12" fill="none" stroke="#46723a" strokeWidth="2"/>
      <path d="M0 -5 Q-10 -15 -12 -9 Q-9 -3 0 -5 M0 -8 Q5 -17 11 -14 Q9 -8 0 -8" fill="#78a84e" stroke="#4e7839" strokeWidth="1"/>
    </g>
    <g id="farm-growing-tomato" stroke="#476d38" strokeWidth="1" strokeLinejoin="round">
      <path d="M0 0 Q-2 -9 1 -20 M0 -8 L-7 -14 M0 -12 L8 -18" fill="none" strokeWidth="2"/>
      <path d="M-1 -5 Q-13 -4 -12 -11 Q-5 -15 -1 -5Z M0 -9 Q8 -18 13 -12 Q12 -6 0 -9Z" fill="#609344"/>
      <path d="M-2 -13 Q-12 -12 -10 -19 Q-3 -21 -2 -13Z M1 -17 Q1 -26 7 -25 Q11 -20 1 -17Z" fill="#83ad54"/>
    </g>
    <g id="farm-growing-beans" stroke="#4c713e" strokeWidth="1" strokeLinejoin="round">
      <path d="M1 1 L3 -27" stroke="#956c41" strokeWidth="2"/>
      <path d="M0 0 Q-5 -7 2 -12 T2 -23" fill="none" strokeWidth="2"/>
      <path d="M-1 -6 Q-12 -6 -11 -13 Q-5 -16 -1 -6Z M2 -12 Q8 -22 12 -18 Q13 -12 2 -12Z M2 -20 Q-7 -19 -7 -25 Q-1 -28 2 -20Z" fill="#75a64e"/>
    </g>
    <g id="farm-growing-rice" stroke="#567d39" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 0 Q-5 -13 -13 -17 Q-8 -5 0 0Z M0 0 Q-7 -18 -5 -25 Q0 -14 0 0Z M0 0 Q2 -21 9 -25 Q5 -11 0 0Z M0 0 Q7 -15 14 -16 Q9 -5 0 0Z" fill="#82aa48"/>
      <path d="M-2 -2 Q-1 -14 3 -20" fill="none" stroke="#aac660"/>
    </g>
    <g id="farm-tomato"><image href={tomatoArt} x="-14" y="-31" width="28" height="31" preserveAspectRatio="xMidYMax meet"/></g>
    <g id="farm-beans"><image href={beansArt} x="-13" y="-34" width="26" height="34" preserveAspectRatio="xMidYMax meet"/></g>
    <g id="farm-rice"><image href={riceArt} x="-16" y="-28" width="32" height="28" preserveAspectRatio="xMidYMax meet"/></g>
  </>;
}
/** Raised timber edging gives each field a readable silhouette at farm zoom. */
function PlotBorder() {
  return <g pointerEvents="none" aria-hidden="true" strokeLinejoin="round">
    <path d="M-47 0 L0 -23 L47 0 L0 23Z M-41 0 L0 19 L41 0 L0 -19Z"
      fillRule="evenodd" fill="#a77a49" stroke="#674b32" strokeWidth="1.1"/>
    <path d="M-47 0 L0 23 V27 L-47 4Z" fill="#946438" stroke="#674b32" strokeWidth="1"/>
    <path d="M0 23 L47 0 V4 L0 27Z" fill="#795334" stroke="#674b32" strokeWidth="1"/>
    <path d="M-44 -1 L0 -22 L44 -1 M-43 1 L-4 20 M4 20 L43 1"
      fill="none" stroke="#dfb77a" strokeWidth="1.2" strokeLinecap="round"/>
    <path d="M-33 5 l11 5 M13 18 l11 -5 M-21 -12 l9 -4 M22 -10 l8 4"
      fill="none" stroke="#765238" strokeWidth=".8" opacity=".75"/>
    {([[-46,0],[0,-22],[46,0],[0,23]] as const).map(([x,y])=><g key={x+'-'+y} transform={`translate(${x} ${y})`}>
      <path d="M-2 -3 L1 -5 L3 -3 V2 L0 4 L-2 2Z" fill="#95663b" stroke="#65492f" strokeWidth=".8"/>
      <path d="M-2 -3 L1 -5 L3 -3 L0 -1Z" fill="#e2bc83"/>
    </g>)}
  </g>;
}
function Plot({state,selected,crop,expandable,expansionCost,requiredLevel,needsSale,canExpand,growthLeft,growthTotal}: {state:string;selected:boolean;crop:number;expandable:boolean;expansionCost:number;requiredLevel:number;needsSale:boolean;canExpand:boolean;growthLeft:number;growthTotal:number}) {
  const locked=state==='locked';
  const growth=Math.max(0,Math.min(1,1-growthLeft/Math.max(1,growthTotal)));
  const cropSprite=['tomato','beans','rice'][crop]??'tomato';
  if(locked && expandable && !needsSale) return <>
    <path d="M-46 0 L0 23 L46 0 L0 -23Z" fill="#b8c894" fillOpacity=".3" stroke="#677c4d" strokeWidth="1.5" strokeDasharray="4 3"/>
    {[[-44,0],[0,-22],[44,0],[0,22]].map(([x,y])=><g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
      <ellipse cy="2" rx="5" ry="2" fill="#50613b" opacity=".35"/>
      <path d="M-2 2 V-9 L0 -12 L3 -9 V2 L0 4Z" fill="#a77c46" stroke="#705235" strokeWidth="1"/>
      <path d="M0 -9 V2" stroke="#d4af72" strokeWidth="1.5"/>
    </g>)}
    <rect x="-29" y="-10" width="58" height="20" rx="10" fill={canExpand?'#edc45e':'#d4d8a8'} stroke="#765c32" strokeWidth="1.5"/>
    {requiredLevel===0 && !needsSale && <g transform="translate(-17 0)">
      <circle r="6" fill="#edc45e" stroke="#765c32" strokeWidth="1.2"/>
      <path d="M0 -3.5 V3.5" stroke="#91632d" strokeWidth="1.5"/>
    </g>}
    <text x={requiredLevel>0 || needsSale?0:5} y="4" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#493b25">
      {requiredLevel>0?`Lv ${requiredLevel}`:needsSale?'Sell first':expansionCost}
    </text>
    {selected && <path d="M-47 0 L0 24 L47 0 L0 -23Z" fill="none" stroke="#ffdf75" strokeWidth="2.5"/>}
  </>;
  if(locked) return <>
    <path d="M-47 0 L0 23 L47 0 L0 -23Z" fill="#91b472" fillOpacity={expandable || selected?'.45':'.15'}
      stroke={selected?'#ffdf75':'#819f65'} strokeOpacity={selected?1:.3}
      strokeWidth={selected?4:2} strokeDasharray="5 4"/>
    {expandable && !needsSale ? <g><circle r="10" fill="#d2dd9b" stroke="#66844f" strokeWidth="2"/>
      <path d="M0 -5 v10 M-5 0 h10" stroke="#526e43" strokeWidth="2.5"/></g> :
      <path d="M-18 1 l-3 -5 m3 5 l3 -6 M13 4 l-3 -5 m3 5 l3 -6" stroke="#6d9456" strokeWidth="2" fill="none"/>}
  </>;
  return <>
    <path d="M-46 3 L0 28 L49 4 L47 0 L0 23Z" fill="#435632" opacity=".3" pointerEvents="none"/>
    <path d="M-47 0 L0 23 L47 0 L47 5 L0 29 L-47 5Z" fill="#80532f" stroke="#69472b" strokeWidth="1.2" pointerEvents="none"/>
    <path d="M0 23 L47 0 L47 5 L0 29Z" fill="#69472b" opacity=".7" pointerEvents="none"/>
    <image href={tilledSoil} x="-49" y="-25" width="98" height="54" preserveAspectRatio="none" pointerEvents="none"/>
    {state==='watered' && <path d="M-44 0 L0 22 L44 0 L0 -22Z" fill="#382b23" opacity=".25" pointerEvents="none"/>}
    {!locked && [0,1,2].map(row=><g key={row}>
      {state==='watered' && <path d={`M${-25+row*11} ${-9+row*5} l9 -4.5`} stroke="#bcaa89" strokeWidth="1" strokeLinecap="round" opacity=".7"/>}
      {['planted','watered','ripe'].includes(state) && [0,1,2].map(n=>{
        const x=-29+row*11+n*12,y=-7+row*5-n*6;
        const sprite=state==='ripe'?`farm-${cropSprite}`:state==='watered'?`farm-growing-${cropSprite}`:'farm-seedling';
        const scale=state==='ripe'?.72:state==='watered'?.62+growth*.38:.55;
        return <g key={n} transform={`translate(${x} ${y})`}>
          <ellipse cy="1" rx={5+growth*2} ry="2" fill="#493b29" opacity=".28"/>
          <use href={`#${sprite}`} transform={`scale(${scale})`}/>
        </g>;
      })}
    </g>)}
    <PlotBorder/>
    {selected && <path d="M-49 0 L0 28 L49 0 L0 -25Z" fill="none" stroke="#ffdf75" strokeWidth="2.5" pointerEvents="none"/>}
  </>;
}
function Meadow({x,y}: {x:number;y:number}) {
  return <g transform={`translate(${x} ${y}) scale(${(x+y)%2?-1:1} 1)`} pointerEvents="none">
    <image href={meadowArt} x="-16" y="-18" width="32" height="21" preserveAspectRatio="xMidYMax meet"/>
  </g>;
}
function Wildflowers({x,y,flip=false}: {x:number;y:number;flip?:boolean}) {
  return <g transform={`translate(${x} ${y}) scale(${flip?-1:1} 1)`} pointerEvents="none" aria-hidden="true">
    <ellipse cx="1" cy="2" rx="12" ry="3" fill="#637e4b" opacity=".3"/>
    <path d="M-8 2q3-7 3-11 M-1 3q1-8 4-14 M6 2q3-5 5-8 M-4 1q-4-4-6-5"
      fill="none" stroke="#668842" strokeWidth="1.5" strokeLinecap="round"/>
    {[[-5,-9,'#f6dc89'],[3,-11,'#f4eac3'],[11,-6,'#dca98e']].map(([cx,cy,color])=>
      <g key={String(cx)}><circle cx={Number(cx)} cy={Number(cy)} r="2.8" fill={String(color)}/>
        <circle cx={Number(cx)} cy={Number(cy)} r="1" fill="#aa793b"/></g>)}
  </g>;
}
function Shrub({x,y,scale=1}: {x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} pointerEvents="none">
    <path d="M-17 1 Q-2 -5 17 0 L26 6 Q4 12 -15 6Z" fill="#547445" opacity=".3"/>
    <image href={shrubArt} x="-21" y="-25" width="42" height="29" preserveAspectRatio="xMidYMax meet"/>
  </g>;
}
function Fence({x,y,length}: {x:number;y:number;length:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none">
    <path d={`M0 3 H${length} l8 5 H8Z`} fill="#547445" opacity=".3"/>
    <path d={`M0 -10 H${length} v4 H0Z M0 -3 H${length} v4 H0Z`} fill="#987044" stroke="#67492e" strokeWidth="1"/>
    <path d={`M0 -10 H${length} M0 -3 H${length}`} stroke="#d4ad74" strokeWidth="1.5"/>
    {Array.from({length:Math.floor(length/18)+1},(_,i)=><g key={i} transform={`translate(${i*18} 0)`}>
      <path d="M-3 3 V-14 L0 -18 L4 -15 V3Z" fill="url(#farm-wood)" stroke="#725034" strokeWidth="1"/>
      <path d="M1 -16 l3 2 V3 l-3 1Z" fill="#79563a"/>
      <path d="M-1 -12 v10 M-2 -7 v7" stroke="#e0bb80" strokeWidth=".7" opacity=".7"/>
    </g>)}
  </g>;
}
function Pond({x,y}: {x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none">
    <path d="M-35 2 Q-30 -14 -7 -13 Q20 -17 35 -3 Q41 8 18 14 Q-12 20 -33 11Z" fill="#78965c"/>
    <path d="M-30 1 Q-25 -10 -6 -9 Q18 -13 30 -2 Q34 6 15 10 Q-9 14 -28 8Z" fill="url(#farm-water)"/>
    <path d="M-18 1 q9 -5 20 -3 M1 6 q10 -4 19 -3" stroke="#a2c8b5" strokeWidth="2" fill="none" strokeLinecap="round"/>
    <path d="M-28 5 l-4 -14 m4 14 l2 -17 m-1 16 l7 -11 M28 5 l3 -13 m-3 13 l8 -8" stroke="#557c42" strokeWidth="2.5"/>
    <ellipse cx="-8" cy="5" rx="5" ry="2.5" fill="#789d58"/>
    <ellipse cx="12" cy="2" rx="3.5" ry="1.8" fill="#88a75b"/>
    <path d="M-23 -4 q5 -3 10 -3 M5 8 q6 -2 11 -2" fill="none" stroke="#d0ddd0" strokeWidth="1" opacity=".8"/>
  </g>;
}
type Camera={zoom:number;cx:number;cy:number};
type Placement={kind:BuildingKind;paint:string;modules:string[];rotation:number;position:YardPoint;movingSlot?:number;name?:string};
type DesignSnapshot=Pick<Placement,'paint'|'modules'>;
type DesignHistory={past:DesignSnapshot[];future:DesignSnapshot[]};
function homeCamera(width:number,height:number):Camera {return {zoom:1,cx:width/2,cy:height/2};}
function cameraAt(zoom:number,cx:number,cy:number,width:number,height:number):Camera {
  const z=Math.max(1,Math.min(2.5,zoom)), w=width/z,h=height/z;
  return {zoom:z,cx:Math.max(w/2,Math.min(width-w/2,cx)),cy:Math.max(h/2,Math.min(height-h/2,cy))};
}
function Tree({x,y,scale=1}: {x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} pointerEvents="none">
    <path d="M-23 4 Q-5 -5 17 1 L38 13 Q10 20 -19 12Z" fill="#527343" opacity=".34"/>
    <g transform={`scale(${(x+y)%2?-1:1} 1)`}>
      <image href={treeArt} x="-34" y="-57" width="68" height="63" preserveAspectRatio="xMidYMax meet"/>
    </g>
  </g>;
}
/** Small farmyard props share the map's isometric projection and shadow direction. */
function FarmCart({x,y}: {x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true" strokeLinejoin="round">
    <path d="M-18 3 L0 13 L24 5 L5 -4Z" fill="#405737" opacity=".3"/>
    <path d="M-12 1 L1 8 L16 1 L3 -6Z" fill="#ac8050" stroke="#674a31" strokeWidth="1.3"/>
    <path d="M-12 -5 L1 2 V8 L-12 1Z" fill="#987043" stroke="#674a31"/>
    <path d="M1 2 L16 -5 V1 L1 8Z" fill="#795738" stroke="#674a31"/>
    <path d="M-12 -5 L2 -12 L16 -5 L1 2Z" fill="#c9a46d" stroke="#674a31"/>
    <path d="M-9 -4 L2 -9 L12 -5 L1 0Z" fill="#775633"/>
    {[[0,-7],[-5,-5],[5,-5],[1,-3]].map(([cx,cy],i)=><g key={i}>
      <circle cx={cx} cy={cy} r="3.5" fill={i%2?'#d56c3c':'#b94e2f'} stroke="#783f28" strokeWidth=".7"/>
      <path d={`M${cx-2} ${cy-3} l2 1 2 -1`} stroke="#638443" strokeWidth="1.2" fill="none"/>
    </g>)}
    <path d="M14 1 L25 5 M12 3 L22 8" stroke="#694a2d" strokeWidth="2" strokeLinecap="round"/>
    {[-8,9].map((cx,i)=><g key={cx} transform={`translate(${cx} ${i?5:2})`}>
      <ellipse rx="3.5" ry="5" fill="#684b31" stroke="#493c29"/>
      <ellipse rx="1.6" ry="2.8" fill="#c09a60"/>
    </g>)}
  </g>;
}
type BrushSelection={work:FarmWork;indices:number[]};
type MapFeedback={serial:number;plots:{index:number;label:string}[];buildings:{slot:number;label:string}[];
  reward?:{coins:number;plot:number;slot?:number}};
type BuildingQuick='water'|'harvest'|'sell'|'collect';
function buildingQuick(b:FarmCareer['buildings'][number],career:FarmCareer):BuildingQuick|null {
  if(b.level<1 || (b.days_left??0)>0) return null;
  if(b.kind==='irrigation' && career.plots.includes('planted')) return 'water';
  if(b.kind==='harvest' && career.plots.includes('ripe')) return 'harvest';
  if(b.kind==='silo' && career.crates>0) return 'sell';
  if(b.kind==='workshop' && career.buildings.find(x=>x.kind==='workshop' && x.level>0)?.slot===b.slot &&
    career.blend_jobs?.some(job=>job.ready_at<=Date.now()/1000)) return 'collect';
  return null;
}
function MapPop({x,y,label}:{x:number;y:number;label:string}) {
  const width=Math.max(42,label.length*6+16);
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
    <g className="farm-map-pop">
      <rect x={-width/2} y="-13" width={width} height="21" rx="10" fill="#f4cf71" stroke="#72552d" strokeWidth="1.4"/>
      <text y="1" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#283a2a">{label}</text>
      <path d="M-15 -17l-3-4 M0 -20v-5 M15 -17l3-4" stroke="#fff0b1" strokeWidth="2" strokeLinecap="round"/>
    </g>
  </g>;
}
function MapParticles({x,y,coins=false,crop=0}:{x:number;y:number;coins?:boolean;crop?:number}) {
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
    {Array.from({length:6},(_,i)=>{
      const dx=(i-2.5)*(coins?12:10),dy=-18-(i%3)*10;
      const style={'--farm-dx':`${dx}px`,'--farm-dy':`${dy}px`,'--farm-delay':`${i*22}ms`} as CSSProperties;
      return <g key={i} className="farm-particle" style={style}>
        {coins?<><circle r="5" fill="#edc45e" stroke="#76572d" strokeWidth="1.4"/>
          <path d="M0 -3 V3 M-2 -1 L2 1" stroke="#a57931" strokeWidth="1.1"/></>:
          crop===0?<><circle r="4.5" fill="#d65c3f" stroke="#87432d" strokeWidth="1"/>
            <path d="M-3 -3 L0 -1 3 -3 M0 -1 V-5" fill="none" stroke="#5d823d" strokeWidth="1.4"/></>:
          crop===1?<path d="M-5 0 Q-3 -5 1 -4 Q6 -3 4 1 Q1 6 -3 3Z" fill="#81ad4d" stroke="#4d7736" strokeWidth="1"/>:
          <ellipse rx="2.5" ry="5" transform={`rotate(${i*35-70})`} fill="#dcb858" stroke="#92743a" strokeWidth="1"/>}
      </g>;
    })}
  </g>;
}
function FarmMap({career,selected,showPlotSelection,guiding,selectedBuildingSlot,selectedYard,yardPreview,previewUpgrade,onPlot,onPlotWork,workDisabled,onBuilding,onBuildingQuick,onRover,onMoveBuilding,onYard,onSeeds,onMarket,placement,dragPreview,onPlacementPoint,brush,brushPan,onBrushPlot,feedback}: {career:FarmCareer;selected:number;showPlotSelection:boolean;guiding:boolean;selectedBuildingSlot:number|null;selectedYard?:YardPoint|null;yardPreview?:{kind:BuildingKind;modules:string[]};previewUpgrade:boolean;onSeeds:()=>void;onMarket:()=>void;dragPreview:{kind:BuildingKind;position:YardPoint}|null;
  onRover:(id:number)=>void;
  onMoveBuilding:(slot:number)=>void;
  onPlot:(i:number)=>void;onBuilding:(i:number)=>void;onBuildingQuick:(slot:number,work:BuildingQuick)=>void;onYard:(p:YardPoint)=>void;placement:Placement|null;onPlacementPoint:(p:YardPoint)=>void;
  onPlotWork:(i:number,work:FarmWork)=>void;workDisabled:boolean;
  brush:BrushSelection|null;brushPan:boolean;onBrushPlot:(i:number,add:boolean)=>void;feedback:MapFeedback|null}) {
  const ft=useFarmText();
  const [camera,setCamera]=useState(()=>homeCamera(620,350));
  const [compact,setCompact]=useState(false);
  const [mapWidth,setMapWidth]=useState(440);
  const [mapHeight,setMapHeight]=useState(0);
  const [panPlacement,setPanPlacement]=useState(false);
  const [forecastOpen,setForecastOpen]=useState(false);
  const [viewportHeight,setViewportHeight]=useState(()=>window.innerHeight);
  const width=compact?440:620,height=compact?450:350;
  const starterFarm=career.plots.filter(p=>p!=='locked').length<=2 && career.buildings.length===0;
  const starterView=compact && starterFarm;
  const homeZoom=starterView?1.75:compact && level(career)<=2?1.1:1;
  const homeView=()=>homeZoom>1 ? cameraAt(homeZoom,starterView?140:210,starterView?160:215,width,height) : homeCamera(width,height);
  const projectYard=(p:[number,number]):[number,number]=>{
    const [x,y]=yardMapPosition(p); return compact ? [160+(x-200)*.73,y+5] : [x,y];
  };
  function plotPosition(i:number):[number,number] {
    const columns=compact?3:4,row=Math.floor(i/columns),col=i%columns;
    return compact ? [85+col*125+(row%2)*5,180+row*70] : [140+col*105+(row%2)*10,163+row*48];
  }
  const container=useRef<HTMLElement>(null);
  const svg=useRef<SVGSVGElement>(null);
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  const pointerStart=useRef({x:0,y:0});
  const brushGesture=useRef<{seen:Set<number>;add:boolean|null;x:number;y:number}|null>(null);
  const dragged=useRef(false);
  const pinching=useRef(false);
  const {zoom,cx,cy}=camera, w=width/zoom;
  const placing=!!placement;
  const rotation=placement?.rotation, movingSlot=placement?.movingSlot??-1;
  const placementKind=placement?.kind;
  const expanded=Number(career.yard_expansions??0)>0;
  // One SVG path keeps the placement guide inexpensive while dragging.
  const placementDots=useMemo(()=>{
    if(rotation===undefined || !placementKind) return {clear:'',linked:''};
    const clear:string[]=[], linked:string[]=[];
    for(const p of yardPositions()) {
      if(!yardValid(p,rotation,career.buildings,expanded,movingSlot,career.yard_decor)) continue;
      const [rawX,rawY]=yardMapPosition(p);
      const x=compact?160+(rawX-160)*.73:rawX, y=compact?rawY+5:rawY;
      const mark=`M${x-2.3} ${y}l2.3 -1.5 2.3 1.5 -2.3 1.5Z`;
      if(yardPartnerNeighbor(career.buildings,{kind:placementKind,level:1,slot:movingSlot,rotation,position:p})) linked.push(mark);
      else clear.push(mark);
    }
    return {clear:clear.join(''),linked:linked.join('')};
  },[rotation,movingSlot,placementKind,career.buildings,expanded,compact]);
  const placementPosition=useRef(placement?.position);
  placementPosition.current=placement?.position;
  const conditions=weather(career);
  const compactHeight=Math.max(390,Math.min(520,520-Math.max(0,760-viewportHeight)*1.35));
  // Keep the farm as the main play surface at every level on phones.
  // Convert the rendered height to map coordinates for camera and touch input.
  const fillMap=!placing && !brush;
  const mapFitHeight=Math.max(350,Math.min(750,(viewportHeight-300)*width/Math.max(320,mapWidth)));
  const canvasHeight=fillMap
    ?Math.max(height,mapHeight>0?mapHeight*width/Math.max(320,mapWidth):mapFitHeight)
    :starterView && !placing?height:compact && !placing?compactHeight:height, h=canvasHeight/zoom;
  const visibleCy=h>=height?height/2:Math.max(h/2,Math.min(height-h/2,cy));
  const trails=compact?[
    'M76 100 Q101 128 151 130 L382 121 L392 132 Q248 143 141 144 Q90 139 65 113Z',
    'M88 127 Q108 144 111 166 Q116 196 151 205 Q209 217 279 201 L283 208 Q208 226 148 213 Q108 204 103 170 Q99 146 82 132Z'
  ]:[
    'M130 98 Q157 130 220 136 L576 132 L585 142 Q360 148 210 148 Q150 143 117 111Z',
    'M144 125 Q165 143 174 160 Q185 183 222 188 Q301 201 389 186 L392 192 Q301 209 218 195 Q180 190 168 165 Q159 144 139 130Z'
  ];
  function yardAt(el:SVGSVGElement,clientX:number,clientY:number):YardPoint|null {
    const matrix=el.getScreenCTM();
    if(!matrix) return null;
    const p=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
    const raw:[number,number]=compact?[(p.x-160)/.73+200,p.y-5]:[p.x,p.y];
    const [x,z]=mapYardPosition(raw);
    return snapYard(x,z);
  }
  // The SVG may be letterboxed by the mobile height limit. Use its actual
  // transform for gestures so the point under a finger stays anchored.
  function mapPoint(el:SVGSVGElement,x:number,y:number):DOMPoint|null {
    const matrix=el.getScreenCTM();
    return matrix?new DOMPoint(x,y).matrixTransform(matrix.inverse()):null;
  }
  function placeAt(el:SVGSVGElement,clientX:number,clientY:number) {
    const point=yardAt(el,clientX,clientY);
    if(point) onPlacementPoint(point);
  }
  function brushAt(el:SVGSVGElement,clientX:number,clientY:number) {
    const gesture=brushGesture.current, matrix=el.getScreenCTM();
    if(!gesture || !brush || !matrix) return;
    const p=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
    for(let i=0;i<career.plots.length;i++) {
      const [x,y]=plotPosition(i);
      if(Math.abs(p.x-x)/47+Math.abs(p.y-y)/23>1.18 || gesture.seen.has(i) ||
        career.plots[i]!=={plant:'empty',water:'planted',harvest:'ripe'}[brush.work]) continue;
      gesture.seen.add(i);
      if(gesture.add===null) gesture.add=!brush.indices.includes(i);
      onBrushPlot(i,gesture.add);break;
    }
  }
  function zoomBy(factor:number) {
    setCamera(c=>{const [x,y]=placement?projectYard(placement.position):plotPosition(selected);
      return cameraAt(c.zoom*factor,c.zoom===1 && factor>1?x:c.cx,c.zoom===1 && factor>1?y:c.cy,width,height);});
  }
  function focusAt(x:number,y:number) {
    setCamera(c=>{
      const halfW=width/c.zoom/2,halfH=canvasHeight/c.zoom/2;
      return x<c.cx-halfW+45 || x>c.cx+halfW-45 || y<c.cy-halfH+25 || y>c.cy+halfH-25
        ? cameraAt(c.zoom,x,y,width,height) : c;
    });
  }
  useEffect(()=>{
    const el=container.current; if(!el) return;
    const observer=new ResizeObserver(([entry])=>{
      const next=entry.contentRect.width<560;
      setCompact(next);
      setMapWidth(Math.round(entry.contentRect.width));
      setMapHeight(Math.round(entry.contentRect.height));
    });
    observer.observe(el); return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const resize=()=>setViewportHeight(window.innerHeight);
    window.addEventListener('resize',resize);return ()=>window.removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{setCamera(homeView());},[width,height,homeZoom,starterView]);
  useEffect(()=>{
    const [x,y]=plotPosition(selected);
    focusAt(x,y);
  },[selected,width,height,homeZoom,canvasHeight]);
  useEffect(()=>{
    setPanPlacement(false);
    if(placing) {
      const [x,y]=projectYard(placementPosition.current ?? [0,-6.25]);
      setCamera(cameraAt(1.6,x,y,width,height));
    } else setCamera(homeView());
  },[placing,width,height,homeZoom]);
  useEffect(()=>{
    const el=svg.current;
    if(!el) return;
    const wheel=(e:WheelEvent)=>{
      if(!e.ctrlKey && zoom===1 && e.deltaY>0) return;
      e.preventDefault();
      const point=mapPoint(el,e.clientX,e.clientY);
      if(!point) return;
      setCamera(c=>{const next=Math.max(1,Math.min(2.5,c.zoom*Math.exp(-e.deltaY*.002)));
        const cy=canvasHeight>=height?height/2:Math.max(canvasHeight/c.zoom/2,Math.min(height-canvasHeight/c.zoom/2,c.cy));
        return cameraAt(next,point.x-(point.x-c.cx)*c.zoom/next,point.y-(point.y-cy)*c.zoom/next,width,height);});
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[zoom,width,height,canvasHeight]);
  return <section ref={container} className="relative overflow-hidden rounded-2xl border border-[#78945f] bg-[#a9c58a]"
    style={fillMap?{height:'clamp(240px, calc(100dvh - 300px), 620px)',backgroundImage:`url(${paintedMeadow})`,backgroundSize:'cover'}:undefined}>
    <svg ref={svg} viewBox={`${cx-w/2} ${visibleCy-h/2} ${w} ${h}`} className="block w-full" aria-label="Farm map" data-compact={compact ? 'true' : 'false'}
      style={{aspectRatio:`${width} / ${canvasHeight}`,height:fillMap?'100%':undefined,maxHeight:placing?'min(48vh, 420px)':undefined,touchAction:placing || brush || zoom>1?'none':'pan-y'}}
      onPointerDown={e=>{
        if(brush && !brushPan) {
          brushGesture.current={seen:new Set(),add:null,x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);brushAt(e.currentTarget,e.clientX,e.clientY);return;
        }
        if(!pointers.current.size) {dragged.current=false;pinching.current=false;pointerStart.current={x:e.clientX,y:e.clientY};}
        pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(pointers.current.size===2) {pinching.current=true;dragged.current=true;}
        if(placing || pointers.current.size===2) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        if(brush && !brushPan && brushGesture.current) {
          const g=brushGesture.current, dx=e.clientX-g.x,dy=e.clientY-g.y, steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/10));
          for(let n=1;n<=steps;n++) brushAt(e.currentTarget,g.x+dx*n/steps,g.y+dy*n/steps);
          g.x=e.clientX;g.y=e.clientY;return;
        }
        const old=pointers.current.get(e.pointerId); if(!old) return;
        const before=[...pointers.current.values()];
        pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(placing && !panPlacement && before.length===1 && !pinching.current) {
          if(!dragged.current && Math.hypot(e.clientX-pointerStart.current.x,e.clientY-pointerStart.current.y)<4) return;
          dragged.current=true;placeAt(e.currentTarget,e.clientX,e.clientY);return;
        }
        if(before.length===2) {
          const other=before.find(p=>p!==old)!;
          const start=Math.hypot(old.x-other.x,old.y-other.y);
          const end=Math.hypot(e.clientX-other.x,e.clientY-other.y);
          if(start>4 && end>4) {
            const from=mapPoint(e.currentTarget,(old.x+other.x)/2,(old.y+other.y)/2);
            const to=mapPoint(e.currentTarget,(e.clientX+other.x)/2,(e.clientY+other.y)/2);
            if(!from || !to) return;
            dragged.current=true;
            setCamera(c=>{
              const next=Math.max(1,Math.min(2.5,c.zoom*end/start));
              const cy=canvasHeight>=height?height/2:Math.max(canvasHeight/c.zoom/2,Math.min(height-canvasHeight/c.zoom/2,c.cy));
              return cameraAt(next,from.x-(to.x-c.cx)*c.zoom/next,from.y-(to.y-cy)*c.zoom/next,width,height);
            });
          }
          return;
        }
        if(zoom<=1 || pinching.current) return;
        const firstPan=!dragged.current && before.length===1;
        if(firstPan && Math.hypot(e.clientX-pointerStart.current.x,e.clientY-pointerStart.current.y)<8) return;
        const dx=e.clientX-(firstPan?pointerStart.current.x:old.x),dy=e.clientY-(firstPan?pointerStart.current.y:old.y);
        dragged.current=true; e.currentTarget.setPointerCapture(e.pointerId);
        const matrix=e.currentTarget.getScreenCTM();
        if(before.length===1 && matrix) {
          const inv=matrix.inverse(), a=new DOMPoint(0,0).matrixTransform(inv), b=new DOMPoint(dx,dy).matrixTransform(inv);
          setCamera(c=>cameraAt(c.zoom,c.cx-(b.x-a.x),c.cy-(b.y-a.y),width,height));
        }
      }}
      onPointerUp={e=>{brushGesture.current=null;pointers.current.delete(e.pointerId);}}
      onPointerCancel={e=>{brushGesture.current=null;pointers.current.delete(e.pointerId);}}
      onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)) pointers.current.delete(e.pointerId);}}
      onClickCapture={e=>{
        if(brush && e.detail!==0) {e.preventDefault();e.stopPropagation();return;}
        if(dragged.current){e.preventDefault();e.stopPropagation();dragged.current=false;return;}
        if(!placement) return;
        e.preventDefault();e.stopPropagation();
        if(!panPlacement && e.detail!==0) placeAt(e.currentTarget,e.clientX,e.clientY);
      }}>
    <defs>
      <CropSprites/>
      <linearGradient id="farm-grass" x2=".75" y2="1"><stop stopColor="#bad395"/><stop offset="1" stopColor="#91b675"/></linearGradient>
      <linearGradient id="farm-wood" x2="1" y2=".2"><stop stopColor="#d5a96c"/><stop offset="1" stopColor="#9c7041"/></linearGradient>
      <linearGradient id="farm-water" x2=".7" y2="1"><stop stopColor="#88b8ae"/><stop offset=".55" stopColor="#57969a"/><stop offset="1" stopColor="#477e84"/></linearGradient>
      <radialGradient id="farm-heat"><stop stopColor="#ffe0a0" stopOpacity=".23"/><stop offset="1" stopColor="#d9a54b" stopOpacity=".09"/></radialGradient>
      <pattern id="farm-rain" width="34" height="40" patternUnits="userSpaceOnUse">
        <path d="M9 2 5 13 M26 20 22 31" stroke="#d1e8ef" strokeWidth="1.5" strokeLinecap="round" opacity=".48"/>
      </pattern>
      <pattern id="farm-grass-texture" width="210" height="210" patternUnits="userSpaceOnUse">
        <image href={grassTexture} width="210" height="210" preserveAspectRatio="none"/>
      </pattern>
      <pattern id="farm-gravel" width="96" height="64" patternUnits="userSpaceOnUse">
        <image href={gravelTexture} width="96" height="64" preserveAspectRatio="none"/>
      </pattern>
    </defs>
    {compact && <g pointerEvents="none">
      <rect x="-440" y="-300" width="1320" height={height+600} fill="url(#farm-grass)"/>
      <rect x="-440" y="-300" width="1320" height={height+600} fill="url(#farm-grass-texture)" opacity=".1"/>
    </g>}
    <rect y={compact?-40:0} width={width} height={compact?height+80:height} fill="url(#farm-grass)"/>
    <image href={paintedMeadow} y={compact?-40:0} width={width} height={compact?height+80:height} preserveAspectRatio="xMidYMid slice" opacity=".78" pointerEvents="none"/>
    <path d={compact?'M0 135 Q80 111 155 145 T440 123 V155 Q285 169 166 157 T0 163Z':
      'M0 121 Q100 105 209 132 T620 118 V145 Q405 157 224 145 T0 150Z'} fill="#a5bd80" opacity=".65"/>
    <path d={compact?'M0 331 Q87 308 185 337 T440 327 V367 Q314 382 188 358 T0 362Z':
      'M0 258 Q93 241 220 269 T620 250 V282 Q431 300 227 286 T0 286Z'} fill="#84a86a" opacity=".35"/>
    <rect width={width} height={height} fill="url(#farm-grass-texture)" opacity=".1" pointerEvents="none"/>
    {trails.map((d,i)=><g key={`trail-${i}`} pointerEvents="none">
      <path d={d} fill="#c7ab7d" stroke="#a48e67" strokeWidth=".8" opacity=".88"/>
      <path d={d} fill="url(#farm-gravel)" opacity=".45"/>
    </g>)}
    <path d={compact?'M0 423 Q115 409 220 426 T440 420 V444 Q325 456 220 446 T0 447Z':
      'M0 302 Q150 288 290 308 T620 300 V330 Q460 347 290 332 T0 333Z'} fill="#c1a377"/>
    <path d={compact?'M0 423 Q115 409 220 426 T440 420 V444 Q325 456 220 446 T0 447Z':
      'M0 302 Q150 288 290 308 T620 300 V330 Q460 347 290 332 T0 333Z'} fill="url(#farm-gravel)" opacity=".55" pointerEvents="none"/>
    <path d={compact?'M0 430 Q115 416 220 433 T440 427':'M0 309 Q150 295 290 315 T620 307'}
      stroke="#d6bb8d" strokeWidth="3" fill="none" opacity=".7"/>
    {(compact?[[20,437],[98,426],[206,438],[317,436],[410,429]]:[[25,318],[92,311],[180,310],[275,319],[367,326],[475,317],[570,312]])
      .map(([x,y])=><g key={x} transform={`translate(${x} ${y})`} pointerEvents="none" fill="#9e805b" opacity=".65">
        <ellipse rx="3" ry="1.4"/><ellipse cx="7" cy="3" rx="2" ry="1"/><ellipse cx="-5" cy="4" rx="1.8" ry="1"/>
      </g>)}
    {(()=>{const back=Number(career.yard_expansions??0)>0?-10.85:-7.8;
      const corners=[[-5.6,back],[5.6,back],[5.6,-4.7],[-5.6,-4.7]] as [number,number][];
      const points=corners.map(p=>projectYard(p).join(',')).join(' ');
      const expanded=Number(career.yard_expansions??0)>0;
      const free=level(career)>=2 && !placing && !brush && career.buildings.length<4+2*Number(career.yard_expansions??0)
        ? nearestYard(career.buildings,expanded,0,-1,undefined,career.yard_decor) : null;
      const marker=free ? projectYard(selectedYard??free) : null;
      const open=(point:YardPoint)=>{const nearest=nearestYard(career.buildings,expanded,0,-1,point,career.yard_decor);if(nearest) onYard(nearest);};
      if(level(career)<2 && !placing) return null;
      return <><polygon points={points} fill={level(career)>=2?'#b3a579':'#a5b57c'} stroke="#8e855b" strokeWidth="2"/>
        <polygon points={points} fill={level(career)>=2?'url(#farm-gravel)':'url(#farm-grass-texture)'} opacity=".45" pointerEvents="none"/>
        {placing && <g pointerEvents="none" aria-hidden="true" strokeWidth=".7">
          <path d={placementDots.clear} fill="#e1f4ad" stroke="#426337"/>
          <path d={placementDots.linked} fill="#ffda72" stroke="#775328"/>
        </g>}
        {free && marker && <g role="button" tabIndex={0} aria-label={ft('Build on yard')}
          className="cursor-pointer" onClick={e=>{
            const root=svg.current;
            const point=e.detail && root ? yardAt(root,e.clientX,e.clientY) : free;
            open(point??free);
          }} onKeyDown={e=>{if(e.key==='Enter' || e.key===' ') {e.preventDefault();open(free);}}}>
          <polygon points={points} fill="transparent"/>
          <g transform={`translate(${marker[0]} ${marker[1]})`} pointerEvents="none">
            <ellipse rx="25" ry="10" fill="#d8c88c" stroke="#f3e2a2" strokeWidth="2" strokeDasharray="4 3"/>
            {selectedYard && yardPreview ? <g opacity=".82" aria-hidden="true">
              <BuildingArt kind={yardPreview.kind} modules={yardPreview.modules}/>
            </g> : <><circle cy="-9" r="11" fill="#365840" stroke="#f7df91" strokeWidth="2"/>
              <path d="M-5 -9H5 M0 -14V-4" stroke="#fff1c6" strokeWidth="2.5" strokeLinecap="round"/></>}
          </g>
        </g>}
      </>;})()}
    {(compact?[[20,48,.85],[122,46,.8],[385,42,.85],[424,87,.8],[14,310,.65],[425,315,.7]]:
      [[25,50,.9],[75,85,1],[545,50,.85],[594,85,.95],[24,245,.75],[590,260,.8]]).map(([x,y,s])=><Tree key={`${x}-${y}`} x={x} y={y} scale={s}/>)}
    <Pond x={compact?285:445} y={compact?36:35}/>
    {(compact?[[20,120,.8],[408,120,.7],[23,382,1],[48,391,.7],[389,393,.85],[425,405,.65]]:
      [[22,111,.8],[51,116,.65],[594,112,.8],[32,275,.85],[58,284,.65],[562,285,.9],[587,276,.7]])
      .map(([x,y,s])=><Shrub key={`${x}-${y}`} x={x} y={y} scale={s}/>)}
    {!placing && !brush && <Interactive x={compact?75:130} y={compact?88:81}
      label={ft('Open farm market')} description={ft('Sell crops and products')} onClick={onMarket}
      onFocus={()=>focusAt(compact?75:130,compact?88:81)}>
    <g transform={compact?'scale(.9)':undefined}>
      <rect x="-47" y="-61" width="94" height="94" rx="12" fill="transparent"/>
      <path d="M-45 11 L-1 36 L52 12 L39 4 L-4 25Z" fill="#435535" opacity=".3"/>
      <image href={barnArt} x="-46" y="-60" width="92" height="90" preserveAspectRatio="xMidYMax meet" pointerEvents="none"/>
      {career.crates>0 && <g transform="translate(31 17)" pointerEvents="none" aria-hidden="true">
        {[0,1,2].slice(0,Math.min(3,career.crates)).map((_,i)=><g key={i} transform={`translate(${i===1?9:0} ${i===2?-9:i===1?3:0})`}>
          <path d="M-6 -4 L0 -7 L7 -4 L1 0Z" fill="#d7ab70" stroke="#745235" strokeWidth="1"/>
          <path d="M-6 -4 L1 0 V6 L-6 2Z" fill="#ad7846" stroke="#745235" strokeWidth="1"/>
          <path d="M1 0 L7 -4 V2 L1 6Z" fill="#8d623d" stroke="#745235" strokeWidth="1"/>
        </g>)}
      </g>}
      <g transform="translate(-8 26)" pointerEvents="none" aria-hidden="true">
        <rect x="-19" y="-8" width="38" height="15" rx="5" fill="#36553a" stroke="#e5ce87" strokeWidth="1.2"/>
        <text y="2.5" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#fff1c6">{ft('Market')}</text>
      </g>
    </g>
    </Interactive>}
    {(placing || brush) && <g transform={compact?'translate(75 88) scale(.9)':'translate(130 81)'} pointerEvents="none">
      <path d="M-45 11 L-1 36 L52 12 L39 4 L-4 25Z" fill="#435535" opacity=".3"/>
      <image href={barnArt} x="-46" y="-60" width="92" height="90" preserveAspectRatio="xMidYMax meet"/>
    </g>}
    <Fence x={compact?151:220} y={compact?75:76} length={compact?248:350}/>
    {starterView && <g pointerEvents="none" aria-hidden="true">
      <FarmCart x={124} y={113}/>
      <Tree x={28} y={302} scale={.82}/><Tree x={55} y={320} scale={.65}/>
      <Shrub x={90} y={320} scale={.75}/><Shrub x={309} y={302} scale={.9}/>
      <Tree x={329} y={314} scale={.75}/>
      <Wildflowers x={72} y={286}/><Wildflowers x={283} y={284} flip/>
      <Meadow x={116} y={304}/><Meadow x={252} y={313}/>
    </g>}
    {!compact && starterFarm && <g pointerEvents="none" aria-hidden="true">
      <FarmCart x={181} y={115}/>
      <Shrub x={91} y={136} scale={.8}/><Shrub x={505} y={112} scale={.85}/>
      <Wildflowers x={101} y={209}/><Wildflowers x={406} y={222} flip/>
      <Meadow x={204} y={253}/><Meadow x={463} y={248}/>
      <Tree x={42} y={292} scale={.85}/><Tree x={578} y={294} scale={.9}/>
    </g>}
    {!placing && !brush && career.fleet_ids.map((id,index)=>{
      const x=(compact?106:162)+index*(compact?38:42), y=compact?123:101;
      return <Interactive key={id} x={x} y={y}
        label={career.designs.find(d=>d.id===id)?.name??`Rover ${id}`}
        description={ft('Open robot studio')} onClick={()=>onRover(id)} onFocus={()=>focusAt(x,y)}>
        <rect x="-20" y="-20" width="40" height="37" fill="transparent"/>
        <ParkedRover career={career} id={id}/>
      </Interactive>;
    })}
    {(compact?[[24,160,40],[420,200,44],[24,294,43],[410,365,48],[78,413,48]]:
      [[30,163,48],[602,182,48],[34,252,48],[574,289,53],[357,294,42]]).map(([x,y,size],i)=><image key={`stone-${x}-${y}`}
        href={stoneMeadowArt} x={x-size/2} y={y-size*142/360} width={size} height={size*142/360}
        transform={i%2?`translate(${2*x} 0) scale(-1 1)`:undefined} pointerEvents="none" aria-hidden="true"/>)}
    {(compact?[[28,145],[411,148],[25,211],[410,267],[23,355],[412,385]]:
      [[26,135],[203,55],[594,134],[24,205],[585,222],[40,325],[305,244],[420,300]]).map(([x,y])=><Meadow key={`${x}-${y}`} x={x} y={y}/>)}
    {(compact?[[22,235],[150,232],[28,334],[395,350],[170,397]]:
      [[20,221],[88,151],[592,195],[74,281],[516,286]]).map(([x,y],i)=>
        <Wildflowers key={`${x}-${y}`} x={x} y={y} flip={i%2===1}/>)}
    {(career.yard_decor??[]).map((d,i)=>{
      const [x,y]=projectYard(d.position);
      return <g key={i} transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
        <YardDecorArt kind={d.kind} rotation={d.rotation}/>
      </g>;
    })}
    {!placement && !dragPreview && (()=>{
      const links=yardActiveLinks(career.buildings);
      return links.map(({a,b,service})=>{
        const from=career.buildings.find(item=>item.slot===a),to=career.buildings.find(item=>item.slot===b);
        if(!from || !to) return null;
        const [x,y]=projectYard(yardCenter(from)),[nx,ny]=projectYard(yardCenter(to));
        const selected=selectedBuildingSlot===a || selectedBuildingSlot===b;
        return <g key={`route-${a}-${b}`} pointerEvents="none" aria-hidden="true" opacity={selected?1:.65}>
          <path d={`M${x} ${y} L${nx} ${ny}`} stroke="#705e3e" strokeWidth={selected?6:4} strokeLinecap="round"/>
          <path d={`M${x} ${y} L${nx} ${ny}`} stroke={service?'#9de0c4':'#f4d57d'}
            strokeWidth={selected?3:2} strokeDasharray="4 3" strokeLinecap="round"/>
        </g>;
      });
    })()}
    {selectedYard && yardPreview && !placement && (()=>{
      const benefit=placementRouteBenefit(career.buildings,yardPreview.kind,selectedYard);
      if(!benefit.service && !benefit.transfer) return null;
      const neighbor=yardPartnerNeighbor(career.buildings,{kind:yardPreview.kind,level:1,slot:-1,rotation:0,position:selectedYard});
      if(!neighbor) return null;
      const [x,y]=projectYard(selectedYard),[nx,ny]=projectYard(yardCenter(neighbor));
      return <path d={`M${x} ${y} L${nx} ${ny}`} stroke={benefit.service?'#9de0c4':'#f4d57d'}
        strokeWidth="4" strokeDasharray="5 4" pointerEvents="none" aria-hidden="true"/>;
    })()}
    {placement && (()=>{
      const source={kind:placement.kind,level:1,slot:placement.movingSlot??-1,
        rotation:placement.rotation,position:placement.position};
      const neighbor=yardPartnerNeighbor(career.buildings,source);
      if(!neighbor) return null;
      const [x,y]=projectYard(placement.position),[nx,ny]=projectYard(yardCenter(neighbor));
      return <path d={`M${x} ${y} L${nx} ${ny}`} stroke="#f4d57d" strokeWidth="4" strokeDasharray="5 4" pointerEvents="none"/>;
    })()}
    {[...career.buildings].filter(b=>b.slot!==placement?.movingSlot).sort((a,b)=>yardCenter(a)[1]-yardCenter(b)[1]).map(b=>{
      const building=(b.days_left??0)>0;
      const workshop=b.kind==='workshop' && b.level>0 && career.buildings.find(x=>x.kind==='workshop' && x.level>0)?.slot===b.slot;
      const jobs=workshop?(career.blend_jobs??[]):[];
      const ready=jobs.some(job=>job.ready_at<=Date.now()/1000);
      const useful=buildingQuick(b,career);
      const remaining=Math.max(0,Number(b.ready_at??(Date.now()/1000+(b.days_left??0)*60))-Date.now()/1000);
      const progress=1-remaining/(Math.max(1,Number(b.pending_level??1))*60);
      return <Interactive key={b.slot} x={projectYard(yardCenter(b))[0]} y={projectYard(yardCenter(b))[1]} pressed={selectedBuildingSlot===b.slot}
        label={`${b.name || BUILDINGS[b.kind]?.name || 'Building'}${b.queued?', waiting for builder':building?', under construction':useful?`, ${useful} available`:jobs.length?', producing':''}`} onClick={()=>onBuilding(b.slot)}
        onHold={!placing && !brush && !building && !workDisabled?()=>{dragged.current=true;onMoveBuilding(b.slot);}:undefined}
        onFocus={()=>focusAt(...projectYard(yardCenter(b)))}>
        <rect x="-31" y="-57" width="62" height="81" rx="5" fill="transparent" pointerEvents="all"/>
        {selectedBuildingSlot===b.slot && <ellipse cy="10" rx="37" ry="15" fill="#edc45e" fillOpacity=".28"
          stroke="#f8de83" strokeWidth="3" pointerEvents="none"/>}
        <g transform={`scale(${b.rotation%2?-1:1} 1)`}>
          {(!building || b.level>0) && <BuildingArt kind={b.kind} paint={b.paint} modules={b.modules}
            level={b.level+(previewUpgrade && selectedBuildingSlot===b.slot && !building && b.level<3?1:0)}
            stock={b.kind==='workshop' && b.level>0 && career.buildings.find(x=>x.kind==='workshop' && x.level>0)?.slot===b.slot
              ? career.blend_lots : undefined}/>}
        </g>
        {previewUpgrade && selectedBuildingSlot===b.slot && !building && b.level<3 && <text y="-58" textAnchor="middle"
          fontSize="11" fontWeight="bold" fill="#fff1c6" stroke="#243c30" strokeWidth="3" paintOrder="stroke"
          pointerEvents="none">L{b.level+1}</text>}
        {building && !b.queued && <ConstructionArt progress={progress} remaining={remaining} upgrade={b.level>0}/>}
        {b.awaiting_collection && !building && <g transform="translate(28 -43)" pointerEvents="none" aria-hidden="true">
          <g className="farm-building-ready">
            <circle r="11" fill="#edc45e" stroke="#354630" strokeWidth="2"/>
            <path d="M-5 0 l4 4 6 -8" fill="none" stroke="#354630" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </g>
        </g>}
        {b.queued && <g pointerEvents="none"><rect x="-24" y="-12" width="48" height="21" rx="6" fill="#edc45e" stroke="#354630" strokeWidth="2"/>
          <text y="2" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#203829">{ft('Queued')}</text></g>}
        {!useful && jobs.length>0 && <g transform="translate(29 -42)" pointerEvents="none" aria-hidden="true">
          <circle r="10" fill={ready?'#edc45e':'#a9c58a'} stroke="#354630" strokeWidth="2"/>
          <path d={ready?'M-5 0 l4 4 6 -8':'M0 -6 v6 l4 3'} fill="none" stroke="#354630" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>}
        {(b.name || selectedBuildingSlot===b.slot) && !building && <text y="27" textAnchor="middle" fontSize="10" fontWeight="bold"
          fill="#fff1c6" stroke="#243c30" strokeWidth="3" paintOrder="stroke" pointerEvents="none">
          {selectedBuildingSlot===b.slot?`${b.name || ft(BUILDINGS[b.kind].name)} · L${b.level}`:b.name}</text>}
      </Interactive>;
    })}
    {career.plots.map((state,i)=>{
      const [x,y]=plotPosition(i);
      // Unopened land stays part of the landscape until it can be expanded.
      if(state==='locked' && i!==career.plots.indexOf('locked') && i!==selected) return <g key={i}
        transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
        <path d="M-45 0 Q-22 -12 0 -21 Q24 -11 45 0 Q24 12 0 21 Q-22 12 -45 0Z"
          fill={i%2?'#91ac70':'#a4b97d'} opacity=".22"/>
        <path d={i%2?'M-29 1 q15 -7 27 -13 M-14 10 q17 -8 29 -15 M3 16 q15 -7 25 -13':
          'M-28 1 q12 -6 26 -13 M-13 9 q15 -7 28 -14 M4 16 q12 -6 23 -13'}
          stroke="#77975d" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".25"/>
        {(i*7)%5<2 && <image href={meadowArt} x={-24+(i%3)*9} y={-10+(i%2)*8} width={25+(i%3)*3}
          height={17+(i%3)*2} preserveAspectRatio="xMidYMax meet"/>}
        <image href={meadowArt} x={-12+(i%3)*5} y={-5} width="24" height="15"
          preserveAspectRatio="xMidYMax meet" opacity=".85"/>
      </g>;
      const work:FarmWork|undefined=state==='empty'?'plant':state==='planted'?'water':state==='ripe'?'harvest':undefined;
      const marked=showPlotSelection && selectedBuildingSlot===null && selected===i;
      const mark=marked && !guiding && !brush && !placement &&
        !feedback?.plots.some(p=>p.index===i) && work;
      const cost=work==='plant'?seedQuote(career,i)?.cost:undefined;
      return <g key={i} className="farm-plot-target"><Interactive x={x} y={y} description={work?ft(work==='plant'?`Plant · ${cost} coins`:work==='water'?'Water':'Harvest'):undefined}
        label={state==='locked' && i===career.plots.indexOf('locked')
          ?`${ft('Plot')} ${i+1}: ${ft('Unlock plot')} · ${PLOT_COSTS[i]} ${ft('coins')} · ${ft('Level')} ${PLOT_LEVELS[i]}${career.sales===0?' · '+ft('Sell crops first'):''}`
          :`Plot ${i+1}: ${state}`} pressed={brush?brush.indices.includes(i):marked} onClick={()=>onPlot(i)} onFocus={()=>focusAt(x,y)}>
        <g key={state} className="farm-plot-change"><Plot state={state} selected={brush?brush.indices.includes(i):marked} crop={career.plot_crops[i]} growthLeft={career.growth_left[i]} growthTotal={seedQuote(career,i,career.plot_crops[i])?.days??1} expandable={i===career.plots.indexOf('locked')}
          expansionCost={PLOT_COSTS[i]??0} requiredLevel={level(career)<PLOT_LEVELS[i]?PLOT_LEVELS[i]:0} needsSale={career.sales===0}
          canExpand={career.sales>0 && level(career)>=PLOT_LEVELS[i] && career.coins>=PLOT_COSTS[i]}/></g>
        {state==='empty' && career.plot_seed_choices?.[String(i)]!==undefined &&
          <g transform="translate(29 -20)" pointerEvents="none" aria-hidden="true">
            <path d="M0 0 V12" stroke="#705136" strokeWidth="2"/>
            <image href={[tomatoArt,beansArt,riceArt][cropForPlot(career,i)]} x="-10" y="-14" width="20" height="20"/>
          </g>}
        {state!=='locked' && <g className={'farm-plot-number'+(marked || brush?' is-visible':'')} pointerEvents="none" aria-hidden="true"><circle cy="31" r="8" fill="#304936" stroke="#e4c875" strokeWidth="1.5"/>
          <text y="35" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff7d9">{i+1}</text></g>}
        {!mark && work && !guiding && !brush && !placement && <g className={work==='plant'?'farm-plot-cue':''} transform="translate(35 -17)" pointerEvents="none" aria-hidden="true">
          {work==='plant'?<><rect x="-13" y="-8" width="29" height="16" rx="8" fill="#edc45e" stroke="#72552d"/>
            <text x="1" y="3.5" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#493b23">{cost}</text></>:
            <><circle r="9" fill="#edc45e" stroke="#72552d"/>
              <path d={work==='water'?'M0 -6 Q-6 1 -4 4 Q0 8 4 4 Q6 1 0 -6Z':'M-4 5 L3 -5 M-1 2 Q-6 2 -5 -2 Q-1 -3 -1 2 M1 -1 Q1 -5 5 -5 Q5 -1 1 -1'}
                fill={work==='water'?'#7aaeb9':'#78984d'} stroke="#354630" strokeWidth="1.2" strokeLinecap="round"/></>}
        </g>}
      </Interactive>
      {mark && work && <g transform={`translate(${x} ${y})`}>
        <PlotActionMark work={work} label={ft(work==='plant'?'Plant':work==='water'?'Water':'Harvest')} cost={cost}
          disabled={workDisabled || (work==='plant' && (cost===undefined || career.coins<cost))} onAction={()=>onPlotWork(i,work)}/>
      </g>}</g>;
    })}
    {(placement || dragPreview) && (()=>{
      const preview=placement ?? (dragPreview ? {kind:dragPreview.kind,position:dragPreview.position,rotation:0,paint:'original',modules:[],movingSlot:-1} : null);
      if(!preview) return null;
      const {position,rotation}=preview, [x,z]=position, [hx,hz]=yardHalf(rotation);
      const valid=yardValid(position,rotation,career.buildings,Number(career.yard_expansions??0)>0,preview.movingSlot??-1,career.yard_decor);
      const outline=([[x-hx,z-hz],[x+hx,z-hz],[x+hx,z+hz],[x-hx,z+hz]] as YardPoint[])
        .map(p=>projectYard(p).join(',')).join(' ');
      const [px,py]=projectYard(position);
      return <g data-placement-preview data-position={position.join(',')} data-rotation={rotation} role="img"
        aria-label={`Building preview, position ${position.join(', ')}, ${rotation*90} degrees, ${valid?'available':'blocked'}`}
        pointerEvents="none" opacity=".9">
        <polygon points={outline} fill={valid?'#c9db88':'#ce6850'} fillOpacity=".55" stroke={valid?'#ffdf75':'#9f3029'} strokeWidth="3" strokeDasharray="5 3"/>
        <g transform={`translate(${px} ${py}) scale(${rotation%2?-1:1} 1)`}><BuildingArt kind={preview.kind} paint={preview.paint} modules={preview.modules}/></g>
      </g>;
    })()}
    {!placement && feedback && <g key={feedback.serial} pointerEvents="none" aria-hidden="true">
      {feedback.plots.map(({index,label})=>{const [x,y]=plotPosition(index);
        return <g key={`plot-${index}`}>
          {label==='Harvested' && <MapParticles x={x} y={y} crop={career.plot_crops[index]}/>}
          <MapPop x={x} y={y-25} label={ft(label)}/>
        </g>;})}
      {feedback.buildings.map(({slot,label})=>{
        const b=career.buildings.find(item=>item.slot===slot);
        if(!b) return null;
        const [x,y]=projectYard(yardCenter(b));
        return <MapPop key={`building-${slot}`} x={x} y={y-53} label={ft(label)}/>;
      })}
      {feedback.reward && (()=>{
        const reward=feedback.reward!, building=career.buildings.find(b=>b.slot===reward.slot);
        const [x,y]=building?projectYard(yardCenter(building)):plotPosition(reward.plot);
        return <><MapParticles x={x} y={y-8} coins/><MapPop x={x} y={y-42} label={`+${reward.coins} ${ft('coins')}`}/></>;
      })()}
    </g>}
    {conditions!==0 && <g pointerEvents="none" aria-hidden="true">
      <rect width={width} height={height} fill={conditions===1?'#496e82':'url(#farm-heat)'} opacity={conditions===1?.16:1}/>
      {conditions===1 && <rect width={width} height={height} fill="url(#farm-rain)"/>}
    </g>}
    {!placing && !brush && career.buildings.map(b=>{
      const work=buildingQuick(b,career);
      if(!work) return null;
      const [x,y]=projectYard(yardCenter(b));
      const label=ft(work==='water'?'Water all planted plots':work==='harvest'?'Harvest all ripe plots':work==='sell'
        ?holdingDelivery(career)?'Open crop market':'Sell crops':'Review finished products');
      const actionLabel=work==='sell' && !holdingDelivery(career)?`${label} · +${sale(career).net} ${ft('coins')}`:label;
      const count=work==='water'?career.plots.filter(p=>p==='planted').length:
        work==='harvest'?career.plots.filter(p=>p==='ripe').length:0;
      const activate=()=>{if(!workDisabled) onBuildingQuick(b.slot,work);};
      return <g key={b.slot} transform={`translate(${x+29} ${y-42})`} role="button" tabIndex={workDisabled?-1:0}
        aria-disabled={workDisabled} aria-label={`${actionLabel} · ${b.name || ft(BUILDINGS[b.kind].name)}`}
        className="outline-none focus-visible:opacity-70" style={{cursor:workDisabled?'default':'pointer'}}
        onClick={e=>{e.stopPropagation();activate();}}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();activate();}}}>
        <title>{actionLabel}</title>
        <circle r="18" fill="transparent"/>
        <circle r="11" fill="#edc45e" stroke="#354630" strokeWidth="2"/>
        <path d={work==='water'?'M0 -7 Q-7 1 -4 5 Q0 9 4 5 Q7 1 0 -7Z':
          work==='harvest'?'M-5 6 L4 -6 M-2 2 Q-7 2 -6 -3 Q-2 -3 -2 2 M1 -1 Q1 -6 6 -6 Q6 -1 1 -1':
          work==='sell'?'M0 -7 V7 M4 -4 Q-4 -8 -4 -2 Q-4 0 1 1 Q6 3 3 5 Q0 8 -4 4':'M-5 0 l4 4 7 -8'}
          fill={work==='water'?'#7aaeb9':'none'} stroke="#354630" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        {count>1 && <g transform="translate(11 9)" pointerEvents="none" aria-hidden="true">
          <circle r="7" fill="#243c30" stroke="#edc45e" strokeWidth="1"/>
          <text y="3" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#fff1c6">{count}</text>
        </g>}
        {work==='sell' && !holdingDelivery(career) && <g transform="translate(0 -16)" pointerEvents="none" aria-hidden="true">
          <rect x="-20" y="-7" width="40" height="14" rx="7" fill="#243c30" stroke="#edc45e"/>
          <text y="3" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#fff1c6">+{sale(career).net}</text>
        </g>}
      </g>;
    })}
    </svg>
    {!placing && !brush && <button type="button" aria-label={ft('Weather forecast')} aria-expanded={forecastOpen} aria-controls="farm-forecast" onClick={()=>setForecastOpen(v=>!v)}
      className="absolute left-2 top-2 flex min-h-11 items-center gap-1 rounded-xl bg-[#243c30]/95 px-2 py-1 text-xs font-bold text-[#fff1c6]">
      <span aria-hidden="true">{conditions===1?'☂':conditions===2?'☀':'☼'}</span>
      {ft(conditions===1?'Rain':conditions===2?'Hot and dry':'Clear weather')} ▾
    </button>}
    {!placing && !brush && forecastOpen && (()=>{const next=forecastCropDay(career);
      return <section id="farm-forecast" aria-label={ft('Weather forecast')} className="absolute left-2 top-12 z-10 grid w-[min(270px,85%)] gap-2 rounded-xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-sm text-[#203829] shadow-lg">
        <div className="flex items-center justify-between"><strong>{ft('Weather forecast')}</strong>
          <button type="button" className="min-h-9 rounded-lg bg-[#e0e8c8] px-2 font-bold" onClick={()=>setForecastOpen(false)}>{ft('Close')}</button></div>
        {[1,2,3].map(offset=>{const w=weather(career,career.day+offset);return <div key={offset} className="flex justify-between gap-2">
          <span>{ft('Day')} {career.day+offset}</span><strong>{ft(w===1?'Rain':w===2?'Hot and dry':'Clear weather')}</strong>
        </div>;})}
        <div className="grid gap-1 rounded-lg bg-[#e0e8c8] p-2 text-xs">
          <strong>{ft('Next day crop impact')}</strong>
          <span>{next.cost} {ft('coins upkeep')}{next.shortfall>0?` · ${next.shortfall} ${ft('added to debt')}`:''}</span>
          {next.rainWatered>0 && <span>{next.rainWatered} {ft('plots watered by rain')}</span>}
          {next.ripe>0 && <span>{next.ripe} {ft('plots become ripe')}</span>}
          {next.collected>0 && <span>{next.collected} {ft('plots collected by harvest buildings')}</span>}
          {next.needsWater>0 && <span>{next.needsWater} {ft('plots will need water')}</span>}
          {career.fleet_ids.length>0 && <span>{ft('Rover work runs after this forecast.')}</span>}
          {!!(career.blend_jobs?.length || career.tool_order || activeRoverOrder(career)) &&
            <span>{ft('Advancing the day finishes workshop orders. Upkeep still applies.')}</span>}
        </div>
      </section>;
    })()}
    <div className="absolute right-2 top-2 flex items-center rounded-xl bg-[#243c30] p-0.5 text-[#fff1c6] shadow-md" aria-label="Farm view controls">
      <button className="min-h-11 min-w-11 rounded-lg font-black disabled:opacity-40" aria-label="Zoom out" disabled={zoom<=1} onClick={()=>zoomBy(1/1.4)}>−</button>
      <button className="min-h-11 min-w-11 rounded-lg" aria-label={ft('Show whole farm')} title={ft('Show whole farm')}
        onClick={()=>setCamera(homeCamera(width,height))}>
        <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5"/>
        </svg>
      </button>
      <button className="min-h-11 min-w-11 rounded-lg font-black disabled:opacity-40" aria-label="Zoom in" disabled={zoom>=2.5} onClick={()=>zoomBy(1.4)}>+</button>
    </div>
    {placing && <button type="button"
      className={'absolute left-2 top-2 min-h-9 rounded-xl px-3 text-xs font-bold shadow-md '+
        (panPlacement?'bg-[#edc45e] text-[#203829]':'bg-[#243c30] text-[#fff1c6]')}
      onClick={()=>{dragged.current=false;setPanPlacement(v=>!v);}}>
      {ft(panPlacement?'Move building':'Pan map')}
    </button>}
    {!placing && !brush && zoom>1 && (!starterView || Math.abs(cx-150)>20 || Math.abs(cy-150)>20 || zoom>homeZoom+.1) && <button type="button"
      className="absolute bottom-2 left-2 min-h-9 rounded-xl bg-[#243c30] px-3 text-xs font-bold text-[#fff1c6] shadow-md"
      onClick={()=>{dragged.current=false;const [x,y]=plotPosition(selected);setCamera(cameraAt(Math.max(homeZoom,1.4),x,y,width,height));}}>
      {ft('Center plot')}
    </button>}
    {!placing && !brush && !selectedYard && selectedBuildingSlot===null && level(career)>=2 && <button type="button" onClick={onSeeds}
      className="absolute bottom-2 right-2 min-h-11 rounded-xl bg-[#243c30] px-3 text-sm font-bold text-[#fff1c6] shadow-md">
      {ft('Seeds')} · {ft(CROPS[career.selected_crop])} ▾
    </button>}
  </section>;
}
function recommended(c:FarmCareer, selected:number): number {
  for (const s of ['ripe','planted']) {
    const i=c.plots.indexOf(s);if(i>=0) return i;
  }
  if (c.crates && !holdingDelivery(c)) return selected;
  for (const s of ['watered','empty']) {
    const i=c.plots.indexOf(s); if(i>=0) return i;
  }
  return selected;
}
function suggestedRoverTool(c:FarmCareer):number {
  const jobs:FarmWork[]=['water','harvest','plant'];
  const states=['planted','ripe','empty'];
  const scores=jobs.map((job,i)=>{
    const plots=c.plots.filter(p=>p===states[i]).length;
    return plots*(c.fleet_ids.some(id=>roverCanWork(c,id,job))?1:2);
  });
  return scores.indexOf(Math.max(...scores));
}
export default function SharedFarm({onPlay3D,onLearn,onLegacy}: {onPlay3D:()=>void;onLearn:()=>void;onLegacy:()=>void}) {
  const ft=useFarmText();
  const [save,setSave]=useState(readShared);
  const [selected,setSelected]=useState(()=>recommended(save.data,0));
  const [manualPlot,setManualPlot]=useState(false);
  const [seedScope,setSeedScope]=useState<'plot'|'farm'>('plot');
  const [brush,setBrush]=useState<BrushSelection|null>(null);
  const [brushPan,setBrushPan]=useState(false);
  const [yardCatalogOpen,setYardCatalogOpen]=useState(false);
  const [yardQuickKind,setYardQuickKind]=useState<BuildingKind|null>(null);
  const [yardQuickParts,setYardQuickParts]=useState<Partial<Record<BuildingKind,string[]>>>({});
  const [sheet,setSheet]=useState<'build'|'decor'|'target'|'workshop'|'customize'|'rover'|'library'|'program'|'blends'|'products'|'market'|'studio'|'seeds'|'path'|'office'|'region'|'guide'|'menu'|'work'|null>(null);
  const [buildTarget,setBuildTarget]=useState<BuildingKind>('workshop');
  const [editingPlan,setEditingPlan]=useState<BuildPlan|null>(null);
  const [editingProduct,setEditingProduct]=useState<BlendRecipe|null>(null);
  useEffect(()=>{if(sheet!=='blends') setEditingProduct(null);},[sheet]);
  const [levelReveal,setLevelReveal]=useState<number|null>(null);
  const [roverSource,setRoverSource]=useState<{id:number;copy:boolean}|null>(null);
  const [programId,setProgramId]=useState<number|undefined>();
  const [libraryId,setLibraryId]=useState<number|undefined>();
  const [readyRoverId,setReadyRoverId]=useState<number|null>(null);
  const [roverSaleReceipt,setRoverSaleReceipt]=useState<{name:string;price:number}|null>(null);
  const [placement,setPlacement]=useState<Placement|null>(null);
  const [designHistory,setDesignHistory]=useState<DesignHistory>({past:[],future:[]});
  const [placementDesign,setPlacementDesign]=useState(false);
  const [placementTypesOpen,setPlacementTypesOpen]=useState(false);
  const [placementOptions,setPlacementOptions]=useState(false);
  const placementDrafts=useRef<Partial<Record<BuildingKind,Pick<Placement,'paint'|'modules'|'name'>>>>({});
  const [planName,setPlanName]=useState('');
  const [planFeedback,setPlanFeedback]=useState('');
  const [notice,setNotice]=useState('');
  const [feedback,setFeedback]=useState<MapFeedback|null>(null);
  const feedbackSerial=useRef(0);
  const [showInvestment,setShowInvestment]=useState(false);
  const [hint,setHint]=useState('');
  const [adBusy,setAdBusy]=useState(false);
  const [tick,setTick]=useState(0);
  const [buildingSlot,setBuildingSlot]=useState<number|null>(null);
  const [previewUpgrade,setPreviewUpgrade]=useState(false);
  const [buildingOptionsOpen,setBuildingOptionsOpen]=useState(false);
  useEffect(()=>{setPreviewUpgrade(false);setBuildingOptionsOpen(false);},[buildingSlot]);
  const [buildPoint,setBuildPoint]=useState<YardPoint|null>(null);
  const [editDraft,setEditDraft]=useState<{slot:number;paint:string;modules:string[]}|null>(null);
  const [legacyAvailable]=useState(()=>{try{return !!localStorage.getItem('agrifarma_career_state_v1');}catch{return false;}});
  const dialog=useRef<HTMLDialogElement>(null);
  const actionPanel=useRef<HTMLElement|null>(null);
  const hudPanel=useRef<HTMLElement|null>(null);
  const dockPanel=useRef<HTMLDivElement>(null);
  const mapPanel=useRef<HTMLDivElement>(null);
  const buildingDrag=useRef<{id:number;x:number;y:number;moved:boolean;point:YardPoint|null}|null>(null);
  const suppressBuildingClick=useRef(false);
  const [dragPreview,setDragPreview]=useState<{kind:BuildingKind;position:YardPoint}|null>(null);
  useEffect(()=>()=>{buildingDrag.current=null;},[]);
  const mainPanel=useRef<HTMLElement>(null);
  const c=save.data;
  const roverOrder=activeRoverOrder(c);
  const readyRover=c.designs.find(d=>d.id===readyRoverId);
  const readyRoverQuote=readyRover?roverProductionQuote(c,readyRover.id):null;
  useEffect(()=>{
    if(!feedback) return;
    const timer=window.setTimeout(()=>setFeedback(null),1500);
    return ()=>window.clearTimeout(timer);
  },[feedback]);
  // Time based construction is displayed without loading the 3D engine.
  const view=useMemo(()=>{
    const snapshot=structuredClone(c);
    finishProjects(snapshot);
    return snapshot;
  },[c,tick]);
  const firstProduct=useMemo(()=>view.first_blend_started?null:readyProductIdea(view),[view]);
  useEffect(()=>{
    // Persist completions on return as well as during play. Other views and the
    // 3D save bridge must see the finished buildings, not the old project state.
    if(!save.available || save.conflict) return;
    const completed=view.buildings.filter(b=>{
      const before=c.buildings.find(x=>x.slot===b.slot);
      return !!before && (before.days_left??0)>0 && (b.days_left??0)===0 && b.level>before.level;
    });
    const started=view.buildings.some(b=>!b.queued && c.buildings.some(old=>old.slot===b.slot && old.queued));
    if(!completed.length && !started) return;
    if(!writeShared(save,view)) {setSave(readShared());return;}
    setSave(readShared());
    if(!completed.length) return;
    setNotice(`${BUILDINGS[completed[0].kind].name} is ready.`);
    setFeedback({serial:++feedbackSerial.current,plots:[],buildings:completed.map(b=>({slot:b.slot,label:'Ready'}))});
  },[c,view,save]);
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
    }).concat((c.blend_jobs??[]).flatMap(job=>{
      const remaining=job.ready_at*1000-now;return remaining>0?[remaining]:[];
    })).concat(roverOrder && roverOrder.ready_at*1000>now
      ?[((roverOrder.ready_at*1000-now)%60000)||60000]:[]);
    if(c.tool_order && c.tool_order.readyAt>now) waits.push(c.tool_order.readyAt-now);
    if(!waits.length) return;
    const timer=window.setTimeout(()=>setTick(n=>n+1),Math.min(60000,...waits)+30);
    const resume=()=>{if(document.visibilityState==='visible') setTick(n=>n+1);};
    document.addEventListener('visibilitychange',resume);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[c.buildings,c.blend_jobs,c.tool_order,roverOrder?.ready_at,tick]);
  useEffect(()=>{
    if(sheet && !dialog.current?.open) dialog.current?.showModal();
    if(!sheet && dialog.current?.open) dialog.current?.close();
    if(sheet && dialog.current) dialog.current.scrollTop=0;
  },[sheet]);
  function act(action:FarmAction): boolean {
    const result=applyFarmAction(c,action);
    setNotice(result.message);
    if(!result.changed) return false;
    if(!writeShared(save,result.data)) {setSave(readShared());setNotice('The save changed in another tab. Review it before continuing.');return false;}
    const plots=result.data.plots.flatMap((next,index)=>{
      const before=c.plots[index];
      if(before===next) return [];
      const label=before==='locked'?'Land open':next==='planted'?'Planted':next==='watered'?'Watered':
        next==='ripe'?'Ready':before==='ripe'?'Harvested':'';
      return label?[{index,label}]:[];
    }).slice(0,5);
    const buildings=result.data.buildings.flatMap(b=>{
      const before=c.buildings.find(x=>x.slot===b.slot);
      if(!before) return [{slot:b.slot,label:'Building'}];
      if((b.days_left??0)>0 && (before.days_left??0)===0) return [{slot:b.slot,label:'Upgrading'}];
      return [];
    }).slice(0,3);
    const completed=result.data.buildings.filter(b=>{
      const before=c.buildings.find(x=>x.slot===b.slot);
      return before && (before.days_left??0)>0 && (b.days_left??0)===0 && b.level>before.level;
    });
    const earned=result.data.coins-c.coins;
    const rewardKind=action.type.startsWith('blend')?'workshop':
      ['sell','marketSell','deliver'].includes(action.type)?'silo':null;
    const rewardBuilding=earned>0 && rewardKind?c.buildings.find(b=>b.level>0 && b.kind===rewardKind):undefined;
    const reward=earned>0?{coins:earned,plot:selected,slot:rewardBuilding?.slot}:undefined;
    if(plots.length || buildings.length || reward) setFeedback({serial:++feedbackSerial.current,plots,buildings,reward});
    setSave(readShared());
    if(action.type==='level') {
      setLevelReveal(level(result.data));
    }
    if(action.type==='build' || action.type==='expand') setLevelReveal(null);
    setPreviewUpgrade(false);
    setShowInvestment(action.type==='sell' || action.type==='level' || action.type==='deliver');
    if(action.type!=='crop') {setSelected(recommended(result.data,selected));setManualPlot(false);}
    return true;
  }
  function editBuildingPlan(plan:BuildPlan) {
    setEditingPlan({...plan,modules:[...plan.modules]});setBuildTarget(plan.kind);
    setBuildingSlot(null);setBuildPoint(null);setNotice('');setSheet('target');
  }
  function collectRoverSale() {
    if(!roverOrder || !act({type:'roverCollect'})) return false;
    setRoverSaleReceipt({name:roverOrder.name,price:roverOrder.price});
    return true;
  }
  function openRover() {
    if(guideStage(c)===6 && !save.conflict && save.available) act({type:'guideStudio'});
    setNotice('');setRoverSource(null);setLibraryId(undefined);
    if(c.designs.some(d=>d.assembly.every(isRoverPart) && layoutReady(d.assembly.filter(isRoverPart)))) setSheet('library');
    else {
      const draft=c.designs.find(d=>d.assembly.length>0 && d.assembly.every(isRoverPart) && !layoutIssue(d.assembly));
      if(draft) startRover(draft.id); else setSheet('rover');
    }
  }
  function openStudio() {
    if(guideStage(c)===6 && !save.conflict && save.available) act({type:'guideStudio'});
    setNotice('');setSheet('studio');
  }
  function startRover(id?:number,copy=false) {
    setRoverSource(id===undefined?null:{id,copy});setNotice('');setSheet('rover');
  }
  function openProgram(id?:number) {setProgramId(id);setNotice('');setSheet('program');}
  function resolve(useLight:boolean) {
    try {resolveShared(useLight);setSave(readShared());setNotice('Save choice applied.');}
    catch {setNotice('Browser storage is unavailable.');}
  }
  function beginPlacement(draft:Pick<Placement,'kind'|'paint'|'modules'|'rotation'>,name='',preferred?:YardPoint,openDesign=false) {
    if(save.conflict || !save.available) {setNotice('Review your farm save before building.');return;}
    if(view.buildings.length>=4+2*Number(c.yard_expansions??0)) {setSheet('build');setNotice('The yard is full. Expand it first.');return;}
    const expanded=Number(c.yard_expansions??0)>0;
    const connects=!!yardPartnerKind(draft.kind);
    // Respect a spot chosen on the map; otherwise suggest a useful transfer route.
    const linked=connects && !buildPoint && !preferred
      ?linkedYard(view.buildings,draft.kind,expanded,draft.rotation,-1,[-4.5,-6.25],c.yard_decor):null;
    const position=linked??nearestYard(view.buildings,expanded,draft.rotation,-1,preferred??buildPoint??undefined,c.yard_decor);
    if(!position) {setSheet('build');setNotice('The yard is full. Expand it or move a building first.');return;}
    placementDrafts.current={};
    setDesignHistory({past:[],future:[]});
    setPlanName(name);setPlanFeedback('');setBuildPoint(null);
    // Start on the map with a quick fitting, and open the full editor only on request.
    setPlacementDesign(openDesign);setPlacementTypesOpen(false);setPlacementOptions(false);setPlacement({...draft,modules:[...draft.modules],position,name});
    setSheet(null);setNotice('');
    window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));
  }
  function buildAt(kind:BuildingKind,point:YardPoint,design?:Pick<BuildPlan,'paint'|'modules'|'rotation'|'name'>) {
    const slots=4+2*Number(c.yard_expansions??0);
    const slot=Array.from({length:slots},(_,i)=>i).find(i=>!c.buildings.some(b=>b.slot===i));
    if(slot===undefined) {setNotice('The yard is full. Expand it first.');return;}
    if(act({type:'build',kind,paint:design?.paint??'original',modules:design?.modules??[],
      rotation:design?.rotation??0,name:design?.name,position:point})) {
      setBuildPoint(null);setBuildingSlot(slot);
      window.requestAnimationFrame(()=>actionPanel.current?.scrollIntoView({block:'nearest'}));
    }
  }
  function dragBuildingPoint(x:number,y:number):YardPoint|null {
    const map=mapPanel.current?.querySelector<SVGSVGElement>('svg[aria-label="Farm map"]');
    const matrix=map?.getScreenCTM(), rect=map?.getBoundingClientRect();
    if(!map || !matrix || !rect || x<rect.left || x>rect.right || y<rect.top || y>rect.bottom) return null;
    const p=new DOMPoint(x,y).matrixTransform(matrix.inverse());
    const [wx,wz]=mapYardPosition(map.dataset.compact==='true'?[(p.x-160)/.73+200,p.y-5]:[p.x,p.y]);
    const expanded=Number(c.yard_expansions??0)>0;
    if(wx < -5.6 || wx > 5.6 || wz < (expanded?-10.85:-7.8) || wz > -4.7) return null;
    return snapYard(wx,wz);
  }
  function snapshotDesign(p:Placement):DesignSnapshot {
    return {paint:p.paint,modules:[...p.modules]};
  }
  function updatePlacementDesign(patch:Partial<DesignSnapshot>) {
    if(!placement || placement.movingSlot!==undefined) return;
    const next={...snapshotDesign(placement),...patch};
    if(next.paint===placement.paint && JSON.stringify(next.modules)===JSON.stringify(placement.modules)) return;
    const before=snapshotDesign(placement);
    setDesignHistory(h=>({past:[...h.past.slice(-23),before],future:[]}));
    setPlacement(p=>p?{...p,...next}:p);setPlanFeedback('');
  }
  function togglePlacementFitting(id:string) {
    if(!placement) return;
    const parts=placement.modules;
    updatePlacementDesign({modules:parts.includes(id)?parts.filter(m=>m!==id):[...parts,id]});
  }
  function stepDesign(redo:boolean) {
    if(!placement) return;
    const source=redo?designHistory.future:designHistory.past;
    const next=source[source.length-1];
    if(!next) return;
    const current=snapshotDesign(placement);
    setDesignHistory(h=>redo?{past:[...h.past,current],future:h.future.slice(0,-1)}:
      {past:h.past.slice(0,-1),future:[...h.future,current]});
    setPlacement(p=>p?{...p,...next}:p);setPlanFeedback('');
  }
  function beginMove(slot?:number) {
    const b=slot===undefined?selectedBuilding:view.buildings.find(item=>item.slot===slot);
    if(!b || (b.days_left??0)>0 || save.conflict || !save.available) return;
    setBuildingSlot(b.slot);
    setPlacementDesign(false);setPlacementTypesOpen(false);setPlacementOptions(false);setPlacement({kind:b.kind,paint:b.paint,modules:b.modules??[],rotation:b.rotation,position:yardCenter(b),movingSlot:b.slot});
    setSheet(null);setNotice('');
    window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));
  }
  function movePlacement(dx:number,dz:number) {
    setPlacement(p=>p ? {...p,position:snapYard(p.position[0]+dx*.5,p.position[1]+dz*.5)} : p);
  }
  const state=c.plots[selected] ?? 'empty';
  const readyLevel=level(c)<7 && c.sales>=LEVELS[level(c)];
  const rank=level(c), goal=rank<7?LEVELS[rank]:LEVELS[6], start=LEVELS[rank-1]??0;
  const progress=rank===7?100:Math.max(0,Math.min(100,(c.sales-start)/(goal-start)*100));
  const guide=guideStage(c);
  let guideTitle=guide===3 && !c.plots.includes('ripe') ?
    (c.plots.includes('planted')?'Water the crop':'Advance until crops ripen') :
    guide===5 && readyLevel ? 'Level up to expand' : GUIDE_STEPS[guide]?.[0];
  // Perform the next available guide step directly, with its cost visible.
  const guideEmpty=c.plots.indexOf('empty'), guidePlanted=c.plots.indexOf('planted'),
    guideWatered=c.plots.indexOf('watered'), guideRipe=c.plots.indexOf('ripe'), guideLocked=c.plots.indexOf('locked');
  const guideSeed=guideEmpty>=0?seedQuote(c,guideEmpty):null;
  let guideAction:FarmAction|null=null, guideButton='Show me';
  if(guide===0 && guideSeed && c.coins>=guideSeed.cost) {
    guideAction={type:'plant',index:guideEmpty}; guideButton=`Plant ${CROPS[cropForPlot(c,guideEmpty)]} · ${guideSeed.cost} coins`;
  } else if((guide===1 || (guide===3 && guideRipe<0)) && guidePlanted>=0) {
    guideAction={type:'water',index:guidePlanted}; guideButton='Water crop';
  } else if((guide===2 || guide===3) && guideWatered>=0 && guideRipe<0) {
    guideAction={type:'day'}; guideButton='Advance day';
  } else if(guide===3 && guideRipe>=0) {
    guideAction={type:'harvest',index:guideRipe}; guideButton='Harvest';
  } else if(guide===4 && c.crates>0 && !holdingDelivery(c)) {
    guideAction={type:'sell'}; guideButton='Sell crops';
  } else if(guide===5 && readyLevel) {
    guideAction={type:'level'}; guideButton='Level up';
  } else if(guide===5 && guideLocked>=0 && c.sales>0 && level(c)>=PLOT_LEVELS[guideLocked] && c.coins>=PLOT_COSTS[guideLocked]) {
    guideAction={type:'expand',index:guideLocked}; guideButton=`Expand · ${PLOT_COSTS[guideLocked]} coins`;
  } else if(guide===6) guideButton='Open studio';
  else if(guide===7) guideButton=c.designs.some(d=>d.assembly.every(isRoverPart) && layoutReady(d.assembly.filter(isRoverPart)))?'Test rover':'Design a rover';
  // If an expansion is unaffordable, keep the guide on an action that earns
  // resources instead of directing the player to a locked plot.
  if(guide<=5 && !guideAction) {
    const affordable=c.plots.findIndex((p,i)=>p==='empty' && (seedQuote(c,i)?.cost??Infinity)<=c.coins);
    if(readyLevel) {guideAction={type:'level'};guideTitle='Level up';guideButton='Level up';}
    else if(deliveryReady(c)) {guideAction={type:'deliver'};guideTitle='Deliver crop order';guideButton='Deliver crop order';}
    else if(guideRipe>=0) {guideAction={type:'harvest',index:guideRipe};guideTitle='Harvest the crop';guideButton='Harvest';}
    else if(c.crates>0 && !holdingDelivery(c)) {guideAction={type:'sell'};guideTitle='Sell your crops';guideButton='Sell crops';}
    else if(guidePlanted>=0) {guideAction={type:'water',index:guidePlanted};guideTitle='Water the crop';guideButton='Water crop';}
    else if(guideWatered>=0) {guideAction={type:'day'};guideTitle='Advance the day';guideButton='Advance day';}
    else if(affordable>=0) {guideAction={type:'plant',index:affordable};guideTitle='Plant your first crop';
      guideButton=`Plant ${CROPS[cropForPlot(c,affordable)]} · ${seedQuote(c,affordable)?.cost} coins`;}
    else if(c.coins<5 && !c.crates && !c.plots.some(p=>['planted','watered','ripe'].includes(p))) {
      guideAction={type:'recover'};guideTitle='Claim supplies';guideButton='Claim supplies · +12';
    }
  }
  const guideVisible=guide<GUIDE_STEPS.length && !c.lesson_hidden;
  // The first harvest teaches the controls. After expansion, building and
  // robotics are player choices and must not take over the farm action bar.
  const guidePrimary=guideVisible && guide<6 && !manualPlot && !!guideAction;
  const guidePlot=guidePrimary && guideAction && 'index' in guideAction && typeof guideAction.index==='number'
    ? guideAction.index : guidePrimary && guideAction?.type==='day' ? guideWatered : -1;
  const mapSelected=guidePlot>=0?guidePlot:selected;
  function workAct(action:FarmAction) {
    if(act(action)) setSheet(null);
  }
  function showGuideStep() {
    if(guide===6) {openStudio();return;}
    if(guide===7) {
      const ready=c.designs.find(d=>d.assembly.every(isRoverPart) && layoutReady(d.assembly.filter(isRoverPart)));
      if(ready) openProgram(ready.id); else openRover();
      return;
    }
    if(guide===5 && readyLevel) {setManualPlot(false);setNotice('');actionPanel.current?.scrollIntoView({block:'center'});return;}
    const target=guideTarget(c,guide);
    if(target>=0) {setSelected(target);setManualPlot(true);} else setManualPlot(false);
    setNotice('');setHint('');actionPanel.current?.scrollIntoView({block:'center'});
  }
  const nextLocked=c.plots.indexOf('locked');
  const expansionReady=nextLocked>=0 && c.sales>0 && level(c)>=PLOT_LEVELS[nextLocked] && c.coins>=PLOT_COSTS[nextLocked];
  const q=sale(c);
  const order=delivery(c);
  let productAction=false;
  const seedCost = seedQuote(c,selected)?.cost ?? Infinity;
  let action:FarmAction={type:'day'};
  let actionText='Advance day';
  // Keep the first ingredient when the workshop can make a first product
  // after one more harvest. The market remains available for a manual sale.
  const reserveFirstIngredient=buildingLevel(c,'workshop')>0 && !c.first_blend_started &&
    c.crates===1 && !holdingDelivery(c) && (c.plots.some(p=>['planted','watered','ripe'].includes(p)) ||
      c.plots.some((p,i)=>p==='empty' && (seedQuote(c,i)?.cost??Infinity)<=c.coins));
  const globalAction = readyLevel ? {type:'level'} as const : deliveryReady(c) ? {type:'deliver'} as const :
    c.crates>0 && !holdingDelivery(c) && !reserveFirstIngredient ? {type:'sell'} as const :
    (c.blend_lots?.length??0)>0 && (c.crates===0 || holdingDelivery(c)) ? 'products' : null;
  const globalLabel=globalAction==='products'?'Sell products':globalAction?.type==='level'?`Level up · ${level(c)+1}`:
    globalAction?.type==='deliver'?'Deliver crop order':globalAction?.type==='sell'?`Sell ${c.crates} ${c.crates===1?"crate":"crates"} · +${q.net} coins`:'';
  const readyPlot=state==='ripe' || state==='planted';
  if(!manualPlot && globalAction && (readyLevel || deliveryReady(c) || !readyPlot)) {
    if(globalAction==='products') productAction=true; else action=globalAction;
    actionText=globalLabel;
  }
  else if(state==='empty') {action={type:'plant',index:selected};actionText=`Plant ${CROPS[cropForPlot(c,selected)]} · ${seedCost} coins`;}
  else if(state==='planted') {action={type:'water',index:selected};actionText='Water plot';}
  else if(state==='ripe') {action={type:'harvest',index:selected};actionText='Harvest crop';}
  else if(state==='locked' && selected===nextLocked) {action={type:'expand',index:selected};actionText=`Expand · ${PLOT_COSTS[selected]} coins`;}
  else if(state==='locked') {action={type:'day'};actionText=nextLocked>=0?`Select plot ${nextLocked+1}`:'All plots open';}
  // Once the farm grows, offer the whole matching job from the main button.
  // Keep the selected plot available as a separate action in Farm options.
  const singleAction=action;
  const singleLabel=actionText;
  let batchWork:FarmWork|null=null;
  if(!manualPlot && level(c)>=2 && (action.type==='plant' || action.type==='water' || action.type==='harvest')) {
    const work=action.type, plan=workPlan(c,work);
    if(plan.indices.length>1 && plan.indices.includes(selected)) {
      batchWork=work; action={type:'work',work};
      actionText=`${{plant:'Plant',water:'Water',harvest:'Harvest'}[work]} ${plan.indices.length} plots${plan.cost?` · ${plan.cost} coins`:''}`;
    }
  }
  const shift=tendQuote(c);
  const tendPrimary=!guidePrimary && !manualPlot && level(c)>=2 && shift.jobs.length>1 &&
    ['work','plant','water','harvest'].includes(action.type);
  if(tendPrimary) {
    action={type:'tend'};
    actionText=`Tend farm · ${shift.plots} plots${shift.cost?` · ${shift.cost} coins`:''}`;
    batchWork=null;
  }
  // Surface a deployed machine at the point of work. Keep the manual action
  // available and show the fuel cost before dispatching it.
  const currentWork:FarmWork|null=action.type==='work'?action.work:
    action.type==='plant' || action.type==='water' || action.type==='harvest'?action.type:null;
  const dispatch=!guidePrimary && !manualPlot && currentWork ? c.fleet_ids
    .filter(id=>roverCanWork(c,id,currentWork))
    .map(id=>({id,quote:roverWorkQuote(c,id,currentWork)}))
    .filter(({quote})=>quote.indices.includes(selected))
    .sort((a,b)=>b.quote.indices.length-a.quote.indices.length || a.quote.fuelCost-b.quote.fuelCost)[0] : undefined;
  const stranded=c.coins<5 && c.crates===0 && !(c.blend_lots?.length) && !readyLevel && !c.plots.some(p=>['planted','watered','ripe'].includes(p));
  const tasks=(['harvest','water','plant'] as FarmWork[]).map(work=>({work,...workPlan(c,work)})).filter(t=>t.indices.length>=2 && t.work!==batchWork);
  const marketAction=productAction || ['level','sell','deliver'].includes(action.type);
  // Offer the first playable recipe before selling its ingredients as raw crops.
  const makeFirstProduct=!!firstProduct && !guidePrimary && !manualPlot && !readyLevel && !deliveryReady(c) &&
    !c.plots.includes('ripe') && !c.plots.includes('planted');
  const readyProductIndex=(c.blend_jobs??[]).findIndex(job=>job.ready_at<=Date.now()/1000);
  const readyProduct=readyProductIndex>=0?c.blend_jobs?.[readyProductIndex]:undefined;
  const collectProduct=!!readyProduct && !guidePrimary && !manualPlot && !readyLevel && !deliveryReady(c) &&
    !c.plots.includes('ripe') && !c.plots.includes('planted');
  const buyerReady=!!readyProduct && readyProduct.count===1 && matchesBlendRequest(c,readyProduct.lot);
  const productPayout=readyProduct?(buyerReady?blendRequestSale(c,readyProduct.lot).net:
    blendBatchSettlement(c,readyProduct.lot.gross,readyProduct.count).net):0;
  const dayForecast=forecastCropDay(view);
  const finishedBuildings=view.buildings.filter(b=>b.awaiting_collection && b.level>0 && !(b.days_left??0));
  const finishedBuilding=finishedBuildings[0];
  function collectFinishedBuilding(building:NonNullable<typeof finishedBuilding>) {
    const workshop=building.kind==='workshop';
    if(!act({type:'collectBuilding',slot:building.slot})) return;
    setBuildingSlot(workshop?null:building.slot);setBuildPoint(null);setSheet(workshop?'blends':null);
    if(!workshop) window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));
  }
  function tapPlot(i:number) {
    setBuildPoint(null);
    // During the guided harvest the highlighted plot performs the same action
    // as the visible button, including the displayed seed cost.
    if(guidePrimary && guideAction &&
      (guideAction.type==='plant' || guideAction.type==='water' || guideAction.type==='harvest') &&
      guideAction.index===i) {
      if(!save.conflict && save.available) {setHint('');setNotice('');setManualPlot(false);act(guideAction);}
      return;
    }
    // Paid planting requires a second tap after selecting the plot. The
    // selected plot exposes its price, just as in the 3D farm.
    if(c.plots[i]==='empty' && selected===i && manualPlot && !save.conflict && save.available &&
      (seedQuote(c,i)?.cost??Infinity)<=c.coins && !c.fleet_ids.some(id=>roverCanWork(c,id,'plant') &&
        roverWorkQuote(c,id,'plant').indices.includes(i))) {
      setHint('');setNotice('');act({type:'plant',index:i});return;
    }
    // Watering and harvesting are free. Keep rover dispatch visible because it consumes fuel.
    const freeWork=c.plots[i]==='planted'?'water':c.plots[i]==='ripe'?'harvest':null;
    const roverAvailable=freeWork && c.fleet_ids.some(id=>roverCanWork(c,id,freeWork) &&
      roverWorkQuote(c,id,freeWork).indices.includes(i));
    if (!save.conflict && save.available && freeWork && !roverAvailable) {
      setBuildingSlot(null);setHint('');setNotice('');
      act({type:freeWork,index:i});
      return;
    }
    setBuildingSlot(null);setHint(''); setNotice(''); setSelected(i); setManualPlot(true);
    if(c.plots[i]==='empty' && (seedQuote(c,i)?.cost??Infinity)>c.coins)
      setNotice('Not enough coins for seeds. Sell crops to earn more.');
    // Keep the plot under the player's finger for the confirmation tap.
  }
  const brushState={plant:'empty',water:'planted',harvest:'ripe'} as const;
  const brushWorks=(['harvest','water','plant'] as FarmWork[]).filter(work=>c.plots.filter(p=>p===brushState[work]).length>=2);
  function brushPlot(i:number,add?:boolean) {
    setBrush(b=>{
      if(!b || c.plots[i]!==brushState[b.work]) return b;
      const include=add??!b.indices.includes(i);
      return {...b,indices:include?[...new Set([...b.indices,i])]:b.indices.filter(n=>n!==i)};
    });
  }
  const disabled = !save.available || save.conflict || (!stranded && (
    (action.type==='plant' && c.coins<seedCost) ||
    (action.type==='expand' && (c.coins<PLOT_COSTS[action.index] || level(c)<PLOT_LEVELS[action.index] || c.sales<1))));
  const sellingHint=action.type==='sell' || guideAction?.type==='sell';
  const hintKey = guidePrimary ? `guide_${guide}` : productAction ? 'sell_products' : sellingHint ? 'sell' : `plot_${selected}_${state}`;
  const hintUnlocked=Array.isArray(c.hints) && (c.hints as string[]).includes(hintKey);
  const hintAdsReady=isRewardedHintAdConfigured();
  async function getHint() {
    const hints=Array.isArray(c.hints)?c.hints as string[]:[];
    const text=guidePrimary ? GUIDE_STEPS[guide]?.[1]??'Follow the highlighted farm action.' :
      productAction?'Open Sell products and choose a finished batch to sell.':sellingHint?'Sell stored crates using the market action.':state==='locked'?'Expand plots in order after selling crops and reaching the required level.':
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
  useEffect(()=>{setPreviewUpgrade(false);},[buildingSlot]);
  const buildingTask:FarmWork|null=selectedBuilding?.kind==='irrigation'?'water':selectedBuilding?.kind==='harvest'?'harvest':null;
  const buildingTaskCount=buildingTask?workPlan(c,buildingTask).indices.length:0;
  const buildingReady=!!selectedBuilding && selectedBuilding.level>0 && !(selectedBuilding.days_left??0);
  const recentDesigns=recentBuildDesigns(view.buildings,c.build_plans??[]);
  const buildingChoices=(Object.entries(BUILDINGS) as [BuildingKind,typeof BUILDINGS[BuildingKind]][])
    .map(([kind,spec])=>{
      const owned=view.buildings.some(b=>b.kind===kind);
      const need:Record<BuildingKind,number>={
        irrigation:c.plots.filter(p=>p==='planted').length*3,
        harvest:c.plots.filter(p=>p==='ripe').length*4,
        silo:c.crates>0?5:1,
        workshop:new Set(Object.entries(c.crop_stock).filter(([,n])=>n>0).map(([id])=>id)).size>=2?7:3,
      };
      return {kind,spec,score:(level(c)>=spec.level?100:0)+(c.coins>=spec.cost?50:0)+
        (owned?0:12)+need[kind]};
    })
    .sort((a,b)=>b.score-a.score);
  const availableBuildings=buildingChoices.filter(({spec})=>level(c)>=spec.level);
  const suggestedBuilding=(availableBuildings.find(({spec})=>c.coins>=spec.cost)??availableBuildings[0])?.kind;
  const yardPreviewKind=yardQuickKind && level(c)>=BUILDINGS[yardQuickKind].level?yardQuickKind:suggestedBuilding;
  const suggestionReason=suggestedBuilding ? ({
    irrigation:c.plots.includes('planted')?'Water your planted crops together.':'Water several plots with one action.',
    harvest:c.plots.includes('ripe')?'Collect your ripe crops together.':'Collect ripe plots with one action.',
    silo:'Increase the price of crops you sell.',
    workshop:'Turn crops into products you can name and sell.',
  } as Record<BuildingKind,string>)[suggestedBuilding] : undefined;
  const selectedUpgrade=selectedBuilding ? upgradeQuote(view,selectedBuilding) : null;
  const selectedLink=selectedBuilding ? yardActiveLinks(view.buildings).find(link=>
    link.a===selectedBuilding.slot || link.b===selectedBuilding.slot) : undefined;
  const upgradeAvailable=!!selectedUpgrade;
  useEffect(()=>{if(!upgradeAvailable) setPreviewUpgrade(false);},[upgradeAvailable]);
  const selectedParts=selectedBuilding?.modules??(typeof selectedBuilding?.module==='string' && selectedBuilding.module?[selectedBuilding.module]:[]);
  const editQuote=editDraft ? buildingEditQuote(view,editDraft.slot,editDraft.modules,editDraft.paint) : null;
  const careerGoal=careerStep(view);
  function openCustomGoal() {
    setBuildingSlot(null);setSheet(null);
    beginPlacement({kind:suggestedBuilding??'irrigation',paint:'original',modules:[],rotation:0},'',undefined,true);
  }
  function openWorkshopGoal() {
    const workshop=view.buildings.find(b=>b.kind==='workshop');
    if(workshop) {setBuildingSlot(workshop.slot);setSheet(null);}
    else {setSheet(null);beginPlacement({kind:'workshop',paint:'original',modules:[],rotation:0});}
  }
  function openCareerGoal() {
    if(!careerGoal) return;
    setNotice('');
    if(careerGoal.ready) {act({type:'careerClaim'});return;}
    switch(careerGoal.id) {
      case 'level':
        if(readyLevel) act({type:'level'});
        else if(c.crates>0) setSheet('market');
        else {setBuildingSlot(null);setManualPlot(false);setSheet(null);
          window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));}
        break;
      case 'workshop': openWorkshopGoal();break;
      case 'custom': openCustomGoal();break;
      case 'product': {
        const stage=firstProductStage(view);
        if(stage==='build') openWorkshopGoal();
        else if(stage==='gather' || stage==='unlock') {
          setBuildingSlot(null);setManualPlot(false);setSheet(null);
          window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));
        } else setSheet(stage==='make'?'blends':'products');
        break;
      }
      case 'rover': openStudio();break;
      case 'workshopUpgrade': openWorkshopGoal();break;
      case 'refine':
      case 'refinedSale': setSheet('products');break;
      case 'roverWork': setSheet('work');break;
    }
  }
  const careerGoalLabel=careerGoal?.ready?`Claim +${careerGoal.reward} coins`:
    careerGoal?.id==='level'?(readyLevel?'Level up':c.crates>0?'Open crop market':'Return to farm'):careerGoal?.id==='workshop'?'Open workshop':
    careerGoal?.id==='custom'?'Add fittings':careerGoal?.id==='product'?'Open product step':
      careerGoal?.id==='workshopUpgrade'?'Open workshop':careerGoal?.id==='refine' || careerGoal?.id==='refinedSale'?'Open products':
      careerGoal?.id==='roverWork'?'Open farm work':'Open robot studio';
  let otherSave: Partial<FarmCareer> = {};
  if(save.conflict && save.snapshot) {try {otherSave=JSON.parse(save.snapshot) as Partial<FarmCareer>;} catch { /* Keep the comparison unavailable. */ }}
  const sourceDesign=roverSource ? c.designs.find(d=>d.id===roverSource.id) : undefined;
  const editable=sourceDesign && !roverSource?.copy && !sourceDesign.verified &&
    !c.fleet_ids.includes(sourceDesign.id) && !c.fleet_snapshots[String(sourceDesign.id)] && !layoutIssue(sourceDesign.assembly)
    ? sourceDesign : undefined;
  const showFarmDock=!placement && !brush;
  const showFarmHud=showFarmDock && (!buildPoint || !sheet);
  const choosingYardSpot=!!buildPoint;
  useEffect(()=>{
    const main=mainPanel.current;
    if(!main) return;
    const measure=()=>{
      main.style.setProperty('--farm-dock-height',`${dockPanel.current?.offsetHeight??0}px`);
      main.style.setProperty('--farm-hud-height',`${hudPanel.current?.offsetHeight??0}px`);
    };
    const observer=new ResizeObserver(measure);
    if(dockPanel.current) observer.observe(dockPanel.current);
    if(hudPanel.current) observer.observe(hudPanel.current);
    measure();
    return ()=>observer.disconnect();
  },[showFarmDock,showFarmHud,selectedBuilding?.slot,finishedBuilding?.slot,sheet,choosingYardSpot]);
  return <main ref={mainPanel} className="min-h-0 flex-1 overflow-auto bg-[#e8edd7] p-2 sm:p-4"
    style={{paddingBottom:'calc(var(--farm-dock-height, 0px) + var(--farm-hud-height, 0px) + 12px)',
      scrollPaddingBottom:'calc(var(--farm-dock-height, 0px) + var(--farm-hud-height, 0px) + 12px)'}}>
    <FarmGamepadNavigator root={mainPanel} onPlacementMove={movePlacement}/>
    <div className="mx-auto flex min-h-full max-w-[900px] flex-col gap-3">
      <header className="flex items-center gap-1.5 rounded-2xl bg-[#243c30] p-2 text-[#fff1c6] sm:gap-2 sm:p-3">
        <div className="mr-auto"><h1 className="text-xl font-black leading-tight">AgriFarma</h1>
          <button className="block text-left text-xs font-bold" onClick={()=>{setNotice('');setSheet('path');}} aria-label={`Level ${rank}, day ${c.day}. Open farm path`}>
            {ft(`Level ${rank} · Day ${c.day}`)}
            <span className="mt-1 block h-1.5 w-full rounded-full bg-[#536a56]" role="progressbar" aria-label="Level progress" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full bg-[#edc45e]" style={{width:`${progress}%`}}/>
            </span>
          </button></div>
        <span key={c.coins} className="farm-coin-change whitespace-nowrap rounded-lg bg-[#edc45e] px-2 py-1 text-sm font-black text-[#203829] sm:px-3 sm:text-base">{ft(`${c.coins} coins`)}</span>
        <button type="button" className={button+' hidden !px-2 sm:inline-flex sm:!px-3'} onClick={onPlay3D}
          aria-label={ft('Open 3D farm')} title={ft('Open 3D farm')}>3D</button>
        <div className="hidden sm:block"><PlayerLanguageSelect/></div>
        <button className={button+' flex shrink-0 items-center justify-center !px-2 sm:!px-4'} aria-label={ft('Menu')} onClick={()=>setSheet('menu')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16 M4 12h16 M4 18h16"/></svg>
          <span className="hidden sm:inline">{ft('Menu')}</span>
        </button>
      </header>
      <div ref={mapPanel} className="min-w-0"><FarmMap career={view} selected={mapSelected}
        showPlotSelection={!buildPoint && !placement && !brush && buildingSlot===null && (!guidePrimary || guidePlot>=0)} guiding={guidePrimary && guide<5}
        selectedYard={buildPoint} yardPreview={buildPoint && yardPreviewKind
          ?{kind:yardPreviewKind,modules:yardQuickParts[yardPreviewKind]??[]}:undefined}
        placement={placement} dragPreview={dragPreview} brush={brush} brushPan={brushPan}
        onRover={openProgram}
        onMoveBuilding={beginMove}
        workDisabled={save.conflict || !save.available}
        onPlotWork={(index,type)=>{if(!save.conflict && save.available) {setHint('');act({type,index});}}}
        onSeeds={()=>{setNotice('');setSheet('seeds');}}
        onMarket={()=>{setNotice('');setSheet('market');}}
        feedback={feedback}
        onBrushPlot={brushPlot}
        onPlacementPoint={position=>{setNotice('');setPlacement(p=>p?{...p,position:snapClearYard(
          position,view.buildings,Number(c.yard_expansions??0)>0,p.rotation,p.movingSlot??-1,c.yard_decor)}:p);}}
        onPlot={i=>{if(brush) {if(!brushPan) brushPlot(i);} else if(!save.conflict && save.available) tapPlot(i);}}
        selectedBuildingSlot={buildingSlot} previewUpgrade={previewUpgrade}
        onBuilding={slot=>{if(!brush && !placement){setNotice('');setBuildPoint(null);setPreviewUpgrade(false);setBuildingSlot(slot);setSheet(null);}}}
        onBuildingQuick={(slot,work)=>{
          if(brush || placement || save.conflict || !save.available) return;
          setNotice('');setBuildPoint(null);setBuildingSlot(null);setPreviewUpgrade(false);
          if(work==='water' || work==='harvest') {act({type:'buildingWork',slot});return;}
          if(work==='sell') {
            if(holdingDelivery(c)) setSheet('market'); else act({type:'sell'});
            return;
          }
          setBuildingSlot(slot);setSheet(null);
          window.requestAnimationFrame(()=>actionPanel.current?.scrollIntoView({block:'nearest'}));
        }}
        onYard={point=>{if(!save.conflict && save.available && !brush && !placement){
          if(!buildPoint) {setYardCatalogOpen(false);setYardQuickKind(null);setYardQuickParts({});}
          setBuildPoint(point);setBuildingSlot(null);setSheet(null);setNotice('');
        }}}/></div>
      {!sheet && !placement && !brush && !buildPoint && buildingSlot===null && (roverOrder || roverSaleReceipt || (readyRover && readyRoverQuote)) &&
        <section aria-label={ft('Rover production')} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-2 text-[#203829]">
          <div className="min-w-0 flex-1" role="status">
            <p className="text-xs font-bold text-[#536444]">{ft(roverOrder?'Rover production':roverSaleReceipt?'Rover sale':'Rover deployed')}</p>
            <p className="font-black">{roverOrder?.name??roverSaleReceipt?.name??readyRover?.name}</p>
            {roverOrder ? <p className="text-sm">{roverOrder.quantity} × · +{roverOrder.price} {ft('coins')}</p>:
              roverSaleReceipt ? <p className="text-sm">+{roverSaleReceipt.price} {ft('coins')}</p>:
              readyRoverQuote && <p className="text-sm">{ft('Produce for sale')} · {readyRoverQuote.cost} → {readyRoverQuote.price} {ft('coins')}</p>}
          </div>
          {roverOrder ? <button className={primary} disabled={save.conflict || !save.available || roverOrder.ready_at>Date.now()/1000}
            onClick={collectRoverSale}>
            {roverOrder.ready_at>Date.now()/1000
              ?`${ft('In production')} · ${Math.max(1,Math.ceil((roverOrder.ready_at-Date.now()/1000)/60))}m`
              :ft('Collect rover sale')}
          </button> : roverSaleReceipt ? <button className={button} onClick={()=>setRoverSaleReceipt(null)}>{ft('Dismiss')}</button> :
            readyRover && readyRoverQuote && <>
              <button className={primary} disabled={save.conflict || !save.available || c.coins<readyRoverQuote.cost}
                onClick={()=>{if(act({type:'roverProduce',id:readyRover.id,quantity:1})) {setReadyRoverId(null);setRoverSaleReceipt(null);}}}>
                {ft('Start production')} · {readyRoverQuote.cost} {ft('coins')}
              </button>
              <button className={button} onClick={()=>{setLibraryId(readyRover.id);setSheet('library');}}>{ft('Review design')}</button>
              <button className="min-h-10 px-2 font-bold" aria-label={ft('Dismiss')} onClick={()=>setReadyRoverId(null)}>×</button>
            </>}
        </section>}
      {careerGoal && (!guideVisible || guide>=6) && !sheet && !placement && !brush && !buildPoint && buildingSlot===null && !levelReveal &&
        <section className="flex items-center gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-2 text-[#203829]" aria-label={ft('Career goal')}>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#536444]">{ft('Next goal')} · {careerGoal.index+1}/{CAREER_STEPS.length}</p>
            <p className="font-black leading-tight">{ft(careerGoal.title)}</p>
            {careerGoal.ready && <p className="text-xs text-[#536444]">{ft('Reward ready')} · +{careerGoal.reward} {ft('coins')}</p>}
          </div>
          <button type="button" className={primary+' !px-2 text-sm'} disabled={save.conflict || !save.available}
            title={ft(careerGoal.detail)} onClick={openCareerGoal}>{ft(careerGoalLabel)} →</button>
        </section>}
      {save.conflict && <section role="alert" className={panel}>
        <p className="font-bold">Two farm saves changed independently. Choose which to keep.</p>
        <p className="text-sm">Lightweight: day {c.day}, {c.coins} coins · 3D: {otherSave.day ? `day ${otherSave.day}, ${otherSave.coins} coins` : 'unavailable'}</p>
        <p className="text-sm">The other save will be replaced.</p>
        <div className="mt-2 flex flex-wrap gap-2"><button className={primary} onClick={()=>resolve(true)}>Keep lightweight save</button>
          <button className={button} onClick={()=>resolve(false)}>Keep 3D save</button></div>
      </section>}
      {!save.available && <p role="alert" className={panel}>Browser storage is unavailable. Enable it to save and play.</p>}
      {guideVisible && guide<6 && !guidePrimary && !buildPoint && <section className="flex items-center gap-3 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829]" aria-label="Farm guide">
        <div className="min-w-0 flex-1"><button className="text-left text-xs font-bold text-[#536444] underline" onClick={()=>setSheet('guide')}>{ft(`Farm guide · ${guide+1}/${GUIDE_STEPS.length}`)}</button>
          {!guidePrimary && <p className="font-black leading-tight">{ft(guideTitle??'')}</p>}</div>
        {!guidePrimary && <button className={primary} disabled={save.conflict || !save.available} onClick={()=>{
          if(guideAction) act(guideAction); else showGuideStep();
        }}>{ft(guideButton)}</button>}
      </section>}
      {levelReveal && !sheet && !placement && !brush && (()=>{
        const unlocked=(Object.keys(BUILDINGS) as BuildingKind[]).find(k=>BUILDINGS[k].level===levelReveal);
        const crop=levelReveal===2?'Beans':levelReveal===3?'Rice':null;
        const plot=c.plots.indexOf('locked'), canOpen=plot>=0 && PLOT_LEVELS[plot]<=levelReveal;
        return <section className="grid gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829]" aria-label={ft('Level rewards')}>
          <div className="flex items-center gap-2"><div className="min-w-0 flex-1" role="status">
            <p className="text-xs font-bold text-[#536444]">{ft('Level rewards')}</p>
            <h2 className="text-lg font-black">{ft('Farm level')} {levelReveal}</h2>
          </div><button className="min-h-11 px-2 font-bold" aria-label={ft('Dismiss')} onClick={()=>setLevelReveal(null)}>×</button></div>
          {crop && <p className="text-sm font-bold">{ft('New crop')} · {ft(crop)}</p>}
          {unlocked && <div className="flex items-center gap-2">
            <svg viewBox="-50 -56 100 86" className="h-14 w-16 shrink-0 rounded-lg bg-[#c8dca5]" aria-hidden="true"><BuildingArt kind={unlocked}/></svg>
            <div className="min-w-0 flex-1"><p className="text-xs font-bold">{ft('New building unlocked')}</p>
              <p className="font-black">{ft(BUILDINGS[unlocked].name)}</p>
              <p className="text-xs">{ft(BUILDINGS[unlocked].effect)}</p></div>
            <button className={button} onClick={()=>beginPlacement({kind:unlocked,paint:'original',modules:[],rotation:0})}>
              {ft('Preview')} · {BUILDINGS[unlocked].cost} {ft('coins')}</button>
          </div>}
          {canOpen && <><PlotExpansionPreview career={view} index={plot}/>
            <button className={primary} disabled={save.conflict || !save.available || c.coins<PLOT_COSTS[plot]}
              onClick={()=>act({type:'expand',index:plot})}>
              {ft('Open plot')} {plot+1} · {PLOT_COSTS[plot]} {ft('coins')}
            </button></>}
        </section>;
      })()}
      {legacyAvailable && !save.snapshot && !save.pending && <section className={panel}>
        <p>Your previous lightweight village is available in its original save.</p>
        <button className={button} onClick={onLegacy}>Open previous village</button>
      </section>}

      {buildPoint && !sheet && !placement && !brush && <section ref={hudPanel} aria-label={ft('Build on selected spot')}
        style={{bottom:'calc(var(--farm-dock-height, 64px) + 4px)'}}
        className="fixed inset-x-2 z-[19] mx-auto grid max-h-[52dvh] max-w-[900px] gap-2 overflow-y-auto rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-md sm:inset-x-4">
        <div className="flex items-center justify-between gap-2"><div><h2 className="font-black">{ft('Choose a building')}</h2>
          <p className="text-xs text-[#536444]">{ft('Choose a design and build here. Tap the yard to change the spot.')}</p></div>
          <button data-gamepad-back className={button} onClick={()=>setBuildPoint(null)}>{ft('Close')}</button></div>
        {(()=>{
          const unlocked=(Object.keys(BUILDINGS) as BuildingKind[]).filter(kind=>level(c)>=BUILDINGS[kind].level);
          if(unlocked.length===0) return <div className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3 text-sm">
            <p className="font-bold">{ft('Buildings unlock at level 2. Sell crops and check Goals to see your progress.')}</p>
            <button type="button" className={primary+' justify-self-start'} onClick={()=>{setBuildPoint(null);setSheet('path');}}>{ft('Open Goals')}</button>
          </div>;
          const recommended=suggestedBuilding && unlocked.includes(suggestedBuilding) ? suggestedBuilding : unlocked[0];
          const active=yardQuickKind && unlocked.includes(yardQuickKind)?yardQuickKind:recommended;
          const ordered=yardCatalogOpen || !recommended
            ?unlocked
            :[active];
          const single=ordered.length===1;
          const parts=active?yardQuickParts[active]??[]:[];
          const total=active?BUILDINGS[active].cost+parts.reduce((sum,id)=>sum+(BUILD_MODULES[active][id]?.cost??0),0):0;
          const full=view.buildings.length>=4+2*Number(c.yard_expansions??0);
          const benefit=active?placementRouteBenefit(view.buildings,active,buildPoint!):null;
          const partner=active?yardPartnerKind(active):undefined;
          const hasPartner=!!partner && view.buildings.some(b=>b.kind===partner && b.level>0);
          return <><div className={single?'':'grid grid-cols-2 gap-2'}>{ordered.map(kind=>{
            const spec=BUILDINGS[kind];
            const featured=kind===recommended;
            const selected=kind===active;
            const fittings=yardQuickParts[kind]??[];
            const price=spec.cost+fittings.reduce((sum,id)=>sum+(BUILD_MODULES[kind][id]?.cost??0),0);
            return <article key={kind} className="min-w-0">
              <button type="button" disabled={save.conflict || !save.available}
              aria-pressed={selected}
              onClick={e=>{if(suppressBuildingClick.current && e.detail!==0){suppressBuildingClick.current=false;return;}
                suppressBuildingClick.current=false;
                setYardQuickKind(kind);}}
              className={'w-full snap-start gap-1 rounded-xl border-2 p-2 text-left text-[#203829] disabled:opacity-60 '+
                (single?'flex items-center gap-3 ':'grid content-start ')+
                (selected?'border-[#829d62] bg-[#dce8bc]':'border-[#b9c99c] bg-[#e0e8c8]')}>
              <svg viewBox="-45 -52 90 82" style={{touchAction:'none'}}
                className={'h-16 shrink-0 cursor-grab rounded-lg bg-[#cbdab4] active:cursor-grabbing '+(single?'w-16':'w-full')} aria-hidden="true"
                onPointerDown={e=>{if(e.button!==0)return;suppressBuildingClick.current=false;
                  buildingDrag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,point:null};
                  e.currentTarget.setPointerCapture(e.pointerId);}}
                onPointerMove={e=>{const drag=buildingDrag.current;if(!drag || drag.id!==e.pointerId)return;
                  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>10) drag.moved=true;
                  if(drag.moved){drag.point=dragBuildingPoint(e.clientX,e.clientY);
                    setDragPreview(drag.point?{kind,position:drag.point}:null);}}}
                onPointerUp={e=>{const drag=buildingDrag.current;if(!drag || drag.id!==e.pointerId)return;
                  buildingDrag.current=null;setDragPreview(null);
                  if(drag.moved){suppressBuildingClick.current=true;
                    window.setTimeout(()=>{suppressBuildingClick.current=false;},0);
                    const point=dragBuildingPoint(e.clientX,e.clientY);
                    if(point && yardValid(point,0,view.buildings,Number(c.yard_expansions??0)>0,-1,c.yard_decor))
                      beginPlacement({kind,paint:'original',modules:fittings,rotation:0},'',point);
                    else if(point) setNotice('Choose a clear yard spot.');
                  }}}
                onPointerCancel={()=>{buildingDrag.current=null;setDragPreview(null);suppressBuildingClick.current=false;}}>
                <BuildingArt kind={kind} modules={fittings}/></svg>
              <span className="grid min-w-0 gap-0.5">
                {featured && <span className="text-xs font-bold text-[#536444]">{ft('Suggested')}</span>}
                <strong className="text-sm">{ft(spec.name)}</strong>
                <span className="text-xs text-[#536444]">{ft(featured && suggestionReason?suggestionReason:BUILD_EFFECTS[kind][0])}</span>
                <span className="text-sm font-bold">{selected?ft('Selected'):ft('Select')} · {price} {ft('coins')}</span>
                {c.coins<price && <span className="text-xs">{price-c.coins} {ft('more coins needed')}</span>}
              </span>
              </button>
            </article>;
          })}</div>
          {unlocked.length>1 && <button type="button" className="min-h-10 justify-self-start text-sm font-bold text-[#36543a] underline"
            aria-expanded={yardCatalogOpen} onClick={()=>{if(yardCatalogOpen) setYardQuickKind(null);setYardCatalogOpen(v=>!v);}}>
            {ft(yardCatalogOpen?'Show suggested building':'Other buildings')}
          </button>}
          {active && <>
          {!!benefit && (benefit.service>0 || benefit.transfer) && <p role="status"
            className="rounded-lg bg-[#dce8bc] p-2 text-sm font-bold text-[#36543a]">
            {ft(benefit.service?'Shared service route · saves 1 upkeep coin per day':
              'Transfer route linked · saves 1 coin per processed crate')}
          </p>}
          {hasPartner && !benefit?.service && !benefit?.transfer && <button type="button"
            className="min-h-10 justify-self-start text-sm font-bold text-[#36543a] underline"
            onClick={()=>{
              const point=linkedYard(view.buildings,active,Number(c.yard_expansions??0)>0,0,-1,buildPoint!,c.yard_decor,true);
              const effect=point?placementRouteBenefit(view.buildings,active,point):null;
              if(point && (effect?.service || effect?.transfer)) {setBuildPoint(point);setNotice('');}
              else setNotice('No clear spot adds another route saving.');
            }}>{ft('Find linked spot')}</button>}
          <button type="button" className={primary+' sticky bottom-0 z-10 shadow-md'} disabled={save.conflict || !save.available || full || c.coins<total}
            onClick={()=>buildAt(active,buildPoint!,{paint:'original',modules:parts,rotation:0,name:''})}>
            {ft(full?'Yard full':buildersAvailable(view)>0?'Build here':'Queue here')} · {total} {ft('coins')}
          </button>
          <details className="rounded-xl bg-[#e0e8c8] p-2">
          <summary className="cursor-pointer text-sm font-bold">{ft('Customize')} {parts.length>0 && `· ${parts.length}`}</summary>
          <div className="mt-2 grid gap-2">
          <BuildingPresets kind={active} parts={parts} coins={c.coins} compact
            disabled={save.conflict || !save.available} onSelect={modules=>setYardQuickParts(old=>({...old,[active]:modules}))}/>
          <details className="rounded-xl bg-[#e0e8c8] p-2"><summary className="cursor-pointer text-sm font-bold">{ft('Choose individual parts')}</summary>
          <BuildingPartPicker kind={active} parts={parts} compact
            disabled={save.conflict || !save.available} onToggle={id=>setYardQuickParts(old=>{
              const current=old[active]??[];
              const next=current.includes(id)?current.filter(p=>p!==id):[...current,id];
              return validModules(active,next)?{...old,[active]:next}:old;
            })}/></details>
          <button type="button" className="min-h-10 text-sm font-bold text-[#36543a] underline"
            disabled={save.conflict || !save.available || full}
            onClick={()=>beginPlacement({kind:active,paint:'original',modules:parts,rotation:0},'',buildPoint!,true)}>
            {ft('Name, move or customize')}
          </button>
          </div></details></>}
          </>;
        })()}
        {((c.build_plans?.length??0)>0 || recentDesigns.length>0) && <details className="rounded-xl bg-[#e0e8c8] p-2">
        <summary className="cursor-pointer font-bold">{ft('Your designs')}</summary>
        <YardDesignShelf plans={c.build_plans??[]} recent={recentDesigns} farmLevel={level(c)} coins={c.coins}
          disabled={save.conflict || !save.available} onSelect={design=>beginPlacement(design,design.name??'')}
          canBuild={rotation=>view.buildings.length<4+2*Number(c.yard_expansions??0) &&
            yardValid(buildPoint!,rotation,view.buildings,Number(c.yard_expansions??0)>0,-1,c.yard_decor)}
          onBuild={design=>buildAt(design.kind,buildPoint!,{...design,name:design.name??''})}/>
        </details>}
        <button type="button" className={button+' justify-self-start'} onClick={()=>setSheet('build')}>
          {ft('Building catalog & upgrades')}
        </button>
        {rank>=2 && <button type="button" className={button+' justify-self-start'} onClick={()=>setSheet('decor')}>{ft('Decorate yard')}</button>}
        {notice && <p role="status" className="text-sm text-[#536444]">{ft(notice)}</p>}
      </section>}
      {!sheet && !placement && !brush && !selectedBuilding && !guidePrimary && <details className="rounded-xl bg-[#e0e8c8] px-3 py-2 text-sm font-bold text-[#203829]">
        <summary className="cursor-pointer">{ft('Select plot by number')}</summary>
        <label className="mt-2 flex items-center gap-2">
        {ft('Select plot')}
        <select aria-label={ft('Select plot')} value={selected} className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#a9bb8f] bg-white px-2"
          onChange={e=>{setSelected(Number(e.target.value));setManualPlot(true);setBuildingSlot(null);setNotice('');setHint('');}}>
          {view.plots.map((state,i)=>state!=='locked' || i===view.plots.indexOf('locked')
            ? <option key={i} value={i}>{ft('Plot')} {i+1} · {ft(nice(state))}</option> : null)}
        </select>
        </label>
      </details>}
      {!buildPoint && !placement && !brush && view.buildings.some(b=>(b.days_left??0)>0) && <section aria-label="Construction projects" className="grid gap-1 rounded-xl bg-[#dce8bc] p-2">
        <h2 className="text-sm font-black">Building projects</h2>
        <div className="flex gap-2 overflow-x-auto">
          {view.buildings.filter(b=>(b.days_left??0)>0).map(b=>{
            const seconds=Math.max(0,Math.ceil(Number(b.ready_at??0)-Date.now()/1000));
            return <button key={b.slot} className="min-h-11 shrink-0 rounded-xl bg-[#f5f0dc] px-3 py-2 text-left text-sm font-bold"
              onClick={()=>{setBuildingSlot(b.slot);setSheet(null);mapPanel.current?.scrollIntoView({block:'nearest'});}}>
              {BUILDINGS[b.kind].name} · {b.queued?ft('Queued'):`${Math.max(1,Math.ceil(seconds/60))}m`}
            </button>;
          })}
        </div>
      </section>}
      {placement ? (()=>{
        const moving=placement.movingSlot!==undefined;
        const cost=moving?0:BUILDINGS[placement.kind].cost+placement.modules.reduce((n,m)=>n+(BUILD_MODULES[placement.kind][m]?.cost??0),0);
        const valid=yardValid(placement.position,placement.rotation,view.buildings,Number(c.yard_expansions??0)>0,placement.movingSlot??-1,c.yard_decor);
        const expanded=Number(c.yard_expansions??0)>0, freeBuilders=buildersAvailable(view);
        const slots=4+2*Number(c.yard_expansions??0);
        const freeSlot=Array.from({length:slots},(_,i)=>i).find(i=>!view.buildings.some(b=>b.slot===i));
        const nextSlot=Array.from({length:slots},(_,i)=>i).find(i=>i!==freeSlot && !view.buildings.some(b=>b.slot===i));
        const afterBuild=freeSlot===undefined?view.buildings:[...view.buildings,{slot:freeSlot,rotation:placement.rotation,position:placement.position}];
        const copyPoint=!moving && nextSlot!==undefined && c.coins>=cost*2 && valid
          ?nearestYard(afterBuild,expanded,placement.rotation,-1,[placement.position[0]+2.5,placement.position[1]],c.yard_decor):null;
        const canConfirm=valid && c.coins>=cost && !save.conflict && save.available;
        function confirm(copy=false) {
          if(!canConfirm || (copy && !copyPoint)) return;
          const action:FarmAction=placement!.movingSlot!==undefined
            ? {type:'move',slot:placement!.movingSlot,position:placement!.position,rotation:placement!.rotation}
            : {type:'build',kind:placement!.kind,paint:placement!.paint,modules:placement!.modules,position:placement!.position,rotation:placement!.rotation,name:placement!.name};
          if(!act(action)) return;
          if(copy && copyPoint) {
            setPlacement({...placement!,position:copyPoint,modules:[...placement!.modules]});
            setPlacementDesign(false);
            setNotice('First building started. Preview the next copy.');
          } else setPlacement(null);
        }
        const route=yardPartnerNeighbor(view.buildings,{kind:placement.kind,level:1,slot:placement.movingSlot??-1,
          rotation:placement.rotation,position:placement.position});
        const partner=yardPartnerKind(placement.kind);
        const service=placement.kind==='irrigation' || placement.kind==='harvest';
        const existing=(c.build_plans??[]).findIndex(p=>p.name.toLowerCase()===planName.trim().toLowerCase());
        function savePlacementDesign() {
          if(!placement || !planName.trim()) return;
          const ok=act({type:'planSave',plan:{name:planName,kind:placement.kind,paint:placement.paint,
            modules:placement.modules,rotation:placement.rotation},...(existing>=0?{replace:existing}:{})});
          setPlanFeedback(ok?(existing>=0?'Design updated.':'Design saved.'):'Could not save. Check the design name and plan library.');
        }
        function switchBuilding(kind:BuildingKind) {
          setPlacementTypesOpen(false);
          if(!placement || placement.kind===kind || moving) return;
          placementDrafts.current[placement.kind]={paint:placement.paint,modules:[...placement.modules],name:placement.name};
          const draft=placementDrafts.current[kind]??{paint:'original',modules:[],name:''};
          setDesignHistory({past:[],future:[]});
          setPlacement({...placement,kind,...draft,modules:[...draft.modules]});
          setPlanName(draft.name??'');setPlanFeedback('');setNotice('');
        }
        return <section data-gamepad-placement className={'sticky bottom-2 z-[9] grid gap-2 rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg '+(placementOptions || placementDesign?'max-h-[55dvh] overflow-y-auto':'')} aria-label="Place building on farm">
          <div className="sticky top-0 z-10 flex items-center gap-2 rounded-xl bg-[#f5f0dc]">
            <svg viewBox="-45 -52 90 82" className="h-14 w-14 shrink-0 rounded-lg bg-[#dce8bc]" aria-hidden="true">
              <BuildingArt kind={placement.kind} paint={placement.paint} modules={placement.modules}/>
            </svg>
            <h2 className="min-w-0 flex-1 text-lg font-black">{ft(moving?'Move':'Place')} {ft(BUILDINGS[placement.kind].name)}</h2>
            <button data-placement-confirm className={primary} disabled={!canConfirm} onClick={()=>confirm()}>{ft(moving?'Confirm move':`${freeBuilders?'Build':'Queue build'} · ${cost} coins`)}</button></div>
          {!moving && !placementDesign && <p className="text-sm text-[#536444]">
            {placement.modules.length
              ? buildingImpact(c,placement.kind,placement.modules).join(' · ') || ft('No additional fitting bonuses')
              : ft(BUILD_EFFECTS[placement.kind][0])}
          </p>}
          {placementOptions && !moving && <div className="flex flex-wrap gap-2">
            <button type="button" className={button} aria-expanded={placementTypesOpen}
              aria-controls="placement-building-types" onClick={()=>{setPlacementTypesOpen(v=>!v);setPlacementDesign(false);}}>{ft('Change building')}</button>
          </div>}
          {placementOptions && !moving && placementTypesOpen && <div id="placement-building-types" className="flex gap-2 overflow-x-auto pb-1" aria-label={ft('Building type')}>
            {(Object.keys(BUILDINGS) as BuildingKind[]).map(kind=>{
              const spec=BUILDINGS[kind], unlocked=level(c)>=spec.level;
              return <button key={kind} type="button" aria-pressed={placement.kind===kind} disabled={!unlocked}
                className={'flex min-h-12 shrink-0 items-center gap-1 rounded-xl border-2 px-2 text-left text-xs font-bold disabled:opacity-45 '+
                  (placement.kind===kind?'border-[#527648] bg-[#d4e5b5]':'border-[#c3d0ab] bg-[#fff8e2]')}
                onClick={()=>switchBuilding(kind)}>
                <svg viewBox="-45 -52 90 82" className="h-9 w-9 shrink-0" aria-hidden="true"><BuildingArt kind={kind}/></svg>
                <span>{ft(spec.name)}<span className="block font-normal">{unlocked?`${spec.cost} ${ft('coins')}`:`Lv ${spec.level}`}</span></span>
              </button>;
            })}
            <button type="button" className={button+' shrink-0'} onClick={()=>{
              setBuildPoint(placement.position);setPlacement(null);setPlacementTypesOpen(false);setSheet('build');
            }}>{ft('Plans & yard')}</button>
          </div>}
          <div className="flex flex-wrap items-center gap-2"><p role="status" className="min-w-32 flex-1 text-sm">{!valid?ft('Choose a clear yard spot.'):c.coins<cost?`${ft('Need')} ${cost-c.coins} ${ft('more coins')}`:!moving && !freeBuilders?ft('All builders are busy. This project will start automatically when one is free.'):ft('Tap or drag in the yard. The preview snaps to nearby clear spots.')}</p>
            {placementOptions && <button className={button} onClick={()=>{const point=nextYardSpot(placement.position,view.buildings,expanded,placement.rotation,placement.movingSlot??-1,c.yard_decor);
              if(point) {setPlacement(p=>p?{...p,position:point}:p);setNotice('');} else setNotice('No other clear spot at this rotation.');
            }}>{ft('Next spot')}</button>}
            <button data-placement-rotate className={button} onClick={()=>{setPlanFeedback('');setPlacement(p=>{
              if(!p) return p;
              const rotation=(p.rotation+1)%4;
              return {...p,rotation,position:snapClearYard(p.position,view.buildings,
                Number(c.yard_expansions??0)>0,rotation,p.movingSlot??-1,c.yard_decor)};
            });}}>{ft('Rotate')}</button>
            {!moving && <button data-placement-design type="button" className={button} aria-expanded={placementDesign} aria-controls="placement-design"
              onClick={()=>{setPlacementDesign(v=>!v);setPlacementTypesOpen(false);}}>
              {ft('Design')}{placement.modules.length?` · ${placement.modules.length}`:''}
            </button>}
            <button data-placement-options type="button" className={button} aria-expanded={placementOptions}
              onClick={()=>{setPlacementOptions(v=>!v);setPlacementDesign(false);setPlacementTypesOpen(false);}}>{ft('Options')}</button>
            {placementOptions && !moving && copyPoint && <button className={button} disabled={!canConfirm} onClick={()=>confirm(true)}
              title={ft('Start this building and preview another copy.')}>{ft('Build + copy')}</button>}</div>
          {placementOptions && <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-[#536444]">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rotate-45 bg-[#a2c46b]" aria-hidden="true"/>{ft('Clear spot')}</span>
            {partner && view.buildings.some(b=>b.kind===partner && b.level>0) &&
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rotate-45 bg-[#d6a23d]" aria-hidden="true"/>{ft('Linked spot')}</span>}
            <span>{ft('Rotate to update markers.')}</span>
          </p>}
          {partner && (placementOptions || (route && valid)) && <p role="status"
            className={'rounded-lg p-2 text-sm font-bold '+(route && valid?'bg-[#dce8bc]':'bg-[#e0e8c8]')}>
            {route && valid ? ft(service?'Shared service route · each independent pair saves 1 upkeep coin per day.':'Transfer route linked · saves 1 coin per crate in processing.') :
              ft(`Place near a ${BUILDINGS[partner as BuildingKind].name.toLowerCase()} to save ${service?'upkeep':'processing'} coins.`)}
          </p>}
          {placementOptions && (!route || !valid) && partner &&
            view.buildings.some(b=>b.kind===partner && b.level>0) &&
            <button className={button+' justify-self-start'} onClick={()=>{
              const point=linkedYard(view.buildings,placement.kind,Number(c.yard_expansions??0)>0,
                placement.rotation,placement.movingSlot??-1,placement.position,c.yard_decor);
              if(point) {setPlacement(p=>p?{...p,position:point}:p);setNotice('');}
              else setNotice('No clear linked spot at this rotation. Rotate or expand the yard.');
            }}>{ft('Find linked spot')}</button>}
          {notice && <p role="status" className="text-sm">{ft(notice)}</p>}
          {!valid && <button type="button" className={button+' justify-self-start'}
            onClick={()=>setPlacement(p=>{
              if(!p)return p;
              const clear=nearestYard(view.buildings,Number(c.yard_expansions??0)>0,p.rotation,p.movingSlot??-1,p.position,c.yard_decor);
              return clear?{...p,position:clear}:p;
            })}>{ft('Find a clear spot')}</button>}
          {placementOptions && <p className="controller-help text-xs text-[#536444]">{ft('Controller: stick / D-pad moves · A builds · X rotates · Y opens options · B cancels')}</p>}
          {!moving && placementDesign && <section id="placement-design" aria-label={ft('Design & fittings')} className="rounded-xl bg-[#e0e8c8] p-3">
            <div className="grid gap-3">
              <div className="flex gap-2" aria-label={ft('Design history')}>
                <button type="button" className={button+' flex-1'} disabled={!designHistory.past.length || save.conflict || !save.available}
                  onClick={()=>stepDesign(false)}>↶ {ft('Undo design')}</button>
                <button type="button" className={button+' flex-1'} disabled={!designHistory.future.length || save.conflict || !save.available}
                  onClick={()=>stepDesign(true)}>↷ {ft('Redo design')}</button>
              </div>
              <BuildingPresets kind={placement.kind} parts={placement.modules} paint={placement.paint} coins={c.coins} compact
                disabled={save.conflict || !save.available}
                onSelect={modules=>updatePlacementDesign({modules})}/>
              <BuildingPartPicker kind={placement.kind} parts={placement.modules} disabled={save.conflict || !save.available}
                onToggle={togglePlacementFitting}/>
              <div role="status" className="rounded-xl bg-[#dce8bc] p-3 text-sm">
                <strong>{ft('Farm impact')}</strong>
                <p>{buildingImpact(c,placement.kind,placement.modules).join(' · ') || ft('No additional fitting bonuses')}</p>
              </div>
              <BuildingMounts kind={placement.kind} parts={placement.modules} disabled={save.conflict || !save.available}
                onChange={modules=>updatePlacementDesign({modules})}/>
              <label className="grid gap-1 text-sm font-bold">{ft('Building name')}
                <input className="min-h-11 rounded-lg border border-[#a9bb8f] bg-white px-3" maxLength={32}
                  placeholder={ft(BUILDINGS[placement.kind].name)} value={placement.name??''}
                  onChange={e=>{setPlanName(e.target.value);setPlanFeedback('');setPlacement(p=>p?{...p,name:e.target.value}:p);}}/>
              </label>
              <button type="button" className={button+' justify-self-start'} disabled={!planName.trim() || save.conflict || !save.available}
                onClick={savePlacementDesign}>{ft(existing>=0?'Update saved design':'Save design')}</button>
              {planFeedback && <p role="status" className="text-sm font-bold">{ft(planFeedback)}</p>}
              <details>
                <summary className="cursor-pointer text-sm font-bold">{ft('Building finish')}</summary>
                <div className="mt-2">
              <BuildingOptions kind={placement.kind} paint={placement.paint} parts={placement.modules} coins={c.coins} showParts={false}
                disabled={false} onPaint={paint=>updatePlacementDesign({paint})}
                onToggle={togglePlacementFitting}/>
                </div>
              </details>
            </div>
          </section>}
          {placementOptions && <details><summary className="cursor-pointer text-sm font-bold">Fine position</summary>
          <div className="mt-2 grid max-h-[40vh] gap-2 overflow-auto">
          <div className="flex flex-wrap gap-2">
            <button className={button} aria-label="Move left" onClick={()=>movePlacement(-1,0)}>←</button>
            <button className={button} aria-label="Move back" onClick={()=>movePlacement(0,-1)}>↑</button>
            <button className={button} aria-label="Move forward" onClick={()=>movePlacement(0,1)}>↓</button>
            <button className={button} aria-label="Move right" onClick={()=>movePlacement(1,0)}>→</button>
          </div>
          </div></details>}
          {placementOptions && !moving && <details><summary className="cursor-pointer text-sm font-bold">Save design</summary>
            <div className="mt-2 grid max-h-[35vh] gap-2 overflow-auto">
              <label className="grid gap-1 text-sm font-bold">Design name
                <input className="min-h-11 rounded-lg border border-[#a9bb8f] bg-white px-3" maxLength={32} value={planName}
                  onChange={e=>{setPlanName(e.target.value);setPlanFeedback('');}} placeholder="Name your design"/>
              </label>
              <button className={button} disabled={!planName.trim() || save.conflict || !save.available}
                onClick={savePlacementDesign}>{existing>=0?'Update design':'Save to my designs'}</button>
              {planFeedback && <p role="status" className="text-sm">{planFeedback}</p>}
            </div>
          </details>}
          <button data-placement-cancel className="justify-self-start text-sm font-bold underline" onClick={()=>{
            setBuildingSlot(placement.movingSlot??null);setPlacement(null);setBuildPoint(null);setSheet(null);setNotice('');
            window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));
          }}>{ft('Cancel')}</button>
        </section>;
      })() : brush ? (()=>{
        const plan=workPlan(c,brush.work,brush.indices);
        const cost=brush.work==='plant'?brush.indices.reduce((sum,i)=>sum+(seedQuote(c,i)?.cost??0),0):0;
        const available=c.plots.flatMap((p,i)=>p===brushState[brush.work]?[i]:[]);
        return <section className="grid gap-2 rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg" aria-label="Select farm plots">
          <h2 className="text-lg font-black">{ft('Choose plots')}</h2>
          <div className="flex gap-1">{(['plant','water','harvest'] as FarmWork[]).map(work=><button key={work}
            data-gamepad-initial-focus={brush.work===work?'':undefined} aria-pressed={brush.work===work}
            className={(brush.work===work?primary:button)+' flex-1'} disabled={!c.plots.includes(brushState[work])}
            onClick={()=>setBrush({work,indices:[]})}>{ft(nice(work))}</button>)}</div>
          <p className="text-sm">{ft(brushPan?'Drag the map to reach other plots.':'Tap or drag across plots to select them. Drag over selected plots to remove them.')}</p>
          {brush.work==='plant' && <button className={button} onClick={()=>setSheet('seeds')}>{ft('Seeds')} · {ft(CROPS[c.selected_crop])}</button>}
          <div className="flex flex-wrap items-center gap-2">
            <button className={button} aria-pressed={brushPan} onClick={()=>setBrushPan(p=>!p)}>{ft(brushPan?'Select plots':'Move map')}</button>
            <button className={button} onClick={()=>setBrush(b=>b?{...b,indices:workPlan(c,b.work).indices}:b)}>{ft('Select all')}</button>
            <button className={button} disabled={!brush.indices.length} onClick={()=>setBrush(b=>b?{...b,indices:[]}:b)}>{ft('Clear')}</button>
            <span className="text-sm font-bold" role="status">{brush.indices.length}/{available.length} {ft('selected')}</span>
          </div>
          <button className={primary} disabled={!brush.indices.length || plan.indices.length!==brush.indices.length || save.conflict || !save.available}
            onClick={()=>{if(act({type:'work',work:brush.work,indices:brush.indices})) setBrush(null);}}>
            {ft(`${nice(brush.work)} ${brush.indices.length} plots`)}{cost?` · ${cost} coins`:''}</button>
          {cost>c.coins && <p role="status" className="text-sm">{ft('Not enough coins for selected plots.')}</p>}
          <button data-gamepad-back className="justify-self-start text-sm font-bold underline" onClick={()=>setBrush(null)}>{ft('Cancel')}</button>
        </section>;
      })() : selectedBuilding ? <section ref={el=>{actionPanel.current=el;hudPanel.current=el;}} aria-label="Selected building"
        className="fixed inset-x-2 z-[19] mx-auto max-h-[48dvh] max-w-[900px] overflow-y-auto rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg sm:inset-x-4"
        style={{bottom:'calc(var(--farm-dock-height, 64px) + 4px)'}}>
        <div className="flex items-center gap-3">
          <svg viewBox="-50 -56 100 86" className="h-16 w-20 shrink-0 rounded-xl bg-[#dce8bc]" aria-hidden="true">
            <BuildingArt kind={selectedBuilding.kind} paint={selectedBuilding.paint} modules={selectedBuilding.modules} level={selectedBuilding.level}/>
          </svg>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black">{selectedBuilding.name || ft(BUILDINGS[selectedBuilding.kind].name)}</h2>
            <p className="text-sm">{selectedBuilding.name && <>{ft(BUILDINGS[selectedBuilding.kind].name)} · </>}
              {(selectedBuilding.days_left??0)>0?ft('Under construction'):`${ft('Level')} ${selectedBuilding.level}`}</p>
          </div>
          <button data-gamepad-back className={button} aria-label={ft('Close')} onClick={()=>setBuildingSlot(null)}>×</button>
        </div>
        {selectedBuilding.level>0 && <p className="mt-1 text-sm">{ft(BUILD_EFFECTS[selectedBuilding.kind][selectedBuilding.level-1])}</p>}
        {selectedBuilding.awaiting_collection && !(selectedBuilding.days_left??0) && !previewUpgrade &&
          <button type="button" className={primary+' mt-2'} disabled={save.conflict || !save.available}
            onClick={()=>collectFinishedBuilding(selectedBuilding)}>
            {ft(selectedBuilding.kind==='workshop'?'Collect & make products':'Collect & view')}
          </button>}
        {buildingOptionsOpen && yardPartnerKind(selectedBuilding.kind) && <p className="mt-1 text-sm font-bold text-[#36543a]">
          {selectedLink ? ft(selectedBuilding.kind==='irrigation' || selectedBuilding.kind==='harvest'
            ?'Shared service route · each independent pair saves 1 upkeep coin per day.':'Transfer route linked · saves 1 coin per crate in processing.') :
            yardPartnerNeighbor(view.buildings,selectedBuilding) ? ft('Nearby partner · no additional active route.') :
              ft(`Place near a ${BUILDINGS[yardPartnerKind(selectedBuilding.kind) as BuildingKind].name.toLowerCase()} to save coins.`)}
        </p>}
        {projectQuote(selectedBuilding) && <p className="mt-2 text-sm font-bold" role="status">
          {ft('Construction remaining')} · {Math.ceil((projectQuote(selectedBuilding)?.seconds??0)/60)} {ft('min')}
        </p>}
        {!previewUpgrade && selectedBuilding.kind==='workshop' && selectedBuilding.level>0 && !(selectedBuilding.days_left??0) &&
          <ReadyProduction career={view} disabled={save.conflict || !save.available}
            onOrders={()=>setSheet('products')}
            onCollect={index=>act({type:'blendCollect',index,sellNow:true})}
            onBuyer={index=>{if(act({type:'blendCollect',index,toBuyer:true})) setSheet('products');}}
            onStore={index=>{if(act({type:'blendCollect',index})) setSheet('products');}}/>}
        {!previewUpgrade && <div className="mt-2 flex flex-wrap gap-2">
          {buildingReady && buildingTask && buildingTaskCount>0 && <button className={primary}
            disabled={save.conflict || !save.available} onClick={()=>act({type:'buildingWork',slot:selectedBuilding.slot})}>
            {ft(buildingTask==='water'?'Water':'Harvest')} · {buildingTaskCount} {ft('plots')}</button>}
          {buildingReady && selectedBuilding.kind==='silo' && c.crates>0 && <button className={primary}
            disabled={save.conflict || !save.available} onClick={()=>{
              if(holdingDelivery(c)) setSheet('market'); else act({type:'sell'});
            }}>{holdingDelivery(c)?ft('Open crop market'):`${ft('Sell crops')} · +${q.net} ${ft('coins')}`}</button>}
          {selectedBuilding.kind==='workshop' && selectedBuilding.level>0 && (selectedBuilding.days_left??0)<=0 &&
            <button className={(c.blend_jobs??[]).some(job=>job.ready_at<=Date.now()/1000)?button:primary}
              onClick={()=>setSheet('blends')}>{ft('Make products')}</button>}
          {selectedUpgrade && <button
            className={buildingReady && (buildingTaskCount>0 || (selectedBuilding.kind==='silo' && c.crates>0))?button:primary}
            disabled={save.conflict || !save.available}
            onClick={()=>setPreviewUpgrade(true)}>
            {ft('Preview upgrade')} · {selectedUpgrade.cost} {ft('coins')}
          </button>}
          {selectedBuilding.kind==='workshop' && (c.blend_lots?.length??0)>0 &&
            <button className={button} onClick={()=>setSheet('products')}>{ft('Sell products')} · {c.blend_lots?.length}</button>}
        </div>}
        {previewUpgrade && selectedUpgrade && <section className="mt-2 grid gap-2 rounded-xl border border-[#a9bd83] bg-[#e0e8c8] p-3" aria-label={ft('Upgrade preview')}>
          <strong>{ft('Upgrade preview')}</strong>
          <div className="grid grid-cols-2 gap-2">
            {[selectedBuilding.level,selectedBuilding.level+1].map((lv,i)=><div key={lv}
              className={'rounded-xl border-2 p-2 text-center '+(i?'border-[#829d62] bg-[#dce8bc]':'border-[#c3d0ab] bg-[#f5f0dc]')}>
              <svg viewBox="-50 -56 100 86" className="mx-auto h-20 w-full" aria-hidden="true">
                <BuildingArt kind={selectedBuilding.kind} paint={selectedBuilding.paint} modules={selectedParts} level={lv}/>
              </svg>
              <span className="text-sm font-bold">{ft(i?'Next level':'Current level')} · {lv}</span>
            </div>)}
          </div>
          <p className="text-sm">{ft(selectedUpgrade.effect)} · {(selectedBuilding.level+1)} {ft('min construction')}</p>
          {!selectedUpgrade.unlocked && <p role="status" className="text-sm">{ft('Requires farm level')} {selectedUpgrade.required}</p>}
          {selectedUpgrade.unlocked && !selectedUpgrade.affordable && <p role="status" className="text-sm">
            {ft('Need')} {selectedUpgrade.cost-c.coins} {ft('more coins')}</p>}
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={save.conflict || !save.available || !selectedUpgrade.unlocked || !selectedUpgrade.affordable}
              onClick={()=>{if(act({type:'upgrade',slot:selectedBuilding.slot})) setPreviewUpgrade(false);}}>{ft(buildersAvailable(view)?'Start upgrade':'Queue upgrade')} · {selectedUpgrade.cost} {ft('coins')}</button>
            <button className={button} onClick={()=>setPreviewUpgrade(false)}>{ft('Cancel')}</button>
          </div>
          {!buildersAvailable(view) && <p className="text-sm" role="status">{ft('This upgrade will start when a builder is free.')}</p>}
        </section>}
        {buildingReady && !previewUpgrade && <p className="mt-1 text-xs text-[#536444]">{ft('Hold a building on the farm to move it.')}</p>}
        {!previewUpgrade && selectedUpgrade && (!selectedUpgrade.unlocked || !selectedUpgrade.affordable) &&
          <p className="mt-1 text-sm text-[#536444]">{!selectedUpgrade.unlocked
            ?`${ft('Upgrade unlocks at level')} ${selectedUpgrade.required}`
            :`${ft('Upgrade')} · ${selectedUpgrade.cost} ${ft('coins')}`}</p>}
        {!previewUpgrade && <details key={selectedBuilding.slot} className="mt-2 rounded-xl bg-[#e0e8c8] p-2" onToggle={e=>{
          setBuildingOptionsOpen(e.currentTarget.open);if(!e.currentTarget.open) setPreviewUpgrade(false);
        }}>
          <summary className="cursor-pointer text-sm font-bold text-[#536444]">{ft('Building options')}</summary>
          <div className="mt-2 grid gap-2">
          {selectedUpgrade && <div className="rounded-xl bg-[#f5f0dc] p-2 text-sm">
            <strong>{ft('Next upgrade')} · {ft('Level')} {selectedBuilding.level+1}</strong>
            <p>{ft(selectedUpgrade.effect)}</p>
            {!selectedUpgrade.unlocked && <p>{ft('Requires farm level')} {selectedUpgrade.required}</p>}
            {selectedUpgrade.unlocked && !selectedUpgrade.affordable && <p>{ft('Need')} {selectedUpgrade.cost-c.coins} {ft('more coins')}</p>}
            {selectedUpgrade.unlocked && !buildersAvailable(view) && <p>{ft('All builders are busy. This project will start automatically when one is free.')}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={button} disabled={save.conflict || !save.available || !selectedUpgrade.unlocked || !selectedUpgrade.affordable}
                onClick={()=>{setPreviewUpgrade(true);actionPanel.current?.scrollIntoView({block:'nearest'});}}>{ft('Upgrade')} · {selectedUpgrade.cost} {ft('coins')}</button>
              <button className={button} aria-pressed={previewUpgrade} onClick={()=>setPreviewUpgrade(p=>!p)}>
                {ft(previewUpgrade?'Show current building':'Preview upgrade')}</button>
            </div>
          </div>}
          {buildingOptionsOpen && projectQuote(selectedBuilding) && <ProjectControls key={selectedBuilding.slot} building={selectedBuilding} coins={c.coins}
            disabled={save.conflict || !save.available} onAction={act}/>}
          <div className="flex flex-wrap gap-2">
          {buildingReady && <button className={button} disabled={save.conflict || !save.available}
            onClick={()=>beginMove()}>{ft('Move')}</button>}
          {buildingReady && view.buildings.length<4+2*Number(c.yard_expansions??0) &&
            <button className={button} disabled={save.conflict || !save.available}
              onClick={()=>beginPlacement({kind:selectedBuilding.kind,paint:selectedBuilding.paint,
                modules:[...selectedParts],rotation:selectedBuilding.rotation},selectedBuilding.name??'')}>
              {ft('Build a copy')} · {BUILDINGS[selectedBuilding.kind].cost+
                selectedParts.reduce((sum,id)=>sum+(BUILD_MODULES[selectedBuilding.kind][id]?.cost??0),0)} {ft('coins')}
            </button>}
          {selectedBuilding.level>0 && !(selectedBuilding.days_left??0) && <button className={button}
            onClick={()=>{setEditDraft({slot:selectedBuilding.slot,paint:selectedBuilding.paint,modules:[...selectedParts]});
              setPlanName('');setNotice('');setSheet('customize');}}>{ft('Customize')}</button>}
          </div>
          {buildingReady && <BuildingRetrofit key={selectedBuilding.slot} career={view} building={selectedBuilding}
            disabled={save.conflict || !save.available}
            onApply={modules=>act({type:'customize',slot:selectedBuilding.slot,paint:selectedBuilding.paint,modules})}/>}
          <details className="rounded-xl bg-[#f5f0dc] p-2">
            <summary className="cursor-pointer text-sm font-bold">{ft('Building name')}</summary>
            <form key={selectedBuilding.slot} className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e=>{
              e.preventDefault();const name=String(new FormData(e.currentTarget).get('name')??'');
              act({type:'nameBuilding',slot:selectedBuilding.slot,name});
            }}>
              <label className="grid min-w-0 flex-1 gap-1 text-sm font-bold">{ft('Building name')}
                <input name="name" maxLength={32} defaultValue={selectedBuilding.name??''}
                  placeholder={ft(BUILDINGS[selectedBuilding.kind].name)} className="min-h-11 min-w-0 rounded-lg bg-white px-3"/>
              </label>
              <button className={button} disabled={save.conflict || !save.available}>{ft('Save name')}</button>
            </form>
          </details>
          </div>
        </details>}
        {notice && <p className="mt-1 text-sm" role="status">{ft(notice)}</p>}
      </section> : buildPoint ? null : finishedBuilding && !sheet ? <section
        ref={el=>{actionPanel.current=el;hudPanel.current=el;}} aria-label={ft('Building ready')}
        className="fixed inset-x-2 z-[19] mx-auto grid max-h-[35dvh] max-w-[900px] grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 overflow-y-auto rounded-2xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829] shadow-lg sm:inset-x-4 sm:flex"
        style={{bottom:'calc(var(--farm-dock-height, 64px) + 4px)'}}>
        <svg viewBox="-45 -52 90 82" className="h-12 w-12 shrink-0 rounded-lg bg-[#c2d6a3] sm:h-14 sm:w-16" aria-hidden="true">
          <BuildingArt kind={finishedBuilding.kind} paint={finishedBuilding.paint} modules={finishedBuilding.modules} level={finishedBuilding.level}/>
        </svg>
        <div role="status" className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#536444]">{ft('Building ready')} · Lv {finishedBuilding.level}
            {finishedBuildings.length>1 && <> · {finishedBuildings.length} {ft('buildings ready')}</>}</p>
          <p className="font-black">{finishedBuilding.name || ft(BUILDINGS[finishedBuilding.kind].name)}</p>
        </div>
        <button type="button" className={primary+' col-span-2 sm:ml-auto'} disabled={save.conflict || !save.available}
          onClick={()=>collectFinishedBuilding(finishedBuilding)}>
          {ft(finishedBuilding.kind==='workshop'?'Collect & make products':'Collect & view')}
        </button>
      </section> :
      <section ref={el=>{actionPanel.current=el;hudPanel.current=el;}}
        className="fixed inset-x-2 z-[19] mx-auto max-h-[35dvh] max-w-[900px] min-w-0 overflow-y-auto rounded-2xl border border-[#a9bd83] bg-[#f5f0dc] p-3 text-[#203829] shadow-lg sm:inset-x-4"
        style={{bottom:'calc(var(--farm-dock-height, 64px) + 4px)'}} aria-label="Current farm action">
        {guidePrimary && guide<5 && <div className="mb-2 grid gap-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#536444]">{ft('First harvest')} · {guide+1}/5
              {guidePlot>=0 && <> · {ft('Plot')} {guidePlot+1}</>}</p>
            <button type="button" className="min-h-9 text-xs font-bold text-[#536444] underline"
              disabled={save.conflict || !save.available}
              onClick={()=>act({type:'guideVisibility',hidden:true})}>{ft('Skip guide')}</button>
          </div>
          <div className="flex gap-1" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i}
            className={'h-1 flex-1 rounded-full '+(i<=guide?'bg-[#bd9340]':'bg-[#d2d8ba]')}/>)}</div>
          {guidePlot>=0 && guideAction?.type!=='day' && <p className="text-xs text-[#536444]">
            {ft('Tap the highlighted plot or use the button.')}
          </p>}
        </div>}
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-base font-black leading-tight sm:text-xl">{collectProduct?readyProduct?.lot.name:ft(makeFirstProduct?'Make your first product':guidePrimary?guideTitle??'':marketAction?'Farm market':dispatch || batchWork || tendPrimary?'Farm work':`Plot ${selected+1} · ${nice(state)}`)}</h2>
          <button data-gamepad-initial-focus className={primary+' shrink-0 text-sm sm:text-base'} disabled={collectProduct || makeFirstProduct || dispatch || guidePrimary?save.conflict || !save.available:disabled || (state==='locked' && nextLocked<0 && !marketAction)}
            onClick={()=>{if(collectProduct && readyProduct) {act(buyerReady?{type:'blendCollect',index:readyProductIndex,toBuyer:true}:
                {type:'blendCollect',index:readyProductIndex,sellNow:true});return;}
              if(makeFirstProduct){setNotice('');setSheet('blends');return;}
              if(guidePrimary){if(guideAction) act(guideAction); else showGuideStep();return;}
              if(dispatch && currentWork) {act({type:'roverWork',id:dispatch.id,work:currentWork});return;}
              if(productAction){setSheet('market');setNotice('');return;}
              if(state==='locked' && selected!==nextLocked && !marketAction){setSelected(nextLocked);setNotice('');return;}
              act(stranded?{type:'recover'}:action);}}>{collectProduct?`${ft(buyerReady?'Deliver to buyer':'Collect and sell')} · +${productPayout}`:
                ft(makeFirstProduct?'Design product':guidePrimary?guideButton:dispatch?'Send a rover':stranded?'Claim supplies · +12':actionText)}</button>
        </div>
        {collectProduct && readyProduct && <div className="mt-1 flex items-center gap-2 text-sm">
          <BlendPreview mix={readyProduct.lot.mix} pack={readyProduct.lot.pack} label={readyProduct.lot.label} name={readyProduct.lot.name} className="h-10 w-10 shrink-0"/>
          <span className="flex-1">{readyProduct.count} {ft('batches ready')}</span>
          <button className="font-bold underline" onClick={()=>setSheet('products')}>{ft('Review')}</button>
        </div>}
        {!collectProduct && !guidePrimary && !!c.blend_jobs?.length && <button type="button"
          className="mt-1 min-h-9 text-sm font-bold text-[#536444] underline" onClick={()=>setSheet('products')}>
          {ft('Production orders')} · {c.blend_jobs.length}
        </button>}
        {reserveFirstIngredient && !manualPlot && !guidePrimary && <p className="mt-1 text-xs text-[#536444]">
          {ft('Keep this crate for your first product. Harvest one more to start production.')}
        </p>}
        {makeFirstProduct && firstProduct && <div className="mt-1 flex items-center gap-2 text-sm text-[#536444]">
          <BlendPreview mix={firstProduct.mix} className="h-9 w-8 shrink-0"/>
          <span>{firstProduct.mix.map((n,i)=>n?`${n} ${ft(CROPS[i])}`:'').filter(Boolean).join(' + ')} · {firstProduct.fee} {ft('coins to process')}</span>
        </div>}
        {!guidePrimary && c.region_chosen===false && canChooseRegion(c) &&
          <details className="mt-2 rounded-lg bg-[#e0e8c8] p-2">
          <summary className="cursor-pointer text-sm font-bold text-[#536444]">{ft('More farm actions')}</summary>
        {c.region_chosen===false && canChooseRegion(c) && <button type="button"
          className="mt-2 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg bg-[#e0e8c8] px-2 text-left text-sm"
          title={ft('Region locks when you start farm work.')}
          onClick={()=>setSheet('region')}>
          <strong className="min-w-0">{ft('Farm region')} · {ft(c.region)}</strong>
          <span className="font-bold underline">{ft('Change')}</span>
        </button>}
          </details>}
        {manualPlot && (state==='planted' || state==='ripe') && <p className="mt-1 text-sm text-[#536444]">
          {ft(CROPS[c.plot_crops[selected]])} · {state==='ripe'?ft('Ready to harvest'):ft(`${c.growth_left[selected]} days to harvest`)}
        </p>}
        {(guidePrimary?guideAction?.type==='day':action.type==='day' && actionText==='Advance day') &&
          <p className="mt-1 text-sm text-[#536444]">{ft('Tomorrow')} · {ft(dayForecast.conditions===1?'Rain':dayForecast.conditions===2?'Hot and dry':'Clear weather')}
            {' · '}{dayForecast.cost} {ft('coins upkeep')}{dayForecast.shortfall>0 && <> · {dayForecast.shortfall} {ft('added to debt')}</>}
            {dayForecast.needsWater>0 && <> · {dayForecast.needsWater} {ft('plots need water')}</>}
          </p>}
        {dispatch && <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[#536444]">{c.designs.find(d=>d.id===dispatch.id)?.name ?? 'Rover'} · {ft(nice(currentWork!))} · {dispatch.quote.indices.length} {ft('plots')} · {ft('Simulation battery')} {roverEnergy(c,dispatch.id)}/{ROVER_BATTERY_CAPACITY} · {dispatch.quote.energyCost} {ft('battery units')} · {dispatch.quote.fuelCost} {ft('fuel coins')}{dispatch.quote.seedCost>0 && <> · {dispatch.quote.seedCost} {ft('seed coins')}</>}</span>
          <button className="font-bold underline" disabled={disabled} onClick={()=>act(action)}>{ft('Work manually')}</button>
        </div>}
        {tendPrimary && <p className="mt-1 text-xs text-[#536444]">{shift.jobs.map(j=>
          `${ft(nice(j.work))} ${j.indices.length}`).join(' · ')}</p>}
        {guidePrimary && guide>=5 && <button className="mt-1 min-h-9 text-xs font-bold text-[#536444] underline" onClick={()=>setSheet('guide')}>
          {ft(`Farm guide · ${guide+1}/${GUIDE_STEPS.length}`)}
        </button>}
        {guidePrimary && guideAction?.type==='expand' && <div className="mt-2"><PlotExpansionPreview career={view} index={guideAction.index}/></div>}
        {!guidePrimary && action.type==='expand' && <details className="mt-2 text-sm"><summary className="cursor-pointer font-bold">{ft('Preview plot')}</summary><PlotExpansionPreview career={view} index={action.index}/></details>}
        {showInvestment && expansionReady && !guidePrimary && !manualPlot && !readyLevel && <details className="mt-2 rounded-xl bg-[#e0e8c8] p-2">
          <summary className="cursor-pointer text-sm font-bold">{ft('More land is available')}</summary>
          <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 text-sm"><strong className="block">{ft('More land is available')}</strong>
            <span>{ft('Open the next plot')} · {PLOT_COSTS[nextLocked]} {ft('coins')}</span></div>
          <button className={button} disabled={save.conflict || !save.available}
            onClick={()=>act({type:'expand',index:nextLocked})}>{ft('Expand farm')}</button>
          <button className="px-2 py-2 text-sm font-bold underline" onClick={()=>setShowInvestment(false)}>{ft('Later')}</button>
          <div className="w-full"><PlotExpansionPreview career={view} index={nextLocked}/></div>
          </div>
        </details>}
        {state==='watered' && !guidePrimary && !marketAction && !tendPrimary && <p className="mt-1 text-sm">
          {ft(CROPS[c.plot_crops[selected]])} · {ft(`${c.growth_left[selected]} days to harvest`)}
        </p>}
        {(notice || (!tendPrimary && (state==='locked' || state==='watered'))) && <p className="mt-1 text-sm" role="status">{notice || (state==='locked' ? `Level ${PLOT_LEVELS[selected]} · ${PLOT_COSTS[selected]} coins. Open plots in order.` : 'Advance the day to grow your crop.')}</p>}
        {order && <p className="mt-1 text-sm font-semibold">Order: {c.crop_stock[String(order.crop)]??0}/{order.units} {CROPS[order.crop]} · due day {order.due}</p>}
        {!guidePrimary && (batchWork || (state==='empty' && level(c)>=2 && !marketAction) || hintUnlocked || hintAdsReady || c.crates>0 || tasks.length>0 || c.fleet_ids.length>0 || hint ||
          (!guidePrimary && level(c)>=2 && brushWorks.length>0) || (!guidePrimary && globalAction)) && <button type="button" className="mt-2 min-h-10 text-sm font-bold text-[#536444] underline"
          onClick={()=>setSheet('work')}>{ft('Farm options')}</button>}
      </section>}
      {showFarmDock && <div ref={dockPanel} className="fixed inset-x-2 bottom-0 z-20 mx-auto max-w-[900px] sm:inset-x-4"><FarmDock crates={c.crates} products={Number(!!c.tool_order && c.tool_order.readyAt<=Date.now())+(c.blend_lots?.length??0)+(c.blend_jobs??[]).filter(j=>j.ready_at<=Date.now()/1000).length} onSelect={destination=>{
        setNotice('');setHint('');setBuildPoint(null);
        if(destination==='farm') {setBuildingSlot(null);setManualPlot(false);mainPanel.current?.scrollTo({top:0});}
        else if(destination==='build') {
          setBuildingSlot(null);
          setEditingPlan(null);
          const spot=nearestYard(view.buildings,Number(c.yard_expansions??0)>0,0,-1,undefined,c.yard_decor);
          if(!spot || view.buildings.length>=4+2*Number(c.yard_expansions??0)) {
            setSheet('build');
          } else {
            setYardQuickKind(null);setYardQuickParts({});setYardCatalogOpen(true);
            setBuildPoint(spot);setSheet(null);
            window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));
          }
        }
        else if(destination==='market') setSheet('market');
        else if(destination==='goals') setSheet('path');
        else openStudio();
      }}/></div>}
      <dialog ref={dialog} onClose={()=>{
        // Closing the dialog after selecting a building must retain that selection.
        if(sheet) {setSheet(null);setBuildingSlot(null);}
        setBuildPoint(null);setEditDraft(null);
      }}
        className={'overflow-auto bg-[#f5f0dc] text-[#203829] '+(sheet==='build'
          ?'fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 mt-0 max-h-[65dvh] w-[min(96vw,540px)] rounded-t-3xl p-4 shadow-2xl backdrop:bg-black/20'
          :'m-auto max-h-[85vh] w-[min(94vw,540px)] rounded-2xl p-5 backdrop:bg-black/50')}>
        <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto text-xl font-black">{ft(sheet==='decor'?'Decorate yard':sheet==='region'?'Choose your farm region':sheet==='target'?BUILDINGS[buildTarget].name:sheet==='studio'?'Studio':sheet==='build'?'Farm buildings':sheet==='workshop'?'Produce workshop':sheet==='customize'?'Customize building':sheet==='seeds'?'Choose seeds':sheet==='rover'?'Design a rover':sheet==='library'?'Robot studio':sheet==='program'?'Rover behavior':sheet==='blends'?'Make products':sheet==='products'?'Finished products':sheet==='market'?'Farm market':sheet==='path'?'Farm path':sheet==='guide'?'Farm guide':sheet==='work'?'Farm options':sheet==='office'?'Farm office':'Farm menu')}</h2>
          <button data-gamepad-back className={button} onClick={()=>setSheet(null)}>{ft('Close')}</button></div>
        <Suspense fallback={<p role="status" className="p-3">Loading workspace…</p>}>
        {sheet==='decor' && <YardDecorEditor career={view} disabled={save.conflict || !save.available} onAction={act}/>}
        {sheet==='region' && <div className="grid gap-2">
          <p className="text-sm">{ft('Choose where to farm. Compare crop prices and running costs before planting.')}</p>
          {REGIONS.map(region=>{const rates=regionRates(region); return <button key={region} className={region===c.region?primary:button}
            disabled={save.conflict || !save.available} onClick={()=>{if(act({type:'region',region})) setSheet(null);}}>
            <span className="block">{ft(region)}{region===c.region?' · '+ft('Current'):''}</span>
            <span className="block text-xs font-medium">{rates.crate} {ft('coins per crate')} · {rates.tax}% {ft('sales tax')}<br/>
              {rates.daily} {ft('daily')} + {rates.monthly} {ft('monthly per 0.25 ha')}</span>
          </button>;})}
          <p className="text-xs">{ft('Game rates. Region locks after you start farm work.')}</p>
        </div>}
        {sheet==='work' && <section className="grid gap-2" aria-label={ft('Farm options')}>

        {!guidePrimary && level(c)>=2 && brushWorks.length>0 && <button className="mt-2 rounded-lg bg-[#e0e8c8] px-3 py-2 text-sm font-bold"
          disabled={save.conflict || !save.available} onClick={()=>{
            setSheet(null);setNotice('');setBrushPan(false);setBrush({work:brushWorks[0],indices:[]});
            window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));
          }}>{ft('Choose plots')}</button>}
        {!tendPrimary && !guidePrimary && !manualPlot && level(c)>=2 && shift.jobs.length>1 && <div className="mt-2 rounded-xl bg-[#e0e8c8] p-2">
          <button className={button+' w-full'} disabled={save.conflict || !save.available}
            onClick={()=>workAct({type:'tend'})}>{ft('Tend farm')} · {shift.plots} {ft('plots')}
            {shift.cost>0 && <> · {shift.cost} {ft('seed coins')}</>}</button>
          <p className="mt-1 text-xs text-[#536444]">{shift.jobs.map(j=>
            `${ft(nice(j.work))} ${j.indices.length}`).join(' · ')}</p>
        </div>}
        {state==='empty' && level(c)>=2 && !marketAction && <button className="mt-2 rounded-lg bg-[#e0e8c8] px-3 py-2 text-sm font-bold"
          onClick={()=>{setNotice('');setSheet('seeds');}}>{ft('Seeds')} · {ft(CROPS[cropForPlot(c,selected)])} ▾</button>}
        {!guidePrimary && globalAction && !marketAction && <button className="mt-2 rounded-lg bg-[#e0e8c8] px-3 py-2 text-sm font-bold"
          disabled={save.conflict || !save.available} onClick={()=>{
            if(globalAction==='products') {setSheet('market');setNotice('');} else workAct(globalAction);
          }}>{ft(globalLabel)}</button>}
            {batchWork && <button className={button} disabled={disabled} onClick={()=>workAct(singleAction)}>
              Plot {selected+1} only · {singleLabel}</button>}
            {(hintUnlocked || hintAdsReady) && <button className={button} disabled={adBusy || save.conflict || !save.available}
              onClick={()=>void getHint()}>{adBusy?'Opening ad…':hintUnlocked?'Show hint':'Watch ad · 1 hint'}</button>}
            {c.crates>0 && <button className={button} onClick={()=>{setNotice('');setSheet('market');}}>Open crop market</button>}
            {tasks.length>0 && <div className="flex flex-wrap gap-2" aria-label="Farm tasks">
              {tasks.map(t=><button key={t.work} className={button} disabled={!save.available || save.conflict}
                onClick={()=>{setHint('');workAct({type:'work',work:t.work});}}>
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
                    onClick={()=>workAct({type:'roverWork',id,work})}>
                    {c.designs.find(d=>d.id===id)?.name ?? 'Rover'} · {nice(work)}</button>
                  <p className="mt-1 text-xs">{ft('Simulation battery')} · {roverEnergy(c,id)}/{ROVER_BATTERY_CAPACITY} {ft('battery units')} · {quote.reason || `${quote.indices.length} plots · ${quote.energyCost} battery units · ${quote.fuelCost} fuel coins${quote.seedCost?` · ${quote.seedCost} seed coins`:''} · ~${quote.seconds}s route`}</p>
                </div>; }))}</div>
              {!c.fleet_ids.some(id=>(['plant','water','harvest'] as FarmWork[]).some(w=>roverCanWork(c,id,w) && workPlan(c,w).indices.length>0)) &&
                <p className="mt-2 text-sm">No matching plots are ready.</p>}
            </details>}
            {hint && <p className="rounded-lg bg-[#e0e8c8] p-3" role="status">{hint}</p>}
        </section>}
        {sheet==='menu' && <div className="grid gap-2">
          <button className={primary} onClick={onPlay3D}>{ft('Open 3D farm')}</button>
          <div className="sm:hidden"><PlayerLanguageSelect/></div>
          <button className={button} onClick={openRover}>{ft('Robot studio')}</button>
          <button className={button} onClick={()=>openProgram()}>Rover programs</button>
          <button className={button} onClick={()=>setSheet('blends')}>{ft('Produce workshop')}</button>
          <button className={button} onClick={()=>setSheet('market')}>{ft('Crop market')}</button>
          <button className={button} onClick={()=>setSheet('path')}>{ft('Farm path')}</button>
          <button className={button} onClick={()=>setSheet('office')}>{ft('Farm office')}</button>
          <button className={button} onClick={()=>setSheet('guide')}>{ft('Farm guide')}</button>
          <button className={button} onClick={onLearn}>{ft('Learning library')}</button>
          <details className="rounded-xl bg-[#e0e8c8] p-3">
            <summary className="cursor-pointer font-bold">Controller controls</summary>
            <p className="mt-2 text-sm">Use the stick or D-pad to move focus. A selects and B closes a menu. Move through seed choices with left and right.</p>
          </details>
          <button className={button} onClick={onLegacy}>Previous lightweight village</button>
        </div>}
        {sheet==='studio' && <FarmStudio onAction={act} career={view} disabled={save.conflict || !save.available}
          onWorkshop={()=>beginPlacement({kind:'workshop',paint:'original',modules:[],rotation:0})} onProgress={()=>setSheet('path')}
          onBuilding={slot=>{setBuildingSlot(slot);setSheet(null);setNotice('');
            window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'start'}));}}
          onProducts={()=>setSheet('blends')} onRovers={()=>startRover()}
          onRoverDesign={id=>{setLibraryId(id);setNotice('');setSheet('library');}}
          onProduceRover={id=>{const ok=act({type:'roverProduce',id,quantity:1});
            if(ok) {setReadyRoverId(null);setRoverSaleReceipt(null);}return ok;}} onRepeat={()=>
            !!c.blend_mix && !!c.blend_name && act({type:'blendQueue',name:c.blend_name,mix:c.blend_mix,
              pack:c.blend_pack,label:c.blend_label,process:c.blend_process})}
          onProduce={recipe=>act({type:'blendQueue',...recipe})}
          onEditProduct={recipe=>{setEditingProduct(recipe);setSheet('blends');}}/>}
        {(sheet==='market' || sheet==='blends' || sheet==='products') && <FarmMarket key={sheet} career={view} disabled={save.conflict || !save.available}
          initialRecipe={sheet==='blends'?editingProduct??undefined:undefined}
          initialSection={sheet==='blends'?'workshop':sheet==='products'?'products':undefined} onAction={act}
          onDone={()=>{setSheet(null);setNotice('');}}
          onSeeds={()=>{setNotice('');setSheet('seeds');}}
          onBuildWorkshop={()=>{setBuildingSlot(null);setNotice('');setSheet('workshop');}}/>}
        {sheet==='target' && <BuildingDesigner key={buildTarget+(editingPlan?.name??'')} kinds={[buildTarget]} initialKind={buildTarget} initialPlan={editingPlan??undefined} career={c}
          coins={c.coins} farmLevel={level(c)} disabled={save.conflict || !save.available}
          plans={c.build_plans} onSavePlan={(plan,replace)=>act({type:'planSave',plan,replace})}
          onBack={()=>setSheet(buildPoint?null:'build')} onPlace={(draft,name)=>beginPlacement(draft,name)}/>}
        {sheet==='workshop' && <BuildingDesigner kinds={['workshop']} initialKind="workshop" career={c}
          coins={c.coins} farmLevel={level(c)} disabled={save.conflict || !save.available}
          plans={c.build_plans} onSavePlan={(plan,replace)=>act({type:'planSave',plan,replace})}
          onBack={()=>setSheet('blends')} onPlace={(draft,name)=>beginPlacement(draft,name)}/>}
        {sheet==='seeds' && <div className="grid gap-2">
          {c.plots[selected]==='empty' && level(c)>=2 && <div className="flex gap-2">
            {(['plot','farm'] as const).map(scope=><button key={scope} className={button}
              aria-pressed={seedScope===scope} onClick={()=>setSeedScope(scope)}>
              {scope==='plot'?`Plot ${selected+1}`:ft('Whole farm')}</button>)}
          </div>}
          <p className="text-sm">{seedScope==='plot' && c.plots[selected]==='empty' && level(c)>=2
            ? 'Choose what this plot grows next.' : 'Choose the default crop for all plots. This clears individual plot choices.'}</p>
          {seedScope==='plot' && c.plots[selected]==='empty' && level(c)>=2 &&
            c.plot_seed_choices?.[String(selected)]!==undefined &&
            <button className={button} disabled={save.conflict || !save.available}
              onClick={()=>{if(act({type:'cropDefault',index:selected})) setSheet(null);}}>
              Use farm default · {ft(CROPS[c.selected_crop])}</button>}
          {CROPS.map((name,i)=>{const quote=seedQuote(c,selected,i); if(!quote) return null;
            const forPlot=seedScope==='plot' && c.plots[selected]==='empty' && level(c)>=2;
            const current=forPlot?cropForPlot(c,selected):c.selected_crop;
            const already=i===current && (forPlot || !Object.keys(c.plot_seed_choices??{}).length);
            return <button key={name} className={'flex items-center gap-3 rounded-xl border-2 p-2 text-left disabled:opacity-50 '+
              (already?'border-[#668353] bg-[#dce8bc]':'border-[#c3d0ab] bg-[#e5e9d6]')}
              disabled={already || level(c)<quote.level || save.conflict || !save.available} aria-pressed={already}
              onClick={()=>{if(act({type:'crop',crop:i,...(forPlot?{index:selected}:{})})) setSheet(null);}}>
              <img src={[tomatoArt,beansArt,riceArt][i]} alt="" className="h-14 w-14 object-contain"/>
              <span><strong className="block">{ft(name)}{already?' · Selected':''}</strong>
                <span className="text-sm">{level(c)<quote.level?`Unlock at level ${quote.level}`:`${quote.cost} coins for plot ${selected+1} · ${quote.days} day(s)`}</span></span>
            </button>;})}
        </div>}
        {sheet==='path' && <FarmPath career={view} disabled={save.conflict || !save.available}
          onClaimCareer={()=>{act({type:'careerClaim'});}}
          onStudio={openStudio}
          onLevel={()=>{if(act({type:'level'})) setSheet(null);}} onMarket={()=>setSheet('market')}
          onDay={()=>{if(act({type:'day'})) setSheet(null);}}
          onProducts={()=>setSheet('blends')}
          onBuildKind={kind=>{setBuildingSlot(null);setSheet(null);beginPlacement({kind,paint:'original',modules:[],rotation:0});}}
          onDesign={openCustomGoal}
          onWorkshop={openWorkshopGoal}
          onBuild={()=>{setBuildingSlot(null);setSheet('build');}}
          onPlot={i=>{setSelected(i);setManualPlot(true);setNotice('');setSheet(null);window.requestAnimationFrame(()=>actionPanel.current?.scrollIntoView({block:'nearest'}));}}/>}
        {sheet==='guide' && <div className="grid gap-3">
          {(hintUnlocked || hintAdsReady) && <button className={button} disabled={adBusy || save.conflict || !save.available}
            onClick={()=>void getHint()}>{ft(adBusy?'Opening ad…':hintUnlocked?'Show hint':'Watch ad · 1 hint')}</button>}
          {hint && <p role="status" className="rounded-lg bg-[#dce8bc] p-3">{ft(hint)}</p>}
          {notice && <p role="status">{ft(notice)}</p>}
          {GUIDE_STEPS.map(([title,detail],i)=><div key={title} className={'rounded-xl p-3 '+(i===guide?'bg-[#dce8bc]':'bg-[#e9e8d5]')}>
            <p className="font-black">{i<guide?'✓':i+1}. {ft(title)}</p>{i===guide && <p className="mt-1 text-sm">{ft(detail)}</p>}
          </div>)}
          {guide<GUIDE_STEPS.length && <button className={primary} disabled={save.conflict || !save.available} onClick={()=>{
            if(act({type:'guideVisibility',hidden:!c.lesson_hidden})) setSheet(null);
          }}>{c.lesson_hidden?'Show guide':'Hide guide'}</button>}
        </div>}
        {sheet==='office' && <div className="grid gap-3">
          <button className={button} disabled={!canChooseRegion(c)} onClick={()=>setSheet('region')}>{ft('Region')} · {ft(c.region)}</button>
          <p>Day {c.day} · {['Clear','Rain','Hot and dry'][weather(c)]} · Upkeep {upkeep(c)} coins</p>
          <p>Debt {c.debt} · Sold {c.sales} crates</p>
          <p>Farm area · {landUnits(c)*.25} ha</p>
          <div className="rounded-xl bg-[#e0e8c8] p-3 text-sm">
            <p className="font-black">Farm expenses</p>
            <p>Today’s upkeep · {farmExpenses(c).today} coins</p>
            <p>Daily · {farmExpenses(c).daily} coins</p>
            <p>Monthly · +{farmExpenses(c).monthly} coins on day {farmExpenses(c).nextMonthly}</p>
            {fieldServiceRoutes(view.buildings)>0 && <p className="font-bold text-[#36543a]">{ft('Shared service routes')} · {fieldServiceRoutes(view.buildings)} {ft('coins saved per day before minimum upkeep')}</p>}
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
        {sheet==='build' && <div className="grid gap-3">
          {level(c)>=2 && <button type="button" className={button} onClick={()=>setSheet('decor')}>{ft('Decorate yard')}</button>}
          {!selectedBuilding && level(c)>=2 && <details className="rounded-xl bg-[#dce8bc] p-3">
            <summary className="cursor-pointer font-bold">{ft('Builders')} · {buildersAvailable(view)}/{builderCapacity(c)} {ft('free')}</summary>
            {(()=>{const quote=nextBuilderQuote(c);return quote ? <div className="mt-2 grid gap-2">
              <p className="text-sm">{level(c)<quote.required ? `Reach farm level ${quote.required} to hire.` : 'Run another project at the same time. Farm levels also unlock builders for free.'}</p>
              <button className={button} disabled={!quote.available || save.conflict || !save.available}
                onClick={()=>act({type:'hireBuilder'})}>Hire builder · {quote.cost} {ft('coins')}</button>
            </div> : <p className="mt-2 text-sm">All three builders are available.</p>;})()}
          </details>}
          {selectedBuilding && <div className={panel}>
            <svg viewBox="-50 -56 100 86" className="mx-auto h-20 w-24" aria-hidden="true"><BuildingArt kind={selectedBuilding.kind} paint={selectedBuilding.paint} modules={selectedBuilding.modules} level={selectedBuilding.level}/></svg>
            <strong>{ft(BUILDINGS[selectedBuilding.kind]?.name)} · Level {selectedBuilding.level}</strong>
            <form key={selectedBuilding.slot} className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e=>{
              e.preventDefault();
              const name=String(new FormData(e.currentTarget).get('name')??'');
              act({type:'nameBuilding',slot:selectedBuilding.slot,name});
            }}>
              <label className="grid flex-1 gap-1 text-sm font-bold">{ft('Building name')}
                <input name="name" maxLength={32} defaultValue={selectedBuilding.name??''}
                  placeholder={ft(BUILDINGS[selectedBuilding.kind].name)} className="min-h-11 rounded-lg border border-[#a9bb8f] bg-white px-3"/>
              </label>
              <button className={button} disabled={save.conflict || !save.available}>{ft('Save name')}</button>
            </form>
            {(selectedBuilding.days_left??0)>0 ? <ProjectControls key={selectedBuilding.slot}
              building={selectedBuilding} coins={c.coins} disabled={save.conflict || !save.available}
              onAction={action=>{const ok=act(action);if(ok && action.type==='projectCancel' && selectedBuilding.level===0) setBuildingSlot(null);return ok;}}/>
              : <p>Ready</p>}
            {selectedBuilding.level>0 && <p className="text-sm">{BUILD_EFFECTS[selectedBuilding.kind][selectedBuilding.level-1]}</p>}
            {selectedUpgrade && <p className="mt-2 text-sm">Next upgrade: {selectedUpgrade.effect} · {selectedUpgrade.cost} coins
              {!selectedUpgrade.unlocked && ` · Farm level ${selectedUpgrade.required}`}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {(selectedBuilding.days_left??0)<=0 && <>
              <button className={button} disabled={save.conflict || !save.available || !selectedUpgrade?.unlocked || !selectedUpgrade.affordable}
                onClick={()=>act({type:'upgrade',slot:selectedBuilding.slot})}>
                {selectedUpgrade ? `${buildersAvailable(view)?'Upgrade':'Queue upgrade'} · ${selectedUpgrade.cost} coins` : selectedBuilding.level>=3?'Max level':'Under construction'}</button>
              <button className={button} disabled={save.conflict || !save.available} onClick={()=>beginMove()}>{ft('Move or rotate')}</button>
              <button className={button} disabled={save.conflict || (selectedBuilding.days_left??0)>0 || selectedBuilding.level<1}
                onClick={()=>{setEditDraft({slot:selectedBuilding.slot,paint:selectedBuilding.paint,modules:[...selectedParts]});setPlanName('');setNotice('');setSheet('customize');}}>{ft('Customize')}</button>
              </>}
              {selectedBuilding.kind==='workshop' && selectedBuilding.level>0 && <button className={primary} onClick={()=>setSheet('blends')}>Make products</button>}
              <button className={button} onClick={()=>setBuildingSlot(null)}>{ft('Build another')}</button>
            </div>
          </div>}
          {!selectedBuilding && <>
          {buildPoint && <p className="text-sm text-[#536444]">{ft('Choose a building for this yard spot.')}</p>}
          {level(c)<2 && <button className={primary} onClick={()=>setSheet('path')}>{ft('See farm progress')}</button>}
          {view.buildings.length>=4+2*Number(c.yard_expansions??0) &&
            <p role="status" className="rounded-xl bg-[#edc45e] p-2 text-sm font-bold">{ft('The yard is full. Expand it first.')}</p>}
          <BuildingDesigner kinds={buildingChoices.map(({kind})=>kind)} coins={c.coins} farmLevel={level(c)}
            suggested={suggestedBuilding} suggestionReason={suggestionReason}
            disabled={save.conflict || !save.available || view.buildings.length>=4+2*Number(c.yard_expansions??0)}
            plans={c.build_plans} onSavePlan={(plan,replace)=>act({type:'planSave',plan,replace})}
            onChooseKind={kind=>beginPlacement({kind,paint:'original',modules:[],rotation:0})}
            onPlace={(draft,name)=>beginPlacement(draft,name)}/>
          {notice && <p role="status" className="rounded-xl bg-[#f4cf71] p-3 text-sm font-bold">{ft(notice)}</p>}
          {!buildPoint && view.buildings.length>0 && <details className="rounded-xl bg-[#e0e8c8] p-3">
            <summary className="cursor-pointer font-black">{ft('My buildings')} · {view.buildings.length}</summary>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {view.buildings.map(b=>{
                const pending=(b.days_left??0)>0;
                const remaining=projectQuote(b)?.seconds??0;
                return <button key={b.slot} type="button" className="flex min-w-0 items-center gap-2 rounded-xl border border-[#a9bd83] bg-[#e0e8c8] p-2 text-left"
                  onClick={()=>{setBuildingSlot(b.slot);setPreviewUpgrade(false);setSheet(null);
                    window.requestAnimationFrame(()=>actionPanel.current?.scrollIntoView({block:'nearest'}));}}>
                  <svg viewBox="-45 -52 90 82" className="h-14 w-14 shrink-0 rounded-lg bg-[#dce8bc]" aria-hidden="true">
                    <BuildingArt kind={b.kind} paint={b.paint} modules={b.modules} level={Math.max(1,b.level)}/>
                  </svg>
                  <span className="min-w-0"><strong className="block break-words text-sm">{b.name || ft(BUILDINGS[b.kind].name)}</strong>
                    <span className="block text-xs">{pending?`${ft('Under construction')} · ${Math.ceil(remaining/60)}m`:`${ft('Level')} ${b.level}`}</span>
                    <span className="block text-xs font-bold text-[#36543a]">{ft('Manage')} →</span></span>
                </button>;
              })}
            </div>
          </details>}
          {((c.build_plans?.length??0)>0 || recentDesigns.length>0) && <details className="rounded-xl bg-[#e0e8c8] p-3">
          <summary className="cursor-pointer font-bold">{ft('Reuse a design')}</summary>
          <div className="mt-3 grid gap-3">
          {!!c.build_plans?.length && <section className="grid gap-2" aria-label="My designs">
            <h3 className="font-black">My designs</h3>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {c.build_plans.map(p=><article key={p.name} className="min-w-36 rounded-xl border-2 border-[#78945f] bg-[#e0e8c8] p-2 text-left">
                <svg viewBox="-45 -52 90 82" className="mx-auto h-16 w-20" aria-hidden="true"><BuildingArt kind={p.kind} paint={p.paint} modules={p.modules}/></svg>
                <span className="block font-black">{p.name}</span>
                <span className="text-xs">{BUILDINGS[p.kind].cost+p.modules.reduce((n,m)=>n+(BUILD_MODULES[p.kind][m]?.cost??0),0)} coins</span>
                <div className="mt-2 flex gap-1">
                  <button className="min-h-10 rounded-lg bg-[#edc45e] px-2 text-sm font-bold disabled:opacity-50"
                    disabled={level(c)<BUILDINGS[p.kind].level || save.conflict || !save.available} onClick={()=>beginPlacement(p,p.name)}>{ft('Place')}</button>
                  <button className="min-h-10 rounded-lg bg-white px-2 text-sm font-bold" onClick={()=>editBuildingPlan(p)}>{ft('Edit')}</button>
                </div>
              </article>)}
            </div>
            <details><summary className="cursor-pointer text-sm font-bold">Manage designs</summary>
              <div className="mt-2 grid gap-2">{c.build_plans.map((p,i)=><div key={p.name} className="flex items-center gap-2">
                <span className="mr-auto">{p.name}</span><button className={button} disabled={save.conflict || !save.available}
                  onClick={()=>act({type:'planDelete',index:i})}>Remove</button>
              </div>)}</div>
            </details>
          </section>}
          {(()=>{const recent=recentDesigns;
            return recent.length>0 && <section className="grid gap-2" aria-label={ft('Build again')}>
              <div><h3 className="font-black">{ft('Build again')}</h3>
                <p className="text-xs text-[#536444]">{ft('Reuse a building from your yard.')}</p></div>
              <div className="flex gap-2 overflow-x-auto pb-2">{recent.map(p=>{
                const cost=BUILDINGS[p.kind].cost+p.modules.reduce((n,m)=>n+(BUILD_MODULES[p.kind][m]?.cost??0),0);
                return <button key={JSON.stringify(p)} disabled={save.conflict || !save.available || c.coins<cost}
                  className="min-w-36 rounded-xl border-2 border-[#78945f] bg-[#e0e8c8] p-2 text-left disabled:opacity-45"
                  onClick={()=>beginPlacement(p)}>
                  <svg viewBox="-45 -52 90 82" className="mx-auto h-16 w-20" aria-hidden="true"><BuildingArt kind={p.kind} paint={p.paint} modules={p.modules}/></svg>
                  <span className="block font-black">{ft(BUILDINGS[p.kind].name)}</span>
                  <span className="block text-xs">{p.modules.map(m=>ft(BUILD_MODULES[p.kind][m].name)).join(' · ') || ft('Basic building')}</span>
                  <span className="block text-sm font-bold">{ft(`${cost} coins`)}</span>
                </button>;
              })}</div>
            </section>;})()}
          </div></details>}
          {level(c)>=2 && <section className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
            <h3 className="font-black">{ft('Yard tools')}</h3>
            <div className="grid grid-cols-2 gap-2">
              <button className={button} onClick={()=>setSheet('decor')}>{ft('Decorate yard')}</button>
              <button className={button} onClick={openRover}>{ft('Design a rover')}</button>
              {Number(c.yard_expansions??0)<2 && <button className={button}
                onClick={()=>act({type:'yard'})} disabled={save.conflict || !save.available || level(c)<[3,4][Number(c.yard_expansions??0)] ||
                  c.coins<[110,180][Number(c.yard_expansions??0)]}>
                {ft('Expand yard')} · {[110,180][Number(c.yard_expansions??0)]} {ft('coins')} · L{[3,4][Number(c.yard_expansions??0)]}</button>}
            </div>
          </section>}
          </>}
        </div>}
        {sheet==='customize' && selectedBuilding && editDraft?.slot===selectedBuilding.slot && <div className="grid gap-3">
          <div role="status" className="rounded-xl bg-[#dce8bc] p-3 text-sm">
            <strong>{ft('Farm impact')}</strong>
            <p>{buildingImpact(c,selectedBuilding.kind,editDraft.modules,selectedBuilding.slot)
              .join(' · ') || ft('No additional fitting bonuses')}</p>
          </div>
          <BuildingOptions kind={selectedBuilding.kind} paint={editDraft.paint}
            parts={editDraft.modules}
            coins={c.coins} editing disabled={save.conflict || !save.available || (selectedBuilding.days_left??0)>0}
            onPaint={paint=>setEditDraft(d=>d?{...d,paint}:d)}
            onReorder={modules=>setEditDraft(d=>d?{...d,modules}:d)}
            onToggle={module=>setEditDraft(d=>d?{...d,modules:d.modules.includes(module)?d.modules.filter(m=>m!==module):[...d.modules,module]}:d)}/>
          <details className="rounded-xl bg-[#e0e8c8] p-3">
            <summary className="cursor-pointer font-bold">Save as a reusable plan</summary>
            <div className="mt-2 grid gap-2">
              <label className="grid gap-1">Plan name <input className="min-h-11 rounded-lg bg-white p-2" value={planName} maxLength={32} onChange={e=>setPlanName(e.target.value)}/></label>
              <button className={button} disabled={!planName.trim() || save.conflict || !save.available} onClick={()=>act({type:'planSave',plan:{
                name:planName,kind:selectedBuilding.kind,paint:editDraft.paint,modules:editDraft.modules,rotation:selectedBuilding.rotation}})}>Save design as plan</button>
            </div>
          </details>
          <div className="sticky bottom-0 grid gap-2 rounded-xl bg-[#f5f0dc] py-2">
            {editQuote && <p className="text-sm" role="status">Parts · {editQuote.cost} coins · Refund · {editQuote.refund} coins</p>}
            {(()=>{
              const cost=BUILDINGS[selectedBuilding.kind].cost+editDraft.modules.reduce(
                (sum,id)=>sum+(BUILD_MODULES[selectedBuilding.kind][id]?.cost??0),0);
              const full=view.buildings.length>=4+2*Number(c.yard_expansions??0);
              return <div className="grid gap-1">
                <button className={button} disabled={save.conflict || !save.available || full ||
                  c.coins<cost}
                  onClick={()=>beginPlacement({kind:selectedBuilding.kind,paint:editDraft.paint,
                    modules:[...editDraft.modules],rotation:selectedBuilding.rotation},selectedBuilding.name??'')}>
                  {ft('Build copy')} · {cost} {ft('coins')}
                </button>
                {full && <p className="text-sm">{ft('Expand the yard to make room for another building.')}</p>}
                {!full && c.coins<cost && <p className="text-sm">{cost-c.coins} {ft('more coins needed')}</p>}
                {!full && buildersAvailable(view)===0 && <p className="text-sm">{ft('This copy will be queued until a builder is free.')}</p>}
              </div>;
            })()}
            <div className="flex gap-2">
              <button className={primary+' flex-1'} disabled={!editQuote?.affordable || save.conflict || !save.available} onClick={()=>{
                if(act({type:'customize',slot:editDraft.slot,paint:editDraft.paint,modules:editDraft.modules})) {setEditDraft(null);setSheet('build');}
              }}>Apply changes</button>
              <button className={button} onClick={()=>{setEditDraft(null);setNotice('');setSheet('build');}}>Cancel changes</button>
            </div>
          </div>
        </div>}
        {sheet==='library' && <RoverLibrary career={c} initialId={libraryId} disabled={save.conflict || !save.available}
          onNew={()=>startRover()} onEdit={startRover} onProgram={openProgram}
          onProduce={(id,quantity)=>{const ok=act({type:'roverProduce',id,quantity});if(ok) {setReadyRoverId(null);setRoverSaleReceipt(null);}return ok;}}
          onCollect={()=>{const ok=collectRoverSale();if(ok) setSheet(null);return ok;}}
          onDelete={id=>act({type:'designDelete',id})}/>}
        {sheet==='rover' && <RoverAssembler
          initialName={editable?.name ?? (sourceDesign ? `${sourceDesign.name.slice(0,27)} copy` : 'My rover')}
          initialParts={(editable??sourceDesign) ? (editable??sourceDesign)!.assembly.filter(isRoverPart) : starterLayout(suggestedRoverTool(c))}
          suggestedJob={editable || sourceDesign ? undefined : suggestedRoverTool(c)}
          initialEditId={editable?.id} coins={c.coins} disabled={save.conflict || !save.available}
          onSave={(name,parts,editId)=>{const ok=act({type:'layout',name,parts,editId,
            copyFrom:roverSource?.copy?roverSource.id:undefined});if(ok) setRoverSource(null);return ok;}}
          onProgram={()=>openProgram()} />}
        {sheet==='program' && <RoverProgrammer career={c} initialId={programId} disabled={save.conflict || !save.available}
          onSave={(id,blocks,controller,jobOrder)=>act({type:'program',id,blocks,controller,jobOrder})}
          onBench={(id,blocks,controller,jobOrder)=>act({type:'bench',id,blocks,controller,jobOrder})}
          onCommission={(id,blocks,controller,jobOrder)=>{
            const ok=act({type:'commission',id,blocks,controller,jobOrder});
            if(ok) {setReadyRoverId(id);setRoverSaleReceipt(null);setSheet(null);window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));}
            return ok;
          }}
          onEdit={startRover}
          onFleet={(type,id)=>{if(act({type,id})) {if(type==='deploy') {setReadyRoverId(id);setRoverSaleReceipt(null);}
            setSheet(null);window.requestAnimationFrame(()=>mapPanel.current?.scrollIntoView({block:'nearest'}));}}} onOpen3D={onPlay3D}/>}
        </Suspense>
        {notice && <p className="mt-3 rounded-lg bg-[#e0e8c8] p-2" role="status">{ft(notice)}</p>}
      </dialog>
    </div>
  </main>;
}
