import {
  BotHardwareCapability,
  SnapGridBlock,
  SnapGridEngineeringReport,
} from './snapGridBuilderEngine';

export type LogicPortType = 'number' | 'boolean';

export type LogicNodeKind =
  | 'sensor_opencv'
  | 'sensor_crop_canopy'
  | 'sensor_lidar'
  | 'sensor_ultrasonic'
  | 'sensor_surveillance'
  | 'sensor_soil'
  | 'sensor_motion'
  | 'logic_threshold'
  | 'logic_gate'
  | 'logic_pid'
  | 'logic_patrol'
  | 'logic_state'
  | 'logic_obstacle_avoid'
  | 'logic_arm_ik'
  | 'logic_tend_scheduler'
  | 'act_axle_drive'
  | 'act_tracked_drive'
  | 'act_steering'
  | 'act_hinge_servo'
  | 'act_manipulator_arm'
  | 'act_laser_weeder'
  | 'act_irrigation_pump'
  | 'act_harvester'
  | 'act_canopy_pruner'
  | 'act_auger_seeder'
  | 'act_deterrent';

export type LogicNodeCategory = 'Sensors' | 'Logic & Control' | 'Actuators';

export interface LogicPortDef {
  id: string;
  label: string;
  type: LogicPortType;
}

export interface LogicNodeSpec {
  kind: LogicNodeKind;
  title: string;
  category: LogicNodeCategory;
  requiredCapability?: BotHardwareCapability;
  inputs: LogicPortDef[];
  outputs: LogicPortDef[];
  defaultParams: Record<string, number | string>;
  description: string;
}

export const LOGIC_NODE_SPECS: Record<LogicNodeKind, LogicNodeSpec> = {
  sensor_opencv: {
    kind: 'sensor_opencv',
    title: 'OpenCV Weed Vision',
    category: 'Sensors',
    requiredCapability: 'opencv',
    inputs: [],
    outputs: [
      { id: 'weedDetected', label: 'Weed Found', type: 'boolean' },
      { id: 'weedOffsetX', label: 'Weed Offset (-1..1)', type: 'number' },
      { id: 'confidence', label: 'Confidence %', type: 'number' },
    ],
    defaultParams: { minConfidencePct: 68 },
    description: 'Reads live RGB-D weed target lock and horizontal centering offset.',
  },
  sensor_crop_canopy: {
    kind: 'sensor_crop_canopy',
    title: 'Canopy Health & Plot Scan',
    category: 'Sensors',
    requiredCapability: 'opencv',
    inputs: [],
    outputs: [
      { id: 'blightDetected', label: 'Blight Shoot', type: 'boolean' },
      { id: 'barePlotDetected', label: 'Bare Soil Spot', type: 'boolean' },
      { id: 'canopyDistM', label: 'Target Reach (m)', type: 'number' },
      { id: 'canopyOffsetX', label: 'Lateral Offset', type: 'number' },
    ],
    defaultParams: { inspectRangeM: 1.05 },
    description: 'Detects blighted leaves needing pruning, bare soil spots for reseeding, and arm target distance.',
  },
  sensor_lidar: {
    kind: 'sensor_lidar',
    title: 'LiDAR 360° Scanner',
    category: 'Sensors',
    requiredCapability: 'lidar',
    inputs: [],
    outputs: [
      { id: 'frontDistM', label: 'Front Dist (m)', type: 'number' },
      { id: 'minLeftDistM', label: 'Left Sector (m)', type: 'number' },
      { id: 'minRightDistM', label: 'Right Sector (m)', type: 'number' },
      { id: 'clearSteer', label: 'Clear Steer (-1..1)', type: 'number' },
      { id: 'hazardClose', label: 'Obstacle Near', type: 'boolean' },
    ],
    defaultParams: { safetyRadiusM: 1.65, scanRangeM: 4.5 },
    description: '360° laser raycast scanner emitting sector clearances, clear-corridor steering vector, and hazard lock.',
  },
  sensor_ultrasonic: {
    kind: 'sensor_ultrasonic',
    title: 'Ultrasonic Sonar Array',
    category: 'Sensors',
    requiredCapability: 'ultrasonic',
    inputs: [],
    outputs: [
      { id: 'leftDistM', label: 'Left Sonar (m)', type: 'number' },
      { id: 'centerDistM', label: 'Center Sonar (m)', type: 'number' },
      { id: 'rightDistM', label: 'Right Sonar (m)', type: 'number' },
      { id: 'avoidBias', label: 'Avoid Bias (-1..1)', type: 'number' },
      { id: 'echoAlert', label: 'Close Echo', type: 'boolean' },
    ],
    defaultParams: { coneHalfAngleDeg: 28, maxRangeM: 3.2, minTriggerM: 1.25 },
    description: 'Triple-sector 40kHz acoustic sonar array measuring short-range L/C/R echoes and lateral escape bias.',
  },
  sensor_surveillance: {
    kind: 'sensor_surveillance',
    title: 'Surveillance Perimeter',
    category: 'Sensors',
    requiredCapability: 'surveillance',
    inputs: [],
    outputs: [
      { id: 'intruderAlert', label: 'Intruder Alert', type: 'boolean' },
      { id: 'intruderBearing', label: 'Bearing (-1..1)', type: 'number' },
    ],
    defaultParams: { alertRangeM: 9.0 },
    description: 'Monitors estate borders for crop-snatching neighbor intrusions.',
  },
  sensor_soil: {
    kind: 'sensor_soil',
    title: 'Soil & Crop Sensor',
    category: 'Sensors',
    requiredCapability: 'soil',
    inputs: [],
    outputs: [
      { id: 'soilDry', label: 'Needs Water', type: 'boolean' },
      { id: 'cropReady', label: 'Harvest Ready', type: 'boolean' },
      { id: 'moisturePct', label: 'Moisture %', type: 'number' },
    ],
    defaultParams: { dryThresholdPct: 38 },
    description: 'Measures root-zone moisture and mature crop readiness.',
  },
  sensor_motion: {
    kind: 'sensor_motion',
    title: 'IMU & Battery Telemetry',
    category: 'Sensors',
    inputs: [],
    outputs: [
      { id: 'batteryPct', label: 'Battery %', type: 'number' },
      { id: 'speedMps', label: 'Speed m/s', type: 'number' },
      { id: 'lowBattery', label: 'Low Battery', type: 'boolean' },
    ],
    defaultParams: { lowBatteryPct: 22 },
    description: 'Onboard MCU telemetry available on all assembled rovers.',
  },
  logic_threshold: {
    kind: 'logic_threshold',
    title: 'Comparator Threshold',
    category: 'Logic & Control',
    inputs: [{ id: 'value', label: 'Value', type: 'number' }],
    outputs: [
      { id: 'passed', label: 'Condition Met', type: 'boolean' },
      { id: 'inverted', label: 'Inverted', type: 'boolean' },
    ],
    defaultParams: { op: '<', threshold: 1.5 },
    description: 'Compares numeric telemetry against a threshold (>, <, >=).',
  },
  logic_gate: {
    kind: 'logic_gate',
    title: 'Boolean Logic Gate',
    category: 'Logic & Control',
    inputs: [
      { id: 'a', label: 'Input A', type: 'boolean' },
      { id: 'b', label: 'Input B', type: 'boolean' },
    ],
    outputs: [
      { id: 'out', label: 'Result', type: 'boolean' },
      { id: 'notOut', label: 'NOT Result', type: 'boolean' },
    ],
    defaultParams: { mode: 'AND' },
    description: 'Combines two boolean signals via AND, OR, or XOR.',
  },
  logic_pid: {
    kind: 'logic_pid',
    title: 'PID Steering Controller',
    category: 'Logic & Control',
    inputs: [
      { id: 'error', label: 'Error (-1..1)', type: 'number' },
      { id: 'enable', label: 'Active', type: 'boolean' },
    ],
    outputs: [{ id: 'control', label: 'Steer Out (-1..1)', type: 'number' }],
    defaultParams: { kp: 1.15, maxOut: 0.9 },
    description: 'Proportional-integral steering scaler for smooth tracking without oscillation.',
  },
  logic_patrol: {
    kind: 'logic_patrol',
    title: 'Row Patrol Sequencer',
    category: 'Logic & Control',
    inputs: [
      { id: 'pause', label: 'Pause', type: 'boolean' },
    ],
    outputs: [
      { id: 'throttle', label: 'Drive Throttle', type: 'number' },
      { id: 'sweepSteer', label: 'Sweep Turn', type: 'number' },
    ],
    defaultParams: { cruiseThrottle: 0.72 },
    description: 'Generates steady field-row patrol throttle and row-end sweep turns.',
  },
  logic_state: {
    kind: 'logic_state',
    title: 'Priority Override Latch',
    category: 'Logic & Control',
    inputs: [
      { id: 'primary', label: 'Primary (num)', type: 'number' },
      { id: 'overrideSig', label: 'Override (num)', type: 'number' },
      { id: 'useOverride', label: 'Select Override', type: 'boolean' },
    ],
    outputs: [{ id: 'out', label: 'Selected Signal', type: 'number' }],
    defaultParams: {},
    description: 'Switches cleanly between patrol control and LiDAR/OpenCV override steering.',
  },
  logic_obstacle_avoid: {
    kind: 'logic_obstacle_avoid',
    title: 'Obstacle Avoidance Loop',
    category: 'Logic & Control',
    inputs: [
      { id: 'frontDistM', label: 'Front Dist (m)', type: 'number' },
      { id: 'leftDistM', label: 'Left Clear (m)', type: 'number' },
      { id: 'rightDistM', label: 'Right Clear (m)', type: 'number' },
      { id: 'clearSteer', label: 'Gap Vector (-1..1)', type: 'number' },
      { id: 'hazardAlert', label: 'Hazard Active', type: 'boolean' },
      { id: 'nominalSteer', label: 'Row Track Steer', type: 'number' },
      { id: 'nominalThrottle', label: 'Cruise Throttle', type: 'number' },
    ],
    outputs: [
      { id: 'correctedSteer', label: 'Avoid Steer (-1..1)', type: 'number' },
      { id: 'correctedThrottle', label: 'Loop Throttle', type: 'number' },
      { id: 'avoidanceActive', label: 'Path Correcting', type: 'boolean' },
      { id: 'crossTrackBias', label: 'Row Return Bias', type: 'number' },
    ],
    defaultParams: {
      safetyDistM: 1.55,
      stopDistM: 0.55,
      avoidGain: 1.35,
      rowReturnKp: 0.75,
    },
    description: 'Closed-loop sensor fusion controller computing detour steering, speed modulation, and row recovery.',
  },
  logic_arm_ik: {
    kind: 'logic_arm_ik',
    title: 'Arm IK & Reach Solver',
    category: 'Logic & Control',
    inputs: [
      { id: 'targetDistM', label: 'Target Dist (m)', type: 'number' },
      { id: 'lateralOffset', label: 'Lateral (-1..1)', type: 'number' },
      { id: 'engage', label: 'Engage Arm', type: 'boolean' },
    ],
    outputs: [
      { id: 'shoulderDeg', label: 'Shoulder (°)', type: 'number' },
      { id: 'elbowDeg', label: 'Elbow (°)', type: 'number' },
      { id: 'wristDeg', label: 'Wrist Yaw (°)', type: 'number' },
      { id: 'extendPct', label: 'Telescope %', type: 'number' },
      { id: 'inReach', label: 'Target In Reach', type: 'boolean' },
    ],
    defaultParams: { maxReachM: 1.25, elevationBiasDeg: 18 },
    description: 'Computes coordinated shoulder, elbow, wrist, and telescopic extension targets for canopy tasks.',
  },
  logic_tend_scheduler: {
    kind: 'logic_tend_scheduler',
    title: 'Crop Tending Arbiter',
    category: 'Logic & Control',
    inputs: [
      { id: 'weedFlag', label: 'Weed Found', type: 'boolean' },
      { id: 'blightFlag', label: 'Blight Shoot', type: 'boolean' },
      { id: 'ripeFlag', label: 'Harvest Ready', type: 'boolean' },
      { id: 'barePlotFlag', label: 'Bare Soil Spot', type: 'boolean' },
    ],
    outputs: [
      { id: 'pauseDrive', label: 'Hold Tracks', type: 'boolean' },
      { id: 'armEngage', label: 'Deploy Arm', type: 'boolean' },
      { id: 'pruneCmd', label: 'Prune / Trim', type: 'boolean' },
      { id: 'harvestCmd', label: 'Harvest Pod', type: 'boolean' },
      { id: 'seedCmd', label: 'Plant Seed', type: 'boolean' },
    ],
    defaultParams: { priorityMode: 'prune_first' },
    description: 'Prioritizes pruning, harvesting, weeding, and spot reseeding without tool collisions.',
  },
  act_axle_drive: {
    kind: 'act_axle_drive',
    title: 'Motorized Axle Drive',
    category: 'Actuators',
    requiredCapability: 'axles',
    inputs: [
      { id: 'throttle', label: 'Throttle (-1..1)', type: 'number' },
      { id: 'brake', label: 'Hold Brake', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { maxPowerPct: 95 },
    description: 'Drives wheel/track axles forward or slows when Hold Brake triggers.',
  },
  act_tracked_drive: {
    kind: 'act_tracked_drive',
    title: 'Differential Tracked Base',
    category: 'Actuators',
    requiredCapability: 'tracked_drive',
    inputs: [
      { id: 'throttle', label: 'Base Throttle', type: 'number' },
      { id: 'steerTurn', label: 'Diff Turn (-1..1)', type: 'number' },
      { id: 'slopeBoost', label: 'Slope Torque Boost', type: 'boolean' },
      { id: 'holdBrake', label: 'Hold Tracks', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { maxPowerPct: 95, diffGain: 0.75 },
    description: 'Drives modular crawler tracks with zero-radius differential steering and slope torque boost.',
  },
  act_steering: {
    kind: 'act_steering',
    title: 'Rover Steering Control',
    category: 'Actuators',
    inputs: [{ id: 'steer', label: 'Steer (-1..1)', type: 'number' }],
    outputs: [],
    defaultParams: { sensitivity: 1.0 },
    description: 'Applies differential or Ackermann hinge steering angle to the bot.',
  },
  act_hinge_servo: {
    kind: 'act_hinge_servo',
    title: 'Arm Boom & Hinge Servo',
    category: 'Actuators',
    requiredCapability: 'hinges',
    inputs: [
      { id: 'extend', label: 'Deploy Arm / Hinge', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { deployAngleDeg: 36 },
    description: 'Articulates mounted tool hinges, dual-DOF booms, rotary wrists, and shear claws.',
  },
  act_manipulator_arm: {
    kind: 'act_manipulator_arm',
    title: 'Multi-DOF Manipulator Arm',
    category: 'Actuators',
    requiredCapability: 'manipulator',
    inputs: [
      { id: 'shoulderDeg', label: 'Shoulder (°)', type: 'number' },
      { id: 'elbowDeg', label: 'Elbow (°)', type: 'number' },
      { id: 'wristDeg', label: 'Wrist Yaw (°)', type: 'number' },
      { id: 'extendPct', label: 'Telescope %', type: 'number' },
      { id: 'deploy', label: 'Arm Active', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { slewRateDegS: 65 },
    description: 'Positions shoulder boom, elbow link, rotary wrist, and linear reach mast onto crop targets.',
  },
  act_laser_weeder: {
    kind: 'act_laser_weeder',
    title: 'Optical Laser Zapper',
    category: 'Actuators',
    requiredCapability: 'laser',
    inputs: [
      { id: 'fire', label: 'Fire Beam', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { pulseMs: 65 },
    description: 'Fires precision optical laser bursts onto locked weed targets.',
  },
  act_irrigation_pump: {
    kind: 'act_irrigation_pump',
    title: 'Irrigation Pump Valve',
    category: 'Actuators',
    requiredCapability: 'pump',
    inputs: [{ id: 'irrigate', label: 'Pump On', type: 'boolean' }],
    outputs: [],
    defaultParams: { flowRateLpm: 6.5 },
    description: 'Activates moisture pump over dry crop patches.',
  },
  act_harvester: {
    kind: 'act_harvester',
    title: 'Crop Harvester Pod',
    category: 'Actuators',
    requiredCapability: 'harvester',
    inputs: [{ id: 'harvest', label: 'Harvest Now', type: 'boolean' }],
    outputs: [],
    defaultParams: { cycleSec: 2.0 },
    description: 'Collects ripe crops into market crates to earn Farm Coins.',
  },
  act_canopy_pruner: {
    kind: 'act_canopy_pruner',
    title: 'Canopy Pruner & Pollinator',
    category: 'Actuators',
    requiredCapability: 'pruner',
    inputs: [
      { id: 'prune', label: 'Prune Shoots', type: 'boolean' },
      { id: 'pollinate', label: 'Pollinate', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { shearHz: 8 },
    description: 'Trims blighted crop shoots and vibrates blossom brushes for yield boosts.',
  },
  act_auger_seeder: {
    kind: 'act_auger_seeder',
    title: 'Auger & Seed Planter',
    category: 'Actuators',
    requiredCapability: 'planter',
    inputs: [
      { id: 'plantSeed', label: 'Plunge & Seed', type: 'boolean' },
      { id: 'feedDose', label: 'Inject Feed', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { plungeDepthCm: 6 },
    description: 'Plunges spiral soil auger into bare beds to reseed crops and dose nutrients.',
  },
  act_deterrent: {
    kind: 'act_deterrent',
    title: 'Deterrent Alarm Beacon',
    category: 'Actuators',
    requiredCapability: 'deterrent',
    inputs: [{ id: 'alarm', label: 'Trigger Deterrent', type: 'boolean' }],
    outputs: [],
    defaultParams: {},
    description: 'Sounds acoustic klaxon and strobe to scare away crop-snatching intruders.',
  },
};

export const LOGIC_NODE_LIST = Object.values(LOGIC_NODE_SPECS);

export interface LogicGraphNode {
  id: string;
  kind: LogicNodeKind;
  x: number;
  y: number;
  params: Record<string, number | string>;
}

export interface LogicGraphWire {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
}

export interface BotLogicGraph {
  templateId?: string;
  nodes: LogicGraphNode[];
  wires: LogicGraphWire[];
}

export interface SensorRuntimeFrame {
  timeSec: number;
  batteryPct: number;
  speedMps: number;
  weedDetected: boolean;
  weedOffsetX: number;
  weedConfidencePct: number;
  frontObstacleDistM: number;
  clearSteer: number;
  leftSectorDistM?: number;
  rightSectorDistM?: number;
  ultrasonicLeftDistM?: number;
  ultrasonicCenterDistM?: number;
  ultrasonicRightDistM?: number;
  crossTrackErrorM?: number;
  headingErrorRad?: number;
  intruderAlert: boolean;
  intruderBearing: number;
  soilMoisturePct: number;
  cropReady: boolean;
  blightDetected?: boolean;
  barePlotDetected?: boolean;
  canopyTargetDistM?: number;
  canopyOffsetX?: number;
  slopeDeg?: number;
}

export interface EvaluatedActuatorCommands {
  axleThrottle: number;
  steerNorm: number;
  leftTrackCmd: number;
  rightTrackCmd: number;
  hingeDeployDeg: number;
  shoulderDeg: number;
  elbowDeg: number;
  wristDeg: number;
  extensionNorm: number;
  armDeployed: boolean;
  avoidanceActive: boolean;
  fireLaser: boolean;
  irrigateActive: boolean;
  harvestActive: boolean;
  pruneActive: boolean;
  pollinateActive: boolean;
  plantSeedActive: boolean;
  deterrentActive: boolean;
  nodeOutputs: Record<string, Record<string, number | boolean>>;
  missingHardwareWarnings: string[];
}

export interface BuildCoachItem {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
  actionTab?: 'builder' | 'logic';
}

export interface BuildCoachAudit {
  readyToDeploy: boolean;
  passedCount: number;
  totalCount: number;
  checks: BuildCoachItem[];
}

export function createStarterWeederGraph(): BotLogicGraph {
  return {
    templateId: 'auto_weed_zapper',
    nodes: [
      { id: 'n_opencv', kind: 'sensor_opencv', x: 40, y: 40, params: { minConfidencePct: 68 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 40, y: 215, params: { cruiseThrottle: 0.72 } },
      { id: 'n_pid', kind: 'logic_pid', x: 320, y: 65, params: { kp: 1.15, maxOut: 0.85 } },
      { id: 'n_axles', kind: 'act_axle_drive', x: 610, y: 215, params: { maxPowerPct: 95 } },
      { id: 'n_steer', kind: 'act_steering', x: 610, y: 120, params: { sensitivity: 1.0 } },
      { id: 'n_laser', kind: 'act_laser_weeder', x: 610, y: 24, params: { pulseMs: 65 } },
    ],
    wires: [
      { id: 'w_1', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_laser', toPortId: 'fire' },
      { id: 'w_2', fromNodeId: 'n_opencv', fromPortId: 'weedOffsetX', toNodeId: 'n_pid', toPortId: 'error' },
      { id: 'w_3', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_pid', toPortId: 'enable' },
      { id: 'w_4', fromNodeId: 'n_pid', fromPortId: 'control', toNodeId: 'n_steer', toPortId: 'steer' },
      { id: 'w_5', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_axles', toPortId: 'throttle' },
      { id: 'w_6', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_axles', toPortId: 'brake' },
    ],
  };
}

export function createLidarSafePatrolGraph(): BotLogicGraph {
  return {
    templateId: 'lidar_safe_patrol',
    nodes: [
      { id: 'n_opencv', kind: 'sensor_opencv', x: 40, y: 30, params: { minConfidencePct: 68 } },
      { id: 'n_lidar', kind: 'sensor_lidar', x: 40, y: 185, params: { safetyRadiusM: 1.4 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 40, y: 340, params: { cruiseThrottle: 0.78 } },
      { id: 'n_pid', kind: 'logic_pid', x: 310, y: 40, params: { kp: 1.1, maxOut: 0.85 } },
      { id: 'n_mux', kind: 'logic_state', x: 310, y: 200, params: {} },
      { id: 'n_laser', kind: 'act_laser_weeder', x: 605, y: 28, params: { pulseMs: 65 } },
      { id: 'n_steer', kind: 'act_steering', x: 605, y: 145, params: { sensitivity: 1.0 } },
      { id: 'n_axles', kind: 'act_axle_drive', x: 605, y: 265, params: { maxPowerPct: 95 } },
    ],
    wires: [
      { id: 'w_1', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_laser', toPortId: 'fire' },
      { id: 'w_2', fromNodeId: 'n_opencv', fromPortId: 'weedOffsetX', toNodeId: 'n_pid', toPortId: 'error' },
      { id: 'w_3', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_pid', toPortId: 'enable' },
      { id: 'w_4', fromNodeId: 'n_pid', fromPortId: 'control', toNodeId: 'n_mux', toPortId: 'primary' },
      { id: 'w_5', fromNodeId: 'n_lidar', fromPortId: 'clearSteer', toNodeId: 'n_mux', toPortId: 'overrideSig' },
      { id: 'w_6', fromNodeId: 'n_lidar', fromPortId: 'hazardClose', toNodeId: 'n_mux', toPortId: 'useOverride' },
      { id: 'w_7', fromNodeId: 'n_mux', fromPortId: 'out', toNodeId: 'n_steer', toPortId: 'steer' },
      { id: 'w_8', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_axles', toPortId: 'throttle' },
    ],
  };
}

export function createSurveillanceGuardGraph(): BotLogicGraph {
  return {
    templateId: 'surveillance_guard',
    nodes: [
      { id: 'n_surv', kind: 'sensor_surveillance', x: 40, y: 40, params: { alertRangeM: 9.0 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 40, y: 210, params: { cruiseThrottle: 0.74 } },
      { id: 'n_pid', kind: 'logic_pid', x: 320, y: 120, params: { kp: 1.35, maxOut: 0.95 } },
      { id: 'n_det', kind: 'act_deterrent', x: 605, y: 35, params: {} },
      { id: 'n_steer', kind: 'act_steering', x: 605, y: 145, params: { sensitivity: 1.0 } },
      { id: 'n_axles', kind: 'act_axle_drive', x: 605, y: 255, params: { maxPowerPct: 100 } },
    ],
    wires: [
      { id: 'w_1', fromNodeId: 'n_surv', fromPortId: 'intruderAlert', toNodeId: 'n_det', toPortId: 'alarm' },
      { id: 'w_2', fromNodeId: 'n_surv', fromPortId: 'intruderBearing', toNodeId: 'n_pid', toPortId: 'error' },
      { id: 'w_3', fromNodeId: 'n_surv', fromPortId: 'intruderAlert', toNodeId: 'n_pid', toPortId: 'enable' },
      { id: 'w_4', fromNodeId: 'n_pid', fromPortId: 'control', toNodeId: 'n_steer', toPortId: 'steer' },
      { id: 'w_5', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_axles', toPortId: 'throttle' },
    ],
  };
}

export function createTrackedSlopeNavigatorGraph(): BotLogicGraph {
  return {
    templateId: 'tracked_slope_navigator',
    nodes: [
      { id: 'n_opencv', kind: 'sensor_opencv', x: 35, y: 35, params: { minConfidencePct: 65 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 35, y: 210, params: { cruiseThrottle: 0.78 } },
      { id: 'n_pid', kind: 'logic_pid', x: 320, y: 120, params: { kp: 1.25, maxOut: 0.9 } },
      { id: 'n_tracks', kind: 'act_tracked_drive', x: 605, y: 195, params: { maxPowerPct: 95, diffGain: 0.75 } },
      { id: 'n_laser', kind: 'act_laser_weeder', x: 605, y: 30, params: { pulseMs: 65 } },
    ],
    wires: [
      { id: 'w_1', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_laser', toPortId: 'fire' },
      { id: 'w_2', fromNodeId: 'n_opencv', fromPortId: 'weedOffsetX', toNodeId: 'n_pid', toPortId: 'error' },
      { id: 'w_3', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_pid', toPortId: 'enable' },
      { id: 'w_4', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_tracks', toPortId: 'throttle' },
      { id: 'w_5', fromNodeId: 'n_pid', fromPortId: 'control', toNodeId: 'n_tracks', toPortId: 'steerTurn' },
      { id: 'w_6', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_tracks', toPortId: 'holdBrake' },
    ],
  };
}

export function createManipulatorCropTenderGraph(): BotLogicGraph {
  return {
    templateId: 'manipulator_crop_tender',
    nodes: [
      { id: 'n_canopy', kind: 'sensor_crop_canopy', x: 30, y: 25, params: { inspectRangeM: 1.15 } },
      { id: 'n_soil', kind: 'sensor_soil', x: 30, y: 190, params: { dryThresholdPct: 38 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 30, y: 345, params: { cruiseThrottle: 0.68 } },
      { id: 'n_arbiter', kind: 'logic_tend_scheduler', x: 305, y: 30, params: { priorityMode: 'prune_first' } },
      { id: 'n_ik', kind: 'logic_arm_ik', x: 305, y: 235, params: { maxReachM: 1.25, elevationBiasDeg: 18 } },
      { id: 'n_tracks', kind: 'act_tracked_drive', x: 600, y: 320, params: { maxPowerPct: 92, diffGain: 0.72 } },
      { id: 'n_arm', kind: 'act_manipulator_arm', x: 600, y: 135, params: { slewRateDegS: 65 } },
      { id: 'n_pruner', kind: 'act_canopy_pruner', x: 600, y: 20, params: { shearHz: 8 } },
    ],
    wires: [
      { id: 'w_1', fromNodeId: 'n_canopy', fromPortId: 'blightDetected', toNodeId: 'n_arbiter', toPortId: 'blightFlag' },
      { id: 'w_2', fromNodeId: 'n_canopy', fromPortId: 'barePlotDetected', toNodeId: 'n_arbiter', toPortId: 'barePlotFlag' },
      { id: 'w_3', fromNodeId: 'n_soil', fromPortId: 'cropReady', toNodeId: 'n_arbiter', toPortId: 'ripeFlag' },
      { id: 'w_4', fromNodeId: 'n_canopy', fromPortId: 'canopyDistM', toNodeId: 'n_ik', toPortId: 'targetDistM' },
      { id: 'w_5', fromNodeId: 'n_canopy', fromPortId: 'canopyOffsetX', toNodeId: 'n_ik', toPortId: 'lateralOffset' },
      { id: 'w_6', fromNodeId: 'n_arbiter', fromPortId: 'armEngage', toNodeId: 'n_ik', toPortId: 'engage' },
      { id: 'w_7', fromNodeId: 'n_ik', fromPortId: 'shoulderDeg', toNodeId: 'n_arm', toPortId: 'shoulderDeg' },
      { id: 'w_8', fromNodeId: 'n_ik', fromPortId: 'elbowDeg', toNodeId: 'n_arm', toPortId: 'elbowDeg' },
      { id: 'w_9', fromNodeId: 'n_ik', fromPortId: 'wristDeg', toNodeId: 'n_arm', toPortId: 'wristDeg' },
      { id: 'w_10', fromNodeId: 'n_ik', fromPortId: 'extendPct', toNodeId: 'n_arm', toPortId: 'extendPct' },
      { id: 'w_11', fromNodeId: 'n_arbiter', fromPortId: 'armEngage', toNodeId: 'n_arm', toPortId: 'deploy' },
      { id: 'w_12', fromNodeId: 'n_arbiter', fromPortId: 'pruneCmd', toNodeId: 'n_pruner', toPortId: 'prune' },
      { id: 'w_13', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_tracks', toPortId: 'throttle' },
      { id: 'w_14', fromNodeId: 'n_arbiter', fromPortId: 'pauseDrive', toNodeId: 'n_tracks', toPortId: 'holdBrake' },
    ],
  };
}

export function createLidarUltrasonicAvoidanceGraph(): BotLogicGraph {
  return {
    templateId: 'lidar_ultrasonic_avoidance',
    nodes: [
      { id: 'n_lidar', kind: 'sensor_lidar', x: 28, y: 24, params: { safetyRadiusM: 1.65, scanRangeM: 4.5 } },
      { id: 'n_sonar', kind: 'sensor_ultrasonic', x: 28, y: 196, params: { coneHalfAngleDeg: 28, maxRangeM: 3.2, minTriggerM: 1.25 } },
      { id: 'n_patrol', kind: 'logic_patrol', x: 28, y: 372, params: { cruiseThrottle: 0.78 } },
      { id: 'n_opencv', kind: 'sensor_opencv', x: 28, y: 484, params: { minConfidencePct: 68 } },
      { id: 'n_gate', kind: 'logic_gate', x: 312, y: 24, params: { mode: 'OR' } },
      {
        id: 'n_avoid',
        kind: 'logic_obstacle_avoid',
        x: 312,
        y: 162,
        params: { safetyDistM: 1.55, stopDistM: 0.55, avoidGain: 1.35, rowReturnKp: 0.75 },
      },
      { id: 'n_steer', kind: 'act_steering', x: 615, y: 160, params: { sensitivity: 1.0 } },
      { id: 'n_axles', kind: 'act_axle_drive', x: 615, y: 268, params: { maxPowerPct: 95 } },
      { id: 'n_laser', kind: 'act_laser_weeder', x: 615, y: 472, params: { pulseMs: 65 } },
    ],
    wires: [
      { id: 'w_or_a', fromNodeId: 'n_lidar', fromPortId: 'hazardClose', toNodeId: 'n_gate', toPortId: 'a' },
      { id: 'w_or_b', fromNodeId: 'n_sonar', fromPortId: 'echoAlert', toNodeId: 'n_gate', toPortId: 'b' },
      { id: 'w_av_f', fromNodeId: 'n_lidar', fromPortId: 'frontDistM', toNodeId: 'n_avoid', toPortId: 'frontDistM' },
      { id: 'w_av_l', fromNodeId: 'n_sonar', fromPortId: 'leftDistM', toNodeId: 'n_avoid', toPortId: 'leftDistM' },
      { id: 'w_av_r', fromNodeId: 'n_sonar', fromPortId: 'rightDistM', toNodeId: 'n_avoid', toPortId: 'rightDistM' },
      { id: 'w_av_c', fromNodeId: 'n_lidar', fromPortId: 'clearSteer', toNodeId: 'n_avoid', toPortId: 'clearSteer' },
      { id: 'w_av_h', fromNodeId: 'n_gate', fromPortId: 'out', toNodeId: 'n_avoid', toPortId: 'hazardAlert' },
      { id: 'w_av_nt', fromNodeId: 'n_patrol', fromPortId: 'throttle', toNodeId: 'n_avoid', toPortId: 'nominalThrottle' },
      { id: 'w_st', fromNodeId: 'n_avoid', fromPortId: 'correctedSteer', toNodeId: 'n_steer', toPortId: 'steer' },
      { id: 'w_ax', fromNodeId: 'n_avoid', fromPortId: 'correctedThrottle', toNodeId: 'n_axles', toPortId: 'throttle' },
      { id: 'w_ls', fromNodeId: 'n_opencv', fromPortId: 'weedDetected', toNodeId: 'n_laser', toPortId: 'fire' },
    ],
  };
}

export const LOGIC_GRAPH_TEMPLATES: Array<{
  id: string;
  label: string;
  summary: string;
  build: () => BotLogicGraph;
}> = [
  {
    id: 'auto_weed_zapper',
    label: 'OpenCV Weed Zapper',
    summary: 'Locks onto weeds via OpenCV, centers steering with PID, and pauses axles to laser-zap.',
    build: createStarterWeederGraph,
  },
  {
    id: 'lidar_ultrasonic_avoidance',
    label: 'LiDAR + Ultrasonic Avoidance Loop',
    summary: 'Fuses 360° LiDAR corridor scanning with L/C/R ultrasonic cones for closed-loop path correction.',
    build: createLidarUltrasonicAvoidanceGraph,
  },
  {
    id: 'tracked_slope_navigator',
    label: 'Tracked Base Slope Crawler',
    summary: 'Differential crawler track steering tuned for wet monsoon mud and steep terrace climbs.',
    build: createTrackedSlopeNavigatorGraph,
  },
  {
    id: 'manipulator_crop_tender',
    label: 'Articulated Arm Crop Tender',
    summary: 'Solves 2-link arm IK, extends telescopic reach mast, and prunes/tends canopy targets.',
    build: createManipulatorCropTenderGraph,
  },
  {
    id: 'lidar_safe_patrol',
    label: 'LiDAR + Vision Navigator',
    summary: 'Combines OpenCV weed targeting with 360° LiDAR obstacle override steering.',
    build: createLidarSafePatrolGraph,
  },
  {
    id: 'surveillance_guard',
    label: 'Surveillance Perimeter Guard',
    summary: 'Detects border crop snatchers, steers toward intruders, and triggers warning deterrent.',
    build: createSurveillanceGuardGraph,
  },
];

export function auditBotBuildAndProgram(
  blocks: SnapGridBlock[],
  graph: BotLogicGraph,
  physics: SnapGridEngineeringReport
): BuildCoachAudit {
  const capSet = new Set(physics.capabilities);
  const missingHardwareNodes = graph.nodes.filter((n) => {
    const req = LOGIC_NODE_SPECS[n.kind]?.requiredCapability;
    return Boolean(req && !capSet.has(req));
  });

  const hasSensor = graph.nodes.some((n) => LOGIC_NODE_SPECS[n.kind]?.category === 'Sensors');
  const hasAxleWire = graph.wires.some((w) => {
    const targetNode = graph.nodes.find((n) => n.id === w.toNodeId);
    return targetNode?.kind === 'act_axle_drive' || targetNode?.kind === 'act_tracked_drive';
  });
  const hasToolWire = graph.wires.some((w) => {
    const targetNode = graph.nodes.find((n) => n.id === w.toNodeId);
    return (
      targetNode &&
      [
        'act_laser_weeder',
        'act_irrigation_pump',
        'act_harvester',
        'act_deterrent',
        'act_manipulator_arm',
        'act_canopy_pruner',
        'act_auger_seeder',
      ].includes(targetNode.kind)
    );
  });

  const checks: BuildCoachItem[] = [
    {
      id: 'coach_connectivity',
      title: 'Frame Connectivity',
      passed: blocks.length >= 3 && physics.disconnectedBlockIds.length === 0,
      detail:
        physics.disconnectedBlockIds.length === 0
          ? 'All blocks are physically attached to the chassis spine.'
          : `${physics.disconnectedBlockIds.length} floating block(s) must snap onto the frame.`,
      actionTab: 'builder',
    },
    {
      id: 'coach_drivetrain',
      title: 'Mobility & Power Pack',
      passed:
        physics.poweredAxleCount >= 2 &&
        physics.wheelCount >= 2 &&
        physics.batteryCapacityWh > 0,
      detail:
        physics.batteryCapacityWh <= 0
          ? 'Add a 24V or 48V battery pack in the Snap-Grid Builder.'
          : physics.poweredAxleCount < 2 || physics.wheelCount < 2
          ? 'Mount at least 2 powered axles + wheels/tracks.'
          : `${physics.poweredAxleCount} powered axles, ${physics.wheelCount} wheels (${physics.estRuntimeMin}m runtime).`,
      actionTab: 'builder',
    },
    {
      id: 'coach_hardware_match',
      title: 'Hardware-to-Program Match',
      passed: missingHardwareNodes.length === 0,
      detail:
        missingHardwareNodes.length === 0
          ? 'Every logic node matches installed physical robot parts.'
          : `Missing hardware on chassis for: ${missingHardwareNodes
              .map((n) => LOGIC_NODE_SPECS[n.kind].title)
              .join(', ')}.`,
      actionTab: 'builder',
    },
    {
      id: 'coach_axle_wire',
      title: 'Drive Logic Wired',
      passed: hasSensor && hasAxleWire,
      detail: hasAxleWire
        ? 'Drive axle node is receiving live throttle/control signals.'
        : 'Connect a Patrol or Sensor output to Motorized Axle Drive.',
      actionTab: 'logic',
    },
    {
      id: 'coach_tool_wire',
      title: 'Autonomous Tool Trigger Wired',
      passed: hasToolWire,
      detail: hasToolWire
        ? 'At least one agricultural or security tool is wired to sensor logic.'
        : 'Wire a sensor/logic node to Laser Zapper, Pump, Harvester, or Deterrent.',
      actionTab: 'logic',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    readyToDeploy: passedCount === checks.length,
    passedCount,
    totalCount: checks.length,
    checks,
  };
}

/**
 * Pure deterministic, eval-free Main Assembly logic graph compiler & per-tick evaluator.
 * Strictly blocks output signals for hardware capabilities not mounted on the active bot.
 */
export function evaluateBotLogicGraph(
  graph: BotLogicGraph,
  capabilities: BotHardwareCapability[],
  sensorFrame: SensorRuntimeFrame
): EvaluatedActuatorCommands {
  const capSet = new Set(capabilities);
  const nodeMap = new Map<string, LogicGraphNode>();
  for (const n of graph.nodes) nodeMap.set(n.id, n);

  const missingHardwareWarnings: string[] = [];
  const nodeOutputs: Record<string, Record<string, number | boolean>> = {};

  // Helper to read connected value on a node's input port (single pass + recursion depth guard)
  const visited = new Set<string>();

  const evalNode = (nodeId: string, depth = 0): Record<string, number | boolean> => {
    if (nodeOutputs[nodeId]) return nodeOutputs[nodeId];
    const node = nodeMap.get(nodeId);
    if (!node || depth > 16 || visited.has(nodeId)) return {};

    visited.add(nodeId);
    const spec = LOGIC_NODE_SPECS[node.kind];
    if (spec?.requiredCapability && !capSet.has(spec.requiredCapability)) {
      missingHardwareWarnings.push(
        `${spec.title} blocked: missing "${spec.requiredCapability}" block on rover.`
      );
      nodeOutputs[nodeId] = {};
      visited.delete(nodeId);
      return {};
    }

    const readInput = (portId: string, fallback: number | boolean): number | boolean => {
      const wire = graph.wires.find((w) => w.toNodeId === nodeId && w.toPortId === portId);
      if (!wire) return fallback;
      const srcOutputs = evalNode(wire.fromNodeId, depth + 1);
      const val = srcOutputs[wire.fromPortId];
      return val !== undefined ? val : fallback;
    };

    const out: Record<string, number | boolean> = {};
    switch (node.kind) {
      case 'sensor_opencv': {
        const minConf = Number(node.params.minConfidencePct ?? 68);
        const locked = sensorFrame.weedDetected && sensorFrame.weedConfidencePct >= minConf;
        out.weedDetected = locked;
        out.weedOffsetX = locked ? sensorFrame.weedOffsetX : 0;
        out.confidence = sensorFrame.weedConfidencePct;
        break;
      }
      case 'sensor_crop_canopy': {
        const maxRange = Number(node.params.inspectRangeM ?? 1.05);
        const dist = sensorFrame.canopyTargetDistM ?? 0.72;
        out.blightDetected = Boolean(sensorFrame.blightDetected) && dist <= maxRange + 0.35;
        out.barePlotDetected = Boolean(sensorFrame.barePlotDetected) && dist <= maxRange + 0.35;
        out.canopyDistM = dist;
        out.canopyOffsetX = sensorFrame.canopyOffsetX ?? sensorFrame.weedOffsetX * 0.6;
        break;
      }
      case 'sensor_lidar': {
        const safetyM = Number(node.params.safetyRadiusM ?? 1.65);
        const scanRangeM = Number(node.params.scanRangeM ?? 4.5);
        const front = Math.min(scanRangeM, sensorFrame.frontObstacleDistM);
        const leftSec = Math.min(scanRangeM, sensorFrame.leftSectorDistM ?? sensorFrame.ultrasonicLeftDistM ?? scanRangeM);
        const rightSec = Math.min(scanRangeM, sensorFrame.rightSectorDistM ?? sensorFrame.ultrasonicRightDistM ?? scanRangeM);
        out.frontDistM = Number(front.toFixed(2));
        out.minLeftDistM = Number(leftSec.toFixed(2));
        out.minRightDistM = Number(rightSec.toFixed(2));
        out.clearSteer = Number(Math.max(-1, Math.min(1, sensorFrame.clearSteer)).toFixed(3));
        out.hazardClose = front < safetyM || leftSec < safetyM * 0.72 || rightSec < safetyM * 0.72;
        break;
      }
      case 'sensor_ultrasonic': {
        const maxRange = Number(node.params.maxRangeM ?? 3.2);
        const triggerM = Number(node.params.minTriggerM ?? 1.25);
        const leftM = Math.min(maxRange, sensorFrame.ultrasonicLeftDistM ?? sensorFrame.leftSectorDistM ?? maxRange);
        const centerM = Math.min(maxRange, sensorFrame.ultrasonicCenterDistM ?? sensorFrame.frontObstacleDistM);
        const rightM = Math.min(maxRange, sensorFrame.ultrasonicRightDistM ?? sensorFrame.rightSectorDistM ?? maxRange);
        const rawBias = (leftM - rightM) / Math.max(0.6, maxRange * 0.65);
        const avoidBias =
          Math.abs(rawBias) < 0.08 && centerM < triggerM
            ? sensorFrame.clearSteer !== 0
              ? Math.sign(sensorFrame.clearSteer) * 0.65
              : 0.65
            : Math.max(-1, Math.min(1, rawBias));
        out.leftDistM = Number(leftM.toFixed(2));
        out.centerDistM = Number(centerM.toFixed(2));
        out.rightDistM = Number(rightM.toFixed(2));
        out.avoidBias = Number(avoidBias.toFixed(3));
        out.echoAlert = Math.min(leftM, centerM, rightM) < triggerM;
        break;
      }
      case 'sensor_surveillance': {
        out.intruderAlert = sensorFrame.intruderAlert;
        out.intruderBearing = sensorFrame.intruderAlert ? sensorFrame.intruderBearing : 0;
        break;
      }
      case 'sensor_soil': {
        const dryThresh = Number(node.params.dryThresholdPct ?? 38);
        out.moisturePct = sensorFrame.soilMoisturePct;
        out.soilDry = sensorFrame.soilMoisturePct < dryThresh;
        out.cropReady = sensorFrame.cropReady;
        break;
      }
      case 'sensor_motion': {
        const lowBat = Number(node.params.lowBatteryPct ?? 22);
        out.batteryPct = sensorFrame.batteryPct;
        out.speedMps = sensorFrame.speedMps;
        out.lowBattery = sensorFrame.batteryPct < lowBat;
        break;
      }
      case 'logic_threshold': {
        const v = Number(readInput('value', 0));
        const thresh = Number(node.params.threshold ?? 1.5);
        const op = String(node.params.op ?? '<');
        const passed =
          op === '>' ? v > thresh : op === '>=' ? v >= thresh : v < thresh;
        out.passed = passed;
        out.inverted = !passed;
        break;
      }
      case 'logic_gate': {
        const a = Boolean(readInput('a', false));
        const b = Boolean(readInput('b', false));
        const mode = String(node.params.mode ?? 'AND');
        const res = mode === 'OR' ? a || b : mode === 'XOR' ? a !== b : a && b;
        out.out = res;
        out.notOut = !res;
        break;
      }
      case 'logic_pid': {
        const err = Number(readInput('error', 0));
        const active = Boolean(readInput('enable', true));
        const kp = Number(node.params.kp ?? 1.15);
        const maxOut = Number(node.params.maxOut ?? 0.9);
        out.control = active
          ? Math.max(-maxOut, Math.min(maxOut, err * kp))
          : 0;
        break;
      }
      case 'logic_patrol': {
        const pause = Boolean(readInput('pause', false));
        const cruise = Number(node.params.cruiseThrottle ?? 0.72);
        out.throttle = pause ? 0 : cruise;
        out.sweepSteer = Math.sin(sensorFrame.timeSec * 0.45) * 0.25;
        break;
      }
      case 'logic_state': {
        const primary = Number(readInput('primary', 0));
        const ov = Number(readInput('overrideSig', 0));
        const useOv = Boolean(readInput('useOverride', false));
        out.out = useOv ? ov : primary;
        break;
      }
      case 'logic_obstacle_avoid': {
        const safetyDistM = Math.max(0.6, Number(node.params.safetyDistM ?? 1.55));
        const stopDistM = Math.max(0.25, Math.min(safetyDistM - 0.15, Number(node.params.stopDistM ?? 0.55)));
        const avoidGain = Math.max(0.4, Math.min(2.4, Number(node.params.avoidGain ?? 1.35)));
        const rowReturnKp = Math.max(0.1, Math.min(2.0, Number(node.params.rowReturnKp ?? 0.75)));

        const frontDistM = Number(readInput('frontDistM', sensorFrame.frontObstacleDistM));
        const leftDistM = Number(readInput('leftDistM', sensorFrame.ultrasonicLeftDistM ?? sensorFrame.leftSectorDistM ?? 3.2));
        const rightDistM = Number(readInput('rightDistM', sensorFrame.ultrasonicRightDistM ?? sensorFrame.rightSectorDistM ?? 3.2));
        const clearSteer = Number(readInput('clearSteer', sensorFrame.clearSteer));
        const hazardAlert = Boolean(readInput('hazardAlert', false));
        const nominalSteer = Number(readInput('nominalSteer', 0));
        const nominalThrottle = Number(readInput('nominalThrottle', 0.72));

        const minClearM = Math.min(frontDistM, leftDistM * 1.1, rightDistM * 1.1);
        const crossTrackErrM = sensorFrame.crossTrackErrorM ?? 0;
        const headingErrRad = sensorFrame.headingErrorRad ?? 0;
        const crossTrackBias = Math.max(
          -0.68,
          Math.min(0.68, -crossTrackErrM * rowReturnKp - headingErrRad * 0.85)
        );

        const avoidanceActive = hazardAlert || minClearM < safetyDistM || frontDistM < safetyDistM;
        let correctedSteer = Math.max(-1, Math.min(1, nominalSteer + crossTrackBias));
        let correctedThrottle = nominalThrottle;

        if (avoidanceActive) {
          const urgency = Math.max(
            0,
            Math.min(1, (safetyDistM - minClearM) / Math.max(0.25, safetyDistM - stopDistM * 0.6))
          );
          const sideDiff = Math.min(2.8, leftDistM) - Math.min(2.8, rightDistM);
          let repulsive = (sideDiff * 0.65 + clearSteer * 0.75) * avoidGain;
          if (Math.abs(repulsive) < 0.28) {
            const fallbackDir = clearSteer !== 0 ? Math.sign(clearSteer) : crossTrackErrM >= 0 ? -1 : 1;
            repulsive = fallbackDir * 0.78 * avoidGain;
          }
          correctedSteer = Math.max(
            -1,
            Math.min(1, repulsive * (0.55 + 0.45 * urgency) + crossTrackBias * 0.14 + nominalSteer * 0.18)
          );
          if (frontDistM < stopDistM) {
            correctedThrottle = Math.min(nominalThrottle, 0.22);
          } else {
            const speedScale = Math.max(0.36, 1 - 0.52 * urgency);
            correctedThrottle = Number((nominalThrottle * speedScale).toFixed(3));
          }
        }

        out.correctedSteer = Number(correctedSteer.toFixed(3));
        out.correctedThrottle = Number(correctedThrottle.toFixed(3));
        out.avoidanceActive = avoidanceActive;
        out.crossTrackBias = Number(crossTrackBias.toFixed(3));
        break;
      }
      case 'logic_arm_ik': {
        const targetDistM = Math.max(0.1, Number(readInput('targetDistM', 0.68)));
        const latOffset = Math.max(-1, Math.min(1, Number(readInput('lateralOffset', 0))));
        const engage = Boolean(readInput('engage', false));
        const maxReachM = Math.max(0.4, Number(node.params.maxReachM ?? 1.25));
        const elevBias = Number(node.params.elevationBiasDeg ?? 18);
        const reachRatio = Math.min(1, targetDistM / maxReachM);
        const inReach = engage && targetDistM <= maxReachM;

        out.shoulderDeg = engage ? Number((elevBias + reachRatio * 28).toFixed(1)) : 0;
        out.elbowDeg = engage ? Number((-14 - (1 - reachRatio) * 34).toFixed(1)) : 0;
        out.wristDeg = engage ? Number((latOffset * 42).toFixed(1)) : 0;
        out.extendPct = engage ? Math.round(reachRatio * 100) : 0;
        out.inReach = inReach;
        break;
      }
      case 'logic_tend_scheduler': {
        const weed = Boolean(readInput('weedFlag', false));
        const blight = Boolean(readInput('blightFlag', false));
        const ripe = Boolean(readInput('ripeFlag', false));
        const bare = Boolean(readInput('barePlotFlag', false));
        const mode = String(node.params.priorityMode ?? 'prune_first');

        let pruneCmd = false;
        let harvestCmd = false;
        let seedCmd = false;

        if (mode === 'harvest_first') {
          if (ripe) harvestCmd = true;
          else if (blight) pruneCmd = true;
          else if (bare) seedCmd = true;
        } else {
          if (blight) pruneCmd = true;
          else if (ripe) harvestCmd = true;
          else if (bare) seedCmd = true;
        }

        const armEngage = pruneCmd || harvestCmd || seedCmd;
        out.pauseDrive = armEngage || weed;
        out.armEngage = armEngage;
        out.pruneCmd = pruneCmd;
        out.harvestCmd = harvestCmd;
        out.seedCmd = seedCmd;
        break;
      }
      case 'act_axle_drive': {
        const throttle = Number(readInput('throttle', 0));
        const brake = Boolean(readInput('brake', false));
        const maxPct = Math.max(0.1, Math.min(1, Number(node.params.maxPowerPct ?? 95) / 100));
        out.throttleCmd = brake ? 0 : Math.max(-1, Math.min(1, throttle * maxPct));
        break;
      }
      case 'act_tracked_drive': {
        const throttle = Number(readInput('throttle', 0));
        const steerTurn = Number(readInput('steerTurn', 0));
        const slopeBoost = Boolean(readInput('slopeBoost', false));
        const brake = Boolean(readInput('holdBrake', false));
        const maxPct = Math.max(0.15, Math.min(1, Number(node.params.maxPowerPct ?? 95) / 100));
        const diffGain = Math.max(0.2, Math.min(1.2, Number(node.params.diffGain ?? 0.75)));
        const boost = slopeBoost || (sensorFrame.slopeDeg ?? 0) >= 10 ? 1.12 : 1.0;

        if (brake) {
          out.leftTrackCmd = 0;
          out.rightTrackCmd = 0;
          out.throttleCmd = 0;
          out.steerCmd = 0;
        } else {
          const left = Math.max(-1, Math.min(1, (throttle + steerTurn * diffGain) * maxPct * boost));
          const right = Math.max(-1, Math.min(1, (throttle - steerTurn * diffGain) * maxPct * boost));
          out.leftTrackCmd = Number(left.toFixed(3));
          out.rightTrackCmd = Number(right.toFixed(3));
          out.throttleCmd = Number(((left + right) / 2).toFixed(3));
          out.steerCmd = Number(Math.max(-1, Math.min(1, steerTurn)).toFixed(3));
        }
        break;
      }
      case 'act_steering': {
        const steer = Number(readInput('steer', 0));
        const sens = Number(node.params.sensitivity ?? 1.0);
        out.steerCmd = Math.max(-1, Math.min(1, steer * sens));
        break;
      }
      case 'act_hinge_servo': {
        const ext = Boolean(readInput('extend', false));
        const deployDeg = Number(node.params.deployAngleDeg ?? 32);
        out.angleDeg = ext ? deployDeg : 0;
        break;
      }
      case 'act_manipulator_arm': {
        const deploy = Boolean(readInput('deploy', false));
        const shoulderDeg = deploy ? Number(readInput('shoulderDeg', 28)) : 0;
        const elbowDeg = deploy ? Number(readInput('elbowDeg', -22)) : 0;
        const wristDeg = deploy ? Number(readInput('wristDeg', 0)) : 0;
        const extendPct = deploy ? Math.max(0, Math.min(100, Number(readInput('extendPct', 50)))) : 0;
        out.deployed = deploy;
        out.shoulderDeg = shoulderDeg;
        out.elbowDeg = elbowDeg;
        out.wristDeg = wristDeg;
        out.extensionNorm = Number((extendPct / 100).toFixed(2));
        break;
      }
      case 'act_laser_weeder': {
        out.fireCmd = Boolean(readInput('fire', false));
        break;
      }
      case 'act_irrigation_pump': {
        out.irrigateCmd = Boolean(readInput('irrigate', false));
        break;
      }
      case 'act_harvester': {
        out.harvestCmd = Boolean(readInput('harvest', false));
        break;
      }
      case 'act_canopy_pruner': {
        out.pruneCmd = Boolean(readInput('prune', false));
        out.pollinateCmd = Boolean(readInput('pollinate', false));
        break;
      }
      case 'act_auger_seeder': {
        out.plantSeedCmd = Boolean(readInput('plantSeed', false)) || Boolean(readInput('feedDose', false));
        break;
      }
      case 'act_deterrent': {
        out.deterrentCmd = Boolean(readInput('alarm', false));
        break;
      }
    }

    nodeOutputs[nodeId] = out;
    visited.delete(nodeId);
    return out;
  };

  let axleThrottle = 0;
  let steerNorm = 0;
  let leftTrackCmd = 0;
  let rightTrackCmd = 0;
  let hingeDeployDeg = 0;
  let shoulderDeg = 0;
  let elbowDeg = 0;
  let wristDeg = 0;
  let extensionNorm = 0;
  let armDeployed = false;
  let avoidanceActive = false;
  let fireLaser = false;
  let irrigateActive = false;
  let harvestActive = false;
  let pruneActive = false;
  let pollinateActive = false;
  let plantSeedActive = false;
  let deterrentActive = false;

  for (const node of graph.nodes) {
    const out = evalNode(node.id, 0);
    if (node.kind === 'logic_obstacle_avoid' && Boolean(out.avoidanceActive)) {
      avoidanceActive = true;
    }
    if (node.kind === 'sensor_lidar' && Boolean(out.hazardClose)) {
      avoidanceActive = true;
    }
    if (node.kind === 'sensor_ultrasonic' && Boolean(out.echoAlert)) {
      avoidanceActive = true;
    }
    if (node.kind === 'act_axle_drive' && typeof out.throttleCmd === 'number') {
      axleThrottle = out.throttleCmd;
    }
    if (node.kind === 'act_tracked_drive') {
      if (typeof out.leftTrackCmd === 'number') leftTrackCmd = out.leftTrackCmd;
      if (typeof out.rightTrackCmd === 'number') rightTrackCmd = out.rightTrackCmd;
      if (typeof out.throttleCmd === 'number') axleThrottle = out.throttleCmd;
      if (typeof out.steerCmd === 'number') steerNorm = out.steerCmd;
    }
    if (node.kind === 'act_steering' && typeof out.steerCmd === 'number') {
      steerNorm = out.steerCmd;
    }
    if (node.kind === 'act_hinge_servo' && typeof out.angleDeg === 'number') {
      hingeDeployDeg = out.angleDeg;
    }
    if (node.kind === 'act_manipulator_arm') {
      armDeployed = Boolean(out.deployed);
      if (typeof out.shoulderDeg === 'number') {
        shoulderDeg = out.shoulderDeg;
        hingeDeployDeg = out.shoulderDeg;
      }
      if (typeof out.elbowDeg === 'number') elbowDeg = out.elbowDeg;
      if (typeof out.wristDeg === 'number') wristDeg = out.wristDeg;
      if (typeof out.extensionNorm === 'number') extensionNorm = out.extensionNorm;
    }
    if (node.kind === 'act_laser_weeder' && Boolean(out.fireCmd)) {
      fireLaser = true;
    }
    if (node.kind === 'act_irrigation_pump' && Boolean(out.irrigateCmd)) {
      irrigateActive = true;
    }
    if (node.kind === 'act_harvester' && Boolean(out.harvestCmd)) {
      harvestActive = true;
    }
    if (node.kind === 'act_canopy_pruner') {
      if (Boolean(out.pruneCmd)) pruneActive = true;
      if (Boolean(out.pollinateCmd)) pollinateActive = true;
    }
    if (node.kind === 'act_auger_seeder' && Boolean(out.plantSeedCmd)) {
      plantSeedActive = true;
    }
    if (node.kind === 'act_deterrent' && Boolean(out.deterrentCmd)) {
      deterrentActive = true;
    }
  }

  return {
    axleThrottle,
    steerNorm,
    leftTrackCmd,
    rightTrackCmd,
    hingeDeployDeg,
    shoulderDeg,
    elbowDeg,
    wristDeg,
    extensionNorm,
    armDeployed,
    avoidanceActive,
    fireLaser,
    irrigateActive,
    harvestActive,
    pruneActive,
    pollinateActive,
    plantSeedActive,
    deterrentActive,
    nodeOutputs,
    missingHardwareWarnings: Array.from(new Set(missingHardwareNodesWarnings(missingHardwareWarnings))),
  };
}

function missingHardwareNodesWarnings(list: string[]): string[] {
  return list;
}
