import {
  BotHardwareCapability,
  SnapGridBlock,
  SnapGridEngineeringReport,
} from './snapGridBuilderEngine';
import CAREER_GRAPH_PORTS from '../../functions/careerGraphPorts.json';

const careerGraphPorts = CAREER_GRAPH_PORTS as Record<string, { inputs: Record<string, string>; outputs: Record<string, string> }>;

export type LogicPortType = 'number' | 'boolean';

export type LogicNodeKind =
  | 'sensor_opencv'
  | 'sensor_lidar'
  | 'sensor_surveillance'
  | 'sensor_soil'
  | 'sensor_motion'
  | 'logic_threshold'
  | 'logic_gate'
  | 'logic_pid'
  | 'logic_field_route'
  | 'logic_patrol'
  | 'logic_state'
  | 'act_axle_drive'
  | 'act_steering'
  | 'act_hinge_servo'
  | 'act_laser_weeder'
  | 'act_irrigation_pump'
  | 'act_harvester'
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
  sensor_lidar: {
    kind: 'sensor_lidar',
    title: 'LiDAR 360° Scanner',
    category: 'Sensors',
    requiredCapability: 'lidar',
    inputs: [],
    outputs: [
      { id: 'frontDistM', label: 'Front Dist (m)', type: 'number' },
      { id: 'clearSteer', label: 'Clear Steer (-1..1)', type: 'number' },
      { id: 'hazardClose', label: 'Obstacle Near', type: 'boolean' },
    ],
    defaultParams: { safetyRadiusM: 1.4 },
    description: 'Emits shortest forward obstacle distance and obstacle-avoidance turn vector.',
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
  logic_field_route: {
    kind: 'logic_field_route',
    title: 'Field Route Controller',
    category: 'Logic & Control',
    inputs: [],
    outputs: [
      { id: 'throttle', label: 'Drive Throttle', type: 'number' },
      { id: 'steer', label: 'Steer', type: 'number' },
    ],
    defaultParams: {},
    description: 'Follows the verified field route using simulated localization. Available in Verified Field.',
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
    title: 'Tool Hinge Servo',
    category: 'Actuators',
    requiredCapability: 'hinges',
    inputs: [
      { id: 'extend', label: 'Deploy Tool', type: 'boolean' },
    ],
    outputs: [],
    defaultParams: { deployAngleDeg: 32 },
    description: 'Articulates mounted tool hinges downward during field operations.',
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

export interface CareerProgramAudit {
  validWireCount: number;
  hasSensorToActuatorPath: boolean;
}

/** Count unique, type-compatible graph connections and require a directed
 * signal path from a sensor through the graph to an actuator. */
export function auditCareerProgramGraph(graph: BotLogicGraph | null | undefined): CareerProgramAudit {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.wires)) {
    return { validWireCount: 0, hasSensorToActuatorPath: false };
  }
  const nodes = new Map(graph.nodes.filter((node) => Boolean(node?.id && careerGraphPorts[node.kind]))
    .map((node) => [node.id, node]));
  const edges = new Map<string, string[]>();
  const uniqueWires = new Set<string>();
  let validWireCount = 0;
  for (const wire of graph.wires) {
    const from = nodes.get(wire?.fromNodeId);
    const to = nodes.get(wire?.toNodeId);
    const fromPortType = from && careerGraphPorts[from.kind]?.outputs[wire?.fromPortId];
    const toPortType = to && careerGraphPorts[to.kind]?.inputs[wire?.toPortId];
    if (!from || !to || from.id === to.id || !fromPortType || !toPortType || fromPortType !== toPortType) continue;
    const wireKey = `${from.id}:${wire.fromPortId}->${to.id}:${wire.toPortId}`;
    if (uniqueWires.has(wireKey)) continue;
    uniqueWires.add(wireKey);
    validWireCount += 1;
    const outgoing = edges.get(from.id) ?? [];
    outgoing.push(to.id);
    edges.set(from.id, outgoing);
  }

  const sensorIds = [...nodes.values()].filter((node) => node.kind.startsWith('sensor_')).map((node) => node.id);
  const actuatorIds = new Set([...nodes.values()].filter((node) => node.kind.startsWith('act_')).map((node) => node.id));
  const visited = new Set<string>();
  const queue = sensorIds.slice();
  while (queue.length > 0) {
    const nodeId = queue.shift()!;
    if (actuatorIds.has(nodeId)) return { validWireCount, hasSensorToActuatorPath: true };
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    for (const targetId of edges.get(nodeId) ?? []) if (!visited.has(targetId)) queue.push(targetId);
  }
  return { validWireCount, hasSensorToActuatorPath: false };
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
  intruderAlert: boolean;
  intruderBearing: number;
  soilMoisturePct: number;
  cropReady: boolean;
  fieldRouteThrottle?: number;
  fieldRouteSteer?: number;
}

export interface EvaluatedActuatorCommands {
  axleThrottle: number;
  steerNorm: number;
  avoidanceActive: boolean;
  hingeDeployDeg: number;
  fireLaser: boolean;
  irrigateActive: boolean;
  harvestActive: boolean;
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

export function createVerifiedHarvestGraph(): BotLogicGraph {
  const graph = createStarterWeederGraph();
  graph.templateId = 'verified_field_route';
  graph.nodes = graph.nodes.filter(n => n.id !== 'n_patrol' && n.id !== 'n_pid');
  graph.nodes.push({ id:'n_route', kind:'logic_field_route', x:320, y:220, params:{} });
  graph.wires = graph.wires.filter(w => !['w_2','w_3','w_4','w_5','w_6'].includes(w.id));
  graph.wires.push(
    { id:'w_route_drive', fromNodeId:'n_route', fromPortId:'throttle', toNodeId:'n_axles', toPortId:'throttle' },
    { id:'w_route_steer', fromNodeId:'n_route', fromPortId:'steer', toNodeId:'n_steer', toPortId:'steer' },
  );
  return graph;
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
  {
    id: 'verified_field_route',
    label: 'Verified Field Harvest',
    summary: 'Follows the field route with simulated localization and triggers the weeder from vision.',
    build: createVerifiedHarvestGraph,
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
    return targetNode?.kind === 'act_axle_drive';
  });
  const hasToolWire = graph.wires.some((w) => {
    const targetNode = graph.nodes.find((n) => n.id === w.toNodeId);
    return (
      targetNode &&
      ['act_laser_weeder', 'act_irrigation_pump', 'act_harvester', 'act_deterrent'].includes(
        targetNode.kind
      )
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
      case 'sensor_lidar': {
        const safetyM = Number(node.params.safetyRadiusM ?? 1.4);
        out.frontDistM = sensorFrame.frontObstacleDistM;
        out.clearSteer = sensorFrame.clearSteer;
        out.hazardClose = sensorFrame.frontObstacleDistM < safetyM;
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
      case 'logic_field_route': {
        out.throttle = sensorFrame.fieldRouteThrottle ?? 0;
        out.steer = sensorFrame.fieldRouteSteer ?? 0;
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
      case 'act_axle_drive': {
        const throttle = Number(readInput('throttle', 0));
        const brake = Boolean(readInput('brake', false));
        const maxPct = Math.max(0.1, Math.min(1, Number(node.params.maxPowerPct ?? 95) / 100));
        out.throttleCmd = brake ? 0 : Math.max(-1, Math.min(1, throttle * maxPct));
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
  let avoidanceActive = false;
  let hingeDeployDeg = 0;
  let fireLaser = false;
  let irrigateActive = false;
  let harvestActive = false;
  let deterrentActive = false;

  for (const node of graph.nodes) {
    const out = evalNode(node.id, 0);
    if (node.kind === 'sensor_lidar' && Boolean(out.hazardClose)) avoidanceActive = true;
    if (node.kind === 'act_axle_drive' && typeof out.throttleCmd === 'number') {
      axleThrottle = out.throttleCmd;
    }
    if (node.kind === 'act_steering' && typeof out.steerCmd === 'number') {
      steerNorm = out.steerCmd;
    }
    if (node.kind === 'act_hinge_servo' && typeof out.angleDeg === 'number') {
      hingeDeployDeg = out.angleDeg;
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
    if (node.kind === 'act_deterrent' && Boolean(out.deterrentCmd)) {
      deterrentActive = true;
    }
  }

  return {
    axleThrottle,
    steerNorm,
    avoidanceActive,
    hingeDeployDeg,
    fireLaser,
    irrigateActive,
    harvestActive,
    deterrentActive,
    nodeOutputs,
    missingHardwareWarnings: Array.from(new Set(missingHardwareNodesWarnings(missingHardwareWarnings))),
  };
}

function missingHardwareNodesWarnings(list: string[]): string[] {
  return list;
}
