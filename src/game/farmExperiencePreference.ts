type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  // Android Chrome reports memory in coarse buckets, up to 4 GB or more.
  // Start capable touch devices in the same 3D farm as desktop players.
  const device = window.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const memory = device.deviceMemory;
  if (device.connection?.saveData || (memory !== undefined && memory < 4)) return 'light';
  const desktop = window.matchMedia('(pointer: fine) and (hover: hover)').matches;
  return desktop || (memory !== undefined && memory >= 4) ? '3d' : 'light';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
