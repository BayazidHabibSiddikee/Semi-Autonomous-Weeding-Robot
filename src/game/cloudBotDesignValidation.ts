import { SNAP_GRID_PART_CATALOG } from './snapGridBuilderEngine';
import { LOGIC_NODE_SPECS } from './botLogicGraphEngine';
import type { SavedBotDesign } from '../services/careerEconomyService';
import { AGRICULTURAL_REGIONS } from './farmCareerCatalog';

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const has = (obj: object, key: unknown) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj,key);
const strings = (v: Record<string,unknown>, keys: string[]) => keys.every(k => typeof v[k] === 'string' && (v[k] as string).length <= 160);

/** Check the shape before rendering untrusted cloud documents. Incomplete designs remain editable. */
export function isCloudBotDesign(v: unknown): v is SavedBotDesign {
  if (!record(v) || !id(v.designId) || typeof v.name !== 'string' || v.name.length > 160 ||
      !has(AGRICULTURAL_REGIONS,v.regionTag) || !Array.isArray(v.blocks) || v.blocks.length > 64 ||
      !v.blocks.every(b => record(b) && id(b.id) && has(SNAP_GRID_PART_CATALOG,b.partId) &&
        [b.gx,b.gy,b.gz].every(n => finite(n) && Number.isInteger(n) && Math.abs(n) <= 100) &&
        [0,1,2,3].includes(b.rotY90 as number) && (b.hingeAngleDeg === undefined || finite(b.hingeAngleDeg))) ||
      !record(v.graph) || !Array.isArray(v.graph.nodes) || v.graph.nodes.length > 128 ||
      !v.graph.nodes.every(n => record(n) && id(n.id) && has(LOGIC_NODE_SPECS,n.kind) && finite(n.x) && finite(n.y) &&
        record(n.params) && Object.keys(n.params).length <= 32 && Object.values(n.params).every(p => finite(p) || typeof p === 'string' && p.length <= 160)) ||
      !Array.isArray(v.graph.wires) || v.graph.wires.length > 256 ||
      !v.graph.wires.every(w => record(w) && id(w.id) && strings(w,['fromNodeId','fromPortId','toNodeId','toPortId'])) ||
      !record(v.circuit) || ![12,24,48].includes(v.circuit.busVoltage as number) ||
      ![2,4].includes(v.circuit.pcbLayerCount as number) || ![1,2].includes(v.circuit.copperWeightOz as number) ||
      typeof v.circuit.mcuId !== 'string' || !Array.isArray(v.circuit.wires) || v.circuit.wires.length > 256 ||
      !v.circuit.wires.every(w => record(w) && id(w.id) && strings(w,['fromModule','fromPin','toModule','toPin']) &&
        ['24V_PWR','5V_LOGIC','3V3_IO','CAN_FD','I2C','PWM'].includes(String(w.railType)))) return false;
  return true;
}
