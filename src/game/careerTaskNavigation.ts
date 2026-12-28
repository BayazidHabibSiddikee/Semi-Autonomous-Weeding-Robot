export type CareerTaskId = 'farmStage' | 'weeds' | 'harvests' | 'cropSalesFc' |
  'cashReserveFc' | 'lifetimeEarningsFc' | 'extraParts' | 'requiredPartId' | 'programWires';
export type CareerTaskDestination = 'deed' | 'field' | 'market' | 'studio';

/** Routes the current objective to the place where the player can work on it. */
export const CAREER_TASK_DESTINATIONS: Record<CareerTaskId, CareerTaskDestination> = {
  farmStage: 'deed',
  weeds: 'field',
  harvests: 'field',
  cropSalesFc: 'market',
  cashReserveFc: 'market',
  lifetimeEarningsFc: 'market',
  extraParts: 'studio',
  requiredPartId: 'studio',
  programWires: 'studio',
};
