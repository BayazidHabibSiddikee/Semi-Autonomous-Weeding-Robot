import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  BatteryCharging,
  CloudRain,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  Gauge,
  Layers,
  ListChecks,
  LocateFixed,
  Maximize2,
  Navigation,
  Radar,
  RotateCcw,
  Rows3,
  Users,
  Zap,
} from 'lucide-react';
import {
  generateBangladeshPlainLayout,
  SubfieldKind,
  SubfieldPolygon,
} from '../game/bangladeshPlain';
import { CROP_FIELDS, CropFieldSpec } from '../game/fieldTypesCatalog';
import {
  ALL_CULTIVATED_FIELDS,
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  FARM_ROAD_SEGMENTS,
  FLOWER_GARDENS,
  HERO_FIELD_OFFSET,
  getClearBundSubSegments,
} from '../game/worldLayout';
import {
  OBSTACLE_GRID_COLS,
  OBSTACLE_GRID_ROWS,
  getCellWorldBounds,
  worldToGridCell,
} from '../game/gridPathfinder';
import {
  AdaptiveZoneStop,
  ClusterMissionTask,
  CollaborativeLinkRecord,
  CollaborativePathMode,
  CoverageHeatmapCellRecord,
  CoverageHeatmapSnapshot,
  DynamicObstacleCell,
  DynamicObstacleKind,
  FleetDigitalTwinSnapshot,
  HeatmapOverlayMode,
  MissionHistoryRecord,
  SoilConditionHeatmapSnapshot,
  SoilHeatmapCellRecord,
  SwarmFormationSnapshot,
  WeedDensityHeatmapCellRecord,
  WeedDensityHeatmapSnapshot,
  getRobotClusterDescriptor,
} from '../game/fleetNetworkSimulator';
import {
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  WeatherOverlayConfig,
  computeWeatherPathfindingImpact,
} from '../game/weatherPhysics';
import { FieldMissionQueueItem } from './FieldMissionQueuePanel';

export type LidarScanMode = '360' | 'forward' | 'sector_240';

export interface WorkbenchLidarConfig {
  enabled: boolean;
  mode: LidarScanMode;
  rangeM: number;
  densityPct: number;
}

export const DEFAULT_WORKBENCH_LIDAR_CONFIG: WorkbenchLidarConfig = {
  enabled: true,
  mode: '360',
  rangeM: 8.5,
  densityPct: 75,
};

export interface LidarScanMetrics {
  fovDeg: number;
  rayCount: number;
  samplesPerRay: number;
  pointsPerSec: number;
  angularStepDeg: number;
  modeLabel: string;
}

export function computeLidarScanMetrics(cfg: WorkbenchLidarConfig): LidarScanMetrics {
  const fovDeg = cfg.mode === 'forward' ? 90 : cfg.mode === 'sector_240' ? 240 : 360;
  const modeLabel =
    cfg.mode === 'forward' ? 'Forward-Only' : cfg.mode === 'sector_240' ? '240° Sector' : '360-Deg';
  if (!cfg.enabled) {
    return {
      fovDeg,
      rayCount: 0,
      samplesPerRay: 0,
      pointsPerSec: 0,
      angularStepDeg: 0,
      modeLabel,
    };
  }

  const densityNorm = Math.max(0.25, Math.min(1, cfg.densityPct / 100));
  const concentration = cfg.mode === 'forward' ? 1.85 : cfg.mode === 'sector_240' ? 1.25 : 1.0;
  const baseRays = Math.round((fovDeg / 360) * 64 * densityNorm * concentration);
  const rayCount = Math.max(10, Math.min(72, baseRays));
  const samplesPerRay = Math.max(2, Math.round(2 + densityNorm * (cfg.mode === 'forward' ? 4 : 3)));
  const angularStepDeg = Number((fovDeg / Math.max(1, rayCount)).toFixed(1));
  const pointsPerSec = Math.round(9600 * densityNorm * (cfg.mode === 'forward' ? 1.15 : 1.0));

  return {
    fovDeg,
    rayCount,
    samplesPerRay,
    pointsPerSec,
    angularStepDeg,
    modeLabel,
  };
}

function rayIntersectSegmentDist(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number | null {
  const sx = bx - ax;
  const sz = bz - az;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qx = ax - ox;
  const qz = az - oz;
  const t = (qx * sz - qz * sx) / denom;
  const u = (qx * dz - qz * dx) / denom;
  if (t > 0.08 && u >= 0 && u <= 1) {
    return t;
  }
  return null;
}

export interface FleetWeedingBotOverlay {
  deviceId: string;
  role?: string;
  xM: number;
  zM: number;
  headingRad: number;
  pathWaypoints: Array<{ x_m: number; z_m: number }>;
  efficiencyPct: number;
  firing: boolean;
  recharging?: boolean;
  state?: string;
  batteryPct?: number;
  targetCoords?: { x_m: number; z_m: number };
  targetFieldLabel?: string;
  coordinationPartnerId?: string | null;
  userSpawned?: boolean;
  speedMps?: number;
  roamPhase?: 'work' | 'transit';
  assignedZoneId?: 'zone_a' | 'zone_b' | 'zone_c' | 'estate';
  adaptiveQueue?: AdaptiveZoneStop[];
  cargoFeedKg?: number;
  maxCargoFeedKg?: number;
  logisticsRouteStops?: Array<{
    label: string;
    kind: 'silo_depot' | 'field_rover' | 'aquatic_station';
    x_m: number;
    z_m: number;
  }>;
}

export interface D3FieldGridMapProps {
  /** Rover pose inside NavigationWorkbench local coordinates (meters) */
  roverX: number;
  roverY: number;
  roverYawDeg: number;
  worldW: number;
  worldH: number;
  phase: string;
  currentRow: number;
  totalRows: number;
  coveragePct: number;
  fieldQueue?: FieldMissionQueueItem[];
  lidarConfig?: WorkbenchLidarConfig;
  onChangeLidarConfig?: (next: WorkbenchLidarConfig) => void;
  weatherConfig?: WeatherOverlayConfig;
  onChangeWeatherConfig?: (next: WeatherOverlayConfig) => void;
  fleetWeedingBots?: FleetWeedingBotOverlay[];
  collaborativeLinks?: CollaborativeLinkRecord[];
  coordinationMode?: CollaborativePathMode;
  coverageHeatmap?: CoverageHeatmapSnapshot;
  weedDensityHeatmap?: WeedDensityHeatmapSnapshot;
  soilHeatmap?: SoilConditionHeatmapSnapshot;
  missionHistory?: MissionHistoryRecord[];
  heatmapLayerMode?: HeatmapOverlayMode;
  onChangeHeatmapLayerMode?: (mode: HeatmapOverlayMode) => void;
  showCollaborativeRoutes?: boolean;
  showFuturePaths?: boolean;
  onToggleFuturePaths?: () => void;
  showCoverageHeatmap?: boolean;
  onToggleCoverageHeatmap?: () => void;
  showCoordinationLinks?: boolean;
  spawnOnMapClick?: boolean;
  onToggleSpawnOnMapClick?: () => void;
  onSpawnBotAtGrid?: (xM: number, zM: number) => void;
  dynamicObstacles?: DynamicObstacleCell[];
  dynamicObstaclesEnabled?: boolean;
  onToggleDynamicObstacles?: () => void;
  missionTasks?: ClusterMissionTask[];
  selectedMissionTaskId?: string | null;
  plotTaskWaypointOnMap?: boolean;
  onTogglePlotTaskWaypoint?: () => void;
  onPlotTaskWaypointAtGrid?: (xM: number, zM: number) => void;
  formation?: SwarmFormationSnapshot;
  onToggleFormationControl?: () => void;
  autoRechargeConfig?: {
    enabled: boolean;
    threshold_pct: number;
    resume_target_pct: number;
    active_count: number;
  };
  batteryPhysics?: FleetDigitalTwinSnapshot['battery_physics'];
  onForceLowBatteryAutoDock?: () => void;
}

type MapExtentMode = 'sector' | 'focus' | 'plain';

interface AnnotatedField {
  polygon: SubfieldPolygon;
  areaM2: number;
  cropSpec: CropFieldSpec | null;
  fieldCode: string;
  displayName: string;
  status: 'Active Mission' | 'Active Field' | 'Completed Field' | 'Adjacent Parcel';
  priorityRank: number | null;
}

const SVG_W = 760;
const SVG_H = 360;
const MARGIN = { top: 18, right: 18, bottom: 32, left: 42 };
const INNER_W = SVG_W - MARGIN.left - MARGIN.right;
const INNER_H = SVG_H - MARGIN.top - MARGIN.bottom;

const KIND_STYLE: Record<SubfieldKind, { fill: string; stroke: string; label: string }> = {
  lush_crop_bright: { fill: '#D9F2C9', stroke: '#84B867', label: 'Lush Crop' },
  lush_crop_deep: { fill: '#C2E5B4', stroke: '#6EA358', label: 'Dense Canopy' },
  ripening_yellow_green: { fill: '#E9F0B8', stroke: '#A8B659', label: 'Ripening Crop' },
  harvested_stubble: { fill: '#EFE4CC', stroke: '#C2A87A', label: 'Harvested Stubble' },
  wet_paddy: { fill: '#CBE7E2', stroke: '#6FA99E', label: 'Wet Paddy' },
  mustard_gold: { fill: '#F7EAB3', stroke: '#CAAB45', label: 'Mustard Gold' },
  maize_tall: { fill: '#CDE5BE', stroke: '#77A15E', label: 'Tall Maize' },
  ploughed_loam: { fill: '#E3D5C5', stroke: '#A38A70', label: 'Ploughed Loam' },
};

function computePolygonAreaM2(pts: Array<{ x: number; z: number }>): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) * 0.5;
}

function extentForMode(mode: MapExtentMode): { cx: number; cz: number; xHalf: number; zHalf: number } {
  if (mode === 'focus') {
    return { cx: HERO_FIELD_OFFSET.x, cz: HERO_FIELD_OFFSET.z, xHalf: 11, zHalf: 7.2 };
  }
  if (mode === 'plain') return { cx: 0, cz: 0, xHalf: 68, zHalf: 44 };
  return { cx: 0, cz: 2.0, xHalf: 46.5, zHalf: 40.5 };
}

export const D3FieldGridMap = ({
  roverX,
  roverY,
  roverYawDeg,
  worldW,
  worldH,
  phase,
  currentRow,
  totalRows,
  coveragePct,
  fieldQueue,
  lidarConfig = DEFAULT_WORKBENCH_LIDAR_CONFIG,
  onChangeLidarConfig,
  weatherConfig = DEFAULT_WEATHER_OVERLAY_CONFIG,
  onChangeWeatherConfig,
  fleetWeedingBots = [] as FleetWeedingBotOverlay[],
  collaborativeLinks = [] as CollaborativeLinkRecord[],
  coordinationMode = 'sector_split',
  coverageHeatmap,
  weedDensityHeatmap,
  soilHeatmap,
  missionHistory = [] as MissionHistoryRecord[],
  heatmapLayerMode,
  onChangeHeatmapLayerMode,
  showCollaborativeRoutes = true,
  showFuturePaths = true,
  onToggleFuturePaths,
  showCoverageHeatmap = true,
  onToggleCoverageHeatmap,
  showCoordinationLinks = true,
  spawnOnMapClick = false,
  onToggleSpawnOnMapClick,
  onSpawnBotAtGrid,
  dynamicObstacles = [] as DynamicObstacleCell[],
  dynamicObstaclesEnabled = false,
  onToggleDynamicObstacles,
  missionTasks = [] as ClusterMissionTask[],
  selectedMissionTaskId = null,
  plotTaskWaypointOnMap = false,
  onTogglePlotTaskWaypoint,
  onPlotTaskWaypointAtGrid,
  formation,
  onToggleFormationControl,
  autoRechargeConfig,
  batteryPhysics,
  onForceLowBatteryAutoDock,
}: D3FieldGridMapProps) => {
  const lidarMetrics = useMemo(() => computeLidarScanMetrics(lidarConfig), [lidarConfig]);
  const weatherImpact = useMemo(
    () => computeWeatherPathfindingImpact(weatherConfig),
    [weatherConfig]
  );
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const trailRef = useRef<Array<{ x: number; z: number }>>([]);
  const fleetTrailsRef = useRef<Map<string, Array<{ x: number; z: number }>>>(new Map());
  const weatherAnimStateRef = useRef<{
    windVx: number;
    windVy: number;
    windNorm: number;
    rainNorm: number;
    windSvgDeg: number;
    slantX: number;
    dropFallY: number;
    windArrows: Array<{ el: SVGGElement; bx: number; by: number; phase: number }>;
    rainDrops: Array<{ el: SVGLineElement; bx: number; by: number; speedScale: number }>;
  } | null>(null);

  const [extentMode, setExtentMode] = useState<MapExtentMode>('sector');
  const [showOnlyActive, setShowOnlyActive] = useState<boolean>(false);
  const [selectedFieldId, setSelectedFieldId] = useState<number | null>(null);
  const [localHeatmapMode, setLocalHeatmapMode] = useState<HeatmapOverlayMode>('weed_density');
  const [selectedHistoryCycleId, setSelectedHistoryCycleId] = useState<string>('all');
  const [hoveredInfo, setHoveredInfo] = useState<{
    field: AnnotatedField;
    px: number;
    py: number;
  } | null>(null);
  const [hoveredHeatCell, setHoveredHeatCell] = useState<{
    cell: WeedDensityHeatmapCellRecord;
    px: number;
    py: number;
  } | null>(null);
  const [hoveredSoilCell, setHoveredSoilCell] = useState<{
    cell: SoilHeatmapCellRecord;
    px: number;
    py: number;
  } | null>(null);
  const [hoveredChargingNode, setHoveredChargingNode] = useState<{
    px: number;
    py: number;
  } | null>(null);

  const chargingGridCell = useMemo(
    () => worldToGridCell(CHARGING_STATION_BOUNDS.centerX, CHARGING_STATION_BOUNDS.centerZ),
    []
  );
  const chargingBotsStatus = useMemo(() => {
    const docked = fleetWeedingBots.filter((b) => Boolean(b.recharging));
    const enRoute = fleetWeedingBots.filter(
      (b) => !b.recharging && (b.state === 'CHARGING' || b.state === 'AUTO_DOCK')
    );
    return { docked, enRoute, totalActive: docked.length + enRoute.length };
  }, [fleetWeedingBots]);

  const effectiveHeatmapMode: HeatmapOverlayMode = useMemo(() => {
    if (!showCoverageHeatmap) return 'off';
    return heatmapLayerMode ?? localHeatmapMode;
  }, [heatmapLayerMode, localHeatmapMode, showCoverageHeatmap]);

  const handleSelectHeatmapMode = (nextMode: HeatmapOverlayMode) => {
    setHoveredHeatCell(null);
    setHoveredSoilCell(null);
    if (onChangeHeatmapLayerMode) {
      onChangeHeatmapLayerMode(nextMode);
      return;
    }
    setLocalHeatmapMode(nextMode);
    if (nextMode === 'off' && showCoverageHeatmap && onToggleCoverageHeatmap) {
      onToggleCoverageHeatmap();
    } else if (nextMode !== 'off' && !showCoverageHeatmap && onToggleCoverageHeatmap) {
      onToggleCoverageHeatmap();
    }
  };

  const historicalArchivedCycles = useMemo(
    () => missionHistory.filter((c) => !c.isLive),
    [missionHistory]
  );

  // Project cumulative vs. selected historical mission cycle weed density across cells
  const projectedWeedHeatmap = useMemo(() => {
    if (!weedDensityHeatmap) return null;
    if (selectedHistoryCycleId === 'all' || historicalArchivedCycles.length === 0) {
      return {
        snapshot: weedDensityHeatmap,
        cycleTitle: `All ${Math.max(1, historicalArchivedCycles.length)} Missions + Live`,
      };
    }

    const cycleIdx = historicalArchivedCycles.findIndex((c) => c.id === selectedHistoryCycleId);
    if (cycleIdx < 0) {
      return {
        snapshot: weedDensityHeatmap,
        cycleTitle: `All ${Math.max(1, historicalArchivedCycles.length)} Missions + Live`,
      };
    }

    const chosenCycle = historicalArchivedCycles[cycleIdx];
    const latestCycle = historicalArchivedCycles[historicalArchivedCycles.length - 1];
    const stepRatio = (cycleIdx + 1) / Math.max(1, historicalArchivedCycles.length);
    const covRatio =
      chosenCycle.areaCoveragePct / Math.max(45, latestCycle?.areaCoveragePct || 94);
    const progressFactor = Math.max(0.2, Math.min(1, stepRatio * 0.65 + covRatio * 0.35));

    const cellSpanW = (ESTATE_HALF_X * 2) / Math.max(1, weedDensityHeatmap.cols);
    const cellSpanH = (ESTATE_HALF_Z * 2) / Math.max(1, weedDensityHeatmap.rows);
    const cellAreaM2 = cellSpanW * cellSpanH;

    let clearedCells = 0;
    let moderateCells = 0;
    let highWeedCells = 0;
    let sumClearancePct = 0;
    let sumResidualWeedsM2 = 0;
    let totalHistCleared = 0;

    const projectedCells: WeedDensityHeatmapCellRecord[] = weedDensityHeatmap.cells.map((cell) => {
      const clearanceRatio = Math.max(
        0.04,
        Math.min(0.96, (cell.clearancePct / 100) * progressFactor)
      );
      const clearancePct = Number((clearanceRatio * 100).toFixed(1));
      const residualWeedsPerM2 = Number(
        Math.max(0.3, cell.initialWeedDensity * (1 - clearanceRatio)).toFixed(1)
      );
      const residualWeedDensity = Number(
        Math.max(0, Math.min(1, residualWeedsPerM2 / 12.5)).toFixed(3)
      );
      const clearedWeeds = Math.round(cell.initialWeedDensity * cellAreaM2 * clearanceRatio);
      const historicalSweeps = Math.max(
        1,
        Math.round(cell.historicalSweeps * progressFactor)
      );

      let zoneStatus: WeedDensityHeatmapCellRecord['zoneStatus'] = 'moderate_weed';
      if (residualWeedDensity >= 0.55 || clearancePct < 42) {
        zoneStatus = 'high_weed';
        highWeedCells++;
      } else if (residualWeedDensity <= 0.27 || clearancePct >= 72) {
        zoneStatus = 'cleared';
        clearedCells++;
      } else {
        moderateCells++;
      }

      sumClearancePct += clearancePct;
      sumResidualWeedsM2 += residualWeedsPerM2;
      totalHistCleared += clearedWeeds;

      return {
        ...cell,
        residualWeedDensity,
        residualWeedsPerM2,
        clearedWeeds,
        clearancePct,
        historicalSweeps,
        zoneStatus,
      };
    });

    const totalCount = Math.max(1, projectedCells.length);
    return {
      cycleTitle: `${chosenCycle.cycleLabel} (${chosenCycle.timestampLabel})`,
      snapshot: {
        ...weedDensityHeatmap,
        cells: projectedCells,
        cleared_cells: clearedCells,
        moderate_cells: moderateCells,
        high_weed_cells: highWeedCells,
        avg_clearance_pct: Number((sumClearancePct / totalCount).toFixed(1)),
        avg_residual_weeds_m2: Number((sumResidualWeedsM2 / totalCount).toFixed(1)),
        total_historical_weeds_cleared: totalHistCleared,
        historical_cycles_count: cycleIdx + 1,
      },
    };
  }, [weedDensityHeatmap, selectedHistoryCycleId, historicalArchivedCycles]);

  // Build deterministic 1:1 world-meter field layout aligned directly with 3D ALL_CULTIVATED_FIELDS,
  // flower gardens, farm roads, Control Hub, and Solar Bot Charging Station.
  const {
    annotatedFields,
    plainParcels,
    clearBundSegments,
    activePlotBounds,
    activeCropFields,
  } = useMemo(() => {
    const layout = generateBangladeshPlainLayout();

    const cropByEstateId: Record<string, CropFieldSpec> = {
      north: CROP_FIELDS[0], // F1 Tomato
      east: CROP_FIELDS[1], // F2 Chili
      northeast: CROP_FIELDS[2], // F3 Marigold
      southeast: CROP_FIELDS[3], // F4 Eggplant
      south: CROP_FIELDS[4], // F5 Cabbage
      west: CROP_FIELDS[5], // F6 Corn
      southwest: CROP_FIELDS[6], // F7 Strawberry
      northwest: CROP_FIELDS[7], // F8 Lettuce
    };

    const queueLookup = new Map<
      string,
      { status: FieldMissionQueueItem['status']; priorityRank: number | null }
    >();
    if (fieldQueue && fieldQueue.length > 0) {
      let pendingRank = 1;
      for (const item of fieldQueue) {
        if (item.status === 'pending') {
          queueLookup.set(item.fieldId, { status: 'pending', priorityRank: pendingRank++ });
        } else {
          queueLookup.set(item.fieldId, { status: item.status, priorityRank: null });
        }
      }
    }

    const kindByCrop: Record<string, SubfieldKind> = {
      tomato: 'lush_crop_bright',
      chili: 'lush_crop_deep',
      flower: 'mustard_gold',
      eggplant: 'lush_crop_deep',
      cabbage: 'lush_crop_bright',
      corn: 'maize_tall',
      strawberry: 'ripening_yellow_green',
      lettuce: 'lush_crop_bright',
    };

    const fields: AnnotatedField[] = ALL_CULTIVATED_FIELDS.map((plot, idx) => {
      const cropSpec = cropByEstateId[plot.id] ?? null;
      const isNorthActive = plot.id === 'north';
      const minX = plot.centerX - plot.plotHalfW;
      const maxX = plot.centerX + plot.plotHalfW;
      const minZ = plot.centerZ - plot.plotHalfD;
      const maxZ = plot.centerZ + plot.plotHalfD;
      const poly: SubfieldPolygon = {
        id: 1000 + idx,
        points: [
          { x: minX, z: minZ },
          { x: maxX, z: minZ },
          { x: maxX, z: maxZ },
          { x: minX, z: maxZ },
        ],
        center: { x: plot.centerX, z: plot.centerZ },
        kind: kindByCrop[plot.defaultCrop] ?? 'lush_crop_bright',
        isActivePlot: isNorthActive,
        seed: 400 + idx,
      };
      const areaM2 = computePolygonAreaM2(poly.points);
      const qEntry = cropSpec ? queueLookup.get(cropSpec.id) : undefined;
      const isMission = qEntry ? qEntry.status === 'active' : isNorthActive;
      const isDone = qEntry?.status === 'completed';

      return {
        polygon: poly,
        areaM2,
        cropSpec,
        fieldCode: cropSpec ? `F${cropSpec.index}` : plot.shortLabel,
        displayName: cropSpec ? cropSpec.name : plot.label,
        status: isMission
          ? 'Active Mission'
          : isDone
          ? 'Completed Field'
          : cropSpec
          ? 'Active Field'
          : 'Adjacent Parcel',
        priorityRank: qEntry?.priorityRank ?? null,
      };
    });

    const activeMissionField =
      fields.find((f) => f.status === 'Active Mission') ??
      fields.find((f) => f.polygon.isActivePlot) ??
      fields[0];

    const bounds = activeMissionField
      ? {
          minX: Math.min(...activeMissionField.polygon.points.map((p) => p.x)),
          maxX: Math.max(...activeMissionField.polygon.points.map((p) => p.x)),
          minZ: Math.min(...activeMissionField.polygon.points.map((p) => p.z)),
          maxZ: Math.max(...activeMissionField.polygon.points.map((p) => p.z)),
        }
      : {
          minX: HERO_FIELD_OFFSET.x - 4.4,
          maxX: HERO_FIELD_OFFSET.x + 4.4,
          minZ: HERO_FIELD_OFFSET.z - 3.2,
          maxZ: HERO_FIELD_OFFSET.z + 3.2,
        };

    const activeCrops = fields
      .filter((f) => f.cropSpec !== null)
      .sort((a, b) => (a.cropSpec?.index ?? 99) - (b.cropSpec?.index ?? 99));

    const bundSegs = layout.bundEdges.flatMap((edge) =>
      getClearBundSubSegments(edge.a.x, edge.a.z, edge.b.x, edge.b.z, 0.28, 0.45)
    );

    return {
      annotatedFields: fields,
      plainParcels: layout.subfields,
      clearBundSegments: bundSegs,
      activePlotBounds: bounds,
      activeCropFields: activeCrops,
    };
  }, [fieldQueue]);

  // Map NavigationWorkbench rover coordinates into the active mission plot's plain grid coordinates
  const roverGridPose = useMemo(() => {
    const padX = 0.22;
    const padZ = 0.18;
    const u = Math.max(0, Math.min(1, roverX / Math.max(0.1, worldW)));
    const v = Math.max(0, Math.min(1, roverY / Math.max(0.1, worldH)));
    const gx =
      activePlotBounds.minX + padX + u * (activePlotBounds.maxX - activePlotBounds.minX - padX * 2);
    const gz =
      activePlotBounds.minZ + padZ + v * (activePlotBounds.maxZ - activePlotBounds.minZ - padZ * 2);
    return { x: gx, z: gz, yawDeg: roverYawDeg };
  }, [roverX, roverY, roverYawDeg, worldW, worldH, activePlotBounds]);

  // Keep a lightweight rover trail inside the active grid parcel
  useEffect(() => {
    const trail = trailRef.current;
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(roverGridPose.x - last.x, roverGridPose.z - last.z) > 0.06) {
      if (last && Math.hypot(roverGridPose.x - last.x, roverGridPose.z - last.z) > 1.8) {
        trailRef.current = [{ x: roverGridPose.x, z: roverGridPose.z }];
      } else {
        trailRef.current = [...trail.slice(-140), { x: roverGridPose.x, z: roverGridPose.z }];
      }
    }
  }, [roverGridPose.x, roverGridPose.z]);

  const selectedField = useMemo(() => {
    if (selectedFieldId !== null) {
      return annotatedFields.find((f) => f.polygon.id === selectedFieldId) ?? activeCropFields[0];
    }
    return activeCropFields[0] ?? annotatedFields[0];
  }, [selectedFieldId, annotatedFields, activeCropFields]);

  // Base D3 SVG structure + polygons + axes + zoom (runs when mode/filter/selection changes)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const { cx, cz, xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([cx - xHalf, cx + xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([cz - zHalf, cz + zHalf]).range([0, INNER_H]);

    const defs = svg.append('defs');
    defs
      .append('clipPath')
      .attr('id', 'd3-field-grid-clip')
      .append('rect')
      .attr('width', INNER_W)
      .attr('height', INNER_H);

    // Directional SVG arrowhead markers for weeding robot future trajectory paths
    const arrowSpecs: Array<{ id: string; color: string }> = [
      { id: 'future-arrow-emerald', color: '#059669' },
      { id: 'future-arrow-amber', color: '#D97706' },
      { id: 'future-arrow-rose', color: '#DC2626' },
      { id: 'future-arrow-violet', color: '#7C3AED' },
    ];
    arrowSpecs.forEach((spec) => {
      defs
        .append('marker')
        .attr('id', spec.id)
        .attr('viewBox', '0 0 8 8')
        .attr('refX', 6.2)
        .attr('refY', 4)
        .attr('markerWidth', 6.5)
        .attr('markerHeight', 6.5)
        .attr('orient', 'auto-start-reverse')
        .append('path')
        .attr('d', 'M 1 1.4 L 7 4 L 1 6.6 L 2.4 4 Z')
        .attr('fill', spec.color);
    });

    // Subtle canvas background
    svg
      .append('rect')
      .attr('x', MARGIN.left)
      .attr('y', MARGIN.top)
      .attr('width', INNER_W)
      .attr('height', INNER_H)
      .attr('fill', '#F6FAF7')
      .attr('stroke', '#D7E5DC')
      .attr('stroke-width', 1);

    const rootG = svg
      .append('g')
      .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    const plotViewport = rootG
      .append('g')
      .attr('clip-path', 'url(#d3-field-grid-clip)');

    const zoomLayer = plotViewport.append('g').attr('class', 'zoom-layer');

    // Metric gridlines group
    const gridG = zoomLayer.append('g').attr('class', 'grid-lines');
    const xStep = extentMode === 'focus' ? 2 : extentMode === 'plain' ? 10 : 5;
    const zStep = extentMode === 'focus' ? 2 : extentMode === 'plain' ? 10 : 5;

    const xTicks: number[] = [];
    for (let x = Math.ceil((cx - xHalf) / xStep) * xStep; x <= cx + xHalf; x += xStep) xTicks.push(x);
    const zTicks: number[] = [];
    for (let z = Math.ceil((cz - zHalf) / zStep) * zStep; z <= cz + zHalf; z += zStep) zTicks.push(z);

    gridG
      .selectAll('line.v-grid')
      .data(xTicks)
      .join('line')
      .attr('class', 'v-grid')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', INNER_H)
      .attr('stroke', (d) => (d === 0 ? '#CBDCD2' : '#E6F0EA'))
      .attr('stroke-width', (d) => (d === 0 ? 1.1 : 0.75));

    gridG
      .selectAll('line.h-grid')
      .data(zTicks)
      .join('line')
      .attr('class', 'h-grid')
      .attr('x1', 0)
      .attr('x2', INNER_W)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', (d) => (d === 0 ? '#CBDCD2' : '#E6F0EA'))
      .attr('stroke-width', (d) => (d === 0 ? 1.1 : 0.75));

    const polyLine = d3
      .line<{ x: number; z: number }>()
      .x((d) => xScale(d.x))
      .y((d) => yScale(d.z));

    // Surrounding alluvial plain parcels & exclusion-filtered earth bunds underlay
    if (!showOnlyActive) {
      const visibleUnderlay = plainParcels.filter((sf) =>
        sf.points.some(
          (p) =>
            p.x >= cx - xHalf - 20 &&
            p.x <= cx + xHalf + 20 &&
            p.z >= cz - zHalf - 20 &&
            p.z <= cz + zHalf + 20
        )
      );
      const underlayG = zoomLayer.append('g').attr('class', 'plain-underlay-layer');
      underlayG
        .selectAll('path.plain-parcel')
        .data(visibleUnderlay, (d: any) => d.id)
        .join('path')
        .attr('class', 'plain-parcel')
        .attr('d', (d) => `${polyLine(d.points)}Z`)
        .attr('fill', (d) => KIND_STYLE[d.kind].fill)
        .attr('fill-opacity', 0.34)
        .attr('stroke', 'none');

      const visibleBunds = clearBundSegments.filter(
        (seg) =>
          Math.max(seg.a.x, seg.b.x) >= cx - xHalf - 8 &&
          Math.min(seg.a.x, seg.b.x) <= cx + xHalf + 8 &&
          Math.max(seg.a.z, seg.b.z) >= cz - zHalf - 8 &&
          Math.min(seg.a.z, seg.b.z) <= cz + zHalf + 8
      );
      underlayG
        .selectAll('line.clear-bund')
        .data(visibleBunds)
        .join('line')
        .attr('class', 'clear-bund')
        .attr('x1', (d) => xScale(d.a.x))
        .attr('y1', (d) => yScale(d.a.z))
        .attr('x2', (d) => xScale(d.b.x))
        .attr('y2', (d) => yScale(d.b.z))
        .attr('stroke', '#B89E7A')
        .attr('stroke-width', 0.9)
        .attr('stroke-opacity', 0.45);
    }

    // Estate Farm Roads (aligned 1:1 with 3D worldLayout)
    const roadsG = zoomLayer.append('g').attr('class', 'farm-roads-layer').style('pointer-events', 'none');
    const pxPerM = Math.abs(xScale(1) - xScale(0));
    roadsG
      .selectAll('line.farm-road')
      .data(FARM_ROAD_SEGMENTS, (d: any) => d.id)
      .join('line')
      .attr('class', 'farm-road')
      .attr('x1', (d) => xScale(d.x1))
      .attr('y1', (d) => yScale(d.z1))
      .attr('x2', (d) => xScale(d.x2))
      .attr('y2', (d) => yScale(d.z2))
      .attr('stroke', '#D6CEBE')
      .attr('stroke-width', (d) => Math.max(2.5, d.width * pxPerM))
      .attr('stroke-linecap', 'round');

    // Flower Garden Sanctuaries
    const gardensG = zoomLayer.append('g').attr('class', 'flower-gardens-layer').style('pointer-events', 'none');
    gardensG
      .selectAll('rect.flower-garden-bed')
      .data(FLOWER_GARDENS, (d: any) => d.id)
      .join('rect')
      .attr('class', 'flower-garden-bed')
      .attr('x', (d) => xScale(d.centerX - d.halfW))
      .attr('y', (d) => yScale(d.centerZ - d.halfD))
      .attr('width', (d) => Math.max(4, xScale(d.centerX + d.halfW) - xScale(d.centerX - d.halfW)))
      .attr('height', (d) => Math.max(4, yScale(d.centerZ + d.halfD) - yScale(d.centerZ - d.halfD)))
      .attr('rx', 3)
      .attr('fill', '#FCE7F3')
      .attr('fill-opacity', 0.85)
      .attr('stroke', '#EC4899')
      .attr('stroke-width', 1);

    // Central Control Center Hub Pad & Building Footprint
    const hubG = zoomLayer.append('g').attr('class', 'control-hub-layer').style('pointer-events', 'none');
    hubG
      .append('rect')
      .attr('x', xScale(-CONTROL_CENTER_BOUNDS.courtyardHalfW))
      .attr('y', yScale(-CONTROL_CENTER_BOUNDS.courtyardHalfD))
      .attr('width', xScale(CONTROL_CENTER_BOUNDS.courtyardHalfW) - xScale(-CONTROL_CENTER_BOUNDS.courtyardHalfW))
      .attr('height', yScale(CONTROL_CENTER_BOUNDS.courtyardHalfD) - yScale(-CONTROL_CENTER_BOUNDS.courtyardHalfD))
      .attr('rx', 4)
      .attr('fill', '#E2E8F0')
      .attr('stroke', '#64748B')
      .attr('stroke-width', 1);
    hubG
      .append('rect')
      .attr('x', xScale(-CONTROL_CENTER_BOUNDS.halfW))
      .attr('y', yScale(-CONTROL_CENTER_BOUNDS.halfD))
      .attr('width', xScale(CONTROL_CENTER_BOUNDS.halfW) - xScale(-CONTROL_CENTER_BOUNDS.halfW))
      .attr('height', yScale(CONTROL_CENTER_BOUNDS.halfD) - yScale(-CONTROL_CENTER_BOUNDS.halfD))
      .attr('rx', 3)
      .attr('fill', '#0F291E')
      .attr('stroke', '#10B981')
      .attr('stroke-width', 1.2);
    if (extentMode !== 'plain') {
      hubG
        .append('text')
        .attr('x', xScale(0))
        .attr('y', yScale(0) + 3)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '8px')
        .attr('font-weight', '700')
        .attr('fill', '#ECFDF5')
        .text('HUB');
    }

    // Dedicated Simulation Grid Charging Station Node (12 Inductive Bays + Auto-Dock Cell)
    const chgCellBounds = getCellWorldBounds(chargingGridCell.col, chargingGridCell.row);
    const chgThresholdPct = autoRechargeConfig?.threshold_pct ?? 15;
    const chgAutoEnabled = autoRechargeConfig?.enabled ?? true;
    const chargeG = zoomLayer
      .append('g')
      .attr('class', 'charging-station-layer')
      .style('cursor', 'pointer')
      .on('mouseenter', () => {
        setHoveredChargingNode({
          px: xScale(CHARGING_STATION_BOUNDS.centerX),
          py: yScale(CHARGING_STATION_BOUNDS.centerZ),
        });
      })
      .on('mouseleave', () => {
        setHoveredChargingNode(null);
      })
      .on('click', (event: MouseEvent) => {
        event.stopPropagation();
        setHoveredChargingNode((prev) =>
          prev
            ? null
            : {
                px: xScale(CHARGING_STATION_BOUNDS.centerX),
                py: yScale(CHARGING_STATION_BOUNDS.centerZ),
              }
        );
      });

    // Dedicated simulation grid cell highlight around Charging Station Node
    chargeG
      .append('rect')
      .attr('class', 'charging-grid-cell-node')
      .attr('x', xScale(chgCellBounds.minX))
      .attr('y', yScale(chgCellBounds.minZ))
      .attr('width', Math.max(8, xScale(chgCellBounds.maxX) - xScale(chgCellBounds.minX)))
      .attr('height', Math.max(8, yScale(chgCellBounds.maxZ) - yScale(chgCellBounds.minZ)))
      .attr('rx', 2)
      .attr(
        'fill',
        chargingBotsStatus.totalActive > 0
          ? 'rgba(245, 158, 11, 0.14)'
          : 'rgba(16, 185, 129, 0.10)'
      )
      .attr(
        'stroke',
        chargingBotsStatus.totalActive > 0 ? '#D97706' : chgAutoEnabled ? '#059669' : '#64748B'
      )
      .attr('stroke-width', 1.2)
      .attr('stroke-dasharray', '3,2');

    chargeG
      .append('rect')
      .attr('class', 'charging-station-pad')
      .attr('x', xScale(CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW))
      .attr('y', yScale(CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD))
      .attr(
        'width',
        xScale(CHARGING_STATION_BOUNDS.centerX + CHARGING_STATION_BOUNDS.halfW) -
          xScale(CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW)
      )
      .attr(
        'height',
        yScale(CHARGING_STATION_BOUNDS.centerZ + CHARGING_STATION_BOUNDS.halfD) -
          yScale(CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD)
      )
      .attr('rx', 3)
      .attr('fill', chargingBotsStatus.totalActive > 0 ? '#FEF3C7' : '#D1FAE5')
      .attr('stroke', chargingBotsStatus.totalActive > 0 ? '#D97706' : '#047857')
      .attr('stroke-width', 1.5);
    chargeG
      .selectAll('circle.charging-bay-dot')
      .data(CHARGING_STATION_BOUNDS.dockSlots)
      .join('circle')
      .attr('class', 'charging-bay-dot')
      .attr('cx', (d) => xScale(d.dockX))
      .attr('cy', (d) => yScale(d.dockZ))
      .attr('r', (d) => {
        const occupied = fleetWeedingBots.some(
          (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
        );
        return occupied ? 2.8 : 1.8;
      })
      .attr('fill', (d) => {
        const occupied = fleetWeedingBots.some(
          (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
        );
        return occupied ? '#F59E0B' : d.covered ? '#059669' : '#0284C7';
      })
      .attr('stroke', (d) => {
        const occupied = fleetWeedingBots.some(
          (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
        );
        return occupied ? '#FFFFFF' : 'none';
      })
      .attr('stroke-width', 0.8);
    if (extentMode !== 'plain') {
      chargeG
        .append('text')
        .attr('class', 'charging-node-label')
        .attr('x', xScale(CHARGING_STATION_BOUNDS.centerX))
        .attr('y', yScale(CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD) - 3.5)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '7.5px')
        .attr('font-weight', '700')
        .attr('fill', chargingBotsStatus.totalActive > 0 ? '#B45309' : '#065F46')
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.92)')
        .style('stroke-width', '2.4px')
        .text(
          `CHG-NODE (${chargingGridCell.col},${chargingGridCell.row}) · ${chargingBotsStatus.docked.length}/12B · <${chgThresholdPct}%`
        );
    }

    // Aquaculture Fish Ponds & Feeder Pier Hoppers (beyond East, South, West outer fields)
    const pondsG = zoomLayer.append('g').attr('class', 'aquaculture-ponds-layer').style('pointer-events', 'none');
    const pondGroups = pondsG
      .selectAll<SVGGElement, (typeof AQUACULTURE_PONDS)[number]>('g.aquaculture-pond')
      .data(AQUACULTURE_PONDS, (d) => d.id)
      .join('g')
      .attr('class', 'aquaculture-pond');

    pondGroups
      .append('rect')
      .attr('x', (d) => xScale(d.centerX - d.halfW))
      .attr('y', (d) => yScale(d.centerZ - d.halfD))
      .attr('width', (d) => Math.max(8, xScale(d.centerX + d.halfW) - xScale(d.centerX - d.halfW)))
      .attr('height', (d) => Math.max(8, yScale(d.centerZ + d.halfD) - yScale(d.centerZ - d.halfD)))
      .attr('rx', 5)
      .attr('fill', '#CCFBF1')
      .attr('fill-opacity', 0.92)
      .attr('stroke', '#0891B2')
      .attr('stroke-width', 1.6);

    pondGroups
      .append('rect')
      .attr('x', (d) => xScale(d.hopperX) - 4)
      .attr('y', (d) => yScale(d.hopperZ) - 4)
      .attr('width', 8)
      .attr('height', 8)
      .attr('rx', 1.5)
      .attr('fill', '#FEF3C7')
      .attr('stroke', '#D97706')
      .attr('stroke-width', 1.2);

    if (extentMode !== 'plain') {
      pondGroups
        .append('text')
        .attr('x', (d) => xScale(d.centerX))
        .attr('y', (d) => yScale(d.centerZ) + 2)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '7.5px')
        .attr('font-weight', '700')
        .attr('fill', '#0E7490')
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.92)')
        .style('stroke-width', '2.5px')
        .text((d) => `${d.shortLabel.toUpperCase()} · ${d.fishSpecies.split(' ')[0].toUpperCase()}`);
    }

    // Central Aquaculture Feed Silo & Bulk Loading Depot
    const siloG = zoomLayer.append('g').attr('class', 'feed-silo-layer').style('pointer-events', 'none');
    siloG
      .append('circle')
      .attr('cx', xScale(AQUACULTURE_FEED_SILO.centerX))
      .attr('cy', yScale(AQUACULTURE_FEED_SILO.centerZ))
      .attr('r', Math.max(5.5, pxPerM * 1.05))
      .attr('fill', '#FEF3C7')
      .attr('stroke', '#D97706')
      .attr('stroke-width', 1.4);
    if (extentMode !== 'plain') {
      siloG
        .append('text')
        .attr('x', xScale(AQUACULTURE_FEED_SILO.centerX))
        .attr('y', yScale(AQUACULTURE_FEED_SILO.centerZ) - 8)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '7px')
        .attr('font-weight', '700')
        .attr('fill', '#B45309')
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.92)')
        .style('stroke-width', '2.2px')
        .text('FEED SILO');
    }

    // Filter cultivated crop fields intersecting visible bounds (or only F1..F8 active crop fields)
    const visibleFields = annotatedFields.filter((f) => {
      if (showOnlyActive && !f.cropSpec) return false;
      const pts = f.polygon.points;
      const minPX = Math.min(...pts.map((p) => p.x));
      const maxPX = Math.max(...pts.map((p) => p.x));
      const minPZ = Math.min(...pts.map((p) => p.z));
      const maxPZ = Math.max(...pts.map((p) => p.z));
      return (
        maxPX >= cx - xHalf - 10 &&
        minPX <= cx + xHalf + 10 &&
        maxPZ >= cz - zHalf - 10 &&
        minPZ <= cz + zHalf + 10
      );
    });

    const fieldsG = zoomLayer.append('g').attr('class', 'fields-layer');

    fieldsG
      .selectAll('path.field-parcel')
      .data(visibleFields, (d: any) => d.polygon.id)
      .join('path')
      .attr('class', 'field-parcel')
      .attr('d', (d) => `${polyLine(d.polygon.points)}Z`)
      .attr('fill', (d) => {
        if (d.status === 'Active Mission') return '#D1FAE5';
        if (d.status === 'Completed Field') return '#E2F2E8';
        if (d.cropSpec) return d3.color(d.cropSpec.cropLeafCss)?.copy({ opacity: 0.28 })?.formatRgb() || '#D1FAE5';
        return KIND_STYLE[d.polygon.kind].fill;
      })
      .attr('fill-opacity', (d) => {
        if (d.status === 'Active Mission') return 0.94;
        if (d.status === 'Completed Field') return 0.78;
        if (d.cropSpec) return 0.92;
        return 0.8;
      })
      .attr('stroke', (d) => {
        if (selectedField?.polygon.id === d.polygon.id) return '#0F172A';
        if (d.status === 'Active Mission') return '#047857';
        if (d.priorityRank === 1) return '#D97706';
        if (d.cropSpec) return '#059669';
        return KIND_STYLE[d.polygon.kind].stroke;
      })
      .attr('stroke-width', (d) => {
        if (selectedField?.polygon.id === d.polygon.id) return 2.2;
        if (d.status === 'Active Mission') return 2.1;
        if (d.priorityRank === 1) return 1.85;
        if (d.cropSpec) return 1.45;
        return 1.05;
      })
      .attr('stroke-dasharray', (d) => (d.priorityRank === 1 ? '4,2' : null))
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('fill-opacity', 1);
        const [mx, my] = d3.pointer(event, svgEl);
        setHoveredInfo({ field: d, px: mx, py: my });
      })
      .on('mousemove', function (event, d) {
        const [mx, my] = d3.pointer(event, svgEl);
        setHoveredInfo({ field: d, px: mx, py: my });
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr(
          'fill-opacity',
          d.status === 'Active Mission'
            ? 0.94
            : d.status === 'Completed Field'
            ? 0.78
            : d.cropSpec
            ? 0.92
            : 0.8
        );
        setHoveredInfo(null);
      })
      .on('click', (_event, d) => {
        setSelectedFieldId(d.polygon.id);
      });

    // Planned Autonomous Priority Queue Path (Active -> #1 -> #2 -> ...)
    const orderedRouteNodes: AnnotatedField[] = [];
    const activeNode = annotatedFields.find((f) => f.status === 'Active Mission');
    if (activeNode) orderedRouteNodes.push(activeNode);
    annotatedFields
      .filter((f) => f.priorityRank !== null)
      .sort((a, b) => (a.priorityRank ?? 99) - (b.priorityRank ?? 99))
      .forEach((f) => orderedRouteNodes.push(f));

    if (orderedRouteNodes.length > 1) {
      const routeLine = d3
        .line<AnnotatedField>()
        .x((d) => xScale(d.polygon.center.x))
        .y((d) => yScale(d.polygon.center.z));

      zoomLayer
        .append('path')
        .datum(orderedRouteNodes)
        .attr('class', 'priority-dispatch-route')
        .attr('d', routeLine)
        .attr('fill', 'none')
        .attr('stroke', '#D97706')
        .attr('stroke-width', 1.4)
        .attr('stroke-dasharray', '5,4')
        .attr('stroke-opacity', 0.78)
        .style('pointer-events', 'none');
    }

    // Fleet Coverage / Weed Density Heatmap Layer (renders over field parcels)
    zoomLayer.append('g').attr('class', 'coverage-heatmap-layer');

    // Draw internal crop rows inside the central Active Mission Plot
    const rowsG = zoomLayer.append('g').attr('class', 'active-plot-rows');
    const rowSpanZ = activePlotBounds.maxZ - activePlotBounds.minZ - 0.42;
    for (let r = 0; r < totalRows; r++) {
      const rz =
        activePlotBounds.minZ +
        0.21 +
        (totalRows > 1 ? (r / (totalRows - 1)) * rowSpanZ : rowSpanZ / 2);
      rowsG
        .append('line')
        .attr('x1', xScale(activePlotBounds.minX + 0.24))
        .attr('x2', xScale(activePlotBounds.maxX - 0.24))
        .attr('y1', yScale(rz))
        .attr('y2', yScale(rz))
        .attr('stroke', r + 1 === currentRow ? '#047857' : '#6EE7B7')
        .attr('stroke-width', r + 1 === currentRow ? 1.4 : 0.9)
        .attr('stroke-dasharray', '3,2');
    }

    // Central Hub Charging Stations / Docks (outside control system at courtyard origin 0,0)
    const hubDockG = zoomLayer.append('g').attr('class', 'hub-charging-station');
    hubDockG
      .append('circle')
      .attr('cx', xScale(0))
      .attr('cy', yScale(0))
      .attr('r', 18)
      .attr('fill', '#FEF3C7')
      .attr('stroke', '#D97706')
      .attr('stroke-width', 2)
      .attr('stroke-dasharray', '3,3');

    hubDockG
      .append('text')
      .attr('x', xScale(0))
      .attr('y', yScale(0) - 22)
      .attr('text-anchor', 'middle')
      .attr('fill', '#92400E')
      .attr('font-size', '10px')
      .attr('font-family', 'monospace')
      .attr('font-weight', 'bold')
      .text('⚡ Central Hub Charging Docks');

    // Labels for the 8 active crop fields
    const labelsG = zoomLayer.append('g').attr('class', 'field-labels').style('pointer-events', 'none');
    const labeledFields = visibleFields.filter((f) => f.cropSpec !== null);

    const labelNodes = labelsG
      .selectAll('g.field-label')
      .data(labeledFields, (d: any) => d.polygon.id)
      .join('g')
      .attr('class', 'field-label')
      .attr(
        'transform',
        (d) => `translate(${xScale(d.polygon.center.x)},${yScale(d.polygon.center.z)})`
      );

    labelNodes
      .append('circle')
      .attr('r', (d) => (d.status === 'Active Mission' ? 0 : extentMode === 'plain' ? 2.5 : 3.2))
      .attr('cy', -9)
      .attr('fill', (d) =>
        d.priorityRank === 1
          ? '#D97706'
          : d.status === 'Completed Field'
          ? '#059669'
          : d.cropSpec?.cropAccentCss || '#059669'
      );

    if (extentMode !== 'plain') {
      labelNodes
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('y', (d) =>
          d.status === 'Active Mission'
            ? yScale(activePlotBounds.minZ) - yScale(d.polygon.center.z) - 6
            : 2
        )
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', (d) => (d.status === 'Active Mission' ? '10px' : '9.5px'))
        .attr('font-weight', (d) =>
          d.status === 'Active Mission' || d.priorityRank === 1 ? '700' : '600'
        )
        .attr('fill', (d) =>
          d.status === 'Active Mission'
            ? '#065F46'
            : d.priorityRank === 1
            ? '#B45309'
            : '#1E293B'
        )
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.92)')
        .style('stroke-width', '3px')
        .style('stroke-linejoin', 'round')
        .text((d) =>
          d.status === 'Active Mission'
            ? `${d.fieldCode} ${d.cropSpec?.shortName} (ACTIVE)`
            : d.priorityRank !== null
            ? `#${d.priorityRank} ${d.fieldCode} ${d.cropSpec?.shortName}`
            : d.status === 'Completed Field'
            ? `${d.fieldCode} ${d.cropSpec?.shortName} ✓`
            : `${d.fieldCode} ${d.cropSpec?.shortName}`
        );
    }

    // Dynamic LiDAR Scan Density Visualization Layer (sits below fleet & rover markers, zooms/pans with grid)
    zoomLayer.append('g').attr('class', 'lidar-scan-layer').style('pointer-events', 'none');

    // Real-time Dynamic Obstacles Layer (non-static hazards forcing live A* recalculation)
    zoomLayer.append('g').attr('class', 'dynamic-obstacles-layer').style('pointer-events', 'none');

    // Cluster Mission Task Sequenced Patrol Routes Layer
    zoomLayer.append('g').attr('class', 'mission-tasks-layer').style('pointer-events', 'none');

    // Autonomous Weeding Robot Fleet Layer (shows bots + weather-affected A* path efficiency)
    zoomLayer.append('g').attr('class', 'fleet-weeding-bots-layer').style('pointer-events', 'none');

    // Dynamic Rover Trail + Marker Group (updated smoothly by separate pose effect)
    const roverLayer = zoomLayer.append('g').attr('class', 'rover-layer');
    roverLayer
      .append('path')
      .attr('class', 'rover-trail')
      .attr('fill', 'none')
      .attr('stroke', '#059669')
      .attr('stroke-width', 1.75)
      .attr('stroke-opacity', 0.7);

    const roverMarker = roverLayer.append('g').attr('class', 'rover-marker');
    roverMarker
      .append('circle')
      .attr('class', 'rover-ring')
      .attr('r', 10)
      .attr('fill', 'rgba(5, 150, 105, 0.16)')
      .attr('stroke', '#059669')
      .attr('stroke-width', 1.25);

    roverMarker
      .append('path')
      .attr('class', 'rover-arrow')
      .attr('d', 'M 7 0 L -5 -4.5 L -2.5 0 L -5 4.5 Z')
      .attr('fill', '#047857')
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', 1.1);

    // Viewport-locked Weather Overlay Layer (rain tint, rain streaks, wind vector arrows, HUD readout)
    plotViewport.append('g').attr('class', 'weather-overlay-layer').style('pointer-events', 'none');

    // Axes (outside clip-path)
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(extentMode === 'plain' ? 8 : 10)
      .tickSize(4)
      .tickFormat((d) => `${d}m`);

    const yAxis = d3
      .axisLeft(yScale)
      .ticks(6)
      .tickSize(4)
      .tickFormat((d) => `${d}m`);

    const xAxisG = rootG
      .append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${INNER_H})`)
      .call(xAxis);

    const yAxisG = rootG.append('g').attr('class', 'y-axis').call(yAxis);

    [xAxisG, yAxisG].forEach((ax) => {
      ax.selectAll('path, line').attr('stroke', '#CBD5E1');
      ax.selectAll('text')
        .attr('fill', '#64748B')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '10px');
    });

    // D3 Zoom & Pan interaction
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.85, 6])
      .translateExtent([
        [-INNER_W * 0.4, -INNER_H * 0.4],
        [INNER_W * 1.4, INNER_H * 1.4],
      ])
      .on('zoom', (event) => {
        zoomLayer.attr('transform', event.transform.toString());
        const zx = event.transform.rescaleX(xScale);
        const zy = event.transform.rescaleY(yScale);
        xAxisG.call(xAxis.scale(zx));
        yAxisG.call(yAxis.scale(zy));
        [xAxisG, yAxisG].forEach((ax) => {
          ax.selectAll('path, line').attr('stroke', '#CBD5E1');
          ax.selectAll('text')
            .attr('fill', '#64748B')
            .attr('font-family', 'IBM Plex Mono, monospace')
            .attr('font-size', '10px');
        });
      });

    zoomBehaviorRef.current = zoom;
    svg.call(zoom);
  }, [
    annotatedFields,
    plainParcels,
    clearBundSegments,
    extentMode,
    showOnlyActive,
    selectedField,
    activePlotBounds,
    totalRows,
    currentRow,
  ]);

  // Fast pose-only update effect (updates rover marker & breadcrumb trail smoothly without re-creating the SVG)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { cx, cz, xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([cx - xHalf, cx + xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([cz - zHalf, cz + zHalf]).range([0, INNER_H]);

    const svg = d3.select(svgEl);
    const rx = xScale(roverGridPose.x);
    const ry = yScale(roverGridPose.z);

    const isAlert = phase === 'FAULT' || phase === 'ESTOP_HALTED';
    const isHold = phase === 'OBSTACLE_HOLD' || phase === 'ROW_END_STOP' || phase === 'PAUSED';
    const markerFill = isAlert ? '#DC2626' : isHold ? '#D97706' : '#047857';
    const ringFill = isAlert
      ? 'rgba(220, 38, 38, 0.2)'
      : isHold
      ? 'rgba(217, 119, 6, 0.2)'
      : 'rgba(5, 150, 105, 0.18)';

    const trailLine = d3
      .line<{ x: number; z: number }>()
      .x((d) => xScale(d.x))
      .y((d) => yScale(d.z));

    svg.select('path.rover-trail').attr('d', trailLine(trailRef.current) || '');

    const marker = svg
      .select('g.rover-marker')
      .attr('transform', `translate(${rx},${ry}) rotate(${roverGridPose.yawDeg})`);

    marker.select('circle.rover-ring').attr('fill', ringFill).attr('stroke', markerFill);
    marker.select('path.rover-arrow').attr('fill', markerFill);

    // Update LiDAR Scan Density Layer without rebuilding the SVG
    const lidarG = svg
      .select<SVGGElement>('g.lidar-scan-layer')
      .attr('transform', `translate(${rx},${ry}) rotate(${roverGridPose.yawDeg})`);

    lidarG.selectAll('*').remove();

    if (lidarConfig.enabled && lidarMetrics.rayCount > 0) {
      const pxPerGridM = Math.abs(xScale(1) - xScale(0));
      const plotGridW = Math.max(0.5, activePlotBounds.maxX - activePlotBounds.minX);
      const plotScaleRatio = plotGridW / Math.max(1, worldW);
      const rangeGridM = Math.max(
        1.1,
        lidarConfig.rangeM * plotScaleRatio * weatherImpact.lidarRangeFactor
      );
      const rangePx = Math.max(16, rangeGridM * pxPerGridM);

      const fovRad = (lidarMetrics.fovDeg * Math.PI) / 180;
      const densityFactor = Math.max(0.25, Math.min(1, lidarConfig.densityPct / 100));
      const modeBoost = lidarConfig.mode === 'forward' ? 1.28 : lidarConfig.mode === 'sector_240' ? 1.1 : 1.0;

      // Stepped concentric scan-density bands (d3.arc angle 0 = up, +PI/2 = +X forward)
      const arcCenter = Math.PI / 2;
      const startArc = lidarConfig.mode === '360' ? 0 : arcCenter - fovRad / 2;
      const endArc = lidarConfig.mode === '360' ? Math.PI * 2 : arcCenter + fovRad / 2;

      const bands = [
        { inner: 0, outer: rangePx * 0.42, alpha: Math.min(0.32, (0.14 + densityFactor * 0.12) * modeBoost) },
        { inner: rangePx * 0.42, outer: rangePx * 0.74, alpha: Math.min(0.22, (0.08 + densityFactor * 0.09) * modeBoost) },
        { inner: rangePx * 0.74, outer: rangePx, alpha: Math.min(0.14, (0.04 + densityFactor * 0.06) * modeBoost) },
      ];

      const arcGen = d3.arc<{ inner: number; outer: number; alpha: number }>()
        .innerRadius((d) => d.inner)
        .outerRadius((d) => d.outer)
        .startAngle(startArc)
        .endAngle(endArc);

      lidarG
        .selectAll('path.lidar-density-band')
        .data(bands)
        .join('path')
        .attr('class', 'lidar-density-band')
        .attr('d', (d) => arcGen(d) || '')
        .attr('fill', '#06B6D4')
        .attr('fill-opacity', (d) => d.alpha);

      // Outer FOV perimeter arc & radial FOV boundary lines
      const outerArcGen = d3.arc<unknown>()
        .innerRadius(rangePx)
        .outerRadius(rangePx)
        .startAngle(startArc)
        .endAngle(endArc);

      lidarG
        .append('path')
        .attr('class', 'lidar-fov-perimeter')
        .attr('d', outerArcGen({}) || '')
        .attr('fill', 'none')
        .attr('stroke', '#0891B2')
        .attr('stroke-width', 1.15)
        .attr('stroke-dasharray', '4,3')
        .attr('stroke-opacity', 0.72);

      if (lidarConfig.mode !== '360') {
        [-fovRad / 2, fovRad / 2].forEach((edgeAngle) => {
          lidarG
            .append('line')
            .attr('class', 'lidar-fov-edge')
            .attr('x1', 0)
            .attr('y1', 0)
            .attr('x2', Math.cos(edgeAngle) * rangePx)
            .attr('y2', Math.sin(edgeAngle) * rangePx)
            .attr('stroke', '#0891B2')
            .attr('stroke-width', 1.1)
            .attr('stroke-opacity', 0.65);
        });
      }

      // Compute raycast intersections against nearby parcel boundaries in grid coordinates
      const yawRad = (roverGridPose.yawDeg * Math.PI) / 180;
      const candidatePolys = annotatedFields.filter(
        (f) =>
          Math.hypot(f.polygon.center.x - roverGridPose.x, f.polygon.center.z - roverGridPose.z) <=
          rangeGridM + 8
      );

      interface LidarRayDatum {
        x2: number;
        y2: number;
        hitBoundary: boolean;
      }
      interface LidarHitDot {
        cx: number;
        cy: number;
        isBoundary: boolean;
      }

      const rayData: LidarRayDatum[] = [];
      const hitDots: LidarHitDot[] = [];
      const rayCount = lidarMetrics.rayCount;
      const samplesPerRay = lidarMetrics.samplesPerRay;

      for (let i = 0; i < rayCount; i++) {
        const frac =
          lidarConfig.mode === '360'
            ? i / rayCount
            : rayCount > 1
            ? i / (rayCount - 1)
            : 0.5;
        const localAngle = lidarConfig.mode === '360' ? frac * Math.PI * 2 : (frac - 0.5) * fovRad;
        const worldAngle = yawRad + localAngle;
        const wdx = Math.cos(worldAngle);
        const wdz = Math.sin(worldAngle);

        let minHitGridM = rangeGridM;
        let hitBoundary = false;

        for (let p = 0; p < candidatePolys.length; p++) {
          const pts = candidatePolys[p].polygon.points;
          for (let k = 0; k < pts.length; k++) {
            const a = pts[k];
            const b = pts[(k + 1) % pts.length];
            const dHit = rayIntersectSegmentDist(
              roverGridPose.x,
              roverGridPose.z,
              wdx,
              wdz,
              a.x,
              a.z,
              b.x,
              b.z
            );
            if (dHit !== null && dHit > 0.25 && dHit < minHitGridM) {
              minHitGridM = dHit;
              hitBoundary = true;
            }
          }
        }

        const rayPx = Math.min(rangePx, Math.max(10, minHitGridM * pxPerGridM));
        const ldx = Math.cos(localAngle);
        const ldz = Math.sin(localAngle);

        rayData.push({
          x2: ldx * rayPx,
          y2: ldz * rayPx,
          hitBoundary,
        });

        for (let sIdx = 1; sIdx <= samplesPerRay; sIdx++) {
          const isLast = sIdx === samplesPerRay;
          const rFrac = isLast ? 1.0 : sIdx / (samplesPerRay + 0.35);
          const distPx = rayPx * rFrac;
          hitDots.push({
            cx: ldx * distPx,
            cy: ldz * distPx,
            isBoundary: isLast && hitBoundary,
          });
        }
      }

      lidarG
        .selectAll('line.lidar-ray')
        .data(rayData)
        .join('line')
        .attr('class', 'lidar-ray')
        .attr('x1', 0)
        .attr('y1', 0)
        .attr('x2', (d) => d.x2)
        .attr('y2', (d) => d.y2)
        .attr('stroke', '#0891B2')
        .attr('stroke-width', lidarConfig.mode === 'forward' ? 0.85 : 0.65)
        .attr('stroke-opacity', 0.22 + densityFactor * 0.24);

      lidarG
        .selectAll('circle.lidar-hit')
        .data(hitDots)
        .join('circle')
        .attr('class', 'lidar-hit')
        .attr('cx', (d) => d.cx)
        .attr('cy', (d) => d.cy)
        .attr('r', (d) => (d.isBoundary ? 1.85 : 1.15))
        .attr('fill', (d) => (d.isBoundary ? '#0E7490' : '#06B6D4'))
        .attr('fill-opacity', (d) => (d.isBoundary ? 0.88 : 0.45 + densityFactor * 0.3));
    }
  }, [
    roverGridPose,
    extentMode,
    phase,
    lidarConfig,
    lidarMetrics,
    weatherImpact.lidarRangeFactor,
    annotatedFields,
    activePlotBounds,
    worldW,
  ]);

  // Update coverage heatmap, autonomous weeding robots, future paths + weather overlay layers smoothly
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { cx, cz, xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([cx - xHalf, cx + xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([cz - zHalf, cz + zHalf]).range([0, INNER_H]);
    const svg = d3.select(svgEl);

    // 0. D3 Historical Weed Density vs. Cleared Zones OR Fleet Sweep Coverage Heatmap Layer
    const heatmapG = svg.select<SVGGElement>('g.coverage-heatmap-layer');
    heatmapG.selectAll('*').remove();

    const interactiveHeatMode =
      (effectiveHeatmapMode === 'weed_density' ||
        effectiveHeatmapMode === 'soil_moisture' ||
        effectiveHeatmapMode === 'soil_compaction') &&
      !plotTaskWaypointOnMap &&
      !spawnOnMapClick;
    heatmapG.style('pointer-events', interactiveHeatMode ? 'auto' : 'none');

    if (
      effectiveHeatmapMode === 'weed_density' &&
      projectedWeedHeatmap &&
      projectedWeedHeatmap.snapshot.cells.length > 0
    ) {
      const wdSnap = projectedWeedHeatmap.snapshot;
      const cols = Math.max(1, wdSnap.cols);
      const rows = Math.max(1, wdSnap.rows);
      const cellSpanW = (ESTATE_HALF_X * 2) / cols;
      const cellSpanH = (ESTATE_HALF_Z * 2) / rows;
      const cellPxW = Math.abs(xScale(cellSpanW) - xScale(0));
      const cellPxH = Math.abs(yScale(cellSpanH) - yScale(0));
      const padPx = cellPxW > 5 && cellPxH > 5 ? 0.85 : 0.3;

      // D3 diverging agronomic weed-pressure scale:
      // Cleared emerald (#059669 -> #34D399) -> Moderate amber (#F59E0B) -> High weed crimson (#DC2626)
      const weedColorScale = d3
        .scaleLinear<string>()
        .domain([0, 0.27, 0.54, 0.8, 1.0])
        .range(['#059669', '#34D399', '#F59E0B', '#EA580C', '#DC2626'])
        .clamp(true);

      const weedCellData = wdSnap.cells.map((cell) => {
        const d3x = -ESTATE_HALF_X + cell.col * cellSpanW;
        const d3z = -ESTATE_HALF_Z + cell.row * cellSpanH;
        const opacity =
          cell.zoneStatus === 'high_weed'
            ? 0.58 + cell.residualWeedDensity * 0.22
            : cell.zoneStatus === 'moderate_weed'
            ? 0.5
            : 0.44;
        return {
          ...cell,
          px: xScale(d3x) + padPx * 0.5,
          py: yScale(d3z) + padPx * 0.5,
          w: Math.max(1.4, cellPxW - padPx),
          h: Math.max(1.4, cellPxH - padPx),
          fill: weedColorScale(cell.residualWeedDensity),
          opacity: Number(opacity.toFixed(3)),
        };
      });

      const heatRects = heatmapG
        .selectAll<SVGRectElement, (typeof weedCellData)[number]>('rect.heatmap-cell')
        .data(weedCellData)
        .join('rect')
        .attr('class', 'heatmap-cell')
        .attr('x', (d) => d.px.toFixed(1))
        .attr('y', (d) => d.py.toFixed(1))
        .attr('width', (d) => d.w.toFixed(1))
        .attr('height', (d) => d.h.toFixed(1))
        .attr('rx', 1.4)
        .attr('fill', (d) => d.fill)
        .attr('fill-opacity', (d) => d.opacity)
        .attr('stroke', (d) =>
          d.zoneStatus === 'high_weed'
            ? '#991B1B'
            : d.zoneStatus === 'cleared'
            ? '#047857'
            : 'none'
        )
        .attr('stroke-width', (d) => (d.zoneStatus === 'high_weed' ? 0.65 : 0.4))
        .attr('stroke-opacity', (d) => (d.zoneStatus === 'high_weed' ? 0.55 : 0.35));

      if (interactiveHeatMode) {
        heatRects
          .style('cursor', 'pointer')
          .on('mouseenter', function (event, d) {
            d3.select(this).attr('fill-opacity', Math.min(0.95, d.opacity + 0.24));
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredInfo(null);
            setHoveredHeatCell({ cell: d, px: mx, py: my });
          })
          .on('mousemove', function (event, d) {
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredHeatCell({ cell: d, px: mx, py: my });
          })
          .on('mouseleave', function (_event, d) {
            d3.select(this).attr('fill-opacity', d.opacity);
            setHoveredHeatCell(null);
          })
          .on('click', (_event, d) => {
            const matched = annotatedFields.find(
              (f) =>
                Math.hypot(f.polygon.center.x - d.xM, f.polygon.center.z - d.zM) < 6.0 &&
                f.cropSpec !== null
            );
            if (matched) {
              setSelectedFieldId(matched.polygon.id);
            }
          });
      }

      // Highlight contour outline around high weed density hotspot pockets (>= 55% residual pressure)
      heatmapG
        .selectAll<SVGRectElement, (typeof weedCellData)[number]>('rect.heatmap-hotspot-border')
        .data(weedCellData.filter((d) => d.zoneStatus === 'high_weed'))
        .join('rect')
        .attr('class', 'heatmap-hotspot-border')
        .attr('x', (d) => (d.px + 0.45).toFixed(1))
        .attr('y', (d) => (d.py + 0.45).toFixed(1))
        .attr('width', (d) => Math.max(1, d.w - 0.9).toFixed(1))
        .attr('height', (d) => Math.max(1, d.h - 0.9).toFixed(1))
        .attr('rx', 1.2)
        .attr('fill', 'none')
        .attr('stroke', '#7F1D1D')
        .attr('stroke-width', 0.85)
        .attr('stroke-dasharray', '2.4,1.4')
        .attr('stroke-opacity', 0.68)
        .style('pointer-events', 'none');
    } else if (
      effectiveHeatmapMode === 'coverage' &&
      coverageHeatmap &&
      coverageHeatmap.cells.length > 0
    ) {
      const cols = Math.max(1, coverageHeatmap.cols);
      const rows = Math.max(1, coverageHeatmap.rows);
      const cellSpanW = (ESTATE_HALF_X * 2) / cols;
      const cellSpanH = (ESTATE_HALF_Z * 2) / rows;
      const cellPxW = Math.abs(xScale(cellSpanW) - xScale(0));
      const cellPxH = Math.abs(yScale(cellSpanH) - yScale(0));
      const padPx = cellPxW > 5 && cellPxH > 5 ? 0.9 : 0.35;

      const heatColorScale = d3
        .scaleSequential((t: number) =>
          d3.interpolateRgbBasis(['#38BDF8', '#14B8A6', '#10B981', '#F59E0B', '#EA580C'])(
            Math.max(0, Math.min(1, t))
          )
        )
        .domain([0, 1]);

      const cellData = coverageHeatmap.cells.map((cell: CoverageHeatmapCellRecord) => {
        const d3x = -ESTATE_HALF_X + cell.col * cellSpanW;
        const d3z = -ESTATE_HALF_Z + cell.row * cellSpanH;
        return {
          ...cell,
          px: xScale(d3x) + padPx * 0.5,
          py: yScale(d3z) + padPx * 0.5,
          w: Math.max(1.2, cellPxW - padPx),
          h: Math.max(1.2, cellPxH - padPx),
          fill: heatColorScale(cell.intensity),
          opacity: Number((0.22 + cell.intensity * 0.52).toFixed(3)),
        };
      });

      heatmapG
        .selectAll<SVGRectElement, (typeof cellData)[number]>('rect.heatmap-cell')
        .data(cellData)
        .join('rect')
        .attr('class', 'heatmap-cell')
        .attr('x', (d) => d.px.toFixed(1))
        .attr('y', (d) => d.py.toFixed(1))
        .attr('width', (d) => d.w.toFixed(1))
        .attr('height', (d) => d.h.toFixed(1))
        .attr('rx', 1.4)
        .attr('fill', (d) => d.fill)
        .attr('fill-opacity', (d) => d.opacity);

      // Subtle peak-pass contour highlight for multi-pass treated zones (>= 3 passes)
      heatmapG
        .selectAll<SVGRectElement, (typeof cellData)[number]>('rect.heatmap-hotspot-border')
        .data(cellData.filter((d) => d.passes >= 3 || d.intensity >= 0.72))
        .join('rect')
        .attr('class', 'heatmap-hotspot-border')
        .attr('x', (d) => (d.px + 0.4).toFixed(1))
        .attr('y', (d) => (d.py + 0.4).toFixed(1))
        .attr('width', (d) => Math.max(1, d.w - 0.8).toFixed(1))
        .attr('height', (d) => Math.max(1, d.h - 0.8).toFixed(1))
        .attr('rx', 1.2)
        .attr('fill', 'none')
        .attr('stroke', '#9A3412')
        .attr('stroke-width', 0.55)
        .attr('stroke-opacity', 0.42);
    } else if (
      effectiveHeatmapMode === 'soil_moisture' &&
      soilHeatmap &&
      soilHeatmap.cells.length > 0
    ) {
      const cols = Math.max(1, soilHeatmap.cols);
      const rows = Math.max(1, soilHeatmap.rows);
      const cellSpanW = (ESTATE_HALF_X * 2) / cols;
      const cellSpanH = (ESTATE_HALF_Z * 2) / rows;
      const cellPxW = Math.abs(xScale(cellSpanW) - xScale(0));
      const cellPxH = Math.abs(yScale(cellSpanH) - yScale(0));
      const padPx = cellPxW > 5 && cellPxH > 5 ? 0.85 : 0.3;

      // D3 Hydric Soil Moisture Scale:
      // Dry ochre (#D97706) -> Balanced loam (#34D399) -> Hydrated teal (#06B6D4) -> Saturated blue (#1D4ED8)
      const moistureColorScale = d3
        .scaleLinear<string>()
        .domain([15, 26, 40, 56, 78])
        .range(['#D97706', '#FBBF24', '#34D399', '#06B6D4', '#1D4ED8'])
        .clamp(true);

      const moistureCells = soilHeatmap.cells.map((cell) => {
        const d3x = -ESTATE_HALF_X + cell.col * cellSpanW;
        const d3z = -ESTATE_HALF_Z + cell.row * cellSpanH;
        const opacity =
          cell.moistureStatus === 'saturated'
            ? 0.64
            : cell.moistureStatus === 'dry_stress'
            ? 0.58
            : 0.48;
        return {
          ...cell,
          px: xScale(d3x) + padPx * 0.5,
          py: yScale(d3z) + padPx * 0.5,
          w: Math.max(1.4, cellPxW - padPx),
          h: Math.max(1.4, cellPxH - padPx),
          fill: moistureColorScale(cell.effectiveMoisturePct),
          opacity,
        };
      });

      const moistureRects = heatmapG
        .selectAll<SVGRectElement, (typeof moistureCells)[number]>('rect.heatmap-cell')
        .data(moistureCells)
        .join('rect')
        .attr('class', 'heatmap-cell')
        .attr('x', (d) => d.px.toFixed(1))
        .attr('y', (d) => d.py.toFixed(1))
        .attr('width', (d) => d.w.toFixed(1))
        .attr('height', (d) => d.h.toFixed(1))
        .attr('rx', 1.4)
        .attr('fill', (d) => d.fill)
        .attr('fill-opacity', (d) => d.opacity)
        .attr('stroke', (d) =>
          d.moistureStatus === 'saturated'
            ? '#1E3A8A'
            : d.moistureStatus === 'dry_stress'
            ? '#92400E'
            : 'none'
        )
        .attr('stroke-width', 0.55)
        .attr('stroke-opacity', 0.45);

      if (interactiveHeatMode) {
        moistureRects
          .style('cursor', 'pointer')
          .on('mouseenter', function (event, d) {
            d3.select(this).attr('fill-opacity', Math.min(0.95, d.opacity + 0.24));
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredInfo(null);
            setHoveredHeatCell(null);
            setHoveredSoilCell({ cell: d, px: mx, py: my });
          })
          .on('mousemove', function (event, d) {
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredSoilCell({ cell: d, px: mx, py: my });
          })
          .on('mouseleave', function (_event, d) {
            d3.select(this).attr('fill-opacity', d.opacity);
            setHoveredSoilCell(null);
          });
      }

      heatmapG
        .selectAll<SVGRectElement, (typeof moistureCells)[number]>('rect.heatmap-hotspot-border')
        .data(moistureCells.filter((d) => d.moistureStatus !== 'optimal'))
        .join('rect')
        .attr('class', 'heatmap-hotspot-border')
        .attr('x', (d) => (d.px + 0.45).toFixed(1))
        .attr('y', (d) => (d.py + 0.45).toFixed(1))
        .attr('width', (d) => Math.max(1, d.w - 0.9).toFixed(1))
        .attr('height', (d) => Math.max(1, d.h - 0.9).toFixed(1))
        .attr('rx', 1.2)
        .attr('fill', 'none')
        .attr('stroke', (d) => (d.moistureStatus === 'saturated' ? '#1E40AF' : '#B45309'))
        .attr('stroke-width', 0.8)
        .attr('stroke-dasharray', '2.2,1.4')
        .attr('stroke-opacity', 0.65)
        .style('pointer-events', 'none');
    } else if (
      effectiveHeatmapMode === 'soil_compaction' &&
      soilHeatmap &&
      soilHeatmap.cells.length > 0
    ) {
      const cols = Math.max(1, soilHeatmap.cols);
      const rows = Math.max(1, soilHeatmap.rows);
      const cellSpanW = (ESTATE_HALF_X * 2) / cols;
      const cellSpanH = (ESTATE_HALF_Z * 2) / rows;
      const cellPxW = Math.abs(xScale(cellSpanW) - xScale(0));
      const cellPxH = Math.abs(yScale(cellSpanH) - yScale(0));
      const padPx = cellPxW > 5 && cellPxH > 5 ? 0.85 : 0.3;

      // Geotechnical Compaction Scale:
      // Loose aerated sage (#10B981) -> Moderate yellow (#FBBF24) -> Elevated orange (#EA580C) -> Hardpan violet/crimson (#9333EA)
      const compactionColorScale = d3
        .scaleLinear<string>()
        .domain([18, 38, 54, 68, 86])
        .range(['#10B981', '#84CC16', '#F59E0B', '#EA580C', '#9333EA'])
        .clamp(true);

      const compCells = soilHeatmap.cells.map((cell) => {
        const d3x = -ESTATE_HALF_X + cell.col * cellSpanW;
        const d3z = -ESTATE_HALF_Z + cell.row * cellSpanH;
        const opacity =
          cell.compactionStatus === 'high_compaction'
            ? 0.68
            : cell.compactionStatus === 'moderate'
            ? 0.52
            : 0.42;
        return {
          ...cell,
          px: xScale(d3x) + padPx * 0.5,
          py: yScale(d3z) + padPx * 0.5,
          w: Math.max(1.4, cellPxW - padPx),
          h: Math.max(1.4, cellPxH - padPx),
          fill: compactionColorScale(cell.compactionPct),
          opacity,
        };
      });

      const compRects = heatmapG
        .selectAll<SVGRectElement, (typeof compCells)[number]>('rect.heatmap-cell')
        .data(compCells)
        .join('rect')
        .attr('class', 'heatmap-cell')
        .attr('x', (d) => d.px.toFixed(1))
        .attr('y', (d) => d.py.toFixed(1))
        .attr('width', (d) => d.w.toFixed(1))
        .attr('height', (d) => d.h.toFixed(1))
        .attr('rx', 1.4)
        .attr('fill', (d) => d.fill)
        .attr('fill-opacity', (d) => d.opacity)
        .attr('stroke', (d) =>
          d.compactionStatus === 'high_compaction'
            ? '#6B21A8'
            : d.compactionStatus === 'aerated'
            ? '#047857'
            : 'none'
        )
        .attr('stroke-width', (d) => (d.compactionStatus === 'high_compaction' ? 0.65 : 0.35))
        .attr('stroke-opacity', 0.48);

      if (interactiveHeatMode) {
        compRects
          .style('cursor', 'pointer')
          .on('mouseenter', function (event, d) {
            d3.select(this).attr('fill-opacity', Math.min(0.95, d.opacity + 0.24));
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredInfo(null);
            setHoveredHeatCell(null);
            setHoveredSoilCell({ cell: d, px: mx, py: my });
          })
          .on('mousemove', function (event, d) {
            const [mx, my] = d3.pointer(event, svgEl);
            setHoveredSoilCell({ cell: d, px: mx, py: my });
          })
          .on('mouseleave', function (_event, d) {
            d3.select(this).attr('fill-opacity', d.opacity);
            setHoveredSoilCell(null);
          });
      }

      heatmapG
        .selectAll<SVGRectElement, (typeof compCells)[number]>('rect.heatmap-hotspot-border')
        .data(compCells.filter((d) => d.compactionStatus === 'high_compaction'))
        .join('rect')
        .attr('class', 'heatmap-hotspot-border')
        .attr('x', (d) => (d.px + 0.45).toFixed(1))
        .attr('y', (d) => (d.py + 0.45).toFixed(1))
        .attr('width', (d) => Math.max(1, d.w - 0.9).toFixed(1))
        .attr('height', (d) => Math.max(1, d.h - 0.9).toFixed(1))
        .attr('rx', 1.2)
        .attr('fill', 'none')
        .attr('stroke', '#581C87')
        .attr('stroke-width', 0.85)
        .attr('stroke-dasharray', '2.4,1.4')
        .attr('stroke-opacity', 0.7)
        .style('pointer-events', 'none');
    }

    // 0b. Real-time Dynamic Obstacles Layer (spawns transient hazards that trigger live A* rerouting)
    const dynObsG = svg.select<SVGGElement>('g.dynamic-obstacles-layer');
    dynObsG.selectAll('*').remove();

    if (dynamicObstacles.length > 0) {
      const obsSpanW = (ESTATE_HALF_X * 2) / OBSTACLE_GRID_COLS;
      const obsSpanH = (ESTATE_HALF_Z * 2) / OBSTACLE_GRID_ROWS;
      const obsPxW = Math.abs(xScale(obsSpanW) - xScale(0));
      const obsPxH = Math.abs(yScale(obsSpanH) - yScale(0));
      const obsPad = obsPxW > 8 && obsPxH > 8 ? 2 : 0.8;

      const kindStyle: Record<
        DynamicObstacleKind,
        { fill: string; stroke: string; badge: string }
      > = {
        vehicle: { fill: '#EF4444', stroke: '#B91C1C', badge: 'VEH' },
        equipment: { fill: '#F59E0B', stroke: '#B45309', badge: 'EQP' },
        wildlife: { fill: '#8B5CF6', stroke: '#6D28D9', badge: 'BIO' },
      };

      const obsData = dynamicObstacles.map((obs: DynamicObstacleCell) => {
        const d3x = -ESTATE_HALF_X + obs.col * obsSpanW;
        const d3z = -ESTATE_HALF_Z + obs.row * obsSpanH;
        const px = xScale(d3x) + obsPad * 0.5;
        const py = yScale(d3z) + obsPad * 0.5;
        const w = Math.max(4, obsPxW - obsPad);
        const h = Math.max(4, obsPxH - obsPad);
        const style = kindStyle[obs.kind] ?? kindStyle.equipment;
        return {
          ...obs,
          px,
          py,
          w,
          h,
          cx: px + w / 2,
          cy: py + h / 2,
          ...style,
        };
      });

      const obsNodes = dynObsG
        .selectAll<SVGGElement, (typeof obsData)[number]>('g.dynamic-obstacle-node')
        .data(obsData, (d) => d.id)
        .join('g')
        .attr('class', 'dynamic-obstacle-node');

      obsNodes
        .append('rect')
        .attr('x', (d) => d.px.toFixed(1))
        .attr('y', (d) => d.py.toFixed(1))
        .attr('width', (d) => d.w.toFixed(1))
        .attr('height', (d) => d.h.toFixed(1))
        .attr('rx', 2.4)
        .attr('fill', (d) => d.fill)
        .attr('fill-opacity', 0.28)
        .attr('stroke', (d) => d.stroke)
        .attr('stroke-width', 1.45)
        .attr('stroke-dasharray', '3.5,2');

      obsNodes
        .append('line')
        .attr('x1', (d) => (d.px + 2.5).toFixed(1))
        .attr('y1', (d) => (d.py + 2.5).toFixed(1))
        .attr('x2', (d) => (d.px + d.w - 2.5).toFixed(1))
        .attr('y2', (d) => (d.py + d.h - 2.5).toFixed(1))
        .attr('stroke', (d) => d.stroke)
        .attr('stroke-width', 1.1)
        .attr('stroke-opacity', 0.72);

      obsNodes
        .append('line')
        .attr('x1', (d) => (d.px + d.w - 2.5).toFixed(1))
        .attr('y1', (d) => (d.py + 2.5).toFixed(1))
        .attr('x2', (d) => (d.px + 2.5).toFixed(1))
        .attr('y2', (d) => (d.py + d.h - 2.5).toFixed(1))
        .attr('stroke', (d) => d.stroke)
        .attr('stroke-width', 1.1)
        .attr('stroke-opacity', 0.72);

      if (obsPxW >= 16) {
        obsNodes
          .append('text')
          .attr('x', (d) => d.cx.toFixed(1))
          .attr('y', (d) => (d.cy + 2.8).toFixed(1))
          .attr('text-anchor', 'middle')
          .attr('font-family', 'IBM Plex Mono, monospace')
          .attr('font-size', '7.5px')
          .attr('font-weight', '700')
          .attr('fill', (d) => d.stroke)
          .style('paint-order', 'stroke')
          .style('stroke', 'rgba(255,255,255,0.92)')
          .style('stroke-width', '2.5px')
          .text((d) => d.badge);
      }
    }

    // 0c. Cluster Mission Task Sequenced Waypoint Paths & Pins
    const taskLayerG = svg.select<SVGGElement>('g.mission-tasks-layer');
    taskLayerG.selectAll('*').remove();

    const visibleTasks = missionTasks.filter(
      (t) =>
        t.waypoints.length > 0 &&
        (t.status === 'active' || t.status === 'paused' || t.id === selectedMissionTaskId)
    );
    visibleTasks.forEach((task) => {
      const desc = getRobotClusterDescriptor(task.clusterId);
      const isSelected = task.id === selectedMissionTaskId;
      const isActive = task.status === 'active';
      const pts = task.waypoints.map((w) => ({
        wp: w,
        px: xScale(w.xM),
        py: yScale(w.zM),
      }));

      if (pts.length >= 2) {
        const pathPts = task.loop ? [...pts, pts[0]] : pts;
        const dStr = pathPts
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.px.toFixed(1)} ${p.py.toFixed(1)}`)
          .join(' ');
        taskLayerG
          .append('path')
          .attr('d', dStr)
          .attr('fill', 'none')
          .attr('stroke', desc.colorHex)
          .attr('stroke-width', isActive || isSelected ? 2.1 : 1.35)
          .attr('stroke-opacity', isActive ? 0.85 : isSelected ? 0.72 : 0.42)
          .attr('stroke-dasharray', task.status === 'paused' ? '3,3' : '6,3.5')
          .attr('stroke-linecap', 'round')
          .attr('stroke-linejoin', 'round');
      }

      pts.forEach((p, idx) => {
        const isCurrentActiveWp = isActive && idx === task.activeWaypointIdx;
        const g = taskLayerG
          .append('g')
          .attr('transform', `translate(${p.px.toFixed(1)},${p.py.toFixed(1)})`);

        if (isCurrentActiveWp) {
          g.append('circle')
            .attr('r', 10.5)
            .attr('fill', desc.colorHex)
            .attr('fill-opacity', 0.18)
            .attr('stroke', desc.colorHex)
            .attr('stroke-width', 1.2)
            .attr('stroke-dasharray', '2,1.5');
        }

        g.append('circle')
          .attr('r', isSelected || isActive ? 6.6 : 5.2)
          .attr('fill', desc.colorHex)
          .attr('fill-opacity', isActive || isSelected ? 0.94 : 0.65)
          .attr('stroke', '#FFFFFF')
          .attr('stroke-width', 1.3);

        g.append('text')
          .attr('y', 2.6)
          .attr('text-anchor', 'middle')
          .attr('font-family', 'IBM Plex Mono, monospace')
          .attr('font-size', isSelected || isActive ? '7.6px' : '6.8px')
          .attr('font-weight', '700')
          .attr('fill', '#FFFFFF')
          .text(String(idx + 1));

        if (isSelected || isActive) {
          g.append('text')
            .attr('y', -9.2)
            .attr('text-anchor', 'middle')
            .attr('font-family', 'IBM Plex Mono, monospace')
            .attr('font-size', '7.3px')
            .attr('font-weight', '600')
            .attr('fill', '#0F172A')
            .style('paint-order', 'stroke')
            .style('stroke', 'rgba(255,255,255,0.92)')
            .style('stroke-width', '2.5px')
            .text(`${desc.shortCode}#${idx + 1} ${p.wp.label.slice(0, 14)}`);
        }
      });
    });

    // 1. Collaborative Weeding Robot Fleet Layer (projected onto D3 crop sector space)
    const fleetG = svg.select<SVGGElement>('g.fleet-weeding-bots-layer');
    fleetG.selectAll('*').remove();

    if (fleetWeedingBots.length > 0) {
      const activeBotIds = new Set(fleetWeedingBots.map((b: FleetWeedingBotOverlay) => b.deviceId));
      for (const existingId of Array.from(fleetTrailsRef.current.keys())) {
        if (!activeBotIds.has(existingId)) {
          fleetTrailsRef.current.delete(existingId);
        }
      }

      const botLookup = new Map<string, { px: number; py: number }>();

      const botData = fleetWeedingBots.map((bot: FleetWeedingBotOverlay) => {
        const effColor =
          bot.efficiencyPct >= 85
            ? '#059669'
            : bot.efficiencyPct >= 65
            ? '#D97706'
            : '#DC2626';
        const arrowId = bot.userSpawned
          ? 'future-arrow-violet'
          : bot.efficiencyPct >= 85
          ? 'future-arrow-emerald'
          : bot.efficiencyPct >= 65
          ? 'future-arrow-amber'
          : 'future-arrow-rose';
        const d3x = bot.xM;
        const d3z = bot.zM;
        const px = xScale(d3x);
        const py = yScale(d3z);
        botLookup.set(bot.deviceId, { px, py });

        const prevTrail = fleetTrailsRef.current.get(bot.deviceId) ?? [];
        const lastPt = prevTrail[prevTrail.length - 1];
        if (!lastPt || Math.hypot(d3x - lastPt.x, d3z - lastPt.z) > 0.25) {
          const nextTrail =
            lastPt && Math.hypot(d3x - lastPt.x, d3z - lastPt.z) > 4.5
              ? [{ x: d3x, z: d3z }]
              : [...prevTrail.slice(-24), { x: d3x, z: d3z }];
          fleetTrailsRef.current.set(bot.deviceId, nextTrail);
        }

        const trailPts = fleetTrailsRef.current.get(bot.deviceId) ?? [];
        const trailStr =
          trailPts.length > 1
            ? trailPts
                .map(
                  (pt, idx) =>
                    `${idx === 0 ? 'M' : 'L'} ${xScale(pt.x).toFixed(1)} ${yScale(pt.z).toFixed(1)}`
                )
                .join(' ')
            : '';

        const deg = -(bot.headingRad * 180) / Math.PI;
        const headingUnitX = Math.cos(bot.headingRad);
        const headingUnitY = -Math.sin(bot.headingRad);

        // Assemble full projected trajectory from current pose -> A* waypoints -> task destination
        const worldNodes: Array<{ xM: number; zM: number }> = [{ xM: bot.xM, zM: bot.zM }];
        for (const wp of bot.pathWaypoints.slice(0, 10)) {
          const prevW = worldNodes[worldNodes.length - 1];
          if (Math.hypot(wp.x_m - prevW.xM, wp.z_m - prevW.zM) > 0.35) {
            worldNodes.push({ xM: wp.x_m, zM: wp.z_m });
          }
        }
        if (bot.targetCoords) {
          const prevW = worldNodes[worldNodes.length - 1];
          if (Math.hypot(bot.targetCoords.x_m - prevW.xM, bot.targetCoords.z_m - prevW.zM) > 0.35) {
            worldNodes.push({ xM: bot.targetCoords.x_m, zM: bot.targetCoords.z_m });
          }
        }

        // Compute total upcoming trajectory length (meters) & projected ETA
        let remainingDistM = 0;
        for (let wi = 1; wi < worldNodes.length; wi++) {
          remainingDistM += Math.hypot(
            worldNodes[wi].xM - worldNodes[wi - 1].xM,
            worldNodes[wi].zM - worldNodes[wi - 1].zM
          );
        }
        const etaSec = Math.max(1, Math.round(remainingDistM / Math.max(0.28, bot.speedMps ?? 0.9)));

        const pts: Array<[number, number]> = worldNodes.map((w) => [
          xScale(w.xM),
          yScale(w.zM),
        ]);

        // Add subtle short forward projection tick when bot is actively working right at its destination
        if (pts.length === 1) {
          pts.push([px + headingUnitX * 14, py + headingUnitY * 14]);
        }

        const intermediateWaypoints = pts.slice(1, Math.max(1, pts.length - 1));

        const targetPx = bot.targetCoords
          ? {
              x: xScale(bot.targetCoords.x_m),
              y: yScale(bot.targetCoords.z_m),
            }
          : pts.length > 1
          ? { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] }
          : null;

        const botColor =
          bot.role === 'water_feeder'
            ? '#0891B2'
            : bot.role === 'transport'
            ? '#D97706'
            : bot.userSpawned
            ? '#7C3AED'
            : effColor;
        const shortTag = bot.deviceId
          .replace('rover-', 'R')
          .replace('scout-', 'S')
          .replace('pest-', 'P')
          .replace('aqua-', 'AQ')
          .replace('cargo-', 'CG');
        const etaLabel =
          bot.targetFieldLabel && remainingDistM >= 1.2
            ? `${bot.targetFieldLabel} · ${etaSec}s`
            : bot.targetFieldLabel || '';

        return {
          bot,
          effColor: botColor,
          arrowId,
          px,
          py,
          deg,
          headingLookaheadX: px + headingUnitX * 11,
          headingLookaheadY: py + headingUnitY * 11,
          trailStr,
          pathStr:
            pts.length > 1
              ? pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
              : '',
          intermediateWaypoints,
          targetPx,
          shortTag,
          etaLabel,
          remainingDistM,
        };
      });

      // 1.0 Coordinated Parallel Sweep Formation Lanes & Slot Anchors
      if (formation?.config.enabled && formation.slots.length > 0) {
        const plotBoundsLookup = new Map<
          string,
          { centerX: number; halfW: number; shortLabel: string }
        >();
        for (const f of annotatedFields) {
          const minX = Math.min(...f.polygon.points.map((p) => p.x));
          const maxX = Math.max(...f.polygon.points.map((p) => p.x));
          plotBoundsLookup.set(f.fieldCode, {
            centerX: f.polygon.center.x,
            halfW: (maxX - minX) * 0.5,
            shortLabel: f.fieldCode,
          });
        }
        // Fallback using ALL_CULTIVATED_FIELDS world coordinates directly
        const worldPlotLookup = new Map<string, { centerX: number; halfW: number }>();
        ALL_CULTIVATED_FIELDS.forEach((p) => {
          worldPlotLookup.set(p.id, { centerX: p.centerX, halfW: p.plotHalfW });
        });

        const laneTracks = formation.slots.map((slot) => {
          const pSpec = worldPlotLookup.get(slot.fieldId);
          const halfSpan = pSpec ? pSpec.halfW * 0.86 : 3.75;
          const cx = pSpec ? pSpec.centerX : slot.slotX;
          const botPx = botLookup.get(slot.deviceId);
          return {
            ...slot,
            x1Px: xScale(cx - halfSpan),
            x2Px: xScale(cx + halfSpan),
            yLanePx: yScale(slot.slotZ),
            slotPx: xScale(slot.slotX),
            slotPy: yScale(slot.slotZ),
            botPx: botPx?.px ?? null,
            botPy: botPx?.py ?? null,
          };
        });

        fleetG
          .selectAll<SVGLineElement, (typeof laneTracks)[number]>('line.formation-lane-corridor')
          .data(laneTracks)
          .join('line')
          .attr('class', 'formation-lane-corridor')
          .attr('x1', (d) => d.x1Px.toFixed(1))
          .attr('y1', (d) => d.yLanePx.toFixed(1))
          .attr('x2', (d) => d.x2Px.toFixed(1))
          .attr('y2', (d) => d.yLanePx.toFixed(1))
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 1.4)
          .attr('stroke-opacity', 0.45)
          .attr('stroke-dasharray', '5,3');

        fleetG
          .selectAll<SVGLineElement, (typeof laneTracks)[number]>('line.formation-rank-tether')
          .data(laneTracks.filter((t) => t.botPx !== null && t.botPy !== null))
          .join('line')
          .attr('class', 'formation-rank-tether')
          .attr('x1', (d) => (d.botPx ?? d.slotPx).toFixed(1))
          .attr('y1', (d) => (d.botPy ?? d.slotPy).toFixed(1))
          .attr('x2', (d) => d.slotPx.toFixed(1))
          .attr('y2', (d) => d.slotPy.toFixed(1))
          .attr('stroke', '#0369A1')
          .attr('stroke-width', 1.1)
          .attr('stroke-opacity', 0.55)
          .attr('stroke-dasharray', '2,2');

        fleetG
          .selectAll<SVGCircleElement, (typeof laneTracks)[number]>('circle.formation-slot-anchor')
          .data(laneTracks)
          .join('circle')
          .attr('class', 'formation-slot-anchor')
          .attr('cx', (d) => d.slotPx.toFixed(1))
          .attr('cy', (d) => d.slotPy.toFixed(1))
          .attr('r', 2.8)
          .attr('fill', '#E0F2FE')
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 1.2);
      }

      // 1a. Inter-robot peer coordination & deconfliction links
      if (showCoordinationLinks && collaborativeLinks.length > 0) {
        const resolvedLinks = collaborativeLinks
          .map((lnk: CollaborativeLinkRecord) => {
            const a = botLookup.get(lnk.from_id);
            const b = botLookup.get(lnk.to_id);
            if (!a || !b) return null;
            return {
              ...lnk,
              x1: a.px,
              y1: a.py,
              x2: b.px,
              y2: b.py,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        fleetG
          .selectAll<SVGLineElement, (typeof resolvedLinks)[number]>('line.collab-mesh-link')
          .data(resolvedLinks)
          .join('line')
          .attr('class', 'collab-mesh-link')
          .attr('x1', (d) => d.x1.toFixed(1))
          .attr('y1', (d) => d.y1.toFixed(1))
          .attr('x2', (d) => d.x2.toFixed(1))
          .attr('y2', (d) => d.y2.toFixed(1))
          .attr('stroke', (d) =>
            d.link_kind === 'row_formation'
              ? '#0284C7'
              : d.link_kind === 'deconfliction'
              ? '#D97706'
              : '#10B981'
          )
          .attr('stroke-width', 1.15)
          .attr('stroke-opacity', 0.44)
          .attr('stroke-dasharray', (d) => (d.link_kind === 'row_formation' ? '2,2' : '4,3'));

        fleetG
          .selectAll<SVGCircleElement, (typeof resolvedLinks)[number]>('circle.collab-link-mid')
          .data(resolvedLinks)
          .join('circle')
          .attr('class', 'collab-link-mid')
          .attr('cx', (d) => ((d.x1 + d.x2) * 0.5).toFixed(1))
          .attr('cy', (d) => ((d.y1 + d.y2) * 0.5).toFixed(1))
          .attr('r', 1.9)
          .attr('fill', (d) =>
            d.link_kind === 'row_formation'
              ? '#0284C7'
              : d.link_kind === 'deconfliction'
              ? '#D97706'
              : '#10B981'
          )
          .attr('fill-opacity', 0.72);
      }

      // 1b. Past Motion Breadcrumb Trails
      if (showCollaborativeRoutes) {
        fleetG
          .selectAll<SVGPathElement, (typeof botData)[number]>('path.fleet-bot-trail')
          .data(botData.filter((d) => d.trailStr.length > 0))
          .join('path')
          .attr('class', 'fleet-bot-trail')
          .attr('d', (d) => d.trailStr)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 1.45)
          .attr('stroke-opacity', 0.28)
          .attr('stroke-linecap', 'round');
      }

      // 1c. Projected Future Path Indicators (swath envelope, directional trajectory + arrowheads, waypoint ticks & destination pins)
      if (showFuturePaths) {
        // Soft projected swath corridor underneath future trajectory
        fleetG
          .selectAll<SVGPathElement, (typeof botData)[number]>('path.fleet-future-corridor')
          .data(botData.filter((d) => d.pathStr.length > 0))
          .join('path')
          .attr('class', 'fleet-future-corridor')
          .attr('d', (d) => d.pathStr)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 6.5)
          .attr('stroke-opacity', 0.11)
          .attr('stroke-linecap', 'round')
          .attr('stroke-linejoin', 'round');

        // Primary projected trajectory curve terminating with directional arrowhead at task destination
        fleetG
          .selectAll<SVGPathElement, (typeof botData)[number]>('path.fleet-future-path')
          .data(botData.filter((d) => d.pathStr.length > 0))
          .join('path')
          .attr('class', 'fleet-future-path')
          .attr('d', (d) => d.pathStr)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', (d) => (d.bot.userSpawned ? 1.85 : 1.45))
          .attr('stroke-opacity', (d) => (d.bot.userSpawned ? 0.88 : 0.72))
          .attr('stroke-dasharray', (d) =>
            d.bot.roamPhase === 'work' ? '3,2.5' : '6,3.5'
          )
          .attr('stroke-linecap', 'round')
          .attr('stroke-linejoin', 'round')
          .attr('marker-end', (d) => `url(#${d.arrowId})`);

        // Logistics Manager Multi-Stop Feed Chain (Bot -> Field Rover Relay -> Aquatic Pond Station)
        const logisticsChains = botData
          .filter(
            (d) =>
              d.bot.role === 'transport' &&
              Array.isArray(d.bot.logisticsRouteStops) &&
              d.bot.logisticsRouteStops.length > 0
          )
          .map((d) => {
            const chainPts = [
              [d.px, d.py],
              ...(d.bot.logisticsRouteStops ?? []).map((st) => [
                xScale(st.x_m),
                yScale(st.z_m),
              ]),
            ];
            return {
              id: d.bot.deviceId,
              dStr: chainPts
                .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
                .join(' '),
              stops: (d.bot.logisticsRouteStops ?? []).map((st) => ({
                sx: xScale(st.x_m),
                sy: yScale(st.z_m),
                kind: st.kind,
              })),
            };
          });

        fleetG
          .selectAll<SVGPathElement, (typeof logisticsChains)[number]>('path.logistics-chain-path')
          .data(logisticsChains)
          .join('path')
          .attr('class', 'logistics-chain-path')
          .attr('d', (d) => d.dStr)
          .attr('fill', 'none')
          .attr('stroke', '#f59e0b')
          .attr('stroke-width', 1.4)
          .attr('stroke-opacity', 0.55)
          .attr('stroke-dasharray', '2.5,3')
          .attr('stroke-linecap', 'round');

        const stopNodes = logisticsChains.flatMap((c) => c.stops);
        fleetG
          .selectAll<SVGCircleElement, (typeof stopNodes)[number]>('circle.logistics-chain-stop')
          .data(stopNodes)
          .join('circle')
          .attr('class', 'logistics-chain-stop')
          .attr('cx', (d) => d.sx.toFixed(1))
          .attr('cy', (d) => d.sy.toFixed(1))
          .attr('r', 2.8)
          .attr('fill', (d) =>
            d.kind === 'field_rover'
              ? '#10b981'
              : d.kind === 'aquatic_station'
              ? '#06b6d4'
              : '#f59e0b'
          )
          .attr('stroke', '#ffffff')
          .attr('stroke-width', 0.9);

        // Forward velocity lookahead vector directly ahead of robot heading
        fleetG
          .selectAll<SVGLineElement, (typeof botData)[number]>('line.future-heading-vec')
          .data(botData)
          .join('line')
          .attr('class', 'future-heading-vec')
          .attr('x1', (d) => d.px.toFixed(1))
          .attr('y1', (d) => d.py.toFixed(1))
          .attr('x2', (d) => d.headingLookaheadX.toFixed(1))
          .attr('y2', (d) => d.headingLookaheadY.toFixed(1))
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 1.35)
          .attr('stroke-opacity', 0.85)
          .attr('stroke-linecap', 'round');

        // Intermediate A* waypoint turn nodes along projected future paths
        const waypointDots = botData.flatMap((d) =>
          d.intermediateWaypoints.map((pt) => ({
            x: pt[0],
            y: pt[1],
            color: d.bot.userSpawned ? '#7C3AED' : d.effColor,
          }))
        );
        fleetG
          .selectAll<SVGCircleElement, (typeof waypointDots)[number]>('circle.future-waypoint-tick')
          .data(waypointDots)
          .join('circle')
          .attr('class', 'future-waypoint-tick')
          .attr('cx', (d) => d.x.toFixed(1))
          .attr('cy', (d) => d.y.toFixed(1))
          .attr('r', 1.8)
          .attr('fill', '#FFFFFF')
          .attr('stroke', (d) => d.color)
          .attr('stroke-width', 1.05)
          .attr('stroke-opacity', 0.85);

        // Task Destination Diamond Pin + Projected ETA Label
        const destNodes = fleetG
          .selectAll<SVGGElement, (typeof botData)[number]>('g.future-dest-marker')
          .data(botData.filter((d) => d.targetPx !== null))
          .join('g')
          .attr('class', 'future-dest-marker')
          .attr(
            'transform',
            (d) => `translate(${d.targetPx!.x.toFixed(1)},${d.targetPx!.y.toFixed(1)})`
          );

        destNodes
          .append('circle')
          .attr('r', 4.3)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 0.95)
          .attr('stroke-opacity', 0.58)
          .attr('stroke-dasharray', '2,1.5');

        destNodes
          .append('path')
          .attr('d', 'M 0 -2.6 L 2.6 0 L 0 2.6 L -2.6 0 Z')
          .attr('fill', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('fill-opacity', 0.88)
          .attr('stroke', '#FFFFFF')
          .attr('stroke-width', 0.65);

        destNodes
          .filter((d) => d.remainingDistM >= 2.2 && d.etaLabel.length > 0)
          .append('text')
          .attr('y', 10.5)
          .attr('text-anchor', 'middle')
          .attr('font-family', 'IBM Plex Mono, monospace')
          .attr('font-size', '7.2px')
          .attr('font-weight', '600')
          .attr('fill', (d) => (d.bot.userSpawned ? '#5B21B6' : '#334155'))
          .style('paint-order', 'stroke')
          .style('stroke', 'rgba(255,255,255,0.92)')
          .style('stroke-width', '2.2px')
          .text((d) => d.etaLabel);

        // Adaptive Zone Tour queued next weed-hotspot stops (2nd & 3rd stops in assigned zone)
        const adaptiveTourSegments: Array<{ pathStr: string; color: string }> = [];
        const adaptiveStopBadges: Array<{ x: number; y: number; rank: number; color: string }> = [];
        for (const d of botData) {
          const q = d.bot.adaptiveQueue;
          if (!q || q.length < 2) continue;
          const color =
            d.bot.assignedZoneId === 'zone_a'
              ? '#059669'
              : d.bot.assignedZoneId === 'zone_b'
              ? '#0284C7'
              : '#D97706';
          const segPts = q.slice(0, 3).map((stop) => [xScale(stop.hotspotX), yScale(stop.hotspotZ)]);
          adaptiveTourSegments.push({
            pathStr: segPts
              .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`)
              .join(' '),
            color,
          });
          for (let qi = 1; qi < Math.min(3, q.length); qi++) {
            adaptiveStopBadges.push({
              x: xScale(q[qi].hotspotX),
              y: yScale(q[qi].hotspotZ),
              rank: qi + 1,
              color,
            });
          }
        }

        if (adaptiveTourSegments.length > 0) {
          fleetG
            .selectAll<SVGPathElement, (typeof adaptiveTourSegments)[number]>('path.adaptive-tour-queue')
            .data(adaptiveTourSegments)
            .join('path')
            .attr('class', 'adaptive-tour-queue')
            .attr('d', (d) => d.pathStr)
            .attr('fill', 'none')
            .attr('stroke', (d) => d.color)
            .attr('stroke-width', 1.05)
            .attr('stroke-opacity', 0.36)
            .attr('stroke-dasharray', '2,3');

          const qNodes = fleetG
            .selectAll<SVGGElement, (typeof adaptiveStopBadges)[number]>('g.adaptive-stop-badge')
            .data(adaptiveStopBadges)
            .join('g')
            .attr('class', 'adaptive-stop-badge')
            .attr('transform', (d) => `translate(${d.x.toFixed(1)},${d.y.toFixed(1)})`);

          qNodes
            .append('circle')
            .attr('r', 4.6)
            .attr('fill', '#FFFFFF')
            .attr('fill-opacity', 0.88)
            .attr('stroke', (d) => d.color)
            .attr('stroke-width', 1);

          qNodes
            .append('text')
            .attr('y', 2.4)
            .attr('text-anchor', 'middle')
            .attr('font-family', 'IBM Plex Mono, monospace')
            .attr('font-size', '6.8px')
            .attr('font-weight', '700')
            .attr('fill', (d) => d.color)
            .text((d) => String(d.rank));
        }
      }

      // Auto-Docking Corridor Vectors for low-battery rovers returning to the Charging Station Node
      const autoDockVectors = botData
        .filter((d) => !d.bot.recharging && d.bot.state === 'CHARGING')
        .map((d) => ({
          id: d.bot.deviceId,
          x1: d.px,
          y1: d.py,
          x2: xScale(CHARGING_STATION_BOUNDS.centerX),
          y2: yScale(CHARGING_STATION_BOUNDS.centerZ),
        }));

      fleetG
        .selectAll<SVGLineElement, (typeof autoDockVectors)[number]>('line.auto-dock-vector')
        .data(autoDockVectors)
        .join('line')
        .attr('class', 'auto-dock-vector')
        .attr('x1', (d) => d.x1.toFixed(1))
        .attr('y1', (d) => d.y1.toFixed(1))
        .attr('x2', (d) => d.x2.toFixed(1))
        .attr('y2', (d) => d.y2.toFixed(1))
        .attr('stroke', '#D97706')
        .attr('stroke-width', 1.65)
        .attr('stroke-dasharray', '4,3')
        .attr('stroke-opacity', 0.88);

      // Keep Charging Station Grid Node occupancy, bay dots & threshold badge live
      const chgLiveActive = chargingBotsStatus.totalActive > 0;
      const chgLiveThresh = autoRechargeConfig?.threshold_pct ?? 15;
      const chgLiveAutoOn = autoRechargeConfig?.enabled ?? true;
      svg
        .select('rect.charging-grid-cell-node')
        .attr(
          'fill',
          chgLiveActive ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.10)'
        )
        .attr('stroke', chgLiveActive ? '#D97706' : chgLiveAutoOn ? '#059669' : '#64748B');
      svg
        .select('rect.charging-station-pad')
        .attr('fill', chgLiveActive ? '#FEF3C7' : '#D1FAE5')
        .attr('stroke', chgLiveActive ? '#D97706' : '#047857');
      svg
        .selectAll<SVGCircleElement, (typeof CHARGING_STATION_BOUNDS.dockSlots)[number]>(
          'circle.charging-bay-dot'
        )
        .attr('r', (d) => {
          const occupied = fleetWeedingBots.some(
            (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
          );
          return occupied ? 2.8 : 1.8;
        })
        .attr('fill', (d) => {
          const occupied = fleetWeedingBots.some(
            (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
          );
          return occupied ? '#F59E0B' : d.covered ? '#059669' : '#0284C7';
        })
        .attr('stroke', (d) => {
          const occupied = fleetWeedingBots.some(
            (b) => Boolean(b.recharging) && Math.hypot(b.xM - d.dockX, b.zM - d.dockZ) <= 0.75
          );
          return occupied ? '#FFFFFF' : 'none';
        });
      svg
        .select('text.charging-node-label')
        .attr('fill', chgLiveActive ? '#B45309' : '#065F46')
        .text(
          `CHG-NODE (${chargingGridCell.col},${chargingGridCell.row}) · ${chargingBotsStatus.docked.length}/12B · <${chgLiveThresh}%`
        );

      const botNodes = fleetG
        .selectAll<SVGGElement, (typeof botData)[number]>('g.fleet-bot-node')
        .data(botData)
        .join('g')
        .attr('class', 'fleet-bot-node')
        .attr('transform', (d) => `translate(${d.px.toFixed(1)},${d.py.toFixed(1)})`);

      botNodes
        .filter((d) => Boolean(d.bot.userSpawned))
        .append('circle')
        .attr('r', 7.4)
        .attr('fill', 'rgba(124, 58, 237, 0.14)')
        .attr('stroke', '#7C3AED')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2,2');

      botNodes
        .filter((d) => Boolean(d.bot.recharging))
        .append('circle')
        .attr('class', 'charging-bot-halo')
        .attr('r', 8.4)
        .attr('fill', 'rgba(245, 158, 11, 0.16)')
        .attr('stroke', '#F59E0B')
        .attr('stroke-width', 1.35)
        .attr('stroke-dasharray', '2.5,1.5');

      botNodes
        .append('circle')
        .attr('r', 4.6)
        .attr('fill', (d) =>
          d.bot.recharging ? '#059669' : d.bot.userSpawned ? '#7C3AED' : d.effColor
        )
        .attr('fill-opacity', 0.94)
        .attr('stroke', (d) => (d.bot.recharging ? '#FDE68A' : '#FFFFFF'))
        .attr('stroke-width', (d) => (d.bot.recharging ? 1.35 : 1.15));

      botNodes
        .filter((d) => !d.bot.recharging)
        .append('path')
        .attr('transform', (d) => `rotate(${d.deg.toFixed(1)})`)
        .attr('d', 'M 6.2 0 L 1.7 -2.2 L 1.7 2.2 Z')
        .attr('fill', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor));

      const chargingBadges = botNodes
        .filter((d) => Boolean(d.bot.recharging))
        .append('g')
        .attr('class', 'charging-icon-badge')
        .attr('transform', 'translate(5.6, -5.2)');

      chargingBadges
        .append('circle')
        .attr('r', 4.1)
        .attr('fill', '#F59E0B')
        .attr('stroke', '#FFFFFF')
        .attr('stroke-width', 0.95);

      chargingBadges
        .append('path')
        .attr('d', 'M 0.9 -2.5 L -1.5 0.3 L 0.2 0.3 L -0.9 2.5 L 1.6 -0.3 L -0.1 -0.3 Z')
        .attr('fill', '#FFFFFF');

      botNodes
        .append('text')
        .attr('y', (d) => (d.bot.recharging ? -10.5 : -8.2))
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '8px')
        .attr('font-weight', '600')
        .attr('fill', (d) =>
          d.bot.recharging ? '#92400E' : d.bot.userSpawned ? '#5B21B6' : '#0F172A'
        )
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.94)')
        .style('stroke-width', '2.6px')
        .text((d) => {
          if (d.bot.recharging) {
            const socTxt =
              typeof d.bot.batteryPct === 'number' ? ` ${Math.round(d.bot.batteryPct)}%` : '';
            return `${d.shortTag} · CHG${socTxt}`;
          }
          return d.bot.targetFieldLabel
            ? `${d.shortTag}→${d.bot.targetFieldLabel} · ${d.bot.efficiencyPct}%`
            : `${d.shortTag} · ${d.bot.efficiencyPct}%`;
        });
    }

    // 2. Simulated Wind & Rain Weather Overlay Layer
    const weatherG = svg.select<SVGGElement>('g.weather-overlay-layer');
    weatherG.selectAll('*').remove();
    weatherAnimStateRef.current = null;

    if (weatherConfig.enabled) {
      const rainNorm = Math.max(0, Math.min(1, weatherConfig.rainIntensityPct / 100));
      const windNorm = Math.max(0, Math.min(1, weatherConfig.windSpeedKmh / 45));
      const tSecNow = performance.now() * 0.001;

      // Rain cloud wash & damp soil sheen across viewport
      if (rainNorm > 0.01) {
        weatherG
          .append('rect')
          .attr('class', 'weather-rain-tint')
          .attr('x', 0)
          .attr('y', 0)
          .attr('width', INNER_W)
          .attr('height', INNER_H)
          .attr('fill', weatherImpact.soilTractionPct < 72 ? '#0F766E' : '#0E7490')
          .attr('fill-opacity', Number((rainNorm * 0.16).toFixed(3)));
      }

      // Wind vector flow arrows oriented along windDirectionDeg (0=N/up, 90=E/right)
      const windScreenRad = ((weatherConfig.windDirectionDeg - 90) * Math.PI) / 180;
      const windSvgDeg = weatherConfig.windDirectionDeg - 90;
      const windVx = Math.cos(windScreenRad);
      const windVy = Math.sin(windScreenRad);

      const windArrowsAnim: Array<{ el: SVGGElement; bx: number; by: number; phase: number }> = [];
      if (weatherConfig.windSpeedKmh >= 3) {
        const windCols = windNorm > 0.55 ? 6 : 4;
        const windRows = windNorm > 0.55 ? 4 : 3;
        const windPoints: Array<{ x: number; y: number; scale: number; phase: number }> = [];
        for (let r = 0; r < windRows; r++) {
          for (let c = 0; c < windCols; c++) {
            const x = ((c + (r % 2 === 0 ? 0.45 : 0.68)) / windCols) * INNER_W;
            const y = ((r + 0.52) / windRows) * INNER_H;
            windPoints.push({ x, y, scale: 0.72 + windNorm * 0.55, phase: (r * windCols + c) * 0.37 });
          }
        }

        const windOpacity = Number((0.26 + windNorm * 0.54).toFixed(2));
        const arrowLen = Math.round(16 + windNorm * 24);
        const windArrows = weatherG
          .selectAll<SVGGElement, (typeof windPoints)[number]>('g.weather-wind-vector')
          .data(windPoints)
          .join('g')
          .attr('class', 'weather-wind-vector')
          .attr('transform', (d) => {
            const driftCycle = ((tSecNow * (18 + windNorm * 38) + d.phase * 24) % 44) - 22;
            const ax = d.x + windVx * driftCycle;
            const ay = d.y + windVy * driftCycle;
            return `translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${windSvgDeg.toFixed(1)})`;
          })
          .attr('opacity', windOpacity);

        windArrows
          .append('line')
          .attr('x1', -arrowLen * 0.55)
          .attr('y1', 0)
          .attr('x2', arrowLen * 0.45)
          .attr('y2', 0)
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 1.2 + windNorm * 0.8)
          .attr('stroke-linecap', 'round');

        windArrows
          .append('path')
          .attr(
            'd',
            `M ${(arrowLen * 0.45).toFixed(1)} 0 L ${(arrowLen * 0.45 - 5.2).toFixed(1)} -3.1 L ${(
              arrowLen * 0.45 -
              3.4
            ).toFixed(1)} 0 L ${(arrowLen * 0.45 - 5.2).toFixed(1)} 3.1 Z`
          )
          .attr('fill', '#0284C7');

        windArrows.each(function (d) {
          windArrowsAnim.push({ el: this, bx: d.x, by: d.y, phase: d.phase });
        });
      }

      // Slanted Raindrop Streaks deflected by wind vector (continuous wrapped animation)
      const slantX = windVx * (4 + windNorm * 14);
      const dropFallY = 10 + rainNorm * 14 + Math.max(0, windVy) * 4;
      const rainDropsAnim: Array<{ el: SVGLineElement; bx: number; by: number; speedScale: number }> = [];

      if (weatherConfig.rainIntensityPct >= 5) {
        const dropCount = Math.round(16 + rainNorm * 88);

        interface RainStreakDatum {
          bx: number;
          by: number;
          speedScale: number;
          x1: number;
          y1: number;
          x2: number;
          y2: number;
          opacity: number;
        }

        const streaks: RainStreakDatum[] = [];
        for (let i = 0; i < dropCount; i++) {
          const h1 = ((i * 97 + 19) % 997) / 997;
          const h2 = ((i * 233 + 53) % 991) / 991;
          const h3 = ((i * 61 + 11) % 89) / 89;
          const bx = h1 * INNER_W;
          const by = h2 * INNER_H;
          const speedScale = 0.82 + h3 * 0.38;
          const rx = (((bx + tSecNow * windVx * (55 + windNorm * 145) * speedScale) % INNER_W) + INNER_W) % INNER_W;
          const ry = (((by + tSecNow * (165 + rainNorm * 235) * speedScale) % INNER_H) + INNER_H) % INNER_H;
          streaks.push({
            bx,
            by,
            speedScale,
            x1: rx,
            y1: ry,
            x2: rx + slantX,
            y2: ry + dropFallY,
            opacity: Number((0.28 + rainNorm * 0.46).toFixed(2)),
          });
        }

        const rainLines = weatherG
          .selectAll<SVGLineElement, RainStreakDatum>('line.weather-rain-streak')
          .data(streaks)
          .join('line')
          .attr('class', 'weather-rain-streak')
          .attr('x1', (d) => d.x1.toFixed(1))
          .attr('y1', (d) => d.y1.toFixed(1))
          .attr('x2', (d) => d.x2.toFixed(1))
          .attr('y2', (d) => d.y2.toFixed(1))
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 0.9 + rainNorm * 0.5)
          .attr('stroke-opacity', (d) => d.opacity)
          .attr('stroke-linecap', 'round');

        rainLines.each(function (d) {
          rainDropsAnim.push({ el: this, bx: d.bx, by: d.by, speedScale: d.speedScale });
        });
      }

      weatherAnimStateRef.current = {
        windVx,
        windVy,
        windNorm,
        rainNorm,
        windSvgDeg,
        slantX,
        dropFallY,
        windArrows: windArrowsAnim,
        rainDrops: rainDropsAnim,
      };

      // Compact HUD badge inside viewport showing Wind / Rain / Soil Traction / Pathfinding Efficiency
      const hudLabel = `Wind ${weatherConfig.windSpeedKmh} km/h ${weatherImpact.compassLabel} · Rain ${weatherConfig.rainIntensityPct}% · Grip ${weatherImpact.soilTractionPct}% · Eff ${weatherImpact.pathfindingEfficiencyPct}%`;
      const hudW = Math.max(248, hudLabel.length * 6.2 + 18);
      const hudG = weatherG
        .append('g')
        .attr('class', 'weather-hud-badge')
        .attr('transform', `translate(${(INNER_W - hudW - 8).toFixed(1)}, 8)`);

      hudG
        .append('rect')
        .attr('width', hudW)
        .attr('height', 21)
        .attr('rx', 4)
        .attr('fill', 'rgba(255, 255, 255, 0.92)')
        .attr(
          'stroke',
          weatherImpact.pathfindingEfficiencyPct < 65 || weatherImpact.soilTractionPct < 68
            ? '#FCA5A5'
            : '#BAE6FD'
        )
        .attr('stroke-width', 1);

      hudG
        .append('text')
        .attr('x', hudW / 2)
        .attr('y', 14)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '10px')
        .attr('font-weight', '600')
        .attr(
          'fill',
          weatherImpact.pathfindingEfficiencyPct < 65 || weatherImpact.soilTractionPct < 68
            ? '#B91C1C'
            : weatherImpact.pathfindingEfficiencyPct < 85 || weatherImpact.soilTractionPct < 84
            ? '#B45309'
            : '#0369A1'
        )
        .text(hudLabel);
    }
  }, [
    extentMode,
    weatherConfig,
    weatherImpact,
    fleetWeedingBots,
    collaborativeLinks,
    coordinationMode,
    coverageHeatmap,
    projectedWeedHeatmap,
    soilHeatmap,
    effectiveHeatmapMode,
    annotatedFields,
    plotTaskWaypointOnMap,
    spawnOnMapClick,
    showCollaborativeRoutes,
    showFuturePaths,
    showCoverageHeatmap,
    showCoordinationLinks,
    dynamicObstacles,
    dynamicObstaclesEnabled,
    missionTasks,
    selectedMissionTaskId,
    formation,
    autoRechargeConfig,
    chargingBotsStatus,
    chargingGridCell,
  ]);

  // Lightweight 2D weather overlay rAF loop for falling rain streaks & drifting wind arrows
  useEffect(() => {
    if (
      !weatherConfig.enabled ||
      (weatherConfig.rainIntensityPct < 5 && weatherConfig.windSpeedKmh < 3)
    ) {
      return;
    }
    let rafId = 0;
    const animateWeather = () => {
      const state = weatherAnimStateRef.current;
      if (state) {
        const tSec = performance.now() * 0.001;
        for (let i = 0; i < state.windArrows.length; i++) {
          const item = state.windArrows[i];
          const driftCycle =
            ((tSec * (18 + state.windNorm * 38) + item.phase * 24) % 44) - 22;
          const ax = item.bx + state.windVx * driftCycle;
          const ay = item.by + state.windVy * driftCycle;
          item.el.setAttribute(
            'transform',
            `translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${state.windSvgDeg.toFixed(1)})`
          );
        }
        for (let i = 0; i < state.rainDrops.length; i++) {
          const drop = state.rainDrops[i];
          const rx =
            (((drop.bx +
              tSec * state.windVx * (55 + state.windNorm * 145) * drop.speedScale) %
              INNER_W) +
              INNER_W) %
            INNER_W;
          const ry =
            (((drop.by +
              tSec * (165 + state.rainNorm * 235) * drop.speedScale) %
              INNER_H) +
              INNER_H) %
            INNER_H;
          drop.el.setAttribute('x1', rx.toFixed(1));
          drop.el.setAttribute('y1', ry.toFixed(1));
          drop.el.setAttribute('x2', (rx + state.slantX).toFixed(1));
          drop.el.setAttribute('y2', (ry + state.dropFallY).toFixed(1));
        }
      }
      rafId = window.requestAnimationFrame(animateWeather);
    };
    rafId = window.requestAnimationFrame(animateWeather);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    weatherConfig.enabled,
    weatherConfig.rainIntensityPct,
    weatherConfig.windSpeedKmh,
    weatherConfig.windDirectionDeg,
  ]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.defaultPrevented) return;
    const plottingTaskWp = Boolean(plotTaskWaypointOnMap && onPlotTaskWaypointAtGrid);
    const spawningBot = Boolean(spawnOnMapClick && onSpawnBotAtGrid);
    if ((!plottingTaskWp && !spawningBot) || !svgRef.current) return;
    const svgEl = svgRef.current;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W - MARGIN.left;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H - MARGIN.top;
    if (svgX < 0 || svgX > INNER_W || svgY < 0 || svgY > INNER_H) return;

    const transform = d3.zoomTransform(svgEl);
    const [unzoomX, unzoomY] = transform.invert([svgX, svgY]);

    const { cx, cz, xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([cx - xHalf, cx + xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([cz - zHalf, cz + zHalf]).range([0, INNER_H]);

    const d3x = xScale.invert(unzoomX);
    const d3z = yScale.invert(unzoomY);

    const worldXM = Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, d3x));
    const worldZM = Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, d3z));
    if (plottingTaskWp && onPlotTaskWaypointAtGrid) {
      onPlotTaskWaypointAtGrid(worldXM, worldZM);
    } else if (spawningBot && onSpawnBotAtGrid) {
      onSpawnBotAtGrid(worldXM, worldZM);
    }
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  const distFromRoverM = selectedField
    ? Math.hypot(
        selectedField.polygon.center.x - roverGridPose.x,
        selectedField.polygon.center.z - roverGridPose.z
      )
    : 0;

  return (
    <section
      aria-label="D3 2D Agricultural Field Grid Map"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      {/* Header + View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              2D Agricultural Field Grid Map (D3)
            </h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>{activeCropFields.length} Active Crop Fields</span>
            <span aria-hidden="true">·</span>
            <span>{annotatedFields.length} Total Plain Parcels</span>
            <span aria-hidden="true">·</span>
            <span>Scroll to zoom, drag to pan, click any field to inspect</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Extent Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F7F8F2] border border-[#174D36]/12 text-xs">
            <button
              type="button"
              onClick={() => setExtentMode('sector')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                extentMode === 'sector'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              Active Grid
            </button>
            <button
              type="button"
              onClick={() => setExtentMode('focus')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                extentMode === 'focus'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <LocateFixed className="w-3 h-3" />
              <span>Focus Rover</span>
            </button>
            <button
              type="button"
              onClick={() => setExtentMode('plain')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                extentMode === 'plain'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Full Plain</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowOnlyActive((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              showOnlyActive
                ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-600 hover:border-emerald-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showOnlyActive ? 'Active 8 Only' : 'All Parcels'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!onChangeLidarConfig) return;
              const nextMode: LidarScanMode =
                !lidarConfig.enabled
                  ? lidarConfig.mode
                  : lidarConfig.mode === '360'
                  ? 'forward'
                  : lidarConfig.mode === 'forward'
                  ? 'sector_240'
                  : '360';
              onChangeLidarConfig({
                ...lidarConfig,
                enabled: true,
                mode: nextMode,
              });
            }}
            disabled={!onChangeLidarConfig}
            title="Cycle LiDAR scan mode overlay on D3 map"
            className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              onChangeLidarConfig ? 'cursor-pointer' : 'cursor-default'
            } ${
              lidarConfig.enabled
                ? 'bg-cyan-50 border-cyan-300 text-cyan-900 hover:bg-cyan-100/70'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500'
            }`}
          >
            <Radar className="w-3.5 h-3.5 text-cyan-700" />
            <span>
              {lidarConfig.enabled
                ? `LiDAR ${lidarMetrics.modeLabel} · ${lidarConfig.densityPct}%`
                : 'LiDAR Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!onChangeWeatherConfig) return;
              onChangeWeatherConfig({
                ...weatherConfig,
                enabled: !weatherConfig.enabled,
              });
            }}
            disabled={!onChangeWeatherConfig}
            title="Toggle simulated wind and rain overlay on D3 map"
            className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              onChangeWeatherConfig ? 'cursor-pointer' : 'cursor-default'
            } ${
              weatherConfig.enabled
                ? weatherImpact.pathfindingEfficiencyPct < 65
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100/70'
                  : 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100/70'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500'
            }`}
          >
            <CloudRain className="w-3.5 h-3.5 text-sky-700" />
            <span>
              {weatherConfig.enabled
                ? `Weather · ${weatherImpact.pathfindingEfficiencyPct}% Eff · ${weatherImpact.soilTractionPct}% Grip`
                : 'Weather Off'}
            </span>
          </button>

          {onToggleFuturePaths && (
            <button
              type="button"
              onClick={onToggleFuturePaths}
              title="Toggle projected future trajectory indicators for weeding robots"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                showFuturePaths
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100/70'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 text-emerald-700" />
              <span>Future Paths</span>
            </button>
          )}

          {/* Heatmap Overlay Segmented Mode Switch + Historical Mission Filter */}
          <div className="inline-flex flex-wrap items-center p-0.5 rounded-md bg-[#F7F8F2] border border-[#174D36]/12 text-xs">
            <button
              type="button"
              onClick={() => handleSelectHeatmapMode('weed_density')}
              title="D3 historical weed density vs. cleared zones heatmap"
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                effectiveHeatmapMode === 'weed_density'
                  ? 'bg-white text-rose-800 border border-rose-200 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Flame className="w-3 h-3 text-rose-600" />
              <span>Weed Density</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectHeatmapMode('coverage')}
              title="Live fleet pass coverage intensity heatmap"
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                effectiveHeatmapMode === 'coverage'
                  ? 'bg-white text-amber-800 border border-amber-200 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              Sweep Passes
            </button>
            <button
              type="button"
              onClick={() => handleSelectHeatmapMode('soil_moisture')}
              title="Real-time volumetric soil moisture & rainfall infiltration heatmap"
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                effectiveHeatmapMode === 'soil_moisture'
                  ? 'bg-white text-cyan-800 border border-cyan-300 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Droplets className="w-3 h-3 text-cyan-600" />
              <span>Soil Moisture</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectHeatmapMode('soil_compaction')}
              title="Real-time subsoil compaction & wheel-pass traffic stress heatmap"
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                effectiveHeatmapMode === 'soil_compaction'
                  ? 'bg-white text-purple-800 border border-purple-300 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Gauge className="w-3 h-3 text-purple-600" />
              <span>Compaction</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectHeatmapMode('off')}
              title="Hide heatmap overlay"
              className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                effectiveHeatmapMode === 'off'
                  ? 'bg-white text-slate-800 border border-slate-200 font-semibold'
                  : 'text-slate-500 hover:text-slate-900 border border-transparent'
              }`}
            >
              Off
            </button>
          </div>

          {effectiveHeatmapMode === 'weed_density' && historicalArchivedCycles.length > 0 && (
            <select
              aria-label="Historical Mission Heatmap Snapshot"
              value={selectedHistoryCycleId}
              onChange={(e) => setSelectedHistoryCycleId(e.target.value)}
              className="px-2 py-1.5 text-xs font-mono bg-[#F7F8F2] border border-[#174D36]/15 rounded-md text-slate-800 cursor-pointer focus:outline-none focus:border-[#174D36]"
            >
              <option value="all">
                History: All ({historicalArchivedCycles.length}) + Live
              </option>
              {historicalArchivedCycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.cycleLabel} · {cycle.timestampLabel} ({cycle.weedsCleared} cleared)
                </option>
              ))}
            </select>
          )}

          {onToggleDynamicObstacles && (
            <button
              type="button"
              onClick={onToggleDynamicObstacles}
              title="Toggle random non-static dynamic obstacles with real-time A* path recalculation"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                dynamicObstaclesEnabled
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100/70'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500 hover:border-rose-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-700" />
              <span>
                {dynamicObstaclesEnabled
                  ? `Dyn Obstacles (${dynamicObstacles.length})`
                  : 'Dyn Obstacles Off'}
              </span>
            </button>
          )}

          {onTogglePlotTaskWaypoint && (
            <button
              type="button"
              onClick={onTogglePlotTaskWaypoint}
              title="Toggle click-to-plot waypoint mode for the selected cluster Mission Task"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                plotTaskWaypointOnMap
                  ? 'bg-[#174D36] border-[#174D36] text-white font-semibold'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-emerald-500'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>{plotTaskWaypointOnMap ? 'Click Map: Add WP' : 'Plot Task WPs'}</span>
            </button>
          )}

          {onToggleFormationControl && (
            <button
              type="button"
              onClick={onToggleFormationControl}
              title="Toggle multi-robot parallel sweep formation control"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                formation?.config.enabled
                  ? 'bg-sky-600 border-sky-700 text-white font-semibold'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-sky-400'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>
                {formation?.config.enabled
                  ? `Parallel Sweep: ON (${formation.cohesionPct}%)`
                  : 'Parallel Formation'}
              </span>
            </button>
          )}

          {onForceLowBatteryAutoDock && (
            <button
              type="button"
              onClick={onForceLowBatteryAutoDock}
              title={`Simulate low-battery drop below ${autoRechargeConfig?.threshold_pct ?? 15}% to trigger automatic grid docking at CHG-NODE`}
              className="px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
            >
              <BatteryCharging className="w-3.5 h-3.5 text-amber-700" />
              <span>Test Auto-Dock (&lt;{autoRechargeConfig?.threshold_pct ?? 15}%)</span>
            </button>
          )}

          {onToggleSpawnOnMapClick && (
            <button
              type="button"
              onClick={onToggleSpawnOnMapClick}
              title="Toggle Click-to-Spawn weeding robot mode on the D3 map"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                spawnOnMapClick && !plotTaskWaypointOnMap
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-emerald-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {spawnOnMapClick && !plotTaskWaypointOnMap ? 'Click Grid to Spawn' : `Fleet (${fleetWeedingBots.length})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset D3 map pan & zoom"
            className="p-1.5 rounded-md border border-[#174D36]/12 bg-[#F7F8F2] hover:bg-emerald-50 text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* D3 Interactive SVG Canvas */}
      <div className="relative rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className={`w-full h-auto block select-none ${
            spawnOnMapClick || plotTaskWaypointOnMap ? 'cursor-crosshair' : ''
          }`}
          role="img"
          aria-label="Interactive D3 2D spatial map showing active agricultural fields and live rover grid coordinates"
        />
        {plotTaskWaypointOnMap && (
          <div className="pointer-events-none absolute top-2 left-2 z-10 bg-[#174D36]/92 text-white px-2.5 py-1 rounded text-[11px] font-medium">
            Click anywhere on the estate grid to append a waypoint to the selected Mission Task
          </div>
        )}
        {!plotTaskWaypointOnMap && spawnOnMapClick && (
          <div className="pointer-events-none absolute top-2 left-2 z-10 bg-emerald-700/92 text-white px-2.5 py-1 rounded text-[11px] font-medium">
            Click anywhere inside the D3 field grid to spawn a collaborative weeding robot
          </div>
        )}

        {/* Hover Inspection Tooltip (Charging Station Node, Heatmap Cell, or Field, smart edge clamping) */}
        {hoveredChargingNode ? (
          <div
            className="pointer-events-none absolute z-20 bg-white border border-emerald-600/35 rounded-md px-3 py-2 shadow-sm text-[11px] max-w-[265px]"
            style={{
              left: `${Math.min(66, Math.max(4, (hoveredChargingNode.px / SVG_W) * 100 + 2))}%`,
              top: `${Math.min(62, Math.max(4, (hoveredChargingNode.py / SVG_H) * 100 - 4))}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-[#174D36]">
                CHG-NODE · Cell ({chargingGridCell.col}, {chargingGridCell.row})
              </span>
              <span
                className={`font-mono font-semibold text-[10px] ${
                  autoRechargeConfig?.enabled !== false ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {autoRechargeConfig?.enabled !== false ? 'AUTO-DOCK ON' : 'AUTO-DOCK OFF'}
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-600 mt-0.5">
              World ({CHARGING_STATION_BOUNDS.centerX.toFixed(1)}, {CHARGING_STATION_BOUNDS.centerZ.toFixed(1)}) m ·{' '}
              {chargingBotsStatus.docked.length}/12 Bays Active
            </div>
            <div className="font-mono tabular-nums text-amber-800 mt-1">
              Dock &lt;{autoRechargeConfig?.threshold_pct ?? 15}% SoC · Resume ≥
              {autoRechargeConfig?.resume_target_pct ?? 85}%
            </div>
            {batteryPhysics && (
              <div className="mt-1 pt-1 border-t border-slate-100 font-mono text-[10px] text-slate-600 space-y-0.5 tabular-nums">
                <div>
                  Profile: <strong className="text-slate-900">{batteryPhysics.config.dischargeMultiplier.toFixed(2)}x</strong> drain (eff {batteryPhysics.effective_drain_multiplier.toFixed(2)}x)
                </div>
                <div>
                  Pack SoH:{' '}
                  <strong className={batteryPhysics.avg_soh_pct < 80 ? 'text-rose-700' : batteryPhysics.avg_soh_pct < 90 ? 'text-amber-700' : 'text-emerald-700'}>
                    {batteryPhysics.avg_soh_pct.toFixed(1)}%
                  </strong>{' '}
                  ({batteryPhysics.effective_pack_wh} Wh · {batteryPhysics.avg_esr_mohm} mΩ)
                </div>
              </div>
            )}
            {chargingBotsStatus.totalActive > 0 ? (
              <div className="mt-1 pt-1 border-t border-slate-100 font-mono text-[10px] text-slate-700 space-y-0.5">
                {chargingBotsStatus.docked.map((b) => (
                  <div key={b.deviceId}>
                    Docked: <strong>{b.deviceId}</strong> ({Math.round(b.batteryPct ?? 0)}%)
                  </div>
                ))}
                {chargingBotsStatus.enRoute.map((b) => (
                  <div key={b.deviceId} className="text-amber-700">
                    En route: <strong>{b.deviceId}</strong> ({Math.round(b.batteryPct ?? 0)}%)
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[10px] text-slate-500">
                12 inductive pads ready for low-battery recall.
              </div>
            )}
          </div>
        ) : hoveredSoilCell ? (
          <div
            className="pointer-events-none absolute z-10 bg-white border border-[#174D36]/18 rounded-md px-2.5 py-2 shadow-sm text-[11px] max-w-[260px]"
            style={{
              left: `${Math.min(68, Math.max(3, (hoveredSoilCell.px / SVG_W) * 100 + (hoveredSoilCell.px > SVG_W * 0.62 ? -30 : 2)))}%`,
              top: `${Math.min(62, Math.max(4, (hoveredSoilCell.py / SVG_H) * 100 + (hoveredSoilCell.py > SVG_H * 0.68 ? -26 : 2)))}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 truncate">
                {hoveredSoilCell.cell.fieldLabel}
              </span>
              <span
                className={`font-semibold shrink-0 ${
                  effectiveHeatmapMode === 'soil_compaction'
                    ? hoveredSoilCell.cell.compactionStatus === 'high_compaction'
                      ? 'text-purple-700'
                      : hoveredSoilCell.cell.compactionStatus === 'moderate'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                    : hoveredSoilCell.cell.moistureStatus === 'saturated'
                    ? 'text-blue-700'
                    : hoveredSoilCell.cell.moistureStatus === 'dry_stress'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {effectiveHeatmapMode === 'soil_compaction'
                  ? hoveredSoilCell.cell.compactionStatus === 'high_compaction'
                    ? 'High Compaction'
                    : hoveredSoilCell.cell.compactionStatus === 'moderate'
                    ? 'Moderate Stress'
                    : 'Aerated Soil'
                  : hoveredSoilCell.cell.moistureStatus === 'saturated'
                  ? 'Saturated Zone'
                  : hoveredSoilCell.cell.moistureStatus === 'dry_stress'
                  ? 'Dry Stress'
                  : 'Optimal Moisture'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5 truncate">
              {hoveredSoilCell.cell.zoneLabel} · Grid ({hoveredSoilCell.cell.xM.toFixed(1)},{' '}
              {hoveredSoilCell.cell.zM.toFixed(1)}) m
            </div>
            <div className="font-mono tabular-nums text-slate-700 mt-1 space-y-0.5">
              <div>
                Moisture:{' '}
                <span className="font-semibold text-cyan-800">
                  {hoveredSoilCell.cell.effectiveMoisturePct.toFixed(1)}%
                </span>{' '}
                · Compaction:{' '}
                <span className="font-semibold text-purple-800">
                  {hoveredSoilCell.cell.compactionPct.toFixed(1)}%
                </span>
              </div>
              <div>
                Pressure:{' '}
                <span className="font-semibold text-slate-900">
                  {hoveredSoilCell.cell.compactionKpa} kPa
                </span>{' '}
                · Traction:{' '}
                <span className="font-semibold text-emerald-700">
                  {hoveredSoilCell.cell.wheelTractionPct}%
                </span>
              </div>
              <div className="text-slate-500">
                Wheel passes: {hoveredSoilCell.cell.trafficPasses} · Drag:{' '}
                {hoveredSoilCell.cell.rollingDragFactor.toFixed(2)}×
              </div>
            </div>
          </div>
        ) : hoveredHeatCell ? (
          <div
            className="pointer-events-none absolute z-10 bg-white border border-[#174D36]/18 rounded-md px-2.5 py-2 shadow-sm text-[11px] max-w-[245px]"
            style={{
              left: `${Math.min(70, Math.max(3, (hoveredHeatCell.px / SVG_W) * 100 + (hoveredHeatCell.px > SVG_W * 0.62 ? -28 : 2)))}%`,
              top: `${Math.min(64, Math.max(4, (hoveredHeatCell.py / SVG_H) * 100 + (hoveredHeatCell.py > SVG_H * 0.68 ? -24 : 2)))}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 truncate">
                {hoveredHeatCell.cell.fieldLabel}
              </span>
              <span
                className={`font-semibold shrink-0 ${
                  hoveredHeatCell.cell.zoneStatus === 'high_weed'
                    ? 'text-rose-700'
                    : hoveredHeatCell.cell.zoneStatus === 'cleared'
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {hoveredHeatCell.cell.zoneStatus === 'high_weed'
                  ? 'High Weed Density'
                  : hoveredHeatCell.cell.zoneStatus === 'cleared'
                  ? 'Cleared Zone'
                  : 'Moderate Weeds'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5 truncate">
              {hoveredHeatCell.cell.zoneLabel} · Grid ({hoveredHeatCell.cell.xM.toFixed(1)},{' '}
              {hoveredHeatCell.cell.zM.toFixed(1)}) m
            </div>
            <div className="font-mono tabular-nums text-slate-700 mt-1 space-y-0.5">
              <div>
                Cleared: <span className="font-semibold text-emerald-700">{hoveredHeatCell.cell.clearancePct.toFixed(1)}%</span> ·{' '}
                {hoveredHeatCell.cell.clearedWeeds} weeds ({hoveredHeatCell.cell.historicalSweeps} sweeps)
              </div>
              <div>
                Residual:{' '}
                <span className="font-semibold text-slate-900">
                  {hoveredHeatCell.cell.residualWeedsPerM2.toFixed(1)}/m²
                </span>{' '}
                <span className="text-slate-500">
                  (Initial {hoveredHeatCell.cell.initialWeedDensity.toFixed(1)}/m²)
                </span>
              </div>
            </div>
          </div>
        ) : (
          hoveredInfo && (
            <div
              className="pointer-events-none absolute z-10 bg-white border border-[#174D36]/15 rounded-md px-2.5 py-2 shadow-sm text-[11px] max-w-[220px]"
              style={{
                left: `${Math.min(72, Math.max(3, (hoveredInfo.px / SVG_W) * 100 + (hoveredInfo.px > SVG_W * 0.62 ? -24 : 2)))}%`,
                top: `${Math.min(68, Math.max(4, (hoveredInfo.py / SVG_H) * 100 + (hoveredInfo.py > SVG_H * 0.68 ? -20 : 2)))}%`,
              }}
            >
              <div className="font-semibold text-slate-900 truncate">
                {hoveredInfo.field.fieldCode} · {hoveredInfo.field.displayName}
              </div>
              <div className="font-mono tabular-nums text-slate-500 mt-0.5">
                Center ({hoveredInfo.field.polygon.center.x.toFixed(1)},{' '}
                {hoveredInfo.field.polygon.center.z.toFixed(1)}) m
              </div>
              <div className="font-mono tabular-nums text-slate-600">
                {hoveredInfo.field.areaM2.toFixed(1)} m² ·{' '}
                {hoveredInfo.field.priorityRank !== null
                  ? `Queue #${hoveredInfo.field.priorityRank}`
                  : hoveredInfo.field.status}
              </div>
            </div>
          )
        )}
      </div>

      {/* Quick-Select Active Crop Fields Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 mr-1">Inspect plot:</span>
        {activeCropFields.map((field) => {
          const isSelected = selectedField?.polygon.id === field.polygon.id;
          return (
            <button
              key={field.polygon.id}
              type="button"
              onClick={() => setSelectedFieldId(field.polygon.id)}
              className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-[#174D36] text-white border-[#174D36] font-semibold'
                  : field.status === 'Active Mission'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-emerald-400'
              }`}
            >
              {field.fieldCode} {field.cropSpec?.shortName}
            </button>
          );
        })}
      </div>

      {/* Compact Legend + Active Field Quick-Select Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#D1FAE5] border border-emerald-700 inline-block" />
            Active Mission
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
            <span className="w-4 border-t-2 border-dashed border-amber-600 inline-block" />
            Priority Queue Route (#1→)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#C8E6CE] border border-emerald-600 inline-block" />
            Active Crop Fields
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-800">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500/35 border border-cyan-600 inline-block" />
            {lidarConfig.enabled
              ? `LiDAR Scan (${lidarMetrics.fovDeg}° · ${Math.round(weatherImpact.lidarRangeFactor * 100)}% reach)`
              : 'LiDAR Scan (Disabled)'}
          </span>
          {fleetWeedingBots.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white inline-block" />
              Collaborative Fleet ({fleetWeedingBots.length} bots · {coordinationMode.replace('_', ' ')} · {collaborativeLinks.length} links)
            </span>
          )}
          {formation?.config.enabled && (
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-800">
              <span className="w-4 border-t-2 border-dashed border-sky-600 inline-block" />
              Parallel Sweep Formation (Pass #{formation.sweepPassIndex} · {formation.cohesionPct}% cohesion)
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-900">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
            CHG-NODE ({chargingGridCell.col},{chargingGridCell.row}) · Auto-Dock &lt;
            {autoRechargeConfig?.threshold_pct ?? 15}% ({chargingBotsStatus.docked.length}/12 bays
            {batteryPhysics ? ` · ${batteryPhysics.avg_soh_pct.toFixed(0)}% SoH · ${batteryPhysics.config.dischargeMultiplier.toFixed(2)}x` : ''})
          </span>
          {fleetWeedingBots.some((b: FleetWeedingBotOverlay) => Boolean(b.recharging)) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              Charging at Station (
              {fleetWeedingBots.filter((b: FleetWeedingBotOverlay) => Boolean(b.recharging)).length})
            </span>
          )}
          {fleetWeedingBots.some((b: FleetWeedingBotOverlay) => Boolean(b.userSpawned)) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-violet-800">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600 border border-white inline-block" />
              User-Spawned Robots
            </span>
          )}
          {showFuturePaths && fleetWeedingBots.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
              <span className="w-4 border-t-2 border-dashed border-emerald-600 inline-block" />
              Projected Future Path &amp; Target ETA
            </span>
          )}
          {missionTasks.some((t) => t.status === 'active' || t.id === selectedMissionTaskId) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#174D36]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#174D36] border border-white inline-block" />
              Cluster Mission Waypoints (#1→)
            </span>
          )}
          {effectiveHeatmapMode === 'weed_density' && projectedWeedHeatmap && (
            <span className="inline-flex flex-wrap items-center gap-2 font-medium text-slate-700">
              <span className="text-slate-900 font-semibold">
                Weed Pressure ({projectedWeedHeatmap.cycleTitle}):
              </span>
              <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                Cleared ({projectedWeedHeatmap.snapshot.cleared_cells})
              </span>
              <span
                className="inline-block w-16 h-2.5 rounded-xs border border-slate-300"
                style={{
                  background:
                    'linear-gradient(90deg, #059669 0%, #34D399 28%, #F59E0B 56%, #EA580C 80%, #DC2626 100%)',
                }}
              />
              <span className="font-mono text-[10px] text-rose-700 font-semibold">
                High Density ({projectedWeedHeatmap.snapshot.high_weed_cells} hotspots)
              </span>
              <span className="font-mono tabular-nums text-[10px] text-slate-500">
                · {projectedWeedHeatmap.snapshot.avg_clearance_pct.toFixed(1)}% cleared ·{' '}
                {projectedWeedHeatmap.snapshot.avg_residual_weeds_m2.toFixed(1)} weeds/m² avg
              </span>
            </span>
          )}
          {effectiveHeatmapMode === 'coverage' && coverageHeatmap && (
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span>Coverage Heat:</span>
              <span className="font-mono text-[10px] text-slate-500">1x</span>
              <span
                className="inline-block w-14 h-2.5 rounded-xs border border-slate-300"
                style={{
                  background:
                    'linear-gradient(90deg, #38BDF8 0%, #14B8A6 30%, #10B981 55%, #F59E0B 80%, #EA580C 100%)',
                }}
              />
              <span className="font-mono text-[10px] text-amber-800 font-semibold">
                Peak ({coverageHeatmap.covered_area_pct.toFixed(1)}% swept)
              </span>
            </span>
          )}
          {effectiveHeatmapMode === 'soil_moisture' && soilHeatmap && (
            <span className="inline-flex flex-wrap items-center gap-2 font-medium text-slate-700">
              <span className="text-slate-900 font-semibold">Soil Moisture:</span>
              <span className="font-mono text-[10px] text-amber-700 font-semibold">
                Dry {soilHeatmap.min_moisture_pct.toFixed(0)}% ({soilHeatmap.dry_stress_cells})
              </span>
              <span
                className="inline-block w-16 h-2.5 rounded-xs border border-slate-300"
                style={{
                  background:
                    'linear-gradient(90deg, #D97706 0%, #FBBF24 22%, #34D399 48%, #06B6D4 74%, #1D4ED8 100%)',
                }}
              />
              <span className="font-mono text-[10px] text-blue-800 font-semibold">
                Saturated {soilHeatmap.max_moisture_pct.toFixed(0)}% ({soilHeatmap.saturated_cells})
              </span>
              <span className="font-mono tabular-nums text-[10px] text-slate-500">
                · {soilHeatmap.avg_moisture_pct.toFixed(1)}% avg
                {soilHeatmap.weather_rain_boost_pct > 0
                  ? ` (+${soilHeatmap.weather_rain_boost_pct.toFixed(1)}% rain)`
                  : ''}
              </span>
            </span>
          )}
          {effectiveHeatmapMode === 'soil_compaction' && soilHeatmap && (
            <span className="inline-flex flex-wrap items-center gap-2 font-medium text-slate-700">
              <span className="text-slate-900 font-semibold">Soil Compaction:</span>
              <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                Aerated ({soilHeatmap.aerated_cells})
              </span>
              <span
                className="inline-block w-16 h-2.5 rounded-xs border border-slate-300"
                style={{
                  background:
                    'linear-gradient(90deg, #10B981 0%, #84CC16 26%, #F59E0B 52%, #EA580C 76%, #9333EA 100%)',
                }}
              />
              <span className="font-mono text-[10px] text-purple-800 font-semibold">
                Hardpan {soilHeatmap.peak_compaction_pct.toFixed(0)}% ({soilHeatmap.high_compaction_cells})
              </span>
              <span className="font-mono tabular-nums text-[10px] text-slate-500">
                · {soilHeatmap.avg_compaction_kpa} kPa avg · {soilHeatmap.avg_soil_traction_pct}% grip
              </span>
            </span>
          )}
          {(dynamicObstaclesEnabled || dynamicObstacles.length > 0) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-rose-800">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/30 border border-dashed border-rose-700 inline-block" />
              Dynamic Obstacles ({dynamicObstacles.length} active · live A* reroute)
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <Crosshair className="w-3.5 h-3.5 text-emerald-700" />
            Rover Pose ({roverGridPose.x.toFixed(2)}, {roverGridPose.z.toFixed(2)}) m
          </span>
        </div>

        <span className="font-mono tabular-nums text-slate-500">
          Row {currentRow}/{totalRows} · {coveragePct.toFixed(1)}% swept · Heading{' '}
          {roverGridPose.yawDeg.toFixed(0)}°
        </span>
      </div>

      {/* Hairline-Divided Selected Field & Grid Telemetry Footer */}
      {selectedField && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#174D36]/12 text-xs">
          <div>
            <div className="text-[11px] text-slate-500">Selected Field</div>
            <div className="font-semibold text-slate-900 mt-0.5 truncate">
              {selectedField.fieldCode} · {selectedField.displayName}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Grid Centroid &amp; Area</div>
            <div className="font-mono tabular-nums text-slate-800 mt-0.5 truncate">
              ({selectedField.polygon.center.x.toFixed(1)}, {selectedField.polygon.center.z.toFixed(1)}) m ·{' '}
              {selectedField.areaM2.toFixed(0)} m²
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Distance from Rover</div>
            <div className="font-mono tabular-nums text-emerald-800 font-semibold mt-0.5">
              {selectedField.status === 'Active Mission'
                ? '0.0 m (Inside Plot)'
                : `${distFromRoverM.toFixed(1)} m`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Queue Status / Class</div>
            <div className="font-mono text-slate-700 mt-0.5 truncate">
              {selectedField.priorityRank !== null
                ? `Pending #${selectedField.priorityRank} · ${selectedField.cropSpec?.shortName ?? ''}`
                : selectedField.cropSpec
                ? `${selectedField.status} · ${selectedField.cropSpec.modelClass}`
                : selectedField.status}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
