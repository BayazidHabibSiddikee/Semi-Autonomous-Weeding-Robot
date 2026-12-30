import { canSnapAtCell, type SnapGridBlock, type SnapGridPartId } from './snapGridBuilderEngine';
import type { BuildMission } from './buildReadiness';

export type BuildCell = { x: number; y: number; z: number };

// A compact suggested layout, built face by face. Players can switch to manual
// placement at any time and keep every change.
const guideLayout: {part: SnapGridPartId; cell: BuildCell}[] = [
  {part:'frame_beam_1u',cell:{x:0,y:1,z:1}},
  {part:'frame_beam_1u',cell:{x:0,y:1,z:-1}},
  ...[-1,1].flatMap(z=>[-1,1].map(x=>({part:'powered_axle' as const,cell:{x,y:1,z}}))),
  ...[-1,1].flatMap(z=>[-2,2].map(x=>({part:'field_wheel_std' as const,cell:{x,y:1,z}}))),
  {part:'battery_pack_24v',cell:{x:0,y:2,z:-1}},
  {part:'laser_zapper_head',cell:{x:0,y:0,z:1}},
];

export function suggestGuidedStep(blocks: SnapGridBlock[], mission: BuildMission = 'harvest'): {part: SnapGridPartId; cell: BuildCell} | null {
  const layout = guideLayout.map(step => step.part === 'laser_zapper_head' && mission === 'patrol'
    ? { ...step, part: 'deterrent_horn_beacon' as const } : step);
  // Preserve custom layouts; use the general socket suggestion once a player
  // has departed from the suggested layout.
  if (blocks.some(b=>b.partId!=='chassis_core_hub' && !layout.some(s=>
    s.part===b.partId && s.cell.x===b.gx && s.cell.y===b.gy && s.cell.z===b.gz))) return null;
  for (const step of layout) {
    const {x,y,z}=step.cell;
    if (blocks.some(b=>b.gx===x && b.gy===y && b.gz===z && b.partId===step.part)) continue;
    if (canSnapAtCell(blocks,x,y,z).ok) return step;
  }
  return null;
}

/** Suggest a reachable socket. The player can still place any part manually. */
export function suggestBuildCell(blocks: SnapGridBlock[], part: SnapGridPartId): BuildCell | null {
  const axles = blocks.filter(b => b.partId === 'powered_axle');
  const wheels = blocks.filter(b => b.partId === 'field_wheel_std');
  let best: BuildCell | null = null;
  let bestScore = -Infinity;
  for (let y = 0; y <= 3; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
    if (!canSnapAtCell(blocks, x, y, z).ok) continue;
    let score = -Math.abs(x) - Math.abs(z) - Math.abs(y - 1) * 2;
    if (part === 'powered_axle') {
      score += Math.abs(x) * 3 + Math.abs(z) - Math.abs(y - 1) * 3;
      if (axles.some(b => b.gx === -x && b.gz === z && b.gy === y)) score += 12;
      if (axles.some(b => b.gx === x && b.gz === z)) score -= 20;
    } else if (part === 'field_wheel_std') {
      const mounted = axles.some(b => b.gy === y && b.gz === z && Math.abs(b.gx - x) === 1);
      if (mounted) score += 25;
      score += Math.abs(x) * 3 - Math.abs(y - 1) * 4;
      if (wheels.some(b => b.gx === -x && b.gz === z && b.gy === y)) score += 10;
    } else if (part.startsWith('battery_')) {
      score -= y * 5;
    } else if (part === 'laser_zapper_head' || part === 'deterrent_horn_beacon') {
      score += z * 3 - y * 2;
    }
    if (score > bestScore) { bestScore = score; best = { x, y, z }; }
  }
  return best;
}
