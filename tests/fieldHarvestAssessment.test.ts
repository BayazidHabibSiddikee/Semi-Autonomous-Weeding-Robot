import { describe, expect, it } from 'vitest';
import { assessFieldHarvest } from '../src/game/fieldHarvestAssessment';
import { FieldMissionEngine } from '../src/game/fieldMissionEngine';
import { careerEconomyStore } from '../src/services/careerEconomyService';

describe('Field harvest and market', () => {
  it('requires half the weeds and four fifths of crops to be safe', () => {
    const weeds = [true, true, false, false].map(eliminated => ({ eliminated }));
    const crops = [false, false, false, false, true].map(damaged => ({ damaged }));
    expect(assessFieldHarvest(weeds, crops).eligible).toBe(true);
    expect(assessFieldHarvest(weeds.slice(1).map((weed, i) => i === 0 ? { eliminated: false } : weed), crops).eligible).toBe(false);
    expect(assessFieldHarvest(weeds, [...crops.slice(0, 3), { damaged: true }, { damaged: true }]).eligible).toBe(false);
    expect(assessFieldHarvest([], []).eligible).toBe(false);
    expect(assessFieldHarvest(weeds, []).eligible).toBe(false);
  });

  it('allows one claim per plot and resets the claim with the field', () => {
    const engine = new FieldMissionEngine(42);
    expect(engine.claimHarvest().claimed).toBe(false);
    engine.weeds.forEach(weed => { weed.eliminated = true; });
    expect(engine.claimHarvest().claimed).toBe(true);
    expect(engine.claimHarvest().claimed).toBe(false);
    engine.resetField(43);
    expect(engine.harvestClaimed).toBe(false);
    expect(engine.claimHarvest().claimed).toBe(false);
  });

  it('adds a crate without paying coins until it is sold', async () => {
    expect((await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'north',cropId:'tomato'})).ok).toBe(true);
    for (let i=0;i<3;i++) expect((await careerEconomyStore.performCropCare({command:'water_crop',plotId:'north',litres:6})).ok).toBe(true);
    const before = careerEconomyStore.getSnapshot().career;
    await careerEconomyStore.recordGameplayAction({ rewardId: 'test_field_harvest', harvestsDelta: 1, cropId: 'tomato' });
    const harvested = careerEconomyStore.getSnapshot().career;
    expect(harvested.coins).toBe(before.coins);
    expect(harvested.cropInventory.tomato).toBe(before.cropInventory.tomato + 1);
    await careerEconomyStore.recordGameplayAction({ rewardId: 'test_field_harvest', harvestsDelta: 1, cropId: 'tomato' });
    expect(careerEconomyStore.getSnapshot().career.cropInventory.tomato).toBe(harvested.cropInventory.tomato);
    expect(await careerEconomyStore.sellCropCrate('tomato', 'Tomato', 50)).toBe(true);
    const sold = careerEconomyStore.getSnapshot().career;
    expect(sold.coins).toBe(before.coins + 50);
    expect(sold.cropInventory.tomato).toBe(before.cropInventory.tomato);
  });
});
