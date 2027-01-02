import { afterEach, describe, expect, it, vi } from 'vitest';
import { preferredFarmExperience, rememberFarmExperience } from '../src/game/farmExperiencePreference';

describe('farm experience preference', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens a fresh player in the immersive Godot farm', () => {
    vi.stubGlobal('window', undefined);
    expect(preferredFarmExperience()).toBe('3d');
  });

  it.each(['3d', 'light'] as const)('keeps an existing %s choice', choice => {
    const values = new Map<string, string>([['agrifarma-farm-experience', choice]]);
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
    expect(preferredFarmExperience()).toBe(choice);
  });

  it('remembers a player choice for the next visit', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
    rememberFarmExperience('light');
    expect(preferredFarmExperience()).toBe('light');
  });
});
