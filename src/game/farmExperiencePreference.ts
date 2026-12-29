type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return '3d';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  const device = window.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (device.deviceMemory !== undefined && device.deviceMemory <= 2) || device.connection?.saveData
    ? 'light' : '3d';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
