import { blendAvailable, buildingLevel, level, type FarmCareer } from './sharedFarm';

export type ProductStage='unlock'|'build'|'gather'|'make'|'wait'|'sell'|'done';

/** Derive the next step from the actual farm so actions taken elsewhere count. */
export function firstProductStage(c:FarmCareer,now=Date.now()/1000):ProductStage {
  if((c.product_batches_sold??0)>0) return 'done';
  if((c.blend_lots?.length??0)>0 || c.blend_jobs?.some(j=>j.ready_at<=now)) return 'sell';
  if(c.blend_jobs?.length) return 'wait';
  if(!buildingLevel(c,'workshop')) {
    if(level(c)<2) return 'unlock';
    return 'build';
  }
  const crates=[0,1,2].reduce((sum,i)=>sum+Math.min(3,blendAvailable(c,i)),0);
  return crates<2?'gather':'make';
}
