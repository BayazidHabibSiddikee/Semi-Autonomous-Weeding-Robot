import { FARM_COUNTRY_ECONOMIES, computeEffectiveEnvironment, evaluateCropSuitability, type MarketCropQuote } from './farmCareerCatalog';
import type { CareerState } from '../services/careerEconomyService';
import { cloudCropPrice } from '../../functions/cropPricing.mjs';

export function cropMarketPrice(quote: MarketCropQuote, career: CareerState, cloud: boolean): number {
  if (cloud) return cloudCropPrice(quote.basePriceFc,quote.demandMultiplier,career.countryId) ?? 0;
  const environment = computeEffectiveEnvironment(career.activeRegion,career.activeSeason,career.activeHazard);
  const native = environment.region.recommendedCrops.includes(quote.cropId);
  const suitability = evaluateCropSuitability(quote.cropId,environment);
  return Math.min(250,Math.max(12,Math.round(quote.basePriceFc * FARM_COUNTRY_ECONOMIES[career.countryId].marketPriceMultiplier *
    quote.demandMultiplier * (native ? 1.15 : 1) * (.8 + suitability.yieldMultiplier * .25))));
}
