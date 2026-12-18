import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calculator,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Flame,
  Gauge,
  Info,
  Layers,
  Play,
  ShieldCheck,
  Sliders,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import {
  ComputeTargetBenchmarkId,
  HARDWARE_WORKLOAD_LIST,
  HARDWARE_WORKLOAD_PRESETS,
  MULTI_ROW_STRESS_LIST,
  MULTI_ROW_STRESS_PRESETS,
  MultiRowStressScenarioId,
  StressWorkloadId,
  VisionResolutionId,
  buildMultiRowStressCsv,
  runHardwareStressBenchmark,
  runMultiRowStressTest,
} from '../game/hardwareBenchmarkEngine';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  onLogEvent?: (msg: string) => void;
}

type MlTaskId = 'weed_classifier' | 'disease_detector' | 'yield_estimator' | 'intruder_vision';
type MlArchId = 'mobilenet_v3_nano' | 'yolov8_tiny_agri' | 'convnext_micro';
type QuantizationId = 'FP32' | 'FP16' | 'INT8';
type ComputeTargetId = 'esp32_s3' | 'rpi_5' | 'jetson_orin_nano';

interface ComputeTargetSpec {
  id: ComputeTargetId;
  label: string;
  ramLimitMb: number;
  idleWatts: number;
  latencyMultiplier: number;
  maxSafeTempC: number;
}

const COMPUTE_TARGETS: ComputeTargetSpec[] = [
  {
    id: 'esp32_s3',
    label: 'MCU Control Core (ESP32-S3)',
    ramLimitMb: 8,
    idleWatts: 1.8,
    latencyMultiplier: 1.0,
    maxSafeTempC: 48,
  },
  {
    id: 'rpi_5',
    label: 'Field SBC Host (Pi-Class ARM64)',
    ramLimitMb: 512,
    idleWatts: 5.5,
    latencyMultiplier: 0.24,
    maxSafeTempC: 44,
  },
  {
    id: 'jetson_orin_nano',
    label: 'Edge AI Compute Stack',
    ramLimitMb: 2048,
    idleWatts: 9.0,
    latencyMultiplier: 0.062,
    maxSafeTempC: 46,
  },
];

const ML_TASKS: Record<
  MlTaskId,
  {
    label: string;
    datasetSize: number;
    basePrecision: number;
    baseRecall: number;
    targetInput: string;
    metricLabel: string;
  }
> = {
  weed_classifier: {
    label: 'Multi-Class Weed vs. Crop Classifier',
    datasetSize: 4800,
    basePrecision: 0.91,
    baseRecall: 0.89,
    targetInput: '640×480 RGB-D Frames',
    metricLabel: 'mAP@0.5',
  },
  disease_detector: {
    label: 'Foliar Blight & Disease Identifier',
    datasetSize: 3200,
    basePrecision: 0.88,
    baseRecall: 0.85,
    targetInput: 'Canopy Macro Patches',
    metricLabel: 'mAP@0.5',
  },
  yield_estimator: {
    label: 'Crop Maturity & Yield Regressor',
    datasetSize: 2600,
    basePrecision: 0.86,
    baseRecall: 0.87,
    targetInput: 'Row Density + Soil NPK',
    metricLabel: 'R² Fit',
  },
  intruder_vision: {
    label: 'Perimeter Intruder & Snatcher Vision',
    datasetSize: 3900,
    basePrecision: 0.93,
    baseRecall: 0.9,
    targetInput: '360° Surveillance Feed',
    metricLabel: 'mAP@0.5',
  },
};

const ML_ARCHS: Record<
  MlArchId,
  {
    label: string;
    baseSizeMb: number;
    baseRamMb: number;
    baseMsMcu: number;
    accBonus: number;
    extraWatts: number;
  }
> = {
  mobilenet_v3_nano: {
    label: 'MobileNetV3-Nano',
    baseSizeMb: 4.8,
    baseRamMb: 6.2,
    baseMsMcu: 135,
    accBonus: 0,
    extraWatts: 3.4,
  },
  yolov8_tiny_agri: {
    label: 'YOLOv8-Tiny-Agri',
    baseSizeMb: 14.2,
    baseRamMb: 94,
    baseMsMcu: 390,
    accBonus: 0.034,
    extraWatts: 7.8,
  },
  convnext_micro: {
    label: 'ConvNeXt-Micro-Agri',
    baseSizeMb: 31.5,
    baseRamMb: 240,
    baseMsMcu: 880,
    accBonus: 0.058,
    extraWatts: 13.8,
  },
};

function evaluateArchOnHardware(
  task: MlTaskId,
  arch: MlArchId,
  quantization: QuantizationId,
  trainingEpochs: number,
  augmentationFactor: number,
  target: ComputeTargetSpec,
  sensorClarityFactor: number,
  ambientTempC: number,
  airDensityPct: number,
  batteryWh: number,
  baseNetPowerW: number
) {
  const tSpec = ML_TASKS[task];
  const aSpec = ML_ARCHS[arch];
  const quantSizeMult = quantization === 'INT8' ? 0.27 : quantization === 'FP16' ? 0.52 : 1.0;
  const quantSpeedMult = quantization === 'INT8' ? 0.44 : quantization === 'FP16' ? 0.68 : 1.0;
  const quantAccDelta = quantization === 'INT8' ? -0.013 : quantization === 'FP16' ? -0.003 : 0;

  const epochGain = Math.min(0.055, Math.log2(Math.max(2, trainingEpochs)) * 0.011);
  const augGain = (augmentationFactor - 1) * 0.009;
  const clarityScale = 0.78 + sensorClarityFactor * 0.22;

  const precision = Math.min(
    0.985,
    Math.max(0.55, (tSpec.basePrecision + aSpec.accBonus + epochGain + augGain + quantAccDelta) * clarityScale)
  );
  const recall = Math.min(
    0.982,
    Math.max(0.52, (tSpec.baseRecall + aSpec.accBonus + epochGain + augGain + quantAccDelta) * clarityScale)
  );
  const f1Score = (2 * precision * recall) / Math.max(0.01, precision + recall);
  const mapOrR2 = Math.min(0.975, f1Score * 0.96 + aSpec.accBonus * 0.25);
  const falsePositiveRate = Math.max(0.012, (1 - precision) * (1.15 - sensorClarityFactor * 0.25));

  const modelSizeMb = Number((aSpec.baseSizeMb * quantSizeMult).toFixed(2));
  const ramMb = Number((aSpec.baseRamMb * (quantSizeMult + 0.14)).toFixed(1));

  // Ambient thermal + barometric convective cooling penalty on compute clocks
  const altitudeCoolingFactor = Math.max(0.84, airDensityPct / 100);
  const effectiveThermalHeadroom = target.maxSafeTempC - ambientTempC / altitudeCoolingFactor;
  const thermalThrottlePct =
    effectiveThermalHeadroom < 8
      ? Math.min(34, Math.round((8 - effectiveThermalHeadroom) * 2.2))
      : 0;
  const thermalLatencyMult = 1 + thermalThrottlePct / 100;

  const inferenceMs = Math.max(
    4,
    Math.round(aSpec.baseMsMcu * target.latencyMultiplier * quantSpeedMult * thermalLatencyMult)
  );
  const fps = Number((1000 / inferenceMs).toFixed(1));
  const extraWatts = Number((target.idleWatts + aSpec.extraWatts * (quantization === 'INT8' ? 0.78 : 1)).toFixed(1));

  const baseRuntimeMin = batteryWh > 0 ? (batteryWh / Math.max(4, baseNetPowerW)) * 60 : 0;
  const loadedRuntimeMin = batteryWh > 0 ? (batteryWh / Math.max(4, baseNetPowerW + extraWatts)) * 60 : 0;
  const batteryRuntimeCostMin = Math.max(0, Math.round(baseRuntimeMin - loadedRuntimeMin));

  const fitsMemory = ramMb <= target.ramLimitMb;
  const fitsRealtime = fps >= 10;
  const computeFitOk = fitsMemory && fitsRealtime;

  return {
    precisionPct: (precision * 100).toFixed(1),
    recallPct: (recall * 100).toFixed(1),
    f1Pct: Number((f1Score * 100).toFixed(1)),
    mapPct: (mapOrR2 * 100).toFixed(1),
    falsePositivePct: (falsePositiveRate * 100).toFixed(1),
    compressionRatio: (1 / quantSizeMult).toFixed(1),
    modelSizeMb,
    ramMb,
    inferenceMs,
    fps,
    extraWatts,
    thermalThrottlePct,
    batteryRuntimeCostMin,
    fitsMemory,
    computeFitOk,
  };
}

export const ModelLabPanel: React.FC<Props> = ({ onLogEvent }) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  const [mode, setMode] = useState<'ml' | 'bench' | 'stress' | 'math'>('ml');
  const [pumpFlowLpm, setPumpFlowLpm] = useState<number>(6.5);
  const [slopeSampleMax, setSlopeSampleMax] = useState<number>(22);

  // Hardware Stress Benchmark State
  const [stressWorkloadId, setStressWorkloadId] = useState<StressWorkloadId>('monsoon_mud_tillage');
  const [benchDutyPct, setBenchDutyPct] = useState<number>(86);
  const [benchSlopeBurstDeg, setBenchSlopeBurstDeg] = useState<number>(16);
  const [benchMudDrag, setBenchMudDrag] = useState<number>(1.65);
  const [benchResolution, setBenchResolution] = useState<VisionResolutionId>('640x480');
  const [benchCoolingFlow, setBenchCoolingFlow] = useState<number>(1.0);
  const [benchComputeOverride, setBenchComputeOverride] = useState<ComputeTargetBenchmarkId | 'auto'>('auto');
  const [lastBenchRunLabel, setLastBenchRunLabel] = useState<string | null>(null);

  // Multi-Row Extreme Thermal Runaway & Voltage Drop Stress Suite State
  const [stressScenarioId, setStressScenarioId] =
    useState<MultiRowStressScenarioId>('arid_heatwave_runaway');
  const [stressRowCount, setStressRowCount] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.rowCount
  );
  const [stressWeedDensity, setStressWeedDensity] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.weedDensityPerM2
  );
  const [stressMotorLoadPct, setStressMotorLoadPct] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.sustainedMotorLoadPct
  );
  const [stressAmbientC, setStressAmbientC] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.ambientHeatWaveC
  );
  const [stressBatterySohPct, setStressBatterySohPct] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.batterySohPct
  );
  const [stressCoolingBlockedPct, setStressCoolingBlockedPct] = useState<number>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.coolingBlockedPct
  );
  const [stressProtectionArmed, setStressProtectionArmed] = useState<boolean>(
    MULTI_ROW_STRESS_PRESETS.arid_heatwave_runaway.protectionCutoffsEnabled
  );
  const [lastStressSummary, setLastStressSummary] = useState<string | null>(null);

  // ML Pipeline State
  const [mlTask, setMlTask] = useState<MlTaskId>('weed_classifier');
  const [mlArch, setMlArch] = useState<MlArchId>('mobilenet_v3_nano');
  const [quantization, setQuantization] = useState<QuantizationId>('INT8');
  const [trainingEpochs, setTrainingEpochs] = useState<number>(24);
  const [augmentationFactor, setAugmentationFactor] = useState<number>(2);
  const [trainedStageIdx, setTrainedStageIdx] = useState<number>(6);
  const [deployedModelNote, setDeployedModelNote] = useState<string | null>(null);

  const envPhysics = useMemo(
    () =>
      computeEffectiveEnvironment(
        snap.career.activeRegion,
        snap.career.activeSeason,
        snap.career.activeHazard,
        snap.career.biomeModifiers
      ),
    [
      snap.career.activeRegion,
      snap.career.activeSeason,
      snap.career.activeHazard,
      snap.career.biomeModifiers,
    ]
  );

  const botPhysics = useMemo(
    () => solveSnapGridEngineering(snap.activeDesign.blocks, envPhysics),
    [snap.activeDesign.blocks, envPhysics]
  );

  const hasJetson = useMemo(
    () => snap.activeDesign.blocks.some((b) => b.partId === 'jetson_ai_core'),
    [snap.activeDesign.blocks]
  );

  const activeTarget = hasJetson ? COMPUTE_TARGETS[2] : COMPUTE_TARGETS[0];
  const resolvedBenchCompute: ComputeTargetBenchmarkId =
    benchComputeOverride === 'auto' ? (hasJetson ? 'jetson_orin_nano' : 'esp32_s3') : benchComputeOverride;

  const hardwareBenchmark = useMemo(
    () =>
      runHardwareStressBenchmark(snap.activeDesign.blocks, botPhysics, envPhysics, {
        workloadId: stressWorkloadId,
        dutyCyclePct: benchDutyPct,
        slopeBurstDeg: benchSlopeBurstDeg,
        mudDragFactor: benchMudDrag,
        visionResolution: benchResolution,
        computeTargetId: resolvedBenchCompute,
        coolingAirflowMultiplier: benchCoolingFlow,
      }),
    [
      benchCoolingFlow,
      benchDutyPct,
      benchMudDrag,
      benchResolution,
      benchSlopeBurstDeg,
      botPhysics,
      envPhysics,
      resolvedBenchCompute,
      snap.activeDesign.blocks,
      stressWorkloadId,
    ]
  );

  const handleSelectWorkloadPreset = (id: StressWorkloadId) => {
    const preset = HARDWARE_WORKLOAD_PRESETS[id];
    setStressWorkloadId(id);
    setBenchDutyPct(preset.dutyCyclePct);
    setBenchSlopeBurstDeg(preset.slopeBurstDeg);
    setBenchMudDrag(preset.mudDragFactor);
    setBenchResolution(preset.visionResolution);
  };

  const handleRunStressBenchmark = () => {
    const summary = `${hardwareBenchmark.workload.shortLabel}: ${hardwareBenchmark.peakTorqueLoadNm} Nm (${hardwareBenchmark.torqueStatus}), Laser ${hardwareBenchmark.peakLaserTempC}°C, OpenCV ${hardwareBenchmark.activeComputeFps} FPS`;
    setLastBenchRunLabel(summary);
    onLogEvent?.(`[Hardware Benchmark] ${snap.activeDesign.name} — ${summary}.`);
  };

  const multiRowStressResult = useMemo(
    () =>
      runMultiRowStressTest(snap.activeDesign.blocks, botPhysics, envPhysics, {
        scenarioId: stressScenarioId,
        rowCount: stressRowCount,
        weedDensityPerM2: stressWeedDensity,
        sustainedMotorLoadPct: stressMotorLoadPct,
        ambientHeatWaveC: stressAmbientC,
        batterySohPct: stressBatterySohPct,
        coolingBlockedPct: stressCoolingBlockedPct,
        protectionCutoffsEnabled: stressProtectionArmed,
      }),
    [
      botPhysics,
      envPhysics,
      snap.activeDesign.blocks,
      stressAmbientC,
      stressBatterySohPct,
      stressCoolingBlockedPct,
      stressMotorLoadPct,
      stressProtectionArmed,
      stressRowCount,
      stressScenarioId,
      stressWeedDensity,
    ]
  );

  const handleSelectMultiRowScenario = (id: MultiRowStressScenarioId) => {
    const preset = MULTI_ROW_STRESS_PRESETS[id];
    setStressScenarioId(id);
    setStressRowCount(preset.rowCount);
    setStressWeedDensity(preset.weedDensityPerM2);
    setStressMotorLoadPct(preset.sustainedMotorLoadPct);
    setStressAmbientC(preset.ambientHeatWaveC);
    setStressBatterySohPct(preset.batterySohPct);
    setStressCoolingBlockedPct(preset.coolingBlockedPct);
    setStressProtectionArmed(preset.protectionCutoffsEnabled);
  };

  const handleLogMultiRowStress = () => {
    const summary = `${multiRowStressResult.scenario.shortLabel} (${stressRowCount} rows): Driver ${multiRowStressResult.peakDriverTempC}°C (${multiRowStressResult.runawayRiskStatus}), Min ${multiRowStressResult.minBusVoltageV}V (${multiRowStressResult.voltageStatus}), Survived ${multiRowStressResult.rowsSurvived}/${stressRowCount}`;
    setLastStressSummary(summary);
    onLogEvent?.(`[Stress Suite] ${snap.activeDesign.name} — ${summary}.`);
  };

  const handleExportStressCsv = () => {
    const { csvText, filename, rowCount } = buildMultiRowStressCsv(
      snap.activeDesign.name,
      multiRowStressResult
    );
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setLastStressSummary(`Exported ${rowCount} trace samples to ${filename}`);
    onLogEvent?.(`[Stress Suite] Exported ${rowCount} multi-row stress samples (${filename}).`);
  };

  // Mathematical Model 1: Motor Torque Required vs Slope Angle (for active robot mass)
  const torqueVsSlopeData = useMemo(() => {
    const rows = [];
    for (let deg = 0; deg <= slopeSampleMax; deg += 2) {
      const sinT = Math.sin((deg * Math.PI) / 180);
      const reqNm = Number((botPhysics.totalMassKg * 9.81 * (sinT + 0.09) * 0.16).toFixed(1));
      rows.push({
        slopeDeg: deg,
        requiredNm: reqNm,
        availableNm: botPhysics.availableTorqueNm,
      });
    }
    return rows;
  }, [botPhysics.availableTorqueNm, botPhysics.totalMassKg, slopeSampleMax]);

  // Mathematical Model 2: Battery Runtime & Effective Capacity vs Temperature (-10°C to +48°C)
  const batteryVsTempData = useMemo(() => {
    const rows = [];
    for (let tC = -10; tC <= 48; tC += 6) {
      const coldPen = tC < 12 ? Math.min(0.32, (12 - tC) * 0.016) : 0;
      const heatPen = tC > 38 ? Math.min(0.18, (tC - 38) * 0.018) : 0;
      const effWh = Number((botPhysics.batteryCapacityWh * Math.max(0.55, 1 - coldPen - heatPen)).toFixed(0));
      const runtimeMin =
        botPhysics.batteryCapacityWh > 0 ? Math.round((effWh / Math.max(4, botPhysics.netPowerDrawW)) * 60) : 0;
      rows.push({ tempC: tC, runtimeMin, effWh });
    }
    return rows;
  }, [botPhysics.batteryCapacityWh, botPhysics.netPowerDrawW]);

  // Mathematical Model 3: Irrigation Demand vs Moisture Deficit
  const irrigationCurveData = useMemo(() => {
    const rows = [];
    for (let mPct = 10; mPct <= 85; mPct += 10) {
      const deficitMm = Math.max(0, 52 - mPct) * 0.45 * envPhysics.irrigationDemandFactor;
      const valveMin = Number(((deficitMm * 12) / Math.max(1, pumpFlowLpm)).toFixed(1));
      rows.push({
        moisturePct: mPct,
        valveMinutesPerPlot: valveMin,
      });
    }
    return rows;
  }, [envPhysics.irrigationDemandFactor, pumpFlowLpm]);

  // Primary ML Evaluation on Active Rover Hardware
  const mlEval = useMemo(() => {
    const res = evaluateArchOnHardware(
      mlTask,
      mlArch,
      quantization,
      trainingEpochs,
      augmentationFactor,
      activeTarget,
      envPhysics.sensorClarityFactor,
      envPhysics.temperatureC,
      envPhysics.elevationAirDensityPct,
      botPhysics.effectiveBatteryWh,
      botPhysics.netPowerDrawW
    );

    const accuracy = (Number(res.precisionPct) + Number(res.recallPct)) / 200;
    const trainingHistory = Array.from({ length: Math.max(4, Math.round(trainingEpochs / 4)) }).map(
      (_, i, arr) => {
        const p = (i + 1) / arr.length;
        return {
          epoch: Math.round(p * trainingEpochs),
          trainLoss: Number((0.92 * Math.exp(-2.3 * p) + 0.08).toFixed(3)),
          valAccPct: Number(((0.62 + (accuracy - 0.62) * (1 - Math.exp(-3.1 * p))) * 100).toFixed(1)),
        };
      }
    );

    return {
      ...res,
      accuracyPct: (accuracy * 100).toFixed(1),
      trainingHistory,
    };
  }, [
    activeTarget,
    augmentationFactor,
    botPhysics.effectiveBatteryWh,
    botPhysics.netPowerDrawW,
    envPhysics.elevationAirDensityPct,
    envPhysics.sensorClarityFactor,
    envPhysics.temperatureC,
    mlArch,
    mlTask,
    quantization,
    trainingEpochs,
  ]);

  // Cross-Hardware Benchmark Matrix (3 Hardware Targets side-by-side)
  const hardwareBenchmarkRows = useMemo(
    () =>
      COMPUTE_TARGETS.map((target) => ({
        target,
        isMounted: target.id === activeTarget.id,
        metrics: evaluateArchOnHardware(
          mlTask,
          mlArch,
          quantization,
          trainingEpochs,
          augmentationFactor,
          target,
          envPhysics.sensorClarityFactor,
          envPhysics.temperatureC,
          envPhysics.elevationAirDensityPct,
          botPhysics.effectiveBatteryWh,
          botPhysics.netPowerDrawW
        ),
      })),
    [
      activeTarget.id,
      augmentationFactor,
      botPhysics.effectiveBatteryWh,
      botPhysics.netPowerDrawW,
      envPhysics.elevationAirDensityPct,
      envPhysics.sensorClarityFactor,
      envPhysics.temperatureC,
      mlArch,
      mlTask,
      quantization,
      trainingEpochs,
    ]
  );

  // Cross-Architecture Pareto Comparison Chart
  const archComparisonData = useMemo(
    () =>
      (Object.keys(ML_ARCHS) as MlArchId[]).map((archId) => {
        const m = evaluateArchOnHardware(
          mlTask,
          archId,
          quantization,
          trainingEpochs,
          augmentationFactor,
          activeTarget,
          envPhysics.sensorClarityFactor,
          envPhysics.temperatureC,
          envPhysics.elevationAirDensityPct,
          botPhysics.effectiveBatteryWh,
          botPhysics.netPowerDrawW
        );
        return {
          name: ML_ARCHS[archId].label.replace('-Agri', ''),
          F1Score: m.f1Pct,
          FPS: Math.min(120, m.fps),
          Watts: m.extraWatts,
        };
      }),
    [
      activeTarget,
      augmentationFactor,
      botPhysics.effectiveBatteryWh,
      botPhysics.netPowerDrawW,
      envPhysics.elevationAirDensityPct,
      envPhysics.sensorClarityFactor,
      envPhysics.temperatureC,
      mlTask,
      quantization,
      trainingEpochs,
    ]
  );

  const mlPipelineStages = [
    'Data Collection',
    'Dataset Prep',
    'Model Dev',
    'Training',
    'Evaluation',
    'Optimization',
    'Deployment',
  ];

  const handleRunTrainingSimulation = () => {
    setTrainedStageIdx(6);
    onLogEvent?.(
      `[Model Lab] Evaluated ${ML_ARCHS[mlArch].label} (${quantization}) on ${snap.activeDesign.name}: F1 ${mlEval.f1Pct}%, ${mlEval.fps} FPS (${activeTarget.label}).`
    );
  };

  const handleDeployModelTarget = () => {
    setDeployedModelNote(
      `Bound ${ML_ARCHS[mlArch].label} (${quantization}, F1 ${mlEval.f1Pct}%, ${mlEval.fps} FPS) profile to "${snap.activeDesign.name}"`
    );
    onLogEvent?.(
      `[Model Lab] Bound ${ML_TASKS[mlTask].label} (${ML_ARCHS[mlArch].label} ${quantization}) target profile to ${snap.activeDesign.name}.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Switch */}
      <div className="bg-white border border-[#174D36]/15 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-lg font-semibold text-[#17211D] tracking-tight">
            AgriFarma Engineering &amp; Hardware Benchmark Lab
          </h2>
          <p className="text-xs text-[#526457] mt-0.5">
            Active Evaluation Target: <strong>{snap.activeDesign.name}</strong> ({botPhysics.totalMassKg} kg ·{' '}
            {activeTarget.label}) · {envPhysics.region.name} ({envPhysics.temperatureC}°C · {envPhysics.elevationM}m)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F2F6F3] border border-[#174D36]/10 text-xs">
          <button
            type="button"
            onClick={() => setMode('ml')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'ml' ? 'bg-white text-[#174D36] font-semibold shadow-xs' : 'text-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>ML Metrics</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('bench')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'bench' ? 'bg-white text-[#174D36] font-semibold shadow-xs' : 'text-slate-600'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Hardware Benchmark</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('stress')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'stress' ? 'bg-white text-[#174D36] font-semibold shadow-xs' : 'text-slate-600'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Stress Suite</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('math')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'math' ? 'bg-white text-[#174D36] font-semibold shadow-xs' : 'text-slate-600'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Mathematical Physics</span>
          </button>
        </div>
      </div>

      {mode === 'bench' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Stress Workload Controls */}
            <aside className="lg:col-span-4 bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[#174D36]" />
                <span>Agricultural Stress Workloads</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {HARDWARE_WORKLOAD_LIST.map((wl) => (
                  <button
                    key={wl.id}
                    type="button"
                    onClick={() => handleSelectWorkloadPreset(wl.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      stressWorkloadId === wl.id
                        ? 'border-[#174D36] bg-[#EEF6F0] text-[#174D36] font-semibold'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="truncate">{wl.shortLabel}</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {wl.slopeBurstDeg}° · {wl.dutyCyclePct}% duty
                    </div>
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                {hardwareBenchmark.workload.description}
              </p>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Stress Duty Cycle</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {benchDutyPct}%
                  </span>
                </span>
                <input
                  type="range"
                  min={35}
                  max={100}
                  step={1}
                  value={benchDutyPct}
                  onChange={(e) => setBenchDutyPct(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Peak Slope Burst</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {benchSlopeBurstDeg}°
                  </span>
                </span>
                <input
                  type="range"
                  min={4}
                  max={30}
                  step={1}
                  value={benchSlopeBurstDeg}
                  onChange={(e) => setBenchSlopeBurstDeg(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Soil Mud Rolling Drag</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {benchMudDrag.toFixed(2)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={1.0}
                  max={2.2}
                  step={0.05}
                  value={benchMudDrag}
                  onChange={(e) => setBenchMudDrag(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Heatsink Airflow Scale</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {benchCoolingFlow.toFixed(2)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={benchCoolingFlow}
                  onChange={(e) => setBenchCoolingFlow(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </label>

              <div className="space-y-1">
                <span className="text-slate-600 block">OpenCV Camera Resolution</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['640x480', '1280x720', '1920x1080'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setBenchResolution(res)}
                      className={`py-1.5 rounded border font-mono text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        benchResolution === res
                          ? 'border-[#174D36] bg-[#174D36] text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-600">Compute Stack Target</span>
                <select
                  value={benchComputeOverride}
                  onChange={(e) =>
                    setBenchComputeOverride(e.target.value as ComputeTargetBenchmarkId | 'auto')
                  }
                  className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white font-medium"
                >
                  <option value="auto">
                    Auto ({hasJetson ? 'Edge AI Compute Stack' : 'ESP32-S3 MCU'} Mounted)
                  </option>
                  <option value="esp32_s3">ESP32-S3 MCU Control Core</option>
                  <option value="rpi_5">Field SBC Host (ARM64)</option>
                  <option value="jetson_orin_nano">Edge AI Compute Stack</option>
                </select>
              </label>

              <button
                type="button"
                onClick={handleRunStressBenchmark}
                className="w-full py-2 px-4 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Log Stress Benchmark</span>
              </button>

              {lastBenchRunLabel && (
                <div className="text-[11px] font-mono text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                  {lastBenchRunLabel}
                </div>
              )}
            </aside>

            {/* Right KPI Ribbon + 3 Stress Benchmark Charts */}
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Peak Motor Torque</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {hardwareBenchmark.peakTorqueLoadNm}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">Nm</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      hardwareBenchmark.torqueStatus === 'Nominal'
                        ? 'text-emerald-700'
                        : hardwareBenchmark.torqueStatus === 'Marginal'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {hardwareBenchmark.torqueStatus === 'Nominal'
                      ? `● Nominal (${hardwareBenchmark.torqueHeadroomPct}% margin)`
                      : hardwareBenchmark.torqueStatus === 'Marginal'
                      ? `▲ Marginal (${hardwareBenchmark.torqueHeadroomPct}% margin)`
                      : `✖ Stall Risk (${hardwareBenchmark.torqueHeadroomPct}%)`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Peak Laser Diode Temp</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {hardwareBenchmark.peakLaserTempC}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">°C</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      hardwareBenchmark.thermalStatus === 'Nominal'
                        ? 'text-emerald-700'
                        : hardwareBenchmark.thermalStatus === 'Thermal Derate'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {hardwareBenchmark.thermalStatus === 'Nominal'
                      ? `● Nominal (τ=${hardwareBenchmark.thermalTimeConstantSec}s)`
                      : `▲ ${hardwareBenchmark.thermalStatus} (>82°C)`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">OpenCV Pipeline FPS</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {hardwareBenchmark.activeComputeFps}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">FPS</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      hardwareBenchmark.activeComputeStatus === 'Nominal'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {hardwareBenchmark.activeComputeStatus === 'Nominal' ? '● Nominal' : `▲ ${hardwareBenchmark.activeComputeStatus}`} · {hardwareBenchmark.activeComputeLatencyMs} ms
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Peak Traction Slip</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {hardwareBenchmark.peakSlipPct}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">%</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {hardwareBenchmark.hasTrackedChassis ? 'Tracked drive' : 'Wheeled axle'} · {hardwareBenchmark.effectiveAmbientC}°C amb
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Chart 1: Motor Torque Load Envelope */}
                <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">
                      1. Simulated Motor Torque Burst (0–60s)
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      Peak Cap {botPhysics.availableTorqueNm} Nm
                    </span>
                  </div>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hardwareBenchmark.torqueCurve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="timeSec" tick={{ fontSize: 10 }} unit="s" />
                        <YAxis tick={{ fontSize: 10 }} unit="Nm" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Line type="monotone" dataKey="loadTorqueNm" name="Load Torque (Nm)" stroke="#2563eb" strokeWidth={2.2} dot={false} />
                        <Line type="monotone" dataKey="continuousRatedNm" name="Continuous Rated" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.8} dot={false} />
                        <Line type="monotone" dataKey="peakRatedNm" name="Peak Stall Cap" stroke="#174D36" strokeDasharray="2 2" strokeWidth={1.6} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Chart 2: Laser Thermal Dissipation Curve */}
                <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">
                      2. Laser Thermal Rise &amp; Cooldown Dissipation (0–120s)
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      Cooldown @ 70s · Limit 82°C
                    </span>
                  </div>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hardwareBenchmark.thermalCurve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="timeSec" tick={{ fontSize: 10 }} unit="s" />
                        <YAxis tick={{ fontSize: 10 }} unit="°C" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Line type="monotone" dataKey="junctionTempC" name="Diode Junction °C" stroke="#e11d48" strokeWidth={2.2} dot={false} />
                        <Line type="monotone" dataKey="heatsinkTempC" name="Heatsink °C" stroke="#0284c7" strokeWidth={1.8} dot={false} />
                        <Line type="monotone" dataKey="safeLimitC" name="Safe Limit (82°C)" stroke="#64748b" strokeDasharray="4 4" strokeWidth={1.4} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Chart 3 + Compute Stack Table: OpenCV Pipeline FPS */}
              <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    3. OpenCV Pipeline Stage Latency &amp; Sustained FPS ({benchResolution})
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">
                    Clarity {Math.round(envPhysics.sensorClarityFactor * 100)}% · Air Density {envPhysics.elevationAirDensityPct}%
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
                  <div className="xl:col-span-5 h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hardwareBenchmark.pipelineStages}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="stage" tick={{ fontSize: 9.5 }} />
                        <YAxis tick={{ fontSize: 10 }} unit="ms" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Bar dataKey="esp32Ms" name="ESP32-S3" fill="#f59e0b" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="sbcMs" name="Field SBC" fill="#0284c7" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="edgeAiMs" name="Edge AI" fill="#174D36" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="xl:col-span-7 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10.5px] text-slate-500">
                          <th className="py-2 pr-3 font-medium">Compute Target</th>
                          <th className="py-2 px-2 font-medium text-right">Frame Time</th>
                          <th className="py-2 px-2 font-medium text-right">Raw / Throttled FPS</th>
                          <th className="py-2 px-2 font-medium text-right">Throttle</th>
                          <th className="py-2 pl-2 font-medium text-right">Verdict</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {hardwareBenchmark.computeFpsRows.map((row) => (
                          <tr
                            key={row.targetId}
                            className={row.isActiveTarget ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}
                          >
                            <td className="py-2 pr-3 font-sans font-semibold text-slate-900">
                              {row.label}
                              {row.isActiveTarget ? ' (Active)' : ''}
                            </td>
                            <td className="py-2 px-2 text-right">{row.frameLatencyMs} ms</td>
                            <td className="py-2 px-2 text-right">
                              {row.sustainedFps} / <strong>{row.throttledFps}</strong>
                            </td>
                            <td className="py-2 px-2 text-right">
                              {row.thermalThrottlePct > 0 ? `-${row.thermalThrottlePct}%` : '0%'}
                            </td>
                            <td
                              className={`py-2 pl-2 text-right font-sans font-semibold ${
                                row.status === 'Nominal'
                                  ? 'text-emerald-700'
                                  : row.status === 'Thermal Throttled'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {row.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : mode === 'stress' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Multi-Row Stress Parameters */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-rose-600" />
                <span>Multi-Row Extreme Stress Suite</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {MULTI_ROW_STRESS_LIST.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectMultiRowScenario(preset.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      stressScenarioId === preset.id
                        ? 'border-[#174D36] bg-[#EEF6F0] text-[#174D36] font-semibold'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="truncate">{preset.shortLabel}</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {preset.rowCount} rows · {preset.sustainedMotorLoadPct}% load
                    </div>
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                {multiRowStressResult.scenario.description}
              </p>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Continuous Weeding Rows</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressRowCount} rows ({multiRowStressResult.totalDurationSec}s)
                  </span>
                </span>
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={1}
                  value={stressRowCount}
                  onChange={(e) => setStressRowCount(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Weed Infestation Density</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressWeedDensity} /m²
                  </span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={45}
                  step={1}
                  value={stressWeedDensity}
                  onChange={(e) => setStressWeedDensity(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Sustained Motor Load</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressMotorLoadPct}%
                  </span>
                </span>
                <input
                  type="range"
                  min={60}
                  max={145}
                  step={2}
                  value={stressMotorLoadPct}
                  onChange={(e) => setStressMotorLoadPct(Number(e.target.value))}
                  className="w-full accent-amber-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Ambient Heatwave Temperature</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressAmbientC}°C
                  </span>
                </span>
                <input
                  type="range"
                  min={18}
                  max={56}
                  step={1}
                  value={stressAmbientC}
                  onChange={(e) => setStressAmbientC(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Battery Pack State of Health (SoH)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressBatterySohPct}%
                  </span>
                </span>
                <input
                  type="range"
                  min={55}
                  max={100}
                  step={1}
                  value={stressBatterySohPct}
                  onChange={(e) => setStressBatterySohPct(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Dust-Fouled Cooling Blockage</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {stressCoolingBlockedPct}%
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={75}
                  step={5}
                  value={stressCoolingBlockedPct}
                  onChange={(e) => setStressCoolingBlockedPct(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </label>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#174D36]" />
                    <span>BMS UVLO &amp; Thermal Derate</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    {stressProtectionArmed
                      ? 'Armed (derates at 84°C, sheds below 9.6V)'
                      : 'Bypassed (observes unchecked thermal runaway)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStressProtectionArmed((v) => !v)}
                  className={`px-2.5 py-1 rounded border font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    stressProtectionArmed
                      ? 'border-[#174D36] bg-[#174D36] text-white'
                      : 'border-rose-300 bg-rose-50 text-rose-800'
                  }`}
                >
                  {stressProtectionArmed ? 'Armed' : 'Bypassed'}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleLogMultiRowStress}
                  className="flex-1 py-2 px-3 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Log Stress Run</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportStressCsv}
                  className="py-2 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>

              {lastStressSummary && (
                <div className="text-[11px] font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">
                  {lastStressSummary}
                </div>
              )}
            </aside>

            {/* Right KPI Ribbon + Coupled Thermal Runaway & Voltage Drop Charts */}
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Peak MOSFET Driver Temp</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {multiRowStressResult.peakDriverTempC}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">°C</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      multiRowStressResult.runawayRiskStatus === 'Safe'
                        ? 'text-emerald-700'
                        : multiRowStressResult.runawayRiskStatus === 'Thermal Drift'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {multiRowStressResult.runawayRiskStatus === 'Safe'
                      ? `● Safe (${multiRowStressResult.maxThermalSlopeCPerMin}°C/m)`
                      : multiRowStressResult.runawayRiskStatus === 'Thermal Drift'
                      ? `▲ Thermal Drift (${multiRowStressResult.maxThermalSlopeCPerMin}°C/m)`
                      : `✖ Runaway @ t=${multiRowStressResult.thermalRunawayOnsetSec ?? 0}s`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Min Motor Bus Voltage</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {multiRowStressResult.minBusVoltageV.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">V</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      multiRowStressResult.voltageStatus === 'Nominal'
                        ? 'text-emerald-700'
                        : multiRowStressResult.voltageStatus === 'Sustained Sag'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {multiRowStressResult.voltageStatus === 'Nominal'
                      ? `● Nominal (-${multiRowStressResult.maxVoltageDropV.toFixed(2)}V)`
                      : multiRowStressResult.voltageStatus === 'Sustained Sag'
                      ? `▲ Sustained Sag (-${multiRowStressResult.maxVoltageDropV.toFixed(2)}V)`
                      : `✖ Brownout (${multiRowStressResult.brownoutDurationSec}s <10.2V)`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Peak Bus Current &amp; Drain</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {multiRowStressResult.peakCurrentA}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">A</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 mt-1">
                    {multiRowStressResult.energyConsumedWh} Wh · {multiRowStressResult.endSocPct}% SoC
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Multi-Row Verdict</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-mono tabular-nums font-bold text-slate-900">
                      {multiRowStressResult.rowsSurvived}/{stressRowCount}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">rows</span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-1 ${
                      multiRowStressResult.overallVerdict === 'Pass'
                        ? 'text-emerald-700'
                        : multiRowStressResult.overallVerdict === 'Degraded'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {multiRowStressResult.overallVerdict === 'Pass'
                      ? '● Pass'
                      : multiRowStressResult.overallVerdict === 'Degraded'
                      ? '▲ Degraded'
                      : '✖ Critical Failure'}{' '}
                    · {multiRowStressResult.totalWeedsTargeted} weeds
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Chart 1: Coupled Thermal Runaway Curves */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-rose-600" />
                      <span>1. Thermal Runaway Envelope (0–{multiRowStressResult.totalDurationSec}s)</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      Runaway Limit 95°C
                    </span>
                  </div>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={multiRowStressResult.trace}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="timeSec" tick={{ fontSize: 10 }} unit="s" />
                        <YAxis tick={{ fontSize: 10 }} unit="°C" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Line
                          type="monotone"
                          dataKey="driverTempC"
                          name="MOSFET Driver °C"
                          stroke="#e11d48"
                          strokeWidth={2.2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="actuatorTempC"
                          name="Laser / Tool °C"
                          stroke="#f59e0b"
                          strokeWidth={1.9}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="cellTempC"
                          name="Battery Cell °C"
                          stroke="#0284c7"
                          strokeWidth={1.7}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="thermalRunawayLimitC"
                          name="Runaway Limit (95°C)"
                          stroke="#64748b"
                          strokeDasharray="4 4"
                          strokeWidth={1.4}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Chart 2: Sustained Motor Voltage Drops & Current Surge */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      <span>2. Sustained Motor Voltage Drop &amp; Current Surge</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      Brownout 10.2V
                    </span>
                  </div>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={multiRowStressResult.trace}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="timeSec" tick={{ fontSize: 10 }} unit="s" />
                        <YAxis yAxisId="left" tick={{ fontSize: 10 }} domain={[7.5, 13.2]} unit="V" />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} unit="A" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="busVoltageV"
                          name="Loaded Bus (V)"
                          stroke="#2563eb"
                          strokeWidth={2.2}
                          dot={false}
                        />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="openCircuitV"
                          name="Open-Circuit (V)"
                          stroke="#059669"
                          strokeDasharray="3 3"
                          strokeWidth={1.5}
                          dot={false}
                        />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="brownoutLimitV"
                          name="Brownout (10.2V)"
                          stroke="#e11d48"
                          strokeDasharray="4 4"
                          strokeWidth={1.4}
                          dot={false}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="currentDrawA"
                          name="Motor Current (A)"
                          stroke="#f59e0b"
                          strokeWidth={1.6}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Per-Row Telemetry Breakdown + Engineering Mitigations */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    3. Row-by-Row Weeding Endurance Telemetry ({stressRowCount} Rows ·{' '}
                    {multiRowStressResult.protectionTripsCount} Protection Events)
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">
                    Max Voltage Drop -{multiRowStressResult.maxVoltageDropV.toFixed(2)}V ({multiRowStressResult.sustainedDropPct}%)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10.5px] text-slate-500">
                        <th className="py-2 pr-3 font-medium">Row</th>
                        <th className="py-2 px-2 font-medium text-right">Weeds</th>
                        <th className="py-2 px-2 font-medium text-right">Min Bus V</th>
                        <th className="py-2 px-2 font-medium text-right">Avg Sag V</th>
                        <th className="py-2 px-2 font-medium text-right">Peak Driver °C</th>
                        <th className="py-2 px-2 font-medium text-right">Peak Laser °C</th>
                        <th className="py-2 px-2 font-medium text-right">Slip %</th>
                        <th className="py-2 pl-2 font-medium text-right">Row Verdict</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {multiRowStressResult.rowMetrics.map((row) => (
                        <tr key={row.rowNumber} className="hover:bg-slate-50">
                          <td className="py-1.5 pr-3 font-sans font-semibold text-slate-900">
                            Row {row.rowNumber}
                          </td>
                          <td className="py-1.5 px-2 text-right">{row.weedsTargeted}</td>
                          <td className="py-1.5 px-2 text-right">{row.minVoltageV.toFixed(2)} V</td>
                          <td className="py-1.5 px-2 text-right">-{row.avgDropV.toFixed(2)} V</td>
                          <td className="py-1.5 px-2 text-right">{row.peakDriverTempC}°C</td>
                          <td className="py-1.5 px-2 text-right">{row.peakActuatorTempC}°C</td>
                          <td className="py-1.5 px-2 text-right">{row.slipPct}%</td>
                          <td
                            className={`py-1.5 pl-2 text-right font-sans font-semibold ${
                              row.rowStatus === 'Pass'
                                ? 'text-emerald-700'
                                : row.rowStatus === 'Runaway / Brownout'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {row.rowStatus}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700">
                    Recommended Hardware Mitigations
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-600">
                    {multiRowStressResult.mitigations.map((m) => (
                      <li key={m} className="flex items-start gap-2">
                        <span className="font-mono text-slate-400">·</span>
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : mode === 'math' ? (
        <div className="space-y-4">
          {/* Controls Strip */}
          <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-800 flex items-center justify-between">
                <span>Max Slope Evaluation Range</span>
                <span className="font-mono text-emerald-800">{slopeSampleMax}°</span>
              </span>
              <input
                type="range"
                min={10}
                max={35}
                step={2}
                value={slopeSampleMax}
                onChange={(e) => setSlopeSampleMax(Number(e.target.value))}
                className="w-full accent-[#174D36]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-800 flex items-center justify-between">
                <span>Irrigation Pump Flow Rate</span>
                <span className="font-mono text-sky-800">{pumpFlowLpm.toFixed(1)} L/min</span>
              </span>
              <input
                type="range"
                min={2.5}
                max={14}
                step={0.5}
                value={pumpFlowLpm}
                onChange={(e) => setPumpFlowLpm(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </label>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500">Regional Crop / Weed Multipliers</div>
                <div className="font-mono font-semibold text-slate-900">
                  Growth ×{envPhysics.cropGrowthFactor} · Weeds ×{envPhysics.weedGrowthFactor}
                </div>
              </div>
              <Gauge className="w-5 h-5 text-emerald-700" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Chart 1: Torque vs Slope */}
            <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900">
                1. Drivetrain Torque Demand vs. Slope (°)
              </div>
              <p className="text-[11px] text-slate-500">
                τ = m·g·(sin θ + C_rr)·r for {botPhysics.totalMassKg} kg chassis vs {botPhysics.availableTorqueNm} Nm motors
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={torqueVsSlopeData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="slopeDeg" tick={{ fontSize: 10 }} unit="°" />
                    <YAxis tick={{ fontSize: 10 }} unit="Nm" />
                    <Tooltip />
                    <Line type="monotone" dataKey="requiredNm" name="Required Nm" stroke="#d97706" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="availableNm" name="Motor Cap Nm" stroke="#174D36" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Battery Runtime vs Temperature */}
            <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900">
                2. Battery Runtime vs. Ambient Temperature
              </div>
              <p className="text-[11px] text-slate-500">
                Models Li-ion cold resistance sag (&lt;12°C) and desert heat derating (&gt;38°C)
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={batteryVsTempData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="tempC" tick={{ fontSize: 10 }} unit="°C" />
                    <YAxis tick={{ fontSize: 10 }} unit="m" />
                    <Tooltip />
                    <Line type="monotone" dataKey="runtimeMin" name="Runtime (min)" stroke="#0284c7" strokeWidth={2.2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 3: Pump Flow & Irrigation Time */}
            <div className="bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900">
                3. Irrigation Pump Valve Duration Curve
              </div>
              <p className="text-[11px] text-slate-500">
                Minutes per sector @ {pumpFlowLpm} L/min across {envPhysics.region.name} demand ({envPhysics.irrigationDemandFactor}×)
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={irrigationCurveData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="moisturePct" tick={{ fontSize: 10 }} unit="%" />
                    <YAxis tick={{ fontSize: 10 }} unit="m" />
                    <Tooltip />
                    <Line type="monotone" dataKey="valveMinutesPerPlot" name="Pump Time (min)" stroke="#059669" strokeWidth={2.2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Transparent Simulation Disclosure Banner */}
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <div>
              <strong>Simulated ML Training &amp; Analytical Hardware Benchmarking:</strong> Precision, F1, mAP, latency (FPS), and thermal throttling figures below are calibrated analytical estimates evaluated against your rover&apos;s mounted compute ({activeTarget.label}), regional optical clarity ({Math.round(envPhysics.sensorClarityFactor * 100)}%), and ambient thermal/altitude envelope ({envPhysics.temperatureC}°C · {envPhysics.elevationAirDensityPct}% air density).
            </div>
          </div>

          {/* 7-Stage Pipeline Stepper */}
          <div className="bg-white border border-[#174D36]/12 rounded-xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {mlPipelineStages.map((stage, idx) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setTrainedStageIdx(idx)}
                  className={`p-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${
                    idx <= trainedStageIdx
                      ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950 font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <div className="text-[10px] font-mono text-slate-500">Step {idx + 1}</div>
                  <div className="truncate">{stage}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Config */}
            <div className="lg:col-span-4 bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-emerald-700" />
                <span>Dataset, Architecture &amp; Quantization</span>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-600">Agricultural Vision / Prediction Task</span>
                <select
                  value={mlTask}
                  onChange={(e) => setMlTask(e.target.value as MlTaskId)}
                  className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white font-medium"
                >
                  {Object.entries(ML_TASKS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <Database className="w-3.5 h-3.5 text-sky-700" />
                  <span>Dataset Samples</span>
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {(ML_TASKS[mlTask].datasetSize * augmentationFactor).toLocaleString()} ({ML_TASKS[mlTask].targetInput})
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-600">Model Backbone</span>
                <select
                  value={mlArch}
                  onChange={(e) => setMlArch(e.target.value as MlArchId)}
                  className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white font-medium"
                >
                  {Object.entries(ML_ARCHS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-slate-600 block">Precision / Quantization</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['FP32', 'FP16', 'INT8'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuantization(q)}
                      className={`py-1.5 rounded border font-mono font-semibold cursor-pointer ${
                        quantization === q
                          ? 'border-[#174D36] bg-[#174D36] text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Training Epochs (Simulated)</span>
                  <span className="font-mono font-semibold text-slate-900">{trainingEpochs}</span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={64}
                  step={4}
                  value={trainingEpochs}
                  onChange={(e) => setTrainingEpochs(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-slate-600">
                  <span>Data Augmentation Multiplier</span>
                  <span className="font-mono font-semibold text-slate-900">{augmentationFactor}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={augmentationFactor}
                  onChange={(e) => setAugmentationFactor(Number(e.target.value))}
                  className="w-full accent-[#174D36]"
                />
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRunTrainingSimulation}
                  className="flex-1 py-2 rounded-md border border-[#174D36]/30 bg-[#EEF6F0] hover:bg-[#e1efe5] text-[#174D36] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Evaluate Pipeline</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeployModelTarget}
                  disabled={!mlEval.computeFitOk}
                  className="flex-1 py-2 rounded-md bg-[#174D36] hover:bg-[#1f6246] disabled:opacity-45 text-white font-semibold cursor-pointer"
                >
                  Bind to Active Bot
                </button>
              </div>
              {deployedModelNote && (
                <div className="text-[11px] text-emerald-800 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{deployedModelNote}</span>
                </div>
              )}
            </div>

            {/* Right Metrics & Simulated Convergence + Pareto Charts */}
            <div className="lg:col-span-8 bg-white border border-[#174D36]/12 rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">F1 Score</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {mlEval.f1Pct}%
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    P {mlEval.precisionPct}% · R {mlEval.recallPct}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">{ML_TASKS[mlTask].metricLabel}</div>
                  <div className="font-mono tabular-nums font-bold text-emerald-800 mt-0.5">
                    {mlEval.mapPct}%
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    FP Rate {mlEval.falsePositivePct}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">Footprint &amp; RAM</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {mlEval.modelSizeMb} MB
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {mlEval.ramMb}MB ({mlEval.compressionRatio}× comp)
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">Inference Speed</div>
                  <div
                    className={`font-mono tabular-nums font-bold mt-0.5 ${
                      mlEval.fps >= 15 ? 'text-emerald-800' : 'text-amber-700'
                    }`}
                  >
                    {mlEval.fps} FPS
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">{mlEval.inferenceMs} ms/frame</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">Thermal Throttle</div>
                  <div
                    className={`font-mono tabular-nums font-bold mt-0.5 flex items-center gap-1 ${
                      mlEval.thermalThrottlePct > 0 ? 'text-amber-700' : 'text-emerald-800'
                    }`}
                  >
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>{mlEval.thermalThrottlePct}%</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    -{mlEval.batteryRuntimeCostMin}m runtime cost
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10.5px] text-slate-500">Hardware Fit</div>
                  <div
                    className={`font-mono tabular-nums font-bold mt-0.5 flex items-center gap-1 ${
                      mlEval.computeFitOk ? 'text-emerald-800' : 'text-rose-700'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>{mlEval.computeFitOk ? 'Fits' : mlEval.fitsMemory ? 'Slow FPS' : 'OOM'}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">+{mlEval.extraWatts}W load</div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-2">
                    <span className="flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-emerald-700" />
                      <span>Simulated Loss &amp; Validation Curve</span>
                    </span>
                    <span className="text-[10.5px] font-mono font-normal text-slate-500">
                      Clarity {Math.round(envPhysics.sensorClarityFactor * 100)}%
                    </span>
                  </div>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={mlEval.trainingHistory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="epoch" tick={{ fontSize: 10 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 10 }} domain={[0, 1]} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} domain={[50, 100]} unit="%" />
                        <Tooltip />
                        <Line yAxisId="left" type="monotone" dataKey="trainLoss" name="Sim Loss" stroke="#e11d48" strokeWidth={2} />
                        <Line yAxisId="right" type="monotone" dataKey="valAccPct" name="Sim Val Acc %" stroke="#174D36" strokeWidth={2.2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-2">
                    <span className="flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-sky-700" />
                      <span>Backbone Pareto Benchmark ({quantization})</span>
                    </span>
                    <span className="text-[10.5px] font-mono font-normal text-slate-500">
                      F1 % vs FPS
                    </span>
                  </div>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={archComparisonData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Bar dataKey="F1Score" name="F1 Score %" fill="#174D36" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="FPS" name="Throughput FPS" fill="#0284c7" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Target Cross-Hardware Benchmark Matrix */}
          <div className="bg-white border border-[#174D36]/12 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAF8] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Cpu className="w-4 h-4 text-[#174D36]" />
                <span>
                  Cross-Hardware Benchmark Matrix · {ML_ARCHS[mlArch].label} ({quantization})
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-600">
                {envPhysics.region.name} · {envPhysics.temperatureC}°C · {envPhysics.elevationM}m ({envPhysics.elevationAirDensityPct}% air cooling)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Compute Target</th>
                    <th className="py-2.5 px-3 font-medium">Latency / FPS</th>
                    <th className="py-2.5 px-3 font-medium">Peak RAM / Limit</th>
                    <th className="py-2.5 px-3 font-medium">F1 / {ML_TASKS[mlTask].metricLabel}</th>
                    <th className="py-2.5 px-3 font-medium">Thermal Throttle</th>
                    <th className="py-2.5 px-3 font-medium">Power &amp; Runtime Cost</th>
                    <th className="py-2.5 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {hardwareBenchmarkRows.map(({ target, isMounted, metrics }) => (
                    <tr key={target.id} className={isMounted ? 'bg-emerald-50/55' : 'hover:bg-slate-50'}>
                      <td className="py-2.5 px-4 font-sans">
                        <div className="font-semibold text-slate-900">{target.label}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {isMounted ? 'Mounted on active rover design' : 'Alternative hardware upgrade target'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900">{metrics.inferenceMs} ms</span>
                        <span className="text-slate-500"> ({metrics.fps} FPS)</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={metrics.fitsMemory ? 'text-slate-900' : 'text-rose-700 font-semibold'}>
                          {metrics.ramMb} MB
                        </span>
                        <span className="text-slate-500"> / {target.ramLimitMb} MB</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-emerald-800">{metrics.f1Pct}%</span>
                        <span className="text-slate-500"> · {metrics.mapPct}%</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={metrics.thermalThrottlePct > 0 ? 'text-amber-700 font-semibold' : 'text-slate-700'}>
                          {metrics.thermalThrottlePct > 0 ? `-${metrics.thermalThrottlePct}% clock` : '0% Nominal'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span>+{metrics.extraWatts}W</span>
                        <span className="text-slate-500"> (-{metrics.batteryRuntimeCostMin} min)</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-sans">
                        <span
                          className={`text-[11px] font-semibold ${
                            metrics.computeFitOk ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {metrics.computeFitOk
                            ? 'Real-Time Ready'
                            : !metrics.fitsMemory
                            ? 'Exceeds SRAM'
                            : 'Below 10 FPS'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
