type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  // Touch devices can report desktop-class memory while still having a tight
  // browser GPU budget. Keep first launch light; players can opt into 3D.
  const device = window.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const memory = device.deviceMemory;
  if (device.connection?.saveData || (memory !== undefined && memory < 4)) return 'light';
  if (window.matchMedia('(pointer: coarse)').matches) return 'light';
  const desktop = window.matchMedia('(pointer: fine) and (hover: hover)').matches;
  return desktop || (memory !== undefined && memory >= 4) ? '3d' : 'light';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
