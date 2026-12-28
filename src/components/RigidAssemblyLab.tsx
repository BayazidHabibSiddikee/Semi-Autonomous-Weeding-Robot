import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildRigidExperiment, type RigidExperiment, type RigidReport } from '../game/rigidLab';
import { SNAP_GRID_PART_CATALOG, type SnapGridBlock } from '../game/snapGridBuilderEngine';

type V = [number,number,number];
type Q = [number,number,number,number];
function rotate([x,y,z]: V, [a,b,c,w]: Q): V {
  const tx = 2*(b*z-c*y), ty = 2*(c*x-a*z), tz = 2*(a*y-b*x);
  return [x+w*tx+b*tz-c*ty,y+w*ty+c*tx-a*tz,z+w*tz+a*ty-b*tx];
}
function project([x,y,z]: V): [number,number] { return [(x-z)*0.866, (x+z)*0.35-y*0.9]; }
const faces = [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
function scene(report: RigidReport, experiment: RigidExperiment, frame: number) {
  const sizes = new Map(experiment.parts.map(p => [p.id,p.sizeM]));
  const polygons: { points: [number,number][]; depth: number; face: number; id: string }[] = [];
  for (const pose of report.frames[frame].parts) {
    const size = sizes.get(pose.id);
    if (!size) continue;
    const corners: V[] = Array.from({length:8},(_,i) => {
      const local = rotate([(i&1 ? 1:-1)*size[0]/2,(i&2 ? 1:-1)*size[1]/2,(i&4 ? 1:-1)*size[2]/2],pose.rotation);
      return local.map((n,j) => n+pose.position[j]) as V;
    });
    faces.forEach((face, index) => polygons.push({ id:pose.id, face:index,
      points:face.map(i => project(corners[i])),
      depth:face.reduce((sum,i) => sum+corners[i][0]+corners[i][2]+corners[i][1]*0.7,0)/4 }));
  }
  return polygons.sort((a,b) => a.depth-b.depth);
}
function bounds(report: RigidReport): string {
  const points = report.frames.flatMap(f => f.parts.map(p => project(p.position)));
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = Math.min(...xs)-0.7, y = Math.min(...ys)-0.7;
  return `${x} ${y} ${Math.max(...xs)-x+0.7} ${Math.max(...ys)-y+0.7}`;
}

export function RigidAssemblyLab({ blocks, designName }: { blocks: SnapGridBlock[]; designName: string }) {
  const [slopeDeg,setSlope] = useState(0);
  const [friction,setFriction] = useState(0.7);
  const [impulseNs,setImpulse] = useState(0);
  const [motorRadS,setMotor] = useState(0);
  const [result,setResult] = useState<{ report: RigidReport; experiment: RigidExperiment } | null>(null);
  const [frame,setFrame] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const designKey = JSON.stringify(blocks);
  const colors = useMemo(() => new Map(blocks.map(b => [b.id,SNAP_GRID_PART_CATALOG[b.partId].colorHex])),[blocks]);
  const stop = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  useEffect(() => {
    stop(); setResult(null); setPlaying(false); setBusy(false); setError(null); setFrame(0);
    return stop;
  },[designKey]);
  useEffect(() => {
    if (!playing || !result) return;
    const timer = setInterval(() => setFrame(previous => {
      if (previous >= result.report.frames.length-1) { setPlaying(false); return previous; }
      return previous+1;
    }),100);
    return () => clearInterval(timer);
  },[playing,result]);
  const change = (setter: (value: number) => void, value: number) => {
    setter(value); setResult(null); setPlaying(false); setFrame(0); setError(null);
  };
  const run = () => {
    if (busy) return;
    stop(); setBusy(true); setError(null); setResult(null); setPlaying(false); setFrame(0);
    const experiment = buildRigidExperiment(blocks,{ slopeDeg, friction, impulseNs, motorRadS });
    try {
      const worker = new Worker(new URL('../game/rigidLab.worker.ts',import.meta.url),{ type:'module' });
      workerRef.current = worker;
      const fail = (message: string) => { stop(); setBusy(false); setError(message); };
      timerRef.current = setTimeout(() => fail('Simulation timed out. Try a smaller assembly.'),60000);
      worker.onerror = () => fail('The simulation worker could not start.');
      worker.onmessage = (event: MessageEvent<{ report?: RigidReport & { error?: string }; error?: string }>) => {
        const { report, error:workerError } = event.data;
        if (workerError || report?.error || !report?.frames?.length) {
          fail(workerError ?? report?.error ?? 'Invalid simulation result.'); return;
        }
        stop(); setResult({ report, experiment }); setBusy(false);
      };
      worker.postMessage(experiment);
    } catch { stop(); setBusy(false); setError('The simulation worker could not start.'); }
  };
  const polygons = useMemo(() => result ? scene(result.report,result.experiment,frame) : [],[result,frame]);
  const viewBox = useMemo(() => result ? bounds(result.report) : '',[result]);
  const download = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify({ schema:'agrifarma.rigid-lab.v1', designName, ...result,
      limitations:'Approximate catalog boxes and inferred joints. Uncalibrated educational simulation.' },null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href=url; link.download='agrifarma-rigid-lab.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return <section className="space-y-4 rounded-xl border border-[#174D36]/15 bg-white p-5" aria-label="Rigid assembly lab">
    <div><h3 className="text-lg font-semibold text-[#174D36]">Rigid assembly lab</h3>
      <p className="text-sm text-slate-600">Run the active design through a three-second rigid-body experiment with gravity, contacts and inferred joints.</p></div>
    <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950">Educational approximation. Parts use catalog-sized boxes and inferred connections. Hinge presets and tire shape are simplified. This is not a hardware safety certification or a calibrated soil model.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {([
        ['Slope',slopeDeg,setSlope,0,30,1,'°'],['Friction',friction,setFriction,0,2,0.05,''],
        ['Forward impulse at 1 s',impulseNs,setImpulse,0,20,0.5,' N·s'],
        ['Axle motor speed',motorRadS,setMotor,0,10,0.5,' rad/s'],
      ] as const).map(([label,value,setter,min,max,step,unit]) => <label key={label} className="space-y-1 text-sm">
        <span className="flex justify-between"><span>{label}</span><strong>{value}{unit}</strong></span>
        <input aria-label={label} type="range" min={min} max={max} step={step} value={value} disabled={busy}
          onChange={e => change(setter,Number(e.target.value))} className="w-full accent-emerald-800" />
      </label>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy || !blocks.length} onClick={run} className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Simulating…' : 'Run rigid-body experiment'}</button>
      {busy && <button type="button" onClick={() => { stop(); setBusy(false); }} className="rounded border px-3 py-2 text-sm">Cancel</button>}
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {result && <div className="space-y-3" aria-label="Simulation results">
      <p className="text-sm font-medium">{result.report.engine} · {result.report.totalMassKg.toFixed(2)} kg · {result.report.jointCount} joints · 60 Hz</p>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>Horizontal center-of-mass displacement <strong>{result.report.horizontalComDisplacementM.toFixed(3)} m</strong></p>
        <p>Maximum joint anchor error <strong>{(result.report.maxAnchorErrorM * 1000).toFixed(2)} mm</strong></p>
      </div>
      <svg viewBox={viewBox} className="h-72 w-full rounded-lg bg-slate-100" role="img" aria-label="Isometric assembly pose">
        {polygons.map(p => <polygon key={p.id+'-'+p.face} points={p.points.map(v => v.join(',')).join(' ')}
          fill={colors.get(p.id) ?? '#64748b'} fillOpacity={[0.78,0.78,0.65,1,0.72,0.9][p.face]}
          stroke="#24352c" strokeWidth="0.009" />)}
      </svg>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" onClick={() => { if (frame >= result.report.frames.length-1) setFrame(0); setPlaying(!playing); }}
          className="rounded border px-3 py-2">{playing ? 'Pause' : 'Play'}</button>
        <input type="range" aria-label="Simulation time" min={0} max={result.report.frames.length-1} value={frame}
          onChange={e => { setPlaying(false); setFrame(Number(e.target.value)); }} className="flex-1 accent-emerald-800" />
        <span>{result.report.frames[frame].timeS.toFixed(1)} s</span>
        <button type="button" onClick={download} className="rounded border px-3 py-2">Export experiment</button>
      </div>
    </div>}
  </section>;
}
