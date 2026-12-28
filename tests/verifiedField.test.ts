import { beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { loadMechaCore, type MechaCoreRuntime } from '../mechacore/wasm.mjs';
let physics: MechaCoreRuntime;
beforeAll(async () => { physics = await loadMechaCore(readFileSync('public/mechacore-v3.wasm')); });
const serverRuntime = createRequire(import.meta.url)('../functions/lib/verified-field.cjs');
import { createFieldRoverState, FIELD_ROVER_PARAMETERS, stepFieldRover, fieldRoverParameters, DEFAULT_FIELD_LOCATION, VERIFIED_FIELD_PLOTS } from '../src/game/verifiedFieldPhysics';
import { FARM_STAGE_SPECS, VERIFIED_CROP_CATALOG } from '../src/game/farmCareerCatalog';
import { FieldMissionEngine } from '../src/game/fieldMissionEngine';
import { VerifiedField, replayVerifiedField, validFieldInput, VERIFIED_FIELD_MAX_TICKS } from '../src/game/verifiedField';

function driveRows(field: VerifiedField) {
  const points = [{ x: 1.48, z: -0.84 }, { x: 1.48, z: 0.28 },
    { x: -1.48, z: 0.28 }, { x: -1.48, z: 0.84 }, { x: 1.48, z: 0.84 }];
  let waypoint = 0;
  for (let i = 0; i < VERIFIED_FIELD_MAX_TICKS && waypoint < points.length && !field.getResult().eligible; i++) {
    const e = field.engine;
    const p = points[waypoint];
    const dx = p.x - e.x, dz = p.z - e.z;
    if (Math.hypot(dx, dz) < 0.045) { waypoint++; continue; }
    const desired = Math.atan2(-dz, dx);
    const error = Math.atan2(Math.sin(desired - e.headingRad), Math.cos(desired - e.headingRad));
    const predicted = error - e.angularVelRadS * 0.1;
    const turn = Math.abs(predicted) > 0.045 ? (predicted > 0 ? 4 : 8) : 0;
    field.step(turn | (Math.abs(error) < 0.35 && e.linearVelMps < 0.3 ? 1 : 0) | 16);
  }
}

describe('verified field protocol', () => {
  it('uses three MechaCore steps for motion and battery and holds still at idle', () => {
    const field = new VerifiedField(42, 'harvest', physics);
    const initial = createFieldRoverState(field.engine.x, field.engine.z, field.engine.headingRad);
    field.step(0);
    expect(field.engine.x).toBe(initial.xM);
    expect(field.engine.z).toBe(initial.zM);
    const parameters = fieldRoverParameters(DEFAULT_FIELD_LOCATION);
    const idle = stepFieldRover(physics, initial, 0, false, parameters);
    const expected = stepFieldRover(physics, idle, 1, true, parameters);
    field.step(1 | 16);
    expect(field.engine.x).toBeCloseTo(expected.xM, 12);
    expect(field.engine.z).toBeCloseTo(expected.zM, 12);
    expect(field.engine.batteryPct).toBeCloseTo(expected.batteryWh / FIELD_ROVER_PARAMETERS.batteryCapacityWh * 100, 12);
    expect(expected.tick).toBe(6);
    expect(expected.batteryWh).toBeLessThan(idle.batteryWh);
    expect(() => stepFieldRover({ ...physics, version: 0 }, initial, 1, false)).toThrow(/Unsupported/);
  });

  it('resolves a swept obstacle contact for externally simulated motion', () => {
    const engine = new FieldMissionEngine(42);
    engine.controlMode = 'manual';
    const obstacle = engine.obstacles.find(o => o.kind === 'crate')!;
    engine.x = obstacle.x - 0.4;
    engine.z = obstacle.z;
    const before = engine.x;
    const events = engine.step(0.05, new Set(), 'laser',
      { forward: true, backward: false, left: false, right: false, fire: false },
      { x: obstacle.x + 0.4, z: obstacle.z, headingRad: 0, linearVelMps: 0.58, angularVelRadS: 0 });
    expect(events.obstacleTriggered).toBe(true);
    expect(engine.x).toBe(before);
    expect(engine.linearVelMps).toBe(0);
  });

  it.each(VERIFIED_CROP_CATALOG)('replays the selected $id crop with the same seed', ({ id }) => {
    const field = new VerifiedField(42, 'harvest', physics, id);
    expect(field.engine.fieldType).toBe(id);
    field.step(1 | 16);
    field.step(5);
    expect(replayVerifiedField(42, field.getTrace(), 'harvest', physics, id)).toEqual(field.getReplayResult());
    expect(serverRuntime.replayVerifiedField(42, field.getTrace(), 'harvest', physics, id)).toEqual(field.getReplayResult());
  });

  it('opens the same plots as the farm stages and applies location resistance', () => {
    for (const stage of FARM_STAGE_SPECS) {
      const unlocked = VERIFIED_FIELD_PLOTS.filter(p => p.minStage <= stage.stage).map(p => p.id).sort();
      expect(unlocked).toEqual([...stage.unlockedFieldIds].sort());
      expect(unlocked.length).toBe(stage.maxPlots);
    }
    const baseline = fieldRoverParameters(DEFAULT_FIELD_LOCATION);
    const location = { plotId: 'far_east', countryId: 'nepal' } as const;
    const soil = fieldRoverParameters(location);
    expect(soil.tractionCoefficient).toBeLessThan(baseline.tractionCoefficient);
    expect(soil.rollingResistanceCoefficient).toBeGreaterThan(baseline.rollingResistanceCoefficient);
    const field = new VerifiedField(42, 'harvest', physics, 'chili', location);
    for (let i = 0; i < 50; i++) field.step(1 | 16);
    expect(replayVerifiedField(42, field.getTrace(), 'harvest', physics, 'chili', location)).toEqual(field.getReplayResult());
    expect(serverRuntime.replayVerifiedField(42, field.getTrace(), 'harvest', physics, 'chili', location)).toEqual(field.getReplayResult());
    expect(replayVerifiedField(42, field.getTrace(), 'harvest', physics, 'chili', DEFAULT_FIELD_LOCATION).stateHash).not.toBe(field.getReplayResult().stateHash);
  });

  it('rejects invalid crop identifiers and patrol crop overrides', () => {
    expect(() => new VerifiedField(42, 'patrol', physics, 'chili')).toThrow(/crop/);
    expect(() => new VerifiedField(42, 'harvest', physics, 'invalid' as never)).toThrow(/crop/);
  });

  it('rejects invalid, contradictory and oversized traces before replay', () => {
    for (const mask of [-1, 3, 12, 32, 1.5, NaN]) expect(validFieldInput(mask)).toBe(false);
    for (const trace of [[], [[1, 0]], [[1, 1.5]], [[3, 1]], [[1, VERIFIED_FIELD_MAX_TICKS + 1]], [[1, 2, 3]]]) {
      expect(() => replayVerifiedField(42, trace, 'harvest', physics)).toThrow();
    }
  });

  it.each([42, 43, 44, 99, 123456789])('replays a playable harvest for seed %i without trusting client results', (seed) => {
    const field = new VerifiedField(seed, 'harvest', physics);
    driveRows(field);
    expect(field.getResult().eligible, JSON.stringify(field.getResult())).toBe(true);
    expect(replayVerifiedField(seed, field.getTrace(), 'harvest', physics)).toEqual(field.getReplayResult());
    expect(serverRuntime.replayVerifiedField(seed, field.getTrace(), 'harvest', physics)).toEqual(field.getReplayResult());
    expect(replayVerifiedField(seed, [[0, field.ticks]], 'harvest', physics).eligible).toBe(false);
  });

  it('completes patrol through driving and sustained nearby alerts', () => {
    const field = new VerifiedField(42, 'patrol', physics);
    field.step(16);
    expect(field.getResult().deterredIntruders).toBe(0);
    const targets = field.patrolTargets;
    const route = [
      { x: targets[0].x, z: targets[0].z, alert: true },
      { x: -1.42, z: -1.05, alert: false },
      { x: 1.42, z: -1.05, alert: false },
      { x: 1.42, z: 1.05, alert: false },
      { x: targets[1].x, z: targets[1].z, alert: true },
    ];
    let point = 0;
    for (let tick = 0; tick < VERIFIED_FIELD_MAX_TICKS - 1 && point < route.length; tick++) {
      const p = route[point], e = field.engine;
      const dx = p.x - e.x, dz = p.z - e.z;
      const distance = Math.hypot(dx, dz);
      if (p.alert && distance < 0.25) {
        for (let i = 0; i < 20; i++) field.step(16);
        point++; continue;
      }
      if (!p.alert && distance < 0.045) { point++; continue; }
      const desired = Math.atan2(-dz, dx);
      const error = Math.atan2(Math.sin(desired - e.headingRad), Math.cos(desired - e.headingRad));
      const turn = Math.abs(error) > 0.07 ? (error > 0 ? 4 : 8) : 0;
      field.step(turn || 1);
    }
    expect(field.getResult().eligible, JSON.stringify(field.getResult())).toBe(true);
    expect(replayVerifiedField(42, field.getTrace(), 'patrol', physics)).toEqual(field.getReplayResult());
    expect(serverRuntime.replayVerifiedField(42, field.getTrace(), 'patrol', physics)).toEqual(field.getReplayResult());
  });
});
