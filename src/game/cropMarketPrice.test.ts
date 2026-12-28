import { describe, expect, it } from 'vitest';
import { cropMarketPrice } from './cropMarketPrice';
import { CROP_MARKET_QUOTES } from './farmCareerCatalog';
import type { CareerState } from '../services/careerEconomyService';

describe('local crop market prices', () => {
  it('never advertises more than the local wallet credits', () => {
    const career = { activeRegion:'temperate', activeSeason:'spring', activeHazard:'normal',
      countryId:'bangladesh' } as CareerState;
    const quote = { ...CROP_MARKET_QUOTES[0], basePriceFc:10_000 };
    expect(cropMarketPrice(quote,career,false)).toBe(250);
  });
});
