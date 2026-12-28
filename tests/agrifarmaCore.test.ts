import { beforeEach, describe, expect, it } from 'vitest';
import {
  LOGIC_GRAPH_TEMPLATES,
  auditBotBuildAndProgram,
  evaluateBotLogicGraph,
} from '../src/game/botLogicGraphEngine';
import {
  compareAllRegions,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
} from '../src/game/farmCareerCatalog';
import { FieldMissionEngine } from '../src/game/fieldMissionEngine';
import {
  buildMechaCadExportBundle,
  computeDesignRevisionHash,
  createDefaultCircuitSchematic,
  parseAndValidateMechaCadReport,
} from '../src/game/mechacadIntegration';
import {
  SNAP_GRID_PART_CATALOG,
  createStarterSnapGridBlocks,
  findDisconnectedBlockIds,
  solveSnapGridEngineering,
} from '../src/game/snapGridBuilderEngine';
import { careerEconomyStore } from '../src/services/careerEconomyService';
import { getCareerCheck } from '../src/game/careerChecks';

describe('AgriFarma Core Engineering & Economy Systems', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('calculates snap-grid connectivity BFS, CoM, and steep-slope Himalayan cold-battery physics', () => {
    const starter = createStarterSnapGridBlocks();
    expect(findDisconnectedBlockIds(starter)).toEqual([]);

    const floating = [
      ...starter,
      { id: 'blk_float', partId: 'lidar_360' as const, gx: 4, gy: 4, gz: 4, rotY90: 0 as const },
    ];
    expect(findDisconnectedBlockIds(floating)).toContain('blk_float');

    const flatReport = solveSnapGridEngineering(
      starter,
      computeEffectiveEnvironment('temperate', 'spring', 'normal')
    );
    const alpineCold = solveSnapGridEngineering(
      starter,
      computeEffectiveEnvironment('himalayan', 'winter', 'frost')
    );

    expect(flatReport.totalMassKg).toBeGreaterThan(5);
    expect(flatReport.poweredAxleCount).toBe(4);
    expect(alpineCold.requiredTorqueNm).toBeGreaterThan(flatReport.requiredTorqueNm);
    expect(alpineCold.effectiveBatteryWh).toBeLessThan(flatReport.effectiveBatteryWh);
  });

  it('evaluates Main Assembly node graphs deterministically without eval and locks missing hardware', () => {
    const starterBlocks = createStarterSnapGridBlocks();
    const physics = solveSnapGridEngineering(
      starterBlocks,
      computeEffectiveEnvironment('temperate', 'spring', 'normal')
    );
    const template = LOGIC_GRAPH_TEMPLATES[0].build();

    const cruiseEval = evaluateBotLogicGraph(template, physics.capabilities, {
      timeSec: 1.5,
      weedDetected: false,
      weedConfidencePct: 20,
      weedOffsetX: 0,
      frontObstacleDistM: 3.1,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 45,
      cropReady: true,
      batteryPct: 88,
      speedMps: 0.6,
    });
    expect(cruiseEval.missingHardwareWarnings).toEqual([]);
    expect(cruiseEval.fireLaser).toBe(false);
    expect(Math.abs(cruiseEval.axleThrottle)).toBeGreaterThan(0);

    const okEval = evaluateBotLogicGraph(template, physics.capabilities, {
      timeSec: 1.5,
      weedDetected: true,
      weedConfidencePct: 92,
      weedOffsetX: 0.25,
      frontObstacleDistM: 3.1,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 45,
      cropReady: true,
      batteryPct: 88,
      speedMps: 0.6,
    });

    expect(okEval.missingHardwareWarnings).toEqual([]);
    expect(okEval.fireLaser).toBe(true);
    expect(okEval.axleThrottle).toBe(0);

    // Strip sensors & tools -> graph must block missing hardware instead of silently actuating
    const strippedEval = evaluateBotLogicGraph(template, ['axles', 'battery'], {
      timeSec: 1.5,
      weedDetected: true,
      weedConfidencePct: 95,
      weedOffsetX: 0.4,
      frontObstacleDistM: 2.0,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 40,
      cropReady: false,
      batteryPct: 80,
      speedMps: 0.5,
    });

    expect(strippedEval.fireLaser).toBe(false);
    expect(strippedEval.missingHardwareWarnings.length).toBeGreaterThan(0);

    const audit = auditBotBuildAndProgram(starterBlocks, template, physics);
    expect(audit.readyToDeploy).toBe(true);
  });

  it('binds MechaCAD verification strictly to exact revision hash and rejects mismatched/unverified reports', () => {
    const blocks = createStarterSnapGridBlocks();
    const circuit = createDefaultCircuitSchematic();
    const graph = LOGIC_GRAPH_TEMPLATES[0].build();

    const revHash = computeDesignRevisionHash(blocks, circuit, graph);
    const bundle = buildMechaCadExportBundle('bot_1', 'Straddle Mk1', blocks, circuit, graph);
    expect(bundle.revisionSha256).toBe(revHash);
    expect(bundle.externalVerificationRequired).toBe(true);

    const validReport = JSON.stringify({
      schema: 'mechacad.verification.v1',
      verifierTool: 'MechaCAD CLI 2.4',
      revisionSha256: revHash,
      verifiedAtIso: '2026-12-16T10:00:00Z',
      drcPassed: true,
      ercPassed: true,
      clearanceMm: 0.35,
      notes: 'All traces clear',
    });

    const verified = parseAndValidateMechaCadReport(validReport, revHash);
    expect(verified.status).toBe('verified_matching_revision');

    const modifiedBlocks = [
      ...blocks,
      { id: 'blk_lidar', partId: 'lidar_360' as const, gx: 0, gy: 3, gz: 0, rotY90: 0 as const },
    ];
    const nextHash = computeDesignRevisionHash(modifiedBlocks, circuit, graph);
    expect(nextHash).not.toBe(revHash);

    const staleCheck = parseAndValidateMechaCadReport(validReport, nextHash);
    expect(staleCheck.status).toBe('revision_mismatch');

    const badSchema = parseAndValidateMechaCadReport('{"schema":"fake"}', nextHash);
    expect(badSchema.status).toBe('unverified');
  });

  it('enforces idempotent Farm Coin rewards, purchase balance checks, and sequential farm-stage unlocks', async () => {
    const initial = careerEconomyStore.getSnapshot();
    expect(initial.career.coins).toBeGreaterThanOrEqual(350);
    expect(initial.career.farmStage).toBe(1);

    const beforeCoins = initial.career.coins;
    careerEconomyStore.recordGameplayAction({
      rewardId: 'unit_test_weed_1',
      summary: 'Cleared test weed',
      weedsDelta: 1,
      bonusFc: 15,
    });
    const afterFirst = careerEconomyStore.getSnapshot();
    expect(afterFirst.career.coins).toBe(beforeCoins + 15);

    careerEconomyStore.recordGameplayAction({
      rewardId: 'unit_test_weed_1',
      summary: 'Duplicate claim',
      weedsDelta: 0,
      bonusFc: 15,
    });
    expect(careerEconomyStore.getSnapshot().career.coins).toBe(afterFirst.career.coins);

    const jetCost = SNAP_GRID_PART_CATALOG.jetson_ai_core.costFc;
    expect(jetCost).toBeGreaterThan(0);
    if (careerEconomyStore.getSnapshot().career.coins < jetCost) {
      const deny = careerEconomyStore.buyPart('jetson_ai_core');
      expect(deny.ok).toBe(false);
    }

    careerEconomyStore.recordGameplayAction({
      rewardId: 'unit_test_stage_prep',
      summary: 'Stage 2 prep',
      weedsDelta: 12,
      harvestsDelta: 0,
      bonusFc: 200,
    });
    for (let harvest=0;harvest<3;harvest++) {
      expect((await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'north',cropId:'tomato'})).ok).toBe(true);
      for (let day=0;day<3;day++) await careerEconomyStore.performCropCare({command:'water_crop',plotId:'north',litres:6});
      await careerEconomyStore.recordGameplayAction({rewardId:'unit_test_harvest_'+harvest,harvestsDelta:1,cropId:'tomato',bonusFc:0});
    }
    const stageBeforeLevel2 = await careerEconomyStore.unlockNextStage();
    expect(stageBeforeLevel2.ok).toBe(false);
    expect(stageBeforeLevel2.reason).toContain('Career Level 2');
    expect(await careerEconomyStore.sellCropCrate('tomato', 'Tomato', 28)).toBe(true);
    expect((await careerEconomyStore.advanceCareerLevel()).reason).toMatch(/knowledge check/);
    const check=getCareerCheck(2)!;
    expect((await careerEconomyStore.answerCareerCheck(3,check.correctId)).ok).toBe(false);
    expect((await careerEconomyStore.answerCareerCheck(2,'1')).ok).toBe(false);
    expect((await careerEconomyStore.answerCareerCheck(2,check.correctId)).ok).toBe(true);
    const levelTwo = await careerEconomyStore.advanceCareerLevel();
    expect(levelTwo.ok).toBe(true);
    const stageUnlock = await careerEconomyStore.unlockNextStage();
    expect(stageUnlock.ok).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.farmStage).toBe(2);
    expect((await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'north',cropId:'tomato'})).ok).toBe(true);
    expect((await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'east',cropId:'chili'})).ok).toBe(true);
    expect((await careerEconomyStore.performCropCare({command:'plant_crop',plotId:'south',cropId:'tomato'})).ok).toBe(false);
    for (let day=0;day<4;day++) await careerEconomyStore.performCropCare({command:'water_crop',plotId:'east',litres:6});
    expect(careerEconomyStore.canHarvestLocalCrop('chili','east')).toBe(true);
    expect(careerEconomyStore.canHarvestLocalCrop('tomato','north')).toBe(false);
    await careerEconomyStore.recordGameplayAction({rewardId:'east_harvest_test',harvestsDelta:1,cropId:'chili',plotId:'east',bonusFc:0});
    expect(careerEconomyStore.getSnapshot().career.cropBatches.east).toBeUndefined();
    expect(careerEconomyStore.getSnapshot().career.cropBatches.north?.cropId).toBe('tomato');
  });

  it('evaluates crop suitability across temperate, himalayan, tropical, and arid biomes', () => {
    const temperateSpring = computeEffectiveEnvironment('temperate', 'spring', 'normal');
    const himalayanWinter = computeEffectiveEnvironment('himalayan', 'winter', 'frost');
    const tropicalMonsoon = computeEffectiveEnvironment('tropical', 'monsoon', 'normal');
    const aridSummer = computeEffectiveEnvironment('arid', 'summer', 'normal');

    const tomatoTemperate = evaluateCropSuitability('tomato', temperateSpring);
    const tomatoHimalayan = evaluateCropSuitability('tomato', himalayanWinter);
    const potatoHimalayan = evaluateCropSuitability('potato', himalayanWinter);
    const riceTropical = evaluateCropSuitability('rice', tropicalMonsoon);
    const riceArid = evaluateCropSuitability('rice', aridSummer);
    const wheatArid = evaluateCropSuitability('wheat', aridSummer);

    expect(tomatoTemperate.scorePct).toBeGreaterThanOrEqual(82);
    expect(tomatoTemperate.tier).toBe('Optimal');
    expect(potatoHimalayan.scorePct).toBeGreaterThan(tomatoHimalayan.scorePct);
    expect(riceTropical.scorePct).toBeGreaterThan(riceArid.scorePct);
    expect(wheatArid.scorePct).toBeGreaterThan(riceArid.scorePct);
    expect(wheatArid.yieldMultiplier).toBeGreaterThan(riceArid.yieldMultiplier);

    const comparison = compareAllRegions('spring', 'normal');
    expect(comparison.length).toBe(4);
    expect(comparison.every((c) => c.env.soilPh > 0 && c.env.elevationM > 0)).toBe(true);
  });

  it('applies biome temperature, elevation, slope traction, and battery voltage sag in FieldMissionEngine', () => {
    const installedParts = new Set([
      'imu_tof',
      'maixsense_cam',
      'estop_tool',
      'maixsense_a075v',
      'thermal_sensor',
      'corner_guard',
    ] as const);
    const manualIdle = { forward: false, backward: false, left: false, right: false, fire: false };

    const engine = new FieldMissionEngine(42);
    const temperateEnv = computeEffectiveEnvironment('temperate', 'spring', 'normal');
    engine.setBiomeEnvironment(temperateEnv);
    engine.startOrPause();
    for (let i = 0; i < 20; i++) {
      engine.step(0.05, new Set(installedParts), 'laser', manualIdle);
    }
    const temperateHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);

    const alpineEngine = new FieldMissionEngine(42);
    const himalayanFrost = computeEffectiveEnvironment('himalayan', 'winter', 'frost');
    alpineEngine.setBiomeEnvironment(himalayanFrost);
    alpineEngine.startOrPause();
    for (let i = 0; i < 20; i++) {
      alpineEngine.step(0.05, new Set(installedParts), 'laser', manualIdle);
    }
    const alpineHud = alpineEngine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);

    expect(temperateHud.biomeRegionName).toBe('Temperate Valley');
    expect(alpineHud.biomeRegionName).toBe('Himalayan Highlands');
    expect(alpineHud.biomeElevationM).toBe(1850);
    expect(alpineHud.biomeSoilPh).toBe(5.9);
    expect(alpineHud.soilTractionPct).toBeLessThan(temperateHud.soilTractionPct);
    expect(alpineHud.batteryDrainPerMin).toBeGreaterThan(temperateHud.batteryDrainPerMin);
    expect(alpineHud.batteryVoltageV).toBeLessThan(temperateHud.batteryVoltageV);
    expect(alpineHud.biomeBatteryEffPct).toBeLessThan(temperateHud.biomeBatteryEffPct);
    expect(temperateHud.cropSuitabilityPct).toBeGreaterThan(alpineHud.cropSuitabilityPct);
  });

  it('establishes farms in Himalayan, Tropical Monsoon, and Arid Desert regions and supports free relocation', async () => {
    const snap0 = careerEconomyStore.getSnapshot();
    const startCoins = snap0.career.coins;
    expect(snap0.career.establishedRegions).toContain('temperate');

    const himRes = await careerEconomyStore.establishRegionFarm('himalayan');
    expect(himRes.ok).toBe(true);
    expect(himRes.alreadyEstablished).toBe(false);
    expect(himRes.costFc).toBe(120);

    const afterHim = careerEconomyStore.getSnapshot();
    expect(afterHim.career.activeRegion).toBe('himalayan');
    expect(afterHim.career.coins).toBe(startCoins - 120);
    expect(afterHim.career.establishedRegions).toContain('himalayan');
    expect(afterHim.career.claimedRewardIds).toContain('established_farm_himalayan');

    // Switching back to Temperate Valley then returning to Himalayan must cost 0 FC
    const backTemp = await careerEconomyStore.establishRegionFarm('temperate');
    expect(backTemp.ok).toBe(true);
    expect(backTemp.alreadyEstablished).toBe(true);
    expect(backTemp.costFc).toBe(0);

    const returnHim = await careerEconomyStore.establishRegionFarm('himalayan');
    expect(returnHim.ok).toBe(true);
    expect(returnHim.alreadyEstablished).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.coins).toBe(startCoins - 120);

    // Tropical establishment
    const tropRes = await careerEconomyStore.establishRegionFarm('tropical');
    expect(tropRes.ok).toBe(true);
    expect(tropRes.costFc).toBe(140);
    expect(careerEconomyStore.getSnapshot().career.activeRegion).toBe('tropical');

    // Grant coins if needed to unlock Arid, then verify Arid establishes cleanly
    careerEconomyStore.recordGameplayAction({
      rewardId: 'unit_test_arid_fund',
      summary: 'Arid land deed funding',
      bonusFc: 200,
    });
    const aridRes = await careerEconomyStore.establishRegionFarm('arid');
    expect(aridRes.ok).toBe(true);
    expect(aridRes.costFc).toBe(160);
    expect(careerEconomyStore.getSnapshot().career.establishedRegions.length).toBe(4);
  });
});

