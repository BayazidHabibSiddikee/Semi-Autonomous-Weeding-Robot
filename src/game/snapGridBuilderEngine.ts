import { EffectiveEnvironmentPhysics } from './farmCareerCatalog';

export type SnapGridPartCategory =
  | 'Structure'
  | 'Axles & Hinges'
  | 'Wheels & Tracks'
  | 'Power & Compute'
  | 'Sensors & Vision'
  | 'Agri Tools';

export type BotHardwareCapability =
  | 'axles'
  | 'tracked_drive'
  | 'steering'
  | 'hinges'
  | 'manipulator'
  | 'opencv'
  | 'lidar'
  | 'ultrasonic'
  | 'surveillance'
  | 'soil'
  | 'laser'
  | 'pump'
  | 'harvester'
  | 'pruner'
  | 'planter'
  | 'deterrent';

export type SnapGridPartId =
  | 'chassis_core_hub'
  | 'frame_beam_1u'
  | 'armored_bumper'
  | 'sensor_mast_tall'
  | 'powered_axle'
  | 'steering_hinge'
  | 'tool_arm_hinge'
  | 'articulated_arm_boom'
  | 'telescopic_arm_extension'
  | 'rotary_wrist_hinge'
  | 'field_wheel_std'
  | 'mud_cleat_wheel'
  | 'heavy_track_pod'
  | 'twin_bogie_track'
  | 'tracked_drive_base_std'
  | 'tracked_drive_base_heavy'
  | 'battery_pack_24v'
  | 'battery_pack_48v'
  | 'solar_panel_wing'
  | 'esp32_controller'
  | 'jetson_ai_core'
  | 'opencv_stereo_cam'
  | 'lidar_360_unit'
  | 'ultrasonic_sonar_array'
  | 'surveillance_dome'
  | 'soil_probe_sensor'
  | 'laser_zapper_head'
  | 'irrigation_pump_nozzle'
  | 'crop_harvester_scoop'
  | 'articulated_claw_cutter'
  | 'precision_pruner_effector'
  | 'soil_auger_planter'
  | 'deterrent_horn_beacon';

export interface SnapGridPartSpec {
  id: SnapGridPartId;
  name: string;
  shortName: string;
  category: SnapGridPartCategory;
  costFc: number;
  starterUnlocked: boolean;
  massKg: number;
  powerDrawW: number;
  batteryWh?: number;
  solarChargeW?: number;
  torqueNm?: number;
  tractionBonus?: number;
  wheelRadiusM?: number;
  isTrackedDriveBase?: boolean;
  armReachBonusM?: number;
  armDofCount?: number;
  jointKind: 'fixed' | 'axle' | 'hinge';
  capability?: BotHardwareCapability;
  colorHex: string;
  dimensionsCells: [number, number, number];
  description: string;
}

export const SNAP_GRID_PART_CATALOG: Record<SnapGridPartId, SnapGridPartSpec> = {
  chassis_core_hub: {
    id: 'chassis_core_hub',
    name: 'Central Chassis Spine',
    shortName: 'Core Chassis',
    category: 'Structure',
    costFc: 0,
    starterUnlocked: true,
    massKg: 3.2,
    powerDrawW: 2,
    jointKind: 'fixed',
    colorHex: '#1F4D3A',
    dimensionsCells: [1, 1, 1],
    description: 'Primary load-bearing structural hub with 6 orthogonal snap sockets.',
  },
  frame_beam_1u: {
    id: 'frame_beam_1u',
    name: 'Aluminum Rail Block',
    shortName: 'Frame Rail',
    category: 'Structure',
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.95,
    powerDrawW: 0,
    jointKind: 'fixed',
    colorHex: '#64748B',
    dimensionsCells: [1, 0.55, 1],
    description: 'Lightweight extruded aluminum frame cell for extending wheelbase or mounts.',
  },
  armored_bumper: {
    id: 'armored_bumper',
    name: 'Field Guard Bumper',
    shortName: 'Guard Bumper',
    category: 'Structure',
    costFc: 40,
    starterUnlocked: false,
    massKg: 1.8,
    powerDrawW: 0,
    jointKind: 'fixed',
    colorHex: '#D97706',
    dimensionsCells: [1, 0.65, 0.7],
    description: 'Impact-absorbing front bar that protects sensors from crop stalks and rocks.',
  },
  sensor_mast_tall: {
    id: 'sensor_mast_tall',
    name: 'Elevated Sensor Tower',
    shortName: 'Sensor Mast',
    category: 'Structure',
    costFc: 50,
    starterUnlocked: false,
    massKg: 0.85,
    powerDrawW: 0,
    jointKind: 'fixed',
    colorHex: '#94A3B8',
    dimensionsCells: [0.45, 1.35, 0.45],
    description: 'Raises LiDAR, OpenCV, or surveillance domes above tall crop canopies.',
  },
  powered_axle: {
    id: 'powered_axle',
    name: 'Motorized Drive Axle',
    shortName: 'Drive Axle',
    category: 'Axles & Hinges',
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.6,
    powerDrawW: 34,
    torqueNm: 14,
    jointKind: 'axle',
    capability: 'axles',
    colorHex: '#334155',
    dimensionsCells: [0.85, 0.5, 0.5],
    description: 'Brushless planetary drive axle delivering rotational torque to mounted wheels.',
  },
  steering_hinge: {
    id: 'steering_hinge',
    name: 'Ackermann Steering Hinge',
    shortName: 'Steer Hinge',
    category: 'Axles & Hinges',
    costFc: 65,
    starterUnlocked: false,
    massKg: 1.1,
    powerDrawW: 12,
    torqueNm: 10,
    jointKind: 'hinge',
    capability: 'steering',
    colorHex: '#0284C7',
    dimensionsCells: [0.7, 0.6, 0.7],
    description: 'Programmable ±35° steering pivot controlled by Robot Studio steering nodes.',
  },
  tool_arm_hinge: {
    id: 'tool_arm_hinge',
    name: 'Articulated Tool Hinge',
    shortName: 'Tool Hinge',
    category: 'Axles & Hinges',
    costFc: 85,
    starterUnlocked: false,
    massKg: 1.25,
    powerDrawW: 18,
    torqueNm: 18,
    jointKind: 'hinge',
    capability: 'hinges',
    colorHex: '#EA580C',
    dimensionsCells: [0.65, 0.65, 0.9],
    description: 'High-torque servo hinge for raising/lowering weeders, scoops, and probes.',
  },
  articulated_arm_boom: {
    id: 'articulated_arm_boom',
    name: 'Dual-DOF Articulated Boom',
    shortName: 'Arm Boom',
    category: 'Axles & Hinges',
    costFc: 110,
    starterUnlocked: false,
    massKg: 1.55,
    powerDrawW: 20,
    torqueNm: 22,
    armReachBonusM: 0.42,
    armDofCount: 2,
    jointKind: 'hinge',
    capability: 'manipulator',
    colorHex: '#F97316',
    dimensionsCells: [0.58, 0.85, 1.15],
    description: 'Twin-link hydraulic/servo boom extending tool reach across raised crop ridges.',
  },
  telescopic_arm_extension: {
    id: 'telescopic_arm_extension',
    name: 'Telescopic Linear Reach Mast',
    shortName: 'Reach Mast',
    category: 'Axles & Hinges',
    costFc: 90,
    starterUnlocked: false,
    massKg: 1.3,
    powerDrawW: 16,
    torqueNm: 14,
    armReachBonusM: 0.46,
    armDofCount: 1,
    jointKind: 'hinge',
    capability: 'manipulator',
    colorHex: '#0EA5E9',
    dimensionsCells: [0.46, 0.56, 1.25],
    description: 'Prismatic telescoping actuator extending arm reach into dense crop canopies.',
  },
  rotary_wrist_hinge: {
    id: 'rotary_wrist_hinge',
    name: '360° Rotary Tool Wrist',
    shortName: 'Rotary Wrist',
    category: 'Axles & Hinges',
    costFc: 95,
    starterUnlocked: false,
    massKg: 0.95,
    powerDrawW: 14,
    torqueNm: 15,
    armReachBonusM: 0.24,
    armDofCount: 1,
    jointKind: 'hinge',
    capability: 'manipulator',
    colorHex: '#FB923C',
    dimensionsCells: [0.55, 0.62, 0.62],
    description: 'Precision rotary wrist joint enabling multi-angle weeding, pruning, and harvesting.',
  },
  field_wheel_std: {
    id: 'field_wheel_std',
    name: 'All-Terrain Lug Wheel',
    shortName: 'Field Wheel',
    category: 'Wheels & Tracks',
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.2,
    powerDrawW: 0,
    tractionBonus: 0,
    wheelRadiusM: 0.16,
    jointKind: 'axle',
    colorHex: '#1E293B',
    dimensionsCells: [0.55, 0.95, 0.95],
    description: 'Standard agricultural lug tire sized for loam and dry soil beds.',
  },
  mud_cleat_wheel: {
    id: 'mud_cleat_wheel',
    name: 'Deep-Mud Paddle Wheel',
    shortName: 'Mud Wheel',
    category: 'Wheels & Tracks',
    costFc: 75,
    starterUnlocked: false,
    massKg: 1.7,
    powerDrawW: 0,
    tractionBonus: 0.18,
    wheelRadiusM: 0.2,
    jointKind: 'axle',
    colorHex: '#0F172A',
    dimensionsCells: [0.65, 1.05, 1.05],
    description: 'High-cleat paddle tire boosting wet monsoon clay and sand traction.',
  },
  heavy_track_pod: {
    id: 'heavy_track_pod',
    name: 'Crawler Track Pod',
    shortName: 'Track Pod',
    category: 'Wheels & Tracks',
    costFc: 165,
    starterUnlocked: false,
    massKg: 3.8,
    powerDrawW: 8,
    tractionBonus: 0.28,
    wheelRadiusM: 0.18,
    jointKind: 'axle',
    capability: 'tracked_drive',
    colorHex: '#27272A',
    dimensionsCells: [0.72, 0.75, 1.25],
    description: 'Heavy-duty rubber crawler track built for steep Himalayan terraces and mud.',
  },
  twin_bogie_track: {
    id: 'twin_bogie_track',
    name: 'Dual-Bogie Alpine Track',
    shortName: 'Alpine Track',
    category: 'Wheels & Tracks',
    costFc: 195,
    starterUnlocked: false,
    massKg: 4.3,
    powerDrawW: 10,
    tractionBonus: 0.38,
    wheelRadiusM: 0.21,
    jointKind: 'axle',
    capability: 'tracked_drive',
    colorHex: '#18181B',
    dimensionsCells: [0.82, 0.85, 1.38],
    description: 'Articulated twin-bogie suspension crawler maximizing contact patch on 16°+ slopes and deep clay.',
  },
  tracked_drive_base_std: {
    id: 'tracked_drive_base_std',
    name: 'Modular Crawler Track Base',
    shortName: 'Track Base',
    category: 'Wheels & Tracks',
    costFc: 0,
    starterUnlocked: true,
    massKg: 3.1,
    powerDrawW: 26,
    torqueNm: 24,
    tractionBonus: 0.34,
    wheelRadiusM: 0.17,
    isTrackedDriveBase: true,
    jointKind: 'axle',
    capability: 'tracked_drive',
    colorHex: '#1E293B',
    dimensionsCells: [0.86, 0.72, 1.56],
    description: 'Complete bolt-on differential crawler drive base with integrated drive motor, idler, and cleated belt.',
  },
  tracked_drive_base_heavy: {
    id: 'tracked_drive_base_heavy',
    name: 'Twin-Bogie Track Carrier Base',
    shortName: 'Heavy Track Base',
    category: 'Wheels & Tracks',
    costFc: 185,
    starterUnlocked: false,
    massKg: 4.9,
    powerDrawW: 36,
    torqueNm: 42,
    tractionBonus: 0.46,
    wheelRadiusM: 0.21,
    isTrackedDriveBase: true,
    jointKind: 'axle',
    capability: 'tracked_drive',
    colorHex: '#0F172A',
    dimensionsCells: [0.95, 0.84, 1.82],
    description: 'Wide-stance industrial dual-bogie crawler base engineered for steep mountain terraces and heavy arms.',
  },
  battery_pack_24v: {
    id: 'battery_pack_24v',
    name: '24V 15Ah LiFePO4 Pack',
    shortName: '24V Battery',
    category: 'Power & Compute',
    costFc: 0,
    starterUnlocked: true,
    massKg: 2.6,
    powerDrawW: 0,
    batteryWh: 360,
    jointKind: 'fixed',
    colorHex: '#15803D',
    dimensionsCells: [0.9, 0.65, 0.85],
    description: 'Reliable 360 Wh field battery powering starter motors and optics.',
  },
  battery_pack_48v: {
    id: 'battery_pack_48v',
    name: '48V 30Ah High-Output Pack',
    shortName: '48V Heavy Pack',
    category: 'Power & Compute',
    costFc: 150,
    starterUnlocked: false,
    massKg: 4.9,
    powerDrawW: 0,
    batteryWh: 1440,
    jointKind: 'fixed',
    colorHex: '#047857',
    dimensionsCells: [1.0, 0.8, 0.95],
    description: 'Industrial 1.44 kWh battery supporting continuous lasers, pumps, and tracks.',
  },
  solar_panel_wing: {
    id: 'solar_panel_wing',
    name: 'Solar Canopy Array',
    shortName: 'Solar Wing',
    category: 'Power & Compute',
    costFc: 120,
    starterUnlocked: false,
    massKg: 1.9,
    powerDrawW: 0,
    solarChargeW: 48,
    jointKind: 'fixed',
    colorHex: '#1D4ED8',
    dimensionsCells: [1.2, 0.2, 1.1],
    description: 'Top-mounted PV array extending runtime strongly in high-sunlight arid zones.',
  },
  esp32_controller: {
    id: 'esp32_controller',
    name: 'MCU Control Core',
    shortName: 'MCU Core',
    category: 'Power & Compute',
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.25,
    powerDrawW: 4,
    jointKind: 'fixed',
    colorHex: '#0F766E',
    dimensionsCells: [0.65, 0.25, 0.65],
    description: 'Real-time microcontroller running deterministic node-graph control ticks.',
  },
  jetson_ai_core: {
    id: 'jetson_ai_core',
    name: 'Edge AI Compute Stack',
    shortName: 'AI Compute',
    category: 'Power & Compute',
    costFc: 210,
    starterUnlocked: false,
    massKg: 0.75,
    powerDrawW: 22,
    jointKind: 'fixed',
    colorHex: '#0369A1',
    dimensionsCells: [0.8, 0.38, 0.8],
    description: 'High-throughput vision co-processor lowering OpenCV/ML latency at extra power draw.',
  },
  opencv_stereo_cam: {
    id: 'opencv_stereo_cam',
    name: 'OpenCV RGB-D Vision Pod',
    shortName: 'OpenCV Cam',
    category: 'Sensors & Vision',
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.45,
    powerDrawW: 6,
    jointKind: 'fixed',
    capability: 'opencv',
    colorHex: '#38BDF8',
    dimensionsCells: [0.8, 0.42, 0.55],
    description: 'Detects weed species, crop rows, and offset steering vectors for Robot Studio.',
  },
  lidar_360_unit: {
    id: 'lidar_360_unit',
    name: '360° Solid-State LiDAR',
    shortName: 'LiDAR 360°',
    category: 'Sensors & Vision',
    costFc: 140,
    starterUnlocked: false,
    massKg: 0.65,
    powerDrawW: 11,
    jointKind: 'fixed',
    capability: 'lidar',
    colorHex: '#6366F1',
    dimensionsCells: [0.62, 0.52, 0.62],
    description: 'Measures 360° obstacle distance and clear turn corridors in Robot Studio.',
  },
  ultrasonic_sonar_array: {
    id: 'ultrasonic_sonar_array',
    name: '40kHz Ultrasonic Sonar Array',
    shortName: 'Ultrasonic Pod',
    category: 'Sensors & Vision',
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.35,
    powerDrawW: 3,
    jointKind: 'fixed',
    capability: 'ultrasonic',
    colorHex: '#0EA5E9',
    dimensionsCells: [0.92, 0.36, 0.48],
    description: 'Triple-sector acoustic sonar bumper (Left / Center / Right) for close-range obstacle avoidance.',
  },
  surveillance_dome: {
    id: 'surveillance_dome',
    name: '360° Security Patrol Dome',
    shortName: 'Surveillance',
    category: 'Sensors & Vision',
    costFc: 130,
    starterUnlocked: false,
    massKg: 0.7,
    powerDrawW: 9,
    jointKind: 'fixed',
    capability: 'surveillance',
    colorHex: '#E11D48',
    dimensionsCells: [0.62, 0.62, 0.62],
    description: 'Detects crop-snatching neighbor intruders and outputs intruder distance/bearing.',
  },
  soil_probe_sensor: {
    id: 'soil_probe_sensor',
    name: 'NPK & Moisture Soil Probe',
    shortName: 'Soil Probe',
    category: 'Sensors & Vision',
    costFc: 95,
    starterUnlocked: false,
    massKg: 0.55,
    powerDrawW: 4,
    jointKind: 'fixed',
    capability: 'soil',
    colorHex: '#A16207',
    dimensionsCells: [0.42, 0.85, 0.42],
    description: 'Reads soil moisture %, crop harvest readiness, and irrigation demand.',
  },
  laser_zapper_head: {
    id: 'laser_zapper_head',
    name: 'Optical Laser Weeder Head',
    shortName: 'Laser Zapper',
    category: 'Agri Tools',
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.4,
    powerDrawW: 45,
    jointKind: 'fixed',
    capability: 'laser',
    colorHex: '#EF4444',
    dimensionsCells: [0.65, 0.55, 0.85],
    description: 'Precision optical weed eliminator triggered by OpenCV or manual nodes.',
  },
  irrigation_pump_nozzle: {
    id: 'irrigation_pump_nozzle',
    name: 'Variable Irrigation Pump',
    shortName: 'Water Pump',
    category: 'Agri Tools',
    costFc: 115,
    starterUnlocked: false,
    massKg: 1.6,
    powerDrawW: 28,
    jointKind: 'fixed',
    capability: 'pump',
    colorHex: '#0EA5E9',
    dimensionsCells: [0.75, 0.65, 0.85],
    description: 'Dispenses controlled irrigation mist when soil moisture drops.',
  },
  crop_harvester_scoop: {
    id: 'crop_harvester_scoop',
    name: 'Automated Harvest Harvester',
    shortName: 'Harvester Pod',
    category: 'Agri Tools',
    costFc: 155,
    starterUnlocked: false,
    massKg: 2.3,
    powerDrawW: 32,
    jointKind: 'fixed',
    capability: 'harvester',
    colorHex: '#F59E0B',
    dimensionsCells: [0.95, 0.68, 0.9],
    description: 'Harvests mature crop rows directly into market crates for Farm Coins.',
  },
  articulated_claw_cutter: {
    id: 'articulated_claw_cutter',
    name: 'Articulated Shear & Gripper Arm',
    shortName: 'Shear Claw',
    category: 'Agri Tools',
    costFc: 145,
    starterUnlocked: false,
    massKg: 1.9,
    powerDrawW: 28,
    torqueNm: 16,
    armReachBonusM: 0.26,
    armDofCount: 1,
    jointKind: 'hinge',
    capability: 'harvester',
    colorHex: '#D97706',
    dimensionsCells: [0.72, 0.65, 1.05],
    description: 'Servo-driven end-effector claw that snips woody weeds and plucks ripe produce.',
  },
  precision_pruner_effector: {
    id: 'precision_pruner_effector',
    name: 'Canopy Pruner & Pollinator Head',
    shortName: 'Pruner Head',
    category: 'Agri Tools',
    costFc: 115,
    starterUnlocked: false,
    massKg: 1.45,
    powerDrawW: 22,
    torqueNm: 12,
    armReachBonusM: 0.28,
    armDofCount: 1,
    jointKind: 'hinge',
    capability: 'pruner',
    colorHex: '#10B981',
    dimensionsCells: [0.64, 0.58, 0.96],
    description: 'Articulated micro-trimmer and vibration brush that prunes blighted shoots and pollinates blossoms.',
  },
  soil_auger_planter: {
    id: 'soil_auger_planter',
    name: 'Articulated Auger & Seed Injector',
    shortName: 'Seed Auger',
    category: 'Agri Tools',
    costFc: 125,
    starterUnlocked: false,
    massKg: 1.8,
    powerDrawW: 26,
    torqueNm: 20,
    armReachBonusM: 0.22,
    armDofCount: 1,
    jointKind: 'hinge',
    capability: 'planter',
    colorHex: '#8B5CF6',
    dimensionsCells: [0.58, 0.92, 0.68],
    description: 'Plunging spiral soil auger and seed cartridge injector for automated spot reseeding and feeding.',
  },
  deterrent_horn_beacon: {
    id: 'deterrent_horn_beacon',
    name: 'Acoustic & Strobe Deterrent',
    shortName: 'Deterrent',
    category: 'Agri Tools',
    costFc: 90,
    starterUnlocked: false,
    massKg: 0.75,
    powerDrawW: 12,
    jointKind: 'fixed',
    capability: 'deterrent',
    colorHex: '#DC2626',
    dimensionsCells: [0.52, 0.68, 0.52],
    description: 'Emits warning audio & light strobe to repel crop-snatching intruders.',
  },
};

export const SNAP_GRID_PART_LIST: SnapGridPartSpec[] = Object.values(SNAP_GRID_PART_CATALOG);

export interface SnapGridBlock {
  id: string;
  partId: SnapGridPartId;
  gx: number;
  gy: number;
  gz: number;
  rotY90: 0 | 1 | 2 | 3;
  hingeAngleDeg?: number;
}

export interface SnapGridEngineeringReport {
  blockCount: number;
  totalMassKg: number;
  centerOfMassGrid: { x: number; y: number; z: number };
  stabilityMarginDeg: number;
  isStable: boolean;
  disconnectedBlockIds: string[];
  poweredAxleCount: number;
  wheelCount: number;
  trackCount: number;
  trackedBaseCount: number;
  hingeCount: number;
  armDofCount: number;
  armReachM: number;
  armPayloadCapacityKg: number;
  armSweepAreaM2: number;
  availableTorqueNm: number;
  requiredTorqueNm: number;
  torqueHeadroomRatio: number;
  continuousPowerDrawW: number;
  solarChargeW: number;
  netPowerDrawW: number;
  batteryCapacityWh: number;
  effectiveBatteryWh: number;
  estRuntimeMin: number;
  topSpeedMps: number;
  effectiveTraction: number;
  climbingGradeOk: boolean;
  capabilities: BotHardwareCapability[];
  warnings: string[];
}

export const GRID_CELL_SIZE_M = 0.28;

export function createStarterSnapGridBlocks(): SnapGridBlock[] {
  return [
    { id: 'blk_core', partId: 'chassis_core_hub', gx: 0, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rail_fwd', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_rail_aft', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_mcu', partId: 'esp32_controller', gx: 0, gy: 2, gz: 0, rotY90: 0 },
    { id: 'blk_bat', partId: 'battery_pack_24v', gx: 0, gy: 2, gz: -1, rotY90: 0 },
    { id: 'blk_cam', partId: 'opencv_stereo_cam', gx: 0, gy: 2, gz: 1, rotY90: 0 },
    { id: 'blk_laser', partId: 'laser_zapper_head', gx: 0, gy: 0, gz: 1, rotY90: 0 },
    { id: 'blk_axle_fl', partId: 'powered_axle', gx: -1, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_axle_fr', partId: 'powered_axle', gx: 1, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_axle_rl', partId: 'powered_axle', gx: -1, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_axle_rr', partId: 'powered_axle', gx: 1, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_wheel_fl', partId: 'field_wheel_std', gx: -2, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_wheel_fr', partId: 'field_wheel_std', gx: 2, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_wheel_rl', partId: 'field_wheel_std', gx: -2, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_wheel_rr', partId: 'field_wheel_std', gx: 2, gy: 1, gz: -1, rotY90: 0 },
  ];
}

export function createTrackedBasePresetBlocks(): SnapGridBlock[] {
  return [
    { id: 'blk_core', partId: 'chassis_core_hub', gx: 0, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rail_fwd', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_rail_aft', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_rib_l', partId: 'frame_beam_1u', gx: -1, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rib_r', partId: 'frame_beam_1u', gx: 1, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_trk_l', partId: 'tracked_drive_base_std', gx: -2, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_trk_r', partId: 'tracked_drive_base_std', gx: 2, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_mcu', partId: 'esp32_controller', gx: 0, gy: 2, gz: 0, rotY90: 0 },
    { id: 'blk_bat', partId: 'battery_pack_24v', gx: 0, gy: 2, gz: -1, rotY90: 0 },
    { id: 'blk_cam', partId: 'opencv_stereo_cam', gx: 0, gy: 2, gz: 1, rotY90: 0 },
    { id: 'blk_laser', partId: 'laser_zapper_head', gx: 0, gy: 0, gz: 1, rotY90: 0 },
  ];
}

export function createTrackedManipulatorPresetBlocks(): SnapGridBlock[] {
  return [
    { id: 'blk_core', partId: 'chassis_core_hub', gx: 0, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rail_fwd', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_rail_aft', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_rib_l', partId: 'frame_beam_1u', gx: -1, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rib_r', partId: 'frame_beam_1u', gx: 1, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_trk_l', partId: 'tracked_drive_base_heavy', gx: -2, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_trk_r', partId: 'tracked_drive_base_heavy', gx: 2, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_mcu', partId: 'esp32_controller', gx: 0, gy: 2, gz: 0, rotY90: 0 },
    { id: 'blk_bat', partId: 'battery_pack_48v', gx: 0, gy: 2, gz: -1, rotY90: 0 },
    { id: 'blk_cam', partId: 'opencv_stereo_cam', gx: 0, gy: 3, gz: 0, rotY90: 0 },
    { id: 'blk_soil', partId: 'soil_probe_sensor', gx: 0, gy: 0, gz: -1, rotY90: 0 },
    { id: 'blk_boom', partId: 'articulated_arm_boom', gx: 0, gy: 2, gz: 1, rotY90: 0 },
    { id: 'blk_scope', partId: 'telescopic_arm_extension', gx: 0, gy: 2, gz: 2, rotY90: 0 },
    { id: 'blk_wrist', partId: 'rotary_wrist_hinge', gx: 0, gy: 2, gz: 3, rotY90: 0 },
    { id: 'blk_pruner', partId: 'precision_pruner_effector', gx: 0, gy: 2, gz: 4, rotY90: 0 },
  ];
}

export function createLidarUltrasonicAvoiderPresetBlocks(): SnapGridBlock[] {
  return [
    { id: 'blk_core', partId: 'chassis_core_hub', gx: 0, gy: 1, gz: 0, rotY90: 0 },
    { id: 'blk_rail_fwd', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_rail_aft', partId: 'frame_beam_1u', gx: 0, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_mcu', partId: 'esp32_controller', gx: 0, gy: 2, gz: 0, rotY90: 0 },
    { id: 'blk_bat', partId: 'battery_pack_24v', gx: 0, gy: 2, gz: -1, rotY90: 0 },
    { id: 'blk_cam', partId: 'opencv_stereo_cam', gx: 0, gy: 2, gz: 1, rotY90: 0 },
    { id: 'blk_lidar', partId: 'lidar_360_unit', gx: 0, gy: 3, gz: 0, rotY90: 0 },
    { id: 'blk_sonar', partId: 'ultrasonic_sonar_array', gx: 0, gy: 1, gz: 2, rotY90: 0 },
    { id: 'blk_laser', partId: 'laser_zapper_head', gx: 0, gy: 0, gz: 1, rotY90: 0 },
    { id: 'blk_axle_fl', partId: 'powered_axle', gx: -1, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_axle_fr', partId: 'powered_axle', gx: 1, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_axle_rl', partId: 'powered_axle', gx: -1, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_axle_rr', partId: 'powered_axle', gx: 1, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_wheel_fl', partId: 'field_wheel_std', gx: -2, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_wheel_fr', partId: 'field_wheel_std', gx: 2, gy: 1, gz: 1, rotY90: 0 },
    { id: 'blk_wheel_rl', partId: 'field_wheel_std', gx: -2, gy: 1, gz: -1, rotY90: 0 },
    { id: 'blk_wheel_rr', partId: 'field_wheel_std', gx: 2, gy: 1, gz: -1, rotY90: 0 },
  ];
}

export interface SnapGridChassisPreset {
  id: 'starter_wheeled' | 'tracked_base' | 'tracked_manipulator' | 'lidar_ultrasonic_avoider';
  label: string;
  summary: string;
  build: () => SnapGridBlock[];
}

export const SNAP_GRID_CHASSIS_PRESETS: SnapGridChassisPreset[] = [
  {
    id: 'starter_wheeled',
    label: 'Wheeled Laser Weeder',
    summary: '4-axle wheeled frame with OpenCV camera and optical weed zapper.',
    build: createStarterSnapGridBlocks,
  },
  {
    id: 'lidar_ultrasonic_avoider',
    label: 'LiDAR + Ultrasonic Avoider',
    summary: '4-axle rover equipped with 360° LiDAR tower + front 40kHz ultrasonic sonar array.',
    build: createLidarUltrasonicAvoiderPresetBlocks,
  },
  {
    id: 'tracked_base',
    label: 'Modular Tracked Crawler Base',
    summary: 'Starter-ready dual modular crawler tracks for mud and terrace slopes.',
    build: createTrackedBasePresetBlocks,
  },
  {
    id: 'tracked_manipulator',
    label: 'Tracked Arm Crop Tender',
    summary: 'Twin-bogie heavy track base + Dual-DOF boom + reach mast + wrist + pruner.',
    build: createTrackedManipulatorPresetBlocks,
  },
];

export function findDisconnectedBlockIds(blocks: SnapGridBlock[]): string[] {
  if (blocks.length === 0) return [];
  const byCoord = new Map<string, SnapGridBlock>();
  for (const b of blocks) {
    byCoord.set(`${b.gx},${b.gy},${b.gz}`, b);
  }
  const root =
    blocks.find((b) => b.partId === 'chassis_core_hub') ??
    blocks.find((b) => b.partId === 'frame_beam_1u') ??
    blocks[0];

  const visited = new Set<string>([root.id]);
  const queue: SnapGridBlock[] = [root];
  const dirs = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dx, dy, dz] of dirs) {
      const nb = byCoord.get(`${cur.gx + dx},${cur.gy + dy},${cur.gz + dz}`);
      if (nb && !visited.has(nb.id)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }

  return blocks.filter((b) => !visited.has(b.id)).map((b) => b.id);
}

export function canSnapAtCell(
  blocks: SnapGridBlock[],
  gx: number,
  gy: number,
  gz: number
): { ok: boolean; reason?: string } {
  if (gy < 0 || gy > 6 || Math.abs(gx) > 5 || Math.abs(gz) > 6) {
    return { ok: false, reason: 'Outside build envelope (±5 X, 0..6 Y, ±6 Z).' };
  }
  if (blocks.some((b) => b.gx === gx && b.gy === gy && b.gz === gz)) {
    return { ok: false, reason: 'Cell is already occupied.' };
  }
  if (blocks.length === 0) return { ok: true };

  const hasNeighbor = blocks.some(
    (b) => Math.abs(b.gx - gx) + Math.abs(b.gy - gy) + Math.abs(b.gz - gz) === 1
  );
  if (!hasNeighbor) {
    return { ok: false, reason: 'Block must snap orthogonally to an existing block face.' };
  }
  return { ok: true };
}

export function solveSnapGridEngineering(
  blocks: SnapGridBlock[],
  env?: EffectiveEnvironmentPhysics
): SnapGridEngineeringReport {
  let totalMassKg = 0;
  let weightedX = 0;
  let weightedY = 0;
  let weightedZ = 0;
  let continuousPowerDrawW = 0;
  let solarChargeW = 0;
  let batteryCapacityWh = 0;
  let poweredAxleCount = 0;
  let wheelCount = 0;
  let trackCount = 0;
  let trackedBaseCount = 0;
  let hingeCount = 0;
  let armDofCount = 0;
  let armReachM = 0;
  let armJointTorqueSum = 0;
  let availableTorqueNm = 0;
  let bestWheelRadiusM = 0.16;
  let tractionSum = 0;

  const capsSet = new Set<BotHardwareCapability>();
  const groundSupportXs: number[] = [];
  const groundSupportZs: number[] = [];

  for (const b of blocks) {
    const spec = SNAP_GRID_PART_CATALOG[b.partId];
    if (!spec) continue;
    totalMassKg += spec.massKg;
    weightedX += b.gx * spec.massKg;
    weightedY += b.gy * spec.massKg;
    weightedZ += b.gz * spec.massKg;

    // Steady duty-cycle power estimate (tools draw ~35% average duty cycle)
    const duty =
      spec.category === 'Agri Tools'
        ? 0.35
        : spec.id === 'powered_axle' || spec.isTrackedDriveBase
        ? 0.65
        : 1.0;
    continuousPowerDrawW += spec.powerDrawW * duty;

    if (spec.solarChargeW) solarChargeW += spec.solarChargeW;
    if (spec.batteryWh) batteryCapacityWh += spec.batteryWh;
    if (spec.jointKind === 'hinge') {
      hingeCount += 1;
      armDofCount += spec.armDofCount ?? (b.partId === 'steering_hinge' ? 0 : 1);
      armJointTorqueSum += spec.torqueNm ?? 12;
      if (spec.armReachBonusM) {
        armReachM += spec.armReachBonusM;
      } else if (b.partId === 'tool_arm_hinge') {
        armReachM += 0.24;
      }
    }

    if (spec.id === 'powered_axle') {
      poweredAxleCount += 1;
      availableTorqueNm += spec.torqueNm ?? 14;
    }

    if (spec.isTrackedDriveBase) {
      trackedBaseCount += 1;
      trackCount += 1;
      wheelCount += 1;
      poweredAxleCount += 2; // Integrated dual drive sprockets per crawler track base
      availableTorqueNm += spec.torqueNm ?? 24;
      bestWheelRadiusM = Math.max(bestWheelRadiusM, spec.wheelRadiusM ?? 0.17);
      tractionSum += spec.tractionBonus ?? 0.34;
      groundSupportXs.push(b.gx);
      groundSupportZs.push(b.gz - 1, b.gz + 1);
    } else if (
      spec.id === 'field_wheel_std' ||
      spec.id === 'mud_cleat_wheel' ||
      spec.id === 'heavy_track_pod' ||
      spec.id === 'twin_bogie_track'
    ) {
      wheelCount += 1;
      if (spec.id === 'heavy_track_pod' || spec.id === 'twin_bogie_track') {
        trackCount += 1;
      }
      bestWheelRadiusM = Math.max(bestWheelRadiusM, spec.wheelRadiusM ?? 0.16);
      tractionSum += spec.tractionBonus ?? 0;
      groundSupportXs.push(b.gx);
      groundSupportZs.push(b.gz);
    }

    if (spec.capability) {
      capsSet.add(spec.capability);
    }
  }

  // Differential steering is supported via opposing powered axles or integrated tracked drive bases
  if (poweredAxleCount >= 2) {
    capsSet.add('axles');
  }
  if (trackedBaseCount >= 2) {
    capsSet.add('tracked_drive');
    capsSet.add('steering');
  }
  if (
    blocks.some(
      (b) =>
        b.partId === 'articulated_claw_cutter' ||
        b.partId === 'articulated_arm_boom' ||
        b.partId === 'telescopic_arm_extension' ||
        b.partId === 'rotary_wrist_hinge' ||
        b.partId === 'precision_pruner_effector' ||
        b.partId === 'soil_auger_planter'
    )
  ) {
    capsSet.add('hinges');
  }
  if (armDofCount >= 2) {
    capsSet.add('manipulator');
  }

  const safeMass = Math.max(0.5, totalMassKg);
  const comX = Number((weightedX / safeMass).toFixed(2));
  const comY = Number((weightedY / safeMass).toFixed(2));
  const comZ = Number((weightedZ / safeMass).toFixed(2));

  const minX = groundSupportXs.length > 0 ? Math.min(...groundSupportXs) : 0;
  const maxX = groundSupportXs.length > 0 ? Math.max(...groundSupportXs) : 0;
  const minZ = groundSupportZs.length > 0 ? Math.min(...groundSupportZs) : 0;
  const maxZ = groundSupportZs.length > 0 ? Math.max(...groundSupportZs) : 0;

  const halfSpanX = Math.max(0.18, ((maxX - minX) * GRID_CELL_SIZE_M) / 2);
  const halfSpanZ = Math.max(0.18, ((maxZ - minZ) * GRID_CELL_SIZE_M) / 2);
  const comOffsetXM = Math.abs(comX - (maxX + minX) / 2) * GRID_CELL_SIZE_M;
  const comOffsetZM = Math.abs(comZ - (maxZ + minZ) / 2) * GRID_CELL_SIZE_M;
  const effectiveSupportM = Math.max(0.08, Math.min(halfSpanX - comOffsetXM, halfSpanZ - comOffsetZM));
  const comHeightM = Math.max(0.2, (comY + 0.5) * GRID_CELL_SIZE_M);
  const stabilityMarginDeg =
    wheelCount >= 2
      ? Number(((Math.atan2(effectiveSupportM, comHeightM) * 180) / Math.PI).toFixed(1))
      : 4.5;

  const envSlopeDeg = env ? env.slopeDeg : 4;
  const envTraction = env ? env.tractionMultiplier : 0.94;
  const envTorqueMult = env ? env.torqueDemandMultiplier : 1.08;
  const envBattEff = env ? env.batteryEfficiencyFactor : 1.0;
  const envSolarMult = env ? env.solarYieldFactor : 1.0;

  const effectiveTraction = Number(
    Math.min(1.0, Math.max(0.32, envTraction + (wheelCount > 0 ? tractionSum / wheelCount : 0))).toFixed(2)
  );

  // Physics torque demand: rolling resistance (0.09) + grade force = m * g * (sin(theta) + 0.09) * r
  const sinSlope = Math.sin((envSlopeDeg * Math.PI) / 180);
  const requiredTorqueNm = Number(
    Math.max(4, totalMassKg * 9.81 * (sinSlope + 0.09) * bestWheelRadiusM * envTorqueMult).toFixed(1)
  );
  const torqueHeadroomRatio = Number(
    (availableTorqueNm / Math.max(1, requiredTorqueNm)).toFixed(2)
  );

  const effectiveSolarW = Number((solarChargeW * envSolarMult).toFixed(1));
  const netPowerDrawW = Number(Math.max(4, continuousPowerDrawW - effectiveSolarW).toFixed(1));
  const effectiveBatteryWh = Number((batteryCapacityWh * envBattEff).toFixed(1));
  const estRuntimeMin =
    batteryCapacityWh > 0 ? Math.round((effectiveBatteryWh / netPowerDrawW) * 60) : 0;

  const disconnectedBlockIds = findDisconnectedBlockIds(blocks);
  const groundCornerCount = wheelCount + trackedBaseCount;
  const isStable = stabilityMarginDeg >= Math.max(16, envSlopeDeg + 8) && groundCornerCount >= 3;
  const climbingGradeOk = torqueHeadroomRatio >= 1.15 && effectiveTraction >= 0.45;
  const topSpeedMps =
    poweredAxleCount === 0 || wheelCount < 2
      ? 0
      : Number(
          Math.max(
            0.6,
            Math.min(3.8, 1.35 * Math.min(2.1, torqueHeadroomRatio) * effectiveTraction)
          ).toFixed(2)
        );

  const roundedReach = Number(armReachM.toFixed(2));
  const armPayloadCapacityKg =
    armReachM > 0.05
      ? Number(Math.min(18, Math.max(0.8, armJointTorqueSum / (9.81 * Math.max(0.32, armReachM)))).toFixed(1))
      : 0;
  const armSweepAreaM2 =
    armReachM > 0.05 ? Number((Math.PI * 0.58 * armReachM * armReachM).toFixed(2)) : 0;

  const warnings: string[] = [];
  if (disconnectedBlockIds.length > 0) {
    warnings.push(
      `${disconnectedBlockIds.length} floating block(s) are not attached to the main chassis frame.`
    );
  }
  if (batteryCapacityWh <= 0) {
    warnings.push('No battery pack installed — robot cannot supply electrical power.');
  }
  if (poweredAxleCount < 2 || wheelCount < 2) {
    warnings.push('Install at least 2 powered axles + wheels or 2 modular crawler track bases for mobility.');
  }
  if (!climbingGradeOk && env) {
    warnings.push(
      `Drivetrain torque headroom (${torqueHeadroomRatio}x) is tight for ${env.region.name} ${env.slopeDeg}° slopes.`
    );
  }
  if (!isStable) {
    warnings.push(`Narrow stance or shifted CoM (${stabilityMarginDeg}° tip margin). Widen wheel/track stance.`);
  }

  return {
    blockCount: blocks.length,
    totalMassKg: Number(totalMassKg.toFixed(2)),
    centerOfMassGrid: { x: comX, y: comY, z: comZ },
    stabilityMarginDeg,
    isStable,
    disconnectedBlockIds,
    poweredAxleCount,
    wheelCount,
    trackCount,
    trackedBaseCount,
    hingeCount,
    armDofCount,
    armReachM: roundedReach,
    armPayloadCapacityKg,
    armSweepAreaM2,
    availableTorqueNm: Number(availableTorqueNm.toFixed(1)),
    requiredTorqueNm,
    torqueHeadroomRatio,
    continuousPowerDrawW: Number(continuousPowerDrawW.toFixed(1)),
    solarChargeW: effectiveSolarW,
    netPowerDrawW,
    batteryCapacityWh,
    effectiveBatteryWh,
    estRuntimeMin,
    topSpeedMps,
    effectiveTraction,
    climbingGradeOk,
    capabilities: Array.from(capsSet),
    warnings,
  };
}
