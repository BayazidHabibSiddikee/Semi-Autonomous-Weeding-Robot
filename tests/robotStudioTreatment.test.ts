import { describe, expect, it } from 'vitest';
import { applyRobotStudioLaser } from '../src/game/robotStudioTreatment';
import type { FieldWeed3D } from '../src/game/types';

const offset = { x: 4, z: -2, yaw: 0 };
const makeWeed = (id: number, x: number, z: number, treatProgress = 0): FieldWeed3D => ({
  id, x, z, rowIndex: 0, radius: 0.04, weedClass: 'broadleaf', eliminated: false, treatProgress,
});

describe('applyRobotStudioLaser', () => {
  it('advances only the closest weed inside the forward tool corridor', () => {
    const weeds = [makeWeed(1, 0, 0.38), makeWeed(2, 0.1, 0.38), makeWeed(3, 0, 0.8)];
    const result = applyRobotStudioLaser(weeds, { x: 4, z: -2, yaw: 0 }, offset, 0.05);
    expect(result?.weedId).toBe(1);
    expect(weeds[0].treatProgress).toBeCloseTo(0.095);
    expect(weeds[1].treatProgress).toBe(0);
    expect(weeds[2].treatProgress).toBe(0);
  });

  it('eliminates a weed only after accumulated laser exposure reaches one', () => {
    const weed = makeWeed(7, 0, 0.38, 0.95);
    const result = applyRobotStudioLaser([weed], { x: 4, z: -2, yaw: 0 }, offset, 0.05);
    expect(result?.eliminated).toBe(true);
    expect(weed.eliminated).toBe(true);
  });

  it('does not treat weeds behind the rover or outside its narrow tool corridor', () => {
    const weeds = [makeWeed(1, 0, -0.38), makeWeed(2, 0.2, 0.38)];
    expect(applyRobotStudioLaser(weeds, { x: 4, z: -2, yaw: 0 }, offset, 0.05)).toBeNull();
  });
});
