import type { FarmCareer } from './sharedFarm';

export const GUIDE_STEPS=[
  ['Plant your first crop','Tap an empty plot to plant. Gold labels show the seed cost.'],
  ['Water the crop','Tap a planted plot to water it.'],
  ['Advance the day','Advance the day to grow watered crops.'],
  ['Harvest the crop','Tap a ripe plot to collect its crops.'],
  ['Sell your crops','Sell stored crates to earn coins.'],
  ['Expand your farm','Use your coins to open the next plot.'],
  ['Open Studio','Make crop products or design a rover for your farm.'],
  ['Test and deploy a rover','Set its behavior, run the lightweight check or 3D drive test, then deploy it.'],
] as const;

/** Recover from actions taken out of order and from saves made in either view. */
export function guideStage(c:FarmCareer):number {
  let step=Math.max(0,Math.min(8,Number(c.lesson_step??8)));
  if(c.plots.some(p=>p==='planted')) step=Math.max(step,1);
  if(c.plots.some(p=>p==='watered')) step=Math.max(step,2);
  if(c.plots.some(p=>p==='ripe')) step=Math.max(step,3);
  if(c.crates>0) step=Math.max(step,4);
  if(c.sales>0) step=Math.max(step,5);
  if(c.plots.filter(p=>p!=='locked').length>1) step=Math.max(step,6);
  if(c.designs.some(d=>d.assembly.length>0)) step=Math.max(step,7);
  if(c.fleet_ids.length>0) step=8;
  return step;
}
export function guideTarget(c:FarmCareer,step:number):number {
  const wanted=step===0?'empty':step===1?'planted':step===2?'watered':step===3?'ripe':step===5?'locked':'';
  const index=c.plots.indexOf(wanted);
  if(index>=0) return index;
  if(step===3) return c.plots.includes('watered') ? c.plots.indexOf('watered') : c.plots.indexOf('planted');
  return -1;
}
