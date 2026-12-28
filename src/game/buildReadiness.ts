import {
  SNAP_GRID_PART_CATALOG, type SnapGridBlock, type SnapGridEngineeringReport, type SnapGridPartId,
} from './snapGridBuilderEngine';

export type BuildMission = 'harvest' | 'patrol';
export interface BuildReadinessCheck {
  id: string; title: string; passed: boolean; detail: string; partId?: SnapGridPartId; blockId?: string;
}

/** Mechanical preparation checks. The server still validates designs and programs at deployment. */
export function buildReadiness(
  blocks: readonly SnapGridBlock[], report: SnapGridEngineeringReport, ownedParts: readonly string[], mission: BuildMission,
): BuildReadinessCheck[] {
  const owned = new Set(ownedParts);
  const unowned = blocks.find(block => !owned.has(block.partId));
  const has = (part: SnapGridPartId) => blocks.some(block => block.partId === part);
  const tool: SnapGridPartId = mission === 'harvest' ? 'laser_zapper_head' : 'deterrent_horn_beacon';
  const battery = has('battery_pack_24v') || has('battery_pack_48v');
  return [
    { id:'size', title:'Assembly size', passed:blocks.length >= 3 && blocks.length <= 64,
      detail:'Verified missions accept 3–64 connected blocks. Add frame rails or remove excess blocks.',
      partId:blocks.length < 3 ? 'frame_beam_1u' : undefined, blockId:blocks.length > 64 ? blocks[blocks.length - 1].id : undefined },
    { id:'core', title:'Chassis core', passed:has('chassis_core_hub'),
      detail:'Mount a central chassis core to anchor the assembly.', partId:'chassis_core_hub' },
    { id:'connected', title:'Connected blocks', passed:report.disconnectedBlockIds.length === 0,
      detail:'Connect floating blocks to the core with frame rails, or remove them.',
      blockId:report.disconnectedBlockIds[0], partId:'frame_beam_1u' },
    { id:'owned', title:'Owned parts', passed:!unowned,
      detail:'Every installed part must be unlocked in the market for verified field work.',
      blockId:unowned?.id, partId:unowned?.partId },
    { id:'drive', title:'Powered drive', passed:report.poweredAxleCount >= 2 && report.wheelCount >= 2,
      detail:'Install at least two powered axles and two wheels or tracks.',
      partId:report.poweredAxleCount < 2 ? 'powered_axle' : 'field_wheel_std' },
    { id:'battery', title:'Battery', passed:battery, detail:'Install a battery pack to power the rover.', partId:'battery_pack_24v' },
    { id:'stance', title:'Stable stance', passed:report.isStable,
      detail:'Spread the wheels and keep heavy parts low to improve the estimated tip margin.', partId:'field_wheel_std' },
    { id:'tool', title:mission === 'harvest' ? 'Harvest tool' : 'Patrol tool', passed:has(tool),
      detail:mission === 'harvest' ? 'Mount the laser weeder for verified harvests.' : 'Mount a deterrent beacon for verified patrols.',
      partId:tool },
  ];
}

export function readinessPartLabel(id: SnapGridPartId): string { return SNAP_GRID_PART_CATALOG[id].shortName; }
