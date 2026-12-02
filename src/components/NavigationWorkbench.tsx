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
import { MissionProgressTimeline } from './MissionProgressTimeline';
import { RowEndDetectionPanel } from './RowEndDetectionPanel';
import { SensorHealthCard } from './SensorHealthCard';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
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
  CollaborativeLinkRecord,
  CollaborativePathMode,
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
  SpawnLocationPreset,
} from '../game/fleetNetworkSimulator';
import {
  WeatherOverlayConfig,
  computeWeatherPathfindingImpact,
} from '../game/weatherPhysics';

interface Props {
  estopActive: boolean;
  sharedFleetSimulator?: FleetDigitalTwinSimulator;
  onLogEvent: (msg: string) => void;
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

function makeInitialHookTargets(rowWidthM: number): HookTarget[] {
  const spots: HookTarget[] = [];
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
  const [piStatus, setPiStatus] = useState<MissionControlStatus | null>(null);
  const [piStatusLoading, setPiStatusLoading] = useState<boolean>(false);
  const [lastMissionCmd, setLastMissionCmd] = useState<MissionCommandResult | null>(null);
  const [missionCmdBusy, setMissionCmdBusy] = useState<boolean>(false);
  const [speedLimit, setSpeedLimit] = useState<number>(0.18);
  const [stanleyGain, setStanleyGain] = useState<number>(1.8);
  const [rowWidthCm, setRowWidthCm] = useState<number>(60);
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
        .filter((n) => n.role === 'weeding')
        .map((n) => ({
          deviceId: n.device_id,
          xM: n.payload.world_pose.x_m,
          zM: n.payload.world_pose.z_m,
          headingRad: n.payload.world_pose.heading_rad,
          pathWaypoints: n.payload.path_waypoints,
          efficiencyPct: n.payload.efficiency_pct,
          firing: n.firing,
          targetCoords: n.payload.target_coords,
          targetFieldLabel: n.payload.target_field_label,
          coordinationPartnerId: n.payload.coordination_partner_id,
          userSpawned: n.payload.user_spawned,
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
      setFleetWeedingBots(mapSnapshotToWeedingBots(snap));
      setCollaborativeLinks(snap.collaborative_links);
      setCoordinationMode(snap.coordination_mode);
    },
    [mapSnapshotToWeedingBots]
  );

  const handleWeatherConfigChange = useCallback(
    (next: WeatherOverlayConfig, logMessage?: string) => {
      setWeatherConfig(next);
      fleetSim.setWeatherConditions(next);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      if (logMessage) {
        onLogEvent(logMessage);
      }
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

  const handleChangeMultiVizConfig = useCallback(
    (next: MultiWeedingVisualizationConfig) => {
      setMultiVizConfig(next);
      try {
        window.localStorage.setItem('agrirover_multi_weeding_viz_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
    },
    []
  );

  const handleChangeCoordinationMode = useCallback(
    (mode: CollaborativePathMode) => {
      fleetSim.setCoordinationMode(mode);
      handleFleetSnapshotUpdate(fleetSim.getSnapshot());
      onLogEvent(`[Swarm] Collaborative pathing mode switched to ${mode.toUpperCase()}.`);
    },
    [fleetSim, handleFleetSnapshotUpdate, onLogEvent]
  );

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
  ]);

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
    if (s.phase === 'MISSION_COMPLETE' || s.phase === 'NAV2_HEADLAND_TURN') {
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

  const resetSimulation = (newRowWidthCm = rowWidthCm) => {
    const rw = newRowWidthCm / 100;
    const startY = rowCenterY(0, rw) + 0.05;
    setSensorFaultInjected(false);
    setFaultReason(null);
    setObstacles([]);
    setMissionStarted(false);
    setRunning(false);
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
      targets: makeInitialHookTargets(rw),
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
    };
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

  const handleMissionStart = useCallback(async () => {
    if (estopActive || faultReason !== null || sensorFaultInjected || missionCmdBusy) return;
    setMissionCmdBusy(true);
    const result = await missionControlService.startMission({
      source_type: 'live_capture',
      nav_only: missionMode === 'nav_only',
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

    if (result.piExecuted && result.ok) {
      // Pi Live Mode: DO NOT start local physics simulation — let live Pi encoder/IMU telemetry drive the map!
      setMissionStarted(true);
      setRunning(true);
      onLogEvent(
        `[Pi Mission API] POST ${MISSION_CONTROL_ENDPOINTS.start} accepted (HTTP ${result.httpStatus}, nav_only=${
          missionMode === 'nav_only'
        }, state=${result.state ?? 'NAVIGATING_ROW'}) — tracking measured Pi pose.`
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
        `[Sim Only] POST ${MISSION_CONTROL_ENDPOINTS.start} returned HTTP ${result.httpStatus} (PI_ROBOT_URL unset) — local workbench simulation started.`
      );
    }
  }, [
    estopActive,
    faultReason,
    sensorFaultInjected,
    missionCmdBusy,
    missionMode,
    speedLimit,
    onLogEvent,
    refreshPiStatus,
  ]);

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

        if (s.collisionState === 'STOP') {
          vx = 0;
          wz = 0;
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
      });

      if (now - s.lastTelemetrySync > 125) {
        s.lastTelemetrySync = now;
        const rawDriftCm = Math.hypot(s.rawX - s.x, s.rawY - s.y) * 100;
        const ekfDriftCm = 0.7 + Math.abs(Math.sin(s.simSeconds * 0.8)) * 0.6;
        const coveragePct = (s.rowProgress.reduce((a, b) => a + b, 0) / NUM_ROWS) * 100;
        const completedRows = s.rowProgress.filter((v) => v >= 0.95).length;

        const displayPhase: MissionPhase = p.estopActive
          ? 'ESTOP_HALTED'
          : p.faultReason !== null || p.sensorFaultInjected
          ? 'FAULT'
          : !p.running
          ? 'PAUSED'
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
          hooksServiced: s.targets.filter((t) => t.serviced).length,
          totalHooks: s.targets.length,
          cmdVx: s.cmdVx,
          cmdWz: s.cmdWz,
          boundaryOk: s.boundaryOk,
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
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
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
            onClick={() => void refreshPiStatus()}
            disabled={piStatusLoading}
            title="Refresh Mission Status"
            className="p-1.5 rounded-md border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-600 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${piStatusLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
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
                onChangeCoordinationMode={handleChangeCoordinationMode}
                onChangeVizConfig={handleChangeMultiVizConfig}
                onSpawnRobot={handleSpawnWeedingRobot}
                onSetRobotCount={handleSetWeedingRobotCount}
                onRemoveRobot={handleRemoveWeedingRobot}
                onResetDefaultFleet={handleResetDefaultWeedingFleet}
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
                  Slip Residual:{' '}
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
            fleetWeedingBots={fleetWeedingBots}
            collaborativeLinks={collaborativeLinks}
            coordinationMode={coordinationMode}
            showCollaborativeRoutes={multiVizConfig.showCollaborativeRoutes}
            showCoordinationLinks={multiVizConfig.showCoordinationLinks}
            spawnOnMapClick={multiVizConfig.spawnOnMapClick}
            onToggleSpawnOnMapClick={() =>
              handleChangeMultiVizConfig({
                ...multiVizConfig,
                spawnOnMapClick: !multiVizConfig.spawnOnMapClick,
              })
            }
            onSpawnBotAtGrid={handleSpawnBotAtD3Grid}
          />

          {/* Interactive Obstacle Map Editor & Fleet A* Pathfinding Grid */}
          <ObstacleMapEditor
            fleetSimulator={fleetSim}
            estopActive={estopActive}
            onLogEvent={onLogEvent}
            onSnapshotChange={handleFleetSnapshotUpdate}
          />

          {/* Dedicated Vision Node Crop-Row Alignment Visualization Block */}
          <CropRowAlignmentGauge alignment={visionAlignment} />
        </div>
          </div>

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
  ctx.strokeStyle = '#047857';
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
}
