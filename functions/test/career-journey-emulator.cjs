const assert = require('node:assert/strict');
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith('demo-')) {
  throw new Error('Career journey requires the demo Firestore emulator.');
}
process.env.FIRESTORE_DATABASE_ID = '(default)';
const { getFirestore } = require('firebase-admin/firestore');
const { build } = require('../../node_modules/esbuild');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const functions = require('../index.cjs');
const { prepareCrop }=require('./crop-care-fixture.cjs');
const { VerifiedField, loadMechaCore } = require('../lib/verified-field.cjs');
const levels = require('../careerLevels.json');
const checks = require('../careerChecks.json');
const uid = 'full-career-test';
const auth = { uid, token: { email_verified: true } };
const call = (fn, data) => fn.run({ auth, data });
let action = 0;
const command = (name, data = {}) => call(functions.applyCareerEconomyCommand, {
  command: name, actionId: 'journey_action_' + String(++action).padStart(8, '0'), ...data
});

function solveHarvest(seed, physics, cropId = 'tomato', location = {plotId:'north',countryId:'bangladesh'}) {
  const f = new VerifiedField(seed, 'harvest', physics, cropId, location);
  const points = [{x:1.48,z:-.84},{x:1.48,z:.28},{x:-1.48,z:.28},{x:-1.48,z:.84},{x:1.48,z:.84}];
  let point = 0;
  for (let tick = 0; tick < 6000 && point < points.length && !f.getResult().eligible; tick++) {
    const e = f.engine, p = points[point], dx = p.x-e.x, dz = p.z-e.z;
    if (Math.hypot(dx,dz) < .045) { point++; continue; }
    const error = Math.atan2(Math.sin(Math.atan2(-dz,dx)-e.headingRad), Math.cos(Math.atan2(-dz,dx)-e.headingRad));
    const predicted = error - e.angularVelRadS * .1;
    const turn = Math.abs(predicted) > .045 ? (predicted > 0 ? 4 : 8) : 0;
    const forward = Math.abs(error) < .35 && e.linearVelMps < .3;
    f.step(turn | (forward ? 1 : 0) | 16);
  }
  assert.ok(f.getResult().eligible, 'Harvest route failed for seed ' + seed);
  return f;
}

function solvePatrol(seed, physics, location = {plotId:'north',countryId:'bangladesh'}) {
  const f = new VerifiedField(seed, 'patrol', physics, 'tomato', location);
  const t = f.patrolTargets;
  const points = [{x:t[0].x,z:t[0].z,alert:true},{x:-1.42,z:-1.05},{x:1.42,z:-1.05},
    {x:1.42,z:1.05},{x:t[1].x,z:t[1].z,alert:true}];
  let point = 0;
  for (let tick = 0; tick < 5900 && point < points.length; tick++) {
    const e = f.engine, p = points[point], dx = p.x-e.x, dz = p.z-e.z, distance = Math.hypot(dx,dz);
    if (p.alert && distance < .25) { for (let i=0;i<20;i++) f.step(16); point++; continue; }
    if (!p.alert && distance < .045) { point++; continue; }
    const desired = Math.atan2(-dz,dx), error = Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
    f.step(Math.abs(error) > .07 ? (error > 0 ? 4 : 8) : 1);
  }
  assert.ok(f.getResult().eligible, 'Patrol route failed for seed ' + seed);
  return f;
}

(async () => {
  // Use the actual editor's catalog and graph template for the journey.
  const bundle = await build({
    stdin: { contents: "export { SNAP_GRID_PART_LIST, getSnapGridPartMinStage } from './src/game/snapGridBuilderEngine'; export { LOGIC_GRAPH_TEMPLATES, auditCareerProgramGraph } from './src/game/botLogicGraphEngine';", resolveDir: resolve('.') },
    bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent'
  });
  const editor = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
  const graph = editor.LOGIC_GRAPH_TEMPLATES[1].build();
  assert.ok(editor.auditCareerProgramGraph(graph).validWireCount >= 3);
  const physics = await loadMechaCore(readFileSync('functions/lib/mechacore-v3.wasm'));
  const db = getFirestore(undefined, '(default)');
  const profileRef = db.doc('users/' + uid + '/careerProfiles/main');
  let profile = (await command('bootstrap')).profile;
  const starter = editor.SNAP_GRID_PART_LIST.filter(p => p.starterUnlocked).map(p => p.id);
  assert.deepEqual([...profile.unlockedParts].sort(), starter.sort(), 'Starter catalog mismatch');
  const designId = 'journey_design';
  // This fixture represents the graph saved by the editor's cloud sync.
  await db.doc('users/' + uid + '/botDesigns/' + designId).set({ ownerId: uid, graphJson: JSON.stringify(graph) });
  let missions = 0;
  const harvestedCrops = new Set();
  async function work(kind = 'harvest', cropId = 'tomato', plotId = 'north') {
    // Advance the emulator's daily quota clock without altering career progress.
    if (missions > 0 && missions % 20 === 0) {
      await profileRef.update({ verifiedFieldDay: '2000-01-01', fieldStartDay: '2000-01-01' });
    }
    if (kind==='harvest') await prepareCrop(functions,auth,cropId,plotId);
    const session = await call(functions.startVerifiedFieldMission, { kind, cropId, plotId });
    const location = { plotId: session.plotId, countryId: session.countryId };
    const field = kind === 'harvest' ? solveHarvest(session.seed, physics, cropId, location) : solvePatrol(session.seed, physics, location);
    await db.doc('users/' + uid + '/fieldSessions/' + session.sessionId).update({
      startedAtMs: Date.now() - field.ticks * 50 - 2000
    });
    profile = (await call(functions.finishVerifiedFieldMission, { sessionId: session.sessionId, trace: field.getTrace() })).profile;
    missions++;
    if (kind === 'harvest') {
      harvestedCrops.add(cropId);
      assert.ok(profile.cropInventory[cropId] >= 1, 'Verified harvest must credit the selected crop');
      profile = (await command('sell_crop', { cropId })).profile;
    }
  }
  async function settleMonth() {
    const before = profile;
    const settlement = await command('settle_month');
    const bill = settlement.breakdown;
    assert.equal(settlement.profile.farmMonth, before.farmMonth + 1);
    if (before.countryId === 'india') {
      const plots = [1, 2, 4, 8, 12][before.farmStage - 1];
      assert.equal(bill.laborFc, Math.round(1.5 * plots * 30));
      assert.equal(bill.waterFc, Math.round(1.2 * plots * 30));
      assert.equal(bill.salesTaxFc, Math.round(before.monthlySalesFc * .05));
      assert.equal(bill.landLeaseFc, 30 * plots);
    }
    profile = settlement.profile;
  }
  async function buy(id) { profile = (await command('buy_part', { partId: id })).profile; }
  const stages = {
    2: {cost:180,weeds:12,harvests:3,intruders:0},
    3: {cost:420,weeds:35,harvests:10,intruders:0},
    4: {cost:920,weeds:75,harvests:24,intruders:2},
    5: {cost:1850,weeds:140,harvests:45,intruders:5}
  };
  await assert.rejects(() => command('advance_level', { designId }), /Stage|weed|Harvest|Sell/);
  await assert.rejects(() => call(functions.startVerifiedFieldMission, { kind: 'harvest', cropId: 'strawberry' }), /Stage 5/);
  await assert.rejects(() => call(functions.startVerifiedFieldMission, { kind: 'harvest', cropId: 'unknown' }), /Unknown field crop/);
  await assert.rejects(() => call(functions.startVerifiedFieldMission, { plotId: 'far_north' }), /Stage 5/);
  await assert.rejects(() => call(functions.startVerifiedFieldMission, { plotId: 'invalid' }), /Unknown field plot/);
  for (const level of levels.slice(1)) {
    while (profile.farmStage < level.requiredFarmStage) {
      const stage = stages[profile.farmStage + 1];
      let guard = 0;
      while (profile.weedsCleared < stage.weeds || profile.cropsHarvested < stage.harvests ||
        profile.intrudersDeterred < stage.intruders || profile.coins < stage.cost) {
        assert.ok(++guard < 100, 'Stage work did not converge');
        await work(profile.intrudersDeterred < stage.intruders ? 'patrol' : 'harvest');
      }
      profile = (await command('unlock_stage')).profile;
      if (profile.farmStage === 3) {
        profile = (await command('set_country', { countryId: 'india' })).profile;
      }
      const crops = require('../cropCatalog.json').filter(c => c.minStage === profile.farmStage);
      const plots = require('../fieldPlots.json').filter(p => p.minStage === profile.farmStage);
      for (const [i, plot] of plots.entries()) {
        await work('harvest', crops[i % crops.length].id, plot.id);
      }
      for (const crop of crops) {
        if (!harvestedCrops.has(crop.id)) await work('harvest', crop.id, plots[0].id);
      }
      if (profile.farmStage === 3) await settleMonth();
    }
    const required = level.requiredPartId;
    const purchases = [];
    if (required && !profile.unlockedParts.includes(required)) purchases.push(editor.SNAP_GRID_PART_LIST.find(p => p.id === required));
    const extraNeeded = Math.max(0, level.extraParts - (profile.unlockedParts.length - starter.length) - purchases.length);
    purchases.push(...editor.SNAP_GRID_PART_LIST.filter(p => !profile.unlockedParts.includes(p.id) &&
      p.id !== required && editor.getSnapGridPartMinStage(p.id) <= profile.farmStage)
      .sort((a,b) => a.costFc-b.costFc).slice(0, extraNeeded));
    assert.ok(purchases.every(Boolean), 'Required part missing from catalog');
    const cashNeeded = level.cashReserveFc + purchases.reduce((sum,p) => sum+p.costFc,0);
    let guard = 0;
    while (profile.weedsCleared < level.weeds || profile.cropsHarvested < level.harvests ||
      profile.totalCropSalesFc < level.cropSalesFc || profile.totalCoinsEarned < level.lifetimeEarningsFc ||
      profile.coins < cashNeeded) {
      assert.ok(++guard < 150, 'Career work did not converge at level ' + level.level);
      await work();
    }
    for (const part of purchases) await buy(part.id);
    if (level.programWires > 0 && profile.careerLevel === 6) {
      await assert.rejects(() => command('advance_level', { designId: 'missing_design' }), /connection|Robot Studio/);
    }
    const check=checks.find(c=>c.level===level.level);
    assert.ok(check);
    if (level.level===2) {
      await assert.rejects(()=>command('advance_level',{designId}),/knowledge check/);
      await assert.rejects(()=>command('answer_career_check',{levelId:'3',answerId:check.correctId}),/correct answer/);
      await assert.rejects(()=>command('answer_career_check',{levelId:'2',answerId:check.answers.find(a=>a.id!==check.correctId).id}),/correct answer/);
    }
    profile=(await command('answer_career_check',{levelId:String(level.level),answerId:check.correctId})).profile;
    assert.ok(profile.passedCareerChecks.includes(level.level));
    profile = (await command('advance_level', { designId })).profile;
    assert.equal(profile.careerLevel, level.level);
    console.log('Career level', level.level, 'stage', profile.farmStage, 'harvests', profile.cropsHarvested, 'balance', profile.coins);
  }
  assert.equal(profile.careerLevel, 10);
  assert.equal(profile.passedCareerChecks.length,9);
  assert.equal(profile.farmStage, 5);
  assert.ok(profile.unlockedParts.length >= starter.length + 10);
  assert.equal(harvestedCrops.size, require('../cropCatalog.json').length);
  await settleMonth();
  await assert.rejects(() => command('advance_level', { designId }), /All ten/);
  console.log('Full cloud career journey passed with', missions, 'verified missions.');
})().catch(error => { console.error(error); process.exitCode = 1; });
