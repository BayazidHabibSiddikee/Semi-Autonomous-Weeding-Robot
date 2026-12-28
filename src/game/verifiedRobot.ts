import {
  SNAP_GRID_PART_CATALOG, solveSnapGridEngineering, type SnapGridBlock, type SnapGridPartId,
  type SnapGridEngineeringReport,
} from './snapGridBuilderEngine';
import {
  LOGIC_NODE_SPECS, auditCareerProgramGraph, type BotLogicGraph, type LogicNodeKind,
} from './botLogicGraphEngine';
import PORTS from '../../functions/careerGraphPorts.json';

export type VerifiedRobotMode = 'manual' | 'assist' | 'program';
export interface VerifiedRobot {
  designId: string;
  mode: VerifiedRobotMode;
  blocks: SnapGridBlock[];
  graph: BotLogicGraph;
  revision: string;
}
const ports = PORTS as Record<string, { inputs: Record<string,string>; outputs: Record<string,string> }>;
const validId = (id: unknown): id is string => typeof id === 'string'
  && /^[a-zA-Z0-9_-]{1,48}$/.test(id) && !['__proto__','prototype','constructor'].includes(id);
const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v));
function fail(message: string): never { throw new Error(message); }
function integer(v: unknown, low: number, high: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= low && v <= high;
}

/** Parse editor data at the trust boundary. Derived mass and power are always recalculated. */
export function validateVerifiedRobot(
  designId: string, mode: VerifiedRobotMode, rawBlocks: unknown, rawGraph: unknown,
  ownedParts: readonly string[], mission: 'harvest' | 'patrol',
): Omit<VerifiedRobot, 'revision'> {
  if (typeof designId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(designId) || ['__proto__','prototype','constructor'].includes(designId) || (!['manual','assist','program'].includes(mode))) fail('Invalid robot selection.');
  if (!Array.isArray(rawBlocks) || rawBlocks.length < 3 || rawBlocks.length > 64) fail('Use 3–64 robot blocks.');
  const ids = new Set<string>(), cells = new Set<string>(), owned = new Set(ownedParts);
  const blocks: SnapGridBlock[] = rawBlocks.map((b: unknown) => {
    if (!record(b) || !validId(b.id) || ids.has(b.id) || typeof b.partId !== 'string'
      || !Object.hasOwn(SNAP_GRID_PART_CATALOG, b.partId) || !owned.has(b.partId)
      || !integer(b.gx,-5,5) || !integer(b.gy,0,6) || !integer(b.gz,-6,6) || !integer(b.rotY90,0,3)) {
      fail('Invalid, duplicate, or unowned robot block.');
    }
    const cell = [b.gx,b.gy,b.gz].join(',');
    if (cells.has(cell)) fail('Robot blocks overlap.');
    ids.add(b.id); cells.add(cell);
    const block: SnapGridBlock = { id:b.id, partId:b.partId as SnapGridPartId,
      gx:b.gx, gy:b.gy, gz:b.gz, rotY90:b.rotY90 as SnapGridBlock['rotY90'] };
    if (b.hingeAngleDeg !== undefined) {
      if (typeof b.hingeAngleDeg !== 'number' || !Number.isFinite(b.hingeAngleDeg) || Math.abs(b.hingeAngleDeg) > 180) fail('Invalid hinge angle.');
      block.hingeAngleDeg = b.hingeAngleDeg;
    }
    return block;
  });
  if (!blocks.some(b => b.partId === 'chassis_core_hub')) fail('Install a chassis core.');
  const report = solveSnapGridEngineering(blocks);
  if (report.disconnectedBlockIds.length || report.poweredAxleCount < 2 || report.wheelCount < 2 || report.batteryCapacityWh <= 0) {
    fail('Connect the chassis, at least two powered axles, wheels and a battery.');
  }
  if (!report.isStable) fail('Widen the wheel stance before deploying.');
  if (!report.capabilities.includes(mission === 'harvest' ? 'laser' : 'deterrent')) {
    fail(mission === 'harvest' ? 'Install a laser weeder for harvest.' : 'Install a deterrent beacon for patrol.');
  }
  if (!record(rawGraph) || !Array.isArray(rawGraph.nodes) || rawGraph.nodes.length > 32
    || !Array.isArray(rawGraph.wires) || rawGraph.wires.length > 64) fail('Invalid robot program size.');
  const nodes: BotLogicGraph['nodes'] = [];
  const nodeMap = new Map<string, LogicNodeKind>();
  for (const n of rawGraph.nodes) {
    if (!record(n) || !validId(n.id) || nodeMap.has(n.id) || typeof n.kind !== 'string'
      || !Object.hasOwn(LOGIC_NODE_SPECS,n.kind) || !Object.hasOwn(ports,n.kind)
      || typeof n.x !== 'number' || !Number.isFinite(n.x) || Math.abs(n.x) > 10000
      || typeof n.y !== 'number' || !Number.isFinite(n.y) || Math.abs(n.y) > 10000 || !record(n.params)) fail('Invalid program node.');
    const kind = n.kind as LogicNodeKind;
    const defaults = LOGIC_NODE_SPECS[kind].defaultParams;
    const params: Record<string, number | string> = { ...defaults };
    for (const [key,value] of Object.entries(n.params)) {
      if (!Object.hasOwn(defaults,key)) fail('Unknown program parameter.');
      if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1000 && typeof defaults[key] === 'number') params[key] = value;
      else if (typeof value === 'string' && ((key === 'mode' && ['AND','OR','XOR'].includes(value))
        || (key === 'op' && ['<','>','>='].includes(value)))) params[key] = value;
      else fail('Invalid program parameter.');
    }
    nodeMap.set(n.id,kind);
    nodes.push({ id:n.id, kind, x:n.x, y:n.y, params });
  }
  const wires: BotLogicGraph['wires'] = [];
  const wireIds = new Set<string>(), inputs = new Set<string>();
  const outgoing = new Map<string,string[]>();
  for (const w of rawGraph.wires) {
    if (!record(w) || !validId(w.id) || wireIds.has(w.id) || !validId(w.fromNodeId) || !validId(w.toNodeId)
      || typeof w.fromPortId !== 'string' || typeof w.toPortId !== 'string') fail('Invalid program wire.');
    const from = nodeMap.get(w.fromNodeId), to = nodeMap.get(w.toNodeId);
    if (!from || !to || w.fromNodeId === w.toNodeId || !Object.hasOwn(ports[from].outputs,w.fromPortId)
      || !Object.hasOwn(ports[to].inputs,w.toPortId) || ports[from].outputs[w.fromPortId] !== ports[to].inputs[w.toPortId]) fail('Incompatible program ports.');
    const input = w.toNodeId + ':' + w.toPortId;
    if (inputs.has(input)) fail('Each program input accepts one wire.');
    inputs.add(input); wireIds.add(w.id);
    outgoing.set(w.fromNodeId,[...(outgoing.get(w.fromNodeId) ?? []),w.toNodeId]);
    wires.push({ id:w.id, fromNodeId:w.fromNodeId, fromPortId:w.fromPortId, toNodeId:w.toNodeId, toPortId:w.toPortId });
  }
  const visiting = new Set<string>(), depths = new Map<string, number>();
  function visit(id: string): number {
    if (visiting.has(id)) fail('Program contains a cycle.');
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    visiting.add(id);
    let depth = 0;
    for (const target of outgoing.get(id) ?? []) depth = Math.max(depth, 1 + visit(target));
    visiting.delete(id);
    if (depth > 16) fail('Program exceeds 16 connections in a path.');
    depths.set(id,depth);
    return depth;
  }
  for (const id of nodeMap.keys()) visit(id);
  const graph = { nodes, wires };
  if (mode !== 'manual') {
    const capabilities = new Set(report.capabilities);
    if (nodes.some(n => LOGIC_NODE_SPECS[n.kind].requiredCapability && !capabilities.has(LOGIC_NODE_SPECS[n.kind].requiredCapability!))) {
      fail('Install the hardware required by every program node.');
    }
    const audit = auditCareerProgramGraph(graph);
    const toolKind = mission === 'harvest' ? 'act_laser_weeder' : 'act_deterrent';
    const upstream = new Map<string,string[]>();
    for (const w of wires) upstream.set(w.toNodeId,[...(upstream.get(w.toNodeId) ?? []),w.fromNodeId]);
    const sensorPath = (id: string): boolean => {
      const kind = nodeMap.get(id);
      return Boolean(kind && (LOGIC_NODE_SPECS[kind].category === 'Sensors' || (upstream.get(id) ?? []).some(sensorPath)));
    };
    const toolWired = nodes.some(n => n.kind === toolKind && (upstream.get(n.id) ?? []).some(sensorPath));
    const driveWired = wires.some(w => nodeMap.get(w.toNodeId) === 'act_axle_drive' && w.toPortId === 'throttle');
    if (!audit.hasSensorToActuatorPath || !toolWired || (mode === 'program' && !driveWired))
      fail('Wire a sensor to the mission tool and, for autonomous mode, wire the axle throttle.');
  }
  return { designId, mode, blocks, graph };
}

export function verifiedRobotReport(robot: Pick<VerifiedRobot,'blocks'>): SnapGridEngineeringReport {
  return solveSnapGridEngineering(robot.blocks);
}
