import { describe, expect, it } from 'vitest';
import { buildReadiness } from '../src/game/buildReadiness';
import { createStarterSnapGridBlocks, SNAP_GRID_PART_LIST, solveSnapGridEngineering } from '../src/game/snapGridBuilderEngine';

const starterOwned = SNAP_GRID_PART_LIST.filter(p => p.starterUnlocked).map(p => p.id);
function checks(blocks = createStarterSnapGridBlocks(), owned: readonly string[] = starterOwned, mission: 'harvest' | 'patrol' = 'harvest') {
  return buildReadiness(blocks, solveSnapGridEngineering(blocks), owned, mission);
}
describe('mission preparation', () => {
  it('distinguishes harvest and patrol tools on the same assembly', () => {
    const harvest = checks();
    expect(harvest.every(c => c.passed)).toBe(true);
    const patrol = checks(undefined, starterOwned, 'patrol');
    expect(patrol.find(c => c.id === 'tool')).toMatchObject({ passed:false, partId:'deterrent_horn_beacon' });
  });
  it('identifies disconnected and unowned blocks without granting parts', () => {
    const blocks = createStarterSnapGridBlocks();
    blocks.push({ id:'floating',partId:'lidar_360_unit',gx:5,gy:6,gz:6,rotY90:0 });
    const result = checks(blocks);
    expect(result.find(c => c.id === 'connected')).toMatchObject({ passed:false, blockId:'floating' });
    expect(result.find(c => c.id === 'owned')).toMatchObject({ passed:false, blockId:'floating',partId:'lidar_360_unit' });
  });
  it('guides incomplete builds and excessive assembly size', () => {
    const core = createStarterSnapGridBlocks().slice(0,1);
    const result = checks(core);
    expect(result.find(c => c.id === 'size')).toMatchObject({ passed:false,partId:'frame_beam_1u' });
    expect(result.find(c => c.id === 'drive')).toMatchObject({ passed:false,partId:'powered_axle' });
    expect(result.find(c => c.id === 'battery')).toMatchObject({ passed:false,partId:'battery_pack_24v' });
    const oversized = Array.from({length:65}, (_,i) => ({ ...core[0],id:'block'+i }));
    expect(checks(oversized).find(c => c.id === 'size')).toMatchObject({ passed:false,blockId:'block64' });
  });
});
