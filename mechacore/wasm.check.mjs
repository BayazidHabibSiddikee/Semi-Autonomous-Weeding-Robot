import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadMechaCore } from './wasm.mjs';

const wasmPath = new URL('./target/wasm32-unknown-unknown/release/mechacore.wasm', import.meta.url);
const parameters = {
  massKg: 18,
  wheelRadiusM: 0.09,
  wheelTrackM: 0.42,
  wheelbaseM: 0.5,
  peakWheelTorqueNm: 3,
  maxWheelRadPerSecond: 14,
  tractionCoefficient: 0.55,
  slopeDegrees: 0,
  rollingResistanceCoefficient: 0.04,
  batteryCapacityWh: 120,
  motorEfficiency: 0.78,
  toolPowerW: 18,
};
const initial = {
  tick: 0,
  xM: 0,
  zM: 0,
  headingRad: 0,
  linearVelocityMps: 0,
  yawRateRadPerSecond: 0,
  batteryWh: 120,
};

const bytes = await readFile(wasmPath);
const runtime = await loadMechaCore(bytes);

test('WASM runtime replays a drive trace deterministically', () => {
  assert.equal(runtime.version, 3);
  assert.equal(runtime.maxReplaySteps, 18_000);
  assert.ok(Math.abs(runtime.fixedStepSeconds - 1 / 60) < 1e-12);
  const inputs = Array.from({ length: 600 }, (_, tick) => ({
    throttle: 20_000,
    steering: tick < 300 ? 0 : 4_000,
    toolActive: tick % 2 === 0,
  }));
  const a = runtime.replay(initial, inputs, parameters);
  const b = runtime.replay(initial, inputs, parameters);
  assert.deepEqual(a, b);
  assert.equal(runtime.stateHash(a), runtime.stateHash(b));
  assert.equal(a.tick, 600);
  assert.equal(runtime.stateHash(a), 0x7abdd2e0de1d0ed4n);
  assert.ok(a.batteryWh < initial.batteryWh);
});

test('WASM runtime rejects invalid controls and physical parameters', () => {
  assert.throws(
    () => runtime.step(initial, { throttle: 32_768, steering: 0, toolActive: false }, parameters),
    /signed 16-bit/
  );
  assert.throws(
    () => runtime.step(initial, { throttle: 0, steering: 0, toolActive: false }, { ...parameters, massKg: 0 }),
    /Invalid MechaCore rover parameters/
  );
});

test('WASM runtime enforces its replay limit before simulation', () => {
  assert.throws(
    () => runtime.replay(initial, Array.from({ length: 18_001 }, () => ({ throttle: 0, steering: 0, toolActive: false })), parameters),
    /maximum tick count/
  );
});
