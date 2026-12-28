import { beforeAll, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadMechaCore, type MechaCoreRuntime } from '../mechacore/wasm.mjs';
import { VerifiedField } from '../src/game/verifiedField';
import { fieldToolFeedback } from '../src/game/fieldToolFeedback';

let runtime: MechaCoreRuntime;
beforeAll(async()=>{runtime=await loadMechaCore(readFileSync('public/mechacore-v3.wasm'));});

it('highlights the weed actually receiving treatment, skips cleared weeds and leaves replay unchanged',()=>{
  const field=new VerifiedField(42,'harvest',runtime);
  const e=field.engine;
  const weed=e.weeds[0];
  weed.x=e.x+.06; weed.z=e.z;
  const before=field.getReplayResult();
  expect(fieldToolFeedback(field).target).toBe(weed);
  expect(field.getReplayResult()).toEqual(before);
  field.step(16);
  const reading=fieldToolFeedback(field);
  expect(reading.inRange).toBe(true);
  expect(reading.progress).toBeGreaterThan(0);
  expect(reading.progress).toBe(weed.treatProgress);
  for(let i=0;i<40 && !weed.eliminated;i++) field.step(16);
  expect(weed.eliminated).toBe(true);
  expect(fieldToolFeedback(field).target).not.toBe(weed);
});

it('tracks the uninterrupted patrol hold and resets when the player releases',()=>{
  const field=new VerifiedField(42,'patrol',runtime);
  const target=field.patrolTargets[0];
  expect(fieldToolFeedback(field).inRange).toBe(false);
  target.x=field.engine.x; target.z=field.engine.z;
  for(let i=0;i<10;i++) field.step(16);
  expect(fieldToolFeedback(field).progress).toBe(.5);
  field.step(0);
  expect(fieldToolFeedback(field).progress).toBe(0);
  for(let i=0;i<20;i++) field.step(16);
  expect(fieldToolFeedback(field).target).toBe(field.patrolTargets[1]);
  expect(field.getResult().deterredIntruders).toBe(1);
});
