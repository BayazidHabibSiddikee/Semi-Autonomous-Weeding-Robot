import { EffectiveEnvironmentPhysics } from './farmCareerCatalog';
import { SnapGridBlock, SnapGridEngineeringReport } from './snapGridBuilderEngine';

export type StressWorkloadId =
  | 'monsoon_mud_tillage'
  | 'alpine_terrace_climb'
  | 'desert_midday_laser'
  | 'dense_canopy_vision';

export type VisionResolutionId = '640x480' | '1280x720' | '1920x1080';
export type ComputeTargetBenchmarkId = 'esp32_s3' | 'rpi_5' | 'jetson_orin_nano';

export interface HardwareWorkloadPreset {
  id: StressWorkloadId;
  label: string;
  shortLabel: string;
  description: string;
  dutyCyclePct: number;
  slopeBurstDeg: number;
  mudDragFactor: number;
  ambientBoostC: number;
  visionResolution: VisionResolutionId;
  laserPulseHz: number;
}

export const HARDWARE_WORKLOAD_PRESETS: Record<StressWorkloadId, HardwareWorkloadPreset> = {
  monsoon_mud_tillage: {
    id: 'monsoon_mud_tillage',
    label: 'Monsoon Mud & Heavy Tillage',
    shortLabel: 'Mud Tillage',
    description: 'High rolling drag, saturated clay slip spikes, and sustained drivetrain draw.',
    dutyCyclePct: 86,
    slopeBurstDeg: 16,
    mudDragFactor: 1.65,
    ambientBoostC: 4,
    visionResolution: '640x480',
    laserPulseHz: 4,
  },
  alpine_terrace_climb: {
    id: 'alpine_terrace_climb',
    label: 'Highland Steep Terrace Climb',
    shortLabel: 'Steep Climb',
    description: '24° terrace incline torque peaks with thin-air convective cooling derating.',
    dutyCyclePct: 92,
    slopeBurstDeg: 24,
    mudDragFactor: 1.25,
    ambientBoostC: 0,
    visionResolution: '1280x720',
    laserPulseHz: 3,
  },
  desert_midday_laser: {
    id: 'desert_midday_laser',
    label: 'Arid Midday High-Duty Laser Sweep',
    shortLabel: 'Desert Laser',
    description: 'Elevated +12°C radiative soak and 94% optical weed-zapper firing duty cycle.',
    dutyCyclePct: 94,
    slopeBurstDeg: 10,
    mudDragFactor: 1.12,
    ambientBoostC: 12,
    visionResolution: '640x480',
    laserPulseHz: 11,
  },
  dense_canopy_vision: {
    id: 'dense_canopy_vision',
    label: 'Dense Canopy OpenCV + Multi-Arm Tend',
    shortLabel: 'Canopy Vision',
    description: 'HD canopy stereo tracking with articulated manipulator slew and pruner bursts.',
    dutyCyclePct: 80,
    slopeBurstDeg: 12,
    mudDragFactor: 1.2,
    ambientBoostC: 3,
    visionResolution: '1920x1080',
    laserPulseHz: 6,
  },
};

export const HARDWARE_WORKLOAD_LIST: HardwareWorkloadPreset[] = Object.values(
  HARDWARE_WORKLOAD_PRESETS
);

export interface HardwareBenchmarkInput {
  workloadId: StressWorkloadId;
  dutyCyclePct: number;
  slopeBurstDeg: number;
  mudDragFactor: number;
  visionResolution: VisionResolutionId;
  computeTargetId: ComputeTargetBenchmarkId;
  coolingAirflowMultiplier?: number;
}

export interface MotorTorqueCurvePoint {
  timeSec: number;
  loadTorqueNm: number;
  continuousRatedNm: number;
  peakRatedNm: number;
  wheelSlipPct: number;
  efficiencyPct: number;
}

export interface LaserThermalCurvePoint {
  timeSec: number;
  phase: 'firing' | 'cooldown';
  junctionTempC: number;
  heatsinkTempC: number;
  safeLimitC: number;
  dissipationW: number;
}

export interface OpenCvPipelineStageMetric {
  stage: string;
  esp32Ms: number;
  sbcMs: number;
  edgeAiMs: number;
}

export interface OpenCvComputeBenchmarkRow {
  targetId: ComputeTargetBenchmarkId;
  label: string;
  isActiveTarget: boolean;
  frameLatencyMs: number;
  sustainedFps: number;
  throttledFps: number;
  thermalThrottlePct: number;
  cpuLoadPct: number;
  memoryMb: number;
  status: 'Nominal' | 'Thermal Throttled' | 'FPS Drop';
}

export interface HardwareStressBenchmarkResult {
  workload: HardwareWorkloadPreset;
  effectiveAmbientC: number;
  torqueCurve: MotorTorqueCurvePoint[];
  thermalCurve: LaserThermalCurvePoint[];
  pipelineStages: OpenCvPipelineStageMetric[];
  computeFpsRows: OpenCvComputeBenchmarkRow[];
  peakTorqueLoadNm: number;
  continuousTorqueCeilingNm: number;
  torqueHeadroomPct: number;
  peakSlipPct: number;
  torqueStatus: 'Nominal' | 'Marginal' | 'Stall Risk';
  peakLaserTempC: number;
  steadyCoolingTempC: number;
  thermalTimeConstantSec: number;
  thermalDerateTriggered: boolean;
  thermalStatus: 'Nominal' | 'Thermal Derate' | 'Overheat Trip';
  activeComputeFps: number;
  activeComputeLatencyMs: number;
  activeComputeStatus: 'Nominal' | 'Thermal Throttled' | 'FPS Drop';
  hasTrackedChassis: boolean;
  hasLaserMounted: boolean;
  hasVisionMounted: boolean;
}

const COMPUTE_BENCH_SPECS: Record<
  ComputeTargetBenchmarkId,
  {
    label: string;
    captureBaseMs: number;
    preprocBaseMs: number;
    inferBaseMs: number;
    ikPostBaseMs: number;
    safeThrottleTempC: number;
    ramCapMb: number;
  }
> = {
  esp32_s3: {
    label: 'ESP32-S3 MCU',
    captureBaseMs: 11,
    preprocBaseMs: 19,
    inferBaseMs: 42,
    ikPostBaseMs: 9,
    safeThrottleTempC: 50,
    ramCapMb: 8,
  },
  rpi_5: {
    label: 'Field SBC ARM64',
    captureBaseMs: 5.5,
    preprocBaseMs: 7.2,
    inferBaseMs: 14.5,
    ikPostBaseMs: 3.1,
    safeThrottleTempC: 46,
    ramCapMb: 512,
  },
  jetson_orin_nano: {
    label: 'Edge AI Compute Stack',
    captureBaseMs: 2.8,
    preprocBaseMs: 3.2,
    inferBaseMs: 5.1,
    ikPostBaseMs: 1.6,
    safeThrottleTempC: 48,
    ramCapMb: 2048,
  },
};

export function runHardwareStressBenchmark(
  blocks: SnapGridBlock[],
  physics: SnapGridEngineeringReport,
  env: EffectiveEnvironmentPhysics,
  input: HardwareBenchmarkInput
): HardwareStressBenchmarkResult {
  const workload = HARDWARE_WORKLOAD_PRESETS[input.workloadId];
  const duty = Math.max(0.25, Math.min(1, input.dutyCyclePct / 100));
  const coolingFlow = Math.max(0.65, Math.min(1.6, input.coolingAirflowMultiplier ?? 1));
  const effectiveAmbientC = Number((env.temperatureC + workload.ambientBoostC).toFixed(1));
  const hasTrackedChassis = physics.trackedBaseCount > 0 || physics.trackCount > 0;
  const hasLaserMounted = physics.capabilities.includes('laser');
  const hasVisionMounted =
    physics.capabilities.includes('opencv') || physics.capabilities.includes('lidar');

  // 1. Simulated Motor Torque & Wheel/Track Slip Curve (0..60s stress burst)
  const continuousRatedNm = Number((Math.max(12, physics.availableTorqueNm) * 0.82).toFixed(1));
  const peakRatedNm = Number(Math.max(16, physics.availableTorqueNm).toFixed(1));
  const resFactor =
    input.visionResolution === '1920x1080'
      ? 1.95
      : input.visionResolution === '1280x720'
      ? 1.38
      : 1.0;

  const torqueCurve: MotorTorqueCurvePoint[] = [];
  let peakTorqueLoadNm = 0;
  let peakSlipPct = 0;

  for (let t = 0; t <= 60; t += 5) {
    // Simulated terrain grade & clay resistance pulse cresting around 25-40s
    const gustPhase = 0.55 + 0.45 * Math.sin((t / 60) * Math.PI);
    const localGradeDeg = input.slopeBurstDeg * (0.55 + 0.45 * gustPhase);
    const sinTheta = Math.sin((localGradeDeg * Math.PI) / 180);
    const rrDrag = 0.085 * input.mudDragFactor;
    const armSlewTorque = physics.armDofCount > 0 ? 1.8 * duty : 0;

    const loadNm = Number(
      (
        physics.totalMassKg * 9.81 * (sinTheta + rrDrag) * 0.17 * (0.78 + 0.34 * duty) +
        armSlewTorque
      ).toFixed(1)
    );

    const tractionGrip = Math.max(0.28, physics.effectiveTraction - (hasTrackedChassis ? 0 : 0.08));
    const torqueRatio = loadNm / Math.max(1, peakRatedNm);
    const slipPct = Number(
      Math.min(
        48,
        Math.max(
          1.2,
          (torqueRatio * 14 * input.mudDragFactor) / tractionGrip + (hasTrackedChassis ? 0 : 4.2)
        )
      ).toFixed(1)
    );
    const effPct = Number(
      Math.max(54, Math.min(93, 91 - slipPct * 0.55 - Math.max(0, torqueRatio - 0.75) * 18)).toFixed(1)
    );

    peakTorqueLoadNm = Math.max(peakTorqueLoadNm, loadNm);
    peakSlipPct = Math.max(peakSlipPct, slipPct);

    torqueCurve.push({
      timeSec: t,
      loadTorqueNm: loadNm,
      continuousRatedNm,
      peakRatedNm,
      wheelSlipPct: slipPct,
      efficiencyPct: effPct,
    });
  }

  const torqueHeadroomPct = Number(
    (((peakRatedNm - peakTorqueLoadNm) / Math.max(1, peakRatedNm)) * 100).toFixed(1)
  );
  const torqueStatus: HardwareStressBenchmarkResult['torqueStatus'] =
    peakTorqueLoadNm > peakRatedNm
      ? 'Stall Risk'
      : peakTorqueLoadNm > continuousRatedNm
      ? 'Marginal'
      : 'Nominal';

  // 2. Laser Thermal Dissipation Curve (0..70s active firing, 75..120s passive/fan cooldown)
  const airDensityScale = Math.max(0.74, env.elevationAirDensityPct / 100);
  const rThJunctionToAmbient = (0.72 / (airDensityScale * coolingFlow)); // C/W
  const thermalTimeConstantSec = Number((26 / coolingFlow).toFixed(1));
  const laserPowerInW = hasLaserMounted ? 45 * duty * (0.65 + workload.laserPulseHz * 0.05) : 22 * duty;
  const wasteHeatW = laserPowerInW * 0.76; // optical efficiency ~24%
  const safeLimitC = 82;

  const thermalCurve: LaserThermalCurvePoint[] = [];
  let diodeTemp = effectiveAmbientC + 3;
  let heatsinkTemp = effectiveAmbientC + 1;
  let peakLaserTempC = diodeTemp;
  let steadyCoolingTempC = diodeTemp;
  const dt = 5;

  for (let t = 0; t <= 120; t += dt) {
    const firing = t <= 70;
    const pHeat = firing ? wasteHeatW : 2.5;
    const dissipationW = Number(
      Math.max(0, (diodeTemp - effectiveAmbientC) / rThJunctionToAmbient).toFixed(1)
    );

    if (t > 0) {
      const targetEq = effectiveAmbientC + pHeat * rThJunctionToAmbient;
      const alpha = 1 - Math.exp(-dt / thermalTimeConstantSec);
      diodeTemp = diodeTemp + (targetEq - diodeTemp) * alpha;
      const sinkEq = effectiveAmbientC + pHeat * rThJunctionToAmbient * 0.62;
      heatsinkTemp = heatsinkTemp + (sinkEq - heatsinkTemp) * (alpha * 0.82);
    }

    peakLaserTempC = Math.max(peakLaserTempC, Number(diodeTemp.toFixed(1)));
    steadyCoolingTempC = Number(diodeTemp.toFixed(1));

    thermalCurve.push({
      timeSec: t,
      phase: firing ? 'firing' : 'cooldown',
      junctionTempC: Number(diodeTemp.toFixed(1)),
      heatsinkTempC: Number(heatsinkTemp.toFixed(1)),
      safeLimitC,
      dissipationW,
    });
  }

  const thermalDerateTriggered = peakLaserTempC >= safeLimitC;
  const thermalStatus: HardwareStressBenchmarkResult['thermalStatus'] =
    peakLaserTempC >= safeLimitC + 9
      ? 'Overheat Trip'
      : thermalDerateTriggered
      ? 'Thermal Derate'
      : 'Nominal';

  // 3. OpenCV Vision Pipeline Latency & FPS across Hardware Targets
  const clarityPenalty = Math.max(0.88, 1.18 - env.sensorClarityFactor * 0.3);
  const armIkPenalty = physics.armDofCount > 0 ? 1.15 : 1.0;

  const computeFpsRows: OpenCvComputeBenchmarkRow[] = (
    Object.keys(COMPUTE_BENCH_SPECS) as ComputeTargetBenchmarkId[]
  ).map((tid) => {
    const spec = COMPUTE_BENCH_SPECS[tid];
    const capMs = spec.captureBaseMs * (0.7 + 0.3 * resFactor);
    const prepMs = spec.preprocBaseMs * resFactor * clarityPenalty;
    const infMs = spec.inferBaseMs * resFactor * (0.85 + 0.25 * duty);
    const ikMs = spec.ikPostBaseMs * armIkPenalty;
    const frameLatencyMs = Number((capMs + prepMs + infMs + ikMs).toFixed(1));
    const sustainedFps = Number((1000 / Math.max(1, frameLatencyMs)).toFixed(1));

    const thermalHeadroom = spec.safeThrottleTempC - effectiveAmbientC / airDensityScale;
    const thermalThrottlePct =
      thermalHeadroom < 8
        ? Math.min(36, Math.round((8 - thermalHeadroom) * 2.4 + duty * 6))
        : 0;
    const throttledFps = Number((sustainedFps * (1 - thermalThrottlePct / 100)).toFixed(1));
    const cpuLoadPct = Math.min(99, Math.round(42 + duty * 36 + (resFactor - 1) * 18));
    const memoryMb = Number((tid === 'esp32_s3' ? 4.8 * resFactor : 58 * resFactor).toFixed(1));

    const status: OpenCvComputeBenchmarkRow['status'] =
      throttledFps < 12
        ? 'FPS Drop'
        : thermalThrottlePct > 0
        ? 'Thermal Throttled'
        : 'Nominal';

    return {
      targetId: tid,
      label: spec.label,
      isActiveTarget: tid === input.computeTargetId,
      frameLatencyMs,
      sustainedFps,
      throttledFps,
      thermalThrottlePct,
      cpuLoadPct,
      memoryMb,
      status,
    };
  });

  const pipelineStages: OpenCvPipelineStageMetric[] = [
    {
      stage: 'Frame Capture',
      esp32Ms: Number((COMPUTE_BENCH_SPECS.esp32_s3.captureBaseMs * (0.7 + 0.3 * resFactor)).toFixed(1)),
      sbcMs: Number((COMPUTE_BENCH_SPECS.rpi_5.captureBaseMs * (0.7 + 0.3 * resFactor)).toFixed(1)),
      edgeAiMs: Number((COMPUTE_BENCH_SPECS.jetson_orin_nano.captureBaseMs * (0.7 + 0.3 * resFactor)).toFixed(1)),
    },
    {
      stage: 'Undistort & ROI',
      esp32Ms: Number((COMPUTE_BENCH_SPECS.esp32_s3.preprocBaseMs * resFactor * clarityPenalty).toFixed(1)),
      sbcMs: Number((COMPUTE_BENCH_SPECS.rpi_5.preprocBaseMs * resFactor * clarityPenalty).toFixed(1)),
      edgeAiMs: Number((COMPUTE_BENCH_SPECS.jetson_orin_nano.preprocBaseMs * resFactor * clarityPenalty).toFixed(1)),
    },
    {
      stage: 'OpenCV Inference',
      esp32Ms: Number((COMPUTE_BENCH_SPECS.esp32_s3.inferBaseMs * resFactor * (0.85 + 0.25 * duty)).toFixed(1)),
      sbcMs: Number((COMPUTE_BENCH_SPECS.rpi_5.inferBaseMs * resFactor * (0.85 + 0.25 * duty)).toFixed(1)),
      edgeAiMs: Number((COMPUTE_BENCH_SPECS.jetson_orin_nano.inferBaseMs * resFactor * (0.85 + 0.25 * duty)).toFixed(1)),
    },
    {
      stage: 'Tracker & Arm IK',
      esp32Ms: Number((COMPUTE_BENCH_SPECS.esp32_s3.ikPostBaseMs * armIkPenalty).toFixed(1)),
      sbcMs: Number((COMPUTE_BENCH_SPECS.rpi_5.ikPostBaseMs * armIkPenalty).toFixed(1)),
      edgeAiMs: Number((COMPUTE_BENCH_SPECS.jetson_orin_nano.ikPostBaseMs * armIkPenalty).toFixed(1)),
    },
  ];

  const activeRow =
    computeFpsRows.find((r) => r.targetId === input.computeTargetId) ?? computeFpsRows[0];

  return {
    workload,
    effectiveAmbientC,
    torqueCurve,
    thermalCurve,
    pipelineStages,
    computeFpsRows,
    peakTorqueLoadNm,
    continuousTorqueCeilingNm: continuousRatedNm,
    torqueHeadroomPct,
    peakSlipPct,
    torqueStatus,
    peakLaserTempC,
    steadyCoolingTempC,
    thermalTimeConstantSec,
    thermalDerateTriggered,
    thermalStatus,
    activeComputeFps: activeRow.throttledFps,
    activeComputeLatencyMs: activeRow.frameLatencyMs,
    activeComputeStatus: activeRow.status,
    hasTrackedChassis,
    hasLaserMounted,
    hasVisionMounted,
  };
}

export type MultiRowStressScenarioId =
  | 'monsoon_clay_overload'
  | 'arid_heatwave_runaway'
  | 'alpine_voltage_brownout'
  | 'extreme_runaway_cascade';

export interface MultiRowStressPreset {
  id: MultiRowStressScenarioId;
  label: string;
  shortLabel: string;
  description: string;
  rowCount: number;
  weedDensityPerM2: number;
  sustainedMotorLoadPct: number;
  ambientHeatWaveC: number;
  batterySohPct: number;
  coolingBlockedPct: number;
  protectionCutoffsEnabled: boolean;
}

export const MULTI_ROW_STRESS_PRESETS: Record<
  MultiRowStressScenarioId,
  MultiRowStressPreset
> = {
  monsoon_clay_overload: {
    id: 'monsoon_clay_overload',
    label: '6-Row Monsoon Clay Overload',
    shortLabel: 'Monsoon Clay',
    description:
      'Sustained wheel/track slip in waterlogged clay rows forces high drivetrain amperage and sustained bus voltage sag.',
    rowCount: 6,
    weedDensityPerM2: 26,
    sustainedMotorLoadPct: 112,
    ambientHeatWaveC: 34,
    batterySohPct: 86,
    coolingBlockedPct: 28,
    protectionCutoffsEnabled: true,
  },
  arid_heatwave_runaway: {
    id: 'arid_heatwave_runaway',
    label: '8-Row Desert Heatwave Laser Soak',
    shortLabel: 'Heatwave Runaway',
    description:
      '46°C radiative heat + dust-fouled heatsink fins trigger positive-feedback driver MOSFET & diode heating across 8 weed-dense rows.',
    rowCount: 8,
    weedDensityPerM2: 34,
    sustainedMotorLoadPct: 108,
    ambientHeatWaveC: 46,
    batterySohPct: 82,
    coolingBlockedPct: 52,
    protectionCutoffsEnabled: false,
  },
  alpine_voltage_brownout: {
    id: 'alpine_voltage_brownout',
    label: '6-Row Highland Terrace Climb & Sag',
    shortLabel: 'Grade Brownout',
    description:
      'Continuous steep terrace ascents with elevated cell impedance cause terminal voltage drops near UVLO brownout threshold.',
    rowCount: 6,
    weedDensityPerM2: 20,
    sustainedMotorLoadPct: 124,
    ambientHeatWaveC: 24,
    batterySohPct: 72,
    coolingBlockedPct: 18,
    protectionCutoffsEnabled: true,
  },
  extreme_runaway_cascade: {
    id: 'extreme_runaway_cascade',
    label: '10-Row Unprotected Cascade Failure',
    shortLabel: 'Cascade Extreme',
    description:
      'Aged cells (66% SoH), blocked cooling vents (65%), and 132% motor overload couple severe voltage droop into unmitigated thermal runaway.',
    rowCount: 10,
    weedDensityPerM2: 40,
    sustainedMotorLoadPct: 132,
    ambientHeatWaveC: 49,
    batterySohPct: 66,
    coolingBlockedPct: 65,
    protectionCutoffsEnabled: false,
  },
};

export const MULTI_ROW_STRESS_LIST: MultiRowStressPreset[] = Object.values(
  MULTI_ROW_STRESS_PRESETS
);

export interface MultiRowStressInput {
  scenarioId: MultiRowStressScenarioId;
  rowCount: number;
  weedDensityPerM2: number;
  sustainedMotorLoadPct: number;
  ambientHeatWaveC: number;
  batterySohPct: number;
  coolingBlockedPct: number;
  protectionCutoffsEnabled: boolean;
}

export interface MultiRowStressTracePoint {
  timeSec: number;
  rowNumber: number;
  busVoltageV: number;
  openCircuitV: number;
  voltageDropV: number;
  driverTempC: number;
  actuatorTempC: number;
  cellTempC: number;
  thermalRunawayLimitC: number;
  brownoutLimitV: number;
  currentDrawA: number;
  motorPowerW: number;
  throttledByProtection: boolean;
  eventTag: string | null;
}

export interface MultiRowStressRowSummary {
  rowNumber: number;
  durationSec: number;
  weedsTargeted: number;
  minVoltageV: number;
  avgDropV: number;
  peakDriverTempC: number;
  peakActuatorTempC: number;
  peakCellTempC: number;
  slipPct: number;
  rowStatus: 'Pass' | 'Voltage Sag' | 'Thermal Derate' | 'Runaway / Brownout';
}

export interface MultiRowStressResult {
  scenario: MultiRowStressPreset;
  totalDurationSec: number;
  totalWeedsTargeted: number;
  trace: MultiRowStressTracePoint[];
  rowMetrics: MultiRowStressRowSummary[];
  peakDriverTempC: number;
  peakActuatorTempC: number;
  peakCellTempC: number;
  maxThermalSlopeCPerMin: number;
  thermalRunawayOnsetSec: number | null;
  runawayRiskStatus: 'Safe' | 'Thermal Drift' | 'Thermal Runaway';
  minBusVoltageV: number;
  maxVoltageDropV: number;
  sustainedDropPct: number;
  brownoutDurationSec: number;
  brownoutTriggered: boolean;
  voltageStatus: 'Nominal' | 'Sustained Sag' | 'Brownout Trip';
  peakCurrentA: number;
  energyConsumedWh: number;
  endSocPct: number;
  rowsSurvived: number;
  overallVerdict: 'Pass' | 'Degraded' | 'Critical Failure';
  protectionTripsCount: number;
  mitigations: string[];
}

export function runMultiRowStressTest(
  blocks: SnapGridBlock[],
  physics: SnapGridEngineeringReport,
  env: EffectiveEnvironmentPhysics,
  input: MultiRowStressInput
): MultiRowStressResult {
  const scenario = MULTI_ROW_STRESS_PRESETS[input.scenarioId];
  const rowCount = Math.max(2, Math.min(12, Math.round(input.rowCount)));
  const weedDensity = Math.max(8, Math.min(45, input.weedDensityPerM2));
  const loadFactor = Math.max(0.6, Math.min(1.45, input.sustainedMotorLoadPct / 100));
  const ambientC = Math.max(15, Math.min(58, input.ambientHeatWaveC));
  const sohNorm = Math.max(0.55, Math.min(1.0, input.batterySohPct / 100));
  const blockedNorm = Math.max(0, Math.min(0.75, input.coolingBlockedPct / 100));

  const batteryBlockCount = Math.max(
    1,
    blocks.filter((b) => b.partId.includes('battery')).length
  );
  const packWh = Math.max(180, physics.batteryCapacityWh * sohNorm);
  const hasTracks = physics.trackedBaseCount > 0 || physics.trackCount > 0;
  const hasArm = physics.armDofCount > 0;
  const hasLaser = physics.capabilities.includes('laser');

  // 3S-equivalent telemetry bus (nominal 12.6V full -> 9.6V UVLO, 10.2V brownout threshold)
  const brownoutLimitV = 10.2;
  const uvloCutoffV = 9.6;
  const thermalRunawayLimitC = 95;
  const derateTriggerC = 84;

  // Parallel packs reduce internal impedance; low SoH & extreme heat raise internal resistance
  const basePackRIntOhm = (0.095 / Math.sqrt(batteryBlockCount)) * (1 + (1 - sohNorm) * 2.15);
  const airDensityCool = Math.max(0.72, env.elevationAirDensityPct / 100);
  const coolingEff = Math.max(0.24, (1 - blockedNorm * 0.84) * airDensityCool);
  const massDragScale = Math.max(0.85, physics.totalMassKg / 22);

  const secPerRow = 18;
  const dt = 2; // 2-second deterministic physics step across multi-row sweep
  const totalDurationSec = rowCount * secPerRow;

  let soc = 0.96;
  let driverTemp = ambientC + 4;
  let actuatorTemp = ambientC + 5;
  let cellTemp = ambientC + 2;
  let prevDriverTemp = driverTemp;

  let peakDriverTempC = driverTemp;
  let peakActuatorTempC = actuatorTemp;
  let peakCellTempC = cellTemp;
  let maxThermalSlopeCPerMin = 0;
  let thermalRunawayOnsetSec: number | null = null;
  let minBusVoltageV = 12.6;
  let maxVoltageDropV = 0;
  let brownoutDurationSec = 0;
  let peakCurrentA = 0;
  let energyConsumedWh = 0;
  let protectionTripsCount = 0;
  let totalWeedsTargeted = 0;

  const trace: MultiRowStressTracePoint[] = [];
  const rowAggs = new Map<
    number,
    {
      minV: number;
      dropSum: number;
      samples: number;
      peakDriverC: number;
      peakActuatorC: number;
      peakCellC: number;
      weeds: number;
      tripped: boolean;
      sagged: boolean;
    }
  >();

  for (let r = 1; r <= rowCount; r++) {
    const weedsInRow = Math.round(weedDensity * 1.45 * (0.9 + ((r % 3) * 0.08)));
    totalWeedsTargeted += weedsInRow;
    rowAggs.set(r, {
      minV: 13.0,
      dropSum: 0,
      samples: 0,
      peakDriverC: driverTemp,
      peakActuatorC: actuatorTemp,
      peakCellC: cellTemp,
      weeds: weedsInRow,
      tripped: false,
      sagged: false,
    });
  }

  for (let t = 0; t <= totalDurationSec; t += dt) {
    const rowNumber = Math.min(rowCount, Math.floor(t / secPerRow) + 1);
    const rowPhase = (t % secPerRow) / secPerRow;
    const isTurnaround = rowPhase > 0.86 && rowNumber < rowCount;

    // Mechanical demand pulses during dense weed cluster + row headland pivot
    const weedPulse =
      1 + 0.14 * Math.sin(t * 0.45) + (weedDensity / 45) * 0.18 + (isTurnaround ? 0.18 : 0);
    const baseMechanicalW =
      (hasTracks ? 86 : 96) * massDragScale * loadFactor * weedPulse +
      (hasArm ? 18 * (weedDensity / 35) : 0);
    const weedToolW = (hasLaser ? 44 : 28) * (0.55 + (weedDensity / 45) * 0.65);

    // Thermal derating or UVLO cutoff when protection system is armed
    const shouldProtectThrottle =
      input.protectionCutoffsEnabled &&
      (driverTemp >= derateTriggerC || actuatorTemp >= 88 || cellTemp >= 64);
    const throttleScale = shouldProtectThrottle ? 0.48 : 1.0;

    // Copper MOSFET R_ds(on) grows with driver temperature: creates positive feedback under load
    const copperTempFactor = 1 + 0.0046 * Math.max(0, driverTemp - 25);
    const vOc = Number((10.95 + 1.65 * Math.pow(Math.max(0.02, soc), 0.72)).toFixed(2));
    const cellTempRMult = cellTemp < 10 ? 1 + (10 - cellTemp) * 0.02 : 1 + Math.max(0, cellTemp - 42) * 0.008;
    const rIntEff = basePackRIntOhm * cellTempRMult;

    // Required power draws higher current as bus voltage sags (constant-power ESC compensation)
    const rawPowerReqW = (baseMechanicalW + weedToolW) * throttleScale;
    const prevApproxV = Math.max(8.4, vOc - 0.8);
    const rawCurrentA = rawPowerReqW / prevApproxV + (isTurnaround ? 2.4 : 0);

    // Solve I * R_int voltage drop with realistic quadratic clamp for stall surges
    const transientDrop = rawCurrentA * rIntEff;
    const voltageDropV = Number(Math.min(4.1, transientDrop).toFixed(2));
    let busVoltageV = Number(Math.max(7.8, vOc - voltageDropV).toFixed(2));

    // UVLO brownout protection clamp if voltage falls below 9.6V
    let uvloTripped = false;
    if (input.protectionCutoffsEnabled && busVoltageV <= uvloCutoffV) {
      uvloTripped = true;
      protectionTripsCount++;
      // Load shedding recovers terminal voltage slightly
      busVoltageV = Number(Math.min(vOc, busVoltageV + 0.45).toFixed(2));
    }

    const effectiveCurrentA = Number(
      (uvloTripped ? rawCurrentA * 0.35 : rawCurrentA).toFixed(1)
    );
    const motorPowerW = Number((busVoltageV * effectiveCurrentA).toFixed(1));

    if (t > 0) {
      const stepWh = (motorPowerW * dt) / 3600;
      energyConsumedWh += stepWh;
      soc = Math.max(0.02, soc - stepWh / packWh);

      // Coupled Joule heating: I^2 * R_mosfet(T) + switching loss vs. convective dissipation
      const driverJouleW = Math.pow(effectiveCurrentA, 1.85) * 0.098 * copperTempFactor;
      const driverCoolingW = (driverTemp - ambientC) * 0.56 * coolingEff;
      // Positive feedback exothermic self-heating above 88°C if unmitigated
      const exothermicDriverW =
        driverTemp > 88 ? Math.pow((driverTemp - 88) * 0.48, 1.38) * (shouldProtectThrottle ? 0.25 : 1.0) : 0;
      const dDriver = ((driverJouleW + exothermicDriverW - driverCoolingW) / 30) * dt;
      driverTemp = Math.max(ambientC, Math.min(148, driverTemp + dDriver));

      // Laser diode / weeding actuator junction heating across continuous rows
      const actuatorWasteW =
        weedToolW * throttleScale * 0.82 * (1 + Math.max(0, actuatorTemp - 45) * 0.004);
      const actuatorCoolingW = (actuatorTemp - ambientC) * 0.56 * coolingEff;
      const exothermicActW =
        actuatorTemp > 94 ? Math.pow((actuatorTemp - 94) * 0.32, 1.28) * (shouldProtectThrottle ? 0.25 : 1.0) : 0;
      const dActuator = ((actuatorWasteW + exothermicActW - actuatorCoolingW) / 38) * dt;
      actuatorTemp = Math.max(ambientC, Math.min(145, actuatorTemp + dActuator));

      // Battery cell pack I^2 * R_int internal self-heating + SEI exothermic runaway above 72°C
      const cellHeatW = Math.pow(effectiveCurrentA, 2) * rIntEff * 0.52;
      const cellCoolW = (cellTemp - ambientC) * 0.42 * coolingEff;
      const cellRunawayW = cellTemp > 72 ? (cellTemp - 72) * 1.45 * (shouldProtectThrottle ? 0.3 : 1.0) : 0;
      const dCell = ((cellHeatW + cellRunawayW - cellCoolW) / 72) * dt;
      cellTemp = Math.max(ambientC, Math.min(120, cellTemp + dCell));
    }

    const slopeCPerMin = ((driverTemp - prevDriverTemp) / dt) * 60;
    if (t > 0) {
      maxThermalSlopeCPerMin = Math.max(maxThermalSlopeCPerMin, slopeCPerMin);
    }
    prevDriverTemp = driverTemp;

    const hitRunawayHere =
      driverTemp >= thermalRunawayLimitC || actuatorTemp >= thermalRunawayLimitC || cellTemp >= 78;
    if (hitRunawayHere && thermalRunawayOnsetSec === null) {
      thermalRunawayOnsetSec = t;
    }

    let eventTag: string | null = null;
    if (hitRunawayHere && thermalRunawayOnsetSec === t) {
      eventTag = 'Thermal Runaway Onset';
    } else if (uvloTripped) {
      eventTag = 'UVLO Load Shed';
    } else if (shouldProtectThrottle) {
      eventTag = 'Thermal Derate';
      if (t % (dt * 3) === 0) protectionTripsCount++;
    } else if (busVoltageV <= brownoutLimitV) {
      eventTag = 'Voltage Brownout';
    }

    if (busVoltageV <= brownoutLimitV) {
      brownoutDurationSec += dt;
    }

    peakDriverTempC = Math.max(peakDriverTempC, driverTemp);
    peakActuatorTempC = Math.max(peakActuatorTempC, actuatorTemp);
    peakCellTempC = Math.max(peakCellTempC, cellTemp);
    minBusVoltageV = Math.min(minBusVoltageV, busVoltageV);
    maxVoltageDropV = Math.max(maxVoltageDropV, voltageDropV);
    peakCurrentA = Math.max(peakCurrentA, effectiveCurrentA);

    const agg = rowAggs.get(rowNumber);
    if (agg) {
      agg.minV = Math.min(agg.minV, busVoltageV);
      agg.dropSum += voltageDropV;
      agg.samples += 1;
      agg.peakDriverC = Math.max(agg.peakDriverC, driverTemp);
      agg.peakActuatorC = Math.max(agg.peakActuatorC, actuatorTemp);
      agg.peakCellC = Math.max(agg.peakCellC, cellTemp);
      if (hitRunawayHere || busVoltageV <= uvloCutoffV) agg.tripped = true;
      else if (busVoltageV <= brownoutLimitV || shouldProtectThrottle) agg.sagged = true;
    }

    trace.push({
      timeSec: t,
      rowNumber,
      busVoltageV,
      openCircuitV: vOc,
      voltageDropV,
      driverTempC: Number(driverTemp.toFixed(1)),
      actuatorTempC: Number(actuatorTemp.toFixed(1)),
      cellTempC: Number(cellTemp.toFixed(1)),
      thermalRunawayLimitC,
      brownoutLimitV,
      currentDrawA: effectiveCurrentA,
      motorPowerW,
      throttledByProtection: shouldProtectThrottle || uvloTripped,
      eventTag,
    });
  }

  const rowMetrics: MultiRowStressRowSummary[] = [];
  let rowsSurvived = 0;
  for (let r = 1; r <= rowCount; r++) {
    const agg = rowAggs.get(r)!;
    const avgDropV = Number((agg.dropSum / Math.max(1, agg.samples)).toFixed(2));
    const slipPct = Number(
      Math.min(
        46,
        Math.max(2.5, (loadFactor * 12) / Math.max(0.35, physics.effectiveTraction) + (hasTracks ? 0 : 4.5))
      ).toFixed(1)
    );
    const rowStatus: MultiRowStressRowSummary['rowStatus'] = agg.tripped
      ? 'Runaway / Brownout'
      : agg.peakDriverC >= derateTriggerC || agg.peakActuatorC >= 86
      ? 'Thermal Derate'
      : agg.sagged || avgDropV >= 1.35
      ? 'Voltage Sag'
      : 'Pass';
    if (rowStatus !== 'Runaway / Brownout') {
      rowsSurvived++;
    }
    rowMetrics.push({
      rowNumber: r,
      durationSec: secPerRow,
      weedsTargeted: agg.weeds,
      minVoltageV: Number(agg.minV.toFixed(2)),
      avgDropV,
      peakDriverTempC: Number(agg.peakDriverC.toFixed(1)),
      peakActuatorTempC: Number(agg.peakActuatorC.toFixed(1)),
      peakCellTempC: Number(agg.peakCellC.toFixed(1)),
      slipPct,
      rowStatus,
    });
  }

  const runawayRiskStatus: MultiRowStressResult['runawayRiskStatus'] =
    thermalRunawayOnsetSec !== null || peakDriverTempC >= thermalRunawayLimitC || peakActuatorTempC >= thermalRunawayLimitC
      ? 'Thermal Runaway'
      : peakDriverTempC >= derateTriggerC - 4 || peakActuatorTempC >= 82
      ? 'Thermal Drift'
      : 'Safe';

  const brownoutTriggered = minBusVoltageV <= brownoutLimitV;
  const voltageStatus: MultiRowStressResult['voltageStatus'] =
    minBusVoltageV <= uvloCutoffV || brownoutDurationSec >= 8
      ? 'Brownout Trip'
      : brownoutTriggered || maxVoltageDropV >= 1.45
      ? 'Sustained Sag'
      : 'Nominal';

  const overallVerdict: MultiRowStressResult['overallVerdict'] =
    runawayRiskStatus === 'Thermal Runaway' || voltageStatus === 'Brownout Trip'
      ? 'Critical Failure'
      : runawayRiskStatus === 'Thermal Drift' || voltageStatus === 'Sustained Sag'
      ? 'Degraded'
      : 'Pass';

  const mitigations: string[] = [];
  if (runawayRiskStatus !== 'Safe') {
    mitigations.push(
      `Clear dust blockage (${Math.round(blockedNorm * 100)}%) and add forced heatsink airflow to keep MOSFET & diode junctions below ${thermalRunawayLimitC}°C.`
    );
  }
  if (voltageStatus !== 'Nominal') {
    mitigations.push(
      `Add a parallel Li-ion pack (currently ${batteryBlockCount} module${batteryBlockCount > 1 ? 's' : ''}) or replace aged cells (${Math.round(sohNorm * 100)}% SoH) to halve ohmic I·R voltage droop.`
    );
  }
  if (!hasTracks && loadFactor > 1.05) {
    mitigations.push(
      'Swap wheeled axles for Twin-Bogie Tracks in Engineering Lab to cut clay slip current spikes.'
    );
  }
  if (!input.protectionCutoffsEnabled) {
    mitigations.push(
      'Arm BMS UVLO & Thermal Derate cutoffs before field deployment to prevent irreversible thermal cascade.'
    );
  }
  if (mitigations.length === 0) {
    mitigations.push(
      'Current chassis, battery impedance, and thermal envelope survived all simulated weeding rows within safe limits.'
    );
  }

  return {
    scenario,
    totalDurationSec,
    totalWeedsTargeted,
    trace,
    rowMetrics,
    peakDriverTempC: Number(peakDriverTempC.toFixed(1)),
    peakActuatorTempC: Number(peakActuatorTempC.toFixed(1)),
    peakCellTempC: Number(peakCellTempC.toFixed(1)),
    maxThermalSlopeCPerMin: Number(maxThermalSlopeCPerMin.toFixed(1)),
    thermalRunawayOnsetSec,
    runawayRiskStatus,
    minBusVoltageV: Number(minBusVoltageV.toFixed(2)),
    maxVoltageDropV: Number(maxVoltageDropV.toFixed(2)),
    sustainedDropPct: Number(((maxVoltageDropV / 12.6) * 100).toFixed(1)),
    brownoutDurationSec,
    brownoutTriggered,
    voltageStatus,
    peakCurrentA: Number(peakCurrentA.toFixed(1)),
    energyConsumedWh: Number(energyConsumedWh.toFixed(1)),
    endSocPct: Number((soc * 100).toFixed(1)),
    rowsSurvived,
    overallVerdict,
    protectionTripsCount,
    mitigations,
  };
}

export function buildMultiRowStressCsv(
  designName: string,
  result: MultiRowStressResult
): { csvText: string; filename: string; rowCount: number } {
  const esc = (v: string | number | boolean | null) => {
    const s = v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'design_name',
    'scenario',
    'time_s',
    'row_number',
    'open_circuit_v',
    'bus_voltage_v',
    'voltage_drop_v',
    'current_draw_a',
    'motor_power_w',
    'driver_temp_c',
    'actuator_temp_c',
    'cell_temp_c',
    'throttled_by_protection',
    'event_tag',
  ].join(',');

  const rows = result.trace.map((pt) =>
    [
      esc(designName),
      esc(result.scenario.shortLabel),
      pt.timeSec,
      pt.rowNumber,
      pt.openCircuitV,
      pt.busVoltageV,
      pt.voltageDropV,
      pt.currentDrawA,
      pt.motorPowerW,
      pt.driverTempC,
      pt.actuatorTempC,
      pt.cellTempC,
      pt.throttledByProtection,
      esc(pt.eventTag),
    ].join(',')
  );

  const safeSlug = designName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'rover';
  return {
    csvText: [header, ...rows].join('\n'),
    filename: `agrifarma_stress_suite_${safeSlug}_${result.scenario.id}.csv`,
    rowCount: rows.length,
  };
}
