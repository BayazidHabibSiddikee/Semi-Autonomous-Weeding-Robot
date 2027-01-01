import { describe, expect, it } from 'vitest';
import { starterLayout } from '../src/game/roverLayout';
import { previewRun, roverProfile } from '../src/game/roverProgram';

describe('starter rover functional checks', () => {
  it.each([0, 1, 2])('keeps the tool choice %i simulation finite and deployable', tool => {
    const parts = starterLayout(tool);
    const profile = roverProfile(parts, 'steady');
    const result = previewRun(parts, 'steady', ['drive', 'scan', 'work', 'stop']);

    expect(profile.mass).toBeGreaterThan(0);
    expect(profile.acceleration).toBeGreaterThan(0);
    expect(Number.isFinite(profile.payload)).toBe(true);
    expect(result.distance).toBeGreaterThan(0);
    expect(result.success).toBe(true);
  });
});
