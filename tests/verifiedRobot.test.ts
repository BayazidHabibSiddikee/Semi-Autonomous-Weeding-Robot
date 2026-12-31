import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadMechaCore, type MechaCoreRuntime } from '../mechacore/wasm.mjs';
import { createStarterSnapGridBlocks, solveSnapGridEngineering } from '../src/game/snapGridBuilderEngine';
import { createLidarSafePatrolGraph, createStarterWeederGraph, createSurveillanceGuardGraph, createVerifiedHarvestGraph, evaluateBotLogicGraph } from '../src/game/botLogicGraphEngine';
import { validateVerifiedRobot, type VerifiedRobotMode } from '../src/game/verifiedRobot';
import { VERIFIED_CROP_CATALOG } from '../src/game/farmCareerCatalog';
import { VerifiedField, replayVerifiedField } from '../src/game/verifiedField';

const server = createRequire(import.meta.url)('../functions/lib/verified-field.cjs');
const blocks = () => createStarterSnapGridBlocks();
const graph = () => createStarterWeederGraph();
const owned = () => [...new Set(blocks().map(b => b.partId))];
const robot = (mode: VerifiedRobotMode) => ({
  ...validateVerifiedRobot('design_1', mode, blocks(), graph(), owned(), 'harvest'), revision: 'test_revision',
});
let physics: MechaCoreRuntime;
beforeAll(async () => { physics = await loadMechaCore(readFileSync('public/mechacore-v3.wasm')); });

describe('verified Studio robots', () => {
  it('reports track and articulated tool counts and exposes lidar avoidance state', () => {
    const report = solveSnapGridEngineering([
      ...blocks(),
      { id:'track_test', partId:'heavy_track_pod', gx:4, gy:1, gz:0, rotY90:0 },
      { id:'arm_test', partId:'tool_arm_hinge', gx:4, gy:2, gz:0, rotY90:0 },
    ]);
    expect(report.trackCount).toBe(1);
    expect(report.trackedBaseCount).toBe(1);
    expect(report.armDofCount).toBe(1);
    const frame = {
      timeSec:1, batteryPct:90, speedMps:0.4, weedDetected:false, weedOffsetX:0,
      weedConfidencePct:90, frontObstacleDistM:0.8, clearSteer:0.7,
      intruderAlert:false, intruderBearing:0, soilMoisturePct:45, cropReady:false,
    };
    expect(evaluateBotLogicGraph(createLidarSafePatrolGraph(),['lidar','opencv','axles'],frame).avoidanceActive).toBe(true);
    expect(evaluateBotLogicGraph(createLidarSafePatrolGraph(),['lidar','opencv','axles'],{...frame,frontObstacleDistM:3}).avoidanceActive).toBe(false);
  });

  it('recalculates a connected, owned design and validates typed programs', () => {
    const r = robot('program');
    expect(solveSnapGridEngineering(r.blocks).isStable).toBe(true);
    expect(r.graph.wires.length).toBeGreaterThan(0);
    expect(() => validateVerifiedRobot('design_1','manual',blocks(),graph(),[], 'harvest')).toThrow(/unowned/);
    const overlap = blocks(); overlap[1] = { ...overlap[1], gx:0, gy:1, gz:0 };
    expect(() => validateVerifiedRobot('design_1','manual',overlap,graph(),owned(),'harvest')).toThrow(/overlap/);
    const floating = blocks(); floating[1].gx = 5;
    expect(() => validateVerifiedRobot('design_1','manual',floating,graph(),owned(),'harvest')).toThrow(/Connect/);
    expect(() => validateVerifiedRobot('design_1','manual',blocks(),graph(),owned(),'patrol')).toThrow(/deterrent/);
    const invalid = graph(); invalid.wires[0].fromPortId = 'weedOffsetX';
    expect(() => validateVerifiedRobot('design_1','program',blocks(),invalid,owned(),'harvest')).toThrow(/Incompatible/);
    const badId = graph(); badId.nodes[0].id = '__proto__';
    expect(() => validateVerifiedRobot('design_1','manual',blocks(),badId,owned(),'harvest')).toThrow(/node/);
    expect(() => validateVerifiedRobot('design_1','program',blocks(),createSurveillanceGuardGraph(),owned(),'harvest')).toThrow();
  });

  it('replays the actual program deterministically and rejects manual inputs in autonomous mode', () => {
    const r = robot('program');
    const f = new VerifiedField(42,'harvest',physics,'tomato',undefined,r);
    expect(() => f.step(1)).toThrow(/only enable/);
    const start = f.engine.x;
    for (let i=0; i<150; i++) f.step(16);
    expect(f.engine.x).toBeGreaterThan(start);
    expect(replayVerifiedField(42,f.getTrace(),'harvest',physics,'tomato',undefined,r)).toEqual(f.getReplayResult());
    expect(server.replayVerifiedField(42,f.getTrace(),'harvest',physics,'tomato',undefined,r)).toEqual(f.getReplayResult());
  });

  it.each([42,43,44,99,123456789])('runs the verified field route template to a harvest for seed %i', (seed) => {
    const r = { ...validateVerifiedRobot('route_1','program',blocks(),createVerifiedHarvestGraph(),owned(),'harvest'), revision:'route' };
    const f = new VerifiedField(seed,'harvest',physics,'tomato',undefined,r);
    for (let i=0; i<6000 && !f.getResult().eligible; i++) f.step(16);
    expect(f.getResult().eligible, JSON.stringify({result:f.getResult(),x:f.engine.x,z:f.engine.z,heading:f.engine.headingRad})).toBe(true);
    expect(server.replayVerifiedField(seed,f.getTrace(),'harvest',physics,'tomato',undefined,r)).toEqual(f.getReplayResult());
  });

  it.each(VERIFIED_CROP_CATALOG)('runs the route on the $id crop', ({id}) => {
    const r = { ...validateVerifiedRobot('route_1','program',blocks(),createVerifiedHarvestGraph(),owned(),'harvest'), revision:'route' };
    for (const seed of [7, 18, 59, 102]) {
      const f = new VerifiedField(seed,'harvest',physics,id,{plotId:'far_east',countryId:'nepal'},r);
      for (let i=0; i<6000 && !f.getResult().eligible; i++) f.step(16);
      expect(f.getResult().eligible, JSON.stringify({id,seed,result:f.getResult()})).toBe(true);
    }
  });

  it('can complete a real harvest with a custom assisted robot', () => {
    const r = robot('assist');
    const f = new VerifiedField(42,'harvest',physics,'tomato',undefined,r);
    const points = [{ x:1.48,z:-.84 },{ x:1.48,z:.28 },{ x:-1.48,z:.28 },{ x:-1.48,z:.84 },{ x:1.48,z:.84 }];
    let waypoint = 0;
    for (let i=0; i<6000 && waypoint<points.length && !f.getResult().eligible; i++) {
      const e=f.engine, p=points[waypoint], dx=p.x-e.x, dz=p.z-e.z;
      if (Math.hypot(dx,dz)<.045) { waypoint++; continue; }
      const desired=Math.atan2(-dz,dx), error=Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
      const predicted=error-e.angularVelRadS*.1;
      const turn=Math.abs(predicted)>.045 ? (predicted>0?4:8) : 0;
      f.step(turn | (Math.abs(error)<.35 && e.linearVelMps<.3 ? 1 : 0) | 16);
    }
    expect(f.getResult().eligible, JSON.stringify(f.getResult())).toBe(true);
    expect(server.replayVerifiedField(42,f.getTrace(),'harvest',physics,'tomato',undefined,r)).toEqual(f.getReplayResult());
  });

  it('uses the programmed tool in assisted driving and supports manual builds', () => {
    for (const mode of ['manual','assist'] as const) {
      const r = robot(mode);
      const f = new VerifiedField(42,'harvest',physics,'tomato',undefined,r);
      for (let i=0; i<100; i++) f.step(1|16);
      expect(f.engine.x).toBeGreaterThan(-1.4);
      expect(server.replayVerifiedField(42,f.getTrace(),'harvest',physics,'tomato',undefined,r)).toEqual(f.getReplayResult());
    }
  });
});
