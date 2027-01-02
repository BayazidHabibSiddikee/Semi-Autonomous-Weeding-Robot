import { afterEach, describe, expect, it, vi } from 'vitest';
import { preferredFarmExperience, rememberFarmExperience } from '../src/game/farmExperiencePreference';

describe('farm experience preference', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens a fresh player in the immersive Godot farm', () => {
    vi.stubGlobal('window', undefined);
    expect(preferredFarmExperience()).toBe('3d');
  });

  it.each([
    [{ deviceMemory: 4, userAgent: 'Android' }, 'light'],
    [{ deviceMemory: 2, userAgent: 'Desktop' }, 'light'],
    [{ deviceMemory: 8, connection: { saveData: true } }, 'light'],
    [{ userAgent: 'iPhone' }, 'light'],
    [{ userAgent: 'Macintosh', maxTouchPoints: 5 }, 'light'],
    [{ deviceMemory: 8, userAgent: 'Android' }, '3d'],
    [{ userAgent: 'Desktop' }, '3d'],
  ] as const)('chooses a suitable default for %j', (navigator, expected) => {
    vi.stubGlobal('window', { navigator, localStorage: { getItem: () => null } });
    expect(preferredFarmExperience()).toBe(expected);
  });

  it('honors an explicit 3D choice on a low-memory device', () => {
    vi.stubGlobal('window', { navigator: { deviceMemory: 2 }, localStorage: { getItem: () => '3d' } });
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
