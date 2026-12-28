// Shared deterministic crop-care model. A growing day is an explicit simulation step.
export const CROP_GROWTH = Object.freeze({
  tomato:{minStage:1,days:3,litres:6}, chili:{minStage:2,days:4,litres:6},
  flower:{minStage:2,days:3,litres:5}, eggplant:{minStage:3,days:5,litres:8},
  cabbage:{minStage:3,days:4,litres:7}, corn:{minStage:4,days:6,litres:9},
  strawberry:{minStage:5,days:5,litres:7}, lettuce:{minStage:4,days:3,litres:5},
});
const COUNTRY_WATER = Object.freeze({bangladesh:1,india:1.15,nepal:1.05,united_states:1.2,united_kingdom:0.9});
const own=(o,k)=>typeof k==='string' && Object.hasOwn(o,k);
export function cropRequirements(cropId,countryId) {
  if (!own(CROP_GROWTH,cropId) || !own(COUNTRY_WATER,countryId)) return null;
  const crop=CROP_GROWTH[cropId];
  return {...crop,dailyLitres:Math.round(crop.litres*COUNTRY_WATER[countryId])};
}
export function isCropReady(batch) {
  const need=batch && cropRequirements(batch.cropId,batch.countryId);
  return Boolean(need && Number.isSafeInteger(batch.growth) && batch.growth>=need.days*need.dailyLitres);
}
/** Caller supplies an independently validated plot and stage. Never mutates the input. */
export function applyCropCare(profile,input,{stage,countryId,validPlot,actionId}) {
  const {command,plotId,cropId,litres}=input;
  if (!validPlot || typeof plotId!=='string' || !/^[a-z_]{1,32}$/.test(plotId)) throw new Error('Unlock and select a valid plot.');
  const batches={...(profile.cropBatches ?? {})};
  let seedsStock=profile.seedsStock, waterReserveL=profile.waterReserveL;
  if (!Number.isSafeInteger(seedsStock) || seedsStock<0 || !Number.isSafeInteger(waterReserveL) || waterReserveL<0) throw new Error('Invalid farm supplies.');
  if (command==='plant_crop') {
    const need=cropRequirements(cropId,countryId);
    if (!need || need.minStage>stage) throw new Error('This crop is not unlocked.');
    if (batches[plotId]) throw new Error('Clear or harvest the existing crop first.');
    if (seedsStock<1) throw new Error('Buy seeds or request nursery recovery.');
    if (typeof actionId!=='string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(actionId)) throw new Error('Invalid planting ID.');
    seedsStock--;
    batches[plotId]={id:actionId,cropId,countryId,growth:0,daysWatered:0};
  } else if (command==='water_crop') {
    const batch=batches[plotId], need=batch && cropRequirements(batch.cropId,batch.countryId);
    if (!need || isCropReady(batch)) throw new Error('Plant a growing crop first.');
    if (!Number.isSafeInteger(litres) || litres<1 || litres>need.dailyLitres*2) throw new Error('Choose a valid water amount.');
    if (litres>waterReserveL) throw new Error('Not enough water. Buy water or request nursery recovery.');
    waterReserveL-=litres;
    batches[plotId]={...batch,growth:Math.min(need.days*need.dailyLitres,batch.growth+Math.min(litres,need.dailyLitres)),
      daysWatered:batch.daysWatered+1};
  } else if (command==='clear_crop') {
    if (!batches[plotId]) throw new Error('This plot is empty.');
    delete batches[plotId];
  } else if (command==='nursery_rescue') {
    // Recovery supplies are only for an empty farm unable to grow a starter crop.
    const starter=cropRequirements('tomato',countryId);
    if (!starter || Object.keys(batches).length || (seedsStock>=1 && waterReserveL>=starter.dailyLitres*starter.days)) {
      throw new Error('Nursery recovery is available only when the farm is empty and short of starter supplies.');
    }
    seedsStock=Math.max(1,seedsStock);
    waterReserveL=Math.max(starter.dailyLitres*starter.days,waterReserveL);
  } else throw new Error('Unknown crop-care action.');
  return {cropBatches:batches,seedsStock,waterReserveL};
}
