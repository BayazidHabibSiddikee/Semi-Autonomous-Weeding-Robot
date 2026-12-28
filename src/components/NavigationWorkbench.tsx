import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  AlertOctagon,
  Compass,
  Radio,
  Plus,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  BookmarkCheck,
  Unplug,
  Wrench,
  Server,
  RefreshCw,
  Radar,
  Gauge,
  Activity,
  Flag,
  Battery,
  BatteryCharging,
  BatteryWarning,
  ChevronDown,
  ArrowUpRight,
  Zap,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { CropRowAlignmentGauge, VisionAlignmentData } from './CropRowAlignmentGauge';
import {
  D3FieldGridMap,
  DEFAULT_WORKBENCH_LIDAR_CONFIG,
  FleetWeedingBotOverlay,
  LidarScanMode,
  WorkbenchLidarConfig,
  computeLidarScanMetrics,
} from './D3FieldGridMap';
import {
  FieldMissionQueueItem,
  FieldMissionQueuePanel,
  FieldNotesMap,
} from './FieldMissionQueuePanel';
import { FieldWeatherWidget } from './FieldWeatherWidget';
import {
  DEFAULT_MISSION_BRIEFING,
  MISSION_BRIEFING_STORAGE_KEY,
  MissionBriefingModal,
  MissionBriefingObjectives,
  MissionBriefingOutcome,
  formatBriefingDuration,
} from './MissionBriefingModal';
import { MissionProgressTimeline } from './MissionProgressTimeline';
import { RoverEngineeringShop } from './RoverEngineeringShop';
import { RowEndDetectionPanel } from './RowEndDetectionPanel';
import { SensorHealthCard } from './SensorHealthCard';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebaseApp';
import {
  deleteFieldNoteCloud,
  loadMissionQueueOrderCloud,
  saveFieldNoteCloud,
  saveMissionQueueOrderCloud,
  subscribeFieldNotes,
} from '../services/fieldNotesStore';
import { CROP_FIELDS } from '../game/fieldTypesCatalog';
import { CropFieldId, TreatmentToolType } from '../game/types';
import {
  DEFAULT_ROW_END_CONFIG,
  RowEndDetectionConfig,
  RowEndDetectionService,
  RowEndDetectionSnapshot,
  RowEndVisionInput,
  formatTurnLabel,
} from '../services/rowEndDetectionService';
import {
  CompletedTurnRecord,
  INITIAL_LIVE_TURN_TELEMETRY,
  LiveTurnTelemetry,
  TurnAccuracyDashboard,
  TurnTrajectorySample,
} from './TurnAccuracyDashboard';
import {
  MISSION_CONTROL_ENDPOINTS,
  MissionCommandResult,
  MissionControlStatus,
  MissionLifecycleState,
  deriveMissionLifecycleState,
  missionControlService,
} from '../services/MissionControlService';
import {
  FieldWaypoint,
  MapClickMode,
  NavRouteMode,
  WaypointEditorPanel,
} from './WaypointEditorPanel';
import {
  MaixSenseThermalCornerPanel,
  MaixSenseThermalState,
} from './MaixSenseThermalCornerPanel';
import { MobileAppPreview } from './MobileAppPreview';
import { ObstacleMapEditor } from './ObstacleMapEditor';
import { WeatherOverlayPanel } from './WeatherOverlayPanel';
import {
  DEFAULT_MULTI_WEEDING_VIZ_CONFIG,
  MultiRobotSpawnConfig,
  MultiWeedingVisualizationConfig,
} from './MultiRobotSpawnConfig';
import {
  BatteryDegradationModelId,
  BatteryPhysicsConfig,
  ClusterMissionTask,
  CollaborativeLinkRecord,
  CollaborativePathMode,
  CoverageHeatmapSnapshot,
  DischargeRateProfileId,
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
  FleetEfficiencyMetricSnapshot,
  HeatmapOverlayMode,
  RobotClusterId,
  ScenarioRobotPoseRecord,
  SpawnLocationPreset,
  SwarmFormationConfig,
  TaskWaypointAction,
} from '../game/fleetNetworkSimulator';
import { MissionTaskListPanel } from './MissionTaskListPanel';
import { BiodiversityManagerPanel } from './BiodiversityManagerPanel';
import { LogisticsManagerPanel } from './LogisticsManagerPanel';
import { LogisticsOptimizationStrategy } from '../game/logisticsManager';
import { FishPondSpec } from '../game/worldLayout';
import { soundEngine } from '../game/soundEngine';
import { FleetEfficiencyMetricPanel } from './FleetEfficiencyMetricPanel';
import { FleetTelemetryView } from './FleetTelemetryView';
import { SoilDiagnosticsDashboardPanel } from './SoilDiagnosticsDashboardPanel';
import { D3MissionSuccessRateChart, MissionSuccessTimeSeriesPoint } from './D3MissionSuccessRateChart';
import { D3MissionCompletionETAChart } from './D3MissionCompletionETAChart';
import { FleetReplayPanel, FleetReplayFrame, FleetReplayRobotPose } from './FleetReplayPanel';
import {
  BUILT_IN_SCENARIO_PRESETS,
  SCENARIO_PRESETS_STORAGE_KEY,
  ScenarioPreset,
  ScenarioPresetsPanel,
} from './ScenarioPresetsPanel';
import {
  WeatherOverlayConfig,
  WEATHER_SYNC_EVENT,
  computeWeatherPathfindingImpact,
  normalizeWeatherConfig,
  saveWeatherOverlayConfig,
} from '../game/weatherPhysics';

interface Props {
  estopActive: boolean;
  sharedFleetSimulator?: FleetDigitalTwinSimulator;
  onLogEvent: (msg: string) => void;
  onOpenControlCenter?: () => void;
  onOpenFullStudio?: () => void;
}

interface Obstacle {
  id: number;
  x: number;
  y: number;
  r: number;
}

interface HookTarget {
  id: number;
  x: number;
  y: number;
  row: number;
  serviced: boolean;
}

type MissionPhase =
  | 'FOLLOW_CROP_ROW'
  | 'ROW_END_STOP'
  | 'NAV2_HEADLAND_TURN'
  | 'TREATMENT_HOOK_HOLD'
  | 'AUTO_DOCK_RETURN'
  | 'CHARGING_DOCKED'
  | 'OBSTACLE_HOLD'
  | 'FAULT'
  | 'ESTOP_HALTED'
  | 'PAUSED'
  | 'MISSION_COMPLETE';

interface TelemetrySample {
  t: string;
  latErrorCm: number;
  ekfDriftCm: number;
  rawOdomDriftCm: number;
}

interface SavedCheckpoint {
  rowIdx: number;
  dir: number;
  x: number;
  y: number;
  yaw: number;
  rowProgress: number[];
  coveragePct: number;
  savedAt: string;
}

const FIELD_LEN_M = 8.0;
const ROW_START_X = 1.2;
const ROW_END_X = ROW_START_X + FIELD_LEN_M;
const NUM_ROWS = 4;

const FIELD_CHARGING_STATION_NODE = {
  id: 'CHG-01',
  label: 'Battery Charging Node',
  x: 0.72,
  y: 0.54,
  padHalfW: 0.25,
  padHalfH: 0.21,
} as const;

const DRIFT_CHART_MARGIN = { top: 4, right: 12, left: -16, bottom: 0 };
const DRIFT_CHART_TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#CBD5E1',
  borderRadius: '6px',
  fontSize: '12px',
  fontFamily: 'IBM Plex Mono, monospace',
  color: '#0F172A',
};

function rowCenterY(rowIdx: number, rowWidthM: number) {
  return 0.9 + rowIdx * rowWidthM;
}

function makeInitialHookTargets(rowWidthM: number, totalCount = 12): HookTarget[] {
  const spots: HookTarget[] = [];
  const count = Math.max(1, Math.min(40, Math.round(totalCount)));
  if (count === 12) {
    let id = 1;
    for (let r = 0; r < NUM_ROWS; r++) {
      const cy = rowCenterY(r, rowWidthM);
      for (const frac of [0.24, 0.56, 0.82]) {
        spots.push({
          id: id++,
          x: ROW_START_X + frac * FIELD_LEN_M,
          y: cy + ((id % 3) - 1) * 0.06,
          row: r + 1,
          serviced: false,
        });
      }
    }
    return spots;
  }

  const basePerRow = Math.floor(count / NUM_ROWS);
  const remainder = count % NUM_ROWS;
  let id = 1;
  for (let r = 0; r < NUM_ROWS; r++) {
    const rowCount = basePerRow + (r < remainder ? 1 : 0);
    if (rowCount === 0) continue;
    const cy = rowCenterY(r, rowWidthM);
    for (let j = 0; j < rowCount; j++) {
      const frac = rowCount === 1 ? 0.5 : 0.14 + (j / (rowCount - 1)) * 0.74;
      spots.push({
        id: id++,
        x: ROW_START_X + frac * FIELD_LEN_M,
        y: cy + ((id % 3) - 1) * 0.05,
        row: r + 1,
        serviced: false,
      });
    }
  }
  return spots;
}

function makePresetWaypoints(
  preset: 'weed_cycle' | 'corner_check' | 'spot_hotspots',
  rowWidthM: number
): FieldWaypoint[] {
  const y0 = Number(rowCenterY(0, rowWidthM).toFixed(2));
  const y1 = Number(rowCenterY(1, rowWidthM).toFixed(2));
  const y2 = Number(rowCenterY(2, rowWidthM).toFixed(2));
  const y3 = Number(rowCenterY(3, rowWidthM).toFixed(2));
  const baseId = Date.now();

  if (preset === 'corner_check') {
    return [
      { id: baseId + 1, x: 1.5, y: y0, label: 'NW Field Corner', treatWeed: false, visited: false },
      { id: baseId + 2, x: 8.9, y: y0, label: 'NE Corner Check', treatWeed: true, visited: false },
      { id: baseId + 3, x: 8.9, y: y3, label: 'SE Corner Check', treatWeed: true, visited: false },
      { id: baseId + 4, x: 1.5, y: y3, label: 'SW Corner Check', treatWeed: true, visited: false },
      { id: baseId + 5, x: 1.5, y: y0, label: 'Home Origin Return', treatWeed: false, visited: false },
    ];
  }
  if (preset === 'spot_hotspots') {
    return [
      { id: baseId + 1, x: 2.8, y: y0, label: 'R1 Purslane Cluster', treatWeed: true, visited: false },
      { id: baseId + 2, x: 5.9, y: y0, label: 'R1 Grass Patch', treatWeed: true, visited: false },
      { id: baseId + 3, x: 6.4, y: y1, label: 'R2 Amaranth Spot', treatWeed: true, visited: false },
      { id: baseId + 4, x: 3.1, y: y2, label: 'R3 Dandelion Spot', treatWeed: true, visited: false },
      { id: baseId + 5, x: 7.4, y: y3, label: 'R4 Headland Weed', treatWeed: true, visited: false },
    ];
  }
  // Default: 4-Row Weed-Clearing Cycle
  return [
    { id: baseId + 1, x: 2.4, y: y0, label: 'Row 1 · Weed Patch A', treatWeed: true, visited: false },
    { id: baseId + 2, x: 6.8, y: y0, label: 'Row 1 · Weed Patch B', treatWeed: true, visited: false },
    { id: baseId + 3, x: 8.8, y: y1, label: 'Row 2 · East Entry', treatWeed: false, visited: false },
    { id: baseId + 4, x: 4.5, y: y1, label: 'Row 2 · Mid-Row Weed', treatWeed: true, visited: false },
    { id: baseId + 5, x: 1.6, y: y2, label: 'Row 3 · West Entry', treatWeed: false, visited: false },
    { id: baseId + 6, x: 5.8, y: y2, label: 'Row 3 · Broadleaf Clear', treatWeed: true, visited: false },
  ];
}

const FIELD_WEED_PRESSURE: Record<CropFieldId, 'Low' | 'Moderate' | 'High'> = {
  tomato: 'Moderate',
  chili: 'High',
  flower: 'Low',
  eggplant: 'High',
  cabbage: 'Moderate',
  corn: 'High',
  strawberry: 'Low',
  lettuce: 'Moderate',
};

const FIELD_EST_DURATION_SEC: Record<CropFieldId, number> = {
  tomato: 94,
  chili: 108,
  flower: 86,
  eggplant: 112,
  cabbage: 92,
  corn: 118,
  strawberry: 84,
  lettuce: 96,
};

function makeInitialFieldQueue(): FieldMissionQueueItem[] {
  return CROP_FIELDS.map((f, idx) => ({
    fieldId: f.id,
    fieldCode: `F${f.index}`,
    name: f.name,
    shortName: f.shortName,
    cropClass: f.modelClass,
    rowSpacingCm: f.rowSpacingCm,
    estDurationSec: FIELD_EST_DURATION_SEC[f.id] ?? 95,
    weedPressure: FIELD_WEED_PRESSURE[f.id] ?? 'Moderate',
    status: idx === 0 ? 'active' : 'pending',
  }));
}

interface VisionTelemetrySource {
  latErrM: number;
  headErrRad: number;
  rowEndConf: number;
  distToFurrowEndM: number;
  rowIdx: number;
  phase: MissionPhase;
  cmdWz: number;
}

/**
 * Custom hook simulating live ROS 2 vision node telemetry (/crop_row/alignment)
 * emitted by CropRowDetector (ExG + Otsu) -> CropRowTracker (EMA alpha=0.35/0.30).
 * Publishes continuous lateral offset (m) and heading error (rad) updates to drive the UI gauges.
 */
function useVisionNodeTelemetry(
  sourceRef: React.MutableRefObject<VisionTelemetrySource>,
  rowWidthM: number,
  publishIntervalMs = 100
) {
  const trackerRef = useRef({
    trackedLatM: 0.05,
    trackedYawRad: 0.06,
    missedFrames: 0,
    tickCount: 0,
  });

  const [alignment, setAlignment] = useState<VisionAlignmentData>(() => ({
    trackingLocked: true,
    lateralOffsetM: 0.05,
    rawLateralOffsetM: 0.05,
    headingErrorRad: 0.06,
    rawHeadingErrorRad: 0.06,
    rowWidthM,
    rowEndConfidence: 0,
    missedFrames: 0,
    cmdWzRadS: 0,
    currentRow: 1,
  }));

  const syncTracker = useCallback((latM: number, yawRad: number) => {
    trackerRef.current.trackedLatM = latM;
    trackerRef.current.trackedYawRad = yawRad;
    trackerRef.current.missedFrames = 0;
    setAlignment((prev) => ({
      ...prev,
      trackingLocked: true,
      lateralOffsetM: latM,
      rawLateralOffsetM: latM,
      headingErrorRad: yawRad,
      rawHeadingErrorRad: yawRad,
      missedFrames: 0,
    }));
  }, []);

  useEffect(() => {
    const ALPHA_LAT = 0.35;
    const ALPHA_YAW = 0.3;
    const MAX_MISSED_FRAMES = 12;

    const timerId = window.setInterval(() => {
      const src = sourceRef.current;
      const tr = trackerRef.current;
      tr.tickCount += 1;

      const inCropFoliage =
        (src.phase === 'FOLLOW_CROP_ROW' ||
          src.phase === 'TREATMENT_HOOK_HOLD' ||
          src.phase === 'OBSTACLE_HOLD' ||
          src.phase === 'FAULT' ||
          src.phase === 'PAUSED' ||
          src.phase === 'ESTOP_HALTED') &&
        src.rowEndConf < 0.92;

      const t = tr.tickCount * (publishIntervalMs / 1000);

      if (inCropFoliage) {
        // Realistic sub-centimeter optical ExG+Otsu frame jitter around live row geometry
        const latJitter =
          Math.sin(t * 4.7) * 0.0045 +
          Math.cos(t * 11.3) * 0.002 +
          (Math.random() - 0.5) * 0.003;
        const yawJitter =
          Math.cos(t * 3.9) * 0.0065 +
          Math.sin(t * 9.1) * 0.003 +
          (Math.random() - 0.5) * 0.004;

        const rawLatM = src.latErrM + latJitter;
        const rawYawRad = src.headErrRad + yawJitter;

        tr.trackedLatM = (1 - ALPHA_LAT) * tr.trackedLatM + ALPHA_LAT * rawLatM;
        tr.trackedYawRad = (1 - ALPHA_YAW) * tr.trackedYawRad + ALPHA_YAW * rawYawRad;
        tr.missedFrames = 0;

        const simGreenFar = Math.max(
          0.004,
          Math.min(0.32, 0.22 * (1 - src.rowEndConf) + Math.sin(t * 2.3) * 0.008)
        );
        const simGreenNear = Math.max(
          0.02,
          Math.min(0.36, 0.27 * (1 - src.rowEndConf * 0.35) + Math.cos(t * 1.9) * 0.008)
        );
        const distJitter = Math.sin(t * 3.1) * 0.014 + (Math.random() - 0.5) * 0.012;
        const projectedDistM = Math.max(0.18, src.distToFurrowEndM + distJitter);

        setAlignment({
          trackingLocked: true,
          lateralOffsetM: tr.trackedLatM,
          rawLateralOffsetM: rawLatM,
          headingErrorRad: tr.trackedYawRad,
          rawHeadingErrorRad: rawYawRad,
          rowWidthM,
          rowEndConfidence: src.rowEndConf,
          distanceToFurrowEndM: projectedDistM,
          greenRatioFar: simGreenFar,
          greenRatioNear: simGreenNear,
          missedFrames: 0,
          cmdWzRadS: src.cmdWz,
          currentRow: src.rowIdx + 1,
        });
      } else {
        tr.missedFrames = Math.min(20, tr.missedFrames + 1);
        const locked = tr.missedFrames <= MAX_MISSED_FRAMES;

        setAlignment({
          trackingLocked: locked,
          lateralOffsetM: tr.trackedLatM,
          rawLateralOffsetM: tr.trackedLatM,
          headingErrorRad: tr.trackedYawRad,
          rawHeadingErrorRad: tr.trackedYawRad,
          rowWidthM,
          rowEndConfidence: src.rowEndConf,
          distanceToFurrowEndM: Math.max(0.18, src.distToFurrowEndM),
          greenRatioFar: 0.005,
          greenRatioNear: 0.012,
          missedFrames: tr.missedFrames,
          cmdWzRadS: src.cmdWz,
          currentRow: src.rowIdx + 1,
        });
      }
    }, publishIntervalMs);

    return () => window.clearInterval(timerId);
  }, [sourceRef, rowWidthM, publishIntervalMs]);

  return { alignment, syncTracker };
}

export const NavigationWorkbench: React.FC<Props> = ({
  estopActive,
  sharedFleetSimulator,
  onLogEvent,
  onOpenControlCenter,
  onOpenFullStudio,
}) => {
  const localFleetSimRef = useRef<FleetDigitalTwinSimulator | null>(null);
  const fleetSim = useMemo(() => {
    if (sharedFleetSimulator) return sharedFleetSimulator;
    if (!localFleetSimRef.current) {
      localFleetSimRef.current = new FleetDigitalTwinSimulator();
    }
    return localFleetSimRef.current;
  }, [sharedFleetSimulator]);
  const [missionMode, setMissionMode] = useState<'nav_only' | 'treatment_hook'>('nav_only');
  const [running, setRunning] = useState<boolean>(true);
  const [missionStarted, setMissionStarted] = useState<boolean>(true);
  const [missionBriefing, setMissionBriefing] = useState<MissionBriefingObjectives>(() => {
    try {
      const raw = window.localStorage.getItem(MISSION_BRIEFING_STORAGE_KEY);
      if (!raw) return DEFAULT_MISSION_BRIEFING;
      const parsed = JSON.parse(raw) as Partial<MissionBriefingObjectives>;
      return {
        missionTitle:
          typeof parsed.missionTitle === 'string' && parsed.missionTitle.trim()
            ? parsed.missionTitle
            : DEFAULT_MISSION_BRIEFING.missionTitle,
        targetAreaEnabled:
          typeof parsed.targetAreaEnabled === 'boolean'
            ? parsed.targetAreaEnabled
            : DEFAULT_MISSION_BRIEFING.targetAreaEnabled,
        targetAreaPct:
          typeof parsed.targetAreaPct === 'number'
            ? Math.max(10, Math.min(100, parsed.targetAreaPct))
            : DEFAULT_MISSION_BRIEFING.targetAreaPct,
        maxDurationEnabled:
          typeof parsed.maxDurationEnabled === 'boolean'
            ? parsed.maxDurationEnabled
            : DEFAULT_MISSION_BRIEFING.maxDurationEnabled,
        maxDurationSec:
          typeof parsed.maxDurationSec === 'number'
            ? Math.max(15, Math.min(600, parsed.maxDurationSec))
            : DEFAULT_MISSION_BRIEFING.maxDurationSec,
        targetWeedEnabled:
          typeof parsed.targetWeedEnabled === 'boolean'
            ? parsed.targetWeedEnabled
            : DEFAULT_MISSION_BRIEFING.targetWeedEnabled,
        targetWeedCount:
          typeof parsed.targetWeedCount === 'number'
            ? Math.max(1, Math.min(40, parsed.targetWeedCount))
            : DEFAULT_MISSION_BRIEFING.targetWeedCount,
        autoCompleteOnMet:
          typeof parsed.autoCompleteOnMet === 'boolean'
            ? parsed.autoCompleteOnMet
            : DEFAULT_MISSION_BRIEFING.autoCompleteOnMet,
        haltOnTimeout:
          typeof parsed.haltOnTimeout === 'boolean'
            ? parsed.haltOnTimeout
            : DEFAULT_MISSION_BRIEFING.haltOnTimeout,
        requireBriefingBeforeStart:
          typeof parsed.requireBriefingBeforeStart === 'boolean'
            ? parsed.requireBriefingBeforeStart
            : DEFAULT_MISSION_BRIEFING.requireBriefingBeforeStart,
      };
    } catch {
      return DEFAULT_MISSION_BRIEFING;
    }
  });
  const [briefingModalOpen, setBriefingModalOpen] = useState<boolean>(false);
  const [briefingLaunchIntent, setBriefingLaunchIntent] = useState<'configure' | 'start_mission'>('configure');
  const [briefingConfirmedForRun, setBriefingConfirmedForRun] = useState<boolean>(false);
  const [briefingOutcome, setBriefingOutcome] = useState<MissionBriefingOutcome>('active');
  const missionBriefingRef = useRef<MissionBriefingObjectives>(missionBriefing);
  const briefingOutcomeRef = useRef<MissionBriefingOutcome>('active');
  const [piStatus, setPiStatus] = useState<MissionControlStatus | null>(null);
  const [piStatusLoading, setPiStatusLoading] = useState<boolean>(false);
  const [lastMissionCmd, setLastMissionCmd] = useState<MissionCommandResult | null>(null);
  const [missionCmdBusy, setMissionCmdBusy] = useState<boolean>(false);
  const [speedLimit, setSpeedLimit] = useState<number>(0.18);
  const [stanleyGain, setStanleyGain] = useState<number>(1.8);
  const [rowWidthCm, setRowWidthCm] = useState<number>(60);
  const [autoDockEnabled, setAutoDockEnabled] = useState<boolean>(true);
  const [autoDockThresholdPct, setAutoDockThresholdPct] = useState<number>(20);
  const [autoDockResumeTargetPct, setAutoDockResumeTargetPct] = useState<number>(90);
  const [pollinatorCorridorsActive, setPollinatorCorridorsActive] = useState<boolean>(true);
  const [ecoIndex, setEcoIndex] = useState<number>(96.5);
  const handleTogglePollinatorCorridors = () => {
    setPollinatorCorridorsActive(!pollinatorCorridorsActive);
    onLogEvent(`Toggled pollinator corridors: ${!pollinatorCorridorsActive ? 'ACTIVE' : 'STANDBY'}`);
  };
  const handleDispatchPestSquad = () => {
    onLogEvent('Dispatched pest-control guardian squadron to weed density hotspots.');
  };
  const handleTriggerEcoSweep = () => {
    setEcoIndex((prev) => Math.min(100, Number((prev + 1.8).toFixed(1))));
    onLogEvent('Initiated ecosystem restoration sweep & soil microbiome recalibration.');
  };
  const [obstacles, setObstacles] = useState<Obstacle[]>([]);
  const [sensorFaultInjected, setSensorFaultInjected] = useState<boolean>(false);
  const [faultReason, setFaultReason] = useState<string | null>(null);
  const [checkpoint, setCheckpoint] = useState<SavedCheckpoint | null>(null);
  const [navRouteMode, setNavRouteMode] = useState<NavRouteMode>('rows');
  const [mapClickMode, setMapClickMode] = useState<MapClickMode>('waypoint');
  const [waypoints, setWaypoints] = useState<FieldWaypoint[]>(() =>
    makePresetWaypoints('weed_cycle', 0.6)
  );
  const [activeWaypointIdx, setActiveWaypointIdx] = useState<number>(0);
  const [fieldQueue, setFieldQueue] = useState<FieldMissionQueueItem[]>(() =>
    makeInitialFieldQueue()
  );
  const [fieldNotes, setFieldNotes] = useState<FieldNotesMap>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_field_mission_notes_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as FieldNotesMap) : {};
    } catch {
      return {};
    }
  });
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAuthReady, setCloudAuthReady] = useState<boolean>(false);
  const [cloudSyncBusy, setCloudSyncBusy] = useState<boolean>(false);
  const cloudNoteIdsRef = useRef<Set<CropFieldId>>(new Set());
  const cloudQueuePrefExistsRef = useRef<boolean>(false);
  const [maixDiagnostics, setMaixDiagnostics] = useState<MaixSenseThermalState | null>(null);
  const [lidarConfig, setLidarConfig] = useState<WorkbenchLidarConfig>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_nav_lidar_v1');
      if (!raw) return DEFAULT_WORKBENCH_LIDAR_CONFIG;
      const parsed = JSON.parse(raw) as Partial<WorkbenchLidarConfig>;
      const validMode: LidarScanMode =
        parsed.mode === 'forward' || parsed.mode === 'sector_240' || parsed.mode === '360'
          ? parsed.mode
          : '360';
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
        mode: validMode,
        rangeM:
          typeof parsed.rangeM === 'number'
            ? Math.max(4, Math.min(16, parsed.rangeM))
            : DEFAULT_WORKBENCH_LIDAR_CONFIG.rangeM,
        densityPct:
          typeof parsed.densityPct === 'number'
            ? Math.max(25, Math.min(100, parsed.densityPct))
            : DEFAULT_WORKBENCH_LIDAR_CONFIG.densityPct,
      };
    } catch {
      return DEFAULT_WORKBENCH_LIDAR_CONFIG;
    }
  });

  const handleLidarConfigChange = useCallback(
    (next: WorkbenchLidarConfig, logMessage?: string) => {
      setLidarConfig(next);
      try {
        window.localStorage.setItem('agrirover_nav_lidar_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
      if (logMessage) {
        onLogEvent(logMessage);
      }
    },
    [onLogEvent]
  );

  const lidarMetrics = useMemo(() => computeLidarScanMetrics(lidarConfig), [lidarConfig]);

  const mapSnapshotToWeedingBots = useCallback(
    (snap: FleetDigitalTwinSnapshot): FleetWeedingBotOverlay[] =>
      snap.nodes
        .filter(
          (n) =>
            n.role === 'weeding' ||
            n.role === 'water_feeder' ||
            n.role === 'transport' ||
            Boolean(n.payload.recharging)
        )
        .map((n) => ({
          deviceId: n.device_id,
          role: n.role,
          xM: n.payload.world_pose.x_m,
          zM: n.payload.world_pose.z_m,
          headingRad: n.payload.world_pose.heading_rad,
          pathWaypoints: n.payload.path_waypoints,
          efficiencyPct: n.payload.efficiency_pct,
          firing: n.firing,
          recharging: Boolean(n.payload.recharging),
          state: n.payload.state,
          batteryPct: n.payload.battery_pct,
          targetCoords: n.payload.target_coords,
          targetFieldLabel: n.payload.target_field_label,
          coordinationPartnerId: n.payload.coordination_partner_id,
          userSpawned: n.payload.user_spawned,
          speedMps: n.payload.speed_mps,
          roamPhase: n.payload.roam_phase,
          assignedZoneId: n.payload.assigned_zone_id,
          adaptiveQueue: n.payload.adaptive_queue,
          cargoFeedKg: n.payload.cargo_feed_kg,
          maxCargoFeedKg: n.payload.max_cargo_feed_kg,
          logisticsRouteStops: n.payload.logistics_route_stops,
        })),
    []
  );

  const [weatherConfig, setWeatherConfig] = useState<WeatherOverlayConfig>(() =>
    fleetSim.getWeatherConditions()
  );
  const [fleetWeedingBots, setFleetWeedingBots] = useState<FleetWeedingBotOverlay[]>(() =>
    mapSnapshotToWeedingBots(fleetSim.getSnapshot())
  );
  const [collaborativeLinks, setCollaborativeLinks] = useState<CollaborativeLinkRecord[]>(
    () => fleetSim.getSnapshot().collaborative_links
  );
  const [coordinationMode, setCoordinationMode] = useState<CollaborativePathMode>(() =>
    fleetSim.getCoordinationMode()
  );
  const [coverageHeatmap, setCoverageHeatmap] = useState<CoverageHeatmapSnapshot>(
    () => fleetSim.getSnapshot().coverage_heatmap
  );
  const [fleetSnapshot, setFleetSnapshot] = useState<FleetDigitalTwinSnapshot>(
    () => fleetSim.getSnapshot()
  );
  const [selectedMissionTaskId, setSelectedMissionTaskId] = useState<string | null>(
    () => fleetSim.getSnapshot().mission_tasks[0]?.id ?? null
  );
  const [plotTaskWaypointOnMap, setPlotTaskWaypointOnMap] = useState<boolean>(false);
  const [heatmapLayerMode, setHeatmapLayerMode] = useState<HeatmapOverlayMode>(() => {
    try {
      const saved = window.localStorage.getItem('agrirover_d3_heatmap_mode_v1');
      if (
        saved === 'weed_density' ||
        saved === 'coverage' ||
        saved === 'soil_moisture' ||
        saved === 'soil_compaction' ||
        saved === 'off'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'weed_density';
  });
  const [fleetEfficiencyTelemetry, setFleetEfficiencyTelemetry] =
    useState<FleetEfficiencyMetricSnapshot>(
      () => fleetSim.getSnapshot().fleet_efficiency_telemetry
    );
  const [showEfficiencyMetric, setShowEfficiencyMetric] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_efficiency_metric_v1');
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  });
  const [showFleetTelemetry, setShowFleetTelemetry] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_fleet_telemetry_v1');
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  });
  const [successRateHistory, setSuccessRateHistory] = useState<MissionSuccessTimeSeriesPoint[]>(() => [
    { timeSec: 0, timeLabel: '0s', identifiedPct: 0, eradicatedPct: 0, identifiedCount: 0, eradicatedCount: 0, totalWeeds: 12 },
  ]);
  const [fleetReplayFrames, setFleetReplayFrames] = useState<FleetReplayFrame[]>([]);
  const [isReplayPlaying, setIsReplayPlaying] = useState<boolean>(false);
  const [fleetReplayIndex, setFleetReplayIndex] = useState<number>(0);
  const [fleetReplaySpeed, setFleetReplaySpeed] = useState<number>(1);

  useEffect(() => {
    if (!isReplayPlaying || fleetReplayFrames.length === 0) return;
    const intervalMs = Math.max(100, Math.round(1000 / fleetReplaySpeed));
    const timer = window.setInterval(() => {
      setFleetReplayIndex((prev) => {
        if (prev >= fleetReplayFrames.length - 1) {
          setIsReplayPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isReplayPlaying, fleetReplayFrames.length, fleetReplaySpeed]);

  const activeWeedingBotsForMap = useMemo(() => {
    if (isReplayPlaying || fleetReplayIndex > 0) {
      const frame = fleetReplayFrames[fleetReplayIndex];
      if (frame && frame.robots.length > 0) {
        return frame.robots.map((r) => ({
          deviceId: r.deviceId,
          xM: r.xM,
          zM: r.zM,
          headingRad: r.headingRad,
          pathWaypoints: [],
          efficiencyPct: 95,
          firing: r.firing,
          recharging: Boolean(r.recharging),
          batteryPct: r.batteryPct,
          speedMps: r.speedMps,
          userSpawned: false,
        }));
      }
    }
    return fleetWeedingBots;
  }, [isReplayPlaying, fleetReplayIndex, fleetReplayFrames, fleetWeedingBots]);

  const [lowBatteryThreshold, setLowBatteryThreshold] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_low_battery_threshold_v1');
      return raw ? Math.max(10, Math.min(50, Number(raw))) : 25;
    } catch {
      return 25;
    }
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      try {
        const raw = window.localStorage.getItem('agrirover_low_battery_threshold_v1');
        if (raw) {
          const val = Number(raw);
          if (!isNaN(val)) setLowBatteryThreshold(val);
        }
      } catch {
        // ignore
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [showBatteryBadgeDetail, setShowBatteryBadgeDetail] = useState<boolean>(false);

  const fleetBatteryAlertSummary = useMemo(() => {
    const autoRechargeThresholdPct = fleetSnapshot.auto_recharge.threshold_pct;
    const lowWarnThresholdPct = Math.max(
      fleetSnapshot.auto_recharge.low_battery_warning_pct,
      lowBatteryThreshold
    );
    const resumeTargetPct = fleetSnapshot.auto_recharge.resume_target_pct;
    const nodes = fleetSnapshot.nodes;

    const criticalBots = nodes.filter(
      (n) =>
        (n.payload.battery_pct ?? 100) < autoRechargeThresholdPct &&
        !n.payload.recharging &&
        n.command_mode !== 'charge'
    );
    const warningBots = nodes.filter(
      (n) =>
        (n.payload.battery_pct ?? 100) >= autoRechargeThresholdPct &&
        (n.payload.battery_pct ?? 100) < lowWarnThresholdPct &&
        !n.payload.recharging &&
        n.command_mode !== 'charge'
    );
    const rechargingBots = nodes.filter(
      (n) =>
        Boolean(n.payload.recharging) ||
        Boolean(n.payload.auto_recharge_triggered) ||
        n.command_mode === 'charge'
    );
    const sortedNodes = [...nodes].sort(
      (a, b) => (a.payload.battery_pct ?? 100) - (b.payload.battery_pct ?? 100)
    );
    const minBot = sortedNodes[0] ?? null;
    const avgBatteryPct =
      nodes.length > 0
        ? Math.round(
            nodes.reduce((sum, n) => sum + (n.payload.battery_pct ?? 100), 0) / nodes.length
          )
        : 100;
    const attentionBots = [...criticalBots, ...warningBots].sort(
      (a, b) => (a.payload.battery_pct ?? 100) - (b.payload.battery_pct ?? 100)
    );
    const severity: 'critical' | 'warning' | 'recharging' | 'nominal' =
      criticalBots.length > 0
        ? 'critical'
        : warningBots.length > 0
        ? 'warning'
        : rechargingBots.length > 0
        ? 'recharging'
        : 'nominal';

    return {
      autoRechargeEnabled: fleetSnapshot.auto_recharge.enabled,
      autoRechargeThresholdPct,
      lowWarnThresholdPct,
      resumeTargetPct,
      criticalBots,
      warningBots,
      rechargingBots,
      attentionBots,
      sortedNodes,
      minBot,
      avgBatteryPct,
      estEnduranceMin: fleetSnapshot.battery_discharge_summary.estimated_endurance_min,
      severity,
    };
  }, [fleetSnapshot, lowBatteryThreshold]);
  const [multiVizConfig, setMultiVizConfig] = useState<MultiWeedingVisualizationConfig>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_multi_weeding_viz_v1');
      if (!raw) return DEFAULT_MULTI_WEEDING_VIZ_CONFIG;
      const parsed = JSON.parse(raw) as Partial<MultiWeedingVisualizationConfig>;
      return {
        showCollaborativeRoutes:
          typeof parsed.showCollaborativeRoutes === 'boolean'
            ? parsed.showCollaborativeRoutes
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.showCollaborativeRoutes,
        showFuturePaths:
          typeof parsed.showFuturePaths === 'boolean'
            ? parsed.showFuturePaths
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.showFuturePaths,
        showCoverageHeatmap:
          typeof parsed.showCoverageHeatmap === 'boolean'
            ? parsed.showCoverageHeatmap
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.showCoverageHeatmap,
        showCoordinationLinks:
          typeof parsed.showCoordinationLinks === 'boolean'
            ? parsed.showCoordinationLinks
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.showCoordinationLinks,
        spawnOnMapClick: false,
        spawnLocation:
          parsed.spawnLocation === 'hub' ||
          parsed.spawnLocation === 'active_plot' ||
          parsed.spawnLocation === 'distributed'
            ? parsed.spawnLocation
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.spawnLocation,
        spawnTool:
          parsed.spawnTool === 'laser' ||
          parsed.spawnTool === 'flame' ||
          parsed.spawnTool === 'grinder'
            ? parsed.spawnTool
            : DEFAULT_MULTI_WEEDING_VIZ_CONFIG.spawnTool,
      };
    } catch {
      return DEFAULT_MULTI_WEEDING_VIZ_CONFIG;
    }
  });

  const handleFleetSnapshotUpdate = useCallback(
    (snap: FleetDigitalTwinSnapshot) => {
      setFleetSnapshot(snap);
      setFleetWeedingBots(mapSnapshotToWeedingBots(snap));
      setCollaborativeLinks(snap.collaborative_links);
      setCoordinationMode(snap.coordination_mode);
      setCoverageHeatmap(snap.coverage_heatmap);
      setFleetEfficiencyTelemetry(snap.fleet_efficiency_telemetry);
    },
    [mapSnapshotToWeedingBots]
  );

  const handleDockLowBatteryBots = useCallback(
    (botIds: string[]) => {
      if (estopActive) {
        onLogEvent('[Battery Guard] Dock dispatch blocked while Software E-Stop is active.');
        return;
      }
      const uniqueIds = Array.from(new Set(botIds));
      if (uniqueIds.length === 0) return;
      for (const id of uniqueIds) {
        fleetSim.setBotCommand(id, 'charge');
      }
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        `[Battery Guard] High-priority dock command dispatched to ${uniqueIds.join(', ')}.`
      );
    },
    [estopActive, fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleWeatherConfigChange = useCallback(
    (next: WeatherOverlayConfig, logMessage?: string) => {
      const saved = saveWeatherOverlayConfig(next, true);
      setWeatherConfig(saved);
      fleetSim.setWeatherConditions(saved);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (logMessage) {
        onLogEvent(logMessage);
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  useEffect(() => {
    const onWeatherSync = (ev: Event) => {
      const detail = (ev as CustomEvent<WeatherOverlayConfig>).detail;
      if (!detail) return;
      const normalized = normalizeWeatherConfig(detail);
      setWeatherConfig((prev) => {
        if (
          prev.enabled === normalized.enabled &&
          prev.windSpeedKmh === normalized.windSpeedKmh &&
          prev.windDirectionDeg === normalized.windDirectionDeg &&
          prev.rainIntensityPct === normalized.rainIntensityPct
        ) {
          return prev;
        }
        fleetSim.setWeatherConditions(normalized);
        handleFleetSnapshotUpdate(fleetSim.getSnapshot());
        return normalized;
      });
    };
    window.addEventListener(WEATHER_SYNC_EVENT, onWeatherSync);
    return () => {
      window.removeEventListener(WEATHER_SYNC_EVENT, onWeatherSync);
    };
  }, [fleetSim, handleFleetSnapshotUpdate]);

  const handleChangeMultiVizConfig = useCallback(
    (next: MultiWeedingVisualizationConfig) => {
      if (next.spawnOnMapClick) {
        setPlotTaskWaypointOnMap(false);
      }
      setMultiVizConfig(next);
      if (!next.showCoverageHeatmap) {
        setHeatmapLayerMode('off');
      } else if (heatmapLayerMode === 'off') {
        setHeatmapLayerMode('weed_density');
      }
      try {
        window.localStorage.setItem('agrirover_multi_weeding_viz_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
    },
    [heatmapLayerMode]
  );

  const handleChangeHeatmapLayerMode = useCallback(
    (nextMode: HeatmapOverlayMode) => {
      setHeatmapLayerMode(nextMode);
      try {
        window.localStorage.setItem('agrirover_d3_heatmap_mode_v1', nextMode);
      } catch {
        // ignore storage quota errors
      }
      const shouldShow = nextMode !== 'off';
      setMultiVizConfig((prev) => {
        if (prev.showCoverageHeatmap === shouldShow) return prev;
        const updated = { ...prev, showCoverageHeatmap: shouldShow };
        try {
          window.localStorage.setItem('agrirover_multi_weeding_viz_v1', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      onLogEvent(
        nextMode === 'weed_density'
          ? '[D3 Heatmap] Switched to Historical Weed Density vs. Cleared Zones overlay.'
          : nextMode === 'coverage'
          ? '[D3 Heatmap] Switched to Live Fleet Sweep Coverage passes overlay.'
          : nextMode === 'soil_moisture'
          ? '[D3 Heatmap] Switched to Real-Time Volumetric Soil Moisture overlay.'
          : nextMode === 'soil_compaction'
          ? '[D3 Heatmap] Switched to Real-Time Soil Compaction & Wheel Stress overlay.'
          : '[D3 Heatmap] Heatmap overlay hidden.'
      );
    },
    [onLogEvent]
  );

  const handleChangeCoordinationMode = useCallback(
    (mode: CollaborativePathMode) => {
      fleetSim.setCoordinationMode(mode);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(`[Swarm] Collaborative pathing mode switched to ${mode.toUpperCase()}.`);
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleToggleAdaptivePathing = useCallback(() => {
    const nextEnabled = !fleetSim.getAdaptivePathingEnabled();
    fleetSim.setAdaptivePathingEnabled(nextEnabled);
    const snap = fleetSim.getSnapshot();
    handleFleetSnapshotUpdate(snap);
    onLogEvent(
      nextEnabled
        ? `[Adaptive Pathing] Enabled zone-prioritized D3 weed cluster routing (${snap.adaptive_pathing.highWeedTargetsCount} dense clusters prioritized, -${snap.adaptive_pathing.estimatedDistanceSavedPct}% route distance).`
        : '[Adaptive Pathing] Disabled D3 weed-density tour optimization.'
    );
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleToggleFormationControl = useCallback(() => {
    const nextEnabled = !fleetSim.getFormationConfig().enabled;
    fleetSim.setFormationControlEnabled(nextEnabled);
    const snap = fleetSim.getSnapshot();
    handleFleetSnapshotUpdate(snap);
    onLogEvent(
      nextEnabled
        ? `[Formation Control] Enabled coordinated parallel sweep (${snap.formation.config.pattern.replace('_', ' ')} · ${snap.formation.activeUnits} units across ${snap.formation.activeSquadrons} squadron(s)).`
        : '[Formation Control] Disabled parallel sweep formation; robots resumed autonomous field routing.'
    );
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleUpdateFormationConfig = useCallback(
    (patch: Partial<SwarmFormationConfig>) => {
      fleetSim.updateFormationConfig(patch);
      const snap = fleetSim.getSnapshot();
      handleFleetSnapshotUpdate(snap);
      onLogEvent(
        `[Formation Control] Pattern ${snap.formation.config.pattern.replace('_', ' ')} · ${snap.formation.config.laneSpacingM.toFixed(1)} m spacing @ ${snap.formation.config.syncSpeedMps.toFixed(2)} m/s.`
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleToggleLogisticsEnabled = useCallback(
    (enabled: boolean) => {
      fleetSim.setLogisticsOptimizerEnabled(enabled);
      const snap = fleetSim.getSnapshot();
      handleFleetSnapshotUpdate(snap);
      onLogEvent(
        enabled
          ? `[Logistics Manager] Optimizer ENABLED (${snap.logistics_manager.strategy}) — -${snap.logistics_manager.avgDistanceSavedPct}% transport route distance.`
          : '[Logistics Manager] Optimizer DISABLED — direct Silo -> Pond shuttles.'
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleChangeLogisticsStrategy = useCallback(
    (strategy: LogisticsOptimizationStrategy) => {
      fleetSim.setLogisticsStrategy(strategy);
      const snap = fleetSim.getSnapshot();
      handleFleetSnapshotUpdate(snap);
      onLogEvent(
        `[Logistics Manager] Routing policy switched to "${strategy}" (${snap.logistics_manager.totalActiveRouteDistM}m active queue).`
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleToggleLogisticsRoverStops = useCallback(
    (enabled: boolean) => {
      fleetSim.setLogisticsIncludeRoverStops(enabled);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        enabled
          ? '[Logistics Manager] Linked Field Rover bio-forage/feed relays into transport paths.'
          : '[Logistics Manager] Bypassed intermediate Field Rover relays.'
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleToggleLogisticsMultiPond = useCallback(
    (enabled: boolean) => {
      fleetSim.setLogisticsMultiPondChaining(enabled);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        enabled
          ? '[Logistics Manager] Multi-pond cargo split chaining enabled.'
          : '[Logistics Manager] Single-pond unload mode enabled.'
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleReoptimizeLogistics = useCallback(() => {
    fleetSim.reoptimizeLogisticsRoutes(true);
    const snap = fleetSim.getSnapshot();
    handleFleetSnapshotUpdate(snap);
    onLogEvent(
      `[Logistics Manager] Re-optimized ${snap.logistics_manager.botPlans.length} transport tours (-${snap.logistics_manager.avgDistanceSavedPct}% distance).`
    );
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleDispatchLogisticsRoute = useCallback(
    (transportBotId: string, pondId: FishPondSpec['id'], viaRoverId?: string | null) => {
      fleetSim.dispatchTransportRoute(transportBotId, pondId, viaRoverId);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        `[Logistics Manager] Dispatched ${transportBotId} ${viaRoverId ? `via ${viaRoverId} ` : ''}-> ${pondId}.`
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleToggleDynamicObstacles = useCallback(() => {
    const nextEnabled = !fleetSim.getDynamicObstaclesEnabled();
    fleetSim.setDynamicObstaclesEnabled(nextEnabled);
    const nextSnap = fleetSim.getSnapshot();
    handleFleetSnapshotUpdate(nextSnap);
    onLogEvent(
      nextEnabled
        ? `[Dynamic Obstacles] ENABLED — spawned ${nextSnap.dynamic_obstacles.length} transient D3 grid hazards (${nextSnap.obstacle_grid.total_reroutes} cumulative A* reroutes).`
        : '[Dynamic Obstacles] DISABLED — cleared non-static hazards and restored static A* routes.'
    );
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleSpawnDynamicObstacles = useCallback(() => {
    const added = fleetSim.spawnRandomDynamicObstacles(3);
    const nextSnap = fleetSim.getSnapshot();
    handleFleetSnapshotUpdate(nextSnap);
    onLogEvent(
      `[Dynamic Obstacles] Spawned ${added} new grid hazard(s) (${nextSnap.dynamic_obstacles.length} active, ${nextSnap.obstacle_grid.total_reroutes} A* reroutes).`
    );
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleSpawnWeedingRobot = useCallback(
    (options?: { spawnLocation?: SpawnLocationPreset; tool?: TreatmentToolType }) => {
      const id = fleetSim.spawnWeedingRobot({
        spawnLocation: options?.spawnLocation ?? multiVizConfig.spawnLocation,
        tool: options?.tool ?? multiVizConfig.spawnTool,
      });
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (id) {
        onLogEvent(
          `[Swarm] Spawned ${id} (${options?.tool ?? multiVizConfig.spawnTool}) in ${coordinationMode.toUpperCase()} mode.`
        );
      }
    },
    [
      coordinationMode,
      fleetSim,
      handleFleetSnapshotUpdate,
      multiVizConfig.spawnLocation,
      multiVizConfig.spawnTool,
      onLogEvent,
    ]
  );

  const handleSetWeedingRobotCount = useCallback(
    (count: number) => {
      fleetSim.setWeedingRobotCount(
        count,
        multiVizConfig.spawnTool,
        multiVizConfig.spawnLocation
      );
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        `[Swarm] Resized weeding fleet to ${Math.max(1, Math.min(20, count))} active robots.`
      );
    },
    [
      fleetSim,
      handleFleetSnapshotUpdate,
      multiVizConfig.spawnLocation,
      multiVizConfig.spawnTool,
      onLogEvent,
    ]
  );

  const handleRemoveWeedingRobot = useCallback(
    (deviceId: string) => {
      if (fleetSim.removeWeedingRobot(deviceId)) {
        handleFleetSnapshotUpdate(fleetSim.getSnapshot());
        onLogEvent(`[Swarm] Decommissioned ${deviceId} from active D3 grid.`);
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleResetDefaultWeedingFleet = useCallback(() => {
    fleetSim.resetWeedingFleetDefault(12);
    handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    onLogEvent('[Swarm] Reset weeding fleet to default 12-unit sector formation.');
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleSpawnBotAtD3Grid = useCallback(
    (xM: number, zM: number) => {
      const id = fleetSim.spawnWeedingRobot({
        xM,
        zM,
        tool: multiVizConfig.spawnTool,
      });
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (id) {
        onLogEvent(
          `[Swarm] Deployed ${id} via D3 map click at (${xM.toFixed(1)}m, ${zM.toFixed(1)}m).`
        );
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, multiVizConfig.spawnTool, onLogEvent]
  );

  const handleTogglePlotTaskWaypoint = useCallback(() => {
    setPlotTaskWaypointOnMap((prev) => {
      const next = !prev;
      if (next) {
        setMultiVizConfig((cfg) => ({ ...cfg, spawnOnMapClick: false }));
      }
      return next;
    });
  }, []);

  const handleCreateMissionTask = useCallback(
    (input: { title: string; clusterId: RobotClusterId; loop: boolean }) => {
      const created = fleetSim.createMissionTask(input);
      setSelectedMissionTaskId(created.id);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(
        `[Mission Tasks] Created "${created.title}" for cluster ${created.clusterId.toUpperCase()}.`
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleUpdateMissionTask = useCallback(
    (
      taskId: string,
      patch: Partial<Pick<ClusterMissionTask, 'title' | 'clusterId' | 'loop'>>
    ) => {
      fleetSim.updateMissionTask(taskId, patch);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    },
    [fleetSim, handleFleetSnapshotUpdate]
  );

  const handleMoveMissionTask = useCallback(
    (taskId: string, delta: -1 | 1) => {
      if (fleetSim.moveMissionTask(taskId, delta)) {
        handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      }
    },
    [fleetSim, handleFleetSnapshotUpdate]
  );

  const handleDeleteMissionTask = useCallback(
    (taskId: string) => {
      if (fleetSim.deleteMissionTask(taskId)) {
        const snap = fleetSim.getSnapshot();
        handleFleetSnapshotUpdate(snap);
        setSelectedMissionTaskId((cur) =>
          cur === taskId ? snap.mission_tasks[0]?.id ?? null : cur
        );
        onLogEvent('[Mission Tasks] Deleted cluster patrol task.');
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleStartMissionTask = useCallback(
    (taskId: string) => {
      if (estopActive) return;
      const started = fleetSim.startMissionTask(taskId);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (started) {
        onLogEvent(
          `[Mission Tasks] Dispatched "${started.title}" (${started.waypoints.length} waypoints) to cluster ${started.clusterId.toUpperCase()}.`
        );
      }
    },
    [estopActive, fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handlePauseMissionTask = useCallback(
    (taskId: string) => {
      const paused = fleetSim.pauseMissionTask(taskId);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (paused) {
        onLogEvent(`[Mission Tasks] Paused "${paused.title}".`);
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleStopMissionTask = useCallback(
    (taskId: string) => {
      const stopped = fleetSim.stopMissionTask(taskId);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (stopped) {
        onLogEvent(
          `[Mission Tasks] Stopped "${stopped.title}" and returned cluster units to autonomous duty.`
        );
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleAddMissionTaskWaypoint = useCallback(
    (
      taskId: string,
      wp: { xM: number; zM: number; label: string; action: TaskWaypointAction }
    ) => {
      const added = fleetSim.addTaskWaypoint(taskId, wp);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (added) {
        onLogEvent(
          `[Mission Tasks] Added waypoint "${added.label}" (${added.xM.toFixed(1)}, ${added.zM.toFixed(1)} m).`
        );
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handlePlotMissionTaskWaypointAtD3Grid = useCallback(
    (xM: number, zM: number) => {
      const activeId = selectedMissionTaskId ?? fleetSnapshot.mission_tasks[0]?.id;
      if (!activeId) return;
      const targetTask = fleetSnapshot.mission_tasks.find((t) => t.id === activeId);
      const nextNum = (targetTask?.waypoints.length ?? 0) + 1;
      const added = fleetSim.addTaskWaypoint(activeId, {
        xM,
        zM,
        label: `Map WP ${nextNum}`,
        action: 'weed_sweep',
      });
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (added) {
        onLogEvent(
          `[Mission Tasks] Plotted "${added.label}" at (${added.xM.toFixed(1)}, ${added.zM.toFixed(1)} m) from D3 Estate Map.`
        );
      }
    },
    [fleetSim, fleetSnapshot.mission_tasks, handleFleetSnapshotUpdate, onLogEvent, selectedMissionTaskId]
  );

  const handleUpdateMissionTaskWaypoint = useCallback(
    (
      taskId: string,
      wpId: string,
      patch: { xM?: number; zM?: number; label?: string; action?: TaskWaypointAction }
    ) => {
      fleetSim.updateTaskWaypoint(taskId, wpId, patch);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    },
    [fleetSim, handleFleetSnapshotUpdate]
  );

  const handleRemoveMissionTaskWaypoint = useCallback(
    (taskId: string, wpId: string) => {
      fleetSim.removeTaskWaypoint(taskId, wpId);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    },
    [fleetSim, handleFleetSnapshotUpdate]
  );

  const handleMoveMissionTaskWaypoint = useCallback(
    (taskId: string, wpId: string, delta: -1 | 1) => {
      fleetSim.moveTaskWaypoint(taskId, wpId, delta);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    },
    [fleetSim, handleFleetSnapshotUpdate]
  );

  const handleReplaceMissionTaskWaypoints = useCallback(
    (
      taskId: string,
      wps: Array<{ xM: number; zM: number; label: string; action: TaskWaypointAction }>
    ) => {
      fleetSim.replaceTaskWaypoints(taskId, wps);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(`[Mission Tasks] Updated waypoint sequence (${wps.length} waypoints).`);
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleResetCoverageHeatmap = useCallback(() => {
    fleetSim.resetCoverageHeatmap();
    handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    onLogEvent('[Heatmap] Cleared D3 fleet weeding coverage heatmap accumulator.');
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleToggleEfficiencyMetric = useCallback(() => {
    setShowEfficiencyMetric((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('agrirover_efficiency_metric_v1', String(next));
      } catch {
        // Ignore storage errors
      }
      onLogEvent(
        `[Efficiency Metric] ${
          next
            ? `Enabled (${fleetEfficiencyTelemetry.coverage_energy_ratio.toFixed(2)} m²/Wh ratio).`
            : 'Hidden from workbench.'
        }`
      );
      return next;
    });
  }, [fleetEfficiencyTelemetry.coverage_energy_ratio, onLogEvent]);

  const handleResetEfficiencyBaseline = useCallback(() => {
    fleetSim.resetEfficiencyTelemetry();
    handleFleetSnapshotUpdate(fleetSim.getSnapshot());
    onLogEvent('[Efficiency Metric] Reset fleet coverage and energy expenditure baseline.');
  }, [fleetSim, handleFleetSnapshotUpdate, onLogEvent]);

  const handleToggleFleetTelemetry = useCallback(() => {
    setShowFleetTelemetry((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('agrirover_fleet_telemetry_v1', String(next));
      } catch {
        // Ignore storage errors
      }
      onLogEvent(
        `[Fleet Telemetry] ${
          next
            ? `Enabled live Recharts stream (${fleetSnapshot.nodes.length} active robots).`
            : 'Hidden from workbench.'
        }`
      );
      return next;
    });
  }, [fleetSnapshot.nodes.length, onLogEvent]);

  const waypointsRef = useRef<FieldWaypoint[]>(waypoints);
  const activeWpIdxRef = useRef<number>(activeWaypointIdx);
  const navRouteModeRef = useRef<NavRouteMode>(navRouteMode);

  useEffect(() => {
    waypointsRef.current = waypoints;
  }, [waypoints]);

  useEffect(() => {
    activeWpIdxRef.current = activeWaypointIdx;
  }, [activeWaypointIdx]);

  useEffect(() => {
    navRouteModeRef.current = navRouteMode;
  }, [navRouteMode]);

  const [telemetry, setTelemetry] = useState({
    phase: 'FOLLOW_CROP_ROW' as MissionPhase,
    currentRow: 1,
    x: ROW_START_X + 0.25,
    y: rowCenterY(0, 0.6),
    yawDeg: 0,
    rowEndConf: 0,
    ekfDriftCm: 0.8,
    rawOdomDriftCm: 1.2,
    slipResidualCm: 0.6,
    collisionState: 'CLEAR' as 'CLEAR' | 'SLOWDOWN' | 'STOP' | 'SENSOR_FAULT',
    coveragePct: 0,
    completedRows: 0,
    rowProgress: [0, 0, 0, 0] as number[],
    elapsedWallSec: 0,
    hooksServiced: 0,
    totalHooks: 12,
    cmdVx: 0.18,
    cmdWz: 0,
    boundaryOk: true,
    batteryPct: 84,
  });

  const [history, setHistory] = useState<TelemetrySample[]>(() =>
    Array.from({ length: 24 }, (_, idx) => ({
      t: `-${24 - idx}s`,
      latErrorCm: 0,
      ekfDriftCm: 0.6,
      rawOdomDriftCm: 0.8,
    }))
  );

  const [liveTurnTelemetry, setLiveTurnTelemetry] = useState<LiveTurnTelemetry>(
    INITIAL_LIVE_TURN_TELEMETRY
  );
  const [turnSamples, setTurnSamples] = useState<TurnTrajectorySample[]>([]);
  const [completedTurns, setCompletedTurns] = useState<CompletedTurnRecord[]>([]);

  const onLogEventRef = useRef(onLogEvent);
  onLogEventRef.current = onLogEvent;

  const turnTrackerRef = useRef<{
    active: boolean;
    turnCounter: number;
    fromRow: number;
    toRow: number;
    direction: 'RIGHT' | 'LEFT';
    turnSign: number;
    startYaw: number;
    targetEndYaw: number;
    startSimSec: number;
    waypoints: Array<{ x: number; y: number }>;
    segLengths: number[];
    totalLen: number;
    prevImuYaw: number;
    prevRawYaw: number;
    imuCumRad: number;
    rawCumRad: number;
    calcCumRad: number;
    calcHeadingRad: number;
    sqErrorDegSum: number;
    sampleCount: number;
    maxCrossTrackCm: number;
    lastSampleProgress: number;
    samples: TurnTrajectorySample[];
    latestTelemetry: LiveTurnTelemetry;
  }>({
    active: false,
    turnCounter: 0,
    fromRow: 1,
    toRow: 2,
    direction: 'RIGHT',
    turnSign: 1,
    startYaw: 0,
    targetEndYaw: Math.PI,
    startSimSec: 0,
    waypoints: [],
    segLengths: [],
    totalLen: 1,
    prevImuYaw: 0,
    prevRawYaw: 0,
    imuCumRad: 0,
    rawCumRad: 0,
    calcCumRad: 0,
    calcHeadingRad: 0,
    sqErrorDegSum: 0,
    sampleCount: 0,
    maxCrossTrackCm: 0,
    lastSampleProgress: -10,
    samples: [],
    latestTelemetry: INITIAL_LIVE_TURN_TELEMETRY,
  });

  const fieldCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const simRef = useRef({
    x: ROW_START_X + 0.25,
    y: rowCenterY(0, 0.6) + 0.05,
    yaw: 0.06,
    rawX: ROW_START_X + 0.25,
    rawY: rowCenterY(0, 0.6) + 0.05,
    rawYaw: 0.06,
    ekfPath: [] as Array<{ x: number; y: number }>,
    rawPath: [] as Array<{ x: number; y: number }>,
    rowIdx: 0,
    dir: 1,
    rowProgress: [0, 0, 0, 0] as number[],
    phase: 'FOLLOW_CROP_ROW' as MissionPhase,
    phaseTimer: 0,
    turnWaypoints: [] as Array<{ x: number; y: number; yaw: number }>,
    turnWpIdx: 0,
    targets: makeInitialHookTargets(0.6),
    activeTargetId: null as number | null,
    simSeconds: 0,
    elapsedWallSec: 0,
    lastTelemetrySync: 0,
    lastChartSync: 0,
    latErrM: 0.05,
    headErrRad: 0.06,
    rowEndConf: 0,
    distToFurrowEndM: FIELD_LEN_M - 0.25,
    slipResidualCm: 0.6,
    collisionState: 'CLEAR' as 'CLEAR' | 'SLOWDOWN' | 'STOP' | 'SENSOR_FAULT',
    cmdVx: 0.18,
    cmdWz: 0,
    boundaryOk: true,
    batteryPct: 84,
    resumeContext: null as {
      rowIdx: number;
      dir: number;
      x: number;
      y: number;
      yaw: number;
      phase: MissionPhase;
    } | null,
    dockStage: null as 'to_headland' | 'to_pad' | 'returning_to_row' | null,
  });

  // Live vision node telemetry hook for Field Simulator mode
  const { alignment: simVisionAlignment, syncTracker: syncVisionTracker } = useVisionNodeTelemetry(
    simRef,
    rowWidthCm / 100,
    100
  );

  const visionAlignment: VisionAlignmentData = useMemo(
    () => ({
      ...simVisionAlignment,
      sourceLabel: `FIELD SIM · Row ${simVisionAlignment.currentRow} · /crop_row/alignment`,
    }),
    [simVisionAlignment]
  );

  // Dedicated row_end_detection vision service instance
  const rowEndServiceRef = useRef<RowEndDetectionService>(
    new RowEndDetectionService(DEFAULT_ROW_END_CONFIG)
  );
  const [rowEndConfig, setRowEndConfig] = useState<RowEndDetectionConfig>(DEFAULT_ROW_END_CONFIG);
  const [rowEndSnapshot, setRowEndSnapshot] = useState<RowEndDetectionSnapshot>(() =>
    rowEndServiceRef.current.getSnapshot()
  );

  const isPiLive = piStatus?.mode === 'pi_live';

  const paramsRef = useRef({
    running,
    isPiLive,
    speedLimit,
    stanleyGain,
    rowWidthM: rowWidthCm / 100,
    missionMode,
    estopActive,
    obstacles,
    sensorFaultInjected,
    faultReason,
    rowEndConfig,
    weatherConfig,
    autoDockEnabled,
    autoDockThresholdPct,
    autoDockResumeTargetPct,
    batteryPhysics: fleetSnapshot.battery_physics.config,
    fleetAvgSohPct: fleetSnapshot.battery_physics.avg_soh_pct,
  });

  useEffect(() => {
    paramsRef.current = {
      running,
      isPiLive,
      speedLimit,
      stanleyGain,
      rowWidthM: rowWidthCm / 100,
      missionMode,
      estopActive,
      obstacles,
      sensorFaultInjected,
      faultReason,
      rowEndConfig,
      weatherConfig,
      autoDockEnabled,
      autoDockThresholdPct,
      autoDockResumeTargetPct,
      batteryPhysics: fleetSnapshot.battery_physics.config,
      fleetAvgSohPct: fleetSnapshot.battery_physics.avg_soh_pct,
    };
  }, [
    running,
    isPiLive,
    speedLimit,
    stanleyGain,
    rowWidthCm,
    missionMode,
    estopActive,
    obstacles,
    sensorFaultInjected,
    faultReason,
    rowEndConfig,
    weatherConfig,
    autoDockEnabled,
    autoDockThresholdPct,
    autoDockResumeTargetPct,
    fleetSnapshot.battery_physics,
  ]);

  useEffect(() => {
    missionBriefingRef.current = missionBriefing;
  }, [missionBriefing]);

  const buildRowEndVisionInput = useCallback((align: VisionAlignmentData): RowEndVisionInput => {
    const s = simRef.current;
    const fallbackDistM = Math.max(0.22, 1.8 * (1 - align.rowEndConfidence));
    return {
      rowEndConfidence: align.rowEndConfidence,
      distanceToFurrowEndM: align.distanceToFurrowEndM ?? fallbackDistM,
      furrowEndYPx: align.furrowEndYPx,
      greenRatioFar:
        align.greenRatioFar ?? Math.max(0.004, 0.2 * (1 - align.rowEndConfidence)),
      greenRatioNear: align.greenRatioNear ?? 0.22,
      roverSpeedMps: Math.abs(s.cmdVx),
      trackingLocked: align.trackingLocked,
      missedFrames: align.missedFrames,
      currentRow: s.rowIdx + 1,
      totalRows: NUM_ROWS,
      direction: s.dir >= 0 ? 1 : -1,
      sourceLabel: align.sourceLabel || 'Vision Node',
      isLiveCamera: false,
      timestampMs: performance.now(),
    };
  }, []);

  const initTurnTracker = useCallback(
    (
      s: typeof simRef.current,
      nextRowIdx: number,
      turnWaypoints: Array<{ x: number; y: number; yaw: number }>,
      nextYaw: number
    ) => {
      const pts = [{ x: s.x, y: s.y }, ...turnWaypoints.map((w) => ({ x: w.x, y: w.y }))];
      const segLengths: number[] = [];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segLengths.push(len);
        totalLen += len;
      }
      const direction: 'RIGHT' | 'LEFT' = s.dir > 0 ? 'RIGHT' : 'LEFT';
      const initialSample: TurnTrajectorySample = {
        progressPct: 0,
        label: '0%',
        calculatedDeg: 0,
        imuDeg: 0,
        rawOdomDeg: 0,
        errorDeg: 0,
        crossTrackCm: 0,
      };
      const initialLive: LiveTurnTelemetry = {
        active: true,
        fromRow: s.rowIdx + 1,
        toRow: nextRowIdx + 1,
        direction,
        progressPct: 0,
        calculatedYawDeg: 0,
        imuYawDeg: 0,
        rawOdomYawDeg: 0,
        headingErrorDeg: 0,
        imuWzRadS: 0,
        imuGyroBiasDegS: 0.04,
        crossTrackCm: 0,
        liveAccuracyPct: 100,
      };
      turnTrackerRef.current = {
        active: true,
        turnCounter: turnTrackerRef.current.turnCounter,
        fromRow: s.rowIdx + 1,
        toRow: nextRowIdx + 1,
        direction,
        turnSign: s.dir > 0 ? 1 : -1,
        startYaw: s.yaw,
        targetEndYaw: nextYaw,
        startSimSec: s.simSeconds,
        waypoints: pts,
        segLengths,
        totalLen: Math.max(0.2, totalLen),
        prevImuYaw: s.yaw,
        prevRawYaw: s.rawYaw,
        imuCumRad: 0,
        rawCumRad: 0,
        calcCumRad: 0,
        calcHeadingRad: s.yaw,
        sqErrorDegSum: 0,
        sampleCount: 0,
        maxCrossTrackCm: 0,
        lastSampleProgress: 0,
        samples: [initialSample],
        latestTelemetry: initialLive,
      };
      setTurnSamples([initialSample]);
      setLiveTurnTelemetry(initialLive);
    },
    []
  );

  const dispatchHeadlandTurn = useCallback(
    (triggerOrigin: 'operator' | 'auto') => {
      const s = simRef.current;
      const rw = paramsRef.current.rowWidthM;
      if (paramsRef.current.estopActive || paramsRef.current.faultReason !== null || paramsRef.current.sensorFaultInjected) {
        return;
      }

      if (s.rowIdx >= NUM_ROWS - 1) {
        s.rowProgress[s.rowIdx] = 1.0;
        s.phase = 'MISSION_COMPLETE';
        s.cmdVx = 0;
        s.cmdWz = 0;
        setRowEndSnapshot(rowEndServiceRef.current.notifyTurnComplete(true));
        onLogEvent(
          `[row_end_detection] State transition ROW_END_STOP → MISSION_COMPLETE (${triggerOrigin}) — Row ${NUM_ROWS} finished cleanly.`
        );
        return;
      }

      const nextRowIdx = s.rowIdx + 1;
      const yFrom = rowCenterY(s.rowIdx, rw);
      const yTo = rowCenterY(nextRowIdx, rw);
      const exitX = s.dir > 0 ? ROW_END_X + 0.62 : ROW_START_X - 0.62;
      const entryX = s.dir > 0 ? ROW_END_X - 0.1 : ROW_START_X + 0.1;
      const nextYaw = s.dir > 0 ? Math.PI : 0;

      s.rowProgress[s.rowIdx] = 1.0;
      const waypoints = [
        { x: exitX, y: yFrom, yaw: Math.PI / 2 },
        { x: exitX, y: yTo, yaw: nextYaw },
        { x: entryX, y: yTo, yaw: nextYaw },
      ];
      s.turnWaypoints = waypoints;
      s.turnWpIdx = 0;
      s.phase = 'NAV2_HEADLAND_TURN';
      initTurnTracker(s, nextRowIdx, waypoints, nextYaw);
      setRunning(true);
      setRowEndSnapshot(rowEndServiceRef.current.acknowledgeTurnStart(triggerOrigin));
      onLogEvent(
        `[row_end_detection] State transition ROW_END_STOP → NAV2_HEADLAND_TURN (${triggerOrigin}): Row ${s.rowIdx + 1} → Row ${nextRowIdx + 1} (${s.dir > 0 ? 'RIGHT_U_TURN' : 'LEFT_U_TURN'}).`
      );
    },
    [onLogEvent, initTurnTracker]
  );

  // Continuously feed simulated vision frames into row_end_detection
  useEffect(() => {
    const s = simRef.current;
    if (
      s.phase === 'MISSION_COMPLETE' ||
      s.phase === 'NAV2_HEADLAND_TURN' ||
      s.phase === 'AUTO_DOCK_RETURN' ||
      s.phase === 'CHARGING_DOCKED'
    ) {
      return;
    }

    const input = buildRowEndVisionInput(visionAlignment);
    const { newlyTriggeredAlert, snapshot } = rowEndServiceRef.current.processVisionFrame(input);
    setRowEndSnapshot(snapshot);

    if (newlyTriggeredAlert) {
      onLogEventRef.current(
        `[row_end_detection] TURN ALERT ${newlyTriggeredAlert.id} (FOLLOW_CROP_ROW → ROW_END_STOP): Furrow end at ${newlyTriggeredAlert.distanceToFurrowEndM.toFixed(
          2
        )} m (${Math.round(newlyTriggeredAlert.confidence * 100)}% conf) → ${formatTurnLabel(
          newlyTriggeredAlert.recommendedTurn
        )}.`
      );

      if (s.phase === 'FOLLOW_CROP_ROW') {
        s.rowProgress[s.rowIdx] = 1.0;
        s.phase = 'ROW_END_STOP';
        s.phaseTimer = 1.3;
        s.cmdVx = 0;
        s.cmdWz = 0;
      }
    }
  }, [visionAlignment, buildRowEndVisionInput]);

  const handleUpdateRowEndConfig = useCallback(
    (patch: Partial<RowEndDetectionConfig>) => {
      rowEndServiceRef.current.updateConfig(patch);
      const nextCfg = rowEndServiceRef.current.getConfig();
      setRowEndConfig(nextCfg);
      setRowEndSnapshot(rowEndServiceRef.current.getSnapshot());
      if (patch.enabled !== undefined) {
        onLogEvent(
          `[row_end_detection] Service ${patch.enabled ? 'ENABLED' : 'PAUSED'} by operator.`
        );
      } else if (patch.turnDispatchMode !== undefined) {
        onLogEvent(
          `[row_end_detection] Turn dispatch policy set to ${
            patch.turnDispatchMode === 'auto_execute' ? 'AUTO-EXECUTE' : 'ALERT & CONFIRM'
          }.`
        );
      }
    },
    [onLogEvent]
  );

  const handleDismissRowEndAlert = useCallback(() => {
    const snap = rowEndServiceRef.current.dismissAlert();
    setRowEndSnapshot(snap);
    const s = simRef.current;
    if (s.phase === 'ROW_END_STOP') {
      const distToEnd = s.dir > 0 ? ROW_END_X - s.x : s.x - ROW_START_X;
      if (distToEnd > 0.25) {
        s.phase = 'FOLLOW_CROP_ROW';
      } else {
        setRunning(false);
      }
    }
    onLogEvent('[row_end_detection] Operator dismissed turn alert — entered post-alert cooldown.');
  }, [onLogEvent]);

  const handleInvokeRowEndCheck = useCallback(() => {
    const input = buildRowEndVisionInput(visionAlignment);
    const { response, newlyTriggeredAlert, snapshot } =
      rowEndServiceRef.current.invokeServiceCheck(input);
    setRowEndSnapshot(snapshot);
    onLogEvent(
      `[RPC /navigation/row_end_detection] row_end_detected=${response.rowEndDetected} (conf ${Math.round(
        response.confidence * 100
      )}%, Far-ROI ${response.farGreenPct.toFixed(1)}%) — ${response.reason}`
    );
    if (newlyTriggeredAlert && simRef.current.phase === 'FOLLOW_CROP_ROW') {
      simRef.current.rowProgress[simRef.current.rowIdx] = 1.0;
      simRef.current.phase = 'ROW_END_STOP';
      simRef.current.phaseTimer = 1.3;
      simRef.current.cmdVx = 0;
      simRef.current.cmdWz = 0;
    }
  }, [buildRowEndVisionInput, visionAlignment, onLogEvent]);

  const handleJumpToRowEndTest = useCallback(() => {
    if (estopActive || faultReason !== null || sensorFaultInjected) return;
    const s = simRef.current;
    const rw = rowWidthCm / 100;
    if (s.phase === 'MISSION_COMPLETE' || s.rowIdx >= NUM_ROWS - 1) {
      s.rowIdx = 0;
      s.dir = 1;
      s.rowProgress = [0, 0, 0, 0];
    }
    const targetY = rowCenterY(s.rowIdx, rw);
    s.x = s.dir > 0 ? ROW_END_X - 1.15 : ROW_START_X + 1.15;
    s.y = targetY;
    s.yaw = s.dir > 0 ? 0 : Math.PI;
    s.rawX = s.x;
    s.rawY = s.y;
    s.rawYaw = s.yaw;
    s.phase = 'FOLLOW_CROP_ROW';
    s.turnWaypoints = [];
    s.rowEndConf = 0.08;
    s.distToFurrowEndM = 1.15;
    turnTrackerRef.current.active = false;
    setLiveTurnTelemetry((prev) => ({ ...prev, active: false, imuWzRadS: 0 }));
    setRowEndSnapshot(rowEndServiceRef.current.reset());
    setRunning(true);
    onLogEvent(
      `[row_end_detection] Positioned rover 1.15 m from Row ${s.rowIdx + 1} furrow end to test real-time distance projection & turn state transition.`
    );
  }, [estopActive, faultReason, sensorFaultInjected, rowWidthCm, onLogEvent]);

  const resetSimulation = (
    newRowWidthCm = rowWidthCm,
    weedTargetCount = missionBriefing.targetWeedEnabled ? missionBriefing.targetWeedCount : 12,
    keepBriefingConfirmed = false
  ) => {
    const rw = newRowWidthCm / 100;
    const startY = rowCenterY(0, rw) + 0.05;
    const nextTargets = makeInitialHookTargets(rw, weedTargetCount);
    setSensorFaultInjected(false);
    setFaultReason(null);
    setObstacles([]);
    setMissionStarted(false);
    setRunning(false);
    if (!keepBriefingConfirmed) {
      setBriefingConfirmedForRun(false);
      briefingOutcomeRef.current = 'idle';
      setBriefingOutcome('idle');
    }
    simRef.current = {
      x: ROW_START_X + 0.25,
      y: startY,
      yaw: 0.06,
      rawX: ROW_START_X + 0.25,
      rawY: startY,
      rawYaw: 0.06,
      ekfPath: [{ x: ROW_START_X + 0.25, y: startY }],
      rawPath: [{ x: ROW_START_X + 0.25, y: startY }],
      rowIdx: 0,
      dir: 1,
      rowProgress: [0, 0, 0, 0],
      phase: 'FOLLOW_CROP_ROW',
      phaseTimer: 0,
      turnWaypoints: [],
      turnWpIdx: 0,
      targets: nextTargets,
      activeTargetId: null,
      simSeconds: 0,
      elapsedWallSec: 0,
      lastTelemetrySync: 0,
      lastChartSync: 0,
      latErrM: 0.05,
      headErrRad: 0.06,
      rowEndConf: 0,
      distToFurrowEndM: FIELD_LEN_M - 0.25,
      slipResidualCm: 0.6,
      collisionState: 'CLEAR',
      cmdVx: speedLimit,
      cmdWz: 0,
      boundaryOk: true,
      batteryPct: 84,
      resumeContext: null,
      dockStage: null,
    };
    setTelemetry((prev) => ({
      ...prev,
      phase: 'PAUSED',
      currentRow: 1,
      x: ROW_START_X + 0.25,
      y: startY,
      yawDeg: Number(((0.06 * 180) / Math.PI).toFixed(1)),
      coveragePct: 0,
      completedRows: 0,
      rowProgress: [0, 0, 0, 0],
      elapsedWallSec: 0,
      hooksServiced: 0,
      totalHooks: nextTargets.length,
      batteryPct: 84,
    }));
    syncVisionTracker(0.05, 0.06);
    setRowEndSnapshot(rowEndServiceRef.current.reset());
    turnTrackerRef.current.active = false;
    turnTrackerRef.current.turnCounter = 0;
    turnTrackerRef.current.samples = [];
    turnTrackerRef.current.latestTelemetry = INITIAL_LIVE_TURN_TELEMETRY;
    setLiveTurnTelemetry(INITIAL_LIVE_TURN_TELEMETRY);
    setTurnSamples([]);
    setCompletedTurns([]);
    setHistory(
      Array.from({ length: 24 }, (_, idx) => ({
        t: `-${24 - idx}s`,
        latErrorCm: 0,
        ekfDriftCm: 0.5,
        rawOdomDriftCm: 0.5,
      }))
    );
    onLogEvent('[Navigation] Workbench reset to Row 1 start pose inside FieldBoundaryGuard margin.');
  };

  const [customScenarioPresets, setCustomScenarioPresets] = useState<ScenarioPreset[]>(() => {
    try {
      const raw = window.localStorage.getItem(SCENARIO_PRESETS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is ScenarioPreset =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              Array.isArray(item.obstacles2D) &&
              Array.isArray(item.staticBarriers) &&
              Array.isArray(item.fleetRobots) &&
              item.heroPose &&
              item.weather
          )
      );
    } catch {
      return [];
    }
  });
  const [activeScenarioPresetId, setActiveScenarioPresetId] = useState<string | null>(null);

  const persistCustomScenarioPresets = useCallback((next: ScenarioPreset[]) => {
    try {
      window.localStorage.setItem(SCENARIO_PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota restrictions
    }
  }, []);

  const allScenarioPresets = useMemo(
    () => [...customScenarioPresets, ...BUILT_IN_SCENARIO_PRESETS],
    [customScenarioPresets]
  );

  const captureLiveScenarioPayload = useCallback((): Omit<
    ScenarioPreset,
    'id' | 'name' | 'description' | 'builtIn' | 'updatedAt'
  > => {
    const s = simRef.current;
    const snap = fleetSim.getSnapshot();
    const fleetRobots: ScenarioRobotPoseRecord[] = snap.nodes.map((n) => ({
      deviceId: n.device_id,
      role: n.role,
      xM: Number(n.payload.world_pose.x_m.toFixed(2)),
      zM: Number(n.payload.world_pose.z_m.toFixed(2)),
      headingRad: Number(n.payload.world_pose.heading_rad.toFixed(2)),
      tool: n.tool,
      commandMode: n.command_mode,
      userSpawned: n.payload.user_spawned,
    }));

    return {
      obstacles2D: obstacles.map((obs) => ({
        id: obs.id,
        x: Number(obs.x.toFixed(2)),
        y: Number(obs.y.toFixed(2)),
        r: Number(obs.r.toFixed(2)),
      })),
      staticBarriers: fleetSim.getStaticBarriers(),
      heroPose: {
        x: Number(s.x.toFixed(2)),
        y: Number(s.y.toFixed(2)),
        yaw: Number(s.yaw.toFixed(3)),
        rowIdx: s.rowIdx,
        dir: s.dir >= 0 ? 1 : -1,
        speedLimit,
        stanleyGain,
        rowWidthCm,
      },
      fleetRobots,
      coordinationMode,
      weather: { ...weatherConfig },
      dynamicObstaclesEnabled: snap.dynamic_obstacles_enabled,
    };
  }, [coordinationMode, fleetSim, obstacles, rowWidthCm, speedLimit, stanleyGain, weatherConfig]);

  const handleSaveNewScenarioPreset = useCallback(
    (name: string, description: string) => {
      const payload = captureLiveScenarioPayload();
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const created: ScenarioPreset = {
        id: `scenario_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        description,
        builtIn: false,
        updatedAt: nowLabel,
        ...payload,
      };
      setCustomScenarioPresets((prev) => {
        const next = [created, ...prev];
        persistCustomScenarioPresets(next);
        return next;
      });
      setActiveScenarioPresetId(created.id);
      onLogEvent(
        `[Scenario Preset] Saved "${name}" (${payload.obstacles2D.length} 2D obs, ${payload.staticBarriers.length} barriers, ${payload.fleetRobots.filter((r) => r.role === 'weeding').length} weeding bots).`
      );
    },
    [captureLiveScenarioPayload, onLogEvent, persistCustomScenarioPresets]
  );

  const handleOverwriteScenarioPreset = useCallback(
    (presetId: string) => {
      const payload = captureLiveScenarioPayload();
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      let targetName = '';
      setCustomScenarioPresets((prev) => {
        const next = prev.map((p) => {
          if (p.id !== presetId) return p;
          targetName = p.name;
          return {
            ...p,
            updatedAt: nowLabel,
            ...payload,
          };
        });
        persistCustomScenarioPresets(next);
        return next;
      });
      setActiveScenarioPresetId(presetId);
      if (targetName) {
        onLogEvent(`[Scenario Preset] Updated "${targetName}" from live workbench state.`);
      }
    },
    [captureLiveScenarioPayload, onLogEvent, persistCustomScenarioPresets]
  );

  const handleDeleteScenarioPreset = useCallback(
    (presetId: string) => {
      let deletedName = '';
      setCustomScenarioPresets((prev) => {
        const target = prev.find((p) => p.id === presetId);
        if (target) deletedName = target.name;
        const next = prev.filter((p) => p.id !== presetId);
        persistCustomScenarioPresets(next);
        return next;
      });
      setActiveScenarioPresetId((prev) => (prev === presetId ? null : prev));
      if (deletedName) {
        onLogEvent(`[Scenario Preset] Deleted saved preset "${deletedName}".`);
      }
    },
    [onLogEvent, persistCustomScenarioPresets]
  );

  const handleLoadScenarioPreset = useCallback(
    (preset: ScenarioPreset) => {
      const rw = preset.heroPose.rowWidthCm / 100;
      const clampedRowIdx = Math.max(0, Math.min(NUM_ROWS - 1, preset.heroPose.rowIdx));
      const dir: 1 | -1 = preset.heroPose.dir >= 0 ? 1 : -1;
      const clampedX = Math.max(ROW_START_X, Math.min(ROW_END_X, preset.heroPose.x));
      const centerY = rowCenterY(clampedRowIdx, rw);
      const latErrM = preset.heroPose.y - centerY;
      const targetHeading = dir > 0 ? 0 : Math.PI;
      const headErrRad = Math.atan2(
        Math.sin(preset.heroPose.yaw - targetHeading),
        Math.cos(preset.heroPose.yaw - targetHeading)
      );
      const distToFurrowEndM = Math.max(
        0,
        dir > 0 ? ROW_END_X - clampedX : clampedX - ROW_START_X
      );

      setSensorFaultInjected(false);
      setFaultReason(null);
      setRunning(false);
      setMissionStarted(false);
      setSpeedLimit(preset.heroPose.speedLimit);
      setStanleyGain(preset.heroPose.stanleyGain);
      setRowWidthCm(preset.heroPose.rowWidthCm);
      setObstacles(preset.obstacles2D.map((o) => ({ ...o })));

      const newTargets = makeInitialHookTargets(rw);
      simRef.current = {
        x: clampedX,
        y: preset.heroPose.y,
        yaw: preset.heroPose.yaw,
        rawX: clampedX,
        rawY: preset.heroPose.y,
        rawYaw: preset.heroPose.yaw,
        ekfPath: [{ x: clampedX, y: preset.heroPose.y }],
        rawPath: [{ x: clampedX, y: preset.heroPose.y }],
        rowIdx: clampedRowIdx,
        dir,
        rowProgress: Array.from({ length: NUM_ROWS }, () => 0),
        phase: 'FOLLOW_CROP_ROW',
        phaseTimer: 0,
        turnWaypoints: [],
        turnWpIdx: 0,
        targets: newTargets,
        activeTargetId: null,
        simSeconds: 0,
        elapsedWallSec: 0,
        lastTelemetrySync: 0,
        lastChartSync: 0,
        latErrM,
        headErrRad,
        rowEndConf: 0,
        distToFurrowEndM,
        slipResidualCm: 0.6,
        collisionState: 'CLEAR',
        cmdVx: preset.heroPose.speedLimit,
        cmdWz: 0,
        boundaryOk: true,
        batteryPct: 84,
        resumeContext: null,
        dockStage: null,
      };

      syncVisionTracker(latErrM, headErrRad);
      setRowEndSnapshot(rowEndServiceRef.current.reset());
      turnTrackerRef.current.active = false;
      turnTrackerRef.current.turnCounter = 0;
      turnTrackerRef.current.samples = [];
      turnTrackerRef.current.latestTelemetry = INITIAL_LIVE_TURN_TELEMETRY;
      setLiveTurnTelemetry(INITIAL_LIVE_TURN_TELEMETRY);
      setTurnSamples([]);
      setCompletedTurns([]);

      setTelemetry({
        phase: 'FOLLOW_CROP_ROW',
        currentRow: clampedRowIdx + 1,
        x: clampedX,
        y: preset.heroPose.y,
        yawDeg: Number((((preset.heroPose.yaw * 180) / Math.PI) % 360).toFixed(1)),
        rowEndConf: 0,
        ekfDriftCm: 0.8,
        rawOdomDriftCm: 1.2,
        slipResidualCm: 0.6,
        collisionState: 'CLEAR',
        coveragePct: 0,
        completedRows: 0,
        rowProgress: Array.from({ length: NUM_ROWS }, () => 0),
        elapsedWallSec: 0,
        hooksServiced: 0,
        totalHooks: newTargets.length,
        cmdVx: preset.heroPose.speedLimit,
        cmdWz: 0,
        boundaryOk: true,
        batteryPct: 84,
      });

      setHistory(
        Array.from({ length: 24 }, (_, idx) => ({
          t: `-${24 - idx}s`,
          latErrorCm: Number((Math.abs(latErrM) * 100).toFixed(1)),
          ekfDriftCm: 0.5,
          rawOdomDriftCm: 0.5,
        }))
      );

      fleetSim.applyScenarioState(
        {
          barriers: preset.staticBarriers,
          robots: preset.fleetRobots,
          coordinationMode: preset.coordinationMode,
          weather: preset.weather,
          dynamicObstaclesEnabled: Boolean(preset.dynamicObstaclesEnabled),
        },
        preset.name
      );
      setWeatherConfig(fleetSim.getWeatherConditions());
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      setActiveScenarioPresetId(preset.id);

      const impact = computeWeatherPathfindingImpact(preset.weather);
      onLogEvent(
        `[Scenario Preset] Loaded "${preset.name}" — ${preset.obstacles2D.length} 2D obstacles, ${preset.staticBarriers.length} grid barriers, ${preset.fleetRobots.filter((r) => r.role === 'weeding').length} weeding bots (${preset.coordinationMode.toUpperCase()}), dyn obstacles ${preset.dynamicObstaclesEnabled ? 'ON' : 'OFF'}, ${preset.weather.enabled ? `${preset.weather.windSpeedKmh} km/h wind & ${preset.weather.rainIntensityPct}% rain (${impact.pathfindingEfficiencyPct}% eff)` : 'weather disabled'}.`
      );
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent, syncVisionTracker]
  );

  const injectSensorMinusOneFault = () => {
    setSensorFaultInjected(true);
    setFaultReason('OBSTACLE_SENSOR_FAULT (-1 invalid reading)');
    simRef.current.phase = 'FAULT';
    simRef.current.cmdVx = 0;
    simRef.current.cmdWz = 0;
    onLogEvent(
      '[NAV-05] Injected ultrasonic/ToF -1 reading -> Immediate SENSOR_FAULT halt. Plain Resume locked until Validate & Recover.'
    );
  };

  const injectSoilSlip = () => {
    const s = simRef.current;
    const rw = rowWidthCm / 100;
    const sideShift = (Math.random() > 0.5 ? 1 : -1) * 0.14;
    const yawKick = (Math.random() > 0.5 ? 1 : -1) * 0.22;
    s.y += sideShift;
    s.yaw += yawKick;
    s.rawYaw -= yawKick * 0.7;
    const targetRowY = rowCenterY(s.rowIdx, rw);
    const targetRowYaw = s.dir > 0 ? 0 : Math.PI;
    const newLat = (s.y - targetRowY) * (s.dir > 0 ? -1 : 1);
    const newHead = Math.atan2(Math.sin(s.yaw - targetRowYaw), Math.cos(s.yaw - targetRowYaw));
    s.latErrM = newLat;
    s.headErrRad = newHead;
    syncVisionTracker(newLat, newHead);
    s.slipResidualCm = Number((s.slipResidualCm + 13.4).toFixed(1));
    if (s.slipResidualCm > 12.0) {
      setFaultReason(`SLIP_RESIDUAL_FAULT (${s.slipResidualCm.toFixed(1)} cm > 12.0 cm limit)`);
      s.phase = 'FAULT';
      s.cmdVx = 0;
      s.cmdWz = 0;
      onLogEvent(
        `[NAV-03/10] Wheel slip residual ${s.slipResidualCm.toFixed(1)} cm exceeded 12.0 cm threshold -> Entered FAULT. Landmark re-localization required.`
      );
    } else {
      onLogEvent(
        `[Disturbance] Soil slip (${(sideShift * 100).toFixed(1)} cm lateral). Fused IMU+Visual servoing compensating.`
      );
    }
  };

  const hydrateFromPiStatus = useCallback((status: MissionControlStatus) => {
    if (status.mode !== 'pi_live' || !status.raw) return;
    const piBody = status.raw.status as Record<string, any> | undefined;
    if (!piBody || typeof piBody !== 'object') return;

    const pose = piBody.pose_measured as Record<string, any> | undefined;
    const hw = piBody.hardware as Record<string, any> | undefined;
    const rowProg = piBody.row_progress as Record<string, any> | undefined;
    const cov = piBody.coverage as Record<string, any> | undefined;
    const s = simRef.current;

    if (pose && typeof pose.x_cm === 'number' && typeof pose.y_cm === 'number') {
      const nextX = pose.x_cm / 100;
      const nextY = pose.y_cm / 100;
      const nextYaw = ((typeof pose.heading_deg === 'number' ? pose.heading_deg : 0) * Math.PI) / 180;
      const moved = Math.hypot(nextX - s.x, nextY - s.y);
      s.x = nextX;
      s.y = nextY;
      s.yaw = nextYaw;
      s.rawX = nextX;
      s.rawY = nextY;
      s.rawYaw = nextYaw;
      if (moved > 0.005 || s.ekfPath.length === 0) {
        s.ekfPath = [...s.ekfPath.slice(-300), { x: nextX, y: nextY }];
      }
      if (typeof pose.slip_residual_cm === 'number') {
        s.slipResidualCm = pose.slip_residual_cm;
      }
    }

    const piStateStr = String(piBody.state || 'IDLE').toUpperCase();
    const mappedPhase: MissionPhase =
      piStateStr === 'ESTOP' || piStateStr === 'ESTOP_HALTED'
        ? 'ESTOP_HALTED'
        : piStateStr === 'FAULT'
        ? 'FAULT'
        : piStateStr === 'OBSTACLE_HOLD'
        ? 'OBSTACLE_HOLD'
        : piStateStr === 'HEADLAND_TURN'
        ? 'NAV2_HEADLAND_TURN'
        : piStateStr === 'DONE'
        ? 'MISSION_COMPLETE'
        : piStateStr === 'PAUSED' || piStateStr === 'IDLE'
        ? 'PAUSED'
        : 'FOLLOW_CROP_ROW';
    s.phase = mappedPhase;

    const distMm = typeof hw?.distance_mm === 'number' ? hw.distance_mm : -1;
    s.collisionState =
      distMm < 0 ? 'SENSOR_FAULT' : distMm <= 350 ? 'STOP' : distMm <= 700 ? 'SLOWDOWN' : 'CLEAR';
    if (typeof hw?.visual_row_end_conf === 'number') {
      s.rowEndConf = hw.visual_row_end_conf;
    }
    if (typeof hw?.visual_lateral_error_m === 'number') {
      s.latErrM = hw.visual_lateral_error_m;
    }
    if (typeof hw?.visual_heading_error_rad === 'number') {
      s.headErrRad = hw.visual_heading_error_rad;
    }

    const currentRowIdx =
      typeof rowProg?.current_row === 'number'
        ? Math.max(0, Math.min(NUM_ROWS - 1, rowProg.current_row))
        : s.rowIdx;
    s.rowIdx = currentRowIdx;

    const covPct = typeof cov?.coverage_pct === 'number' ? cov.coverage_pct : 0;
    const completedRows = typeof cov?.completed_rows === 'number' ? cov.completed_rows : 0;
    const activeMission = Boolean(piBody.mission_active);
    setMissionStarted(activeMission || piStateStr === 'PAUSED');
    setRunning(activeMission);
    if (typeof piBody.fault_reason === 'string' && piBody.fault_reason) {
      setFaultReason(piBody.fault_reason);
    } else if (piStateStr !== 'FAULT' && piStateStr !== 'ESTOP') {
      setFaultReason(null);
    }

    setTelemetry((prev) => ({
      ...prev,
      phase: mappedPhase,
      currentRow: currentRowIdx + 1,
      x: s.x,
      y: s.y,
      yawDeg: (s.yaw * 180) / Math.PI,
      rowEndConf: s.rowEndConf,
      slipResidualCm: s.slipResidualCm,
      collisionState: s.collisionState,
      coveragePct: covPct,
      completedRows,
      cmdVx: activeMission ? speedLimit : 0,
      cmdWz: 0,
      boundaryOk: s.boundaryOk,
    }));
  }, [speedLimit]);

  const refreshPiStatus = useCallback(async () => {
    setPiStatusLoading(true);
    const status = await missionControlService.getStatus();
    setPiStatus(status);
    hydrateFromPiStatus(status);
    setPiStatusLoading(false);
    return status;
  }, [hydrateFromPiStatus]);

  useEffect(() => {
    void refreshPiStatus();
  }, [refreshPiStatus]);

  // In Pi Live mode, poll real encoder/IMU pose & state from the Raspberry Pi at ~2.5 Hz (zero simulated motion!)
  useEffect(() => {
    if (!isPiLive) return;
    let active = true;
    const id = window.setInterval(async () => {
      const status = await missionControlService.getStatus();
      if (!active) return;
      setPiStatus(status);
      hydrateFromPiStatus(status);
    }, 400);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [isPiLive, hydrateFromPiStatus]);

  const persistMissionBriefing = useCallback((next: MissionBriefingObjectives) => {
    setMissionBriefing(next);
    missionBriefingRef.current = next;
    try {
      window.localStorage.setItem(MISSION_BRIEFING_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota restrictions
    }
  }, []);

  const executeMissionStart = useCallback(
    async (briefingOverride?: MissionBriefingObjectives) => {
      if (estopActive || faultReason !== null || sensorFaultInjected || missionCmdBusy) return;
      const activeBriefing = briefingOverride ?? missionBriefingRef.current;
      const effectiveNavOnly =
        activeBriefing.targetWeedEnabled ? false : missionMode === 'nav_only';

      setMissionCmdBusy(true);
      const result = await missionControlService.startMission({
        source_type: 'live_capture',
        nav_only: effectiveNavOnly,
        operator_confirmed: true,
        start_row: 1,
        end_row: NUM_ROWS,
        speed_limit_mps: speedLimit,
      });
      setLastMissionCmd(result);
      setMissionCmdBusy(false);

      if (result.piExecuted && !result.ok) {
        setRunning(false);
        onLogEvent(
          `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.start} rejected (HTTP ${result.httpStatus}): ${
            result.blockers.length > 0 ? result.blockers.join(', ') : result.detail
          }`
        );
        void refreshPiStatus();
        return;
      }

      briefingOutcomeRef.current = 'active';
      setBriefingOutcome('active');

      if (result.piExecuted && result.ok) {
        // Pi Live Mode: DO NOT start local physics simulation — let live Pi encoder/IMU telemetry drive the map!
        setMissionStarted(true);
        setRunning(true);
        onLogEvent(
          `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.start} accepted (HTTP ${result.httpStatus}, nav_only=${effectiveNavOnly}, state=${
            result.state ?? 'NAVIGATING_ROW'
          }) — tracking measured Pi pose.`
        );
        void refreshPiStatus();
      } else {
        if (simRef.current.phase === 'MISSION_COMPLETE') {
          simRef.current.rowIdx = 0;
          simRef.current.dir = 1;
          simRef.current.rowProgress = [0, 0, 0, 0];
          simRef.current.elapsedWallSec = 0;
          simRef.current.phase = 'FOLLOW_CROP_ROW';
        }
        setMissionStarted(true);
        setRunning(true);
        onLogEvent(
          `[Mission Briefing] "${activeBriefing.missionTitle}" started (Target Area: ${
            activeBriefing.targetAreaEnabled ? `${activeBriefing.targetAreaPct}%` : 'Off'
          }, Max Time: ${
            activeBriefing.maxDurationEnabled
              ? formatBriefingDuration(activeBriefing.maxDurationSec)
              : 'Off'
          }, Weed Target: ${
            activeBriefing.targetWeedEnabled ? activeBriefing.targetWeedCount : 'Off'
          }).`
        );
      }
    },
    [
      estopActive,
      faultReason,
      sensorFaultInjected,
      missionCmdBusy,
      missionMode,
      speedLimit,
      onLogEvent,
      refreshPiStatus,
    ]
  );

  const handleOpenBriefingModal = useCallback(
    (intent: 'configure' | 'start_mission' = 'configure') => {
      setBriefingLaunchIntent(intent);
      setBriefingModalOpen(true);
    },
    []
  );

  const handleMissionStart = useCallback(async () => {
    if (estopActive || faultReason !== null || sensorFaultInjected || missionCmdBusy) return;
    if (missionBriefingRef.current.requireBriefingBeforeStart && !briefingConfirmedForRun) {
      setBriefingLaunchIntent('start_mission');
      setBriefingModalOpen(true);
      onLogEvent(
        `[Mission Briefing] Opened pre-start briefing for "${missionBriefingRef.current.missionTitle}" — confirm objectives to launch.`
      );
      return;
    }
    await executeMissionStart();
  }, [
    briefingConfirmedForRun,
    estopActive,
    executeMissionStart,
    faultReason,
    missionCmdBusy,
    onLogEvent,
    sensorFaultInjected,
  ]);

  const handleSaveBriefingOnly = useCallback(
    (next: MissionBriefingObjectives) => {
      persistMissionBriefing(next);
      setBriefingConfirmedForRun(true);
      setBriefingModalOpen(false);
      if (next.targetWeedEnabled && missionMode === 'nav_only') {
        setMissionMode('treatment_hook');
      }
      if (!running || simRef.current.targets.every((t) => !t.serviced)) {
        const nextTargets = makeInitialHookTargets(
          rowWidthCm / 100,
          next.targetWeedEnabled ? next.targetWeedCount : 12
        );
        simRef.current.targets = nextTargets;
        setTelemetry((prev) => ({
          ...prev,
          hooksServiced: 0,
          totalHooks: nextTargets.length,
        }));
      }
      onLogEvent(
        `[Mission Briefing] Saved "${next.missionTitle}" (${
          next.targetAreaEnabled ? `${next.targetAreaPct}% area` : 'Area off'
        } · ${
          next.maxDurationEnabled ? `${formatBriefingDuration(next.maxDurationSec)} max` : 'No time limit'
        } · ${next.targetWeedEnabled ? `${next.targetWeedCount} weeds` : 'Weeds off'}).`
      );
    },
    [missionMode, onLogEvent, persistMissionBriefing, rowWidthCm, running]
  );

  const handleConfirmBriefingAndStart = useCallback(
    (next: MissionBriefingObjectives, options: { resetRun: boolean }) => {
      persistMissionBriefing(next);
      setBriefingConfirmedForRun(true);
      setBriefingModalOpen(false);

      if (next.targetWeedEnabled && missionMode === 'nav_only') {
        setMissionMode('treatment_hook');
        onLogEvent(
          `[Mission Briefing] Switched to Treatment Hook mode so ${next.targetWeedCount} weed targets are serviced during the run.`
        );
      }

      const desiredCount = next.targetWeedEnabled ? next.targetWeedCount : 12;
      if (options.resetRun) {
        resetSimulation(rowWidthCm, desiredCount, true);
      } else if (simRef.current.targets.every((t) => !t.serviced)) {
        const nextTargets = makeInitialHookTargets(rowWidthCm / 100, desiredCount);
        simRef.current.targets = nextTargets;
        setTelemetry((prev) => ({
          ...prev,
          hooksServiced: 0,
          totalHooks: nextTargets.length,
        }));
      }

      void executeMissionStart(next);
    },
    [executeMissionStart, missionMode, onLogEvent, persistMissionBriefing, resetSimulation, rowWidthCm]
  );

  const handleMissionPause = useCallback(async () => {
    if (missionCmdBusy) return;
    setMissionCmdBusy(true);
    const result = await missionControlService.pauseMission();
    setLastMissionCmd(result);
    setMissionCmdBusy(false);

    setRunning(false);
    simRef.current.cmdVx = 0;
    simRef.current.cmdWz = 0;

    if (result.piExecuted && result.ok) {
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.pause} accepted (HTTP ${result.httpStatus}, state=${
          result.state ?? 'PAUSED'
        }) — checkpoint recorded on Pi.`
      );
      void refreshPiStatus();
    } else if (result.piExecuted && !result.ok) {
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.pause} returned HTTP ${result.httpStatus}: ${result.detail}`
      );
      void refreshPiStatus();
    } else {
      onLogEvent(
        `[Sim Only] POST ${MISSION_CONTROL_ENDPOINTS.pause} returned HTTP ${result.httpStatus} (PI_ROBOT_URL unset) — local simulation paused with zero velocity.`
      );
    }
  }, [missionCmdBusy, onLogEvent, refreshPiStatus]);

  const handleMissionResume = useCallback(async () => {
    if (estopActive || faultReason !== null || sensorFaultInjected || missionCmdBusy) return;
    setMissionCmdBusy(true);
    const result = await missionControlService.resumeMission();
    setLastMissionCmd(result);
    setMissionCmdBusy(false);

    if (result.piExecuted && !result.ok) {
      setRunning(false);
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.resume} rejected (HTTP ${result.httpStatus}): ${result.detail}`
      );
      void refreshPiStatus();
      return;
    }

    setMissionStarted(true);
    setRunning(true);

    if (result.piExecuted && result.ok) {
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.resume} accepted (HTTP ${result.httpStatus}, state=${
          result.state ?? 'FOLLOW_ROW'
        }).`
      );
      void refreshPiStatus();
    } else {
      onLogEvent(
        `[Sim Only] POST ${MISSION_CONTROL_ENDPOINTS.resume} returned HTTP ${result.httpStatus} (PI_ROBOT_URL unset) — local simulation resumed.`
      );
    }
  }, [
    estopActive,
    faultReason,
    sensorFaultInjected,
    missionCmdBusy,
    onLogEvent,
    refreshPiStatus,
  ]);

  const handleMissionStop = useCallback(async () => {
    if (missionCmdBusy) return;
    setMissionCmdBusy(true);
    const result = await missionControlService.stopMission();
    setLastMissionCmd(result);
    setMissionCmdBusy(false);

    setRunning(false);
    setMissionStarted(false);
    setBriefingConfirmedForRun(false);
    briefingOutcomeRef.current = 'idle';
    setBriefingOutcome('idle');
    simRef.current.cmdVx = 0;
    simRef.current.cmdWz = 0;

    if (result.piExecuted && result.ackVerified) {
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.stop} verified (HTTP ${result.httpStatus}) — ${result.detail}`
      );
      void refreshPiStatus();
    } else if (result.piExecuted) {
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.stop} UNVERIFIED (HTTP ${result.httpStatus}) — ${result.detail}`
      );
      void refreshPiStatus();
    } else {
      onLogEvent(
        `[Sim Only] POST ${MISSION_CONTROL_ENDPOINTS.stop} returned HTTP ${result.httpStatus} (PI_ROBOT_URL unset) — local simulation stopped; no physical hardware command sent.`
      );
    }
  }, [missionCmdBusy, onLogEvent, refreshPiStatus]);

  const recoverFromFault = async () => {
    const s = simRef.current;
    const rw = rowWidthCm / 100;

    if (piStatus?.configured) {
      setMissionCmdBusy(true);
      const result = await missionControlService.recoverMission({
        operator_confirmed: true,
        relocalize_pose: [
          Number((s.x * 100).toFixed(1)),
          Number((rowCenterY(s.rowIdx, rw) * 100).toFixed(1)),
          Number((((s.dir > 0 ? 0 : Math.PI) * 180) / Math.PI).toFixed(1)),
        ],
      });
      setLastMissionCmd(result);
      setMissionCmdBusy(false);
      if (!result.ok) {
        onLogEvent(
          `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.recover} rejected (HTTP ${result.httpStatus}): ${result.detail}`
        );
        void refreshPiStatus();
        return;
      }
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.recover} verified (HTTP ${result.httpStatus}) — Pi controller recovered.`
      );
      void refreshPiStatus();
    }

    setSensorFaultInjected(false);
    setFaultReason(null);
    s.slipResidualCm = 0.5;
    s.y = rowCenterY(s.rowIdx, rw);
    s.yaw = s.dir > 0 ? 0 : Math.PI;
    s.rawX = s.x;
    s.rawY = s.y;
    s.rawYaw = s.yaw;
    s.latErrM = 0;
    s.headErrRad = 0;
    syncVisionTracker(0, 0);
    s.collisionState = 'CLEAR';
    s.phase = 'FOLLOW_CROP_ROW';
    setMissionStarted(true);
    setRunning(true);
    onLogEvent(
      `[NAV-10] Explicit recover() succeeded: Obstacle sensor validated + ArUco/RTK landmark pose re-localized on Row ${s.rowIdx + 1}.`
    );
  };

  const toggleSampleObstacle = () => {
    if (obstacles.length > 0) {
      setObstacles([]);
      onLogEvent('[NAV-09] Cleared unknown field obstacle. Releasing OBSTACLE_HOLD safely.');
      return;
    }
    const s = simRef.current;
    const obsX = Math.max(ROW_START_X + 0.5, Math.min(ROW_END_X - 0.5, s.x + Math.cos(s.yaw) * 0.85));
    const obsY = s.y + Math.sin(s.yaw) * 0.15;
    setObstacles([{ id: Date.now(), x: obsX, y: obsY, r: 0.13 }]);
    onLogEvent(
      `[NAV-09] Placed unknown obstacle ahead at (${obsX.toFixed(2)} m, ${obsY.toFixed(2)} m) -> Rover will enter safe OBSTACLE_HOLD.`
    );
  };

  const saveMissionCheckpoint = () => {
    const s = simRef.current;
    const avgCov = (s.rowProgress.reduce((a, b) => a + b, 0) / NUM_ROWS) * 100;
    const snap: SavedCheckpoint = {
      rowIdx: s.rowIdx,
      dir: s.dir,
      x: s.x,
      y: s.y,
      yaw: s.yaw,
      rowProgress: [...s.rowProgress],
      coveragePct: avgCov,
      savedAt: new Date().toLocaleTimeString(),
    };
    setCheckpoint(snap);
    onLogEvent(
      `[NAV-12] Saved atomic checkpoint (Row ${snap.rowIdx + 1}, verified coverage ${snap.coveragePct.toFixed(1)}%).`
    );
  };

  const restoreMissionCheckpoint = () => {
    if (!checkpoint) return;
    const s = simRef.current;
    setSensorFaultInjected(false);
    setFaultReason(null);
    s.rowIdx = checkpoint.rowIdx;
    s.dir = checkpoint.dir;
    s.x = checkpoint.x;
    s.y = checkpoint.y;
    s.yaw = checkpoint.yaw;
    s.rawX = checkpoint.x;
    s.rawY = checkpoint.y;
    s.rawYaw = checkpoint.yaw;
    s.rowProgress = [...checkpoint.rowProgress];
    s.phase = 'FOLLOW_CROP_ROW';
    s.turnWaypoints = [];
    s.ekfPath = [{ x: checkpoint.x, y: checkpoint.y }];
    s.rawPath = [{ x: checkpoint.x, y: checkpoint.y }];
    setRowEndSnapshot(rowEndServiceRef.current.reset());
    setRunning(true);
    onLogEvent(
      `[NAV-12] Resumed mission from checkpoint (${checkpoint.savedAt}) at Row ${checkpoint.rowIdx + 1} (${checkpoint.coveragePct.toFixed(1)}% covered).`
    );
  };

  const handleAddWaypoint = useCallback(
    (x: number, y: number, treatWeed: boolean, label?: string) => {
      setWaypoints((prev) => {
        const nextNum = prev.length + 1;
        const wp: FieldWaypoint = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          x,
          y,
          label: label || `WP ${nextNum}${treatWeed ? ' (Weed Clear)' : ' (Transit)'}`,
          treatWeed,
          visited: false,
        };
        return [...prev, wp];
      });
      onLogEvent(
        `[Waypoint Editor] Added coordinate (${x.toFixed(2)} m, ${y.toFixed(2)} m) · ${
          treatWeed ? 'Weed-Clear Stop' : 'Transit Point'
        }.`
      );
    },
    [onLogEvent]
  );

  const handleUpdateWaypoint = useCallback(
    (id: number, patch: Partial<Omit<FieldWaypoint, 'id'>>) => {
      setWaypoints((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    },
    []
  );

  const handleRemoveWaypoint = useCallback((id: number) => {
    setWaypoints((prev) => prev.filter((w) => w.id !== id));
    setActiveWaypointIdx(0);
  }, []);

  const handleMoveWaypoint = useCallback((index: number, delta: -1 | 1) => {
    setWaypoints((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const handleClearWaypoints = useCallback(() => {
    setWaypoints([]);
    setActiveWaypointIdx(0);
    onLogEvent('[Waypoint Editor] Cleared all custom waypoints.');
  }, [onLogEvent]);

  const handleLoadWaypointPreset = useCallback(
    (preset: 'weed_cycle' | 'corner_check' | 'spot_hotspots') => {
      const pts = makePresetWaypoints(preset, rowWidthCm / 100);
      setWaypoints(pts);
      setActiveWaypointIdx(0);
      onLogEvent(`[Waypoint Editor] Loaded "${preset}" preset (${pts.length} waypoints).`);
    },
    [rowWidthCm, onLogEvent]
  );

  const handleRunWaypointCycle = useCallback(() => {
    if (estopActive || faultReason !== null || sensorFaultInjected) return;
    if (waypointsRef.current.length === 0) return;
    setWaypoints((prev) => prev.map((w) => ({ ...w, visited: false })));
    setActiveWaypointIdx(0);
    activeWpIdxRef.current = 0;
    setNavRouteMode('waypoints');
    navRouteModeRef.current = 'waypoints';
    setMissionMode('treatment_hook');
    simRef.current.phase = 'FOLLOW_CROP_ROW';
    simRef.current.phaseTimer = 0;
    simRef.current.elapsedWallSec = 0;
    setMissionStarted(true);
    setRunning(true);
    onLogEvent(
      `[Waypoint Cycle] Dispatched ${waypointsRef.current.length} custom coordinates for autonomous weed-clearing cycle.`
    );
  }, [estopActive, faultReason, sensorFaultInjected, onLogEvent]);

  const handleMovePendingField = useCallback(
    (fieldId: CropFieldId, delta: -1 | 1) => {
      setFieldQueue((prev) => {
        const activeAndDone = prev.filter((q) => q.status !== 'pending');
        const pending = prev.filter((q) => q.status === 'pending');
        const idx = pending.findIndex((q) => q.fieldId === fieldId);
        const targetIdx = idx + delta;
        if (idx < 0 || targetIdx < 0 || targetIdx >= pending.length) return prev;

        const reordered = [...pending];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(targetIdx, 0, moved);

        onLogEvent(
          `[Mission Queue] Moved ${moved.fieldCode} ${moved.name} to Pending Priority #${
            targetIdx + 1
          }.`
        );

        const active = activeAndDone.filter((q) => q.status === 'active');
        const completed = activeAndDone.filter((q) => q.status === 'completed');
        return [...active, ...reordered, ...completed];
      });
    },
    [onLogEvent]
  );

  const handlePromotePendingToNext = useCallback(
    (fieldId: CropFieldId) => {
      setFieldQueue((prev) => {
        const pending = prev.filter((q) => q.status === 'pending');
        const idx = pending.findIndex((q) => q.fieldId === fieldId);
        if (idx <= 0) return prev;

        const reordered = [...pending];
        const [moved] = reordered.splice(idx, 1);
        reordered.unshift(moved);

        onLogEvent(
          `[Mission Queue] Promoted ${moved.fieldCode} ${moved.name} to Priority #1 (Next Autonomous Operation).`
        );

        const active = prev.filter((q) => q.status === 'active');
        const completed = prev.filter((q) => q.status === 'completed');
        return [...active, ...reordered, ...completed];
      });
    },
    [onLogEvent]
  );

  const handleReorderPendingFields = useCallback(
    (sourceFieldId: CropFieldId, targetFieldId: CropFieldId) => {
      if (sourceFieldId === targetFieldId) return;
      setFieldQueue((prev) => {
        const pending = prev.filter((q) => q.status === 'pending');
        const srcIdx = pending.findIndex((q) => q.fieldId === sourceFieldId);
        const dstIdx = pending.findIndex((q) => q.fieldId === targetFieldId);
        if (srcIdx < 0 || dstIdx < 0) return prev;

        const reordered = [...pending];
        const [moved] = reordered.splice(srcIdx, 1);
        reordered.splice(dstIdx, 0, moved);

        onLogEvent(
          `[Mission Queue] Reordered ${moved.fieldCode} ${moved.name} to Pending Priority #${
            dstIdx + 1
          }.`
        );

        const active = prev.filter((q) => q.status === 'active');
        const completed = prev.filter((q) => q.status === 'completed');
        return [...active, ...reordered, ...completed];
      });
    },
    [onLogEvent]
  );

  const handleDispatchNextField = useCallback(() => {
    if (estopActive || faultReason !== null || sensorFaultInjected) return;
    const nextField = fieldQueue.find((q) => q.status === 'pending');
    if (!nextField) return;

    setFieldQueue((prev) => {
      const pending = prev.filter((q) => q.status === 'pending');
      if (pending.length === 0) return prev;
      const [promoted, ...restPending] = pending;
      const newlyCompleted = prev
        .filter((q) => q.status === 'active')
        .map((q) => ({ ...q, status: 'completed' as const }));
      const alreadyCompleted = prev.filter((q) => q.status === 'completed');

      return [
        { ...promoted, status: 'active' as const },
        ...restPending,
        ...newlyCompleted,
        ...alreadyCompleted,
      ];
    });

    resetSimulation(nextField.rowSpacingCm);
    setRowWidthCm(nextField.rowSpacingCm);
    setNavRouteMode('rows');
    setMissionStarted(true);
    setRunning(true);
    onLogEvent(
      `[Mission Queue] Dispatched next autonomous field: ${nextField.fieldCode} ${nextField.name} (${nextField.rowSpacingCm} cm rows).`
    );
  }, [fieldQueue, estopActive, faultReason, sensorFaultInjected, onLogEvent, rowWidthCm]);

  const handleResetFieldQueue = useCallback(() => {
    setFieldQueue(makeInitialFieldQueue());
    resetSimulation(60);
    setRowWidthCm(60);
    setMissionStarted(true);
    setRunning(true);
    onLogEvent('[Mission Queue] Reset field priority queue to default F1–F8 order.');
  }, [onLogEvent, rowWidthCm]);

  // Track Firebase Google Auth state for optional cloud persistence
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setCloudAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to real-time Firestore field notes & load saved queue order once signed in
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) {
      cloudNoteIdsRef.current = new Set();
      cloudQueuePrefExistsRef.current = false;
      return;
    }

    const uid = cloudUser.uid;
    const unsubNotes = subscribeFieldNotes(
      uid,
      (remoteNotes, existingIds) => {
        cloudNoteIdsRef.current = existingIds;
        setFieldNotes((prev) => {
          const merged = Object.keys(remoteNotes).length > 0 ? remoteNotes : prev;
          try {
            window.localStorage.setItem('agrirover_field_mission_notes_v1', JSON.stringify(merged));
          } catch {
            // Ignore storage errors
          }
          return merged;
        });
      },
      (err) => {
        onLogEvent(`[Cloud Sync] Unable to read field notes: ${err.message}`);
      }
    );

    void loadMissionQueueOrderCloud(uid)
      .then(({ fieldOrder, exists }) => {
        cloudQueuePrefExistsRef.current = exists;
        if (fieldOrder.length > 0) {
          setFieldQueue((prev) => {
            const activeItem = prev.find((q) => q.status === 'active');
            const completed = prev.filter((q) => q.status === 'completed');
            const pendingById = new Map(
              prev.filter((q) => q.status === 'pending').map((q) => [q.fieldId, q])
            );
            const orderedPending: FieldMissionQueueItem[] = [];
            for (const fid of fieldOrder) {
              const found = pendingById.get(fid);
              if (found) {
                orderedPending.push(found);
                pendingById.delete(fid);
              }
            }
            for (const remaining of pendingById.values()) {
              orderedPending.push(remaining);
            }
            return [...completed, ...(activeItem ? [activeItem] : []), ...orderedPending];
          });
        }
      })
      .catch(() => {
        // Keep local queue order if cloud read fails
      });

    return () => {
      unsubNotes();
    };
  }, [cloudAuthReady, cloudUser, onLogEvent]);

  // Persist pending field priority order to Firestore when signed in
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    const pendingOrder = fieldQueue.filter((q) => q.status === 'pending').map((q) => q.fieldId);
    if (pendingOrder.length === 0) return;
    const uid = cloudUser.uid;
    const timer = window.setTimeout(() => {
      void saveMissionQueueOrderCloud(uid, pendingOrder, cloudQueuePrefExistsRef.current)
        .then(() => {
          cloudQueuePrefExistsRef.current = true;
        })
        .catch(() => {
          // Non-blocking background sync
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [cloudAuthReady, cloudUser, fieldQueue]);

  const handleSignInCloudSync = useCallback(async () => {
    if (cloudSyncBusy) return;
    setCloudSyncBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onLogEvent(
        `[Cloud Sync] Signed in as ${cred.user.email || cred.user.displayName || 'Google account'} — field notes synced.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      onLogEvent(`[Cloud Sync] Sign-in not completed (${msg}). Notes remain saved locally.`);
    } finally {
      setCloudSyncBusy(false);
    }
  }, [cloudSyncBusy, onLogEvent]);

  const handleSignOutCloudSync = useCallback(async () => {
    if (cloudSyncBusy) return;
    setCloudSyncBusy(true);
    try {
      await signOut(auth);
      onLogEvent('[Cloud Sync] Signed out — field notes will save locally in this browser.');
    } finally {
      setCloudSyncBusy(false);
    }
  }, [cloudSyncBusy, onLogEvent]);

  const handleSaveFieldNote = useCallback(
    (fieldId: CropFieldId, text: string) => {
      const trimmed = text.trim().slice(0, 240);
      if (!trimmed) return;
      const updatedAt = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      setFieldNotes((prev) => {
        const next: FieldNotesMap = {
          ...prev,
          [fieldId]: { text: trimmed, updatedAt },
        };
        try {
          window.localStorage.setItem('agrirover_field_mission_notes_v1', JSON.stringify(next));
        } catch {
          // Ignore storage quota / sandbox errors
        }
        return next;
      });
      const fieldMeta = fieldQueue.find((q) => q.fieldId === fieldId);
      const label = fieldMeta ? `${fieldMeta.fieldCode} ${fieldMeta.shortName}` : fieldId;

      if (cloudUser) {
        const existsInCloud = cloudNoteIdsRef.current.has(fieldId);
        void saveFieldNoteCloud(cloudUser.uid, fieldId, trimmed, existsInCloud)
          .then(() => {
            cloudNoteIdsRef.current.add(fieldId);
            onLogEvent(`[Field Note] Saved and synced annotation for ${label}.`);
          })
          .catch(() => {
            onLogEvent(`[Field Note] Saved locally for ${label} (cloud sync retry needed).`);
          });
      } else {
        onLogEvent(`[Field Note] Saved annotation for ${label}.`);
      }
    },
    [cloudUser, fieldQueue, onLogEvent]
  );

  const handleDeleteFieldNote = useCallback(
    (fieldId: CropFieldId) => {
      setFieldNotes((prev) => {
        const next: FieldNotesMap = { ...prev };
        delete next[fieldId];
        try {
          window.localStorage.setItem('agrirover_field_mission_notes_v1', JSON.stringify(next));
        } catch {
          // Ignore storage quota / sandbox errors
        }
        return next;
      });
      const fieldMeta = fieldQueue.find((q) => q.fieldId === fieldId);
      const label = fieldMeta ? `${fieldMeta.fieldCode} ${fieldMeta.shortName}` : fieldId;

      if (cloudUser && cloudNoteIdsRef.current.has(fieldId)) {
        void deleteFieldNoteCloud(cloudUser.uid, fieldId)
          .then(() => {
            cloudNoteIdsRef.current.delete(fieldId);
            onLogEvent(`[Field Note] Removed synced annotation for ${label}.`);
          })
          .catch(() => {
            onLogEvent(`[Field Note] Removed locally for ${label}.`);
          });
      } else {
        onLogEvent(`[Field Note] Removed annotation for ${label}.`);
      }
    },
    [cloudUser, fieldQueue, onLogEvent]
  );

  // Automatically dispatch Priority #1 pending field once the active field completes
  useEffect(() => {
    if (
      telemetry.phase !== 'MISSION_COMPLETE' ||
      navRouteMode !== 'rows' ||
      !running ||
      estopActive ||
      sensorFaultInjected ||
      faultReason !== null
    ) {
      return;
    }
    const nextPending = fieldQueue.find((q) => q.status === 'pending');
    if (!nextPending) return;

    const timerId = window.setTimeout(() => {
      handleDispatchNextField();
    }, 1800);
    return () => window.clearTimeout(timerId);
  }, [
    telemetry.phase,
    navRouteMode,
    running,
    estopActive,
    sensorFaultInjected,
    faultReason,
    fieldQueue,
    handleDispatchNextField,
  ]);

  const triggerFieldRoverManualDock = useCallback(
    (simulateLowBattery = false) => {
      const s = simRef.current;
      if (estopActive || faultReason !== null || sensorFaultInjected) return;
      if (simulateLowBattery) {
        const dropTo = Math.max(4, autoDockThresholdPct - 3);
        s.batteryPct = dropTo;
      }
      if (s.phase !== 'AUTO_DOCK_RETURN' && s.phase !== 'CHARGING_DOCKED') {
        s.resumeContext = {
          rowIdx: s.rowIdx,
          dir: s.dir,
          x: s.x,
          y: s.y,
          yaw: s.yaw,
          phase: s.phase === 'TREATMENT_HOOK_HOLD' ? 'FOLLOW_CROP_ROW' : s.phase,
        };
        s.phase = 'AUTO_DOCK_RETURN';
        s.dockStage = s.x > ROW_START_X - 0.15 ? 'to_headland' : 'to_pad';
      }
      setMissionStarted(true);
      setRunning(true);
      setTelemetry((prev) => ({
        ...prev,
        batteryPct: Number(s.batteryPct.toFixed(1)),
        phase: s.phase,
      }));
      onLogEvent(
        simulateLowBattery
          ? `[CHG-01] Simulated battery drop to ${s.batteryPct.toFixed(1)}% (<${autoDockThresholdPct}% threshold) — rover auto-docking to Charging Station Node.`
          : `[CHG-01] Dispatched rover directly to Battery Charging Station Node (${FIELD_CHARGING_STATION_NODE.x.toFixed(2)}m, ${FIELD_CHARGING_STATION_NODE.y.toFixed(2)}m).`
      );
    },
    [autoDockThresholdPct, estopActive, faultReason, onLogEvent, sensorFaultInjected]
  );

  const handleUpdateWorkbenchBatteryPhysics = useCallback(
    (patch: Partial<BatteryPhysicsConfig>, silentLog = false) => {
      const updated = fleetSim.setBatteryPhysicsConfig(patch, { silentAudit: silentLog });
      setFleetSnapshot(fleetSim.getSnapshot());
      if (!silentLog) {
        onLogEvent(
          `[CHG-01 Physics] Profile ${updated.dischargeProfile} (${updated.dischargeMultiplier.toFixed(2)}x drain) · Degradation ${updated.degradationModel} (${updated.baselineSohPct.toFixed(1)}% SoH, ${updated.internalResistanceMohm} mΩ ESR).`
        );
      }
    },
    [fleetSim, onLogEvent]
  );

  const handleFieldCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = fieldCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;

    const rw = paramsRef.current.rowWidthM;
    const worldW = ROW_END_X + 1.2;
    const worldH = 1.8 + (NUM_ROWS - 1) * rw;
    const wx = Number(Math.max(0.35, Math.min(worldW - 0.35, (px / canvas.width) * worldW)).toFixed(2));
    const wy = Number(Math.max(0.35, Math.min(worldH - 0.35, (py / canvas.height) * worldH)).toFixed(2));

    // Clicking the dedicated Charging Station Node dispatches the rover to dock
    if (
      Math.abs(wx - FIELD_CHARGING_STATION_NODE.x) <= FIELD_CHARGING_STATION_NODE.padHalfW + 0.08 &&
      Math.abs(wy - FIELD_CHARGING_STATION_NODE.y) <= FIELD_CHARGING_STATION_NODE.padHalfH + 0.08
    ) {
      triggerFieldRoverManualDock(false);
      return;
    }

    if (mapClickMode === 'waypoint') {
      handleAddWaypoint(wx, wy, true);
      return;
    }

    const existing = obstacles.find((o) => Math.hypot(o.x - wx, o.y - wy) < 0.35);
    if (existing) {
      setObstacles((prev) => prev.filter((o) => o.id !== existing.id));
      onLogEvent(`[NAV-09] Removed obstacle at (${existing.x.toFixed(2)} m, ${existing.y.toFixed(2)} m).`);
    } else {
      setObstacles((prev) => [...prev, { id: Date.now(), x: wx, y: wy, r: 0.13 }]);
      onLogEvent(`[NAV-09] Placed obstacle at (${wx.toFixed(2)} m, ${wy.toFixed(2)} m).`);
    }
  };

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

    const tick = (now: number) => {
      const dtReal = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const p = paramsRef.current;
      const s = simRef.current;

      // Strict separation: In Pi Live mode, NEVER run local physics simulation!
      // Render field canvas exclusively from measured Pi encoder/IMU telemetry.
      if (p.isPiLive) {
        drawFieldCanvas(fieldCanvasRef.current, s, {
          rowWidthM: p.rowWidthM,
          obstacles: p.obstacles,
          missionMode: p.missionMode,
          waypoints: waypointsRef.current,
          activeWaypointIdx: activeWpIdxRef.current,
          navRouteMode: navRouteModeRef.current,
          autoDockThresholdPct: p.autoDockThresholdPct,
        });
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = dtReal * 2.4;

      if (p.sensorFaultInjected) {
        s.collisionState = 'SENSOR_FAULT';
      } else {
        let minForwardObsDist = 99;
        for (const obs of p.obstacles) {
          const dx = obs.x - s.x;
          const dy = obs.y - s.y;
          const localX = dx * Math.cos(-s.yaw) - dy * Math.sin(-s.yaw);
          const localY = dx * Math.sin(-s.yaw) + dy * Math.cos(-s.yaw);
          if (localX > -0.18 && localX < 0.72 && Math.abs(localY) < 0.28 + obs.r) {
            minForwardObsDist = Math.min(minForwardObsDist, Math.max(0, localX - obs.r));
          }
        }
        if (minForwardObsDist <= 0.34) {
          s.collisionState = 'STOP';
        } else if (minForwardObsDist <= 0.68) {
          s.collisionState = 'SLOWDOWN';
        } else {
          s.collisionState = 'CLEAR';
        }
      }

      const rw = p.rowWidthM;
      const worldW = ROW_END_X + 1.2;
      const worldH = 1.8 + (NUM_ROWS - 1) * rw;
      const marginM = 0.28;
      s.boundaryOk =
        s.x >= marginM && s.x <= worldW - marginM && s.y >= marginM && s.y <= worldH - marginM;

      if (p.estopActive) {
        s.phase = 'ESTOP_HALTED';
        s.cmdVx = 0;
        s.cmdWz = 0;
      } else if (p.faultReason !== null || p.sensorFaultInjected) {
        s.phase = 'FAULT';
        s.cmdVx = 0;
        s.cmdWz = 0;
      } else if (!p.running) {
        s.cmdVx = 0;
        s.cmdWz = 0;
      } else if (s.phase !== 'MISSION_COMPLETE') {
        if (s.phase === 'ESTOP_HALTED' || s.phase === 'PAUSED' || s.phase === 'OBSTACLE_HOLD') {
          s.phase = 'FOLLOW_CROP_ROW';
        }

        s.simSeconds += dt;
        s.elapsedWallSec += dtReal;
        const targetRowY = rowCenterY(s.rowIdx, rw);
        const targetRowYaw = s.dir > 0 ? 0 : Math.PI;

        const latErr = (s.y - targetRowY) * (s.dir > 0 ? -1 : 1);
        const headErr = wrapAngle(s.yaw - targetRowYaw);
        s.latErrM = latErr;
        s.headErrRad = headErr;

        const distToEnd = s.dir > 0 ? ROW_END_X - s.x : s.x - ROW_START_X;
        s.distToFurrowEndM = Math.max(0.15, distToEnd);
        s.rowEndConf = Math.max(0, Math.min(1, 1 - (distToEnd - 0.15) / 0.85));

        let vx = 0;
        let wz = 0;

        // Battery discharge & automatic threshold docking trigger onto CHG-01 node
        const bp = p.batteryPhysics;
        const sohFactor = Math.max(0.5, (p.fleetAvgSohPct ?? bp.baselineSohPct) / 100);
        if (s.phase !== 'CHARGING_DOCKED') {
          const idleDrain = 0.24 * bp.idleHotelMultiplier;
          const driveDrain = Math.abs(s.cmdVx) * 1.35 * bp.dischargeMultiplier;
          const toolDrain = s.phase === 'TREATMENT_HOOK_HOLD' ? 0.95 * bp.toolLoadMultiplier : 0;
          const baseDrain = (idleDrain + driveDrain + toolDrain) / sohFactor;
          s.batteryPct = Math.max(2, s.batteryPct - baseDrain * dt);
          if (
            p.autoDockEnabled &&
            s.batteryPct < p.autoDockThresholdPct &&
            s.phase !== 'AUTO_DOCK_RETURN'
          ) {
            s.resumeContext = {
              rowIdx: s.rowIdx,
              dir: s.dir,
              x: s.x,
              y: s.y,
              yaw: s.yaw,
              phase: s.phase === 'TREATMENT_HOOK_HOLD' ? 'FOLLOW_CROP_ROW' : s.phase,
            };
            s.phase = 'AUTO_DOCK_RETURN';
            s.dockStage = s.x > ROW_START_X - 0.15 ? 'to_headland' : 'to_pad';
            onLogEventRef.current(
              `[CHG-01] Rover battery ${s.batteryPct.toFixed(1)}% dropped below ${p.autoDockThresholdPct}% threshold — auto-docking at Charging Station Node.`
            );
          }
        }

        if (s.collisionState === 'STOP') {
          vx = 0;
          wz = 0;
        } else if (s.phase === 'CHARGING_DOCKED') {
          vx = 0;
          wz = 0;
          s.x += (FIELD_CHARGING_STATION_NODE.x - s.x) * Math.min(1, dt * 4);
          s.y += (FIELD_CHARGING_STATION_NODE.y - s.y) * Math.min(1, dt * 4);
          const yawDiff = wrapAngle(0 - s.yaw);
          s.yaw = wrapAngle(s.yaw + yawDiff * Math.min(1, dt * 4));
          const chargeScale = bp.maxChargeRateScale * (0.72 + 0.28 * sohFactor);
          s.batteryPct = Math.min(100, s.batteryPct + 14.0 * chargeScale * dt);
          if (s.batteryPct >= p.autoDockResumeTargetPct) {
            onLogEventRef.current(
              `[CHG-01] Charging complete (${Math.round(s.batteryPct)}% SoC ≥ ${p.autoDockResumeTargetPct}% target) — undocking to resume mission.`
            );
            if (s.resumeContext) {
              s.phase = 'AUTO_DOCK_RETURN';
              s.dockStage = 'returning_to_row';
            } else {
              s.phase = 'FOLLOW_CROP_ROW';
              s.dockStage = null;
            }
          }
        } else if (s.phase === 'AUTO_DOCK_RETURN') {
          if (s.dockStage === 'returning_to_row' && s.resumeContext) {
            const target =
              Math.abs(s.y - s.resumeContext.y) > 0.18 && s.x < ROW_START_X - 0.1
                ? { x: FIELD_CHARGING_STATION_NODE.x, y: s.resumeContext.y }
                : { x: s.resumeContext.x, y: s.resumeContext.y };
            const dx = target.x - s.x;
            const dy = target.y - s.y;
            const dist = Math.hypot(dx, dy);
            if (Math.hypot(s.resumeContext.x - s.x, s.resumeContext.y - s.y) < 0.15) {
              s.yaw = s.resumeContext.yaw;
              s.rowIdx = s.resumeContext.rowIdx;
              s.dir = s.resumeContext.dir;
              s.phase = 'FOLLOW_CROP_ROW';
              s.dockStage = null;
              s.resumeContext = null;
              onLogEventRef.current(
                `[CHG-01] Rover returned to Row ${s.rowIdx + 1} (${Math.round(s.batteryPct)}% SoC) — resuming autonomous pass.`
              );
            } else {
              const desiredYaw = Math.atan2(dy, dx);
              const yawErr = wrapAngle(desiredYaw - s.yaw);
              wz = Math.max(-1.0, Math.min(1.0, yawErr * 2.4));
              vx =
                Math.abs(yawErr) > 0.6
                  ? 0.05
                  : Math.max(0.14, Math.min(0.28, p.speedLimit * 1.35));
              if (s.collisionState === 'SLOWDOWN') vx *= 0.45;
              if (dist < 0.05) vx = 0.14;
            }
          } else {
            const stage = s.dockStage ?? (s.x > ROW_START_X - 0.15 ? 'to_headland' : 'to_pad');
            const target =
              stage === 'to_headland'
                ? { x: FIELD_CHARGING_STATION_NODE.x, y: s.y }
                : { x: FIELD_CHARGING_STATION_NODE.x, y: FIELD_CHARGING_STATION_NODE.y };
            const dx = target.x - s.x;
            const dy = target.y - s.y;
            const dist = Math.hypot(dx, dy);
            const distToPad = Math.hypot(
              FIELD_CHARGING_STATION_NODE.x - s.x,
              FIELD_CHARGING_STATION_NODE.y - s.y
            );

            if (stage === 'to_headland' && Math.abs(s.x - FIELD_CHARGING_STATION_NODE.x) < 0.2) {
              s.dockStage = 'to_pad';
            } else if (distToPad < 0.13) {
              s.phase = 'CHARGING_DOCKED';
              s.dockStage = null;
              vx = 0;
              wz = 0;
              onLogEventRef.current(
                `[CHG-01] Rover docked cleanly onto Charging Station Node (${s.batteryPct.toFixed(1)}% SoC) — inductive charging active.`
              );
            } else {
              const desiredYaw = Math.atan2(dy, dx);
              const yawErr = wrapAngle(desiredYaw - s.yaw);
              wz = Math.max(-1.0, Math.min(1.0, yawErr * 2.4));
              vx =
                Math.abs(yawErr) > 0.65
                  ? 0.05
                  : Math.max(0.14, Math.min(0.28, p.speedLimit * 1.35));
              if (s.collisionState === 'SLOWDOWN') vx *= 0.45;
              if (dist < 0.04) vx = 0.08;
            }
          }
        } else if (navRouteModeRef.current === 'waypoints' && waypointsRef.current.length > 0) {
          // Custom Waypoint Weed-Clearing Cycle controller
          if (s.phase === 'TREATMENT_HOOK_HOLD') {
            s.phaseTimer -= dt;
            if (s.phaseTimer <= 0) {
              const finishedIdx = activeWpIdxRef.current;
              const nextIdx = finishedIdx + 1;
              activeWpIdxRef.current = nextIdx;
              setActiveWaypointIdx(nextIdx);
              if (nextIdx >= waypointsRef.current.length) {
                s.phase = 'MISSION_COMPLETE';
                onLogEventRef.current(
                  `[Waypoint Cycle] Completed all ${waypointsRef.current.length} weed-clearing coordinates cleanly.`
                );
              } else {
                s.phase = 'FOLLOW_CROP_ROW';
              }
            }
          } else {
            const idx = activeWpIdxRef.current;
            const targetWp = waypointsRef.current[idx];
            if (!targetWp) {
              s.phase = 'MISSION_COMPLETE';
            } else {
              const dx = targetWp.x - s.x;
              const dy = targetWp.y - s.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 0.14) {
                const reachedId = targetWp.id;
                waypointsRef.current = waypointsRef.current.map((w) =>
                  w.id === reachedId ? { ...w, visited: true } : w
                );
                setWaypoints(waypointsRef.current);

                if (targetWp.treatWeed) {
                  s.phase = 'TREATMENT_HOOK_HOLD';
                  s.phaseTimer = 0.85;
                  vx = 0;
                  wz = 0;
                  onLogEventRef.current(
                    `[Waypoint #${idx + 1}] Reached (${targetWp.x.toFixed(2)}m, ${targetWp.y.toFixed(
                      2
                    )}m) — engaging butane flame weed-clearing pause.`
                  );
                } else {
                  const nextIdx = idx + 1;
                  activeWpIdxRef.current = nextIdx;
                  setActiveWaypointIdx(nextIdx);
                  if (nextIdx >= waypointsRef.current.length) {
                    s.phase = 'MISSION_COMPLETE';
                    onLogEventRef.current(
                      `[Waypoint Cycle] Completed all ${waypointsRef.current.length} coordinates.`
                    );
                  }
                }
              } else {
                const desiredYaw = Math.atan2(dy, dx);
                const yawErr = wrapAngle(desiredYaw - s.yaw);
                wz = Math.max(-0.95, Math.min(0.95, yawErr * 2.2));
                vx = Math.abs(yawErr) > 0.65 ? 0.04 : Math.max(0.08, p.speedLimit * (1 - 0.35 * Math.min(1, Math.abs(yawErr))));
                if (s.collisionState === 'SLOWDOWN') vx *= 0.45;
              }
            }
          }
        } else if (s.phase === 'FOLLOW_CROP_ROW') {
          const progressFrac =
            s.dir > 0
              ? (s.x - ROW_START_X) / FIELD_LEN_M
              : (ROW_END_X - s.x) / FIELD_LEN_M;
          s.rowProgress[s.rowIdx] = Math.max(
            s.rowProgress[s.rowIdx],
            Math.max(0, Math.min(1, progressFrac))
          );

          const nearbyTarget =
            p.missionMode === 'treatment_hook'
              ? s.targets.find(
                  (t) =>
                    !t.serviced &&
                    t.row === s.rowIdx + 1 &&
                    Math.hypot(t.x - s.x, t.y - s.y) < 0.14
                )
              : undefined;

          if (nearbyTarget) {
            s.phase = 'TREATMENT_HOOK_HOLD';
            s.phaseTimer = 0.75;
            s.activeTargetId = nearbyTarget.id;
            vx = 0;
            wz = 0;
          } else if (s.rowEndConf >= 0.96) {
            // Hard boundary backstop if row_end_detection service is paused or not yet latched
            s.rowProgress[s.rowIdx] = 1.0;
            s.phase = 'ROW_END_STOP';
            s.phaseTimer = 1.1;
            vx = 0;
            wz = 0;
          } else {
            const crossTrack = Math.atan2(p.stanleyGain * (-latErr), p.speedLimit + 0.05);
            const rawWz = -(1.35 * headErr + crossTrack);
            wz = Math.max(-0.75, Math.min(0.75, rawWz));
            const turnRatio = Math.abs(wz) / 0.75;
            vx = Math.max(0.06, p.speedLimit * (1 - 0.45 * turnRatio));
            if (s.collisionState === 'SLOWDOWN') vx *= 0.45;
          }
        } else if (s.phase === 'TREATMENT_HOOK_HOLD') {
          s.phaseTimer -= dt;
          if (s.phaseTimer <= 0) {
            if (s.activeTargetId !== null) {
              const target = s.targets.find((t) => t.id === s.activeTargetId);
              if (target) target.serviced = true;
              s.activeTargetId = null;
            }
            s.phase = 'FOLLOW_CROP_ROW';
          }
        } else if (s.phase === 'ROW_END_STOP') {
          // Hold cleanly for operator turn confirmation in alert_and_confirm mode; auto-dispatch in auto_execute mode
          const autoDispatch =
            !p.rowEndConfig.enabled || p.rowEndConfig.turnDispatchMode === 'auto_execute';
          if (autoDispatch) {
            s.phaseTimer -= dt;
            if (s.phaseTimer <= 0) {
              if (s.rowIdx >= NUM_ROWS - 1) {
                s.phase = 'MISSION_COMPLETE';
                setRowEndSnapshot(rowEndServiceRef.current.notifyTurnComplete(true));
              } else {
                const nextRowIdx = s.rowIdx + 1;
                const yFrom = rowCenterY(s.rowIdx, rw);
                const yTo = rowCenterY(nextRowIdx, rw);
                const exitX = s.dir > 0 ? ROW_END_X + 0.62 : ROW_START_X - 0.62;
                const entryX = s.dir > 0 ? ROW_END_X - 0.1 : ROW_START_X + 0.1;
                const nextYaw = s.dir > 0 ? Math.PI : 0;
                const waypoints = [
                  { x: exitX, y: yFrom, yaw: Math.PI / 2 },
                  { x: exitX, y: yTo, yaw: nextYaw },
                  { x: entryX, y: yTo, yaw: nextYaw },
                ];
                s.turnWaypoints = waypoints;
                s.turnWpIdx = 0;
                s.phase = 'NAV2_HEADLAND_TURN';
                initTurnTracker(s, nextRowIdx, waypoints, nextYaw);
                setRowEndSnapshot(rowEndServiceRef.current.acknowledgeTurnStart('auto'));
              }
            }
          }
        } else if (s.phase === 'NAV2_HEADLAND_TURN') {
          const finalizeCompletedTurn = () => {
            const tr = turnTrackerRef.current;
            if (!tr.active) return;
            tr.active = false;
            tr.turnCounter += 1;
            const imuDeltaDeg = Number(((tr.imuCumRad * 180) / Math.PI).toFixed(1));
            const rawOdomDeltaDeg = Number(((tr.rawCumRad * 180) / Math.PI).toFixed(1));
            const finalHeadingErrorDeg = Number(
              ((tr.turnSign * wrapAngle(s.yaw - tr.targetEndYaw) * 180) / Math.PI).toFixed(2)
            );
            const rmsHeadingErrorDeg = Number(
              Math.sqrt(tr.sqErrorDegSum / Math.max(1, tr.sampleCount)).toFixed(2)
            );
            const maxCrossTrackCm = Number(tr.maxCrossTrackCm.toFixed(1));
            const accuracyPct = Number(
              Math.max(
                0,
                Math.min(
                  100,
                  100 -
                    Math.abs(finalHeadingErrorDeg) * 0.65 -
                    rmsHeadingErrorDeg * 0.45 -
                    Math.max(0, maxCrossTrackCm - 3.0) * 0.25
                )
              ).toFixed(1)
            );
            const durationSec = Number(Math.max(0.5, s.simSeconds - tr.startSimSec).toFixed(1));
            const passed =
              accuracyPct >= 95.0 &&
              Math.abs(finalHeadingErrorDeg) <= 5.0 &&
              maxCrossTrackCm <= 12.0;

            const finalSample: TurnTrajectorySample = {
              progressPct: 100,
              label: '100%',
              calculatedDeg: 180,
              imuDeg: Number(Math.max(0, imuDeltaDeg).toFixed(1)),
              rawOdomDeg: Number(Math.max(0, rawOdomDeltaDeg).toFixed(1)),
              errorDeg: finalHeadingErrorDeg,
              crossTrackCm: maxCrossTrackCm,
            };
            tr.samples = [...tr.samples.filter((pt) => pt.progressPct < 100), finalSample];

            const record: CompletedTurnRecord = {
              id: tr.turnCounter,
              fromRow: tr.fromRow,
              toRow: tr.toRow,
              direction: tr.direction,
              targetDeltaDeg: 180,
              imuDeltaDeg,
              rawOdomDeltaDeg,
              finalHeadingErrorDeg,
              rmsHeadingErrorDeg,
              maxCrossTrackCm,
              accuracyPct,
              durationSec,
              passed,
              completedAt: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            };

            tr.latestTelemetry = {
              ...tr.latestTelemetry,
              active: false,
              progressPct: 100,
              calculatedYawDeg: 180,
              imuYawDeg: imuDeltaDeg,
              rawOdomYawDeg: rawOdomDeltaDeg,
              headingErrorDeg: finalHeadingErrorDeg,
              imuWzRadS: 0,
              crossTrackCm: maxCrossTrackCm,
              liveAccuracyPct: accuracyPct,
            };

            setTurnSamples([...tr.samples]);
            setLiveTurnTelemetry(tr.latestTelemetry);
            setCompletedTurns((prev) => [record, ...prev.slice(0, 11)]);
            onLogEventRef.current(
              `[Turn Accuracy] Turn #${record.id} (R${record.fromRow}→R${record.toRow} ${record.direction}): ${record.accuracyPct.toFixed(
                1
              )}% ${record.passed ? 'PASS' : 'WARN'} · IMU Δψ=${record.imuDeltaDeg.toFixed(
                1
              )}° vs 180.0° (err ${record.finalHeadingErrorDeg >= 0 ? '+' : ''}${record.finalHeadingErrorDeg.toFixed(
                2
              )}°, Max CTE ${record.maxCrossTrackCm.toFixed(1)} cm).`
            );
          };

          const wp = s.turnWaypoints[s.turnWpIdx];
          if (!wp) {
            finalizeCompletedTurn();
            s.rowIdx += 1;
            s.dir *= -1;
            s.phase = 'FOLLOW_CROP_ROW';
            setRowEndSnapshot(rowEndServiceRef.current.notifyTurnComplete(false));
          } else {
            const dx = wp.x - s.x;
            const dy = wp.y - s.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.08) {
              s.turnWpIdx += 1;
              if (s.turnWpIdx >= s.turnWaypoints.length) {
                finalizeCompletedTurn();
                s.rowIdx += 1;
                s.dir *= -1;
                s.phase = 'FOLLOW_CROP_ROW';
                setRowEndSnapshot(rowEndServiceRef.current.notifyTurnComplete(false));
              }
            } else {
              const desiredYaw = Math.atan2(dy, dx);
              const yawErr = wrapAngle(desiredYaw - s.yaw);
              wz = Math.max(-0.95, Math.min(0.95, yawErr * 2.2));
              vx = Math.abs(yawErr) > 0.65 ? 0.04 : Math.min(p.speedLimit, 0.18);
              if (s.collisionState === 'SLOWDOWN') vx *= 0.45;
            }
          }
        }

        const weatherImpact = computeWeatherPathfindingImpact(p.weatherConfig);
        if (vx > 0) {
          vx *= weatherImpact.speedMultiplier;
        }

        const nextX = s.x + vx * Math.cos(s.yaw) * dt;
        const nextY = s.y + vx * Math.sin(s.yaw) * dt;
        if (nextX < marginM || nextX > worldW - marginM || nextY < marginM || nextY > worldH - marginM) {
          vx = 0;
        }

        s.cmdVx = vx;
        s.cmdWz = wz;

        const windHeadingRad = ((90 - p.weatherConfig.windDirectionDeg) * Math.PI) / 180;
        const crosswindYaw =
          p.weatherConfig.enabled && Math.abs(vx) > 0.01
            ? Math.sin(windHeadingRad - s.yaw) *
              ((weatherImpact.windDriftDegPerSec * Math.PI) / 180) *
              dt *
              0.22
            : 0;
        const microNoiseYaw = Math.abs(vx) > 0.01 ? Math.sin(s.simSeconds * 1.7) * 0.008 * dt : 0;
        s.yaw = wrapAngle(s.yaw + wz * dt + microNoiseYaw + crosswindYaw);
        s.x += vx * Math.cos(s.yaw) * dt;
        s.y += vx * Math.sin(s.yaw) * dt;

        const weatherSlipFloor = p.weatherConfig.enabled
          ? Math.max(0.4, weatherImpact.lateralSlipCm * 0.42)
          : 0.4;
        s.slipResidualCm = Math.max(
          weatherSlipFloor,
          s.slipResidualCm * 0.992 + (p.weatherConfig.enabled ? weatherImpact.lateralSlipCm * 0.005 : 0)
        );

        const rawSlipBias = Math.abs(wz) > 0.12 ? 0.16 * wz * dt : 0.012 * vx * dt;
        s.rawYaw = wrapAngle(s.rawYaw + wz * dt + rawSlipBias);
        s.rawX += vx * 1.035 * Math.cos(s.rawYaw) * dt;
        s.rawY += vx * 1.035 * Math.sin(s.rawYaw) * dt;

        // Track live IMU vs. calculated trajectory progress during active headland turn
        if (s.phase === 'NAV2_HEADLAND_TURN' && turnTrackerRef.current.active) {
          const tr = turnTrackerRef.current;
          const dImu = wrapAngle(s.yaw - tr.prevImuYaw);
          const dRaw = wrapAngle(s.rawYaw - tr.prevRawYaw);
          tr.prevImuYaw = s.yaw;
          tr.prevRawYaw = s.rawYaw;

          // Integrate IMU gyro with minor realistic MEMS bias/jitter (rad)
          const imuGyroBiasRadS = (0.04 + Math.sin(s.simSeconds * 0.5) * 0.015) * (Math.PI / 180);
          tr.imuCumRad += tr.turnSign * (dImu + imuGyroBiasRadS * dt);
          tr.rawCumRad += tr.turnSign * dRaw;

          // Compute ideal calculated trajectory heading along active segment
          const segIdx = Math.min(s.turnWpIdx, Math.max(0, tr.segLengths.length - 1));
          const pA = tr.waypoints[segIdx];
          const pB = tr.waypoints[segIdx + 1];
          let crossTrackCm = 0;
          let traversedLen = 0;
          for (let i = 0; i < segIdx; i++) {
            traversedLen += tr.segLengths[i];
          }
          if (pA && pB) {
            const segDx = pB.x - pA.x;
            const segDy = pB.y - pA.y;
            const segLen = Math.max(1e-4, tr.segLengths[segIdx]);
            const proj = Math.max(
              0,
              Math.min(1, ((s.x - pA.x) * segDx + (s.y - pA.y) * segDy) / (segLen * segLen))
            );
            traversedLen += proj * segLen;
            const footX = pA.x + proj * segDx;
            const footY = pA.y + proj * segDy;
            crossTrackCm = Math.hypot(s.x - footX, s.y - footY) * 100;

            const segYaw = Math.atan2(segDy, segDx);
            const calcErr = wrapAngle(segYaw - tr.calcHeadingRad);
            const calcWz = Math.max(-0.95, Math.min(0.95, calcErr * 2.35));
            tr.calcHeadingRad = wrapAngle(tr.calcHeadingRad + calcWz * dt);
            tr.calcCumRad = Math.min(Math.PI, Math.max(0, tr.calcCumRad + tr.turnSign * calcWz * dt));
          }

          const progressPct = Math.max(0, Math.min(99.5, (traversedLen / tr.totalLen) * 100));
          const calcDeg = Math.min(180, Math.max(0, (tr.calcCumRad * 180) / Math.PI));
          const imuDeg = Math.max(0, (tr.imuCumRad * 180) / Math.PI);
          const rawOdomDeg = Math.max(0, (tr.rawCumRad * 180) / Math.PI);
          const headingErrDeg = imuDeg - calcDeg;

          tr.sqErrorDegSum += headingErrDeg * headingErrDeg;
          tr.sampleCount += 1;
          if (crossTrackCm > tr.maxCrossTrackCm) {
            tr.maxCrossTrackCm = crossTrackCm;
          }

          const liveRms = Math.sqrt(tr.sqErrorDegSum / Math.max(1, tr.sampleCount));
          const liveAccuracyPct = Math.max(
            0,
            Math.min(
              100,
              100 -
                Math.abs(headingErrDeg) * 0.55 -
                liveRms * 0.45 -
                Math.max(0, tr.maxCrossTrackCm - 3.0) * 0.25
            )
          );

          tr.latestTelemetry = {
            active: true,
            fromRow: tr.fromRow,
            toRow: tr.toRow,
            direction: tr.direction,
            progressPct,
            calculatedYawDeg: calcDeg,
            imuYawDeg: imuDeg,
            rawOdomYawDeg: rawOdomDeg,
            headingErrorDeg: headingErrDeg,
            imuWzRadS: wz + imuGyroBiasRadS,
            imuGyroBiasDegS: Number(((imuGyroBiasRadS * 180) / Math.PI).toFixed(2)),
            crossTrackCm,
            liveAccuracyPct,
          };

          if (progressPct - tr.lastSampleProgress >= 4.5) {
            tr.lastSampleProgress = progressPct;
            tr.samples.push({
              progressPct: Number(progressPct.toFixed(0)),
              label: `${Math.round(progressPct)}%`,
              calculatedDeg: Number(calcDeg.toFixed(1)),
              imuDeg: Number(imuDeg.toFixed(1)),
              rawOdomDeg: Number(rawOdomDeg.toFixed(1)),
              errorDeg: Number(headingErrDeg.toFixed(2)),
              crossTrackCm: Number(crossTrackCm.toFixed(1)),
            });
          }
        }

        const lastEkf = s.ekfPath[s.ekfPath.length - 1];
        if (!lastEkf || Math.hypot(s.x - lastEkf.x, s.y - lastEkf.y) > 0.06) {
          s.ekfPath.push({ x: s.x, y: s.y });
          s.rawPath.push({ x: s.rawX, y: s.rawY });
          if (s.ekfPath.length > 500) {
            s.ekfPath.shift();
            s.rawPath.shift();
          }
        }
      }

      drawFieldCanvas(fieldCanvasRef.current, s, {
        rowWidthM: p.rowWidthM,
        obstacles: p.obstacles,
        missionMode: p.missionMode,
        waypoints: waypointsRef.current,
        activeWaypointIdx: activeWpIdxRef.current,
        navRouteMode: navRouteModeRef.current,
        autoDockThresholdPct: p.autoDockThresholdPct,
      });

      if (
        p.running &&
        !p.estopActive &&
        p.faultReason === null &&
        !p.sensorFaultInjected &&
        s.phase !== 'MISSION_COMPLETE' &&
        s.collisionState !== 'STOP'
      ) {
        soundEngine.setMotorHum(s.cmdVx, { turnRateRadS: s.cmdWz });
      } else {
        soundEngine.stopMotorHum();
      }

      if (now - s.lastTelemetrySync > 125) {
        s.lastTelemetrySync = now;
        const rawDriftCm = Math.hypot(s.rawX - s.x, s.rawY - s.y) * 100;
        const ekfDriftCm = 0.7 + Math.abs(Math.sin(s.simSeconds * 0.8)) * 0.6;
        const coveragePct = (s.rowProgress.reduce((a, b) => a + b, 0) / NUM_ROWS) * 100;
        const completedRows = s.rowProgress.filter((v) => v >= 0.95).length;
        const hooksServicedCount = s.targets.filter((t: HookTarget) => t.serviced).length;
        const prevHooksRef = (s as unknown as { _lastAudioServiced?: number });
        if (
          p.running &&
          !p.estopActive &&
          typeof prevHooksRef._lastAudioServiced === 'number' &&
          hooksServicedCount > prevHooksRef._lastAudioServiced
        ) {
          soundEngine.playLaserActivation(0.88);
        }
        prevHooksRef._lastAudioServiced = hooksServicedCount;

        // Evaluate active Mission Briefing objectives once per transition
        const activeBrief = missionBriefingRef.current;
        if (
          p.running &&
          s.phase !== 'MISSION_COMPLETE' &&
          briefingOutcomeRef.current === 'active'
        ) {
          const areaMet =
            !activeBrief.targetAreaEnabled || coveragePct >= activeBrief.targetAreaPct;
          const weedsMet =
            !activeBrief.targetWeedEnabled ||
            hooksServicedCount >= activeBrief.targetWeedCount;
          const hasTargetGoal =
            activeBrief.targetAreaEnabled || activeBrief.targetWeedEnabled;

          if (hasTargetGoal && areaMet && weedsMet) {
            briefingOutcomeRef.current = 'achieved';
            setBriefingOutcome('achieved');
            onLogEventRef.current(
              `[Mission Briefing] Objectives achieved for "${activeBrief.missionTitle}" (${coveragePct.toFixed(1)}% area, ${hooksServicedCount}/${activeBrief.targetWeedCount} weeds in ${formatBriefingDuration(s.elapsedWallSec)}).`
            );
            if (activeBrief.autoCompleteOnMet) {
              s.phase = 'MISSION_COMPLETE';
              s.cmdVx = 0;
              s.cmdWz = 0;
              setRunning(false);
            }
          } else if (
            activeBrief.maxDurationEnabled &&
            s.elapsedWallSec >= activeBrief.maxDurationSec
          ) {
            briefingOutcomeRef.current = 'timed_out';
            setBriefingOutcome('timed_out');
            onLogEventRef.current(
              `[Mission Briefing] Maximum time budget (${formatBriefingDuration(activeBrief.maxDurationSec)}) reached — ${coveragePct.toFixed(1)}% area, ${hooksServicedCount}/${activeBrief.targetWeedCount} weeds cleared.`
            );
            if (activeBrief.haltOnTimeout) {
              s.cmdVx = 0;
              s.cmdWz = 0;
              setRunning(false);
            }
          }
        }

        const displayPhase: MissionPhase = p.estopActive
          ? 'ESTOP_HALTED'
          : p.faultReason !== null || p.sensorFaultInjected
          ? 'FAULT'
          : !p.running
          ? s.phase === 'MISSION_COMPLETE'
            ? 'MISSION_COMPLETE'
            : 'PAUSED'
          : s.collisionState === 'STOP'
          ? 'OBSTACLE_HOLD'
          : s.phase;

        setTelemetry({
          phase: displayPhase,
          currentRow: s.rowIdx + 1,
          x: s.x,
          y: s.y,
          yawDeg: (s.yaw * 180) / Math.PI,
          rowEndConf: s.rowEndConf,
          ekfDriftCm,
          rawOdomDriftCm: rawDriftCm,
          slipResidualCm: s.slipResidualCm,
          collisionState: s.collisionState,
          coveragePct,
          completedRows,
          rowProgress: [...s.rowProgress],
          elapsedWallSec: s.elapsedWallSec,
          hooksServiced: hooksServicedCount,
          totalHooks: s.targets.length,
          cmdVx: s.cmdVx,
          cmdWz: s.cmdWz,
          boundaryOk: s.boundaryOk,
          batteryPct: Number(s.batteryPct.toFixed(1)),
        });

        if (turnTrackerRef.current.active) {
          setLiveTurnTelemetry({ ...turnTrackerRef.current.latestTelemetry });
          setTurnSamples([...turnTrackerRef.current.samples]);
        }

        if (now - s.lastChartSync > 650) {
          s.lastChartSync = now;
          setHistory((prev) => [
            ...prev.slice(1),
            {
              t: `${Math.round(s.simSeconds)}s`,
              latErrorCm: Number((Math.abs(s.latErrM) * 100).toFixed(1)),
              ekfDriftCm: Number(ekfDriftCm.toFixed(1)),
              rawOdomDriftCm: Number(Math.min(45, rawDriftCm).toFixed(1)),
            },
          ]);

          const simSec = Math.round(s.simSeconds);
          const totalW = Math.max(1, s.targets.length);
          const clearedW = s.targets.filter((t) => t.serviced).length;
          const identPct = Math.min(100, Math.round(Math.min(100, (simSec / 35) * 100)));
          const eradPct = Math.min(100, Math.round((clearedW / totalW) * 100));
          const identCount = Math.round((identPct / 100) * totalW);

          setSuccessRateHistory((prev) => {
            const nextPt: MissionSuccessTimeSeriesPoint = {
              timeSec: simSec,
              timeLabel: `${simSec}s`,
              identifiedPct: identPct,
              eradicatedPct: eradPct,
              identifiedCount: identCount,
              eradicatedCount: clearedW,
              totalWeeds: totalW,
            };
            const updated = [...prev, nextPt];
            if (updated.length > 50) updated.shift();
            return updated;
          });

          const robotsPose: FleetReplayRobotPose[] = fleetSnapshot.nodes
            .filter((n) => n.role === 'weeding' || Boolean(n.payload.recharging))
            .map((n) => ({
              deviceId: n.device_id,
              xM: n.payload.world_pose.x_m,
              zM: n.payload.world_pose.z_m,
              headingRad: n.payload.world_pose.heading_rad,
              firing: n.firing,
              tool: n.tool,
              speedMps: n.payload.speed_mps,
              batteryPct: n.payload.battery_pct,
              recharging: Boolean(n.payload.recharging),
            }));

          if (robotsPose.length > 0 && !isReplayPlaying) {
            setFleetReplayFrames((prev) => {
              const newFrame: FleetReplayFrame = {
                timestampSec: simSec,
                timeLabel: `${simSec}s`,
                robots: robotsPose,
              };
              const updated = [...prev, newFrame];
              if (updated.length > 60) updated.shift();
              return updated;
            });
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      soundEngine.stopMotorHum();
    };
  }, []);

  const isFaulted = faultReason !== null || sensorFaultInjected;
  const missionLifecycle = deriveMissionLifecycleState({
    piStatus,
    lastCommand: lastMissionCmd,
    missionStarted,
    running,
    estopActive,
    isFaulted,
    faultReason,
    telemetryPhase: telemetry.phase,
  });
  const LIFECYCLE_STATES: MissionLifecycleState[] = ['IDLE', 'ACTIVE', 'PAUSED', 'ERROR'];

  return (
    <div className="space-y-6">
      {(fleetBatteryAlertSummary.severity === 'critical' ||
        fleetBatteryAlertSummary.severity === 'warning') && (
        <div
          role="alert"
          aria-live="assertive"
          className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs ${
            fleetBatteryAlertSummary.severity === 'critical'
              ? 'border-rose-400 bg-rose-50/95 text-rose-950'
              : 'border-amber-400 bg-amber-50/95 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span
                className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${
                  fleetBatteryAlertSummary.severity === 'critical'
                    ? 'bg-rose-500'
                    : 'bg-amber-500'
                }`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  fleetBatteryAlertSummary.severity === 'critical'
                    ? 'bg-rose-600'
                    : 'bg-amber-600'
                }`}
              />
            </span>
            <BatteryWarning
              className={`w-4 h-4 shrink-0 animate-telemetry-pulse-warn ${
                fleetBatteryAlertSummary.severity === 'critical'
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            />
            <span
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                fleetBatteryAlertSummary.severity === 'critical'
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-600 text-white'
              }`}
            >
              {fleetBatteryAlertSummary.severity === 'critical'
                ? `HIGH PRIORITY · ${fleetBatteryAlertSummary.criticalBots.length} CRITICAL`
                : `FLEET WARNING · ${fleetBatteryAlertSummary.warningBots.length} LOW`}
            </span>
            <span className="font-mono font-semibold truncate">
              {fleetBatteryAlertSummary.attentionBots
                .map(
                  (r) =>
                    `${r.device_id.replace('rover-', 'R')} (${Math.round(
                      r.payload.battery_pct
                    )}%)`
                )
                .join(', ')}{' '}
              below{' '}
              {fleetBatteryAlertSummary.severity === 'critical'
                ? `${fleetBatteryAlertSummary.autoRechargeThresholdPct}% auto-recharge`
                : `${fleetBatteryAlertSummary.lowWarnThresholdPct}% warning`}{' '}
              threshold
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={estopActive}
              onClick={() =>
                handleDockLowBatteryBots(
                  fleetBatteryAlertSummary.attentionBots.map((b) => b.device_id)
                )
              }
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1 ${
                fleetBatteryAlertSummary.severity === 'critical'
                  ? 'bg-rose-600 hover:bg-rose-700 border-rose-700 text-white'
                  : 'bg-amber-600 hover:bg-amber-700 border-amber-700 text-white'
              }`}
              title="Dispatch all low-battery units to the Solar Charging Station"
            >
              <Zap className="w-3 h-3" />
              <span>Dock Low Units</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBatteryBadgeDetail(true)}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/90 hover:bg-white border border-current/20 text-current transition-colors cursor-pointer"
            >
              Inspect Fleet
            </button>
            {onOpenControlCenter && (
              <button
                type="button"
                onClick={onOpenControlCenter}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/90 hover:bg-white border border-current/20 text-current transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Thresholds</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive 3D Engineering Shop — Part-by-Part Rover Builder & ROS Physics Sandbox */}
      <RoverEngineeringShop
        onLogEvent={onLogEvent}
        sharedFleetSimulator={fleetSim}
        onRobotDeployed={() => handleFleetSnapshotUpdate(fleetSim.getSnapshot())}
        onOpenFullStudio={onOpenFullStudio}
      />

      <div>
        {/* Top Telemetry Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-900/10 pb-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Navigation Sector Commissioning &amp; Fail-Safe Workbench
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Closed-Loop Encoder + IMU Fusion (NAV-01..03) · FieldBoundaryGuard (NAV-08) · Fail-Safe Sensor &amp; Obstacle Hold (NAV-05/09) · Verified Coverage Checkpoints (NAV-11/12)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-[#EDF5F0] border border-emerald-900/10 rounded-lg">
            <button
              onClick={() => {
                setMissionMode('nav_only');
                onLogEvent(
                  '[Mode] Navigation-Only (Treatment Decoupled) — Legacy laser detached; pure navigation commissioning.'
                );
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                missionMode === 'nav_only'
                  ? 'bg-white text-emerald-800 border border-emerald-200'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Nav-Only (Decoupled)</span>
            </button>
            <button
              onClick={() => {
                setMissionMode('treatment_hook');
                onLogEvent(
                  '[Mode] Modular Treatment Hook Window enabled (stationary pause ready for future Flame/Grinder module).'
                );
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                missionMode === 'treatment_hook'
                  ? 'bg-white text-emerald-800 border border-emerald-200'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Treatment Hook (Flame/Grinder)</span>
            </button>
          </div>

          <button
            type="button"
            aria-pressed={showEfficiencyMetric}
            onClick={handleToggleEfficiencyMetric}
            title="Toggle Fleet Path Coverage vs Energy Expenditure Efficiency Metric"
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              showEfficiencyMetric
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                : 'bg-white border-[#174D36]/15 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
            }`}
          >
            <Gauge className="w-3.5 h-3.5 text-emerald-700" />
            <span>Efficiency Metric</span>
            {showEfficiencyMetric && (
              <span className="font-mono tabular-nums text-[11px] text-emerald-800">
                · {fleetEfficiencyTelemetry.coverage_energy_ratio.toFixed(2)} m²/Wh
              </span>
            )}
          </button>

          {/* Dedicated High-Priority Fleet Battery Warning Notification Badge */}
          <button
            type="button"
            aria-expanded={showBatteryBadgeDetail}
            aria-label={`Fleet battery situational awareness: ${
              fleetBatteryAlertSummary.severity === 'critical'
                ? `${fleetBatteryAlertSummary.criticalBots.length} critical units below ${fleetBatteryAlertSummary.autoRechargeThresholdPct}%`
                : fleetBatteryAlertSummary.severity === 'warning'
                ? `${fleetBatteryAlertSummary.warningBots.length} low battery warnings below ${fleetBatteryAlertSummary.lowWarnThresholdPct}%`
                : fleetBatteryAlertSummary.severity === 'recharging'
                ? `${fleetBatteryAlertSummary.rechargingBots.length} units recharging`
                : `Fleet average ${fleetBatteryAlertSummary.avgBatteryPct} percent nominal`
            }. Click to toggle detailed breakdown.`}
            onClick={() => setShowBatteryBadgeDetail((prev) => !prev)}
            title={`Fleet Avg ${fleetBatteryAlertSummary.avgBatteryPct}% · Lowest: ${
              fleetBatteryAlertSummary.minBot
                ? `${fleetBatteryAlertSummary.minBot.device_id} (${Math.round(
                    fleetBatteryAlertSummary.minBot.payload.battery_pct
                  )}%)`
                : 'n/a'
            } · Warn <${fleetBatteryAlertSummary.lowWarnThresholdPct}% · Auto-Chg <${
              fleetBatteryAlertSummary.autoRechargeThresholdPct
            }% — Click for per-unit battery diagnostics`}
            className={`relative px-3 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
              fleetBatteryAlertSummary.severity === 'critical'
                ? 'bg-rose-50 border-rose-400 text-rose-950 font-semibold hover:bg-rose-100'
                : fleetBatteryAlertSummary.severity === 'warning'
                ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold hover:bg-amber-100'
                : fleetBatteryAlertSummary.severity === 'recharging'
                ? 'bg-sky-50 border-sky-300 text-sky-950 font-semibold hover:bg-sky-100'
                : 'bg-white border-[#174D36]/15 text-[#174D36] font-medium hover:border-emerald-300'
            }`}
          >
            {(fleetBatteryAlertSummary.severity === 'critical' ||
              fleetBatteryAlertSummary.severity === 'warning' ||
              fleetBatteryAlertSummary.severity === 'recharging') && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-[1px] rounded-lg border-2 ${
                  fleetBatteryAlertSummary.severity === 'critical'
                    ? 'border-rose-500 animate-telemetry-border-warn'
                    : fleetBatteryAlertSummary.severity === 'warning'
                    ? 'border-amber-500 animate-telemetry-border-warn'
                    : 'border-sky-500 animate-telemetry-border-recharge'
                }`}
              />
            )}

            <span className="relative z-10 inline-flex items-center gap-1.5">
              {(fleetBatteryAlertSummary.severity === 'critical' ||
                fleetBatteryAlertSummary.severity === 'warning' ||
                fleetBatteryAlertSummary.severity === 'recharging') && (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${
                      fleetBatteryAlertSummary.severity === 'critical'
                        ? 'bg-rose-500'
                        : fleetBatteryAlertSummary.severity === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-sky-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      fleetBatteryAlertSummary.severity === 'critical'
                        ? 'bg-rose-600'
                        : fleetBatteryAlertSummary.severity === 'warning'
                        ? 'bg-amber-600'
                        : 'bg-sky-600'
                    }`}
                  />
                </span>
              )}

              {fleetBatteryAlertSummary.severity === 'critical' ||
              fleetBatteryAlertSummary.severity === 'warning' ? (
                <BatteryWarning
                  className={`w-3.5 h-3.5 shrink-0 animate-telemetry-pulse-warn ${
                    fleetBatteryAlertSummary.severity === 'critical'
                      ? 'text-rose-700'
                      : 'text-amber-700'
                  }`}
                />
              ) : fleetBatteryAlertSummary.severity === 'recharging' ? (
                <BatteryCharging className="w-3.5 h-3.5 shrink-0 text-sky-700 animate-telemetry-pulse-recharge" />
              ) : (
                <Battery className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
              )}

              <span>
                {fleetBatteryAlertSummary.severity === 'critical'
                  ? 'Batt Critical'
                  : fleetBatteryAlertSummary.severity === 'warning'
                  ? 'Batt Warning'
                  : fleetBatteryAlertSummary.severity === 'recharging'
                  ? 'Auto-Recharge'
                  : 'Fleet Battery'}
              </span>

              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] font-bold leading-none ${
                  fleetBatteryAlertSummary.severity === 'critical'
                    ? 'bg-rose-600 text-white'
                    : fleetBatteryAlertSummary.severity === 'warning'
                    ? 'bg-amber-600 text-white'
                    : fleetBatteryAlertSummary.severity === 'recharging'
                    ? 'bg-sky-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                {fleetBatteryAlertSummary.severity === 'critical'
                  ? `! ${fleetBatteryAlertSummary.criticalBots.length}`
                  : fleetBatteryAlertSummary.severity === 'warning'
                  ? `! ${fleetBatteryAlertSummary.warningBots.length}`
                  : fleetBatteryAlertSummary.severity === 'recharging'
                  ? `${fleetBatteryAlertSummary.rechargingBots.length} CHG`
                  : `${fleetBatteryAlertSummary.avgBatteryPct}%`}
              </span>

              {fleetBatteryAlertSummary.minBot && (
                <span className="font-mono tabular-nums text-[11px] opacity-85 hidden xl:inline">
                  · Min {Math.round(fleetBatteryAlertSummary.minBot.payload.battery_pct)}%
                </span>
              )}

              <ChevronDown
                data-open={showBatteryBadgeDetail ? 'true' : 'false'}
                className="cc-accordion-chevron w-3.5 h-3.5 shrink-0 opacity-75"
              />
            </span>
          </button>

          <button
            type="button"
            aria-pressed={showFleetTelemetry}
            onClick={handleToggleFleetTelemetry}
            title="Toggle Live Fleet Telemetry Recharts View (Voltage, Current, Signal Strength)"
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              showFleetTelemetry
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                : 'bg-white border-[#174D36]/15 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-emerald-700" />
            <span>Fleet Telemetry</span>
            {showFleetTelemetry && (
              <span className="font-mono tabular-nums text-[11px] text-emerald-800">
                · {fleetSnapshot.nodes.length} units
              </span>
            )}
          </button>
        </div>
      </div>

        {/* Collapsible Real-Time Fleet Battery Situational Awareness Drawer */}
        <div
          data-open={showBatteryBadgeDetail ? 'true' : 'false'}
          aria-hidden={!showBatteryBadgeDetail}
          className={`cc-accordion-grid ${
            showBatteryBadgeDetail ? 'mt-3' : 'mt-0 pointer-events-none'
          }`}
        >
        <div className="cc-accordion-inner">
          <section
            aria-label="Fleet Battery Situational Awareness"
            className={`rounded-lg border p-4 space-y-3 shadow-xs ${
              fleetBatteryAlertSummary.severity === 'critical'
                ? 'bg-rose-50/60 border-rose-300'
                : fleetBatteryAlertSummary.severity === 'warning'
                ? 'bg-amber-50/60 border-amber-300'
                : fleetBatteryAlertSummary.severity === 'recharging'
                ? 'bg-sky-50/50 border-sky-300'
                : 'bg-white border-[#174D36]/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {fleetBatteryAlertSummary.severity === 'critical' ||
                fleetBatteryAlertSummary.severity === 'warning' ? (
                  <BatteryWarning
                    className={`w-4 h-4 shrink-0 ${
                      fleetBatteryAlertSummary.severity === 'critical'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                    }`}
                  />
                ) : fleetBatteryAlertSummary.severity === 'recharging' ? (
                  <BatteryCharging className="w-4 h-4 shrink-0 text-sky-700" />
                ) : (
                  <Battery className="w-4 h-4 shrink-0 text-emerald-700" />
                )}
                <h3 className="text-sm font-semibold text-slate-900">
                  Fleet Battery Situational Awareness
                </h3>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                  Avg {fleetBatteryAlertSummary.avgBatteryPct}% · Est.{' '}
                  {fleetBatteryAlertSummary.estEnduranceMin}m endurance
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  Warn &lt;{fleetBatteryAlertSummary.lowWarnThresholdPct}% · Auto-Chg &lt;
                  {fleetBatteryAlertSummary.autoRechargeThresholdPct}% (
                  {fleetBatteryAlertSummary.autoRechargeEnabled ? 'ON' : 'OFF'}) · Resume ≥
                  {fleetBatteryAlertSummary.resumeTargetPct}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                {fleetBatteryAlertSummary.attentionBots.length > 0 && (
                  <button
                    type="button"
                    disabled={estopActive}
                    onClick={() =>
                      handleDockLowBatteryBots(
                        fleetBatteryAlertSummary.attentionBots.map((b) => b.device_id)
                      )
                    }
                    className="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      Dock All Low ({fleetBatteryAlertSummary.attentionBots.length})
                    </span>
                  </button>
                )}
                {onOpenControlCenter && (
                  <button
                    type="button"
                    onClick={onOpenControlCenter}
                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-white hover:bg-[#F5F2E8] border border-[#174D36]/20 text-[#174D36] transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <span>Control Center</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBatteryBadgeDetail(false)}
                  className="px-2 py-1 rounded-md text-xs font-medium bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {fleetBatteryAlertSummary.sortedNodes.map((node) => {
                const pct = Math.round(node.payload.battery_pct ?? 100);
                const isCharging =
                  Boolean(node.payload.recharging) ||
                  Boolean(node.payload.auto_recharge_triggered) ||
                  node.command_mode === 'charge';
                const isCrit =
                  pct < fleetBatteryAlertSummary.autoRechargeThresholdPct && !isCharging;
                const isWarn =
                  !isCrit &&
                  pct < fleetBatteryAlertSummary.lowWarnThresholdPct &&
                  !isCharging;

                return (
                  <div
                    key={node.device_id}
                    className={`rounded-md border px-3 py-2 flex flex-col gap-1.5 bg-white ${
                      isCrit
                        ? 'border-rose-400 ring-1 ring-rose-300'
                        : isWarn
                        ? 'border-amber-400 ring-1 ring-amber-200'
                        : isCharging
                        ? 'border-sky-300'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {node.device_id}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                          isCrit
                            ? 'bg-rose-600 text-white'
                            : isWarn
                            ? 'bg-amber-500 text-white'
                            : isCharging
                            ? 'bg-sky-100 text-sky-900 border border-sky-300'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {isCrit
                          ? 'CRITICAL'
                          : isWarn
                          ? 'LOW WARN'
                          : isCharging
                          ? node.payload.auto_recharge_triggered
                            ? 'AUTO-CHG'
                            : 'CHARGING'
                          : 'NOMINAL'}
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isCrit
                            ? 'bg-rose-600'
                            : isWarn
                            ? 'bg-amber-500'
                            : isCharging
                            ? 'bg-sky-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(3, Math.min(100, pct))}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                      <span>
                        <strong className="text-slate-900">{pct}%</strong> ·{' '}
                        {node.payload.battery_voltage_v.toFixed(1)}V
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate max-w-[90px] text-[10px] text-slate-500">
                          {node.payload.target_field_label}
                        </span>
                        {!isCharging && (isCrit || isWarn) && (
                          <button
                            type="button"
                            disabled={estopActive}
                            onClick={() => handleDockLowBatteryBots([node.device_id])}
                            className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-sans text-[10px] font-semibold cursor-pointer disabled:opacity-45"
                            title={`Dispatch ${node.device_id} to charging bay`}
                          >
                            Dock
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      </div>

      {/* Visual Mission Status Row (IDLE | ACTIVE | PAUSED | ERROR) */}
      <section
        aria-label="Mission Status"
        className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-4 transition-colors ${
          missionLifecycle.state === 'ACTIVE'
            ? 'bg-white border-emerald-300/80'
            : missionLifecycle.state === 'PAUSED'
            ? 'bg-white border-amber-300/80'
            : missionLifecycle.state === 'ERROR'
            ? 'bg-rose-50/40 border-rose-300'
            : 'bg-white border-emerald-900/10'
        }`}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  missionLifecycle.state === 'ACTIVE'
                    ? 'bg-emerald-500'
                    : missionLifecycle.state === 'PAUSED'
                    ? 'bg-amber-500'
                    : missionLifecycle.state === 'ERROR'
                    ? 'bg-rose-600'
                    : 'bg-slate-400'
                }`}
              />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mission Status
            </span>
          </div>

          {/* 4-State Lifecycle Indicator Strip */}
          <div
            className="inline-flex items-center p-0.5 rounded-md bg-[#F3F8F5] border border-emerald-900/10"
            role="status"
            aria-live="polite"
          >
            {LIFECYCLE_STATES.map((st) => {
              const isCurrent = missionLifecycle.state === st;
              const activeClass =
                st === 'ACTIVE'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : st === 'PAUSED'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                  : st === 'ERROR'
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-slate-700 text-white border-slate-700 shadow-xs';
              return (
                <span
                  key={st}
                  className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded border transition-colors ${
                    isCurrent
                      ? activeClass
                      : 'bg-transparent text-slate-400 border-transparent'
                  }`}
                >
                  {st}
                </span>
              );
            })}
          </div>

          {/* Endpoint + Contract Detail */}
          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F8FBF9] border border-slate-200 text-slate-700">
              {missionLifecycle.sourceEndpoint}
              {missionLifecycle.httpStatus !== null
                ? ` · HTTP ${missionLifecycle.httpStatus || 'ERR'}`
                : ''}
            </span>
            <span
              className={`text-xs truncate max-w-md ${
                missionLifecycle.state === 'ERROR'
                  ? 'text-rose-700 font-medium'
                  : 'text-slate-600'
              }`}
              title={missionLifecycle.reason}
            >
              {missionLifecycle.reason}
            </span>
          </div>
        </div>

        {/* Inline Lifecycle Quick Controls + Pi Link Status */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`px-2 py-1 text-[11px] font-mono font-semibold rounded border ${
              piStatus?.mode === 'pi_live'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : piStatus?.mode === 'pi_auth_error' || piStatus?.mode === 'pi_unreachable'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {piStatus?.mode === 'pi_live'
              ? 'PI LIVE'
              : piStatus?.mode === 'pi_auth_error'
              ? 'PI AUTH ERROR'
              : piStatus?.mode === 'pi_unreachable'
              ? 'PI OFFLINE'
              : 'SIM ONLY'}
          </span>

          {missionLifecycle.state === 'IDLE' ? (
            <button
              type="button"
              onClick={() => void handleMissionStart()}
              disabled={estopActive || isFaulted || missionCmdBusy}
              title={`POST ${MISSION_CONTROL_ENDPOINTS.start}`}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{missionCmdBusy ? 'Starting…' : 'Start Mission'}</span>
            </button>
          ) : missionLifecycle.state === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => void handleMissionPause()}
              disabled={estopActive || isFaulted || missionCmdBusy}
              title={`POST ${MISSION_CONTROL_ENDPOINTS.pause}`}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{missionCmdBusy ? 'Pausing…' : 'Pause'}</span>
            </button>
          ) : missionLifecycle.state === 'PAUSED' ? (
            <button
              type="button"
              onClick={() => void handleMissionResume()}
              disabled={estopActive || isFaulted || missionCmdBusy}
              title={`POST ${MISSION_CONTROL_ENDPOINTS.resume}`}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{missionCmdBusy ? 'Resuming…' : 'Resume'}</span>
            </button>
          ) : isFaulted ? (
            <button
              type="button"
              onClick={() => void recoverFromFault()}
              disabled={missionCmdBusy}
              title={`POST ${MISSION_CONTROL_ENDPOINTS.recover}`}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Recover</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleMissionStart()}
              disabled={estopActive || missionCmdBusy}
              title={`Retry POST ${MISSION_CONTROL_ENDPOINTS.start}`}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Retry Start</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleMissionStop()}
            disabled={missionCmdBusy || missionLifecycle.state === 'IDLE'}
            title={`POST ${MISSION_CONTROL_ENDPOINTS.stop}`}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenBriefingModal(missionLifecycle.state === 'IDLE' ? 'start_mission' : 'configure')
            }
            title="Configure Mission Briefing objectives (target area %, max time, weed count)"
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-[#174D36]/30 bg-[#F8FBF9] hover:bg-emerald-50 text-[#174D36] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Mission Briefing</span>
          </button>

          <button
            type="button"
            onClick={() => void refreshPiStatus()}
            disabled={piStatusLoading}
            title="Refresh Mission Status"
            className="p-1.5 rounded-md border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-600 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${piStatusLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Active Mission Briefing Objectives Bar */}
        {(() => {
          const areaRatio = missionBriefing.targetAreaEnabled
            ? Math.min(100, (telemetry.coveragePct / Math.max(1, missionBriefing.targetAreaPct)) * 100)
            : 0;
          const weedRatio = missionBriefing.targetWeedEnabled
            ? Math.min(100, (telemetry.hooksServiced / Math.max(1, missionBriefing.targetWeedCount)) * 100)
            : 0;
          const timeRatio = missionBriefing.maxDurationEnabled
            ? Math.min(100, (telemetry.elapsedWallSec / Math.max(1, missionBriefing.maxDurationSec)) * 100)
            : 0;

          const outcomeLabel =
            briefingOutcome === 'achieved'
              ? 'Objectives Met'
              : briefingOutcome === 'timed_out'
              ? 'Time Limit Reached'
              : running && missionStarted
              ? 'Tracking Objectives'
              : 'Standby';

          const outcomeClass =
            briefingOutcome === 'achieved'
              ? 'text-emerald-700 font-semibold'
              : briefingOutcome === 'timed_out'
              ? 'text-rose-700 font-semibold'
              : running && missionStarted
              ? 'text-slate-700 font-medium'
              : 'text-slate-500';

          return (
            <div className="w-full pt-3 mt-1 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-3 min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900 truncate">
                    {missionBriefing.missionTitle}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className={`whitespace-nowrap shrink-0 ${outcomeClass}`}>
                    {outcomeLabel}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Briefed pre-start objectives
                </div>
              </div>

              <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Target Area Progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Target Area</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {missionBriefing.targetAreaEnabled
                        ? `${telemetry.coveragePct.toFixed(1)}% / ${missionBriefing.targetAreaPct}%`
                        : 'Disabled'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        telemetry.coveragePct >= missionBriefing.targetAreaPct
                          ? 'bg-emerald-600'
                          : 'bg-[#174D36]'
                      }`}
                      style={{ width: `${missionBriefing.targetAreaEnabled ? areaRatio : 0}%` }}
                    />
                  </div>
                </div>

                {/* Maximum Time Budget Progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Time Budget</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        missionBriefing.maxDurationEnabled &&
                        telemetry.elapsedWallSec >= missionBriefing.maxDurationSec
                          ? 'text-rose-700'
                          : missionBriefing.maxDurationEnabled && timeRatio >= 80
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {missionBriefing.maxDurationEnabled
                        ? `${formatBriefingDuration(telemetry.elapsedWallSec)} / ${formatBriefingDuration(missionBriefing.maxDurationSec)}`
                        : `${formatBriefingDuration(telemetry.elapsedWallSec)} · No cap`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        timeRatio >= 100
                          ? 'bg-rose-600'
                          : timeRatio >= 80
                          ? 'bg-amber-500'
                          : 'bg-sky-600'
                      }`}
                      style={{ width: `${missionBriefing.maxDurationEnabled ? timeRatio : 0}%` }}
                    />
                  </div>
                </div>

                {/* Total Weed Count Progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Weed Targets</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {missionBriefing.targetWeedEnabled
                        ? `${telemetry.hooksServiced} / ${missionBriefing.targetWeedCount} cleared`
                        : 'Disabled'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        telemetry.hooksServiced >= missionBriefing.targetWeedCount
                          ? 'bg-emerald-600'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${missionBriefing.targetWeedEnabled ? weedRatio : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Active Field Task Mission Progress Timeline */}
      {(() => {
        const activeQ = fieldQueue.find((q) => q.status === 'active');
        const nextQ = fieldQueue.find((q) => q.status === 'pending');
        return (
          <MissionProgressTimeline
            navRouteMode={navRouteMode}
            missionMode={missionMode}
            phase={telemetry.phase}
            running={running}
            missionStarted={missionStarted}
            estopActive={estopActive}
            isFaulted={isFaulted}
            faultReason={faultReason}
            currentRow={telemetry.currentRow}
            totalRows={NUM_ROWS}
            rowProgress={telemetry.rowProgress}
            rowLengthM={FIELD_LEN_M}
            rowWidthM={rowWidthCm / 100}
            speedLimitMps={speedLimit}
            liveTurnProgressPct={liveTurnTelemetry.active ? liveTurnTelemetry.progressPct : 0}
            elapsedWallSec={telemetry.elapsedWallSec}
            hooksServiced={telemetry.hooksServiced}
            totalHooks={telemetry.totalHooks}
            waypoints={waypoints}
            activeWaypointIdx={activeWaypointIdx}
            roverX={telemetry.x}
            roverY={telemetry.y}
            rowEndTurnMode={rowEndConfig.turnDispatchMode}
            activeFieldLabel={
              activeQ ? `${activeQ.fieldCode} · ${activeQ.name}` : undefined
            }
            nextFieldLabel={
              nextQ ? `${nextQ.fieldCode} ${nextQ.shortName}` : null
            }
            onStartOrResume={() => {
              if (!missionStarted || telemetry.phase === 'MISSION_COMPLETE') {
                void handleMissionStart();
              } else {
                void handleMissionResume();
              }
            }}
            onPause={() => void handleMissionPause()}
            onReset={() => {
              if (navRouteMode === 'waypoints') {
                handleRunWaypointCycle();
              } else if (telemetry.phase === 'MISSION_COMPLETE' && nextQ) {
                handleDispatchNextField();
              } else {
                resetSimulation();
                setMissionStarted(true);
                setRunning(true);
              }
            }}
          />
        );
      })()}

      {/* Asymmetric Split Console with Right-Side Android Mobile App Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Weather, Tuning, Fault-Injection & Checkpoint Column */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              <FieldWeatherWidget
                currentSpeedMps={speedLimit}
                onApplyRecommendedSpeed={(nextSpeed, reason) => {
                  setSpeedLimit(nextSpeed);
                  onLogEvent(
                    `[Weather] Set closed-loop speed to ${nextSpeed.toFixed(2)} m/s for ${reason}.`
                  );
                }}
              />
              <WeatherOverlayPanel
                weatherConfig={weatherConfig}
                onChange={handleWeatherConfigChange}
              />
              <MultiRobotSpawnConfig
                bots={fleetWeedingBots}
                collaborativeLinks={collaborativeLinks}
                coordinationMode={coordinationMode}
                vizConfig={multiVizConfig}
                coverageAreaPct={coverageHeatmap.covered_area_pct}
                adaptivePathingEnabled={fleetSnapshot.adaptive_pathing.enabled}
                adaptivePathingSummary={fleetSnapshot.adaptive_pathing}
                onToggleAdaptivePathing={handleToggleAdaptivePathing}
                onChangeCoordinationMode={handleChangeCoordinationMode}
                onChangeVizConfig={handleChangeMultiVizConfig}
                onSpawnRobot={handleSpawnWeedingRobot}
                onSetRobotCount={handleSetWeedingRobotCount}
                onRemoveRobot={handleRemoveWeedingRobot}
                onResetDefaultFleet={handleResetDefaultWeedingFleet}
                onResetCoverageHeatmap={handleResetCoverageHeatmap}
                formation={fleetSnapshot.formation}
                onToggleFormationControl={handleToggleFormationControl}
                onUpdateFormationConfig={handleUpdateFormationConfig}
              />
              <SensorHealthCard
                ekfDriftCm={telemetry.ekfDriftCm}
                rawOdomDriftCm={telemetry.rawOdomDriftCm}
                slipResidualCm={telemetry.slipResidualCm}
                yawDeg={telemetry.yawDeg}
                cmdVx={telemetry.cmdVx}
                imuGyroBiasDegS={liveTurnTelemetry.imuGyroBiasDegS}
                collisionState={telemetry.collisionState}
                obstacleCount={obstacles.length}
                sensorFaultInjected={sensorFaultInjected}
                faultReason={faultReason}
                estopActive={estopActive}
                visionTrackingLocked={visionAlignment.trackingLocked}
                visionMissedFrames={visionAlignment.missedFrames}
                onRecoverFault={() => void recoverFromFault()}
                onLogEvent={onLogEvent}
              />
              <aside className="bg-white border border-emerald-900/10 rounded-lg p-5 flex flex-col justify-between gap-5 flex-1">
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Navigation Tuning</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live parameters for <span className="font-mono text-emerald-800">RowNavigator</span> &amp; Stanley loop
              </p>
            </div>

            {/* Speed Limit Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Closed-Loop Speed</span>
                <span className="font-mono tabular-nums text-emerald-700 font-semibold">{speedLimit.toFixed(2)} m/s</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.3}
                step={0.01}
                value={speedLimit}
                onChange={(e) => setSpeedLimit(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            {/* Stanley Gain Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Row Alignment Gain (k)</span>
                <span className="font-mono tabular-nums text-emerald-700 font-semibold">{stanleyGain.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={3.0}
                step={0.1}
                value={stanleyGain}
                onChange={(e) => setStanleyGain(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            {/* Row Width Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Crop Row Spacing</span>
                <span className="font-mono tabular-nums text-slate-800">{rowWidthCm} cm</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[50, 60, 75].map((w) => (
                  <button
                    key={w}
                    onClick={() => {
                      setRowWidthCm(w);
                      resetSimulation(w);
                    }}
                    className={`py-1.5 text-xs font-mono rounded border transition-colors cursor-pointer ${
                      rowWidthCm === w
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold'
                        : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:text-emerald-800 hover:border-emerald-300'
                    }`}
                  >
                    {w} cm
                  </button>
                ))}
              </div>
            </div>

            {/* Dedicated Charging Station Node (CHG-01) & Auto-Dock Threshold */}
            <div className="pt-4 border-t border-emerald-900/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-xs font-semibold text-slate-800">
                    Charging Node (CHG-01)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoDockEnabled((prev) => !prev)}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold border cursor-pointer ${
                    autoDockEnabled
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                      : 'bg-slate-100 border-slate-300 text-slate-500'
                  }`}
                >
                  {autoDockEnabled ? 'AUTO-DOCK ON' : 'OFF'}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-600">Rover SoC</span>
                  <span
                    className={`font-semibold ${
                      telemetry.phase === 'CHARGING_DOCKED'
                        ? 'text-emerald-700'
                        : telemetry.batteryPct < autoDockThresholdPct
                        ? 'text-rose-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {telemetry.batteryPct.toFixed(0)}%
                    {telemetry.phase === 'CHARGING_DOCKED'
                      ? ' · CHARGING'
                      : telemetry.phase === 'AUTO_DOCK_RETURN'
                      ? ' · DOCKING'
                      : ''}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      telemetry.phase === 'CHARGING_DOCKED'
                        ? 'bg-emerald-600'
                        : telemetry.batteryPct < autoDockThresholdPct
                        ? 'bg-rose-600'
                        : 'bg-[#174D36]'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, telemetry.batteryPct))}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">Auto-Dock Threshold</span>
                  <span className="font-mono tabular-nums text-amber-800 font-semibold">
                    &lt;{autoDockThresholdPct}% → {autoDockResumeTargetPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={45}
                  step={1}
                  value={autoDockThresholdPct}
                  onChange={(e) => setAutoDockThresholdPct(parseInt(e.target.value, 10))}
                  className="w-full accent-amber-600 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={estopActive || isFaulted || isPiLive}
                  onClick={() => triggerFieldRoverManualDock(true)}
                  title="Simulate low-battery drop below threshold to trigger auto-docking on the 2D grid"
                  className="px-2 py-1.5 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-amber-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Drain &lt;{autoDockThresholdPct}%
                </button>
                <button
                  type="button"
                  disabled={estopActive || isFaulted || isPiLive}
                  onClick={() => triggerFieldRoverManualDock(false)}
                  title="Send rover immediately to Charging Station Node CHG-01"
                  className="px-2 py-1.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 text-emerald-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Dock CHG-01
                </button>
              </div>

              {/* Customizable Discharge Profile & Pack Degradation */}
              <div className="pt-2 border-t border-emerald-900/10 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700">Discharge Profile</span>
                  <span className="font-mono tabular-nums text-[#174D36] font-semibold">
                    {fleetSnapshot.battery_physics.config.dischargeMultiplier.toFixed(2)}x (eff{' '}
                    {fleetSnapshot.battery_physics.effective_drain_multiplier.toFixed(2)}x)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'eco_cruise', label: 'Eco 0.72x' },
                      { id: 'standard_patrol', label: 'Std 1.0x' },
                      { id: 'heavy_tillage', label: 'Heavy 1.45x' },
                    ] as Array<{ id: DischargeRateProfileId; label: string }>
                  ).map((pOpt) => (
                    <button
                      key={pOpt.id}
                      type="button"
                      onClick={() => handleUpdateWorkbenchBatteryPhysics({ dischargeProfile: pOpt.id })}
                      className={`px-1.5 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                        fleetSnapshot.battery_physics.config.dischargeProfile === pOpt.id
                          ? 'bg-[#174D36] border-[#174D36] text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {pOpt.label}
                    </button>
                  ))}
                </div>
                <input
                  aria-label="Charging node discharge rate scale"
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={fleetSnapshot.battery_physics.config.dischargeMultiplier}
                  onChange={(e) =>
                    handleUpdateWorkbenchBatteryPhysics(
                      { dischargeMultiplier: Number(e.target.value) },
                      true
                    )
                  }
                  onPointerUp={(e) =>
                    handleUpdateWorkbenchBatteryPhysics({
                      dischargeMultiplier: Number((e.target as HTMLInputElement).value),
                    })
                  }
                  className="w-full accent-[#174D36] cursor-pointer"
                />

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700">Pack Degradation</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      fleetSnapshot.battery_physics.avg_soh_pct < 80
                        ? 'text-rose-700'
                        : fleetSnapshot.battery_physics.avg_soh_pct < 90
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {fleetSnapshot.battery_physics.avg_soh_pct.toFixed(1)}% SoH ·{' '}
                    {fleetSnapshot.battery_physics.effective_pack_wh} Wh
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'fresh_pack', label: 'Fresh 99%' },
                      { id: 'nominal_field', label: 'Nominal 94%' },
                      { id: 'aged_fleet', label: 'Aged 81%' },
                    ] as Array<{ id: BatteryDegradationModelId; label: string }>
                  ).map((dOpt) => (
                    <button
                      key={dOpt.id}
                      type="button"
                      onClick={() => handleUpdateWorkbenchBatteryPhysics({ degradationModel: dOpt.id })}
                      className={`px-1.5 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                        fleetSnapshot.battery_physics.config.degradationModel === dOpt.id
                          ? 'bg-[#174D36] border-[#174D36] text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {dOpt.label}
                    </button>
                  ))}
                </div>
                <input
                  aria-label="Charging node baseline pack State of Health percent"
                  type="range"
                  min={55}
                  max={100}
                  step={0.5}
                  value={fleetSnapshot.battery_physics.config.baselineSohPct}
                  onChange={(e) =>
                    handleUpdateWorkbenchBatteryPhysics(
                      { baselineSohPct: Number(e.target.value) },
                      true
                    )
                  }
                  onPointerUp={(e) =>
                    handleUpdateWorkbenchBatteryPhysics({
                      baselineSohPct: Number((e.target as HTMLInputElement).value),
                    })
                  }
                  className="w-full accent-amber-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Lidar Configuration Toggle & Scanning Modes */}
            <div className="pt-4 border-t border-emerald-900/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Radar className="w-3.5 h-3.5 text-cyan-700" />
                  <span className="text-xs font-semibold text-slate-800">Lidar Configuration</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={lidarConfig.enabled}
                  onClick={() => {
                    const nextEnabled = !lidarConfig.enabled;
                    const nextCfg = { ...lidarConfig, enabled: nextEnabled };
                    const metrics = computeLidarScanMetrics(nextCfg);
                    handleLidarConfigChange(
                      nextCfg,
                      `[LiDAR] Scanner ${nextEnabled ? `ENABLED (${metrics.modeLabel}, ${metrics.fovDeg}° FOV, ${nextCfg.densityPct}% density)` : 'DISABLED'} on D3 field map.`
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                    lidarConfig.enabled
                      ? 'bg-cyan-50 border-cyan-400 text-cyan-900'
                      : 'bg-slate-100 border-slate-300 text-slate-500'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      lidarConfig.enabled ? 'bg-cyan-600' : 'bg-slate-400'
                    }`}
                  />
                  <span>{lidarConfig.enabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: '360', label: '360-Deg', sub: 'Omni' },
                    { id: 'forward', label: 'Forward', sub: '90° Cone' },
                    { id: 'sector_240', label: '240°', sub: 'Sector' },
                  ] as Array<{ id: LidarScanMode; label: string; sub: string }>
                ).map((m) => {
                  const isActive = lidarConfig.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const nextCfg: WorkbenchLidarConfig = {
                          ...lidarConfig,
                          enabled: true,
                          mode: m.id,
                        };
                        const metrics = computeLidarScanMetrics(nextCfg);
                        handleLidarConfigChange(
                          nextCfg,
                          `[LiDAR] Scanning mode switched to ${metrics.modeLabel} (${metrics.fovDeg}° FOV · ${metrics.angularStepDeg}° step · ${metrics.pointsPerSec.toLocaleString()} pts/s).`
                        );
                      }}
                      className={`py-1.5 px-1.5 rounded border text-center transition-colors cursor-pointer ${
                        isActive && lidarConfig.enabled
                          ? 'bg-cyan-50 border-cyan-500 text-cyan-900 font-semibold'
                          : isActive
                          ? 'bg-slate-100 border-slate-300 text-slate-700 font-medium'
                          : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-cyan-300 hover:text-cyan-900'
                      }`}
                    >
                      <div className="text-[11px] font-mono leading-tight">{m.label}</div>
                      <div className="text-[10px] text-slate-500 leading-tight">{m.sub}</div>
                    </button>
                  );
                })}
              </div>

              {lidarConfig.enabled ? (
                <div className="space-y-2.5 pt-0.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">Scan Density</span>
                      <span className="font-mono tabular-nums text-cyan-800 font-semibold">
                        {lidarConfig.densityPct}% · {lidarMetrics.pointsPerSec.toLocaleString()} pts/s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={100}
                      step={5}
                      value={lidarConfig.densityPct}
                      onChange={(e) =>
                        handleLidarConfigChange({
                          ...lidarConfig,
                          densityPct: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-cyan-600 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">Scan Range</span>
                      <span className="font-mono tabular-nums text-slate-800 font-semibold">
                        {lidarConfig.rangeM.toFixed(1)} m · {lidarMetrics.angularStepDeg}° step
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={16}
                      step={0.5}
                      value={lidarConfig.rangeM}
                      onChange={(e) =>
                        handleLidarConfigChange({
                          ...lidarConfig,
                          rangeM: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-cyan-600 cursor-pointer"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 leading-snug">
                  Toggle ON or pick a mode above to project LiDAR scan density rays onto the D3 map.
                </p>
              )}
            </div>

            {/* Audit Fault-Injection Tests (Simulation-Only — disabled in Pi Live Mode) */}
            <div className="pt-4 border-t border-emerald-900/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800">Audit Fault-Injection Tests</div>
                <span className="text-[10px] font-mono text-slate-500">
                  {isPiLive ? 'Disabled (Pi Live)' : 'Sim Only'}
                </span>
              </div>
              <button
                onClick={injectSensorMinusOneFault}
                disabled={isPiLive}
                title={isPiLive ? 'Simulation fault injection is disabled while controlling a live Raspberry Pi.' : undefined}
                className="w-full px-3 py-2 text-xs font-medium bg-rose-50 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed border border-rose-200 text-rose-800 rounded-md flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Inject Sensor -1 Fault (NAV-05)</span>
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              </button>
              <button
                onClick={injectSoilSlip}
                disabled={isPiLive}
                title={isPiLive ? 'Simulation fault injection is disabled while controlling a live Raspberry Pi.' : undefined}
                className="w-full px-3 py-2 text-xs font-medium bg-[#F8FBF9] hover:bg-emerald-50 disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200 text-slate-700 rounded-md flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Inject Wheel Slip (NAV-03/10)</span>
                <Radio className="w-3.5 h-3.5 text-amber-600" />
              </button>
              <button
                onClick={toggleSampleObstacle}
                disabled={isPiLive}
                title={isPiLive ? 'Simulation fault injection is disabled while controlling a live Raspberry Pi.' : undefined}
                className="w-full px-3 py-2 text-xs font-medium bg-[#F8FBF9] hover:bg-emerald-50 disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200 text-slate-700 rounded-md flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>
                  {obstacles.length > 0 ? 'Clear Unknown Obstacle' : 'Place Obstacle (NAV-09 Hold)'}
                </span>
                {obstacles.length > 0 ? (
                  <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-rose-600" />
                )}
              </button>

              {isFaulted && (
                <button
                  onClick={recoverFromFault}
                  className="w-full px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Validate &amp; Recover (NAV-10)</span>
                </button>
              )}
            </div>

            {/* Mission Checkpoint (NAV-12) */}
            <div className="pt-4 border-t border-emerald-900/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">Checkpoint (NAV-12)</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {checkpoint ? `Row ${checkpoint.rowIdx + 1} · ${checkpoint.coveragePct.toFixed(0)}%` : 'None'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={saveMissionCheckpoint}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#F8FBF9] hover:bg-emerald-50 border border-slate-200 text-slate-700 rounded flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Save</span>
                </button>
                <button
                  onClick={restoreMissionCheckpoint}
                  disabled={!checkpoint}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#F8FBF9] hover:bg-emerald-50 disabled:opacity-40 border border-slate-200 text-slate-700 rounded flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Restore</span>
                </button>
              </div>
            </div>
          </div>

          {/* Pi MissionControlService Lifecycle Controls */}
          <div className="pt-4 border-t border-emerald-900/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Server className="w-3.5 h-3.5 text-emerald-600" />
                <span>Mission Control API</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                    piStatus?.mode === 'pi_live'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : piStatus?.mode === 'pi_auth_error' || piStatus?.mode === 'pi_unreachable'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {piStatus?.mode === 'pi_live'
                    ? 'PI LIVE'
                    : piStatus?.mode === 'pi_auth_error'
                    ? 'PI AUTH ERROR'
                    : piStatus?.mode === 'pi_unreachable'
                    ? 'PI OFFLINE'
                    : 'SIM ONLY'}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshPiStatus()}
                  disabled={piStatusLoading}
                  title="Refresh Pi mission controller status"
                  className="p-1 rounded border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-600 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${piStatusLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Primary Start / Pause / Resume + Stop + Reset Controls */}
            <div className="grid grid-cols-2 gap-2">
              {!missionStarted || telemetry.phase === 'MISSION_COMPLETE' ? (
                <button
                  type="button"
                  onClick={() => void handleMissionStart()}
                  disabled={estopActive || isFaulted || missionCmdBusy}
                  title={`POST ${MISSION_CONTROL_ENDPOINTS.start}`}
                  className="px-3 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isFaulted ? 'Locked' : missionCmdBusy ? 'Starting…' : 'Start'}</span>
                </button>
              ) : running ? (
                <button
                  type="button"
                  onClick={() => void handleMissionPause()}
                  disabled={estopActive || isFaulted || missionCmdBusy}
                  title={`POST ${MISSION_CONTROL_ENDPOINTS.pause}`}
                  className="px-3 py-2 text-xs font-semibold rounded-md bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{missionCmdBusy ? 'Pausing…' : 'Pause'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleMissionResume()}
                  disabled={estopActive || isFaulted || missionCmdBusy}
                  title={`POST ${MISSION_CONTROL_ENDPOINTS.resume}`}
                  className="px-3 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isFaulted ? 'Locked' : missionCmdBusy ? 'Resuming…' : 'Resume'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleMissionStop()}
                disabled={missionCmdBusy}
                title={`POST ${MISSION_CONTROL_ENDPOINTS.stop}`}
                className="px-3 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => resetSimulation()}
              className="w-full px-3 py-1.5 text-xs font-medium rounded-md bg-[#F8FBF9] hover:bg-emerald-50 border border-slate-200 text-slate-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Workbench to Row 1</span>
            </button>

            {/* Last Dispatched Pi Lifecycle Contract Status */}
            <div className="rounded-md bg-[#F8FBF9] border border-emerald-900/10 p-2 text-[11px] font-mono space-y-1">
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span className="truncate">
                  {lastMissionCmd
                    ? lastMissionCmd.endpoint
                    : 'local://mission/standby'}
                </span>
                {lastMissionCmd && (
                  <span
                    className={`shrink-0 font-semibold ${
                      lastMissionCmd.ok
                        ? 'text-emerald-700'
                        : lastMissionCmd.simOnly
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    HTTP {lastMissionCmd.httpStatus || 'ERR'}
                  </span>
                )}
              </div>
              {lastMissionCmd ? (
                <div className="text-[10px] text-slate-500 leading-snug">
                  {lastMissionCmd.blockers.length > 0 ? (
                    <span className="text-rose-700 font-semibold">
                      Blockers: {lastMissionCmd.blockers.join(', ')}
                    </span>
                  ) : (
                    lastMissionCmd.detail
                  )}
                </div>
              ) : (
                <div className="text-[10px] text-slate-500 leading-snug">
                  {piStatus?.mode === 'pi_live'
                    ? `Pi worker ${piStatus.workerRunning ? 'active' : 'standby'} · state ${
                        piStatus.piState ?? 'IDLE'
                      }`
                    : 'Controls dispatch /start, /pause, /resume, /stop to Pi proxy.'}
                </div>
              )}
            </div>
          </div>
              </aside>
            </div>

        {/* Main Viewport Stage */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Top-Down Field + Boundary Polygon + EKF + LiDAR Map */}
          <div className="bg-white border border-[#174D36]/12 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Compass className="w-4 h-4 text-[#174D36]" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Field Map, Boundary Guard (NAV-08) &amp; Fused Pose
                  </h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                      isPiLive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {isPiLive
                      ? 'PI LIVE POSE (MEASURED ENCODER + IMU)'
                      : 'LOCAL SIMULATION ONLY (NO PHYSICAL MOTION)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500">
                  <span className="text-emerald-700 font-medium">— Fused Pose</span>
                  <span className="text-amber-600">-- Raw Odom</span>
                  <span className="text-emerald-600">□ Boundary</span>
                  <span className="text-rose-600">■ Hold Zone</span>
                </div>
              </div>

              <div className="relative rounded border border-[#174D36]/12 bg-[#F8FBF9] overflow-hidden">
                <canvas
                  ref={fieldCanvasRef}
                  width={760}
                  height={370}
                  onClick={handleFieldCanvasClick}
                  className="w-full h-auto block cursor-crosshair"
                />
                {estopActive && (
                  <div className="absolute inset-0 bg-rose-900/25 backdrop-blur-[1px] flex items-center justify-center p-4">
                    <div className="bg-white border border-rose-400 px-5 py-3 rounded-md flex items-center gap-2.5 text-rose-800 font-mono text-xs sm:text-sm shadow-sm">
                      <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
                      <span>
                        {piStatus?.mode === 'pi_live'
                          ? 'SOFTWARE STOP ENGAGED — VERIFY PHYSICAL GPIO 13 CUTOFF'
                          : 'SIMULATION STOP ACTIVE (PI UNLINKED) — VERIFY PHYSICAL GPIO 13 CUTOFF'}
                      </span>
                    </div>
                  </div>
                )}
                {!estopActive && isFaulted && (
                  <div className="absolute inset-0 bg-amber-900/20 backdrop-blur-[1px] flex items-center justify-center p-4">
                    <div className="bg-white border border-amber-400 px-5 py-3.5 rounded-md flex flex-col sm:flex-row items-center gap-3 text-amber-900 font-mono text-xs shadow-sm">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
                        <span>FAULT HALT: {faultReason}</span>
                      </div>
                      <button
                        onClick={recoverFromFault}
                        className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Validate &amp; Recover
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600">
                <span>
                  Pose: X={telemetry.x.toFixed(2)} m · Y={telemetry.y.toFixed(2)} m · Yaw={telemetry.yawDeg.toFixed(1)}°
                </span>
                <span>
                  Battery:{' '}
                  <span
                    className={
                      telemetry.phase === 'CHARGING_DOCKED'
                        ? 'text-emerald-700 font-semibold'
                        : telemetry.batteryPct < autoDockThresholdPct
                        ? 'text-rose-700 font-semibold'
                        : 'text-slate-800 font-semibold'
                    }
                  >
                    {telemetry.batteryPct.toFixed(0)}%
                  </span>{' '}
                  (Auto-Dock &lt;{autoDockThresholdPct}%) · Slip:{' '}
                  <span className={telemetry.slipResidualCm > 8 ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                    {telemetry.slipResidualCm.toFixed(1)} cm
                  </span>{' '}
                  · /cmd_vel_safe: vx={telemetry.cmdVx.toFixed(2)} m/s
                </span>
              </div>
          </div>

          {/* Simplified 2D D3 Field Grid Map (Active Agricultural Fields + Live Rover Position) */}
          <D3FieldGridMap
            roverX={telemetry.x}
            roverY={telemetry.y}
            roverYawDeg={telemetry.yawDeg}
            worldW={ROW_END_X + 1.2}
            worldH={1.8 + (NUM_ROWS - 1) * (rowWidthCm / 100)}
            phase={telemetry.phase}
            currentRow={telemetry.currentRow}
            totalRows={NUM_ROWS}
            coveragePct={telemetry.coveragePct}
            fieldQueue={fieldQueue}
            lidarConfig={lidarConfig}
            onChangeLidarConfig={(next) => {
              const metrics = computeLidarScanMetrics(next);
              handleLidarConfigChange(
                next,
                `[LiDAR] Mode updated from D3 map to ${metrics.modeLabel} (${metrics.fovDeg}° FOV, ${next.densityPct}% density).`
              );
            }}
            weatherConfig={weatherConfig}
            onChangeWeatherConfig={(next) => {
              const wImpact = computeWeatherPathfindingImpact(next);
              handleWeatherConfigChange(
                next,
                `[Weather Overlay] ${
                  next.enabled
                    ? `Enabled (${next.windSpeedKmh} km/h ${wImpact.compassLabel}, ${next.rainIntensityPct}% rain → ${wImpact.pathfindingEfficiencyPct}% efficiency)`
                    : 'Disabled from D3 map header'
                }.`
              );
            }}
            fleetWeedingBots={activeWeedingBotsForMap}
            collaborativeLinks={collaborativeLinks}
            coordinationMode={coordinationMode}
            coverageHeatmap={coverageHeatmap}
            weedDensityHeatmap={fleetSnapshot.weed_density_heatmap}
            soilHeatmap={fleetSnapshot.soil_heatmap}
            missionHistory={fleetSnapshot.mission_history}
            heatmapLayerMode={heatmapLayerMode}
            onChangeHeatmapLayerMode={handleChangeHeatmapLayerMode}
            showCollaborativeRoutes={multiVizConfig.showCollaborativeRoutes}
            showFuturePaths={multiVizConfig.showFuturePaths}
            onToggleFuturePaths={() =>
              handleChangeMultiVizConfig({
                ...multiVizConfig,
                showFuturePaths: !multiVizConfig.showFuturePaths,
              })
            }
            showCoverageHeatmap={multiVizConfig.showCoverageHeatmap}
            onToggleCoverageHeatmap={() =>
              handleChangeHeatmapLayerMode(heatmapLayerMode === 'off' ? 'weed_density' : 'off')
            }
            showCoordinationLinks={multiVizConfig.showCoordinationLinks}
            spawnOnMapClick={multiVizConfig.spawnOnMapClick}
            onToggleSpawnOnMapClick={() =>
              handleChangeMultiVizConfig({
                ...multiVizConfig,
                spawnOnMapClick: !multiVizConfig.spawnOnMapClick,
              })
            }
            onSpawnBotAtGrid={handleSpawnBotAtD3Grid}
            dynamicObstacles={fleetSnapshot.dynamic_obstacles}
            dynamicObstaclesEnabled={fleetSnapshot.dynamic_obstacles_enabled}
            onToggleDynamicObstacles={handleToggleDynamicObstacles}
            missionTasks={fleetSnapshot.mission_tasks}
            selectedMissionTaskId={selectedMissionTaskId}
            plotTaskWaypointOnMap={plotTaskWaypointOnMap}
            onTogglePlotTaskWaypoint={handleTogglePlotTaskWaypoint}
            onPlotTaskWaypointAtGrid={handlePlotMissionTaskWaypointAtD3Grid}
            formation={fleetSnapshot.formation}
            onToggleFormationControl={handleToggleFormationControl}
            autoRechargeConfig={fleetSnapshot.auto_recharge}
            batteryPhysics={fleetSnapshot.battery_physics}
            onForceLowBatteryAutoDock={() => {
              const thresh = fleetSnapshot.auto_recharge.threshold_pct;
              const affected = fleetSim.simulateLowBatteryDrain(
                'lowest_pair',
                Math.max(4, thresh - 2)
              );
              setFleetSnapshot(fleetSim.getSnapshot());
              if (affected.length > 0) {
                onLogEvent(
                  `[Grid CHG-NODE] Low-battery simulation dropped ${affected.join(', ')} below ${thresh}% — rovers automatically docking on the grid.`
                );
              }
            }}
          />

          {/* Cluster Patrol Mission Task List & Waypoint Sequencer */}
          <MissionTaskListPanel
            tasks={fleetSnapshot.mission_tasks}
            selectedTaskId={selectedMissionTaskId}
            plotOnMapActive={plotTaskWaypointOnMap}
            estopActive={estopActive}
            getClusterBotIds={(cid) => fleetSim.getClusterBotIds(cid)}
            onSelectTask={setSelectedMissionTaskId}
            onTogglePlotOnMap={handleTogglePlotTaskWaypoint}
            onCreateTask={handleCreateMissionTask}
            onUpdateTask={handleUpdateMissionTask}
            onMoveTask={handleMoveMissionTask}
            onDeleteTask={handleDeleteMissionTask}
            onStartTask={handleStartMissionTask}
            onPauseTask={handlePauseMissionTask}
            onStopTask={handleStopMissionTask}
            onAddWaypoint={handleAddMissionTaskWaypoint}
            onUpdateWaypoint={handleUpdateMissionTaskWaypoint}
            onRemoveWaypoint={handleRemoveMissionTaskWaypoint}
            onMoveWaypoint={handleMoveMissionTaskWaypoint}
            onReplaceWaypoints={handleReplaceMissionTaskWaypoints}
          />

          {/* Biodiversity & Agroecology Manager */}
          <BiodiversityManagerPanel
            activeMouseCount={0}
            capturedMiceTotal={fleetSnapshot.pests_cleared}
            ecoIndex={ecoIndex}
            pollinatorCorridorsActive={pollinatorCorridorsActive}
            onTogglePollinatorCorridors={handleTogglePollinatorCorridors}
            onDispatchPestSquad={handleDispatchPestSquad}
            onTriggerEcoSweep={handleTriggerEcoSweep}
          />

          {/* Field-to-Pond Feed Logistics Manager */}
          <LogisticsManagerPanel
            logistics={fleetSnapshot.logistics_manager}
            estopActive={estopActive}
            onToggleEnabled={handleToggleLogisticsEnabled}
            onChangeStrategy={handleChangeLogisticsStrategy}
            onToggleRoverStops={handleToggleLogisticsRoverStops}
            onToggleMultiPondChaining={handleToggleLogisticsMultiPond}
            onReoptimize={handleReoptimizeLogistics}
            onDispatchRoute={handleDispatchLogisticsRoute}
          />

          {showEfficiencyMetric && (
            <FleetEfficiencyMetricPanel
              telemetry={fleetEfficiencyTelemetry}
              onResetBaseline={handleResetEfficiencyBaseline}
              onHide={handleToggleEfficiencyMetric}
            />
          )}

          {/* Interactive Obstacle Map Editor & Fleet A* Pathfinding Grid */}
          <ObstacleMapEditor
            fleetSimulator={fleetSim}
            estopActive={estopActive}
            onLogEvent={onLogEvent}
            onSnapshotChange={handleFleetSnapshotUpdate}
          />

          {/* Scenario Presets Manager (Obstacles, Robot Positions & Weather Conditions) */}
          <ScenarioPresetsPanel
            presets={allScenarioPresets}
            activePresetId={activeScenarioPresetId}
            currentObstacles2DCount={obstacles.length}
            currentStaticBarriersCount={fleetSnapshot.static_barriers.length}
            currentRobotCount={fleetWeedingBots.length}
            currentCoordinationMode={coordinationMode}
            currentWeather={weatherConfig}
            dynamicObstaclesEnabled={fleetSnapshot.dynamic_obstacles_enabled}
            dynamicObstacleCount={fleetSnapshot.dynamic_obstacles.length}
            totalPathReroutes={fleetSnapshot.obstacle_grid.total_reroutes}
            onToggleDynamicObstacles={handleToggleDynamicObstacles}
            onSpawnDynamicObstacles={handleSpawnDynamicObstacles}
            onSaveNewPreset={handleSaveNewScenarioPreset}
            onLoadPreset={handleLoadScenarioPreset}
            onOverwritePreset={handleOverwriteScenarioPreset}
            onDeletePreset={handleDeleteScenarioPreset}
          />

          {/* Dedicated Vision Node Crop-Row Alignment Visualization Block */}
          <CropRowAlignmentGauge alignment={visionAlignment} />
        </div>
          </div>

          {/* Live Fleet Telemetry Recharts Dashboard (Battery Voltage, Motor Current, Signal Strength) */}
          {showFleetTelemetry && (
            <FleetTelemetryView
              snapshot={fleetSnapshot}
              estopActive={estopActive}
              onHide={handleToggleFleetTelemetry}
            />
          )}

          {/* Real-Time Soil Moisture & Compaction Spatial Heatmap & Telemetry Diagnostics */}
          {showFleetTelemetry && (
            <SoilDiagnosticsDashboardPanel
              soilHeatmap={fleetSnapshot.soil_heatmap}
              estopActive={estopActive}
              onSubsoilAerate={(target) => {
                const treated = fleetSim.subsoilAerateSector(target);
                handleFleetSnapshotUpdate(fleetSim.getSnapshot());
                onLogEvent(
                  `[Soil Diagnostics] Subsoil aeration completed for ${
                    target === 'all' ? 'all sectors' : target
                  } (${treated} spatial cells relieved).`
                );
              }}
            />
          )}

          {/* D3-Based Mission Success Rate Chart (Identified vs Eradicated Weeds) */}
          <D3MissionSuccessRateChart
            data={successRateHistory}
            scenarioTitle={missionBriefing.missionTitle}
            elapsedSec={Math.round(telemetry.elapsedWallSec || 0)}
            onReset={() => {
              setSuccessRateHistory([
                { timeSec: 0, timeLabel: '0s', identifiedPct: 0, eradicatedPct: 0, identifiedCount: 0, eradicatedCount: 0, totalWeeds: simRef.current.targets.length },
              ]);
              onLogEvent('[Mission Success] Reset identified vs eradicated weeds timeline.');
            }}
          />

          {/* D3-Based Predicted Time to Completion (ETA) Chart */}
          <D3MissionCompletionETAChart
            elapsedSec={Math.round(telemetry.elapsedWallSec || 0)}
            totalEstimatedSec={95}
            weatherEfficiencyPct={fleetSnapshot.weather.pathfinding_efficiency_pct ?? 100}
            obstacleReroutes={fleetSnapshot.obstacle_grid.total_reroutes ?? 0}
            activeRobotsCount={fleetSnapshot.nodes.filter((n) => n.role === 'weeding').length}
            coveragePct={telemetry.coveragePct}
          />

          {/* 60-Second Fleet Movement Replay & Analysis Panel */}
          <FleetReplayPanel
            frames={fleetReplayFrames}
            isPlaying={isReplayPlaying}
            playbackIndex={fleetReplayIndex}
            playbackSpeed={fleetReplaySpeed}
            isRecording={!isReplayPlaying}
            onTogglePlay={() => {
              if (fleetReplayFrames.length === 0) return;
              setIsReplayPlaying((prev) => !prev);
              onLogEvent(!isReplayPlaying ? '[Replay] Started fleet movement replay playback.' : '[Replay] Paused fleet movement replay playback.');
            }}
            onSetSpeed={(spd) => {
              setFleetReplaySpeed(spd);
              onLogEvent(`[Replay] Playback speed set to ${spd}x.`);
            }}
            onSeek={(idx) => {
              setFleetReplayIndex(idx);
              setIsReplayPlaying(false);
            }}
            onReset={() => {
              setFleetReplayFrames([]);
              setFleetReplayIndex(0);
              setIsReplayPlaying(false);
              onLogEvent('[Replay] Cleared 60s fleet movement replay buffer.');
            }}
          />

          {/* Full-Width Telemetry Strip, Mission Queues & Turn Analytics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#174D36]/12 rounded-lg p-4">
              <div className="text-xs text-slate-500">Navigation State Machine</div>
              <div
                className={`text-base font-mono font-semibold mt-1 truncate ${
                  telemetry.phase === 'FAULT' || telemetry.phase === 'ESTOP_HALTED'
                    ? 'text-rose-700'
                    : telemetry.phase === 'OBSTACLE_HOLD'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {telemetry.phase}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                Row {telemetry.currentRow} of {NUM_ROWS} · Single ESP32 Bus
              </div>
            </div>

            <div className="bg-white border border-[#174D36]/12 rounded-lg p-4">
              <div className="text-xs text-slate-500">Fused vs Raw Odom Drift</div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-mono font-semibold tabular-nums text-emerald-700">
                  {telemetry.ekfDriftCm.toFixed(1)}
                </span>
                <span className="text-xs font-mono text-slate-500">cm</span>
              </div>
              <div className="text-xs font-mono tabular-nums text-amber-700 mt-1">
                Raw Wheel Odom: {telemetry.rawOdomDriftCm.toFixed(1)} cm
              </div>
            </div>

            <div className="bg-white border border-[#174D36]/12 rounded-lg p-4">
              <div className="text-xs text-slate-500">Obstacle Sensor (NAV-05/09)</div>
              <div
                className={`text-base font-mono font-semibold mt-1 ${
                  telemetry.collisionState === 'SENSOR_FAULT' || telemetry.collisionState === 'STOP'
                    ? 'text-rose-700'
                    : telemetry.collisionState === 'SLOWDOWN'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {telemetry.collisionState === 'SENSOR_FAULT'
                  ? '✖ SENSOR_FAULT (-1)'
                  : telemetry.collisionState === 'STOP'
                  ? '■ OBSTACLE_HOLD'
                  : telemetry.collisionState === 'SLOWDOWN'
                  ? '▲ SLOWDOWN (45%)'
                  : '● CLEAR'}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1">
                VL53L0X + LiDAR · Zero Auto-Dodge
              </div>
            </div>

            <div className="bg-white border border-[#174D36]/12 rounded-lg p-4">
              <div className="text-xs text-slate-500">Verified Coverage (NAV-11)</div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                  {telemetry.coveragePct.toFixed(1)}
                </span>
                <span className="text-xs font-mono text-slate-500">%</span>
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                Rows Complete: {telemetry.completedRows}/{NUM_ROWS} ·{' '}
                {missionMode === 'nav_only'
                  ? 'Treatment Off'
                  : `Hook ${telemetry.hooksServiced}/${telemetry.totalHooks}`}
              </div>
            </div>
          </div>

          {/* Reorderable Pending Field Priority Queue / Mission List */}
          <FieldMissionQueuePanel
            queue={fieldQueue}
            activeCoveragePct={telemetry.coveragePct}
            activePhase={telemetry.phase}
            estopActive={estopActive}
            isFaulted={isFaulted}
            fieldNotes={fieldNotes}
            cloudSyncUser={
              cloudUser
                ? { displayName: cloudUser.displayName, email: cloudUser.email }
                : null
            }
            cloudSyncBusy={cloudSyncBusy}
            onSignInCloudSync={() => void handleSignInCloudSync()}
            onSignOutCloudSync={() => void handleSignOutCloudSync()}
            onSaveFieldNote={handleSaveFieldNote}
            onDeleteFieldNote={handleDeleteFieldNote}
            onMovePendingField={handleMovePendingField}
            onPromotePendingToNext={handlePromotePendingToNext}
            onReorderPendingFields={handleReorderPendingFields}
            onDispatchNextField={handleDispatchNextField}
            onResetQueue={handleResetFieldQueue}
          />

          {/* Interactive Weed-Clearing Waypoint Editor */}
          <WaypointEditorPanel
            waypoints={waypoints}
            activeWaypointIdx={activeWaypointIdx}
            navRouteMode={navRouteMode}
            mapClickMode={mapClickMode}
            maxX={ROW_END_X + 1.2}
            maxY={1.8 + (NUM_ROWS - 1) * (rowWidthCm / 100)}
            rowWidthM={rowWidthCm / 100}
            disabled={estopActive || isFaulted}
            onChangeNavRouteMode={(mode) => {
              setNavRouteMode(mode);
              onLogEvent(
                mode === 'waypoints'
                  ? '[Navigation] Switched controller to Custom Waypoint Weed-Clearing Cycle.'
                  : '[Navigation] Switched controller to Standard Boustrophedon Row Follower.'
              );
            }}
            onChangeMapClickMode={setMapClickMode}
            onAddWaypoint={handleAddWaypoint}
            onUpdateWaypoint={handleUpdateWaypoint}
            onRemoveWaypoint={handleRemoveWaypoint}
            onMoveWaypoint={handleMoveWaypoint}
            onClearWaypoints={handleClearWaypoints}
            onLoadPreset={handleLoadWaypointPreset}
            onRunWaypointCycle={handleRunWaypointCycle}
          />

          {/* Time-Series Telemetry Chart */}
          <div className="bg-white border border-[#174D36]/12 rounded-lg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Localization Drift &amp; Row-Tracking Error (cm)
                </h3>
                <p className="text-xs text-slate-500">
                  Compares uncorrected raw wheel odometry drift against Encoder+IMU fusion and visual row centerline error.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono text-slate-600">
                <span className="text-emerald-700 font-medium">— Centerline |e_y|</span>
                <span className="text-teal-600">— Fused Drift</span>
                <span className="text-amber-600">-- Raw Wheel Drift</span>
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={DRIFT_CHART_MARGIN}>
                  <CartesianGrid stroke="#E2ECE6" strokeDasharray="3 3" />
                  <XAxis dataKey="t" stroke="#64748B" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748B" fontSize={11} tickLine={false} unit="cm" />
                  <Tooltip contentStyle={DRIFT_CHART_TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="latErrorCm" name="Centerline |e_y|" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="ekfDriftCm" name="Fused Drift" stroke="#0D9488" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="rawOdomDriftCm" name="Raw Wheel Drift" stroke="#D97706" strokeWidth={1.75} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Vision-Based row_end_detection Service & Turn Execution Alert Console */}
          <RowEndDetectionPanel
            snapshot={rowEndSnapshot}
            config={rowEndConfig}
            currentMissionPhase={telemetry.phase}
            estopActive={estopActive}
            isFaulted={isFaulted}
            onUpdateConfig={handleUpdateRowEndConfig}
            onExecuteTurn={() => dispatchHeadlandTurn('operator')}
            onDismissAlert={handleDismissRowEndAlert}
            onInvokeServiceCheck={handleInvokeRowEndCheck}
            onJumpToRowEndTest={handleJumpToRowEndTest}
          />

          {/* Headland Turn-Completion Accuracy Telemetry Dashboard (IMU vs. Calculated Trajectory) */}
          <TurnAccuracyDashboard
            liveTurn={liveTurnTelemetry}
            samples={turnSamples}
            completedTurns={completedTurns}
            onTestHeadlandTurn={handleJumpToRowEndTest}
            disabled={estopActive || isFaulted}
          />

          {/* MaixSense-A075V Corner Verification, IR Thermal Safety & Hugging Face Model Cards */}
          <MaixSenseThermalCornerPanel
            roverX={telemetry.x}
            roverY={telemetry.y}
            roverYawDeg={telemetry.yawDeg}
            roverPhase={telemetry.phase}
            collisionState={telemetry.collisionState}
            rowEndConf={telemetry.rowEndConf}
            onDiagnosticsChange={setMaixDiagnostics}
            onLogEvent={onLogEvent}
          />
        </div>

        {/* Right-Side Sticky Android Mobile Companion App Preview */}
        <div className="xl:col-span-3">
          <MobileAppPreview
            roverX={telemetry.x}
            roverY={telemetry.y}
            roverYawDeg={telemetry.yawDeg}
            phase={telemetry.phase}
            currentRow={telemetry.currentRow}
            totalRows={NUM_ROWS}
            coveragePct={telemetry.coveragePct}
            running={running}
            estopActive={estopActive}
            piMode={piStatus?.mode ?? 'sim_only'}
            waypoints={waypoints}
            activeWaypointIdx={activeWaypointIdx}
            navRouteMode={navRouteMode}
            diagnostics={maixDiagnostics}
            worldW={ROW_END_X + 1.2}
            worldH={1.8 + (NUM_ROWS - 1) * (rowWidthCm / 100)}
            onStartOrResume={() => {
              if (!missionStarted) {
                void handleMissionStart();
              } else {
                void handleMissionResume();
              }
            }}
            onPause={() => void handleMissionPause()}
            onStop={() => void handleMissionStop()}
            onRunWaypoints={handleRunWaypointCycle}
          />
        </div>
      </div>

      {/* Pre-Start Mission Briefing Modal */}
      <MissionBriefingModal
        open={briefingModalOpen}
        initialObjectives={missionBriefing}
        activeFieldLabel={(() => {
          const activeQ = fieldQueue.find((q: FieldMissionQueueItem) => q.status === 'active');
          return activeQ ? `${activeQ.fieldCode} · ${activeQ.name}` : undefined;
        })()}
        isSimulationRunning={running}
        missionStarted={missionStarted}
        launchIntent={briefingLaunchIntent}
        speedLimitMps={speedLimit}
        rowCount={NUM_ROWS}
        onClose={() => setBriefingModalOpen(false)}
        onSaveOnly={handleSaveBriefingOnly}
        onConfirmAndStart={handleConfirmBriefingAndStart}
      />
    </div>
  );
};

// ─── Canvas Renderers (White + Botanical Green Light Theme) ───────────────────

function drawFieldCanvas(
  canvas: HTMLCanvasElement | null,
  s: any,
  p: {
    rowWidthM: number;
    obstacles: Obstacle[];
    missionMode: string;
    waypoints?: FieldWaypoint[];
    activeWaypointIdx?: number;
    navRouteMode?: NavRouteMode;
    autoDockThresholdPct?: number;
  }
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const rw = p.rowWidthM;
  const worldW = ROW_END_X + 1.2;
  const worldH = 1.8 + (NUM_ROWS - 1) * rw;

  const toX = (xm: number) => (xm / worldW) * W;
  const toY = (ym: number) => (ym / worldH) * H;
  const scaleX = W / worldW;

  // Crisp agronomic white-sage map canvas
  ctx.fillStyle = '#F8FBF9';
  ctx.fillRect(0, 0, W, H);

  // Metric grid
  ctx.strokeStyle = '#E5EFE9';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= worldW; gx += 1) {
    ctx.beginPath();
    ctx.moveTo(toX(gx), 0);
    ctx.lineTo(toX(gx), H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= worldH; gy += 0.6) {
    ctx.beginPath();
    ctx.moveTo(0, toY(gy));
    ctx.lineTo(W, toY(gy));
    ctx.stroke();
  }

  // NAV-08 Inset Field Boundary Polygon Safety Margin
  const marginM = 0.28;
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(
    toX(marginM),
    toY(marginM),
    toX(worldW - marginM) - toX(marginM),
    toY(worldH - marginM) - toY(marginM)
  );
  ctx.setLineDash([]);

  // Headland boundaries
  ctx.strokeStyle = '#CBD5E1';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(toX(ROW_START_X), toY(marginM));
  ctx.lineTo(toX(ROW_START_X), toY(worldH - marginM));
  ctx.moveTo(toX(ROW_END_X), toY(marginM));
  ctx.lineTo(toX(ROW_END_X), toY(worldH - marginM));
  ctx.stroke();
  ctx.setLineDash([]);

  const labelY = Math.max(15, toY(marginM) - 7);
  ctx.font = '10px "IBM Plex Mono", monospace';
  const headerLabels: Array<[string, number]> = [
    ['WEST HEADLAND', toX(marginM) + 6],
    ['BOUNDARY GUARD MARGIN (NAV-08)', toX(ROW_START_X) + 8],
    ['EAST HEADLAND', toX(ROW_END_X) + 8],
  ];
  for (const [text, lx] of headerLabels) {
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(248, 251, 249, 0.92)';
    ctx.fillRect(lx - 3, labelY - 10, tw + 6, 13);
    ctx.fillStyle = '#475569';
    ctx.fillText(text, lx, labelY);
  }

  // Dedicated Battery Charging Station Node (CHG-01) on West Headland
  {
    const chgX = toX(FIELD_CHARGING_STATION_NODE.x);
    const chgY = toY(FIELD_CHARGING_STATION_NODE.y);
    const padW = Math.max(36, FIELD_CHARGING_STATION_NODE.padHalfW * 2 * scaleX);
    const padH = Math.max(30, FIELD_CHARGING_STATION_NODE.padHalfH * 2 * (H / worldH));
    const isDockedCharging = s.phase === 'CHARGING_DOCKED';
    const isAutoDocking = s.phase === 'AUTO_DOCK_RETURN';

    // Inductive apron pad
    ctx.fillStyle = isDockedCharging
      ? '#D1FAE5'
      : isAutoDocking
      ? '#FEF3C7'
      : '#ECFDF5';
    ctx.strokeStyle = isDockedCharging
      ? '#059669'
      : isAutoDocking
      ? '#D97706'
      : '#047857';
    ctx.lineWidth = isDockedCharging || isAutoDocking ? 2.2 : 1.5;
    ctx.fillRect(chgX - padW * 0.5, chgY - padH * 0.5, padW, padH);
    ctx.strokeRect(chgX - padW * 0.5, chgY - padH * 0.5, padW, padH);

    // Inductive coil ring
    ctx.beginPath();
    ctx.arc(chgX, chgY, Math.min(padW, padH) * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = isDockedCharging ? '#10B981' : isAutoDocking ? '#F59E0B' : '#34D399';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Lightning glyph inside pad
    ctx.beginPath();
    ctx.moveTo(chgX + 2, chgY - 6);
    ctx.lineTo(chgX - 3, chgY + 1);
    ctx.lineTo(chgX + 0.5, chgY + 1);
    ctx.lineTo(chgX - 2, chgY + 6);
    ctx.lineTo(chgX + 3, chgY - 1);
    ctx.lineTo(chgX - 0.5, chgY - 1);
    ctx.closePath();
    ctx.fillStyle = isDockedCharging ? '#047857' : isAutoDocking ? '#D97706' : '#059669';
    ctx.fill();

    // Label & auto-dock threshold badge
    const thresh = p.autoDockThresholdPct ?? 20;
    const chgLabel = isDockedCharging
      ? `CHG-01 · ${Math.round(s.batteryPct ?? 0)}%`
      : `CHG-01 <${thresh}%`;
    ctx.font = 'bold 9.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = isDockedCharging ? '#065F46' : isAutoDocking ? '#B45309' : '#047857';
    ctx.fillText(chgLabel, chgX, chgY + padH * 0.5 + 11);
    ctx.textAlign = 'left';

    // Auto-dock navigation vector line from rover to CHG-01 when returning/docking
    if (isAutoDocking) {
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(s.x), toY(s.y));
      ctx.lineTo(chgX, chgY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Crop ridges
  for (let r = 0; r <= NUM_ROWS; r++) {
    const ridgeY = 0.9 + (r - 0.5) * rw;
    const py = toY(ridgeY);
    ctx.fillStyle = 'rgba(22, 163, 74, 0.14)';
    ctx.fillRect(toX(ROW_START_X), py - 9, toX(ROW_END_X) - toX(ROW_START_X), 18);

    for (let cx = ROW_START_X + 0.18; cx < ROW_END_X - 0.1; cx += 0.36) {
      ctx.beginPath();
      ctx.arc(toX(cx), py, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#16A34A';
      ctx.fill();
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Row centerlines & per-row verified coverage
  for (let r = 0; r < NUM_ROWS; r++) {
    const cy = rowCenterY(r, rw);
    ctx.strokeStyle = r === s.rowIdx ? 'rgba(5, 150, 105, 0.55)' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(toX(ROW_START_X), toY(cy));
    ctx.lineTo(toX(ROW_END_X), toY(cy));
    ctx.stroke();
    ctx.setLineDash([]);

    const pct = Math.round((s.rowProgress[r] || 0) * 100);
    ctx.fillStyle = r === s.rowIdx ? '#047857' : pct >= 95 ? '#15803D' : '#64748B';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.fillText(`ROW ${r + 1} (${pct}%)`, toX(ROW_START_X) + 6, toY(cy) - 5);
  }

  // Modular Treatment Hook stations
  if (p.missionMode === 'treatment_hook') {
    for (const t of s.targets as HookTarget[]) {
      ctx.beginPath();
      ctx.arc(toX(t.x), toY(t.y), t.serviced ? 3.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = t.serviced ? '#CBD5E1' : '#D97706';
      ctx.fill();
    }
  }

  // Raw wheel odometry path
  if (s.rawPath.length > 1) {
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    s.rawPath.forEach((pt: { x: number; y: number }, i: number) => {
      if (i === 0) ctx.moveTo(toX(pt.x), toY(pt.y));
      else ctx.lineTo(toX(pt.x), toY(pt.y));
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Fused localization trajectory
  if (s.ekfPath.length > 1) {
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    s.ekfPath.forEach((pt: { x: number; y: number }, i: number) => {
      if (i === 0) ctx.moveTo(toX(pt.x), toY(pt.y));
      else ctx.lineTo(toX(pt.x), toY(pt.y));
    });
    ctx.stroke();
  }

  // Headland U-turn waypoints
  if (s.phase === 'NAV2_HEADLAND_TURN' && s.turnWaypoints.length > 0) {
    ctx.strokeStyle = '#0D9488';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toX(s.x), toY(s.y));
    for (let i = s.turnWpIdx; i < s.turnWaypoints.length; i++) {
      ctx.lineTo(toX(s.turnWaypoints[i].x), toY(s.turnWaypoints[i].y));
    }
    ctx.stroke();
    s.turnWaypoints.forEach((wp: { x: number; y: number }) => {
      ctx.beginPath();
      ctx.arc(toX(wp.x), toY(wp.y), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#0D9488';
      ctx.fill();
    });
  }

  // Obstacles
  for (const obs of p.obstacles) {
    ctx.beginPath();
    ctx.arc(toX(obs.x), toY(obs.y), obs.r * scaleX, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(225, 29, 72, 0.18)';
    ctx.fill();
    ctx.strokeStyle = '#E11D48';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Custom Weed-Clearing Waypoint Path & Numbered Pins
  if (p.waypoints && p.waypoints.length > 0) {
    if (p.waypoints.length > 1) {
      ctx.strokeStyle =
        p.navRouteMode === 'waypoints' ? 'rgba(234, 88, 12, 0.85)' : 'rgba(14, 116, 144, 0.45)';
      ctx.lineWidth = p.navRouteMode === 'waypoints' ? 2.4 : 1.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      p.waypoints.forEach((wp, idx) => {
        if (idx === 0) ctx.moveTo(toX(wp.x), toY(wp.y));
        else ctx.lineTo(toX(wp.x), toY(wp.y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    p.waypoints.forEach((wp, idx) => {
      const wx = toX(wp.x);
      const wy = toY(wp.y);
      const isActive = p.navRouteMode === 'waypoints' && idx === (p.activeWaypointIdx ?? 0) && !wp.visited;

      if (isActive) {
        ctx.beginPath();
        ctx.arc(wx, wy, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.fill();
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(wx, wy, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = wp.visited ? '#059669' : wp.treatWeed ? '#EA580C' : '#0284C7';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), wx, wy + 0.5);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    });
  }

  // 2D LiDAR rays
  const rx = toX(s.x);
  const ry = toY(s.y);
  for (let i = 0; i < 36; i++) {
    const ang = s.yaw + (i / 36) * Math.PI * 2;
    let maxR = 1.15;
    for (const obs of p.obstacles) {
      const dx = obs.x - s.x;
      const dy = obs.y - s.y;
      const proj = dx * Math.cos(ang) + dy * Math.sin(ang);
      if (proj > 0 && proj < maxR) {
        const perp = Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang));
        if (perp < obs.r) maxR = Math.max(0.15, proj - obs.r);
      }
    }
    ctx.strokeStyle = maxR < 0.7 ? 'rgba(225, 29, 72, 0.55)' : 'rgba(5, 150, 105, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(toX(s.x + Math.cos(ang) * maxR), toY(s.y + Math.sin(ang) * maxR));
    ctx.stroke();
  }

  // Rover chassis + Hold polygons
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(s.yaw);

  ctx.strokeStyle = s.collisionState === 'SLOWDOWN' ? 'rgba(217, 119, 6, 0.9)' : 'rgba(217, 119, 6, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-0.22 * scaleX, -0.22 * scaleX, 0.87 * scaleX, 0.44 * scaleX);

  ctx.strokeStyle =
    s.collisionState === 'STOP' || s.collisionState === 'SENSOR_FAULT'
      ? 'rgba(225, 29, 72, 0.95)'
      : 'rgba(225, 29, 72, 0.4)';
  ctx.strokeRect(-0.18 * scaleX, -0.14 * scaleX, 0.48 * scaleX, 0.28 * scaleX);

  const bodyL = 26;
  const bodyW = 16;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-bodyL / 2 + 2, -bodyW / 2 - 4, 8, 4);
  ctx.fillRect(bodyL / 2 - 10, -bodyW / 2 - 4, 8, 4);
  ctx.fillRect(-bodyL / 2 + 2, bodyW / 2, 8, 4);
  ctx.fillRect(bodyL / 2 - 10, bodyW / 2, 8, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = s.phase === 'CHARGING_DOCKED' ? '#F59E0B' : '#047857';
  ctx.lineWidth = 2;
  ctx.fillRect(-bodyL / 2, -bodyW / 2, bodyL, bodyW);
  ctx.strokeRect(-bodyL / 2, -bodyW / 2, bodyL, bodyW);

  // Forward nav camera FOV cone
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.beginPath();
  ctx.moveTo(bodyL / 2, 0);
  ctx.lineTo(bodyL / 2 + 46, -24);
  ctx.lineTo(bodyL / 2 + 46, 24);
  ctx.closePath();
  ctx.fill();

  if (s.phase === 'TREATMENT_HOOK_HOLD') {
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(217, 119, 6, 0.75)';
    ctx.fill();
  }

  ctx.restore();

  // Rover Battery SoC Chip above chassis when low, auto-docking, or charging
  const soc = typeof s.batteryPct === 'number' ? Math.round(s.batteryPct) : 100;
  const thresh = p.autoDockThresholdPct ?? 20;
  if (s.phase === 'CHARGING_DOCKED' || s.phase === 'AUTO_DOCK_RETURN' || soc < thresh + 10) {
    const tag =
      s.phase === 'CHARGING_DOCKED'
        ? `CHG ${soc}%`
        : s.phase === 'AUTO_DOCK_RETURN'
        ? `DOCKING ${soc}%`
        : `BAT ${soc}%`;
    ctx.font = 'bold 9px "IBM Plex Mono", monospace';
    const tw = ctx.measureText(tag).width + 8;
    ctx.fillStyle =
      s.phase === 'CHARGING_DOCKED'
        ? '#047857'
        : soc < thresh
        ? '#DC2626'
        : '#D97706';
    ctx.fillRect(rx - tw / 2, ry - 26, tw, 13);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(tag, rx, ry - 16.5);
    ctx.textAlign = 'left';
  }
}
