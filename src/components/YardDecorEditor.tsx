import { useState } from 'react';
import { type FarmAction, type FarmCareer, level } from '../game/sharedFarm';
import { DECOR_LIMIT, YARD_DECOR, decorValid, mapYardPosition, snapYard, yardCenter, yardMapPosition,
  type DecorKind, type YardDecorItem, type YardPoint } from '../game/farmYard';
import { useFarmText } from '../i18n/farmText';
import YardDecorArt from './YardDecorArt';
import BuildingArt from './BuildingArt';

const control='min-h-11 rounded-xl bg-[#e5e9d6] px-3 font-bold text-[#203829] disabled:opacity-45';
const kinds=Object.keys(YARD_DECOR) as DecorKind[];
// Expand the depth in this editor so adjacent rows are easy to tap on phones.
function editorPoint(point:YardPoint):YardPoint {
  const [x,y]=yardMapPosition(point);return [x,117+(y-117)*2.6];
}
export default function YardDecorEditor({career,disabled,onAction}: {
  career:FarmCareer;disabled:boolean;onAction:(action:FarmAction)=>boolean;
}) {
  const ft=useFarmText(), decor=career.yard_decor??[], expanded=Number(career.yard_expansions??0)>0;
  const [kind,setKind]=useState<DecorKind>('planter');
  const [moving,setMoving]=useState<number|undefined>();
  function nearest(k:DecorKind,ignore=-1):YardPoint {
    const points:YardPoint[]=[];
    for(let x=-5;x<=5;x+=.5) for(let z=-10.75;z<=-4.75;z+=.5) {
      const point=snapYard(x,z);
      if(decorValid({kind:k,position:point,rotation:0},career.buildings,expanded,decor,ignore)) points.push(point);
    }
    return points.sort((a,b)=>Math.hypot(a[0],a[1]+5.5)-Math.hypot(b[0],b[1]+5.5))[0]??[0,-5.25];
  }
  const [item,setItem]=useState<YardDecorItem>(()=>({kind:'planter',rotation:0,position:nearest('planter')}));
  const valid=decorValid(item,career.buildings,expanded,decor,moving??-1);
  function choose(k:DecorKind) {
    setKind(k);setMoving(undefined);setItem({kind:k,rotation:0,position:nearest(k)});
  }
  function shift(dx:number,dz:number) {
    setItem(p=>({...p,position:[p.position[0]+dx,p.position[1]+dz]}));
  }
  const corners=[[-5.6,expanded?-10.85:-7.8],[5.6,expanded?-10.85:-7.8],[5.6,-4.7],[-5.6,-4.7]] as YardPoint[];
  const polygon=corners.map(p=>editorPoint(p).join(',')).join(' ');
  const xs=corners.map(p=>editorPoint(p)[0]), ys=corners.map(p=>editorPoint(p)[1]);
  const left=Math.min(...xs)-35, right=Math.max(...xs)+35, top=Math.min(...ys)-45, bottom=Math.max(...ys)+12;
  const [px,py]=editorPoint(item.position);
  const grid:string[]=[];
  const line=(a:YardPoint,b:YardPoint)=>`M${editorPoint(a).join(' ')} L${editorPoint(b).join(' ')}`;
  const rear=expanded?-10.85:-7.8;
  for(let x=-5;x<=5;x+=.5) grid.push(line([x,rear],[x,-4.7]));
  for(let z=-10.75;z<=-4.75;z+=.5) if(z>=rear) grid.push(line([-5.6,z],[5.6,z]));
  return <section className="grid gap-3 text-[#203829]">
    <p className="text-sm">{ft('Choose a decoration, then tap the yard to place it.')}</p>
    <div className="grid grid-cols-3 gap-2">{kinds.map(k=><button key={k} type="button" aria-pressed={kind===k && moving===undefined}
      className={control+' grid justify-items-center gap-1 p-2 text-sm '+(kind===k && moving===undefined?'!bg-[#d4e5b5]':'')}
      onClick={()=>choose(k)}>
      <svg viewBox="-18 -28 36 36" className="h-12 w-12" aria-hidden="true"><YardDecorArt kind={k}/></svg>
      <span>{ft(YARD_DECOR[k].name)}</span><span className="text-xs">{YARD_DECOR[k].cost} {ft('coins')}</span>
    </button>)}</div>
    <svg viewBox={`${left} ${top} ${right-left} ${bottom-top}`} className="w-full touch-manipulation rounded-xl bg-[#b8cf92]"
      role="img" aria-label={ft('Yard placement preview')} onPointerUp={e=>{
        const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const [x,z]=mapYardPosition([p.x,117+(p.y-117)/2.6]);setItem(old=>({...old,position:snapYard(x,z)}));
      }}>
      <polygon points={polygon} fill="#b3a579" stroke="#897c52" strokeWidth="1.5"/>
      <path d={grid.join(' ')} stroke="#948966" strokeWidth=".6" opacity=".65" fill="none"/>
      {career.buildings.map(b=>{const [x,y]=editorPoint(yardCenter(b));return <g key={b.slot} transform={`translate(${x} ${y}) scale(.85)`}><BuildingArt kind={b.kind} paint={b.paint} modules={b.modules}/></g>;})}
      {decor.map((d,i)=>{if(i===moving)return null;const [x,y]=editorPoint(d.position);return <g key={i} transform={`translate(${x} ${y})`}><YardDecorArt kind={d.kind} rotation={d.rotation}/></g>;})}
      <g transform={`translate(${px} ${py})`} pointerEvents="none">
        <ellipse rx="13" ry="5" fill={valid?'#d7eb9a':'#d96e55'} stroke="#405d36" strokeWidth="1.5"/>
        <YardDecorArt kind={item.kind} rotation={item.rotation}/>
      </g>
    </svg>
    <div className="flex flex-wrap gap-2">
      {([['Left','←',-.5,0],['Right','→',.5,0],['Toward rear','↑',0,-.5],['Forward','↓',0,.5]] as const).map(([label,arrow,x,z])=>
        <button key={label} className={control} aria-label={ft(label)} onClick={()=>shift(x,z)}>{arrow}</button>)}
      <button className={control} onClick={()=>setItem(p=>({...p,rotation:(p.rotation+1)%4}))}>{ft('Rotate')}</button>
    </div>
    <p role="status" className="text-sm">{ft(valid?'Clear spot':'Choose a clear yard spot.')}</p>
    <button className={control+' !bg-[#edc45e]'} disabled={disabled || !valid ||
      (moving===undefined && (level(career)<2 || decor.length>=DECOR_LIMIT || career.coins<YARD_DECOR[item.kind].cost))}
      onClick={()=>{if(onAction({type:'decorPlace',item,decorIndex:moving})) choose(item.kind);}}>
      {moving===undefined?`${ft('Place')} · ${YARD_DECOR[item.kind].cost} ${ft('coins')}`:ft('Confirm move')}
    </button>
    {moving!==undefined && <button className={control} onClick={()=>choose(item.kind)}>{ft('Cancel')}</button>}
    {decor.length>0 && <details className="rounded-xl bg-[#e0e8c8] p-3">
      <summary className="cursor-pointer font-bold">{ft('Yard decorations')} · {decor.length}/{DECOR_LIMIT}</summary>
      <div className="mt-2 grid gap-2">{decor.map((d,i)=><div key={i} className="flex flex-wrap items-center gap-2">
        <span className="mr-auto font-bold">{ft(YARD_DECOR[d.kind].name)} {i+1}</span>
        <button className={control} onClick={()=>{setKind(d.kind);setMoving(i);setItem({...d,position:[...d.position]});}}>{ft('Move')}</button>
        <button className={control} disabled={disabled} onClick={()=>{if(onAction({type:'decorRemove',decorIndex:i}))choose(kind);}}>
          {ft('Remove')} · +{Math.floor(YARD_DECOR[d.kind].cost/2)}
        </button>
      </div>)}</div>
    </details>}
  </section>;
}
