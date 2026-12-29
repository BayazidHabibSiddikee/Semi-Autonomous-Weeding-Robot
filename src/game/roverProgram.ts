import { isRoverPart, type RoverPart } from './roverLayout';

export const BLOCKS=['drive','scan','wait','work','stop'] as const;
export type Block=typeof BLOCKS[number];
export type Controller='steady'|'eco';
export const DEFAULT_BLOCKS:Block[]=['drive','scan','stop'];
export const BLOCK_NAMES:Record<Block,string>={drive:'Drive 3.5 m',scan:'Scan target',wait:'Wait 0.6 s',work:'Use farm tool',stop:'Stop'};
export function cleanBlocks(value:unknown):Block[] {
  return Array.isArray(value) && value.length>0 && value.length<=6 && value.every(b=>BLOCKS.includes(b)) ? [...value] : [...DEFAULT_BLOCKS];
}
export function validBlocks(b:Block[]):boolean {
  return b.length>=3 && b.length<=6 && b.every(x=>BLOCKS.includes(x)) && b.includes('drive') && b.includes('scan') &&
    b[b.length-1]==='stop' && b.filter(x=>x==='stop').length===1 && b.filter(x=>x==='work').length<=1 &&
    b.indexOf('drive')<b.indexOf('scan') && (!b.includes('work') || b.indexOf('scan')<b.indexOf('work'));
}
export function roverSignature(parts:RoverPart[],mode:Controller,blocks:Block[]):string {
  const entries=[mode,...parts.map(p=>`${p.category}:${p.choice}:${p.x}:${p.z}`)];
  if(JSON.stringify(blocks)!==JSON.stringify(DEFAULT_BLOCKS)) entries.push(`program=${blocks.join(',')}`);
  return entries.join('|');
}
// Same mass and traction model as the 3D farm. This is a 1D estimate, not a physics certification.
export function roverProfile(parts:RoverPart[],mode:Controller) {
  const masses={frame:[12,20],drive:[4,7],sensor:[1,2],tool:[2,3]};
  let mass=0,frame=0,capacity=0,wheels=0,torque=0,grip=0,rolling=0;
  for(const p of parts.filter(isRoverPart)) {
    const m=masses[p.category][p.choice]; mass+=m;
    if(p.category==='frame'){frame+=m;capacity+=p.choice?42:16;}
    if(p.category==='drive'){wheels++;torque+=p.choice?2.4:1.4;grip+=p.choice ? .65 : .42;rolling+=p.choice ? .025 : .035;}
  }
  mass=Math.max(1,mass);
  const force=Math.min(torque/.14,mass*9.81*grip/Math.max(1,wheels));
  const resistance=mass*9.81*rolling/Math.max(1,wheels);
  return {mass,capacity,payload:mass-frame,overloaded:mass-frame>capacity,force,resistance,
    acceleration:Math.max(0,(force-resistance)/mass),speed:mode==='eco'?1.2:1.75};
}
export function previewRun(parts:RoverPart[],mode:Controller,blocks:Block[]) {
  const profile=roverProfile(parts,mode), trace:number[]=[0];
  if(!validBlocks(blocks)) return {profile,trace,success:false,detected:false,distance:0,reason:'Fix the block order first.'};
  let x=0,v=0,pc=0,elapsed=0,step=0,origin=0,detected=false;
  const dt=1/60, lidar=parts.some(p=>p.category==='sensor' && p.choice===1);
  while(elapsed<16 && pc<blocks.length) {
    const block=blocks[pc]; elapsed+=dt; step+=dt;
    if(block==='drive') {
      const force=Math.max(0,Math.min(profile.force,(profile.speed-v)*profile.mass*3+profile.resistance));
      const resistance=Math.min(profile.resistance,Math.max(0,v)*profile.mass/dt);
      v=Math.max(0,v+(force-resistance)/profile.mass*dt); x+=v*dt;
      if(x-origin>=3.5){pc++;step=0;origin=x;}
    } else {
      v=Math.max(0,v-6*dt); x+=v*dt;
      if(block==='scan' && step<=dt*1.5) {
        const dx=4-x,dz=1.05,d=Math.hypot(dx,dz);
        if(lidar) {
          for(let i=0;i<96;i++) {
            const a=2*Math.PI*i/96,projection=dx*Math.cos(a)+dz*Math.sin(a);
            const disc=.15**2-(d*d-projection*projection);
            if(projection>0 && disc>=0 && Math.max(0,projection-Math.sqrt(disc))<=2) detected=true;
          }
        } else {
          const depth=(dx+.65*dz)/Math.hypot(1,.65),side=(-.65*dx+dz)/Math.hypot(1,.65);
          detected=detected || (d<=1.35 && depth>0 && Math.abs(side/depth)<2);
        }
      }
      if(step>=.6){pc++;step=0;origin=x;}
    }
    if(Math.floor(elapsed*10)>trace.length-1) trace.push(x);
  }
  const success=x>=2 && detected && !profile.overloaded && pc===blocks.length;
  const reason=profile.overloaded?'Frame payload exceeds capacity.':!detected?'Sensor missed the target.':pc!==blocks.length?'Test timed out.':success?'Target found. Ready for the 3D drive test.':'Drive distance was too short.';
  return {profile,trace,success,detected,distance:x,reason};
}
