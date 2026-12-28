import { requestOneHintReward } from './rewardedHintAdService';

const keys = { lesson: 'agrifarma_hint_rewards_v1', career: 'agrifarma_career_hint_rewards_v1' };
export type HintScope = keyof typeof keys;
const session = { lesson: new Set<string>(), career: new Set<string>() };
const subscribers = new Set<() => void>();
function valid(scope: HintScope, id: unknown): id is string {
  return typeof id === 'string' && (scope === 'lesson'
    ? /^[a-z][a-z0-9-]{0,79}$/.test(id)
    : /^level_(?:[2-9]|10)_(?:farmStage|weeds|harvests|cropSalesFc|cashReserveFc|lifetimeEarningsFc|extraParts|requiredPartId|programWires)$/.test(id));
}
export function unlockedHints(scope: HintScope): string[] {
  const result = new Set(session[scope]);
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(keys[scope]) ?? '[]');
    if (Array.isArray(stored)) for (const id of stored) if (valid(scope, id)) result.add(id);
  } catch { /* Session grants survive unavailable storage. */ }
  return [...result];
}
export function observeHints(refresh: () => void) {
  subscribers.add(refresh);
  const sync = (event: StorageEvent) => {
    if (event.key === keys.lesson || event.key === keys.career || event.key === null) refresh();
  };
  window.addEventListener('storage', sync);
  refresh();
  return () => { subscribers.delete(refresh); window.removeEventListener('storage', sync); };
}

// Bind the offer at click time. Persist before notifying the UI, even if it unmounted.
export async function unlockHint(scope: HintScope, id: string) {
  if (!valid(scope, id)) throw new Error('Select a hint first.');
  if (unlockedHints(scope).includes(id)) return;
  await requestOneHintReward();
  session[scope].add(id);
  try { localStorage.setItem(keys[scope], JSON.stringify(unlockedHints(scope))); }
  catch { /* Still available for the current session. */ }
  for (const refresh of subscribers) refresh();
}
