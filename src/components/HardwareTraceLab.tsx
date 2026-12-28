import React, { useState } from 'react';
import type { MechaCoreParameters } from '../../mechacore/wasm.mjs';
import { FIELD_ROVER_PARAMETERS } from '../game/verifiedFieldPhysics';
import { initializeSnapGridRoverDynamics, getMechaCoreRuntime } from '../game/snapGridRoverDynamics';
import { compareHardwareTrace, parseHardwareTrace, TRACE_HEADER, type TraceMetrics } from '../game/hardwareTraceValidation';

const labels: Record<keyof MechaCoreParameters, string> = {
  massKg:'Mass (kg)', wheelRadiusM:'Wheel radius (m)', wheelTrackM:'Wheel track (m)',
  wheelbaseM:'Wheelbase (m)', peakWheelTorqueNm:'Peak wheel torque (Nm)',
  maxWheelRadPerSecond:'Maximum wheel speed (rad/s)', tractionCoefficient:'Traction coefficient',
  slopeDegrees:'Slope (degrees)', rollingResistanceCoefficient:'Rolling resistance coefficient',
  batteryCapacityWh:'Battery capacity (Wh)', motorEfficiency:'Motor efficiency', toolPowerW:'Tool power (W)',
};
const metricLabels: Record<keyof TraceMetrics, string> = {
  positionM:'Position (m)', headingRad:'Heading (rad)', velocityMps:'Velocity (m/s)',
  yawRateRadS:'Yaw rate (rad/s)', batteryWh:'Battery (Wh)',
};
type Report = { source: 'synthetic' | 'user-supplied'; runtimeVersion: number; parameters: MechaCoreParameters; sampleCount: number; metrics: TraceMetrics; traceCsv: string };

export function HardwareTraceLab() {
  const [parameters, setParameters] = useState<MechaCoreParameters>({ ...FIELD_ROVER_PARAMETERS });
  const [csv, setCsv] = useState(TRACE_HEADER + '\n');
  const [source, setSource] = useState<'synthetic' | 'user-supplied'>('user-supplied');
  const [report, setReport] = useState<Report | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  function invalidate() { setReport(null); setMessage(''); }
  async function compare() {
    setBusy(true); invalidate();
    try {
      const samples = parseHardwareTrace(csv);
      await initializeSnapGridRoverDynamics();
      const runtime = getMechaCoreRuntime();
      const metrics = compareHardwareTrace(runtime, samples, parameters);
      setReport({ source, runtimeVersion:runtime.version, parameters:{ ...parameters }, sampleCount:samples.length, metrics, traceCsv:csv });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Comparison failed.'); }
    finally { setBusy(false); }
  }
  async function example() {
    setBusy(true); invalidate();
    try {
      await initializeSnapGridRoverDynamics();
      const runtime = getMechaCoreRuntime(), p = { ...FIELD_ROVER_PARAMETERS };
      let state = { tick:0, xM:0, zM:0, headingRad:0, linearVelocityMps:0, yawRateRadPerSecond:0, batteryWh:p.batteryCapacityWh };
      const rows: string[] = [TRACE_HEADER];
      for (let tick = 0; tick <= 120; tick++) {
        const throttle = tick < 60 ? 0.5 : 0.25, steering = tick < 60 ? 0 : 0.15;
        if (tick % 6 === 0) rows.push([tick / 60,state.xM,state.zM,state.headingRad,state.linearVelocityMps,
          state.yawRateRadPerSecond,state.batteryWh,throttle,steering,0].join(','));
        if (tick < 120) state = runtime.step(state, { throttle:Math.round(throttle*32767), steering:Math.round(steering*32767), toolActive:false }, p).state;
      }
      setSource('synthetic'); setParameters(p); setCsv(rows.join('\n')); setMessage('Synthetic example loaded. It cannot validate a physical rover.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Example could not be loaded.'); }
    finally { setBusy(false); }
  }
  function download() {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)], { type:'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'agrifarma-trace-comparison.json';
    link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="space-y-4 rounded-xl border border-[#174D36]/15 bg-white p-5 text-sm text-[#17211D]">
    <header><h3 className="text-lg font-semibold">Hardware trace comparison</h3>
      <p className="mt-1 text-slate-600">Compare a measured rover run with the same controls in MechaCore. Files stay in this browser.</p></header>
    <p className="rounded-lg bg-amber-50 p-3 text-amber-950">Catalog parameters are estimates. Use measured hardware values and independent test runs. Error metrics alone do not certify a robot.</p>
    <fieldset disabled={busy} className="space-y-2"><legend className="font-semibold">Hardware and surface parameters</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{(Object.keys(labels) as Array<keyof MechaCoreParameters>).map(key =>
        <label key={key} className="flex flex-col gap-1 text-xs">{labels[key]}
          <input type="number" step="any" value={Number.isFinite(parameters[key]) ? parameters[key] : ''}
            onChange={event => { invalidate(); setParameters(p => ({ ...p, [key]:event.target.value === '' ? NaN : Number(event.target.value) })); }}
            className="rounded border border-slate-300 px-2 py-1.5" /></label>)}</div>
    </fieldset>
    <fieldset disabled={busy} className="space-y-2"><legend className="font-semibold">Measured trace CSV</legend>
      <p className="text-xs text-slate-600">Use SI units, time starting at zero and samples on 1/60-second boundaries. Each row's controls apply until the next row. Heading zero points along +X. Use 0 or 1 for the tool.</p>
      <code className="block overflow-x-auto rounded bg-slate-100 p-2 text-xs">{TRACE_HEADER}</code>
      <label className="block text-xs">Load CSV file
        <input type="file" accept=".csv,text/csv" className="mt-1 block" onChange={async event => {
          const file = event.target.files?.[0]; if (!file) return;
          invalidate();
          if (file.size > 1_000_000) { setMessage('Trace exceeds the 1 MB limit.'); return; }
          try { setCsv(await file.text()); setSource('user-supplied'); } catch { setMessage('Could not read the file.'); }
        }} /></label>
      <label className="block text-xs">Or paste CSV
        <textarea value={csv} onChange={event => { invalidate(); setCsv(event.target.value); }}
          rows={6} className="mt-1 w-full rounded border border-slate-300 p-2 font-mono text-xs" /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void compare()} className="rounded bg-[#174D36] px-3 py-2 font-semibold text-white">Compare trace</button>
        <button type="button" onClick={() => void example()} className="rounded border px-3 py-2">Load synthetic example</button>
      </div>
    </fieldset>
    {message && <p role="status" className="text-amber-900">{message}</p>}
    {report && <div className="space-y-2" aria-live="polite">
      <h4 className="font-semibold">Comparison results · {report.sampleCount} samples · {report.source}</h4>
      <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th>Measurement</th><th>RMSE</th><th>Maximum absolute error</th></tr></thead>
        <tbody>{(Object.keys(metricLabels) as Array<keyof TraceMetrics>).map(key => <tr key={key} className="border-t">
          <td className="py-2">{metricLabels[key]}</td><td>{report.metrics[key].rmse.toPrecision(4)}</td><td>{report.metrics[key].maxAbsolute.toPrecision(4)}</td>
        </tr>)}</tbody></table></div>
      <button type="button" onClick={download} className="rounded border px-3 py-2">Download comparison report</button>
    </div>}
  </section>;
}
