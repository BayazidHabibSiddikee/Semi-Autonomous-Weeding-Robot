import type { VerifiedField, VerifiedMissionKind } from './verifiedField';

export interface FieldPracticalLesson {
  id: number;
  title: string;
  brief: string;
  kind: VerifiedMissionKind;
  seed: number;
}
export const FIELD_PRACTICAL_LESSONS: readonly FieldPracticalLesson[] = [
  { id: 1, title: 'Drive and steer', brief: 'Drive at least half a meter. Try turning and releasing the controls.', kind: 'harvest', seed: 42 },
  { id: 2, title: 'Selective treatment', brief: 'Hold the laser near weeds until two are cleared. Keep crops safe.', kind: 'harvest', seed: 42 },
  { id: 3, title: 'Harvest assessment', brief: 'Clear at least half the weeds while keeping at least 80% of crops safe.', kind: 'harvest', seed: 42 },
  { id: 4, title: 'Patrol response', brief: 'Reach a marked patrol target and hold the tool control for one second.', kind: 'patrol', seed: 42 },
  { id: 5, title: 'Patrol with a power reserve', brief: 'Respond to both targets with at least 20% battery remaining and no solid collisions.', kind: 'patrol', seed: 42 },
];
export function normalizePracticalProgress(value: unknown): number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= FIELD_PRACTICAL_LESSONS.length
    ? Number(value) : 0;
}
export function canOpenPracticalLesson(id: number, completed: number): boolean {
  return Number.isInteger(id) && id >= 1 && id <= FIELD_PRACTICAL_LESSONS.length &&
    id <= normalizePracticalProgress(completed) + 1;
}
export function evaluateFieldPracticalLesson(id: number, field: VerifiedField) {
  const e = field.engine, result = field.getResult();
  const totalWeeds = e.weeds.length, totalCrops = e.crops.length;
  const safeFraction = totalCrops ? result.safeCrops / totalCrops : 0;
  switch (id) {
    case 1: return { passed: e.distanceTravelledM >= .5, progress: `${e.distanceTravelledM.toFixed(2)} / 0.50 m driven` };
    case 2: return { passed: result.clearedWeeds >= 2 && safeFraction >= .8,
      progress: `${result.clearedWeeds} / 2 weeds · ${Math.round(safeFraction * 100)}% crops safe (80% required)` };
    case 3: return { passed: field.kind === 'harvest' && result.eligible,
      progress: `${result.clearedWeeds} / ${Math.ceil(totalWeeds / 2)} weeds · ${result.safeCrops} / ${Math.ceil(totalCrops * .8)} safe crops` };
    case 4: return { passed: field.kind === 'patrol' && result.deterredIntruders >= 1,
      progress: `${result.deterredIntruders} / 1 targets responded to` };
    case 5: return { passed: field.kind === 'patrol' && result.deterredIntruders === 2 && e.batteryPct >= 20 && e.collisionCount === 0,
      progress: `${result.deterredIntruders} / 2 targets · ${e.batteryPct.toFixed(0)}% battery · ${e.collisionCount} collisions` };
    default: return { passed: false, progress: 'Unknown exercise' };
  }
}
