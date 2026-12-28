import { FieldToolMeter, FieldToolOverlay } from './FieldToolFeedback';
import { GRID_CELL_SIZE_M, SNAP_GRID_PART_CATALOG } from '../game/snapGridBuilderEngine';
import type { VerifiedRobotMode } from '../game/verifiedRobot';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { VerifiedField, VERIFIED_FIELD_MAX_TICKS, VERIFIED_FIELD_STEP_MS, VERIFIED_FIELD_VERSION, type VerifiedMissionKind } from '../game/verifiedField';
import { initializeSnapGridRoverDynamics, getMechaCoreRuntime } from '../game/snapGridRoverDynamics';
import { fieldRoverParameters, type VerifiedPlotId } from '../game/verifiedFieldPhysics';
import { VERIFIED_CROP_CATALOG } from '../game/farmCareerCatalog';
import type { CropFieldId } from '../game/types';
import { isCropReady } from '../game/cropCare';
import { CropPlanner } from './CropPlanner';
import { FarmPlotPicker } from './FarmPlotPicker';
import { fieldKeyBit, fieldKeyLabel, loadFieldInput, saveFieldInput, verifiedFieldGamepadMask } from '../game/verifiedFieldInput';
import { FieldControlSettings } from './FieldControlSettings';
import { FieldTouchControls } from './FieldTouchControls';
import { FieldControlPractice } from './FieldControlPractice';
import { careerEconomyStore } from '../services/careerEconomyService';
import type { VerifiedFieldSession } from '../services/careerEconomyApi';

const VerifiedFieldScene = lazy(() => import('./VerifiedFieldScene').then(module => ({ default: module.VerifiedFieldScene })));

export function VerifiedFieldLab() {
  const [snapshot, setSnapshot] = useState(() => careerEconomyStore.getSnapshot());
  const [session, setSession] = useState<VerifiedFieldSession | null>(null);
  const [message, setMessage] = useState('Start a verified tomato field session to earn cloud career credit.');
  const [plotId, setPlotId] = useState<VerifiedPlotId>('north');
  const [cropId, setCropId] = useState<CropFieldId>('tomato');
  const [designId, setDesignId] = useState('');
  const [mode, setMode] = useState<VerifiedRobotMode>('manual');
  const [busy, setBusy] = useState(false);
  const [view3d, setView3d] = useState(true);
  const [focusPaused, setFocusPaused] = useState(false);
  const [ending, setEnding] = useState(false);
  const [controls, setControls] = useState(loadFieldInput);
  const controlsRef = useRef(controls);
  controlsRef.current = controls;
  useEffect(() => { saveFieldInput(controls); }, [controls]);
  const [, redraw] = useState(0);
  const field = useRef<VerifiedField | null>(null);
  const running = useRef(false);
  const keys = useRef(new Set<string>());
  const pointers = useRef(new Map<number, number>());

  useEffect(() => careerEconomyStore.subscribe(() => setSnapshot(careerEconomyStore.getSnapshot())), []);
  useEffect(()=>{
    const planted=snapshot.career.cropBatches[plotId];
    if (planted) setCropId(planted.cropId as CropFieldId);
  },[plotId,snapshot.career.cropBatches]);
  useEffect(() => {
    let padId = '', padNeedsNeutral = true;
    const clear = () => { keys.current.clear(); pointers.current.clear(); padNeedsNeutral = true; };
    const down = (event: KeyboardEvent) => {
      const target = event.target;
      if (!running.current || !fieldKeyBit(event.code, controlsRef.current) || event.ctrlKey || event.altKey || event.metaKey ||
          (target instanceof HTMLElement && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName) ||
            (event.code === 'Space' && /BUTTON|A/.test(target.tagName))))) return;
      event.preventDefault();
      // A held key must be released before it can drive again after focus loss.
      if (!event.repeat || keys.current.has(event.code)) keys.current.add(event.code);
    };
    const up = (event: KeyboardEvent) => { keys.current.delete(event.code); };
    const blur = () => { clear(); setFocusPaused(true); };
    const focus = () => { if (!document.hidden) setFocusPaused(false); };
    const visibility = () => { if (document.hidden) blur(); else if (document.hasFocus()) focus(); };
    const focusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName))) clear();
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    window.addEventListener('blur', blur); window.addEventListener('focus', focus); document.addEventListener('visibilitychange', visibility); document.addEventListener('focusin', focusIn);
    let frame = 0, last = 0, accumulator = 0, lastPaint = 0;
    const animate = (now: number) => {
      const delta = last ? Math.min(100, now - last) : 0;
      last = now;
      const active = document.activeElement;
      const editing = active instanceof HTMLElement && (active.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(active.tagName));
      const modal = Boolean(document.querySelector('dialog[open], [aria-modal="true"]'));
      if (editing || modal || document.hidden || !document.hasFocus()) clear();
      if (running.current && field.current && !document.hidden && document.hasFocus() && !editing && !modal) {
        let padMask = 0;
        try {
          const pad = Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard') ?? null;
          const id = pad?.id ?? '';
          if (id !== padId) { padId = id; padNeedsNeutral = true; }
          const raw = verifiedFieldGamepadMask(pad, controlsRef.current);
          if (raw === 0) padNeedsNeutral = false;
          if (!padNeedsNeutral && document.hasFocus()) padMask = raw;
        } catch { padNeedsNeutral = true; }
        accumulator += delta;
        while (accumulator >= VERIFIED_FIELD_STEP_MS && field.current.ticks < VERIFIED_FIELD_MAX_TICKS) {
          let mask = padMask;
          for (const key of keys.current) mask |= fieldKeyBit(key, controlsRef.current);
          for (const bit of pointers.current.values()) mask |= bit;
          if ((mask & 3) === 3) mask &= ~3;
          if ((mask & 12) === 12) mask &= ~12;
          if (field.current.robot?.mode === 'program') mask &= 16;
          field.current.step(mask); accumulator -= VERIFIED_FIELD_STEP_MS;
        }
        if (field.current.ticks >= VERIFIED_FIELD_MAX_TICKS) { running.current = false; clear(); }
        if (now - lastPaint > 100) { lastPaint = now; redraw(n => n + 1); }
      } else accumulator = 0;
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      running.current = false; clear(); cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', visibility); document.removeEventListener('focusin', focusIn);
    };
  }, []);

  async function start(kind: VerifiedMissionKind) {
    setBusy(true);
    try {
      await initializeSnapGridRoverDynamics();
      if (designId) await careerEconomyStore.prepareVerifiedRobot(designId);
      const next = await careerEconomyStore.startVerifiedField(kind, kind === 'harvest' ? cropId : 'tomato', plotId, designId || undefined, designId ? mode : 'manual');
      if (next.version !== VERIFIED_FIELD_VERSION) throw new Error('Field version changed. Reload the app.');
      setEnding(false);
      field.current = new VerifiedField(next.seed, next.kind, getMechaCoreRuntime(), next.cropId, { plotId: next.plotId, countryId: next.countryId }, next.robot ?? null); setSession(next); running.current = true;
      setMessage(next.robot?.mode === 'assist' ? 'Drive normally. Hold ' + fieldKeyLabel(controlsRef.current.keys.tool) + ' or your controller tool button to enable the programmed tool.' : next.robot?.mode === 'program' ? 'Hold ' + fieldKeyLabel(controlsRef.current.keys.tool) + ', Run program or your controller tool button to enable the program. Release to stop.' : next.kind === 'harvest' ? 'Drive with your configured keys or controller. Hold the tool control for the laser. Protect the crops.' : 'Approach each wildlife marker and hold the tool control for one second to sound an alert.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not start the field.'); }
    finally { setBusy(false); }
  }

  async function endSession() {
    if (!session) return;
    running.current = false; keys.current.clear(); pointers.current.clear();
    setEnding(true); setBusy(true);
    try {
      const { cancelVerifiedField } = await import('../services/careerEconomyApi');
      await cancelVerifiedField(session.sessionId);
      field.current = null; setSession(null); setEnding(false);
      setMessage('Field session ended without credit. You can start a new session.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not end the session. Retry safely.');
    } finally { setBusy(false); }
  }

  async function finish() {
    if (!field.current || !session) return;
    running.current = false; keys.current.clear(); pointers.current.clear(); setBusy(true);
    try {
      const result = await careerEconomyStore.finishVerifiedField(session.sessionId, field.current.getTrace());
      setMessage(result.summary ?? 'Verified harvest credited. Sell the tomato crate in the market.');
      field.current = null; setSession(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Verification failed. Retry the same result.');
      running.current = true;
    } finally { setBusy(false); }
  }

  const current = field.current;
  const result = current?.getResult();
  const engine = current?.engine;
  const soil = fieldRoverParameters({ plotId: session?.plotId ?? plotId, countryId: session?.countryId ?? snapshot.career.countryId });
  const rollingForce = soil.massKg * 9.80665 * soil.rollingResistanceCoefficient;
  const tractionLimit = soil.massKg * 9.80665 * soil.tractionCoefficient;
  return <section className="mx-auto max-w-3xl space-y-4 rounded-xl border border-emerald-900/15 bg-white p-4 text-[#174D36] sm:p-6">
    <h1 className="text-xl font-semibold">Verified Field</h1>
    <p className="text-sm">Drive the field simulation used for cloud verification. Harvest the selected crop by clearing half the weeds while protecting 80% of crops, or practice wildlife alerts on patrol. Use touch controls, keyboard, or a standard controller with the left stick and tool button.</p>
    <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm">{message}</p>
    {!snapshot.cloudFieldReady && <p className="text-sm text-amber-800">Cloud career and App Check must be configured and your verified account connected. Local Farm World remains available.</p>}
    {engine && current && <>
      <div className="flex items-center justify-between gap-2"><p className="text-xs">{view3d ? 'Drag the scene to orbit. Scroll to zoom.' : 'Top-down field map'}</p>
        <button type="button" onClick={() => setView3d(value => !value)} className="rounded border border-emerald-800 px-3 py-1 text-xs font-semibold">{view3d ? 'Show map' : 'Show 3D'}</button></div>
      {view3d ? <Suspense fallback={<p role="status">Loading 3D field…</p>}><VerifiedFieldScene field={current} onUnavailable={() => setView3d(false)} /></Suspense> :
      <svg viewBox="-1.6 -1.2 3.2 2.4" className="w-full rounded-lg bg-[#9d7958]" role="img" aria-label="Top-down field map showing rover, crops, weeds and obstacles">
        {[-0.84, -0.28, 0.28, 0.84].map(z => <path key={z} d={`M -1.4 ${z} H 1.4`} stroke="#755338" strokeWidth=".16" />)}
        {engine.crops.map(c => <circle key={c.id} cx={c.x} cy={c.z} r=".036" fill={c.damaged ? '#ef4444' : '#86efac'} />)}
        {engine.weeds.filter(w => !w.eliminated).map(w => <circle key={w.id} cx={w.x} cy={w.z} r=".032" fill="#eab308" />)}
        {engine.obstacles.filter(o => o.active).map(o => <circle key={o.id} cx={o.x} cy={o.z} r={o.radius} fill={o.kind === 'mud' ? '#654321' : '#475569'} />)}
        {current?.patrolTargets.filter(t => !t.deterred).map((t, i) => <g key={i}><circle cx={t.x} cy={t.z} r=".075" fill="#c084fc" stroke="white" strokeWidth=".012" /><circle cx={t.x} cy={t.z} r=".4" fill="none" stroke="#e9d5ff" strokeWidth=".008" strokeDasharray=".04 .03" /></g>)}
        <FieldToolOverlay field={current} />
        <g transform={`translate(${engine.x} ${engine.z}) rotate(${-engine.headingRad * 180 / Math.PI})`}>
          {session?.robot ? (() => {
            const blocks = session.robot.blocks;
            const wheels = blocks.filter(b => ['field_wheel_std','mud_cleat_wheel','heavy_track_pod'].includes(b.partId));
            const cx = (Math.min(...wheels.map(b => b.gx)) + Math.max(...wheels.map(b => b.gx))) / 2;
            const cz = (Math.min(...wheels.map(b => b.gz)) + Math.max(...wheels.map(b => b.gz))) / 2;
            const cell = GRID_CELL_SIZE_M / 4;
            return blocks.slice().sort((a,b) => a.gy-b.gy).map(b => <rect key={b.id}
              x={(b.gz-cz-.46)*cell} y={(b.gx-cx-.46)*cell} width={cell*.92} height={cell*.92}
              fill={SNAP_GRID_PART_CATALOG[b.partId].colorHex} stroke="#fff" strokeWidth=".002" />);
          })() : <rect x="-.14" y="-.11" width=".28" height=".22" rx=".035" fill="#0f172a" stroke="white" strokeWidth=".012" />}
          <path d="M .02 -.035 L .12 0 L .02 .035 Z" fill="#67e8f9" />
        </g>
      </svg>}
      <p className="text-xs">Plot {session?.plotId.toUpperCase()} · {session?.countryId.replaceAll('_', ' ')} · {session?.cropId}</p>
      <p className="text-xs">Green crops · yellow weeds · red damaged crops · gray obstacles · purple wildlife alerts</p>
      {focusPaused && <p role="status" className="text-sm text-amber-800">Field paused while this window is unfocused. Release controls before resuming.</p>}
      <p className="text-xs">Keys · {Object.entries(controls.keys).map(([action,key]) => action + ' ' + fieldKeyLabel(key)).join(' · ')} · Arrows / Space also work</p>
      <p className="text-sm">Battery · {engine.batteryPct.toFixed(0)}%</p>
      <p className="font-mono text-sm">{session?.kind === 'patrol' ? `Alerts ${result?.deterredIntruders}/2` : `Weeds ${result?.clearedWeeds}/${engine.weeds.length} · Safe crops ${result?.safeCrops}/${engine.crops.length}`} · {((current?.ticks ?? 0) * VERIFIED_FIELD_STEP_MS / 1000).toFixed(1)} s</p>
      <FieldToolMeter field={current} map={!view3d} />
      <FieldTouchControls layout={controls.touchLayout} programOnly={session?.robot?.mode==='program'}
        toolLabel={session?.robot?.mode==='program' ? 'Run program' : session?.robot?.mode==='assist' ? 'Enable tool program' : session?.kind==='patrol' ? 'Alert' : 'Laser'}
        onInput={(id,bit)=>{if (bit===null) pointers.current.delete(id); else pointers.current.set(id,bit);}} />
    </>}
    {!session && <FieldControlSettings settings={controls} onChange={setControls} />}
    {!session && <FieldControlPractice settings={controls} />}
    {!session && <div className="space-y-2 rounded-lg border border-emerald-900/20 p-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Field robot
        <select value={designId} onChange={e => setDesignId(e.target.value)} className="rounded border border-emerald-800 bg-white px-3 py-2">
          <option value="">Starter field rover</option>
          {snapshot.designs.map(d => <option key={d.designId} value={d.designId}>{d.name}</option>)}
        </select>
      </label>
      {designId && <>
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Control mode
          <select value={mode} onChange={e => setMode(e.target.value as VerifiedRobotMode)} className="rounded border border-emerald-800 bg-white px-3 py-2">
            <option value="manual">Manual driving</option><option value="assist">Manual driving with programmed tool</option><option value="program">Run Studio program</option>
          </select>
        </label>
        <p className="text-xs">Save the design in Robot Studio first. Cloud verification checks owned parts, connections, stability and the mission tool. Program modes also check hardware and wiring. Load the Verified Field Harvest template for an autonomous route using simulated localization.</p>
      </>}
    </div>}
    {session?.robot && <p className="text-xs">Robot {session.robot.designId} · {session.robot.mode} · Revision {session.robot.revision.slice(0, 10)}</p>}
    {!session && <FarmPlotPicker stage={snapshot.career.farmStage} selected={plotId} onSelect={setPlotId} />}
    {!session && <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Harvest crop
      <select value={cropId} onChange={e => setCropId(e.target.value as CropFieldId)} className="rounded border border-emerald-800 bg-white px-3 py-2">
        {VERIFIED_CROP_CATALOG.map(crop => <option key={crop.id} value={crop.id} disabled={crop.minStage > snapshot.career.farmStage}>
          {crop.label}{crop.minStage > snapshot.career.farmStage ? ` · Stage ${crop.minStage}` : ''}
        </option>)}
      </select>
    </label>}
    {!session && snapshot.cloudFieldReady && <CropPlanner mode="cloud" plotId={plotId} cropId={cropId} />}
    {!session ? <div className="flex flex-wrap gap-2">{(['harvest', 'patrol'] as const).map(kind => <button key={kind} disabled={busy || !snapshot.cloudFieldReady || (kind==='harvest' && (!isCropReady(snapshot.career.cropBatches[plotId]) || snapshot.career.cropBatches[plotId]?.cropId!==cropId))} onClick={() => start(kind)} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Start {kind} session</button>)}</div>
      : <div className="flex flex-wrap gap-2"><button disabled={busy || !result?.eligible} onClick={finish} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Verify {session.kind}</button>
        <button disabled={busy} onClick={() => void endSession()} className="rounded-lg border border-emerald-800 px-4 py-2 font-semibold">{ending ? 'Retry ending session' : 'End without credit'}</button></div>}
  </section>;
}
