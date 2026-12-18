import * as THREE from 'three';

export type RosLocomotionType =
  | 'differential_4wd'
  | 'rocker_bogie_6wd'
  | 'ackermann_steer'
  | 'omni_mecanum'
  | 'tracked_skid'
  | 'quadruped_walker'
  | 'marine_catamaran';

export type RosJointType = 'fixed' | 'continuous' | 'revolute' | 'prismatic';
export type RosAxis = 'x' | 'y' | 'z';

export type RosModuleId =
  | 'wheel_hub_75'
  | 'wheel_mud_110'
  | 'wheel_mecanum_80'
  | 'track_pod_280'
  | 'leg_quadruped_2dof'
  | 'pontoon_catamaran'
  | 'thruster_azimuth'
  | 'chassis_rail_300'
  | 'arch_gantry_straddle'
  | 'armored_deck_plate'
  | 'mast_tube_200'
  | 'battery_3s_10ah'
  | 'battery_4s_15ah'
  | 'jetson_orin_stack'
  | 'solar_canopy_24w'
  | 'lidar_360_puck'
  | 'stereo_depth_cam'
  | 'rtk_gnss_dome'
  | 'mmwave_radar_bar'
  | 'turret_pan_laser'
  | 'robot_arm_link'
  | 'gripper_tine_scoop'
  | 'cargo_hopper_bin'
  | 'esp32_s3_mcu'
  | 'stm32h7_rt_mcu'
  | 'rp2040_pio_io'
  | 'hailo8_npu_hat'
  | 'tmc2209_stepper_drv'
  | 'bq25792_bms_pmic'
  | 'bno085_imu_ic'
  | 'ina226_power_mon'
  | 'sx1262_lora_rf'
  | 'pca9685_pwm_mux'
  | 'soil_npk_probe'
  | 'led_uv_array'
  | 'mppt_solar_ctrl'
  | 'pdu_fuse_block'
  | 'dcdc_buck_24_5'
  | 'estop_contactor_40a'
  | 'canfd_dist_hub';

export type RosModuleCategory =
  | 'Drivetrain'
  | 'Structure'
  | 'Power & Compute'
  | 'Electronics & ICs'
  | 'Perception'
  | 'Actuators & Payload';

export type ElectronicsRoleGroup =
  | 'MCU & AI Compute'
  | 'Motor & PWM ICs'
  | 'Power & BMS ICs'
  | 'Sensor & RF ICs';

export interface RosElectronicsMeta {
  group: ElectronicsRoleGroup;
  chipPart: string;
  packageType: string;
  supplyVoltage: '3.3V' | '5V' | '12V' | '24V' | '12–24V';
  railDrawMa: number;
  busProtocols: Array<'I2C' | 'SPI' | 'CAN-FD' | 'UART' | 'PWM' | 'USB3/PCIe' | 'RS485' | 'RF-915MHz'>;
  i2cAddress?: string;
  clockLabel: string;
  maxJunctionC: number;
  thermalResistanceCPerW: number;
  pinBanks: Array<{ side: 'L' | 'R'; pins: string[] }>;
}

export interface RosModuleSpec {
  id: RosModuleId;
  partNumber: string;
  name: string;
  shortName: string;
  category: RosModuleCategory;
  unitPriceUsd: number;
  stockQty: number;
  massKg: number;
  sizeMm: { x: number; y: number; z: number };
  defaultJointType: RosJointType;
  defaultAxis: RosAxis;
  defaultLimits: { lower: number; upper: number; effortNm: number; velocity: number };
  powerDrawW: number;
  batteryWh?: number;
  isGroundContact?: boolean;
  isDriveActuator?: boolean;
  wheelRadiusMm?: number;
  contactRadiusMm?: number;
  maxTorqueNm?: number;
  frictionMu?: number;
  isMarine?: boolean;
  defaultColorHex: string;
  geometryKind:
    | 'wheel'
    | 'mecanum'
    | 'track_pod'
    | 'quad_leg'
    | 'pontoon'
    | 'thruster'
    | 'rail'
    | 'arch'
    | 'plate'
    | 'mast'
    | 'battery'
    | 'compute'
    | 'solar'
    | 'lidar'
    | 'camera'
    | 'gnss'
    | 'radar'
    | 'turret'
    | 'arm_link'
    | 'scoop'
    | 'hopper'
    | 'mcu_board'
    | 'pcb_ic'
    | 'power_ic'
    | 'rf_transceiver'
    | 'soil_probe'
    | 'light_bar';
  electronicsMeta?: RosElectronicsMeta;
  description: string;
}

export interface PlacedRobotModule {
  instanceId: string;
  moduleId: RosModuleId;
  label: string;
  parentLink: string; // 'base_link' or another module's linkName
  linkName: string;
  jointName: string;
  jointType: RosJointType;
  jointAxis: RosAxis;
  jointLower: number;
  jointUpper: number;
  jointEffortNm: number;
  jointVelocity: number;
  // Offset relative to parentLink in ROS REP-103 mm (+X fwd, +Y left, +Z up)
  poseMm: {
    x: number;
    y: number;
    z: number;
    rollDeg: number;
    pitchDeg: number;
    yawDeg: number;
  };
  scale: number;
  massKgOverride?: number;
  enabled: boolean;
}

export const ROS_LOCOMOTION_META: Record<
  RosLocomotionType,
  {
    id: RosLocomotionType;
    label: string;
    shortLabel: string;
    rosController: string;
    tagline: string;
    holonomic: boolean;
    minContacts: number;
  }
> = {
  differential_4wd: {
    id: 'differential_4wd',
    label: '4WD Differential Skid',
    shortLabel: '4WD Diff',
    rosController: 'diff_drive_controller',
    tagline: 'Independent left/right wheel velocity control with zero-radius spot turn.',
    holonomic: false,
    minContacts: 2,
  },
  rocker_bogie_6wd: {
    id: 'rocker_bogie_6wd',
    label: '6WD Rocker-Bogie',
    shortLabel: '6WD Bogie',
    rosController: 'diff_drive_controller (6-wheel)',
    tagline: 'Triple-axle articulated bogie drive for high-torque steep terrain climbing.',
    holonomic: false,
    minContacts: 4,
  },
  ackermann_steer: {
    id: 'ackermann_steer',
    label: 'Ackermann Front-Steer',
    shortLabel: 'Ackermann',
    rosController: 'ackermann_steering_controller',
    tagline: 'Automotive front steering kinematics with smooth minimum turn radius & low tire scrub.',
    holonomic: false,
    minContacts: 3,
  },
  omni_mecanum: {
    id: 'omni_mecanum',
    label: 'Omni / Mecanum Holonomic',
    shortLabel: 'Omni X/Y',
    rosController: 'mecanum_drive_controller',
    tagline: 'Full 3-DOF planar motion (vx, vy strafe, omega yaw) using 45° roller wheels.',
    holonomic: true,
    minContacts: 4,
  },
  tracked_skid: {
    id: 'tracked_skid',
    label: 'Tracked Caterpillar Skid',
    shortLabel: 'Tracked',
    rosController: 'diff_drive_controller (tracked)',
    tagline: 'High-contact-patch tank treads delivering maximum traction on soft mud & 30° slopes.',
    holonomic: false,
    minContacts: 2,
  },
  quadruped_walker: {
    id: 'quadruped_walker',
    label: 'Quadruped Articulated Walker',
    shortLabel: 'Quadruped',
    rosController: 'joint_trajectory_controller (trot gait)',
    tagline: '4× 2-DOF hip/knee walking legs stepping cleanly over row ridges and rocks.',
    holonomic: true,
    minContacts: 3,
  },
  marine_catamaran: {
    id: 'marine_catamaran',
    label: 'Twin-Hull Vector USV',
    shortLabel: 'USV Boat',
    rosController: 'usv_thruster_controller',
    tagline: 'Hydrodynamic catamaran displacement hulls driven by differential stern thrusters.',
    holonomic: false,
    minContacts: 2,
  },
};

export const ROS_MODULE_CATALOG: Record<RosModuleId, RosModuleSpec> = {
  wheel_hub_75: {
    id: 'wheel_hub_75',
    partNumber: 'ROS-DRV-W75',
    name: '75mm Brushless Hub Wheel',
    shortName: '75mm Hub Wheel',
    category: 'Drivetrain',
    unitPriceUsd: 42,
    stockQty: 48,
    massKg: 0.22,
    sizeMm: { x: 75, y: 26, z: 75 },
    defaultJointType: 'continuous',
    defaultAxis: 'y',
    defaultLimits: { lower: -3.14, upper: 3.14, effortNm: 3.2, velocity: 18 },
    powerDrawW: 6,
    isGroundContact: true,
    isDriveActuator: true,
    wheelRadiusMm: 37.5,
    contactRadiusMm: 22,
    maxTorqueNm: 3.2,
    frictionMu: 0.86,
    defaultColorHex: '#1e293b',
    geometryKind: 'wheel',
    description: 'Direct-drive brushless in-hub agricultural wheel with encoder feedback.',
  },
  wheel_mud_110: {
    id: 'wheel_mud_110',
    partNumber: 'ROS-DRV-W110',
    name: '110mm Heavy Planetary Mud Wheel',
    shortName: '110mm Mud Wheel',
    category: 'Drivetrain',
    unitPriceUsd: 68,
    stockQty: 32,
    massKg: 0.44,
    sizeMm: { x: 110, y: 42, z: 110 },
    defaultJointType: 'continuous',
    defaultAxis: 'y',
    defaultLimits: { lower: -3.14, upper: 3.14, effortNm: 6.4, velocity: 12 },
    powerDrawW: 9,
    isGroundContact: true,
    isDriveActuator: true,
    wheelRadiusMm: 55,
    contactRadiusMm: 32,
    maxTorqueNm: 6.4,
    frictionMu: 0.94,
    defaultColorHex: '#0f172a',
    geometryKind: 'wheel',
    description: 'High-torque geared agricultural lug tire for heavy cargo and steep berms.',
  },
  wheel_mecanum_80: {
    id: 'wheel_mecanum_80',
    partNumber: 'ROS-DRV-MEC80',
    name: '80mm Omni Mecanum Roller Wheel',
    shortName: 'Mecanum Wheel',
    category: 'Drivetrain',
    unitPriceUsd: 58,
    stockQty: 26,
    massKg: 0.31,
    sizeMm: { x: 80, y: 34, z: 80 },
    defaultJointType: 'continuous',
    defaultAxis: 'y',
    defaultLimits: { lower: -3.14, upper: 3.14, effortNm: 3.0, velocity: 16 },
    powerDrawW: 7,
    isGroundContact: true,
    isDriveActuator: true,
    wheelRadiusMm: 40,
    contactRadiusMm: 24,
    maxTorqueNm: 3.0,
    frictionMu: 0.74,
    defaultColorHex: '#0284c7',
    geometryKind: 'mecanum',
    description: '45° angled peripheral rollers enabling sideways holonomic strafe under /cmd_vel linear.y.',
  },
  track_pod_280: {
    id: 'track_pod_280',
    partNumber: 'ROS-DRV-TRK',
    name: 'Tracked Caterpillar Bogie Pod',
    shortName: 'Track Pod',
    category: 'Drivetrain',
    unitPriceUsd: 165,
    stockQty: 14,
    massKg: 0.86,
    sizeMm: { x: 260, y: 54, z: 84 },
    defaultJointType: 'fixed',
    defaultAxis: 'y',
    defaultLimits: { lower: -0.3, upper: 0.3, effortNm: 14, velocity: 8 },
    powerDrawW: 16,
    isGroundContact: true,
    isDriveActuator: true,
    wheelRadiusMm: 42,
    contactRadiusMm: 95,
    maxTorqueNm: 11.5,
    frictionMu: 1.08,
    defaultColorHex: '#334155',
    geometryKind: 'track_pod',
    description: 'Reinforced rubber belt bogie pod reducing soil compaction by 62% on wet loam.',
  },
  leg_quadruped_2dof: {
    id: 'leg_quadruped_2dof',
    partNumber: 'ROS-DRV-LEG2',
    name: '2-DOF Articulated Quadruped Leg',
    shortName: 'Walker Leg',
    category: 'Drivetrain',
    unitPriceUsd: 148,
    stockQty: 18,
    massKg: 0.36,
    sizeMm: { x: 52, y: 42, z: 148 },
    defaultJointType: 'revolute',
    defaultAxis: 'y',
    defaultLimits: { lower: -0.9, upper: 0.9, effortNm: 8.5, velocity: 7 },
    powerDrawW: 11,
    isGroundContact: true,
    isDriveActuator: true,
    wheelRadiusMm: 65,
    contactRadiusMm: 22,
    maxTorqueNm: 7.2,
    frictionMu: 0.9,
    defaultColorHex: '#f59e0b',
    geometryKind: 'quad_leg',
    description: 'Cycloidal actuator hip + compliant knee linkage supporting dynamic trotting gaits.',
  },
  pontoon_catamaran: {
    id: 'pontoon_catamaran',
    partNumber: 'ROS-USV-PONT',
    name: 'HDPE Catamaran Pontoon Hull',
    shortName: 'Pontoon Hull',
    category: 'Drivetrain',
    unitPriceUsd: 120,
    stockQty: 12,
    massKg: 0.56,
    sizeMm: { x: 480, y: 92, z: 92 },
    defaultJointType: 'fixed',
    defaultAxis: 'x',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    isGroundContact: true,
    isMarine: true,
    contactRadiusMm: 140,
    frictionMu: 0.55,
    defaultColorHex: '#0ea5e9',
    geometryKind: 'pontoon',
    description: 'Self-righting displacement catamaran float with hydro-rub strake.',
  },
  thruster_azimuth: {
    id: 'thruster_azimuth',
    partNumber: 'ROS-USV-THR',
    name: '24V Shrouded Vector Thruster',
    shortName: 'Water Thruster',
    category: 'Drivetrain',
    unitPriceUsd: 89,
    stockQty: 20,
    massKg: 0.24,
    sizeMm: { x: 76, y: 58, z: 58 },
    defaultJointType: 'continuous',
    defaultAxis: 'x',
    defaultLimits: { lower: -3.14, upper: 3.14, effortNm: 4.5, velocity: 40 },
    powerDrawW: 18,
    isDriveActuator: true,
    isMarine: true,
    wheelRadiusMm: 45,
    maxTorqueNm: 4.5,
    defaultColorHex: '#06b6d4',
    geometryKind: 'thruster',
    description: 'Anti-fouling Kort-nozzle marine thruster with bidirectional ESC thrust vectoring.',
  },
  chassis_rail_300: {
    id: 'chassis_rail_300',
    partNumber: 'ROS-STR-R300',
    name: '20×40 Extruded Aluminum Frame Rail',
    shortName: 'Alloy Frame Rail',
    category: 'Structure',
    unitPriceUsd: 24,
    stockQty: 90,
    massKg: 0.28,
    sizeMm: { x: 320, y: 40, z: 24 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    defaultColorHex: '#94a3b8',
    geometryKind: 'rail',
    description: 'T-slot modular aluminum structural spine with M5 mounting channels.',
  },
  arch_gantry_straddle: {
    id: 'arch_gantry_straddle',
    partNumber: 'ROS-STR-ARCH',
    name: '45° High-Clearance Arch Gantry',
    shortName: 'Arch Gantry',
    category: 'Structure',
    unitPriceUsd: 78,
    stockQty: 25,
    massKg: 0.36,
    sizeMm: { x: 160, y: 205, z: 120 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    defaultColorHex: '#9c5e34',
    geometryKind: 'arch',
    description: 'Straddle frame elevating upper decks cleanly above delicate crop seedlings.',
  },
  armored_deck_plate: {
    id: 'armored_deck_plate',
    partNumber: 'ROS-STR-DECK',
    name: 'CNC Structural Mounting Deck',
    shortName: 'Mounting Deck',
    category: 'Structure',
    unitPriceUsd: 52,
    stockQty: 40,
    massKg: 0.32,
    sizeMm: { x: 280, y: 170, z: 22 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    defaultColorHex: '#475569',
    geometryKind: 'plate',
    description: 'Drilled optical-breadboard equipment deck for arbitrary sensor & arm attachment.',
  },
  mast_tube_200: {
    id: 'mast_tube_200',
    partNumber: 'ROS-STR-MAST',
    name: 'Telescoping Carbon Mast (Prismatic)',
    shortName: 'Carbon Mast',
    category: 'Structure',
    unitPriceUsd: 46,
    stockQty: 34,
    massKg: 0.14,
    sizeMm: { x: 32, y: 32, z: 175 },
    defaultJointType: 'prismatic',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0.14, effortNm: 18, velocity: 0.25 },
    powerDrawW: 2,
    defaultColorHex: '#1e293b',
    geometryKind: 'mast',
    description: 'Linear-actuated carbon sensor pole elevating LiDAR/GNSS payloads.',
  },
  battery_3s_10ah: {
    id: 'battery_3s_10ah',
    partNumber: 'ROS-PWR-3S10',
    name: '10Ah 3S LiPo Battery Bank (111Wh)',
    shortName: '10Ah 3S Pack',
    category: 'Power & Compute',
    unitPriceUsd: 84,
    stockQty: 28,
    massKg: 0.31,
    sizeMm: { x: 118, y: 68, z: 36 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    batteryWh: 111,
    defaultColorHex: '#10b981',
    geometryKind: 'battery',
    description: 'Balanced high-discharge battery brick; shifting placement tunes Center of Mass.',
  },
  battery_4s_15ah: {
    id: 'battery_4s_15ah',
    partNumber: 'ROS-PWR-4S15',
    name: '15Ah 4S Endurance Pack (222Wh)',
    shortName: '15Ah 4S Pack',
    category: 'Power & Compute',
    unitPriceUsd: 145,
    stockQty: 19,
    massKg: 0.465,
    sizeMm: { x: 138, y: 78, z: 46 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0,
    batteryWh: 222,
    defaultColorHex: '#059669',
    geometryKind: 'battery',
    description: 'Heavy endurance power module doubling autonomous range at higher inertia.',
  },
  jetson_orin_stack: {
    id: 'jetson_orin_stack',
    partNumber: 'ROS-CMP-ORIN',
    name: 'Jetson Orin ROS2 Compute + ESC Stack',
    shortName: 'ROS2 Compute',
    category: 'Power & Compute',
    unitPriceUsd: 389,
    stockQty: 11,
    massKg: 0.26,
    sizeMm: { x: 108, y: 84, z: 32 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 16,
    defaultColorHex: '#334155',
    geometryKind: 'compute',
    description: 'Finned aluminum ROS 2 Humble onboard flight controller & CAN-FD motor bridge.',
  },
  solar_canopy_24w: {
    id: 'solar_canopy_24w',
    partNumber: 'ROS-PWR-SOL24',
    name: '24W Monocrystalline Solar Wing',
    shortName: '24W Solar Wing',
    category: 'Power & Compute',
    unitPriceUsd: 94,
    stockQty: 22,
    massKg: 0.38,
    sizeMm: { x: 260, y: 220, z: 14 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: -18,
    defaultColorHex: '#0f294a',
    geometryKind: 'solar',
    description: 'Trickle-charging PV canopy extending field endurance on sunny shifts.',
  },
  lidar_360_puck: {
    id: 'lidar_360_puck',
    partNumber: 'ROS-SNS-LID360',
    name: '360° 16-Beam LiDAR Puck (/scan)',
    shortName: '360° LiDAR',
    category: 'Perception',
    unitPriceUsd: 245,
    stockQty: 15,
    massKg: 0.19,
    sizeMm: { x: 56, y: 56, z: 42 },
    defaultJointType: 'continuous',
    defaultAxis: 'z',
    defaultLimits: { lower: -3.14, upper: 3.14, effortNm: 0.4, velocity: 12 },
    powerDrawW: 10,
    defaultColorHex: '#0ea5e9',
    geometryKind: 'lidar',
    description: 'Rotating optical ToF laser scanner publishing 3D point clouds for Nav2 SLAM.',
  },
  stereo_depth_cam: {
    id: 'stereo_depth_cam',
    partNumber: 'ROS-SNS-RGBD',
    name: 'Stereo RGB-D Camera (/camera/depth)',
    shortName: 'Stereo RGB-D',
    category: 'Perception',
    unitPriceUsd: 168,
    stockQty: 24,
    massKg: 0.14,
    sizeMm: { x: 42, y: 92, z: 32 },
    defaultJointType: 'revolute',
    defaultAxis: 'y',
    defaultLimits: { lower: -0.75, upper: 0.75, effortNm: 1.2, velocity: 4 },
    powerDrawW: 7,
    defaultColorHex: '#38bdf8',
    geometryKind: 'camera',
    description: 'Wide-baseline global-shutter stereo vision pod on pitching servo mount.',
  },
  rtk_gnss_dome: {
    id: 'rtk_gnss_dome',
    partNumber: 'ROS-SNS-RTK',
    name: 'Dual-Band RTK-GNSS + 9-DOF IMU (/fix)',
    shortName: 'RTK-GNSS Dome',
    category: 'Perception',
    unitPriceUsd: 195,
    stockQty: 16,
    massKg: 0.12,
    sizeMm: { x: 52, y: 52, z: 24 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 4,
    defaultColorHex: '#e2e8f0',
    geometryKind: 'gnss',
    description: 'Centimeter-grade helical GNSS receiver with integrated EKF inertial fusion.',
  },
  mmwave_radar_bar: {
    id: 'mmwave_radar_bar',
    partNumber: 'ROS-SNS-RADAR',
    name: '24 GHz mmWave Radar Bar (/radar)',
    shortName: 'mmWave Radar',
    category: 'Perception',
    unitPriceUsd: 132,
    stockQty: 18,
    massKg: 0.17,
    sizeMm: { x: 32, y: 128, z: 28 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 8,
    defaultColorHex: '#6366f1',
    geometryKind: 'radar',
    description: 'Dust- and foliage-penetrating millimeter-wave obstacle & rodent detector.',
  },
  turret_pan_laser: {
    id: 'turret_pan_laser',
    partNumber: 'ROS-ACT-TURRET',
    name: '2-DOF Servo Weeding Turret',
    shortName: 'Weeding Turret',
    category: 'Actuators & Payload',
    unitPriceUsd: 215,
    stockQty: 12,
    massKg: 0.29,
    sizeMm: { x: 88, y: 66, z: 68 },
    defaultJointType: 'revolute',
    defaultAxis: 'z',
    defaultLimits: { lower: -2.0, upper: 2.0, effortNm: 2.4, velocity: 5 },
    powerDrawW: 36,
    defaultColorHex: '#f59e0b',
    geometryKind: 'turret',
    description: 'High-speed pan/yaw targeted weed intervention module (Flame / Laser / Grinder).',
  },
  robot_arm_link: {
    id: 'robot_arm_link',
    partNumber: 'ROS-ACT-ARM',
    name: 'Revolute Manipulator Arm Link',
    shortName: 'Robotic Arm',
    category: 'Actuators & Payload',
    unitPriceUsd: 128,
    stockQty: 22,
    massKg: 0.34,
    sizeMm: { x: 145, y: 36, z: 38 },
    defaultJointType: 'revolute',
    defaultAxis: 'y',
    defaultLimits: { lower: -1.6, upper: 1.6, effortNm: 9.0, velocity: 3.5 },
    powerDrawW: 24,
    defaultColorHex: '#fb923c',
    geometryKind: 'arm_link',
    description: 'Chainable articulated manipulator boom; mount sensors or grippers onto its child link.',
  },
  gripper_tine_scoop: {
    id: 'gripper_tine_scoop',
    partNumber: 'ROS-ACT-SCOOP',
    name: 'Servo Deflector Scoop / Gripper',
    shortName: 'Tine Scoop',
    category: 'Actuators & Payload',
    unitPriceUsd: 74,
    stockQty: 30,
    massKg: 0.24,
    sizeMm: { x: 82, y: 164, z: 36 },
    defaultJointType: 'revolute',
    defaultAxis: 'y',
    defaultLimits: { lower: -0.65, upper: 0.65, effortNm: 6.5, velocity: 4 },
    powerDrawW: 16,
    defaultColorHex: '#10b981',
    geometryKind: 'scoop',
    description: 'Front-actuated mechanical rake & humane deterrent scoop.',
  },
  cargo_hopper_bin: {
    id: 'cargo_hopper_bin',
    partNumber: 'ROS-ACT-CARGO',
    name: 'Modular Load-Cell Cargo / Feed Hopper',
    shortName: 'Cargo Hopper',
    category: 'Actuators & Payload',
    unitPriceUsd: 112,
    stockQty: 15,
    massKg: 0.58,
    sizeMm: { x: 210, y: 180, z: 110 },
    defaultJointType: 'fixed',
    defaultAxis: 'y',
    defaultLimits: { lower: -0.4, upper: 0.4, effortNm: 14, velocity: 1.5 },
    powerDrawW: 14,
    defaultColorHex: '#d97706',
    geometryKind: 'hopper',
    description: 'Heavy-duty payload cradle with strain-gauge weight sensing & tilt dump joint.',
  },
  esp32_s3_mcu: {
    id: 'esp32_s3_mcu',
    partNumber: 'ROS-IC-ESP32',
    name: 'ESP32-S3 Dual-Core MCU & Wi-Fi/BLE Controller',
    shortName: 'ESP32-S3 MCU',
    category: 'Electronics & ICs',
    unitPriceUsd: 18,
    stockQty: 85,
    massKg: 0.035,
    sizeMm: { x: 58, y: 32, z: 12 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.8,
    defaultColorHex: '#0f766e',
    geometryKind: 'mcu_board',
    electronicsMeta: {
      group: 'MCU & AI Compute',
      chipPart: 'ESP32-S3-WROOM-1',
      packageType: 'QFN-56 + PCB Shield',
      supplyVoltage: '3.3V',
      railDrawMa: 520,
      busProtocols: ['I2C', 'SPI', 'UART', 'PWM'],
      clockLabel: '240 MHz LX7',
      maxJunctionC: 105,
      thermalResistanceCPerW: 18,
      pinBanks: [
        { side: 'L', pins: ['3V3', 'EN', 'IO4/SDA', 'IO5/SCL', 'IO12/MOSI', 'GND'] },
        { side: 'R', pins: ['5V_IN', 'TX0', 'RX0', 'IO18/PWM0', 'IO19/PWM1', 'GND'] },
      ],
    },
    description: 'Dual-core 240 MHz microcontroller with vector AI instructions, Wi-Fi/BLE, and 2× hardware I2C/SPI telemetry buses.',
  },
  stm32h7_rt_mcu: {
    id: 'stm32h7_rt_mcu',
    partNumber: 'ROS-IC-STM32',
    name: 'STM32H743 Real-Time Safety & CAN-FD MCU',
    shortName: 'STM32H7 MCU',
    category: 'Electronics & ICs',
    unitPriceUsd: 34,
    stockQty: 54,
    massKg: 0.048,
    sizeMm: { x: 66, y: 46, z: 14 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 2.4,
    defaultColorHex: '#1d4ed8',
    geometryKind: 'mcu_board',
    electronicsMeta: {
      group: 'MCU & AI Compute',
      chipPart: 'STM32H743VIT6',
      packageType: 'LQFP-100',
      supplyVoltage: '3.3V',
      railDrawMa: 680,
      busProtocols: ['CAN-FD', 'SPI', 'I2C', 'UART', 'PWM'],
      clockLabel: '480 MHz Cortex-M7',
      maxJunctionC: 105,
      thermalResistanceCPerW: 15,
      pinBanks: [
        { side: 'L', pins: ['VDD_3V3', 'PD0/CAN1_RX', 'PD1/CAN1_TX', 'PB6/I2C1_SCL', 'PB7/I2C1_SDA', 'VSS'] },
        { side: 'R', pins: ['ESTOP_IN', 'PA5/SPI1_SCK', 'PA6/MISO', 'PA7/MOSI', 'TIM1_CH1/PWM', 'VBAT'] },
      ],
    },
    description: '480 MHz Cortex-M7 real-time safety controller running 1 kHz closed-loop wheel PID, E-stop watchdog, and dual CAN-FD buses.',
  },
  rp2040_pio_io: {
    id: 'rp2040_pio_io',
    partNumber: 'ROS-IC-RP2040',
    name: 'RP2040 PIO Quadrature Encoder & Servo IC',
    shortName: 'RP2040 PIO IC',
    category: 'Electronics & ICs',
    unitPriceUsd: 14,
    stockQty: 96,
    massKg: 0.024,
    sizeMm: { x: 52, y: 24, z: 10 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0.9,
    defaultColorHex: '#15803d',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'MCU & AI Compute',
      chipPart: 'RP2040',
      packageType: 'QFN-56',
      supplyVoltage: '3.3V',
      railDrawMa: 260,
      busProtocols: ['SPI', 'I2C', 'UART', 'PWM'],
      i2cAddress: '0x2A',
      clockLabel: '133 MHz Dual M0+',
      maxJunctionC: 95,
      thermalResistanceCPerW: 21,
      pinBanks: [
        { side: 'L', pins: ['3V3_OUT', 'GP0/ENC_A0', 'GP1/ENC_B0', 'GP2/ENC_A1', 'GP3/ENC_B1', 'GND'] },
        { side: 'R', pins: ['VSYS_5V', 'GP16/SPI_RX', 'GP18/SCK', 'GP19/TX', 'GP20/SERVO', 'RUN'] },
      ],
    },
    description: '8-state-machine deterministic PIO co-processor decoding high-RPM wheel quadrature encoders with zero CPU jitter.',
  },
  hailo8_npu_hat: {
    id: 'hailo8_npu_hat',
    partNumber: 'ROS-IC-HAILO8',
    name: 'Hailo-8 26 TOPS Edge AI Vision NPU Module',
    shortName: 'Hailo-8 NPU',
    category: 'Electronics & ICs',
    unitPriceUsd: 189,
    stockQty: 14,
    massKg: 0.068,
    sizeMm: { x: 76, y: 52, z: 18 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 5.5,
    defaultColorHex: '#0284c7',
    geometryKind: 'mcu_board',
    electronicsMeta: {
      group: 'MCU & AI Compute',
      chipPart: 'Hailo-8 M.2 Key-M',
      packageType: 'BGA-324 + Finned Sink',
      supplyVoltage: '5V',
      railDrawMa: 1100,
      busProtocols: ['USB3/PCIe', 'I2C'],
      clockLabel: '26 TOPS INT8',
      maxJunctionC: 100,
      thermalResistanceCPerW: 9,
      pinBanks: [
        { side: 'L', pins: ['PCIe_TX0+', 'PCIe_TX0-', 'PCIe_RX0+', 'PCIe_RX0-', 'REFCLK+', 'GND'] },
        { side: 'R', pins: ['3V3_AUX', '5V_VREG', 'I2C_SDA', 'I2C_SCL', 'NPU_IRQ', 'THERM_TRIP'] },
      ],
    },
    description: 'Dedicated 26 TOPS neural accelerator running real-time YOLOv8 weed segmentation at 60 FPS under 5.5 W thermal envelope.',
  },
  tmc2209_stepper_drv: {
    id: 'tmc2209_stepper_drv',
    partNumber: 'ROS-IC-TMC2209',
    name: 'TMC2209 / FOC Dual Stepper & BLDC Driver IC',
    shortName: 'TMC2209 Driver',
    category: 'Electronics & ICs',
    unitPriceUsd: 29,
    stockQty: 62,
    massKg: 0.056,
    sizeMm: { x: 64, y: 44, z: 20 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 6.2,
    defaultColorHex: '#b45309',
    geometryKind: 'power_ic',
    electronicsMeta: {
      group: 'Motor & PWM ICs',
      chipPart: 'TMC2209-LA + DRV8323',
      packageType: 'QFN-28 + Heat Spreader',
      supplyVoltage: '24V',
      railDrawMa: 260,
      busProtocols: ['UART', 'CAN-FD', 'PWM'],
      clockLabel: '256-µStep StealthChop',
      maxJunctionC: 125,
      thermalResistanceCPerW: 11,
      pinBanks: [
        { side: 'L', pins: ['VM_24V', 'OA1_PHASE', 'OA2_PHASE', 'OB1_PHASE', 'OB2_PHASE', 'PGND'] },
        { side: 'R', pins: ['VIO_3V3', 'STEP', 'DIR', 'PDN_UART', 'DIAG_STALL', 'ENN'] },
      ],
    },
    description: 'High-efficiency gantry & wheel motor stage featuring StallGuard sensorless torque feedback and silent 256-microstepping.',
  },
  pca9685_pwm_mux: {
    id: 'pca9685_pwm_mux',
    partNumber: 'ROS-IC-PCA9685',
    name: 'PCA9685 16-Channel 12-Bit I2C Servo/MOSFET IC',
    shortName: 'PCA9685 PWM IC',
    category: 'Electronics & ICs',
    unitPriceUsd: 16,
    stockQty: 74,
    massKg: 0.032,
    sizeMm: { x: 62, y: 28, z: 12 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.4,
    defaultColorHex: '#7c3aed',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'Motor & PWM ICs',
      chipPart: 'NXP PCA9685PW',
      packageType: 'TSSOP-28',
      supplyVoltage: '5V',
      railDrawMa: 280,
      busProtocols: ['I2C', 'PWM'],
      i2cAddress: '0x40',
      clockLabel: '25 MHz / 1.5 kHz PWM',
      maxJunctionC: 115,
      thermalResistanceCPerW: 22,
      pinBanks: [
        { side: 'L', pins: ['VCC_3V3', 'SDA', 'SCL', 'OE_BAR', 'V+_SERVO_5V', 'GND'] },
        { side: 'R', pins: ['PWM0_TURRET', 'PWM1_PITCH', 'PWM2_LASER', 'PWM3_SCOOP', 'PWM4_VALVE', 'PWM15'] },
      ],
    },
    description: '16-channel hardware PWM expander offloading turret servos, laser shutter MOSFETs, and solenoid triggers over a single 2-wire I2C bus.',
  },
  bq25792_bms_pmic: {
    id: 'bq25792_bms_pmic',
    partNumber: 'ROS-IC-BQBMS',
    name: 'TI BQ25792 Smart BMS & 5V/12V Buck-Boost PMIC',
    shortName: 'BQ25792 PMIC',
    category: 'Electronics & ICs',
    unitPriceUsd: 28,
    stockQty: 44,
    massKg: 0.062,
    sizeMm: { x: 72, y: 48, z: 18 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.1,
    defaultColorHex: '#059669',
    geometryKind: 'power_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'TI BQ25792RQMR',
      packageType: 'WQFN-29',
      supplyVoltage: '12–24V',
      railDrawMa: 85,
      busProtocols: ['I2C'],
      i2cAddress: '0x6B',
      clockLabel: '1.5 MHz Buck-Boost',
      maxJunctionC: 125,
      thermalResistanceCPerW: 10,
      pinBanks: [
        { side: 'L', pins: ['VAC_SOLAR', 'VBAT_4S', 'SW1', 'SW2', 'CELL_BAL', 'PGND'] },
        { side: 'R', pins: ['REGN_5V', 'SYS_12V', 'SDA', 'SCL', 'INT_FAULT', 'CE_CHG'] },
      ],
    },
    description: '4-switch buck-boost solar MPPT & LiPo cell-balancing PMIC regulating clean 5V logic and 12V actuator rails across battery sag.',
  },
  ina226_power_mon: {
    id: 'ina226_power_mon',
    partNumber: 'ROS-IC-INA226',
    name: 'TI INA226 36V High-Side Current/Power Sensor IC',
    shortName: 'INA226 Monitor',
    category: 'Electronics & ICs',
    unitPriceUsd: 12,
    stockQty: 110,
    massKg: 0.022,
    sizeMm: { x: 42, y: 26, z: 10 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0.3,
    defaultColorHex: '#0d9488',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'TI INA226AIDGSR',
      packageType: 'VSSOP-10',
      supplyVoltage: '3.3V',
      railDrawMa: 25,
      busProtocols: ['I2C'],
      i2cAddress: '0x44',
      clockLabel: '16-Bit 1.1 ms ADC',
      maxJunctionC: 125,
      thermalResistanceCPerW: 26,
      pinBanks: [
        { side: 'L', pins: ['IN+_SHUNT', 'IN-_SHUNT', 'VBUS_36V', 'ALERT', 'GND'] },
        { side: 'R', pins: ['VS_3V3', 'SDA', 'SCL', 'A0', 'A1'] },
      ],
    },
    description: 'Precision 16-bit bidirectional shunt monitor tracking motor stall spikes, laser firing current, and net battery coulomb burn.',
  },
  bno085_imu_ic: {
    id: 'bno085_imu_ic',
    partNumber: 'ROS-IC-BNO085',
    name: 'Bosch BNO085 9-DOF Quaternion Fusion IMU IC',
    shortName: 'BNO085 IMU IC',
    category: 'Electronics & ICs',
    unitPriceUsd: 24,
    stockQty: 58,
    massKg: 0.018,
    sizeMm: { x: 34, y: 26, z: 9 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0.4,
    defaultColorHex: '#2563eb',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'Sensor & RF ICs',
      chipPart: 'CEVA / Bosch BNO085',
      packageType: 'LGA-28 SiP',
      supplyVoltage: '3.3V',
      railDrawMa: 35,
      busProtocols: ['I2C', 'SPI', 'UART'],
      i2cAddress: '0x4A',
      clockLabel: '400 Hz AHRS Fusion',
      maxJunctionC: 85,
      thermalResistanceCPerW: 28,
      pinBanks: [
        { side: 'L', pins: ['VDD_3V3', 'VDDIO', 'SDA/MISO', 'SCL/SCK', 'CS_BAR', 'GND'] },
        { side: 'R', pins: ['PS0', 'PS1', 'H_INTN', 'RSTN', 'BOOTN', 'CLKSEL'] },
      ],
    },
    description: 'Integrated accelerometer, gyroscope, and magnetometer with onboard ARM Cortex-M0+ delivering drift-free /imu/data quaternions.',
  },
  sx1262_lora_rf: {
    id: 'sx1262_lora_rf',
    partNumber: 'ROS-IC-LORA',
    name: 'SX1262 915MHz LoRa + SN65HVD230 CAN Transceiver',
    shortName: 'SX1262 LoRa/CAN',
    category: 'Electronics & ICs',
    unitPriceUsd: 31,
    stockQty: 42,
    massKg: 0.044,
    sizeMm: { x: 60, y: 38, z: 26 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.5,
    defaultColorHex: '#4f46e5',
    geometryKind: 'rf_transceiver',
    electronicsMeta: {
      group: 'Sensor & RF ICs',
      chipPart: 'Semtech SX1262 + SN65HVD230',
      packageType: 'QFN-24 + SMA RF',
      supplyVoltage: '3.3V',
      railDrawMa: 140,
      busProtocols: ['SPI', 'CAN-FD', 'RF-915MHz'],
      clockLabel: '+22 dBm Sub-GHz',
      maxJunctionC: 85,
      thermalResistanceCPerW: 19,
      pinBanks: [
        { side: 'L', pins: ['VCC_3V3', 'NSS', 'SCK', 'MOSI', 'MISO', 'DIO1_IRQ'] },
        { side: 'R', pins: ['RF_SMA', 'CANH', 'CANL', 'CAN_TXD', 'CAN_RXD', 'GND'] },
      ],
    },
    description: '5 km sub-GHz farm mesh telemetry link paired with isolated differential CAN-FD bus physical transceiver.',
  },
  soil_npk_probe: {
    id: 'soil_npk_probe',
    partNumber: 'ROS-SNS-NPK',
    name: 'Servo Soil NPK, Moisture & EC Probe',
    shortName: 'Soil NPK Probe',
    category: 'Perception',
    unitPriceUsd: 86,
    stockQty: 21,
    massKg: 0.21,
    sizeMm: { x: 46, y: 42, z: 120 },
    defaultJointType: 'prismatic',
    defaultAxis: 'z',
    defaultLimits: { lower: -0.07, upper: 0.04, effortNm: 12, velocity: 0.15 },
    powerDrawW: 3.5,
    defaultColorHex: '#0891b2',
    geometryKind: 'soil_probe',
    description: 'Linear-actuated 316L stainless 3-prong soil chemistry probe publishing RS485 Modbus moisture, pH, and NPK telemetry.',
  },
  led_uv_array: {
    id: 'led_uv_array',
    partNumber: 'ROS-ACT-UVLED',
    name: 'High-CRI + 365nm UV Canopy Illumination Bar',
    shortName: 'Vision LED Bar',
    category: 'Actuators & Payload',
    unitPriceUsd: 49,
    stockQty: 36,
    massKg: 0.13,
    sizeMm: { x: 34, y: 146, z: 22 },
    defaultJointType: 'fixed',
    defaultAxis: 'y',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 12,
    defaultColorHex: '#f8fafc',
    geometryKind: 'light_bar',
    description: 'Constant-current PWM optical fill bar eliminating shadow artifacts for high-accuracy OpenCV weed segmentation.',
  },
  mppt_solar_ctrl: {
    id: 'mppt_solar_ctrl',
    partNumber: 'ROS-ELC-MPPT',
    name: '48V/24V 20A MPPT Solar Charge Controller',
    shortName: 'MPPT Solar Ctrl',
    category: 'Electronics & ICs',
    unitPriceUsd: 54,
    stockQty: 27,
    massKg: 0.088,
    sizeMm: { x: 82, y: 54, z: 22 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: -6,
    defaultColorHex: '#0284c7',
    geometryKind: 'power_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'TI BQ24650 + STM32G4 MPPT',
      packageType: 'QFN-16 + Finned Alloy Case',
      supplyVoltage: '12–24V',
      railDrawMa: 65,
      busProtocols: ['CAN-FD', 'I2C'],
      i2cAddress: '0x52',
      clockLabel: '98.4% Peak MPPT Track',
      maxJunctionC: 115,
      thermalResistanceCPerW: 9,
      pinBanks: [
        { side: 'L', pins: ['PV_IN+', 'PV_IN-', 'BAT_24V+', 'BAT_GND', 'TEMP_NTC', 'SHUNT'] },
        { side: 'R', pins: ['LOAD_OUT+', 'CANH', 'CANL', 'I2C_SDA', 'I2C_SCL', 'FAULT_LED'] },
      ],
    },
    description: 'Maximum power point tracking solar regulator harvesting up to 20A from rover roof PV wings straight to 12V/24V/48V battery packs.',
  },
  pdu_fuse_block: {
    id: 'pdu_fuse_block',
    partNumber: 'ROS-ELC-PDU40',
    name: '6-Ch 40A Smart Blade Fuse & eFuse PDU',
    shortName: '40A Smart PDU',
    category: 'Electronics & ICs',
    unitPriceUsd: 46,
    stockQty: 38,
    massKg: 0.095,
    sizeMm: { x: 88, y: 58, z: 22 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0.8,
    defaultColorHex: '#d97706',
    geometryKind: 'power_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'Infineon PROFET + 6× ATO',
      packageType: 'Busbar PCB + XT90',
      supplyVoltage: '24V',
      railDrawMa: 45,
      busProtocols: ['CAN-FD', 'I2C'],
      i2cAddress: '0x48',
      clockLabel: '40A Busbar · <1.2mΩ',
      maxJunctionC: 125,
      thermalResistanceCPerW: 8,
      pinBanks: [
        { side: 'L', pins: ['MAIN_VBAT+', 'CH1_ESC_25A', 'CH2_LASER_15A', 'CH3_AUX_10A', 'CH4_BUCK_10A', 'PGND'] },
        { side: 'R', pins: ['ESTOP_COIL', 'EFUSE_TRIP', 'CANH', 'CANL', 'SDA', 'SCL'] },
      ],
    },
    description: 'Heavy copper 2oz power distribution board with XT90 battery feed, 6 individually fused high-side channels, and hardware short-circuit trip.',
  },
  dcdc_buck_24_5: {
    id: 'dcdc_buck_24_5',
    partNumber: 'ROS-ELC-BUCK15',
    name: 'Isolated 24V→12V/5V 15A DC-DC Buck Stage',
    shortName: '15A DC-DC Buck',
    category: 'Electronics & ICs',
    unitPriceUsd: 38,
    stockQty: 51,
    massKg: 0.074,
    sizeMm: { x: 74, y: 48, z: 20 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.4,
    defaultColorHex: '#059669',
    geometryKind: 'power_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'LTC3891 Dual Synch Buck',
      packageType: 'QFN-28 + Shielded Inductor',
      supplyVoltage: '12–24V',
      railDrawMa: 55,
      busProtocols: ['I2C', 'PWM'],
      i2cAddress: '0x5A',
      clockLabel: '95% Eff · 15A Cont.',
      maxJunctionC: 125,
      thermalResistanceCPerW: 10,
      pinBanks: [
        { side: 'L', pins: ['VIN_24_48V', 'EN_RUN', 'PGND', 'SW_12V', 'SW_5V', 'SYNC'] },
        { side: 'R', pins: ['VOUT_12V_8A', 'VOUT_5V_7A', 'VOUT_3V3', 'PGOOD', 'SDA', 'SCL'] },
      ],
    },
    description: 'Dual synchronous isolated buck regulator delivering clean, surge-free 12V actuator and 5V Jetson/NPU rails from 24V–48V traction packs.',
  },
  estop_contactor_40a: {
    id: 'estop_contactor_40a',
    partNumber: 'ROS-ELC-ESTOP',
    name: '40A Safety Contactor & Hardware E-Stop Relay',
    shortName: 'E-Stop Contactor',
    category: 'Electronics & ICs',
    unitPriceUsd: 44,
    stockQty: 33,
    massKg: 0.082,
    sizeMm: { x: 64, y: 42, z: 24 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 1.2,
    defaultColorHex: '#dc2626',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'Power & BMS ICs',
      chipPart: 'TE Kilovac + Watchdog Relay',
      packageType: 'Sealed IP65 Relay PCB',
      supplyVoltage: '12–24V',
      railDrawMa: 90,
      busProtocols: ['CAN-FD', 'UART'],
      clockLabel: '<4ms Fail-Safe Cutoff',
      maxJunctionC: 110,
      thermalResistanceCPerW: 14,
      pinBanks: [
        { side: 'L', pins: ['BAT_IN+', 'LOAD_SW+', 'PRECHG_R', 'ESTOP_NC1', 'ESTOP_NC2', 'GND'] },
        { side: 'R', pins: ['WDT_HEARTBEAT', 'COIL_24V', 'STATUS_NO', 'CANH', 'CANL', 'AUX_5V'] },
      ],
    },
    description: 'ISO-13849 safety contactor with pre-charge resistor and STM32 watchdog interlock cutting motor & laser high-current rails in under 4 ms.',
  },
  canfd_dist_hub: {
    id: 'canfd_dist_hub',
    partNumber: 'ROS-ELC-CANHUB',
    name: '8-Port Terminated CAN-FD & Harness Junction Hub',
    shortName: 'CAN-FD Hub',
    category: 'Electronics & ICs',
    unitPriceUsd: 32,
    stockQty: 64,
    massKg: 0.036,
    sizeMm: { x: 68, y: 34, z: 14 },
    defaultJointType: 'fixed',
    defaultAxis: 'z',
    defaultLimits: { lower: 0, upper: 0, effortNm: 0, velocity: 0 },
    powerDrawW: 0.5,
    defaultColorHex: '#4f46e5',
    geometryKind: 'pcb_ic',
    electronicsMeta: {
      group: 'Sensor & RF ICs',
      chipPart: 'TI TCAN1042 + JST-GH 8×',
      packageType: 'SOIC-8 + 120Ω Switch',
      supplyVoltage: '5V',
      railDrawMa: 95,
      busProtocols: ['CAN-FD', 'RS485', 'I2C'],
      clockLabel: '5 Mbps CAN-FD Trunk',
      maxJunctionC: 115,
      thermalResistanceCPerW: 20,
      pinBanks: [
        { side: 'L', pins: ['5V_TRUNK', 'CANH_P1', 'CANL_P1', 'CANH_P2', 'CANL_P2', 'GND'] },
        { side: 'R', pins: ['TERM_120R', 'RS485_A', 'RS485_B', 'I2C_SDA', 'I2C_SCL', 'SHIELD'] },
      ],
    },
    description: 'Plug-and-play DroneCode JST-GH harness backplane with switchable 120Ω termination connecting Jetson, STM32, motor ESCs, and soil probes.',
  },
};

export const ROS_MODULE_LIST: RosModuleSpec[] = Object.values(ROS_MODULE_CATALOG);

export interface RosAssemblyPreset {
  id: string;
  name: string;
  badge: string;
  locomotion: RosLocomotionType;
  archetypeHint: 'weeding_rover' | 'surveillance_scout' | 'pest_guard' | 'water_feeder' | 'cargo_carrier';
  description: string;
  modules: PlacedRobotModule[];
}

function mod(
  instanceId: string,
  moduleId: RosModuleId,
  label: string,
  x: number,
  y: number,
  z: number,
  opts?: Partial<PlacedRobotModule>
): PlacedRobotModule {
  const spec = ROS_MODULE_CATALOG[moduleId];
  return {
    instanceId,
    moduleId,
    label,
    parentLink: opts?.parentLink ?? 'base_link',
    linkName: opts?.linkName ?? `link_${instanceId}`,
    jointName: opts?.jointName ?? `joint_${instanceId}`,
    jointType: opts?.jointType ?? spec.defaultJointType,
    jointAxis: opts?.jointAxis ?? spec.defaultAxis,
    jointLower: opts?.jointLower ?? spec.defaultLimits.lower,
    jointUpper: opts?.jointUpper ?? spec.defaultLimits.upper,
    jointEffortNm: opts?.jointEffortNm ?? spec.defaultLimits.effortNm,
    jointVelocity: opts?.jointVelocity ?? spec.defaultLimits.velocity,
    poseMm: {
      x,
      y,
      z,
      rollDeg: opts?.poseMm?.rollDeg ?? 0,
      pitchDeg: opts?.poseMm?.pitchDeg ?? 0,
      yawDeg: opts?.poseMm?.yawDeg ?? 0,
    },
    scale: opts?.scale ?? 1,
    massKgOverride: opts?.massKgOverride,
    enabled: opts?.enabled ?? true,
  };
}

export function buildPresetModulesForKind(
  presetId:
    | 'weeding_4wd'
    | 'scout_ackermann'
    | 'omni_mecanum'
    | 'quadruped_agri'
    | 'tracked_hauler'
    | 'cargo_6wd'
    | 'marine_usv'
): { locomotion: RosLocomotionType; modules: PlacedRobotModule[] } {
  if (presetId === 'scout_ackermann') {
    return {
      locomotion: 'ackermann_steer',
      modules: [
        mod('deck_main', 'armored_deck_plate', 'Monocoque Tub Deck', 0, 0, 92),
        mod('compute_core', 'jetson_orin_stack', 'Jetson Orin ROS2 Core', -20, 0, 118),
        mod('batt_main', 'battery_3s_10ah', '10Ah 3S Saddle Pack', -65, 0, 72),
        mod('wheel_fl', 'wheel_hub_75', 'Front-Left Steer Wheel', 115, 92, 38, { jointName: 'steer_fl_wheel' }),
        mod('wheel_fr', 'wheel_hub_75', 'Front-Right Steer Wheel', 115, -92, 38, { jointName: 'steer_fr_wheel' }),
        mod('wheel_rl', 'wheel_hub_75', 'Rear-Left Drive Wheel', -115, 92, 38),
        mod('wheel_rr', 'wheel_hub_75', 'Rear-Right Drive Wheel', -115, -92, 38),
        mod('mast_rtk', 'mast_tube_200', 'Telescoping Sensor Mast', -85, 0, 132),
        mod('lidar_top', 'lidar_360_puck', '360° Canopy LiDAR', 0, 0, 98, { parentLink: 'link_mast_rtk' }),
        mod('gnss_top', 'rtk_gnss_dome', 'RTK-GNSS Dome', -36, 0, 96, { parentLink: 'link_mast_rtk' }),
        mod('cam_front', 'stereo_depth_cam', 'Forward Stereo RGB-D', 152, 0, 108),
      ],
    };
  }

  if (presetId === 'omni_mecanum') {
    return {
      locomotion: 'omni_mecanum',
      modules: [
        mod('deck_main', 'armored_deck_plate', 'Holonomic Platform Deck', 0, 0, 88),
        mod('rail_l', 'chassis_rail_300', 'Left Frame Rail', 0, 72, 72),
        mod('rail_r', 'chassis_rail_300', 'Right Frame Rail', 0, -72, 72),
        mod('compute_core', 'jetson_orin_stack', 'ROS2 Holonomic Controller', 15, 0, 114),
        mod('batt_main', 'battery_3s_10ah', 'Low-CG Center Battery', -30, 0, 62),
        mod('mec_fl', 'wheel_mecanum_80', 'Mecanum Front-Left', 118, 108, 40),
        mod('mec_fr', 'wheel_mecanum_80', 'Mecanum Front-Right', 118, -108, 40),
        mod('mec_rl', 'wheel_mecanum_80', 'Mecanum Rear-Left', -118, 108, 40),
        mod('mec_rr', 'wheel_mecanum_80', 'Mecanum Rear-Right', -118, -108, 40),
        mod('arm_base', 'robot_arm_link', 'Shoulder Manipulator Link', 75, 0, 128, {
          poseMm: { x: 75, y: 0, z: 128, rollDeg: 0, pitchDeg: -28, yawDeg: 0 },
        }),
        mod('arm_tool', 'gripper_tine_scoop', 'End-Effector Tine Gripper', 142, 0, 0, {
          parentLink: 'link_arm_base',
          scale: 0.72,
        }),
        mod('lidar_top', 'lidar_360_puck', '360° SLAM LiDAR', -55, 0, 128),
      ],
    };
  }

  if (presetId === 'quadruped_agri') {
    return {
      locomotion: 'quadruped_walker',
      modules: [
        mod('deck_main', 'armored_deck_plate', 'Quadruped Spine Frame', 0, 0, 148),
        mod('compute_core', 'jetson_orin_stack', 'MPC Gait Compute Module', 35, 0, 174),
        mod('batt_main', 'battery_4s_15ah', 'Belly 4S High-Torque Pack', -15, 0, 118),
        mod('leg_fl', 'leg_quadruped_2dof', 'Front-Left Walker Leg', 118, 96, 138),
        mod('leg_fr', 'leg_quadruped_2dof', 'Front-Right Walker Leg', 118, -96, 138),
        mod('leg_rl', 'leg_quadruped_2dof', 'Rear-Left Walker Leg', -118, 96, 138),
        mod('leg_rr', 'leg_quadruped_2dof', 'Rear-Right Walker Leg', -118, -96, 138),
        mod('lidar_nose', 'lidar_360_puck', '360° Terrain LiDAR', 115, 0, 182),
        mod('cam_front', 'stereo_depth_cam', 'Slope Perception Stereo Cam', 150, 0, 152),
        mod('arm_dorsal', 'robot_arm_link', 'Dorsal Inspection Boom', -45, 0, 192, {
          poseMm: { x: -45, y: 0, z: 192, rollDeg: 0, pitchDeg: -38, yawDeg: 0 },
        }),
        mod('turret_tip', 'turret_pan_laser', 'Spot Laser Actuator', 136, 0, 0, {
          parentLink: 'link_arm_dorsal',
          scale: 0.75,
        }),
      ],
    };
  }

  if (presetId === 'tracked_hauler') {
    return {
      locomotion: 'tracked_skid',
      modules: [
        mod('deck_main', 'armored_deck_plate', 'Heavy Armored Chassis', 0, 0, 108, { scale: 1.15 }),
        mod('track_l', 'track_pod_280', 'Left Caterpillar Track Pod', 0, 128, 44),
        mod('track_r', 'track_pod_280', 'Right Caterpillar Track Pod', 0, -128, 44),
        mod('batt_main', 'battery_4s_15ah', '15Ah 4S Industrial Pack', -55, 0, 138),
        mod('compute_core', 'jetson_orin_stack', 'ROS2 Nav2 Controller', 72, 0, 136),
        mod('radar_bow', 'mmwave_radar_bar', '24GHz mmWave Hazard Bar', 162, 0, 122),
        mod('cargo_bay', 'cargo_hopper_bin', 'Payload Hopper Cradle', -22, 0, 178),
        mod('scoop_bow', 'gripper_tine_scoop', 'Front Clearing Apron', 175, 0, 62),
      ],
    };
  }

  if (presetId === 'cargo_6wd') {
    return {
      locomotion: 'rocker_bogie_6wd',
      modules: [
        mod('rail_l', 'chassis_rail_300', 'Left Ladder Frame Rail', 0, 95, 105, { scale: 1.35 }),
        mod('rail_r', 'chassis_rail_300', 'Right Ladder Frame Rail', 0, -95, 105, { scale: 1.35 }),
        mod('deck_main', 'armored_deck_plate', 'Flatbed Support Deck', -30, 0, 122, { scale: 1.25 }),
        mod('wheel_fl', 'wheel_mud_110', 'Front-Left 110mm Bogie', 185, 155, 55),
        mod('wheel_fr', 'wheel_mud_110', 'Front-Right 110mm Bogie', 185, -155, 55),
        mod('wheel_ml', 'wheel_mud_110', 'Mid-Left 110mm Bogie', 0, 155, 55),
        mod('wheel_mr', 'wheel_mud_110', 'Mid-Right 110mm Bogie', 0, -155, 55),
        mod('wheel_rl', 'wheel_mud_110', 'Rear-Left 110mm Bogie', -185, 155, 55),
        mod('wheel_rr', 'wheel_mud_110', 'Rear-Right 110mm Bogie', -185, -155, 55),
        mod('compute_core', 'jetson_orin_stack', 'Forward Avionics Cab', 165, 0, 152),
        mod('lidar_cab', 'lidar_360_puck', 'Cab Roof 360° LiDAR', 165, 0, 194),
        mod('batt_main', 'battery_4s_15ah', '15Ah 4S Dual Cell Pack', 95, 0, 96),
        mod('cargo_bay', 'cargo_hopper_bin', '50kg Load-Cell Cargo Bay', -68, 0, 178, { scale: 1.15 }),
      ],
    };
  }

  if (presetId === 'marine_usv') {
    return {
      locomotion: 'marine_catamaran',
      modules: [
        mod('hull_l', 'pontoon_catamaran', 'Port HDPE Catamaran Hull', 0, 145, 46),
        mod('hull_r', 'pontoon_catamaran', 'Starboard HDPE Catamaran Hull', 0, -145, 46),
        mod('deck_main', 'armored_deck_plate', 'Watertight Cross-Bridge Deck', 0, 0, 98, { scale: 1.2 }),
        mod('solar_roof', 'solar_canopy_24w', '24W Photovoltaic Canopy', -35, 0, 120),
        mod('thruster_l', 'thruster_azimuth', 'Port Stern Vector Thruster', -245, 145, 42),
        mod('thruster_r', 'thruster_azimuth', 'Starboard Stern Vector Thruster', -245, -145, 42),
        mod('batt_main', 'battery_4s_15ah', 'IP68 15Ah Marine Pack', -20, 0, 82),
        mod('hopper_feed', 'cargo_hopper_bin', '20L Aquaculture Feed Silo', 45, 0, 168),
        mod('mast_gps', 'mast_tube_200', 'Telemetry & GNSS Mast', -145, 0, 138),
        mod('gnss_top', 'rtk_gnss_dome', 'Marine RTK-GNSS Beacon', 0, 0, 98, { parentLink: 'link_mast_gps' }),
      ],
    };
  }

  // Default: weeding_4wd
  return {
    locomotion: 'differential_4wd',
    modules: [
      mod('deck_main', 'armored_deck_plate', 'Main Straddle Chassis Deck', 0, 0, 112),
      mod('arch_frame', 'arch_gantry_straddle', '45° Crop-Clearance Arch', 0, 0, 128),
      mod('wheel_fl', 'wheel_hub_75', 'Front-Left Row Wheel', 120, 98, 38),
      mod('wheel_fr', 'wheel_hub_75', 'Front-Right Row Wheel', 120, -98, 38),
      mod('wheel_rl', 'wheel_hub_75', 'Rear-Left Row Wheel', -120, 98, 38),
      mod('wheel_rr', 'wheel_hub_75', 'Rear-Right Row Wheel', -120, -98, 38),
      mod('batt_main', 'battery_3s_10ah', '10Ah 3S LiPo Core Pack', -60, 0, 138),
      mod('compute_core', 'jetson_orin_stack', 'ROS2 Field Compute Stack', -10, 0, 144),
      mod('cam_gantry', 'stereo_depth_cam', 'Forward Weed-Vision Stereo', 155, 0, 165),
      mod('turret_weed', 'turret_pan_laser', 'Servo Weeding Turret', 130, 0, 92),
      mod('gnss_top', 'rtk_gnss_dome', 'Top RTK-GNSS Antenna', -45, 0, 178),
    ],
  };
}

export interface RosLinkWorldPose {
  instanceId: string;
  linkName: string;
  jointName: string;
  moduleId: RosModuleId;
  spec: RosModuleSpec;
  placed: PlacedRobotModule;
  worldPosM: THREE.Vector3; // in ROS base_footprint frame: +X fwd, +Y left, +Z up
  worldQuat: THREE.Quaternion;
  massKg: number;
}

export interface RosRigidBodyPhysicsReport {
  locomotion: RosLocomotionType;
  totalMassKg: number;
  comMm: { x: number; y: number; z: number }; // ROS frame (+X fwd, +Y left, +Z up)
  inertiaTensorKgM2: { ixx: number; iyy: number; izz: number };
  contactPointsMm: Array<{ instanceId: string; label: string; x: number; y: number; z: number }>;
  supportPolygonMm: Array<{ x: number; y: number }>;
  staticMarginMm: number;
  isStaticallyStable: boolean;
  stabilityIssue: string | null;
  frontPitchLimitDeg: number;
  rearPitchLimitDeg: number;
  leftRollLimitDeg: number;
  rightRollLimitDeg: number;
  wheelbaseMm: number;
  trackWidthMm: number;
  driveWheelCount: number;
  totalTorqueNm: number;
  effectiveRadiusM: number;
  tractiveForceN: number;
  maxClimbSlopeDeg: number;
  minTurnRadiusM: number;
  peakPowerW: number;
  netPowerW: number;
  batteryWh: number;
  estRuntimeMin: number;
  isDriveable: boolean;
  driveabilityNotes: string[];
  tfCount: number;
  dofCount: number;
  inferredFleetRole: 'weeding' | 'surveillance' | 'pest_control' | 'water_feeder' | 'transport';
  linkPoses: RosLinkWorldPose[];
}

function cross2D(o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Andrew's monotone chain 2D convex hull in CCW order. */
export function computeConvexHull2D(pts: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  if (pts.length <= 2) return pts.slice();
  const sorted = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower: Array<{ x: number; y: number }> = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function signedMarginToHull(pt: { x: number; y: number }, hull: Array<{ x: number; y: number }>): number {
  if (hull.length < 3) return -999;
  let minDist = Infinity;
  let inside = true;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-5) continue;
    // Left-hand inward normal for CCW hull: (-ey, ex) / len
    const signed = ((pt.x - a.x) * -ey + (pt.y - a.y) * ex) / len;
    if (signed < 0) inside = false;
    minDist = Math.min(minDist, Math.abs(signed));
  }
  return inside ? minDist : -minDist;
}

const _eulerTmp = new THREE.Euler();
const _quatTmp = new THREE.Quaternion();
const _jointQuatTmp = new THREE.Quaternion();
const _axisVec = new THREE.Vector3();
const _matParent = new THREE.Matrix4();
const _matLocal = new THREE.Matrix4();
const _vecScale = new THREE.Vector3(1, 1, 1);

export function resolveRosForwardKinematics(
  modules: PlacedRobotModule[],
  jointPositions: Record<string, number> = {}
): RosLinkWorldPose[] {
  const enabled = modules.filter((m) => m.enabled);
  const byLinkName = new Map<string, PlacedRobotModule>();
  for (const m of enabled) byLinkName.set(m.linkName, m);

  const worldMatByLink = new Map<string, THREE.Matrix4>();
  worldMatByLink.set('base_link', new THREE.Matrix4().identity());

  const visiting = new Set<string>();
  const resolveLinkMatrix = (linkName: string): THREE.Matrix4 => {
    const cached = worldMatByLink.get(linkName);
    if (cached) return cached;
    const modItem = byLinkName.get(linkName);
    if (!modItem || visiting.has(linkName)) {
      return worldMatByLink.get('base_link')!;
    }
    visiting.add(linkName);
    const parentMat = resolveLinkMatrix(modItem.parentLink);
    visiting.delete(linkName);

    const posM = new THREE.Vector3(
      modItem.poseMm.x * 0.001,
      modItem.poseMm.y * 0.001,
      modItem.poseMm.z * 0.001
    );
    _eulerTmp.set(
      THREE.MathUtils.degToRad(modItem.poseMm.rollDeg),
      THREE.MathUtils.degToRad(modItem.poseMm.pitchDeg),
      THREE.MathUtils.degToRad(modItem.poseMm.yawDeg),
      'ZYX'
    );
    _quatTmp.setFromEuler(_eulerTmp);

    const qVal = jointPositions[modItem.jointName] ?? 0;
    if (modItem.jointType === 'prismatic') {
      const clamped = THREE.MathUtils.clamp(qVal, modItem.jointLower, modItem.jointUpper);
      _axisVec.set(
        modItem.jointAxis === 'x' ? 1 : 0,
        modItem.jointAxis === 'y' ? 1 : 0,
        modItem.jointAxis === 'z' ? 1 : 0
      );
      _axisVec.applyQuaternion(_quatTmp);
      posM.addScaledVector(_axisVec, clamped);
    } else if (modItem.jointType === 'revolute' || modItem.jointType === 'continuous') {
      const angle =
        modItem.jointType === 'revolute'
          ? THREE.MathUtils.clamp(qVal, modItem.jointLower, modItem.jointUpper)
          : qVal;
      _axisVec.set(
        modItem.jointAxis === 'x' ? 1 : 0,
        modItem.jointAxis === 'y' ? 1 : 0,
        modItem.jointAxis === 'z' ? 1 : 0
      );
      _jointQuatTmp.setFromAxisAngle(_axisVec, angle);
      _quatTmp.multiply(_jointQuatTmp);
    }

    _matParent.copy(parentMat);
    _matLocal.compose(posM, _quatTmp, _vecScale);
    const worldM = new THREE.Matrix4().multiplyMatrices(_matParent, _matLocal);
    worldMatByLink.set(linkName, worldM);
    return worldM;
  };

  const results: RosLinkWorldPose[] = [];
  for (const m of enabled) {
    const spec = ROS_MODULE_CATALOG[m.moduleId];
    if (!spec) continue;
    const mat = resolveLinkMatrix(m.linkName);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    mat.decompose(pos, quat, scl);
    const massKg = Math.max(0.02, m.massKgOverride ?? spec.massKg * Math.pow(m.scale, 1.4));
    results.push({
      instanceId: m.instanceId,
      linkName: m.linkName,
      jointName: m.jointName,
      moduleId: m.moduleId,
      spec,
      placed: m,
      worldPosM: pos,
      worldQuat: quat,
      massKg,
    });
  }
  return results;
}

export function computeRosRigidBodyPhysics(
  locomotion: RosLocomotionType,
  modules: PlacedRobotModule[],
  jointPositions: Record<string, number> = {}
): RosRigidBodyPhysicsReport {
  const poses = resolveRosForwardKinematics(modules, jointPositions);

  let totalMassKg = 0;
  let sumMx = 0;
  let sumMy = 0;
  let sumMz = 0;

  for (const p of poses) {
    totalMassKg += p.massKg;
    sumMx += p.massKg * p.worldPosM.x;
    sumMy += p.massKg * p.worldPosM.y;
    sumMz += p.massKg * p.worldPosM.z;
  }

  const safeMass = Math.max(0.1, totalMassKg);
  const comX = poses.length > 0 ? sumMx / safeMass : 0;
  const comY = poses.length > 0 ? sumMy / safeMass : 0;
  const comZ = poses.length > 0 ? sumMz / safeMass : 0.1;

  // Parallel Axis Theorem inertia tensor about composite CoM
  let ixx = 0;
  let iyy = 0;
  let izz = 0;
  for (const p of poses) {
    const s = p.placed.scale;
    const sx = p.spec.sizeMm.x * 0.001 * s;
    const sy = p.spec.sizeMm.y * 0.001 * s;
    const sz = p.spec.sizeMm.z * 0.001 * s;
    const m = p.massKg;
    const iLocalX = (m * (sy * sy + sz * sz)) / 12;
    const iLocalY = (m * (sx * sx + sz * sz)) / 12;
    const iLocalZ = (m * (sx * sx + sy * sy)) / 12;

    const dx = p.worldPosM.x - comX;
    const dy = p.worldPosM.y - comY;
    const dz = p.worldPosM.z - comZ;
    ixx += iLocalX + m * (dy * dy + dz * dz);
    iyy += iLocalY + m * (dx * dx + dz * dz);
    izz += iLocalZ + m * (dx * dx + dy * dy);
  }

  // Ground contact footprint & support convex hull
  const contactPointsMm: Array<{ instanceId: string; label: string; x: number; y: number; z: number }> = [];
  const hullInputPts: Array<{ x: number; y: number }> = [];
  let totalTorqueNm = 0;
  let driveWheelCount = 0;
  let radiusSum = 0;
  let muWeighted = 0;
  let muWeight = 0;
  let minWheelX = Infinity;
  let maxWheelX = -Infinity;
  let minWheelY = Infinity;
  let maxWheelY = -Infinity;

  let peakPowerW = 8; // baseline avionics draw
  let solarRegenW = 0;
  let batteryWh = 0;
  let hasTurretOrWeeder = false;
  let hasRadarOrScoop = false;
  let hasCargoHopper = false;
  let hasMarineHullOrThruster = false;
  let hasScoutSensors = false;

  for (const p of poses) {
    if (p.spec.powerDrawW >= 0) peakPowerW += p.spec.powerDrawW;
    else solarRegenW += Math.abs(p.spec.powerDrawW);
    if (p.spec.batteryWh) batteryWh += p.spec.batteryWh;

    if (p.moduleId === 'turret_pan_laser' || p.moduleId === 'arch_gantry_straddle') hasTurretOrWeeder = true;
    if (p.moduleId === 'mmwave_radar_bar' || p.moduleId === 'gripper_tine_scoop') hasRadarOrScoop = true;
    if (p.moduleId === 'cargo_hopper_bin') hasCargoHopper = true;
    if (p.spec.isMarine) hasMarineHullOrThruster = true;
    if (p.moduleId === 'lidar_360_puck' || p.moduleId === 'stereo_depth_cam') hasScoutSensors = true;

    const pxMm = p.worldPosM.x * 1000;
    const pyMm = p.worldPosM.y * 1000;
    const pzMm = p.worldPosM.z * 1000;

    if (p.spec.isGroundContact) {
      contactPointsMm.push({
        instanceId: p.instanceId,
        label: p.placed.label,
        x: Math.round(pxMm),
        y: Math.round(pyMm),
        z: Math.round(pzMm),
      });
      minWheelX = Math.min(minWheelX, pxMm);
      maxWheelX = Math.max(maxWheelX, pxMm);
      minWheelY = Math.min(minWheelY, pyMm);
      maxWheelY = Math.max(maxWheelY, pyMm);

      const pad = (p.spec.contactRadiusMm ?? 24) * p.placed.scale;
      if (p.moduleId === 'track_pod_280' || p.moduleId === 'pontoon_catamaran') {
        const halfL = (p.spec.sizeMm.x * 0.45) * p.placed.scale;
        const halfW = (p.spec.sizeMm.y * 0.45) * p.placed.scale;
        hullInputPts.push(
          { x: pxMm + halfL, y: pyMm + halfW },
          { x: pxMm + halfL, y: pyMm - halfW },
          { x: pxMm - halfL, y: pyMm + halfW },
          { x: pxMm - halfL, y: pyMm - halfW }
        );
      } else {
        hullInputPts.push(
          { x: pxMm + pad * 0.5, y: pyMm + pad * 0.5 },
          { x: pxMm + pad * 0.5, y: pyMm - pad * 0.5 },
          { x: pxMm - pad * 0.5, y: pyMm + pad * 0.5 },
          { x: pxMm - pad * 0.5, y: pyMm - pad * 0.5 }
        );
      }
      if (p.spec.frictionMu) {
        muWeighted += p.spec.frictionMu;
        muWeight += 1;
      }
    }

    if (p.spec.isDriveActuator) {
      driveWheelCount += 1;
      totalTorqueNm += (p.spec.maxTorqueNm ?? 3.0) * p.placed.scale;
      radiusSum += ((p.spec.wheelRadiusMm ?? 42) * p.placed.scale) * 0.001;
    }
  }

  const supportPolygonMm = computeConvexHull2D(hullInputPts);
  const comMm = {
    x: Math.round(comX * 1000),
    y: Math.round(comY * 1000),
    z: Math.max(24, Math.round(comZ * 1000)),
  };

  const staticMarginMm =
    supportPolygonMm.length >= 3
      ? Math.round(signedMarginToHull({ x: comMm.x, y: comMm.y }, supportPolygonMm))
      : -120;

  const frontSpan = Number.isFinite(maxWheelX) ? Math.max(5, maxWheelX - comMm.x) : 20;
  const rearSpan = Number.isFinite(minWheelX) ? Math.max(5, comMm.x - minWheelX) : 20;
  const leftSpan = Number.isFinite(maxWheelY) ? Math.max(5, maxWheelY - comMm.y) : 20;
  const rightSpan = Number.isFinite(minWheelY) ? Math.max(5, comMm.y - minWheelY) : 20;

  const comH = Math.max(28, comMm.z);
  const frontPitchLimitDeg = Math.round((Math.atan2(frontSpan, comH) * 180) / Math.PI);
  const rearPitchLimitDeg = Math.round((Math.atan2(rearSpan, comH) * 180) / Math.PI);
  const leftRollLimitDeg = Math.round((Math.atan2(leftSpan, comH) * 180) / Math.PI);
  const rightRollLimitDeg = Math.round((Math.atan2(rightSpan, comH) * 180) / Math.PI);

  const wheelbaseMm =
    Number.isFinite(maxWheelX) && Number.isFinite(minWheelX)
      ? Math.max(0, Math.round(maxWheelX - minWheelX))
      : 0;
  const trackWidthMm =
    Number.isFinite(maxWheelY) && Number.isFinite(minWheelY)
      ? Math.max(0, Math.round(maxWheelY - minWheelY))
      : 0;

  const effectiveRadiusM = driveWheelCount > 0 ? Math.max(0.025, radiusSum / driveWheelCount) : 0.04;
  const muEff = muWeight > 0 ? muWeighted / muWeight : 0.78;
  const g = 9.81;
  const torqueForceN = totalTorqueNm / effectiveRadiusM;
  const frictionLimitN = muEff * safeMass * g;
  const tractiveForceN = Math.min(torqueForceN, frictionLimitN);
  const gradeRatio = THREE.MathUtils.clamp(tractiveForceN / (safeMass * g) - 0.03, 0, 0.88);
  const maxClimbSlopeDeg =
    locomotion === 'marine_catamaran' ? 0 : Math.round((Math.asin(gradeRatio) * 180) / Math.PI);

  const minTurnRadiusM =
    locomotion === 'ackermann_steer'
      ? Number(((Math.max(0.14, wheelbaseMm * 0.001)) / Math.tan(THREE.MathUtils.degToRad(34))).toFixed(2))
      : 0;

  const netPowerW = Math.max(6, Math.round(peakPowerW - solarRegenW * 0.75));
  const usableBatteryWh = Math.max(32, batteryWh);
  const estRuntimeMin = Math.max(10, Math.round((usableBatteryWh / netPowerW) * 60));

  const driveabilityNotes: string[] = [];
  const locMeta = ROS_LOCOMOTION_META[locomotion];
  let isStaticallyStable = staticMarginMm >= 10 && supportPolygonMm.length >= 3;
  let stabilityIssue: string | null = null;

  if (contactPointsMm.length < locMeta.minContacts) {
    isStaticallyStable = false;
    stabilityIssue = `Need >= ${locMeta.minContacts} ground/hull contacts for ${locMeta.shortLabel} (currently ${contactPointsMm.length}).`;
    driveabilityNotes.push(stabilityIssue);
  } else if (staticMarginMm < 0) {
    isStaticallyStable = false;
    stabilityIssue = `Center of Mass is ${Math.abs(staticMarginMm)}mm OUTSIDE the wheel/hull support polygon — robot will tip!`;
    driveabilityNotes.push(stabilityIssue);
  } else if (staticMarginMm < 12) {
    stabilityIssue = `Low CoM margin (${staticMarginMm}mm) — widen wheels or center heavy modules.`;
    driveabilityNotes.push(stabilityIssue);
  }

  if (driveWheelCount === 0) {
    driveabilityNotes.push('No powered drive actuators (wheels/legs/tracks/thrusters) mounted.');
  }
  if (batteryWh === 0) {
    driveabilityNotes.push('No LiPo battery pack mounted — using emergency bench reserve.');
  }
  if (driveabilityNotes.length === 0) {
    driveabilityNotes.push(
      `Pass: ZMP stable (${staticMarginMm}mm margin) · Max climb ${maxClimbSlopeDeg}° · ${locMeta.rosController} ready.`
    );
  }

  const isDriveable =
    contactPointsMm.length >= 2 && driveWheelCount >= 1 && staticMarginMm >= -12;

  const dofCount = poses.filter((p) => p.placed.jointType !== 'fixed').length;

  const inferredFleetRole: RosRigidBodyPhysicsReport['inferredFleetRole'] =
    locomotion === 'marine_catamaran' || hasMarineHullOrThruster
      ? 'water_feeder'
      : hasCargoHopper || locomotion === 'rocker_bogie_6wd'
      ? 'transport'
      : hasTurretOrWeeder
      ? 'weeding'
      : hasRadarOrScoop
      ? 'pest_control'
      : hasScoutSensors
      ? 'surveillance'
      : 'weeding';

  return {
    locomotion,
    totalMassKg: Number(safeMass.toFixed(2)),
    comMm,
    inertiaTensorKgM2: {
      ixx: Number(ixx.toFixed(4)),
      iyy: Number(iyy.toFixed(4)),
      izz: Number(izz.toFixed(4)),
    },
    contactPointsMm,
    supportPolygonMm,
    staticMarginMm,
    isStaticallyStable,
    stabilityIssue,
    frontPitchLimitDeg,
    rearPitchLimitDeg,
    leftRollLimitDeg,
    rightRollLimitDeg,
    wheelbaseMm,
    trackWidthMm,
    driveWheelCount,
    totalTorqueNm: Number(totalTorqueNm.toFixed(1)),
    effectiveRadiusM: Number(effectiveRadiusM.toFixed(3)),
    tractiveForceN: Number(tractiveForceN.toFixed(1)),
    maxClimbSlopeDeg,
    minTurnRadiusM,
    peakPowerW: Math.round(peakPowerW),
    netPowerW,
    batteryWh: Number(usableBatteryWh.toFixed(1)),
    estRuntimeMin,
    isDriveable,
    driveabilityNotes,
    tfCount: poses.length + 2, // base_footprint + base_link + all module links
    dofCount,
    inferredFleetRole,
    linkPoses: poses,
  };
}

export type RosSandboxTerrainId = 'flat_bench' | 'ramp_15' | 'furrow_25' | 'wet_mud';

export const ROS_SANDBOX_TERRAINS: Record<
  RosSandboxTerrainId,
  {
    id: RosSandboxTerrainId;
    label: string;
    slopeDeg: number;
    mu: number;
    rollingResist: number;
    description: string;
  }
> = {
  flat_bench: {
    id: 'flat_bench',
    label: 'Flat Lab Floor (0°)',
    slopeDeg: 0,
    mu: 0.88,
    rollingResist: 0.02,
    description: 'High-grip concrete lab floor for kinematic & turning checks.',
  },
  ramp_15: {
    id: 'ramp_15',
    label: 'Incline Grade (15°)',
    slopeDeg: 15,
    mu: 0.82,
    rollingResist: 0.038,
    description: '15° pitched ramp testing climb torque & rearward ZMP shift.',
  },
  furrow_25: {
    id: 'furrow_25',
    label: 'Steep Ridge (25°)',
    slopeDeg: 25,
    mu: 0.72,
    rollingResist: 0.07,
    description: '25° agricultural furrow embankment stressing high-CoM builds.',
  },
  wet_mud: {
    id: 'wet_mud',
    label: 'Slick Wet Soil (8°)',
    slopeDeg: 8,
    mu: 0.42,
    rollingResist: 0.1,
    description: 'Low-traction irrigated loam demonstrating wheel slip vs wide treads.',
  },
};

export interface RosSandboxState {
  xM: number; // arena coordinates on bench/floor (meters)
  zM: number;
  yawRad: number;
  vxMps: number; // body forward velocity
  vyMps: number; // body lateral strafe velocity (omni)
  omegaRadS: number; // yaw rate
  pitchRad: number; // dynamic chassis pitch (suspension + slope)
  rollRad: number; // dynamic chassis roll (cornering + CoM)
  steerRad: number; // Ackermann front wheel steer angle
  wheelSpinRad: number;
  gaitPhaseRad: number;
  zmpOffsetMm: { x: number; y: number };
  zmpMarginMm: number;
  wheelSlipPct: number;
  motorTorqueDemandNm: number;
  tippedOver: boolean;
  stallDetected: boolean;
}

export function createInitialRosSandboxState(): RosSandboxState {
  return {
    xM: 0,
    zM: 0,
    yawRad: 0,
    vxMps: 0,
    vyMps: 0,
    omegaRadS: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    wheelSpinRad: 0,
    gaitPhaseRad: 0,
    zmpOffsetMm: { x: 0, y: 0 },
    zmpMarginMm: 45,
    wheelSlipPct: 0,
    motorTorqueDemandNm: 0,
    tippedOver: false,
    stallDetected: false,
  };
}

export function stepRosSandboxPhysics(
  prev: RosSandboxState,
  physics: RosRigidBodyPhysicsReport,
  cmdVel: { linearX: number; linearY: number; angularZ: number },
  terrainId: RosSandboxTerrainId,
  dt: number
): RosSandboxState {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
  const terrain = ROS_SANDBOX_TERRAINS[terrainId];
  const slopeRad = THREE.MathUtils.degToRad(terrain.slopeDeg);
  const g = 9.81;

  if (!physics.isDriveable) {
    return {
      ...prev,
      vxMps: 0,
      vyMps: 0,
      omegaRadS: 0,
      pitchRad: THREE.MathUtils.damp(prev.pitchRad, THREE.MathUtils.degToRad(physics.staticMarginMm < 0 ? 18 : 0), 6, safeDt),
      tippedOver: physics.staticMarginMm < -10,
      stallDetected: true,
    };
  }

  const mass = physics.totalMassKg;
  const locMeta = ROS_LOCOMOTION_META[physics.locomotion];

  // Desired twist velocities capped by robot capability
  const maxLinSpeed =
    physics.locomotion === 'tracked_skid'
      ? 1.15
      : physics.locomotion === 'quadruped_walker'
      ? 1.35
      : physics.locomotion === 'marine_catamaran'
      ? 1.8
      : 1.65;
  const maxYawRate = physics.locomotion === 'ackermann_steer' ? 1.6 : 2.6;

  const targetVx = THREE.MathUtils.clamp(cmdVel.linearX, -1, 1) * maxLinSpeed;
  const targetVy = locMeta.holonomic ? THREE.MathUtils.clamp(cmdVel.linearY, -1, 1) * maxLinSpeed * 0.75 : 0;

  let targetOmega = THREE.MathUtils.clamp(cmdVel.angularZ, -1, 1) * maxYawRate;
  let nextSteerRad = prev.steerRad;
  if (physics.locomotion === 'ackermann_steer') {
    const desiredSteer = THREE.MathUtils.clamp(cmdVel.angularZ, -1, 1) * THREE.MathUtils.degToRad(34);
    nextSteerRad = THREE.MathUtils.damp(prev.steerRad, desiredSteer, 10, safeDt);
    const L = Math.max(0.15, physics.wheelbaseMm * 0.001);
    targetOmega = (prev.vxMps * Math.tan(nextSteerRad)) / L;
  }

  // Longitudinal traction vs slope & rolling drag
  const normalForceN = mass * g * Math.cos(slopeRad);
  const maxMuForceN = terrain.mu * normalForceN;
  const maxTorqueForceN = physics.totalTorqueNm / Math.max(0.025, physics.effectiveRadiusM);
  const availDriveForceN = Math.min(maxMuForceN, maxTorqueForceN);

  const desiredAccelX = (targetVx - prev.vxMps) * 4.5;
  const gradeDragN = mass * g * Math.sin(slopeRad); // climbing uphill resists +vx
  const rollingDragN = Math.sign(prev.vxMps) * terrain.rollingResist * normalForceN;
  const reqForceN = mass * desiredAccelX + gradeDragN + rollingDragN;

  const appliedForceN = THREE.MathUtils.clamp(reqForceN, -availDriveForceN, availDriveForceN);
  const actualAccelX = (appliedForceN - gradeDragN - rollingDragN) / mass;

  let nextVx = prev.vxMps + actualAccelX * safeDt;
  if (Math.abs(targetVx) < 0.02 && Math.abs(nextVx) < 0.04 && gradeDragN < availDriveForceN * 0.85) {
    nextVx = 0; // active motor brake holds slope when stopped within traction
  }
  nextVx = THREE.MathUtils.clamp(nextVx, -maxLinSpeed * 1.1, maxLinSpeed * 1.1);

  const nextVy = locMeta.holonomic ? THREE.MathUtils.damp(prev.vyMps, targetVy, 5.5, safeDt) : 0;
  const yawDamp = Math.max(2.5, 7.5 - physics.inertiaTensorKgM2.izz * 2.2);
  const nextOmega = THREE.MathUtils.damp(prev.omegaRadS, targetOmega, yawDamp, safeDt);

  const nextYaw = prev.yawRad + nextOmega * safeDt;
  // In Three.js arena: forward = (+cos(yaw), -sin(yaw)) or yaw around Y:
  // rotation.y = yawRad => local +X moves in world (+cos(yaw), 0, -sin(yaw)), local +Y_left moves in world (-sin(yaw), 0, -cos(yaw))
  const cosY = Math.cos(nextYaw);
  const sinY = Math.sin(nextYaw);
  let nextX = prev.xM + (nextVx * cosY - nextVy * sinY) * safeDt;
  let nextZ = prev.zM + (-nextVx * sinY - nextVy * cosY) * safeDt;

  // Keep inside 0.48 m test bench arena (bouncy virtual soft wall or wrap)
  const arenaHalfM = 0.44;
  if (Math.abs(nextX) > arenaHalfM) {
    nextX = Math.sign(nextX) * arenaHalfM;
    nextVx *= -0.25;
  }
  if (Math.abs(nextZ) > arenaHalfM) {
    nextZ = Math.sign(nextZ) * arenaHalfM;
    nextVx *= -0.25;
  }

  // Dynamic ZMP computation in mm
  const comHm = Math.max(0.03, physics.comMm.z * 0.001);
  const latAccel = nextVx * nextOmega;
  const lonAccel = actualAccelX + g * Math.sin(slopeRad);
  const zmpXmm = physics.comMm.x - (comHm / Math.max(2.0, g * Math.cos(slopeRad))) * lonAccel * 1000;
  const zmpYmm = physics.comMm.y - (comHm / Math.max(2.0, g * Math.cos(slopeRad))) * latAccel * 1000;

  const zmpMarginMm =
    physics.supportPolygonMm.length >= 3
      ? Math.round(signedMarginToHull({ x: zmpXmm, y: zmpYmm }, physics.supportPolygonMm))
      : -100;

  const tippedOver = zmpMarginMm < -8;
  const wheelSlipPct =
    Math.abs(reqForceN) > maxMuForceN && maxMuForceN > 0.1
      ? Math.min(100, Math.round(((Math.abs(reqForceN) - maxMuForceN) / maxMuForceN) * 100))
      : 0;
  const stallDetected =
    Math.abs(targetVx) > 0.25 && Math.abs(nextVx) < 0.06 && Math.abs(reqForceN) >= availDriveForceN * 0.96;

  // Suspension dynamic pitch & roll
  const targetPitchRad =
    -slopeRad * 0.45 -
    THREE.MathUtils.clamp((actualAccelX * comHm) / 1.4, -0.22, 0.22) +
    (tippedOver ? Math.sign(physics.comMm.x - zmpXmm) * 0.26 : 0);
  const targetRollRad =
    THREE.MathUtils.clamp((latAccel * comHm) / 1.1, -0.24, 0.24) +
    (tippedOver ? Math.sign(zmpYmm - physics.comMm.y) * 0.28 : 0);

  const speedMag = Math.hypot(nextVx, nextVy) + Math.abs(nextOmega) * 0.14;
  const nextSpin = prev.wheelSpinRad + (nextVx / Math.max(0.03, physics.effectiveRadiusM)) * safeDt;
  const nextGait = prev.gaitPhaseRad + (speedMag > 0.03 ? (3.5 + speedMag * 5.2) * safeDt : 0);

  return {
    xM: nextX,
    zM: nextZ,
    yawRad: nextYaw,
    vxMps: nextVx,
    vyMps: nextVy,
    omegaRadS: nextOmega,
    pitchRad: THREE.MathUtils.damp(prev.pitchRad, targetPitchRad, 9, safeDt),
    rollRad: THREE.MathUtils.damp(prev.rollRad, targetRollRad, 9, safeDt),
    steerRad: nextSteerRad,
    wheelSpinRad: nextSpin,
    gaitPhaseRad: nextGait,
    zmpOffsetMm: { x: Math.round(zmpXmm), y: Math.round(zmpYmm) },
    zmpMarginMm,
    wheelSlipPct,
    motorTorqueDemandNm: Number((Math.abs(appliedForceN) * physics.effectiveRadiusM).toFixed(2)),
    tippedOver,
    stallDetected,
  };
}
