import React from 'react';
import { createRoot } from 'react-dom/client';
import { RigidAssemblyLab } from '../../src/components/RigidAssemblyLab';
import { createStarterSnapGridBlocks } from '../../src/game/snapGridBuilderEngine';
createRoot(document.getElementById('root')!).render(<RigidAssemblyLab blocks={createStarterSnapGridBlocks()} designName="Starter" />);
async function run() {
  const wait = async (predicate: () => boolean) => {
    for (let i=0;i<500;i++) { if (predicate()) return; await new Promise(r => setTimeout(r,20)); }
    throw new Error('Timed out: '+document.body.textContent?.slice(-300));
  };
  await wait(() => Boolean(document.querySelector('button')));
  Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Run rigid-body'))!.click();
  await wait(() => Boolean(document.querySelector('[aria-label="Simulation results"]') || document.querySelector('[role="alert"]')));
  if (document.querySelector('[role="alert"]')) throw new Error(document.querySelector('[role="alert"]')!.textContent!);
  if (!document.body.textContent?.includes('Rapier 0.36.1') || !document.querySelector('svg polygon')) throw new Error('Missing real simulation output.');
  const play=Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Play')!;
  play.click();
  await wait(() => Boolean(document.querySelector('input[aria-label="Simulation time"]')?.getAttribute('value') !== '0'));
  document.getElementById('result')!.textContent='passed';
}
void run().catch(error => { document.getElementById('result')!.textContent='failed: '+String(error); });
