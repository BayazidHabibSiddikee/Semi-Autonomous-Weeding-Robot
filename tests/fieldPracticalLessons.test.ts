import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadMechaCore, type MechaCoreRuntime } from '../mechacore/wasm.mjs';
import { VerifiedField, VERIFIED_FIELD_MAX_TICKS } from '../src/game/verifiedField';
import { FIELD_PRACTICAL_LESSONS, canOpenPracticalLesson, evaluateFieldPracticalLesson, normalizePracticalProgress } from '../src/game/fieldPracticalLessons';

let runtime: MechaCoreRuntime;
beforeAll(async () => { runtime = await loadMechaCore(readFileSync('public/mechacore-v3.wasm')); });

describe('field practical lessons', () => {
  it('opens one exercise at a time and rejects invalid saved progress', () => {
    expect(FIELD_PRACTICAL_LESSONS.map(l => l.id)).toEqual([1,2,3,4,5]);
    for (const invalid of [-1, 6, 1.5, '2', null, NaN]) expect(normalizePracticalProgress(invalid)).toBe(0);
    for (let completed = 0; completed <= 5; completed++) {
      for (let id = 1; id <= 5; id++) expect(canOpenPracticalLesson(id, completed)).toBe(id <= completed + 1);
    }
    expect(canOpenPracticalLesson(0, 5)).toBe(false);
    expect(canOpenPracticalLesson(6, 5)).toBe(false);
  });
  it('uses actual motion and rejects idle or wrong mission results', () => {
    const field = new VerifiedField(42, 'harvest', runtime);
    expect(evaluateFieldPracticalLesson(1, field).passed).toBe(false);
    for (let i=0; i<40; i++) field.step(1);
    expect(evaluateFieldPracticalLesson(1, field).passed).toBe(true);
    expect(evaluateFieldPracticalLesson(4, field).passed).toBe(false);
    expect(evaluateFieldPracticalLesson(99, field).passed).toBe(false);
  });
  it('can complete treatment and harvest objectives through simulated driving', () => {
    const field = new VerifiedField(42, 'harvest', runtime);
    const points = [{x:1.48,z:-.84},{x:1.48,z:.28},{x:-1.48,z:.28},{x:-1.48,z:.84},{x:1.48,z:.84}];
    let waypoint=0;
    for (let i=0; i<VERIFIED_FIELD_MAX_TICKS && waypoint<points.length && !evaluateFieldPracticalLesson(3,field).passed; i++) {
      const e=field.engine, p=points[waypoint], dx=p.x-e.x, dz=p.z-e.z;
      if (Math.hypot(dx,dz)<.045) { waypoint++; continue; }
      const desired=Math.atan2(-dz,dx);
      const error=Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
      const predicted=error-e.angularVelRadS*.1;
      const turn=Math.abs(predicted)>.045 ? predicted>0 ? 4 : 8 : 0;
      field.step(turn | (Math.abs(error)<.35 && e.linearVelMps<.3 ? 1 : 0) | 16);
    }
    expect(evaluateFieldPracticalLesson(2,field).passed).toBe(true);
    expect(evaluateFieldPracticalLesson(3,field).passed).toBe(true);
  });
  it('can finish patrol with a power reserve and no collision', () => {
    const field = new VerifiedField(42, 'patrol', runtime);
    const t=field.patrolTargets;
    const route=[{x:t[0].x,z:t[0].z,alert:true},{x:-1.42,z:-1.05,alert:false},
      {x:1.42,z:-1.05,alert:false},{x:1.42,z:1.05,alert:false},{x:t[1].x,z:t[1].z,alert:true}];
    let point=0;
    for (let i=0; i<VERIFIED_FIELD_MAX_TICKS-1 && point<route.length; i++) {
      const p=route[point], e=field.engine, dx=p.x-e.x, dz=p.z-e.z, distance=Math.hypot(dx,dz);
      if (p.alert && distance<.25) { for(let j=0;j<20;j++) field.step(16); point++; continue; }
      if (!p.alert && distance<.045) { point++; continue; }
      const desired=Math.atan2(-dz,dx), error=Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
      const turn=Math.abs(error)>.07 ? error>0 ? 4 : 8 : 0;
      field.step(turn || 1);
    }
    expect(evaluateFieldPracticalLesson(4,field).passed).toBe(true);
    expect(evaluateFieldPracticalLesson(5,field).passed,JSON.stringify(evaluateFieldPracticalLesson(5,field))).toBe(true);
  });
});
