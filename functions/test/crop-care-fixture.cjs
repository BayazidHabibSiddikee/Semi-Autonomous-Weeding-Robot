// Prepare a real crop through the same callable commands used by the client.
const { randomUUID }=require('node:crypto');
const { getFirestore }=require('firebase-admin/firestore');
const { cropRequirements, isCropReady }=require('../cropGrowth.mjs');
async function prepareCrop(functions,auth,cropId='tomato',plotId='north') {
  const db=getFirestore(undefined,'(default)'), ref=db.doc('users/'+auth.uid+'/careerProfiles/main');
  const command=async (command,extra={})=>{
    // The journey advances the emulator quota window between simulated days.
    const snap=await ref.get();
    if ((snap.data().commandRateCount ?? 0)>=200) await ref.update({commandRateWindow:0,commandRateCount:0});
    return (await functions.applyCareerEconomyCommand.run({auth,data:{command,actionId:randomUUID(),...extra}})).profile;
  };
  let profile=(await ref.get()).data(), batch=profile.cropBatches?.[plotId];
  if (batch && batch.cropId!==cropId) { profile=await command('clear_crop',{plotId}); batch=null; }
  const requirements=cropRequirements(cropId,batch?.countryId ?? profile.countryId);
  if (!batch && profile.seedsStock<1) profile=await command('buy_supply',{kind:'seeds'});
  const remaining=requirements.days*requirements.dailyLitres-(batch?.growth ?? 0);
  while (profile.waterReserveL<remaining) profile=await command('buy_supply',{kind:'water'});
  if (!batch) { profile=await command('plant_crop',{plotId,cropId}); batch=profile.cropBatches[plotId]; }
  const need=cropRequirements(cropId,batch.countryId);
  while (!isCropReady(batch)) {
    profile=await command('water_crop',{plotId,litres:need.dailyLitres});
    batch=profile.cropBatches[plotId];
  }
}
module.exports={prepareCrop};
