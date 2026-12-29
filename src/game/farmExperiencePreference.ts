type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  // The shared farm is playable immediately without loading the Godot runtime.
  // Opening 3D is an explicit choice and is remembered on this device.
  return 'light';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
