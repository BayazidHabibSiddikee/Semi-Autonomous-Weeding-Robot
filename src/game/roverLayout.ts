export const ROVER_PARTS = {
  frame: [{name:'Timber frame',cost:8},{name:'Steel frame',cost:16}],
  drive: [{name:'Small wheels',cost:6},{name:'Wide wheels',cost:10}],
  sensor: [{name:'Camera',cost:10},{name:'Lidar',cost:18}],
  tool: [{name:'Water nozzle',cost:12},{name:'Harvest claw',cost:18},{name:'Seed hopper',cost:16}],
} as const;
export type Category = keyof typeof ROVER_PARTS;
export type RoverPart = {category:Category; choice:number; x:number; z:number};
/** Process ripe crops first, then water, then plant, so a new crop is not watered in the same dispatch. */
export function roverSupportedWork(parts:RoverPart[]):('harvest'|'water'|'plant')[] {
  const jobs=['water','harvest','plant'] as const;
  return (['harvest','water','plant'] as const).filter(work=>
    parts.some(p=>p.category==='tool' && jobs[p.choice]===work));
}
/** Keep saved priorities valid as tools are added or removed. */
export function roverJobOrder(parts:RoverPart[],value:unknown):('harvest'|'water'|'plant')[] {
  const supported=roverSupportedWork(parts);
  const saved=Array.isArray(value)?value:[];
  return [...new Set([...saved.filter((w):w is typeof supported[number]=>supported.includes(w)),...supported])];
}
export const CATEGORIES: Category[] = ['frame','drive','sensor','tool'];
export const CATEGORY_LABELS: Record<Category,string> = {frame:'Frame',drive:'Wheels',sensor:'Sensor',tool:'Farm tool'};
export function isRoverPart(p: unknown): p is RoverPart {
  if (!p || typeof p !== 'object') return false;
  const a=p as RoverPart;
  return CATEGORIES.includes(a.category) && Number.isInteger(a.choice) && a.choice>=0 &&
    a.choice<ROVER_PARTS[a.category].length && Number.isInteger(a.x) && a.x>=0 && a.x<5 &&
    Number.isInteger(a.z) && a.z>=0 && a.z<3;
}
export function partCost(parts: RoverPart[]): number {
  return parts.reduce((n,p)=>n+ROVER_PARTS[p.category][p.choice].cost,0);
}
const sameCell = (a: RoverPart, b: Pick<RoverPart,'x'|'z'>) => a.x===b.x && a.z===b.z;
const adjacent = (a: RoverPart, b: Pick<RoverPart,'x'|'z'>) => Math.abs(a.x-b.x)+Math.abs(a.z-b.z)===1;
// Mirrors the placement rules in farm_state.gd. Attachments sit on frames;
// wheels must sit beside a frame along the rover's width.
export function placementIssue(parts: RoverPart[], part: RoverPart): string {
  if (!isRoverPart(part)) return 'Choose a valid part and square.';
  const cell=parts.filter(p=>sameCell(p,part));
  const body=cell.find(p=>p.category==='frame'||p.category==='drive');
  if (part.category==='sensor'||part.category==='tool') {
    return body?.category==='frame' && !cell.some(p=>p.category===part.category) ? '' : 'Place this attachment on a free frame slot.';
  }
  if (body) return 'That square is occupied.';
  if (!parts.length) return part.category==='frame' && part.x===2 && part.z===1 ? '' : 'Start with a frame in the center.';
  const frames=parts.filter(p=>p.category==='frame');
  if (!frames.some(p=>adjacent(p,part))) return 'Place it next to a frame.';
  if (part.category==='drive' && !frames.some(p=>p.x===part.x && Math.abs(p.z-part.z)===1)) return 'Place wheels beside a frame.';
  return '';
}
export function layoutIssue(parts: unknown[]): string {
  if (parts.length>45) return 'Too many parts.';
  if (!parts.every(isRoverPart)) return 'Invalid part.';
  const placed=parts as RoverPart[];
  if (!placed.length) return '';
  const frames=placed.filter(p=>p.category==='frame');
  if (!frames.length) return 'Keep a frame attached.';
  const occupied=new Set<string>();
  for (const p of placed) {
    const key=`${p.x},${p.z},${p.category==='frame'||p.category==='drive'?'body':p.category}`;
    if (occupied.has(key)) return 'That square is occupied.';
    occupied.add(key);
    if ((p.category==='sensor'||p.category==='tool') && !frames.some(f=>sameCell(f,p)))
      return 'Remove the attachments first.';
    if (p.category==='drive' && !frames.some(f=>f.x===p.x && Math.abs(f.z-p.z)===1))
      return 'Keep wheels beside a frame.';
  }
  const reached=new Set<RoverPart>([frames[0]]);
  for (const frame of reached) for (const next of frames) if (adjacent(frame,next)) reached.add(next);
  if (reached.size!==frames.length) return 'Keep the frames connected.';
  return '';
}
export function removePart(parts: RoverPart[], index: number): {parts:RoverPart[]; issue:string} {
  const remaining=parts.filter((_,i)=>i!==index);
  const issue=layoutIssue(remaining);
  return issue ? {parts,issue:'Remove dependent parts first.'} : {parts:remaining,issue:''};
}

/** Move one part. A frame carries its sensor and tool; all connections must remain valid. */
export function moveRoverPart(parts:RoverPart[],index:number,x:number,z:number):{parts:RoverPart[];issue:string} {
  const part=parts[index];
  if(!part || !isRoverPart({...part,x,z})) return {parts,issue:'Choose a valid part and square.'};
  if(part.x===x && part.z===z) return {parts,issue:'Choose another square.'};
  const next=parts.map((p,i)=>i===index || (part.category==='frame' && p.x===part.x && p.z===part.z &&
    (p.category==='sensor' || p.category==='tool')) ? {...p,x,z}:p);
  const issue=layoutIssue(next);
  return issue?{parts,issue}:{parts:next,issue:''};
}
export function layoutReady(parts: RoverPart[]): boolean {
  const wheels=parts.filter(p=>p.category==='drive');
  return parts.some(p=>p.category==='frame') && new Set(wheels.map(p=>p.z)).size>=2 &&
    parts.some(p=>p.category==='sensor') && parts.some(p=>p.category==='tool') && !layoutIssue(parts);
}
export function starterLayout(tool=0): RoverPart[] {
  return [{category:'frame',choice:0,x:2,z:1},{category:'drive',choice:0,x:2,z:0},
    {category:'drive',choice:0,x:2,z:2},{category:'sensor',choice:0,x:2,z:1},
    {category:'tool',choice:[0,1,2].includes(tool)?tool:0,x:2,z:1}];
}

/** Keep additional tools independent when changing the rover's first tool. */
export function setPrimaryTool(parts:RoverPart[],choice:number):RoverPart[] {
  const first=parts.findIndex(p=>p.category==='tool');
  if(first<0) return parts;
  const previous=parts[first].choice;
  const other=parts.findIndex((p,i)=>i!==first && p.category==='tool' && p.choice===choice);
  return parts.map((p,i)=>i===first?{...p,choice}:i===other?{...p,choice:previous}:p);
}

/** Find a frame socket for an additional tool, or a connected frame extension. */
export function extraToolSocket(parts:RoverPart[],choice:number):RoverPart|null {
  for(const frame of parts.filter(p=>p.category==='frame')) {
    const tool:RoverPart={category:'tool',choice,x:frame.x,z:frame.z};
    if(!placementIssue(parts,tool)) return tool;
  }
  return null;
}
export function extraFrameSocket(parts:RoverPart[]):RoverPart|null {
  if(parts.filter(p=>p.category==='frame').length>=3) return null;
  for(const frame of parts.filter(p=>p.category==='frame')) {
    for(const x of [frame.x+1,frame.x-1]) {
      const next:RoverPart={category:'frame',choice:frame.choice,x,z:frame.z};
      if(!placementIssue(parts,next)) return next;
    }
  }
  return null;
}

// Guided edits keep the complete rover connected while moving one attachment at a time.
export function guidedPlacement(parts:RoverPart[],category:Category,x:number,z:number):RoverPart[]|null {
  if(category==='frame') {
    if(parts.filter(p=>p.category==='frame').length>=3) return null;
    const part:RoverPart={category,choice:parts.find(p=>p.category===category)?.choice??0,x,z};
    if(placementIssue(parts,part)) return null;
    const next=[...parts,part];return layoutIssue(next)?null:next;
  }
  const candidates=parts.map((p,i)=>({p,i})).filter(({p})=>p.category===category)
    .sort((a,b)=>Number(b.p.z===z)-Number(a.p.z===z));
  for(const {p,i} of candidates) {
    if(p.x===x && p.z===z) continue;
    const rest=parts.filter((_,j)=>i!==j), part={...p,x,z};
    if(placementIssue(rest,part)) continue;
    const next=parts.map((q,j)=>j===i?part:q);
    if(!layoutIssue(next)) return next;
  }
  return null;
}
