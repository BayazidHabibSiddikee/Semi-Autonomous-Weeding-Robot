import type { FieldPlant3D, FieldWeed3D } from './types';

export const FIELD_HARVEST_REQUIREMENTS = {
  minimumWeedClearFraction: 0.5,
  minimumSafeCropFraction: 0.8,
} as const;

/** Assess a completed route using its actual field state. */
export function assessFieldHarvest(
  weeds: readonly Pick<FieldWeed3D, 'eliminated'>[],
  crops: readonly Pick<FieldPlant3D, 'damaged'>[],
) {
  const clearedWeeds = weeds.filter((weed) => weed.eliminated).length;
  const safeCrops = crops.filter((crop) => !crop.damaged).length;
  const requiredWeeds = Math.max(1, Math.ceil(weeds.length * FIELD_HARVEST_REQUIREMENTS.minimumWeedClearFraction));
  const requiredSafeCrops = Math.max(1, Math.ceil(crops.length * FIELD_HARVEST_REQUIREMENTS.minimumSafeCropFraction));
  const hasField = weeds.length > 0 && crops.length > 0;
  return {
    eligible: hasField && clearedWeeds >= requiredWeeds && safeCrops >= requiredSafeCrops,
    clearedWeeds,
    requiredWeeds,
    safeCrops,
    requiredSafeCrops,
    totalCrops: crops.length,
    hasField,
  };
}
