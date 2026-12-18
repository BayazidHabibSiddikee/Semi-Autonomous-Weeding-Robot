export type PartId =
  | 'chassis_deck'
  | 'arch_legs'
  | 'tt_motors'
  | 'rover_wheels'
  | 'power_driver'
  | 'esp32_mcu'
  | 'raspberry_pi'
  | 'imu_tof'
  | 'estop_tool'
  | 'maixsense_a075v'
  | 'thermal_sensor'
  | 'corner_guard'
  | 'maixsense_cam';

export type TreatmentToolType = 'flame' | 'grinder' | 'laser';

export type ChassisFinishId = 'walnut' | 'aluminum' | 'carbon' | 'forest_alloy';
export type WheelKitId = 'ag_lug_70' | 'mud_wide_85' | 'speed_tread_65';
export type BatteryPackId = '5ah_2s' | '10ah_3s' | '15ah_4s';
export type ShopToolModuleId = TreatmentToolType | 'pest_scoop';

export interface CustomRoverHardwareConfig {
  chassisFinish: ChassisFinishId;
  wheelKit: WheelKitId;
  batteryPack: BatteryPackId;
  toolModule: ShopToolModuleId;
  archClearanceMm: number; // 95..135
  gantryReachMm: number; // 150..215
  trackWidthMm: number; // 156..204
  enabledParts: PartId[];
  updatedAt: string;
}

export const CUSTOM_ROVER_HW_STORAGE_KEY = 'agrirover_custom_hardware_build_v1';

export type CropFieldId =
  | 'tomato'
  | 'chili'
  | 'flower'
  | 'eggplant'
  | 'cabbage'
  | 'corn'
  | 'strawberry'
  | 'lettuce';

export type GamePhase = 'workshop' | 'field';

export type ControlMode = 'auto' | 'assisted' | 'manual';

export type CameraPreset = 'orbit' | 'chase' | 'mast' | 'bev';

export type FieldRoverState =
  | 'IDLE'
  | 'NAVIGATING_ROW'
  | 'STOP_SCAN'
  | 'TREATMENT_HOOK'
  | 'HEADLAND_TURN'
  | 'REROUTING'
  | 'OBSTACLE_HOLD'
  | 'PAUSED'
  | 'ESTOP'
  | 'DONE';

export type FieldObstacleKind = 'crate' | 'rock' | 'mud';

export type ObstaclePolicy = 'reroute' | 'hold';

export type PathPatternMode = 'serpentine' | 'skip_row' | 'perimeter';

export interface PartSpecItem {
  label: string;
  value: string;
}

export interface RoverPartSpec {
  id: PartId;
  step: number;
  partNumber: string;
  name: string;
  shortName: string;
  category: 'Structure' | 'Drivetrain' | 'Electronics' | 'Perception' | 'Safety & Tool';
  specLine: string;
  description: string;
  specs: PartSpecItem[];
  assemblySteps: string[];
  toolsRequired: string;
  safetyNote?: string;
  requires: PartId[];
  requiredForDrive: boolean;
  explodeOffset: [number, number, number];
  dropOffset: [number, number, number];
  focusOffset: [number, number, number];
}

export interface FieldPlant3D {
  id: number;
  x: number;
  z: number;
  rowIndex: number;
  radius: number;
  damaged: boolean;
}

export interface FieldWeed3D {
  id: number;
  x: number;
  z: number;
  rowIndex: number;
  radius: number;
  weedClass: string;
  eliminated: boolean;
  treatProgress: number; // 0..1
}

export interface FieldObstacle3D {
  id: number;
  kind: FieldObstacleKind;
  active: boolean;
  x: number;
  z: number;
  radius: number;
}

export interface PathPoint2D {
  x: number;
  z: number;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  fieldType: CropFieldId;
  controlMode: ControlMode;
  roverState: FieldRoverState;
  obstaclePolicy: ObstaclePolicy;
  pathPattern: PathPatternMode;
  installedCount: number;
  totalParts: number;
  selectedTool: TreatmentToolType;
  canDeploy: boolean;
  hasImuTof: boolean;
  hasCamera: boolean;
  hasTool: boolean;
  hasMaixSense: boolean;
  hasThermal: boolean;
  hasCornerGuard: boolean;
  // Field telemetry
  speedCmS: number;
  headingDeg: number;
  leftEncoderTicks: number;
  rightEncoderTicks: number;
  tofDistanceMm: number;
  nozzleTempC: number;
  piTempC: number;
  cornerStatus: string;
  turretYawDeg: number;
  currentRow: number;
  totalRows: number;
  weedsEliminated: number;
  totalWeeds: number;
  cropsSafe: number;
  totalCrops: number;
  distanceTravelledM: number;
  missionTimeS: number;
  score: number;
  obstacleActive: boolean;
  activeObstacleCount: number;
  collisionHalted: boolean;
  collisionCount: number;
  lastCollisionLabel: string | null;
  replanCount: number;
  inMudPatch: boolean;
  pathDecision: string;
  toolFiring: boolean;
  activeWeedDistCm: number | null;
  statusNote: string;
  batteryPct: number;
  batteryVoltageV: number;
  batteryPowerW: number;
  batteryDrainPerMin: number;
  batteryCharging: boolean;
  lowBatteryAlert: boolean;
  soilTractionPct?: number;
  effectiveMoisturePct?: number;
  slipRiskLabel?: string;
  wheelSlipPct?: number;
  windDriftDegPerSec?: number;
  lateralSlipCm?: number;
  lidarReachPct?: number;
  activeDisasterId?: string;
  activeDisasterName?: string;
  disasterRemainingS?: number;
  disasterAvoidanceCount?: number;
  tractionLossEvents?: number;
  biomeRegionName?: string;
  biomeTempC?: number;
  biomeRainfallMmHr?: number;
  biomeSoilPh?: number;
  biomeElevationM?: number;
  biomeBatteryEffPct?: number;
  cropSuitabilityPct?: number;
  cropYieldMultiplier?: number;
  cropSuitabilityTier?: string;
}
