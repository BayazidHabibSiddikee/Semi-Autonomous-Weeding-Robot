import { expect, it } from 'vitest';
import { FieldMissionEngine } from '../src/game/fieldMissionEngine';
import { assessFieldHarvest } from '../src/game/fieldHarvestAssessment';
import type { PartId } from '../src/game/types';

it.each([42, 43, 44])('completes a safe autonomous field pass for seed %i', (seed) => {
  const engine = new FieldMissionEngine(seed);
  const parts = new Set<PartId>(['imu_tof', 'maixsense_cam', 'estop_tool', 'maixsense_a075v', 'thermal_sensor', 'corner_guard']);
  const idle = { forward: false, backward: false, left: false, right: false, fire: false };
  engine.startOrPause();
  let completed = false;
  for (let step = 0; step < 30000 && engine.running; step++) {
    if (engine.step(0.05, parts, 'laser', idle).missionComplete) completed = true;
  }
  expect(completed, engine.statusNote).toBe(true);
  expect(engine.state).toBe('DONE');
  expect(assessFieldHarvest(engine.weeds, engine.crops).eligible).toBe(true);
  expect(engine.claimHarvest().claimed).toBe(true);
  expect(engine.claimHarvest().claimed).toBe(false);
}, 15000);
