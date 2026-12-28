import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BuildReadinessPanel } from '../../src/components/BuildReadinessPanel';
import { buildReadiness, type BuildMission } from '../../src/game/buildReadiness';
import { createStarterSnapGridBlocks, SNAP_GRID_PART_LIST, solveSnapGridEngineering } from '../../src/game/snapGridBuilderEngine';

const blocks = [...createStarterSnapGridBlocks(), {id:'floating',partId:'lidar_360_unit' as const,gx:5,gy:6,gz:6,rotY90:0 as const}];
const report = solveSnapGridEngineering(blocks);
const owned = SNAP_GRID_PART_LIST.filter(p => p.starterUnlocked).map(p => p.id);
function Harness() {
  const [mission,setMission] = useState<BuildMission>('harvest');
  const [action,setAction] = useState('');
  return <><BuildReadinessPanel checks={buildReadiness(blocks,report,owned,mission)} mission={mission}
    onMissionChange={setMission} onInspectPart={part => setAction('part:'+part)} onHighlight={id => setAction('block:'+id)} />
    <output>{action}</output></>;
}
flushSync(() => createRoot(document.getElementById('root')!).render(<Harness />));
const delay = () => new Promise(resolve => setTimeout(resolve,30));
async function run() {
  const select = document.querySelector('select')!;
  select.value = 'patrol'; select.dispatchEvent(new Event('change',{bubbles:true})); await delay();
  const button = (text: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes(text))!;
  if (!document.body.textContent?.includes('Mount a deterrent beacon')) throw new Error('Mission did not switch.');
  button('View').click(); await delay();
  if (!document.querySelector('output')?.textContent?.includes('part:')) throw new Error('Part inspection did not fire.');
  button('Highlight block').click(); await delay();
  if (document.querySelector('output')?.textContent !== 'block:floating') throw new Error('Block highlight did not fire.');
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
