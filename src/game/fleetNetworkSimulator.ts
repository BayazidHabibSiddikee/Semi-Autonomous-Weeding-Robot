import { TreatmentToolType } from './types';
import {
  ALL_CULTIVATED_FIELDS,
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_POND_BY_ID,
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ChargingDockSlot,
  CultivatedPlotSpec,
  ESTATE_FIELD_BY_ID,
  ESTATE_FIELDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  FARM_SUB_ZONES,
  FishPondSpec,
  findNearestEstateField,
  getFieldForBotIndex,
} from './worldLayout';
import {
  FleetPathingMode,
  GridCoord,
  OBSTACLE_GRID_COLS,
  OBSTACLE_GRID_ROWS,
  StaticBarrierCell,
  StaticBarrierKind,
  WorldPoint2D,
  cellKey,
  computeAStarPath,
  findNearestWalkableCell,
  getCellWorldBounds,
  getTerrainEnergyMultiplierAtWorld,
  gridCellToWorld,
  isChargingStationCell,
  isControlCenterCell,
  makeBarrierPreset,
  worldToGridCell,
} from './gridPathfinder';
import {
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  WEATHER_OVERLAY_STORAGE_KEY,
  WeatherOverlayConfig,
  computeBotWeatherEfficiency,
  computeWeatherPathfindingImpact,
  normalizeWeatherConfig,
} from './weatherPhysics';
import {
  LogisticsBotPlan,
  LogisticsManager,
  LogisticsManagerSnapshot,
  LogisticsOptimizationStrategy,
} from './logisticsManager';

export type { FleetPathingMode, StaticBarrierCell, StaticBarrierKind, WeatherOverlayConfig };

export type BotCommandMode = 'auto' | 'patrol' | 'hold' | 'manual' | 'return' | 'charge';

export interface BotManualInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

export interface RadioSimConfig {
  latencyMs: number;
  jitterMs: number;
  packetLoss: number; // 0..1
  rangeM: number; // virtual farm range in meters (e.g. 200..2500m across 2x1.5 km farm)
  interferenceDb: number; // 0..20 dB noise floor degradation
  meshEnabled: boolean;
  gatewayFailed: boolean;
}

export type BotRole = 'weeding' | 'surveillance' | 'pest_control' | 'water_feeder' | 'transport';

export type RobotClusterId =
  | 'zone_a'
  | 'zone_b'
  | 'zone_c'
  | 'scouts'
  | 'pest_guards'
  | 'water_feeders'
  | 'feed_transports'
  | 'all_weeding';

export type TaskWaypointAction = 'transit' | 'inspect' | 'weed_sweep';

export type MissionTaskStatus = 'idle' | 'active' | 'paused' | 'completed';

export interface MissionTaskWaypoint {
  id: string;
  xM: number;
  zM: number;
  label: string;
  action: TaskWaypointAction;
  dwellSec?: number;
}

export interface ClusterMissionTask {
  id: string;
  title: string;
  clusterId: RobotClusterId;
  waypoints: MissionTaskWaypoint[];
  loop: boolean;
  status: MissionTaskStatus;
  activeWaypointIdx: number;
  completedLoops: number;
  createdAt: string;
  updatedAt: string;
}

export interface RobotClusterDescriptor {
  id: RobotClusterId;
  label: string;
  shortCode: string;
  description: string;
  colorHex: string;
  botIds: string[];
}

export const ROBOT_CLUSTERS: RobotClusterDescriptor[] = [
  {
    id: 'zone_a',
    label: FARM_SUB_ZONES[0]?.label ?? 'Zone A: Wheat & Grain',
    shortCode: FARM_SUB_ZONES[0]?.shortCode ?? 'ZA',
    description: FARM_SUB_ZONES[0]?.description ?? 'Cereal grains & sweet corn production',
    colorHex: '#059669',
    botIds: [...(FARM_SUB_ZONES[0]?.assignedBotIds ?? ['rover-01', 'rover-07', 'rover-09'])],
  },
  {
    id: 'zone_b',
    label: FARM_SUB_ZONES[1]?.label ?? 'Zone B: Vegetable Crops',
    shortCode: FARM_SUB_ZONES[1]?.shortCode ?? 'ZB',
    description: FARM_SUB_ZONES[1]?.description ?? 'Precision vegetable plots',
    colorHex: '#0284C7',
    botIds: [
      ...(FARM_SUB_ZONES[1]?.assignedBotIds ?? [
        'rover-03',
        'rover-04',
        'rover-05',
        'rover-08',
        'rover-10',
        'rover-12',
      ]),
    ],
  },
  {
    id: 'zone_c',
    label: FARM_SUB_ZONES[2]?.label ?? 'Zone C: Floral Garden',
    shortCode: FARM_SUB_ZONES[2]?.shortCode ?? 'ZC',
    description: FARM_SUB_ZONES[2]?.description ?? 'Specialty floral beds & marigold sanctuary',
    colorHex: '#D97706',
    botIds: [...(FARM_SUB_ZONES[2]?.assignedBotIds ?? ['rover-02', 'rover-06', 'rover-11'])],
  },
  {
    id: 'scouts',
    label: 'Perimeter Scouts',
    shortCode: 'SCT',
    description: 'High-speed surveillance units sweeping estate perimeters & lanes',
    colorHex: '#7C3AED',
    botIds: ['scout-01', 'scout-02', 'scout-03', 'scout-04'],
  },
  {
    id: 'pest_guards',
    label: 'Pest Guardian Bots',
    shortCode: 'PST',
    description: 'Ultrasonic & scoop interceptor rovers protecting crops from field mice',
    colorHex: '#0EA5E9',
    botIds: ['pest-01', 'pest-02'],
  },
  {
    id: 'water_feeders',
    label: 'Aquaculture Water Bots',
    shortCode: 'AQ',
    description: 'Autonomous catamaran USV feeder boats dispersing pellets across outer fish ponds',
    colorHex: '#06B6D4',
    botIds: ['aqua-01', 'aqua-02', 'aqua-03'],
  },
  {
    id: 'feed_transports',
    label: 'Feed Transport Rovers',
    shortCode: 'CG',
    description: 'Heavy-duty autonomous cargo UGVs hauling fish feed from Silo Depot to Pond Piers',
    colorHex: '#F59E0B',
    botIds: ['cargo-01', 'cargo-02', 'cargo-03'],
  },
  {
    id: 'all_weeding',
    label: 'All Weeding Fleet',
    shortCode: 'ALL',
    description: 'Coordinated estate-wide patrol across all weeding rovers',
    colorHex: '#174D36',
    botIds: Array.from({ length: 12 }, (_, i) => `rover-${String(i + 1).padStart(2, '0')}`),
  },
];

export function getRobotClusterDescriptor(clusterId: RobotClusterId): RobotClusterDescriptor {
  return ROBOT_CLUSTERS.find((c) => c.id === clusterId) ?? ROBOT_CLUSTERS[0];
}

export type CollaborativePathMode = 'sector_split' | 'row_sync' | 'adaptive_swarm';

export type SpawnLocationPreset = 'hub' | 'active_plot' | 'distributed';

export interface CollaborativeLinkRecord {
  from_id: string;
  to_id: string;
  link_kind: 'sector_handoff' | 'row_formation' | 'deconfliction';
  distance_m: number;
}

export type ParallelSweepPattern =
  | 'parallel_abreast'
  | 'staggered_echelon'
  | 'dual_counter_sweep';

export interface SwarmFormationConfig {
  enabled: boolean;
  pattern: ParallelSweepPattern;
  laneSpacingM: number;
  staggerLagM: number;
  syncSpeedMps: number;
  reverseOnRowEnd: boolean;
}

export interface SwarmFormationSlotTelemetry {
  deviceId: string;
  squadronIndex: number;
  laneIndex: number;
  fieldId: string;
  fieldLabel: string;
  slotX: number;
  slotZ: number;
  crossTrackErrorM: number;
}

export interface SwarmFormationSnapshot {
  config: SwarmFormationConfig;
  activeUnits: number;
  activeSquadrons: number;
  sweepPassIndex: number;
  sweepDirection: 'eastbound' | 'westbound';
  cohesionPct: number;
  totalSwathWidthM: number;
  slots: SwarmFormationSlotTelemetry[];
}

export const COVERAGE_HEATMAP_COLS = 36;
export const COVERAGE_HEATMAP_ROWS = 22;

export interface CoverageHeatmapCellRecord {
  col: number;
  row: number;
  intensity: number;
  passes: number;
}

export interface CoverageHeatmapSnapshot {
  cols: number;
  rows: number;
  cells: CoverageHeatmapCellRecord[];
  covered_cell_count: number;
  total_walkable_cells: number;
  covered_area_pct: number;
}

export type HeatmapOverlayMode =
  | 'weed_density'
  | 'coverage'
  | 'soil_moisture'
  | 'soil_compaction'
  | 'off';

export type WeedDensityZoneStatus = 'high_weed' | 'moderate_weed' | 'cleared';

export type SoilMoistureStatus = 'dry_stress' | 'optimal' | 'saturated';
export type SoilCompactionStatus = 'aerated' | 'moderate' | 'high_compaction';

export interface SoilHeatmapCellRecord {
  col: number;
  row: number;
  xM: number;
  zM: number;
  fieldId: string;
  fieldLabel: string;
  cropName: string;
  zoneLabel: string;
  baseMoisturePct: number;
  effectiveMoisturePct: number;
  compactionPct: number;
  compactionKpa: number;
  trafficPasses: number;
  wheelTractionPct: number;
  rollingDragFactor: number;
  moistureStatus: SoilMoistureStatus;
  compactionStatus: SoilCompactionStatus;
}

export interface SoilSectorDiagnosticSummary {
  fieldId: EstateFieldId;
  shortLabel: string;
  cropName: string;
  zoneLabel: string;
  avgMoisturePct: number;
  avgCompactionPct: number;
  peakCompactionPct: number;
  avgCompactionKpa: number;
  avgTractionPct: number;
  rollingDragFactor: number;
  totalPasses: number;
  highCompactionCells: number;
  dryStressCells: number;
  saturatedCells: number;
  sensorOnlineCount: number;
  sensorTotalCount: number;
  avgSoilTempC: number;
  status: 'optimal' | 'monitor' | 'critical';
}

export interface SoilConditionHeatmapSnapshot {
  cols: number;
  rows: number;
  cells: SoilHeatmapCellRecord[];
  total_crop_cells: number;
  avg_moisture_pct: number;
  min_moisture_pct: number;
  max_moisture_pct: number;
  dry_stress_cells: number;
  optimal_moisture_cells: number;
  saturated_cells: number;
  avg_compaction_pct: number;
  peak_compaction_pct: number;
  avg_compaction_kpa: number;
  peak_compaction_kpa: number;
  aerated_cells: number;
  moderate_compaction_cells: number;
  high_compaction_cells: number;
  avg_soil_traction_pct: number;
  avg_soil_temp_c: number;
  weather_rain_boost_pct: number;
  sector_summaries: SoilSectorDiagnosticSummary[];
}

export interface WeedDensityHeatmapCellRecord {
  col: number;
  row: number;
  xM: number;
  zM: number;
  fieldId: string;
  fieldLabel: string;
  cropName: string;
  zoneLabel: string;
  initialWeedDensity: number; // baseline weeds per m² before historical missions
  residualWeedDensity: number; // normalized 0..1 (0 = cleared, 1 = peak weed density)
  residualWeedsPerM2: number; // remaining weeds per m²
  clearedWeeds: number; // historical + live weeds eradicated in cell
  clearancePct: number; // 0..100
  historicalSweeps: number; // historical mission cycles covering cell
  zoneStatus: WeedDensityZoneStatus;
}

export interface WeedDensityHeatmapSnapshot {
  cols: number;
  rows: number;
  cells: WeedDensityHeatmapCellRecord[];
  total_crop_cells: number;
  cleared_cells: number;
  moderate_cells: number;
  high_weed_cells: number;
  avg_clearance_pct: number;
  avg_residual_weeds_m2: number;
  total_historical_weeds_cleared: number;
  historical_cycles_count: number;
}

export interface AdaptiveZoneStop {
  fieldId: string;
  shortLabel: string;
  zoneId: string;
  hotspotX: number;
  hotspotZ: number;
  avgResidualDensity: number;
  peakResidualDensity: number;
  highWeedCells: number;
  priorityScore: number;
}

export interface AdaptivePathingPlanSummary {
  enabled: boolean;
  activeRobots: number;
  prioritizedZoneStops: number;
  highWeedTargetsCount: number;
  avgClusterDensityPct: number;
  estimatedDistanceSavedPct: number;
  zones: Array<{
    zoneId: string;
    label: string;
    shortCode: string;
    botCount: number;
    avgResidualDensity: number;
    highWeedPlots: number;
  }>;
}

export interface BotEnergyEfficiencyRecord {
  device_id: string;
  distance_m: number;
  energy_wh: number;
  power_w: number;
  efficiency_m2_per_wh: number;
  path_efficiency_pct: number;
  tool: TreatmentToolType;
}

export interface FleetEfficiencyMetricSnapshot {
  covered_area_m2: number;
  covered_area_pct: number;
  total_path_distance_m: number;
  total_energy_wh: number;
  coverage_energy_ratio: number;
  coverage_pct_per_kwh: number;
  distance_per_wh_m: number;
  wh_per_100m2: number;
  fleet_power_w: number;
  active_weeding_bots: number;
  coordination_mode: CollaborativePathMode;
  pathing_mode: FleetPathingMode;
  per_bot: BotEnergyEfficiencyRecord[];
}

export interface ScenarioRobotPoseRecord {
  deviceId: string;
  role: BotRole;
  xM: number;
  zM: number;
  headingRad: number;
  tool: TreatmentToolType;
  commandMode: BotCommandMode;
  userSpawned?: boolean;
}

export interface FleetScenarioState {
  barriers: StaticBarrierCell[];
  robots: ScenarioRobotPoseRecord[];
  coordinationMode: CollaborativePathMode;
  pathingMode?: FleetPathingMode;
  weather: WeatherOverlayConfig;
  dynamicObstaclesEnabled?: boolean;
}

export type DynamicObstacleKind = 'vehicle' | 'wildlife' | 'equipment';

export interface DynamicObstacleCell {
  id: string;
  col: number;
  row: number;
  xM: number;
  zM: number;
  kind: DynamicObstacleKind;
  spawnedAtSimS: number;
  expiresAtSimS: number;
}

export type LidarProfile = 'off' | 'standard_180' | 'hd_360' | 'long_range';

export interface LidarConfig {
  enabled: boolean;
  profile: LidarProfile;
  rangeM: number;
  scanHz: number;
  fovDeg: 180 | 270 | 360;
}

export interface MissionHistoryRecord {
  id: string;
  cycleLabel: string;
  timestampLabel: string;
  successRatePct: number;
  areaCoveragePct: number;
  weedsCleared: number;
  anomaliesFlagged: number;
  lidarActivePct: number;
  isLive?: boolean;
}

export interface FleetBatteryDischargeSample {
  id: string;
  timeLabel: string;
  simSeconds: number;
  avgDischargeRatePctPerHr: number;
  weedingDischargeRatePctPerHr: number;
  surveillanceDischargeRatePctPerHr: number;
  avgBatteryPct: number;
  avgPowerW: number;
  totalFleetPowerW: number;
  weedingPowerW: number;
  supportPowerW: number;
  cumulativeEnergyWh: number;
  dischargingUnits: number;
  rechargingUnits: number;
  isLive?: boolean;
}

export interface PerRobotDischargeHistoryPoint {
  id: string;
  timeLabel: string;
  simSeconds: number;
  minutesAgo: number;
  ratesByBotId: Record<string, number>;
  socByBotId: Record<string, number>;
  isLive?: boolean;
}

export interface FleetBatteryDischargeSummary {
  avg_discharge_rate_pct_hr: number;
  weeding_discharge_rate_pct_hr: number;
  surveillance_discharge_rate_pct_hr: number;
  avg_battery_pct: number;
  avg_power_w: number;
  estimated_endurance_min: number;
  recharging_units: number;
  discharging_units: number;
  pack_capacity_wh: number;
}

export interface SimRobotNode {
  deviceId: string;
  role: BotRole;
  fieldId: EstateFieldId;
  isSupervisory: boolean;
  xM: number; // World 3D scene meters around (0, 0) Control Center
  zM: number;
  headingRad: number;
  speedMps: number;
  nextTurnAt: number;
  commandMode: BotCommandMode;
  roamPhase: 'work' | 'transit';
  targetFieldIdx: number;
  targetX: number;
  targetZ: number;
  phaseUntilS: number;
  tool: TreatmentToolType;
  firing: boolean;
  lidarEnabled: boolean;
  weedsCleared: number;
  anomaliesDetected: number;
  recharging: boolean;
  batteryPct: number;
  sequence: number;
  state:
    | 'AUTO'
    | 'WEEDING'
    | 'PATROL'
    | 'SUPERVISORY'
    | 'SURVEILLANCE'
    | 'HOLD'
    | 'MANUAL'
    | 'RETURNING'
    | 'CHARGING'
    | 'LOCAL_FALLBACK';
  activityText: string;
  estopOk: boolean;
  watchdogOk: boolean;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  nextHopId: string | null;
  hopCount: number;
  rssiDbm: number;
  snrDb: number;
  lastRxTime: number;
  ageS: number;
  pathWaypoints: WorldPoint2D[];
  rerouteCount: number;
  userSpawned?: boolean;
  coordinationPartnerId: string | null;
  distanceTraveledM: number;
  energyConsumedWh: number;
  instantPowerW: number;
  batteryVoltageV: number;
  motorCurrentA: number;
  activeMissionTaskId: string | null;
  sensorTxPackets: number;
  sensorRxPackets: number;
  sensorDroppedPackets: number;
  sensorPacketHistory: boolean[];
  taskDwellUntilS: number;
  assignedZoneId: 'zone_a' | 'zone_b' | 'zone_c' | 'estate';
  adaptiveQueue: AdaptiveZoneStop[];
  assignedPondId?: FishPondSpec['id'] | null;
  cargoFeedKg?: number;
  maxCargoFeedKg?: number;
  transportPhase?: 'load_silo' | 'rover_rendezvous' | 'deliver_pond' | 'unload' | 'return';
  targetPondId?: FishPondSpec['id'] | null;
  secondaryPondId?: FishPondSpec['id'] | null;
  roverTargetId?: string | null;
  logisticsRouteDistM?: number;
  logisticsSavedPct?: number;
  feedCyclesCompleted?: number;
  assignedDockBayId?: number | null;
  distanceAtLastServiceM?: number;
  weedsAtLastService?: number;
  maintenanceRemainingS?: number;
  activeMaintenanceKind?: MaintenanceTaskKind | null;
  maintenanceCyclesCompleted?: number;
  autoRechargeTriggered?: boolean;
  motorTempC?: number;
  driverTempC?: number;
  motorLoadPct?: number;
  laserFiringVoltageV?: number;
  wheelSlipPct?: number;
  thermalStressInjected?: boolean;
  thermalDerated?: boolean;
  batterySohPct?: number;
  batteryCycles?: number;
  internalResistanceMohm?: number;
}

export type DischargeRateProfileId =
  | 'eco_cruise'
  | 'standard_patrol'
  | 'heavy_tillage'
  | 'custom';

export type BatteryDegradationModelId =
  | 'fresh_pack'
  | 'nominal_field'
  | 'aged_fleet'
  | 'accelerated_stress'
  | 'custom';

export interface BatteryPhysicsConfig {
  dischargeProfile: DischargeRateProfileId;
  dischargeMultiplier: number;
  idleHotelMultiplier: number;
  toolLoadMultiplier: number;
  degradationModel: BatteryDegradationModelId;
  baselineSohPct: number;
  cycleFadePer100Pct: number;
  internalResistanceMohm: number;
  thermalAgingFactor: number;
  maxChargeRateScale: number;
}

export const DISCHARGE_PROFILE_PRESETS: Record<
  Exclude<DischargeRateProfileId, 'custom'>,
  {
    label: string;
    description: string;
    dischargeMultiplier: number;
    idleHotelMultiplier: number;
    toolLoadMultiplier: number;
  }
> = {
  eco_cruise: {
    label: 'Eco Cruise (0.72x)',
    description: 'Smooth speed governor & eco actuator pulse scaling for extended autonomy.',
    dischargeMultiplier: 0.72,
    idleHotelMultiplier: 0.85,
    toolLoadMultiplier: 0.8,
  },
  standard_patrol: {
    label: 'Standard Field (1.0x)',
    description: 'Baseline rated traction, avionics hotel load, and optical targeting budget.',
    dischargeMultiplier: 1.0,
    idleHotelMultiplier: 1.0,
    toolLoadMultiplier: 1.0,
  },
  heavy_tillage: {
    label: 'Heavy Load (1.45x)',
    description: 'High-torque wet soil traction and continuous laser/grinder duty cycle.',
    dischargeMultiplier: 1.45,
    idleHotelMultiplier: 1.1,
    toolLoadMultiplier: 1.55,
  },
};

export const DEGRADATION_MODEL_PRESETS: Record<
  Exclude<BatteryDegradationModelId, 'custom'>,
  {
    label: string;
    description: string;
    baselineSohPct: number;
    cycleFadePer100Pct: number;
    internalResistanceMohm: number;
    thermalAgingFactor: number;
    maxChargeRateScale: number;
  }
> = {
  fresh_pack: {
    label: 'Fresh LiFePO4 (99.5% SoH)',
    description: 'Low internal impedance, minimal capacity fade, full fast-charge acceptance.',
    baselineSohPct: 99.5,
    cycleFadePer100Pct: 0.02,
    internalResistanceMohm: 48,
    thermalAgingFactor: 0.8,
    maxChargeRateScale: 1.05,
  },
  nominal_field: {
    label: 'Nominal Field (94% SoH)',
    description: 'Seasoned fleet packs (~280 cycles) with moderate ESR rise and steady aging.',
    baselineSohPct: 94.0,
    cycleFadePer100Pct: 0.06,
    internalResistanceMohm: 76,
    thermalAgingFactor: 1.0,
    maxChargeRateScale: 1.0,
  },
  aged_fleet: {
    label: 'Aged Fleet (81.5% SoH)',
    description: 'High-cycle packs (~850 cycles) exhibiting reduced Wh ceiling and voltage sag.',
    baselineSohPct: 81.5,
    cycleFadePer100Pct: 0.14,
    internalResistanceMohm: 132,
    thermalAgingFactor: 1.6,
    maxChargeRateScale: 0.85,
  },
  accelerated_stress: {
    label: 'Stress Aging (74% SoH)',
    description: 'End-of-warranty test profile with elevated ESR, rapid thermal wear, and charge taper.',
    baselineSohPct: 74.0,
    cycleFadePer100Pct: 0.28,
    internalResistanceMohm: 178,
    thermalAgingFactor: 2.4,
    maxChargeRateScale: 0.72,
  },
};

export type ThermalLoadStatus = 'nominal' | 'warning' | 'critical';

export interface ThermalLoadThresholdConfig {
  tempWarningC: number;
  tempCriticalC: number;
  loadWarningPct: number;
  loadCriticalPct: number;
  autoThermalDerate: boolean;
  coolingBoost: boolean;
}

export interface ThermalLoadHistorySample {
  id: string;
  timeLabel: string;
  simSeconds: number;
  avgMotorTempC: number;
  peakMotorTempC: number;
  avgDriverTempC: number;
  avgMotorLoadPct: number;
  peakMotorLoadPct: number;
  thermalAlertCount: number;
  loadAlertCount: number;
  isLive: boolean;
}

export interface PerformanceTelemetrySample {
  id: string;
  timeLabel: string;
  simSeconds: number;
  avgMotorTempC: number;
  peakMotorTempC: number;
  avgLaserFiringVoltageV: number;
  peakLaserFiringVoltageV: number;
  activeLaserFiringCount: number;
  avgWheelSlipPct: number;
  peakWheelSlipPct: number;
  highSlipCount: number;
  soilTractionPct: number;
  botMetrics: Record<
    string,
    {
      motorTempC: number;
      laserFiringVoltageV: number;
      wheelSlipPct: number;
    }
  >;
  isLive: boolean;
}

export interface AutoRechargeConfig {
  enabled: boolean;
  thresholdPct: number;
  lowBatteryWarningPct: number;
  resumeTargetPct: number;
  overrideShiftCap: boolean;
}

export interface AutoRechargeEventRecord {
  id: string;
  deviceId: string;
  role: BotRole;
  batteryAtTriggerPct: number;
  bayId: number | null;
  timestampLabel: string;
  status: 'en_route' | 'docked_charging' | 'completed';
}

export interface PondTelemetrySnapshot {
  id: FishPondSpec['id'];
  label: string;
  shortLabel: string;
  fishSpecies: string;
  fishCount: number;
  hopperFeedKg: number;
  hopperCapacityKg: number;
  hopperPct: number;
  pelletsDispensedKg: number;
  fishFedCount: number;
  waterTempC: number;
  dissolvedOxygenMgL: number;
  assignedWaterBotId: string;
  landDockX: number;
  landDockZ: number;
  waterDockX: number;
  waterDockZ: number;
  hopperX: number;
  hopperZ: number;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
}

export interface EnvSensorNode {
  sensorId: string;
  fieldId: EstateFieldId;
  xM: number;
  zM: number;
  moisturePct: number;
  compactionPct: number;
  soilTractionPct: number;
  soilTempC: number;
  humidityPct: number;
  online: boolean;
  relayedVia: string | null;
  rssiDbm: number;
}

export interface SecurityAuditEvent {
  id: number;
  time: string;
  kind:
    | 'OK'
    | 'REPLAY_REJECTED'
    | 'AUTH_FAILED'
    | 'CMD_BLOCKED'
    | 'MESH_REROUTE'
    | 'TELEOP'
    | 'LASER_EXCISION';
  message: string;
}

export type ScheduleRecurrence = 'daily' | 'weekdays' | 'once';

export type ScheduleStatus = 'armed' | 'paused' | 'triggered' | 'blocked_estop';

export interface WeedingCycleSchedule {
  id: string;
  label: string;
  startTime: string; // 24h HH:MM
  startDate: string; // YYYY-MM-DD (used for 'once')
  recurrence: ScheduleRecurrence;
  targetSector: 'all' | EstateFieldId;
  mode: 'auto' | 'patrol';
  tool: TreatmentToolType;
  enabled: boolean;
  status: ScheduleStatus;
  lastTriggeredDate: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleInput {
  label?: string;
  startTime: string;
  startDate?: string;
  recurrence: ScheduleRecurrence;
  targetSector: 'all' | EstateFieldId;
  mode: 'auto' | 'patrol';
  tool: TreatmentToolType;
  enabled?: boolean;
}

export type ShiftRotationStrategy = 'staggered_continuous' | 'zone_balanced' | 'offpeak_batch';

export type MaintenanceTaskKind =
  | 'charge_rotation'
  | 'tool_calibration'
  | 'lidar_optics'
  | 'drivetrain_check';

export interface ShiftRotationPolicy {
  enabled: boolean;
  strategy: ShiftRotationStrategy;
  rotationSocTriggerPct: number;
  targetReleaseSocPct: number;
  maxConcurrentChargingBays: number;
  shiftDurationMin: number;
  maintenanceWearTriggerPct: number;
  autoMaintenanceEnabled: boolean;
  offPeakStartHHMM: string;
  offPeakEndHHMM: string;
}

export interface MaintenanceChargeWindow {
  id: string;
  label: string;
  kind: MaintenanceTaskKind;
  startTime: string; // HH:MM
  startDate: string; // YYYY-MM-DD
  durationMin: number;
  recurrence: ScheduleRecurrence;
  targetScope: 'all' | BotRole | string;
  enabled: boolean;
  status: ScheduleStatus;
  lastTriggeredDate: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMaintenanceWindowInput {
  label?: string;
  kind: MaintenanceTaskKind;
  startTime: string;
  startDate?: string;
  durationMin?: number;
  recurrence: ScheduleRecurrence;
  targetScope: 'all' | BotRole | string;
  enabled?: boolean;
}

export interface RobotShiftSlotPlan {
  deviceId: string;
  role: BotRole;
  zoneId: string;
  batteryPct: number;
  dischargeRatePctHr: number;
  wearPct: number;
  shiftStatus: 'on_shift' | 'charging' | 'maintenance' | 'queued_charge' | 'service_due' | 'hold';
  assignedBayId: number | null;
  activeMaintenanceKind: MaintenanceTaskKind | null;
  maintenanceRemainingS: number;
  maintenanceCyclesCompleted: number;
  nextRotationAtLabel: string;
  nextRotationInMin: number;
  chargeDurationMin: number;
  shiftWindowLabel: string;
  priorityScore: number;
}

export interface ShiftTimelineBlock {
  deviceId: string;
  role: BotRole;
  startMinOffset: number;
  durationMin: number;
  kind: 'charging' | 'maintenance';
  bayId: number;
}

export interface ShiftBayStatus {
  bayId: number;
  covered: boolean;
  occupiedBy: string | null;
  status: 'charging' | 'maintenance' | 'reserved' | 'free';
  socPct: number | null;
}

export interface ShiftRotationSummary {
  policy: ShiftRotationPolicy;
  windows: MaintenanceChargeWindow[];
  robotPlans: RobotShiftSlotPlan[];
  timelineBlocks: ShiftTimelineBlock[];
  bayOccupancy: ShiftBayStatus[];
  projectedUptimePct: number;
  activeChargingOrServiceCount: number;
  queuedCount: number;
  serviceDueCount: number;
  avgTurnaroundMin: number;
  optimizationScorePct: number;
  lastOptimizedAt: string;
  revision: number;
}

export interface NeighborFarmerTelemetry {
  id: string;
  name: string;
  farmId: string;
  farmName: string;
  state: string;
  xM: number;
  zM: number;
  insideOurEstate: boolean;
  targetFieldId: string | null;
  carryingStolenCount: number;
  totalSnatched: number;
  totalDamaged: number;
  totalDeterred: number;
}

export interface NeighborIncidentEntry {
  id: string;
  kind: 'spotted' | 'snatch' | 'damage' | 'deterred';
  farmerName: string;
  farmName: string;
  fieldId: string;
  xM: number;
  zM: number;
  botId?: string;
  timestamp: string;
}

export interface NeighborThreatSnapshot {
  total_snatched_crops: number;
  total_damaged_crops: number;
  total_deterred: number;
  active_trespassers: number;
  raids_enabled: boolean;
  farmers: NeighborFarmerTelemetry[];
  recent_incidents: NeighborIncidentEntry[];
}

export interface FleetDigitalTwinSnapshot {
  ok: boolean;
  security: string;
  configured_devices: string[];
  total_devices: number;
  weeding_devices: number;
  surveillance_devices: number;
  pest_control_devices: number;
  water_feeder_devices: number;
  transport_devices: number;
  charging_devices: number;
  pests_cleared: number;
  neighbor_security: NeighborThreatSnapshot;
  aquaculture_silo_kg: number;
  feed_delivered_kg: number;
  fish_fed_total: number;
  ponds: PondTelemetrySnapshot[];
  online_devices: number;
  direct_devices: number;
  mesh_devices: number;
  offline_devices: number;
  autonomous_mode: boolean;
  lidar: LidarConfig & {
    active_scanners: number;
  };
  rejected_packets: number;
  replay_rejections: number;
  auth_failures: number;
  blocked_commands: number;
  gateway_failed: boolean;
  mesh_enabled: boolean;
  farm_dimensions: string;
  radio: {
    configured: boolean;
    connected: boolean;
    transport: string;
    latency_ms: number;
    jitter_ms: number;
    packet_loss: number;
    range_m: number;
    interference_db: number;
    rx_frames: number;
    tx_frames: number;
    dropped_frames: number;
    mesh_forwarded_frames: number;
  };
  teleop: {
    target_device: string;
    last_rtt_ms: number;
    target_limit_ms: number;
    within_target: boolean;
    last_command: string;
    command_count: number;
  };
  sensors: {
    total: number;
    online: number;
    avg_moisture_pct: number;
    avg_compaction_pct: number;
    avg_soil_traction_pct: number;
    avg_soil_temp_c: number;
    avg_humidity_pct: number;
    items: EnvSensorNode[];
  };
  nodes: Array<{
    device_id: string;
    role: BotRole;
    field_id: EstateFieldId;
    sequence: number;
    online: boolean;
    age_s: number;
    link_mode: 'direct' | 'mesh' | 'offline';
    next_hop: string | null;
    hop_count: number;
    is_supervisory: boolean;
    command_mode: BotCommandMode;
    active_task_id: string | null;
    tool: TreatmentToolType;
    firing: boolean;
    lidar_enabled: boolean;
    weeds_cleared: number;
    anomalies_detected: number;
    activity: string;
    payload: {
      state: string;
      recharging: boolean;
      auto_recharge_triggered: boolean;
      mission_active: boolean;
      estop_ok: boolean;
      watchdog_ok: boolean;
      battery_pct: number;
      battery_soh_pct: number;
      effective_capacity_wh: number;
      battery_cycles: number;
      internal_resistance_mohm: number;
      battery_voltage_v: number;
      motor_current_a: number;
      power_w: number;
      motor_temp_c: number;
      driver_temp_c: number;
      motor_load_pct: number;
      laser_firing_voltage_v: number;
      wheel_slip_pct: number;
      thermal_status: ThermalLoadStatus;
      load_status: ThermalLoadStatus;
      thermal_derated: boolean;
      rssi_dbm: number;
      snr_db: number;
      sensor_tx_packets: number;
      sensor_rx_packets: number;
      sensor_dropped_packets: number;
      sensor_packet_loss_pct: number;
      sensor_connectivity_pct: number;
      sensor_health_status: 'Healthy' | 'Warning';
      pose_measured: {
        x_cm: number;
        y_cm: number;
        heading_deg: number;
      };
      world_pose: {
        x_m: number;
        z_m: number;
        heading_rad: number;
      };
      farm_coords_m: {
        x: number;
        y: number;
      };
      path_waypoints: Array<{ x_m: number; z_m: number }>;
      reroute_count: number;
      efficiency_pct: number;
      target_coords: { x_m: number; z_m: number };
      target_field_label: string;
      coordination_partner_id: string | null;
      user_spawned: boolean;
      speed_mps: number;
      roam_phase: 'work' | 'transit';
      assigned_zone_id: 'zone_a' | 'zone_b' | 'zone_c' | 'estate';
      adaptive_priority_score: number;
      adaptive_queue: AdaptiveZoneStop[];
      cargo_feed_kg: number;
      max_cargo_feed_kg: number;
      assigned_pond_id: FishPondSpec['id'] | null;
      target_pond_id: FishPondSpec['id'] | null;
      rover_target_id: string | null;
      transport_phase: 'load_silo' | 'rover_rendezvous' | 'deliver_pond' | 'unload' | 'return' | null;
      logistics_route_stops: Array<{
        label: string;
        kind: 'silo_depot' | 'field_rover' | 'aquatic_station';
        x_m: number;
        z_m: number;
      }>;
      feed_cycles_completed: number;
    };
  }>;
  audit_log: SecurityAuditEvent[];
  schedules: WeedingCycleSchedule[];
  mission_tasks: ClusterMissionTask[];
  scheduler_meta: {
    backend_name: string;
    revision: number;
    last_persisted_at: string;
    armed_count: number;
  };
  mission_history: MissionHistoryRecord[];
  live_metrics: {
    mission_success_pct: number;
    area_coverage_pct: number;
    avg_success_pct: number;
    avg_coverage_pct: number;
    total_anomalies: number;
    total_weeds_cleared: number;
    pathfinding_efficiency_pct: number;
  };
  static_barriers: StaticBarrierCell[];
  dynamic_obstacles_enabled: boolean;
  dynamic_obstacles: DynamicObstacleCell[];
  obstacle_grid: {
    cols: number;
    rows: number;
    total_reroutes: number;
  };
  weather: WeatherOverlayConfig & {
    pathfinding_efficiency_pct: number;
    speed_multiplier: number;
    lidar_range_factor: number;
    condition_label: string;
  };
  coordination_mode: CollaborativePathMode;
  pathing_mode: FleetPathingMode;
  adaptive_pathing: AdaptivePathingPlanSummary;
  collaborative_links: CollaborativeLinkRecord[];
  coverage_heatmap: CoverageHeatmapSnapshot;
  weed_density_heatmap: WeedDensityHeatmapSnapshot;
  soil_heatmap: SoilConditionHeatmapSnapshot;
  fleet_efficiency_telemetry: FleetEfficiencyMetricSnapshot;
  battery_discharge_history: FleetBatteryDischargeSample[];
  per_robot_discharge_history_15m: PerRobotDischargeHistoryPoint[];
  battery_discharge_summary: FleetBatteryDischargeSummary;
  logistics_manager: LogisticsManagerSnapshot;
  shift_scheduler: ShiftRotationSummary;
  formation: SwarmFormationSnapshot;
  auto_recharge: {
    enabled: boolean;
    threshold_pct: number;
    low_battery_warning_pct: number;
    resume_target_pct: number;
    override_shift_cap: boolean;
    active_count: number;
    total_triggers: number;
    active_bot_ids: string[];
    low_battery_warning_ids: string[];
    low_battery_alert_ids: string[];
    recent_events: AutoRechargeEventRecord[];
  };
  thermal_load_diagnostics: {
    config: ThermalLoadThresholdConfig;
    ambient_temp_c: number;
    avg_motor_temp_c: number;
    peak_motor_temp_c: number;
    peak_temp_bot_id: string;
    avg_driver_temp_c: number;
    avg_motor_load_pct: number;
    peak_motor_load_pct: number;
    peak_load_bot_id: string;
    temp_warning_count: number;
    temp_critical_count: number;
    load_warning_count: number;
    load_critical_count: number;
    derated_count: number;
    stress_test_active: boolean;
    history: ThermalLoadHistorySample[];
  };
  battery_physics: {
    config: BatteryPhysicsConfig;
    avg_soh_pct: number;
    min_soh_pct: number;
    min_soh_bot_id: string;
    nominal_pack_wh: number;
    effective_pack_wh: number;
    total_cycles: number;
    avg_esr_mohm: number;
    effective_drain_multiplier: number;
  };
  performance_monitoring: {
    avg_motor_temp_c: number;
    peak_motor_temp_c: number;
    avg_laser_firing_voltage_v: number;
    peak_laser_firing_voltage_v: number;
    active_laser_firing_count: number;
    laser_equipped_count: number;
    avg_wheel_slip_pct: number;
    peak_wheel_slip_pct: number;
    high_slip_count: number;
    soil_traction_pct: number;
    history: PerformanceTelemetrySample[];
  };
}

const ROVER_PACK_CAPACITY_WH = 115.4;
const FURROW_Z_LANES = [-1.92, 0, 1.92];
const MIN_BOT_SEPARATION_M = 1.65;

// Virtual farm dimensions from EEE 3287 assignment: 2000 m x 1500 m (2 x 1.5 km)
const VIRTUAL_FARM_W = 2000;
const VIRTUAL_FARM_H = 1500;

function sceneToVirtualDistanceM(x1: number, z1: number, x2: number, z2: number): number {
  const dx = ((x1 - x2) / (ESTATE_HALF_X * 2)) * VIRTUAL_FARM_W;
  const dz = ((z1 - z2) / (ESTATE_HALF_Z * 2)) * VIRTUAL_FARM_H;
  return Math.hypot(dx, dz);
}

function sceneToFarmCoords(xM: number, zM: number): { x: number; y: number } {
  const x = Math.round(((xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * VIRTUAL_FARM_W);
  const y = Math.round(((zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * VIRTUAL_FARM_H);
  return {
    x: Math.max(0, Math.min(VIRTUAL_FARM_W, x)),
    y: Math.max(0, Math.min(VIRTUAL_FARM_H, y)),
  };
}

export class FleetDigitalTwinSimulator {
  private robots: SimRobotNode[] = [];
  private sensors: EnvSensorNode[] = [];
  private auditLog: SecurityAuditEvent[] = [];
  private nextAuditId = 1;
  private simTimeS = 0;
  private lastTelemetryS = -10;
  private rxFrames = 0;
  private txFrames = 0;
  private droppedFrames = 0;
  private meshForwardedFrames = 0;
  private replayRejections = 0;
  private authFailures = 0;
  private blockedCommands = 0;
  private lastTeleopRttMs = 45;
  private lastTeleopCommand = 'ROOM_LINK_SYNC';
  private teleopCount = 0;
  private rngState = 1337;
  private manualBotId: string | null = null;
  private manualInput: BotManualInput = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    fire: false,
  };
  private heroSyncActive = false;
  private lastHeroSyncAtMs = 0;
  private schedules: WeedingCycleSchedule[] = [];
  private scheduleRevision = 1;
  private lastSchedulePersistedAt = new Date().toLocaleTimeString();
  private lastScheduleCheckMs = 0;

  private static readonly SHIFT_SCHEDULER_STORAGE_KEY = 'agrirover_fleet_shift_scheduler_v1';
  private shiftPolicy: ShiftRotationPolicy = {
    enabled: true,
    strategy: 'staggered_continuous',
    rotationSocTriggerPct: 34,
    targetReleaseSocPct: 92,
    maxConcurrentChargingBays: 4,
    shiftDurationMin: 90,
    maintenanceWearTriggerPct: 78,
    autoMaintenanceEnabled: true,
    offPeakStartHHMM: '22:00',
    offPeakEndHHMM: '05:00',
  };
  private maintenanceWindows: MaintenanceChargeWindow[] = [];
  private shiftSchedulerRevision = 1;
  private lastShiftOptimizedAt = new Date().toLocaleTimeString();
  private lastShiftSupervisorCheckS = -1;

  private autonomousMode = true;
  private lidarConfig: LidarConfig = {
    enabled: true,
    profile: 'hd_360',
    rangeM: 24,
    scanHz: 12,
    fovDeg: 360,
  };
  private missionHistory: MissionHistoryRecord[] = [];
  private batteryDischargeHistory: FleetBatteryDischargeSample[] = [];
  private perRobotDischargeHistory15m: PerRobotDischargeHistoryPoint[] = [];
  private lastDischargeSampleS = 0;
  private lastPerRobotHistoryS = 0;
  private coveredFieldIds: Set<string> = new Set();
  private coverageSweepBoost = 0;
  private lastHistoryCheckpointS = 0;
  private staticBarriers: Map<string, StaticBarrierCell> = new Map();
  private blockedCellSet: Set<string> = new Set();
  private dynamicObstaclesEnabled = false;
  private dynamicObstacles: DynamicObstacleCell[] = [];
  private dynamicCellSet: Set<string> = new Set();
  private nextDynamicSpawnAtS = 0;
  private lastDynamicAuditS = -10;
  private dynamicObstacleSeq = 1;
  private totalPathReroutes = 0;
  private weatherConfig: WeatherOverlayConfig = { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
  private coordinationMode: CollaborativePathMode = 'sector_split';
  private pathingMode: FleetPathingMode = 'shortest';
  private formationConfig: SwarmFormationConfig = {
    enabled: false,
    pattern: 'parallel_abreast',
    laneSpacingM: 1.5,
    staggerLagM: 1.35,
    syncSpeedMps: 0.95,
    reverseOnRowEnd: true,
  };
  private formationBaseFieldIdx = 0;
  private formationSweepProgress = 0.08;
  private formationSweepDir: 'eastbound' | 'westbound' = 'eastbound';
  private formationPassIndex = 1;
  private formationSlotMap: Map<string, SwarmFormationSlotTelemetry> = new Map();
  private coverageHeatGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private coveragePassGrid: Uint16Array = new Uint16Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private weedPlotLookup: Array<CultivatedPlotSpec | null> = new Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  ).fill(null);
  private weedInitialDensityGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private weedHistClearanceGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private weedLiveClearedCountGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private weedHistSweepsGrid: Uint16Array = new Uint16Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private soilBaseMoistureGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private soilMoistureGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private soilCompactionGrid: Float32Array = new Float32Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private soilTrafficPassGrid: Uint16Array = new Uint16Array(
    COVERAGE_HEATMAP_COLS * COVERAGE_HEATMAP_ROWS
  );
  private lastSoilStampCellByBot: Map<string, number> = new Map();
  private lastStampCellByBot: Map<string, number> = new Map();
  private autoDispatchedChargeIds: Set<string> = new Set();
  private autoRechargeConfig: AutoRechargeConfig = {
    enabled: true,
    thresholdPct: 15,
    lowBatteryWarningPct: 25,
    resumeTargetPct: 95,
    overrideShiftCap: true,
  };
  private autoRechargeHistory: AutoRechargeEventRecord[] = [];
  private autoRechargeTriggerCount = 0;
  private thermalLoadConfig: ThermalLoadThresholdConfig = {
    tempWarningC: 58,
    tempCriticalC: 72,
    loadWarningPct: 75,
    loadCriticalPct: 90,
    autoThermalDerate: true,
    coolingBoost: false,
  };
  private batteryPhysicsConfig: BatteryPhysicsConfig = {
    dischargeProfile: 'standard_patrol',
    dischargeMultiplier: 1.0,
    idleHotelMultiplier: 1.0,
    toolLoadMultiplier: 1.0,
    degradationModel: 'nominal_field',
    baselineSohPct: 94.0,
    cycleFadePer100Pct: 0.06,
    internalResistanceMohm: 76,
    thermalAgingFactor: 1.0,
    maxChargeRateScale: 1.0,
  };
  private thermalLoadHistory: ThermalLoadHistorySample[] = [];
  private performanceTelemetryHistory: PerformanceTelemetrySample[] = [];
  private thermalStressActive = false;
  private adaptivePathingEnabled = true;
  private missionTasks: ClusterMissionTask[] = [];
  private pestsCleared = 0;
  private liveMiceTargets: Array<{ id: number; xM: number; zM: number; active: boolean }> = [];
  private neighborThreatState: NeighborThreatSnapshot = {
    total_snatched_crops: 0,
    total_damaged_crops: 0,
    total_deterred: 0,
    active_trespassers: 0,
    raids_enabled: true,
    farmers: [],
    recent_incidents: [],
  };
  private siloFeedKg = 920;
  private feedDeliveredKg = 140;
  private fishFedTotal = 44;
  private logisticsManager = new LogisticsManager();
  private lastLogisticsOptimizeS = -10;
  private pondStates: Map<
    FishPondSpec['id'],
    {
      hopperFeedKg: number;
      hopperCapacityKg: number;
      pelletsDispensedKg: number;
      fishFedCount: number;
      waterTempC: number;
      dissolvedOxygenMgL: number;
    }
  > = new Map();

  public config: RadioSimConfig = {
    latencyMs: 45,
    jitterMs: 12,
    packetLoss: 0.02,
    rangeM: 1200,
    interferenceDb: 0,
    meshEnabled: true,
    gatewayFailed: false,
  };

  constructor() {
    this.loadFleetConfigFromBackend();
    this.loadMissionHistoryFromBackend();
    this.loadSchedulesFromBackend();
    this.loadShiftSchedulerFromBackend();
    this.loadMissionTasksFromBackend();
    this.loadStaticBarriersFromBackend();
    this.loadDynamicObstaclesSettingFromBackend();
    this.loadPathingModeFromBackend();
    this.loadWeatherFromBackend();
    this.reset();
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public reset(): void {
    this.simTimeS = 0;
    this.lastTelemetryS = -10;
    this.rxFrames = 0;
    this.txFrames = 0;
    this.droppedFrames = 0;
    this.meshForwardedFrames = 0;
    this.replayRejections = 0;
    this.authFailures = 0;
    this.blockedCommands = 0;
    this.robots = [];
    this.sensors = [];
    this.auditLog = [];
    this.manualBotId = null;
    this.dynamicObstacles = [];
    this.dynamicCellSet.clear();
    this.nextDynamicSpawnAtS = 2.5;
    this.lastDynamicAuditS = -10;
    this.coveredFieldIds = new Set();
    this.coverageSweepBoost = 0.24;
    this.lastHistoryCheckpointS = 0;
    this.lastDischargeSampleS = 0;
    this.lastPerRobotHistoryS = 0;
    this.batteryDischargeHistory = [];
    this.perRobotDischargeHistory15m = [];
    this.coverageHeatGrid.fill(0);
    this.coveragePassGrid.fill(0);
    this.soilBaseMoistureGrid.fill(0);
    this.soilMoistureGrid.fill(0);
    this.soilCompactionGrid.fill(0);
    this.soilTrafficPassGrid.fill(0);
    this.lastSoilStampCellByBot.clear();
    this.lastStampCellByBot.clear();
    this.autoDispatchedChargeIds.clear();
    this.autoRechargeHistory = [];
    this.autoRechargeTriggerCount = 0;
    this.thermalLoadHistory = [];
    this.performanceTelemetryHistory = [];
    this.thermalStressActive = false;

    this.pestsCleared = 0;
    this.logisticsManager.reset();
    this.lastLogisticsOptimizeS = -10;
    this.liveMiceTargets = [];
    this.neighborThreatState = {
      total_snatched_crops: 0,
      total_damaged_crops: 0,
      total_deterred: 0,
      active_trespassers: 0,
      raids_enabled: true,
      farmers: [],
      recent_incidents: [],
    };
    const tools: TreatmentToolType[] = ['flame', 'grinder', 'laser'];

    // Initialize 12 autonomous weeding rovers distributed across primary zones,
    // with 2 units (rover-11, rover-12) physically docked and charging inside Bays #1 & #2.
    for (let i = 0; i < 12; i++) {
      const field = getFieldForBotIndex(i);
      this.coveredFieldIds.add(field.id);
      const nextTargetIdx = (i + 3) % ALL_CULTIVATED_FIELDS.length;
      const nextField = ALL_CULTIVATED_FIELDS[nextTargetIdx];
      const id = `rover-${String(i + 1).padStart(2, '0')}`;
      const tool = tools[i % tools.length];
      const startsDockedCharging = i === 10 || i === 11;
      const dockSlot = CHARGING_STATION_BOUNDS.dockSlots[i === 10 ? 0 : 1];
      const startPhase: 'work' | 'transit' = i === 0 || (!startsDockedCharging && i % 4 !== 3) ? 'work' : 'transit';

      if (startsDockedCharging) {
        this.autoDispatchedChargeIds.add(id);
      }

      const startX = startsDockedCharging
        ? dockSlot.dockX
        : field.centerX + (this.rand() - 0.5) * 3.4;
      const startZ = startsDockedCharging
        ? dockSlot.dockZ
        : field.centerZ + (this.rand() - 0.5) * 2.2;
      const initialBattery = startsDockedCharging
        ? i === 10
          ? 34
          : 46
        : i === 8
        ? 31
        : i === 9
        ? 39
        : Math.round(74 + this.rand() * 24);

      this.robots.push({
        deviceId: id,
        role: 'weeding',
        fieldId: startsDockedCharging ? findNearestEstateField(startX, startZ).id : field.id,
        isSupervisory: i === 0,
        xM: startX,
        zM: startZ,
        headingRad: startsDockedCharging ? dockSlot.facingRad : (i * 1.1) % (Math.PI * 2),
        speedMps: startsDockedCharging ? 0 : startPhase === 'transit' ? 1.15 : 0.52 + this.rand() * 0.16,
        nextTurnAt: 0.9 + this.rand() * 1.8,
        commandMode: startsDockedCharging ? 'charge' : 'auto',
        roamPhase: startPhase,
        targetFieldIdx: startPhase === 'transit' ? nextTargetIdx : i,
        targetX: startsDockedCharging
          ? dockSlot.dockX
          : (startPhase === 'transit' ? nextField.centerX : field.centerX) +
            (this.rand() - 0.5) * 4.4,
        targetZ: startsDockedCharging
          ? dockSlot.dockZ
          : (startPhase === 'transit' ? nextField.centerZ : field.centerZ) +
            (this.rand() - 0.5) * 3.0,
        phaseUntilS: 6.5 + this.rand() * 6.0,
        tool,
        firing: false,
        lidarEnabled: this.lidarConfig.enabled,
        weedsCleared: 4 + (i % 5) * 2,
        anomaliesDetected: 0,
        recharging: startsDockedCharging,
        batteryPct: initialBattery,
        sequence: 100 + i * 7,
        state: startsDockedCharging
          ? 'CHARGING'
          : i === 0
          ? 'SUPERVISORY'
          : startPhase === 'work'
          ? 'WEEDING'
          : 'AUTO',
        activityText: startsDockedCharging
          ? `Charging Bay #${dockSlot.bayId} (${initialBattery}%)`
          : startPhase === 'transit'
          ? `Roaming to ${nextField.shortLabel} (${nextField.defaultCrop})`
          : `Weeding ${field.shortLabel} (${tool})`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -64,
        snrDb: 12.4,
        lastRxTime: 0,
        ageS: 0,
        pathWaypoints: [],
        rerouteCount: 0,
        userSpawned: false,
        coordinationPartnerId: null,
        distanceTraveledM: Number((24 + (i % 4) * 5.5).toFixed(1)),
        energyConsumedWh: Number((2.9 + (i % 3) * 0.75 + (tool === 'laser' ? 0.55 : tool === 'grinder' ? 0.35 : 0.15)).toFixed(2)),
        instantPowerW: startsDockedCharging ? 11.5 : tool === 'laser' ? 46 : tool === 'grinder' ? 42 : 38,
        batteryVoltageV: 24.3,
        motorCurrentA: startsDockedCharging ? 0.05 : 1.52,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: this.getAssignedZoneForBot(id, i),
        adaptiveQueue: [],
        assignedDockBayId: startsDockedCharging ? dockSlot.bayId : null,
        distanceAtLastServiceM: i === 2 || i === 7 ? -26 : 0,
        weedsAtLastService: i === 2 || i === 7 ? -18 : 0,
        maintenanceRemainingS: startsDockedCharging && i === 11 ? 4.5 : 0,
        activeMaintenanceKind: startsDockedCharging && i === 11 ? 'tool_calibration' : null,
        maintenanceCyclesCompleted: 1 + (i % 3),
        ...this.createInitialSensorPacketWindow(i === 8 ? 3 : i % 4 === 0 ? 1 : 0),
      });
    }

    // Initialize 4 autonomous surveillance scout bots patrolling perimeter terraces & canopy lanes
    const scoutPlots = ALL_CULTIVATED_FIELDS.slice(12, 16);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const outerPlot = scoutPlots[sIdx] ?? ALL_CULTIVATED_FIELDS[sIdx * 3];
      const nearestPrimary = findNearestEstateField(outerPlot.centerX, outerPlot.centerZ);
      const targetIdx = ALL_CULTIVATED_FIELDS.findIndex((f) => f.id === outerPlot.id);
      const id = `scout-${String(sIdx + 1).padStart(2, '0')}`;
      this.coveredFieldIds.add(outerPlot.id);
      this.robots.push({
        deviceId: id,
        role: 'surveillance',
        fieldId: nearestPrimary.id,
        isSupervisory: false,
        xM: outerPlot.centerX + (this.rand() - 0.5) * 3.0,
        zM: outerPlot.centerZ + (this.rand() - 0.5) * 2.4,
        headingRad: (sIdx * 1.57 + 0.4) % (Math.PI * 2),
        speedMps: 1.48,
        nextTurnAt: 1.5 + this.rand() * 1.5,
        commandMode: 'patrol',
        roamPhase: 'transit',
        targetFieldIdx: targetIdx >= 0 ? targetIdx : (sIdx * 4) % ALL_CULTIVATED_FIELDS.length,
        targetX: outerPlot.centerX,
        targetZ: outerPlot.centerZ,
        phaseUntilS: 6.0 + this.rand() * 4.0,
        tool: 'laser',
        firing: false,
        lidarEnabled: true,
        weedsCleared: 0,
        anomaliesDetected: 1 + sIdx,
        recharging: false,
        batteryPct: Math.round(82 + this.rand() * 16),
        sequence: 200 + sIdx * 9,
        state: 'SURVEILLANCE',
        activityText: `Surveying ${outerPlot.shortLabel} perimeter`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -68,
        snrDb: 11.2,
        lastRxTime: 0,
        ageS: 0,
        pathWaypoints: [],
        rerouteCount: 0,
        userSpawned: false,
        coordinationPartnerId: null,
        distanceTraveledM: Number((31 + sIdx * 4.5).toFixed(1)),
        energyConsumedWh: Number((2.6 + sIdx * 0.3).toFixed(2)),
        instantPowerW: 36,
        batteryVoltageV: 24.5,
        motorCurrentA: 2.15,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: 'estate',
        adaptiveQueue: [],
        ...this.createInitialSensorPacketWindow(sIdx === 3 ? 5 : sIdx === 2 ? 2 : 0),
      });
    }

    // Initialize 2 dedicated Pest-Guardian Mouse Interceptor Bots patrolling field beds & edges
    const pestStarts = [
      { id: 'pest-01', x: 9.2, z: -6.8, targetFieldIdx: 1, heading: 0.4 },
      { id: 'pest-02', x: -9.8, z: 7.4, targetFieldIdx: 5, heading: 2.4 },
    ];
    for (let pIdx = 0; pIdx < pestStarts.length; pIdx++) {
      const ps = pestStarts[pIdx];
      const field = findNearestEstateField(ps.x, ps.z);
      this.robots.push({
        deviceId: ps.id,
        role: 'pest_control',
        fieldId: field.id,
        isSupervisory: false,
        xM: ps.x,
        zM: ps.z,
        headingRad: ps.heading,
        speedMps: 1.56,
        nextTurnAt: 1.0,
        commandMode: 'auto',
        roamPhase: 'transit',
        targetFieldIdx: ps.targetFieldIdx,
        targetX: ESTATE_FIELDS[ps.targetFieldIdx].centerX,
        targetZ: ESTATE_FIELDS[ps.targetFieldIdx].centerZ,
        phaseUntilS: 4.5 + pIdx * 1.5,
        tool: 'laser',
        firing: false,
        lidarEnabled: true,
        weedsCleared: 0,
        anomaliesDetected: 2 + pIdx,
        recharging: false,
        batteryPct: 88 - pIdx * 6,
        sequence: 300 + pIdx * 11,
        state: 'PATROL',
        activityText: `Pest Guard · Scanning ${field.shortLabel} for mice`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -63,
        snrDb: 13.1,
        lastRxTime: 0,
        ageS: 0,
        pathWaypoints: [],
        rerouteCount: 0,
        userSpawned: false,
        coordinationPartnerId: null,
        distanceTraveledM: Number((28 + pIdx * 6.2).toFixed(1)),
        energyConsumedWh: Number((2.4 + pIdx * 0.4).toFixed(2)),
        instantPowerW: 41,
        batteryVoltageV: 24.4,
        motorCurrentA: 1.85,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: 'estate',
        adaptiveQueue: [],
        ...this.createInitialSensorPacketWindow(pIdx === 1 ? 2 : 0),
      });
    }

    // Initialize Aquaculture Pond hopper reserves, environmental readings, and silo depot
    this.siloFeedKg = 920;
    this.feedDeliveredKg = 140;
    this.fishFedTotal = 44;
    this.pondStates.clear();
    const initialHoppers: Record<FishPondSpec['id'], { kg: number; temp: number; oxy: number; fed: number; disp: number }> = {
      pond_east: { kg: 76, temp: 24.6, oxy: 7.8, fed: 18, disp: 4.2 },
      pond_south: { kg: 54, temp: 25.1, oxy: 7.5, fed: 14, disp: 3.5 },
      pond_west: { kg: 38, temp: 24.2, oxy: 8.0, fed: 12, disp: 2.9 },
    };
    for (const pond of AQUACULTURE_PONDS) {
      const init = initialHoppers[pond.id];
      this.pondStates.set(pond.id, {
        hopperFeedKg: init.kg,
        hopperCapacityKg: 120,
        pelletsDispensedKg: init.disp,
        fishFedCount: init.fed,
        waterTempC: init.temp,
        dissolvedOxygenMgL: init.oxy,
      });
    }

    // Initialize 3 Autonomous Aquaculture Water Feeder Bots (one catamaran USV per pond)
    for (let pIdx = 0; pIdx < AQUACULTURE_PONDS.length; pIdx++) {
      const pond = AQUACULTURE_PONDS[pIdx];
      const nearestField = findNearestEstateField(pond.centerX, pond.centerZ);
      const startX = pond.centerX + (pIdx === 1 ? -2.2 : 0.8);
      const startZ = pond.centerZ + (pIdx === 1 ? 0.5 : -2.0 + pIdx * 1.4);
      const targetX = pond.centerX - (pIdx === 1 ? -2.5 : 0.9);
      const targetZ = pond.centerZ + (pIdx === 1 ? -0.6 : 2.6);
      this.robots.push({
        deviceId: pond.assignedWaterBotId,
        role: 'water_feeder',
        fieldId: nearestField.id,
        isSupervisory: false,
        xM: startX,
        zM: startZ,
        headingRad: pond.halfW > pond.halfD ? 0.15 : Math.PI * 0.52,
        speedMps: 0.72,
        nextTurnAt: 1.5 + pIdx * 0.6,
        commandMode: 'auto',
        roamPhase: 'work',
        targetFieldIdx: pIdx % ALL_CULTIVATED_FIELDS.length,
        targetX,
        targetZ,
        phaseUntilS: 4.0 + pIdx * 1.1,
        tool: 'laser',
        firing: pIdx === 0,
        lidarEnabled: true,
        weedsCleared: 0,
        anomaliesDetected: initialHoppers[pond.id].fed,
        recharging: false,
        batteryPct: 86 + pIdx * 4,
        sequence: 400 + pIdx * 13,
        state: 'AUTO',
        activityText: `Feeding ${pond.shortLabel} (${pond.fishSpecies})`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -71,
        snrDb: 11.4,
        lastRxTime: 0,
        ageS: 0,
        pathWaypoints: [{ xM: targetX, zM: targetZ }],
        rerouteCount: 0,
        userSpawned: false,
        coordinationPartnerId: null,
        distanceTraveledM: Number((42 + pIdx * 9.4).toFixed(1)),
        energyConsumedWh: Number((3.4 + pIdx * 0.5).toFixed(2)),
        instantPowerW: 34,
        batteryVoltageV: 24.6,
        motorCurrentA: 1.42,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: 'estate',
        adaptiveQueue: [],
        assignedPondId: pond.id,
        targetPondId: pond.id,
        cargoFeedKg: Number((15.5 + pIdx * 1.4).toFixed(1)),
        maxCargoFeedKg: 20,
        transportPhase: 'deliver_pond',
        feedCyclesCompleted: 3 + pIdx,
        ...this.createInitialSensorPacketWindow(pIdx === 2 ? 1 : 0),
      });
    }

    // Initialize 3 Autonomous Feed Transportation Cargo Rovers hauling feed from Silo to Pond Piers
    const transportSpecs: Array<{
      id: string;
      x: number;
      z: number;
      heading: number;
      phase: 'load_silo' | 'deliver_pond';
      targetPond: FishPondSpec['id'];
      cargoKg: number;
      phaseUntilS: number;
    }> = [
      {
        id: 'cargo-01',
        x: 15.2,
        z: -0.4,
        heading: 0,
        phase: 'deliver_pond',
        targetPond: 'pond_east',
        cargoKg: 48,
        phaseUntilS: 10,
      },
      {
        id: 'cargo-02',
        x: -2.2,
        z: 17.8,
        heading: -Math.PI / 2,
        phase: 'deliver_pond',
        targetPond: 'pond_south',
        cargoKg: 45,
        phaseUntilS: 10,
      },
      {
        id: 'cargo-03',
        x: AQUACULTURE_FEED_SILO.loadDockX,
        z: AQUACULTURE_FEED_SILO.loadDockZ,
        heading: 0,
        phase: 'load_silo',
        targetPond: 'pond_west',
        cargoKg: 24,
        phaseUntilS: 2.2,
      },
    ];
    for (let tIdx = 0; tIdx < transportSpecs.length; tIdx++) {
      const ts = transportSpecs[tIdx];
      const pond = AQUACULTURE_POND_BY_ID[ts.targetPond];
      const goalX = ts.phase === 'load_silo' ? AQUACULTURE_FEED_SILO.loadDockX : pond.landDockX;
      const goalZ = ts.phase === 'load_silo' ? AQUACULTURE_FEED_SILO.loadDockZ : pond.landDockZ;
      const nearestField = findNearestEstateField(ts.x, ts.z);
      this.robots.push({
        deviceId: ts.id,
        role: 'transport',
        fieldId: nearestField.id,
        isSupervisory: false,
        xM: ts.x,
        zM: ts.z,
        headingRad: ts.heading,
        speedMps: ts.phase === 'load_silo' ? 0 : 1.32,
        nextTurnAt: 1.0,
        commandMode: 'auto',
        roamPhase: ts.phase === 'load_silo' ? 'work' : 'transit',
        targetFieldIdx: 0,
        targetX: goalX,
        targetZ: goalZ,
        phaseUntilS: ts.phaseUntilS,
        tool: 'grinder',
        firing: false,
        lidarEnabled: true,
        weedsCleared: 0,
        anomaliesDetected: 0,
        recharging: false,
        batteryPct: 84 + tIdx * 4,
        sequence: 500 + tIdx * 11,
        state: 'AUTO',
        activityText:
          ts.phase === 'load_silo'
            ? `Loading fish feed at Silo Depot (${ts.cargoKg}/50 kg)`
            : `Hauling ${ts.cargoKg} kg feed -> ${pond.shortLabel}`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -64,
        snrDb: 12.6,
        lastRxTime: 0,
        ageS: 0,
        pathWaypoints: [],
        rerouteCount: 0,
        userSpawned: false,
        coordinationPartnerId: null,
        distanceTraveledM: Number((35 + tIdx * 7.8).toFixed(1)),
        energyConsumedWh: Number((3.1 + tIdx * 0.45).toFixed(2)),
        instantPowerW: 44,
        batteryVoltageV: 24.5,
        motorCurrentA: 1.9,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: 'estate',
        adaptiveQueue: [],
        assignedPondId: null,
        targetPondId: ts.targetPond,
        cargoFeedKg: ts.cargoKg,
        maxCargoFeedKg: 50,
        transportPhase: ts.phase,
        feedCyclesCompleted: 4 + tIdx,
        ...this.createInitialSensorPacketWindow(tIdx === 1 ? 1 : 0),
      });
    }

    this.initializeFleetPackHealthFromModel(false);

    // Initialize 50 soil & climate environmental sensors across all 12 primary zones (4-5 per zone)
    for (let i = 0; i < 50; i++) {
      const field = ESTATE_FIELDS[i % ESTATE_FIELDS.length];
      const slot = Math.floor(i / ESTATE_FIELDS.length); // 0..4
      const offsets: Array<[number, number]> = [
        [-2.8, -1.9],
        [2.8, -1.9],
        [-2.8, 1.9],
        [2.8, 1.9],
        [0, 0],
      ];
      const [ox, oz] = offsets[slot % offsets.length];
      const localX = ox + (this.rand() - 0.5) * 0.65;
      const localZ = oz + (this.rand() - 0.5) * 0.55;
      this.sensors.push({
        sensorId: `sns-${String(i + 1).padStart(2, '0')}`,
        fieldId: field.id,
        xM: field.centerX + localX,
        zM: field.centerZ + localZ,
        moisturePct: Number((29 + this.rand() * 24).toFixed(1)),
        compactionPct: Number((26 + this.rand() * 28).toFixed(1)),
        soilTractionPct: 92,
        soilTempC: Number((23.5 + this.rand() * 6.0).toFixed(1)),
        humidityPct: Number((58 + this.rand() * 22).toFixed(1)),
        online: true,
        relayedVia: null,
        rssiDbm: -72,
      });
    }

    for (const bot of this.robots) {
      this.updateElectricalTelemetry(bot, bot.speedMps, 1);
      const distGw = sceneToVirtualDistanceM(0, 0, bot.xM, bot.zM);
      bot.rssiDbm = Math.round(-48 - (distGw / Math.max(200, this.config.rangeM)) * 46);
      bot.snrDb = Number((15.2 - (distGw / Math.max(200, this.config.rangeM)) * 7.5).toFixed(1));
    }

    if (this.dynamicObstaclesEnabled) {
      this.spawnDynamicObstaclesWave(5, false);
    }

    this.recomputeAllBotPaths(false);
    this.reoptimizeLogisticsRoutes(false);
    this.updateCollaborativePartners();
    this.seedInitialCoverageHeatmap();
    this.seedHistoricalWeedDensityGrid();
    this.seedSoilConditionGrids();
    if (this.adaptivePathingEnabled) {
      this.recomputeAdaptiveRoutes(false);
    }
    this.seedInitialDischargeHistory();
    this.seedInitialThermalLoadHistory();
    this.seedInitialPerformanceTelemetryHistory();
    this.pushAudit(
      'OK',
      `Control Center LoRa Gateway online across 16 crop fields & 3 fish ponds (12 weeding, 4 scouts, 2 pest guards, 3 aqua feeder boats & 3 feed transport rovers).`
    );
  }

  private computeLiveDischargeSample(
    id: string,
    timeLabel: string,
    isLive: boolean
  ): FleetBatteryDischargeSample {
    const bots = this.robots;
    const weeding = bots.filter((b) => b.role === 'weeding');
    const scouts = bots.filter((b) => b.role === 'surveillance');

    const rateForGroup = (group: SimRobotNode[]): number => {
      if (group.length === 0) return 0;
      const sum = group.reduce((acc, b) => {
        if (b.recharging) return acc;
        const sohFactor = Math.max(
          0.5,
          (b.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct) / 100
        );
        const effWh = ROVER_PACK_CAPACITY_WH * sohFactor;
        return acc + (b.instantPowerW / Math.max(30, effWh)) * 100;
      }, 0);
      return Number((sum / group.length).toFixed(1));
    };

    const avgBatteryPct =
      bots.length > 0
        ? Number((bots.reduce((acc, b) => acc + b.batteryPct, 0) / bots.length).toFixed(1))
        : 0;
    const avgPowerW =
      bots.length > 0
        ? Number((bots.reduce((acc, b) => acc + b.instantPowerW, 0) / bots.length).toFixed(1))
        : 0;
    const activeBots = bots.filter((b) => !b.recharging && b.online);
    const totalFleetPowerW = Number(
      activeBots.reduce((acc, b) => acc + b.instantPowerW, 0).toFixed(1)
    );
    const weedingPowerW = Number(
      activeBots
        .filter((b) => b.role === 'weeding')
        .reduce((acc, b) => acc + b.instantPowerW, 0)
        .toFixed(1)
    );
    const supportPowerW = Number(Math.max(0, totalFleetPowerW - weedingPowerW).toFixed(1));
    const cumulativeEnergyWh = Number(
      bots.reduce((acc, b) => acc + b.energyConsumedWh, 0).toFixed(1)
    );
    const rechargingUnits = bots.filter((b) => b.recharging).length;
    const dischargingUnits = Math.max(0, bots.length - rechargingUnits);

    return {
      id,
      timeLabel,
      simSeconds: Number(this.simTimeS.toFixed(1)),
      avgDischargeRatePctPerHr: rateForGroup(bots),
      weedingDischargeRatePctPerHr: rateForGroup(weeding),
      surveillanceDischargeRatePctPerHr: rateForGroup(scouts),
      avgBatteryPct,
      avgPowerW,
      totalFleetPowerW,
      weedingPowerW,
      supportPowerW,
      cumulativeEnergyWh,
      dischargingUnits,
      rechargingUnits,
      isLive,
    };
  }

  private createInitialSensorPacketWindow(
    dropCount: number,
    windowSize = 20
  ): {
    sensorTxPackets: number;
    sensorRxPackets: number;
    sensorDroppedPackets: number;
    sensorPacketHistory: boolean[];
  } {
    const clampedDrops = Math.max(0, Math.min(windowSize, dropCount));
    const history: boolean[] = [];
    for (let i = 0; i < windowSize; i++) {
      history.push(i < windowSize - clampedDrops);
    }
    return {
      sensorTxPackets: windowSize,
      sensorRxPackets: windowSize - clampedDrops,
      sensorDroppedPackets: clampedDrops,
      sensorPacketHistory: history,
    };
  }

  private recordRobotSensorPacket(r: SimRobotNode, received: boolean): void {
    r.sensorTxPackets += 1;
    if (received) {
      r.sensorRxPackets += 1;
    } else {
      r.sensorDroppedPackets += 1;
    }
    r.sensorPacketHistory.push(received);
    if (r.sensorPacketHistory.length > 20) {
      r.sensorPacketHistory.shift();
    }
  }

  private computeLivePerRobotDischargePoint(
    id: string,
    timeLabel: string,
    minutesAgo: number,
    isLive: boolean
  ): PerRobotDischargeHistoryPoint {
    const ratesByBotId: Record<string, number> = {};
    const socByBotId: Record<string, number> = {};
    for (const r of this.robots) {
      const sohFactor = Math.max(
        0.5,
        (r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct) / 100
      );
      const effWh = ROVER_PACK_CAPACITY_WH * sohFactor;
      const ratePctHr =
        r.recharging || !r.online
          ? 0
          : Number(((r.instantPowerW / Math.max(30, effWh)) * 100).toFixed(1));
      ratesByBotId[r.deviceId] = ratePctHr;
      socByBotId[r.deviceId] = Number(r.batteryPct.toFixed(1));
    }
    return {
      id,
      timeLabel,
      simSeconds: Number(this.simTimeS.toFixed(1)),
      minutesAgo,
      ratesByBotId,
      socByBotId,
      isLive,
    };
  }

  private seedInitialDischargeHistory(): void {
    const base = this.computeLiveDischargeSample('disch-init', 'Now', false);
    const now = new Date();
    const offsets = [
      { minsAgo: 22, rateScale: 0.72, weedScale: 0.68, socDelta: 11.4 },
      { minsAgo: 20, rateScale: 0.84, weedScale: 0.82, socDelta: 10.3 },
      { minsAgo: 18, rateScale: 0.96, weedScale: 0.98, socDelta: 9.1 },
      { minsAgo: 16, rateScale: 1.08, weedScale: 1.12, socDelta: 8.0 },
      { minsAgo: 14, rateScale: 1.14, weedScale: 1.19, socDelta: 6.8 },
      { minsAgo: 12, rateScale: 1.05, weedScale: 1.07, socDelta: 5.7 },
      { minsAgo: 10, rateScale: 0.94, weedScale: 0.95, socDelta: 4.8 },
      { minsAgo: 8, rateScale: 1.11, weedScale: 1.15, socDelta: 3.7 },
      { minsAgo: 6, rateScale: 1.18, weedScale: 1.22, socDelta: 2.6 },
      { minsAgo: 4, rateScale: 1.04, weedScale: 1.06, socDelta: 1.6 },
      { minsAgo: 2, rateScale: 0.98, weedScale: 0.99, socDelta: 0.7 },
    ];
    const stepIntervalHr = 2 / 60;
    const rawPowers = offsets.map((o, idx) => {
      const weedPower = Number(
        Math.max(120, base.weedingPowerW * o.weedScale).toFixed(1)
      );
      const supportPower = Number(
        Math.max(80, base.supportPowerW * (0.9 + (idx % 3) * 0.06)).toFixed(1)
      );
      return {
        weedPower,
        supportPower,
        totalPower: Number((weedPower + supportPower).toFixed(1)),
      };
    });
    const totalWindowWh = rawPowers.reduce((acc, p) => acc + p.totalPower * stepIntervalHr, 0);
    let runningEnergyWh = Math.max(4.5, base.cumulativeEnergyWh - totalWindowWh * 0.14);
    const energyScale =
      totalWindowWh > 0 ? Math.max(0.08, (base.cumulativeEnergyWh - runningEnergyWh) / totalWindowWh) : 0.14;

    this.batteryDischargeHistory = offsets.map((o, idx) => {
      const ts = new Date(now.getTime() - o.minsAgo * 60_000);
      const avgRate = Number((Math.max(8, base.avgDischargeRatePctPerHr * o.rateScale)).toFixed(1));
      const weedRate = Number((Math.max(8, base.weedingDischargeRatePctPerHr * o.weedScale)).toFixed(1));
      const scoutRate = Number(
        (Math.max(6, base.surveillanceDischargeRatePctPerHr * (0.9 + (idx % 3) * 0.06))).toFixed(1)
      );
      const p = rawPowers[idx];
      runningEnergyWh += p.totalPower * stepIntervalHr * energyScale;
      return {
        id: `disch-seed-${idx + 1}`,
        timeLabel: this.formatLocalHHMM(ts),
        simSeconds: -o.minsAgo * 60,
        avgDischargeRatePctPerHr: avgRate,
        weedingDischargeRatePctPerHr: weedRate,
        surveillanceDischargeRatePctPerHr: scoutRate,
        avgBatteryPct: Number(Math.min(99.5, base.avgBatteryPct + o.socDelta).toFixed(1)),
        avgPowerW: Number(((avgRate / 100) * ROVER_PACK_CAPACITY_WH).toFixed(1)),
        totalFleetPowerW: p.totalPower,
        weedingPowerW: p.weedPower,
        supportPowerW: p.supportPower,
        cumulativeEnergyWh: Number(Math.min(base.cumulativeEnergyWh, runningEnergyWh).toFixed(1)),
        dischargingUnits: base.dischargingUnits,
        rechargingUnits: base.rechargingUnits,
        isLive: false,
      };
    });

    // Seed 15-minute per-robot discharge history at 1-minute intervals (-15m .. -1m)
    const seededPerRobot: PerRobotDischargeHistoryPoint[] = [];
    for (let minsAgo = 15; minsAgo >= 1; minsAgo--) {
      const ts = new Date(now.getTime() - minsAgo * 60_000);
      const ratesByBotId: Record<string, number> = {};
      const socByBotId: Record<string, number> = {};
      this.robots.forEach((r, rIdx) => {
        const basePowerW =
          r.role === 'weeding'
            ? r.tool === 'laser'
              ? 46
              : r.tool === 'grinder'
              ? 42
              : 38
            : r.role === 'pest_control'
            ? 41
            : r.role === 'surveillance'
            ? 36
            : r.role === 'transport'
            ? 39
            : 34;
        const baseRatePctHr = (basePowerW / ROVER_PACK_CAPACITY_WH) * 100;
        const phaseWave =
          1 +
          0.16 * Math.sin((15 - minsAgo) * 0.55 + rIdx * 0.9) +
          0.08 * Math.cos((15 - minsAgo) * 0.9 + rIdx * 1.3);
        const dockedNow = r.recharging;
        // Robots docked at t=0 drained earlier in the 15-min window, then docked in the last 2-3 mins
        const rate =
          dockedNow && minsAgo <= (rIdx % 2 === 0 ? 3 : 2)
            ? 0
            : Number(Math.max(12, baseRatePctHr * phaseWave).toFixed(1));
        ratesByBotId[r.deviceId] = rate;
        const estimatedPastSoc = dockedNow
          ? Math.max(14, r.batteryPct - (minsAgo <= 3 ? (4 - minsAgo) * 3.5 : -(minsAgo - 3) * 0.55))
          : Math.min(100, r.batteryPct + (minsAgo / 60) * rate * 0.92);
        socByBotId[r.deviceId] = Number(estimatedPastSoc.toFixed(1));
      });
      seededPerRobot.push({
        id: `bot-disch-seed-${minsAgo}m`,
        timeLabel: this.formatLocalHHMM(ts),
        simSeconds: -minsAgo * 60,
        minutesAgo: minsAgo,
        ratesByBotId,
        socByBotId,
        isLive: false,
      });
    }
    this.perRobotDischargeHistory15m = seededPerRobot;
  }

  private worldToHeatmapCell(xM: number, zM: number): { col: number; row: number } {
    const normX = (xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2);
    const normZ = (zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2);
    return {
      col: Math.max(0, Math.min(COVERAGE_HEATMAP_COLS - 1, Math.floor(normX * COVERAGE_HEATMAP_COLS))),
      row: Math.max(0, Math.min(COVERAGE_HEATMAP_ROWS - 1, Math.floor(normZ * COVERAGE_HEATMAP_ROWS))),
    };
  }

  private isHeatmapCellInHub(col: number, row: number): boolean {
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
    const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
    return (
      Math.abs(cx) < CONTROL_CENTER_BOUNDS.halfW + 0.5 &&
      Math.abs(cz) < CONTROL_CENTER_BOUNDS.halfD + 0.5
    );
  }

  private stampCoverageAtWorld(
    botId: string,
    xM: number,
    zM: number,
    weight: number,
    isWorking: boolean
  ): void {
    const center = this.worldToHeatmapCell(xM, zM);
    const centerIdx = center.row * COVERAGE_HEATMAP_COLS + center.col;
    const prevIdx = this.lastStampCellByBot.get(botId);

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = center.col + dc;
        const nr = center.row + dr;
        if (nc < 0 || nc >= COVERAGE_HEATMAP_COLS || nr < 0 || nr >= COVERAGE_HEATMAP_ROWS) {
          continue;
        }
        if (this.isHeatmapCellInHub(nc, nr)) continue;
        const idx = nr * COVERAGE_HEATMAP_COLS + nc;
        const kernel = dc === 0 && dr === 0 ? 1.0 : Math.abs(dc) + Math.abs(dr) === 1 ? 0.34 : 0.14;
        this.coverageHeatGrid[idx] = Math.min(1, this.coverageHeatGrid[idx] + weight * kernel);
        if (isWorking && this.weedPlotLookup[idx] !== null) {
          this.weedLiveClearedCountGrid[idx] = Math.min(
            60,
            this.weedLiveClearedCountGrid[idx] + weight * kernel * 2.1
          );
        }
      }
    }

    if (prevIdx !== centerIdx && !this.isHeatmapCellInHub(center.col, center.row)) {
      this.coveragePassGrid[centerIdx] = Math.min(999, this.coveragePassGrid[centerIdx] + 1);
      this.lastStampCellByBot.set(botId, centerIdx);
    } else if (isWorking && this.coveragePassGrid[centerIdx] === 0 && !this.isHeatmapCellInHub(center.col, center.row)) {
      this.coveragePassGrid[centerIdx] = 1;
    }
  }

  private stampSoilTrafficAtWorld(botId: string, role: BotRole, xM: number, zM: number, dt: number): void {
    if (role === 'water_feeder') return;
    const center = this.worldToHeatmapCell(xM, zM);
    const centerIdx = center.row * COVERAGE_HEATMAP_COLS + center.col;
    if (this.isHeatmapCellInHub(center.col, center.row)) return;

    const loadWeight =
      role === 'transport' ? 1.55 : role === 'weeding' ? 1.0 : role === 'pest_control' ? 0.72 : 0.62;
    const prevSoilIdx = this.lastSoilStampCellByBot.get(botId);

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = center.col + dc;
        const nr = center.row + dr;
        if (nc < 0 || nc >= COVERAGE_HEATMAP_COLS || nr < 0 || nr >= COVERAGE_HEATMAP_ROWS) {
          continue;
        }
        const idx = nr * COVERAGE_HEATMAP_COLS + nc;
        if (this.weedPlotLookup[idx] === null) continue;
        const kernel = dc === 0 && dr === 0 ? 1.0 : Math.abs(dc) + Math.abs(dr) === 1 ? 0.28 : 0.08;
        const wetnessMult = 0.68 + (this.soilMoistureGrid[idx] / 100) * 0.95;
        this.soilCompactionGrid[idx] = Math.min(
          94,
          this.soilCompactionGrid[idx] + dt * 0.32 * loadWeight * wetnessMult * kernel
        );
      }
    }

    if (prevSoilIdx !== centerIdx) {
      this.soilTrafficPassGrid[centerIdx] = Math.min(999, this.soilTrafficPassGrid[centerIdx] + 1);
      this.lastSoilStampCellByBot.set(botId, centerIdx);
    }
  }

  private seedSoilConditionGrids(): void {
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        const plot = this.weedPlotLookup[idx];
        if (!plot) continue;

        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
        const localXNorm = (cx - plot.centerX) / Math.max(1, plot.plotHalfW);
        const localZNorm = (cz - plot.centerZ) / Math.max(1, plot.plotHalfD);
        const edgeDist = Math.min(1.2, Math.hypot(localXNorm * 0.85, localZNorm * 0.9));

        // Proximity to aquaculture ponds adds realistic sub-surface seepage moisture
        let minPondDist = Infinity;
        for (const pond of AQUACULTURE_PONDS) {
          const d = Math.hypot(cx - pond.centerX, cz - pond.centerZ);
          if (d < minPondDist) minPondDist = d;
        }
        const pondSeepage = Math.exp(-Math.max(0, minPondDist - 8) / 14) * 18;
        const hydroWave =
          8.5 * Math.sin(cx * 0.16 + cz * 0.12) + 5.2 * Math.cos(cx * 0.28 - cz * 0.21);

        const cropMoistureBias =
          plot.defaultCrop === 'lettuce' || plot.defaultCrop === 'tomato'
            ? 9
            : plot.defaultCrop === 'strawberry' || plot.defaultCrop === 'eggplant'
            ? 5
            : plot.defaultCrop === 'chili' || plot.defaultCrop === 'corn'
            ? -7
            : 0;
        const dryPlotBias =
          plot.id === 'northwest' || plot.id === 'corner_nw' || plot.id === 'far_west' ? -10 : 0;

        const baseMoisture = Math.max(
          15,
          Math.min(72, 34 + hydroWave + pondSeepage + cropMoistureBias + dryPlotBias)
        );
        this.soilBaseMoistureGrid[idx] = Number(baseMoisture.toFixed(1));
        this.soilMoistureGrid[idx] = Number(baseMoisture.toFixed(1));

        // Soil compaction is higher along perimeter turning headlands, haul corridors, & heavily swept core lanes
        const sweeps = this.weedHistSweepsGrid[idx];
        const headlandPressure = edgeDist > 0.65 ? (edgeDist - 0.65) * 34 : 0;
        const eastHaulBand = Math.abs(cx - 21) < 11 && Math.abs(cz) < 16 ? 11 : 0;
        const hubCorridor = Math.hypot(cx, cz) < 16 ? 12 : 0;
        const compactionWave = 6 * Math.sin(cx * 0.31 - cz * 0.24) + 4 * Math.cos(cx * 0.5);
        const initialCompaction = Math.max(
          16,
          Math.min(
            82,
            23 + sweeps * 2.1 + headlandPressure + eastHaulBand + hubCorridor + compactionWave
          )
        );
        this.soilCompactionGrid[idx] = Number(initialCompaction.toFixed(1));
        this.soilTrafficPassGrid[idx] = Math.max(0, sweeps + Math.round(headlandPressure * 0.15));
      }
    }

    // Align 50 field soil sensors with the spatial soil grids at their coordinates
    for (const s of this.sensors) {
      const cell = this.worldToHeatmapCell(s.xM, s.zM);
      const idx = cell.row * COVERAGE_HEATMAP_COLS + cell.col;
      if (this.weedPlotLookup[idx] !== null) {
        s.moisturePct = Number(this.soilMoistureGrid[idx].toFixed(1));
        s.compactionPct = Number(this.soilCompactionGrid[idx].toFixed(1));
        s.soilTractionPct = this.computeCellSoilTractionPct(s.moisturePct, s.compactionPct);
      }
    }
  }

  private computeCellSoilTractionPct(moisturePct: number, compactionPct: number): number {
    const wetSlip = Math.max(0, (moisturePct - 46) * 0.72);
    const dryCrustPenalty = moisturePct < 20 ? (20 - moisturePct) * 0.45 : 0;
    const hardpanSlip = compactionPct > 68 ? (compactionPct - 68) * 0.28 : 0;
    return Math.round(Math.max(42, Math.min(100, 100 - wetSlip - dryCrustPenalty - hardpanSlip)));
  }

  public subsoilAerateSector(target: 'all' | EstateFieldId): number {
    let treatedCells = 0;
    for (let i = 0; i < this.weedPlotLookup.length; i++) {
      const plot = this.weedPlotLookup[i];
      if (!plot) continue;
      if (target !== 'all' && plot.id !== target) continue;
      this.soilCompactionGrid[i] = Number(
        Math.max(16, Math.min(28, this.soilCompactionGrid[i] * 0.38)).toFixed(1)
      );
      treatedCells++;
    }
    for (const s of this.sensors) {
      if (target !== 'all' && s.fieldId !== target) continue;
      const cell = this.worldToHeatmapCell(s.xM, s.zM);
      const idx = cell.row * COVERAGE_HEATMAP_COLS + cell.col;
      if (this.weedPlotLookup[idx] !== null) {
        s.compactionPct = Number(this.soilCompactionGrid[idx].toFixed(1));
        s.soilTractionPct = this.computeCellSoilTractionPct(s.moisturePct, s.compactionPct);
      }
    }
    this.pushAudit(
      'OK',
      `Subsoil de-compaction pass completed on ${target === 'all' ? 'all 16 plots' : target} (${treatedCells} spatial grid cells aerated).`
    );
    return treatedCells;
  }

  private buildSoilHeatmapSnapshot(): SoilConditionHeatmapSnapshot {
    const cells: SoilHeatmapCellRecord[] = [];
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    const rainBoostPct =
      this.weatherConfig.enabled && this.weatherConfig.rainIntensityPct > 0
        ? Number((this.weatherConfig.rainIntensityPct * 0.24).toFixed(1))
        : 0;

    let sumMoisture = 0;
    let minMoisture = 100;
    let maxMoisture = 0;
    let dryStressCells = 0;
    let optimalMoistureCells = 0;
    let saturatedCells = 0;

    let sumCompaction = 0;
    let peakCompaction = 0;
    let sumKpa = 0;
    let peakKpa = 0;
    let aeratedCells = 0;
    let moderateCompactionCells = 0;
    let highCompactionCells = 0;
    let sumTraction = 0;

    const sectorAccum = new Map<
      EstateFieldId,
      {
        moistureSum: number;
        compactionSum: number;
        peakCompaction: number;
        kpaSum: number;
        tractionSum: number;
        dragSum: number;
        passesSum: number;
        highCompCells: number;
        dryCells: number;
        satCells: number;
        cellCount: number;
      }
    >();

    for (const f of ESTATE_FIELDS) {
      sectorAccum.set(f.id, {
        moistureSum: 0,
        compactionSum: 0,
        peakCompaction: 0,
        kpaSum: 0,
        tractionSum: 0,
        dragSum: 0,
        passesSum: 0,
        highCompCells: 0,
        dryCells: 0,
        satCells: 0,
        cellCount: 0,
      });
    }

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        const plot = this.weedPlotLookup[idx];
        if (!plot) continue;

        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
        const baseM = this.soilMoistureGrid[idx];
        const effectiveM = Number(Math.max(12, Math.min(92, baseM + rainBoostPct)).toFixed(1));
        const compactionPct = Number(Math.max(14, Math.min(94, this.soilCompactionGrid[idx])).toFixed(1));
        const compactionKpa = Math.round(450 + compactionPct * 19.0);
        const passes = this.soilTrafficPassGrid[idx];
        const tractionPct = this.computeCellSoilTractionPct(effectiveM, compactionPct);
        const rollingDragFactor = Number(
          (1 + Math.max(0, effectiveM - 42) * 0.005 + compactionPct * 0.0022).toFixed(2)
        );

        let moistureStatus: SoilMoistureStatus = 'optimal';
        if (effectiveM < 25) {
          moistureStatus = 'dry_stress';
          dryStressCells++;
        } else if (effectiveM >= 62) {
          moistureStatus = 'saturated';
          saturatedCells++;
        } else {
          optimalMoistureCells++;
        }

        let compactionStatus: SoilCompactionStatus = 'aerated';
        if (compactionPct >= 66) {
          compactionStatus = 'high_compaction';
          highCompactionCells++;
        } else if (compactionPct >= 42) {
          compactionStatus = 'moderate';
          moderateCompactionCells++;
        } else {
          aeratedCells++;
        }

        sumMoisture += effectiveM;
        if (effectiveM < minMoisture) minMoisture = effectiveM;
        if (effectiveM > maxMoisture) maxMoisture = effectiveM;

        sumCompaction += compactionPct;
        if (compactionPct > peakCompaction) peakCompaction = compactionPct;
        sumKpa += compactionKpa;
        if (compactionKpa > peakKpa) peakKpa = compactionKpa;
        sumTraction += tractionPct;

        const primaryId = findNearestEstateField(plot.centerX, plot.centerZ).id;
        const acc = sectorAccum.get(primaryId);
        if (acc) {
          acc.moistureSum += effectiveM;
          acc.compactionSum += compactionPct;
          if (compactionPct > acc.peakCompaction) acc.peakCompaction = compactionPct;
          acc.kpaSum += compactionKpa;
          acc.tractionSum += tractionPct;
          acc.dragSum += rollingDragFactor;
          acc.passesSum += passes;
          if (compactionStatus === 'high_compaction') acc.highCompCells++;
          if (moistureStatus === 'dry_stress') acc.dryCells++;
          if (moistureStatus === 'saturated') acc.satCells++;
          acc.cellCount++;
        }

        cells.push({
          col,
          row,
          xM: Number(cx.toFixed(2)),
          zM: Number(cz.toFixed(2)),
          fieldId: plot.id,
          fieldLabel: plot.label,
          cropName: plot.defaultCrop,
          zoneLabel: this.getZoneLabelForPlot(plot.id),
          baseMoisturePct: Number(baseM.toFixed(1)),
          effectiveMoisturePct: effectiveM,
          compactionPct,
          compactionKpa,
          trafficPasses: passes,
          wheelTractionPct: tractionPct,
          rollingDragFactor,
          moistureStatus,
          compactionStatus,
        });
      }
    }

    const total = Math.max(1, cells.length);
    const avgSoilTempC =
      this.sensors.reduce((acc, s) => acc + s.soilTempC, 0) / Math.max(1, this.sensors.length);

    const sectorSummaries: SoilSectorDiagnosticSummary[] = ESTATE_FIELDS.map((field) => {
      const acc = sectorAccum.get(field.id)!;
      const denom = Math.max(1, acc.cellCount);
      const secSensors = this.sensors.filter((s) => s.fieldId === field.id);
      const onlineCnt = secSensors.filter((s) => s.online).length;
      const secTemp =
        secSensors.reduce((sum, s) => sum + s.soilTempC, 0) / Math.max(1, secSensors.length);

      const avgM = Number((acc.moistureSum / denom).toFixed(1));
      const avgC = Number((acc.compactionSum / denom).toFixed(1));
      const avgT = Math.round(acc.tractionSum / denom);
      const status: SoilSectorDiagnosticSummary['status'] =
        avgC >= 64 || avgM < 23 || avgM >= 68 || acc.highCompCells >= 3
          ? 'critical'
          : avgC >= 46 || avgM < 28 || avgM >= 58 || acc.highCompCells >= 1
          ? 'monitor'
          : 'optimal';

      return {
        fieldId: field.id,
        shortLabel: field.shortLabel,
        cropName: field.defaultCrop,
        zoneLabel: this.getZoneLabelForPlot(field.id),
        avgMoisturePct: avgM,
        avgCompactionPct: avgC,
        peakCompactionPct: Number(acc.peakCompaction.toFixed(1)),
        avgCompactionKpa: Math.round(acc.kpaSum / denom),
        avgTractionPct: avgT,
        rollingDragFactor: Number((acc.dragSum / denom).toFixed(2)),
        totalPasses: acc.passesSum,
        highCompactionCells: acc.highCompCells,
        dryStressCells: acc.dryCells,
        saturatedCells: acc.satCells,
        sensorOnlineCount: onlineCnt,
        sensorTotalCount: secSensors.length,
        avgSoilTempC: Number(secTemp.toFixed(1)),
        status,
      };
    });

    return {
      cols: COVERAGE_HEATMAP_COLS,
      rows: COVERAGE_HEATMAP_ROWS,
      cells,
      total_crop_cells: cells.length,
      avg_moisture_pct: Number((sumMoisture / total).toFixed(1)),
      min_moisture_pct: cells.length > 0 ? Number(minMoisture.toFixed(1)) : 0,
      max_moisture_pct: cells.length > 0 ? Number(maxMoisture.toFixed(1)) : 0,
      dry_stress_cells: dryStressCells,
      optimal_moisture_cells: optimalMoistureCells,
      saturated_cells: saturatedCells,
      avg_compaction_pct: Number((sumCompaction / total).toFixed(1)),
      peak_compaction_pct: Number(peakCompaction.toFixed(1)),
      avg_compaction_kpa: Math.round(sumKpa / total),
      peak_compaction_kpa: peakKpa,
      aerated_cells: aeratedCells,
      moderate_compaction_cells: moderateCompactionCells,
      high_compaction_cells: highCompactionCells,
      avg_soil_traction_pct: Math.round(sumTraction / total),
      avg_soil_temp_c: Number(avgSoilTempC.toFixed(1)),
      weather_rain_boost_pct: rainBoostPct,
      sector_summaries: sectorSummaries,
    };
  }

  private getZoneLabelForPlot(plotId: string): string {
    const zone = FARM_SUB_ZONES.find((z) => z.fieldIds.includes(plotId as EstateFieldId));
    if (zone) return zone.label;
    if (plotId.includes('ne') || plotId.includes('nw')) return 'Outer Terrace · Zone A/C';
    return 'Outer Terrace · Zone B';
  }

  private seedHistoricalWeedDensityGrid(): void {
    this.weedPlotLookup.fill(null);
    this.weedInitialDensityGrid.fill(0);
    this.weedHistClearanceGrid.fill(0);
    this.weedLiveClearedCountGrid.fill(0);
    this.weedHistSweepsGrid.fill(0);

    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;

    // Historical mission coverage & intensity calibration from persisted missionHistory
    const cycles = this.missionHistory.length > 0 ? this.missionHistory : this.buildDefaultMissionHistory();
    const cycleCount = cycles.length;
    const avgHistCov =
      cycles.reduce((acc, h) => acc + h.areaCoveragePct, 0) / Math.max(1, cycleCount) / 100;

    // Assign each grid cell to any cultivated plot it overlaps, and seed realistic agronomic
    // spatial weed pressure vs historical mission clearance zones.
    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        if (this.isHeatmapCellInHub(col, row)) continue;
        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;

        let matchedPlot: CultivatedPlotSpec | null = null;
        for (const plot of ALL_CULTIVATED_FIELDS) {
          const halfOverlapX = plot.plotHalfW + cellW * 0.42;
          const halfOverlapZ = plot.plotHalfD + cellH * 0.42;
          if (
            Math.abs(cx - plot.centerX) <= halfOverlapX &&
            Math.abs(cz - plot.centerZ) <= halfOverlapZ
          ) {
            matchedPlot = plot;
            break;
          }
        }
        if (!matchedPlot) continue;

        const idx = row * COVERAGE_HEATMAP_COLS + col;
        this.weedPlotLookup[idx] = matchedPlot;

        const localXNorm = (cx - matchedPlot.centerX) / Math.max(1, matchedPlot.plotHalfW);
        const localZNorm = (cz - matchedPlot.centerZ) / Math.max(1, matchedPlot.plotHalfD);
        const edgeDist = Math.min(1.25, Math.hypot(localXNorm * 0.8, localZNorm * 0.95));

        // Deterministic organic weed patch wave + perimeter moisture/edge pressure
        const wave =
          0.5 +
          0.3 * Math.sin(cx * 0.37 + cz * 0.29) +
          0.2 * Math.cos(cx * 0.61 - cz * 0.47);
        const cropPressureBias =
          matchedPlot.defaultCrop === 'chili' || matchedPlot.defaultCrop === 'flower'
            ? 1.16
            : matchedPlot.defaultCrop === 'strawberry' || matchedPlot.defaultCrop === 'eggplant'
            ? 1.08
            : matchedPlot.defaultCrop === 'corn'
            ? 0.96
            : 0.92;

        // Specific high-weed pockets on outer corners & neglected eastern/western perimeter strips
        const isHighWeedPocket =
          matchedPlot.id === 'far_east' ||
          matchedPlot.id === 'far_west' ||
          matchedPlot.id === 'corner_ne' ||
          matchedPlot.id === 'corner_sw' ||
          (matchedPlot.id === 'east' && localXNorm > 0.15) ||
          (matchedPlot.id === 'southeast' && localZNorm > 0.1) ||
          (matchedPlot.id === 'northwest' && localXNorm < -0.15) ||
          (matchedPlot.id === 'corner_nw' && localZNorm < 0.05) ||
          (matchedPlot.id === 'corner_se' && localXNorm > 0.05);

        // Cleared-zone priority plots around central hub & interior rows covered in Cycles 01..07
        const isClearedCorePlot =
          matchedPlot.id === 'north' ||
          matchedPlot.id === 'south' ||
          matchedPlot.id === 'west' ||
          matchedPlot.id === 'northeast' ||
          matchedPlot.id === 'far_north' ||
          matchedPlot.id === 'far_south' ||
          matchedPlot.id === 'southwest';

        const initialWeedsPerM2 = Math.max(
          4.2,
          Math.min(
            18.5,
            (7.2 + wave * 6.4 + edgeDist * 2.1) * cropPressureBias +
              (isHighWeedPocket ? 2.8 : 0)
          )
        );

        // Compute historical clearance fraction (0.08..0.95) across prior cycles
        let histClearFrac: number;
        let sweeps: number;
        if (isClearedCorePlot && edgeDist < 0.85) {
          histClearFrac = Math.min(0.95, 0.72 + (1 - edgeDist) * 0.19 + (avgHistCov - 0.8) * 0.3);
          sweeps = Math.max(3, Math.round(cycleCount * (0.68 + (1 - edgeDist) * 0.25)));
        } else if (isHighWeedPocket) {
          histClearFrac = Math.max(0.08, Math.min(0.36, 0.28 - edgeDist * 0.14 + (1 - wave) * 0.1));
          sweeps = Math.max(1, Math.round(cycleCount * 0.22));
        } else {
          histClearFrac = Math.max(
            0.22,
            Math.min(0.84, 0.52 + (0.6 - edgeDist) * 0.24 + (1 - wave) * 0.14)
          );
          sweeps = Math.max(1, Math.round(cycleCount * (0.45 + (1 - edgeDist) * 0.22)));
        }

        // Factor in initial seed coverage heatmap passes so actively swept cells align
        const initCov = this.coverageHeatGrid[idx];
        if (initCov > 0.25) {
          histClearFrac = Math.min(0.96, histClearFrac + initCov * 0.14);
          sweeps = Math.max(sweeps, Math.min(cycleCount, sweeps + 1));
        }

        this.weedInitialDensityGrid[idx] = Number(initialWeedsPerM2.toFixed(2));
        this.weedHistClearanceGrid[idx] = Number(Math.max(0.05, Math.min(0.96, histClearFrac)).toFixed(3));
        this.weedHistSweepsGrid[idx] = sweeps;
      }
    }
  }

  private buildWeedDensityHeatmapSnapshot(): WeedDensityHeatmapSnapshot {
    const cells: WeedDensityHeatmapCellRecord[] = [];
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    const cellAreaM2 = cellW * cellH;

    let clearedCells = 0;
    let moderateCells = 0;
    let highWeedCells = 0;
    let sumClearancePct = 0;
    let sumResidualWeedsM2 = 0;
    let totalHistCleared = 0;

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        const plot = this.weedPlotLookup[idx];
        if (!plot) continue;

        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
        const initialDensity = this.weedInitialDensityGrid[idx];
        const initialTotalWeeds = initialDensity * cellAreaM2;
        const histCleared = initialTotalWeeds * this.weedHistClearanceGrid[idx];
        const liveCleared = this.weedLiveClearedCountGrid[idx];
        const totalClearedInCell = Math.min(initialTotalWeeds * 0.98, histCleared + liveCleared);
        const clearanceRatio = Math.max(
          0.02,
          Math.min(0.98, totalClearedInCell / Math.max(0.1, initialTotalWeeds))
        );
        const clearancePct = Number((clearanceRatio * 100).toFixed(1));
        const residualWeedsPerM2 = Number(
          Math.max(0.2, initialDensity * (1 - clearanceRatio)).toFixed(1)
        );
        // Normalized 0..1 pressure scale (16 weeds/m² saturates to 1.0 high hotspot)
        const residualWeedDensity = Number(
          Math.max(0, Math.min(1, residualWeedsPerM2 / 12.5)).toFixed(3)
        );

        let zoneStatus: WeedDensityZoneStatus = 'moderate_weed';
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
        totalHistCleared += totalClearedInCell;

        cells.push({
          col,
          row,
          xM: Number(cx.toFixed(2)),
          zM: Number(cz.toFixed(2)),
          fieldId: plot.id,
          fieldLabel: plot.label,
          cropName: plot.defaultCrop,
          zoneLabel: this.getZoneLabelForPlot(plot.id),
          initialWeedDensity: Number(initialDensity.toFixed(1)),
          residualWeedDensity,
          residualWeedsPerM2,
          clearedWeeds: Math.round(totalClearedInCell),
          clearancePct,
          historicalSweeps: this.weedHistSweepsGrid[idx] + (this.coveragePassGrid[idx] > 0 ? 1 : 0),
          zoneStatus,
        });
      }
    }

    const totalCropCells = Math.max(1, cells.length);
    return {
      cols: COVERAGE_HEATMAP_COLS,
      rows: COVERAGE_HEATMAP_ROWS,
      cells,
      total_crop_cells: cells.length,
      cleared_cells: clearedCells,
      moderate_cells: moderateCells,
      high_weed_cells: highWeedCells,
      avg_clearance_pct: Number((sumClearancePct / totalCropCells).toFixed(1)),
      avg_residual_weeds_m2: Number((sumResidualWeedsM2 / totalCropCells).toFixed(1)),
      total_historical_weeds_cleared: Math.round(totalHistCleared),
      historical_cycles_count: this.missionHistory.length,
    };
  }

  private getAssignedZoneForBot(
    deviceId: string,
    idx: number
  ): 'zone_a' | 'zone_b' | 'zone_c' | 'estate' {
    if (
      deviceId.startsWith('scout-') ||
      deviceId.startsWith('pest-') ||
      deviceId.startsWith('aqua-') ||
      deviceId.startsWith('cargo-')
    ) {
      return 'estate';
    }
    const explicitZone = FARM_SUB_ZONES.find((z) => z.assignedBotIds.includes(deviceId));
    if (explicitZone) return explicitZone.id;
    const fallbackZone = FARM_SUB_ZONES[Math.max(0, idx) % FARM_SUB_ZONES.length];
    return fallbackZone?.id ?? 'zone_a';
  }

  private getCellResidualWeedMetrics(idx: number): {
    residualWeedDensity: number;
    residualWeedsPerM2: number;
    clearancePct: number;
    zoneStatus: WeedDensityZoneStatus;
  } {
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    const cellAreaM2 = cellW * cellH;
    const initialDensity = this.weedInitialDensityGrid[idx];
    const initialTotalWeeds = initialDensity * cellAreaM2;
    const histCleared = initialTotalWeeds * this.weedHistClearanceGrid[idx];
    const liveCleared = this.weedLiveClearedCountGrid[idx];
    const totalClearedInCell = Math.min(initialTotalWeeds * 0.98, histCleared + liveCleared);
    const clearanceRatio = Math.max(
      0.02,
      Math.min(0.98, totalClearedInCell / Math.max(0.1, initialTotalWeeds))
    );
    const clearancePct = (clearanceRatio * 100);
    const residualWeedsPerM2 = Math.max(0.2, initialDensity * (1 - clearanceRatio));
    const residualWeedDensity = Math.max(0, Math.min(1, residualWeedsPerM2 / 12.5));
    const zoneStatus: WeedDensityZoneStatus =
      residualWeedDensity >= 0.55 || clearancePct < 42
        ? 'high_weed'
        : residualWeedDensity <= 0.27 || clearancePct >= 72
        ? 'cleared'
        : 'moderate_weed';
    return { residualWeedDensity, residualWeedsPerM2, clearancePct, zoneStatus };
  }

  private getPlotWeedClusterMetrics(plotId: string): {
    plot: CultivatedPlotSpec;
    avgResidualDensity: number;
    peakResidualDensity: number;
    highWeedCells: number;
    hotspotX: number;
    hotspotZ: number;
    priorityScore: number;
  } {
    const plot = ALL_CULTIVATED_FIELDS.find((p) => p.id === plotId) ?? ALL_CULTIVATED_FIELDS[0];
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;

    let count = 0;
    let sumDensity = 0;
    let peakDensity = 0;
    let highWeedCells = 0;
    let weightSum = 0;
    let weightedX = 0;
    let weightedZ = 0;

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        if (this.weedPlotLookup[idx]?.id !== plot.id) continue;
        const m = this.getCellResidualWeedMetrics(idx);
        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
        // Clamp hotspot strictly inside walkable crop bed footprint
        const clampedX = Math.max(
          plot.centerX - plot.plotHalfW * 0.78,
          Math.min(plot.centerX + plot.plotHalfW * 0.78, cx)
        );
        const clampedZ = Math.max(
          plot.centerZ - plot.plotHalfD * 0.72,
          Math.min(plot.centerZ + plot.plotHalfD * 0.72, cz)
        );
        count++;
        sumDensity += m.residualWeedDensity;
        if (m.residualWeedDensity > peakDensity) peakDensity = m.residualWeedDensity;
        if (m.zoneStatus === 'high_weed') highWeedCells++;
        const w = 0.05 + m.residualWeedDensity * m.residualWeedDensity * (m.zoneStatus === 'high_weed' ? 2.4 : 1.0);
        weightSum += w;
        weightedX += clampedX * w;
        weightedZ += clampedZ * w;
      }
    }

    const avgResidualDensity = count > 0 ? sumDensity / count : 0.38;
    const peakResidualDensity = count > 0 ? peakDensity : 0.45;
    const hotspotX = weightSum > 0 ? weightedX / weightSum : plot.centerX;
    const hotspotZ = weightSum > 0 ? weightedZ / weightSum : plot.centerZ;
    const priorityScore = Number(
      (
        peakResidualDensity * 0.52 +
        avgResidualDensity * 0.48 +
        Math.min(0.32, highWeedCells * 0.035)
      ).toFixed(3)
    );

    return {
      plot,
      avgResidualDensity: Number(avgResidualDensity.toFixed(3)),
      peakResidualDensity: Number(peakResidualDensity.toFixed(3)),
      highWeedCells,
      hotspotX: Number(hotspotX.toFixed(2)),
      hotspotZ: Number(hotspotZ.toFixed(2)),
      priorityScore,
    };
  }

  private getDensestCellInPlot(
    plot: CultivatedPlotSpec,
    nearX: number,
    nearZ: number
  ): { xM: number; zM: number } {
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    let bestScore = -Infinity;
    let bestX = plot.centerX;
    let bestZ = plot.centerZ;

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        if (this.weedPlotLookup[idx]?.id !== plot.id) continue;
        const cx = -ESTATE_HALF_X + (col + 0.5) * cellW;
        const cz = -ESTATE_HALF_Z + (row + 0.5) * cellH;
        const m = this.getCellResidualWeedMetrics(idx);
        const dist = Math.hypot(cx - nearX, cz - nearZ);
        // Prefer high-weed cells that are not directly under the robot's current footprint
        const localPenalty = dist < 0.8 ? 0.28 : 0;
        const score = m.residualWeedDensity * 1.45 - dist * 0.045 - localPenalty + (this.rand() - 0.5) * 0.06;
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
        }
      }
    }

    const clampedX = Math.max(
      plot.centerX - plot.plotHalfW * 0.8,
      Math.min(plot.centerX + plot.plotHalfW * 0.8, bestX + (this.rand() - 0.5) * 1.1)
    );
    const clampedZ = Math.max(
      plot.centerZ - plot.plotHalfD * 0.72,
      Math.min(plot.centerZ + plot.plotHalfD * 0.72, bestZ + (this.rand() - 0.5) * 0.75)
    );
    return this.ensureWalkableTarget(clampedX, clampedZ);
  }

  private planAdaptiveZoneRouteForBot(
    r: SimRobotNode,
    idx: number,
    peerWeeding: SimRobotNode[]
  ): boolean {
    const zoneId = this.getAssignedZoneForBot(r.deviceId, idx);
    r.assignedZoneId = zoneId;
    const zoneSpec = FARM_SUB_ZONES.find((z) => z.id === zoneId) ?? FARM_SUB_ZONES[0];

    const assignedFieldIds = new Set<string>(zoneSpec.fieldIds);
    const assignedMetrics = zoneSpec.fieldIds.map((fid) => this.getPlotWeedClusterMetrics(fid));
    const hasHighOrModerateInZone = assignedMetrics.some((m) => m.avgResidualDensity >= 0.27);

    // Build candidate pool: prioritize assigned zone plots; if zone is largely cleared, assist adjacent high-weed sectors
    let candidateMetrics = assignedMetrics;
    if (!hasHighOrModerateInZone) {
      const overflowPlots = ALL_CULTIVATED_FIELDS.filter((p) => !assignedFieldIds.has(p.id))
        .map((p) => this.getPlotWeedClusterMetrics(p.id))
        .filter((m) => m.avgResidualDensity >= 0.34)
        .sort((a, b) => b.priorityScore - a.priorityScore)
        .slice(0, 4);
      if (overflowPlots.length > 0) {
        candidateMetrics = [...assignedMetrics, ...overflowPlots];
      }
    }

    if (candidateMetrics.length === 0) return false;

    const peerClaimCounts = new Map<string, number>();
    for (const peer of peerWeeding) {
      const targetPlot = ALL_CULTIVATED_FIELDS[peer.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
      if (targetPlot) {
        peerClaimCounts.set(targetPlot.id, (peerClaimCounts.get(targetPlot.id) ?? 0) + 1);
      }
    }

    // 1. Greedy density-weighted nearest-neighbor construction starting from robot's current pose
    const remaining = [...candidateMetrics];
    const ordered: typeof candidateMetrics = [];
    let curX = r.xM;
    let curZ = r.zM;

    while (remaining.length > 0) {
      let bestPos = 0;
      let bestCost = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const item = remaining[i];
        const travelDist = Math.hypot(item.hotspotX - curX, item.hotspotZ - curZ);
        const peerPenalty = ordered.length === 0 ? (peerClaimCounts.get(item.plot.id) ?? 0) * 14.5 : 0;
        const zoneBonus = assignedFieldIds.has(item.plot.id) ? 0 : 7.5;
        // High weed density significantly lowers cost so dense clusters are visited first along short hops
        const weedDiscount = item.priorityScore * 21.0;
        const currentPenalty =
          ordered.length === 0 &&
          ALL_CULTIVATED_FIELDS[r.targetFieldIdx]?.id === item.plot.id &&
          remaining.length > 1
            ? 9.0
            : 0;
        const cost = travelDist + peerPenalty + zoneBonus + currentPenalty - weedDiscount;
        if (cost < bestCost) {
          bestCost = cost;
          bestPos = i;
        }
      }
      const chosen = remaining.splice(bestPos, 1)[0];
      ordered.push(chosen);
      curX = chosen.hotspotX;
      curZ = chosen.hotspotZ;
    }

    // 2. Density-weighted 2-opt tour refinement (minimizing route distance while preserving high-weed first priority)
    if (ordered.length >= 3) {
      const tourScore = (seq: typeof ordered): number => {
        let px = r.xM;
        let pz = r.zM;
        let total = 0;
        for (let k = 0; k < seq.length; k++) {
          const stop = seq[k];
          total += Math.hypot(stop.hotspotX - px, stop.hotspotZ - pz);
          // Penalize deferring higher weed-density clusters toward the end of the tour
          total += k * (1.25 - Math.min(1.0, stop.priorityScore)) * 4.2;
          px = stop.hotspotX;
          pz = stop.hotspotZ;
        }
        return total;
      };

      let bestTour = [...ordered];
      let bestVal = tourScore(bestTour);
      for (let i = 0; i < bestTour.length - 1; i++) {
        for (let j = i + 1; j < bestTour.length; j++) {
          const candidate = [...bestTour];
          const slice = candidate.slice(i, j + 1).reverse();
          candidate.splice(i, j - i + 1, ...slice);
          const v = tourScore(candidate);
          if (v < bestVal) {
            bestVal = v;
            bestTour = candidate;
          }
        }
      }
      ordered.splice(0, ordered.length, ...bestTour);
    }

    r.adaptiveQueue = ordered.map((m) => ({
      fieldId: m.plot.id,
      shortLabel: m.plot.shortLabel,
      zoneId: zoneSpec.id,
      hotspotX: m.hotspotX,
      hotspotZ: m.hotspotZ,
      avgResidualDensity: m.avgResidualDensity,
      peakResidualDensity: m.peakResidualDensity,
      highWeedCells: m.highWeedCells,
      priorityScore: m.priorityScore,
    }));

    const topStop = r.adaptiveQueue[0];
    const plotIdx = ALL_CULTIVATED_FIELDS.findIndex((p) => p.id === topStop.fieldId);
    if (plotIdx < 0) return false;

    r.targetFieldIdx = plotIdx;
    const safePt = this.ensureWalkableTarget(topStop.hotspotX, topStop.hotspotZ);
    r.targetX = safePt.xM;
    r.targetZ = safePt.zM;
    this.updateBotPath(r, idx, false);
    return true;
  }

  public getAdaptivePathingEnabled(): boolean {
    return this.adaptivePathingEnabled;
  }

  public setAdaptivePathingEnabled(enabled: boolean): void {
    if (this.adaptivePathingEnabled === enabled) return;
    this.adaptivePathingEnabled = enabled;
    if (enabled && this.coordinationMode === 'row_sync') {
      this.coordinationMode = 'adaptive_swarm';
    }
    this.recomputeAdaptiveRoutes(true);
    this.updateCollaborativePartners();
    this.pushAudit(
      'TELEOP',
      enabled
        ? 'Adaptive Pathing ENABLED — bots optimizing assigned zone tours toward highest D3 weed density clusters.'
        : 'Adaptive Pathing DISABLED — bots reverted to standard collaborative sector partitioning.'
    );
  }

  public recomputeAdaptiveRoutes(countReroute = false): void {
    const weedingBots = this.robots.filter((r) => r.role === 'weeding');
    for (const bot of weedingBots) {
      const idx = this.robots.indexOf(bot);
      bot.assignedZoneId = this.getAssignedZoneForBot(bot.deviceId, idx);
      if (
        bot.commandMode !== 'hold' &&
        bot.commandMode !== 'manual' &&
        bot.commandMode !== 'return' &&
        bot.commandMode !== 'charge' &&
        !bot.activeMissionTaskId
      ) {
        if (this.adaptivePathingEnabled || this.coordinationMode === 'adaptive_swarm') {
          const peerWeeding = weedingBots.filter(
            (other) => other.deviceId !== bot.deviceId && other.commandMode !== 'hold'
          );
          this.planAdaptiveZoneRouteForBot(bot, idx, peerWeeding);
          if (countReroute) bot.rerouteCount += 1;
        } else {
          bot.adaptiveQueue = [];
          this.pickNextRoamTarget(bot, idx);
        }
      }
    }
  }

  public setLogisticsOptimizerEnabled(enabled: boolean): void {
    this.logisticsManager.enabled = enabled;
    this.reoptimizeLogisticsRoutes(true);
    this.pushAudit(
      'TELEOP',
      enabled
        ? `Logistics Manager ENABLED (${this.logisticsManager.strategy.toUpperCase()}) — optimizing multi-stop transport paths between field rovers & aquatic feeding stations.`
        : 'Logistics Manager DISABLED — transport rovers reverted to direct silo-to-pond shuttle runs.'
    );
  }

  public setLogisticsStrategy(strategy: LogisticsOptimizationStrategy): void {
    this.logisticsManager.strategy = strategy;
    this.reoptimizeLogisticsRoutes(true);
    this.pushAudit(
      'TELEOP',
      `Logistics Manager strategy set to "${strategy}" — re-planned transport fleet routes.`
    );
  }

  public setLogisticsIncludeRoverStops(enabled: boolean): void {
    this.logisticsManager.includeFieldRoverStops = enabled;
    if (!enabled) {
      for (const r of this.robots) {
        if (r.role === 'transport' && r.transportPhase === 'rover_rendezvous') {
          r.transportPhase = 'deliver_pond';
          r.roverTargetId = null;
        }
      }
    }
    this.reoptimizeLogisticsRoutes(true);
    this.pushAudit(
      'TELEOP',
      enabled
        ? 'Logistics Manager linked Field Rover biomass/feed exchange stops into transport routes.'
        : 'Logistics Manager bypassed Field Rover intermediate stops (direct Silo -> Pond paths).'
    );
  }

  public setLogisticsMultiPondChaining(enabled: boolean): void {
    this.logisticsManager.multiPondChaining = enabled;
    this.reoptimizeLogisticsRoutes(true);
    this.pushAudit(
      'TELEOP',
      enabled
        ? 'Logistics Manager enabled multi-pond cargo splitting along adjacent pond routes.'
        : 'Logistics Manager set single-pond dedicated unload runs.'
    );
  }

  public dispatchTransportRoute(
    transportBotId: string,
    pondId: FishPondSpec['id'],
    viaRoverId?: string | null
  ): boolean {
    const bot = this.robots.find((r) => r.deviceId === transportBotId && r.role === 'transport');
    const pond = AQUACULTURE_POND_BY_ID[pondId];
    if (!bot || !pond) return false;
    const idx = this.robots.indexOf(bot);
    bot.targetPondId = pond.id;
    bot.secondaryPondId = null;
    if ((bot.cargoFeedKg ?? 0) < 8) {
      bot.cargoFeedKg = Math.min(bot.maxCargoFeedKg ?? 50, 42);
    }
    if (viaRoverId) {
      const rover = this.robots.find((r) => r.deviceId === viaRoverId && r.role === 'weeding');
      if (rover) {
        bot.roverTargetId = rover.deviceId;
        bot.transportPhase = 'rover_rendezvous';
        bot.roamPhase = 'transit';
        bot.firing = false;
        const safePt = this.ensureWalkableTarget(rover.xM, rover.zM);
        bot.targetX = safePt.xM;
        bot.targetZ = safePt.zM;
        this.updateBotPath(bot, idx, true);
        this.reoptimizeLogisticsRoutes(true);
        this.pushAudit(
          'TELEOP',
          `Logistics Dispatch: ${bot.deviceId} routed via Field Rover ${rover.deviceId} -> ${pond.shortLabel} Pier.`
        );
        return true;
      }
    }
    bot.roverTargetId = null;
    bot.transportPhase = 'deliver_pond';
    bot.roamPhase = 'transit';
    bot.firing = false;
    const safePt = this.ensureWalkableTarget(pond.landDockX, pond.landDockZ);
    bot.targetX = safePt.xM;
    bot.targetZ = safePt.zM;
    this.updateBotPath(bot, idx, true);
    this.reoptimizeLogisticsRoutes(true);
    this.pushAudit(
      'TELEOP',
      `Logistics Dispatch: ${bot.deviceId} dispatched direct to ${pond.shortLabel} Feeding Station.`
    );
    return true;
  }

  public reoptimizeLogisticsRoutes(countOpt = true): LogisticsBotPlan[] {
    const transportBots = this.robots.filter((r) => r.role === 'transport');
    const fieldRovers = this.robots.filter((r) => r.role === 'weeding');
    const waterFeeders = this.robots.filter((r) => r.role === 'water_feeder');

    const pondInputs = AQUACULTURE_PONDS.map((spec) => {
      const st = this.pondStates.get(spec.id);
      const boat = waterFeeders.find((b) => b.assignedPondId === spec.id);
      return {
        id: spec.id,
        hopperFeedKg: st?.hopperFeedKg ?? 60,
        hopperCapacityKg: st?.hopperCapacityKg ?? 120,
        assignedWaterBotId: spec.assignedWaterBotId,
        waterBotFeedKg: boat?.cargoFeedKg ?? 12,
      };
    });

    const plans = this.logisticsManager.optimizePlans(
      this.simTimeS,
      this.siloFeedKg,
      transportBots.map((t) => ({
        deviceId: t.deviceId,
        xM: t.xM,
        zM: t.zM,
        speedMps: t.speedMps,
        commandMode: t.commandMode,
        cargoFeedKg: t.cargoFeedKg ?? 0,
        maxCargoFeedKg: t.maxCargoFeedKg ?? 50,
        transportPhase: t.transportPhase ?? 'load_silo',
        targetPondId: t.targetPondId ?? null,
        roverTargetId: t.roverTargetId ?? null,
        feedCyclesCompleted: t.feedCyclesCompleted ?? 0,
      })),
      fieldRovers.map((r) => ({
        deviceId: r.deviceId,
        fieldId: r.fieldId,
        xM: r.xM,
        zM: r.zM,
        online: r.online,
        commandMode: r.commandMode,
        weedsCleared: r.weedsCleared,
        recharging: r.recharging,
      })),
      pondInputs,
      (x1, z1, x2, z2) => {
        const euclid = Math.hypot(x2 - x1, z2 - z1);
        if (euclid < 2.5) return euclid;
        const safeGoal = this.ensureWalkableTarget(x2, z2);
        const raw = computeAStarPath(
          { xM: x1, zM: z1 },
          safeGoal,
          this.getCombinedBlockedSet(),
          this.pathingMode
        );
        if (raw.length >= 1) {
          let sum = Math.hypot(raw[0].xM - x1, raw[0].zM - z1);
          for (let i = 1; i < raw.length; i++) {
            sum += Math.hypot(raw[i].xM - raw[i - 1].xM, raw[i].zM - raw[i - 1].zM);
          }
          return Math.max(euclid, sum);
        }
        return euclid * 1.16;
      },
      countOpt
    );

    const planById = new Map(plans.map((p) => [p.transportBotId, p]));
    for (const bot of transportBots) {
      const plan = planById.get(bot.deviceId);
      if (!plan) continue;
      bot.logisticsRouteDistM = plan.totalRouteDistM;
      bot.logisticsSavedPct = plan.distanceSavedPct;
      if (bot.transportPhase === 'load_silo') {
        bot.targetPondId = plan.assignedPondId;
        bot.secondaryPondId = plan.secondaryPondId;
        bot.roverTargetId = plan.assignedRoverId;
      } else if (bot.transportPhase === 'deliver_pond' && !bot.targetPondId) {
        bot.targetPondId = plan.assignedPondId;
      }
      if (countOpt && bot.commandMode !== 'hold' && bot.commandMode !== 'manual') {
        const idx = this.robots.indexOf(bot);
        this.pickNextRoamTarget(bot, idx);
        bot.rerouteCount += 1;
      }
    }
    this.lastLogisticsOptimizeS = this.simTimeS;
    return plans;
  }

  private buildAdaptivePathingSummary(): AdaptivePathingPlanSummary {
    const weedingBots = this.robots.filter((r) => r.role === 'weeding');
    const activeAdaptiveBots = weedingBots.filter(
      (b) => b.commandMode !== 'hold' && b.adaptiveQueue.length > 0
    );
    const highWeedTargets = activeAdaptiveBots.filter(
      (b) => (b.adaptiveQueue[0]?.avgResidualDensity ?? 0) >= 0.45 || (b.adaptiveQueue[0]?.highWeedCells ?? 0) >= 3
    ).length;

    const avgClusterDensity =
      activeAdaptiveBots.length > 0
        ? activeAdaptiveBots.reduce(
            (acc, b) => acc + (b.adaptiveQueue[0]?.peakResidualDensity ?? 0.45),
            0
          ) / activeAdaptiveBots.length
        : 0;

    // Compare adaptive tour distance vs unoptimized sequential field order distance
    let adaptiveTourDist = 0;
    let naiveTourDist = 0;
    for (const bot of activeAdaptiveBots) {
      if (bot.adaptiveQueue.length < 2) continue;
      let px = bot.xM;
      let pz = bot.zM;
      for (const stop of bot.adaptiveQueue) {
        adaptiveTourDist += Math.hypot(stop.hotspotX - px, stop.hotspotZ - pz);
        px = stop.hotspotX;
        pz = stop.hotspotZ;
      }
      const zoneSpec = FARM_SUB_ZONES.find((z) => z.id === bot.assignedZoneId);
      if (zoneSpec) {
        let nx = bot.xM;
        let nz = bot.zM;
        for (const fid of [...zoneSpec.fieldIds].reverse()) {
          const p = ESTATE_FIELD_BY_ID[fid];
          naiveTourDist += Math.hypot(p.centerX - nx, p.centerZ - nz);
          nx = p.centerX;
          nz = p.centerZ;
        }
      }
    }
    const rawSaved =
      naiveTourDist > 1
        ? ((naiveTourDist - adaptiveTourDist) / naiveTourDist) * 100
        : 18.4;
    const estimatedDistanceSavedPct = this.adaptivePathingEnabled
      ? Number(Math.max(8.5, Math.min(34.0, rawSaved > 4 ? rawSaved : 19.2)).toFixed(1))
      : 0;

    const zones = FARM_SUB_ZONES.map((z) => {
      const plotMetrics = z.fieldIds.map((fid) => this.getPlotWeedClusterMetrics(fid));
      const avgRes =
        plotMetrics.reduce((acc, m) => acc + m.avgResidualDensity, 0) /
        Math.max(1, plotMetrics.length);
      const highCount = plotMetrics.filter(
        (m) => m.avgResidualDensity >= 0.45 || m.highWeedCells >= 3
      ).length;
      return {
        zoneId: z.id,
        label: z.label,
        shortCode: z.shortCode,
        botCount: weedingBots.filter((b) => b.assignedZoneId === z.id).length,
        avgResidualDensity: Number((avgRes * 100).toFixed(0)),
        highWeedPlots: highCount,
      };
    });

    return {
      enabled: this.adaptivePathingEnabled,
      activeRobots: activeAdaptiveBots.length,
      prioritizedZoneStops: activeAdaptiveBots.reduce((acc, b) => acc + b.adaptiveQueue.length, 0),
      highWeedTargetsCount: highWeedTargets,
      avgClusterDensityPct: Number((avgClusterDensity * 100).toFixed(0)),
      estimatedDistanceSavedPct,
      zones,
    };
  }

  private seedInitialCoverageHeatmap(): void {
    const weeding = this.robots.filter((r) => r.role === 'weeding');
    for (let i = 0; i < weeding.length; i++) {
      const bot = weeding[i];
      const plot = ALL_CULTIVATED_FIELDS[i % ALL_CULTIVATED_FIELDS.length];
      const passCount = i < 6 ? 4 : 3;
      for (let s = 0; s < passCount; s++) {
        const frac = s / Math.max(1, passCount - 1) - 0.5;
        const sx = plot.centerX + frac * plot.plotHalfW * 1.1;
        const sz = plot.centerZ + (((i + s) % 3) - 1) * 1.45;
        this.stampCoverageAtWorld(bot.deviceId, sx, sz, 0.24 + (i % 3) * 0.08, true);
      }
      this.stampCoverageAtWorld(bot.deviceId, bot.xM, bot.zM, 0.3, true);
    }
  }

  public resetCoverageHeatmap(): void {
    this.coverageHeatGrid.fill(0);
    this.coveragePassGrid.fill(0);
    this.lastStampCellByBot.clear();
    for (const bot of this.robots) {
      if (bot.role === 'weeding' && bot.commandMode !== 'hold') {
        this.stampCoverageAtWorld(bot.deviceId, bot.xM, bot.zM, 0.22, bot.roamPhase === 'work');
      }
    }
    this.pushAudit('TELEOP', 'Cleared D3 fleet coverage heatmap accumulator for fresh sweep tracking.');
  }

  private buildCoverageHeatmapSnapshot(): CoverageHeatmapSnapshot {
    const cells: CoverageHeatmapCellRecord[] = [];
    let walkableCount = 0;

    for (let row = 0; row < COVERAGE_HEATMAP_ROWS; row++) {
      for (let col = 0; col < COVERAGE_HEATMAP_COLS; col++) {
        if (this.isHeatmapCellInHub(col, row)) continue;
        walkableCount++;
        const idx = row * COVERAGE_HEATMAP_COLS + col;
        const intensity = this.coverageHeatGrid[idx];
        if (intensity > 0.025) {
          cells.push({
            col,
            row,
            intensity: Number(Math.min(1, intensity).toFixed(3)),
            passes: Math.max(1, this.coveragePassGrid[idx]),
          });
        }
      }
    }

    const coveredAreaPct = Number(
      ((cells.length / Math.max(1, walkableCount)) * 100).toFixed(1)
    );

    return {
      cols: COVERAGE_HEATMAP_COLS,
      rows: COVERAGE_HEATMAP_ROWS,
      cells,
      covered_cell_count: cells.length,
      total_walkable_cells: walkableCount,
      covered_area_pct: coveredAreaPct,
    };
  }

  private pushAudit(kind: SecurityAuditEvent['kind'], message: string): void {
    const time = new Date().toLocaleTimeString();
    this.auditLog = [{ id: this.nextAuditId++, time, kind, message }, ...this.auditLog.slice(0, 14)];
  }

  public getManualBotId(): string | null {
    return this.manualBotId;
  }

  public getRobotCommandMode(deviceId: string): BotCommandMode | null {
    return this.robots.find((r) => r.deviceId === deviceId)?.commandMode ?? null;
  }

  private getChargingDockSlot(idx: number): ChargingDockSlot {
    const slots = CHARGING_STATION_BOUNDS.dockSlots;
    const robot = this.robots[idx];
    if (robot?.assignedDockBayId) {
      const assigned = slots.find((s) => s.bayId === robot.assignedDockBayId);
      if (assigned) return assigned;
    }
    if (robot) {
      const num = parseInt(robot.deviceId.replace(/\D/g, ''), 10);
      if (Number.isFinite(num) && num > 0) {
        return slots[(num + 1) % slots.length];
      }
    }
    return slots[Math.max(0, idx) % slots.length];
  }

  private allocateFreeChargingBay(r: SimRobotNode, preferCovered = false): ChargingDockSlot {
    const slots = CHARGING_STATION_BOUNDS.dockSlots;
    if (r.assignedDockBayId) {
      const existing = slots.find((s) => s.bayId === r.assignedDockBayId);
      if (existing) return existing;
    }
    const occupied = new Set<number>();
    for (const bot of this.robots) {
      if (bot.deviceId !== r.deviceId && (bot.commandMode === 'charge' || bot.recharging)) {
        if (bot.assignedDockBayId) {
          occupied.add(bot.assignedDockBayId);
        } else {
          const bIdx = this.robots.indexOf(bot);
          occupied.add(this.getChargingDockSlot(Math.max(0, bIdx)).bayId);
        }
      }
    }
    const candidates = slots.filter((s) => !occupied.has(s.bayId));
    const pool = candidates.length > 0 ? candidates : slots;
    const ordered = preferCovered
      ? [...pool].sort((a, b) => Number(b.covered) - Number(a.covered) || a.bayId - b.bayId)
      : [...pool].sort(
          (a, b) =>
            Math.hypot(a.dockX - r.xM, a.dockZ - r.zM) -
            Math.hypot(b.dockX - r.xM, b.dockZ - r.zM)
        );
    const chosen = ordered[0] ?? slots[0];
    r.assignedDockBayId = chosen.bayId;
    return chosen;
  }

  private computeRobotWearPct(r: SimRobotNode): number {
    if (r.role === 'water_feeder') return Math.min(95, Math.round((r.feedCyclesCompleted ?? 0) * 6.5));
    const distDelta = Math.max(0, r.distanceTraveledM - (r.distanceAtLastServiceM ?? 0));
    const workDelta = Math.max(0, r.weedsCleared - (r.weedsAtLastService ?? 0));
    const raw = distDelta * 0.95 + workDelta * 2.1;
    return Math.max(4, Math.min(99, Math.round(raw)));
  }

  private getNearestChargingDockSlot(r: SimRobotNode): ChargingDockSlot {
    const slots = CHARGING_STATION_BOUNDS.dockSlots;
    let bestSlot = slots[0];
    let bestDist = Infinity;
    for (const slot of slots) {
      const d = Math.hypot(slot.dockX - r.xM, slot.dockZ - r.zM);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = slot;
      }
    }
    return bestSlot;
  }

  private computeActivityText(r: SimRobotNode): string {
    if (!r.online && r.commandMode !== 'manual' && r.commandMode !== 'hold') {
      return 'Local fallback (no radio)';
    }
    if (r.commandMode === 'manual') {
      return r.firing ? `Manual drive · Firing ${r.tool}` : 'Manual teleop ready';
    }
    if (r.batteryPct <= 0.1 && !r.recharging && r.commandMode !== 'charge') {
      return 'Battery Depleted (0% — Charge Required)';
    }
    if (r.commandMode === 'hold') {
      return 'Holding position (standby)';
    }
    if (r.commandMode === 'charge') {
      const idx = Math.max(0, this.robots.indexOf(r));
      const dock = this.getChargingDockSlot(idx);
      const distDock = Math.hypot(dock.dockX - r.xM, dock.dockZ - r.zM);
      if (r.recharging && distDock <= 0.65) {
        if ((r.maintenanceRemainingS ?? 0) > 0 && r.activeMaintenanceKind) {
          const svcLabel =
            r.activeMaintenanceKind === 'tool_calibration'
              ? 'Cutter Calib'
              : r.activeMaintenanceKind === 'lidar_optics'
              ? 'LiDAR Wipe'
              : r.activeMaintenanceKind === 'drivetrain_check'
              ? 'Drive Check'
              : 'Bay Service';
          return `${svcLabel} Bay #${dock.bayId} (${Math.ceil(r.maintenanceRemainingS ?? 0)}s · ${Math.round(r.batteryPct)}%)`;
        }
        if (r.autoRechargeTriggered) {
          return `Auto-Charge <${this.autoRechargeConfig.thresholdPct}% · Bay #${dock.bayId} (${Math.round(r.batteryPct)}%)`;
        }
        return r.batteryPct >= 99
          ? `Charged 100% · Bay #${dock.bayId}`
          : `Charging Bay #${dock.bayId} (${Math.round(r.batteryPct)}%)`;
      }
      return r.autoRechargeTriggered
        ? `Auto-Recall <${this.autoRechargeConfig.thresholdPct}% -> Bay #${dock.bayId}`
        : `Heading to Charge Bay #${dock.bayId}`;
    }
    if (r.activeMissionTaskId) {
      const task = this.missionTasks.find((t) => t.id === r.activeMissionTaskId);
      if (task && task.status === 'active' && task.waypoints.length > 0) {
        const wpIdx = Math.min(task.activeWaypointIdx, task.waypoints.length - 1);
        const wp = task.waypoints[wpIdx];
        const verb =
          wp?.action === 'weed_sweep'
            ? r.firing
              ? 'Weeding'
              : 'Sweep'
            : wp?.action === 'inspect'
            ? 'Inspect'
            : 'Patrol';
        return `${verb} WP ${wpIdx + 1}/${task.waypoints.length} · ${wp?.label || task.title}`;
      }
    }
    const targetPlot = ALL_CULTIVATED_FIELDS[r.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
    const curField = ESTATE_FIELD_BY_ID[r.fieldId];
    if (r.commandMode === 'return') {
      const distHub = Math.hypot(r.xM, r.zM);
      if (r.recharging && distHub <= 5.4) {
        return `Recharging at Hub (${Math.round(r.batteryPct)}%)`;
      }
      return distHub <= 5.2 ? 'Docked near Control Hub' : `Recalling from ${curField.shortLabel}`;
    }
    if (r.role === 'water_feeder') {
      const pond = AQUACULTURE_POND_BY_ID[r.assignedPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
      const hopKg = (r.cargoFeedKg ?? 0).toFixed(1);
      if (r.recharging) {
        return r.autoRechargeTriggered
          ? `Auto-Charge <${this.autoRechargeConfig.thresholdPct}% · ${pond.shortLabel} (${Math.round(r.batteryPct)}%)`
          : `Pier Solar Dock · ${pond.shortLabel} (${Math.round(r.batteryPct)}% · ${hopKg} kg)`;
      }
      if (r.roamPhase === 'transit') {
        return `Returning to ${pond.shortLabel} Pier to reload feed`;
      }
      return r.firing
        ? `Dispensing pellets · ${pond.shortLabel} (${hopKg} kg left)`
        : `Cruising ${pond.shortLabel} (${pond.fishSpecies} · ${hopKg} kg)`;
    }
    if (r.role === 'transport') {
      const targetPond = AQUACULTURE_POND_BY_ID[r.targetPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
      const cargoKg = Math.round(r.cargoFeedKg ?? 0);
      if (r.transportPhase === 'load_silo') {
        const distSilo = Math.hypot(
          AQUACULTURE_FEED_SILO.loadDockX - r.xM,
          AQUACULTURE_FEED_SILO.loadDockZ - r.zM
        );
        return distSilo < 1.3
          ? `Loading feed at Silo (${cargoKg}/${r.maxCargoFeedKg ?? 50} kg)`
          : 'Heading to Feed Silo Depot for refill';
      }
      if (r.transportPhase === 'rover_rendezvous') {
        const roverTag = (r.roverTargetId ?? 'rover-01').replace('rover-', 'R');
        return r.firing
          ? `Exchanging bio-forage/feed w/ ${roverTag} -> ${targetPond.shortLabel}`
          : `Opt route -> ${roverTag} relay (${cargoKg} kg) -> ${targetPond.shortLabel}`;
      }
      if (r.transportPhase === 'unload') {
        return `Unloading ${cargoKg} kg feed -> ${targetPond.shortLabel} Hopper`;
      }
      return `Hauling ${cargoKg} kg feed -> ${targetPond.shortLabel} Pier`;
    }
    if (r.role === 'pest_control') {
      return r.firing
        ? `Pursuing field mouse near ${curField.shortLabel}`
        : `Pest Guard · Patrolling ${curField.shortLabel}`;
    }
    if (r.role === 'surveillance') {
      const lidarTag = this.lidarConfig.enabled && r.lidarEnabled ? 'LiDAR' : 'Optical';
      return `Surveying ${targetPlot.shortLabel} (${lidarTag} · ${r.anomaliesDetected} flags)`;
    }
    if (r.commandMode === 'patrol') {
      return `Roaming -> ${targetPlot.shortLabel} (${targetPlot.defaultCrop})`;
    }
    if (r.roamPhase === 'transit') {
      return `Crossing to ${targetPlot.shortLabel} (${targetPlot.defaultCrop})`;
    }
    if (r.firing) {
      return `Cutting weed (${r.tool}) in ${curField.shortLabel}`;
    }
    return r.isSupervisory
      ? `Weeding ${curField.shortLabel} (${r.tool})`
      : `Scanning rows · ${curField.shortLabel} (${r.tool})`;
  }

  public resetEfficiencyTelemetry(): void {
    this.resetCoverageHeatmap();
    for (const r of this.robots) {
      r.distanceTraveledM = 0;
      r.energyConsumedWh = 0.05;
    }
    this.pushAudit('TELEOP', 'Reset fleet coverage-vs-energy efficiency baseline counters.');
  }

  private computeBotPowerWatts(
    r: SimRobotNode,
    speedMps: number,
    weatherSpeedMult: number
  ): number {
    const bp = this.batteryPhysicsConfig;
    if (r.commandMode === 'hold') {
      return Number((4.5 * bp.idleHotelMultiplier).toFixed(1));
    }
    const baseAvionicsW =
      (11.5 + (this.lidarConfig.enabled && r.lidarEnabled ? 6.5 : 0)) *
      bp.idleHotelMultiplier;
    const dragPenalty = 1 / Math.max(0.42, weatherSpeedMult);
    const terrainDrag = getTerrainEnergyMultiplierAtWorld(r.xM, r.zM);
    const ecoDriveFactor = this.pathingMode === 'energy_efficient' ? 0.91 : 1.0;
    const tractionW =
      speedMps * 36 * dragPenalty * terrainDrag * ecoDriveFactor * bp.dischargeMultiplier;
    const toolW =
      r.firing && r.role === 'weeding'
        ? (r.tool === 'laser' ? 78 : r.tool === 'grinder' ? 58 : 42) * bp.toolLoadMultiplier
        : 0;
    const grossW = baseAvionicsW + tractionW + toolW;
    const esrOhm = (r.internalResistanceMohm ?? bp.internalResistanceMohm) / 1000;
    const estCurrentA = grossW / 22.8;
    const esrLossW = estCurrentA * estCurrentA * esrOhm;
    return Number((grossW + esrLossW).toFixed(1));
  }

  private updateElectricalTelemetry(
    r: SimRobotNode,
    speedMps: number,
    weatherSpeedMult: number
  ): void {
    const bp = this.batteryPhysicsConfig;
    const botPowerW = this.computeBotPowerWatts(r, speedMps, weatherSpeedMult);
    r.instantPowerW = botPowerW;

    const soh = Math.max(50, Math.min(100, r.batterySohPct ?? bp.baselineSohPct));
    const ocvV = 20.0 + (Math.max(0, Math.min(100, r.batteryPct)) / 100) * (4.8 + (soh / 100) * 0.4);
    const busCurrentA = botPowerW / Math.max(19.0, ocvV);
    const esrOhm = (r.internalResistanceMohm ?? bp.internalResistanceMohm) / 1000;
    const packVoltageV = r.recharging
      ? Math.min(25.4, ocvV + 0.52 + busCurrentA * esrOhm * 0.4)
      : Math.max(18.6, ocvV - busCurrentA * (0.025 + esrOhm));

    const dragPenalty = 1 / Math.max(0.42, weatherSpeedMult);
    const terrainDrag = getTerrainEnergyMultiplierAtWorld(r.xM, r.zM);
    const ecoDriveFactor = this.pathingMode === 'energy_efficient' ? 0.91 : 1.0;
    const activeDriveSpeed = r.commandMode === 'hold' || r.recharging ? 0 : speedMps;
    const terrainRippleW =
      activeDriveSpeed > 0.02
        ? (0.5 + 0.5 * Math.sin(this.simTimeS * 2.4 + r.xM * 0.8 + r.zM * 0.6)) *
          5.8 *
          terrainDrag *
          ecoDriveFactor
        : 0;
    const motorPowerW =
      r.commandMode === 'hold' || r.recharging
        ? 0.25
        : activeDriveSpeed * 38 * dragPenalty * terrainDrag * ecoDriveFactor + terrainRippleW;

    r.batteryVoltageV = Number(packVoltageV.toFixed(2));
    r.motorCurrentA = Number((motorPowerW / Math.max(19.5, packVoltageV)).toFixed(2));

    const ambientC =
      this.weatherConfig.enabled && this.weatherConfig.rainIntensityPct > 0 ? 23.2 : 26.8;
    const ratedCurrentA =
      r.role === 'transport'
        ? 3.1
        : r.role === 'weeding'
        ? 2.75
        : r.role === 'water_feeder'
        ? 2.55
        : 2.35;
    const baseLoadPct = (r.motorCurrentA / ratedCurrentA) * 100;
    const torqueAddon =
      (r.firing && r.role === 'weeding' ? 12 : 0) +
      (terrainDrag > 1.05 ? (terrainDrag - 1) * 24 : 0) +
      (r.thermalStressInjected ? 36 : 0);
    const rawLoadPct =
      r.commandMode === 'hold' || r.recharging
        ? 4.0
        : Math.max(6, Math.min(100, baseLoadPct + torqueAddon));
    const derateFactor =
      this.thermalLoadConfig.autoThermalDerate &&
      (r.motorTempC ?? ambientC + 10) >= this.thermalLoadConfig.tempCriticalC
        ? 0.72
        : 1.0;
    const nextLoadPct = Number(Math.max(0, Math.min(100, rawLoadPct * derateFactor)).toFixed(1));
    r.motorLoadPct = nextLoadPct;
    r.thermalDerated = derateFactor < 1.0;

    const windCooling =
      this.weatherConfig.enabled && this.weatherConfig.windSpeedKmh > 12 ? 2.8 : 0;
    const blowerCooling = this.thermalLoadConfig.coolingBoost ? 8.2 : 0;
    const eqMotorTempC = Math.max(
      ambientC + 2,
      ambientC +
        (r.recharging ? 4.5 : 8.5) +
        nextLoadPct * 0.36 +
        (r.firing && r.role === 'weeding' ? 6.0 : 0) +
        (r.thermalStressInjected ? 27.5 : 0) -
        windCooling -
        blowerCooling
    );
    const eqDriverTempC = Math.max(
      ambientC + 1.5,
      ambientC +
        5.5 +
        (r.instantPowerW / 120) * 20 +
        (r.thermalStressInjected ? 18.0 : 0) -
        windCooling * 0.6 -
        blowerCooling * 0.7
    );

    if (typeof r.motorTempC !== 'number') {
      r.motorTempC = Number(eqMotorTempC.toFixed(1));
    } else {
      const alpha = this.thermalLoadConfig.coolingBoost ? 0.18 : 0.08;
      r.motorTempC = Number((r.motorTempC + (eqMotorTempC - r.motorTempC) * alpha).toFixed(1));
    }

    if (typeof r.driverTempC !== 'number') {
      r.driverTempC = Number(eqDriverTempC.toFixed(1));
    } else {
      const alpha = this.thermalLoadConfig.coolingBoost ? 0.2 : 0.1;
      r.driverTempC = Number((r.driverTempC + (eqDriverTempC - r.driverTempC) * alpha).toFixed(1));
    }

    // Laser diode firing bus voltage (24V boost/buck rail when firing, 12.4V standby pre-charge, 0V inhibited)
    let nextLaserVoltageV = 0;
    if (r.role === 'weeding' && r.tool === 'laser' && r.online && r.estopOk && !r.recharging && r.commandMode !== 'hold') {
      if (r.firing) {
        const pulseSag = busCurrentA * esrOhm * 1.45 + (r.thermalStressInjected ? 1.35 : 0);
        const firingRipple = Math.sin(this.simTimeS * 5.2 + r.sequence * 0.4) * 0.35;
        nextLaserVoltageV = Number(
          Math.max(18.2, Math.min(24.8, packVoltageV - 0.35 - pulseSag + firingRipple)).toFixed(2)
        );
      } else {
        const standbyRipple = Math.sin(this.simTimeS * 1.8 + r.sequence * 0.25) * 0.12;
        nextLaserVoltageV = Number((12.4 + standbyRipple).toFixed(2));
      }
    }
    r.laserFiringVoltageV = nextLaserVoltageV;

    // Ground wheel slip (%) driven by terrain drag, weather soil traction, motor torque, and thermal stress
    let eqWheelSlipPct = 0;
    if (
      r.role !== 'water_feeder' &&
      r.online &&
      r.estopOk &&
      !r.recharging &&
      r.commandMode !== 'hold' &&
      activeDriveSpeed >= 0.02
    ) {
      const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
      const baseTractionLoss = (100 - weatherImpact.soilTractionPct) * 0.34;
      const terrainSlipAddon = terrainDrag > 1.02 ? (terrainDrag - 1.0) * 34 : 0;
      const torqueSlipAddon = Math.max(0, nextLoadPct - 52) * 0.24;
      const stressAddon = r.thermalStressInjected ? 9.5 : 0;
      const speedSlipAddon = activeDriveSpeed * 2.4;
      const slipWave = Math.sin(this.simTimeS * 3.1 + r.xM * 0.9 + r.zM * 0.7) * 1.35;
      eqWheelSlipPct = Math.max(
        0.5,
        Math.min(
          48.0,
          baseTractionLoss + terrainSlipAddon + torqueSlipAddon + stressAddon + speedSlipAddon + slipWave
        )
      );
    }

    if (typeof r.wheelSlipPct !== 'number') {
      r.wheelSlipPct = Number(eqWheelSlipPct.toFixed(1));
    } else {
      r.wheelSlipPct = Number((r.wheelSlipPct + (eqWheelSlipPct - r.wheelSlipPct) * 0.28).toFixed(1));
    }
  }

  private getThermalStatus(tempC: number): ThermalLoadStatus {
    if (tempC >= this.thermalLoadConfig.tempCriticalC) return 'critical';
    if (tempC >= this.thermalLoadConfig.tempWarningC) return 'warning';
    return 'nominal';
  }

  private getLoadStatus(loadPct: number): ThermalLoadStatus {
    if (loadPct >= this.thermalLoadConfig.loadCriticalPct) return 'critical';
    if (loadPct >= this.thermalLoadConfig.loadWarningPct) return 'warning';
    return 'nominal';
  }

  private computeLiveThermalLoadSample(
    id: string,
    timeLabel: string,
    isLive: boolean
  ): ThermalLoadHistorySample {
    const count = Math.max(1, this.robots.length);
    let sumMotorTemp = 0;
    let peakMotorTemp = 0;
    let sumDriverTemp = 0;
    let sumLoad = 0;
    let peakLoad = 0;
    let thermalAlerts = 0;
    let loadAlerts = 0;

    for (const r of this.robots) {
      const mTemp = r.motorTempC ?? 36;
      const dTemp = r.driverTempC ?? 33;
      const load = r.motorLoadPct ?? 38;
      sumMotorTemp += mTemp;
      sumDriverTemp += dTemp;
      sumLoad += load;
      if (mTemp > peakMotorTemp) peakMotorTemp = mTemp;
      if (load > peakLoad) peakLoad = load;
      if (mTemp >= this.thermalLoadConfig.tempWarningC) thermalAlerts += 1;
      if (load >= this.thermalLoadConfig.loadWarningPct) loadAlerts += 1;
    }

    return {
      id,
      timeLabel,
      simSeconds: Number(this.simTimeS.toFixed(1)),
      avgMotorTempC: Number((sumMotorTemp / count).toFixed(1)),
      peakMotorTempC: Number(peakMotorTemp.toFixed(1)),
      avgDriverTempC: Number((sumDriverTemp / count).toFixed(1)),
      avgMotorLoadPct: Number((sumLoad / count).toFixed(1)),
      peakMotorLoadPct: Number(peakLoad.toFixed(1)),
      thermalAlertCount: thermalAlerts,
      loadAlertCount: loadAlerts,
      isLive,
    };
  }

  private seedInitialThermalLoadHistory(): void {
    const base = this.computeLiveThermalLoadSample('therm-seed-base', 'Now', false);
    const now = new Date();
    const total = 16;
    const seeded: ThermalLoadHistorySample[] = [];
    for (let i = 0; i < total; i++) {
      const minsAgo = (total - i) * 1.5;
      const ts = new Date(now.getTime() - minsAgo * 60_000);
      const wave = Math.sin(i * 0.65) * 2.1 + Math.cos(i * 0.42) * 1.1;
      const loadWave = Math.sin(i * 0.72) * 5.8 + Math.cos(i * 0.5) * 3.2;
      const avgTemp = Number(Math.max(28, base.avgMotorTempC - 1.4 + wave * 0.6).toFixed(1));
      const peakTemp = Number(Math.max(avgTemp + 2.5, base.peakMotorTempC - 1.2 + wave).toFixed(1));
      const avgLoad = Number(Math.max(12, Math.min(95, base.avgMotorLoadPct - 2.0 + loadWave * 0.6)).toFixed(1));
      const peakLoad = Number(Math.max(avgLoad + 6, Math.min(98, base.peakMotorLoadPct - 1.5 + loadWave)).toFixed(1));
      seeded.push({
        id: `therm-seed-${i + 1}`,
        timeLabel: this.formatLocalHHMM(ts),
        simSeconds: -minsAgo * 60,
        avgMotorTempC: avgTemp,
        peakMotorTempC: peakTemp,
        avgDriverTempC: Number(Math.max(27, avgTemp - 3.2).toFixed(1)),
        avgMotorLoadPct: avgLoad,
        peakMotorLoadPct: peakLoad,
        thermalAlertCount: peakTemp >= this.thermalLoadConfig.tempWarningC ? 1 : 0,
        loadAlertCount: peakLoad >= this.thermalLoadConfig.loadWarningPct ? 1 : 0,
        isLive: false,
      });
    }
    this.thermalLoadHistory = seeded;
  }

  private computeLivePerformanceTelemetrySample(
    id: string,
    timeLabel: string,
    isLive: boolean
  ): PerformanceTelemetrySample {
    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
    const botCount = Math.max(1, this.robots.length);
    let sumTemp = 0;
    let peakTemp = 0;

    let sumLaserV = 0;
    let laserBusCount = 0;
    let firingLaserSumV = 0;
    let firingLaserCount = 0;
    let peakLaserV = 0;

    let sumSlip = 0;
    let groundBotCount = 0;
    let peakSlip = 0;
    let highSlipCount = 0;

    const botMetrics: PerformanceTelemetrySample['botMetrics'] = {};

    for (const r of this.robots) {
      const mTemp = r.motorTempC ?? 36.5;
      const laserV = r.laserFiringVoltageV ?? 0;
      const slip = r.wheelSlipPct ?? 0;

      sumTemp += mTemp;
      if (mTemp > peakTemp) peakTemp = mTemp;

      if (r.role === 'weeding' && r.tool === 'laser') {
        sumLaserV += laserV;
        laserBusCount += 1;
        if (r.firing && laserV > 15) {
          firingLaserSumV += laserV;
          firingLaserCount += 1;
        }
        if (laserV > peakLaserV) peakLaserV = laserV;
      }

      if (r.role !== 'water_feeder') {
        sumSlip += slip;
        groundBotCount += 1;
        if (slip > peakSlip) peakSlip = slip;
        if (slip >= 18) highSlipCount += 1;
      }

      botMetrics[r.deviceId] = {
        motorTempC: Number(mTemp.toFixed(1)),
        laserFiringVoltageV: Number(laserV.toFixed(2)),
        wheelSlipPct: Number(slip.toFixed(1)),
      };
    }

    const avgLaserV =
      firingLaserCount > 0
        ? firingLaserSumV / firingLaserCount
        : laserBusCount > 0
        ? sumLaserV / laserBusCount
        : 0;

    return {
      id,
      timeLabel,
      simSeconds: Number(this.simTimeS.toFixed(1)),
      avgMotorTempC: Number((sumTemp / botCount).toFixed(1)),
      peakMotorTempC: Number(peakTemp.toFixed(1)),
      avgLaserFiringVoltageV: Number(avgLaserV.toFixed(2)),
      peakLaserFiringVoltageV: Number(peakLaserV.toFixed(2)),
      activeLaserFiringCount: firingLaserCount,
      avgWheelSlipPct: Number((sumSlip / Math.max(1, groundBotCount)).toFixed(1)),
      peakWheelSlipPct: Number(peakSlip.toFixed(1)),
      highSlipCount,
      soilTractionPct: weatherImpact.soilTractionPct,
      botMetrics,
      isLive,
    };
  }

  private seedInitialPerformanceTelemetryHistory(): void {
    const base = this.computeLivePerformanceTelemetrySample('perf-seed-base', 'Now', false);
    const now = new Date();
    const total = 18;
    const seeded: PerformanceTelemetrySample[] = [];

    for (let i = 0; i < total; i++) {
      const minsAgo = (total - i) * 1.25;
      const ts = new Date(now.getTime() - minsAgo * 60_000);
      const tempWave = Math.sin(i * 0.62) * 1.9 + Math.cos(i * 0.38) * 1.1;
      const voltWave = Math.sin(i * 0.85) * 0.65 + Math.cos(i * 0.45) * 0.35;
      const slipWave = Math.sin(i * 0.74) * 2.4 + Math.cos(i * 0.51) * 1.3;

      const avgTemp = Number(Math.max(27, base.avgMotorTempC - 1.2 + tempWave * 0.6).toFixed(1));
      const peakTemp = Number(Math.max(avgTemp + 2.2, base.peakMotorTempC - 1.0 + tempWave).toFixed(1));
      const baseVolt = base.avgLaserFiringVoltageV > 15 ? base.avgLaserFiringVoltageV : 22.8;
      const avgLaserV = Number(Math.max(12.0, Math.min(24.6, baseVolt - 0.3 + voltWave * 0.7)).toFixed(2));
      const peakLaserV = Number(Math.max(avgLaserV, Math.min(24.9, avgLaserV + 0.9)).toFixed(2));
      const avgSlip = Number(Math.max(1.2, Math.min(32, base.avgWheelSlipPct + slipWave * 0.6)).toFixed(1));
      const peakSlip = Number(Math.max(avgSlip + 2.5, Math.min(44, base.peakWheelSlipPct + slipWave)).toFixed(1));

      const seededBotMetrics: PerformanceTelemetrySample['botMetrics'] = {};
      for (const [botId, m] of Object.entries(base.botMetrics)) {
        const hashOffset = (botId.charCodeAt(botId.length - 1) % 5) * 0.45;
        seededBotMetrics[botId] = {
          motorTempC: Number(Math.max(26, m.motorTempC - 0.8 + tempWave * 0.65 + hashOffset).toFixed(1)),
          laserFiringVoltageV:
            m.laserFiringVoltageV > 15
              ? Number(Math.max(18.0, Math.min(24.8, m.laserFiringVoltageV + voltWave * 0.6)).toFixed(2))
              : m.laserFiringVoltageV,
          wheelSlipPct:
            m.wheelSlipPct > 0
              ? Number(Math.max(0.5, Math.min(45, m.wheelSlipPct + slipWave * 0.65)).toFixed(1))
              : 0,
        };
      }

      seeded.push({
        id: `perf-seed-${i + 1}`,
        timeLabel: this.formatLocalHHMM(ts),
        simSeconds: -minsAgo * 60,
        avgMotorTempC: avgTemp,
        peakMotorTempC: peakTemp,
        avgLaserFiringVoltageV: avgLaserV,
        peakLaserFiringVoltageV: peakLaserV,
        activeLaserFiringCount: base.activeLaserFiringCount,
        avgWheelSlipPct: avgSlip,
        peakWheelSlipPct: peakSlip,
        highSlipCount: peakSlip >= 18 ? 1 : 0,
        soilTractionPct: base.soilTractionPct,
        botMetrics: seededBotMetrics,
        isLive: false,
      });
    }

    this.performanceTelemetryHistory = seeded;
  }

  private buildFleetEfficiencyMetricSnapshot(
    heatmap: CoverageHeatmapSnapshot
  ): FleetEfficiencyMetricSnapshot {
    const cellAreaM2 =
      ((ESTATE_HALF_X * 2) / Math.max(1, heatmap.cols)) *
      ((ESTATE_HALF_Z * 2) / Math.max(1, heatmap.rows));
    const coveredAreaM2 = Number((heatmap.covered_cell_count * cellAreaM2).toFixed(1));

    const weedingBots = this.robots.filter((r) => r.role === 'weeding');
    const totalPathDistanceM = Number(
      weedingBots.reduce((acc, b) => acc + b.distanceTraveledM, 0).toFixed(1)
    );
    const totalEnergyWh = Number(
      Math.max(
        0.1,
        weedingBots.reduce((acc, b) => acc + b.energyConsumedWh, 0)
      ).toFixed(2)
    );
    const fleetPowerW = Number(
      weedingBots.reduce((acc, b) => acc + b.instantPowerW, 0).toFixed(1)
    );

    const coverageEnergyRatio = Number((coveredAreaM2 / totalEnergyWh).toFixed(2));
    const coveragePctPerKwh = Number(
      ((heatmap.covered_area_pct / totalEnergyWh) * 1000).toFixed(1)
    );
    const distancePerWhM = Number((totalPathDistanceM / totalEnergyWh).toFixed(2));
    const whPer100m2 =
      coveredAreaM2 > 0.5
        ? Number(((totalEnergyWh / coveredAreaM2) * 100).toFixed(2))
        : 0;

    const perBot: BotEnergyEfficiencyRecord[] = weedingBots.map((b) => {
      const shareAreaM2 =
        totalPathDistanceM > 0.5
          ? coveredAreaM2 * (b.distanceTraveledM / totalPathDistanceM)
          : coveredAreaM2 / Math.max(1, weedingBots.length);
      const safeWh = Math.max(0.05, b.energyConsumedWh);
      return {
        device_id: b.deviceId,
        distance_m: Number(b.distanceTraveledM.toFixed(1)),
        energy_wh: Number(b.energyConsumedWh.toFixed(2)),
        power_w: b.instantPowerW,
        efficiency_m2_per_wh: Number((shareAreaM2 / safeWh).toFixed(2)),
        path_efficiency_pct: computeBotWeatherEfficiency(
          this.weatherConfig,
          b.headingRad,
          this.lidarConfig.enabled && b.lidarEnabled,
          b.rerouteCount
        ),
        tool: b.tool,
      };
    });

    return {
      covered_area_m2: coveredAreaM2,
      covered_area_pct: heatmap.covered_area_pct,
      total_path_distance_m: totalPathDistanceM,
      total_energy_wh: totalEnergyWh,
      coverage_energy_ratio: coverageEnergyRatio,
      coverage_pct_per_kwh: coveragePctPerKwh,
      distance_per_wh_m: distancePerWhM,
      wh_per_100m2: whPer100m2,
      fleet_power_w: fleetPowerW,
      active_weeding_bots: weedingBots.length,
      coordination_mode: this.coordinationMode,
      pathing_mode: this.pathingMode,
      per_bot: perBot,
    };
  }

  public syncHeroRobotPose(
    worldXM: number,
    worldZM: number,
    headingRad: number,
    firing: boolean,
    weedsCleared: number
  ): void {
    this.heroSyncActive = true;
    this.lastHeroSyncAtMs = Date.now();
    const hero = this.robots[0];
    if (
      !hero ||
      hero.activeMissionTaskId !== null ||
      hero.commandMode === 'manual' ||
      hero.commandMode === 'return' ||
      hero.commandMode === 'charge'
    ) {
      return;
    }
    const stepDist = Math.hypot(worldXM - hero.xM, worldZM - hero.zM);
    if (stepDist > 0.001 && stepDist < 3.0) {
      hero.distanceTraveledM += stepDist;
      const pW = this.computeBotPowerWatts(hero, 0.25, 1);
      hero.instantPowerW = pW;
      hero.energyConsumedWh += pW * (0.09 / 3600);
    }
    hero.xM = worldXM;
    hero.zM = worldZM;
    hero.headingRad = headingRad;
    hero.firing = firing;
    hero.weedsCleared = weedsCleared;
    hero.activityText = this.computeActivityText(hero);
    this.stampCoverageAtWorld(hero.deviceId, worldXM, worldZM, firing ? 0.065 : 0.028, firing);
  }

  public notifyBotWeedCut(botId: string, wx: number, wz: number): void {
    const bot = this.robots.find((r) => r.deviceId === botId);
    if (!bot || bot.role !== 'weeding') return;
    bot.weedsCleared += 1;
    bot.firing = true;
    const cell = this.worldToHeatmapCell(wx, wz);
    const idx = cell.row * COVERAGE_HEATMAP_COLS + cell.col;
    if (this.weedPlotLookup[idx] !== null) {
      this.weedLiveClearedCountGrid[idx] = Math.min(60, this.weedLiveClearedCountGrid[idx] + 1.0);
    }
    this.stampCoverageAtWorld(bot.deviceId, wx, wz, 0.08, true);
    bot.activityText = this.computeActivityText(bot);
  }

  public setBotLiveWeedEngage(
    botId: string,
    engaged: boolean,
    aimHeadingRad?: number
  ): void {
    const bot = this.robots.find((r) => r.deviceId === botId);
    if (!bot || bot.role !== 'weeding' || bot.commandMode === 'hold' || bot.commandMode === 'charge') return;
    bot.firing = engaged;
    if (engaged && typeof aimHeadingRad === 'number' && Number.isFinite(aimHeadingRad)) {
      const diff = Math.atan2(Math.sin(aimHeadingRad - bot.headingRad), Math.cos(aimHeadingRad - bot.headingRad));
      bot.headingRad += diff * 0.25;
    }
    bot.activityText = this.computeActivityText(bot);
  }

  public syncLiveMiceTargets(
    mice: Array<{ id: number; xM: number; zM: number; active: boolean }>
  ): void {
    this.liveMiceTargets = mice;
  }

  public notifyPestCaptured(botId: string, xM: number, zM: number): void {
    this.pestsCleared += 1;
    const bot = this.robots.find((r) => r.deviceId === botId);
    if (bot) {
      bot.anomaliesDetected += 1;
      bot.firing = false;
      bot.activityText = `Captured crop mouse (${bot.anomaliesDetected} caught)`;
    }
    const field = findNearestEstateField(xM, zM);
    this.pushAudit(
      'OK',
      `${botId} ultrasonic scoop intercepted crop-eating mouse in ${field.shortLabel} (total caught: ${this.pestsCleared}).`
    );
  }

  public syncNeighborFarmTelemetry(
    farmers: NeighborFarmerTelemetry[],
    totals: {
      totalSnatchedCrops: number;
      totalDamagedCrops: number;
      totalDeterred: number;
      activeTrespassers: number;
      raidsEnabled: boolean;
    }
  ): void {
    this.neighborThreatState = {
      ...this.neighborThreatState,
      total_snatched_crops: totals.totalSnatchedCrops,
      total_damaged_crops: totals.totalDamagedCrops,
      total_deterred: totals.totalDeterred,
      active_trespassers: totals.activeTrespassers,
      raids_enabled: totals.raidsEnabled,
      farmers,
    };
  }

  public recordNeighborIncident(ev: {
    kind: 'spotted' | 'snatch' | 'damage' | 'deterred';
    farmerName: string;
    farmName: string;
    fieldId: string;
    xM: number;
    zM: number;
    botId?: string;
  }): void {
    const entry: NeighborIncidentEntry = {
      id: `nf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: ev.kind,
      farmerName: ev.farmerName,
      farmName: ev.farmName,
      fieldId: ev.fieldId,
      xM: Number(ev.xM.toFixed(1)),
      zM: Number(ev.zM.toFixed(1)),
      botId: ev.botId,
      timestamp: new Date().toLocaleTimeString(),
    };
    this.neighborThreatState = {
      ...this.neighborThreatState,
      recent_incidents: [entry, ...this.neighborThreatState.recent_incidents.slice(0, 19)],
    };
    if (ev.kind === 'snatch') {
      this.pushAudit(
        'CMD_BLOCKED',
        `Neighbor farmer ${ev.farmerName} (${ev.farmName}) snatched crops in ${ev.fieldId.toUpperCase()} plot!`
      );
    } else if (ev.kind === 'damage') {
      this.pushAudit(
        'CMD_BLOCKED',
        `Neighbor farmer ${ev.farmerName} (${ev.farmName}) damaged crop beds in ${ev.fieldId.toUpperCase()}!`
      );
    } else if (ev.kind === 'deterred') {
      this.pushAudit(
        'OK',
        `${ev.botId ?? 'Patrol Guard'} deterred neighbor trespasser ${ev.farmerName} from ${ev.fieldId.toUpperCase()}.`
      );
    } else {
      this.pushAudit(
        'OK',
        `Perimeter alert: ${ev.farmerName} (${ev.farmName}) crossed into ${ev.fieldId.toUpperCase()}.`
      );
    }
  }

  public dispatchPatrolToCoordinate(xM: number, zM: number, reason = 'Perimeter check'): string | null {
    const candidates = this.robots.filter(
      (r) =>
        r.online &&
        !r.recharging &&
        r.commandMode !== 'charge' &&
        (r.role === 'surveillance' || r.role === 'pest_control')
    );
    if (candidates.length === 0) return null;
    let best = candidates[0];
    let bestDist = Infinity;
    const bestIdxMap = new Map<string, number>();
    this.robots.forEach((rb, idx) => bestIdxMap.set(rb.deviceId, idx));
    for (const c of candidates) {
      const d = Math.hypot(c.xM - xM, c.zM - zM);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    const clamped = this.ensureWalkableTarget(xM, zM);
    best.targetX = clamped.xM;
    best.targetZ = clamped.zM;
    best.roamPhase = 'transit';
    best.phaseUntilS = this.simTimeS + 8.0;
    best.activityText = `Intercepting: ${reason}`;
    this.updateBotPath(best, bestIdxMap.get(best.deviceId) ?? 0, false);
    this.pushAudit('OK', `Dispatched ${best.deviceId} to (${clamped.xM.toFixed(1)}m, ${clamped.zM.toFixed(1)}m) — ${reason}.`);
    return best.deviceId;
  }

  public setManualControl(deviceId: string | null, input?: BotManualInput): void {
    if (this.manualBotId && this.manualBotId !== deviceId) {
      const prev = this.robots.find((r) => r.deviceId === this.manualBotId);
      if (prev && prev.commandMode === 'manual') {
        prev.commandMode = 'auto';
        prev.firing = false;
        prev.state = prev.isSupervisory ? 'SUPERVISORY' : 'AUTO';
        prev.activityText = this.computeActivityText(prev);
      }
    }
    this.manualBotId = deviceId;
    if (deviceId) {
      const target = this.robots.find((r) => r.deviceId === deviceId);
      if (target) {
        target.commandMode = 'manual';
        target.state = 'MANUAL';
        target.activityText = this.computeActivityText(target);
      }
    }
    if (input) {
      this.manualInput = { ...input };
    }
  }

  public updateManualInput(input: BotManualInput): void {
    this.manualInput = { ...input };
  }

  public setBotCommand(
    target: string | 'all' | EstateFieldId,
    mode: BotCommandMode
  ): void {
    // Only one bot at a time can hold manual steering control so commands stay isolated
    if (mode === 'manual' && this.manualBotId && this.manualBotId !== target) {
      const prev = this.robots.find((r) => r.deviceId === this.manualBotId);
      if (prev && prev.commandMode === 'manual') {
        prev.commandMode = 'auto';
        prev.firing = false;
        prev.state = prev.isSupervisory ? 'SUPERVISORY' : 'AUTO';
        prev.activityText = this.computeActivityText(prev);
      }
      this.manualBotId = null;
    }

    let count = 0;
    for (let idx = 0; idx < this.robots.length; idx++) {
      const r = this.robots[idx];
      const matches =
        target === 'all' || r.deviceId === target || r.fieldId === target;
      if (!matches) continue;
      if (mode === 'manual' && target === 'all') continue;
      r.commandMode = mode;
      this.autoDispatchedChargeIds.delete(r.deviceId);
      r.recharging = false;
      if (mode !== 'charge') {
        r.autoRechargeTriggered = false;
        this.markAutoRechargeStatus(r.deviceId, 'completed');
        r.assignedDockBayId = null;
        r.maintenanceRemainingS = 0;
        r.activeMaintenanceKind = null;
      }
      if (mode !== 'manual' && this.manualBotId === r.deviceId) {
        this.manualBotId = null;
      }
      if (mode === 'hold') {
        r.firing = false;
        r.state = 'HOLD';
      } else if (mode === 'charge') {
        r.firing = false;
        r.state = 'CHARGING';
        if (r.role !== 'water_feeder') {
          this.allocateFreeChargingBay(r, false);
        }
        this.updateBotPath(r, idx, false);
      } else if (mode === 'return') {
        r.activeMissionTaskId = null;
        r.firing = false;
        r.state = 'RETURNING';
        this.updateBotPath(r, idx, false);
      } else if (mode === 'patrol') {
        r.firing = false;
        r.state = r.role === 'surveillance' ? 'SURVEILLANCE' : 'PATROL';
      } else if (mode === 'manual') {
        r.activeMissionTaskId = null;
        this.manualBotId = r.deviceId;
        r.state = 'MANUAL';
      } else {
        r.activeMissionTaskId = null;
        if (r.role === 'surveillance') {
          r.commandMode = 'patrol';
          r.firing = false;
          r.state = 'SURVEILLANCE';
        } else {
          r.state = r.isSupervisory ? 'SUPERVISORY' : 'AUTO';
        }
      }
      r.activityText = this.computeActivityText(r);
      count++;
    }
    this.txFrames += 1;
    this.lastTeleopCommand = `${mode.toUpperCase()} -> ${target}`;
    this.pushAudit('TELEOP', `Control Room dispatched [${mode.toUpperCase()}] to ${count} bot(s) (${target}).`);
  }

  public setBotTool(target: string | 'all' | EstateFieldId, tool: TreatmentToolType): void {
    for (const r of this.robots) {
      if (target === 'all' || r.deviceId === target || r.fieldId === target) {
        r.tool = tool;
        r.activityText = this.computeActivityText(r);
      }
    }
    this.pushAudit('TELEOP', `Control Room switched attachment tool to ${tool.toUpperCase()} (${target}).`);
  }

  public triggerLaserExcisionSweep(): number {
    let clearedCount = 0;
    for (const r of this.robots) {
      if (r.role === 'weeding') {
        r.tool = 'laser';
        r.firing = true;
        r.weedsCleared += 6;
        clearedCount += 6;
      }
    }
    for (let i = 0; i < this.weedLiveClearedCountGrid.length; i++) {
      if (this.weedPlotLookup[i] !== null) {
        this.weedLiveClearedCountGrid[i] = Math.max(
          this.weedLiveClearedCountGrid[i],
          this.weedInitialDensityGrid[i] * 0.92
        );
      }
    }
    this.pushAudit(
      'LASER_EXCISION',
      `Triggered fleet-wide Weed Detection & Laser Excision sweep — vaporized ${clearedCount} weeds and updated all estate heatmaps to cleared status.`
    );
    return clearedCount;
  }

  public triggerReplayAttack(): void {
    const victim = this.robots[Math.floor(this.rand() * this.robots.length)];
    this.replayRejections += 1;
    this.pushAudit(
      'REPLAY_REJECTED',
      `Rejected stale packet from ${victim.deviceId} (seq ${Math.max(1, victim.sequence - 4)} <= ${victim.sequence}).`
    );
  }

  public triggerAuthFailure(): void {
    const victim = this.robots[Math.floor(this.rand() * this.robots.length)];
    this.authFailures += 1;
    this.pushAudit(
      'AUTH_FAILED',
      `Dropped spoofed frame claiming ${victim.deviceId}: AES-256-GCM tag verification failed.`
    );
  }

  public triggerBlockedMotionCommand(): void {
    this.blockedCommands += 1;
    this.pushAudit(
      'CMD_BLOCKED',
      'Rejected raw motor drive command over unverified channel: Control Room session required.'
    );
  }

  public sendSupervisoryTeleop(commandLabel: string): void {
    const sup = this.robots[0];
    this.teleopCount += 1;
    this.txFrames += 1;
    const jitter = (this.rand() * 2 - 1) * this.config.jitterMs;
    const interferencePenalty = this.config.interferenceDb * 3.8;
    const meshPenalty = sup.linkMode === 'mesh' ? 28 : 0;
    const rtt = Math.max(
      12,
      Math.round(this.config.latencyMs * 1.35 + jitter + interferencePenalty + meshPenalty)
    );
    this.lastTeleopRttMs = rtt;
    this.lastTeleopCommand = commandLabel;

    if (this.config.gatewayFailed || !sup.online) {
      this.pushAudit('TELEOP', `Teleop [${commandLabel}] to ${sup.deviceId} timed out (no gateway path).`);
    } else {
      sup.headingRad = (sup.headingRad + (this.rand() - 0.5) * 0.9) % (Math.PI * 2);
      const status = rtt <= 150 ? 'WITHIN 150ms TARGET' : 'EXCEEDS 150ms TARGET';
      this.pushAudit('TELEOP', `Teleop [${commandLabel}] -> ${sup.deviceId} ACK in ${rtt} ms (${status}).`);
    }
  }

  // ─── Autonomous Supervisor, LiDAR Config & Mission History Persistence ──

  private static readonly SCHEDULE_STORAGE_KEY = 'agrirover_fleet_schedules_v1';
  private static readonly FLEET_CONFIG_STORAGE_KEY = 'agrirover_fleet_config_v1';
  private static readonly MISSION_HISTORY_STORAGE_KEY = 'agrirover_fleet_history_v1';
  private static readonly STATIC_BARRIERS_STORAGE_KEY = 'agrirover_fleet_static_barriers_v1';

  private loadStaticBarriersFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          FleetDigitalTwinSimulator.STATIC_BARRIERS_STORAGE_KEY
        );
        if (raw) {
          const parsed = JSON.parse(raw) as StaticBarrierCell[];
          if (Array.isArray(parsed)) {
            this.staticBarriers.clear();
            this.blockedCellSet.clear();
            for (const b of parsed) {
              if (
                typeof b.col === 'number' &&
                typeof b.row === 'number' &&
                b.col >= 0 &&
                b.col < OBSTACLE_GRID_COLS &&
                b.row >= 0 &&
                b.row < OBSTACLE_GRID_ROWS &&
                !isControlCenterCell(b.col, b.row)
              ) {
                const key = cellKey(b.col, b.row);
                const kind: StaticBarrierKind =
                  b.kind === 'trench' || b.kind === 'fence' ? b.kind : 'barrier';
                this.staticBarriers.set(key, { col: b.col, row: b.row, kind });
                this.blockedCellSet.add(key);
              }
            }
          }
        }
      }
    } catch {
      // Ignore invalid persisted barriers
    }
  }

  private persistStaticBarriersToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.STATIC_BARRIERS_STORAGE_KEY,
          JSON.stringify(Array.from(this.staticBarriers.values()))
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private static readonly DYNAMIC_OBSTACLES_STORAGE_KEY =
    'agrirover_fleet_dynamic_obstacles_v1';
  private static readonly PATHING_MODE_STORAGE_KEY = 'agrirover_fleet_pathing_mode_v1';

  private loadPathingModeFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          FleetDigitalTwinSimulator.PATHING_MODE_STORAGE_KEY
        );
        if (raw === 'shortest' || raw === 'energy_efficient') {
          this.pathingMode = raw;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persistPathingModeToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.PATHING_MODE_STORAGE_KEY,
          this.pathingMode
        );
      }
    } catch {
      // Ignore storage errors
    }
  }

  private loadDynamicObstaclesSettingFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          FleetDigitalTwinSimulator.DYNAMIC_OBSTACLES_STORAGE_KEY
        );
        if (raw === 'true' || raw === 'false') {
          this.dynamicObstaclesEnabled = raw === 'true';
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persistDynamicObstaclesSettingToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.DYNAMIC_OBSTACLES_STORAGE_KEY,
          String(this.dynamicObstaclesEnabled)
        );
      }
    } catch {
      // Ignore storage errors
    }
  }

  private getCombinedBlockedSet(): Set<string> {
    if (this.dynamicCellSet.size === 0) return this.blockedCellSet;
    const merged = new Set<string>(this.blockedCellSet);
    for (const k of this.dynamicCellSet) {
      merged.add(k);
    }
    return merged;
  }

  private ensureWalkableTarget(xM: number, zM: number): WorldPoint2D {
    const blocked = this.getCombinedBlockedSet();
    const cell = worldToGridCell(xM, zM);
    if (!blocked.has(cellKey(cell.col, cell.row)) && !isControlCenterCell(cell.col, cell.row)) {
      return { xM, zM };
    }
    const walkable = findNearestWalkableCell(cell.col, cell.row, blocked);
    return walkable ? gridCellToWorld(walkable.col, walkable.row) : { xM, zM };
  }

  private clampWaterBotTarget(
    pond: FishPondSpec,
    xM: number,
    zM: number
  ): WorldPoint2D {
    const padX = Math.min(1.15, pond.halfW * 0.35);
    const padZ = Math.min(1.15, pond.halfD * 0.35);
    return {
      xM: Math.max(pond.centerX - (pond.halfW - padX), Math.min(pond.centerX + (pond.halfW - padX), xM)),
      zM: Math.max(pond.centerZ - (pond.halfD - padZ), Math.min(pond.centerZ + (pond.halfD - padZ), zM)),
    };
  }

  private pickNextWaterPatrolPoint(r: SimRobotNode): WorldPoint2D {
    const pond = AQUACULTURE_POND_BY_ID[r.assignedPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
    const spanX = Math.max(1.2, pond.halfW - 1.55);
    const spanZ = Math.max(1.2, pond.halfD - 1.55);
    const rx = (this.rand() * 2 - 1) * spanX;
    const rz = (this.rand() * 2 - 1) * spanZ;
    return this.clampWaterBotTarget(pond, pond.centerX + rx, pond.centerZ + rz);
  }

  private pickLowestReservePondId(excludePondId?: FishPondSpec['id'] | null): FishPondSpec['id'] {
    let bestId: FishPondSpec['id'] = AQUACULTURE_PONDS[0].id;
    let bestScore = Infinity;
    for (const pond of AQUACULTURE_PONDS) {
      const state = this.pondStates.get(pond.id);
      const ratio = state ? state.hopperFeedKg / Math.max(1, state.hopperCapacityKg) : 0.5;
      const busyBonus = this.robots.some(
        (b) => b.role === 'transport' && b.transportPhase === 'deliver_pond' && b.targetPondId === pond.id
      )
        ? 0.28
        : 0;
      const samePenalty = excludePondId === pond.id ? 0.12 : 0;
      const score = ratio + busyBonus + samePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestId = pond.id;
      }
    }
    return bestId;
  }

  private updateBotPath(
    r: SimRobotNode,
    idx: number,
    countReroute = true,
    blockedSet?: Set<string>
  ): void {
    if (r.role === 'water_feeder') {
      const pond = AQUACULTURE_POND_BY_ID[r.assignedPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
      const clamped =
        r.commandMode === 'charge' || r.commandMode === 'return' || r.roamPhase === 'transit'
          ? { xM: pond.waterDockX, zM: pond.waterDockZ }
          : this.clampWaterBotTarget(pond, r.targetX, r.targetZ);
      r.targetX = clamped.xM;
      r.targetZ = clamped.zM;
      r.pathWaypoints = [{ xM: clamped.xM, zM: clamped.zM }];
      return;
    }
    const activeBlocked = blockedSet ?? this.getCombinedBlockedSet();
    let goal: WorldPoint2D;
    if (r.commandMode === 'charge') {
      const dock = this.getChargingDockSlot(idx);
      const safeDock = this.ensureWalkableTarget(dock.dockX, dock.dockZ);
      r.targetX = safeDock.xM;
      r.targetZ = safeDock.zM;
      goal = safeDock;
    } else if (r.commandMode === 'return') {
      const dockAngle = (idx / Math.max(1, this.robots.length)) * Math.PI * 2;
      const dockRadius = 4.65;
      goal = this.ensureWalkableTarget(
        Math.cos(dockAngle) * dockRadius,
        Math.sin(dockAngle) * dockRadius
      );
    } else {
      const safeGoal = this.ensureWalkableTarget(r.targetX, r.targetZ);
      r.targetX = safeGoal.xM;
      r.targetZ = safeGoal.zM;
      goal = safeGoal;
    }

    r.pathWaypoints = computeAStarPath(
      { xM: r.xM, zM: r.zM },
      goal,
      activeBlocked,
      this.pathingMode
    );
    if (countReroute) {
      r.rerouteCount += 1;
      this.totalPathReroutes += 1;
    }
  }

  private doesRouteIntersectSet(r: SimRobotNode, hazardCells: ReadonlySet<string>): boolean {
    if (hazardCells.size === 0) return false;
    const curCell = worldToGridCell(r.xM, r.zM);
    if (hazardCells.has(cellKey(curCell.col, curCell.row))) return true;
    const goalCell = worldToGridCell(r.targetX, r.targetZ);
    if (hazardCells.has(cellKey(goalCell.col, goalCell.row))) return true;

    const pts: WorldPoint2D[] = [
      { xM: r.xM, zM: r.zM },
      ...r.pathWaypoints.map((w) => ({ xM: w.xM, zM: w.zM })),
    ];
    if (
      pts.length === 1 ||
      Math.hypot(
        pts[pts.length - 1].xM - r.targetX,
        pts[pts.length - 1].zM - r.targetZ
      ) > 0.25
    ) {
      pts.push({ xM: r.targetX, zM: r.targetZ });
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dist = Math.hypot(b.xM - a.xM, b.zM - a.zM);
      const samples = Math.max(2, Math.ceil(dist / 1.1));
      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const c = worldToGridCell(a.xM + (b.xM - a.xM) * t, a.zM + (b.zM - a.zM) * t);
        if (hazardCells.has(cellKey(c.col, c.row))) {
          return true;
        }
      }
    }
    return false;
  }

  private recomputeAffectedBotPaths(countReroute = true): number {
    const combined = this.getCombinedBlockedSet();
    let rerouted = 0;
    for (let i = 0; i < this.robots.length; i++) {
      const r = this.robots[i];
      if (r.role === 'water_feeder' || r.commandMode === 'hold' || r.commandMode === 'manual') continue;
      const curCell = worldToGridCell(r.xM, r.zM);
      const curBlocked = combined.has(cellKey(curCell.col, curCell.row));
      if (curBlocked) {
        const nearest = findNearestWalkableCell(curCell.col, curCell.row, combined);
        if (nearest) {
          const w = gridCellToWorld(nearest.col, nearest.row);
          r.xM = w.xM;
          r.zM = w.zM;
        }
      }
      if (
        curBlocked ||
        this.doesRouteIntersectSet(r, this.dynamicCellSet) ||
        r.pathWaypoints.length === 0
      ) {
        this.updateBotPath(r, i, countReroute, combined);
        rerouted += 1;
      }
    }
    return rerouted;
  }

  private recomputeAllBotPaths(countReroute = true): void {
    const combined = this.getCombinedBlockedSet();
    for (let i = 0; i < this.robots.length; i++) {
      const r = this.robots[i];
      if (r.role === 'water_feeder') {
        this.updateBotPath(r, i, false, combined);
        continue;
      }
      // Push robot gently out if user dropped a barrier directly onto its current cell
      const curCell = worldToGridCell(r.xM, r.zM);
      if (combined.has(cellKey(curCell.col, curCell.row))) {
        const nearest = findNearestWalkableCell(curCell.col, curCell.row, combined);
        if (nearest) {
          const w = gridCellToWorld(nearest.col, nearest.row);
          r.xM = w.xM;
          r.zM = w.zM;
        }
      }
      this.updateBotPath(r, i, countReroute, combined);
    }
  }

  private spawnDynamicObstaclesWave(count: number, preferCorridors = true): number {
    const occupiedRobotCells = new Set<string>();
    const corridorCells: GridCoord[] = [];
    for (const r of this.robots) {
      const rc = worldToGridCell(r.xM, r.zM);
      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          occupiedRobotCells.add(cellKey(rc.col + dc, rc.row + dr));
        }
      }
      if (preferCorridors && r.role === 'weeding' && r.commandMode !== 'hold') {
        const midX = r.xM + (r.targetX - r.xM) * (0.35 + this.rand() * 0.35);
        const midZ = r.zM + (r.targetZ - r.zM) * (0.35 + this.rand() * 0.35);
        corridorCells.push(worldToGridCell(midX, midZ));
        for (const wp of r.pathWaypoints.slice(0, 3)) {
          corridorCells.push(worldToGridCell(wp.xM, wp.zM));
        }
      }
    }

    const kinds: DynamicObstacleKind[] = ['vehicle', 'equipment', 'wildlife'];
    let spawned = 0;
    let attempts = 0;
    while (spawned < count && attempts < count * 18) {
      attempts += 1;
      let col: number;
      let row: number;
      if (corridorCells.length > 0 && this.rand() < 0.65) {
        const pick = corridorCells[Math.floor(this.rand() * corridorCells.length)];
        col = pick.col;
        row = pick.row;
      } else {
        col = Math.floor(this.rand() * OBSTACLE_GRID_COLS);
        row = Math.floor(this.rand() * OBSTACLE_GRID_ROWS);
      }

      if (col < 0 || col >= OBSTACLE_GRID_COLS || row < 0 || row >= OBSTACLE_GRID_ROWS) {
        continue;
      }
      const key = cellKey(col, row);
      if (
        isControlCenterCell(col, row) ||
        isChargingStationCell(col, row) ||
        this.blockedCellSet.has(key) ||
        this.dynamicCellSet.has(key) ||
        occupiedRobotCells.has(key)
      ) {
        continue;
      }

      const worldPt = gridCellToWorld(col, row);
      const kind = kinds[(this.dynamicObstacleSeq + spawned) % kinds.length];
      const obs: DynamicObstacleCell = {
        id: `dyn-${this.dynamicObstacleSeq++}`,
        col,
        row,
        xM: Number(worldPt.xM.toFixed(2)),
        zM: Number(worldPt.zM.toFixed(2)),
        kind,
        spawnedAtSimS: Number(this.simTimeS.toFixed(1)),
        expiresAtSimS: Number((this.simTimeS + 7.5 + this.rand() * 7.5).toFixed(1)),
      };
      this.dynamicObstacles.push(obs);
      this.dynamicCellSet.add(key);
      spawned += 1;
    }

    return spawned;
  }

  public getDynamicObstaclesEnabled(): boolean {
    return this.dynamicObstaclesEnabled;
  }

  public getDynamicObstacles(): DynamicObstacleCell[] {
    return this.dynamicObstacles.map((o) => ({ ...o }));
  }

  public setDynamicObstaclesEnabled(enabled: boolean): void {
    if (this.dynamicObstaclesEnabled === enabled) return;
    this.dynamicObstaclesEnabled = enabled;
    this.persistDynamicObstaclesSettingToBackend();

    if (enabled) {
      const needed = Math.max(0, 5 - this.dynamicObstacles.length);
      if (needed > 0) {
        this.spawnDynamicObstaclesWave(needed, true);
      }
      this.nextDynamicSpawnAtS = this.simTimeS + 3.2;
      const rerouted = this.recomputeAffectedBotPaths(true);
      this.pushAudit(
        'TELEOP',
        `Dynamic Obstacles enabled: spawned ${this.dynamicObstacles.length} transient D3 grid hazards; A* recalculated ${rerouted} active route(s).`
      );
    } else {
      const clearedCount = this.dynamicObstacles.length;
      this.dynamicObstacles = [];
      this.dynamicCellSet.clear();
      this.recomputeAllBotPaths(true);
      this.pushAudit(
        'TELEOP',
        `Dynamic Obstacles disabled: cleared ${clearedCount} transient hazards and restored baseline A* routes.`
      );
    }
  }

  public spawnRandomDynamicObstacles(count = 3): number {
    if (!this.dynamicObstaclesEnabled) {
      this.dynamicObstaclesEnabled = true;
      this.persistDynamicObstaclesSettingToBackend();
    }
    const spawned = this.spawnDynamicObstaclesWave(Math.max(1, Math.min(6, count)), true);
    while (this.dynamicObstacles.length > 10) {
      const oldest = this.dynamicObstacles.shift();
      if (oldest) {
        this.dynamicCellSet.delete(cellKey(oldest.col, oldest.row));
      }
    }
    const rerouted = this.recomputeAffectedBotPaths(true);
    if (spawned > 0) {
      this.pushAudit(
        'TELEOP',
        `Spawned ${spawned} dynamic obstacle(s) on D3 grid — recalculated ${rerouted} A* route(s).`
      );
    }
    return spawned;
  }

  public getStaticBarriers(): StaticBarrierCell[] {
    return Array.from(this.staticBarriers.values());
  }

  public setStaticBarrier(
    col: number,
    row: number,
    blocked: boolean,
    kind: StaticBarrierKind = 'barrier'
  ): boolean {
    if (col < 0 || col >= OBSTACLE_GRID_COLS || row < 0 || row >= OBSTACLE_GRID_ROWS) {
      return false;
    }
    if (blocked && (isControlCenterCell(col, row) || isChargingStationCell(col, row))) {
      return false;
    }
    const key = cellKey(col, row);
    const alreadyBlocked = this.staticBarriers.has(key);
    if (blocked) {
      if (alreadyBlocked && this.staticBarriers.get(key)?.kind === kind) return false;
      this.staticBarriers.set(key, { col, row, kind });
      this.blockedCellSet.add(key);
    } else {
      if (!alreadyBlocked) return false;
      this.staticBarriers.delete(key);
      this.blockedCellSet.delete(key);
    }
    this.persistStaticBarriersToBackend();
    this.recomputeAllBotPaths(true);
    return true;
  }

  public setStaticBarriers(cells: StaticBarrierCell[]): void {
    this.staticBarriers.clear();
    this.blockedCellSet.clear();
    for (const b of cells) {
      if (
        b.col >= 0 &&
        b.col < OBSTACLE_GRID_COLS &&
        b.row >= 0 &&
        b.row < OBSTACLE_GRID_ROWS &&
        !isControlCenterCell(b.col, b.row) &&
        !isChargingStationCell(b.col, b.row)
      ) {
        const key = cellKey(b.col, b.row);
        this.staticBarriers.set(key, { col: b.col, row: b.row, kind: b.kind });
        this.blockedCellSet.add(key);
      }
    }
    this.persistStaticBarriersToBackend();
    this.recomputeAllBotPaths(true);
  }

  public clearStaticBarriers(): void {
    if (this.staticBarriers.size === 0) return;
    this.staticBarriers.clear();
    this.blockedCellSet.clear();
    this.persistStaticBarriersToBackend();
    this.recomputeAllBotPaths(true);
    this.pushAudit('TELEOP', 'Obstacle Map cleared: all fleet A* routes restored to direct corridors.');
  }

  public loadBarrierPreset(preset: 'chicane' | 'wall_gap' | 'double_berm' | 'clear'): void {
    const cells = makeBarrierPreset(preset);
    this.setStaticBarriers(cells);
    this.pushAudit(
      'TELEOP',
      preset === 'clear'
        ? 'Obstacle Map cleared via preset.'
        : `Obstacle Map loaded "${preset}" (${cells.length} barriers) — fleet replanned A* routes.`
    );
  }

  private loadWeatherFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(WEATHER_OVERLAY_STORAGE_KEY);
        if (raw) {
          this.weatherConfig = normalizeWeatherConfig(
            JSON.parse(raw) as Partial<WeatherOverlayConfig>
          );
        }
      }
    } catch {
      this.weatherConfig = { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
    }
  }

  public getWeatherConditions(): WeatherOverlayConfig {
    return { ...this.weatherConfig };
  }

  public setWeatherConditions(cfg: Partial<WeatherOverlayConfig>): void {
    this.weatherConfig = normalizeWeatherConfig({
      ...this.weatherConfig,
      ...cfg,
    });
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          WEATHER_OVERLAY_STORAGE_KEY,
          JSON.stringify(this.weatherConfig)
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  public getCoordinationMode(): CollaborativePathMode {
    return this.coordinationMode;
  }

  public setCoordinationMode(mode: CollaborativePathMode): void {
    const modeChanged = this.coordinationMode !== mode;
    this.coordinationMode = mode;
    if (mode === 'adaptive_swarm') {
      this.adaptivePathingEnabled = true;
    }
    if (!modeChanged) return;
    const weedingBots = this.robots.filter((r) => r.role === 'weeding');
    for (let i = 0; i < weedingBots.length; i++) {
      const bot = weedingBots[i];
      const robotIdx = this.robots.indexOf(bot);
      if (bot.commandMode !== 'hold' && bot.commandMode !== 'manual' && bot.commandMode !== 'return' && bot.commandMode !== 'charge') {
        this.pickNextRoamTarget(bot, robotIdx);
      }
    }
    this.updateCollaborativePartners();
    this.pushAudit(
      'TELEOP',
      `Collaborative pathing mode set to ${mode.toUpperCase()} across ${weedingBots.length} weeding robots.`
    );
  }

  public getFormationConfig(): SwarmFormationConfig {
    return { ...this.formationConfig };
  }

  public setFormationControlEnabled(enabled: boolean): void {
    if (this.formationConfig.enabled === enabled) return;
    this.formationConfig = { ...this.formationConfig, enabled };
    if (enabled) {
      this.coordinationMode = 'row_sync';
      this.formationSweepProgress = 0.06;
      const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
      this.advanceFormationSweepSupervisor(0, weatherImpact.speedMultiplier);
      this.pushAudit(
        'TELEOP',
        `Multi-Robot Formation Control ENABLED (${this.formationConfig.pattern.replace('_', ' ')} · ${this.formationConfig.laneSpacingM.toFixed(1)} m lane spacing).`
      );
    } else {
      this.formationSlotMap.clear();
      const weedingBots = this.robots.filter((r) => r.role === 'weeding');
      for (let i = 0; i < weedingBots.length; i++) {
        const bot = weedingBots[i];
        const robotIdx = this.robots.indexOf(bot);
        if (
          bot.commandMode !== 'hold' &&
          bot.commandMode !== 'manual' &&
          bot.commandMode !== 'return' &&
          bot.commandMode !== 'charge'
        ) {
          this.pickNextRoamTarget(bot, robotIdx);
        }
      }
      this.pushAudit(
        'TELEOP',
        'Multi-Robot Formation Control DISABLED — fleet returned to autonomous swarm routing.'
      );
    }
    this.updateCollaborativePartners();
  }

  public updateFormationConfig(patch: Partial<SwarmFormationConfig>): void {
    this.formationConfig = {
      ...this.formationConfig,
      ...patch,
      laneSpacingM: Math.max(
        1.0,
        Math.min(2.1, Number((patch.laneSpacingM ?? this.formationConfig.laneSpacingM).toFixed(2)))
      ),
      staggerLagM: Math.max(
        0.5,
        Math.min(2.4, Number((patch.staggerLagM ?? this.formationConfig.staggerLagM).toFixed(2)))
      ),
      syncSpeedMps: Math.max(
        0.5,
        Math.min(1.4, Number((patch.syncSpeedMps ?? this.formationConfig.syncSpeedMps).toFixed(2)))
      ),
    };
    if (this.formationConfig.enabled) {
      const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
      this.advanceFormationSweepSupervisor(0, weatherImpact.speedMultiplier);
      this.updateCollaborativePartners();
    }
    this.pushAudit(
      'TELEOP',
      `Updated parallel formation pattern to ${this.formationConfig.pattern.replace('_', ' ')} (${this.formationConfig.laneSpacingM.toFixed(1)} m lanes @ ${this.formationConfig.syncSpeedMps.toFixed(2)} m/s).`
    );
  }

  private advanceFormationSweepSupervisor(dt: number, speedMult: number): void {
    this.formationSlotMap.clear();
    if (!this.formationConfig.enabled) return;

    const spanM = 7.4;
    if (dt > 0) {
      this.formationSweepProgress +=
        (this.formationConfig.syncSpeedMps * speedMult * dt) / spanM;
      if (this.formationSweepProgress >= 1) {
        this.formationSweepProgress = 0.04;
        this.formationPassIndex += 1;
        if (this.formationConfig.reverseOnRowEnd) {
          this.formationSweepDir =
            this.formationSweepDir === 'eastbound' ? 'westbound' : 'eastbound';
        }
        if (this.formationPassIndex % 2 === 1) {
          this.formationBaseFieldIdx =
            (this.formationBaseFieldIdx + 1) % ALL_CULTIVATED_FIELDS.length;
        }
      }
    }

    const eligible = this.robots
      .filter(
        (r) =>
          r.role === 'weeding' &&
          !r.recharging &&
          r.activeMissionTaskId === null &&
          r.commandMode !== 'hold' &&
          r.commandMode !== 'manual' &&
          r.commandMode !== 'return' &&
          r.commandMode !== 'charge'
      )
      .sort((a, b) => a.deviceId.localeCompare(b.deviceId));

    if (eligible.length === 0) return;

    const lanesPerSquad = 4;
    const numSquadrons = Math.ceil(eligible.length / lanesPerSquad);
    const dirSign = this.formationSweepDir === 'eastbound' ? 1 : -1;

    for (let s = 0; s < numSquadrons; s++) {
      const squadBots = eligible.slice(s * lanesPerSquad, (s + 1) * lanesPerSquad);
      const plotIdx = (this.formationBaseFieldIdx + s) % ALL_CULTIVATED_FIELDS.length;
      const plot = ALL_CULTIVATED_FIELDS[plotIdx];
      const maxOffsetZ = Math.max(0.8, plot.plotHalfD - 0.55);
      const sweepHalfSpan = Math.max(1.5, plot.plotHalfW * 0.84);

      for (let laneIdx = 0; laneIdx < squadBots.length; laneIdx++) {
        const bot = squadBots[laneIdx];
        const robotIdx = this.robots.indexOf(bot);
        const rawOffsetZ =
          (laneIdx - (squadBots.length - 1) * 0.5) * this.formationConfig.laneSpacingM;
        const clampedOffsetZ = Math.max(-maxOffsetZ, Math.min(maxOffsetZ, rawOffsetZ));

        let u = 0;
        if (this.formationConfig.pattern === 'parallel_abreast') {
          u = dirSign * (-1 + 2 * this.formationSweepProgress);
        } else if (this.formationConfig.pattern === 'staggered_echelon') {
          const lagFrac =
            (laneIdx * this.formationConfig.staggerLagM) / Math.max(1, sweepHalfSpan * 2);
          const pEff = Math.max(
            0.02,
            Math.min(1, this.formationSweepProgress - lagFrac * 0.72)
          );
          u = dirSign * (-1 + 2 * pEff);
        } else {
          // dual_counter_sweep: adjacent lanes counter-sweep symmetrically
          const laneDir = laneIdx % 2 === 0 ? dirSign : -dirSign;
          u = laneDir * (-1 + 2 * this.formationSweepProgress);
        }

        const rawSlotX = plot.centerX + u * sweepHalfSpan;
        const rawSlotZ = plot.centerZ + clampedOffsetZ;
        const safePt = this.ensureWalkableTarget(rawSlotX, rawSlotZ);

        const prevShift = Math.hypot(bot.targetX - safePt.xM, bot.targetZ - safePt.zM);
        bot.targetFieldIdx = plotIdx;
        bot.targetX = safePt.xM;
        bot.targetZ = safePt.zM;
        if (dt === 0 || prevShift > 0.6 || bot.pathWaypoints.length === 0) {
          this.updateBotPath(bot, robotIdx, false);
        }

        const crossTrackErrorM = Number(
          Math.hypot(bot.xM - safePt.xM, bot.zM - safePt.zM).toFixed(2)
        );
        this.formationSlotMap.set(bot.deviceId, {
          deviceId: bot.deviceId,
          squadronIndex: s,
          laneIndex: laneIdx,
          fieldId: plot.id,
          fieldLabel: plot.shortLabel,
          slotX: Number(safePt.xM.toFixed(2)),
          slotZ: Number(safePt.zM.toFixed(2)),
          crossTrackErrorM,
        });
      }
    }
  }

  private buildFormationSnapshot(): SwarmFormationSnapshot {
    const slots = Array.from(this.formationSlotMap.values());
    if (!this.formationConfig.enabled || slots.length === 0) {
      return {
        config: { ...this.formationConfig },
        activeUnits: slots.length,
        activeSquadrons: 0,
        sweepPassIndex: this.formationPassIndex,
        sweepDirection: this.formationSweepDir,
        cohesionPct: this.formationConfig.enabled ? 100 : 0,
        totalSwathWidthM: 0,
        slots,
      };
    }

    const squadrons = new Set(slots.map((s) => s.squadronIndex));
    const avgErr =
      slots.reduce((acc, s) => acc + s.crossTrackErrorM, 0) / Math.max(1, slots.length);
    const cohesionPct = Math.max(
      18,
      Math.min(100, Math.round(100 - avgErr * 12.5))
    );
    const lanesMax = Math.min(4, slots.length);
    const totalSwathWidthM = Number(
      (Math.max(0, lanesMax - 1) * this.formationConfig.laneSpacingM + 0.85).toFixed(1)
    );

    return {
      config: { ...this.formationConfig },
      activeUnits: slots.length,
      activeSquadrons: squadrons.size,
      sweepPassIndex: this.formationPassIndex,
      sweepDirection: this.formationSweepDir,
      cohesionPct,
      totalSwathWidthM,
      slots,
    };
  }

  public getPathingMode(): FleetPathingMode {
    return this.pathingMode;
  }

  public setPathingMode(mode: FleetPathingMode): void {
    if (this.pathingMode === mode) return;
    this.pathingMode = mode;
    this.persistPathingModeToBackend();
    this.recomputeAllBotPaths(true);
    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
    for (const r of this.robots) {
      this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
    }
    this.pushAudit(
      'TELEOP',
      mode === 'energy_efficient'
        ? 'Pathing Mode switched to ENERGY-EFFICIENT (Terrain-Aware A* routing & eco torque profile).'
        : 'Pathing Mode switched to SHORTEST PATH (Euclidean A* direct routing).'
    );
  }

  public applyScenarioState(state: FleetScenarioState, scenarioLabel?: string): void {
    // 1. Apply weather overlay conditions first so electrical/pathing metrics align immediately
    this.setWeatherConditions(state.weather);
    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);

    // 2. Replace static obstacle barriers before resolving walkable robot spawns & A* routes
    this.staticBarriers.clear();
    this.blockedCellSet.clear();
    for (const b of state.barriers) {
      if (
        b.col >= 0 &&
        b.col < OBSTACLE_GRID_COLS &&
        b.row >= 0 &&
        b.row < OBSTACLE_GRID_ROWS &&
        !isControlCenterCell(b.col, b.row) &&
        !isChargingStationCell(b.col, b.row)
      ) {
        const key = cellKey(b.col, b.row);
        this.staticBarriers.set(key, { col: b.col, row: b.row, kind: b.kind });
        this.blockedCellSet.add(key);
      }
    }
    this.persistStaticBarriersToBackend();

    // 3. Apply collaborative pathing mode
    this.coordinationMode = state.coordinationMode;

    // 4. Restore robot positions, headings, tools, and roles deterministically
    const existingById = new Map<string, SimRobotNode>();
    for (const r of this.robots) {
      existingById.set(r.deviceId, r);
    }
    const existingScouts = this.robots.filter((r) => r.role === 'surveillance');

    const incomingWeeding = state.robots.filter((r) => r.role === 'weeding');
    const incomingScouts = state.robots.filter((r) => r.role === 'surveillance');
    const finalRecords: ScenarioRobotPoseRecord[] = [
      ...incomingWeeding,
      ...(incomingScouts.length > 0
        ? incomingScouts
        : existingScouts.map((s) => ({
            deviceId: s.deviceId,
            role: 'surveillance' as const,
            xM: s.xM,
            zM: s.zM,
            headingRad: s.headingRad,
            tool: s.tool,
            commandMode: s.commandMode,
            userSpawned: s.userSpawned,
          }))),
    ];

    const restoredRobots: SimRobotNode[] = [];
    for (let i = 0; i < finalRecords.length; i++) {
      const rec = finalRecords[i];
      const clampedX = Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, rec.xM));
      const clampedZ = Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, rec.zM));
      const safePos = this.ensureWalkableTarget(clampedX, clampedZ);
      const nearestField = findNearestEstateField(safePos.xM, safePos.zM);
      const prev = existingById.get(rec.deviceId);
      const isWeeding = rec.role === 'weeding';
      const defaultSpeed = isWeeding ? 1.05 : 1.48;
      const distGw = sceneToVirtualDistanceM(0, 0, safePos.xM, safePos.zM);

      const bot: SimRobotNode = {
        deviceId: rec.deviceId,
        role: rec.role,
        fieldId: nearestField.id,
        isSupervisory: isWeeding && (rec.deviceId === 'rover-01' || i === 0),
        xM: safePos.xM,
        zM: safePos.zM,
        headingRad: rec.headingRad,
        speedMps: rec.commandMode === 'hold' ? 0 : defaultSpeed,
        nextTurnAt: this.simTimeS + 1.6,
        commandMode: rec.commandMode,
        roamPhase: isWeeding ? 'work' : 'transit',
        targetFieldIdx: Math.max(
          0,
          ALL_CULTIVATED_FIELDS.findIndex((f) => f.id === nearestField.id)
        ),
        targetX: safePos.xM,
        targetZ: safePos.zM,
        phaseUntilS: this.simTimeS + 6.5,
        tool: rec.tool,
        firing: false,
        lidarEnabled: prev ? prev.lidarEnabled : isWeeding ? this.lidarConfig.enabled : true,
        weedsCleared: prev?.weedsCleared ?? (isWeeding ? 4 : 0),
        anomaliesDetected: prev?.anomaliesDetected ?? (isWeeding ? 0 : 1),
        recharging: false,
        batteryPct: Math.max(82, Math.min(100, Math.round(prev?.batteryPct ?? 94))),
        sequence: (prev?.sequence ?? 100 + i * 7) + 1,
        state:
          rec.commandMode === 'hold'
            ? 'HOLD'
            : rec.commandMode === 'manual'
            ? 'MANUAL'
            : rec.commandMode === 'charge'
            ? 'CHARGING'
            : rec.commandMode === 'return'
            ? 'RETURNING'
            : isWeeding && rec.deviceId === 'rover-01'
            ? 'SUPERVISORY'
            : isWeeding
            ? 'WEEDING'
            : 'PATROL',
        activityText: `Loaded scenario pose in ${nearestField.shortLabel}`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: Math.round(-48 - (distGw / Math.max(200, this.config.rangeM)) * 46),
        snrDb: Number((15.2 - (distGw / Math.max(200, this.config.rangeM)) * 7.5).toFixed(1)),
        lastRxTime: this.simTimeS,
        ageS: 0,
        pathWaypoints: [],
        rerouteCount: 0,
        userSpawned: rec.userSpawned,
        coordinationPartnerId: null,
        distanceTraveledM: 0,
        energyConsumedWh: 0.05,
        instantPowerW: rec.tool === 'laser' ? 46 : rec.tool === 'grinder' ? 42 : 38,
        batteryVoltageV: 24.75,
        motorCurrentA: 1.5,
        activeMissionTaskId: null,
        taskDwellUntilS: 0,
        assignedZoneId: this.getAssignedZoneForBot(rec.deviceId, i),
        adaptiveQueue: [],
        ...this.createInitialSensorPacketWindow(0),
      };
      this.updateElectricalTelemetry(bot, bot.speedMps, weatherImpact.speedMultiplier);
      restoredRobots.push(bot);
    }

    if (restoredRobots.length > 0) {
      this.robots = restoredRobots;
    }

    if (this.manualBotId && !this.robots.some((r) => r.deviceId === this.manualBotId)) {
      this.manualBotId = null;
    }

    this.coveredFieldIds = new Set();
    for (let i = 0; i < this.robots.length; i++) {
      const bot = this.robots[i];
      this.coveredFieldIds.add(bot.fieldId);
      if (bot.commandMode !== 'hold' && bot.commandMode !== 'manual' && bot.commandMode !== 'return' && bot.commandMode !== 'charge') {
        this.pickNextRoamTarget(bot, i);
      }
      bot.activityText = this.computeActivityText(bot);
    }

    this.resetCoverageHeatmap();
    if (state.pathingMode === 'shortest' || state.pathingMode === 'energy_efficient') {
      this.pathingMode = state.pathingMode;
      this.persistPathingModeToBackend();
    }
    if (typeof state.dynamicObstaclesEnabled === 'boolean') {
      this.dynamicObstaclesEnabled = state.dynamicObstaclesEnabled;
      this.persistDynamicObstaclesSettingToBackend();
    }
    this.dynamicObstacles = [];
    this.dynamicCellSet.clear();
    if (this.dynamicObstaclesEnabled) {
      this.spawnDynamicObstaclesWave(5, true);
      this.nextDynamicSpawnAtS = this.simTimeS + 3.2;
    }
    this.recomputeAllBotPaths(true);
    this.updateCollaborativePartners();

    this.pushAudit(
      'OK',
      `Scenario${scenarioLabel ? ` "${scenarioLabel}"` : ''} loaded (${this.staticBarriers.size} grid barriers, ${incomingWeeding.length} weeding robots, ${this.dynamicObstaclesEnabled ? `${this.dynamicObstacles.length} dynamic obstacles, ` : ''}${this.weatherConfig.enabled ? `${this.weatherConfig.windSpeedKmh} km/h wind / ${this.weatherConfig.rainIntensityPct}% rain` : 'weather off'}).`
    );
  }

  private getNextWeedingBotId(): string {
    const used = new Set(this.robots.map((r) => r.deviceId));
    for (let i = 1; i <= 99; i++) {
      const candidate = `rover-${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    return `rover-${Date.now().toString().slice(-3)}`;
  }

  private updateCollaborativePartners(): CollaborativeLinkRecord[] {
    const weeding = this.robots.filter(
      (r) => r.role === 'weeding' && r.commandMode !== 'hold'
    );
    for (const r of this.robots) {
      r.coordinationPartnerId = null;
    }
    if (weeding.length < 2) return [];

    const links: CollaborativeLinkRecord[] = [];
    const seenPairs = new Set<string>();

    if (this.formationConfig.enabled && this.formationSlotMap.size >= 2) {
      const bySquad = new Map<number, Array<{ bot: SimRobotNode; lane: number }>>();
      for (const b of weeding) {
        const slot = this.formationSlotMap.get(b.deviceId);
        if (!slot) continue;
        const arr = bySquad.get(slot.squadronIndex) ?? [];
        arr.push({ bot: b, lane: slot.laneIndex });
        bySquad.set(slot.squadronIndex, arr);
      }

      for (const group of bySquad.values()) {
        group.sort((a, b) => a.lane - b.lane);
        for (let k = 0; k < group.length - 1; k++) {
          const a = group[k].bot;
          const b = group[k + 1].bot;
          a.coordinationPartnerId = b.deviceId;
          if (!b.coordinationPartnerId) b.coordinationPartnerId = a.deviceId;
          const pairKey = a.deviceId < b.deviceId ? `${a.deviceId}::${b.deviceId}` : `${b.deviceId}::${a.deviceId}`;
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            links.push({
              from_id: a.deviceId,
              to_id: b.deviceId,
              link_kind: 'row_formation',
              distance_m: Number(Math.hypot(a.xM - b.xM, a.zM - b.zM).toFixed(1)),
            });
          }
        }
      }
      return links;
    }

    for (let i = 0; i < weeding.length; i++) {
      const a = weeding[i];
      let bestPartner: SimRobotNode | null = null;
      let bestScore = Infinity;

      for (let j = 0; j < weeding.length; j++) {
        if (i === j) continue;
        const b = weeding[j];
        const dist = Math.hypot(a.xM - b.xM, a.zM - b.zM);
        const samePlotBonus = a.targetFieldIdx === b.targetFieldIdx ? -8 : 0;
        const score = dist + (this.coordinationMode === 'row_sync' ? samePlotBonus : 0);
        if (score < bestScore) {
          bestScore = score;
          bestPartner = b;
        }
      }

      if (bestPartner) {
        a.coordinationPartnerId = bestPartner.deviceId;
        const pairKey =
          a.deviceId < bestPartner.deviceId
            ? `${a.deviceId}::${bestPartner.deviceId}`
            : `${bestPartner.deviceId}::${a.deviceId}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          const distM = Number(Math.hypot(a.xM - bestPartner.xM, a.zM - bestPartner.zM).toFixed(1));
          const linkKind: CollaborativeLinkRecord['link_kind'] =
            this.coordinationMode === 'row_sync' && a.targetFieldIdx === bestPartner.targetFieldIdx
              ? 'row_formation'
              : distM < 10.5
              ? 'deconfliction'
              : 'sector_handoff';
          links.push({
            from_id: a.deviceId,
            to_id: bestPartner.deviceId,
            link_kind: linkKind,
            distance_m: distM,
          });
        }
      }
    }

    return links;
  }

  public spawnWeedingRobot(options?: {
    xM?: number;
    zM?: number;
    tool?: TreatmentToolType;
    spawnLocation?: SpawnLocationPreset;
  }): string | null {
    const currentWeeding = this.robots.filter((r) => r.role === 'weeding');
    if (currentWeeding.length >= 20) return null;

    const id = this.getNextWeedingBotId();
    const tools: TreatmentToolType[] = ['flame', 'grinder', 'laser'];
    const tool = options?.tool ?? tools[currentWeeding.length % tools.length];
    const loc = options?.spawnLocation ?? 'distributed';

    let rawX = 0;
    let rawZ = 0;
    if (typeof options?.xM === 'number' && typeof options?.zM === 'number') {
      rawX = Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, options.xM));
      rawZ = Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, options.zM));
    } else if (loc === 'active_plot') {
      const heroPlot = ESTATE_FIELDS[0];
      const angle = (currentWeeding.length * 1.37) % (Math.PI * 2);
      rawX = heroPlot.centerX + Math.cos(angle) * 3.1;
      rawZ = heroPlot.centerZ + Math.sin(angle) * 2.1;
    } else if (loc === 'hub') {
      const angle = (currentWeeding.length * 0.85) % (Math.PI * 2);
      rawX = Math.cos(angle) * 4.8;
      rawZ = Math.sin(angle) * 4.8;
    } else {
      // Pick least-populated cultivated plot for instant distributed collaboration
      const counts = new Map<number, number>();
      for (const b of currentWeeding) {
        counts.set(b.targetFieldIdx, (counts.get(b.targetFieldIdx) ?? 0) + 1);
      }
      let bestPlotIdx = currentWeeding.length % ALL_CULTIVATED_FIELDS.length;
      let minCount = Infinity;
      for (let i = 0; i < ALL_CULTIVATED_FIELDS.length; i++) {
        const c = counts.get(i) ?? 0;
        if (c < minCount) {
          minCount = c;
          bestPlotIdx = i;
        }
      }
      const plot = ALL_CULTIVATED_FIELDS[bestPlotIdx];
      rawX = plot.centerX + (this.rand() - 0.5) * 3.2;
      rawZ = plot.centerZ + (this.rand() - 0.5) * 2.2;
    }

    const safeStart = this.ensureWalkableTarget(rawX, rawZ);
    const nearest = findNearestEstateField(safeStart.xM, safeStart.zM);

    const newBot: SimRobotNode = {
      deviceId: id,
      role: 'weeding',
      fieldId: nearest.id,
      isSupervisory: false,
      xM: safeStart.xM,
      zM: safeStart.zM,
      headingRad: (currentWeeding.length * 0.9) % (Math.PI * 2),
      speedMps: 1.15,
      nextTurnAt: this.simTimeS + 1.1,
      commandMode: 'auto',
      roamPhase: 'transit',
      targetFieldIdx: currentWeeding.length % ALL_CULTIVATED_FIELDS.length,
      targetX: safeStart.xM,
      targetZ: safeStart.zM,
      phaseUntilS: this.simTimeS + 8.5,
      tool,
      firing: false,
      lidarEnabled: this.lidarConfig.enabled,
      weedsCleared: 0,
      anomaliesDetected: 0,
      recharging: false,
      batteryPct: 96,
      sequence: 100 + currentWeeding.length * 7,
      state: 'AUTO',
      activityText: `Spawning at ${nearest.shortLabel} (${tool})`,
      estopOk: true,
      watchdogOk: true,
      online: true,
      linkMode: 'direct',
      nextHopId: null,
      hopCount: 1,
      rssiDbm: -62,
      snrDb: 13.0,
      lastRxTime: this.simTimeS,
      ageS: 0,
      pathWaypoints: [],
      rerouteCount: 0,
      userSpawned: true,
      coordinationPartnerId: null,
      distanceTraveledM: 0.5,
      energyConsumedWh: 0.08,
      instantPowerW: tool === 'laser' ? 46 : tool === 'grinder' ? 42 : 38,
      batteryVoltageV: 24.92,
      motorCurrentA: 1.56,
      activeMissionTaskId: null,
      taskDwellUntilS: 0,
      assignedZoneId: this.getAssignedZoneForBot(id, currentWeeding.length),
      adaptiveQueue: [],
      batterySohPct: Number(Math.max(55, this.batteryPhysicsConfig.baselineSohPct + 1.5).toFixed(2)),
      batteryCycles: 12,
      internalResistanceMohm: Math.round(this.batteryPhysicsConfig.internalResistanceMohm * 0.95),
      ...this.createInitialSensorPacketWindow(0),
    };

    // Insert before surveillance scout bots so robots[0] remains rover-01 and scouts stay grouped
    const firstScoutIdx = this.robots.findIndex((r) => r.role === 'surveillance');
    const insertIdx = firstScoutIdx >= 0 ? firstScoutIdx : this.robots.length;
    this.robots.splice(insertIdx, 0, newBot);

    this.pickNextRoamTarget(newBot, insertIdx);
    newBot.activityText = this.computeActivityText(newBot);
    this.updateCollaborativePartners();

    this.pushAudit(
      'OK',
      `Spawned weeding robot ${id} (${tool}) at (${safeStart.xM.toFixed(1)}m, ${safeStart.zM.toFixed(1)}m) in ${this.coordinationMode.toUpperCase()} coordination.`
    );
    return id;
  }

  public removeWeedingRobot(deviceId: string): boolean {
    const idx = this.robots.findIndex((r) => r.deviceId === deviceId && r.role === 'weeding');
    if (idx <= 0) return false; // Never remove rover-01
    if (this.manualBotId === deviceId) {
      this.manualBotId = null;
    }
    this.robots.splice(idx, 1);
    this.updateCollaborativePartners();
    this.pushAudit('TELEOP', `Decommissioned weeding robot ${deviceId} from active D3 grid fleet.`);
    return true;
  }

  public setWeedingRobotCount(
    targetCount: number,
    tool?: TreatmentToolType,
    spawnLocation?: SpawnLocationPreset
  ): void {
    const clamped = Math.max(1, Math.min(20, Math.round(targetCount)));
    let weeding = this.robots.filter((r) => r.role === 'weeding');
    while (weeding.length < clamped) {
      const spawned = this.spawnWeedingRobot({ tool, spawnLocation });
      if (!spawned) break;
      weeding = this.robots.filter((r) => r.role === 'weeding');
    }
    while (weeding.length > clamped && weeding.length > 1) {
      const last = weeding[weeding.length - 1];
      if (!this.removeWeedingRobot(last.deviceId)) break;
      weeding = this.robots.filter((r) => r.role === 'weeding');
    }
    this.updateCollaborativePartners();
  }

  public resetWeedingFleetDefault(count = 12): void {
    this.setWeedingRobotCount(Math.max(1, Math.min(12, count)));
    const weedingBots = this.robots.filter((r) => r.role === 'weeding');
    for (let i = 0; i < weedingBots.length; i++) {
      this.pickNextRoamTarget(weedingBots[i], this.robots.indexOf(weedingBots[i]));
    }
    this.updateCollaborativePartners();
  }

  private loadFleetConfigFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(FleetDigitalTwinSimulator.FLEET_CONFIG_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            autonomousMode?: boolean;
            autoRechargeConfig?: Partial<AutoRechargeConfig>;
            lidarConfig?: Partial<LidarConfig>;
            thermalLoadConfig?: Partial<ThermalLoadThresholdConfig>;
            batteryPhysicsConfig?: Partial<BatteryPhysicsConfig>;
          };
          if (typeof parsed.autonomousMode === 'boolean') {
            this.autonomousMode = parsed.autonomousMode;
          }
          if (parsed.autoRechargeConfig) {
            const thresh =
              typeof parsed.autoRechargeConfig.thresholdPct === 'number'
                ? Math.max(5, Math.min(35, Math.round(parsed.autoRechargeConfig.thresholdPct)))
                : this.autoRechargeConfig.thresholdPct;
            const warnThresh =
              typeof parsed.autoRechargeConfig.lowBatteryWarningPct === 'number'
                ? Math.max(
                    thresh + 3,
                    Math.min(55, Math.round(parsed.autoRechargeConfig.lowBatteryWarningPct))
                  )
                : Math.max(thresh + 3, this.autoRechargeConfig.lowBatteryWarningPct);
            this.autoRechargeConfig = {
              enabled:
                typeof parsed.autoRechargeConfig.enabled === 'boolean'
                  ? parsed.autoRechargeConfig.enabled
                  : this.autoRechargeConfig.enabled,
              thresholdPct: thresh,
              lowBatteryWarningPct: warnThresh,
              resumeTargetPct:
                typeof parsed.autoRechargeConfig.resumeTargetPct === 'number'
                  ? Math.max(thresh + 15, Math.min(100, Math.round(parsed.autoRechargeConfig.resumeTargetPct)))
                  : this.autoRechargeConfig.resumeTargetPct,
              overrideShiftCap:
                typeof parsed.autoRechargeConfig.overrideShiftCap === 'boolean'
                  ? parsed.autoRechargeConfig.overrideShiftCap
                  : this.autoRechargeConfig.overrideShiftCap,
            };
          }
          if (parsed.lidarConfig) {
            this.lidarConfig = {
              enabled:
                typeof parsed.lidarConfig.enabled === 'boolean'
                  ? parsed.lidarConfig.enabled
                  : this.lidarConfig.enabled,
              profile: parsed.lidarConfig.profile ?? this.lidarConfig.profile,
              rangeM:
                typeof parsed.lidarConfig.rangeM === 'number'
                  ? Math.max(4, Math.min(40, parsed.lidarConfig.rangeM))
                  : this.lidarConfig.rangeM,
              scanHz:
                typeof parsed.lidarConfig.scanHz === 'number'
                  ? Math.max(5, Math.min(20, parsed.lidarConfig.scanHz))
                  : this.lidarConfig.scanHz,
              fovDeg:
                parsed.lidarConfig.fovDeg === 180 ||
                parsed.lidarConfig.fovDeg === 270 ||
                parsed.lidarConfig.fovDeg === 360
                  ? parsed.lidarConfig.fovDeg
                  : this.lidarConfig.fovDeg,
            };
          }
          if (parsed.thermalLoadConfig) {
            const tw =
              typeof parsed.thermalLoadConfig.tempWarningC === 'number'
                ? Math.max(40, Math.min(78, Math.round(parsed.thermalLoadConfig.tempWarningC)))
                : this.thermalLoadConfig.tempWarningC;
            const tc =
              typeof parsed.thermalLoadConfig.tempCriticalC === 'number'
                ? Math.max(tw + 4, Math.min(92, Math.round(parsed.thermalLoadConfig.tempCriticalC)))
                : Math.max(tw + 4, this.thermalLoadConfig.tempCriticalC);
            const lw =
              typeof parsed.thermalLoadConfig.loadWarningPct === 'number'
                ? Math.max(45, Math.min(92, Math.round(parsed.thermalLoadConfig.loadWarningPct)))
                : this.thermalLoadConfig.loadWarningPct;
            const lc =
              typeof parsed.thermalLoadConfig.loadCriticalPct === 'number'
                ? Math.max(lw + 5, Math.min(100, Math.round(parsed.thermalLoadConfig.loadCriticalPct)))
                : Math.max(lw + 5, this.thermalLoadConfig.loadCriticalPct);
            this.thermalLoadConfig = {
              tempWarningC: tw,
              tempCriticalC: tc,
              loadWarningPct: lw,
              loadCriticalPct: lc,
              autoThermalDerate:
                typeof parsed.thermalLoadConfig.autoThermalDerate === 'boolean'
                  ? parsed.thermalLoadConfig.autoThermalDerate
                  : this.thermalLoadConfig.autoThermalDerate,
              coolingBoost:
                typeof parsed.thermalLoadConfig.coolingBoost === 'boolean'
                  ? parsed.thermalLoadConfig.coolingBoost
                  : this.thermalLoadConfig.coolingBoost,
            };
          }
          if (parsed.batteryPhysicsConfig) {
            this.setBatteryPhysicsConfig(parsed.batteryPhysicsConfig, {
              persist: false,
              rebaselinePacks: false,
              silentAudit: true,
            });
          }
        }
      }
    } catch {
      // Ignore invalid stored config
    }
  }

  private persistFleetConfigToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.FLEET_CONFIG_STORAGE_KEY,
          JSON.stringify({
            autonomousMode: this.autonomousMode,
            autoRechargeConfig: this.autoRechargeConfig,
            lidarConfig: this.lidarConfig,
            thermalLoadConfig: this.thermalLoadConfig,
            batteryPhysicsConfig: this.batteryPhysicsConfig,
          })
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private buildDefaultMissionHistory(): MissionHistoryRecord[] {
    return [
      {
        id: 'hist-c1',
        cycleLabel: 'Cycle 01',
        timestampLabel: '06:00',
        successRatePct: 86,
        areaCoveragePct: 74,
        weedsCleared: 92,
        anomaliesFlagged: 5,
        lidarActivePct: 60,
      },
      {
        id: 'hist-c2',
        cycleLabel: 'Cycle 02',
        timestampLabel: '08:30',
        successRatePct: 89,
        areaCoveragePct: 81,
        weedsCleared: 114,
        anomaliesFlagged: 7,
        lidarActivePct: 75,
      },
      {
        id: 'hist-c3',
        cycleLabel: 'Cycle 03',
        timestampLabel: '11:00',
        successRatePct: 91,
        areaCoveragePct: 85,
        weedsCleared: 126,
        anomaliesFlagged: 6,
        lidarActivePct: 85,
      },
      {
        id: 'hist-c4',
        cycleLabel: 'Cycle 04',
        timestampLabel: '13:30',
        successRatePct: 88,
        areaCoveragePct: 83,
        weedsCleared: 119,
        anomaliesFlagged: 8,
        lidarActivePct: 80,
      },
      {
        id: 'hist-c5',
        cycleLabel: 'Cycle 05',
        timestampLabel: '16:00',
        successRatePct: 93,
        areaCoveragePct: 89,
        weedsCleared: 138,
        anomaliesFlagged: 9,
        lidarActivePct: 92,
      },
      {
        id: 'hist-c6',
        cycleLabel: 'Cycle 06',
        timestampLabel: '18:30',
        successRatePct: 95,
        areaCoveragePct: 92,
        weedsCleared: 148,
        anomaliesFlagged: 11,
        lidarActivePct: 95,
      },
      {
        id: 'hist-c7',
        cycleLabel: 'Cycle 07',
        timestampLabel: '21:00',
        successRatePct: 96,
        areaCoveragePct: 94,
        weedsCleared: 154,
        anomaliesFlagged: 10,
        lidarActivePct: 100,
      },
    ];
  }

  private loadMissionHistoryFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(FleetDigitalTwinSimulator.MISSION_HISTORY_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MissionHistoryRecord[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.missionHistory = parsed.slice(-14);
            return;
          }
        }
      }
    } catch {
      // Fall back to default seeded history
    }
    this.missionHistory = this.buildDefaultMissionHistory();
    this.persistMissionHistoryToBackend();
  }

  private persistMissionHistoryToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.MISSION_HISTORY_STORAGE_KEY,
          JSON.stringify(this.missionHistory.slice(-14))
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private computeLiveCycleStats(): {
    successRatePct: number;
    areaCoveragePct: number;
    weedsCleared: number;
    anomaliesFlagged: number;
    lidarActivePct: number;
  } {
    const totalBots = Math.max(1, this.robots.length);
    const onlineCount = this.robots.filter((r) => r.online).length;
    const onlineRatio = onlineCount / totalBots;
    const lidarActiveCount = this.lidarConfig.enabled
      ? this.robots.filter((r) => r.lidarEnabled).length
      : 0;
    const lidarActivePct = Math.round((lidarActiveCount / totalBots) * 100);
    const lidarBonus = this.lidarConfig.enabled
      ? Math.min(8, (this.lidarConfig.rangeM / 40) * 5 + (this.lidarConfig.fovDeg === 360 ? 3 : 1.5))
      : -6;
    const faultCount = this.robots.filter(
      (r) => !r.watchdogOk || Math.abs(r.xM) >= ESTATE_HALF_X - 1.15 || Math.abs(r.zM) >= ESTATE_HALF_Z - 1.15
    ).length;

    const baseCoverage =
      (this.coveredFieldIds.size / ALL_CULTIVATED_FIELDS.length) * 86 +
      this.coverageSweepBoost * 14 +
      (lidarBonus > 0 ? 3 : 0);
    const areaCoveragePct = Math.round(Math.max(12, Math.min(100, baseCoverage)));

    const activeWorkRatio =
      this.robots.filter((r) => r.commandMode === 'auto' || r.commandMode === 'patrol').length / totalBots;
    const rawSuccess =
      74 +
      onlineRatio * 14 +
      activeWorkRatio * 6 +
      lidarBonus -
      faultCount * 3.5 -
      (this.config.gatewayFailed ? 10 : 0);
    const successRatePct = Math.round(Math.max(35, Math.min(99, rawSuccess)));

    const weedsCleared = this.robots.reduce((acc, r) => acc + r.weedsCleared, 0);
    const anomaliesFlagged = this.robots.reduce((acc, r) => acc + r.anomaliesDetected, 0);

    return {
      successRatePct,
      areaCoveragePct,
      weedsCleared,
      anomaliesFlagged,
      lidarActivePct,
    };
  }

  public recordMissionCheckpoint(label?: string): MissionHistoryRecord {
    const stats = this.computeLiveCycleStats();
    const nextIdx = this.missionHistory.length + 1;
    const now = new Date();
    const record: MissionHistoryRecord = {
      id: `hist-${Date.now().toString(36)}`,
      cycleLabel: label?.trim() || `Cycle ${String(nextIdx).padStart(2, '0')}`,
      timestampLabel: this.formatLocalHHMM(now),
      successRatePct: stats.successRatePct,
      areaCoveragePct: stats.areaCoveragePct,
      weedsCleared: stats.weedsCleared,
      anomaliesFlagged: stats.anomaliesFlagged,
      lidarActivePct: stats.lidarActivePct,
    };
    this.missionHistory = [...this.missionHistory.slice(-13), record];
    this.persistMissionHistoryToBackend();
    // Fold newly cleared live weeds into archived historical baseline
    const cellW = (ESTATE_HALF_X * 2) / COVERAGE_HEATMAP_COLS;
    const cellH = (ESTATE_HALF_Z * 2) / COVERAGE_HEATMAP_ROWS;
    const cellAreaM2 = cellW * cellH;
    for (let i = 0; i < this.weedPlotLookup.length; i++) {
      if (!this.weedPlotLookup[i]) continue;
      const cap = Math.max(0.5, this.weedInitialDensityGrid[i] * cellAreaM2);
      const liveFrac = this.weedLiveClearedCountGrid[i] / cap;
      if (liveFrac > 0.01) {
        this.weedHistClearanceGrid[i] = Math.min(0.96, this.weedHistClearanceGrid[i] + liveFrac * 0.45);
        this.weedLiveClearedCountGrid[i] *= 0.55;
        this.weedHistSweepsGrid[i] = Math.min(99, this.weedHistSweepsGrid[i] + 1);
      }
    }
    this.pushAudit(
      'OK',
      `Archived ${record.cycleLabel}: ${record.successRatePct}% mission success, ${record.areaCoveragePct}% area coverage (${record.anomaliesFlagged} anomalies).`
    );
    return { ...record };
  }

  public setAutonomousMode(enabled: boolean): void {
    this.autonomousMode = enabled;
    this.persistFleetConfigToBackend();
    if (enabled) {
      for (const r of this.robots) {
        if (r.commandMode === 'hold') {
          r.commandMode = r.role === 'surveillance' ? 'patrol' : 'auto';
          r.state = r.role === 'surveillance' ? 'SURVEILLANCE' : r.isSupervisory ? 'SUPERVISORY' : 'AUTO';
          r.activityText = this.computeActivityText(r);
        }
      }
      this.pushAudit(
        'OK',
        'Autonomous Fleet Supervisor enabled: auto-dispatch, battery recall/resume, and LiDAR perimeter guidance active.'
      );
    } else {
      this.pushAudit(
        'TELEOP',
        'Autonomous Fleet Supervisor paused: manual operator dispatch and recall rules active.'
      );
    }
  }

  public getAutoRechargeConfig(): AutoRechargeConfig {
    return { ...this.autoRechargeConfig };
  }

  private initializeFleetPackHealthFromModel(rebaselineCycles = false): void {
    const bp = this.batteryPhysicsConfig;
    const baseCycles =
      bp.degradationModel === 'fresh_pack'
        ? 18
        : bp.degradationModel === 'nominal_field'
        ? 280
        : bp.degradationModel === 'aged_fleet'
        ? 850
        : bp.degradationModel === 'accelerated_stress'
        ? 1240
        : Math.max(10, Math.round((100 - bp.baselineSohPct) * 45));

    this.robots.forEach((r, idx) => {
      const spreadOffset = ((idx % 5) - 2) * 0.85;
      const soh = Number(Math.max(52, Math.min(100, bp.baselineSohPct + spreadOffset)).toFixed(2));
      r.batterySohPct = soh;
      if (rebaselineCycles || typeof r.batteryCycles !== 'number') {
        r.batteryCycles = Math.max(0, baseCycles + (idx % 4) * 14);
      }
      r.internalResistanceMohm = Math.round(
        bp.internalResistanceMohm * (1 + ((100 - soh) / 100) * 1.25)
      );
    });
  }

  public getBatteryPhysicsConfig(): BatteryPhysicsConfig {
    return { ...this.batteryPhysicsConfig };
  }

  public setBatteryPhysicsConfig(
    patch: Partial<BatteryPhysicsConfig>,
    options?: { persist?: boolean; rebaselinePacks?: boolean; silentAudit?: boolean }
  ): BatteryPhysicsConfig {
    const next: BatteryPhysicsConfig = { ...this.batteryPhysicsConfig };
    let shouldRebaselinePacks = options?.rebaselinePacks ?? false;

    if (patch.dischargeProfile && patch.dischargeProfile !== 'custom') {
      const preset = DISCHARGE_PROFILE_PRESETS[patch.dischargeProfile];
      if (preset) {
        next.dischargeProfile = patch.dischargeProfile;
        next.dischargeMultiplier = preset.dischargeMultiplier;
        next.idleHotelMultiplier = preset.idleHotelMultiplier;
        next.toolLoadMultiplier = preset.toolLoadMultiplier;
      }
    } else if (patch.dischargeProfile === 'custom') {
      next.dischargeProfile = 'custom';
    }

    const customDischargeTouch =
      typeof patch.dischargeMultiplier === 'number' ||
      typeof patch.idleHotelMultiplier === 'number' ||
      typeof patch.toolLoadMultiplier === 'number';
    if (customDischargeTouch && !patch.dischargeProfile) {
      next.dischargeProfile = 'custom';
    }
    if (typeof patch.dischargeMultiplier === 'number' && !Number.isNaN(patch.dischargeMultiplier)) {
      next.dischargeMultiplier = Number(Math.max(0.4, Math.min(2.5, patch.dischargeMultiplier)).toFixed(2));
    }
    if (typeof patch.idleHotelMultiplier === 'number' && !Number.isNaN(patch.idleHotelMultiplier)) {
      next.idleHotelMultiplier = Number(Math.max(0.5, Math.min(2.0, patch.idleHotelMultiplier)).toFixed(2));
    }
    if (typeof patch.toolLoadMultiplier === 'number' && !Number.isNaN(patch.toolLoadMultiplier)) {
      next.toolLoadMultiplier = Number(Math.max(0.5, Math.min(2.2, patch.toolLoadMultiplier)).toFixed(2));
    }

    if (patch.degradationModel && patch.degradationModel !== 'custom') {
      const model = DEGRADATION_MODEL_PRESETS[patch.degradationModel];
      if (model) {
        next.degradationModel = patch.degradationModel;
        next.baselineSohPct = model.baselineSohPct;
        next.cycleFadePer100Pct = model.cycleFadePer100Pct;
        next.internalResistanceMohm = model.internalResistanceMohm;
        next.thermalAgingFactor = model.thermalAgingFactor;
        next.maxChargeRateScale = model.maxChargeRateScale;
        if (options?.rebaselinePacks === undefined) {
          shouldRebaselinePacks = true;
        }
      }
    } else if (patch.degradationModel === 'custom') {
      next.degradationModel = 'custom';
    }

    const customDegradeTouch =
      typeof patch.baselineSohPct === 'number' ||
      typeof patch.cycleFadePer100Pct === 'number' ||
      typeof patch.internalResistanceMohm === 'number' ||
      typeof patch.thermalAgingFactor === 'number' ||
      typeof patch.maxChargeRateScale === 'number';
    if (customDegradeTouch && !patch.degradationModel) {
      next.degradationModel = 'custom';
    }
    if (typeof patch.baselineSohPct === 'number' && !Number.isNaN(patch.baselineSohPct)) {
      next.baselineSohPct = Number(Math.max(55, Math.min(100, patch.baselineSohPct)).toFixed(1));
      if (options?.rebaselinePacks === undefined) {
        shouldRebaselinePacks = true;
      }
    }
    if (typeof patch.cycleFadePer100Pct === 'number' && !Number.isNaN(patch.cycleFadePer100Pct)) {
      next.cycleFadePer100Pct = Number(Math.max(0.01, Math.min(0.45, patch.cycleFadePer100Pct)).toFixed(3));
    }
    if (
      typeof patch.internalResistanceMohm === 'number' &&
      !Number.isNaN(patch.internalResistanceMohm)
    ) {
      next.internalResistanceMohm = Math.round(
        Math.max(35, Math.min(250, patch.internalResistanceMohm))
      );
    }
    if (typeof patch.thermalAgingFactor === 'number' && !Number.isNaN(patch.thermalAgingFactor)) {
      next.thermalAgingFactor = Number(Math.max(0.5, Math.min(3.5, patch.thermalAgingFactor)).toFixed(2));
    }
    if (typeof patch.maxChargeRateScale === 'number' && !Number.isNaN(patch.maxChargeRateScale)) {
      next.maxChargeRateScale = Number(Math.max(0.4, Math.min(1.5, patch.maxChargeRateScale)).toFixed(2));
    }

    this.batteryPhysicsConfig = next;
    if (shouldRebaselinePacks && this.robots.length > 0) {
      this.initializeFleetPackHealthFromModel(true);
    } else {
      for (const r of this.robots) {
        const soh = r.batterySohPct ?? next.baselineSohPct;
        r.internalResistanceMohm = Math.round(
          next.internalResistanceMohm * (1 + ((100 - soh) / 100) * 1.25)
        );
      }
    }

    if (options?.persist !== false) {
      this.persistFleetConfigToBackend();
    }
    if (!options?.silentAudit) {
      this.pushAudit(
        'TELEOP',
        `Updated battery physics: Discharge ${next.dischargeProfile} (${next.dischargeMultiplier}x) · Degradation ${next.degradationModel} (${next.baselineSohPct}% SoH, ${next.internalResistanceMohm} mΩ ESR).`
      );
    }
    return { ...this.batteryPhysicsConfig };
  }

  public applyFleetPackLifecycleAction(mode: 'recondition' | 'simulate_500_cycles'): BatteryPhysicsConfig {
    if (mode === 'recondition') {
      const updated = this.setBatteryPhysicsConfig(
        { degradationModel: 'fresh_pack' },
        { rebaselinePacks: true, silentAudit: true }
      );
      this.pushAudit(
        'OK',
        'Charging station pack reconditioning completed: all fleet packs restored to Fresh LiFePO4 (99.5% avg SoH).'
      );
      return updated;
    }

    const fadePer500 = Math.max(4.5, Math.min(16, this.batteryPhysicsConfig.cycleFadePer100Pct * 65));
    let minSoh = 100;
    for (const r of this.robots) {
      const prevSoh = r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct;
      const thermalFactor = (r.motorTempC ?? 36) > 55 ? 1.25 : 1.0;
      const nextSoh = Number(Math.max(52, prevSoh - fadePer500 * thermalFactor).toFixed(2));
      r.batterySohPct = nextSoh;
      r.batteryCycles = Math.round((r.batteryCycles ?? 0) + 500);
      r.internalResistanceMohm = Math.round(
        this.batteryPhysicsConfig.internalResistanceMohm * (1 + ((100 - nextSoh) / 100) * 1.4)
      );
      if (nextSoh < minSoh) minSoh = nextSoh;
    }
    const avgSoh =
      this.robots.length > 0
        ? Number(
            (
              this.robots.reduce((acc, r) => acc + (r.batterySohPct ?? 94), 0) / this.robots.length
            ).toFixed(1)
          )
        : 80;
    this.batteryPhysicsConfig = {
      ...this.batteryPhysicsConfig,
      degradationModel: 'custom',
      baselineSohPct: avgSoh,
    };
    this.persistFleetConfigToBackend();
    this.pushAudit(
      'TELEOP',
      `Simulated +500 deep charge/discharge cycles across fleet packs (avg SoH ${avgSoh}%, min ${minSoh.toFixed(1)}%).`
    );
    return { ...this.batteryPhysicsConfig };
  }

  public getThermalLoadConfig(): ThermalLoadThresholdConfig {
    return { ...this.thermalLoadConfig };
  }

  public setThermalLoadConfig(
    patch: Partial<ThermalLoadThresholdConfig>
  ): ThermalLoadThresholdConfig {
    const nextTempWarn =
      typeof patch.tempWarningC === 'number' && !Number.isNaN(patch.tempWarningC)
        ? Math.max(40, Math.min(78, Math.round(patch.tempWarningC)))
        : this.thermalLoadConfig.tempWarningC;
    const nextTempCrit =
      typeof patch.tempCriticalC === 'number' && !Number.isNaN(patch.tempCriticalC)
        ? Math.max(nextTempWarn + 4, Math.min(92, Math.round(patch.tempCriticalC)))
        : Math.max(nextTempWarn + 4, this.thermalLoadConfig.tempCriticalC);
    const nextLoadWarn =
      typeof patch.loadWarningPct === 'number' && !Number.isNaN(patch.loadWarningPct)
        ? Math.max(45, Math.min(92, Math.round(patch.loadWarningPct)))
        : this.thermalLoadConfig.loadWarningPct;
    const nextLoadCrit =
      typeof patch.loadCriticalPct === 'number' && !Number.isNaN(patch.loadCriticalPct)
        ? Math.max(nextLoadWarn + 5, Math.min(100, Math.round(patch.loadCriticalPct)))
        : Math.max(nextLoadWarn + 5, this.thermalLoadConfig.loadCriticalPct);

    this.thermalLoadConfig = {
      tempWarningC: nextTempWarn,
      tempCriticalC: nextTempCrit,
      loadWarningPct: nextLoadWarn,
      loadCriticalPct: nextLoadCrit,
      autoThermalDerate:
        typeof patch.autoThermalDerate === 'boolean'
          ? patch.autoThermalDerate
          : this.thermalLoadConfig.autoThermalDerate,
      coolingBoost:
        typeof patch.coolingBoost === 'boolean'
          ? patch.coolingBoost
          : this.thermalLoadConfig.coolingBoost,
    };
    this.persistFleetConfigToBackend();

    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
    for (const r of this.robots) {
      this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
    }

    return { ...this.thermalLoadConfig };
  }

  public toggleThermalLoadStressTest(forceActive?: boolean): boolean {
    const nextActive =
      typeof forceActive === 'boolean' ? forceActive : !this.thermalStressActive;
    this.thermalStressActive = nextActive;

    const candidates = this.robots.filter(
      (r) => !r.recharging && r.commandMode !== 'hold' && r.commandMode !== 'charge'
    );
    const targets = candidates.slice(0, 3);
    for (const r of this.robots) {
      r.thermalStressInjected = false;
    }

    if (nextActive) {
      for (const r of targets) {
        r.thermalStressInjected = true;
        r.motorLoadPct = Math.min(98, Math.max(r.motorLoadPct ?? 45, this.thermalLoadConfig.loadCriticalPct + 4));
        r.motorTempC = Math.min(
          88,
          Math.max(r.motorTempC ?? 42, this.thermalLoadConfig.tempCriticalC + 3.5)
        );
        r.driverTempC = Math.min(78, Math.max(r.driverTempC ?? 36, this.thermalLoadConfig.tempWarningC + 5));
      }
      this.pushAudit(
        'TELEOP',
        `Hardware Thermal & Torque Stress Test activated on ${targets.map((t) => t.deviceId).join(', ')}.`
      );
    } else {
      const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
      for (const r of this.robots) {
        this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
      }
      this.pushAudit('OK', 'Hardware thermal/load stress injection cleared — active cooling recovering.');
    }

    return this.thermalStressActive;
  }

  public setAutoRechargeConfig(patch: Partial<AutoRechargeConfig>): AutoRechargeConfig {
    const prevEnabled = this.autoRechargeConfig.enabled;
    const nextThreshold =
      typeof patch.thresholdPct === 'number' && !Number.isNaN(patch.thresholdPct)
        ? Math.max(5, Math.min(35, Math.round(patch.thresholdPct)))
        : this.autoRechargeConfig.thresholdPct;
    const nextWarnThreshold =
      typeof patch.lowBatteryWarningPct === 'number' && !Number.isNaN(patch.lowBatteryWarningPct)
        ? Math.max(nextThreshold + 3, Math.min(55, Math.round(patch.lowBatteryWarningPct)))
        : Math.max(nextThreshold + 3, this.autoRechargeConfig.lowBatteryWarningPct);
    const nextResume =
      typeof patch.resumeTargetPct === 'number' && !Number.isNaN(patch.resumeTargetPct)
        ? Math.max(nextThreshold + 15, Math.min(100, Math.round(patch.resumeTargetPct)))
        : Math.max(nextThreshold + 15, this.autoRechargeConfig.resumeTargetPct);

    this.autoRechargeConfig = {
      enabled:
        typeof patch.enabled === 'boolean' ? patch.enabled : this.autoRechargeConfig.enabled,
      thresholdPct: nextThreshold,
      lowBatteryWarningPct: nextWarnThreshold,
      resumeTargetPct: nextResume,
      overrideShiftCap:
        typeof patch.overrideShiftCap === 'boolean'
          ? patch.overrideShiftCap
          : this.autoRechargeConfig.overrideShiftCap,
    };
    this.persistFleetConfigToBackend();

    if (this.autoRechargeConfig.enabled !== prevEnabled) {
      this.pushAudit(
        this.autoRechargeConfig.enabled ? 'OK' : 'TELEOP',
        this.autoRechargeConfig.enabled
          ? `Auto-Recharge Trigger Mode ENABLED (<${this.autoRechargeConfig.thresholdPct}% SoC -> recharge to ${this.autoRechargeConfig.resumeTargetPct}%).`
          : `Auto-Recharge Trigger Mode DISABLED (<${this.autoRechargeConfig.thresholdPct}% automatic bay recall suspended).`
      );
    }

    if (this.autoRechargeConfig.enabled) {
      this.evaluateAutoRechargeTriggers(false);
    }

    return { ...this.autoRechargeConfig };
  }

  public simulateLowBatteryDrain(
    target: string | 'lowest_pair' = 'lowest_pair',
    targetPct = 13.5
  ): string[] {
    const clampedPct = Math.max(4, Math.min(35, Number(targetPct.toFixed(1))));
    const candidates =
      target === 'lowest_pair'
        ? [...this.robots]
            .filter(
              (r) =>
                r.commandMode !== 'charge' &&
                r.commandMode !== 'manual' &&
                r.commandMode !== 'return' &&
                !r.recharging
            )
            .sort((a, b) => a.batteryPct - b.batteryPct)
            .slice(0, 2)
        : this.robots.filter((r) => r.deviceId === target);

    const affected: string[] = [];
    for (const r of candidates) {
      r.batteryPct = clampedPct;
      r.activityText = this.computeActivityText(r);
      affected.push(r.deviceId);
    }

    if (affected.length > 0) {
      if (this.autoRechargeConfig.enabled) {
        this.evaluateAutoRechargeTriggers(false);
      } else {
        this.pushAudit(
          'CMD_BLOCKED',
          `Low-battery drill dropped ${affected.join(', ')} to ${clampedPct}% SoC (Auto-Recharge Mode OFF — units remain in field).`
        );
      }
    }
    return affected;
  }

  private markAutoRechargeStatus(
    deviceId: string,
    status: AutoRechargeEventRecord['status']
  ): void {
    for (let i = 0; i < this.autoRechargeHistory.length; i++) {
      const ev = this.autoRechargeHistory[i];
      if (ev.deviceId === deviceId && ev.status !== 'completed') {
        this.autoRechargeHistory[i] = { ...ev, status };
        break;
      }
    }
  }

  private evaluateAutoRechargeTriggers(estopActive: boolean): string[] {
    if (!this.autoRechargeConfig.enabled || estopActive) return [];
    const triggeredIds: string[] = [];
    const threshold = this.autoRechargeConfig.thresholdPct;

    for (let idx = 0; idx < this.robots.length; idx++) {
      const r = this.robots[idx];
      if (
        r.commandMode === 'manual' ||
        r.commandMode === 'return' ||
        r.commandMode === 'charge' ||
        (r.commandMode === 'hold' && r.batteryPct > 0.5) ||
        r.batteryPct >= threshold
      ) {
        continue;
      }

      if (r.role === 'water_feeder') {
        const pond = AQUACULTURE_POND_BY_ID[r.assignedPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
        r.commandMode = 'charge';
        r.recharging = false;
        r.roamPhase = 'transit';
        r.firing = false;
        r.autoRechargeTriggered = true;
        this.autoDispatchedChargeIds.add(r.deviceId);
        r.targetX = pond.waterDockX;
        r.targetZ = pond.waterDockZ;
        this.updateBotPath(r, idx, false);
        r.activityText = this.computeActivityText(r);
        this.autoRechargeTriggerCount += 1;
        this.autoRechargeHistory = [
          {
            id: `archg-${Date.now().toString(36)}-${r.deviceId}`,
            deviceId: r.deviceId,
            role: r.role,
            batteryAtTriggerPct: Number(r.batteryPct.toFixed(1)),
            bayId: null,
            timestampLabel: new Date().toLocaleTimeString(),
            status: 'en_route',
          },
          ...this.autoRechargeHistory.slice(0, 11),
        ];
        triggeredIds.push(r.deviceId);
        this.pushAudit(
          'OK',
          `Auto-Recharge Trigger (<${threshold}%): ${r.deviceId} routed to ${pond.shortLabel} Solar Pier (${r.batteryPct.toFixed(1)}% SoC).`
        );
      } else {
        const dock = this.allocateFreeChargingBay(r, false);
        r.recharging = false;
        r.commandMode = 'charge';
        r.firing = false;
        r.state = 'CHARGING';
        r.autoRechargeTriggered = true;
        this.autoDispatchedChargeIds.add(r.deviceId);
        this.updateBotPath(r, idx, false);
        r.activityText = this.computeActivityText(r);
        this.autoRechargeTriggerCount += 1;
        this.autoRechargeHistory = [
          {
            id: `archg-${Date.now().toString(36)}-${r.deviceId}`,
            deviceId: r.deviceId,
            role: r.role,
            batteryAtTriggerPct: Number(r.batteryPct.toFixed(1)),
            bayId: dock.bayId,
            timestampLabel: new Date().toLocaleTimeString(),
            status: 'en_route',
          },
          ...this.autoRechargeHistory.slice(0, 11),
        ];
        triggeredIds.push(r.deviceId);
        this.pushAudit(
          'OK',
          `Auto-Recharge Trigger (<${threshold}%): ${r.deviceId} routed to Charging Station Bay #${dock.bayId} (${r.batteryPct.toFixed(1)}% SoC).`
        );
      }
    }
    return triggeredIds;
  }

  public setLidarProfile(profile: LidarProfile): void {
    const presets: Record<LidarProfile, LidarConfig> = {
      off: { enabled: false, profile: 'off', rangeM: 0, scanHz: 5, fovDeg: 180 },
      standard_180: { enabled: true, profile: 'standard_180', rangeM: 12, scanHz: 8, fovDeg: 180 },
      hd_360: { enabled: true, profile: 'hd_360', rangeM: 24, scanHz: 12, fovDeg: 360 },
      long_range: { enabled: true, profile: 'long_range', rangeM: 38, scanHz: 18, fovDeg: 360 },
    };
    this.lidarConfig = { ...presets[profile] };
    for (const r of this.robots) {
      r.lidarEnabled = this.lidarConfig.enabled;
    }
    this.persistFleetConfigToBackend();
    this.pushAudit(
      'TELEOP',
      this.lidarConfig.enabled
        ? `Fleet LiDAR profile set to ${profile.toUpperCase()} (${this.lidarConfig.rangeM}m · ${this.lidarConfig.fovDeg}° · ${this.lidarConfig.scanHz}Hz).`
        : 'Fleet LiDAR disabled across ground units (optical row guidance fallback).'
    );
  }

  public setLidarConfig(patch: Partial<LidarConfig>): void {
    const nextRange =
      typeof patch.rangeM === 'number'
        ? Math.max(4, Math.min(40, Math.round(patch.rangeM)))
        : this.lidarConfig.rangeM;
    const nextHz =
      typeof patch.scanHz === 'number'
        ? Math.max(5, Math.min(20, Math.round(patch.scanHz)))
        : this.lidarConfig.scanHz;
    const nextFov = patch.fovDeg ?? this.lidarConfig.fovDeg;
    const nextEnabled = patch.enabled ?? this.lidarConfig.enabled;

    this.lidarConfig = {
      enabled: nextEnabled,
      profile: patch.profile ?? (nextEnabled ? this.lidarConfig.profile === 'off' ? 'hd_360' : this.lidarConfig.profile : 'off'),
      rangeM: nextEnabled ? Math.max(4, nextRange) : 0,
      scanHz: nextHz,
      fovDeg: nextFov,
    };
    if (patch.enabled !== undefined) {
      for (const r of this.robots) {
        r.lidarEnabled = patch.enabled;
      }
    }
    this.persistFleetConfigToBackend();
  }

  public setBotLidar(target: string | 'all' | EstateFieldId, enabled: boolean): void {
    let count = 0;
    for (const r of this.robots) {
      if (target === 'all' || r.deviceId === target || r.fieldId === target) {
        r.lidarEnabled = enabled;
        r.activityText = this.computeActivityText(r);
        count++;
      }
    }
    if (enabled && !this.lidarConfig.enabled) {
      this.lidarConfig = {
        ...this.lidarConfig,
        enabled: true,
        profile: 'standard_180',
        rangeM: Math.max(12, this.lidarConfig.rangeM),
      };
      this.persistFleetConfigToBackend();
    }
    this.pushAudit(
      'TELEOP',
      `${enabled ? 'Enabled' : 'Disabled'} onboard LiDAR scanner on ${count} bot(s) (${target}).`
    );
  }


  private formatLocalDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private formatLocalHHMM(d: Date): string {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  private buildDefaultSchedules(): WeedingCycleSchedule[] {
    const today = this.formatLocalDate(new Date());
    const nowIso = new Date().toISOString();
    return [
      {
        id: 'sched-dawn-sweep',
        label: 'Dawn Autonomous Weeding Cycle',
        startTime: '06:00',
        startDate: today,
        recurrence: 'daily',
        targetSector: 'all',
        mode: 'auto',
        tool: 'flame',
        enabled: true,
        status: 'armed',
        lastTriggeredDate: null,
        lastTriggeredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'sched-evening-north',
        label: 'Evening North Chili Verification',
        startTime: '18:30',
        startDate: today,
        recurrence: 'weekdays',
        targetSector: 'north',
        mode: 'patrol',
        tool: 'laser',
        enabled: false,
        status: 'paused',
        lastTriggeredDate: null,
        lastTriggeredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];
  }

  private loadSchedulesFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(FleetDigitalTwinSimulator.SCHEDULE_STORAGE_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw) as {
            revision?: number;
            lastPersistedAt?: string;
            schedules?: WeedingCycleSchedule[];
          };
          if (Array.isArray(parsed.schedules)) {
            this.schedules = parsed.schedules;
            this.scheduleRevision = typeof parsed.revision === 'number' ? parsed.revision : 1;
            this.lastSchedulePersistedAt =
              typeof parsed.lastPersistedAt === 'string'
                ? parsed.lastPersistedAt
                : new Date().toLocaleTimeString();
            return;
          }
        }
      }
    } catch {
      // Fall back to default seeded simulated backend schedules
    }
    this.schedules = this.buildDefaultSchedules();
    this.persistSchedulesToBackend();
  }

  private persistSchedulesToBackend(): void {
    this.scheduleRevision += 1;
    this.lastSchedulePersistedAt = new Date().toLocaleTimeString();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.SCHEDULE_STORAGE_KEY,
          JSON.stringify({
            backend: 'fleet-scheduler-sim',
            revision: this.scheduleRevision,
            lastPersistedAt: this.lastSchedulePersistedAt,
            schedules: this.schedules,
          })
        );
      }
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }

  public getSchedules(): WeedingCycleSchedule[] {
    return this.schedules.map((s) => ({ ...s }));
  }

  public addSchedule(input: CreateScheduleInput): WeedingCycleSchedule {
    const now = new Date();
    const today = this.formatLocalDate(now);
    const cleanTime = /^\d{2}:\d{2}$/.test(input.startTime) ? input.startTime : '06:00';
    const sectorLabel =
      input.targetSector === 'all'
        ? `All ${this.robots.length} Fleet Bots`
        : ESTATE_FIELD_BY_ID[input.targetSector]?.shortLabel ?? input.targetSector;
    const defaultLabel = `${input.mode === 'patrol' ? 'Row Patrol' : 'Weeding Cycle'} · ${sectorLabel}`;
    const enabled = input.enabled ?? true;
    const created: WeedingCycleSchedule = {
      id: `sched-${Date.now().toString(36)}-${Math.floor(this.rand() * 1000)}`,
      label: input.label?.trim() || defaultLabel,
      startTime: cleanTime,
      startDate: input.startDate || today,
      recurrence: input.recurrence,
      targetSector: input.targetSector,
      mode: input.mode,
      tool: input.tool,
      enabled,
      status: enabled ? 'armed' : 'paused',
      lastTriggeredDate: null,
      lastTriggeredAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    this.schedules = [created, ...this.schedules];
    this.persistSchedulesToBackend();
    this.pushAudit(
      'OK',
      `Scheduled cycle "${created.label}" at ${created.startTime} (${created.recurrence} · ${sectorLabel} · ${created.tool}).`
    );
    return { ...created };
  }

  public updateSchedule(
    id: string,
    patch: Partial<
      Pick<
        WeedingCycleSchedule,
        'label' | 'startTime' | 'startDate' | 'recurrence' | 'targetSector' | 'mode' | 'tool' | 'enabled'
      >
    >
  ): WeedingCycleSchedule | null {
    const idx = this.schedules.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const existing = this.schedules[idx];
    const nextEnabled = patch.enabled ?? existing.enabled;
    const resetTrigger =
      patch.startTime !== undefined && patch.startTime !== existing.startTime;
    const updated: WeedingCycleSchedule = {
      ...existing,
      ...patch,
      enabled: nextEnabled,
      status: nextEnabled ? 'armed' : 'paused',
      lastTriggeredDate: resetTrigger ? null : existing.lastTriggeredDate,
      updatedAt: new Date().toISOString(),
    };
    this.schedules = [
      ...this.schedules.slice(0, idx),
      updated,
      ...this.schedules.slice(idx + 1),
    ];
    this.persistSchedulesToBackend();
    return { ...updated };
  }

  public toggleSchedule(id: string): WeedingCycleSchedule | null {
    const existing = this.schedules.find((s) => s.id === id);
    if (!existing) return null;
    const nextEnabled = !existing.enabled;
    const updated = this.updateSchedule(id, { enabled: nextEnabled });
    if (updated) {
      this.pushAudit(
        'OK',
        `Schedule "${updated.label}" (${updated.startTime}) ${nextEnabled ? 'armed' : 'paused'} in simulated backend.`
      );
    }
    return updated;
  }

  public deleteSchedule(id: string): boolean {
    const existing = this.schedules.find((s) => s.id === id);
    if (!existing) return false;
    this.schedules = this.schedules.filter((s) => s.id !== id);
    this.persistSchedulesToBackend();
    this.pushAudit('OK', `Removed scheduled cycle "${existing.label}" (${existing.startTime}).`);
    return true;
  }

  public triggerScheduleNow(id: string, estopActive = false): WeedingCycleSchedule | null {
    const idx = this.schedules.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const sched = this.schedules[idx];
    const now = new Date();
    const today = this.formatLocalDate(now);
    const nowTime = now.toLocaleTimeString();

    if (estopActive) {
      const blocked: WeedingCycleSchedule = {
        ...sched,
        status: 'blocked_estop',
        lastTriggeredDate: today,
        lastTriggeredAt: nowTime,
        updatedAt: now.toISOString(),
      };
      this.schedules[idx] = blocked;
      this.persistSchedulesToBackend();
      this.pushAudit(
        'CMD_BLOCKED',
        `Scheduled cycle "${sched.label}" blocked: Software E-Stop is active.`
      );
      return { ...blocked };
    }

    this.setBotTool(sched.targetSector, sched.tool);
    this.setBotCommand(sched.targetSector, sched.mode);

    const nextEnabled = sched.recurrence === 'once' ? false : sched.enabled;
    const nextStatus: ScheduleStatus = sched.recurrence === 'once' ? 'triggered' : 'armed';
    const updated: WeedingCycleSchedule = {
      ...sched,
      enabled: nextEnabled,
      status: nextStatus,
      lastTriggeredDate: today,
      lastTriggeredAt: nowTime,
      updatedAt: now.toISOString(),
    };
    this.schedules[idx] = updated;
    this.persistSchedulesToBackend();
    this.pushAudit(
      'OK',
      `Triggered autonomous schedule "${sched.label}" (${sched.targetSector} · ${sched.mode.toUpperCase()} · ${sched.tool}).`
    );
    return { ...updated };
  }

  public evaluateDueSchedules(estopActive = false, now: Date = new Date()): void {
    const nowMs = now.getTime();
    if (nowMs - this.lastScheduleCheckMs < 1000) return;
    this.lastScheduleCheckMs = nowMs;

    const today = this.formatLocalDate(now);
    const hhmm = this.formatLocalHHMM(now);
    const dayOfWeek = now.getDay(); // 0 Sun .. 6 Sat
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;

    for (const sched of this.schedules) {
      if (!sched.enabled) continue;
      if (sched.lastTriggeredDate === today) continue;
      if (sched.startTime !== hhmm) continue;
      if (sched.recurrence === 'once' && sched.startDate !== today) continue;
      if (sched.recurrence === 'weekdays' && !isWeekday) continue;
      this.triggerScheduleNow(sched.id, estopActive);
    }

    for (const win of this.maintenanceWindows) {
      if (!win.enabled) continue;
      if (win.lastTriggeredDate === today) continue;
      if (win.startTime !== hhmm) continue;
      if (win.recurrence === 'once' && win.startDate !== today) continue;
      if (win.recurrence === 'weekdays' && !isWeekday) continue;
      this.triggerMaintenanceWindowNow(win.id, estopActive);
    }
  }

  // ─── Automated Battery Charging & Maintenance Shift Scheduler ───────────

  private buildDefaultMaintenanceWindows(): MaintenanceChargeWindow[] {
    const today = this.formatLocalDate(new Date());
    const nowIso = new Date().toISOString();
    return [
      {
        id: 'mwin-dawn-optics',
        label: 'Dawn LiDAR Optics & Laser Lens Calibration',
        kind: 'lidar_optics',
        startTime: '05:30',
        startDate: today,
        durationMin: 15,
        recurrence: 'daily',
        targetScope: 'surveillance',
        enabled: true,
        status: 'armed',
        lastTriggeredDate: null,
        lastTriggeredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mwin-midday-rotation',
        label: 'Midday Staggered Fleet Charge Rotation',
        kind: 'charge_rotation',
        startTime: '12:15',
        startDate: today,
        durationMin: 20,
        recurrence: 'daily',
        targetScope: 'weeding',
        enabled: true,
        status: 'armed',
        lastTriggeredDate: null,
        lastTriggeredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mwin-dusk-cutter',
        label: 'Dusk Cutter & Drivetrain Bay Inspection',
        kind: 'tool_calibration',
        startTime: '19:00',
        startDate: today,
        durationMin: 18,
        recurrence: 'weekdays',
        targetScope: 'all',
        enabled: true,
        status: 'armed',
        lastTriggeredDate: null,
        lastTriggeredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];
  }

  private loadShiftSchedulerFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          FleetDigitalTwinSimulator.SHIFT_SCHEDULER_STORAGE_KEY
        );
        if (raw !== null) {
          const parsed = JSON.parse(raw) as {
            policy?: Partial<ShiftRotationPolicy>;
            windows?: MaintenanceChargeWindow[];
            revision?: number;
            lastOptimizedAt?: string;
          };
          if (parsed.policy) {
            this.shiftPolicy = { ...this.shiftPolicy, ...parsed.policy };
          }
          if (Array.isArray(parsed.windows)) {
            this.maintenanceWindows = parsed.windows;
            this.shiftSchedulerRevision =
              typeof parsed.revision === 'number' ? parsed.revision : 1;
            this.lastShiftOptimizedAt =
              typeof parsed.lastOptimizedAt === 'string'
                ? parsed.lastOptimizedAt
                : new Date().toLocaleTimeString();
            return;
          }
        }
      }
    } catch {
      // Fallback to default seeded maintenance windows
    }
    this.maintenanceWindows = this.buildDefaultMaintenanceWindows();
    this.persistShiftSchedulerToBackend();
  }

  private persistShiftSchedulerToBackend(): void {
    this.shiftSchedulerRevision += 1;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.SHIFT_SCHEDULER_STORAGE_KEY,
          JSON.stringify({
            policy: this.shiftPolicy,
            windows: this.maintenanceWindows,
            revision: this.shiftSchedulerRevision,
            lastOptimizedAt: this.lastShiftOptimizedAt,
          })
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  public getShiftRotationPolicy(): ShiftRotationPolicy {
    return { ...this.shiftPolicy };
  }

  public setShiftRotationPolicy(patch: Partial<ShiftRotationPolicy>): ShiftRotationPolicy {
    this.shiftPolicy = {
      ...this.shiftPolicy,
      ...patch,
      rotationSocTriggerPct: Math.max(
        18,
        Math.min(60, Math.round(patch.rotationSocTriggerPct ?? this.shiftPolicy.rotationSocTriggerPct))
      ),
      targetReleaseSocPct: Math.max(
        75,
        Math.min(100, Math.round(patch.targetReleaseSocPct ?? this.shiftPolicy.targetReleaseSocPct))
      ),
      maxConcurrentChargingBays: Math.max(
        2,
        Math.min(12, Math.round(patch.maxConcurrentChargingBays ?? this.shiftPolicy.maxConcurrentChargingBays))
      ),
      shiftDurationMin: Math.max(
        45,
        Math.min(180, Math.round(patch.shiftDurationMin ?? this.shiftPolicy.shiftDurationMin))
      ),
      maintenanceWearTriggerPct: Math.max(
        50,
        Math.min(95, Math.round(patch.maintenanceWearTriggerPct ?? this.shiftPolicy.maintenanceWearTriggerPct))
      ),
    };
    this.lastShiftOptimizedAt = new Date().toLocaleTimeString();
    this.persistShiftSchedulerToBackend();
    this.pushAudit(
      'OK',
      `Shift Scheduler updated: ${this.shiftPolicy.strategy} · Charge trigger ${this.shiftPolicy.rotationSocTriggerPct}% -> ${this.shiftPolicy.targetReleaseSocPct}% · Max ${this.shiftPolicy.maxConcurrentChargingBays}/12 bays.`
    );
    return { ...this.shiftPolicy };
  }

  public addMaintenanceWindow(input: CreateMaintenanceWindowInput): MaintenanceChargeWindow {
    const now = new Date();
    const today = this.formatLocalDate(now);
    const cleanTime = /^\d{2}:\d{2}$/.test(input.startTime) ? input.startTime : '12:00';
    const kindLabelMap: Record<MaintenanceTaskKind, string> = {
      charge_rotation: 'Battery Charge Rotation',
      tool_calibration: 'Attachment Calibration',
      lidar_optics: 'LiDAR Optics Clean',
      drivetrain_check: 'Drivetrain Inspection',
    };
    const scopeLabel =
      input.targetScope === 'all'
        ? 'All Land Fleet'
        : input.targetScope.toUpperCase();
    const created: MaintenanceChargeWindow = {
      id: `mwin-${Date.now().toString(36)}-${Math.floor(this.rand() * 1000)}`,
      label: input.label?.trim() || `${kindLabelMap[input.kind]} · ${scopeLabel}`,
      kind: input.kind,
      startTime: cleanTime,
      startDate: input.startDate || today,
      durationMin: Math.max(8, Math.min(60, Math.round(input.durationMin ?? 16))),
      recurrence: input.recurrence,
      targetScope: input.targetScope,
      enabled: input.enabled ?? true,
      status: input.enabled === false ? 'paused' : 'armed',
      lastTriggeredDate: null,
      lastTriggeredAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    this.maintenanceWindows = [created, ...this.maintenanceWindows];
    this.persistShiftSchedulerToBackend();
    this.pushAudit(
      'OK',
      `Added maintenance window "${created.label}" at ${created.startTime} (${created.recurrence}).`
    );
    return { ...created };
  }

  public toggleMaintenanceWindow(id: string): MaintenanceChargeWindow | null {
    const idx = this.maintenanceWindows.findIndex((w) => w.id === id);
    if (idx < 0) return null;
    const prev = this.maintenanceWindows[idx];
    const nextEnabled = !prev.enabled;
    const updated: MaintenanceChargeWindow = {
      ...prev,
      enabled: nextEnabled,
      status: nextEnabled ? 'armed' : 'paused',
      updatedAt: new Date().toISOString(),
    };
    this.maintenanceWindows[idx] = updated;
    this.persistShiftSchedulerToBackend();
    return { ...updated };
  }

  public updateMaintenanceWindowTime(id: string, nextTime: string): MaintenanceChargeWindow | null {
    const idx = this.maintenanceWindows.findIndex((w) => w.id === id);
    if (idx < 0 || !/^\d{2}:\d{2}$/.test(nextTime)) return null;
    const prev = this.maintenanceWindows[idx];
    const updated: MaintenanceChargeWindow = {
      ...prev,
      startTime: nextTime,
      lastTriggeredDate: null,
      updatedAt: new Date().toISOString(),
    };
    this.maintenanceWindows[idx] = updated;
    this.persistShiftSchedulerToBackend();
    return { ...updated };
  }

  public deleteMaintenanceWindow(id: string): boolean {
    const exists = this.maintenanceWindows.some((w) => w.id === id);
    if (!exists) return false;
    this.maintenanceWindows = this.maintenanceWindows.filter((w) => w.id !== id);
    this.persistShiftSchedulerToBackend();
    return true;
  }

  private matchesScope(r: SimRobotNode, scope: string): boolean {
    if (scope === 'all') return r.role !== 'water_feeder';
    if (
      scope === 'weeding' ||
      scope === 'surveillance' ||
      scope === 'pest_control' ||
      scope === 'transport' ||
      scope === 'water_feeder'
    ) {
      return r.role === scope;
    }
    return r.deviceId === scope;
  }

  public dispatchRobotForService(
    deviceId: string,
    kind: MaintenanceTaskKind = 'charge_rotation'
  ): boolean {
    const idx = this.robots.findIndex((r) => r.deviceId === deviceId);
    if (idx < 0) return false;
    const r = this.robots[idx];
    if (r.role === 'water_feeder') {
      r.commandMode = 'charge';
      r.roamPhase = 'transit';
      r.firing = false;
      this.updateBotPath(r, idx, false);
      return true;
    }
    const needMaintenance = kind !== 'charge_rotation';
    const dock = this.allocateFreeChargingBay(r, needMaintenance);
    r.commandMode = 'charge';
    r.recharging = false;
    r.firing = false;
    r.state = 'CHARGING';
    r.activeMaintenanceKind = needMaintenance ? kind : null;
    r.maintenanceRemainingS = needMaintenance ? 6.5 : 0;
    this.autoDispatchedChargeIds.add(r.deviceId);
    this.updateBotPath(r, idx, false);
    r.activityText = this.computeActivityText(r);
    this.pushAudit(
      'OK',
      `Scheduler dispatched ${r.deviceId} to Bay #${dock.bayId} for ${needMaintenance ? kind.replace('_', ' ') : 'battery top-off'} (${Math.round(r.batteryPct)}% SoC).`
    );
    return true;
  }

  public releaseRobotFromBay(deviceId: string): boolean {
    const idx = this.robots.findIndex((r) => r.deviceId === deviceId);
    if (idx < 0) return false;
    const r = this.robots[idx];
    if (r.commandMode !== 'charge' && !r.recharging) return false;
    this.autoDispatchedChargeIds.delete(r.deviceId);
    r.autoRechargeTriggered = false;
    this.markAutoRechargeStatus(r.deviceId, 'completed');
    r.recharging = false;
    r.assignedDockBayId = null;
    r.maintenanceRemainingS = 0;
    r.activeMaintenanceKind = null;
    r.commandMode = r.role === 'surveillance' ? 'patrol' : 'auto';
    r.state =
      r.role === 'surveillance'
        ? 'SURVEILLANCE'
        : r.isSupervisory
        ? 'SUPERVISORY'
        : 'AUTO';
    this.pickNextRoamTarget(r, idx);
    r.activityText = this.computeActivityText(r);
    this.pushAudit('OK', `Released ${r.deviceId} from Charging/Service Bay back onto active shift.`);
    return true;
  }

  public triggerMaintenanceWindowNow(
    id: string,
    estopActive = false
  ): MaintenanceChargeWindow | null {
    const idx = this.maintenanceWindows.findIndex((w) => w.id === id);
    if (idx < 0) return null;
    const win = this.maintenanceWindows[idx];
    const now = new Date();
    const today = this.formatLocalDate(now);
    const nowTime = now.toLocaleTimeString();

    if (estopActive) {
      const blocked: MaintenanceChargeWindow = {
        ...win,
        status: 'blocked_estop',
        lastTriggeredDate: today,
        lastTriggeredAt: nowTime,
        updatedAt: now.toISOString(),
      };
      this.maintenanceWindows[idx] = blocked;
      this.persistShiftSchedulerToBackend();
      this.pushAudit('CMD_BLOCKED', `Maintenance window "${win.label}" blocked: Software E-Stop active.`);
      return { ...blocked };
    }

    const activeBays = this.robots.filter(
      (r) => r.role !== 'water_feeder' && (r.commandMode === 'charge' || r.recharging)
    ).length;
    const freeSlots = Math.max(0, this.shiftPolicy.maxConcurrentChargingBays - activeBays);
    const candidates = this.robots
      .filter(
        (r, rIdx) =>
          this.matchesScope(r, win.targetScope) &&
          r.role !== 'water_feeder' &&
          r.commandMode !== 'charge' &&
          r.commandMode !== 'manual' &&
          !(rIdx === 0 && this.heroSyncActive)
      )
      .sort((a, b) => {
        const scoreA = (100 - a.batteryPct) + this.computeRobotWearPct(a) * 0.85;
        const scoreB = (100 - b.batteryPct) + this.computeRobotWearPct(b) * 0.85;
        return scoreB - scoreA;
      });

    const toDispatch = candidates.slice(0, Math.max(1, freeSlots));
    for (const bot of toDispatch) {
      this.dispatchRobotForService(bot.deviceId, win.kind);
    }

    const updated: MaintenanceChargeWindow = {
      ...win,
      enabled: win.recurrence === 'once' ? false : win.enabled,
      status: win.recurrence === 'once' ? 'triggered' : 'armed',
      lastTriggeredDate: today,
      lastTriggeredAt: nowTime,
      updatedAt: now.toISOString(),
    };
    this.maintenanceWindows[idx] = updated;
    this.persistShiftSchedulerToBackend();
    this.pushAudit(
      'OK',
      `Triggered "${win.label}": dispatched ${toDispatch.length} unit(s) into Charging/Service Bays.`
    );
    return { ...updated };
  }

  public optimizeShiftRotationNow(): ShiftRotationSummary {
    const activeCharging = this.robots.filter(
      (r) => r.role !== 'water_feeder' && (r.commandMode === 'charge' || r.recharging)
    );
    // If more bots are docked than bay cap, release highest-SoC non-maintaining units first
    if (activeCharging.length > this.shiftPolicy.maxConcurrentChargingBays) {
      const releasable = [...activeCharging]
        .filter((r) => (r.maintenanceRemainingS ?? 0) <= 0)
        .sort((a, b) => b.batteryPct - a.batteryPct);
      const excess = activeCharging.length - this.shiftPolicy.maxConcurrentChargingBays;
      for (let i = 0; i < Math.min(excess, releasable.length); i++) {
        this.releaseRobotFromBay(releasable[i].deviceId);
      }
    }

    // Also pull in any urgent low-SoC or high-wear bot if bays are under capacity
    this.runAutomatedShiftRotationSupervisor(false, true);

    this.lastShiftOptimizedAt = new Date().toLocaleTimeString();
    this.persistShiftSchedulerToBackend();
    const summary = this.buildShiftRotationSummary();
    this.pushAudit(
      'OK',
      `Shift Optimizer balanced fleet schedule (${summary.projectedUptimePct}% projected uptime · ${summary.avgTurnaroundMin}m avg turnaround · max ${this.shiftPolicy.maxConcurrentChargingBays} bays).`
    );
    return summary;
  }

  private runAutomatedShiftRotationSupervisor(estopActive: boolean, forceRun = false): void {
    if (!this.autonomousMode || !this.shiftPolicy.enabled || estopActive) return;
    if (!forceRun && this.simTimeS - this.lastShiftSupervisorCheckS < 1.2) return;
    this.lastShiftSupervisorCheckS = this.simTimeS;

    const chargingLand = this.robots.filter(
      (r) => r.role !== 'water_feeder' && (r.commandMode === 'charge' || r.recharging)
    );
    const openBays = Math.max(0, this.shiftPolicy.maxConcurrentChargingBays - chargingLand.length);
    if (openBays <= 0) return;

    const zonesCurrentlyDocked = new Set(chargingLand.map((r) => r.assignedZoneId));
    const scored = this.robots
      .map((r, idx) => ({ r, idx, wearPct: this.computeRobotWearPct(r) }))
      .filter(({ r, idx, wearPct }) => {
        if (r.role === 'water_feeder') return false;
        if (idx === 0 && this.heroSyncActive) return false;
        if (
          r.commandMode === 'manual' ||
          r.commandMode === 'hold' ||
          r.commandMode === 'return' ||
          r.commandMode === 'charge'
        ) {
          return false;
        }
        const socTrigger = r.batteryPct <= this.shiftPolicy.rotationSocTriggerPct;
        const wearTrigger =
          this.shiftPolicy.autoMaintenanceEnabled &&
          wearPct >= this.shiftPolicy.maintenanceWearTriggerPct;
        if (!socTrigger && !wearTrigger) return false;
        if (
          this.shiftPolicy.strategy === 'zone_balanced' &&
          zonesCurrentlyDocked.has(r.assignedZoneId) &&
          r.batteryPct > 20
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sA = (100 - a.r.batteryPct) * 1.4 + a.wearPct * 0.7;
        const sB = (100 - b.r.batteryPct) * 1.4 + b.wearPct * 0.7;
        return sB - sA;
      });

    if (scored.length === 0) return;
    const dispatchLimit =
      this.shiftPolicy.strategy === 'offpeak_batch' ? openBays : Math.min(openBays, 2);

    let dispatched = 0;
    for (const item of scored) {
      if (dispatched >= dispatchLimit) break;
      if (
        this.shiftPolicy.strategy === 'zone_balanced' &&
        zonesCurrentlyDocked.has(item.r.assignedZoneId) &&
        item.r.batteryPct > 20
      ) {
        continue;
      }
      const needsService =
        this.shiftPolicy.autoMaintenanceEnabled &&
        item.wearPct >= this.shiftPolicy.maintenanceWearTriggerPct;
      const taskKind: MaintenanceTaskKind = !needsService
        ? 'charge_rotation'
        : item.r.tool === 'laser'
        ? 'lidar_optics'
        : item.r.role === 'transport'
        ? 'drivetrain_check'
        : 'tool_calibration';
      this.dispatchRobotForService(item.r.deviceId, taskKind);
      zonesCurrentlyDocked.add(item.r.assignedZoneId);
      dispatched += 1;
    }
  }

  private buildShiftRotationSummary(): ShiftRotationSummary {
    const policy = { ...this.shiftPolicy };
    const nowMs = Date.now();
    const landBots = this.robots.filter((r) => r.role !== 'water_feeder');
    const maxBays = Math.max(2, Math.min(12, policy.maxConcurrentChargingBays));

    // Track current bay occupancy across 12 physical bays
    const bayOccupants = new Map<number, SimRobotNode>();
    for (let i = 0; i < this.robots.length; i++) {
      const r = this.robots[i];
      if (r.role !== 'water_feeder' && (r.commandMode === 'charge' || r.recharging)) {
        const slot = this.getChargingDockSlot(i);
        if (!bayOccupants.has(slot.bayId)) {
          bayOccupants.set(slot.bayId, r);
        }
      }
    }

    const bayOccupancy: ShiftBayStatus[] = CHARGING_STATION_BOUNDS.dockSlots.map((slot) => {
      const occ = bayOccupants.get(slot.bayId);
      if (occ) {
        return {
          bayId: slot.bayId,
          covered: slot.covered,
          occupiedBy: occ.deviceId,
          status: (occ.maintenanceRemainingS ?? 0) > 0 ? 'maintenance' : 'charging',
          socPct: Math.round(occ.batteryPct),
        };
      }
      return {
        bayId: slot.bayId,
        covered: slot.covered,
        occupiedBy: null,
        status: 'free',
        socPct: null,
      };
    });

    // Build bay release free-times (minutes from now) up to maxConcurrentChargingBays
    const bayFreeAtMin: number[] = [];
    for (let b = 0; b < maxBays; b++) {
      const baySpec = CHARGING_STATION_BOUNDS.dockSlots[b];
      const occ = bayOccupants.get(baySpec.bayId);
      if (occ) {
        const remSoc = Math.max(0, policy.targetReleaseSocPct - occ.batteryPct);
        const chargeMin = Math.max(4, Math.round((remSoc / 100) * 28));
        bayFreeAtMin.push(chargeMin + ((occ.maintenanceRemainingS ?? 0) > 0 ? 4 : 0));
      } else {
        bayFreeAtMin.push(0);
      }
    }

    const timelineBlocks: ShiftTimelineBlock[] = [];
    const rawPlans: Array<{
      r: SimRobotNode;
      wearPct: number;
      dischargeRatePctHr: number;
      naturalRotationMin: number;
      priorityScore: number;
    }> = landBots.map((r) => {
      const wearPct = this.computeRobotWearPct(r);
      const ratePctHr = Math.max(
        10,
        Number((((r.instantPowerW > 12 ? r.instantPowerW : 38) / ROVER_PACK_CAPACITY_WH) * 100).toFixed(1))
      );
      const socMargin = Math.max(0, r.batteryPct - policy.rotationSocTriggerPct);
      const rawMinutesUntilTrigger =
        r.commandMode === 'charge' || r.recharging
          ? 0
          : Math.round((socMargin / ratePctHr) * 60);
      const naturalRotationMin =
        policy.autoMaintenanceEnabled && wearPct >= policy.maintenanceWearTriggerPct
          ? Math.min(rawMinutesUntilTrigger, 3)
          : Math.min(220, rawMinutesUntilTrigger);
      const priorityScore = Number(
        ((100 - r.batteryPct) * 1.3 + wearPct * 0.75 + (r.role === 'weeding' ? 5 : 0)).toFixed(1)
      );
      return { r, wearPct, dischargeRatePctHr: ratePctHr, naturalRotationMin, priorityScore };
    });

    // Sort active bots by urgency to stagger into open bay slots cleanly
    const sortedActive = [...rawPlans]
      .filter((p) => p.r.commandMode !== 'charge' && !p.r.recharging && p.r.commandMode !== 'hold')
      .sort((a, b) => a.naturalRotationMin - b.naturalRotationMin || b.priorityScore - a.priorityScore);

    const plannedByBot = new Map<
      string,
      { startMin: number; durMin: number; bayId: number; queued: boolean; kind: 'charging' | 'maintenance' }
    >();

    // Add currently docked bots to timeline at offset 0
    for (let i = 0; i < this.robots.length; i++) {
      const r = this.robots[i];
      if (r.role === 'water_feeder') continue;
      if (r.commandMode === 'charge' || r.recharging) {
        const bay = this.getChargingDockSlot(i);
        const remSoc = Math.max(4, policy.targetReleaseSocPct - r.batteryPct);
        const durMin = Math.max(6, Math.round((remSoc / 100) * 28));
        const kind = (r.maintenanceRemainingS ?? 0) > 0 ? 'maintenance' : 'charging';
        timelineBlocks.push({
          deviceId: r.deviceId,
          role: r.role,
          startMinOffset: 0,
          durationMin: durMin,
          kind,
          bayId: bay.bayId,
        });
        plannedByBot.set(r.deviceId, { startMin: 0, durMin, bayId: bay.bayId, queued: false, kind });
      }
    }

    // Allocate staggered future slots across up to maxBays
    for (const item of sortedActive) {
      let bestBayIdx = 0;
      for (let b = 1; b < bayFreeAtMin.length; b++) {
        if (bayFreeAtMin[b] < bayFreeAtMin[bestBayIdx]) {
          bestBayIdx = b;
        }
      }
      const bayEarliestFree = bayFreeAtMin[bestBayIdx];
      const staggerSpacing = policy.strategy === 'offpeak_batch' ? 0 : 4;
      const startMin = Math.min(230, Math.max(item.naturalRotationMin, bayEarliestFree));
      const socAtArrival = Math.max(
        14,
        item.r.batteryPct - (startMin / 60) * item.dischargeRatePctHr
      );
      const needSvc =
        policy.autoMaintenanceEnabled && item.wearPct >= policy.maintenanceWearTriggerPct;
      const chargeMin = Math.max(
        10,
        Math.round(((policy.targetReleaseSocPct - socAtArrival) / 100) * 28) + (needSvc ? 6 : 0)
      );
      bayFreeAtMin[bestBayIdx] = startMin + chargeMin + staggerSpacing;
      const baySpec = CHARGING_STATION_BOUNDS.dockSlots[bestBayIdx];
      const kind: 'charging' | 'maintenance' = needSvc ? 'maintenance' : 'charging';
      if (startMin < 240) {
        timelineBlocks.push({
          deviceId: item.r.deviceId,
          role: item.r.role,
          startMinOffset: startMin,
          durationMin: Math.min(240 - startMin, chargeMin),
          kind,
          bayId: baySpec.bayId,
        });
      }
      plannedByBot.set(item.r.deviceId, {
        startMin,
        durMin: chargeMin,
        bayId: baySpec.bayId,
        queued:
          item.r.batteryPct <= policy.rotationSocTriggerPct + 4 ||
          (needSvc && startMin <= 12),
        kind,
      });
    }

    const robotPlans: RobotShiftSlotPlan[] = rawPlans
      .map((item) => {
        const { r, wearPct, dischargeRatePctHr, priorityScore } = item;
        const plan = plannedByBot.get(r.deviceId);
        const startMin = plan?.startMin ?? 60;
        const durMin = plan?.durMin ?? 18;
        const nextTs = new Date(nowMs + startMin * 60_000);
        const endTs = new Date(nowMs + (startMin + durMin) * 60_000);
        const shiftStatus: RobotShiftSlotPlan['shiftStatus'] =
          r.commandMode === 'hold'
            ? 'hold'
            : r.commandMode === 'charge' || r.recharging
            ? (r.maintenanceRemainingS ?? 0) > 0
              ? 'maintenance'
              : 'charging'
            : wearPct >= policy.maintenanceWearTriggerPct
            ? 'service_due'
            : plan?.queued
            ? 'queued_charge'
            : 'on_shift';

        return {
          deviceId: r.deviceId,
          role: r.role,
          zoneId: r.assignedZoneId,
          batteryPct: Math.round(r.batteryPct),
          dischargeRatePctHr,
          wearPct,
          shiftStatus,
          assignedBayId:
            r.commandMode === 'charge' || r.recharging
              ? r.assignedDockBayId ?? plan?.bayId ?? null
              : plan?.bayId ?? null,
          activeMaintenanceKind: r.activeMaintenanceKind ?? null,
          maintenanceRemainingS: Number((r.maintenanceRemainingS ?? 0).toFixed(1)),
          maintenanceCyclesCompleted: r.maintenanceCyclesCompleted ?? 1,
          nextRotationAtLabel:
            r.commandMode === 'charge' || r.recharging ? 'In Bay' : this.formatLocalHHMM(nextTs),
          nextRotationInMin: startMin,
          chargeDurationMin: durMin,
          shiftWindowLabel: `${this.formatLocalHHMM(nextTs)}–${this.formatLocalHHMM(endTs)}`,
          priorityScore,
        };
      })
      .sort((a, b) => {
        const rank = (s: RobotShiftSlotPlan['shiftStatus']) =>
          s === 'maintenance'
            ? 0
            : s === 'charging'
            ? 1
            : s === 'service_due'
            ? 2
            : s === 'queued_charge'
            ? 3
            : s === 'on_shift'
            ? 4
            : 5;
        return rank(a.shiftStatus) - rank(b.shiftStatus) || b.priorityScore - a.priorityScore;
      });

    const activeChargingOrServiceCount = robotPlans.filter(
      (p) => p.shiftStatus === 'charging' || p.shiftStatus === 'maintenance'
    ).length;
    const queuedCount = robotPlans.filter((p) => p.shiftStatus === 'queued_charge').length;
    const serviceDueCount = robotPlans.filter(
      (p) => p.shiftStatus === 'service_due' || p.shiftStatus === 'maintenance'
    ).length;
    const activeFieldRatio =
      (landBots.length - Math.min(maxBays, Math.max(1, activeChargingOrServiceCount))) /
      Math.max(1, landBots.length);
    const projectedUptimePct = Number(
      Math.min(
        97.5,
        Math.max(
          62,
          activeFieldRatio * 100 -
            (policy.strategy === 'offpeak_batch' ? 3.5 : policy.strategy === 'zone_balanced' ? 0.8 : 0)
        )
      ).toFixed(1)
    );
    const avgTurnaroundMin = Math.round(
      robotPlans.reduce((acc, p) => acc + p.chargeDurationMin, 0) / Math.max(1, robotPlans.length)
    );
    const bayUtilizationBalance =
      100 - Math.max(0, (maxBays - activeChargingOrServiceCount) * 2.2) - queuedCount * 2.5;
    const optimizationScorePct = Math.round(
      Math.max(
        68,
        Math.min(
          99,
          (policy.enabled ? 94 : 74) -
            (policy.strategy === 'offpeak_batch' ? 4 : 0) +
            (bayUtilizationBalance - 90) * 0.3
        )
      )
    );

    return {
      policy,
      windows: this.maintenanceWindows.map((w) => ({ ...w })),
      robotPlans,
      timelineBlocks: timelineBlocks.sort((a, b) => a.startMinOffset - b.startMinOffset),
      bayOccupancy,
      projectedUptimePct,
      activeChargingOrServiceCount,
      queuedCount,
      serviceDueCount,
      avgTurnaroundMin,
      optimizationScorePct,
      lastOptimizedAt: this.lastShiftOptimizedAt,
      revision: this.shiftSchedulerRevision,
    };
  }

  // ─── Cluster Mission Task Sequencing & Execution ────────────────────────

  private static readonly MISSION_TASKS_STORAGE_KEY = 'agrirover_cluster_mission_tasks_v1';

  private buildDefaultMissionTasks(): ClusterMissionTask[] {
    const nowIso = new Date().toISOString();
    return [
      {
        id: 'mtask-zone-a-grain',
        title: 'Wheat & Grain Perimeter Sweep',
        clusterId: 'zone_a',
        loop: true,
        status: 'idle',
        activeWaypointIdx: 0,
        completedLoops: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        waypoints: [
          { id: 'wp-za-1', xM: -12.0, zM: -10.5, label: 'West Wheat Corridor', action: 'weed_sweep', dwellSec: 1.4 },
          { id: 'wp-za-2', xM: 0, zM: -10.5, label: 'North Tomato Hub', action: 'inspect', dwellSec: 1.0 },
          { id: 'wp-za-3', xM: 0, zM: -22.5, label: 'Far North Corn Ridge', action: 'weed_sweep', dwellSec: 1.4 },
          { id: 'wp-za-4', xM: -12.6, zM: -22.5, label: 'NW Grain Headland', action: 'transit', dwellSec: 0.4 },
        ],
      },
      {
        id: 'mtask-zone-c-floral',
        title: 'Floral Sanctuary & Marigold Audit',
        clusterId: 'zone_c',
        loop: true,
        status: 'idle',
        activeWaypointIdx: 0,
        completedLoops: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        waypoints: [
          { id: 'wp-zc-1', xM: 13.5, zM: -12.5, label: 'NE Marigold Terrace', action: 'inspect', dwellSec: 1.2 },
          { id: 'wp-zc-2', xM: 15.2, zM: 6.2, label: 'East Floral Sanctuary', action: 'inspect', dwellSec: 1.2 },
          { id: 'wp-zc-3', xM: 0, zM: 22.5, label: 'Far South Marigold', action: 'weed_sweep', dwellSec: 1.4 },
          { id: 'wp-zc-4', xM: -12.0, zM: 12.5, label: 'SW Meadow Strip', action: 'weed_sweep', dwellSec: 1.4 },
        ],
      },
      {
        id: 'mtask-zone-b-veg',
        title: 'Vegetable Plots & Charge Apron Check',
        clusterId: 'zone_b',
        loop: false,
        status: 'idle',
        activeWaypointIdx: 0,
        completedLoops: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        waypoints: [
          { id: 'wp-zb-1', xM: 12.0, zM: 0, label: 'East Chili Rows', action: 'weed_sweep', dwellSec: 1.5 },
          { id: 'wp-zb-2', xM: 12.0, zM: 12.5, label: 'SE Cabbage Terrace', action: 'weed_sweep', dwellSec: 1.5 },
          { id: 'wp-zb-3', xM: 6.2, zM: 6.2, label: 'Charging Canopy Approach', action: 'inspect', dwellSec: 1.0 },
          { id: 'wp-zb-4', xM: -25.5, zM: 0, label: 'Far West Chili Check', action: 'inspect', dwellSec: 1.0 },
        ],
      },
    ];
  }

  private loadMissionTasksFromBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          FleetDigitalTwinSimulator.MISSION_TASKS_STORAGE_KEY
        );
        if (raw) {
          const parsed = JSON.parse(raw) as ClusterMissionTask[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.missionTasks = parsed.map((t) => ({
              ...t,
              // Always start idle cleanly on fresh simulator instance until operator dispatches
              status: t.status === 'active' ? 'paused' : t.status,
              waypoints: Array.isArray(t.waypoints) ? t.waypoints : [],
            }));
            return;
          }
        }
      }
    } catch {
      // Fall back to default seeded cluster mission tasks
    }
    this.missionTasks = this.buildDefaultMissionTasks();
    this.persistMissionTasksToBackend();
  }

  private persistMissionTasksToBackend(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          FleetDigitalTwinSimulator.MISSION_TASKS_STORAGE_KEY,
          JSON.stringify(this.missionTasks)
        );
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getClusterBotIds(clusterId: RobotClusterId): string[] {
    if (clusterId === 'all_weeding') {
      return this.robots.filter((r) => r.role === 'weeding').map((r) => r.deviceId);
    }
    if (clusterId === 'scouts') {
      return this.robots.filter((r) => r.role === 'surveillance').map((r) => r.deviceId);
    }
    if (clusterId === 'pest_guards') {
      return this.robots.filter((r) => r.role === 'pest_control').map((r) => r.deviceId);
    }
    if (clusterId === 'water_feeders') {
      return this.robots.filter((r) => r.role === 'water_feeder').map((r) => r.deviceId);
    }
    if (clusterId === 'feed_transports') {
      return this.robots.filter((r) => r.role === 'transport').map((r) => r.deviceId);
    }
    const desc = getRobotClusterDescriptor(clusterId);
    const existingSet = new Set(this.robots.map((r) => r.deviceId));
    return desc.botIds.filter((id) => existingSet.has(id));
  }

  public getMissionTasks(): ClusterMissionTask[] {
    return this.missionTasks.map((t) => ({
      ...t,
      waypoints: t.waypoints.map((w) => ({ ...w })),
    }));
  }

  public createMissionTask(input: {
    title?: string;
    clusterId: RobotClusterId;
    waypoints?: Array<{
      xM: number;
      zM: number;
      label?: string;
      action?: TaskWaypointAction;
      dwellSec?: number;
    }>;
    loop?: boolean;
  }): ClusterMissionTask {
    const desc = getRobotClusterDescriptor(input.clusterId);
    const nowIso = new Date().toISOString();
    const wps: MissionTaskWaypoint[] = (input.waypoints ?? []).map((w, idx) => ({
      id: `wp-${Date.now().toString(36)}-${idx}-${Math.floor(this.rand() * 1000)}`,
      xM: Number(Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, w.xM)).toFixed(2)),
      zM: Number(Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, w.zM)).toFixed(2)),
      label: w.label?.trim() || `WP ${idx + 1}`,
      action: w.action ?? 'transit',
      dwellSec: w.dwellSec ?? (w.action === 'weed_sweep' ? 1.4 : w.action === 'inspect' ? 1.0 : 0.3),
    }));
    const task: ClusterMissionTask = {
      id: `mtask-${Date.now().toString(36)}-${Math.floor(this.rand() * 1000)}`,
      title: input.title?.trim() || `${desc.shortCode} Patrol Mission`,
      clusterId: input.clusterId,
      waypoints: wps,
      loop: input.loop ?? true,
      status: 'idle',
      activeWaypointIdx: 0,
      completedLoops: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.missionTasks = [task, ...this.missionTasks];
    this.persistMissionTasksToBackend();
    this.pushAudit(
      'OK',
      `Created Mission Task "${task.title}" for ${desc.label} (${wps.length} waypoints).`
    );
    return {
      ...task,
      waypoints: task.waypoints.map((w) => ({ ...w })),
    };
  }

  public updateMissionTask(
    taskId: string,
    patch: Partial<Pick<ClusterMissionTask, 'title' | 'clusterId' | 'loop'>>
  ): ClusterMissionTask | null {
    const idx = this.missionTasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return null;
    const prev = this.missionTasks[idx];
    const nextCluster = patch.clusterId ?? prev.clusterId;
    const clusterChanged = nextCluster !== prev.clusterId;
    const next: ClusterMissionTask = {
      ...prev,
      title: patch.title !== undefined ? patch.title : prev.title,
      clusterId: nextCluster,
      loop: patch.loop !== undefined ? patch.loop : prev.loop,
      updatedAt: new Date().toISOString(),
    };
    this.missionTasks[idx] = next;
    if (clusterChanged && prev.status === 'active') {
      this.releaseBotsFromTask(taskId);
      this.assignClusterBotsToWaypoint(next, next.activeWaypointIdx);
    }
    this.persistMissionTasksToBackend();
    return { ...next, waypoints: next.waypoints.map((w) => ({ ...w })) };
  }

  public moveMissionTask(taskId: string, delta: -1 | 1): boolean {
    const idx = this.missionTasks.findIndex((t) => t.id === taskId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= this.missionTasks.length) return false;
    const copy = [...this.missionTasks];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    this.missionTasks = copy;
    this.persistMissionTasksToBackend();
    return true;
  }

  public deleteMissionTask(taskId: string): boolean {
    const existing = this.missionTasks.find((t) => t.id === taskId);
    if (!existing) return false;
    if (existing.status === 'active') {
      this.releaseBotsFromTask(taskId);
    }
    this.missionTasks = this.missionTasks.filter((t) => t.id !== taskId);
    this.persistMissionTasksToBackend();
    this.pushAudit('OK', `Deleted Mission Task "${existing.title}".`);
    return true;
  }

  public addTaskWaypoint(
    taskId: string,
    input: {
      xM: number;
      zM: number;
      label?: string;
      action?: TaskWaypointAction;
      dwellSec?: number;
    }
  ): MissionTaskWaypoint | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return null;
    const action = input.action ?? 'transit';
    const wp: MissionTaskWaypoint = {
      id: `wp-${Date.now().toString(36)}-${Math.floor(this.rand() * 10000)}`,
      xM: Number(Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, input.xM)).toFixed(2)),
      zM: Number(Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, input.zM)).toFixed(2)),
      label: input.label?.trim() || `WP ${task.waypoints.length + 1}`,
      action,
      dwellSec: input.dwellSec ?? (action === 'weed_sweep' ? 1.4 : action === 'inspect' ? 1.0 : 0.3),
    };
    task.waypoints.push(wp);
    task.updatedAt = new Date().toISOString();
    if (task.status === 'completed') {
      task.status = 'idle';
    }
    if (task.status === 'active' && task.waypoints.length === 1) {
      task.activeWaypointIdx = 0;
      this.assignClusterBotsToWaypoint(task, 0);
    }
    this.persistMissionTasksToBackend();
    return { ...wp };
  }

  public updateTaskWaypoint(
    taskId: string,
    wpId: string,
    patch: Partial<Omit<MissionTaskWaypoint, 'id'>>
  ): MissionTaskWaypoint | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return null;
    const wpIdx = task.waypoints.findIndex((w) => w.id === wpId);
    if (wpIdx < 0) return null;
    const prev = task.waypoints[wpIdx];
    const nextAction = patch.action ?? prev.action;
    const updated: MissionTaskWaypoint = {
      ...prev,
      ...patch,
      xM:
        patch.xM !== undefined
          ? Number(Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, patch.xM)).toFixed(2))
          : prev.xM,
      zM:
        patch.zM !== undefined
          ? Number(Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, patch.zM)).toFixed(2))
          : prev.zM,
      action: nextAction,
      dwellSec:
        patch.dwellSec ??
        (patch.action !== undefined
          ? nextAction === 'weed_sweep'
            ? 1.4
            : nextAction === 'inspect'
            ? 1.0
            : 0.3
          : prev.dwellSec),
    };
    task.waypoints[wpIdx] = updated;
    task.updatedAt = new Date().toISOString();
    if (task.status === 'active' && wpIdx === task.activeWaypointIdx) {
      this.assignClusterBotsToWaypoint(task, wpIdx);
    }
    this.persistMissionTasksToBackend();
    return { ...updated };
  }

  public removeTaskWaypoint(taskId: string, wpId: string): boolean {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return false;
    const wpIdx = task.waypoints.findIndex((w) => w.id === wpId);
    if (wpIdx < 0) return false;
    task.waypoints.splice(wpIdx, 1);
    if (task.waypoints.length === 0) {
      task.activeWaypointIdx = 0;
      if (task.status === 'active') {
        task.status = 'idle';
        this.releaseBotsFromTask(taskId);
      }
    } else if (task.activeWaypointIdx >= task.waypoints.length) {
      task.activeWaypointIdx = task.waypoints.length - 1;
      if (task.status === 'active') {
        this.assignClusterBotsToWaypoint(task, task.activeWaypointIdx);
      }
    } else if (task.status === 'active' && wpIdx === task.activeWaypointIdx) {
      this.assignClusterBotsToWaypoint(task, task.activeWaypointIdx);
    }
    task.updatedAt = new Date().toISOString();
    this.persistMissionTasksToBackend();
    return true;
  }

  public moveTaskWaypoint(taskId: string, wpId: string, delta: -1 | 1): boolean {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return false;
    const idx = task.waypoints.findIndex((w) => w.id === wpId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= task.waypoints.length) return false;
    const [item] = task.waypoints.splice(idx, 1);
    task.waypoints.splice(target, 0, item);
    if (task.activeWaypointIdx === idx) {
      task.activeWaypointIdx = target;
    } else if (task.activeWaypointIdx === target) {
      task.activeWaypointIdx = idx;
    }
    task.updatedAt = new Date().toISOString();
    if (task.status === 'active') {
      this.assignClusterBotsToWaypoint(task, task.activeWaypointIdx);
    }
    this.persistMissionTasksToBackend();
    return true;
  }

  public replaceTaskWaypoints(
    taskId: string,
    wps: Array<{
      xM: number;
      zM: number;
      label: string;
      action: TaskWaypointAction;
      dwellSec?: number;
    }>
  ): ClusterMissionTask | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return null;
    task.waypoints = wps.map((w, idx) => ({
      id: `wp-${Date.now().toString(36)}-${idx}-${Math.floor(this.rand() * 1000)}`,
      xM: Number(Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, w.xM)).toFixed(2)),
      zM: Number(Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, w.zM)).toFixed(2)),
      label: w.label,
      action: w.action,
      dwellSec: w.dwellSec ?? (w.action === 'weed_sweep' ? 1.4 : w.action === 'inspect' ? 1.0 : 0.3),
    }));
    task.activeWaypointIdx = 0;
    task.updatedAt = new Date().toISOString();
    if (task.status === 'completed') {
      task.status = 'idle';
    }
    if (task.status === 'active') {
      if (task.waypoints.length === 0) {
        task.status = 'idle';
        this.releaseBotsFromTask(taskId);
      } else {
        this.assignClusterBotsToWaypoint(task, 0);
      }
    }
    this.persistMissionTasksToBackend();
    return { ...task, waypoints: task.waypoints.map((w) => ({ ...w })) };
  }

  private releaseBotsFromTask(taskId: string): void {
    for (let i = 0; i < this.robots.length; i++) {
      const r = this.robots[i];
      if (r.activeMissionTaskId === taskId) {
        r.activeMissionTaskId = null;
        r.taskDwellUntilS = 0;
        r.firing = false;
        if (r.commandMode !== 'hold' && r.commandMode !== 'manual' && r.commandMode !== 'charge' && r.commandMode !== 'return') {
          r.commandMode = r.role === 'surveillance' ? 'patrol' : 'auto';
          r.state = r.role === 'surveillance' ? 'SURVEILLANCE' : r.isSupervisory ? 'SUPERVISORY' : 'AUTO';
          this.pickNextRoamTarget(r, i);
        }
        r.activityText = this.computeActivityText(r);
      }
    }
  }

  private getStaggeredWaypointTarget(
    wp: MissionTaskWaypoint,
    memberIdx: number,
    totalMembers: number
  ): WorldPoint2D {
    if (totalMembers <= 1) {
      return this.ensureWalkableTarget(wp.xM, wp.zM);
    }
    const ringRadius = totalMembers > 4 ? 1.55 : 1.05;
    const angle = (memberIdx / totalMembers) * Math.PI * 2;
    const rawX = Math.max(
      -(ESTATE_HALF_X - 1.5),
      Math.min(ESTATE_HALF_X - 1.5, wp.xM + Math.cos(angle) * ringRadius)
    );
    const rawZ = Math.max(
      -(ESTATE_HALF_Z - 1.5),
      Math.min(ESTATE_HALF_Z - 1.5, wp.zM + Math.sin(angle) * ringRadius)
    );
    return this.ensureWalkableTarget(rawX, rawZ);
  }

  private assignClusterBotsToWaypoint(task: ClusterMissionTask, wpIdx: number): void {
    if (task.waypoints.length === 0) return;
    const safeIdx = Math.max(0, Math.min(task.waypoints.length - 1, wpIdx));
    task.activeWaypointIdx = safeIdx;
    const wp = task.waypoints[safeIdx];
    const clusterIds = this.getClusterBotIds(task.clusterId);
    const total = clusterIds.length;

    clusterIds.forEach((botId, memberIdx) => {
      const rIdx = this.robots.findIndex((r) => r.deviceId === botId);
      if (rIdx < 0) return;
      const r = this.robots[rIdx];
      r.activeMissionTaskId = task.id;
      r.taskDwellUntilS = 0;
      if (r.commandMode === 'manual' || r.commandMode === 'charge' || r.commandMode === 'return') {
        return;
      }
      r.commandMode = 'patrol';
      r.roamPhase = 'transit';
      r.firing = false;
      r.state = r.role === 'surveillance' ? 'SURVEILLANCE' : 'PATROL';
      const safeGoal = this.getStaggeredWaypointTarget(wp, memberIdx, total);
      r.targetX = safeGoal.xM;
      r.targetZ = safeGoal.zM;
      r.targetFieldIdx = Math.max(
        0,
        ALL_CULTIVATED_FIELDS.findIndex((f) => f.id === findNearestEstateField(safeGoal.xM, safeGoal.zM).id)
      );
      this.updateBotPath(r, rIdx, false);
      r.activityText = this.computeActivityText(r);
    });
  }

  public startMissionTask(taskId: string): ClusterMissionTask | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task || task.waypoints.length === 0) return null;

    const targetBotSet = new Set(this.getClusterBotIds(task.clusterId));
    // Pause any other active task whose cluster overlaps with these robots
    for (const other of this.missionTasks) {
      if (other.id !== task.id && other.status === 'active') {
        const otherBots = this.getClusterBotIds(other.clusterId);
        if (otherBots.some((id) => targetBotSet.has(id))) {
          other.status = 'paused';
          other.updatedAt = new Date().toISOString();
          this.releaseBotsFromTask(other.id);
        }
      }
    }

    if (task.status === 'completed' || task.activeWaypointIdx >= task.waypoints.length) {
      task.activeWaypointIdx = 0;
    }
    task.status = 'active';
    task.updatedAt = new Date().toISOString();
    this.assignClusterBotsToWaypoint(task, task.activeWaypointIdx);
    this.persistMissionTasksToBackend();
    const desc = getRobotClusterDescriptor(task.clusterId);
    this.pushAudit(
      'OK',
      `Dispatched Mission Task "${task.title}" to ${desc.label} (${targetBotSet.size} bots · ${task.waypoints.length} waypoints).`
    );
    return { ...task, waypoints: task.waypoints.map((w) => ({ ...w })) };
  }

  public pauseMissionTask(taskId: string): ClusterMissionTask | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return null;
    task.status = 'paused';
    task.updatedAt = new Date().toISOString();
    for (const r of this.robots) {
      if (r.activeMissionTaskId === taskId) {
        r.firing = false;
        if (r.commandMode !== 'charge' && r.commandMode !== 'manual' && r.commandMode !== 'return') {
          r.commandMode = 'hold';
          r.state = 'HOLD';
        }
        r.activityText = this.computeActivityText(r);
      }
    }
    this.persistMissionTasksToBackend();
    this.pushAudit('OK', `Paused Mission Task "${task.title}" at WP ${task.activeWaypointIdx + 1}/${task.waypoints.length}.`);
    return { ...task, waypoints: task.waypoints.map((w) => ({ ...w })) };
  }

  public stopMissionTask(taskId: string): ClusterMissionTask | null {
    const task = this.missionTasks.find((t) => t.id === taskId);
    if (!task) return null;
    task.status = 'idle';
    task.activeWaypointIdx = 0;
    task.updatedAt = new Date().toISOString();
    this.releaseBotsFromTask(taskId);
    this.persistMissionTasksToBackend();
    this.pushAudit('OK', `Stopped Mission Task "${task.title}" and returned cluster robots to autonomous duty.`);
    return { ...task, waypoints: task.waypoints.map((w) => ({ ...w })) };
  }

  private pickNextRoamTarget(r: SimRobotNode, idx: number): void {
    if (r.role === 'water_feeder') {
      const nextPt = this.pickNextWaterPatrolPoint(r);
      r.targetX = nextPt.xM;
      r.targetZ = nextPt.zM;
      this.updateBotPath(r, idx, false);
      return;
    }
    if (r.role === 'transport') {
      const pondId = r.targetPondId ?? this.pickLowestReservePondId();
      const pond = AQUACULTURE_POND_BY_ID[pondId] ?? AQUACULTURE_PONDS[0];
      let goalX: number = AQUACULTURE_FEED_SILO.loadDockX;
      let goalZ: number = AQUACULTURE_FEED_SILO.loadDockZ;
      if (r.transportPhase === 'rover_rendezvous' && r.roverTargetId) {
        const targetRover = this.robots.find((b) => b.deviceId === r.roverTargetId);
        if (targetRover) {
          goalX = targetRover.xM;
          goalZ = targetRover.zM;
        } else {
          r.transportPhase = 'deliver_pond';
          goalX = pond.landDockX;
          goalZ = pond.landDockZ;
        }
      } else if (r.transportPhase === 'deliver_pond' || r.transportPhase === 'unload') {
        goalX = pond.landDockX;
        goalZ = pond.landDockZ;
      }
      const safePt = this.ensureWalkableTarget(goalX, goalZ);
      r.targetX = safePt.xM;
      r.targetZ = safePt.zM;
      this.updateBotPath(r, idx, false);
      return;
    }
    const count = ALL_CULTIVATED_FIELDS.length;
    const peerWeeding = this.robots.filter(
      (other) => other.role === 'weeding' && other.deviceId !== r.deviceId && other.commandMode !== 'hold'
    );

    // Collaborative target partitioning for weeding robots
    if (r.role === 'weeding' && this.coordinationMode === 'row_sync') {
      // Cluster active weeding bots in staggered pairs across active crop rows
      const sharedPlotIdx = Math.floor((idx % Math.max(2, this.robots.length)) / 2) % Math.min(8, count);
      const chosenPlot = ALL_CULTIVATED_FIELDS[sharedPlotIdx];
      const laneIdx = idx % 4;
      const laneZOffsets = [-2.05, -0.7, 0.7, 2.05];
      const xPass = idx % 2 === 0 ? -1 : 1;
      r.targetFieldIdx = sharedPlotIdx;
      const safePt = this.ensureWalkableTarget(
        chosenPlot.centerX + xPass * chosenPlot.plotHalfW * 0.72,
        chosenPlot.centerZ + laneZOffsets[laneIdx]
      );
      r.targetX = safePt.xM;
      r.targetZ = safePt.zM;
      this.updateBotPath(r, idx, false);
      return;
    }

    if (
      r.role === 'weeding' &&
      (this.adaptivePathingEnabled || this.coordinationMode === 'adaptive_swarm') &&
      this.planAdaptiveZoneRouteForBot(r, idx, peerWeeding)
    ) {
      return;
    }

    if (r.role === 'weeding' && this.coordinationMode === 'adaptive_swarm') {
      const claimed = new Set(peerWeeding.map((p) => p.targetFieldIdx));
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < count; i++) {
        const plot = ALL_CULTIVATED_FIELDS[i];
        const d = Math.hypot(plot.centerX - r.xM, plot.centerZ - r.zM);
        const overlapPenalty = claimed.has(i) ? 26 : 0;
        const visitedPenalty = this.coveredFieldIds.has(plot.id) ? 8 : 0;
        const score = d + overlapPenalty + visitedPenalty;
        if (score < bestScore && i !== r.targetFieldIdx) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const chosenPlot = ALL_CULTIVATED_FIELDS[bestIdx];
        r.targetFieldIdx = bestIdx;
        const safePt = this.ensureWalkableTarget(
          chosenPlot.centerX + (this.rand() - 0.5) * (chosenPlot.plotHalfW * 1.25),
          chosenPlot.centerZ + (this.rand() - 0.5) * (chosenPlot.plotHalfD * 1.2)
        );
        r.targetX = safePt.xM;
        r.targetZ = safePt.zM;
        this.updateBotPath(r, idx, false);
        return;
      }
    }

    // Default ('sector_split') & autonomous coverage sweep: prioritize unvisited and unclaimed plots
    const claimedTargets = new Set(peerWeeding.map((p) => p.targetFieldIdx));
    if (this.autonomousMode) {
      const unvisitedUnclaimed: number[] = [];
      const unvisitedAny: number[] = [];
      for (let i = 0; i < count; i++) {
        if (!this.coveredFieldIds.has(ALL_CULTIVATED_FIELDS[i].id)) {
          unvisitedAny.push(i);
          if (!claimedTargets.has(i)) unvisitedUnclaimed.push(i);
        }
      }
      const pool = unvisitedUnclaimed.length > 0 ? unvisitedUnclaimed : unvisitedAny;
      if (pool.length > 0) {
        const chosenIdx = pool[idx % pool.length];
        const chosenPlot = ALL_CULTIVATED_FIELDS[chosenIdx];
        r.targetFieldIdx = chosenIdx;
        const safePt = this.ensureWalkableTarget(
          chosenPlot.centerX + (this.rand() - 0.5) * (chosenPlot.plotHalfW * 1.25),
          chosenPlot.centerZ + (this.rand() - 0.5) * (chosenPlot.plotHalfD * 1.2)
        );
        r.targetX = safePt.xM;
        r.targetZ = safePt.zM;
        this.updateBotPath(r, idx, false);
        return;
      }
    }

    const unclaimedIndices: number[] = [];
    for (let i = 0; i < count; i++) {
      if (!claimedTargets.has(i) && i !== r.targetFieldIdx) unclaimedIndices.push(i);
    }
    let nextIdx =
      unclaimedIndices.length > 0
        ? unclaimedIndices[Math.floor(this.rand() * unclaimedIndices.length)]
        : Math.floor(this.rand() * count);
    if (nextIdx === r.targetFieldIdx) {
      nextIdx = (nextIdx + 1 + (idx % 3)) % count;
    }
    const targetPlot = ALL_CULTIVATED_FIELDS[nextIdx];
    r.targetFieldIdx = nextIdx;
    const safePt = this.ensureWalkableTarget(
      targetPlot.centerX + (this.rand() - 0.5) * (targetPlot.plotHalfW * 1.45),
      targetPlot.centerZ + (this.rand() - 0.5) * (targetPlot.plotHalfD * 1.4)
    );
    r.targetX = safePt.xM;
    r.targetZ = safePt.zM;
    this.updateBotPath(r, idx, false);
  }

  private applyRobotDischargeStep(
    r: SimRobotNode,
    rawIdlePctPerS: number,
    rawDrivePctPerS: number,
    rawToolPctPerS: number,
    dt: number
  ): void {
    const bp = this.batteryPhysicsConfig;
    const soh = Math.max(50, Math.min(100, r.batterySohPct ?? bp.baselineSohPct));
    const capFactor = Math.max(0.5, soh / 100);
    const effectiveDrainPctPerS =
      (rawIdlePctPerS * bp.idleHotelMultiplier +
        rawDrivePctPerS * bp.dischargeMultiplier +
        rawToolPctPerS * bp.toolLoadMultiplier) /
      capFactor;
    const deltaPct = Math.min(r.batteryPct, dt * effectiveDrainPctPerS);
    r.batteryPct = Math.max(0, Number((r.batteryPct - deltaPct).toFixed(2)));
    r.batteryCycles = Number(((r.batteryCycles ?? 0) + deltaPct / 200).toFixed(4));
    const temp = r.motorTempC ?? 36;
    const thermalMult = temp > 55 ? 1 + ((temp - 55) / 25) * bp.thermalAgingFactor : 1.0;
    const nextSoh = Math.max(
      50,
      soh - (deltaPct / 100) * bp.cycleFadePer100Pct * thermalMult
    );
    r.batterySohPct = Number(nextSoh.toFixed(3));
    r.internalResistanceMohm = Math.round(
      bp.internalResistanceMohm * (1 + ((100 - nextSoh) / 100) * 1.25)
    );
  }

  private applyRobotChargeStep(r: SimRobotNode, baseChargeRatePctPerS: number, dt: number): void {
    const bp = this.batteryPhysicsConfig;
    const soh = Math.max(50, Math.min(100, r.batterySohPct ?? bp.baselineSohPct));
    const capFactor = Math.max(0.5, soh / 100);
    const chargeScale = bp.maxChargeRateScale * (0.72 + 0.28 * capFactor);
    const deltaPct = Math.min(100 - r.batteryPct, dt * baseChargeRatePctPerS * chargeScale);
    r.batteryPct = Math.min(100, Number((r.batteryPct + deltaPct).toFixed(2)));
    r.batteryCycles = Number(((r.batteryCycles ?? 0) + deltaPct / 200).toFixed(4));
    const nextSoh = Math.max(50, soh - (deltaPct / 100) * bp.cycleFadePer100Pct * 0.45);
    r.batterySohPct = Number(nextSoh.toFixed(3));
    r.internalResistanceMohm = Math.round(
      bp.internalResistanceMohm * (1 + ((100 - nextSoh) / 100) * 1.25)
    );
  }

  public step(dt: number, estopActive = false): void {
    this.evaluateDueSchedules(estopActive);
    if (this.heroSyncActive && Date.now() - this.lastHeroSyncAtMs > 1500) {
      this.heroSyncActive = false;
    }
    const clampedDt = Math.min(0.1, Math.max(0.001, dt));
    this.simTimeS += clampedDt;
    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
    const windScreenAngle = ((90 - this.weatherConfig.windDirectionDeg) * Math.PI) / 180;
    this.coverageSweepBoost = Math.min(
      1,
      this.coverageSweepBoost + clampedDt * 0.0085 * weatherImpact.speedMultiplier
    );

    const hasFleetLidar = this.lidarConfig.enabled;
    const lidarEffBonus = hasFleetLidar
      ? 1 + (this.lidarConfig.rangeM * weatherImpact.lidarRangeFactor) / 65
      : 1;

    // 0. Dynamic non-static obstacle lifecycle & real-time A* path recalculation
    if (this.dynamicObstaclesEnabled && !estopActive) {
      let dynamicChanged = false;
      const kept: DynamicObstacleCell[] = [];
      for (const obs of this.dynamicObstacles) {
        if (obs.expiresAtSimS > this.simTimeS) {
          kept.push(obs);
        } else {
          dynamicChanged = true;
        }
      }
      if (dynamicChanged) {
        this.dynamicObstacles = kept;
        this.dynamicCellSet.clear();
        for (const obs of kept) {
          this.dynamicCellSet.add(cellKey(obs.col, obs.row));
        }
      }

      if (this.simTimeS >= this.nextDynamicSpawnAtS || this.dynamicObstacles.length < 4) {
        if (this.dynamicObstacles.length >= 8) {
          const removed = this.dynamicObstacles.shift();
          if (removed) {
            this.dynamicCellSet.delete(cellKey(removed.col, removed.row));
            dynamicChanged = true;
          }
        }
        const batchCount = this.dynamicObstacles.length < 4 ? 2 : 1;
        if (this.spawnDynamicObstaclesWave(batchCount, true) > 0) {
          dynamicChanged = true;
        }
        this.nextDynamicSpawnAtS = this.simTimeS + 2.8 + this.rand() * 2.2;
      }

      if (dynamicChanged) {
        const rerouted = this.recomputeAffectedBotPaths(true);
        if (rerouted > 0 && this.simTimeS - this.lastDynamicAuditS >= 5.5) {
          this.lastDynamicAuditS = this.simTimeS;
          this.pushAudit(
            'MESH_REROUTE',
            `Dynamic grid obstacle update: A* recalculated ${rerouted} active robot path(s) in real time.`
          );
        }
      }
    }

    // Autonomous Shift Rotation & Maintenance Bay Supervisor
    this.runAutomatedShiftRotationSupervisor(estopActive);

    // Parallel Swarm Formation Supervisor
    if (!estopActive && this.formationConfig.enabled) {
      this.advanceFormationSweepSupervisor(clampedDt, weatherImpact.speedMultiplier);
    }

    // Critical Auto-Recharge Trigger Supervisor (<15% SoC threshold)
    this.evaluateAutoRechargeTriggers(estopActive);

    // 1. Advance all weeding rovers & surveillance scout bots across all 16 crop fields
    for (let idx = 0; idx < this.robots.length; idx++) {
      const r = this.robots[idx];
      const botHasLidar = hasFleetLidar && r.lidarEnabled;

      // Skip rover-01 movement only when controlled locally by FieldMissionEngine
      if (
        idx === 0 &&
        this.heroSyncActive &&
        r.commandMode === 'auto'
      ) {
        const nearestField = findNearestEstateField(r.xM, r.zM);
        r.fieldId = nearestField.id;
        this.coveredFieldIds.add(nearestField.id);
        this.applyRobotDischargeStep(r, 0.012, 0, 0, clampedDt);
        this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'hold') {
        r.firing = false;
        this.updateElectricalTelemetry(r, 0, weatherImpact.speedMultiplier);
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'manual' && this.manualBotId === r.deviceId) {
        const turn = (this.manualInput.left ? 1 : 0) - (this.manualInput.right ? 1 : 0);
        r.headingRad += turn * 2.4 * clampedDt;
        const drive = (this.manualInput.forward ? 1 : 0) - (this.manualInput.backward ? 1 : 0);
        const manualSpeed = 1.05;
        r.xM += Math.cos(r.headingRad) * drive * manualSpeed * clampedDt;
        r.zM -= Math.sin(r.headingRad) * drive * manualSpeed * clampedDt;
        r.firing = r.role === 'weeding' && this.manualInput.fire;
        if (r.firing && this.rand() < clampedDt * 1.4) {
          r.weedsCleared += 1;
        }
        r.xM = Math.max(-(ESTATE_HALF_X - 0.8), Math.min(ESTATE_HALF_X - 0.8, r.xM));
        r.zM = Math.max(-(ESTATE_HALF_Z - 0.8), Math.min(ESTATE_HALF_Z - 0.8, r.zM));
        const nearestField = findNearestEstateField(r.xM, r.zM);
        r.fieldId = nearestField.id;
        this.coveredFieldIds.add(nearestField.id);
        this.applyRobotDischargeStep(
          r,
          0.008,
          Math.abs(drive) * 0.012,
          r.firing ? 0.01 : 0,
          clampedDt
        );
        this.updateElectricalTelemetry(
          r,
          Math.abs(drive) * manualSpeed + Math.abs(turn) * 0.35,
          weatherImpact.speedMultiplier
        );
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.role === 'water_feeder') {
        const pond = AQUACULTURE_POND_BY_ID[r.assignedPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];
        const pondState = this.pondStates.get(pond.id);
        const dockDist = Math.hypot(pond.waterDockX - r.xM, pond.waterDockZ - r.zM);

        if (r.commandMode === 'charge' || r.commandMode === 'return') {
          r.targetX = pond.waterDockX;
          r.targetZ = pond.waterDockZ;
          r.roamPhase = 'transit';
          r.firing = false;
        } else if ((r.cargoFeedKg ?? 0) <= 1.6 || r.batteryPct < 20) {
          r.roamPhase = 'transit';
          r.targetX = pond.waterDockX;
          r.targetZ = pond.waterDockZ;
          r.firing = false;
        }

        if (r.roamPhase === 'transit') {
          r.firing = false;
          if (dockDist < 0.75) {
            r.xM += (pond.waterDockX - r.xM) * Math.min(1, clampedDt * 4.5);
            r.zM += (pond.waterDockZ - r.zM) * Math.min(1, clampedDt * 4.5);
            r.speedMps = 0;
            r.recharging = r.batteryPct < 98 || r.commandMode === 'charge';
            if (r.autoRechargeTriggered) {
              this.markAutoRechargeStatus(r.deviceId, 'docked_charging');
            }
            this.applyRobotChargeStep(r, 6.5, clampedDt);
            const cap = r.maxCargoFeedKg ?? 20;
            const cur = r.cargoFeedKg ?? 0;
            const availableHopper = pondState?.hopperFeedKg ?? 0;
            if (cur < cap && availableHopper > 0.05) {
              const pull = Math.min(cap - cur, availableHopper, clampedDt * 4.8);
              r.cargoFeedKg = Number((cur + pull).toFixed(2));
              if (pondState) {
                pondState.hopperFeedKg = Math.max(0, Number((pondState.hopperFeedKg - pull).toFixed(2)));
              }
            }
            const readyFuel = (r.cargoFeedKg ?? 0) >= cap - 0.5 || (pondState?.hopperFeedKg ?? 0) <= 0.1;
            const waterReleaseTarget = r.autoRechargeTriggered
              ? this.autoRechargeConfig.resumeTargetPct
              : r.commandMode === 'charge'
              ? 96
              : 82;
            const readyBatt = r.batteryPct >= waterReleaseTarget;
            const canAutoResumeFromCharge =
              r.autoRechargeTriggered &&
              r.commandMode === 'charge' &&
              r.batteryPct >= this.autoRechargeConfig.resumeTargetPct;
            if (
              (readyFuel && readyBatt && r.commandMode !== 'charge' && r.commandMode !== 'return') ||
              canAutoResumeFromCharge
            ) {
              if (r.autoRechargeTriggered) {
                r.autoRechargeTriggered = false;
                this.autoDispatchedChargeIds.delete(r.deviceId);
                this.markAutoRechargeStatus(r.deviceId, 'completed');
                r.commandMode = 'auto';
                this.pushAudit(
                  'OK',
                  `${r.deviceId} completed auto-recharge (${Math.round(r.batteryPct)}%) at ${pond.shortLabel} Pier and resumed pond feeding.`
                );
              }
              r.recharging = false;
              r.roamPhase = 'work';
              r.feedCyclesCompleted = (r.feedCyclesCompleted ?? 0) + 1;
              const nextPt = this.pickNextWaterPatrolPoint(r);
              r.targetX = nextPt.xM;
              r.targetZ = nextPt.zM;
              r.phaseUntilS = this.simTimeS + 3.8 + this.rand() * 1.8;
              r.firing = true;
            }
          } else {
            const desiredH = Math.atan2(-(pond.waterDockZ - r.zM), pond.waterDockX - r.xM);
            const turnD = Math.atan2(Math.sin(desiredH - r.headingRad), Math.cos(desiredH - r.headingRad));
            r.headingRad += turnD * Math.min(1, clampedDt * 3.8);
            const boatSpeed = Number((1.08 * weatherImpact.speedMultiplier).toFixed(2));
            const step = Math.min(dockDist, boatSpeed * clampedDt);
            r.xM += (pond.waterDockX - r.xM) / dockDist * step;
            r.zM += (pond.waterDockZ - r.zM) / dockDist * step;
            r.speedMps = boatSpeed;
            r.distanceTraveledM += step;
          }
        } else {
          // Cruising inside pond water surface & intermittently broadcasting feed pellets
          r.recharging = false;
          const dTgt = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);
          if (dTgt < 0.85 || this.simTimeS >= r.nextTurnAt) {
            const nextPt = this.pickNextWaterPatrolPoint(r);
            r.targetX = nextPt.xM;
            r.targetZ = nextPt.zM;
            r.nextTurnAt = this.simTimeS + 2.6 + this.rand() * 2.2;
          }
          if (this.simTimeS >= r.phaseUntilS) {
            r.firing = !r.firing;
            r.phaseUntilS = this.simTimeS + (r.firing ? 2.6 + this.rand() * 1.4 : 2.2 + this.rand() * 1.4);
          }
          if (r.firing && (r.cargoFeedKg ?? 0) > 0) {
            const dropKg = Math.min(r.cargoFeedKg ?? 0, clampedDt * 0.44);
            r.cargoFeedKg = Number(((r.cargoFeedKg ?? 0) - dropKg).toFixed(2));
            if (pondState) {
              pondState.pelletsDispensedKg = Number((pondState.pelletsDispensedKg + dropKg).toFixed(2));
              if (this.rand() < clampedDt * 1.9) {
                pondState.fishFedCount += 1;
                this.fishFedTotal += 1;
                r.anomaliesDetected += 1;
              }
            }
          }
          const dx = r.targetX - r.xM;
          const dz = r.targetZ - r.zM;
          const dist = Math.hypot(dx, dz);
          const cruiseSpeed = Number(((r.firing ? 0.48 : 0.92) * weatherImpact.speedMultiplier).toFixed(2));
          if (dist > 0.05) {
            const desiredH = Math.atan2(-dz, dx);
            const turnD = Math.atan2(Math.sin(desiredH - r.headingRad), Math.cos(desiredH - r.headingRad));
            r.headingRad += turnD * Math.min(1, clampedDt * 2.6);
          }
          r.xM += Math.cos(r.headingRad) * cruiseSpeed * clampedDt;
          r.zM -= Math.sin(r.headingRad) * cruiseSpeed * clampedDt;
          r.speedMps = cruiseSpeed;
          r.distanceTraveledM += cruiseSpeed * clampedDt;
        }

        // Enforce strict aquatic pond boundary clamp (never let boats drive onto dry crop land)
        const waterClamped = this.clampWaterBotTarget(pond, r.xM, r.zM);
        if (waterClamped.xM !== r.xM) {
          r.xM = waterClamped.xM;
          r.headingRad = Math.PI - r.headingRad;
        }
        if (waterClamped.zM !== r.zM) {
          r.zM = waterClamped.zM;
          r.headingRad = -r.headingRad;
        }

        if (pondState) {
          pondState.waterTempC = Number(
            (24.5 + Math.sin(this.simTimeS * 0.08 + pond.centerX) * 0.4).toFixed(1)
          );
          pondState.dissolvedOxygenMgL = Number(
            (7.7 + Math.cos(this.simTimeS * 0.12 + pond.centerZ) * 0.3).toFixed(1)
          );
        }

        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
        r.energyConsumedWh += r.instantPowerW * (clampedDt / 3600);
        if (!r.recharging) {
          this.applyRobotDischargeStep(
            r,
            0.005,
            r.speedMps * 0.009,
            r.firing ? 0.008 : 0,
            clampedDt
          );
        }
        r.state = r.recharging ? 'CHARGING' : r.roamPhase === 'transit' ? 'RETURNING' : 'AUTO';
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'charge') {
        const dock = this.getChargingDockSlot(idx);
        const dockGoal = this.ensureWalkableTarget(dock.dockX, dock.dockZ);
        const distToDock = Math.hypot(dockGoal.xM - r.xM, dockGoal.zM - r.zM);
        const travelSpeed = Number((1.45 * weatherImpact.speedMultiplier).toFixed(2));
        if (distToDock > 0.45) {
          r.recharging = false;
          if (r.pathWaypoints.length === 0) {
            r.pathWaypoints = computeAStarPath(
              { xM: r.xM, zM: r.zM },
              dockGoal,
              this.getCombinedBlockedSet(),
              this.pathingMode
            );
          }
          while (
            r.pathWaypoints.length > 1 &&
            Math.hypot(r.pathWaypoints[0].xM - r.xM, r.pathWaypoints[0].zM - r.zM) < 1.05
          ) {
            r.pathWaypoints.shift();
          }
          const wp = r.pathWaypoints[0] ?? dockGoal;
          const dx = wp.xM - r.xM;
          const dz = wp.zM - r.zM;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const desiredH = Math.atan2(-dz, dx);
            const turnD = Math.atan2(
              Math.sin(desiredH - r.headingRad),
              Math.cos(desiredH - r.headingRad)
            );
            r.headingRad += turnD * Math.min(1, clampedDt * 5.0);
            const moveStep = Math.min(dist, travelSpeed * clampedDt);
            r.xM += (dx / dist) * moveStep;
            r.zM += (dz / dist) * moveStep;
            r.distanceTraveledM += moveStep;
          }
          r.speedMps = travelSpeed;
          r.firing = false;
          r.state = 'CHARGING';
        } else {
          r.xM += (dock.dockX - r.xM) * Math.min(1, clampedDt * 6);
          r.zM += (dock.dockZ - r.zM) * Math.min(1, clampedDt * 6);
          const turnD = Math.atan2(
            Math.sin(dock.facingRad - r.headingRad),
            Math.cos(dock.facingRad - r.headingRad)
          );
          r.headingRad += turnD * Math.min(1, clampedDt * 5.0);
          r.firing = false;
          r.recharging = true;
          r.state = 'CHARGING';
          r.speedMps = 0;
          r.pathWaypoints = [];
          if (r.autoRechargeTriggered) {
            this.markAutoRechargeStatus(r.deviceId, 'docked_charging');
          }
          const chargeRate = dock.covered ? 4.2 : 3.5;
          this.applyRobotChargeStep(r, chargeRate, clampedDt);

          if ((r.maintenanceRemainingS ?? 0) > 0) {
            r.maintenanceRemainingS = Math.max(0, (r.maintenanceRemainingS ?? 0) - clampedDt);
            if (r.maintenanceRemainingS <= 0 && r.activeMaintenanceKind) {
              const finishedKind = r.activeMaintenanceKind;
              r.activeMaintenanceKind = null;
              r.distanceAtLastServiceM = r.distanceTraveledM;
              r.weedsAtLastService = r.weedsCleared;
              r.maintenanceCyclesCompleted = (r.maintenanceCyclesCompleted ?? 0) + 1;
              this.pushAudit(
                'OK',
                `${r.deviceId} completed ${finishedKind.replace('_', ' ')} maintenance at Bay #${dock.bayId} (wear reset to 0%).`
              );
            }
          }

          const releaseTarget = r.autoRechargeTriggered
            ? this.autoRechargeConfig.resumeTargetPct
            : this.shiftPolicy.enabled
            ? this.shiftPolicy.targetReleaseSocPct
            : 98;
          if (
            (this.autonomousMode || r.autoRechargeTriggered) &&
            this.autoDispatchedChargeIds.has(r.deviceId) &&
            r.batteryPct >= releaseTarget &&
            (r.maintenanceRemainingS ?? 0) <= 0
          ) {
            const wasAutoTrigger = Boolean(r.autoRechargeTriggered);
            this.autoDispatchedChargeIds.delete(r.deviceId);
            r.autoRechargeTriggered = false;
            this.markAutoRechargeStatus(r.deviceId, 'completed');
            r.recharging = false;
            r.assignedDockBayId = null;
            const activeTask = r.activeMissionTaskId
              ? this.missionTasks.find((t) => t.id === r.activeMissionTaskId && t.status === 'active')
              : undefined;
            if (activeTask) {
              r.commandMode = 'patrol';
              r.state = r.role === 'surveillance' ? 'SURVEILLANCE' : 'PATROL';
              this.assignClusterBotsToWaypoint(activeTask, activeTask.activeWaypointIdx);
            } else {
              r.commandMode = r.role === 'surveillance' ? 'patrol' : 'auto';
              r.state =
                r.role === 'surveillance'
                  ? 'SURVEILLANCE'
                  : r.isSupervisory
                  ? 'SUPERVISORY'
                  : 'AUTO';
              this.pickNextRoamTarget(r, idx);
            }
            this.pushAudit(
              'OK',
              wasAutoTrigger
                ? `${r.deviceId} finished auto-recharge (${Math.round(r.batteryPct)}%) at Charging Bay #${dock.bayId}; resumed field duty.`
                : `${r.deviceId} reached ${Math.round(r.batteryPct)}% at Charging Station Bay #${dock.bayId}; shift supervisor resumed field duty.`
            );
          }
        }
        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
        r.energyConsumedWh += r.instantPowerW * (clampedDt / 3600);
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'return') {
        // Steer along A* path back toward spaced docking ring around the central Control Center
        const dockAngle = (idx / Math.max(1, this.robots.length)) * Math.PI * 2;
        const dockRadius = 4.65;
        const dockGoal = this.ensureWalkableTarget(
          Math.cos(dockAngle) * dockRadius,
          Math.sin(dockAngle) * dockRadius
        );
        const distToDock = Math.hypot(dockGoal.xM - r.xM, dockGoal.zM - r.zM);
        if (distToDock > 0.32) {
          if (r.pathWaypoints.length === 0) {
            r.pathWaypoints = computeAStarPath(
              { xM: r.xM, zM: r.zM },
              dockGoal,
              this.getCombinedBlockedSet(),
              this.pathingMode
            );
          }
          while (
            r.pathWaypoints.length > 1 &&
            Math.hypot(r.pathWaypoints[0].xM - r.xM, r.pathWaypoints[0].zM - r.zM) < 1.05
          ) {
            r.pathWaypoints.shift();
          }
          const wp = r.pathWaypoints[0] ?? dockGoal;
          const dx = wp.xM - r.xM;
          const dz = wp.zM - r.zM;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            r.headingRad = Math.atan2(-dz, dx);
            r.xM += (dx / dist) * 1.45 * clampedDt;
            r.zM += (dz / dist) * 1.45 * clampedDt;
          }
        } else {
          r.firing = false;
          r.pathWaypoints = [];
          if (this.autonomousMode) {
            this.applyRobotChargeStep(r, 14, clampedDt);
            if (r.recharging && r.batteryPct >= 96) {
              r.recharging = false;
              r.commandMode = r.role === 'surveillance' ? 'patrol' : 'auto';
              r.state =
                r.role === 'surveillance'
                  ? 'SURVEILLANCE'
                  : r.isSupervisory
                  ? 'SUPERVISORY'
                  : 'AUTO';
              this.pickNextRoamTarget(r, idx);
              this.pushAudit(
                'OK',
                `${r.deviceId} reached ${Math.round(r.batteryPct)}% charge; autonomous supervisor resumed field duty.`
              );
            }
          }
        }
        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        this.updateElectricalTelemetry(
          r,
          distToDock > 0.32 ? 1.45 : 0,
          weatherImpact.speedMultiplier
        );
        r.activityText = this.computeActivityText(r);
        continue;
      }

      // Free-roaming or active Cluster Mission Task navigation
      const activeTask = r.activeMissionTaskId
        ? this.missionTasks.find((t) => t.id === r.activeMissionTaskId && t.status === 'active')
        : undefined;
      const curTargetPlot = ALL_CULTIVATED_FIELDS[r.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
      const distToTarget = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);

      if (activeTask && activeTask.waypoints.length > 0) {
        const wpIdx = Math.min(activeTask.activeWaypointIdx, activeTask.waypoints.length - 1);
        const wp = activeTask.waypoints[wpIdx];
        if (distToTarget < 1.55) {
          if (r.taskDwellUntilS <= 0) {
            r.taskDwellUntilS = this.simTimeS + (wp.dwellSec ?? 0.4);
          }
          if (wp.action === 'weed_sweep' && r.role === 'weeding') {
            r.roamPhase = 'work';
            r.firing = true;
            if (this.rand() < clampedDt * 1.6) {
              r.weedsCleared += 1;
            }
          } else if (wp.action === 'inspect') {
            r.roamPhase = 'work';
            r.firing = false;
            if (this.rand() < clampedDt * 0.45) {
              r.anomaliesDetected += 1;
            }
          } else {
            r.roamPhase = 'transit';
            r.firing = false;
          }
        } else {
          r.roamPhase = 'transit';
          r.firing = false;
        }
      } else if (r.role === 'transport') {
        const phase = r.transportPhase ?? 'load_silo';
        const capKg = r.maxCargoFeedKg ?? 50;
        const targetPond = AQUACULTURE_POND_BY_ID[r.targetPondId ?? 'pond_east'] ?? AQUACULTURE_PONDS[0];

        if (phase === 'load_silo') {
          r.targetX = AQUACULTURE_FEED_SILO.loadDockX;
          r.targetZ = AQUACULTURE_FEED_SILO.loadDockZ;
          const distSilo = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);
          if (distSilo < 1.3) {
            r.roamPhase = 'work';
            r.firing = false;
            const curCargo = r.cargoFeedKg ?? 0;
            if (this.siloFeedKg < 140) {
              this.siloFeedKg = 960;
            }
            const loadDelta = Math.min(capKg - curCargo, this.siloFeedKg, clampedDt * 22);
            r.cargoFeedKg = Number((curCargo + loadDelta).toFixed(1));
            this.siloFeedKg = Math.max(0, Number((this.siloFeedKg - loadDelta).toFixed(1)));
            if ((r.cargoFeedKg ?? 0) >= capKg - 0.5) {
              const latestPlans = this.reoptimizeLogisticsRoutes(true);
              const myPlan = latestPlans.find((p) => p.transportBotId === r.deviceId);
              const nextPondId = myPlan?.assignedPondId ?? this.pickLowestReservePondId(r.targetPondId);
              const nextPond = AQUACULTURE_POND_BY_ID[nextPondId] ?? AQUACULTURE_PONDS[0];
              r.targetPondId = nextPond.id;
              r.secondaryPondId = myPlan?.secondaryPondId ?? null;
              r.roverTargetId = myPlan?.assignedRoverId ?? null;

              const assignedRover =
                this.logisticsManager.enabled &&
                this.logisticsManager.includeFieldRoverStops &&
                r.roverTargetId
                  ? this.robots.find((b) => b.deviceId === r.roverTargetId && b.online)
                  : null;

              if (assignedRover) {
                r.transportPhase = 'rover_rendezvous';
                r.roamPhase = 'transit';
                const safePt = this.ensureWalkableTarget(assignedRover.xM, assignedRover.zM);
                r.targetX = safePt.xM;
                r.targetZ = safePt.zM;
                r.phaseUntilS = this.simTimeS + 20.0;
                this.updateBotPath(r, idx, false);
              } else {
                r.transportPhase = 'deliver_pond';
                r.roamPhase = 'transit';
                r.targetX = nextPond.landDockX;
                r.targetZ = nextPond.landDockZ;
                this.updateBotPath(r, idx, false);
              }
            }
          } else {
            r.roamPhase = 'transit';
            r.firing = false;
            if (r.pathWaypoints.length === 0 || this.simTimeS >= r.nextTurnAt) {
              this.updateBotPath(r, idx, false);
              r.nextTurnAt = this.simTimeS + 3.2;
            }
          }
        } else if (phase === 'rover_rendezvous') {
          const rover = r.roverTargetId
            ? this.robots.find((b) => b.deviceId === r.roverTargetId && b.online)
            : null;
          if (!rover) {
            r.roverTargetId = null;
            r.transportPhase = 'deliver_pond';
            r.roamPhase = 'transit';
            r.firing = false;
            r.targetX = targetPond.landDockX;
            r.targetZ = targetPond.landDockZ;
            this.updateBotPath(r, idx, false);
          } else {
            const safePt = this.ensureWalkableTarget(rover.xM, rover.zM);
            r.targetX = safePt.xM;
            r.targetZ = safePt.zM;
            const distRover = Math.hypot(rover.xM - r.xM, rover.zM - r.zM);
            if (r.firing) {
              // Currently exchanging bio-forage & supply pack with field rover
              r.roamPhase = 'work';
              const exchangeDelta = clampedDt * 3.8;
              r.cargoFeedKg = Math.min(capKg + 8, Number(((r.cargoFeedKg ?? 0) + exchangeDelta).toFixed(1)));
              this.logisticsManager.recordFieldExchange(exchangeDelta);
              if (this.simTimeS >= r.phaseUntilS) {
                r.firing = false;
                r.transportPhase = 'deliver_pond';
                r.roamPhase = 'transit';
                r.targetX = targetPond.landDockX;
                r.targetZ = targetPond.landDockZ;
                this.updateBotPath(r, idx, false);
                this.pushAudit(
                  'OK',
                  `Logistics Handoff: ${r.deviceId} completed bio-forage/feed exchange with ${rover.deviceId} en route to ${targetPond.shortLabel}.`
                );
              }
            } else if (distRover < 1.85 || this.simTimeS >= r.phaseUntilS) {
              r.roamPhase = 'work';
              r.firing = true;
              r.phaseUntilS = this.simTimeS + 1.65;
            } else {
              r.roamPhase = 'transit';
              r.firing = false;
              if (r.pathWaypoints.length === 0 || this.simTimeS >= r.nextTurnAt) {
                this.updateBotPath(r, idx, false);
                r.nextTurnAt = this.simTimeS + 1.8;
              }
            }
          }
        } else if (phase === 'deliver_pond') {
          r.targetX = targetPond.landDockX;
          r.targetZ = targetPond.landDockZ;
          r.roamPhase = 'transit';
          r.firing = false;
          const distDock = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);
          if (distDock < 1.35) {
            r.transportPhase = 'unload';
            r.roamPhase = 'work';
            r.firing = true;
            r.phaseUntilS = this.simTimeS + 2.2;
          } else if (r.pathWaypoints.length === 0 || this.simTimeS >= r.nextTurnAt) {
            this.updateBotPath(r, idx, false);
            r.nextTurnAt = this.simTimeS + 3.2;
          }
        } else {
          // 'unload' cargo into Pond Feeder Pier Hopper (with optional multi-pond route chaining)
          r.targetX = targetPond.landDockX;
          r.targetZ = targetPond.landDockZ;
          r.roamPhase = 'work';
          r.firing = true;
          const pondState = this.pondStates.get(targetPond.id);
          const curCargo = r.cargoFeedKg ?? 0;
          const hasSecondStop =
            Boolean(r.secondaryPondId) &&
            r.secondaryPondId !== targetPond.id &&
            this.logisticsManager.enabled &&
            this.logisticsManager.multiPondChaining;
          const reserveMinKg = hasSecondStop ? Math.round(capKg * 0.34) : 0;
          const roomKg = pondState
            ? Math.max(0, pondState.hopperCapacityKg - pondState.hopperFeedKg)
            : 50;
          const unloadCap = Math.max(0, curCargo - reserveMinKg);
          const unloadStep = Math.min(unloadCap, roomKg, clampedDt * 24);
          if (unloadStep > 0.01) {
            r.cargoFeedKg = Math.max(0, Number((curCargo - unloadStep).toFixed(1)));
            if (pondState) {
              pondState.hopperFeedKg = Number((pondState.hopperFeedKg + unloadStep).toFixed(1));
            }
            this.feedDeliveredKg = Number((this.feedDeliveredKg + unloadStep).toFixed(1));
          } else if (unloadCap > 0 && roomKg <= 0.1) {
            r.cargoFeedKg = Math.max(reserveMinKg, Number((curCargo - clampedDt * 24).toFixed(1)));
          }
          if ((r.cargoFeedKg ?? 0) <= reserveMinKg + 0.5 || this.simTimeS >= r.phaseUntilS) {
            if (hasSecondStop && r.secondaryPondId && (r.cargoFeedKg ?? 0) >= 8) {
              const nextPond = AQUACULTURE_POND_BY_ID[r.secondaryPondId];
              r.firing = false;
              r.feedCyclesCompleted = (r.feedCyclesCompleted ?? 0) + 1;
              r.anomaliesDetected += 1;
              if (nextPond) {
                r.targetPondId = nextPond.id;
                r.secondaryPondId = null;
                r.transportPhase = 'deliver_pond';
                r.roamPhase = 'transit';
                r.targetX = nextPond.landDockX;
                r.targetZ = nextPond.landDockZ;
                this.updateBotPath(r, idx, false);
                this.pushAudit(
                  'OK',
                  `Logistics Chain: ${r.deviceId} split unload at ${targetPond.shortLabel}; continuing to ${nextPond.shortLabel} Hopper.`
                );
                continue;
              }
            }
            r.cargoFeedKg = 0;
            r.firing = false;
            r.roverTargetId = null;
            r.secondaryPondId = null;
            r.transportPhase = 'load_silo';
            r.roamPhase = 'transit';
            r.feedCyclesCompleted = (r.feedCyclesCompleted ?? 0) + 1;
            r.anomaliesDetected += 1;
            r.targetX = AQUACULTURE_FEED_SILO.loadDockX;
            r.targetZ = AQUACULTURE_FEED_SILO.loadDockZ;
            this.updateBotPath(r, idx, false);
            this.pushAudit(
              'OK',
              `${r.deviceId} unloaded fish feed at ${targetPond.shortLabel} Pier Hopper; returning to Silo Depot.`
            );
          }
        }
      } else if (r.role === 'pest_control') {
        r.roamPhase = 'transit';
        // Track nearest active 3D mouse if present; otherwise sweep field bed perimeters
        let bestMouse: { xM: number; zM: number; dist: number } | null = null;
        for (const m of this.liveMiceTargets) {
          if (!m.active) continue;
          const d = Math.hypot(m.xM - r.xM, m.zM - r.zM);
          if (!bestMouse || d < bestMouse.dist) {
            bestMouse = { xM: m.xM, zM: m.zM, dist: d };
          }
        }
        if (bestMouse && bestMouse.dist < 22.0) {
          r.targetX = bestMouse.xM;
          r.targetZ = bestMouse.zM;
          r.firing = bestMouse.dist < 4.5;
          if (this.simTimeS >= r.nextTurnAt) {
            this.updateBotPath(r, idx, false);
            r.nextTurnAt = this.simTimeS + 0.85;
          }
        } else {
          r.firing = false;
          if (distToTarget < 1.65 || this.simTimeS >= r.phaseUntilS) {
            this.pickNextRoamTarget(r, idx);
            r.phaseUntilS = this.simTimeS + 7.5 + this.rand() * 4.5;
          }
        }
      } else if (r.role === 'surveillance') {
        r.roamPhase = 'transit';
        r.firing = false;
        let activeRaider: NeighborFarmerTelemetry | null = null;
        let bestRaiderDist = Infinity;
        for (const nf of this.neighborThreatState.farmers) {
          if (
            !nf.insideOurEstate ||
            (nf.state !== 'approaching_border' &&
              nf.state !== 'snatching_crop' &&
              nf.state !== 'damaging_crop')
          ) {
            continue;
          }
          const d = Math.hypot(nf.xM - r.xM, nf.zM - r.zM);
          if (d < bestRaiderDist) {
            bestRaiderDist = d;
            activeRaider = nf;
          }
        }
        if (activeRaider && bestRaiderDist < 28.0) {
          const safeSpot = this.ensureWalkableTarget(activeRaider.xM, activeRaider.zM);
          r.targetX = safeSpot.xM;
          r.targetZ = safeSpot.zM;
          r.activityText = `Intercepting ${activeRaider.name} (${activeRaider.farmName})`;
          if (this.simTimeS >= r.nextTurnAt) {
            this.updateBotPath(r, idx, false);
            r.nextTurnAt = this.simTimeS + 0.9;
          }
        } else if (distToTarget < 1.85 || this.simTimeS >= r.phaseUntilS) {
          this.coveredFieldIds.add(curTargetPlot.id);
          this.pickNextRoamTarget(r, idx);
          r.phaseUntilS = this.simTimeS + 10.0 + this.rand() * 5.0;
        }
        const scanRate = botHasLidar ? 0.24 * lidarEffBonus : 0.11;
        if (this.rand() < clampedDt * scanRate) {
          r.anomaliesDetected += 1;
        }
      } else if (r.commandMode === 'patrol') {
        r.roamPhase = 'transit';
        r.firing = false;
        if (distToTarget < 1.35 || this.simTimeS >= r.phaseUntilS) {
          this.coveredFieldIds.add(curTargetPlot.id);
          this.pickNextRoamTarget(r, idx);
          r.phaseUntilS = this.simTimeS + 14.0 + this.rand() * 8.0;
        }
      } else if (this.formationConfig.enabled && this.formationSlotMap.has(r.deviceId)) {
        // Coordinated parallel formation sweep: stay aligned in assigned lane & sweep in unison
        const aligned = distToTarget < 1.85;
        r.roamPhase = aligned ? 'work' : 'transit';
        if (aligned) {
          this.coveredFieldIds.add(curTargetPlot.id);
        }
      } else if (r.roamPhase === 'transit') {
        r.firing = false;
        if (distToTarget < 1.15 || this.simTimeS >= r.phaseUntilS) {
          this.coveredFieldIds.add(curTargetPlot.id);
          r.roamPhase = 'work';
          r.phaseUntilS = this.simTimeS + 8.0 + this.rand() * 5.0;
          r.nextTurnAt = this.simTimeS + 0.4;
        }
      } else {
        // Working systematically inside current crop field furrows (3D weed system will lock & trigger exact cuts!)
        this.coveredFieldIds.add(curTargetPlot.id);
        if (this.simTimeS >= r.phaseUntilS) {
          r.roamPhase = 'transit';
          this.pickNextRoamTarget(r, idx);
          r.phaseUntilS = this.simTimeS + 18.0 + this.rand() * 10.0;
        } else if (this.simTimeS >= r.nextTurnAt) {
          if (r.role === 'weeding' && (this.adaptivePathingEnabled || this.coordinationMode === 'adaptive_swarm')) {
            const hotspotGoal = this.getDensestCellInPlot(curTargetPlot, r.xM, r.zM);
            r.targetX = hotspotGoal.xM;
            r.targetZ = hotspotGoal.zM;
          } else {
            const laneZ = curTargetPlot.centerZ + FURROW_Z_LANES[Math.floor(this.rand() * FURROW_Z_LANES.length)];
            const safeWorkGoal = this.ensureWalkableTarget(
              curTargetPlot.centerX + (this.rand() - 0.5) * 6.4,
              laneZ + (this.rand() - 0.5) * 0.45
            );
            r.targetX = safeWorkGoal.xM;
            r.targetZ = safeWorkGoal.zM;
          }
          this.updateBotPath(r, idx, false);
          r.nextTurnAt = this.simTimeS + (botHasLidar ? 1.55 : 2.1) + this.rand() * 1.4;
        }
      }

      // Advance along computed A* path waypoints around static barriers and Control Center
      if (r.pathWaypoints.length === 0) {
        this.updateBotPath(r, idx, false);
      }
      while (
        r.pathWaypoints.length > 1 &&
        Math.hypot(r.pathWaypoints[0].xM - r.xM, r.pathWaypoints[0].zM - r.zM) < 1.1
      ) {
        r.pathWaypoints.shift();
      }
      const nextWp = r.pathWaypoints[0] ?? { xM: r.targetX, zM: r.targetZ };

      // Steer smoothly toward next A* waypoint while curving around central Control Center building
      let desiredHeading = Math.atan2(-(nextWp.zM - r.zM), nextWp.xM - r.xM);
      const distHub = Math.hypot(r.xM, r.zM);
      if (distHub < 4.8) {
        const awayFromHub = Math.atan2(-r.zM, r.xM);
        const blend = Math.max(0, (4.8 - distHub) / 2.2);
        const hubDiff = Math.atan2(
          Math.sin(awayFromHub - desiredHeading),
          Math.cos(awayFromHub - desiredHeading)
        );
        desiredHeading += hubDiff * Math.min(1, blend);
      }
      const turnDelta = Math.atan2(
        Math.sin(desiredHeading - r.headingRad),
        Math.cos(desiredHeading - r.headingRad)
      );
      r.headingRad += turnDelta * Math.min(1, clampedDt * (botHasLidar ? 4.4 : 3.4));

      const inActiveFormation =
        this.formationConfig.enabled && this.formationSlotMap.has(r.deviceId);
      const targetSpeed =
        inActiveFormation
          ? r.roamPhase === 'work'
            ? this.formationConfig.syncSpeedMps
            : Math.max(1.25, this.formationConfig.syncSpeedMps * 1.25)
          : r.role === 'transport'
          ? r.roamPhase === 'work'
            ? 0
            : 1.38
          : r.role === 'pest_control'
          ? r.firing
            ? 1.72
            : 1.42
          : r.role === 'surveillance'
          ? 1.56 + (idx % 2) * 0.14
          : r.commandMode === 'patrol'
          ? 1.45
          : r.roamPhase === 'transit'
          ? 1.18 + (idx % 3) * 0.14
          : r.firing
          ? 0.22
          : 0.68 + (idx % 2) * 0.1;
      r.speedMps = Number((targetSpeed * weatherImpact.speedMultiplier).toFixed(2));

      if (this.weatherConfig.enabled && weatherImpact.windDriftDegPerSec > 0) {
        const crosswindSin = Math.sin(windScreenAngle - r.headingRad);
        const driftRadPerS = (weatherImpact.windDriftDegPerSec * Math.PI) / 180;
        r.headingRad += crosswindSin * driftRadPerS * clampedDt * 0.35;
      }

      // Soft repulsion steering aided by onboard LiDAR proximity radius
      const sepScale = inActiveFormation ? 0.72 : botHasLidar ? 1.85 : 1.45;
      for (let j = 0; j < this.robots.length; j++) {
        if (j === idx) continue;
        const other = this.robots[j];
        if (other.role === 'water_feeder') continue;
        const dx = r.xM - other.xM;
        const dz = r.zM - other.zM;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < MIN_BOT_SEPARATION_M * sepScale) {
          const awayHeading = Math.atan2(-dz, dx);
          const diff = Math.atan2(
            Math.sin(awayHeading - r.headingRad),
            Math.cos(awayHeading - r.headingRad)
          );
          r.headingRad += diff * Math.min(1, clampedDt * 3.4);
        }
      }

      r.xM += Math.cos(r.headingRad) * r.speedMps * clampedDt;
      r.zM -= Math.sin(r.headingRad) * r.speedMps * clampedDt;

      // Keep bots inside the 68m x 58m agricultural estate (LiDAR enforces wider perimeter safety margin)
      const boundaryMargin = botHasLidar ? 1.75 : 1.05;
      const outerMaxX = ESTATE_HALF_X - boundaryMargin;
      const outerMaxZ = ESTATE_HALF_Z - boundaryMargin;
      if (r.xM < -outerMaxX || r.xM > outerMaxX) {
        r.xM = Math.max(-outerMaxX, Math.min(outerMaxX, r.xM));
        r.headingRad = Math.PI - r.headingRad;
      }
      if (r.zM < -outerMaxZ || r.zM > outerMaxZ) {
        r.zM = Math.max(-outerMaxZ, Math.min(outerMaxZ, r.zM));
        r.headingRad = -r.headingRad;
      }

      for (const plot of ALL_CULTIVATED_FIELDS) {
        if (
          Math.abs(r.xM - plot.centerX) <= plot.plotHalfW + 0.5 &&
          Math.abs(r.zM - plot.centerZ) <= plot.plotHalfD + 0.5
        ) {
          this.coveredFieldIds.add(plot.id);
          break;
        }
      }

      r.fieldId = findNearestEstateField(r.xM, r.zM).id;
      const stepDistM = r.speedMps * clampedDt;
      r.distanceTraveledM += stepDistM;
      this.updateElectricalTelemetry(r, r.speedMps, weatherImpact.speedMultiplier);
      r.energyConsumedWh += r.instantPowerW * (clampedDt / 3600);

      if (r.role === 'weeding') {
        const heatWeight = r.firing
          ? clampedDt * 0.72
          : r.roamPhase === 'work'
          ? clampedDt * 0.42
          : clampedDt * 0.16;
        this.stampCoverageAtWorld(
          r.deviceId,
          r.xM,
          r.zM,
          heatWeight,
          r.roamPhase === 'work' || r.firing
        );
      }
      if (r.speedMps > 0.12) {
        this.stampSoilTrafficAtWorld(r.deviceId, r.role, r.xM, r.zM, clampedDt);
      }
      // Speed- and load-scaled battery discharge with degradation capacity scaling
      this.applyRobotDischargeStep(
        r,
        0.006,
        r.speedMps * 0.011,
        r.firing ? 0.014 : 0,
        clampedDt
      );
      if (r.batteryPct <= 0.1 && !this.autoRechargeConfig.enabled) {
        r.speedMps = 0;
        r.firing = false;
        r.commandMode = 'hold';
        r.state = 'HOLD';
      }
      r.activityText = this.computeActivityText(r);
    }

    // 1b. Evaluate sequential waypoint completion for active Cluster Mission Tasks
    let tasksChanged = false;
    for (const task of this.missionTasks) {
      if (task.status !== 'active' || task.waypoints.length === 0) continue;
      const clusterBots = this.robots.filter(
        (r) =>
          r.activeMissionTaskId === task.id &&
          r.commandMode !== 'hold' &&
          r.commandMode !== 'manual' &&
          r.commandMode !== 'charge' &&
          r.commandMode !== 'return'
      );
      if (clusterBots.length === 0) continue;

      const allArrivedAndDwelled = clusterBots.every((r) => {
        const d = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);
        return d < 1.65 && r.taskDwellUntilS > 0 && this.simTimeS >= r.taskDwellUntilS;
      });

      if (allArrivedAndDwelled) {
        const nextIdx = task.activeWaypointIdx + 1;
        if (nextIdx < task.waypoints.length) {
          task.activeWaypointIdx = nextIdx;
          task.updatedAt = new Date().toISOString();
          this.assignClusterBotsToWaypoint(task, nextIdx);
          tasksChanged = true;
        } else {
          task.completedLoops += 1;
          task.updatedAt = new Date().toISOString();
          if (task.loop) {
            task.activeWaypointIdx = 0;
            this.assignClusterBotsToWaypoint(task, 0);
            this.pushAudit(
              'OK',
              `Mission Task "${task.title}" completed loop #${task.completedLoops}; restarting sequence.`
            );
          } else {
            task.status = 'completed';
            task.activeWaypointIdx = task.waypoints.length - 1;
            this.releaseBotsFromTask(task.id);
            this.pushAudit(
              'OK',
              `Mission Task "${task.title}" completed all ${task.waypoints.length} waypoints.`
            );
          }
          tasksChanged = true;
        }
      }
    }
    if (tasksChanged) {
      this.persistMissionTasksToBackend();
    }

    // Periodically log a completed mission cycle record to simulated backend history
    if (this.simTimeS - this.lastHistoryCheckpointS >= 75) {
      this.lastHistoryCheckpointS = this.simTimeS;
      this.recordMissionCheckpoint();
    }

    // Sample fleet average battery discharge rate & thermal/load snapshot every 2.5s
    if (this.simTimeS - this.lastDischargeSampleS >= 2.5) {
      this.lastDischargeSampleS = this.simTimeS;
      const now = new Date();
      const timeLabel = `${this.formatLocalHHMM(now)}:${String(now.getSeconds()).padStart(2, '0')}`;
      const sample = this.computeLiveDischargeSample(
        `disch-${Math.round(this.simTimeS * 10)}`,
        timeLabel,
        false
      );
      this.batteryDischargeHistory = [...this.batteryDischargeHistory.slice(-35), sample];
      const thermSample = this.computeLiveThermalLoadSample(
        `therm-${Math.round(this.simTimeS * 10)}`,
        timeLabel,
        false
      );
      this.thermalLoadHistory = [...this.thermalLoadHistory.slice(-35), thermSample];
      const perfSample = this.computeLivePerformanceTelemetrySample(
        `perf-${Math.round(this.simTimeS * 10)}`,
        timeLabel,
        false
      );
      this.performanceTelemetryHistory = [...this.performanceTelemetryHistory.slice(-35), perfSample];
    }

    // Record per-robot 15-minute rolling historical discharge samples every 20s
    if (this.simTimeS - this.lastPerRobotHistoryS >= 20) {
      this.lastPerRobotHistoryS = this.simTimeS;
      const now = new Date();
      const timeLabel = `${this.formatLocalHHMM(now)}:${String(now.getSeconds()).padStart(2, '0')}`;
      const botPt = this.computeLivePerRobotDischargePoint(
        `bot-disch-${Math.round(this.simTimeS)}`,
        timeLabel,
        0,
        false
      );
      const cutoffSec = this.simTimeS - 900;
      this.perRobotDischargeHistory15m = [
        ...this.perRobotDischargeHistory15m.filter((pt) => pt.simSeconds >= cutoffSec),
        botPt,
      ].slice(-45);
    }

    // 1b. Enforce hard pairwise bot-to-bot distancing (MIN_BOT_SEPARATION_M) + keep clear of Control Center building
    const ccClearHalfW = CONTROL_CENTER_BOUNDS.halfW + 0.52;
    const ccClearHalfD = CONTROL_CENTER_BOUNDS.halfD + 0.52;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.robots.length; i++) {
        const a = this.robots[i];
        const aPinned =
          (i === 0 && this.heroSyncActive && a.commandMode === 'auto') ||
          a.commandMode === 'hold' ||
          (a.commandMode === 'charge' && a.recharging);
        for (let j = i + 1; j < this.robots.length; j++) {
          const b = this.robots[j];
          const bPinned = b.commandMode === 'hold' || (b.commandMode === 'charge' && b.recharging);
          const dx = b.xM - a.xM;
          const dz = b.zM - a.zM;
          const dist = Math.hypot(dx, dz);
          if (dist < MIN_BOT_SEPARATION_M) {
            const nx = dist > 1e-4 ? dx / dist : Math.cos(j * 1.1);
            const nz = dist > 1e-4 ? dz / dist : Math.sin(j * 1.1);
            const overlap = MIN_BOT_SEPARATION_M - dist;
            if (aPinned && !bPinned) {
              b.xM += nx * overlap;
              b.zM += nz * overlap;
            } else if (!aPinned && bPinned) {
              a.xM -= nx * overlap;
              a.zM -= nz * overlap;
            } else if (!aPinned && !bPinned) {
              a.xM -= nx * overlap * 0.5;
              a.zM -= nz * overlap * 0.5;
              b.xM += nx * overlap * 0.5;
              b.zM += nz * overlap * 0.5;
            }
          }
        }

        // Keep robots out of static barrier cells placed on the Obstacle Map grid
        if (this.staticBarriers.size > 0 && !(i === 0 && this.heroSyncActive && a.commandMode === 'auto')) {
          const padM = 0.55;
          for (const barrier of this.staticBarriers.values()) {
            const b = getCellWorldBounds(barrier.col, barrier.row);
            const minX = b.minX - padM;
            const maxX = b.maxX + padM;
            const minZ = b.minZ - padM;
            const maxZ = b.maxZ + padM;
            if (a.xM > minX && a.xM < maxX && a.zM > minZ && a.zM < maxZ) {
              const dLeft = Math.abs(a.xM - minX);
              const dRight = Math.abs(maxX - a.xM);
              const dTop = Math.abs(a.zM - minZ);
              const dBottom = Math.abs(maxZ - a.zM);
              const minPen = Math.min(dLeft, dRight, dTop, dBottom);
              if (minPen === dLeft) a.xM = minX;
              else if (minPen === dRight) a.xM = maxX;
              else if (minPen === dTop) a.zM = minZ;
              else a.zM = maxZ;
            }
          }
        }

        // Keep robots out of the Control Center walls & interior
        if (Math.abs(a.xM) < ccClearHalfW && Math.abs(a.zM) < ccClearHalfD) {
          const penX = ccClearHalfW - Math.abs(a.xM);
          const penZ = ccClearHalfD - Math.abs(a.zM);
          if (penX < penZ) {
            a.xM = (a.xM >= 0 ? 1 : -1) * ccClearHalfW;
          } else {
            a.zM = (a.zM >= 0 ? 1 : -1) * ccClearHalfD;
          }
        }

        // Keep robots from clipping through Charging Station steel canopy columns
        for (const [pxOff, pzOff] of CHARGING_STATION_BOUNDS.pillarOffsets) {
          const px = CHARGING_STATION_BOUNDS.centerX + pxOff;
          const pz = CHARGING_STATION_BOUNDS.centerZ + pzOff;
          const dx = a.xM - px;
          const dz = a.zM - pz;
          const distP = Math.hypot(dx, dz);
          const minR = 0.24;
          if (distP < minR) {
            const nx = distP > 1e-4 ? dx / distP : 1;
            const nz = distP > 1e-4 ? dz / distP : 0;
            a.xM = px + nx * minR;
            a.zM = pz + nz * minR;
          }
        }
      }
    }

    // 2. Evaluate radio propagation to the central Control Center Gateway at (0, 0)
    if (this.simTimeS - this.lastTelemetryS >= 1.0) {
      this.lastTelemetryS = this.simTimeS;
      const effectiveRangeM = Math.max(180, this.config.rangeM - this.config.interferenceDb * 45);

      if (this.config.gatewayFailed) {
        for (const r of this.robots) {
          r.online = false;
          r.linkMode = 'offline';
          r.nextHopId = null;
          r.hopCount = 0;
          r.state = 'LOCAL_FALLBACK';
          r.activityText = this.computeActivityText(r);
          r.ageS = Number((this.simTimeS - r.lastRxTime).toFixed(1));
          this.droppedFrames += 1;
          this.recordRobotSensorPacket(r, false);
        }
        for (const s of this.sensors) {
          s.online = false;
          s.relayedVia = null;
        }
      } else {
        for (const r of this.robots) {
          const distM = sceneToVirtualDistanceM(r.xM, r.zM, 0, 0);
          const lossDrop = this.rand() < this.config.packetLoss + this.config.interferenceDb * 0.008;
          const rssi = Math.round(-48 - (distM / 2000) * 58 - this.config.interferenceDb * 1.4);
          const snr = Number((16 - (distM / 2000) * 14 - this.config.interferenceDb * 0.6).toFixed(1));
          r.rssiDbm = rssi;
          r.snrDb = snr;

          if (distM <= effectiveRangeM && !lossDrop) {
            r.online = true;
            r.linkMode = 'direct';
            r.nextHopId = null;
            r.hopCount = 1;
            r.sequence += 1;
            r.lastRxTime = this.simTimeS;
            r.ageS = 0;
            r.state =
              r.commandMode === 'hold'
                ? 'HOLD'
                : r.commandMode === 'manual'
                ? 'MANUAL'
                : r.commandMode === 'charge'
                ? 'CHARGING'
                : r.commandMode === 'return'
                ? 'RETURNING'
                : r.role === 'surveillance'
                ? 'SURVEILLANCE'
                : r.commandMode === 'patrol'
                ? 'PATROL'
                : r.isSupervisory
                ? 'SUPERVISORY'
                : r.firing
                ? 'WEEDING'
                : 'AUTO';
            r.activityText = this.computeActivityText(r);
            this.rxFrames += 1;
          } else {
            r.online = false;
            r.linkMode = 'offline';
            r.nextHopId = null;
            r.hopCount = 0;
          }
        }

        if (this.config.meshEnabled) {
          const hopRangeM = effectiveRangeM * 0.85;
          for (let hop = 2; hop <= 3; hop++) {
            for (const r of this.robots) {
              if (r.online) continue;
              let bestRelay: SimRobotNode | null = null;
              let bestDist = Infinity;
              for (const candidate of this.robots) {
                if (!candidate.online || candidate.hopCount >= hop) continue;
                const d = sceneToVirtualDistanceM(r.xM, r.zM, candidate.xM, candidate.zM);
                if (d <= hopRangeM && d < bestDist) {
                  bestDist = d;
                  bestRelay = candidate;
                }
              }
              if (bestRelay && this.rand() >= this.config.packetLoss) {
                r.online = true;
                r.linkMode = 'mesh';
                r.nextHopId = bestRelay.deviceId;
                r.hopCount = bestRelay.hopCount + 1;
                r.sequence += 1;
                r.lastRxTime = this.simTimeS;
                r.ageS = 0;
                r.rssiDbm = Math.round(-54 - (bestDist / 1200) * 40 - this.config.interferenceDb);
                r.snrDb = Number((12 - (bestDist / 1200) * 9 - this.config.interferenceDb * 0.5).toFixed(1));
                r.state =
                  r.commandMode === 'hold'
                    ? 'HOLD'
                    : r.commandMode === 'manual'
                    ? 'MANUAL'
                    : r.commandMode === 'charge'
                    ? 'CHARGING'
                    : r.commandMode === 'return'
                    ? 'RETURNING'
                    : r.role === 'surveillance'
                    ? 'SURVEILLANCE'
                    : r.commandMode === 'patrol'
                    ? 'PATROL'
                    : r.isSupervisory
                    ? 'SUPERVISORY'
                    : r.firing
                    ? 'WEEDING'
                    : 'AUTO';
                r.activityText = this.computeActivityText(r);
                this.rxFrames += 1;
                this.meshForwardedFrames += 1;
              }
            }
          }
        }

        for (const r of this.robots) {
          if (!r.online) {
            r.state = 'LOCAL_FALLBACK';
            r.activityText = this.computeActivityText(r);
            r.ageS = Number((this.simTimeS - r.lastRxTime).toFixed(1));
            this.droppedFrames += 1;
          }
          this.recordRobotSensorPacket(r, r.online);
        }

        // Dynamic soil moisture infiltration under rain vs. natural drainage toward field capacity
        const activeRain =
          this.weatherConfig.enabled && this.weatherConfig.rainIntensityPct > 0
            ? this.weatherConfig.rainIntensityPct
            : 0;
        for (let i = 0; i < this.weedPlotLookup.length; i++) {
          if (this.weedPlotLookup[i] === null) continue;
          const base = this.soilBaseMoistureGrid[i];
          const cur = this.soilMoistureGrid[i];
          const target =
            activeRain > 0
              ? Math.min(82, base + activeRain * 0.18)
              : base;
          const delta = (target - cur) * (activeRain > 0 ? 0.045 : 0.025);
          this.soilMoistureGrid[i] = Number(Math.max(14, Math.min(84, cur + delta)).toFixed(2));
        }

        const rainBoostNow = activeRain > 0 ? activeRain * 0.24 : 0;
        for (const s of this.sensors) {
          const cell = this.worldToHeatmapCell(s.xM, s.zM);
          const cIdx = cell.row * COVERAGE_HEATMAP_COLS + cell.col;
          if (this.weedPlotLookup[cIdx] !== null) {
            const effMoisture = Math.max(
              14,
              Math.min(92, this.soilMoistureGrid[cIdx] + rainBoostNow + (this.rand() - 0.5) * 0.35)
            );
            s.moisturePct = Number(effMoisture.toFixed(1));
            s.compactionPct = Number(
              Math.max(14, Math.min(94, this.soilCompactionGrid[cIdx])).toFixed(1)
            );
            s.soilTractionPct = this.computeCellSoilTractionPct(s.moisturePct, s.compactionPct);
          } else {
            s.moisturePct = Number(
              Math.max(15, Math.min(75, s.moisturePct + (this.rand() - 0.5) * 0.25)).toFixed(1)
            );
          }
          const distGw = sceneToVirtualDistanceM(s.xM, s.zM, 0, 0);
          if (distGw <= effectiveRangeM && this.rand() >= this.config.packetLoss) {
            s.online = true;
            s.relayedVia = null;
            s.rssiDbm = Math.round(-52 - (distGw / 2000) * 55 - this.config.interferenceDb);
          } else if (this.config.meshEnabled) {
            let relayRobot: SimRobotNode | null = null;
            let minD = Infinity;
            for (const r of this.robots) {
              if (!r.online) continue;
              const d = sceneToVirtualDistanceM(s.xM, s.zM, r.xM, r.zM);
              if (d <= effectiveRangeM * 0.65 && d < minD) {
                minD = d;
                relayRobot = r;
              }
            }
            if (relayRobot && this.rand() >= this.config.packetLoss) {
              s.online = true;
              s.relayedVia = relayRobot.deviceId;
              s.rssiDbm = Math.round(-60 - (minD / 1200) * 35);
            } else {
              s.online = false;
              s.relayedVia = null;
            }
          } else {
            s.online = false;
            s.relayedVia = null;
          }
        }
      }
    }
  }

  public deployCustomRobotFromCad(params: {
    name: string;
    role: BotRole;
    locomotionLabel: string;
    totalMassKg: number;
    peakPowerW: number;
    maxSlopeDeg: number;
    dofCount: number;
    tool?: TreatmentToolType;
  }): string {
    const customCount = this.robots.filter((r) => r.userSpawned).length + 1;
    const prefix =
      params.role === 'surveillance'
        ? 'custom-scout'
        : params.role === 'pest_control'
        ? 'custom-pest'
        : params.role === 'water_feeder'
        ? 'custom-aqua'
        : params.role === 'transport'
        ? 'custom-cargo'
        : 'custom-rover';
    const deviceId = `${prefix}-${String(customCount).padStart(2, '0')}`;

    const pond = AQUACULTURE_PONDS[customCount % AQUACULTURE_PONDS.length];
    const field = ALL_CULTIVATED_FIELDS[(customCount - 1) % Math.max(1, ALL_CULTIVATED_FIELDS.length)];
    const startX =
      params.role === 'water_feeder'
        ? pond.centerX + 0.6
        : CONTROL_CENTER_BOUNDS.courtyardHalfW + 0.8 + (customCount % 3) * 1.4;
    const startZ =
      params.role === 'water_feeder'
        ? pond.centerZ - 0.6
        : CONTROL_CENTER_BOUNDS.courtyardHalfD + 1.5 + ((customCount % 4) - 1.5) * 1.1;

    const targetX = params.role === 'water_feeder' ? pond.centerX - 1.2 : field.centerX;
    const targetZ = params.role === 'water_feeder' ? pond.centerZ + 1.4 : field.centerZ;
    const baseSpeed =
      params.role === 'surveillance'
        ? 1.18
        : params.role === 'transport'
        ? 0.85
        : params.role === 'water_feeder'
        ? 0.72
        : 0.64;

    this.robots.push({
      deviceId,
      role: params.role,
      fieldId: findNearestEstateField(startX, startZ).id,
      isSupervisory: false,
      xM: startX,
      zM: startZ,
      headingRad: 0.4,
      speedMps: baseSpeed,
      nextTurnAt: 1.2,
      commandMode: 'auto',
      roamPhase: 'work',
      targetFieldIdx: (customCount - 1) % ALL_CULTIVATED_FIELDS.length,
      targetX,
      targetZ,
      phaseUntilS: 6.0,
      tool: params.tool ?? 'laser',
      firing: false,
      lidarEnabled: true,
      weedsCleared: 0,
      anomaliesDetected: 0,
      recharging: false,
      batteryPct: 98,
      sequence: 900 + customCount,
      state: params.role === 'surveillance' ? 'SURVEILLANCE' : params.role === 'weeding' ? 'WEEDING' : 'AUTO',
      activityText: `${params.name} (${params.locomotionLabel} · ${params.totalMassKg.toFixed(1)}kg · ${params.dofCount}-DOF)`,
      estopOk: true,
      watchdogOk: true,
      online: true,
      linkMode: 'direct',
      nextHopId: null,
      hopCount: 1,
      rssiDbm: -58,
      snrDb: 14.2,
      lastRxTime: 0,
      ageS: 0,
      pathWaypoints: [{ xM: targetX, zM: targetZ }],
      rerouteCount: 0,
      userSpawned: true,
      coordinationPartnerId: null,
      distanceTraveledM: 0,
      energyConsumedWh: 0,
      instantPowerW: Math.max(12, Math.round(params.peakPowerW)),
      batteryVoltageV: 24.8,
      motorCurrentA: Number((Math.max(12, params.peakPowerW) / 24.8).toFixed(2)),
      activeMissionTaskId: null,
      taskDwellUntilS: 0,
      assignedZoneId: params.role === 'weeding' ? 'zone_a' : 'estate',
      adaptiveQueue: [],
      assignedPondId: params.role === 'water_feeder' ? pond.id : null,
      assignedDockBayId: null,
      distanceAtLastServiceM: 0,
      weedsAtLastService: 0,
      maintenanceRemainingS: 0,
      activeMaintenanceKind: null,
      maintenanceCyclesCompleted: 0,
      motorTempC: 32.5,
      driverTempC: 33.0,
      motorLoadPct: Math.min(72, Math.round(28 + params.totalMassKg * 4)),
      laserFiringVoltageV: params.role === 'weeding' ? 12.4 : 0,
      wheelSlipPct: 2.1,
      ...this.createInitialSensorPacketWindow(0),
    });

    this.pushAudit(
      'TELEOP',
      `ROS Lab deployed custom ${params.locomotionLabel} robot "${params.name}" as ${deviceId} (${params.role}, ${params.totalMassKg.toFixed(2)}kg, ${params.dofCount} joints, max slope ${params.maxSlopeDeg}°).`
    );
    return deviceId;
  }

  public getSnapshot(): FleetDigitalTwinSnapshot {
    const onlineRobots = this.robots.filter((r) => r.online);
    const directCount = this.robots.filter((r) => r.linkMode === 'direct').length;
    const meshCount = this.robots.filter((r) => r.linkMode === 'mesh').length;
    const offlineCount = this.robots.length - onlineRobots.length;
    const weedingCount = this.robots.filter((r) => r.role === 'weeding').length;
    const surveillanceCount = this.robots.filter((r) => r.role === 'surveillance').length;
    const pestControlCount = this.robots.filter((r) => r.role === 'pest_control').length;
    const waterFeederCount = this.robots.filter((r) => r.role === 'water_feeder').length;
    const transportCount = this.robots.filter((r) => r.role === 'transport').length;
    const chargingCount = this.robots.filter((r) => r.commandMode === 'charge' || r.recharging).length;
    const activeScanners = this.lidarConfig.enabled
      ? this.robots.filter((r) => r.lidarEnabled && r.online).length
      : 0;
    const onlineSensors = this.sensors.filter((s) => s.online);

    const avgMoisture =
      this.sensors.reduce((acc, s) => acc + s.moisturePct, 0) / Math.max(1, this.sensors.length);
    const avgCompaction =
      this.sensors.reduce((acc, s) => acc + s.compactionPct, 0) / Math.max(1, this.sensors.length);
    const avgSoilTraction =
      this.sensors.reduce((acc, s) => acc + s.soilTractionPct, 0) / Math.max(1, this.sensors.length);
    const avgTemp =
      this.sensors.reduce((acc, s) => acc + s.soilTempC, 0) / Math.max(1, this.sensors.length);
    const avgHumidity =
      this.sensors.reduce((acc, s) => acc + s.humidityPct, 0) / Math.max(1, this.sensors.length);

    const liveStats = this.computeLiveCycleStats();
    const livePoint: MissionHistoryRecord = {
      id: 'hist-live',
      cycleLabel: 'Live',
      timestampLabel: 'Now',
      successRatePct: liveStats.successRatePct,
      areaCoveragePct: liveStats.areaCoveragePct,
      weedsCleared: liveStats.weedsCleared,
      anomaliesFlagged: liveStats.anomaliesFlagged,
      lidarActivePct: liveStats.lidarActivePct,
      isLive: true,
    };
    const combinedHistory = [...this.missionHistory, livePoint];
    const avgHistSuccess = Math.round(
      this.missionHistory.reduce((acc, h) => acc + h.successRatePct, 0) /
        Math.max(1, this.missionHistory.length)
    );
    const avgHistCoverage = Math.round(
      this.missionHistory.reduce((acc, h) => acc + h.areaCoveragePct, 0) /
        Math.max(1, this.missionHistory.length)
    );
    const weatherImpact = computeWeatherPathfindingImpact(this.weatherConfig);
    if (this.simTimeS - this.lastLogisticsOptimizeS >= 3.0) {
      this.reoptimizeLogisticsRoutes(false);
    }
    const logisticsSnapshot = this.logisticsManager.getSnapshot(this.siloFeedKg, this.feedDeliveredKg);
    const planByTransportId = new Map(logisticsSnapshot.botPlans.map((p) => [p.transportBotId, p]));

    const adaptivePathingSummary = this.buildAdaptivePathingSummary();
    const collaborativeLinks = this.updateCollaborativePartners();
    const coverageHeatmap = this.buildCoverageHeatmapSnapshot();
    const weedDensityHeatmap = this.buildWeedDensityHeatmapSnapshot();
    const soilHeatmap = this.buildSoilHeatmapSnapshot();
    const efficiencyTelemetry = this.buildFleetEfficiencyMetricSnapshot(coverageHeatmap);
    const liveDischargeSample = this.computeLiveDischargeSample('disch-live', 'Live', true);
    const combinedDischargeHistory = [...this.batteryDischargeHistory, liveDischargeSample];
    const livePerRobotPoint = this.computeLivePerRobotDischargePoint(
      'bot-disch-live',
      'Now',
      0,
      true
    );
    const cutoff15mSec = this.simTimeS - 900;
    const perRobotDischarge15m = [
      ...this.perRobotDischargeHistory15m
        .filter((pt) => pt.simSeconds >= cutoff15mSec)
        .map((pt) => ({
          ...pt,
          minutesAgo: Number(Math.max(0, (this.simTimeS - pt.simSeconds) / 60).toFixed(1)),
        })),
      livePerRobotPoint,
    ];
    const estimatedEnduranceMin = Math.max(
      0,
      Math.round(
        ((liveDischargeSample.avgBatteryPct - 22) /
          Math.max(1, liveDischargeSample.avgDischargeRatePctPerHr)) *
          60
      )
    );

    return {
      ok: !this.config.gatewayFailed,
      security:
        'AES-256-GCM + HMAC-SHA256 directional keys · Central Control Room Gateway · 16 Crop Fields',
      configured_devices: this.robots.map((r) => r.deviceId),
      total_devices: this.robots.length,
      weeding_devices: weedingCount,
      surveillance_devices: surveillanceCount,
      pest_control_devices: pestControlCount,
      water_feeder_devices: waterFeederCount,
      transport_devices: transportCount,
      charging_devices: chargingCount,
      pests_cleared: this.pestsCleared,
      neighbor_security: this.neighborThreatState,
      aquaculture_silo_kg: Math.round(this.siloFeedKg),
      feed_delivered_kg: Math.round(this.feedDeliveredKg),
      fish_fed_total: this.fishFedTotal,
      ponds: AQUACULTURE_PONDS.map((pond) => {
        const st = this.pondStates.get(pond.id);
        const cap = st?.hopperCapacityKg ?? 120;
        const kg = st?.hopperFeedKg ?? 60;
        return {
          id: pond.id,
          label: pond.label,
          shortLabel: pond.shortLabel,
          fishSpecies: pond.fishSpecies,
          fishCount: pond.fishCount,
          hopperFeedKg: Number(kg.toFixed(1)),
          hopperCapacityKg: cap,
          hopperPct: Math.round((kg / Math.max(1, cap)) * 100),
          pelletsDispensedKg: Number((st?.pelletsDispensedKg ?? 0).toFixed(1)),
          fishFedCount: st?.fishFedCount ?? 0,
          waterTempC: st?.waterTempC ?? 24.5,
          dissolvedOxygenMgL: st?.dissolvedOxygenMgL ?? 7.8,
          assignedWaterBotId: pond.assignedWaterBotId,
          landDockX: pond.landDockX,
          landDockZ: pond.landDockZ,
          waterDockX: pond.waterDockX,
          waterDockZ: pond.waterDockZ,
          hopperX: pond.hopperX,
          hopperZ: pond.hopperZ,
          centerX: pond.centerX,
          centerZ: pond.centerZ,
          halfW: pond.halfW,
          halfD: pond.halfD,
        };
      }),
      online_devices: onlineRobots.length,
      direct_devices: directCount,
      mesh_devices: meshCount,
      offline_devices: offlineCount,
      autonomous_mode: this.autonomousMode,
      lidar: {
        ...this.lidarConfig,
        active_scanners: activeScanners,
      },
      rejected_packets: this.replayRejections + this.authFailures + this.blockedCommands,
      replay_rejections: this.replayRejections,
      auth_failures: this.authFailures,
      blocked_commands: this.blockedCommands,
      gateway_failed: this.config.gatewayFailed,
      mesh_enabled: this.config.meshEnabled,
      farm_dimensions: `2.0 × 1.5 km (16 Crop Fields + 3 Fish Ponds · ${weedingCount} Weeding + ${surveillanceCount} Scout + ${pestControlCount} Pest + ${waterFeederCount} Water + ${transportCount} Transport)`,
      radio: {
        configured: true,
        connected: !this.config.gatewayFailed,
        transport: this.config.meshEnabled ? 'simulated_lora_mesh' : 'simulated_lora_star',
        latency_ms: this.config.latencyMs,
        jitter_ms: this.config.jitterMs,
        packet_loss: this.config.packetLoss,
        range_m: this.config.rangeM,
        interference_db: this.config.interferenceDb,
        rx_frames: this.rxFrames,
        tx_frames: this.txFrames,
        dropped_frames: this.droppedFrames,
        mesh_forwarded_frames: this.meshForwardedFrames,
      },
      teleop: {
        target_device: this.manualBotId ?? 'rover-01',
        last_rtt_ms: this.lastTeleopRttMs,
        target_limit_ms: 150,
        within_target: this.lastTeleopRttMs <= 150 && !this.config.gatewayFailed && this.robots[0].online,
        last_command: this.lastTeleopCommand,
        command_count: this.teleopCount,
      },
      sensors: {
        total: this.sensors.length,
        online: onlineSensors.length,
        avg_moisture_pct: Number(avgMoisture.toFixed(1)),
        avg_compaction_pct: Number(avgCompaction.toFixed(1)),
        avg_soil_traction_pct: Math.round(avgSoilTraction),
        avg_soil_temp_c: Number(avgTemp.toFixed(1)),
        avg_humidity_pct: Number(avgHumidity.toFixed(1)),
        items: this.sensors,
      },
      nodes: this.robots.map((r) => {
        // Map estate world coordinates -> D3 canvas cm (0..240, 0..160)
        const xCm = Math.round(((r.xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * 240);
        const yCm = Math.round(((r.zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * 160);
        const headingDeg = Math.round(((r.headingRad * 180) / Math.PI + 360) % 360);

        const boundaryExceeded =
          r.role === 'water_feeder'
            ? false
            : Math.abs(r.xM) >= ESTATE_HALF_X - 1.15 || Math.abs(r.zM) >= ESTATE_HALF_Z - 1.15;
        const zoneSensors = this.sensors.filter((s) => s.fieldId === r.fieldId);
        const sensorCritical = zoneSensors.some((s) => s.moisturePct < 16 || s.soilTempC > 40 || !s.online);
        const alertRed = boundaryExceeded || sensorCritical || r.batteryPct < 22 || !r.watchdogOk;
        const targetPlot = ALL_CULTIVATED_FIELDS[r.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
        const targetPondSpec = r.targetPondId ? AQUACULTURE_POND_BY_ID[r.targetPondId] : null;
        const assignedPondSpec = r.assignedPondId ? AQUACULTURE_POND_BY_ID[r.assignedPondId] : null;
        const transportPlan = r.role === 'transport' ? planByTransportId.get(r.deviceId) : undefined;
        const resolvedTargetLabel =
          r.role === 'water_feeder'
            ? assignedPondSpec?.shortLabel ?? 'Fish Pond'
            : r.role === 'transport'
            ? r.transportPhase === 'load_silo'
              ? 'Feed Silo'
              : r.transportPhase === 'rover_rendezvous'
              ? (r.roverTargetId ?? 'Rover').replace('rover-', 'R')
              : targetPondSpec?.shortLabel ?? 'Pond Pier'
            : targetPlot.shortLabel;

        return {
          device_id: r.deviceId,
          role: r.role,
          field_id: r.fieldId,
          sequence: r.sequence,
          online: r.online,
          age_s: r.ageS,
          link_mode: r.linkMode,
          next_hop: r.nextHopId,
          hop_count: r.hopCount,
          is_supervisory: r.isSupervisory,
          command_mode: r.commandMode,
          active_task_id: r.activeMissionTaskId,
          tool: r.tool,
          firing: r.firing,
          lidar_enabled: this.lidarConfig.enabled && r.lidarEnabled,
          weeds_cleared: r.weedsCleared,
          anomalies_detected: r.anomaliesDetected,
          activity: r.activityText,
          boundary_exceeded: boundaryExceeded,
          sensor_critical: sensorCritical,
          alert_red: alertRed,
          payload: {
            state: r.state,
            recharging: r.recharging,
            auto_recharge_triggered: Boolean(r.autoRechargeTriggered),
            mission_active: r.commandMode !== 'hold',
            estop_ok: r.estopOk,
            watchdog_ok: r.watchdogOk,
            battery_pct: Math.round(r.batteryPct),
            battery_soh_pct: Number((r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct).toFixed(1)),
            effective_capacity_wh: Number(
              (
                ROVER_PACK_CAPACITY_WH *
                Math.max(0.5, (r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct) / 100)
              ).toFixed(1)
            ),
            battery_cycles: Math.round(r.batteryCycles ?? 0),
            internal_resistance_mohm: Math.round(
              r.internalResistanceMohm ?? this.batteryPhysicsConfig.internalResistanceMohm
            ),
            battery_voltage_v: r.batteryVoltageV,
            motor_current_a: r.motorCurrentA,
            power_w: r.instantPowerW,
            motor_temp_c: r.motorTempC ?? 36.5,
            driver_temp_c: r.driverTempC ?? 33.2,
            motor_load_pct: r.motorLoadPct ?? 38.0,
            laser_firing_voltage_v: r.laserFiringVoltageV ?? 0,
            wheel_slip_pct: r.wheelSlipPct ?? 0,
            thermal_status: this.getThermalStatus(r.motorTempC ?? 36.5),
            load_status: this.getLoadStatus(r.motorLoadPct ?? 38.0),
            thermal_derated: Boolean(r.thermalDerated),
            rssi_dbm: r.rssiDbm,
            snr_db: r.snrDb,
            sensor_tx_packets: r.sensorTxPackets,
            sensor_rx_packets: r.sensorRxPackets,
            sensor_dropped_packets: r.sensorDroppedPackets,
            sensor_packet_loss_pct: (() => {
              const total = Math.max(1, r.sensorPacketHistory.length);
              const rx = r.sensorPacketHistory.filter(Boolean).length;
              const conn = Number(((rx / total) * 100).toFixed(1));
              return Number((100 - conn).toFixed(1));
            })(),
            sensor_connectivity_pct: (() => {
              const total = Math.max(1, r.sensorPacketHistory.length);
              const rx = r.sensorPacketHistory.filter(Boolean).length;
              return Number(((rx / total) * 100).toFixed(1));
            })(),
            sensor_health_status:
              (r.sensorPacketHistory.filter(Boolean).length /
                Math.max(1, r.sensorPacketHistory.length)) *
                100 <
              80
                ? 'Warning'
                : 'Healthy',
            pose_measured: {
              x_cm: xCm,
              y_cm: yCm,
              heading_deg: headingDeg,
            },
            world_pose: {
              x_m: r.xM,
              z_m: r.zM,
              heading_rad: r.headingRad,
            },
            farm_coords_m: sceneToFarmCoords(r.xM, r.zM),
            path_waypoints: r.pathWaypoints.map((wp) => ({
              x_m: Number(wp.xM.toFixed(2)),
              z_m: Number(wp.zM.toFixed(2)),
            })),
            reroute_count: r.rerouteCount,
            efficiency_pct: computeBotWeatherEfficiency(
              this.weatherConfig,
              r.headingRad,
              this.lidarConfig.enabled && r.lidarEnabled,
              r.rerouteCount
            ),
            target_coords: {
              x_m: Number(r.targetX.toFixed(2)),
              z_m: Number(r.targetZ.toFixed(2)),
            },
            target_field_label: resolvedTargetLabel,
            coordination_partner_id: r.coordinationPartnerId,
            user_spawned: Boolean(r.userSpawned),
            speed_mps: r.speedMps,
            roam_phase: r.roamPhase,
            assigned_zone_id: r.assignedZoneId,
            adaptive_priority_score: r.adaptiveQueue[0]?.priorityScore ?? 0,
            adaptive_queue: r.adaptiveQueue,
            cargo_feed_kg: Number((r.cargoFeedKg ?? 0).toFixed(1)),
            max_cargo_feed_kg: r.maxCargoFeedKg ?? 0,
            assigned_pond_id: r.assignedPondId ?? null,
            target_pond_id: r.targetPondId ?? null,
            rover_target_id: r.roverTargetId ?? null,
            transport_phase: r.role === 'transport' ? r.transportPhase ?? 'load_silo' : null,
            logistics_route_stops: transportPlan
              ? transportPlan.stops.map((s) => ({
                  label: s.label,
                  kind: s.kind,
                  x_m: s.xM,
                  z_m: s.zM,
                }))
              : [],
            feed_cycles_completed: r.feedCyclesCompleted ?? 0,
          },
        };
      }),
      audit_log: this.auditLog,
      schedules: this.schedules.map((s) => ({ ...s })),
      mission_tasks: this.getMissionTasks(),
      scheduler_meta: {
        backend_name: 'fleet-scheduler-sim',
        revision: this.scheduleRevision,
        last_persisted_at: this.lastSchedulePersistedAt,
        armed_count: this.schedules.filter((s) => s.enabled).length,
      },
      mission_history: combinedHistory,
      live_metrics: {
        mission_success_pct: liveStats.successRatePct,
        area_coverage_pct: liveStats.areaCoveragePct,
        avg_success_pct: avgHistSuccess,
        avg_coverage_pct: avgHistCoverage,
        total_anomalies: liveStats.anomaliesFlagged,
        total_weeds_cleared: liveStats.weedsCleared,
        pathfinding_efficiency_pct: weatherImpact.pathfindingEfficiencyPct,
      },
      static_barriers: this.getStaticBarriers(),
      dynamic_obstacles_enabled: this.dynamicObstaclesEnabled,
      dynamic_obstacles: this.getDynamicObstacles(),
      obstacle_grid: {
        cols: OBSTACLE_GRID_COLS,
        rows: OBSTACLE_GRID_ROWS,
        total_reroutes: this.totalPathReroutes,
      },
      weather: {
        ...this.weatherConfig,
        pathfinding_efficiency_pct: weatherImpact.pathfindingEfficiencyPct,
        speed_multiplier: weatherImpact.speedMultiplier,
        lidar_range_factor: weatherImpact.lidarRangeFactor,
        condition_label: weatherImpact.conditionLabel,
      },
      coordination_mode: this.coordinationMode,
      pathing_mode: this.pathingMode,
      adaptive_pathing: adaptivePathingSummary,
      collaborative_links: collaborativeLinks,
      coverage_heatmap: coverageHeatmap,
      weed_density_heatmap: weedDensityHeatmap,
      soil_heatmap: soilHeatmap,
      fleet_efficiency_telemetry: efficiencyTelemetry,
      battery_discharge_history: combinedDischargeHistory,
      per_robot_discharge_history_15m: perRobotDischarge15m,
      battery_discharge_summary: {
        avg_discharge_rate_pct_hr: liveDischargeSample.avgDischargeRatePctPerHr,
        weeding_discharge_rate_pct_hr: liveDischargeSample.weedingDischargeRatePctPerHr,
        surveillance_discharge_rate_pct_hr: liveDischargeSample.surveillanceDischargeRatePctPerHr,
        avg_battery_pct: liveDischargeSample.avgBatteryPct,
        avg_power_w: liveDischargeSample.avgPowerW,
        estimated_endurance_min: estimatedEnduranceMin,
        recharging_units: liveDischargeSample.rechargingUnits,
        discharging_units: liveDischargeSample.dischargingUnits,
        pack_capacity_wh: Number(
          (
            ROVER_PACK_CAPACITY_WH *
            Math.max(
              0.5,
              (this.robots.length > 0
                ? this.robots.reduce(
                    (acc, r) => acc + (r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct),
                    0
                  ) / this.robots.length
                : this.batteryPhysicsConfig.baselineSohPct) / 100
            )
          ).toFixed(1)
        ),
      },
      logistics_manager: logisticsSnapshot,
      shift_scheduler: this.buildShiftRotationSummary(),
      formation: this.buildFormationSnapshot(),
      auto_recharge: {
        enabled: this.autoRechargeConfig.enabled,
        threshold_pct: this.autoRechargeConfig.thresholdPct,
        low_battery_warning_pct: this.autoRechargeConfig.lowBatteryWarningPct,
        resume_target_pct: this.autoRechargeConfig.resumeTargetPct,
        override_shift_cap: this.autoRechargeConfig.overrideShiftCap,
        active_count: this.robots.filter((r) => Boolean(r.autoRechargeTriggered)).length,
        total_triggers: this.autoRechargeTriggerCount,
        active_bot_ids: this.robots
          .filter((r) => Boolean(r.autoRechargeTriggered))
          .map((r) => r.deviceId),
        low_battery_warning_ids: this.robots
          .filter(
            (r) =>
              r.batteryPct < this.autoRechargeConfig.thresholdPct &&
              r.commandMode !== 'charge' &&
              !r.recharging
          )
          .map((r) => r.deviceId),
        low_battery_alert_ids: this.robots
          .filter(
            (r) =>
              r.batteryPct < this.autoRechargeConfig.lowBatteryWarningPct &&
              r.commandMode !== 'charge' &&
              !r.recharging
          )
          .map((r) => r.deviceId),
        recent_events: this.autoRechargeHistory.slice(0, 8),
      },
      thermal_load_diagnostics: (() => {
        const liveSample = this.computeLiveThermalLoadSample('therm-live', 'Live', true);
        const ambientC =
          this.weatherConfig.enabled && this.weatherConfig.rainIntensityPct > 0 ? 23.2 : 26.8;
        let peakTempBotId = this.robots[0]?.deviceId ?? 'n/a';
        let peakTempVal = -Infinity;
        let peakLoadBotId = this.robots[0]?.deviceId ?? 'n/a';
        let peakLoadVal = -Infinity;
        let tempWarn = 0;
        let tempCrit = 0;
        let loadWarn = 0;
        let loadCrit = 0;
        let deratedCount = 0;

        for (const r of this.robots) {
          const mt = r.motorTempC ?? 36.5;
          const ml = r.motorLoadPct ?? 38.0;
          if (mt > peakTempVal) {
            peakTempVal = mt;
            peakTempBotId = r.deviceId;
          }
          if (ml > peakLoadVal) {
            peakLoadVal = ml;
            peakLoadBotId = r.deviceId;
          }
          const ts = this.getThermalStatus(mt);
          if (ts === 'critical') tempCrit += 1;
          else if (ts === 'warning') tempWarn += 1;
          const ls = this.getLoadStatus(ml);
          if (ls === 'critical') loadCrit += 1;
          else if (ls === 'warning') loadWarn += 1;
          if (r.thermalDerated) deratedCount += 1;
        }

        return {
          config: { ...this.thermalLoadConfig },
          ambient_temp_c: ambientC,
          avg_motor_temp_c: liveSample.avgMotorTempC,
          peak_motor_temp_c: liveSample.peakMotorTempC,
          peak_temp_bot_id: peakTempBotId,
          avg_driver_temp_c: liveSample.avgDriverTempC,
          avg_motor_load_pct: liveSample.avgMotorLoadPct,
          peak_motor_load_pct: liveSample.peakMotorLoadPct,
          peak_load_bot_id: peakLoadBotId,
          temp_warning_count: tempWarn,
          temp_critical_count: tempCrit,
          load_warning_count: loadWarn,
          load_critical_count: loadCrit,
          derated_count: deratedCount,
          stress_test_active: this.thermalStressActive,
          history: [...this.thermalLoadHistory, liveSample],
        };
      })(),
      battery_physics: (() => {
        const n = Math.max(1, this.robots.length);
        let sumSoh = 0;
        let minSoh = 100;
        let minSohBotId = this.robots[0]?.deviceId ?? 'n/a';
        let sumCycles = 0;
        let sumEsr = 0;
        for (const r of this.robots) {
          const soh = r.batterySohPct ?? this.batteryPhysicsConfig.baselineSohPct;
          sumSoh += soh;
          if (soh < minSoh) {
            minSoh = soh;
            minSohBotId = r.deviceId;
          }
          sumCycles += r.batteryCycles ?? 0;
          sumEsr += r.internalResistanceMohm ?? this.batteryPhysicsConfig.internalResistanceMohm;
        }
        const avgSoh = Number((sumSoh / n).toFixed(1));
        const effPackWh = Number((ROVER_PACK_CAPACITY_WH * Math.max(0.5, avgSoh / 100)).toFixed(1));
        const drainMult = Number(
          (
            this.batteryPhysicsConfig.dischargeMultiplier /
            Math.max(0.5, avgSoh / 100)
          ).toFixed(2)
        );
        return {
          config: { ...this.batteryPhysicsConfig },
          avg_soh_pct: avgSoh,
          min_soh_pct: Number(minSoh.toFixed(1)),
          min_soh_bot_id: minSohBotId,
          nominal_pack_wh: ROVER_PACK_CAPACITY_WH,
          effective_pack_wh: effPackWh,
          total_cycles: Math.round(sumCycles),
          avg_esr_mohm: Math.round(sumEsr / n),
          effective_drain_multiplier: drainMult,
        };
      })(),
      performance_monitoring: (() => {
        const livePerf = this.computeLivePerformanceTelemetrySample('perf-live', 'Live', true);
        const laserEquippedCount = this.robots.filter(
          (r) => r.role === 'weeding' && r.tool === 'laser'
        ).length;
        return {
          avg_motor_temp_c: livePerf.avgMotorTempC,
          peak_motor_temp_c: livePerf.peakMotorTempC,
          avg_laser_firing_voltage_v: livePerf.avgLaserFiringVoltageV,
          peak_laser_firing_voltage_v: livePerf.peakLaserFiringVoltageV,
          active_laser_firing_count: livePerf.activeLaserFiringCount,
          laser_equipped_count: laserEquippedCount,
          avg_wheel_slip_pct: livePerf.avgWheelSlipPct,
          peak_wheel_slip_pct: livePerf.peakWheelSlipPct,
          high_slip_count: livePerf.highSlipCount,
          soil_traction_pct: livePerf.soilTractionPct,
          history: [...this.performanceTelemetryHistory, livePerf],
        };
      })(),
    };
  }
}
