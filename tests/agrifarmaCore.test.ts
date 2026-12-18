import { beforeEach, describe, expect, it } from 'vitest';
import {
  LOGIC_GRAPH_TEMPLATES,
  auditBotBuildAndProgram,
  createLidarUltrasonicAvoidanceGraph,
  createManipulatorCropTenderGraph,
  createTrackedSlopeNavigatorGraph,
  evaluateBotLogicGraph,
} from '../src/game/botLogicGraphEngine';
import {
  compareAllRegions,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
} from '../src/game/farmCareerCatalog';
import { FieldMissionEngine } from '../src/game/fieldMissionEngine';
import {
  buildFleetTelemetryCsv,
  computeFieldTelemetryHeatmaps,
} from '../src/game/fieldTelemetryAnalytics';
import { FleetDigitalTwinSimulator } from '../src/game/fleetNetworkSimulator';
import {
  MULTI_ROW_STRESS_PRESETS,
  buildMultiRowStressCsv,
  runHardwareStressBenchmark,
  runMultiRowStressTest,
} from '../src/game/hardwareBenchmarkEngine';
import {
  buildMechaCadExportBundle,
  computeDesignRevisionHash,
  createDefaultCircuitSchematic,
  parseAndValidateMechaCadReport,
} from '../src/game/mechacadIntegration';
import {
  runAvoidanceLoopBatch,
  simulateFieldLidarAndUltrasonic,
} from '../src/game/obstacleAvoidanceLoopSim';
import {
  SNAP_GRID_CHASSIS_PRESETS,
  SNAP_GRID_PART_CATALOG,
  createLidarUltrasonicAvoiderPresetBlocks,
  createStarterSnapGridBlocks,
  createTrackedBasePresetBlocks,
  createTrackedManipulatorPresetBlocks,
  findDisconnectedBlockIds,
  solveSnapGridEngineering,
} from '../src/game/snapGridBuilderEngine';
import {
  WEATHER_DISASTER_SPECS,
  computeWeatherPathfindingImpact,
  getRegionalDisasterForRegion,
} from '../src/game/weatherPhysics';
import { careerEconomyStore } from '../src/services/careerEconomyService';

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

  it('enforces idempotent Farm Coin rewards, purchase balance checks, and 5-stage farm unlocks', () => {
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
      harvestsDelta: 3,
      bonusFc: 200,
    });
    const stageUnlock = careerEconomyStore.unlockNextStage();
    expect(stageUnlock.ok).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.farmStage).toBe(2);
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

  it('establishes farms in Himalayan, Tropical Monsoon, and Arid Desert regions and supports free relocation', () => {
    const snap0 = careerEconomyStore.getSnapshot();
    const startCoins = snap0.career.coins;
    expect(snap0.career.establishedRegions).toContain('temperate');

    const himRes = careerEconomyStore.establishRegionFarm('himalayan');
    expect(himRes.ok).toBe(true);
    expect(himRes.alreadyEstablished).toBe(false);
    expect(himRes.costFc).toBe(120);

    const afterHim = careerEconomyStore.getSnapshot();
    expect(afterHim.career.activeRegion).toBe('himalayan');
    expect(afterHim.career.coins).toBe(startCoins - 120);
    expect(afterHim.career.establishedRegions).toContain('himalayan');
    expect(afterHim.career.claimedRewardIds).toContain('established_farm_himalayan');

    // Switching back to Temperate Valley then returning to Himalayan must cost 0 FC
    const backTemp = careerEconomyStore.establishRegionFarm('temperate');
    expect(backTemp.ok).toBe(true);
    expect(backTemp.alreadyEstablished).toBe(true);
    expect(backTemp.costFc).toBe(0);

    const returnHim = careerEconomyStore.establishRegionFarm('himalayan');
    expect(returnHim.ok).toBe(true);
    expect(returnHim.alreadyEstablished).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.coins).toBe(startCoins - 120);

    // Tropical establishment
    const tropRes = careerEconomyStore.establishRegionFarm('tropical');
    expect(tropRes.ok).toBe(true);
    expect(tropRes.costFc).toBe(140);
    expect(careerEconomyStore.getSnapshot().career.activeRegion).toBe('tropical');

    // Grant coins if needed to unlock Arid, then verify Arid establishes cleanly
    careerEconomyStore.recordGameplayAction({
      rewardId: 'unit_test_arid_fund',
      summary: 'Arid land deed funding',
      bonusFc: 200,
    });
    const aridRes = careerEconomyStore.establishRegionFarm('arid');
    expect(aridRes.ok).toBe(true);
    expect(aridRes.costFc).toBe(160);
    expect(careerEconomyStore.getSnapshot().career.establishedRegions.length).toBe(4);
  });

  it('adjusts biome temperature, soil pH, elevation, and rainfall via presets & field amendments affecting traction and yield', () => {
    const baseTrop = computeEffectiveEnvironment('tropical', 'monsoon', 'normal');
    const tomatoBase = evaluateCropSuitability('tomato', baseTrop);

    // Draining monsoon mud + liming acidic tropical clay boosts rover traction & tomato pH match
    const tunedTrop = computeEffectiveEnvironment('tropical', 'monsoon', 'normal', {
      phOffset: 0.7,
      rainfallOffsetMmHr: -28,
      irrigationBoostPct: -22,
      tempOffsetC: -4,
    });
    const tomatoTuned = evaluateCropSuitability('tomato', tunedTrop);

    expect(tunedTrop.soilPh).toBeGreaterThan(baseTrop.soilPh);
    expect(tunedTrop.tractionMultiplier).toBeGreaterThan(baseTrop.tractionMultiplier);
    expect(tomatoTuned.scorePct).toBeGreaterThan(tomatoBase.scorePct);
    expect(tomatoTuned.yieldMultiplier).toBeGreaterThan(tomatoBase.yieldMultiplier);

    // Verify store-level irrigation & lime actions deduct FC and update modifiers
    careerEconomyStore.establishRegionFarm('temperate');
    const beforeCoins = careerEconomyStore.getSnapshot().career.coins;
    const limeRes = careerEconomyStore.applyBiomeFieldAction('amend_lime');
    expect(limeRes.ok).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.biomeModifiers.phOffset).toBe(0.5);
    expect(careerEconomyStore.getSnapshot().career.coins).toBe(beforeCoins - (limeRes.costFc ?? 0));

    const irrRes = careerEconomyStore.applyBiomeFieldAction('irrigate_surge');
    expect(irrRes.ok).toBe(true);
    expect(careerEconomyStore.getSnapshot().career.biomeModifiers.irrigationBoostPct).toBe(14);
  });

  it('calculates traction boost, track count, and arm reach for twin_bogie_track and articulated arm blocks', () => {
    const starter = createStarterSnapGridBlocks();
    const alpineEnv = computeEffectiveEnvironment('himalayan', 'spring', 'normal');
    const wheeledReport = solveSnapGridEngineering(starter, alpineEnv);

    const trackedArmBuild = [
      ...starter.filter((b) => !b.id.startsWith('blk_wheel_')),
      { id: 'blk_trk_fl', partId: 'twin_bogie_track' as const, gx: -2, gy: 1, gz: 1, rotY90: 0 as const },
      { id: 'blk_trk_fr', partId: 'twin_bogie_track' as const, gx: 2, gy: 1, gz: 1, rotY90: 0 as const },
      { id: 'blk_trk_rl', partId: 'twin_bogie_track' as const, gx: -2, gy: 1, gz: -1, rotY90: 0 as const },
      { id: 'blk_trk_rr', partId: 'twin_bogie_track' as const, gx: 2, gy: 1, gz: -1, rotY90: 0 as const },
      { id: 'blk_boom', partId: 'articulated_arm_boom' as const, gx: 0, gy: 2, gz: 2, rotY90: 0 as const },
      { id: 'blk_wrist', partId: 'rotary_wrist_hinge' as const, gx: 0, gy: 2, gz: 3, rotY90: 0 as const },
      { id: 'blk_claw', partId: 'articulated_claw_cutter' as const, gx: 0, gy: 2, gz: 4, rotY90: 0 as const },
    ];

    const trackedReport = solveSnapGridEngineering(trackedArmBuild, alpineEnv);
    expect(trackedReport.trackCount).toBe(4);
    expect(trackedReport.effectiveTraction).toBeGreaterThan(wheeledReport.effectiveTraction);
    expect(trackedReport.hingeCount).toBe(3);
    expect(trackedReport.armReachM).toBeGreaterThan(0.8);
    expect(trackedReport.capabilities).toContain('hinges');
    expect(trackedReport.capabilities).toContain('harvester');
  });

  it('solves modular tracked drive bases, manipulator DOF/payload/sweep, and chassis presets', () => {
    expect(SNAP_GRID_CHASSIS_PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(SNAP_GRID_PART_CATALOG.tracked_drive_base_std.starterUnlocked).toBe(true);

    const alpineEnv = computeEffectiveEnvironment('himalayan', 'spring', 'normal');
    const trackedBaseBlocks = createTrackedBasePresetBlocks();
    expect(findDisconnectedBlockIds(trackedBaseBlocks)).toEqual([]);

    const baseReport = solveSnapGridEngineering(trackedBaseBlocks, alpineEnv);
    expect(baseReport.trackedBaseCount).toBe(2);
    expect(baseReport.poweredAxleCount).toBeGreaterThanOrEqual(4);
    expect(baseReport.isStable).toBe(true);
    expect(baseReport.capabilities).toContain('tracked_drive');

    const manipulatorBlocks = createTrackedManipulatorPresetBlocks();
    expect(findDisconnectedBlockIds(manipulatorBlocks)).toEqual([]);

    const manipReport = solveSnapGridEngineering(manipulatorBlocks, alpineEnv);
    expect(manipReport.trackedBaseCount).toBe(2);
    expect(manipReport.armDofCount).toBeGreaterThanOrEqual(4);
    expect(manipReport.armReachM).toBeGreaterThan(1.0);
    expect(manipReport.armPayloadCapacityKg).toBeGreaterThan(2);
    expect(manipReport.armSweepAreaM2).toBeGreaterThan(2);
    expect(manipReport.capabilities).toContain('tracked_drive');
    expect(manipReport.capabilities).toContain('manipulator');
    expect(manipReport.capabilities).toContain('pruner');
  });

  it('evaluates arm IK, tending scheduler, differential track nodes, and hardware locks', () => {
    const alpineEnv = computeEffectiveEnvironment('himalayan', 'spring', 'normal');
    const manipBlocks = createTrackedManipulatorPresetBlocks();
    const manipPhysics = solveSnapGridEngineering(manipBlocks, alpineEnv);

    const tenderGraph = createManipulatorCropTenderGraph();
    const tendEval = evaluateBotLogicGraph(tenderGraph, manipPhysics.capabilities, {
      timeSec: 2.0,
      weedDetected: false,
      weedConfidencePct: 10,
      weedOffsetX: 0,
      frontObstacleDistM: 3.0,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 48,
      cropReady: true,
      batteryPct: 84,
      speedMps: 0.4,
      blightDetected: true,
      barePlotDetected: false,
      canopyTargetDistM: 0.85,
      canopyOffsetX: 0.25,
      slopeDeg: alpineEnv.slopeDeg,
    });

    expect(tendEval.missingHardwareWarnings).toEqual([]);
    expect(tendEval.armDeployed).toBe(true);
    expect(tendEval.pruneActive).toBe(true);
    expect(tendEval.shoulderDeg).toBeGreaterThan(0);
    expect(tendEval.elbowDeg).toBeLessThan(0);
    expect(tendEval.extensionNorm).toBeGreaterThan(0);

    // When no target is flagged, crawler resumes differential patrol tracks
    const resumeEval = evaluateBotLogicGraph(tenderGraph, manipPhysics.capabilities, {
      timeSec: 2.0,
      weedDetected: false,
      weedConfidencePct: 10,
      weedOffsetX: 0,
      frontObstacleDistM: 3.0,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 48,
      cropReady: false,
      batteryPct: 84,
      speedMps: 0.4,
      blightDetected: false,
      barePlotDetected: false,
      canopyTargetDistM: 0.85,
      canopyOffsetX: 0,
      slopeDeg: alpineEnv.slopeDeg,
    });
    expect(Math.abs(resumeEval.leftTrackCmd) + Math.abs(resumeEval.rightTrackCmd)).toBeGreaterThan(0);

    const tenderAudit = auditBotBuildAndProgram(manipBlocks, tenderGraph, manipPhysics);
    expect(tenderAudit.readyToDeploy).toBe(true);

    // Stripping manipulator and pruner capabilities must block actuation with clear warnings
    const lockedEval = evaluateBotLogicGraph(tenderGraph, ['tracked_drive', 'opencv'], {
      timeSec: 2.0,
      weedDetected: false,
      weedConfidencePct: 10,
      weedOffsetX: 0,
      frontObstacleDistM: 3.0,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 48,
      cropReady: true,
      batteryPct: 84,
      speedMps: 0.4,
      blightDetected: true,
      barePlotDetected: false,
      canopyTargetDistM: 0.85,
      canopyOffsetX: 0.25,
      slopeDeg: alpineEnv.slopeDeg,
    });

    expect(lockedEval.pruneActive).toBe(false);
    expect(lockedEval.armDeployed).toBe(false);
    expect(lockedEval.missingHardwareWarnings.length).toBeGreaterThan(0);

    // Differential track slope navigator cruises straight when clear and differentiates tracks on steerTurn
    const baseBlocks = createTrackedBasePresetBlocks();
    const basePhysics = solveSnapGridEngineering(baseBlocks, alpineEnv);
    const slopeGraph = createTrackedSlopeNavigatorGraph();
    const cruiseEval = evaluateBotLogicGraph(slopeGraph, basePhysics.capabilities, {
      timeSec: 1.0,
      weedDetected: false,
      weedConfidencePct: 20,
      weedOffsetX: 0,
      frontObstacleDistM: 2.2,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 50,
      cropReady: false,
      batteryPct: 90,
      speedMps: 0.5,
      slopeDeg: 18,
    });
    expect(cruiseEval.missingHardwareWarnings).toEqual([]);
    expect(cruiseEval.leftTrackCmd).toBeGreaterThan(0);
    expect(cruiseEval.leftTrackCmd).toBe(cruiseEval.rightTrackCmd);

    const diffGraph = {
      ...slopeGraph,
      wires: [
        ...slopeGraph.wires.filter((w) => w.toPortId !== 'steerTurn'),
        { id: 'w_sweep', fromNodeId: 'n_patrol', fromPortId: 'sweepSteer', toNodeId: 'n_tracks', toPortId: 'steerTurn' },
      ],
    };
    const diffEval = evaluateBotLogicGraph(diffGraph, basePhysics.capabilities, {
      timeSec: 1.5,
      weedDetected: false,
      weedConfidencePct: 20,
      weedOffsetX: 0,
      frontObstacleDistM: 2.2,
      clearSteer: 0,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 50,
      cropReady: false,
      batteryPct: 90,
      speedMps: 0.5,
      slopeDeg: 18,
    });
    expect(diffEval.leftTrackCmd).not.toBe(diffEval.rightTrackCmd);
  });

  it('benchmarks motor torque, laser thermal dissipation cooldown, and OpenCV FPS under stress workloads', () => {
    const desertEnv = computeEffectiveEnvironment('arid', 'summer', 'heatwave');
    const wheeledBlocks = createStarterSnapGridBlocks();
    const wheeledPhys = solveSnapGridEngineering(wheeledBlocks, desertEnv);
    const trackedBlocks = createTrackedBasePresetBlocks();
    const trackedPhys = solveSnapGridEngineering(trackedBlocks, desertEnv);

    const mudWheeled = runHardwareStressBenchmark(wheeledBlocks, wheeledPhys, desertEnv, {
      workloadId: 'monsoon_mud_tillage',
      dutyCyclePct: 90,
      slopeBurstDeg: 18,
      mudDragFactor: 1.7,
      visionResolution: '640x480',
      computeTargetId: 'esp32_s3',
    });
    const mudTracked = runHardwareStressBenchmark(trackedBlocks, trackedPhys, desertEnv, {
      workloadId: 'monsoon_mud_tillage',
      dutyCyclePct: 90,
      slopeBurstDeg: 18,
      mudDragFactor: 1.7,
      visionResolution: '640x480',
      computeTargetId: 'jetson_orin_nano',
    });

    expect(mudWheeled.torqueCurve.length).toBeGreaterThan(8);
    expect(mudWheeled.thermalCurve.length).toBeGreaterThan(15);
    expect(mudTracked.peakSlipPct).toBeLessThan(mudWheeled.peakSlipPct);
    expect(mudTracked.activeComputeFps).toBeGreaterThan(mudWheeled.activeComputeFps);

    // Thermal curve must rise during firing (t <= 70s) and decay during cooldown (t = 120s)
    const firingPeakPt = mudTracked.thermalCurve.find((pt) => pt.timeSec === 70)!;
    const cooledPt = mudTracked.thermalCurve[mudTracked.thermalCurve.length - 1];
    expect(firingPeakPt.junctionTempC).toBeGreaterThan(mudTracked.effectiveAmbientC + 8);
    expect(cooledPt.junctionTempC).toBeLessThan(firingPeakPt.junctionTempC);
  });

  it('computes live field telemetry heatmaps (16 fields), kinematic vectors, and RFC-4180 CSV export', () => {
    const sim = new FleetDigitalTwinSimulator();
    sim.step(0.5, false);
    sim.step(0.5, false);
    const snapshot = sim.getSnapshot();

    const bundle = computeFieldTelemetryHeatmaps(snapshot);
    expect(bundle.fields.length).toBe(16);
    expect(bundle.botVectors.length).toBe(snapshot.nodes.length);
    expect(bundle.dischargeCurve.length).toBeGreaterThan(0);
    expect(bundle.summary.avgSlipPct).toBeGreaterThan(0);
    expect(bundle.summary.avgKinematicErrorCm).toBeGreaterThan(0);

    const { csvText, rowCount, filename } = buildFleetTelemetryCsv(snapshot, bundle);
    expect(rowCount).toBe(16 + snapshot.nodes.length);
    expect(filename).toContain('agrifarma_fleet_telemetry_');
    const lines = csvText.split('\n');
    expect(lines[0]).toContain('wheel_slip_pct');
    expect(lines[0]).toContain('discharge_rate_pct_hr');
    expect(lines[0]).toContain('kinematic_error_dx_cm');
    expect(lines.length).toBe(rowCount + 1);
  });

  it('simulates 360° LiDAR and triple-cone ultrasonic nodes with closed-loop obstacle avoidance and row recovery', () => {
    const tempEnv = computeEffectiveEnvironment('temperate', 'spring', 'normal');
    const avoiderBlocks = createLidarUltrasonicAvoiderPresetBlocks();
    expect(findDisconnectedBlockIds(avoiderBlocks)).toEqual([]);
    expect(SNAP_GRID_PART_CATALOG.ultrasonic_sonar_array.starterUnlocked).toBe(true);

    const avoiderPhysics = solveSnapGridEngineering(avoiderBlocks, tempEnv);
    expect(avoiderPhysics.capabilities).toContain('lidar');
    expect(avoiderPhysics.capabilities).toContain('ultrasonic');

    const avoiderGraph = createLidarUltrasonicAvoidanceGraph();
    const audit = auditBotBuildAndProgram(avoiderBlocks, avoiderGraph, avoiderPhysics);
    expect(audit.readyToDeploy).toBe(true);

    // Direct raycast check with head-on boulder at (3.2m, 0.2m)
    const scan = simulateFieldLidarAndUltrasonic(1.5, 0, 0, [
      { id: 'b1', kind: 'boulder', label: 'Boulder', xM: 3.1, yM: 0.25, radiusM: 0.45 },
    ]);
    expect(scan.lidarRays.length).toBe(72);
    expect(scan.frontDistM).toBeLessThan(1.7);
    expect(scan.ultrasonicCones.length).toBe(3);
    expect(scan.ultrasonicLeftDistM).toBeLessThan(scan.ultrasonicRightDistM);
    // Obstacle on left (+y) -> clearSteer must steer right (< 0)
    expect(scan.clearSteer).toBeLessThan(0);

    // Run full closed-loop avoidance across Boulder+Crate and Alternating Slalom scenarios
    const runBoulder = runAvoidanceLoopBatch(
      'boulder_crate_row',
      avoiderGraph,
      avoiderPhysics.capabilities,
      avoiderPhysics,
      tempEnv,
      260,
      0.08
    );
    expect(runBoulder.goalReached).toBe(true);
    expect(runBoulder.collisionCount).toBe(0);
    expect(runBoulder.avoidanceTicks).toBeGreaterThan(5);
    expect(runBoulder.maxCrossTrackCm).toBeGreaterThan(10);

    const runSlalom = runAvoidanceLoopBatch(
      'double_slalom',
      avoiderGraph,
      avoiderPhysics.capabilities,
      avoiderPhysics,
      tempEnv,
      260,
      0.08
    );
    expect(runSlalom.goalReached).toBe(true);
    expect(runSlalom.collisionCount).toBe(0);

    // Stripping lidar + ultrasonic blocks closed-loop sensor outputs with warnings
    const lockedEval = evaluateBotLogicGraph(avoiderGraph, ['axles', 'opencv', 'laser'], {
      timeSec: 1.0,
      weedDetected: false,
      weedConfidencePct: 10,
      weedOffsetX: 0,
      frontObstacleDistM: 0.9,
      clearSteer: 0.6,
      ultrasonicLeftDistM: 0.8,
      ultrasonicCenterDistM: 0.9,
      ultrasonicRightDistM: 2.5,
      intruderAlert: false,
      intruderBearing: 0,
      soilMoisturePct: 42,
      cropReady: false,
      batteryPct: 85,
      speedMps: 0.7,
    });
    expect(lockedEval.missingHardwareWarnings.length).toBeGreaterThanOrEqual(2);
  });

  it('simulates regional weather disasters (flash flood & sandstorm) with traction loss, LiDAR attenuation, and obstacle avoidance stress tests', () => {
    // Verify regional biome -> disaster mapping
    expect(getRegionalDisasterForRegion('tropical')).toBe('monsoon_flash_flood');
    expect(getRegionalDisasterForRegion('arid')).toBe('desert_sandstorm');
    expect(getRegionalDisasterForRegion('himalayan')).toBe('alpine_blizzard');
    expect(getRegionalDisasterForRegion('temperate')).toBe('temperate_squall');

    const calmImpact = computeWeatherPathfindingImpact(
      { enabled: true, windSpeedKmh: 8, windDirectionDeg: 240, rainIntensityPct: 0, dustStormPct: 0, disasterId: 'none' },
      32,
      45
    );
    const floodSpec = WEATHER_DISASTER_SPECS.monsoon_flash_flood;
    const floodImpact = computeWeatherPathfindingImpact(
      floodSpec.config,
      floodSpec.suggestedMoisturePct,
      floodSpec.suggestedCompactionPct
    );
    expect(floodImpact.disasterId).toBe('monsoon_flash_flood');
    expect(floodImpact.soilTractionPct).toBeLessThan(60);
    expect(floodImpact.wheelSlipPct).toBeGreaterThan(28);
    expect(floodImpact.effectiveMoisturePct).toBeGreaterThan(85);
    expect(floodImpact.lidarRangeFactor).toBeLessThan(calmImpact.lidarRangeFactor);

    const sandSpec = WEATHER_DISASTER_SPECS.desert_sandstorm;
    const sandImpact = computeWeatherPathfindingImpact(
      sandSpec.config,
      sandSpec.suggestedMoisturePct,
      sandSpec.suggestedCompactionPct
    );
    expect(sandImpact.disasterId).toBe('desert_sandstorm');
    expect(sandImpact.lidarRangeFactor).toBeLessThan(0.65);
    expect(sandImpact.soilTractionPct).toBeLessThan(calmImpact.soilTractionPct - 15);
    expect(sandImpact.windDriftDegPerSec).toBeGreaterThan(calmImpact.windDriftDegPerSec);

    // Engine stress test: Flash Flood spawns storm hazards & forces obstacle reroutes with degraded traction
    const installedParts = new Set([
      'imu_tof',
      'maixsense_cam',
      'estop_tool',
      'maixsense_a075v',
      'thermal_sensor',
      'corner_guard',
    ] as const);
    const manualIdle = { forward: false, backward: false, left: false, right: false, fire: false };
    const engine = new FieldMissionEngine();
    engine.setObstaclePolicy('reroute');
    engine.setBiomeEnvironment(computeEffectiveEnvironment('tropical', 'summer', 'rain'));
    engine.triggerWeatherDisaster('monsoon_flash_flood', 35);

    const activeFloodHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);
    expect(activeFloodHud.activeDisasterId).toBe('monsoon_flash_flood');
    expect(activeFloodHud.soilTractionPct).toBeLessThan(62);
    expect(activeFloodHud.wheelSlipPct).toBeGreaterThan(25);
    expect(activeFloodHud.lidarReachPct).toBeLessThan(90);

    engine.startOrPause();
    for (let i = 0; i < 360; i++) {
      engine.step(0.05, new Set(installedParts), 'laser', manualIdle);
    }

    const postFloodHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);
    expect(postFloodHud.disasterAvoidanceCount).toBeGreaterThan(0);
    expect(postFloodHud.replanCount).toBeGreaterThan(0);
    expect(postFloodHud.tractionLossEvents).toBeGreaterThanOrEqual(0);

    // Switch to Arid Sandstorm and confirm heavier LiDAR attenuation & steering avoidance under dust
    engine.setBiomeEnvironment(computeEffectiveEnvironment('arid', 'summer', 'drought'));
    engine.triggerWeatherDisaster('desert_sandstorm', 30);
    const sandHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);
    expect(sandHud.activeDisasterId).toBe('desert_sandstorm');
    expect(sandHud.lidarReachPct).toBeLessThan(65);
    for (let i = 0; i < 240; i++) {
      engine.step(0.05, new Set(installedParts), 'laser', manualIdle);
    }
    const postSandHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);
    expect(postSandHud.disasterAvoidanceCount).toBeGreaterThanOrEqual(postFloodHud.disasterAvoidanceCount);

    // Clearing storm restores nominal telemetry & clears injected hazards
    engine.clearWeatherDisaster();
    const clearedHud = engine.getHudSnapshot('MISSION', new Set(installedParts), 'laser', true);
    expect(clearedHud.activeDisasterId).toBe('none');
    expect(clearedHud.lidarReachPct).toBeGreaterThanOrEqual(98);
    expect(clearedHud.disasterRemainingS).toBe(0);
  });

  it('simulates extreme thermal runaway, sustained motor voltage drops, BMS protection, and CSV export across multi-row weeding', () => {
    const starterBlocks = createStarterSnapGridBlocks();
    const aridEnv = computeEffectiveEnvironment('arid', 'summer', 'heatwave');
    const physics = solveSnapGridEngineering(starterBlocks, aridEnv);

    // 1. Unprotected extreme cascade across 10 dense weed rows -> thermal runaway + brownout trip
    const cascadePreset = MULTI_ROW_STRESS_PRESETS.extreme_runaway_cascade;
    const unprotected = runMultiRowStressTest(starterBlocks, physics, aridEnv, {
      scenarioId: cascadePreset.id,
      rowCount: cascadePreset.rowCount,
      weedDensityPerM2: cascadePreset.weedDensityPerM2,
      sustainedMotorLoadPct: cascadePreset.sustainedMotorLoadPct,
      ambientHeatWaveC: cascadePreset.ambientHeatWaveC,
      batterySohPct: cascadePreset.batterySohPct,
      coolingBlockedPct: cascadePreset.coolingBlockedPct,
      protectionCutoffsEnabled: false,
    });

    expect(unprotected.rowMetrics.length).toBe(10);
    expect(unprotected.runawayRiskStatus).toBe('Thermal Runaway');
    expect(unprotected.thermalRunawayOnsetSec).not.toBeNull();
    expect(unprotected.peakDriverTempC).toBeGreaterThanOrEqual(95);
    expect(unprotected.brownoutTriggered).toBe(true);
    expect(unprotected.minBusVoltageV).toBeLessThanOrEqual(10.2);
    expect(unprotected.maxVoltageDropV).toBeGreaterThan(1.8);
    expect(unprotected.overallVerdict).toBe('Critical Failure');
    expect(unprotected.mitigations.length).toBeGreaterThan(1);

    // 2. Arming BMS UVLO & thermal derating throttles load, records protection trips, and cuts peak temperature
    const protectedRun = runMultiRowStressTest(starterBlocks, physics, aridEnv, {
      scenarioId: cascadePreset.id,
      rowCount: cascadePreset.rowCount,
      weedDensityPerM2: cascadePreset.weedDensityPerM2,
      sustainedMotorLoadPct: cascadePreset.sustainedMotorLoadPct,
      ambientHeatWaveC: cascadePreset.ambientHeatWaveC,
      batterySohPct: cascadePreset.batterySohPct,
      coolingBlockedPct: cascadePreset.coolingBlockedPct,
      protectionCutoffsEnabled: true,
    });
    expect(protectedRun.protectionTripsCount).toBeGreaterThan(0);
    expect(protectedRun.peakDriverTempC).toBeLessThan(unprotected.peakDriverTempC);

    // 3. Clean cooling + healthy battery (100% SoH) + nominal load survives multi-row weeding safely
    const temperateEnv = computeEffectiveEnvironment('temperate', 'spring', 'normal');
    const cleanPhysics = solveSnapGridEngineering(starterBlocks, temperateEnv);
    const healthyRun = runMultiRowStressTest(starterBlocks, cleanPhysics, temperateEnv, {
      scenarioId: 'monsoon_clay_overload',
      rowCount: 4,
      weedDensityPerM2: 14,
      sustainedMotorLoadPct: 74,
      ambientHeatWaveC: 22,
      batterySohPct: 100,
      coolingBlockedPct: 0,
      protectionCutoffsEnabled: true,
    });
    expect(healthyRun.runawayRiskStatus).toBe('Safe');
    expect(healthyRun.brownoutTriggered).toBe(false);
    expect(healthyRun.rowsSurvived).toBe(4);
    expect(healthyRun.overallVerdict).toBe('Pass');

    // 4. CSV trace export integrity
    const csv = buildMultiRowStressCsv('Starter Rover', unprotected);
    expect(csv.rowCount).toBe(unprotected.trace.length);
    const lines = csv.csvText.split('\n');
    expect(lines[0]).toContain('bus_voltage_v');
    expect(lines[0]).toContain('driver_temp_c');
    expect(lines.length).toBe(unprotected.trace.length + 1);
  });
});



