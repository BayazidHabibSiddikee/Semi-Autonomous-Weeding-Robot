import { GRID_CELL_SIZE_M, SNAP_GRID_PART_CATALOG, type SnapGridBlock } from './snapGridBuilderEngine';

export interface RigidPart {
  id: string;
  cell: [number, number, number];
  sizeM: [number, number, number];
  massKg: number;
  joint: 'fixed' | 'hinge' | 'axle';
  motorTorqueNm: number;
  axis: [number, number, number];
}
export interface RigidExperiment {
  parts: RigidPart[];
  cellSizeM: number;
  slopeDeg: number;
  friction: number;
  impulseNs: number;
  motorRadS: number;
}
export interface RigidPose { id: string; position: [number,number,number]; rotation: [number,number,number,number] }
export interface RigidReport {
  engine: string; stepSeconds: number; totalMassKg: number; jointCount: number;
  maxAnchorErrorM: number; horizontalComDisplacementM: number;
  frames: { timeS: number; parts: RigidPose[] }[];
}
export function buildRigidExperiment(blocks: SnapGridBlock[], settings: Omit<RigidExperiment,'parts'|'cellSizeM'>): RigidExperiment {
  const ordered = [...blocks].sort((a,b) => Number(b.partId === 'chassis_core_hub') - Number(a.partId === 'chassis_core_hub'));
  return { ...settings, cellSizeM:GRID_CELL_SIZE_M, parts:ordered.map(block => {
    const spec = SNAP_GRID_PART_CATALOG[block.partId];
    const [x,y,z] = spec.dimensionsCells.map(n => n * GRID_CELL_SIZE_M);
    return { id:block.id, cell:[block.gx,block.gy,block.gz],
      sizeM:block.rotY90 % 2 ? [z,y,x] : [x,y,z], massKg:spec.massKg,
      joint:block.partId === 'powered_axle' ? 'fixed' : spec.jointKind,
      motorTorqueNm:spec.torqueNm ?? 0,
      axis:([[1,0,0],[0,0,-1],[-1,0,0],[0,0,1]] as [number,number,number][])[block.rotY90] };
  }) };
}
