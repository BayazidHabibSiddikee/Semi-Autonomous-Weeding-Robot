import { CROP_GROWTH, cropRequirements, type CropBatches, type CropBatch } from '../../functions/cropGrowth.mjs';
import PLOTS from '../../functions/fieldPlots.json';
export { CROP_GROWTH, cropRequirements, isCropReady, applyCropCare } from '../../functions/cropGrowth.mjs';
export type { CropBatches, CropBatch, CropCareCommand } from '../../functions/cropGrowth.mjs';
export function isUnlockedCropPlot(plotId: string, stage: number) {
  return PLOTS.some(p=>p.id===plotId && p.minStage<=stage);
}
export function normalizeCropBatches(raw: unknown): CropBatches {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) return {};
  const result:CropBatches={};
  for (const plot of PLOTS) {
    const b=(raw as Record<string,Partial<CropBatch>>)[plot.id];
    if (!b || typeof b.id!=='string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(b.id) ||
        typeof b.cropId!=='string' || typeof b.countryId!=='string') continue;
    const need=cropRequirements(b.cropId,b.countryId);
    if (!need || !Number.isSafeInteger(b.growth) || b.growth!<0 ||
        !Number.isSafeInteger(b.daysWatered) || b.daysWatered!<0) continue;
    result[plot.id]={id:b.id,cropId:b.cropId,countryId:b.countryId,
      growth:Math.min(need.days*need.dailyLitres,b.growth!),daysWatered:b.daysWatered!};
  }
  return result;
}
