const assert = require('node:assert/strict');
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith('demo-')) {
  throw new Error('This test requires a demo project and the Firestore emulator.');
}
process.env.FIRESTORE_DATABASE_ID = '(default)';
const { getFirestore } = require('firebase-admin/firestore');
const functions = require('../index.cjs');
const { prepareCrop }=require('./crop-care-fixture.cjs');
const { VerifiedField, loadMechaCore } = require('../lib/verified-field.cjs');

let physics;

function harvestTrace(seed, robot = null) {
  const f = new VerifiedField(seed, 'harvest', physics, 'tomato', undefined, robot);
  const points = [{x:1.48,z:-.84},{x:1.48,z:.28},{x:-1.48,z:.28},{x:-1.48,z:.84},{x:1.48,z:.84}];
  let waypoint = 0;
  for (let i = 0; i < 6000 && waypoint < points.length && !f.getResult().eligible; i++) {
    const e = f.engine, p = points[waypoint], dx = p.x-e.x, dz = p.z-e.z;
    if (Math.hypot(dx,dz)<.045) { waypoint++; continue; }
    const desired = Math.atan2(-dz,dx);
    const error = Math.atan2(Math.sin(desired-e.headingRad), Math.cos(desired-e.headingRad));
    const predicted = error - e.angularVelRadS * .1;
    const turn = Math.abs(predicted) > .045 ? (predicted > 0 ? 4 : 8) : 0;
    f.step(turn | (Math.abs(error) < .35 && e.linearVelMps < .3 ? 1 : 0) | 16);
  }
  assert.equal(f.getResult().eligible,true);
  return f;
}

function patrolTrace(seed) {
  const f = new VerifiedField(seed, 'patrol', physics);
  const t = f.patrolTargets;
  const route = [{x:t[0].x,z:t[0].z,alert:true},{x:-1.42,z:-1.05},{x:1.42,z:-1.05},{x:1.42,z:1.05},{x:t[1].x,z:t[1].z,alert:true}];
  let point = 0;
  for (let tick=0; tick<5900 && point<route.length; tick++) {
    const p=route[point], e=f.engine, dx=p.x-e.x, dz=p.z-e.z, distance=Math.hypot(dx,dz);
    if (p.alert && distance<.25) { for(let i=0;i<20;i++) f.step(16); point++; continue; }
    if (!p.alert && distance<.045) { point++; continue; }
    const desired=Math.atan2(-dz,dx), error=Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
    f.step(Math.abs(error)>.07 ? (error>0?4:8) : 1);
  }
  assert.equal(f.getResult().eligible,true);
  return f;
}

(async () => {
  physics = await loadMechaCore(require('node:fs').readFileSync(require('node:path').join(__dirname, '../lib/mechacore-v3.wasm')));
  const auth = { uid:'field-test-player', token:{email_verified:true} };
  const call = (fn, data, player = auth) => fn.run({auth:player,data});
  await assert.rejects(() => call(functions.startVerifiedFieldMission, {}, null));
  await call(functions.applyCareerEconomyCommand, {command:'bootstrap'});
  await assert.rejects(()=>call(functions.startVerifiedFieldMission,{kind:'harvest'}),/Plant and water/);
  async function start(data, player=auth) {
    if (player && (data.kind ?? 'harvest')==='harvest') await prepareCrop(functions,player,data.cropId ?? 'tomato',data.plotId ?? 'north');
    return call(functions.startVerifiedFieldMission,data,player);
  }
  const session = await start({kind:'harvest'});
  assert.equal((await start({kind:'harvest'})).sessionId, session.sessionId);
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, {sessionId:session.sessionId,trace:[[3,2]]}));
  const field = harvestTrace(session.seed);
  const data = {sessionId:session.sessionId,trace:field.getTrace()};
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, data), /elapsed session time/);
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, data, {uid:'other-player',token:{email_verified:true}}));
  const db = getFirestore(undefined, '(default)');
  await db.doc('users/field-test-player/fieldSessions/' + session.sessionId).update({
    startedAtMs: Date.now() - field.ticks * 50 - 2000,
  });
  const [first, second] = await Promise.all([
    call(functions.finishVerifiedFieldMission, data), call(functions.finishVerifiedFieldMission, data),
  ]);
  assert.equal(first.profile.cropsHarvested, 1);
  assert.equal(second.profile.cropsHarvested, 1);
  assert.equal(first.profile.weedsCleared, field.getResult().clearedWeeds);
  assert.equal(first.profile.cropInventory.tomato, 1);
  assert.equal(first.ledgerEntries[0].txId, second.ledgerEntries[0].txId);
  const sale = await call(functions.applyCareerEconomyCommand, {command:'sell_crop',cropId:'tomato',actionId:'sale_test_action_12345'});
  assert.equal(sale.profile.cropInventory.tomato, 0);
  assert.equal(sale.profile.cropsSold, 1);
  assert.equal(sale.deltaCoins,require('../cropPricing.mjs').cloudCropPrice(28,1.05,'bangladesh'));
  const saleCommand = {command:'sell_crop',cropId:'tomato',actionId:'sale_test_action_12345'};
  assert.equal((await call(functions.applyCareerEconomyCommand, saleCommand)).duplicate, true);
  await assert.rejects(() => call(functions.applyCareerEconomyCommand, {...saleCommand,cropId:'chili'}), /different command/);
  await assert.rejects(() => call(functions.applyCareerEconomyCommand, {command:'settle_month',actionId:'reward_contract_first_harvest_crate'}), /unique action ID/);
  const rateProfile = db.doc('users/field-test-player/careerProfiles/main');
  await rateProfile.update({commandRateWindow:Math.floor(Date.now()/60000),commandRateCount:240});
  await assert.rejects(() => call(functions.applyCareerEconomyCommand, {command:'settle_month',actionId:'rate_limit_test_12345'}), /Too many market actions/);
  assert.equal((await call(functions.applyCareerEconomyCommand, saleCommand)).duplicate, true);
  await rateProfile.update({commandRateCount:0});
  const exportAuth = { uid:auth.uid, token:{email_verified:true, auth_time:Math.floor(Date.now()/1000)} };
  const exportCall = (data, player = exportAuth) => call(functions.exportPlayerData, data, player);
  await assert.rejects(() => exportCall({collection:'careerProfiles'}, null), /Sign in/);
  await assert.rejects(() => exportCall({collection:'careerProfiles'}, {uid:auth.uid,token:{auth_time:1}}), /Sign in again/);
  await assert.rejects(() => exportCall({collection:'../other-player'}), /Invalid export page/);
  await assert.rejects(() => exportCall({collection:'fieldNotes',cursor:'a/b'}), /Invalid export page/);
  await db.doc('users/field-test-player').set({displayName:'Test farmer'});
  await db.doc('users/other-player/fieldNotes/private').set({text:'Private'});
  for (let i=0;i<7;i++) await db.doc('users/field-test-player/fieldNotes/note'+i).set({text:'Note '+i});
  const accountExport = await exportCall({collection:'account'});
  assert.equal(accountExport.documents[0].data.displayName,'Test farmer');
  const page1 = await exportCall({collection:'fieldNotes', uid:'other-player'});
  assert.equal(page1.documents.length,5);
  assert.equal(page1.nextCursor,'note4');
  const page2 = await exportCall({collection:'fieldNotes',cursor:page1.nextCursor});
  assert.deepEqual(page2.documents.map(d=>d.id),['note5','note6']);
  assert.equal(page2.nextCursor,null);
  const other = await exportCall({collection:'fieldNotes'}, {uid:'other-player',token:{auth_time:Math.floor(Date.now()/1000)}});
  assert.deepEqual(other.documents.map(d=>d.id),['private']);
  const profile = await db.doc('users/field-test-player/careerProfiles/main').get();
  assert.equal(profile.data().cropsHarvested, 1);
  const ledger = await db.doc('users/field-test-player/coinLedger/field_' + session.sessionId).get();
  assert.equal(ledger.exists,true);
  const next = await start({kind:'patrol'});
  const patrol = patrolTrace(next.seed);
  await db.doc('users/field-test-player/fieldSessions/' + next.sessionId).update({startedAtMs:Date.now()-patrol.ticks*50-2000});
  const alert = await call(functions.finishVerifiedFieldMission, {sessionId:next.sessionId,trace:patrol.getTrace()});
  assert.equal(alert.profile.intrudersDeterred,2);
  assert.equal(alert.profile.cropsHarvested,1);
  const fixture = require('../../tests/fixtures/studio-starter.json');
  const designRef = db.doc('users/field-test-player/botDesigns/design_test');
  const design = { ownerId:auth.uid, designId:'design_test', blocksJson:JSON.stringify(fixture.blocks),
    graphJson:JSON.stringify(fixture.graph), totalMassKg:999999 };
  await assert.rejects(() => start({kind:'harvest',designId:'design_test',mode:'assist'}), /unavailable/);
  await designRef.set({ ...design, blocksJson:JSON.stringify([{...fixture.blocks[0],partId:'jetson_ai_core'}, ...fixture.blocks.slice(1)]) });
  await assert.rejects(() => start({kind:'harvest',designId:'design_test',mode:'assist'}), /unowned/);
  await designRef.set(design);
  const custom = await start({kind:'harvest',designId:'design_test',mode:'assist'});
  assert.equal(custom.robot.mode,'assist');
  assert.equal(custom.robot.revision.length,64);
  assert.equal(custom.robot.totalMassKg,undefined);
  const customField = harvestTrace(custom.seed, custom.robot);
  await designRef.set({ ...design, blocksJson:'[]' });
  await db.doc('users/field-test-player/fieldSessions/' + custom.sessionId).update({
    startedAtMs:Date.now()-customField.ticks*50-2000,
  });
  const customResult = await call(functions.finishVerifiedFieldMission, {sessionId:custom.sessionId,trace:customField.getTrace()});
  assert.equal(customResult.profile.cropsHarvested,2);
  await designRef.set(design);
  await designRef.set({ ...design, graphJson:JSON.stringify(fixture.routeGraph) });
  const program = await start({kind:'harvest',designId:'design_test',mode:'program'});
  assert.equal(program.robot.mode,'program');
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, {sessionId:program.sessionId,trace:[[1,1]]}), /Invalid field input/);
  const automated = new VerifiedField(program.seed,'harvest',physics,'tomato',undefined,program.robot);
  for (let i=0; i<6000 && !automated.getResult().eligible; i++) automated.step(16);
  assert.equal(automated.getResult().eligible,true);
  await db.doc('users/field-test-player/fieldSessions/' + program.sessionId).update({
    startedAtMs:Date.now()-automated.ticks*50-2000,
  });
  const automatedResult = await call(functions.finishVerifiedFieldMission, {sessionId:program.sessionId,trace:automated.getTrace()});
  assert.equal(automatedResult.profile.cropsHarvested,3);
  const expired = await start({kind:'harvest'});
  await db.doc('users/field-test-player/fieldSessions/' + expired.sessionId).update({expiresAtMs:Date.now()-1});
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, {sessionId:expired.sessionId,trace:[[16,1]]}), /expired/);
  const cancellable = await start({kind:'harvest'});
  await assert.rejects(() => call(functions.cancelVerifiedFieldMission, {sessionId:cancellable.sessionId}, {uid:'other-player',token:{email_verified:true}}), /not found/);
  assert.deepEqual(await call(functions.cancelVerifiedFieldMission, {sessionId:cancellable.sessionId}), {cancelled:true});
  assert.deepEqual(await call(functions.cancelVerifiedFieldMission, {sessionId:cancellable.sessionId}), {cancelled:true});
  await assert.rejects(() => call(functions.finishVerifiedFieldMission, {sessionId:cancellable.sessionId,trace:[[16,1]]}), /expired/);
  const replacement = await start({kind:'harvest'});
  assert.notEqual(replacement.sessionId,cancellable.sessionId);
  await assert.rejects(() => call(functions.cancelVerifiedFieldMission, {sessionId:session.sessionId}), /already verified/);
  const staleAuth={uid:'stale-crop-player',token:{email_verified:true}};
  await call(functions.applyCareerEconomyCommand,{command:'bootstrap'},staleAuth);
  const staleSession=await start({kind:'harvest'},staleAuth);
  const staleTrace=harvestTrace(staleSession.seed);
  await call(functions.applyCareerEconomyCommand,{command:'clear_crop',plotId:'north',actionId:require('node:crypto').randomUUID()},staleAuth);
  await prepareCrop(functions,staleAuth);
  await db.doc('users/stale-crop-player/fieldSessions/' + staleSession.sessionId).update({
    startedAtMs:Date.now()-staleTrace.ticks*50-2000,
  });
  await assert.rejects(() => call(functions.finishVerifiedFieldMission,{
    sessionId:staleSession.sessionId,trace:staleTrace.getTrace(),
  },staleAuth), /planted crop changed/);
  const staleProfile=(await db.doc('users/stale-crop-player/careerProfiles/main').get()).data();
  assert.equal(staleProfile.cropsHarvested,0);
  assert.ok(staleProfile.cropBatches.north);
  const response = await fetch('http://' + process.env.FIRESTORE_EMULATOR_HOST + '/v1/projects/' + process.env.GCLOUD_PROJECT + '/databases/(default)/documents/users/field-test-player/careerProfiles/main', {
    method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({fields:{coins:{integerValue:'999999'}}}),
  });
  assert.equal(response.status,403);
  console.log('Verified field emulator checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
