import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadMechaCore, type MechaCoreRuntime } from '../mechacore/wasm.mjs';
import { FIELD_ROVER_PARAMETERS } from '../src/game/verifiedFieldPhysics';
import { compareHardwareTrace, parseHardwareTrace, TRACE_HEADER } from '../src/game/hardwareTraceValidation';

let runtime: MechaCoreRuntime;
beforeAll(async () => { runtime = await loadMechaCore(readFileSync('public/mechacore-v3.wasm')); });

function syntheticTrace() {
  let state = { tick:0, xM:0, zM:0, headingRad:0, linearVelocityMps:0, yawRateRadPerSecond:0, batteryWh:120 };
  const rows = [TRACE_HEADER];
  for (let tick = 0; tick <= 12; tick++) {
    if (tick % 3 === 0) rows.push([tick / 60,state.xM,state.zM,state.headingRad,state.linearVelocityMps,
      state.yawRateRadPerSecond,state.batteryWh,0.5,0.1,0].join(','));
    if (tick < 12) state = runtime.step(state, { throttle:Math.round(0.5*32767), steering:Math.round(0.1*32767), toolActive:false }, FIELD_ROVER_PARAMETERS).state;
  }
  return rows.join('\n');
}

describe('hardware trace comparison', () => {
  it('compares the real WASM runtime against a generated trace and detects deviations', () => {
    const samples = parseHardwareTrace(syntheticTrace());
    const exact = compareHardwareTrace(runtime, samples, FIELD_ROVER_PARAMETERS);
    expect(exact.positionM.rmse).toBeLessThan(1e-12);
    expect(exact.velocityMps.rmse).toBeLessThan(1e-12);
    const changed = samples.map((s, i) => i ? { ...s, x:s.x + 1, heading:s.heading + 2 * Math.PI } : s);
    const errors = compareHardwareTrace(runtime, changed, FIELD_ROVER_PARAMETERS);
    expect(errors.positionM.rmse).toBeCloseTo(1);
    expect(errors.headingRad.maxAbsolute).toBeLessThan(1e-12);
  });
  it('rejects invalid timing, controls, missing values and excessive battery', () => {
    const row = '0,0,0,0,0,0,120,0,0,0';
    for (const bad of ['0,0,0,0,0,0,120,0,0,0', '0.01,0,0,0,0,0,120,0,0,0',
      '0.05,0,0,0,0,0,120,2,0,0', '0.05,0,0,0,0,0,120,0,0,2', '0.05,0,0,0,0,0,,0,0,0']) {
      expect(() => parseHardwareTrace([TRACE_HEADER,row,bad].join('\n'))).toThrow();
    }
    const samples = parseHardwareTrace(syntheticTrace());
    expect(() => compareHardwareTrace(runtime, samples, { ...FIELD_ROVER_PARAMETERS, batteryCapacityWh:100 })).toThrow();
    expect(() => compareHardwareTrace(runtime, samples, { ...FIELD_ROVER_PARAMETERS, massKg:-1 })).toThrow();
  });
});
