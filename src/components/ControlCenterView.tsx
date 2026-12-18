import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Battery,
  BatteryCharging,
  Bot,
  ChevronDown,
  Compass,
  Download,
  Eye,
  Flame,
  Home,
  LockKeyhole,
  Pause,
  Play,
  Radar,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  AutoRechargeConfig,
  BatteryDegradationModelId,
  BatteryPhysicsConfig,
  BotCommandMode,
  BotRole,
  CreateMaintenanceWindowInput,
  CreateScheduleInput,
  DEGRADATION_MODEL_PRESETS,
  DISCHARGE_PROFILE_PRESETS,
  DischargeRateProfileId,
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
  LidarProfile,
  MaintenanceTaskKind,
  ShiftRotationPolicy,
  StaticBarrierCell,
  ThermalLoadThresholdConfig,
} from '../game/fleetNetworkSimulator';
import { getCellWorldBounds } from '../game/gridPathfinder';
import { soundEngine } from '../game/soundEngine';
import { TreatmentToolType } from '../game/types';
import {
  ALL_CULTIVATED_FIELDS,
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  CultivatedPlotSpec,
  ESTATE_FIELDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  FARM_ROAD_SEGMENTS,
  FARM_SUB_ZONES,
  FLOWER_GARDENS,
  NEIGHBOR_FARMS,
} from '../game/worldLayout';
import { AudioEffectsMixerPanel } from './AudioEffectsMixerPanel';
import { ChargingMaintenanceSchedulerPanel } from './ChargingMaintenanceSchedulerPanel';
import { DailyRechargeAndBatteryHealthPanel } from './DailyRechargeAndBatteryHealthPanel';
import { FleetBatteryDischargePanel } from './FleetBatteryDischargePanel';
import { FleetPerformanceCurvesPanel } from './FleetPerformanceCurvesPanel';
import { FleetPowerConsumptionTrendPanel } from './FleetPowerConsumptionTrendPanel';
import { FieldTelemetryHeatmapsPanel } from './FieldTelemetryHeatmapsPanel';
import { FpvLaserCameraWidget } from './FpvLaserCameraWidget';
import { HardwareThermalLoadDiagnosticsPanel } from './HardwareThermalLoadDiagnosticsPanel';
import { LogisticsManagerPanel } from './LogisticsManagerPanel';
import { MissionAnalyticsChartPanel } from './MissionAnalyticsChartPanel';
import { MissionSchedulerPanel } from './MissionSchedulerPanel';
import { RadarProximityWidget } from './RadarProximityWidget';
import { SensorHealthPanel } from './SensorHealthPanel';
import { SoilDiagnosticsDashboardPanel } from './SoilDiagnosticsDashboardPanel';
import { WeedingPowerRateGaugePanel } from './WeedingPowerRateGaugePanel';
import {
  buildFleetTelemetryCsv,
  computeFieldTelemetryHeatmaps,
  triggerCsvDownload,
} from '../game/fieldTelemetryAnalytics';
import {
  DailyRechargeScheduleState,
  DailyRechargeSlot,
  doesSlotMatchDay,
  loadDailyRechargeSchedule,
  saveDailyRechargeSchedule,
} from '../services/dailyRechargeSchedule';

interface Props {
  estopActive: boolean;
  sharedFleetSimulator?: FleetDigitalTwinSimulator;
  onLogEvent?: (msg: string) => void;
  onOpenSimulationLab?: () => void;
}

type SectorFilter = 'all' | EstateFieldId;
type RoleFilter = 'all' | BotRole;
type LinkFilter = 'all' | 'direct' | 'mesh' | 'offline';
type TopoLayoutMode = 'estate' | 'force';

interface SignalNodeDatum {
  id: string;
  label: string;
  role: BotRole;
  fieldId: EstateFieldId | 'hub';
  isGateway: boolean;
  isSupervisory: boolean;
  lidarEnabled: boolean;
  headingRad: number;
  online: boolean;
  activeMission: boolean;
  firing: boolean;
  anomaliesDetected: number;
  stateLabel: string;
  linkMode: 'direct' | 'mesh' | 'offline';
  nextHop: string | null;
  hopCount: number;
  rssi: number;
  snr: number;
  batteryPct: number;
  distGwM: number;
  alertRed: boolean;
  boundaryExceeded: boolean;
  sensorCritical: boolean;
  matchesFilter: boolean;
  x: number;
  y: number;
  fx?: number | null;
  fy?: number | null;
}

interface SignalLinkDatum {
  id: string;
  sourceId: string;
  targetId: string;
  kind: 'gateway' | 'mesh-hop';
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  rssi: number;
  snr: number;
  color: string;
  width: number;
  opacity: number;
  qualityLabel: string;
  matchesFilter: boolean;
  labelT: number;
}

const D3_SVG_W = 520;
const D3_SVG_H = 390;
const D3_PAD_X = 34;
const D3_PAD_Y = 28;
const CC_BATTERY_AUDIO_ALERT_KEY = 'agrirover_cc_battery_audio_alert_v1';

function clampVal(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computeSignalHealthLabel(
  online: boolean,
  rssi: number,
  snr: number
): { label: string; textClass: string; strokeColor: string } {
  if (!online) return { label: 'Offline', textClass: 'text-rose-700', strokeColor: '#f87171' };
  if (rssi >= -75 && snr >= 8) {
    return { label: 'Strong', textClass: 'text-emerald-700', strokeColor: '#34d399' };
  }
  if (rssi >= -92 && snr >= 3) {
    return { label: 'Degraded', textClass: 'text-amber-700', strokeColor: '#fbbf24' };
  }
  return { label: 'Marginal', textClass: 'text-orange-700', strokeColor: '#fb923c' };
}

export const ControlCenterView: React.FC<Props> = ({
  estopActive,
  sharedFleetSimulator,
  onLogEvent,
  onOpenSimulationLab,
}) => {
  const localSimRef = useRef<FleetDigitalTwinSimulator | null>(null);
  const sim = useMemo(() => {
    if (sharedFleetSimulator) return sharedFleetSimulator;
    if (!localSimRef.current) {
      localSimRef.current = new FleetDigitalTwinSimulator();
    }
    return localSimRef.current;
  }, [sharedFleetSimulator]);

  const [snap, setSnap] = useState<FleetDigitalTwinSnapshot>(() => sim.getSnapshot());
  const [simRunning, setSimRunning] = useState<boolean>(true);
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>('all');
  const [subZoneFilter, setSubZoneFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [linkFilter, setLinkFilter] = useState<LinkFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBotId, setSelectedBotId] = useState<string>('rover-01');
  const [hoveredBotId, setHoveredBotId] = useState<string | null>(null);
  const [topoLayout, setTopoLayout] = useState<TopoLayoutMode>('estate');
  const [showOfflineLinks, setShowOfflineLinks] = useState<boolean>(true);
  const [showQuickAdjustPanel, setShowQuickAdjustPanel] = useState<boolean>(true);
  const [showThresholdSettings, setShowThresholdSettings] = useState<boolean>(true);
  const [showAutoRechargeAccordion, setShowAutoRechargeAccordion] = useState<boolean>(true);
  const [batteryAudioAlertEnabled, setBatteryAudioAlertEnabled] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(CC_BATTERY_AUDIO_ALERT_KEY);
        if (stored === 'false') return false;
        if (stored === 'true') return true;
      }
    } catch {
      // Ignore storage read failures
    }
    return true;
  });
  const [audioAlertFlash, setAudioAlertFlash] = useState<boolean>(false);
  const [lastAudioAlertBanner, setLastAudioAlertBanner] = useState<string | null>(null);
  const [dailyScheduleState, setDailyScheduleState] = useState<DailyRechargeScheduleState>(() =>
    loadDailyRechargeSchedule()
  );

  useEffect(() => {
    saveDailyRechargeSchedule(dailyScheduleState);
  }, [dailyScheduleState]);

  const prevBelowThresholdIdsRef = useRef<Set<string> | null>(null);
  const prevAutoRechargeTriggerCountRef = useRef<number>(snap.auto_recharge.total_triggers);
  const audioFlashTimerRef = useRef<number | null>(null);
  const audioBannerTimerRef = useRef<number | null>(null);

  const d3SvgRef = useRef<SVGSVGElement | null>(null);
  const d3ZoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const d3ForcePosRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  // Radio environment configuration mirrored with the simulator
  const [rangeM, setRangeM] = useState<number>(() => sim.config.rangeM);
  const [latencyMs, setLatencyMs] = useState<number>(() => sim.config.latencyMs);
  const [packetLossPct, setPacketLossPct] = useState<number>(() =>
    Math.round(sim.config.packetLoss * 100)
  );
  const [interferenceDb, setInterferenceDb] = useState<number>(() => sim.config.interferenceDb);
  const [meshEnabled, setMeshEnabled] = useState<boolean>(() => sim.config.meshEnabled);
  const [gatewayFailed, setGatewayFailed] = useState<boolean>(() => sim.config.gatewayFailed);

  // Sync radio parameters to simulator
  useEffect(() => {
    sim.config.rangeM = rangeM;
    sim.config.latencyMs = latencyMs;
    sim.config.packetLoss = packetLossPct / 100;
    sim.config.interferenceDb = interferenceDb;
    sim.config.meshEnabled = meshEnabled;
    sim.config.gatewayFailed = gatewayFailed;
  }, [sim, rangeM, latencyMs, packetLossPct, interferenceDb, meshEnabled, gatewayFailed]);

  // Step simulation & evaluate scheduled cycles at steady 4 Hz
  useEffect(() => {
    setSnap(sim.getSnapshot());
    let lastTs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      if (simRunning && !estopActive) {
        sim.step(dt, estopActive);
      } else {
        sim.evaluateDueSchedules(estopActive);
      }
      setSnap(sim.getSnapshot());
    }, 250);
    return () => window.clearInterval(timer);
  }, [sim, simRunning, estopActive]);

  const refreshNow = () => {
    setSnap(sim.getSnapshot());
  };

  useEffect(() => {
    return () => {
      if (audioFlashTimerRef.current !== null) {
        window.clearTimeout(audioFlashTimerRef.current);
      }
      if (audioBannerTimerRef.current !== null) {
        window.clearTimeout(audioBannerTimerRef.current);
      }
    };
  }, []);

  const triggerAudioFlash = (label: string) => {
    setAudioAlertFlash(true);
    setLastAudioAlertBanner(label);
    if (audioFlashTimerRef.current !== null) {
      window.clearTimeout(audioFlashTimerRef.current);
    }
    if (audioBannerTimerRef.current !== null) {
      window.clearTimeout(audioBannerTimerRef.current);
    }
    audioFlashTimerRef.current = window.setTimeout(() => {
      setAudioAlertFlash(false);
    }, 2200);
    audioBannerTimerRef.current = window.setTimeout(() => {
      setLastAudioAlertBanner(null);
    }, 4500);
  };

  // Optional audio alert whenever any rover crosses below the auto-recharge threshold
  useEffect(() => {
    const threshold = snap.auto_recharge.threshold_pct;
    const warningSet = new Set(snap.auto_recharge.low_battery_warning_ids);
    const currentBelowIds = new Set<string>();
    for (const n of snap.nodes) {
      if (
        (n.payload.battery_pct < threshold && !n.payload.recharging) ||
        warningSet.has(n.device_id)
      ) {
        currentBelowIds.add(n.device_id);
      }
    }

    if (prevBelowThresholdIdsRef.current === null) {
      prevBelowThresholdIdsRef.current = currentBelowIds;
      prevAutoRechargeTriggerCountRef.current = snap.auto_recharge.total_triggers;
      return;
    }

    const newlyCrossed = snap.nodes.filter(
      (n) =>
        ((n.payload.battery_pct < threshold && !n.payload.recharging) ||
          warningSet.has(n.device_id)) &&
        !prevBelowThresholdIdsRef.current!.has(n.device_id)
    );
    const triggerCountIncreased =
      snap.auto_recharge.total_triggers > prevAutoRechargeTriggerCountRef.current;

    prevBelowThresholdIdsRef.current = currentBelowIds;
    prevAutoRechargeTriggerCountRef.current = snap.auto_recharge.total_triggers;

    if (
      (newlyCrossed.length > 0 || triggerCountIncreased) &&
      !estopActive &&
      batteryAudioAlertEnabled
    ) {
      const played = soundEngine.playBatteryThresholdAlert({
        critical: !snap.auto_recharge.enabled,
        bypassGlobalMute: true,
      });

      const unitSummary =
        newlyCrossed.length > 0
          ? newlyCrossed
              .slice(0, 2)
              .map((n) => `${n.device_id} (${n.payload.battery_pct}%)`)
              .join(', ') +
            (newlyCrossed.length > 2 ? ` +${newlyCrossed.length - 2} more` : '')
          : snap.auto_recharge.recent_events[0]
          ? `${snap.auto_recharge.recent_events[0].deviceId} (${snap.auto_recharge.recent_events[0].batteryAtTriggerPct}%)`
          : 'Fleet unit';

      if (played) {
        triggerAudioFlash(unitSummary);
        onLogEvent?.(
          `[Battery Audio Alert] <${threshold}% threshold crossed by ${unitSummary}.`
        );
      }
    }
  }, [
    snap.nodes,
    snap.auto_recharge.threshold_pct,
    snap.auto_recharge.total_triggers,
    snap.auto_recharge.low_battery_warning_ids,
    snap.auto_recharge.enabled,
    snap.auto_recharge.recent_events,
    estopActive,
    batteryAudioAlertEnabled,
    onLogEvent,
  ]);

  const handleDispatchCommand = (
    target: string | 'all' | EstateFieldId,
    mode: BotCommandMode
  ) => {
    if (estopActive && mode !== 'hold') {
      onLogEvent?.('[Control Center] Motion command blocked while Software E-Stop is active.');
      return;
    }
    sim.setBotCommand(target, mode);
    refreshNow();
    onLogEvent?.(`[Control Center] Command "${mode}" dispatched to ${target}.`);
  };

  const handleChangeTool = (target: string, tool: TreatmentToolType) => {
    sim.setBotTool(target, tool);
    refreshNow();
    onLogEvent?.(`[Control Center] Switched ${target} attachment tool to ${tool}.`);
  };

  const handleResetFleet = () => {
    sim.reset();
    setRangeM(sim.config.rangeM);
    setLatencyMs(sim.config.latencyMs);
    setPacketLossPct(Math.round(sim.config.packetLoss * 100));
    setInterferenceDb(sim.config.interferenceDb);
    setMeshEnabled(sim.config.meshEnabled);
    setGatewayFailed(sim.config.gatewayFailed);
    refreshNow();
    onLogEvent?.('[Control Center] Reset mixed fleet (weeding, scouts, pest guards, aquaculture water boats & feed transports) and 50 IoT sensors.');
  };

  const handleToggleAutonomous = () => {
    const next = !snap.autonomous_mode;
    sim.setAutonomousMode(next);
    refreshNow();
    onLogEvent?.(
      `[Control Center] Autonomous Fleet Supervisor ${next ? 'enabled' : 'paused'}.`
    );
  };

  const handleUpdateAutoRecharge = (
    patch: Partial<AutoRechargeConfig>,
    options?: { silentLog?: boolean }
  ) => {
    const next = sim.setAutoRechargeConfig(patch);
    refreshNow();
    if (!options?.silentLog) {
      onLogEvent?.(
        `[Battery Settings] Auto-Recharge ${next.enabled ? 'ON' : 'OFF'} (<${next.thresholdPct}% trigger -> ${next.resumeTargetPct}% release) · Low-Battery Warning <${next.lowBatteryWarningPct}%.`
      );
    }
  };

  const handleUpdateBatteryPhysics = (
    patch: Partial<BatteryPhysicsConfig>,
    options?: { silentLog?: boolean; rebaselinePacks?: boolean }
  ) => {
    const next = sim.setBatteryPhysicsConfig(patch, {
      rebaselinePacks: options?.rebaselinePacks,
      silentAudit: options?.silentLog,
    });
    refreshNow();
    if (!options?.silentLog) {
      onLogEvent?.(
        `[CHG-NODE Physics] Discharge profile ${next.dischargeProfile} (${next.dischargeMultiplier}x drive, ${next.toolLoadMultiplier}x tool) · Degradation ${next.degradationModel} (${next.baselineSohPct}% SoH, ${next.internalResistanceMohm} mΩ ESR).`
      );
    }
  };

  const handleBatteryLifecycleAction = (mode: 'recondition' | 'simulate_500_cycles') => {
    const next = sim.applyFleetPackLifecycleAction(mode);
    refreshNow();
    onLogEvent?.(
      mode === 'recondition'
        ? `[CHG-NODE Packs] Reconditioned all fleet packs back to Fresh LiFePO4 (${next.baselineSohPct}% SoH).`
        : `[CHG-NODE Packs] Simulated +500 deep cycles (Fleet avg SoH dropped to ${next.baselineSohPct}%, ESR ${next.internalResistanceMohm} mΩ).`
    );
  };

  const handleToggleBatteryAudioAlert = () => {
    const next = !batteryAudioAlertEnabled;
    setBatteryAudioAlertEnabled(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(CC_BATTERY_AUDIO_ALERT_KEY, String(next));
      }
    } catch {
      // Ignore storage write failures
    }
    if (next) {
      soundEngine.unlock(true);
      soundEngine.playBatteryThresholdAlert({ test: true, bypassGlobalMute: true });
      triggerAudioFlash(`Audio alerts armed (<${snap.auto_recharge.threshold_pct}%)`);
      onLogEvent?.(
        `[Battery Audio Alert] Enabled optional <${snap.auto_recharge.threshold_pct}% threshold chime.`
      );
    } else {
      setAudioAlertFlash(false);
      setLastAudioAlertBanner(null);
      onLogEvent?.('[Battery Audio Alert] Muted optional threshold audio notifications.');
    }
  };

  const handleTestBatteryAudioAlert = () => {
    soundEngine.unlock(true);
    const played = soundEngine.playBatteryThresholdAlert({
      critical: !snap.auto_recharge.enabled,
      test: true,
      bypassGlobalMute: true,
    });
    if (played) {
      triggerAudioFlash(
        `Test chime (<${snap.auto_recharge.threshold_pct}% ${
          snap.auto_recharge.enabled ? 'recall' : 'critical'
        })`
      );
    }
  };

  const handleSimulateLowBatteryDrain = (target: string | 'lowest_pair' = 'lowest_pair') => {
    if (estopActive) {
      onLogEvent?.('[Auto-Recharge] Low-battery drain drill blocked while Software E-Stop is active.');
      return;
    }
    if (batteryAudioAlertEnabled) {
      soundEngine.unlock(true);
    }
    const targetPct = Math.max(4, snap.auto_recharge.threshold_pct - 1.5);
    const affected = sim.simulateLowBatteryDrain(target, targetPct);
    refreshNow();
    if (affected.length > 0) {
      onLogEvent?.(
        snap.auto_recharge.enabled
          ? `[Auto-Recharge Drill] Simulated ${targetPct.toFixed(1)}% SoC on ${affected.join(', ')} — automatic station recall triggered.`
          : `[Auto-Recharge Drill] Simulated ${targetPct.toFixed(1)}% SoC on ${affected.join(', ')} (Auto-Recharge Mode OFF).`
      );
    }
  };

  const handleLidarProfileChange = (profile: LidarProfile) => {
    sim.setLidarProfile(profile);
    refreshNow();
    onLogEvent?.(`[LiDAR] Updated fleet LiDAR preset to ${profile}.`);
  };

  const handleLidarRangeChange = (nextRangeM: number) => {
    sim.setLidarConfig({ enabled: true, rangeM: nextRangeM });
    refreshNow();
  };

  const handleLidarHzChange = (nextHz: number) => {
    sim.setLidarConfig({ scanHz: nextHz });
    refreshNow();
  };

  const handleLidarFovChange = (fovDeg: 180 | 270 | 360) => {
    sim.setLidarConfig({ enabled: true, fovDeg });
    refreshNow();
    onLogEvent?.(`[LiDAR] Updated scanner FOV to ${fovDeg}°.`);
  };

  const handleToggleBotLidar = (deviceId: string, currentEnabled: boolean) => {
    sim.setBotLidar(deviceId, !currentEnabled);
    refreshNow();
  };

  const handleRecordMissionCheckpoint = () => {
    const rec = sim.recordMissionCheckpoint();
    refreshNow();
    onLogEvent?.(
      `[Analytics] Logged ${rec.cycleLabel}: ${rec.successRatePct}% success, ${rec.areaCoveragePct}% coverage.`
    );
  };

  const [laserExcisionNotice, setLaserExcisionNotice] = useState<string | null>(null);
  const handleTriggerLaserSweep = () => {
    soundEngine.unlock();
    soundEngine.playLaserActivation(1.15, 210);
    window.setTimeout(() => soundEngine.playLaserExcisionComplete(), 210);
    const count = sim.triggerLaserExcisionSweep();
    refreshNow();
    setLaserExcisionNotice(`Laser Excision Sweep: ${count} weeds vaporized & heatmaps updated to cleared.`);
    onLogEvent?.(
      `[Control Center] Weed Detection & Laser Excision System vaporized ${count} weeds across 16 crop sectors and updated all heatmap zones to cleared status.`
    );
    window.setTimeout(() => setLaserExcisionNotice(null), 4000);
  };

  const handleUpdateThermalLoadThresholds = (patch: Partial<ThermalLoadThresholdConfig>) => {
    const updated = sim.setThermalLoadConfig(patch);
    refreshNow();
    if (typeof patch.coolingBoost === 'boolean') {
      onLogEvent?.(
        `[Hardware Diagnostics] High-flow stator cooling boost ${updated.coolingBoost ? 'ENABLED' : 'set to AUTO'}.`
      );
    } else if (typeof patch.autoThermalDerate === 'boolean') {
      onLogEvent?.(
        `[Hardware Diagnostics] Automatic thermal torque derating ${updated.autoThermalDerate ? 'ENABLED' : 'DISABLED'}.`
      );
    } else {
      onLogEvent?.(
        `[Hardware Diagnostics] Thresholds updated: Temp ≥${updated.tempWarningC}°/${updated.tempCriticalC}°C · Load ≥${updated.loadWarningPct}%/${updated.loadCriticalPct}%.`
      );
    }
  };

  const handleToggleThermalStressTest = () => {
    if (estopActive) {
      onLogEvent?.('[Hardware Diagnostics] Stress test blocked while Software E-Stop is active.');
      return;
    }
    const active = sim.toggleThermalLoadStressTest();
    refreshNow();
    onLogEvent?.(
      active
        ? '[Hardware Diagnostics] Simulated heavy-torque & stator thermal load spike active.'
        : '[Hardware Diagnostics] Stress load spike cleared — cooling recovery active.'
    );
  };

  const handleCreateSchedule = (input: CreateScheduleInput) => {
    const created = sim.addSchedule(input);
    refreshNow();
    onLogEvent?.(
      `[Scheduler] Saved "${created.label}" at ${created.startTime} (${created.recurrence}).`
    );
  };

  const handleUpdateScheduleTime = (id: string, nextTime: string) => {
    const updated = sim.updateSchedule(id, { startTime: nextTime });
    refreshNow();
    if (updated) {
      onLogEvent?.(`[Scheduler] Updated "${updated.label}" start time to ${updated.startTime}.`);
    }
  };

  const handleToggleSchedule = (id: string) => {
    const updated = sim.toggleSchedule(id);
    refreshNow();
    if (updated) {
      onLogEvent?.(
        `[Scheduler] ${updated.enabled ? 'Armed' : 'Paused'} "${updated.label}" (${updated.startTime}).`
      );
    }
  };

  const handleTriggerScheduleNow = (id: string) => {
    const updated = sim.triggerScheduleNow(id, estopActive);
    refreshNow();
    if (updated) {
      onLogEvent?.(
        estopActive
          ? `[Scheduler] Blocked "${updated.label}" because Software E-Stop is latched.`
          : `[Scheduler] Triggered "${updated.label}" (${updated.targetSector} · ${updated.tool}).`
      );
    }
  };

  const handleDeleteSchedule = (id: string) => {
    sim.deleteSchedule(id);
    refreshNow();
    onLogEvent?.('[Scheduler] Removed schedule from simulated backend state.');
  };

  const handleUpdateShiftPolicy = (patch: Partial<ShiftRotationPolicy>) => {
    const next = sim.setShiftRotationPolicy(patch);
    refreshNow();
    onLogEvent?.(
      `[Shift Scheduler] ${next.strategy} · Trigger ${next.rotationSocTriggerPct}% -> ${next.targetReleaseSocPct}% · Max ${next.maxConcurrentChargingBays}/12 bays.`
    );
  };

  const handleOptimizeShiftPlan = () => {
    if (estopActive) {
      onLogEvent?.('[Shift Scheduler] Optimization blocked while Software E-Stop is active.');
      return;
    }
    const summary = sim.optimizeShiftRotationNow();
    refreshNow();
    onLogEvent?.(
      `[Shift Scheduler] Rebalanced shift plan (${summary.projectedUptimePct}% uptime · ${summary.avgTurnaroundMin}m turnaround).`
    );
  };

  const handleAddMaintenanceWindow = (input: CreateMaintenanceWindowInput) => {
    const win = sim.addMaintenanceWindow(input);
    refreshNow();
    onLogEvent?.(`[Shift Scheduler] Added maintenance window "${win.label}" at ${win.startTime}.`);
  };

  const handleUpdateMaintenanceWindowTime = (id: string, nextTime: string) => {
    sim.updateMaintenanceWindowTime(id, nextTime);
    refreshNow();
  };

  const handleToggleMaintenanceWindow = (id: string) => {
    sim.toggleMaintenanceWindow(id);
    refreshNow();
  };

  const handleTriggerMaintenanceWindowNow = (id: string) => {
    const updated = sim.triggerMaintenanceWindowNow(id, estopActive);
    refreshNow();
    if (updated) {
      onLogEvent?.(
        estopActive
          ? `[Shift Scheduler] Blocked "${updated.label}" while E-Stop active.`
          : `[Shift Scheduler] Executed maintenance window "${updated.label}".`
      );
    }
  };

  const handleDeleteMaintenanceWindow = (id: string) => {
    sim.deleteMaintenanceWindow(id);
    refreshNow();
  };

  const handleDispatchService = (deviceId: string, kind: MaintenanceTaskKind) => {
    if (estopActive) return;
    sim.dispatchRobotForService(deviceId, kind);
    refreshNow();
    onLogEvent?.(`[Shift Scheduler] Dispatched ${deviceId} to bay for ${kind.replace('_', ' ')}.`);
  };

  const handleReleaseFromBay = (deviceId: string) => {
    if (estopActive) return;
    sim.releaseRobotFromBay(deviceId);
    refreshNow();
    onLogEvent?.(`[Shift Scheduler] Released ${deviceId} back onto active field shift.`);
  };

  const executeDailyRechargeSlot = (slot: DailyRechargeSlot, automatic = false) => {
    if (estopActive) {
      onLogEvent?.(`[Daily Recharge] Held "${slot.label}" — Software E-Stop is active.`);
      return;
    }
    const currentSnap = sim.getSnapshot();
    const candidates = currentSnap.nodes
      .filter(
        (n) =>
          (slot.scope === 'all' || n.role === slot.scope) &&
          !n.payload.recharging &&
          n.payload.battery_pct < slot.targetSocPct
      )
      .sort((a, b) => a.payload.battery_pct - b.payload.battery_pct)
      .slice(0, Math.max(2, currentSnap.shift_scheduler.policy.maxConcurrentChargingBays));

    for (const bot of candidates) {
      sim.dispatchRobotForService(bot.device_id, 'charge_rotation');
    }
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;
    setDailyScheduleState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === slot.id ? { ...s, lastRunDate: todayStr, lastRunTime: timeStr } : s
      ),
    }));
    refreshNow();
    onLogEvent?.(
      `[Daily Recharge] ${automatic ? 'Auto-triggered' : 'Executed'} "${slot.label}" (${slot.energySource}) — dispatched ${candidates.length} unit(s) targeting ${slot.targetSocPct}% SoC.`
    );
  };

  // Automatic daily recharge clock watcher (fires armed slots at their scheduled HH:MM once per day)
  useEffect(() => {
    if (!dailyScheduleState.autoDispatchEnabled || estopActive) return;
    const checkDue = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      const dueSlot = dailyScheduleState.slots.find(
        (s) =>
          s.enabled &&
          s.startTime === hhmm &&
          s.lastRunDate !== todayStr &&
          doesSlotMatchDay(s, now)
      );
      if (dueSlot) {
        executeDailyRechargeSlot(dueSlot, true);
      }
    };
    checkDue();
    const timer = window.setInterval(checkDue, 15000);
    return () => window.clearInterval(timer);
  });

  // Aggregated fleet & sector health metrics
  const {
    totalWeedsCleared,
    avgBatteryPct,
    avgRssiDbm,
    lowBatteryCount,
    sectorSummaries,
    sensorBySector,
  } = useMemo(() => {
    const weedsSum = snap.nodes.reduce((acc, n) => acc + n.weeds_cleared, 0);
    const battSum = snap.nodes.reduce((acc, n) => acc + n.payload.battery_pct, 0);
    const onlineNodes = snap.nodes.filter((n) => n.online);
    const rssiSum = onlineNodes.reduce((acc, n) => acc + n.payload.rssi_dbm, 0);
    const lowBatt = snap.nodes.filter(
      (n) => n.payload.battery_pct < snap.auto_recharge.low_battery_warning_pct
    ).length;

    const sectors = ESTATE_FIELDS.map((field) => {
      const bots = snap.nodes.filter((n) => n.field_id === field.id);
      const online = bots.filter((b) => b.online).length;
      const weeds = bots.reduce((acc, b) => acc + b.weeds_cleared, 0);
      const avgBatt = Math.round(
        bots.reduce((acc, b) => acc + b.payload.battery_pct, 0) / Math.max(1, bots.length)
      );
      return {
        ...field,
        total: bots.length,
        online,
        weeds,
        avgBatt,
      };
    });

    const sensorMap = ESTATE_FIELDS.map((field) => {
      const items = snap.sensors.items.filter((s) => s.fieldId === field.id);
      const online = items.filter((s) => s.online).length;
      const moisture =
        items.reduce((acc, s) => acc + s.moisturePct, 0) / Math.max(1, items.length);
      const compaction =
        items.reduce((acc, s) => acc + (s.compactionPct ?? 34), 0) / Math.max(1, items.length);
      const traction =
        items.reduce((acc, s) => acc + (s.soilTractionPct ?? 90), 0) / Math.max(1, items.length);
      const temp = items.reduce((acc, s) => acc + s.soilTempC, 0) / Math.max(1, items.length);
      return {
        id: field.id,
        label: field.shortLabel,
        crop: field.defaultCrop,
        total: items.length,
        online,
        moisture: moisture.toFixed(1),
        compaction: compaction.toFixed(1),
        traction: Math.round(traction),
        temp: temp.toFixed(1),
      };
    });

    return {
      totalWeedsCleared: weedsSum,
      avgBatteryPct: Math.round(battSum / Math.max(1, snap.nodes.length)),
      avgRssiDbm:
        onlineNodes.length > 0 ? Math.round(rssiSum / onlineNodes.length) : null,
      lowBatteryCount: lowBatt,
      sectorSummaries: sectors,
      sensorBySector: sensorMap,
    };
  }, [snap]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snap.nodes.filter((node) => {
      if (roleFilter !== 'all' && node.role !== roleFilter) return false;
      if (sectorFilter !== 'all' && node.field_id !== sectorFilter) return false;
      if (subZoneFilter !== 'all') {
        const zoneSpec = FARM_SUB_ZONES.find((z) => z.id === subZoneFilter);
        if (zoneSpec && !zoneSpec.fieldIds.includes(node.field_id)) return false;
      }
      if (linkFilter !== 'all' && node.link_mode !== linkFilter) return false;
      if (q) {
        const hay = `${node.device_id} ${node.role} ${node.field_id} ${node.payload.state} ${node.tool}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snap.nodes, roleFilter, sectorFilter, subZoneFilter, linkFilter, searchQuery]);

  const selectedBot =
    snap.nodes.find((n) => n.device_id === selectedBotId) ?? snap.nodes[0];

  const inspectedBot =
    (hoveredBotId ? snap.nodes.find((n) => n.device_id === hoveredBotId) : undefined) ??
    selectedBot;

  // D3 linear scales mapping 3D estate coordinates & signal telemetry (RSSI / SNR)
  // Includes outer Aquaculture Fish Ponds after the fields
  const { xScale, yScale, rssiWidthScale, snrOpacityScale } = useMemo(
    () => ({
      xScale: d3
        .scaleLinear()
        .domain([-46.5, 46.5])
        .range([D3_PAD_X, D3_SVG_W - D3_PAD_X])
        .clamp(true),
      yScale: d3
        .scaleLinear()
        .domain([-31.5, 40.5])
        .range([D3_PAD_Y, D3_SVG_H - D3_PAD_Y])
        .clamp(true),
      rssiWidthScale: d3.scaleLinear().domain([-112, -48]).range([1.2, 4.4]).clamp(true),
      snrOpacityScale: d3.scaleLinear().domain([-2, 16]).range([0.42, 0.96]).clamp(true),
    }),
    []
  );

  // Build D3 node & RSSI/SNR signal link datasets from live telemetry
  const d3Graph = useMemo(() => {
    const gwX = xScale(0);
    const gwY = yScale(0);
    const filteredIds = new Set(filteredNodes.map((n) => n.device_id));

    const gatewayNode: SignalNodeDatum = {
      id: 'GW-HUB',
      label: snap.gateway_failed ? 'DOWN' : 'GW',
      role: 'weeding',
      fieldId: 'hub',
      isGateway: true,
      isSupervisory: false,
      lidarEnabled: false,
      headingRad: 0,
      online: !snap.gateway_failed,
      activeMission: !snap.gateway_failed,
      firing: false,
      anomaliesDetected: 0,
      stateLabel: snap.gateway_failed ? 'GW DOWN' : 'CENTRAL GW',
      linkMode: 'direct',
      nextHop: null,
      hopCount: 0,
      rssi: 0,
      snr: 20,
      batteryPct: 100,
      distGwM: 0,
      alertRed: false,
      boundaryExceeded: false,
      sensorCritical: false,
      matchesFilter: true,
      x: gwX,
      y: gwY,
      fx: gwX,
      fy: gwY,
    };

    const robotNodes: SignalNodeDatum[] = snap.nodes.map((node, idx) => {
      const wx = node.payload.world_pose.x_m;
      const wz = node.payload.world_pose.z_m;
      const rssi = node.payload.rssi_dbm;
      const snr = node.payload.snr_db;
      const fxM = node.payload.farm_coords_m.x - 1000;
      const fyM = node.payload.farm_coords_m.y - 750;
      const distGwM = Math.round(Math.hypot(fxM, fyM));

      let nx = xScale(wx);
      let ny = yScale(wz);

      if (topoLayout === 'force') {
        const cached = d3ForcePosRef.current.get(node.device_id);
        if (cached) {
          nx = cached.x;
          ny = cached.y;
        } else {
          const angle = (idx / Math.max(1, snap.nodes.length)) * Math.PI * 2;
          const norm = node.online ? clampVal((-rssi - 46) / 62, 0.25, 1) : 1.05;
          nx = gwX + Math.cos(angle) * (54 + norm * 125);
          ny = gwY + Math.sin(angle) * (42 + norm * 96);
        }
      }

      const shortCode = node.device_id.startsWith('scout-')
        ? node.device_id.replace('scout-', 'S')
        : node.device_id.startsWith('pest-')
        ? node.device_id.replace('pest-', 'P')
        : node.device_id.startsWith('aqua-')
        ? node.device_id.replace('aqua-', 'AQ')
        : node.device_id.startsWith('cargo-')
        ? node.device_id.replace('cargo-', 'CG')
        : node.device_id.replace('rover-', 'R');

      return {
        id: node.device_id,
        label: shortCode,
        role: node.role,
        fieldId: node.field_id,
        isGateway: false,
        isSupervisory: node.is_supervisory,
        lidarEnabled: node.lidar_enabled,
        headingRad: node.payload.world_pose.heading_rad,
        online: node.online,
        activeMission: node.online && node.payload.mission_active,
        firing: node.firing,
        anomaliesDetected: node.anomalies_detected,
        stateLabel: !node.online
          ? 'OFF'
          : node.link_mode === 'mesh'
          ? `M${node.hop_count}`
          : node.payload.state === 'SURVEILLANCE'
          ? 'SURV'
          : node.payload.state === 'WEEDING'
          ? 'WEED'
          : node.payload.state === 'PATROL'
          ? 'PTRL'
          : node.payload.state === 'HOLD'
          ? 'HOLD'
          : node.payload.state === 'MANUAL'
          ? 'MAN'
          : node.payload.state === 'CHARGING'
          ? 'CHG'
          : node.payload.state === 'RETURNING'
          ? 'RET'
          : 'AUTO',
        linkMode: node.link_mode,
        nextHop: node.next_hop,
        hopCount: node.hop_count,
        rssi,
        snr,
        batteryPct: node.payload.battery_pct,
        distGwM,
        alertRed: (node as any).alert_red ?? false,
        boundaryExceeded: (node as any).boundary_exceeded ?? false,
        sensorCritical: (node as any).sensor_critical ?? false,
        matchesFilter: filteredIds.has(node.device_id),
        x: nx,
        y: ny,
      };
    });

    if (topoLayout === 'force') {
      const simNodes: SignalNodeDatum[] = [gatewayNode, ...robotNodes];
      const forceLinks = robotNodes.map((r) => {
        const targetId =
          r.linkMode === 'mesh' && r.nextHop && robotNodes.some((n) => n.id === r.nextHop)
            ? r.nextHop
            : 'GW-HUB';
        const atten = clampVal((-r.rssi - 46) / 62, 0.2, 1.05);
        return {
          source: r.id,
          target: targetId,
          distance: r.online ? 54 + atten * 110 : 162,
        };
      });

      const forceSim = d3
        .forceSimulation<SignalNodeDatum>(simNodes)
        .force(
          'link',
          d3
            .forceLink<SignalNodeDatum, { source: string; target: string; distance: number }>(
              forceLinks
            )
            .id((d) => d.id)
            .distance((l) => l.distance)
            .strength(0.72)
        )
        .force('charge', d3.forceManyBody<SignalNodeDatum>().strength(-120))
        .force('collide', d3.forceCollide<SignalNodeDatum>(23))
        .stop();

      for (let i = 0; i < 42; i++) forceSim.tick();

      robotNodes.forEach((n) => {
        n.x = clampVal(n.x, D3_PAD_X, D3_SVG_W - D3_PAD_X);
        n.y = clampVal(n.y, D3_PAD_Y, D3_SVG_H - D3_PAD_Y);
        d3ForcePosRef.current.set(n.id, { x: n.x, y: n.y });
      });
    }

    const nodeById = new Map<string, SignalNodeDatum>();
    nodeById.set(gatewayNode.id, gatewayNode);
    robotNodes.forEach((n) => nodeById.set(n.id, n));

    const links: SignalLinkDatum[] = [];

    robotNodes.forEach((n, idx) => {
      const sig = computeSignalHealthLabel(n.online, n.rssi, n.snr);
      const isMesh = n.online && n.linkMode === 'mesh';
      const labelT = 0.52 + (idx % 3) * 0.08;

      if (!n.online && !showOfflineLinks) {
        return;
      }

      // Primary signal strength line between each active robot and the central gateway
      const gwColor = !n.online ? '#f87171' : isMesh ? '#22d3ee' : sig.strokeColor;
      links.push({
        id: `gw-${n.id}`,
        sourceId: n.id,
        targetId: gatewayNode.id,
        kind: 'gateway',
        sourceX: n.x,
        sourceY: n.y,
        targetX: gatewayNode.x,
        targetY: gatewayNode.y,
        online: n.online,
        linkMode: n.linkMode,
        rssi: n.rssi,
        snr: n.snr,
        color: gwColor,
        width: n.online ? rssiWidthScale(n.rssi) : 1.1,
        opacity: n.online ? (isMesh ? 0.52 : snrOpacityScale(n.snr)) : 0.22,
        qualityLabel: isMesh ? 'Mesh Link' : sig.label,
        matchesFilter: n.matchesFilter,
        labelT,
      });

      // Secondary hop trace when routing through a peer relay robot
      if (isMesh && n.nextHop && nodeById.has(n.nextHop)) {
        const relay = nodeById.get(n.nextHop)!;
        links.push({
          id: `hop-${n.id}->${relay.id}`,
          sourceId: n.id,
          targetId: relay.id,
          kind: 'mesh-hop',
          sourceX: n.x,
          sourceY: n.y,
          targetX: relay.x,
          targetY: relay.y,
          online: true,
          linkMode: 'mesh',
          rssi: n.rssi,
          snr: n.snr,
          color: '#22d3ee',
          width: Math.max(1.5, rssiWidthScale(n.rssi) * 0.9),
          opacity: 0.85,
          qualityLabel: 'Mesh Relay',
          matchesFilter: n.matchesFilter,
          labelT: 0.5,
        });
      }
    });

    return {
      gatewayNode,
      nodes: [gatewayNode, ...robotNodes],
      links,
    };
  }, [
    snap,
    filteredNodes,
    topoLayout,
    showOfflineLinks,
    xScale,
    yScale,
    rssiWidthScale,
    snrOpacityScale,
  ]);

  // Initialize D3 SVG structural layers & zoom/pan behavior once
  useEffect(() => {
    const svgEl = d3SvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');

    const gridPattern = defs
      .append('pattern')
      .attr('id', 'cc-d3-grid')
      .attr('width', 32)
      .attr('height', 24)
      .attr('patternUnits', 'userSpaceOnUse');
    gridPattern
      .append('path')
      .attr('d', 'M 32 0 L 0 0 0 24')
      .attr('fill', 'none')
      .attr('stroke', 'rgba(255,255,255,0.045)')
      .attr('stroke-width', 0.75);

    const gwGlow = defs.append('radialGradient').attr('id', 'cc-gw-glow');
    gwGlow.append('stop').attr('offset', '0%').attr('stop-color', 'rgba(52,211,153,0.24)');
    gwGlow.append('stop').attr('offset', '100%').attr('stop-color', 'rgba(52,211,153,0)');

    svg
      .append('rect')
      .attr('width', D3_SVG_W)
      .attr('height', D3_SVG_H)
      .attr('fill', 'url(#cc-d3-grid)');

    const viewport = svg.append('g').attr('class', 'cc-d3-viewport');
    viewport.append('g').attr('class', 'cc-d3-estate-layer');
    viewport.append('g').attr('class', 'cc-d3-rings-layer');
    viewport.append('g').attr('class', 'cc-d3-lidar-layer');
    viewport.append('g').attr('class', 'cc-d3-links-layer');
    viewport.append('g').attr('class', 'cc-d3-link-labels-layer');
    viewport.append('g').attr('class', 'cc-d3-nodes-layer');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.75, 3.0])
      .on('zoom', (event) => {
        viewport.attr('transform', event.transform.toString());
      });

    svg.call(zoom);
    d3ZoomRef.current = zoom;

    return () => {
      svg.on('.zoom', null);
    };
  }, []);

  // Bind and smoothly update D3 estate geometry, range rings, active RSSI/SNR lines, and nodes
  useEffect(() => {
    const svgEl = d3SvgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    const viewport = svg.select<SVGGElement>('g.cc-d3-viewport');
    if (viewport.empty()) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const txDuration = reduceMotion ? 0 : 180;

    const gwX = d3Graph.gatewayNode.x;
    const gwY = d3Graph.gatewayNode.y;

    // 1. Estate 16 Crop Fields, Structured Farm Tracks & Control Hub Footprint (visible in Estate Map mode)
    const estateLayer = viewport.select<SVGGElement>('g.cc-d3-estate-layer');
    estateLayer.attr('opacity', topoLayout === 'estate' ? 1 : 0.14);

    // Structured agricultural access tracks connecting the Control Center, inner ring & outer terraces
    const walkwayLines = FARM_ROAD_SEGMENTS.map((seg) => ({
      id: seg.id,
      x1: xScale(seg.x1),
      y1: yScale(seg.z1),
      x2: xScale(seg.x2),
      y2: yScale(seg.z2),
      width: Math.max(2.6, seg.width * 3.4),
    }));
    estateLayer
      .selectAll<SVGLineElement, (typeof walkwayLines)[number]>('line.estate-walkway')
      .data(walkwayLines, (d) => d.id)
      .join('line')
      .attr('class', 'estate-walkway')
      .attr('x1', (d) => d.x1)
      .attr('y1', (d) => d.y1)
      .attr('x2', (d) => d.x2)
      .attr('y2', (d) => d.y2)
      .attr('stroke', 'rgba(148,163,184,0.18)')
      .attr('stroke-width', (d) => d.width)
      .attr('stroke-linecap', 'round');

    // 16 Cultivated Crop Field Plots (12 primary sectors + 4 outer corner terraces)
    const fieldGroups = estateLayer
      .selectAll<SVGGElement, CultivatedPlotSpec>('g.estate-field')
      .data<CultivatedPlotSpec>(ALL_CULTIVATED_FIELDS, (d) => d.id)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'estate-field');
        g.append('rect').attr('class', 'field-rect').attr('rx', 4);
        const title = g
          .append('text')
          .attr('class', 'field-title')
          .attr('text-anchor', 'middle')
          .attr('font-family', 'monospace');
        title.append('tspan').attr('class', 'field-code-line').attr('font-size', '7.5px').attr('font-weight', '700');
        title.append('tspan').attr('class', 'field-crop-line').attr('font-size', '6px').attr('font-weight', '500');
        return g;
      })
      .style('cursor', (f) => (ESTATE_FIELDS.some((ef) => ef.id === f.id) ? 'pointer' : 'default'))
      .on('click', (_event, f) => {
        if (!ESTATE_FIELDS.some((ef) => ef.id === f.id)) return;
        setSubZoneFilter('all');
        setSectorFilter((prev) => (prev === f.id ? 'all' : (f.id as EstateFieldId)));
      });

    fieldGroups
      .select<SVGRectElement>('rect.field-rect')
      .attr('x', (f) => xScale(f.centerX - f.plotHalfW))
      .attr('y', (f) => yScale(f.centerZ - f.plotHalfD))
      .attr('width', (f) => Math.max(8, xScale(f.centerX + f.plotHalfW) - xScale(f.centerX - f.plotHalfW)))
      .attr('height', (f) => Math.max(8, yScale(f.centerZ + f.plotHalfD) - yScale(f.centerZ - f.plotHalfD)))
      .attr('fill', (f) =>
        sectorFilter === 'all' || sectorFilter === f.id
          ? 'rgba(57,131,75,0.14)'
          : 'rgba(15,23,42,0.22)'
      )
      .attr('stroke', (f) =>
        sectorFilter === f.id ? 'rgba(110,231,183,0.72)' : 'rgba(93,170,87,0.36)'
      )
      .attr('stroke-width', (f) => (sectorFilter === f.id ? 1.5 : 0.9));

    const titleNodes = fieldGroups
      .select<SVGTextElement>('text.field-title')
      .attr('x', (f) => xScale(f.centerX))
      .attr('y', (f) => yScale(f.centerZ) - 2)
      .attr('fill', (f) =>
        sectorFilter === 'all' || sectorFilter === f.id
          ? 'rgba(167,243,208,0.84)'
          : 'rgba(148,163,184,0.38)'
      );

    titleNodes
      .select<SVGTSpanElement>('tspan.field-code-line')
      .attr('x', (f) => xScale(f.centerX))
      .attr('dy', '0')
      .text((f) => f.shortLabel.toUpperCase());

    titleNodes
      .select<SVGTSpanElement>('tspan.field-crop-line')
      .attr('x', (f) => xScale(f.centerX))
      .attr('dy', '8')
      .text((f) => f.defaultCrop.toUpperCase());

    // Central Control Room Building Footprint
    const ccW = xScale(CONTROL_CENTER_BOUNDS.courtyardHalfW) - xScale(-CONTROL_CENTER_BOUNDS.courtyardHalfW);
    const ccH = yScale(CONTROL_CENTER_BOUNDS.courtyardHalfD) - yScale(-CONTROL_CENTER_BOUNDS.courtyardHalfD);
    estateLayer
      .selectAll<SVGRectElement, number>('rect.control-hub-pad')
      .data([1])
      .join('rect')
      .attr('class', 'control-hub-pad')
      .attr('x', gwX - ccW / 2)
      .attr('y', gwY - ccH / 2)
      .attr('width', ccW)
      .attr('height', ccH)
      .attr('rx', 5)
      .attr('fill', 'rgba(15, 29, 23, 0.72)')
      .attr('stroke', 'rgba(148, 163, 184, 0.28)')
      .attr('stroke-width', 1);

    // Flower Garden Sanctuaries
    estateLayer
      .selectAll<SVGRectElement, (typeof FLOWER_GARDENS)[number]>('rect.estate-flower-garden')
      .data(FLOWER_GARDENS, (d) => d.id)
      .join('rect')
      .attr('class', 'estate-flower-garden')
      .attr('x', (g) => xScale(g.centerX - g.halfW))
      .attr('y', (g) => yScale(g.centerZ - g.halfD))
      .attr('width', (g) => Math.max(6, xScale(g.centerX + g.halfW) - xScale(g.centerX - g.halfW)))
      .attr('height', (g) => Math.max(4, yScale(g.centerZ + g.halfD) - yScale(g.centerZ - g.halfD)))
      .attr('rx', 3)
      .attr('fill', 'rgba(236, 72, 153, 0.16)')
      .attr('stroke', 'rgba(244, 114, 182, 0.55)')
      .attr('stroke-width', 1);

    // Solar Bot Charging Station & 12 Inductive Bays
    const chgX1 = xScale(CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW);
    const chgY1 = yScale(CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD);
    const chgW = Math.max(
      14,
      xScale(CHARGING_STATION_BOUNDS.centerX + CHARGING_STATION_BOUNDS.halfW) - chgX1
    );
    const chgH = Math.max(
      10,
      yScale(CHARGING_STATION_BOUNDS.centerZ + CHARGING_STATION_BOUNDS.halfD) - chgY1
    );
    estateLayer
      .selectAll<SVGRectElement, number>('rect.charging-station-pad')
      .data([1])
      .join('rect')
      .attr('class', 'charging-station-pad')
      .attr('x', chgX1)
      .attr('y', chgY1)
      .attr('width', chgW)
      .attr('height', chgH)
      .attr('rx', 4)
      .attr('fill', 'rgba(16, 185, 129, 0.22)')
      .attr('stroke', '#34d399')
      .attr('stroke-width', 1.4);

    estateLayer
      .selectAll<SVGCircleElement, (typeof CHARGING_STATION_BOUNDS.dockSlots)[number]>('circle.charging-bay-dot')
      .data(CHARGING_STATION_BOUNDS.dockSlots, (d) => d.bayId)
      .join('circle')
      .attr('class', 'charging-bay-dot')
      .attr('cx', (d) => xScale(d.dockX))
      .attr('cy', (d) => yScale(d.dockZ))
      .attr('r', 1.7)
      .attr('fill', (d) => (d.covered ? '#34d399' : '#38bdf8'))
      .attr('fill-opacity', 0.85);

    estateLayer
      .selectAll<SVGTextElement, number>('text.charging-station-label')
      .data([1])
      .join('text')
      .attr('class', 'charging-station-label')
      .attr('x', xScale(CHARGING_STATION_BOUNDS.centerX))
      .attr('y', chgY1 - 4)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'monospace')
      .attr('font-size', '7.2px')
      .attr('font-weight', '700')
      .attr('fill', '#6ee7b7')
      .text('CHG · 12B');

    // Outer Aquaculture Fish Ponds, Feeder Pier Hoppers & Central Feed Silo
    const pondGroups = estateLayer
      .selectAll<SVGGElement, (typeof AQUACULTURE_PONDS)[number]>('g.estate-fish-pond')
      .data(AQUACULTURE_PONDS, (d) => d.id)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'estate-fish-pond');
        g.append('rect').attr('class', 'pond-water').attr('rx', 5);
        g.append('rect').attr('class', 'pond-hopper').attr('rx', 1.5);
        g.append('text')
          .attr('class', 'pond-label')
          .attr('text-anchor', 'middle')
          .attr('font-family', 'monospace')
          .attr('font-size', '6.8px')
          .attr('font-weight', '700');
        return g;
      });

    pondGroups
      .select<SVGRectElement>('rect.pond-water')
      .attr('x', (d) => xScale(d.centerX - d.halfW))
      .attr('y', (d) => yScale(d.centerZ - d.halfD))
      .attr('width', (d) => Math.max(10, xScale(d.centerX + d.halfW) - xScale(d.centerX - d.halfW)))
      .attr('height', (d) => Math.max(10, yScale(d.centerZ + d.halfD) - yScale(d.centerZ - d.halfD)))
      .attr('fill', 'rgba(8, 145, 178, 0.24)')
      .attr('stroke', 'rgba(34, 211, 238, 0.65)')
      .attr('stroke-width', 1.25);

    pondGroups
      .select<SVGRectElement>('rect.pond-hopper')
      .attr('x', (d) => xScale(d.hopperX) - 3.5)
      .attr('y', (d) => yScale(d.hopperZ) - 3.5)
      .attr('width', 7)
      .attr('height', 7)
      .attr('fill', 'rgba(245, 158, 11, 0.85)')
      .attr('stroke', '#fef3c7')
      .attr('stroke-width', 0.9);

    pondGroups
      .select<SVGTextElement>('text.pond-label')
      .attr('x', (d) => xScale(d.centerX))
      .attr('y', (d) => yScale(d.centerZ) + 2)
      .attr('fill', '#67e8f9')
      .text((d) => d.shortLabel.toUpperCase());

    estateLayer
      .selectAll<SVGCircleElement, number>('circle.feed-silo-node')
      .data([1])
      .join('circle')
      .attr('class', 'feed-silo-node')
      .attr('cx', xScale(AQUACULTURE_FEED_SILO.centerX))
      .attr('cy', yScale(AQUACULTURE_FEED_SILO.centerZ))
      .attr('r', 6.5)
      .attr('fill', 'rgba(245, 158, 11, 0.35)')
      .attr('stroke', '#fbbf24')
      .attr('stroke-width', 1.4);

    estateLayer
      .selectAll<SVGTextElement, number>('text.feed-silo-label')
      .data([1])
      .join('text')
      .attr('class', 'feed-silo-label')
      .attr('x', xScale(AQUACULTURE_FEED_SILO.centerX))
      .attr('y', yScale(AQUACULTURE_FEED_SILO.centerZ) - 9)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'monospace')
      .attr('font-size', '6.5px')
      .attr('font-weight', '700')
      .attr('fill', '#fde68a')
      .text('SILO');

    // Static Barriers synced from NavigationWorkbench Obstacle Map Editor
    estateLayer
      .selectAll<SVGRectElement, StaticBarrierCell>('rect.estate-static-barrier')
      .data<StaticBarrierCell>(snap.static_barriers, (d) => `${d.col},${d.row}`)
      .join('rect')
      .attr('class', 'estate-static-barrier')
      .attr('x', (b) => xScale(getCellWorldBounds(b.col, b.row).minX) + 0.5)
      .attr('y', (b) => yScale(getCellWorldBounds(b.col, b.row).minZ) + 0.5)
      .attr('width', (b) => {
        const bounds = getCellWorldBounds(b.col, b.row);
        return Math.max(4, xScale(bounds.maxX) - xScale(bounds.minX) - 1);
      })
      .attr('height', (b) => {
        const bounds = getCellWorldBounds(b.col, b.row);
        return Math.max(4, yScale(bounds.maxZ) - yScale(bounds.minZ) - 1);
      })
      .attr('rx', 2)
      .attr('fill', (b) =>
        b.kind === 'fence'
          ? 'rgba(245, 158, 11, 0.45)'
          : b.kind === 'trench'
          ? 'rgba(100, 116, 139, 0.52)'
          : 'rgba(225, 29, 72, 0.45)'
      )
      .attr('stroke', (b) =>
        b.kind === 'fence' ? '#fbbf24' : b.kind === 'trench' ? '#94a3b8' : '#fb7185'
      )
      .attr('stroke-width', 1);

    // 2. Dynamic LoRa Range Concentric Rings
    const ringsLayer = viewport.select<SVGGElement>('g.cc-d3-rings-layer');
    const maxRx = D3_SVG_W / 2 - 12;
    const maxRy = D3_SVG_H / 2 - 12;
    const rangeNorm = clampVal(rangeM / 2000, 0.14, 1.0);
    const ringSpecs = [
      { id: 'glow', factor: 0.42, isGlow: true },
      { id: 'inner', factor: 0.55 * rangeNorm, isGlow: false },
      { id: 'outer', factor: rangeNorm, isGlow: false },
    ];

    ringsLayer
      .selectAll<SVGEllipseElement, (typeof ringSpecs)[number]>('ellipse.rf-ring')
      .data(ringSpecs, (d) => d.id)
      .join('ellipse')
      .attr('class', 'rf-ring')
      .attr('cx', gwX)
      .attr('cy', gwY)
      .attr('rx', (d) => Math.max(24, maxRx * d.factor))
      .attr('ry', (d) => Math.max(18, maxRy * d.factor))
      .attr('fill', (d) =>
        d.isGlow
          ? snap.gateway_failed
            ? 'rgba(239,68,68,0.06)'
            : 'url(#cc-gw-glow)'
          : 'none'
      )
      .attr('stroke', (d) =>
        d.isGlow
          ? 'none'
          : snap.gateway_failed
          ? 'rgba(248,113,113,0.38)'
          : d.id === 'outer'
          ? 'rgba(52,211,153,0.34)'
          : 'rgba(52,211,153,0.16)'
      )
      .attr('stroke-width', (d) => (d.id === 'outer' ? 1.2 : 0.9))
      .attr('stroke-dasharray', (d) => (d.id === 'outer' ? '5 4' : '2 4'));

    // 2b. Live LiDAR Sweep Cones Around Active Robots
    const lidarLayer = viewport.select<SVGGElement>('g.cc-d3-lidar-layer');
    const lidarBots = snap.lidar.enabled
      ? d3Graph.nodes.filter((n) => !n.isGateway && n.lidarEnabled && n.online && n.matchesFilter)
      : [];
    const lidarPxR = 13 + clampVal(snap.lidar.rangeM / 40, 0.1, 1) * 24;
    const fovRad = (snap.lidar.fovDeg * Math.PI) / 180;
    const buildLidarArc = (d: SignalNodeDatum): string => {
      if (snap.lidar.fovDeg >= 360) {
        return d3
          .arc<unknown>()
          .innerRadius(10)
          .outerRadius(lidarPxR)
          .startAngle(0)
          .endAngle(Math.PI * 2)({}) ?? '';
      }
      // SVG angle 0 is 12 o'clock (-Y); convert headingRad (0 = +X, ccw)
      const svgCenterAngle = Math.PI / 2 - d.headingRad;
      return d3
        .arc<unknown>()
        .innerRadius(8)
        .outerRadius(lidarPxR)
        .startAngle(svgCenterAngle - fovRad / 2)
        .endAngle(svgCenterAngle + fovRad / 2)({}) ?? '';
    };

    lidarLayer
      .selectAll<SVGPathElement, SignalNodeDatum>('path.lidar-sweep')
      .data<SignalNodeDatum>(lidarBots, (d) => d.id)
      .join('path')
      .attr('class', 'lidar-sweep')
      .style('pointer-events', 'none')
      .attr('d', (d) => buildLidarArc(d))
      .attr('fill', (d) =>
        d.role === 'surveillance' ? 'rgba(34,211,238,0.12)' : 'rgba(110,231,183,0.08)'
      )
      .attr('stroke', (d) =>
        d.role === 'surveillance' ? 'rgba(34,211,238,0.42)' : 'rgba(52,211,153,0.3)'
      )
      .attr('stroke-width', 0.85)
      .attr('stroke-dasharray', '2 2')
      .transition()
      .duration(txDuration)
      .ease(d3.easeLinear)
      .attr('transform', (d) => `translate(${d.x}, ${d.y})`);

    // 3. RSSI / SNR Signal Strength Lines Between Each Active Robot & Central Gateway
    const linksLayer = viewport.select<SVGGElement>('g.cc-d3-links-layer');
    const activeFocusId = hoveredBotId ?? selectedBotId;

    const linkGroups = linksLayer
      .selectAll<SVGGElement, SignalLinkDatum>('g.signal-link-group')
      .data<SignalLinkDatum>(d3Graph.links, (d) => d.id)
      .join(
        (enter) => {
          const g = enter.append('g').attr('class', 'signal-link-group').style('cursor', 'pointer');
          g.append('line')
            .attr('class', 'signal-halo')
            .attr('fill', 'none')
            .attr('stroke-linecap', 'round')
            .attr('x1', (d) => d.targetX)
            .attr('y1', (d) => d.targetY)
            .attr('x2', (d) => d.sourceX)
            .attr('y2', (d) => d.sourceY);
          g.append('line')
            .attr('class', 'signal-line')
            .attr('fill', 'none')
            .attr('stroke-linecap', 'round')
            .attr('x1', (d) => d.targetX)
            .attr('y1', (d) => d.targetY)
            .attr('x2', (d) => d.sourceX)
            .attr('y2', (d) => d.sourceY);
          g.append('line')
            .attr('class', 'signal-hit')
            .attr('stroke', 'transparent')
            .attr('stroke-width', 12)
            .attr('x1', (d) => d.targetX)
            .attr('y1', (d) => d.targetY)
            .attr('x2', (d) => d.sourceX)
            .attr('y2', (d) => d.sourceY);
          return g;
        },
        (update) => update,
        (exit) => exit.remove()
      )
      .on('mouseenter', (_event, d) => setHoveredBotId(d.sourceId))
      .on('mouseleave', () => setHoveredBotId(null))
      .on('click', (_event, d) => setSelectedBotId(d.sourceId));

    linkGroups
      .select<SVGLineElement>('line.signal-halo')
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) => d.width + 5)
      .attr('stroke-opacity', (d) =>
        d.online && d.sourceId === activeFocusId ? 0.24 : 0
      )
      .transition()
      .duration(txDuration)
      .ease(d3.easeLinear)
      .attr('x1', (d) => d.targetX)
      .attr('y1', (d) => d.targetY)
      .attr('x2', (d) => d.sourceX)
      .attr('y2', (d) => d.sourceY);

    linkGroups
      .select<SVGLineElement>('line.signal-line')
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) =>
        d.sourceId === activeFocusId ? d.width + 1.15 : d.width
      )
      .attr('stroke-opacity', (d) => {
        if (!d.matchesFilter) return 0.14;
        if (d.sourceId === activeFocusId && d.online) return 1;
        return d.opacity;
      })
      .attr('stroke-dasharray', (d) => {
        if (!d.online) return '2 5';
        if (d.kind === 'gateway' && d.linkMode === 'mesh') return '4 3';
        if (d.kind === 'gateway' && (d.rssi < -80 || d.snr < 6)) return '7 3';
        return null;
      })
      .transition()
      .duration(txDuration)
      .ease(d3.easeLinear)
      .attr('x1', (d) => d.targetX)
      .attr('y1', (d) => d.targetY)
      .attr('x2', (d) => d.sourceX)
      .attr('y2', (d) => d.sourceY);

    linkGroups
      .select<SVGLineElement>('line.signal-hit')
      .attr('x1', (d) => d.targetX)
      .attr('y1', (d) => d.targetY)
      .attr('x2', (d) => d.sourceX)
      .attr('y2', (d) => d.sourceY);

    // 4. Unboxed RSSI / SNR Signal Readouts Positioned Radially Along Active Gateway Links
    const labelsLayer = viewport.select<SVGGElement>('g.cc-d3-link-labels-layer');
    const activeGatewayLinks = d3Graph.links.filter(
      (l) => l.kind === 'gateway' && l.online
    );

    const labelSel = labelsLayer
      .selectAll<SVGTextElement, SignalLinkDatum>('text.signal-readout')
      .data<SignalLinkDatum>(activeGatewayLinks, (d) => d.id)
      .join(
        (enter) =>
          enter
            .append('text')
            .attr('class', 'signal-readout')
            .attr('text-anchor', 'middle')
            .attr('font-family', 'monospace')
            .style('pointer-events', 'none')
            .style('paint-order', 'stroke')
            .style('stroke', '#0B1410')
            .style('stroke-width', '3.2px')
            .style('stroke-linejoin', 'round'),
        (update) => update,
        (exit) => exit.remove()
      );

    labelSel
      .attr('font-size', (d) => (d.sourceId === activeFocusId ? '8.5px' : '7.2px'))
      .attr('font-weight', (d) => (d.sourceId === activeFocusId ? '700' : '600'))
      .attr('fill', (d) => (d.sourceId === activeFocusId ? '#ffffff' : d.color))
      .attr('opacity', (d) =>
        !d.matchesFilter ? 0.25 : d.sourceId === activeFocusId ? 1 : 0.88
      )
      .text((d) =>
        d.sourceId === activeFocusId
          ? `${d.rssi}dBm · ${d.snr}dB`
          : `${d.rssi}/${d.snr}`
      )
      .transition()
      .duration(txDuration)
      .ease(d3.easeLinear)
      .attr('x', (d) => d.targetX + (d.sourceX - d.targetX) * d.labelT)
      .attr('y', (d) => d.targetY + (d.sourceY - d.targetY) * d.labelT - 2);

    // 5. Central Gateway Anchor & 12 Robot Nodes
    const nodesLayer = viewport.select<SVGGElement>('g.cc-d3-nodes-layer');
    const nodeSel = nodesLayer
      .selectAll<SVGGElement, SignalNodeDatum>('g.signal-node')
      .data<SignalNodeDatum>(d3Graph.nodes, (d) => d.id)
      .join(
        (enter) => {
          const g = enter
            .append('g')
            .attr('class', 'signal-node')
            .style('cursor', (d) => (d.isGateway ? 'default' : 'pointer'))
            .attr('transform', (d) => `translate(${d.x}, ${d.y})`)
            .on('mouseenter', (_event, d) => {
              if (!d.isGateway) setHoveredBotId(d.id);
            })
            .on('mouseleave', () => setHoveredBotId(null))
            .on('click', (_event, d) => {
              if (!d.isGateway) setSelectedBotId(d.id);
            });

          g.append('circle')
            .attr('class', 'node-focus-ring')
            .attr('fill', 'none')
            .attr('stroke-dasharray', '2.5 2');
          g.append('circle').attr('class', 'node-body');
          g.append('circle').attr('class', 'node-firing-dot');
          g.append('text')
            .attr('class', 'node-code')
            .attr('text-anchor', 'middle')
            .attr('y', 2.8)
            .attr('fill', '#ffffff')
            .attr('font-family', 'monospace')
            .attr('font-weight', '700');
          g.append('text')
            .attr('class', 'node-meta')
            .attr('text-anchor', 'middle')
            .attr('font-family', 'monospace')
            .style('paint-order', 'stroke')
            .style('stroke', '#0B1410')
            .style('stroke-width', '2.5px');
          return g;
        },
        (update) => update,
        (exit) => exit.remove()
      );

    nodeSel
      .attr('opacity', (d) => (d.isGateway || d.matchesFilter ? 1 : 0.32))
      .transition()
      .duration(txDuration)
      .ease(d3.easeLinear)
      .attr('transform', (d) => `translate(${d.x}, ${d.y})`);

    nodeSel
      .select<SVGCircleElement>('circle.node-focus-ring')
      .attr('r', (d) => (d.isGateway ? 19 : 15))
      .attr('stroke', (d) => (d.id === hoveredBotId ? '#6ee7b7' : '#ffffff'))
      .attr('stroke-width', (d) => (!d.isGateway && d.id === activeFocusId ? 1.5 : 0));

    nodeSel
      .select<SVGCircleElement>('circle.node-body')
      .attr('r', (d) =>
        d.isGateway
          ? 14.5
          : d.role === 'surveillance' || d.role === 'water_feeder' || d.role === 'transport'
          ? 11.0
          : 10.2
      )
      .attr('fill', (d) => {
        if (d.isGateway) return d.online ? '#064e3b' : '#450a0a';
        if (d.alertRed) return '#7f1d1d';
        if (!d.online) return '#450a0a';
        if (d.role === 'water_feeder') return '#0f766e';
        if (d.role === 'transport') return '#92400e';
        if (d.role === 'surveillance') return '#0e7490';
        if (d.isSupervisory) return '#78350f';
        if (d.linkMode === 'mesh') return '#083344';
        return '#0b3b2c';
      })
      .attr('stroke', (d) => {
        if (d.alertRed) return '#f87171';
        if (d.isGateway) return d.online ? '#34d399' : '#f87171';
        if (!d.online) return '#f87171';
        if (d.role === 'water_feeder') return '#2dd4bf';
        if (d.role === 'transport') return '#fbbf24';
        if (d.role === 'surveillance') return '#67e8f9';
        if (d.linkMode === 'mesh') return '#22d3ee';
        return computeSignalHealthLabel(d.online, d.rssi, d.snr).strokeColor;
      })
      .attr('stroke-width', (d) => (d.isGateway ? 2.4 : d.alertRed ? 2.8 : d.id === activeFocusId ? 2.2 : 1.7));

    nodeSel
      .select<SVGCircleElement>('circle.node-firing-dot')
      .attr('cx', 8)
      .attr('cy', -8)
      .attr('r', (d) => (!d.isGateway && d.firing && d.online ? 2.6 : 0))
      .attr('fill', '#fb923c');

    nodeSel
      .select<SVGTextElement>('text.node-code')
      .attr('font-size', (d) => (d.isGateway ? '8.5px' : '7.4px'))
      .text((d) => (d.isGateway ? (d.online ? 'GW' : 'OFF') : d.label));

    nodeSel
      .select<SVGTextElement>('text.node-meta')
      .attr('y', (d) => (d.isGateway ? 24 : 18.5))
      .attr('font-size', '6.8px')
      .attr('fill', (d) => {
        if (d.isGateway) return d.online ? '#6ee7b7' : '#fca5a5';
        if (d.role === 'water_feeder') return d.online ? '#5eead4' : '#fca5a5';
        if (d.role === 'transport') return d.online ? '#fde68a' : '#fca5a5';
        if (d.role === 'surveillance') return d.online ? '#67e8f9' : '#fca5a5';
        return d.online ? '#cbd5e1' : '#fca5a5';
      })
      .text((d) => d.stateLabel);
  }, [
    d3Graph,
    topoLayout,
    sectorFilter,
    rangeM,
    snap.gateway_failed,
    snap.lidar.enabled,
    snap.lidar.rangeM,
    snap.lidar.fovDeg,
    snap.static_barriers,
    selectedBotId,
    hoveredBotId,
    xScale,
    yScale,
  ]);

  const handleResetD3Zoom = () => {
    const svgEl = d3SvgRef.current;
    if (!svgEl || !d3ZoomRef.current) return;
    d3.select(svgEl).transition().duration(220).call(d3ZoomRef.current.transform, d3.zoomIdentity);
  };

  const resetFilters = () => {
    setSectorFilter('all');
    setSubZoneFilter('all');
    setRoleFilter('all');
    setLinkFilter('all');
    setSearchQuery('');
  };

  return (
    <div
      className="space-y-6"
      onPointerDownCapture={() => {
        if (batteryAudioAlertEnabled) {
          soundEngine.unlock(true);
        }
      }}
    >
      {/* Top Hub Header */}
      <section className="pb-4 border-b border-[#174D36]/12">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[#17211D]">
              Fleet Control Center
            </h1>
            <p className="text-sm text-[#526457]">
              <span>{snap.farm_dimensions}</span>
              <span aria-hidden="true" className="mx-2 text-[#174D36]/30">·</span>
              <span>50 environmental IoT sensors</span>
              <span aria-hidden="true" className="mx-2 text-[#174D36]/30">·</span>
              <span>LiDAR {snap.lidar.enabled ? `${snap.lidar.rangeM}m / ${snap.lidar.fovDeg}°` : 'OFF'}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleAutonomous}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                snap.autonomous_mode
                  ? 'bg-[#174D36]/10 border-[#174D36]/35 text-[#174D36] hover:bg-[#174D36]/15'
                  : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
              }`}
              title="Toggle automatic low-battery dock recall, recharge resume, and plot coverage dispatch"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Autonomous: {snap.autonomous_mode ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              aria-pressed={snap.auto_recharge.enabled}
              onClick={() => handleUpdateAutoRecharge({ enabled: !snap.auto_recharge.enabled })}
              style={{ animationDelay: '30ms' }}
              className={`animate-cc-control-enter cc-hover-scale relative px-3.5 py-2 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                !snap.auto_recharge.enabled && snap.auto_recharge.low_battery_warning_ids.length > 0
                  ? 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
                  : snap.auto_recharge.active_count > 0
                  ? 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100'
                  : snap.auto_recharge.enabled
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
              }`}
              title={`Toggle automatic station recharge trigger when any robot drops below ${snap.auto_recharge.threshold_pct}% battery`}
            >
              {!estopActive &&
                (snap.auto_recharge.active_count > 0 ||
                  snap.auto_recharge.low_battery_warning_ids.length > 0) && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-[1px] rounded-md border-2 ${
                      snap.auto_recharge.low_battery_warning_ids.length > 0
                        ? 'border-rose-500 animate-telemetry-border-warn'
                        : 'border-sky-500 animate-telemetry-border-recharge'
                    }`}
                  />
                )}
              <BatteryCharging
                className={`relative z-10 w-3.5 h-3.5 ${
                  !estopActive && snap.auto_recharge.low_battery_warning_ids.length > 0
                    ? 'animate-telemetry-pulse-warn text-rose-700'
                    : !estopActive && snap.auto_recharge.active_count > 0
                    ? 'animate-telemetry-pulse-recharge text-sky-700'
                    : ''
                }`}
              />
              <span className="relative z-10 tabular-nums">
                Auto-Recharge &lt;{snap.auto_recharge.threshold_pct}%:{' '}
                {snap.auto_recharge.enabled ? 'ON' : 'OFF'}
                {snap.auto_recharge.active_count > 0
                  ? ` (${snap.auto_recharge.active_count} recalling)`
                  : snap.auto_recharge.low_battery_warning_ids.length > 0
                  ? ` (${snap.auto_recharge.low_battery_warning_ids.length} low)`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSimRunning((r) => !r)}
              className="px-3.5 py-2 rounded-md text-xs font-medium bg-white border border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {simRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{simRunning ? 'Pause Telemetry' : 'Resume Telemetry'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDispatchCommand(sectorFilter, 'auto')}
              disabled={estopActive}
              className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#174D36] hover:bg-[#1E6044] disabled:opacity-45 text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{sectorFilter === 'all' ? `Run All ${snap.total_devices}` : `Run ${sectorFilter}`}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDispatchCommand(sectorFilter, 'hold')}
              className="px-3.5 py-2 rounded-md text-xs font-medium bg-white border border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Hold</span>
            </button>

            <button
              type="button"
              onClick={() => handleDispatchCommand(sectorFilter, 'return')}
              disabled={estopActive}
              className="px-3.5 py-2 rounded-md text-xs font-medium bg-white border border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2] disabled:opacity-45 transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Recall</span>
            </button>

            <button
              type="button"
              onClick={() => handleDispatchCommand(sectorFilter, 'charge')}
              disabled={estopActive}
              className="px-3.5 py-2 rounded-md text-xs font-semibold bg-emerald-50 border border-emerald-300 text-emerald-900 hover:bg-emerald-100 disabled:opacity-45 transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              title="Dispatch selected bots to the Solar Charging Station bays"
            >
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
              <span>Charge</span>
            </button>

            <button
              type="button"
              onClick={handleResetFleet}
              title="Reset fleet simulation state"
              className="px-3 py-2 rounded-md text-xs font-medium bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D] hover:bg-[#EFECE2] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              aria-expanded={showQuickAdjustPanel}
              onClick={() => setShowQuickAdjustPanel((prev) => !prev)}
              style={{ animationDelay: '75ms' }}
              className={`animate-cc-control-enter cc-hover-scale px-3 py-2 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                showQuickAdjustPanel
                  ? 'bg-[#174D36]/8 border-[#174D36]/30 text-[#174D36]'
                  : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
              }`}
              title="Expand or collapse quick-adjustment battery slider, threshold toggles, and audio alerts"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Quick-Adjust</span>
              <ChevronDown
                data-open={showQuickAdjustPanel ? 'true' : 'false'}
                className="cc-accordion-chevron w-3.5 h-3.5 shrink-0"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                const analytics = computeFieldTelemetryHeatmaps(snap);
                const { csvText, rowCount, filename } = buildFleetTelemetryCsv(snap, analytics);
                triggerCsvDownload(csvText, filename);
                onLogEvent?.(
                  `[Control Center] Exported ${rowCount} telemetry rows across ${analytics.summary.totalActiveFields} fields (${filename}).`
                );
              }}
              className="px-3 py-2 rounded-md text-xs font-semibold bg-white border border-[#174D36]/20 text-[#174D36] hover:bg-[#EEF6F0] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="Download CSV of tractor slip rates, battery discharge, and kinematic error vectors across all active fields"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            {onOpenSimulationLab && (
              <button
                type="button"
                onClick={onOpenSimulationLab}
                className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#5DAA57] hover:bg-[#4F984A] text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Open 3D Estate</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Accordion: Quick-Adjustment Slider, Threshold Toggles & Audio Alert Strip */}
        <div
          data-open={showQuickAdjustPanel ? 'true' : 'false'}
          aria-hidden={!showQuickAdjustPanel}
          className={`cc-accordion-grid ${showQuickAdjustPanel ? 'mt-3' : 'mt-0 pointer-events-none'}`}
        >
          <div className="cc-accordion-inner">
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#174D36]/12 bg-white/85 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Quick-Adjustment Auto-Recharge Trigger Slider */}
                <div
                  className="cc-hover-scale-subtle flex items-center gap-2 rounded-md border border-[#174D36]/18 bg-white hover:border-[#174D36]/35 px-2.5 py-1.5 text-xs shrink-0"
                  title={`Real-time fine-tuning for Auto-Recharge trigger threshold (${snap.auto_recharge.threshold_pct}%)`}
                >
                  <span className="font-medium text-[#526457] whitespace-nowrap">
                    Quick Trigger:
                  </span>
                  <button
                    type="button"
                    aria-label="Decrease auto-recharge trigger percentage by 1%"
                    onClick={() =>
                      handleUpdateAutoRecharge({
                        thresholdPct: Math.max(5, snap.auto_recharge.threshold_pct - 1),
                      })
                    }
                    disabled={snap.auto_recharge.threshold_pct <= 5}
                    className="cc-hover-scale w-5 h-5 rounded border border-[#174D36]/15 bg-[#F5F2E8] hover:bg-[#EAE5D5] disabled:opacity-40 text-[#17211D] font-mono font-semibold leading-none flex items-center justify-center cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    aria-label="Quick-adjust auto-recharge battery trigger percentage"
                    type="range"
                    min={5}
                    max={35}
                    step={1}
                    value={snap.auto_recharge.threshold_pct}
                    onChange={(e) =>
                      handleUpdateAutoRecharge(
                        { thresholdPct: Number(e.target.value) },
                        { silentLog: true }
                      )
                    }
                    onPointerUp={(e) =>
                      handleUpdateAutoRecharge({
                        thresholdPct: Number((e.target as HTMLInputElement).value),
                      })
                    }
                    className="cc-range-slider w-24 sm:w-32 accent-[#174D36] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Increase auto-recharge trigger percentage by 1%"
                    onClick={() =>
                      handleUpdateAutoRecharge({
                        thresholdPct: Math.min(35, snap.auto_recharge.threshold_pct + 1),
                      })
                    }
                    disabled={snap.auto_recharge.threshold_pct >= 35}
                    className="cc-hover-scale w-5 h-5 rounded border border-[#174D36]/15 bg-[#F5F2E8] hover:bg-[#EAE5D5] disabled:opacity-40 text-[#17211D] font-mono font-semibold leading-none flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                  <span className="font-mono font-semibold text-[#174D36] tabular-nums min-w-[38px] text-right">
                    &lt;{snap.auto_recharge.threshold_pct}%
                  </span>
                </div>

                {/* Quick Preset Chips */}
                <div className="hidden sm:flex items-center gap-1">
                  {([10, 15, 20, 25] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleUpdateAutoRecharge({ thresholdPct: pct })}
                      className={`cc-hover-scale px-2 py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer ${
                        snap.auto_recharge.threshold_pct === pct
                          ? 'bg-[#174D36] text-white font-semibold'
                          : 'bg-[#F5F2E8] border border-[#174D36]/12 text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-expanded={showThresholdSettings}
                  onClick={() => setShowThresholdSettings((prev) => !prev)}
                  className={`cc-hover-scale px-3 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums ${
                    showThresholdSettings
                      ? 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#1E6044]'
                      : 'bg-white border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2]'
                  }`}
                  title="Expand or collapse battery warning and auto-recharge threshold settings"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-sans">Thresholds:</span>
                  <span>
                    &lt;{snap.auto_recharge.threshold_pct}% / &lt;{snap.auto_recharge.low_battery_warning_pct}%
                  </span>
                  <ChevronDown
                    data-open={showThresholdSettings ? 'true' : 'false'}
                    className="cc-accordion-chevron w-3.5 h-3.5 shrink-0"
                  />
                </button>

                <button
                  type="button"
                  aria-pressed={batteryAudioAlertEnabled}
                  onClick={handleToggleBatteryAudioAlert}
                  className={`cc-hover-scale relative px-3 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    audioAlertFlash && batteryAudioAlertEnabled
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : batteryAudioAlertEnabled
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D] hover:bg-[#EFECE2]'
                  }`}
                  title={
                    batteryAudioAlertEnabled
                      ? `Audio alerts ON: plays a telemetry chime when any rover drops below ${snap.auto_recharge.threshold_pct}%`
                      : 'Audio alerts OFF: click to enable telemetry chimes when any rover drops below the auto-recharge threshold'
                  }
                >
                  {batteryAudioAlertEnabled ? (
                    <Volume2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        audioAlertFlash ? 'animate-telemetry-pulse-warn text-amber-700' : 'text-emerald-700'
                      }`}
                    />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Audio Alert: {batteryAudioAlertEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Accordion: Dynamic Battery Threshold & Auto-Recharge Settings Control */}
      <section
        aria-label="Battery and Auto-Recharge Threshold Settings"
        className="bg-white border border-[#174D36]/15 rounded-lg p-4"
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded={showThresholdSettings}
          onClick={() => setShowThresholdSettings((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowThresholdSettings((prev) => !prev);
            }
          }}
          className={`flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none ${
            showThresholdSettings ? 'border-b border-[#174D36]/10 pb-2.5' : ''
          }`}
        >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#174D36] shrink-0" />
                <h2 className="text-sm font-semibold text-[#17211D]">
                  Battery Warning &amp; Auto-Recharge Threshold Settings
                </h2>
                <span className="text-xs font-mono text-[#526457] tabular-nums">
                  {snap.auto_recharge.low_battery_alert_ids.length} warning ·{' '}
                  {snap.auto_recharge.active_count} auto-recharging
                </span>
                {lastAudioAlertBanner && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-mono font-medium text-amber-900">
                    <Volume2 className="w-3 h-3 text-amber-700 shrink-0" />
                    <span>{lastAudioAlertBanner}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#526457]">
                Dynamically tune when header warnings pulse and when rovers automatically divert to charging bays.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center px-2 py-1 rounded bg-[#F5F2E8] border border-[#174D36]/12 text-[11px] font-mono tabular-nums text-[#17211D]">
                &lt;{snap.auto_recharge.threshold_pct}% / &lt;{snap.auto_recharge.low_battery_warning_pct}% / ≥{snap.auto_recharge.resume_target_pct}%
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTestBatteryAudioAlert();
                }}
                className="cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium bg-white hover:bg-[#F5F2E8] border border-[#174D36]/15 text-[#17211D] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                title="Play a preview of the low-battery threshold audio alert chime"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#174D36]" />
                <span>Test Chime</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateAutoRecharge({
                    enabled: true,
                    thresholdPct: 15,
                    lowBatteryWarningPct: 25,
                    resumeTargetPct: 95,
                  });
                }}
                className="cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#17211D] cursor-pointer whitespace-nowrap shrink-0"
              >
                Reset Defaults
              </button>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526457] pl-1">
                <span>{showThresholdSettings ? 'Collapse' : 'Expand'}</span>
                <ChevronDown
                  data-open={showThresholdSettings ? 'true' : 'false'}
                  className="cc-accordion-chevron w-4 h-4 text-[#174D36]"
                />
              </span>
            </div>
          </div>

          <div
            data-open={showThresholdSettings ? 'true' : 'false'}
            aria-hidden={!showThresholdSettings}
            className={`cc-accordion-grid ${showThresholdSettings ? 'mt-3' : 'mt-0 pointer-events-none'}`}
          >
            <div className="cc-accordion-inner">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {/* Control 1: Auto-Recharge Trigger Threshold */}
            <div
              style={{ animationDelay: '40ms' }}
              className="animate-cc-control-enter cc-hover-scale-subtle rounded-md border border-[#174D36]/10 hover:border-[#174D36]/25 bg-[#FBF9F4] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="cc-auto-recharge-threshold"
                  className="font-semibold text-[#17211D]"
                >
                  Auto-Recharge Trigger
                </label>
                <div className="flex items-center gap-1 font-mono tabular-nums">
                  <span className="text-[#526457]">&lt;</span>
                  <input
                    id="cc-auto-recharge-threshold"
                    aria-label="Auto-recharge trigger threshold percentage"
                    type="number"
                    min={5}
                    max={35}
                    value={snap.auto_recharge.threshold_pct}
                    onChange={(e) =>
                      handleUpdateAutoRecharge({ thresholdPct: Number(e.target.value) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded border border-[#174D36]/20 bg-white text-center text-xs font-semibold text-[#174D36]"
                  />
                  <span className="text-[#526457]">%</span>
                </div>
              </div>
              <input
                aria-label="Adjust auto-recharge trigger threshold slider"
                type="range"
                min={5}
                max={35}
                step={1}
                value={snap.auto_recharge.threshold_pct}
                onChange={(e) =>
                  handleUpdateAutoRecharge(
                    { thresholdPct: Number(e.target.value) },
                    { silentLog: true }
                  )
                }
                onPointerUp={(e) =>
                  handleUpdateAutoRecharge({
                    thresholdPct: Number((e.target as HTMLInputElement).value),
                  })
                }
                className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1">
                  {([10, 15, 20, 25] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleUpdateAutoRecharge({ thresholdPct: preset })}
                      className={`cc-hover-scale px-1.5 py-0.5 rounded font-mono tabular-nums cursor-pointer ${
                        snap.auto_recharge.threshold_pct === preset
                          ? 'bg-[#174D36] text-white'
                          : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[#526457] tabular-nums">
                  {snap.auto_recharge.low_battery_warning_ids.length} below floor
                </span>
              </div>
            </div>

            {/* Control 2: Low-Battery Warning Threshold */}
            <div
              style={{ animationDelay: '90ms' }}
              className="animate-cc-control-enter cc-hover-scale-subtle rounded-md border border-[#174D36]/10 hover:border-amber-500/35 bg-[#FBF9F4] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="cc-low-battery-warning"
                  className="font-semibold text-[#17211D]"
                >
                  Low-Battery Warning
                </label>
                <div className="flex items-center gap-1 font-mono tabular-nums">
                  <span className="text-[#526457]">&lt;</span>
                  <input
                    id="cc-low-battery-warning"
                    aria-label="Low-battery warning threshold percentage"
                    type="number"
                    min={Math.max(10, snap.auto_recharge.threshold_pct + 3)}
                    max={55}
                    value={snap.auto_recharge.low_battery_warning_pct}
                    onChange={(e) =>
                      handleUpdateAutoRecharge({ lowBatteryWarningPct: Number(e.target.value) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded border border-amber-500/40 bg-white text-center text-xs font-semibold text-amber-800"
                  />
                  <span className="text-[#526457]">%</span>
                </div>
              </div>
              <input
                aria-label="Adjust low-battery warning threshold slider"
                type="range"
                min={Math.max(10, snap.auto_recharge.threshold_pct + 3)}
                max={55}
                step={1}
                value={snap.auto_recharge.low_battery_warning_pct}
                onChange={(e) =>
                  handleUpdateAutoRecharge(
                    { lowBatteryWarningPct: Number(e.target.value) },
                    { silentLog: true }
                  )
                }
                onPointerUp={(e) =>
                  handleUpdateAutoRecharge({
                    lowBatteryWarningPct: Number((e.target as HTMLInputElement).value),
                  })
                }
                className="cc-range-slider w-full accent-amber-600 cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1">
                  {([20, 25, 30, 35] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleUpdateAutoRecharge({ lowBatteryWarningPct: preset })}
                      className={`cc-hover-scale px-1.5 py-0.5 rounded font-mono tabular-nums cursor-pointer ${
                        snap.auto_recharge.low_battery_warning_pct === preset
                          ? 'bg-amber-600 text-white'
                          : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
                <span className="font-mono text-amber-800 tabular-nums">
                  {snap.auto_recharge.low_battery_alert_ids.length} warning
                </span>
              </div>
            </div>

            {/* Control 3: Resume Duty Target & Quick Drill */}
            <div
              style={{ animationDelay: '140ms' }}
              className="animate-cc-control-enter cc-hover-scale-subtle rounded-md border border-[#174D36]/10 hover:border-[#174D36]/25 bg-[#FBF9F4] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="cc-resume-target-pct"
                  className="font-semibold text-[#17211D]"
                >
                  Resume Duty SoC
                </label>
                <div className="flex items-center gap-1 font-mono tabular-nums">
                  <span className="text-[#526457]">≥</span>
                  <input
                    id="cc-resume-target-pct"
                    aria-label="Resume duty SoC target percentage"
                    type="number"
                    min={Math.min(100, snap.auto_recharge.threshold_pct + 15)}
                    max={100}
                    value={snap.auto_recharge.resume_target_pct}
                    onChange={(e) =>
                      handleUpdateAutoRecharge({ resumeTargetPct: Number(e.target.value) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded border border-[#174D36]/20 bg-white text-center text-xs font-semibold text-[#174D36]"
                  />
                  <span className="text-[#526457]">%</span>
                </div>
              </div>
              <input
                aria-label="Adjust resume duty SoC target slider"
                type="range"
                min={Math.min(100, snap.auto_recharge.threshold_pct + 15)}
                max={100}
                step={1}
                value={snap.auto_recharge.resume_target_pct}
                onChange={(e) =>
                  handleUpdateAutoRecharge(
                    { resumeTargetPct: Number(e.target.value) },
                    { silentLog: true }
                  )
                }
                onPointerUp={(e) =>
                  handleUpdateAutoRecharge({
                    resumeTargetPct: Number((e.target as HTMLInputElement).value),
                  })
                }
                className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
              />
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono text-[#526457] tabular-nums">
                  {snap.auto_recharge.enabled ? '● Guard Armed' : '▲ Guard Paused'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSimulateLowBatteryDrain('lowest_pair')}
                  disabled={estopActive}
                  className="cc-hover-scale px-2 py-0.5 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-medium disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  Test &lt;{snap.auto_recharge.threshold_pct}% Drain
                </button>
              </div>
            </div>
              </div>
            </div>
          </div>
        </section>

      {/* Active Safety / Gateway Alerts */}
      {(estopActive || snap.gateway_failed) && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>
              {estopActive
                ? 'Software E-Stop is latched. Clear the global E-Stop in the top bar before resuming autonomous motion.'
                : 'Central LoRa Gateway outage simulated. Rovers have transitioned to LOCAL_FALLBACK autonomous safety mode.'}
            </span>
          </div>
          {snap.gateway_failed && !estopActive && (
            <button
              type="button"
              onClick={() => setGatewayFailed(false)}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              Restore Gateway
            </button>
          )}
        </div>
      )}

      {/* Real-Time Robot Boundary & Sensor Alerts System */}
      {snap.nodes.some((n: any) => n.alert_red) && (
        <div
          role="alert"
          className="rounded-lg border border-rose-400 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-900 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
            <span>
              <strong>REAL-TIME FLEET ALERT:</strong>{' '}
              {snap.nodes.filter((n: any) => n.alert_red).map((n: any) => n.device_id).join(', ')}{' '}
              exceeded field boundaries or reported critical sensor errors in assigned zone!
            </span>
          </div>
          <span className="text-xs font-mono font-semibold bg-rose-700 text-white px-2.5 py-1 rounded">
            {snap.nodes.filter((n: any) => n.alert_red).length} ACTIVE ALERTS
          </span>
        </div>
      )}

      {/* Row 1: 4-Column Fleet & Communication KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#526457]">
            <span>Fleet Connectivity</span>
            <RadioTower className="w-4 h-4 text-[#174D36]" />
          </div>
          <div className="text-2xl font-semibold text-[#17211D] font-mono tabular-nums">
            {snap.online_devices} / {snap.total_devices}
          </div>
          <div className="text-xs text-[#526457] tabular-nums">
            {snap.weeding_devices} weed · {snap.surveillance_devices} scout · {snap.pest_control_devices} guard · {snap.water_feeder_devices} water · {snap.transport_devices} cargo
          </div>
        </div>

        <div className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#526457]">
            <span>Mission Health &amp; Aquaculture</span>
            <div className="flex items-center gap-1.5">
              {!estopActive && (lowBatteryCount > 0 || snap.auto_recharge.active_count > 0) && (
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${
                      lowBatteryCount > 0 ? 'bg-amber-500' : 'bg-sky-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      lowBatteryCount > 0 ? 'bg-amber-500' : 'bg-sky-500'
                    }`}
                  />
                </span>
              )}
              <Sprout className="w-4 h-4 text-[#39834B]" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-[#17211D] font-mono tabular-nums">
            {totalWeedsCleared}w · {snap.fish_fed_total} fed · {snap.live_metrics.area_coverage_pct}%
          </div>
          <div className="text-xs text-[#526457] tabular-nums flex flex-wrap items-center gap-x-1.5">
            <span
              className={
                !estopActive && lowBatteryCount > 0
                  ? 'font-semibold text-rose-700 animate-telemetry-border-warn'
                  : !estopActive && snap.auto_recharge.active_count > 0
                  ? 'font-semibold text-sky-700 animate-telemetry-border-recharge'
                  : ''
              }
            >
              Avg batt {avgBatteryPct}%
              {lowBatteryCount > 0 ? ` (${lowBatteryCount} low)` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Silo {snap.aquaculture_silo_kg} kg · {snap.feed_delivered_kg} kg hauled ·{' '}
              {snap.charging_devices} charging
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#526457]">
            <span>Teleop Link Latency</span>
            <Activity className="w-4 h-4 text-[#174D36]" />
          </div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums ${
              snap.teleop.within_target ? 'text-[#174D36]' : 'text-amber-700'
            }`}
          >
            {snap.teleop.last_rtt_ms} ms
          </div>
          <div className="text-xs text-[#526457] tabular-nums">
            Target ≤ {snap.teleop.target_limit_ms} ms ·{' '}
            {snap.teleop.within_target ? 'Within budget' : 'Above target'}
          </div>
        </div>

        <div className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#526457]">
            <span>Radio &amp; LiDAR Health</span>
            <ShieldCheck className="w-4 h-4 text-[#174D36]" />
          </div>
          <div className="text-2xl font-semibold text-[#17211D] font-mono tabular-nums">
            {snap.sensors.online} / {snap.sensors.total}
          </div>
          <div className="text-xs text-[#526457] tabular-nums">
            {avgRssiDbm !== null ? `${avgRssiDbm} dBm` : 'No gateway'} · LiDAR {snap.lidar.active_scanners}/{snap.total_devices} · {snap.rejected_packets} blocked
          </div>
        </div>
      </section>

      {/* Row 1a-aqua: Outer Fish Ponds & Feed Supply Silo Live Logistics */}
      {snap.ponds && snap.ponds.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {snap.ponds.map((pond) => (
            <div
              key={pond.id}
              className="bg-white border border-cyan-700/20 rounded-lg px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-cyan-900 truncate">
                  {pond.shortLabel} · {pond.fishSpecies}
                </div>
                <div className="text-[11px] text-[#526457] font-mono tabular-nums">
                  {pond.assignedWaterBotId} · {pond.fishFedCount} fish fed · {pond.waterTempC}°C · DO {pond.dissolvedOxygenMgL}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-semibold text-amber-800 tabular-nums">
                  {pond.hopperFeedKg}/{pond.hopperCapacityKg} kg
                </div>
                <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1 ml-auto">
                  <div
                    className="h-full bg-cyan-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(4, pond.hopperPct))}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Row 1a-logistics: Transport Fleet Logistics Manager */}
      <LogisticsManagerPanel
        logistics={snap.logistics_manager}
        estopActive={estopActive}
        onToggleEnabled={(enabled) => {
          sim.setLogisticsOptimizerEnabled(enabled);
          refreshNow();
          onLogEvent?.(
            enabled
              ? '[Logistics Manager] Multi-stop VRP feed optimizer enabled.'
              : '[Logistics Manager] Switched to direct shuttle dispatch.'
          );
        }}
        onChangeStrategy={(strategy) => {
          sim.setLogisticsStrategy(strategy);
          refreshNow();
          onLogEvent?.(`[Logistics Manager] Strategy updated to "${strategy}".`);
        }}
        onToggleRoverStops={(enabled) => {
          sim.setLogisticsIncludeRoverStops(enabled);
          refreshNow();
        }}
        onToggleMultiPondChaining={(enabled) => {
          sim.setLogisticsMultiPondChaining(enabled);
          refreshNow();
        }}
        onReoptimize={() => {
          sim.reoptimizeLogisticsRoutes(true);
          refreshNow();
          onLogEvent?.('[Logistics Manager] Re-optimized field-to-pond transport routes.');
        }}
        onDispatchRoute={(botId, pondId, viaRoverId) => {
          sim.dispatchTransportRoute(botId, pondId, viaRoverId);
          refreshNow();
          onLogEvent?.(
            `[Logistics Manager] Priority dispatch: ${botId} ${viaRoverId ? `via ${viaRoverId} ` : ''}-> ${pondId}.`
          );
        }}
      />

      {/* Row 1b: Historical Mission Success & Area Coverage Summary Chart */}
      <MissionAnalyticsChartPanel
        history={snap.mission_history}
        liveMetrics={snap.live_metrics}
        lidarEnabled={snap.lidar.enabled}
        lidarRangeM={snap.lidar.rangeM}
        activeScanners={snap.lidar.active_scanners}
        totalBots={snap.total_devices}
        onRecordCheckpoint={handleRecordMissionCheckpoint}
      />

      {/* Row 1c: Fleet Average Battery Discharge Rate & Endurance Planning Dashboard */}
      <FleetBatteryDischargePanel
        history={snap.battery_discharge_history}
        perRobotHistory15m={snap.per_robot_discharge_history_15m}
        nodes={snap.nodes}
        summary={snap.battery_discharge_summary}
        totalDevices={snap.total_devices}
        weedingDevices={snap.weeding_devices}
        surveillanceDevices={snap.surveillance_devices}
        estopActive={estopActive}
        autoRecharge={snap.auto_recharge}
        lowBatteryWarningPct={snap.auto_recharge.low_battery_warning_pct}
        onLowBatteryWarningChange={(pct) =>
          handleUpdateAutoRecharge({ lowBatteryWarningPct: pct })
        }
      />

      {/* Row 1c-0: Historical Fleet Power Consumption & Battery Discharge Trend (Recharts) */}
      <FleetPowerConsumptionTrendPanel
        history={snap.battery_discharge_history}
        summary={snap.battery_discharge_summary}
        autoRechargeThresholdPct={snap.auto_recharge.threshold_pct}
        totalDevices={snap.total_devices}
        estopActive={estopActive}
      />

      {/* Row 1c-0b: Active Weeding Rover Power Consumption Rate (Wh/h) Gauge */}
      <WeedingPowerRateGaugePanel
        nodes={snap.nodes}
        packCapacityWh={snap.battery_discharge_summary.pack_capacity_wh}
        estopActive={estopActive}
      />

      {/* Row 1c-1a: Auto-Recharge Trigger Mode (<15% SoC Reserve Protection) */}
      <section
        aria-label="Auto-Recharge Trigger Mode"
        className="bg-white border border-[#174D36]/12 rounded-lg p-4"
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 ${
            showAutoRechargeAccordion ? 'border-b border-[#174D36]/10 pb-3' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <BatteryCharging
                className={`w-4 h-4 shrink-0 ${
                  !estopActive &&
                  !snap.auto_recharge.enabled &&
                  snap.auto_recharge.low_battery_warning_ids.length > 0
                    ? 'text-rose-700 animate-telemetry-pulse-warn'
                    : !estopActive && snap.auto_recharge.active_count > 0
                    ? 'text-sky-700 animate-telemetry-pulse-recharge'
                    : 'text-[#174D36]'
                }`}
              />
              <h2 className="text-base font-semibold text-[#17211D]">
                Auto-Recharge Trigger Mode (&lt;{snap.auto_recharge.threshold_pct}% Reserve Guard)
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums ${
                  !snap.auto_recharge.enabled
                    ? snap.auto_recharge.low_battery_warning_ids.length > 0
                      ? 'text-rose-700'
                      : 'text-amber-700'
                    : snap.auto_recharge.active_count > 0
                    ? 'text-sky-700'
                    : 'text-emerald-700'
                }`}
              >
                {!estopActive &&
                  (snap.auto_recharge.active_count > 0 ||
                    (!snap.auto_recharge.enabled &&
                      snap.auto_recharge.low_battery_warning_ids.length > 0)) && (
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      <span
                        className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${
                          !snap.auto_recharge.enabled ? 'bg-rose-500' : 'bg-sky-500'
                        }`}
                      />
                      <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${
                          !snap.auto_recharge.enabled ? 'bg-rose-600' : 'bg-sky-600'
                        }`}
                      />
                    </span>
                  )}
                {!snap.auto_recharge.enabled
                  ? snap.auto_recharge.low_battery_warning_ids.length > 0
                    ? `✖ Unprotected (<${snap.auto_recharge.threshold_pct}%: ${snap.auto_recharge.low_battery_warning_ids.length})`
                    : '▲ Trigger Paused'
                  : snap.auto_recharge.active_count > 0
                  ? `Recalling ${snap.auto_recharge.active_count} Unit(s)`
                  : `● Armed (<${snap.auto_recharge.threshold_pct}% -> ${snap.auto_recharge.resume_target_pct}%)`}
              </span>
            </div>
              <p className="text-xs text-[#526457] mt-0.5 tabular-nums">
              Routes fleet units below {snap.auto_recharge.threshold_pct}% SoC to CHG-NODE bays until {snap.auto_recharge.resume_target_pct}% recovery · Profile: <strong className="text-[#17211D]">{snap.battery_physics.config.dischargeMultiplier.toFixed(2)}x drain</strong> · Pack Avg SoH: <strong className={snap.battery_physics.avg_soh_pct < 80 ? 'text-rose-700' : snap.battery_physics.avg_soh_pct < 90 ? 'text-amber-700' : 'text-[#174D36]'}>{snap.battery_physics.avg_soh_pct}%</strong> ({snap.battery_physics.effective_pack_wh} Wh eff)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              aria-pressed={snap.auto_recharge.enabled}
              onClick={() => handleUpdateAutoRecharge({ enabled: !snap.auto_recharge.enabled })}
              style={{ animationDelay: '40ms' }}
              className={`animate-cc-control-enter cc-hover-scale px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                snap.auto_recharge.enabled
                  ? 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#1E6044]'
                  : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#17211D] hover:bg-[#EAE5D5]'
              }`}
            >
              {snap.auto_recharge.enabled ? 'Auto-Recharge: ON' : 'Auto-Recharge: OFF'}
            </button>

            <button
              type="button"
              onClick={() => handleSimulateLowBatteryDrain('lowest_pair')}
              disabled={estopActive}
              style={{ animationDelay: '80ms' }}
              title="Simulate two active units dropping below 15% battery to test automatic charging station dispatch"
              className="animate-cc-control-enter cc-hover-scale px-3 py-1.5 rounded-md text-xs font-semibold border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              Simulate &lt;{snap.auto_recharge.threshold_pct}% Drain
            </button>

            <button
              type="button"
              aria-expanded={showAutoRechargeAccordion}
              onClick={() => setShowAutoRechargeAccordion((prev) => !prev)}
              className="cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] text-[#526457] hover:text-[#17211D] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Expand or collapse auto-recharge quick sliders and recall events"
            >
              <span>{showAutoRechargeAccordion ? 'Collapse' : 'Expand'}</span>
              <ChevronDown
                data-open={showAutoRechargeAccordion ? 'true' : 'false'}
                className="cc-accordion-chevron w-3.5 h-3.5 text-[#174D36]"
              />
            </button>
          </div>
        </div>

        <div
          data-open={showAutoRechargeAccordion ? 'true' : 'false'}
          aria-hidden={!showAutoRechargeAccordion}
          className={`cc-accordion-grid ${showAutoRechargeAccordion ? 'mt-3' : 'mt-0 pointer-events-none'}`}
        >
          <div className="cc-accordion-inner">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center text-xs">
          <label className="space-y-1 text-[#526457]">
            <span className="flex items-center justify-between font-mono tabular-nums">
              <span>Trigger Threshold</span>
              <span className="font-semibold text-[#17211D]">
                &lt; {snap.auto_recharge.threshold_pct}%
                {snap.auto_recharge.threshold_pct !== 15 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      handleUpdateAutoRecharge({ thresholdPct: 15 });
                    }}
                    className="cc-hover-scale inline-block ml-1.5 text-[10px] underline text-[#174D36] cursor-pointer"
                  >
                    15%
                  </button>
                )}
              </span>
            </span>
            <input
              aria-label="Auto-recharge battery trigger threshold percent"
              type="range"
              min={5}
              max={35}
              step={1}
              value={snap.auto_recharge.threshold_pct}
              onChange={(e) =>
                handleUpdateAutoRecharge({ thresholdPct: Number(e.target.value) })
              }
              className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
            />
          </label>

          <label className="space-y-1 text-[#526457]">
            <span className="flex items-center justify-between font-mono tabular-nums">
              <span>Resume Duty SoC</span>
              <span className="font-semibold text-[#174D36]">
                ≥ {snap.auto_recharge.resume_target_pct}%
              </span>
            </span>
            <input
              aria-label="Auto-recharge resume duty target percent"
              type="range"
              min={Math.max(40, snap.auto_recharge.threshold_pct + 15)}
              max={100}
              step={1}
              value={snap.auto_recharge.resume_target_pct}
              onChange={(e) =>
                handleUpdateAutoRecharge({ resumeTargetPct: Number(e.target.value) })
              }
              className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
            />
          </label>

          <div className="space-y-0.5 font-mono tabular-nums">
            <div className="text-[11px] font-sans text-[#526457]">Active Critical Recalls</div>
            <div className="text-lg font-semibold text-[#17211D]">
              {snap.auto_recharge.active_count} active · {snap.auto_recharge.total_triggers} total
            </div>
            <div className="text-[11px] text-[#526457] truncate">
              {snap.auto_recharge.active_bot_ids.length > 0
                ? snap.auto_recharge.active_bot_ids.join(', ')
                : snap.auto_recharge.low_battery_warning_ids.length > 0
                ? `Below floor: ${snap.auto_recharge.low_battery_warning_ids.join(', ')}`
                : 'All active units ≥ threshold'}
            </div>
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="text-[#526457] font-medium">Latest Trigger Events</div>
            {snap.auto_recharge.recent_events.length === 0 ? (
              <div className="font-mono text-[#718071]">
                No &lt;{snap.auto_recharge.threshold_pct}% triggers fired yet
              </div>
            ) : (
              <div className="space-y-0.5 font-mono tabular-nums max-h-14 overflow-y-auto">
                {snap.auto_recharge.recent_events.slice(0, 3).map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedBotId(ev.deviceId)}
                    className="flex items-center justify-between gap-2 cursor-pointer hover:text-[#174D36]"
                  >
                    <span className="truncate text-[#17211D] font-semibold">
                      {ev.deviceId} ({ev.batteryAtTriggerPct}%)
                    </span>
                    <span
                      className={
                        ev.status === 'completed'
                          ? 'text-emerald-700'
                          : ev.status === 'docked_charging'
                          ? 'text-sky-700'
                          : 'text-amber-700'
                      }
                    >
                      {ev.bayId ? `B#${ev.bayId}` : 'Pier'} ·{' '}
                      {ev.status === 'completed'
                        ? 'Done'
                        : ev.status === 'docked_charging'
                        ? 'Charging'
                        : 'En Route'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
            </div>

            {/* Customizable Discharge Rate Profiles & Battery Degradation Model */}
            <div className="mt-4 pt-3.5 border-t border-[#174D36]/10 grid grid-cols-1 xl:grid-cols-2 gap-4 text-xs">
              {/* Sub-panel A: Discharge Rate Profile */}
              <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#17211D] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-700" />
                      <span>Charging Node Discharge Rate Profile</span>
                    </div>
                    <p className="text-[11px] text-[#526457]">
                      Tune drive traction, avionics hotel load, and actuator discharge scales across CHG-NODE dispatches.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#174D36]/15 text-[#174D36] tabular-nums">
                    Eff {snap.battery_physics.effective_drain_multiplier.toFixed(2)}x drain
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'eco_cruise', label: 'Eco 0.72x' },
                      { id: 'standard_patrol', label: 'Standard 1.0x' },
                      { id: 'heavy_tillage', label: 'Heavy 1.45x' },
                      { id: 'custom', label: 'Custom' },
                    ] as Array<{ id: DischargeRateProfileId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUpdateBatteryPhysics({ dischargeProfile: opt.id })}
                      className={`px-2 py-1.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                        snap.battery_physics.config.dischargeProfile === opt.id
                          ? 'bg-[#174D36] border-[#174D36] text-white'
                          : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Drive Scale</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.dischargeMultiplier.toFixed(2)}x
                      </span>
                    </span>
                    <input
                      aria-label="Drive traction discharge rate multiplier"
                      type="range"
                      min={0.4}
                      max={2.5}
                      step={0.05}
                      value={snap.battery_physics.config.dischargeMultiplier}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { dischargeMultiplier: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          dischargeMultiplier: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Avionics Idle</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.idleHotelMultiplier.toFixed(2)}x
                      </span>
                    </span>
                    <input
                      aria-label="Avionics idle hotel discharge multiplier"
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={snap.battery_physics.config.idleHotelMultiplier}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { idleHotelMultiplier: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          idleHotelMultiplier: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Laser / Tool</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.toolLoadMultiplier.toFixed(2)}x
                      </span>
                    </span>
                    <input
                      aria-label="Laser and tool discharge multiplier"
                      type="range"
                      min={0.5}
                      max={2.2}
                      step={0.05}
                      value={snap.battery_physics.config.toolLoadMultiplier}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { toolLoadMultiplier: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          toolLoadMultiplier: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="text-[11px] text-[#526457] font-mono tabular-nums pt-0.5">
                  {snap.battery_physics.config.dischargeProfile !== 'custom'
                    ? DISCHARGE_PROFILE_PRESETS[snap.battery_physics.config.dischargeProfile].description
                    : `Custom power curve: ${snap.battery_physics.config.dischargeMultiplier.toFixed(2)}x traction · ${snap.battery_physics.config.idleHotelMultiplier.toFixed(2)}x idle · ${snap.battery_physics.config.toolLoadMultiplier.toFixed(2)}x tool`}
                </div>
              </div>

              {/* Sub-panel B: Battery Degradation & Pack Health Model */}
              <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#17211D] flex items-center gap-1.5">
                      <Battery className="w-3.5 h-3.5 text-[#174D36]" />
                      <span>Pack Degradation &amp; SoH Aging Model</span>
                    </div>
                    <p className="text-[11px] text-[#526457]">
                      Models usable Wh fade, internal ESR voltage sag, and cycle/thermal wear at CHG-NODE.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleBatteryLifecycleAction('simulate_500_cycles')}
                      className="px-2 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[10.5px] font-semibold cursor-pointer"
                      title="Simulate +500 deep charge/discharge cycles across fleet packs"
                    >
                      +500 Cycles
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBatteryLifecycleAction('recondition')}
                      className="px-2 py-1 rounded border border-[#174D36]/20 bg-white hover:bg-[#EAE5D5] text-[#174D36] text-[10.5px] font-semibold cursor-pointer"
                      title="Recondition all packs back to Fresh LiFePO4 99.5% SoH"
                    >
                      Recondition
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'fresh_pack', label: 'Fresh 99.5%' },
                      { id: 'nominal_field', label: 'Nominal 94%' },
                      { id: 'aged_fleet', label: 'Aged 81.5%' },
                      { id: 'accelerated_stress', label: 'Stress 74%' },
                      { id: 'custom', label: 'Custom' },
                    ] as Array<{ id: BatteryDegradationModelId; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleUpdateBatteryPhysics({ degradationModel: m.id })}
                      className={`px-2 py-1.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                        snap.battery_physics.config.degradationModel === m.id
                          ? 'bg-[#174D36] border-[#174D36] text-white'
                          : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Baseline SoH</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.baselineSohPct.toFixed(1)}%
                      </span>
                    </span>
                    <input
                      aria-label="Baseline battery State of Health percentage"
                      type="range"
                      min={55}
                      max={100}
                      step={0.5}
                      value={snap.battery_physics.config.baselineSohPct}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { baselineSohPct: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          baselineSohPct: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Pack ESR</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.internalResistanceMohm} mΩ
                      </span>
                    </span>
                    <input
                      aria-label="Battery internal resistance milliohms"
                      type="range"
                      min={35}
                      max={250}
                      step={2}
                      value={snap.battery_physics.config.internalResistanceMohm}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { internalResistanceMohm: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          internalResistanceMohm: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-amber-600 cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 text-[#526457]">
                    <span className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>Cycle Fade</span>
                      <span className="font-semibold text-[#17211D]">
                        {snap.battery_physics.config.cycleFadePer100Pct.toFixed(2)}%/cyc
                      </span>
                    </span>
                    <input
                      aria-label="Cycle fade per full 100 percent charge cycle"
                      type="range"
                      min={0.01}
                      max={0.45}
                      step={0.01}
                      value={snap.battery_physics.config.cycleFadePer100Pct}
                      onChange={(e) =>
                        handleUpdateBatteryPhysics(
                          { cycleFadePer100Pct: Number(e.target.value) },
                          { silentLog: true }
                        )
                      }
                      onPointerUp={(e) =>
                        handleUpdateBatteryPhysics({
                          cycleFadePer100Pct: Number((e.target as HTMLInputElement).value),
                        })
                      }
                      className="cc-range-slider w-full accent-rose-600 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums pt-0.5 text-[#526457]">
                  <span>
                    Effective: <strong className="text-[#17211D]">{snap.battery_physics.effective_pack_wh}</strong> / {snap.battery_physics.nominal_pack_wh} Wh
                  </span>
                  <span>
                    Avg ESR: <strong className="text-[#17211D]">{snap.battery_physics.avg_esr_mohm} mΩ</strong>
                  </span>
                  <span>
                    Min SoH: <strong className={snap.battery_physics.min_soh_pct < 80 ? 'text-rose-700' : 'text-[#17211D]'}>{snap.battery_physics.min_soh_bot_id} ({snap.battery_physics.min_soh_pct}%)</strong>
                  </span>
                  <span>
                    Cycles: <strong className="text-[#17211D]">{snap.battery_physics.total_cycles.toLocaleString()}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 1c-1b: Automated Daily Recharge Schedule & Predictive Battery Health Monitor */}
      <DailyRechargeAndBatteryHealthPanel
        nodes={snap.nodes}
        batteryPhysics={snap.battery_physics}
        selectedBotId={selectedBotId}
        estopActive={estopActive}
        scheduleState={dailyScheduleState}
        onSelectBot={setSelectedBotId}
        onToggleAutoDispatch={() =>
          setDailyScheduleState((prev) => ({
            ...prev,
            autoDispatchEnabled: !prev.autoDispatchEnabled,
          }))
        }
        onAddSlot={(slotInput) => {
          const created: DailyRechargeSlot = {
            ...slotInput,
            id: `daily-slot-${Date.now().toString(36)}`,
          };
          setDailyScheduleState((prev) => ({
            ...prev,
            slots: [...prev.slots, created].sort((a, b) =>
              a.startTime.localeCompare(b.startTime)
            ),
          }));
          onLogEvent?.(
            `[Daily Recharge] Added "${created.label}" (${created.startTime}–${created.endTime} · ${created.energySource} · ${created.targetSocPct}% SoC).`
          );
        }}
        onUpdateSlotTime={(id, field, value) =>
          setDailyScheduleState((prev) => ({
            ...prev,
            slots: prev.slots.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
          }))
        }
        onToggleSlot={(id) =>
          setDailyScheduleState((prev) => ({
            ...prev,
            slots: prev.slots.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
          }))
        }
        onRunSlotNow={(id) => {
          const slot = dailyScheduleState.slots.find((s) => s.id === id);
          if (slot) executeDailyRechargeSlot(slot, false);
        }}
        onDeleteSlot={(id) =>
          setDailyScheduleState((prev) => ({
            ...prev,
            slots: prev.slots.filter((s) => s.id !== id),
          }))
        }
        onDispatchBalancePack={(deviceId) => {
          handleDispatchService(deviceId, 'charge_rotation');
        }}
        onBatteryLifecycleAction={handleBatteryLifecycleAction}
      />

      {/* Row 1c-1c: Automated Battery Charging & Maintenance Shift Rotation Scheduler */}
      <ChargingMaintenanceSchedulerPanel
        summary={snap.shift_scheduler}
        estopActive={estopActive}
        selectedBotId={selectedBotId}
        onSelectBot={setSelectedBotId}
        onUpdatePolicy={handleUpdateShiftPolicy}
        onOptimizeNow={handleOptimizeShiftPlan}
        onAddWindow={handleAddMaintenanceWindow}
        onUpdateWindowTime={handleUpdateMaintenanceWindowTime}
        onToggleWindow={handleToggleMaintenanceWindow}
        onTriggerWindowNow={handleTriggerMaintenanceWindowNow}
        onDeleteWindow={handleDeleteMaintenanceWindow}
        onDispatchService={handleDispatchService}
        onReleaseFromBay={handleReleaseFromBay}
      />

      {/* Row 1c-2: Sensor Health & Per-Robot Packet Loss Monitor */}
      <SensorHealthPanel
        nodes={snap.nodes}
        gatewayFailed={snap.gateway_failed}
        configuredPacketLossPct={packetLossPct}
        selectedBotId={selectedBotId}
        onSelectBot={setSelectedBotId}
      />

      {/* Row 1c-3: Hardware Temperature & Motor Load Threshold Diagnostics */}
      <HardwareThermalLoadDiagnosticsPanel
        diagnostics={snap.thermal_load_diagnostics}
        nodes={snap.nodes}
        selectedBotId={selectedBotId}
        estopActive={estopActive}
        onSelectBot={setSelectedBotId}
        onUpdateThresholds={handleUpdateThermalLoadThresholds}
        onToggleStressTest={handleToggleThermalStressTest}
        onDispatchCommand={handleDispatchCommand}
        onVerifyCalibrationPulse={(deviceId) => {
          onLogEvent?.(
            `[Optical Verification] Calibration pulse triggered on ${deviceId} belly-cam targeting reticle.`
          );
        }}
        onLogEvent={onLogEvent}
      />

      {/* Row 1c-4: Real-Time Performance Curves (Motor Temp, Laser Firing Voltage & Wheel Slip) */}
      <FleetPerformanceCurvesPanel
        performance={snap.performance_monitoring}
        thermalConfig={snap.thermal_load_diagnostics.config}
        nodes={snap.nodes}
        selectedBotId={selectedBotId}
        estopActive={estopActive}
        onSelectBot={setSelectedBotId}
        onTriggerLaserSweep={handleTriggerLaserSweep}
      />

      {/* Row 1d: Weed Detection & Laser Excision System Control Card */}
      <section className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#174D36] shrink-0" />
              <h3 className="text-base font-semibold text-slate-900">
                Weed Detection &amp; Laser Excision System
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Multi-spectral camera weed detection · Pan-tilt MG996R laser aiming · Live heatmap cell zone status update to cleared
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {laserExcisionNotice && (
              <span className="text-xs font-semibold text-emerald-700">{laserExcisionNotice}</span>
            )}
            <button
              type="button"
              onClick={handleTriggerLaserSweep}
              disabled={estopActive}
              className="px-3.5 py-2 rounded-lg bg-[#174D36] hover:bg-[#1f6246] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Execute Fleet Laser Excision Sweep</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-[#F7FAF8] border border-emerald-900/10 p-3 space-y-1">
            <div className="text-slate-500 font-medium">Detection Accuracy</div>
            <div className="text-base font-semibold text-slate-900 font-mono tabular-nums">98.6% YOLOv8 + ExG</div>
            <div className="text-[11px] text-slate-500">Zero crop canopy collateral damage</div>
          </div>
          <div className="rounded-lg bg-[#F7FAF8] border border-emerald-900/10 p-3 space-y-1">
            <div className="text-slate-500 font-medium">Laser Excision Power</div>
            <div className="text-base font-semibold text-emerald-800 font-mono tabular-nums">62W Diode · 180ms Pulse</div>
            <div className="text-[11px] text-slate-500">Sub-millimeter meristem vaporisation</div>
          </div>
          <div className="rounded-lg bg-[#F7FAF8] border border-emerald-900/10 p-3 space-y-1">
            <div className="text-slate-500 font-medium">Heatmap Status Update</div>
            <div className="text-base font-semibold text-slate-900 font-mono tabular-nums">
              {snap.weed_density_heatmap.cleared_cells} / {snap.weed_density_heatmap.total_crop_cells} Cells Cleared
            </div>
            <div className="text-[11px] text-slate-500">Real-time zone status synchronized</div>
          </div>
        </div>
      </section>

      {/* Row 1e: Simulated Live FPV RGB Camera Stream & Weeding Laser Pathway Monitor */}
      <FpvLaserCameraWidget
        snapshot={snap}
        selectedBotId={selectedBotId}
        onSelectBot={setSelectedBotId}
        estopActive={estopActive}
        onLogEvent={onLogEvent}
      />

      {/* Row 2: Main 2-Column Command Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Live D3 Signal Strength Topology & LoRa Radio Link Controls */}
        <div className="lg:col-span-5 bg-white border border-[#174D36]/12 rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#17211D]">
                  Gateway Signal &amp; LiDAR Topology (D3)
                </h2>
                <p className="text-xs text-[#526457] tabular-nums">
                  <span>{snap.online_devices}/{snap.total_devices} active links</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
                  <span>{snap.radio.transport === 'simulated_lora_mesh' ? 'Mesh + Direct' : 'Direct Star'}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
                  <span>{snap.lidar.enabled ? `LiDAR ${snap.lidar.rangeM}m` : 'LiDAR Off'}</span>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTopoLayout('estate')}
                    className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      topoLayout === 'estate'
                        ? 'bg-white text-[#17211D] shadow-xs'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    Estate XY
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopoLayout('force')}
                    className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      topoLayout === 'force'
                        ? 'bg-white text-[#17211D] shadow-xs'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    D3 Force
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOfflineLinks((v) => !v)}
                  className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                    showOfflineLinks
                      ? 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                      : 'bg-[#174D36] border-[#174D36] text-white'
                  }`}
                >
                  {showOfflineLinks ? 'All Nodes' : 'Active Only'}
                </button>

                <button
                  type="button"
                  onClick={handleResetD3Zoom}
                  title="Reset D3 map zoom and pan"
                  aria-label="Reset D3 map zoom"
                  className="p-1.5 rounded bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#526457] hover:text-[#17211D] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-[#0B1410] border border-[#174D36]/20 p-2 space-y-2">
              <svg
                ref={d3SvgRef}
                viewBox={`0 0 ${D3_SVG_W} ${D3_SVG_H}`}
                className="w-full h-auto rounded bg-[#0B1410] cursor-grab active:cursor-grabbing select-none"
                role="img"
                aria-label="D3 signal strength topology showing RSSI and SNR lines from active robots to the central gateway"
              />

              {/* Live Hovered / Selected Signal Vector Readout & Line Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 border-t border-white/10 text-[11px] text-slate-300 font-mono tabular-nums">
                {inspectedBot ? (
                  <div className="truncate">
                    <span className="font-semibold text-white">{inspectedBot.device_id}</span>
                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                    <span>
                      {inspectedBot.online
                        ? `${inspectedBot.payload.rssi_dbm} dBm / SNR ${inspectedBot.payload.snr_db} dB`
                        : 'No gateway link'}
                    </span>
                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                    <span className="text-slate-400">
                      {inspectedBot.link_mode === 'mesh' && inspectedBot.next_hop
                        ? `via ${inspectedBot.next_hop.replace('rover-', 'R')}`
                        : inspectedBot.online
                        ? 'Direct GW'
                        : 'Fallback'}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-400">Hover or click any signal line</span>
                )}

                <div className="flex items-center gap-2.5 text-[10px] font-sans text-slate-400 shrink-0">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-3 h-0.5 bg-emerald-400" />
                    Direct
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#0e7490] border border-cyan-300" />
                    Scout
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-3 h-0.5 bg-cyan-400" />
                    Mesh
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-3 h-0.5 border-t border-dashed border-rose-400" />
                    Offline
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Radio Propagation & Security Drill Controls (Hairline separated, no nested boxes) */}
          <div className="pt-3 border-t border-[#174D36]/10 space-y-3">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <label className="space-y-1 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span>LoRa Range</span>
                  <span className="text-[#17211D] font-semibold">{rangeM} m</span>
                </span>
                <input
                  type="range"
                  min={250}
                  max={2200}
                  step={50}
                  value={rangeM}
                  onChange={(e) => setRangeM(Number(e.target.value))}
                  className="w-full accent-[#174D36] cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span>Base Latency</span>
                  <span className="text-[#17211D] font-semibold">{latencyMs} ms</span>
                </span>
                <input
                  type="range"
                  min={15}
                  max={220}
                  step={5}
                  value={latencyMs}
                  onChange={(e) => setLatencyMs(Number(e.target.value))}
                  className="w-full accent-[#174D36] cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span>Packet Loss</span>
                  <span className="text-[#17211D] font-semibold">{packetLossPct}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={1}
                  value={packetLossPct}
                  onChange={(e) => setPacketLossPct(Number(e.target.value))}
                  className="w-full accent-[#174D36] cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span>RF Interference</span>
                  <span className="text-[#17211D] font-semibold">{interferenceDb} dB</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={1}
                  value={interferenceDb}
                  onChange={(e) => setInterferenceDb(Number(e.target.value))}
                  className="w-full accent-[#174D36] cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#174D36]/10">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMeshEnabled((v) => !v)}
                  className={`px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    meshEnabled
                      ? 'bg-[#174D36] text-white'
                      : 'bg-[#F5F2E8] text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {meshEnabled ? 'Mesh Relay On' : 'Mesh Relay Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setGatewayFailed((v) => !v)}
                  className={`px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    gatewayFailed
                      ? 'bg-rose-700 text-white'
                      : 'bg-[#F5F2E8] text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {gatewayFailed ? 'Gateway Down' : 'Simulate Outage'}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    sim.sendSupervisoryTeleop('HEARTBEAT_PING');
                    refreshNow();
                  }}
                  className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] cursor-pointer whitespace-nowrap"
                >
                  Ping Rover-01
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sim.triggerReplayAttack();
                    refreshNow();
                  }}
                  className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] cursor-pointer whitespace-nowrap"
                >
                  Replay Drill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sim.triggerAuthFailure();
                    refreshNow();
                  }}
                  className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] cursor-pointer whitespace-nowrap"
                >
                  Spoof Drill
                </button>
              </div>
            </div>

            {/* Autonomous Fleet & LiDAR Sensor Configuration */}
            <div className="pt-3 border-t border-[#174D36]/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
                  <Radar className="w-3.5 h-3.5 text-[#174D36]" />
                  <span>LiDAR Perception &amp; Fleet Autonomy</span>
                </div>
                <span className="font-mono text-[11px] text-[#526457] tabular-nums">
                  {snap.lidar.enabled
                    ? `${snap.lidar.rangeM}m · ${snap.lidar.fovDeg}° · ${snap.lidar.scanHz}Hz`
                    : 'Optical Fallback'}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1 bg-[#F5F2E8] p-1 rounded-md text-[11px]">
                {(
                  [
                    { id: 'off', label: 'Off' },
                    { id: 'standard_180', label: '180° · 12m' },
                    { id: 'hd_360', label: '360° HD' },
                    { id: 'long_range', label: 'Long 38m' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLidarProfileChange(preset.id)}
                    className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      snap.lidar.profile === preset.id &&
                      ((preset.id === 'off' && !snap.lidar.enabled) ||
                        (preset.id !== 'off' && snap.lidar.enabled))
                        ? 'bg-[#174D36] text-white'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <label className="space-y-1 text-[#526457]">
                  <span className="flex justify-between font-mono tabular-nums">
                    <span>LiDAR Range</span>
                    <span className="text-[#17211D] font-semibold">
                      {snap.lidar.enabled ? `${snap.lidar.rangeM} m` : 'Off'}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={40}
                    step={2}
                    value={snap.lidar.enabled ? snap.lidar.rangeM : 4}
                    onChange={(e) => handleLidarRangeChange(Number(e.target.value))}
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="space-y-1 text-[#526457]">
                  <span className="flex justify-between font-mono tabular-nums">
                    <span>Scan Rate</span>
                    <span className="text-[#17211D] font-semibold">{snap.lidar.scanHz} Hz</span>
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    step={1}
                    value={snap.lidar.scanHz}
                    onChange={(e) => handleLidarHzChange(Number(e.target.value))}
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1">
                  <span className="text-[#526457] mr-1">FOV:</span>
                  {([180, 270, 360] as const).map((fov) => (
                    <button
                      key={fov}
                      type="button"
                      onClick={() => handleLidarFovChange(fov)}
                      className={`px-2 py-0.5 rounded font-mono cursor-pointer ${
                        snap.lidar.enabled && snap.lidar.fovDeg === fov
                          ? 'bg-[#174D36] text-white'
                          : 'bg-[#F5F2E8] text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {fov}°
                    </button>
                  ))}
                </div>
                <span className="text-[#526457] font-mono tabular-nums">
                  Scanners: {snap.lidar.active_scanners}/{snap.total_devices}
                </span>
              </div>

              <div className="pt-2 border-t border-[#174D36]/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    const next = !snap.adaptive_pathing.enabled;
                    sim.setAdaptivePathingEnabled(next);
                    refreshNow();
                    onLogEvent?.(
                      next
                        ? `[Adaptive Pathing] Enabled zone-prioritized D3 weed cluster routing (-${sim.getSnapshot().adaptive_pathing.estimatedDistanceSavedPct}% route distance).`
                        : '[Adaptive Pathing] Switched off D3 weed-density tour optimization.'
                    );
                  }}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    snap.adaptive_pathing.enabled
                      ? 'bg-amber-100 border border-amber-400 text-amber-950'
                      : 'bg-[#F5F2E8] border border-slate-200 text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  Adaptive Zone+Weed Pathing: {snap.adaptive_pathing.enabled ? 'ON' : 'OFF'}
                </button>
                <span className="font-mono tabular-nums text-[#526457]">
                  {snap.adaptive_pathing.highWeedTargetsCount} hot clusters · -{snap.adaptive_pathing.estimatedDistanceSavedPct}% dist
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Sector Summary + 12-Robot Mission Roster & Selected Rover Deck */}
        <div className="lg:col-span-7 bg-white border border-[#174D36]/12 rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {/* Sub-Zone Cluster Filter Bar */}
            <div className="flex items-center gap-1 bg-[#174D36]/10 p-1 rounded-lg max-w-full overflow-x-auto text-xs">
              <button
                type="button"
                onClick={() => setSubZoneFilter('all')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  subZoneFilter === 'all'
                    ? 'bg-[#174D36] text-white'
                    : 'text-[#174D36] hover:bg-[#174D36]/20'
                }`}
              >
                All Farm Zones
              </button>
              {FARM_SUB_ZONES.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => {
                    setSubZoneFilter(zone.id);
                    setSectorFilter('all');
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    subZoneFilter === zone.id
                      ? 'bg-[#174D36] text-white'
                      : 'text-[#526457] hover:text-[#17211D]'
                  }`}
                  title={zone.description}
                >
                  {zone.label}
                </button>
              ))}
            </div>

            {/* Role & Link Filter + Search */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1 bg-[#F5F2E8] p-1 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setRoleFilter('all')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      roleFilter === 'all'
                        ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    All ({snap.total_devices})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFilter('weeding')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      roleFilter === 'weeding'
                        ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    Weeding ({snap.weeding_devices})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFilter('surveillance')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                      roleFilter === 'surveillance'
                        ? 'bg-cyan-700 text-white shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Surveillance ({snap.surveillance_devices})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFilter('pest_control')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                      roleFilter === 'pest_control'
                        ? 'bg-lime-700 text-white shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    <span>Pest Guards ({snap.pest_control_devices})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFilter('water_feeder')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                      roleFilter === 'water_feeder'
                        ? 'bg-teal-700 text-white shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    <span>Water Bots ({snap.water_feeder_devices})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleFilter('transport')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                      roleFilter === 'transport'
                        ? 'bg-amber-700 text-white shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    <span>Transport ({snap.transport_devices})</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-[#F5F2E8] p-1 rounded-lg max-w-full">
                  <button
                    type="button"
                    onClick={() => setSectorFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      sectorFilter === 'all'
                        ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    All Sectors
                  </button>
                  {sectorSummaries.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSectorFilter(sec.id)}
                      className={`px-2 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors font-mono tabular-nums ${
                        sectorFilter === sec.id
                          ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                          : 'text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {sec.shortLabel} ({sec.online}/{sec.total})
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#718071] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter unit, role, state..."
                    aria-label="Filter rovers and surveillance bots"
                    className="pl-8 pr-3 py-1.5 w-44 rounded-md border border-[#174D36]/15 bg-[#FBF9F4] text-xs text-[#17211D] placeholder:text-[#718071] focus:outline-none focus:border-[#174D36]"
                  />
                </div>
                <select
                  aria-label="Filter by link mode"
                  value={linkFilter}
                  onChange={(e) => setLinkFilter(e.target.value as LinkFilter)}
                  className="px-2.5 py-1.5 rounded-md border border-[#174D36]/15 bg-[#FBF9F4] text-xs text-[#17211D] focus:outline-none focus:border-[#174D36]"
                >
                  <option value="all">All Links</option>
                  <option value="direct">Direct GW</option>
                  <option value="mesh">Mesh Relay</option>
                  <option value="offline">Offline / Fallback</option>
                </select>
              </div>
            </div>

            {/* Mixed Fleet Telemetry Table */}
            {filteredNodes.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-y border-[#174D36]/10">
                <p className="text-sm text-[#526457]">
                  No bots match the active role, sector, or link filter.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#174D36] text-white cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="max-h-72 overflow-auto border-y border-[#174D36]/10">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#174D36]/10 text-[#526457] font-medium sticky top-0 bg-white">
                      <th className="py-2 pr-3">Unit</th>
                      <th className="py-2 px-2">Role</th>
                      <th className="py-2 px-2">Sector</th>
                      <th className="py-2 px-2">State</th>
                      <th className="py-2 px-2">Payload / LiDAR</th>
                      <th className="py-2 px-2 text-right">Work</th>
                      <th className="py-2 px-2 text-right">Battery</th>
                      <th className="py-2 px-2 text-right">RSSI / SNR</th>
                      <th className="py-2 pl-2 text-right">Command</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#174D36]/8">
                    {filteredNodes.map((node) => {
                      const selected = node.device_id === selectedBot?.device_id;
                      const sig = computeSignalHealthLabel(
                        node.online,
                        node.payload.rssi_dbm,
                        node.payload.snr_db
                      );
                      return (
                        <tr
                          key={node.device_id}
                          onClick={() => setSelectedBotId(node.device_id)}
                          className={`h-10 cursor-pointer transition-colors ${
                            (node as any).alert_red
                              ? 'bg-rose-50/95 text-rose-950 font-semibold'
                              : selected
                              ? 'bg-[#EFECE2]'
                              : 'hover:bg-[#F9F7F0]'
                          }`}
                        >
                          <td className="py-1.5 pr-3 font-mono font-semibold text-[#17211D] whitespace-nowrap">
                            {node.device_id}
                            {(node as any).alert_red && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-700 text-white font-mono text-[9px] font-bold">
                                {(node as any).boundary_exceeded ? 'BOUNDARY' : 'SENSOR ERR'}
                              </span>
                            )}
                            {node.is_supervisory && (
                              <span className="ml-1.5 font-sans font-normal text-[#526457]">
                                · Sup
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 whitespace-nowrap">
                            {node.role === 'surveillance' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-medium">
                                <Eye className="w-2.5 h-2.5" />
                                Scout
                              </span>
                            ) : node.role === 'pest_control' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-lime-50 border border-lime-300 text-lime-800 text-[10px] font-medium">
                                Guard
                              </span>
                            ) : node.role === 'water_feeder' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-50 border border-teal-300 text-teal-800 text-[10px] font-medium">
                                Water Boat
                              </span>
                            ) : node.role === 'transport' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-medium">
                                Transport
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F5F2E8] border border-[#174D36]/15 text-[#174D36] text-[10px] font-medium">
                                Weed
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-[#526457] capitalize whitespace-nowrap">
                            {node.role === 'water_feeder' ? node.payload.target_field_label : node.field_id}
                          </td>
                          <td className="py-1.5 px-2 whitespace-nowrap">
                            <span
                              className={`font-mono font-medium ${
                                node.payload.state === 'LOCAL_FALLBACK'
                                  ? 'text-rose-700'
                                  : node.payload.state === 'CHARGING'
                                  ? 'text-emerald-700 font-semibold'
                                  : node.payload.state === 'RETURNING'
                                  ? 'text-sky-700'
                                  : node.payload.state === 'SURVEILLANCE'
                                  ? 'text-cyan-700'
                                  : node.payload.state === 'HOLD'
                                  ? 'text-slate-600'
                                  : node.payload.state === 'MANUAL'
                                  ? 'text-amber-700'
                                  : 'text-[#174D36]'
                              }`}
                            >
                              {node.payload.state}
                            </span>
                            {node.payload.auto_recharge_triggered && (
                              <span className="ml-1.5 text-[10px] font-mono font-semibold text-amber-800">
                                · Auto &lt;{snap.auto_recharge.threshold_pct}%
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-[#526457] capitalize whitespace-nowrap">
                            {node.role === 'surveillance'
                              ? 'Optics'
                              : node.role === 'pest_control'
                              ? 'Scoop + Sonar'
                              : node.role === 'water_feeder'
                              ? `Spinner (${(node.payload.cargo_feed_kg ?? 0).toFixed(1)}kg)`
                              : node.role === 'transport'
                              ? `Hopper (${Math.round(node.payload.cargo_feed_kg ?? 0)}kg)`
                              : node.tool}
                            {node.lidar_enabled ? ' · LiDAR' : ''}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#17211D] whitespace-nowrap">
                            {node.role === 'surveillance'
                              ? `${node.anomalies_detected}f`
                              : node.role === 'pest_control'
                              ? `${node.weeds_cleared}p`
                              : node.role === 'water_feeder'
                              ? `${node.anomalies_detected} fed`
                              : node.role === 'transport'
                              ? `${node.payload.feed_cycles_completed ?? 0} trips`
                              : `${node.weeds_cleared}w`}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={
                                node.payload.battery_pct < snap.auto_recharge.threshold_pct
                                  ? 'text-rose-700 font-semibold'
                                  : node.payload.battery_pct < 35
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-[#17211D]'
                              }
                            >
                              {node.payload.battery_pct}%
                            </span>
                            <span className="ml-1 text-[10px] text-[#526457]">
                              ({node.payload.battery_soh_pct.toFixed(0)}% SoH)
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {node.online ? (
                              <span className={sig.textClass}>
                                {node.payload.rssi_dbm} dBm · {node.payload.snr_db} dB
                                {node.link_mode === 'mesh' && node.next_hop
                                  ? ` · via ${node.next_hop
                                      .replace('rover-', 'R')
                                      .replace('scout-', 'S')
                                      .replace('pest-', 'P')
                                      .replace('aqua-', 'AQ')
                                      .replace('cargo-', 'CG')}`
                                  : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-700">
                                <WifiOff className="w-3 h-3" />
                                Offline
                              </span>
                            )}
                          </td>
                          <td
                            className="py-1.5 pl-2 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleDispatchCommand(
                                    node.device_id,
                                    node.role === 'surveillance' ? 'patrol' : 'auto'
                                  )
                                }
                                disabled={estopActive}
                                className="px-2 py-1 rounded text-[11px] font-medium bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer"
                              >
                                Run
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDispatchCommand(node.device_id, 'hold')}
                                className="px-2 py-1 rounded text-[11px] font-medium bg-[#174D36]/8 hover:bg-[#174D36]/20 text-[#17211D] cursor-pointer"
                              >
                                Hold
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDispatchCommand(node.device_id, 'charge')}
                                disabled={estopActive}
                                title="Send bot to Charging Station"
                                className="px-2 py-1 rounded text-[11px] font-medium bg-emerald-50 border border-emerald-200 hover:bg-emerald-600 hover:text-white text-emerald-800 disabled:opacity-40 cursor-pointer"
                              >
                                Charge
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Selected Unit Command & Diagnostics Inspector (Flat hairline footer section) */}
          {selectedBot && (
            <div className="pt-3 border-t border-[#174D36]/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#526457] tabular-nums">
                  <span className="font-mono font-semibold text-sm text-[#17211D]">
                    {selectedBot.device_id}
                  </span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span className="capitalize">{selectedBot.role}</span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span className="capitalize">{selectedBot.field_id} sector</span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span className="font-mono">
                    Farm ({selectedBot.payload.farm_coords_m.x}m, {selectedBot.payload.farm_coords_m.y}m)
                  </span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span className="font-mono">Seq #{selectedBot.sequence}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleBotLidar(selectedBot.device_id, selectedBot.lidar_enabled)
                    }
                    className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      selectedBot.lidar_enabled
                        ? 'bg-cyan-700 text-white'
                        : 'bg-[#F5F2E8] text-[#526457] hover:text-[#17211D]'
                    }`}
                    title="Toggle onboard LiDAR scanner for this unit"
                  >
                    <Radar className="w-3 h-3" />
                    <span>LiDAR: {selectedBot.lidar_enabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {selectedBot.role === 'weeding' && (
                    <div className="flex items-center gap-1 bg-[#F5F2E8] p-0.5 rounded-md text-xs">
                      {(
                        [
                          { id: 'flame', label: 'Flame', Icon: Flame },
                          { id: 'grinder', label: 'Grinder', Icon: Wrench },
                          { id: 'laser', label: 'Laser', Icon: Zap },
                        ] as const
                      ).map(({ id, label, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleChangeTool(selectedBot.device_id, id)}
                          className={`px-2.5 py-1 rounded font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            selectedBot.tool === id
                              ? 'bg-[#174D36] text-white'
                              : 'text-[#526457] hover:text-[#17211D]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[#526457]">
                  <span className="inline-flex items-center gap-1">
                    <Battery className="w-3.5 h-3.5 text-[#39834B]" />
                    {selectedBot.payload.battery_pct}%
                  </span>
                  <span>
                    {selectedBot.role === 'surveillance'
                      ? `Flags: ${selectedBot.anomalies_detected}`
                      : selectedBot.role === 'pest_control'
                      ? `Mice Caught: ${selectedBot.weeds_cleared}`
                      : selectedBot.role === 'water_feeder'
                      ? `Fish Fed: ${selectedBot.anomalies_detected} · Feed: ${selectedBot.payload.cargo_feed_kg} kg`
                      : selectedBot.role === 'transport'
                      ? `Haul: ${selectedBot.payload.cargo_feed_kg}/${selectedBot.payload.max_cargo_feed_kg} kg · Trips: ${selectedBot.payload.feed_cycles_completed}`
                      : `Weeds: ${selectedBot.weeds_cleared}`}
                  </span>
                  <span>Watchdog: {selectedBot.payload.watchdog_ok ? 'OK' : 'FAULT'}</span>
                  <span>E-Stop: {selectedBot.payload.estop_ok && !estopActive ? 'CLEAR' : 'LATCHED'}</span>
                  <span>Hops: {selectedBot.hop_count}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDispatchCommand(selectedBot.device_id, 'patrol')}
                    disabled={estopActive}
                    className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] disabled:opacity-45 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Compass className="w-3 h-3" />
                    <span>
                      {selectedBot.role === 'surveillance'
                        ? 'Surveillance Sweep'
                        : selectedBot.role === 'pest_control'
                        ? 'Intercept Mice'
                        : selectedBot.role === 'water_feeder'
                        ? 'Feed Fish Pond'
                        : selectedBot.role === 'transport'
                        ? 'Haul Fish Feed'
                        : 'Patrol Rows'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDispatchCommand(selectedBot.device_id, 'return')}
                    disabled={estopActive}
                    className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] disabled:opacity-45 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Home className="w-3 h-3" />
                    <span>Recall to Hub</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateLowBatteryDrain(selectedBot.device_id)}
                    disabled={estopActive}
                    title={`Drop ${selectedBot.device_id} below ${snap.auto_recharge.threshold_pct}% to test auto-recharge trigger`}
                    className="px-2.5 py-1.5 rounded text-xs font-medium bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-950 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    Test &lt;{snap.auto_recharge.threshold_pct}% Drain
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDispatchCommand(selectedBot.device_id, 'charge')}
                    disabled={estopActive}
                    className={`px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-45 ${
                      selectedBot.command_mode === 'charge'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 border border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    }`}
                  >
                    <BatteryCharging className="w-3.5 h-3.5" />
                    <span>
                      {selectedBot.payload.auto_recharge_triggered
                        ? 'Auto-Charging'
                        : 'Charge Station'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Row 2b: Interactive 360-Degree LiDAR Proximity Radar & Collision Warning Scope */}
      <RadarProximityWidget
        snapshot={snap}
        selectedBotId={selectedBotId}
        onSelectBot={setSelectedBotId}
        estopActive={estopActive}
      />

      {/* Autonomous Weeding Cycle Scheduler (Simulated Backend Persistence) */}
      <MissionSchedulerPanel
        schedules={snap.schedules}
        schedulerMeta={snap.scheduler_meta}
        estopActive={estopActive}
        defaultSector={sectorFilter}
        onCreateSchedule={handleCreateSchedule}
        onUpdateStartTime={handleUpdateScheduleTime}
        onToggleSchedule={handleToggleSchedule}
        onTriggerNow={handleTriggerScheduleNow}
        onDeleteSchedule={handleDeleteSchedule}
      />

      {/* Row 2c: Real-Time Soil Moisture & Compaction Spatial Heatmap & Telemetry Diagnostics */}
      <SoilDiagnosticsDashboardPanel
        soilHeatmap={snap.soil_heatmap}
        selectedSectorId={sectorFilter}
        onSelectSector={setSectorFilter}
        onSubsoilAerate={(target) => {
          const treated = sim.subsoilAerateSector(target);
          refreshNow();
          onLogEvent?.(
            `[Soil Diagnostics] Subsoil aeration completed for ${
              target === 'all' ? 'all sectors' : target
            } (${treated} spatial cells relieved).`
          );
        }}
        estopActive={estopActive}
      />

      {/* Row 2c-2: Live D3 Telemetry Heatmaps (Slip Rates, Battery Discharge & Kinematic Error Vectors) + CSV Export */}
      <FieldTelemetryHeatmapsPanel
        snapshot={snap}
        onExportTelemetry={(rowCount, filename) =>
          onLogEvent?.(
            `[Control Center] Exported ${rowCount} CSV telemetry rows across all active fields (${filename}).`
          )
        }
      />

      {/* Row 2d: Neighboring Manual Farms & Perimeter Crop Security */}
      <section className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/10 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#174D36] shrink-0" />
              <h2 className="text-base font-semibold text-[#17211D]">
                Neighboring Manual Farms &amp; Crop Protection
              </h2>
            </div>
            <p className="text-xs text-[#526457] tabular-nums mt-0.5">
              {NEIGHBOR_FARMS.length} adjacent manual homesteads · {snap.neighbor_security.active_trespassers} trespassing · {snap.neighbor_security.total_snatched_crops} crops snatched · {snap.neighbor_security.total_damaged_crops} beds damaged · {snap.neighbor_security.total_deterred} deterred
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={estopActive}
              onClick={() => {
                const targetFarmer =
                  snap.neighbor_security.farmers.find((f) => f.insideOurEstate) ??
                  snap.neighbor_security.farmers[0];
                const tx = targetFarmer ? targetFarmer.xM : NEIGHBOR_FARMS[0].centerX * 0.72;
                const tz = targetFarmer ? targetFarmer.zM : NEIGHBOR_FARMS[0].centerZ * 0.72;
                const botId = sim.dispatchPatrolToCoordinate(
                  tx,
                  tz,
                  targetFarmer ? `Intercept ${targetFarmer.name}` : 'Border perimeter sweep'
                );
                refreshNow();
                onLogEvent?.(
                  botId
                    ? `[Border Patrol] Dispatched ${botId} to perimeter sector (${tx.toFixed(1)}m, ${tz.toFixed(1)}m).`
                    : '[Border Patrol] No online scout/guard unit available to dispatch.'
                );
              }}
              className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1f6246] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
              <span>Dispatch Scout Patrol</span>
            </button>
            {onOpenSimulationLab && (
              <button
                type="button"
                onClick={onOpenSimulationLab}
                className="px-3 py-1.5 rounded-md bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Open 3D Lab</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {NEIGHBOR_FARMS.map((farm) => {
              const liveFarmers = snap.neighbor_security.farmers.filter((f) => f.farmId === farm.id);
              const trespasser = liveFarmers.find((f) => f.insideOurEstate);
              return (
                <div
                  key={farm.id}
                  className={`rounded-lg border p-3 space-y-2 ${
                    trespasser
                      ? 'border-rose-300 bg-rose-50/60'
                      : 'border-[#174D36]/12 bg-[#FBF9F4]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#17211D] truncate">{farm.farmName}</div>
                      <div className="text-[11px] text-[#526457]">
                        {farm.cropFocus} · {farm.farmingStyle}
                      </div>
                    </div>
                    <span
                      className={`text-[10.5px] font-mono font-semibold whitespace-nowrap ${
                        trespasser ? 'text-rose-700' : 'text-[#174D36]'
                      }`}
                    >
                      {trespasser ? 'TRESPASSING' : 'OWN PLOT'}
                    </span>
                  </div>

                  <div className="border-t border-[#174D36]/10 pt-2 space-y-1 text-[11px] font-mono tabular-nums">
                    {liveFarmers.length > 0 ? (
                      liveFarmers.map((f) => (
                        <div key={f.id} className="flex items-center justify-between gap-2">
                          <span className="text-[#17211D] truncate">{f.name}</span>
                          <span
                            className={
                              f.state === 'snatching_crop' || f.state === 'damaging_crop'
                                ? 'text-rose-700 font-semibold'
                                : f.state === 'approaching_border'
                                ? 'text-amber-700'
                                : f.state === 'fleeing'
                                ? 'text-emerald-700'
                                : 'text-[#526457]'
                            }
                          >
                            {f.state === 'working_own_farm'
                              ? 'Hoeing own plot'
                              : f.state === 'approaching_border'
                              ? `Crossing -> ${f.targetFieldId ?? 'border'}`
                              : f.state === 'snatching_crop'
                              ? `Snatching (${f.totalSnatched})`
                              : f.state === 'damaging_crop'
                              ? `Damaging (${f.totalDamaged})`
                              : f.state === 'fleeing'
                              ? 'Chased off'
                              : 'Returning'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[#526457]">
                        <span>{farm.farmerNames.join(' · ')}</span>
                        <span>3D Lab sync ready</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 bg-[#F7F8F2] border border-[#174D36]/10 rounded-lg p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#174D36]/10 pb-2">
              <span className="text-xs font-semibold text-[#17211D]">
                Perimeter Intrusion &amp; Damage Feed
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#526457]">
                {snap.neighbor_security.recent_incidents.length} logged
              </span>
            </div>
            <div className="h-44 overflow-y-auto font-mono text-[11px] space-y-1.5">
              {snap.neighbor_security.recent_incidents.length === 0 ? (
                <div className="text-[#526457] leading-relaxed">
                  No neighbor border intrusions recorded yet. Open 3D Simulation Lab to observe live manual farms and crop-snatch patrols, or trigger a raid from the Neighbors drawer.
                </div>
              ) : (
                snap.neighbor_security.recent_incidents.map((ev) => {
                  const tone =
                    ev.kind === 'snatch' || ev.kind === 'damage'
                      ? 'text-rose-700'
                      : ev.kind === 'deterred'
                      ? 'text-[#174D36]'
                      : 'text-amber-700';
                  return (
                    <div key={ev.id} className="leading-snug text-[#17211D]">
                      <span className="text-[#718071] tabular-nums">[{ev.timestamp}]</span>{' '}
                      <span className={`font-semibold uppercase ${tone}`}>{ev.kind}</span>{' '}
                      <span>
                        {ev.farmerName} ({ev.farmName.split(' ')[0]}) in {ev.fieldId.toUpperCase()}
                        {ev.botId ? ` — deterred by ${ev.botId}` : ''}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Row 2e: Web Audio API Synthesizer & Multi-Channel Effects Mixer */}
      <AudioEffectsMixerPanel onLogEvent={onLogEvent} />

      {/* Row 3: 12-Sector Environmental Sensor Health & Security Audit Stream */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Sector Soil & Climate Sensor Matrix */}
        <div className="lg:col-span-6 bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#17211D]">
                Field Environmental Sensor Network
              </h2>
              <p className="text-xs text-[#526457] tabular-nums">
                50 moisture, compaction &amp; temp nodes · Avg moisture {snap.sensors.avg_moisture_pct}% · Compaction {snap.sensors.avg_compaction_pct}% · {snap.sensors.avg_soil_temp_c}°C
              </p>
            </div>
          </div>

          <div className="max-h-56 overflow-auto border-t border-[#174D36]/10">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#174D36]/10 text-[#526457] font-medium">
                  <th className="py-2 pr-3">Sector</th>
                  <th className="py-2 px-2">Crop</th>
                  <th className="py-2 px-2 text-right">Nodes</th>
                  <th className="py-2 px-2 text-right">Moisture</th>
                  <th className="py-2 px-2 text-right">Compaction</th>
                  <th className="py-2 px-2 text-right">Traction</th>
                  <th className="py-2 pl-2 text-right">Temp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174D36]/8">
                {sensorBySector.map((sec) => (
                  <tr key={sec.id} className="h-9">
                    <td className="py-1.5 pr-3 font-medium text-[#17211D]">{sec.label}</td>
                    <td className="py-1.5 px-2 text-[#526457] capitalize">{sec.crop}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#17211D]">
                      {sec.online}/{sec.total}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums text-cyan-800">
                      {sec.moisture}%
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums text-purple-800">
                      {sec.compaction}%
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#174D36]">
                      {sec.traction}%
                    </td>
                    <td className="py-1.5 pl-2 text-right font-mono tabular-nums text-[#17211D]">
                      {sec.temp}°C
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cryptographic Radio & Command Audit Log */}
        <div className="lg:col-span-6 bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LockKeyhole className="w-4 h-4 text-[#174D36]" />
              <div>
                <h2 className="text-base font-semibold text-[#17211D]">
                  Security & Radio Telemetry Audit
                </h2>
                <p className="text-xs text-[#526457] tabular-nums">
                  {snap.replay_rejections} replay drops · {snap.auth_failures} auth failures · {snap.blocked_commands} blocked commands
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sim.triggerBlockedMotionCommand();
                refreshNow();
              }}
              className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
              <span>Test Gate Guard</span>
            </button>
          </div>

          <div className="bg-[#F7F8F2] border border-[#174D36]/10 rounded p-3 h-56 overflow-y-auto font-mono text-xs space-y-1.5">
            {snap.audit_log.length === 0 ? (
              <div className="text-[#526457]">No security or teleop events recorded yet.</div>
            ) : (
              snap.audit_log.map((ev) => {
                const badgeClass =
                  ev.kind === 'AUTH_FAILED' || ev.kind === 'REPLAY_REJECTED'
                    ? 'text-rose-700'
                    : ev.kind === 'CMD_BLOCKED' || ev.kind === 'MESH_REROUTE'
                    ? 'text-amber-700'
                    : 'text-[#174D36]';
                return (
                  <div key={ev.id} className="leading-relaxed text-[#17211D]">
                    <span className="text-[#718071] tabular-nums">[{ev.time}]</span>{' '}
                    <span className={`font-semibold ${badgeClass}`}>{ev.kind}</span>{' '}
                    <span>{ev.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
