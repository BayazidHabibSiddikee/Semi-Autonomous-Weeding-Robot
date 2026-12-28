import { describe, expect, it } from 'vitest';
import { sanitizeExternalSpeedMps } from '../src/game/externalMotionSafety';

describe('sanitizeExternalSpeedMps', () => {
  it('caps frame-sized position jumps instead of treating them as physical speed', () => {
    expect(sanitizeExternalSpeedMps(46.5, 0.05, 0.58)).toBe(3);
  });

  it('uses the greater valid distance or telemetry estimate within the physical cap', () => {
    expect(sanitizeExternalSpeedMps(0.1, 0.05, 0.9)).toBe(2);
    expect(sanitizeExternalSpeedMps(0.05, 0.05, 0.9)).toBe(1);
  });

  it('treats invalid motion readings as zero', () => {
    expect(sanitizeExternalSpeedMps(Number.NaN, 0.05, Number.NaN)).toBe(0);
    expect(sanitizeExternalSpeedMps(0.1, 0, 0.9)).toBe(0.9);
    expect(sanitizeExternalSpeedMps(-1, 0.05, -4)).toBe(0);
  });
});
