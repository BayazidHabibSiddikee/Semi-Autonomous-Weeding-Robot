import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Activity, Calculator, Gauge, Layers } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

const RigidAssemblyLab = lazy(() => import('./RigidAssemblyLab').then(module => ({ default: module.RigidAssemblyLab })));
const HardwareTraceLab = lazy(() => import('./HardwareTraceLab').then(module => ({ default: module.HardwareTraceLab })));
const HuggingFaceModelSandbox = lazy(() => import('./HuggingFaceModelSandbox').then((module) => ({ default: module.HuggingFaceModelSandbox })));

export const ModelLabPanel: React.FC<{ onOpenStudio?: () => void }> = ({ onOpenStudio }) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);
  const [mode, setMode] = useState<'math' | 'ml' | 'trace' | 'rigid'>('math');
  const [pumpFlowLpm, setPumpFlowLpm] = useState(6.5);
  const [slopeSampleMax, setSlopeSampleMax] = useState(22);

  const env = useMemo(() => computeEffectiveEnvironment(snap.career.activeRegion, snap.career.activeSeason, snap.career.activeHazard), [snap.career.activeRegion, snap.career.activeSeason, snap.career.activeHazard]);
  const bot = useMemo(() => solveSnapGridEngineering(snap.activeDesign.blocks, env), [snap.activeDesign.blocks, env]);
  const torqueData = useMemo(() => Array.from({ length: Math.floor(slopeSampleMax / 2) + 1 }, (_, i) => {
    const slopeDeg = i * 2;
    const requiredNm = Number((bot.totalMassKg * 9.81 * (Math.sin((slopeDeg * Math.PI) / 180) + 0.09) * 0.16).toFixed(1));
    return { slopeDeg, requiredNm, availableNm: bot.availableTorqueNm };
  }), [bot.availableTorqueNm, bot.totalMassKg, slopeSampleMax]);
  const batteryData = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const tempC = -10 + i * 6;
    const coldPen = tempC < 12 ? Math.min(0.32, (12 - tempC) * 0.016) : 0;
    const heatPen = tempC > 38 ? Math.min(0.18, (tempC - 38) * 0.018) : 0;
    const effWh = Number((bot.batteryCapacityWh * Math.max(0.55, 1 - coldPen - heatPen)).toFixed(0));
    return { tempC, runtimeMin: bot.batteryCapacityWh > 0 ? Math.round((effWh / Math.max(4, bot.netPowerDrawW)) * 60) : 0 };
  }), [bot.batteryCapacityWh, bot.netPowerDrawW]);
  const irrigationData = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const moisturePct = 10 + i * 10;
    const deficitMm = Math.max(0, 52 - moisturePct) * 0.45 * env.irrigationDemandFactor;
    return { moisturePct, valveMinutesPerPlot: Number(((deficitMm * 12) / Math.max(1, pumpFlowLpm)).toFixed(1)) };
  }), [env.irrigationDemandFactor, pumpFlowLpm]);

  const charts = [
    { title: 'Drivetrain torque vs slope', description: `τ = m·g·(sin θ + Crr)·r · ${bot.totalMassKg} kg rover`, data: torqueData.map((row) => ({ x: row.slopeDeg, y: row.requiredNm })), x: 'x', y: 'y', yName: 'Required torque (Nm)', line: '#d97706', xUnit: '°', yUnit: 'Nm' },
    { title: 'Battery runtime vs temperature', description: `Estimated Li-ion derating · ${bot.batteryCapacityWh} Wh pack`, data: batteryData.map((row) => ({ x: row.tempC, y: row.runtimeMin })), x: 'x', y: 'y', yName: 'Runtime (min)', line: '#0284c7', xUnit: '°C', yUnit: 'min' },
    { title: 'Irrigation duration estimate', description: `${env.region.name} demand factor · ${pumpFlowLpm.toFixed(1)} L/min pump`, data: irrigationData.map((row) => ({ x: row.moisturePct, y: row.valveMinutesPerPlot })), x: 'x', y: 'y', yName: 'Minutes per plot', line: '#059669', xUnit: '%', yUnit: 'min' },
  ];

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#174D36]/15 bg-white p-5 shadow-sm">
      <div><h2 className="text-lg font-semibold tracking-tight text-[#17211D]">AgriFarma Engineering &amp; Model Lab</h2><p className="mt-1 text-xs text-[#526457]">Active rover: <strong>{snap.activeDesign.name}</strong> · {bot.totalMassKg} kg · {env.region.name} · {env.temperatureC}°C</p></div>
      <div className="flex gap-1 rounded-lg border border-[#174D36]/10 bg-[#F2F6F3] p-1 text-xs">
        <button type="button" onClick={() => setMode('math')} aria-pressed={mode === 'math'} className={`flex items-center gap-1.5 rounded-md px-3 py-2 font-medium ${mode === 'math' ? 'bg-white font-semibold text-[#174D36] shadow-sm' : 'text-slate-600'}`}><Calculator className="h-3.5 w-3.5" />Engineering estimates</button>
        <button type="button" onClick={() => setMode('ml')} aria-pressed={mode === 'ml'} className={`flex items-center gap-1.5 rounded-md px-3 py-2 font-medium ${mode === 'ml' ? 'bg-white font-semibold text-[#174D36] shadow-sm' : 'text-slate-600'}`}><Layers className="h-3.5 w-3.5" />Model sandbox</button>
        <button type="button" onClick={() => setMode('trace')} aria-pressed={mode === 'trace'} className={`rounded-md px-3 py-2 font-medium ${mode === 'rigid' ? <Suspense fallback={<p>Loading assembly lab…</p>}><RigidAssemblyLab blocks={snap.activeDesign.blocks} designName={snap.activeDesign.name} /></Suspense> : mode === 'trace' ? 'bg-white text-[#174D36] shadow-sm' : 'text-slate-600'}`}>Hardware traces</button>
        <button type="button" onClick={() => setMode('rigid')} aria-pressed={mode === 'rigid'} className={`rounded-md px-3 py-2 font-medium ${mode === 'rigid' ? 'bg-white text-[#174D36] shadow-sm' : 'text-slate-600'}`}>Rigid assembly</button>
      </div>
    </header>

    {mode === 'rigid' ? <Suspense fallback={<p>Loading assembly lab…</p>}><RigidAssemblyLab blocks={snap.activeDesign.blocks} designName={snap.activeDesign.name} /></Suspense> : mode === 'trace' ? <Suspense fallback={<p>Loading trace tools…</p>}><HardwareTraceLab /></Suspense> : mode === 'ml' ? <Suspense fallback={<div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Loading model tools…</div>}><HuggingFaceModelSandbox onOpenStudio={onOpenStudio} /></Suspense> : <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">These are simplified engineering estimates using the rover design and regional settings. They are not calibrated predictions or real-world validation.</div>
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#174D36]/12 bg-white p-4 text-xs md:grid-cols-3">
        <label className="space-y-1"><span className="flex justify-between font-semibold text-slate-800"><span>Maximum slope range</span><span className="font-mono text-emerald-800">{slopeSampleMax}°</span></span><input type="range" min={10} max={35} step={2} value={slopeSampleMax} onChange={(event) => setSlopeSampleMax(Number(event.target.value))} className="w-full accent-[#174D36]" /></label>
        <label className="space-y-1"><span className="flex justify-between font-semibold text-slate-800"><span>Irrigation pump flow</span><span className="font-mono text-sky-800">{pumpFlowLpm.toFixed(1)} L/min</span></span><input type="range" min={2.5} max={14} step={0.5} value={pumpFlowLpm} onChange={(event) => setPumpFlowLpm(Number(event.target.value))} className="w-full accent-sky-600" /></label>
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3"><span><span className="block text-[11px] text-slate-500">Regional multipliers</span><strong className="font-mono">Growth ×{env.cropGrowthFactor} · Weeds ×{env.weedGrowthFactor}</strong></span><Gauge className="h-5 w-5 text-emerald-700" /></div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">{charts.map((chart, index) => <article key={chart.title} className="space-y-2 rounded-xl border border-[#174D36]/12 bg-white p-4"><div className="text-xs font-semibold text-slate-900">{index + 1}. {chart.title}</div><p className="text-[11px] text-slate-500">{chart.description}</p><div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart.data}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey={chart.x} tick={{ fontSize: 10 }} unit={chart.xUnit} /><YAxis tick={{ fontSize: 10 }} unit={chart.yUnit} /><Tooltip /><Line type="monotone" dataKey={chart.y} name={chart.yName} stroke={chart.line} strokeWidth={2.2} dot={false} /></LineChart></ResponsiveContainer></div></article>)}</div>
    </div>}
    <p className="flex items-center gap-1.5 text-[10px] text-slate-500"><Activity className="h-3.5 w-3.5" />Model sandbox sends the selected image and access token to Hugging Face for inference; the app does not store either.</p>
  </div>;
};
