import { describe, expect, it } from 'vitest';
import { applyCropCare, CROP_GROWTH, cropRequirements, isCropReady, normalizeCropBatches, isUnlockedCropPlot } from '../src/game/cropCare';
import crops from '../functions/cropCatalog.json';

const context={stage:1,countryId:'bangladesh',validPlot:true,actionId:'test_plant_action_123'};
const initial=()=>({seedsStock:2,waterReserveL:50,cropBatches:{}});
describe('crop care',()=>{
  it('keeps growth requirements aligned with crop unlocks',()=>{
    expect(Object.keys(CROP_GROWTH).sort()).toEqual(crops.map(c=>c.id).sort());
    for (const c of crops) expect(cropRequirements(c.id,'bangladesh')?.minStage).toBe(c.minStage);
    expect(cropRequirements('tomato','india')!.dailyLitres).toBe(7);
    expect(cropRequirements('__proto__','bangladesh')).toBeNull();
    expect(isUnlockedCropPlot('far_north',1)).toBe(false);
  });
  it('consumes seeds and water, grows with partial watering and caps excess',()=>{
    const original=initial();
    let state=applyCropCare(original,{command:'plant_crop',plotId:'north',cropId:'tomato'},context);
    expect(original).toEqual(initial());
    expect(state.seedsStock).toBe(1);
    expect(isCropReady(state.cropBatches.north)).toBe(false);
    state=applyCropCare(state,{command:'water_crop',plotId:'north',litres:3},context);
    state=applyCropCare(state,{command:'water_crop',plotId:'north',litres:12},context);
    expect(state.cropBatches.north.growth).toBe(9);
    expect(state.waterReserveL).toBe(35);
    for (let i=0;i<2;i++) state=applyCropCare(state,{command:'water_crop',plotId:'north',litres:6},context);
    expect(isCropReady(state.cropBatches.north)).toBe(true);
    expect(()=>applyCropCare(state,{command:'water_crop',plotId:'north',litres:6},context)).toThrow();
    expect(normalizeCropBatches(state.cropBatches)).toEqual(state.cropBatches);
  });
  it('rejects locked crops, duplicate planting, invalid plots and insufficient supplies',()=>{
    const plant={command:'plant_crop' as const,plotId:'north',cropId:'chili'};
    expect(()=>applyCropCare(initial(),plant,context)).toThrow(/not unlocked/);
    expect(()=>applyCropCare(initial(),{...plant,cropId:'tomato'},{...context,validPlot:false})).toThrow();
    expect(()=>applyCropCare({...initial(),seedsStock:0},{...plant,cropId:'tomato'},context)).toThrow(/seeds/);
    const planted=applyCropCare(initial(),{...plant,cropId:'tomato'},context);
    expect(()=>applyCropCare(planted,{...plant,cropId:'tomato'},context)).toThrow(/existing/);
    expect(()=>applyCropCare({...planted,waterReserveL:0},{command:'water_crop',plotId:'north',litres:6},context)).toThrow(/water/);
    expect(()=>applyCropCare(planted,{command:'water_crop',plotId:'north',litres:13},context)).toThrow();
  });
  it('offers only starter recovery on an empty supply-short farm',()=>{
    const rescue={command:'nursery_rescue' as const,plotId:'north'};
    const recovered=applyCropCare({...initial(),seedsStock:0,waterReserveL:0},rescue,context);
    expect(recovered).toMatchObject({seedsStock:1,waterReserveL:18});
    expect(()=>applyCropCare(recovered,rescue,context)).toThrow();
    const planted=applyCropCare(recovered,{command:'plant_crop',plotId:'north',cropId:'tomato'},context);
    expect(()=>applyCropCare(planted,rescue,context)).toThrow();
    expect(applyCropCare(planted,{command:'clear_crop',plotId:'north'},context).cropBatches).toEqual({});
  });
});
