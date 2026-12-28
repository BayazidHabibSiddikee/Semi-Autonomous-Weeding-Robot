import React, { useEffect, useRef, useState } from 'react';

import { touchDriveMask } from '../game/verifiedFieldInput';

type Control = {bit:number;label:string;symbol:string;position:string};
const controls:Control[]=[
  {bit:1,label:'Forward',symbol:'↑',position:'col-start-2 row-start-1'},
  {bit:4,label:'Turn left',symbol:'←',position:'col-start-1 row-start-2'},
  {bit:8,label:'Turn right',symbol:'→',position:'col-start-3 row-start-2'},
  {bit:2,label:'Reverse',symbol:'↓',position:'col-start-2 row-start-3'},
];
export function FieldTouchControls({layout,toolLabel='Tool',programOnly=false,onInput}:{
  layout:'left'|'right';toolLabel?:string;programOnly?:boolean;onInput:(pointer:number,bit:number|null)=>void;
}) {
  const callback=useRef(onInput);
  callback.current=onInput;
  const held=useRef(new Map<number,number>());
  const [mask,setMask]=useState(0);
  function update(id:number,bit:number|null) {
    if (bit===null) held.current.delete(id); else held.current.set(id,bit);
    callback.current(id,bit);
    setMask([...held.current.values()].reduce((a,b)=>a|b,0));
  }
  useEffect(()=>{
    const release=()=>{
      for (const id of held.current.keys()) callback.current(id,null);
      held.current.clear();
      setMask(0);
    };
    const visibility=()=>{if (document.hidden) release();};
    window.addEventListener('blur',release);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      window.removeEventListener('blur',release);
      document.removeEventListener('visibilitychange',visibility);
      for (const id of held.current.keys()) callback.current(id,null);
      held.current.clear();
    };
  },[]);
  function steer(event: React.PointerEvent<HTMLDivElement>) {
    const pad=event.currentTarget;
    if (event.type==='pointerdown') {
      if (event.button!==0) return;
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
    } else if (!held.current.has(event.pointerId)) return;
    const box=pad.getBoundingClientRect();
    const next=touchDriveMask(2*(event.clientX-box.left)/box.width-1,2*(event.clientY-box.top)/box.height-1);
    if (next!==held.current.get(event.pointerId)) update(event.pointerId,next);
  }
  function releasePointer(event: React.PointerEvent) {
    if (held.current.has(event.pointerId)) update(event.pointerId,null);
  }
  function button(control:Control) {
    const {bit,label,symbol,position}=control;
    return <button key={bit} type="button" aria-label={label} aria-pressed={Boolean(mask&bit)}
      className={position+' min-h-12 min-w-12 rounded-xl border border-emerald-800 bg-emerald-50 px-2 py-2 font-semibold text-emerald-950 aria-pressed:bg-emerald-300'}
      onPointerDown={bit===16 ? e=>{
        if (e.button!==0) return;
        e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); update(e.pointerId,bit);
      } : undefined}
      onPointerUp={bit===16 ? releasePointer : undefined} onPointerCancel={bit===16 ? releasePointer : undefined}
      onLostPointerCapture={bit===16 ? releasePointer : undefined}
      onKeyDown={e=>{if (e.key===' ' || e.key==='Enter') {e.preventDefault();e.stopPropagation();if (!e.repeat) update(-bit,bit);}}}
      onKeyUp={e=>{if (e.key===' ' || e.key==='Enter') {e.preventDefault();e.stopPropagation();update(-bit,null);}}}
      onBlur={()=>{if (held.current.has(-bit)) update(-bit,null);}}>
      {bit===16 ? symbol : <><span aria-hidden="true" className="text-xl">{symbol}</span><span className="sr-only">{label}</span></>}
    </button>;
  }
  const tool=button({bit:16,label:toolLabel,symbol:toolLabel,position:''});
  return <div className="touch-none select-none" aria-label="Field touch controls">
    <div className={'flex items-center justify-between gap-3 '+(layout==='left' ? 'flex-row-reverse' : '')}>
      {!programOnly && <div role="group" aria-label="Drive pad" onPointerDown={steer} onPointerMove={steer}
        onPointerUp={releasePointer} onPointerCancel={releasePointer} onLostPointerCapture={releasePointer}
        className="grid shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-2xl bg-emerald-900/5">
        {controls.map(button)}
        <span aria-hidden="true" className="pointer-events-none col-start-2 row-start-2 place-self-center text-xs font-semibold text-emerald-900">Idle</span>
      </div>}
      {tool}
    </div>
    {!programOnly && <p className="mt-2 text-xs">Slide diagonally to steer while driving. Lift your thumb or slide to the center to coast.</p>}
  </div>;
}
