type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  // Start the 3D farm on desktop-sized pointer devices when memory permits.
  // Touch devices and low-memory devices start with the lightweight farm.
  const memory = (window.navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const desktop = window.matchMedia('(pointer: fine) and (hover: hover)').matches;
  return desktop && (memory === undefined || memory >= 4) ? '3d' : 'light';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
