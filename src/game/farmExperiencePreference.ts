type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  // Start on the lightweight farm on every device. The 3D runtime is loaded
  // only after the player chooses it; remember that choice on this device.
  return 'light';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
