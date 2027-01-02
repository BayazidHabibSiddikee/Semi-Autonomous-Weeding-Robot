type FarmExperience = '3d' | 'light';
const STORAGE_KEY = 'agrifarma-farm-experience';

function preferLightOnThisDevice(): boolean {
  const device = window.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (!device) return false;
  if (device.connection?.saveData || (device.deviceMemory !== undefined && device.deviceMemory <= 4)) return true;
  // Safari does not expose deviceMemory. Start phones and tablets there in the
  // lighter farm; players can still explicitly open the immersive version.
  return device.deviceMemory === undefined &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(device.userAgent ?? '') ||
      (/Macintosh/i.test(device.userAgent ?? '') && device.maxTouchPoints > 1));
}

export function preferredFarmExperience(): FarmExperience {
  if (typeof window === 'undefined') return '3d';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === '3d' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return preferLightOnThisDevice() ? 'light' : '3d';
}

export function rememberFarmExperience(mode: FarmExperience): void {
  try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* The choice still applies for this session. */ }
}
