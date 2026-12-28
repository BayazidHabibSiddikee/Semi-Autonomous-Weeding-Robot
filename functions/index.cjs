const { initializeApp, getApps } = require('firebase-admin/app');
const { FieldValue, Timestamp, getFirestore } = require('firebase-admin/firestore');
const { defineString } = require('firebase-functions/params');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { randomInt, randomUUID, createHash } = require('node:crypto');
const { VERIFIED_FIELD_VERSION, VERIFIED_FIELD_STEP_MS, validateFieldTrace, replayVerifiedField, validateVerifiedRobot, loadMechaCore } = require('./lib/verified-field.cjs');
const FIELD_PLOTS = Object.fromEntries(require('./fieldPlots.json').map(plot => [plot.id, plot]));
const FIELD_SOILS = require('./fieldSoils.json');
const CROP_CATALOG = require('./cropCatalog.json');
const CAREER_LEVEL_DATA = require('./careerLevels.json');
const CAREER_GRAPH_PORTS = require('./careerGraphPorts.json');
const cropGrowth = require('./cropGrowth.mjs');
const { FARM_BUDGET_RATES, calculateFarmBill } = require('./farmBudget.mjs');
const { cloudCropPrice } = require('./cropPricing.mjs');
const CAREER_CHECKS = Object.fromEntries(require('./careerChecks.json').map(check=>[check.level,check]));

if (getApps().length === 0) initializeApp();
const databaseIdParam = defineString('FIRESTORE_DATABASE_ID');
let cachedDb;
let fieldPhysicsPromise;
function getFieldPhysics() {
  if (!fieldPhysicsPromise) {
    fieldPhysicsPromise = loadMechaCore(readFileSync(path.join(__dirname, 'lib/mechacore-v3.wasm')))
      .catch(error => { fieldPhysicsPromise = undefined; throw error; });
  }
  return fieldPhysicsPromise;
}

function db() {
  if (!cachedDb) cachedDb = getFirestore(undefined, databaseIdParam.value());
  return cachedDb;
}

const STARTER_PARTS = [
  'chassis_core_hub', 'frame_beam_1u', 'powered_axle', 'field_wheel_std',
  'battery_pack_24v', 'esp32_controller', 'opencv_stereo_cam', 'laser_zapper_head',
];
const PARTS = {
  chassis_core_hub: { cost: 0, minStage: 1 }, frame_beam_1u: { cost: 0, minStage: 1 },
  armored_bumper: { cost: 40, minStage: 2 }, sensor_mast_tall: { cost: 50, minStage: 2 },
  powered_axle: { cost: 0, minStage: 1 }, steering_hinge: { cost: 65, minStage: 2 },
  tool_arm_hinge: { cost: 85, minStage: 2 }, field_wheel_std: { cost: 0, minStage: 1 },
  mud_cleat_wheel: { cost: 75, minStage: 2 }, heavy_track_pod: { cost: 165, minStage: 3 },
  battery_pack_24v: { cost: 0, minStage: 2 }, battery_pack_48v: { cost: 150, minStage: 3 },
  solar_panel_wing: { cost: 120, minStage: 2 }, esp32_controller: { cost: 0, minStage: 1 },
  jetson_ai_core: { cost: 210, minStage: 4 }, opencv_stereo_cam: { cost: 0, minStage: 2 },
  lidar_360_unit: { cost: 140, minStage: 3 }, surveillance_dome: { cost: 130, minStage: 5 },
  soil_probe_sensor: { cost: 95, minStage: 3 }, laser_zapper_head: { cost: 0, minStage: 1 },
  irrigation_pump_nozzle: { cost: 115, minStage: 2 }, crop_harvester_scoop: { cost: 155, minStage: 3 },
  deterrent_horn_beacon: { cost: 90, minStage: 2 },
};
const SUPPLIES = {
  seeds: { cost: 45, qty: 20 }, water: { cost: 35, qty: 250 }, repair: { cost: 30, qty: 1 },
};
const CROPS = Object.fromEntries(CROP_CATALOG.map(crop => [crop.id, crop]));
const COUNTRIES = FARM_BUDGET_RATES;
const STAGES = require('./farmStages.json');
const CAREER_LEVELS = Object.fromEntries(CAREER_LEVEL_DATA.map((level) => [level.level, {
  stage: level.requiredFarmStage, weeds: level.weeds, harvests: level.harvests,
  sales: level.cropSalesFc, cash: level.cashReserveFc, earned: level.lifetimeEarningsFc,
  extraParts: level.extraParts, part: level.requiredPartId ?? null,
  wires: level.programWires, reward: level.rewardFc,
}]));

function auditCareerGraph(graph) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.wires)) return { validWireCount: 0, hasSensorToActuatorPath: false };
  const nodes = new Map(graph.nodes.filter((n) => n && typeof n.id === 'string' && CAREER_GRAPH_PORTS[n.kind]).map((n) => [n.id, n]));
  const edges = new Map();
  const seen = new Set();
  let validWireCount = 0;
  for (const wire of graph.wires) {
    const from = nodes.get(wire?.fromNodeId);
    const to = nodes.get(wire?.toNodeId);
    if (!from || !to || from.id === to.id) continue;
    const fromPortType = CAREER_GRAPH_PORTS[from.kind].outputs[wire.fromPortId];
    const toPortType = CAREER_GRAPH_PORTS[to.kind].inputs[wire.toPortId];
    if (!fromPortType || !toPortType || fromPortType !== toPortType) continue;
    const key = `${from.id}:${wire.fromPortId}->${to.id}:${wire.toPortId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    validWireCount += 1;
    const next = edges.get(from.id) ?? [];
    next.push(to.id);
    edges.set(from.id, next);
  }
  const queue = [...nodes.values()].filter((node) => node.kind.startsWith('sensor_')).map((node) => node.id);
  const visited = new Set();
  while (queue.length) {
    const id = queue.shift();
    if (nodes.get(id)?.kind.startsWith('act_')) return { validWireCount, hasSensorToActuatorPath: true };
    if (visited.has(id)) continue;
    visited.add(id);
    for (const target of edges.get(id) ?? []) if (!visited.has(target)) queue.push(target);
  }
  return { validWireCount, hasSensorToActuatorPath: false };
}
const REGIONS = { temperate: 0, himalayan: 120, tropical: 140, arid: 160 };
const CONTRACTS = [
  { id: 'contract_first_clean_row', minStage: 1, metric: 'weedsCleared', target: 12, reward: 110, title: 'Starter Plot Weed Sweep' },
  { id: 'contract_first_harvest_crate', minStage: 1, metric: 'cropsSold', target: 3, reward: 135, title: 'First Market Harvest' },
  { id: 'contract_homestead_expansion', minStage: 2, metric: 'weedsCleared', target: 35, reward: 220, title: 'Homestead Precision Quota' },
  { id: 'contract_border_guard', minStage: 3, metric: 'intrudersDeterred', target: 2, reward: 260, title: 'Perimeter Snatch Deterrence' },
  { id: 'contract_commercial_supply', minStage: 4, metric: 'cropsHarvested', target: 24, reward: 480, title: 'Regional Co-op Supply' },
];
const CROP_IDS = Object.keys(CROPS);
const REGION_IDS = Object.keys(REGIONS);

async function requirePlayer(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to use cloud career saves.');
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'Verify your email before using cloud career saves.');
  }
  const uid = request.auth.uid;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new HttpsError('invalid-argument', 'Unsupported account ID.');
  if ((await db().doc(`privacyDeletionLocks/${uid}`).get()).exists) {
    throw new HttpsError('failed-precondition', 'This account is pending deletion.');
  }
  return uid;
}

function cleanActionId(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(value) ||
      /^(reward_|field_|tx_starter_)/.test(value)) {
    throw new HttpsError('invalid-argument', 'A unique action ID is required.');
  }
  return value;
}

const COMMAND_FIELDS = {
  buy_part: ['partId'], buy_supply: ['kind'], sell_crop: ['cropId'], set_country: ['countryId'],
  unlock_stage: [], advance_level: ['designId'], settle_month: [], establish_region: ['regionId'],
  plant_crop: ['plotId','cropId'], water_crop: ['plotId','litres'], clear_crop: ['plotId'], nursery_rescue: ['plotId'],
  answer_career_check: ['levelId','answerId'],
};
const COMMANDS_PER_MINUTE = 240;
function commandFingerprint(command, input) {
  const fields = COMMAND_FIELDS[command];
  if (!fields) throw new HttpsError('invalid-argument', 'Unsupported economy command.');
  const values = fields.map(field => {
    const value = input[field];
    if (value == null) return null;
    if (field === 'litres') {
      if (!Number.isSafeInteger(value) || value<1 || value>40) throw new HttpsError('invalid-argument','Invalid water amount.');
      return value;
    }
    if (typeof value !== 'string' || value.length > 128) throw new HttpsError('invalid-argument', 'Invalid command parameter.');
    return value;
  });
  return createHash('sha256').update(JSON.stringify([command, ...values])).digest('hex');
}

function defaultProfile(uid) {
  return {
    ownerId: uid,
    economySchemaVersion: 2,
    coins: 350,
    totalCoinsEarned: 350,
    farmStage: 1,
    careerLevel: 1,
    passedCareerChecks: [],
    activeRegion: 'temperate',
    countryId: 'bangladesh',
    farmMonth: 1,
    produceCrates: 0,
    cropInventory: Object.fromEntries(CROP_IDS.map((id) => [id, 0])),
    monthlySalesFc: 0,
    totalCropSalesFc: 0,
    expenseArrearsFc: 0,
    activeSeason: 'spring',
    weedsCleared: 0,
    cropsHarvested: 0,
    cropsSold: 0,
    intrudersDeterred: 0,
    seedsStock: 24,
    waterReserveL: 450,
    cropBatches: {},
    unlockedParts: STARTER_PARTS,
    claimedRewardIds: ['starter_grant_v1', 'established_farm_temperate'],
    activeBotDesignId: 'design_starter_mk1',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

function publicProfile(profile) {
  const result = { ...profile };
  delete result.createdAt;
  delete result.updatedAt;
  delete result.commandRateWindow;
  delete result.commandRateCount;
  return result;
}

function requireV2Profile(profile) {
  if (profile.economySchemaVersion !== 2) {
    throw new HttpsError(
      'failed-precondition',
      'This cloud save predates the secure economy. Keep your local save and contact support before migrating it.'
    );
  }
}

function ledgerDoc(uid, actionId) {
  return db().doc(`users/${uid}/coinLedger/${actionId}`);
}

function makeLedger(uid, actionId, kind, delta, balance, summary) {
  return {
    ownerId: uid,
    txId: actionId,
    kind,
    deltaCoins: delta,
    balanceAfter: balance,
    summary: summary.slice(0, 120),
    createdAt: FieldValue.serverTimestamp(),
  };
}

function applyEligibleContracts(uid, profile, ledgerWrites) {
  for (const contract of CONTRACTS) {
    const rewardId = `contract_${contract.id}`;
    if (profile.farmStage < contract.minStage || profile.claimedRewardIds.includes(rewardId)) continue;
    if (profile[contract.metric] < contract.target) continue;
    const txId = `reward_${contract.id}`;
    const delta = contract.reward;
    profile.coins += delta;
    profile.totalCoinsEarned += delta;
    profile.claimedRewardIds = [...profile.claimedRewardIds.slice(-119), rewardId];
    ledgerWrites.push({
      ref: ledgerDoc(uid, txId),
      data: makeLedger(uid, txId, 'contract_reward', delta, profile.coins, `Contract completed: ${contract.title}`),
    });
  }
}

exports.applyCareerEconomyCommand = onCall(
  { region: 'us-central1', maxInstances: 20, enforceAppCheck: true },
  async (request) => {
    const uid = await requirePlayer(request);
    const input = request.data && typeof request.data === 'object' ? request.data : {};
    const command = input.command;
    const actionId = command === 'bootstrap' ? null : cleanActionId(input.actionId);
    const profileRef = db().doc(`users/${uid}/careerProfiles/main`);

    if (command === 'bootstrap') {
      return db().runTransaction(async (tx) => {
        const existing = await tx.get(profileRef);
        if (existing.exists) {
          const profile = existing.data();
          requireV2Profile(profile);
          return { profile: publicProfile(profile), created: false };
        }
        const profile = defaultProfile(uid);
        tx.create(profileRef, profile);
        const starterLedger = ledgerDoc(uid, 'tx_starter_grant_v1');
        tx.create(starterLedger, makeLedger(uid, 'tx_starter_grant_v1', 'starter_grant', 350, 350, 'Secure starter Farm Coin grant'));
        return { profile: publicProfile(profile), created: true };
      });
    }

    const supportedCommands = [
      'buy_part', 'buy_supply', 'sell_crop', 'set_country',
      'unlock_stage', 'advance_level', 'settle_month', 'establish_region',
      'plant_crop', 'water_crop', 'clear_crop', 'nursery_rescue',
      'answer_career_check',
    ];
    if (!supportedCommands.includes(command)) {
      throw new HttpsError('invalid-argument', 'Unsupported economy command.');
    }

    const fingerprint = commandFingerprint(command, input);
    const txRef = ledgerDoc(uid, actionId);
    return db().runTransaction(async (tx) => {
      const [profileSnap, ledgerSnap] = await Promise.all([tx.get(profileRef), tx.get(txRef)]);
      if (!profileSnap.exists) throw new HttpsError('failed-precondition', 'Create a cloud career before using the market.');
      const profile = profileSnap.data();
      requireV2Profile(profile);
      if (ledgerSnap.exists) {
        const primary = ledgerSnap.data();
        if (primary.requestFingerprint && primary.requestFingerprint !== fingerprint) {
          throw new HttpsError('failed-precondition', 'This action ID belongs to a different command.');
        }
        const relatedIds = Array.isArray(primary.relatedTxIds) ? primary.relatedTxIds.slice(0, 8) : [];
        const relatedSnaps = await Promise.all(relatedIds.map((id) => tx.get(ledgerDoc(uid, String(id)))));
        const entryFrom = (entry) => ({
          txId: entry.txId,
          kind: entry.kind,
          deltaCoins: entry.deltaCoins,
          balanceAfter: entry.balanceAfter,
          summary: entry.summary,
        });
        return {
          profile: publicProfile(profile),
          duplicate: true,
          deltaCoins: primary.deltaCoins,
          summary: primary.summary,
          ledgerEntries: [entryFrom(primary), ...relatedSnaps.filter((snap) => snap.exists).map((snap) => entryFrom(snap.data()))],
        };
      }

      let delta = 0;
      let kind = '';
      let summary = '';
      let resultMeta = {};
      const contractLedger = [];
      const window = Math.floor(Date.now() / 60000);
      const count = profile.commandRateWindow === window ? (profile.commandRateCount ?? 0) : 0;
      if (count >= COMMANDS_PER_MINUTE) throw new HttpsError('resource-exhausted', 'Too many market actions. Try again next minute.');
      const next = { ...profile, commandRateWindow: window, commandRateCount: count + 1,
        cropInventory: { ...profile.cropInventory }, unlockedParts: [...profile.unlockedParts] };

      if (command==='answer_career_check') {
        const level=Number(next.careerLevel)+1;
        const check=CAREER_CHECKS[level];
        if (!check || input.levelId!==String(level) || input.answerId!==check.correctId) {
          throw new HttpsError('failed-precondition','Choose the correct answer for the next career level.');
        }
        const passed=Array.isArray(next.passedCareerChecks) ? next.passedCareerChecks : [];
        if (passed.includes(level)) throw new HttpsError('already-exists','This knowledge check is already complete.');
        next.passedCareerChecks=[...passed,level];
        kind='career_check';
        summary='Completed knowledge check for Career Level '+level;
      } else if (['plant_crop','water_crop','clear_crop','nursery_rescue'].includes(command)) {
        const plot=typeof input.plotId === 'string' && Object.hasOwn(FIELD_PLOTS,input.plotId) ? FIELD_PLOTS[input.plotId] : null;
        try {
          Object.assign(next,cropGrowth.applyCropCare(profile,input,{
            stage:profile.farmStage,countryId:profile.countryId,validPlot:Boolean(plot && plot.minStage<=profile.farmStage),actionId
          }));
        } catch (error) { throw new HttpsError('failed-precondition',error.message); }
        kind='crop_care';
        summary=command==='plant_crop' ? 'Planted '+input.cropId+' at '+input.plotId :
          command==='water_crop' ? 'Watered '+input.plotId : command==='clear_crop' ? 'Cleared '+input.plotId : 'Recovered starter nursery supplies';
      } else if (command === 'buy_part') {
        if (typeof input.partId !== 'string' || !Object.hasOwn(PARTS, input.partId)) {
          throw new HttpsError('invalid-argument', 'Unknown engineering part.');
        }
        const part = PARTS[input.partId];
        if (next.unlockedParts.includes(input.partId)) throw new HttpsError('already-exists', 'This part is already unlocked.');
        if (next.farmStage < part.minStage) throw new HttpsError('failed-precondition', `This part unlocks at Farm Stage ${part.minStage}.`);
        delta = -part.cost;
        if (next.coins < part.cost) throw new HttpsError('failed-precondition', `Need ${part.cost} FC; current balance is ${next.coins} FC.`);
        next.coins += delta;
        next.unlockedParts = [...next.unlockedParts, input.partId].slice(0, 64);
        kind = 'part_purchase';
        summary = `Unlocked ${input.partId}`;
      } else if (command === 'buy_supply') {
        if (typeof input.kind !== 'string' || !Object.hasOwn(SUPPLIES, input.kind)) {
          throw new HttpsError('invalid-argument', 'Unknown supply.');
        }
        const supply = SUPPLIES[input.kind];
        if (next.coins < supply.cost) throw new HttpsError('failed-precondition', `Need ${supply.cost} FC; current balance is ${next.coins} FC.`);
        delta = -supply.cost;
        next.coins += delta;
        if (input.kind === 'seeds') next.seedsStock += supply.qty;
        if (input.kind === 'water') next.waterReserveL += supply.qty;
        kind = input.kind === 'repair' ? 'repair' : 'supply_purchase';
        summary = `Purchased ${input.kind} supplies`;
      } else if (command === 'sell_crop') {
        if (typeof input.cropId !== 'string' || !Object.hasOwn(CROPS, input.cropId)) {
          throw new HttpsError('invalid-argument', 'Unknown crop.');
        }
        const quote = CROPS[input.cropId];
        const price=cloudCropPrice(quote.base,quote.demand,next.countryId);
        if (price===null) throw new HttpsError('failed-precondition', 'The farm country is invalid.');
        if ((next.cropInventory[input.cropId] ?? 0) < 1 || next.produceCrates < 1) {
          throw new HttpsError('failed-precondition', 'Harvest this crop before selling it.');
        }
        delta = price;
        next.cropInventory[input.cropId] -= 1;
        next.produceCrates -= 1;
        next.coins += price;
        next.totalCoinsEarned += price;
        next.monthlySalesFc += price;
        next.totalCropSalesFc += price;
        next.cropsSold += 1;
        kind = 'crop_sale';
        summary = `Sold one ${input.cropId} crate`;
        applyEligibleContracts(uid, next, contractLedger);
      } else if (command === 'set_country') {
        if (typeof input.countryId !== 'string' || !Object.hasOwn(COUNTRIES, input.countryId)) {
          throw new HttpsError('invalid-argument', 'Unknown farm country.');
        }
        next.countryId = input.countryId;
        kind = 'stage_unlock';
        summary = `Selected ${input.countryId} farm economy`;
      } else if (command === 'unlock_stage') {
        const nextStage = Number(next.farmStage) + 1;
        const stage = STAGES[nextStage];
        if (!stage) throw new HttpsError('failed-precondition', 'All farm stages are already unlocked.');
        const unmet = [
          [next.careerLevel >= stage.level, `Complete Career Level ${stage.level}.`],
          [next.weedsCleared >= stage.weeds, `Clear ${stage.weeds - next.weedsCleared} more weeds.`],
          [next.cropsHarvested >= stage.harvests, `Harvest ${stage.harvests - next.cropsHarvested} more crates.`],
          [next.intrudersDeterred >= stage.intruders, `Deter ${stage.intruders - next.intrudersDeterred} more intruders.`],
          [next.coins >= stage.cost, `Need ${stage.cost} FC; current balance is ${next.coins} FC.`],
        ].find(([passed]) => !passed);
        if (unmet) throw new HttpsError('failed-precondition', unmet[1]);
        next.farmStage = nextStage;
        next.coins += stage.bonus - stage.cost;
        next.totalCoinsEarned += stage.bonus;
        delta = stage.bonus - stage.cost;
        kind = 'stage_unlock';
        summary = `Unlocked Farm Stage ${nextStage} (deed ${stage.cost} FC; grant ${stage.bonus} FC)`;
        resultMeta.unlockedStage = nextStage;
      } else if (command === 'advance_level') {
        const nextLevel = Number(next.careerLevel) + 1;
        const level = CAREER_LEVELS[nextLevel];
        if (!level) throw new HttpsError('failed-precondition', 'All ten career levels are complete.');
        const starterCount = STARTER_PARTS.length;
        const designId = typeof input.designId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(input.designId)
          ? input.designId
          : next.activeBotDesignId;
        const designRef = db().doc(`users/${uid}/botDesigns/${designId}`);
        const designSnap = await tx.get(designRef);
        let graphAudit = { validWireCount: 0, hasSensorToActuatorPath: false };
        if (designSnap.exists && designSnap.data().ownerId === uid) {
          try {
            const graph = JSON.parse(String(designSnap.data().graphJson ?? '{}'));
            graphAudit = auditCareerGraph(graph);
          } catch {
            graphAudit = { validWireCount: 0, hasSensorToActuatorPath: false };
          }
        }
        const unmet = [
          [next.farmStage >= level.stage, `Unlock Farm Stage ${level.stage}.`],
          [next.weedsCleared >= level.weeds, `Clear ${level.weeds - next.weedsCleared} more weeds.`],
          [next.cropsHarvested >= level.harvests, `Harvest ${level.harvests - next.cropsHarvested} more crates.`],
          [next.totalCropSalesFc >= level.sales, `Sell ${Math.max(0, level.sales - next.totalCropSalesFc)} more FC of produce.`],
          [next.coins >= level.cash, `Keep ${level.cash} FC in reserve.`],
          [next.totalCoinsEarned >= level.earned, `Earn ${level.earned - next.totalCoinsEarned} more FC over your career.`],
          [Math.max(0, next.unlockedParts.length - starterCount) >= level.extraParts, `Buy ${level.extraParts} additional part(s).`],
          [!level.part || next.unlockedParts.includes(level.part), `Unlock ${level.part ?? 'the required part'}.`],
          [graphAudit.validWireCount >= level.wires && (level.wires === 0 || graphAudit.hasSensorToActuatorPath), `Create ${level.wires} valid Robot Studio connection(s) linking a sensor to an actuator.`],
          [Array.isArray(next.passedCareerChecks) && next.passedCareerChecks.includes(nextLevel), 'Complete the knowledge check for this level.'],
        ].find(([passed]) => !passed);
        if (unmet) throw new HttpsError('failed-precondition', unmet[1]);
        if (level.wires > 0 && (!designSnap.exists || designSnap.data().ownerId !== uid)) {
          throw new HttpsError('failed-precondition', 'Save your selected robot design to cloud before advancing this level.');
        }
        next.careerLevel = nextLevel;
        if (designSnap.exists && designSnap.data().ownerId === uid) next.activeBotDesignId = designId;
        next.coins += level.reward;
        next.totalCoinsEarned += level.reward;
        delta = level.reward;
        kind = 'career_level_reward';
        summary = `Completed Career Level ${nextLevel}`;
        resultMeta.level = nextLevel;
      } else if (command === 'settle_month') {
        const plots = [1, 2, 4, 8, 12][Math.max(0, Math.min(4, next.farmStage - 1))];
        const { totalDueFc:due, ...bill } = calculateFarmBill(next.countryId,plots,next.monthlySalesFc,
          next.unlockedParts.length,next.expenseArrearsFc);
        const paid = Math.min(next.coins, due);
        const month = next.farmMonth;
        next.coins -= paid;
        next.expenseArrearsFc = due - paid;
        next.monthlySalesFc = 0;
        next.farmMonth += 1;
        delta = -paid;
        kind = 'farm_expense';
        summary = `Month ${month} bills: ${paid} FC paid, ${due - paid} FC outstanding`;
        resultMeta = { month, paidFc: paid, outstandingFc: due - paid, breakdown: bill };
      } else if (command === 'establish_region') {
        if (typeof input.regionId !== 'string' || !Object.hasOwn(REGIONS, input.regionId)) {
          throw new HttpsError('invalid-argument', 'Unknown agricultural region.');
        }
        const regionId = input.regionId;
        const token = `established_farm_${regionId}`;
        const alreadyEstablished = next.claimedRewardIds.includes(token) || regionId === 'temperate';
        const cost = alreadyEstablished ? 0 : REGIONS[regionId];
        if (next.coins < cost) throw new HttpsError('failed-precondition', `Need ${cost} FC; current balance is ${next.coins} FC.`);
        next.coins -= cost;
        next.activeRegion = regionId;
        if (!alreadyEstablished) next.claimedRewardIds = [...next.claimedRewardIds.slice(-119), token];
        delta = -cost;
        kind = 'stage_unlock';
        summary = alreadyEstablished ? `Selected ${regionId} region` : `Established farm in ${regionId}`;
        resultMeta = { regionId, alreadyEstablished, costFc: cost };
      }

      next.updatedAt = FieldValue.serverTimestamp();
      tx.update(profileRef, next);
      const contractBonus = contractLedger.reduce((sum, item) => sum + Number(item.data.deltaCoins), 0);
      const primaryLedgerEntry = makeLedger(uid, actionId, kind, delta, next.coins - contractBonus, summary);
      primaryLedgerEntry.requestFingerprint = fingerprint;
      primaryLedgerEntry.relatedTxIds = contractLedger.map((item) => item.data.txId);
      tx.create(txRef, primaryLedgerEntry);
      for (const item of contractLedger) tx.create(item.ref, item.data);
      return {
        profile: publicProfile(next), deltaCoins: delta, summary,
        ledgerEntries: [
          { txId: actionId, kind, deltaCoins: delta, balanceAfter: next.coins - contractBonus, summary },
          ...contractLedger.map(({ data }) => ({
            txId: data.txId,
            kind: data.kind,
            deltaCoins: data.deltaCoins,
            balanceAfter: data.balanceAfter,
            summary: data.summary,
          })),
        ],
        ...resultMeta,
      };
    });
  }
);

const FIELD_SESSION_MS = 15 * 60 * 1000;
const DAILY_FIELD_LIMIT = 24;
const DAILY_FIELD_START_LIMIT = 48;
const fieldOptions = { region: 'us-central1', maxInstances: 20, enforceAppCheck: true };

function fieldDay(now) { return new Date(now).toISOString().slice(0, 10); }

exports.startVerifiedFieldMission = onCall(fieldOptions, async (request) => {
  const uid = await requirePlayer(request);
  const kind = request.data?.kind ?? 'harvest';
  const cropId = request.data?.cropId ?? 'tomato';
  const plotId = request.data?.plotId ?? 'north';
  const designId = request.data?.designId ?? null;
  const mode = request.data?.mode ?? 'manual';
  if ((designId !== null && (typeof designId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(designId) || ['__proto__','prototype','constructor'].includes(designId))) ||
      !['manual','assist','program'].includes(mode) || (!designId && mode !== 'manual')) throw new HttpsError('invalid-argument', 'Invalid robot selection.');
  if (kind !== 'harvest' && kind !== 'patrol') throw new HttpsError('invalid-argument', 'Unknown field mission.');
  if (typeof cropId !== 'string' || !Object.hasOwn(CROPS, cropId) || (kind === 'patrol' && cropId !== 'tomato')) {
    throw new HttpsError('invalid-argument', 'Unknown field crop.');
  }
  if (typeof plotId !== 'string' || !Object.hasOwn(FIELD_PLOTS, plotId)) {
    throw new HttpsError('invalid-argument', 'Unknown field plot.');
  }
  const profileRef = db().doc(`users/${uid}/careerProfiles/main`);
  const activeRef = db().doc(`users/${uid}/fieldSessionState/active`);
  return db().runTransaction(async (tx) => {
    const [profileSnap, activeSnap] = await Promise.all([tx.get(profileRef), tx.get(activeRef)]);
    if (!profileSnap.exists) throw new HttpsError('failed-precondition', 'Create a cloud career first.');
    const profile = profileSnap.data();
    requireV2Profile(profile);
    if (profile.farmStage < FIELD_PLOTS[plotId].minStage) {
      throw new HttpsError('failed-precondition', `Unlock Farm Stage ${FIELD_PLOTS[plotId].minStage} for this plot.`);
    }
    if (!Object.hasOwn(FIELD_SOILS, profile.countryId)) throw new HttpsError('failed-precondition', 'Invalid farm country.');
    if (profile.farmStage < CROPS[cropId].minStage) {
      throw new HttpsError('failed-precondition', `Unlock Farm Stage ${CROPS[cropId].minStage} for this crop.`);
    }
    const cropBatch=kind==='harvest' ? profile.cropBatches?.[plotId] : null;
    if (kind==='harvest' && (!cropBatch || cropBatch.cropId!==cropId || !cropGrowth.isCropReady(cropBatch))) {
      throw new HttpsError('failed-precondition','Plant and water a mature crop on this plot before harvesting.');
    }
    const now = Date.now();
    if (profile.verifiedFieldDay === fieldDay(now) && (profile.verifiedFieldCount ?? 0) >= DAILY_FIELD_LIMIT) {
      throw new HttpsError('resource-exhausted', 'Daily verified field limit reached.');
    }
    let robot = null;
    if (designId) {
      const designSnap = await tx.get(db().doc(`users/${uid}/botDesigns/${designId}`));
      const design = designSnap.data();
      if (!design || design.ownerId !== uid || design.designId !== designId ||
          typeof design.blocksJson !== 'string' || design.blocksJson.length > 32768 ||
          typeof design.graphJson !== 'string' || design.graphJson.length > 32768) {
        throw new HttpsError('failed-precondition', 'Robot design is unavailable.');
      }
      try {
        const validated = validateVerifiedRobot(designId, mode, JSON.parse(design.blocksJson),
          JSON.parse(design.graphJson), profile.unlockedParts, kind);
        robot = { ...validated, revision: createHash('sha256').update(JSON.stringify(validated)).digest('hex') };
      } catch (error) {
        throw new HttpsError('failed-precondition', error.message || 'Invalid robot design.');
      }
    }
    if (activeSnap.exists) {
      const active = activeSnap.data();
      if (active.expiresAtMs > now && active.version === VERIFIED_FIELD_VERSION && active.kind === kind && active.cropId === cropId && active.plotId === plotId && active.countryId === profile.countryId && (active.cropBatchId ?? null) === (cropBatch?.id ?? null) && (active.robot?.revision ?? null) === (robot?.revision ?? null)) return active;
      tx.update(db().doc(`users/${uid}/fieldSessions/${active.sessionId}`), { status: 'cancelled' });
    }
    const day = fieldDay(now);
    const starts = profile.fieldStartDay === day ? (profile.fieldStartCount ?? 0) : 0;
    if (starts >= DAILY_FIELD_START_LIMIT) throw new HttpsError('resource-exhausted', 'Daily field session start limit reached.');
    const session = {
      sessionId: randomUUID(), seed: randomInt(0, 0x100000000), version: VERIFIED_FIELD_VERSION, kind, cropId, plotId, countryId: profile.countryId, robot, cropBatchId:cropBatch?.id ?? null,
      startedAtMs: now, expiresAtMs: now + FIELD_SESSION_MS,
    };
    tx.create(db().doc(`users/${uid}/fieldSessions/${session.sessionId}`), {
      ...session, status: 'active', deleteAfter: Timestamp.fromMillis(now + 30 * 24 * 60 * 60 * 1000),
    });
    tx.update(profileRef, { fieldStartDay: day, fieldStartCount: starts + 1 });
    tx.set(activeRef, session);
    return session;
  });
});

exports.cancelVerifiedFieldMission = onCall(fieldOptions, async (request) => {
  const uid = await requirePlayer(request);
  const sessionId = cleanActionId(request.data?.sessionId);
  const sessionRef = db().doc(`users/${uid}/fieldSessions/${sessionId}`);
  const activeRef = db().doc(`users/${uid}/fieldSessionState/active`);
  return db().runTransaction(async tx => {
    const [session, active] = await Promise.all([tx.get(sessionRef), tx.get(activeRef)]);
    if (!session.exists) throw new HttpsError('not-found', 'Field session not found.');
    const status = session.data().status;
    if (status === 'cancelled') return { cancelled: true };
    if (status === 'complete') throw new HttpsError('failed-precondition', 'This session was already verified. Use Verify to recover its result.');
    if (status !== 'active' || !active.exists || active.data().sessionId !== sessionId) {
      throw new HttpsError('failed-precondition', 'This field session is no longer active.');
    }
    tx.update(sessionRef, { status: 'cancelled' });
    tx.delete(activeRef);
    return { cancelled: true };
  });
});

exports.finishVerifiedFieldMission = onCall(fieldOptions, async (request) => {
  const uid = await requirePlayer(request);
  const input = request.data && typeof request.data === 'object' ? request.data : {};
  const sessionId = cleanActionId(input.sessionId);
  const sessionRef = db().doc(`users/${uid}/fieldSessions/${sessionId}`);
  const profileRef = db().doc(`users/${uid}/careerProfiles/main`);
  const activeRef = db().doc(`users/${uid}/fieldSessionState/active`);
  const ledgerRef = ledgerDoc(uid, `field_${sessionId}`);
  const initial = await sessionRef.get();
  if (!initial.exists) throw new HttpsError('not-found', 'Field session not found.');
  const session = initial.data();
  let result;
  if (session.status !== 'complete') {
    if (session.status !== 'active' || session.version !== VERIFIED_FIELD_VERSION || session.expiresAtMs <= Date.now()) {
      throw new HttpsError('deadline-exceeded', 'Field session expired or uses an unsupported version.');
    }
    let ticks;
    try { ticks = validateFieldTrace(input.trace); }
    catch { throw new HttpsError('invalid-argument', 'Invalid field input trace.'); }
    if (ticks * VERIFIED_FIELD_STEP_MS > Date.now() - session.startedAtMs + 1500) {
      throw new HttpsError('failed-precondition', 'The field trace exceeds elapsed session time.');
    }
    const physics = await getFieldPhysics();
    try { result = replayVerifiedField(session.seed, input.trace, session.kind, physics, session.cropId, { plotId: session.plotId, countryId: session.countryId }, session.robot ?? null); }
    catch { throw new HttpsError('invalid-argument', 'Invalid field input trace.'); }
    if (!result.eligible) throw new HttpsError('failed-precondition', 'Complete the field objective before submitting.');
  }
  return db().runTransaction(async (tx) => {
    const [currentSnap, profileSnap, ledgerSnap, activeSnap] = await Promise.all([
      tx.get(sessionRef), tx.get(profileRef), tx.get(ledgerRef), tx.get(activeRef),
    ]);
    if (!currentSnap.exists || !profileSnap.exists) throw new HttpsError('failed-precondition', 'Field career is unavailable.');
    const current = currentSnap.data();
    const profile = profileSnap.data();
    requireV2Profile(profile);
    if (current.status === 'complete' && ledgerSnap.exists) {
      return { profile: publicProfile(profile), duplicate: true, result: current.result, summary: current.receipt.summary, ledgerEntries: current.receipts ?? [current.receipt] };
    }
    const now = Date.now();
    if (!result || current.status !== 'active' || current.version !== VERIFIED_FIELD_VERSION || current.expiresAtMs <= now ||
      !activeSnap.exists || activeSnap.data().sessionId !== sessionId || ledgerSnap.exists) {
      throw new HttpsError('failed-precondition', 'Field session is no longer active.');
    }
    const day = fieldDay(now);
    const count = profile.verifiedFieldDay === day ? (profile.verifiedFieldCount ?? 0) : 0;
    if (count >= DAILY_FIELD_LIMIT) throw new HttpsError('resource-exhausted', 'Daily verified field limit reached.');
    const harvest = current.kind === 'harvest';
    const batch=harvest ? profile.cropBatches?.[current.plotId] : null;
    if (harvest && (!batch || batch.id!==current.cropBatchId || batch.cropId!==current.cropId || !cropGrowth.isCropReady(batch))) {
      throw new HttpsError('failed-precondition','The planted crop changed. Start a new harvest session.');
    }
    const remainingBatches={...(profile.cropBatches ?? {})};
    if (harvest) delete remainingBatches[current.plotId];
    const reward = harvest ? result.clearedWeeds * 10 : result.deterredIntruders * 40;
    const next = {
      ...profile, cropBatches:remainingBatches, coins: profile.coins + reward, totalCoinsEarned: profile.totalCoinsEarned + reward,
      weedsCleared: profile.weedsCleared + (harvest ? result.clearedWeeds : 0), cropsHarvested: profile.cropsHarvested + (harvest ? 1 : 0),
      intrudersDeterred: profile.intrudersDeterred + (harvest ? 0 : result.deterredIntruders),
      produceCrates: profile.produceCrates + (harvest ? 1 : 0), cropInventory: { ...profile.cropInventory, ...(harvest ? { [current.cropId]: (profile.cropInventory[current.cropId] ?? 0) + 1 } : {}) },
      verifiedFieldDay: day, verifiedFieldCount: count + 1,
    };
    const contracts = [];
    applyEligibleContracts(uid, next, contracts);
    const receipt = { txId: `field_${sessionId}`, kind: harvest ? 'weed_clear' : 'intruder_deter', deltaCoins: reward, balanceAfter: profile.coins + reward,
      summary: harvest ? `Verified field work: ${result.clearedWeeds} weeds and one ${current.cropId} crate at ${current.plotId}` : `Verified patrol: ${result.deterredIntruders} wildlife alerts` };
    const ledger = makeLedger(uid, receipt.txId, receipt.kind, reward, receipt.balanceAfter, receipt.summary);
    ledger.relatedTxIds = contracts.map((item) => item.data.txId);
    tx.create(ledgerRef, ledger);
    for (const item of contracts) tx.create(item.ref, item.data);
    next.updatedAt = FieldValue.serverTimestamp();
    tx.update(profileRef, next);
    const receipts = [receipt, ...contracts.map(({ data }) => ({ txId: data.txId, kind: data.kind, deltaCoins: data.deltaCoins, balanceAfter: data.balanceAfter, summary: data.summary }))];
    tx.update(sessionRef, { status: 'complete', result, receipt, receipts, completedAt: FieldValue.serverTimestamp() });
    tx.delete(activeRef);
    return { profile: publicProfile(next), result, summary: receipt.summary, ledgerEntries: receipts };
  });
});

const { createPrivacyExportHandler } = require('./privacyExport.cjs');
exports.exportPlayerData = onCall(
  { region: 'us-central1', maxInstances: 10, enforceAppCheck: true },
  createPrivacyExportHandler({ getDb: db, HttpsError })
);

const { createProductMetricHandler } = require('./productMetrics.cjs');
exports.recordProductMetric = onCall(
  { region:'us-central1', maxInstances:5, enforceAppCheck:true },
  createProductMetricHandler({ getDb:db, FieldValue, Timestamp, HttpsError,
    enabled:() => process.env.AGRIFARMA_PRODUCT_METRICS_ENABLED === 'true' })
);
