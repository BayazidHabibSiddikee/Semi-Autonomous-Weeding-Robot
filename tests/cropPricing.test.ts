import { describe, expect, it } from 'vitest';
import { cloudCropPrice, MARKET_MULTIPLIERS } from '../functions/cropPricing.mjs';
import crops from '../functions/cropCatalog.json';
import { FARM_COUNTRY_ECONOMIES } from '../src/game/farmCareerCatalog';

describe('cloud crop prices',()=>{
  it('uses the same country multipliers shown in the farm economy',()=>{
    for (const country of Object.values(FARM_COUNTRY_ECONOMIES)) {
      expect(MARKET_MULTIPLIERS[country.id]).toBe(country.marketPriceMultiplier);
      for (const crop of crops) {
        expect(cloudCropPrice(crop.base,crop.demand,country.id)).toBe(
          Math.max(12,Math.round(crop.base*country.marketPriceMultiplier*crop.demand)));
      }
    }
  });
  it('rejects invalid country and price inputs',()=>{
    expect(cloudCropPrice(28,1,'__proto__')).toBeNull();
    expect(cloudCropPrice(NaN,1,'bangladesh')).toBeNull();
  });
});
