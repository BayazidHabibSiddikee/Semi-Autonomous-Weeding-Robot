import { blendAvailable, blendQuote, buildingLevel, level, type FarmCareer } from './sharedFarm';

export type ProductStage='unlock'|'build'|'gather'|'make'|'wait'|'sell'|'done';

/** Find a small recipe the player can actually start with their unreserved stock. */
export function readyProductIdea(c:FarmCareer) {
  if(!buildingLevel(c,'workshop') || (c.blend_jobs?.length??0)>=3) return null;
  let best:{mix:number[];net:number;fee:number;process:'fresh'|'dried'}|null=null;
  for(let a=0;a<3;a++) for(let b=a;b<3;b++) {
    const mix=[0,0,0]; mix[a]++;mix[b]++;
    const process=a===b?'dried':'fresh';
    const quote=blendQuote(c,mix,'standard',process);
    if(!quote?.available || quote.fee>c.coins) continue;
    if(!best || quote.net-quote.fee>best.net-best.fee) best={mix,net:quote.net,fee:quote.fee,process};
  }
  return best;
}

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
