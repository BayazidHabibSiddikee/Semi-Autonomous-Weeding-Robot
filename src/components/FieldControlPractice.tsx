import { FieldToolMeter, FieldToolOverlay } from './FieldToolFeedback';
import React, { useEffect, useRef, useState } from 'react';
import { VerifiedField, VERIFIED_FIELD_MAX_TICKS, VERIFIED_FIELD_STEP_MS } from '../game/verifiedField';
import { getMechaCoreRuntime, initializeSnapGridRoverDynamics } from '../game/snapGridRoverDynamics';
import { fieldKeyBit, fieldKeyLabel, verifiedFieldGamepadMask, type FieldInputSettings } from '../game/verifiedFieldInput';
import { FieldTouchControls } from './FieldTouchControls';
import { FIELD_PRACTICAL_LESSONS, canOpenPracticalLesson, evaluateFieldPracticalLesson, normalizePracticalProgress } from '../game/fieldPracticalLessons';

const PRACTICAL_STORAGE = 'agrifarma_field_practical_v1';
function loadPracticalProgress() {
  try { return normalizePracticalProgress(JSON.parse(localStorage.getItem(PRACTICAL_STORAGE) ?? '0')); }
  catch { return 0; }
}

/** Local practice uses the field simulation without starting a cloud session. */
export function FieldControlPractice({settings}:{settings:FieldInputSettings}) {
  const [active,setActive]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [frame,setFrame]=useState(0);
  const [completed,setCompleted]=useState(loadPracticalProgress);
  const [lessonId,setLessonId]=useState(()=>Math.min(loadPracticalProgress()+1,FIELD_PRACTICAL_LESSONS.length));
  const lesson=FIELD_PRACTICAL_LESSONS[lessonId-1];
  const field=useRef<VerifiedField | null>(null);
  const practiceSurface=useRef<HTMLDivElement>(null);
  const keys=useRef(new Set<string>());
  const pointers=useRef(new Map<number,number>());
  const config=useRef(settings);
  config.current=settings;
  const mounted=useRef(true);
  const open=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{if (active) practiceSurface.current?.focus();},[active]);
  async function start() {
    setBusy(true); setMessage('');
    try {
      await initializeSnapGridRoverDynamics();
      if (!mounted.current || !open.current) return;
      field.current=new VerifiedField(lesson.seed,lesson.kind,getMechaCoreRuntime());
      setFrame(0); setActive(true);
    } catch (error) { if (mounted.current) setMessage(error instanceof Error ? error.message : 'Practice could not start.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  function stop() {
    setActive(false); field.current=null; keys.current.clear(); pointers.current.clear();
  }
  useEffect(()=>{
    if (!active) return;
    let raf=0,last=0,accumulator=0,paint=0,padId='',neutral=true;
    const clear=()=>{keys.current.clear();pointers.current.clear();neutral=true;accumulator=0;};
    const down=(e:KeyboardEvent)=>{
      const target=e.target;
      if (e.ctrlKey || e.altKey || e.metaKey || !fieldKeyBit(e.code,config.current) ||
        (target instanceof HTMLElement && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName) ||
          (e.code==='Space' && /BUTTON|A/.test(target.tagName))))) return;
      e.preventDefault();
      if (!e.repeat || keys.current.has(e.code)) keys.current.add(e.code);
    };
    const up=(e:KeyboardEvent)=>keys.current.delete(e.code);
    const visibility=()=>{if(document.hidden) clear();};
    const focus=(e:FocusEvent)=>{if (e.target instanceof HTMLElement && (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) clear();};
    window.addEventListener('keydown',down); window.addEventListener('keyup',up);
    window.addEventListener('blur',clear); document.addEventListener('visibilitychange',visibility); document.addEventListener('focusin',focus);
    const animate=(now:number)=>{
      const delta=last ? Math.min(100,now-last) : 0; last=now;
      const target=document.activeElement;
      const editing=target instanceof HTMLElement && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName));
      if (document.hidden || !document.hasFocus() || editing || document.querySelector('dialog[open], [aria-modal="true"]')) clear();
      else if (field.current) {
        let padMask=0;
        try {
          const pad=Array.from(navigator.getGamepads?.() ?? []).find(p=>p?.connected && p.mapping==='standard') ?? null;
          const id=pad?.id ?? '';
          if (id!==padId) {padId=id;neutral=true;}
          const raw=verifiedFieldGamepadMask(pad,config.current);
          if (!raw) neutral=false;
          if (!neutral) padMask=raw;
        } catch { neutral=true; }
        accumulator+=delta;
        while (accumulator>=VERIFIED_FIELD_STEP_MS && field.current.ticks<VERIFIED_FIELD_MAX_TICKS) {
          let mask=padMask;
          for (const key of keys.current) mask|=fieldKeyBit(key,config.current);
          for (const bit of pointers.current.values()) mask|=bit;
          if ((mask&3)===3) mask&=~3;
          if ((mask&12)===12) mask&=~12;
          field.current.step(mask); accumulator-=VERIFIED_FIELD_STEP_MS;
        }
        if (field.current.ticks>=VERIFIED_FIELD_MAX_TICKS) {
          clear(); setActive(false); setMessage('Practice time ended. Start again to reset the field.');
        }
        if (now-paint>100) {paint=now;setFrame(n=>n+1);}
      }
      raf=requestAnimationFrame(animate);
    };
    raf=requestAnimationFrame(animate);
    return ()=>{
      cancelAnimationFrame(raf);clear();
      window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);
      window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);document.removeEventListener('focusin',focus);
    };
  },[active]);
  const engine=field.current?.engine;
  const outcome=field.current ? evaluateFieldPracticalLesson(lessonId,field.current) : null;
  function finishLesson() {
    if (!field.current || !evaluateFieldPracticalLesson(lessonId,field.current).passed ||
      !canOpenPracticalLesson(lessonId,completed)) return;
    const next=Math.max(completed,lessonId);
    setCompleted(next);
    try { localStorage.setItem(PRACTICAL_STORAGE,JSON.stringify(next)); } catch { /* Keep session progress. */ }
    stop();
    setMessage('Practice lesson completed. No coins were awarded.');
    if (lessonId<FIELD_PRACTICAL_LESSONS.length) setLessonId(lessonId+1);
  }
  return <details className="rounded-lg border border-emerald-900/20 p-3" onToggle={e=>{
    open.current=e.currentTarget.open;
    if (!open.current) stop();
  }}>
    <summary className="cursor-pointer font-semibold">Field practice lessons</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p>Complete each field exercise to unlock the next. Practice uses no supplies and awards no cloud coins. Hold movement and tool controls together. Release to stop commanding the rover.</p>
      <p className="font-semibold">{completed} / {FIELD_PRACTICAL_LESSONS.length} lessons completed on this device</p>
      <label className="block">Exercise
        <select value={lessonId} disabled={active || busy} onChange={e=>{setLessonId(Number(e.target.value));setMessage('');}}
          className="ml-2 rounded border border-emerald-900/30 p-2">
          {FIELD_PRACTICAL_LESSONS.map(l=><option key={l.id} value={l.id} disabled={!canOpenPracticalLesson(l.id,completed)}>
            {l.id}. {l.title}{l.id<=completed ? ' · Completed' : !canOpenPracticalLesson(l.id,completed) ? ' · Locked' : ''}
          </option>)}
        </select>
      </label>
      <p>{lesson.brief}</p>
      {!active ? <button type="button" disabled={busy} onClick={()=>void start()} className="rounded bg-emerald-800 px-3 py-2 font-semibold text-white disabled:opacity-50">Start practice</button> :
        <button type="button" onClick={stop} className="rounded border border-emerald-800 px-3 py-2">Stop practice</button>}
      <p role="status">{message}</p>
      {active && engine && <div ref={practiceSurface} tabIndex={0} aria-label="Practice controls. Use movement keys and hold the tool key."
        data-frame={frame} className="space-y-2 focus-visible:outline focus-visible:outline-emerald-700">
        <svg viewBox="-1.6 -1.2 3.2 2.4" className="w-full rounded-lg bg-[#9d7958]" role="img" aria-label="Practice field map">
          {engine.crops.map(c=><circle key={c.id} cx={c.x} cy={c.z} r=".036" fill={c.damaged ? '#ef4444' : '#86efac'} />)}
          {engine.weeds.filter(w=>!w.eliminated).map(w=><circle key={w.id} cx={w.x} cy={w.z} r=".032" fill="#eab308" />)}
          {field.current?.patrolTargets.map((t,i)=><circle key={'target'+i} cx={t.x} cy={t.z} r=".09"
            fill={t.deterred ? '#86efac' : '#fb7185'} stroke="white" strokeWidth=".015" />)}
          {engine.obstacles.filter(o=>o.active).map(o=><circle key={o.id} cx={o.x} cy={o.z} r={o.radius} fill="#475569" />)}
          {field.current && <FieldToolOverlay field={field.current} />}
          <g transform={`translate(${engine.x} ${engine.z}) rotate(${-engine.headingRad*180/Math.PI})`}>
            <rect x="-.14" y="-.11" width=".28" height=".22" rx=".035" fill="#0f172a" stroke="white" strokeWidth=".012" />
            <path d="M .02 -.035 L .12 0 L .02 .035 Z" fill="#67e8f9" />
          </g>
        </svg>
        {field.current && <FieldToolMeter field={field.current} practice />}
        <p>Battery {engine.batteryPct.toFixed(0)}% · Position {engine.x.toFixed(2)}, {engine.z.toFixed(2)} · Keys {Object.entries(settings.keys).map(([k,v])=>k+' '+fieldKeyLabel(v)).join(' · ')}</p>
        <p role="status">{outcome?.progress}</p>
        <button type="button" disabled={!outcome?.passed} onClick={finishLesson}
          className="rounded bg-emerald-800 px-3 py-2 font-semibold text-white disabled:opacity-40">Complete lesson</button>
        <FieldTouchControls layout={settings.touchLayout} toolLabel={lesson.kind==='patrol' ? 'Respond' : 'Laser'} onInput={(id,bit)=>{
          if (bit===null) pointers.current.delete(id); else pointers.current.set(id,bit);
        }} />
      </div>}
    </div>
  </details>;
}
