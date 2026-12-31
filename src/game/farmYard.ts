export type YardPoint = [number, number];
export const YARD_DECOR={
  planter:{name:'Flower planter',cost:12,half:[.34,.26]},
  lamp:{name:'Yard lamp',cost:18,half:[.18,.18]},
  fence:{name:'Fence',cost:8,half:[.48,.10]},
} as const;
export type DecorKind=keyof typeof YARD_DECOR;
export type YardDecorItem={kind:DecorKind;position:YardPoint;rotation:number};
export const DECOR_LIMIT=24;
export function isYardDecor(value:unknown):value is YardDecorItem {
  if(!value || typeof value!=='object') return false;
  const d=value as YardDecorItem;
  return Object.hasOwn(YARD_DECOR,d.kind) && Number.isInteger(d.rotation) && d.rotation>=0 && d.rotation<=3 &&
    Array.isArray(d.position) && d.position.length===2 && d.position.every(Number.isFinite);
}
function decorHalf(kind:DecorKind,rotation:number):YardPoint {
  const [x,z]=YARD_DECOR[kind].half;
  return rotation%2?[z,x]:[x,z];
}
function overlaps(a:YardPoint,ah:YardPoint,b:YardPoint,bh:YardPoint,gap=.04) {
  return Math.abs(a[0]-b[0])<ah[0]+bh[0]+gap && Math.abs(a[1]-b[1])<ah[1]+bh[1]+gap;
}
export function decorValid(item:YardDecorItem,buildings:Structure[],expanded:boolean,decor:YardDecorItem[],ignore=-1):boolean {
  if(!isYardDecor(item)) return false;
  const [x,z]=item.position, half=decorHalf(item.kind,item.rotation);
  if(x-half[0]<-5.6 || x+half[0]>5.6 || z-half[1]<(expanded?-10.85:-7.8) || z+half[1]>-4.7) return false;
  if(buildings.some(b=>overlaps(item.position,half,yardCenter(b),yardHalf(b.rotation),.12))) return false;
  return decor.every((d,i)=>i===ignore || !overlaps(item.position,half,d.position,decorHalf(d.kind,d.rotation)));
}
type Structure = { slot: number; rotation: number; position?: number[] };
type LogisticsBuilding = Structure & {kind:string;level:number};
// A short transfer route links adjacent workshop and silo footprints.
export const LOGISTICS_DISTANCE=3.1;
export function logisticsNeighbor(buildings:LogisticsBuilding[], building:LogisticsBuilding):LogisticsBuilding|undefined {
  const other=building.kind==='workshop'?'silo':building.kind==='silo'?'workshop':null;
  if(!other || building.level<1) return undefined;
  const [x,z]=yardCenter(building);
  return buildings.find(b=>b.slot!==building.slot && b.kind===other && b.level>0 &&
    Math.hypot(yardCenter(b)[0]-x,yardCenter(b)[1]-z)<=LOGISTICS_DISTANCE);
}
export function workshopLinked(buildings:LogisticsBuilding[]):boolean {
  return buildings.some(b=>b.kind==='workshop' && !!logisticsNeighbor(buildings,b));
}
/** Irrigation and harvest buildings share a service route when adjacent. */
export function serviceNeighbor(buildings:LogisticsBuilding[],building:LogisticsBuilding):LogisticsBuilding|undefined {
  const other=building.kind==='irrigation'?'harvest':building.kind==='harvest'?'irrigation':null;
  if(!other || building.level<1) return undefined;
  const [x,z]=yardCenter(building);
  return buildings.find(b=>b.slot!==building.slot && b.kind===other && b.level>0 &&
    Math.hypot(yardCenter(b)[0]-x,yardCenter(b)[1]-z)<=LOGISTICS_DISTANCE);
}
export function fieldServiceLinked(buildings:LogisticsBuilding[]):boolean {
  return fieldServiceRoutes(buildings)>0;
}
/** Count independent crew routes. Each station or shed can serve one pair. */
export function fieldServiceRoutes(buildings:LogisticsBuilding[]):number {
  return fieldServicePairs(buildings).length;
}
/** The same independent crew pairs used for upkeep, exposed for the map. */
export function fieldServicePairs(buildings:LogisticsBuilding[]):[number,number][] {
  const stations=buildings.filter(b=>b.kind==='irrigation' && b.level>0);
  const sheds=buildings.filter(b=>b.kind==='harvest' && b.level>0);
  const matched=new Map<number,LogisticsBuilding>();
  function connect(station:LogisticsBuilding,seen:Set<number>):boolean {
    const [x,z]=yardCenter(station);
    for(const shed of sheds) {
      const [sx,sz]=yardCenter(shed);
      if(seen.has(shed.slot) || Math.hypot(sx-x,sz-z)>LOGISTICS_DISTANCE) continue;
      seen.add(shed.slot);
      const prior=matched.get(shed.slot);
      if(!prior || connect(prior,seen)) {matched.set(shed.slot,station);return true;}
    }
    return false;
  }
  for(const station of stations) connect(station,new Set());
  return [...matched.entries()].map(([shed,station]):[number,number]=>[station.slot,shed]);
}
export function yardPartnerNeighbor(buildings:LogisticsBuilding[],building:LogisticsBuilding):LogisticsBuilding|undefined {
  return logisticsNeighbor(buildings,building) ?? serviceNeighbor(buildings,building);
}
/** Active links for the map, using the same matching and transfer rules as the economy. */
export function yardActiveLinks(buildings:LogisticsBuilding[]):{a:number;b:number;service:boolean}[] {
  const links=fieldServicePairs(buildings).map(([a,b])=>({a,b,service:true}));
  for(const workshop of buildings.filter(b=>b.kind==='workshop' && b.level>0)) {
    const silo=logisticsNeighbor(buildings,workshop);
    if(silo) links.push({a:workshop.slot,b:silo.slot,service:false});
  }
  return links;
}
export function yardPartnerKind(kind:string):string|undefined {
  return ({workshop:'silo',silo:'workshop',irrigation:'harvest',harvest:'irrigation'} as Record<string,string>)[kind];
}

/** Marginal economy benefit after the proposed building finishes. */
export function placementRouteBenefit(buildings:LogisticsBuilding[],kind:string,position:YardPoint,rotation=0) {
  const next=[...buildings,{kind,position,rotation,slot:-1,level:1}];
  return {
    service:Math.max(0,fieldServiceRoutes(next)-fieldServiceRoutes(buildings)),
    transfer:!workshopLinked(buildings) && workshopLinked(next),
  };
}

const centers: YardPoint[] = [[-4.5,-6.25],[-1.5,-6.25],[1.5,-6.25],[4.5,-6.25],
  [-4.5,-9.35],[-1.5,-9.35],[1.5,-9.35],[4.5,-9.35]];
export function yardCenter(b: Structure): YardPoint {
  return b.position?.length === 2 ? [b.position[0],b.position[1]] : centers[b.slot] ?? centers[0];
}
export function yardHalf(rotation: number): YardPoint { return rotation % 2 ? [.85,.98] : [.98,.85]; }
export function yardValid(point: YardPoint, rotation: number, buildings: Structure[], expanded: boolean, ignore = -1, decor:YardDecorItem[]=[]): boolean {
  const [x,z]=point, [hx,hz]=yardHalf(rotation);
  if (![x,z].every(Number.isFinite) || !Number.isInteger(rotation) || rotation<0 || rotation>3 ||
    x-hx < -5.6 || x+hx > 5.6 || z-hz < (expanded ? -10.85 : -7.8) || z+hz > -4.7) return false;
  return decor.every(d=>overlaps(point,[hx,hz],d.position,decorHalf(d.kind,d.rotation),.12)===false) && buildings.every(b=>{
    if (b.slot===ignore) return true;
    const [bx,bz]=yardCenter(b), [ox,oz]=yardHalf(b.rotation);
    return Math.abs(x-bx)>=hx+ox+.12 || Math.abs(z-bz)>=hz+oz+.12;
  });
}
export function yardPositions(): YardPoint[] {
  const points: YardPoint[]=[];
  for(let x=0;x<19;x++) for(let z=-1;z<9;z++) points.push([-4.5+x*.5,-6.25-z*.5]);
  return points;
}
export function snapYard(x: number,z: number): YardPoint {
  return [-4.5+Math.round((x+4.5)*2)/2,-6.25+Math.round((z+6.25)*2)/2];
}
export function nearestYard(buildings: Structure[], expanded: boolean, rotation=0, ignore=-1, preferred: YardPoint=[-4.5,-6.25],decor:YardDecorItem[]=[]): YardPoint | null {
  let best:YardPoint|null=null, distance=Infinity;
  for(const point of yardPositions()) {
    const d=(point[0]-preferred[0])**2+(point[1]-preferred[1])**2;
    if(d<distance && yardValid(point,rotation,buildings,expanded,ignore,decor)) {
      best=point; distance=d;
    }
  }
  return best;
}

/** Assist a map gesture only when a legal position is close to the pointer. */
export function snapClearYard(point:YardPoint,buildings:Structure[],expanded:boolean,rotation:number,ignore=-1,decor:YardDecorItem[]=[]):YardPoint {
  if(yardValid(point,rotation,buildings,expanded,ignore,decor)) return point;
  const clear=nearestYard(buildings,expanded,rotation,ignore,point,decor);
  return clear && Math.hypot(clear[0]-point[0],clear[1]-point[1])<=0.9 ? clear : point;
}
/** Cycle through legal centers so placement also works without dragging. */
export function nextYardSpot(point:YardPoint,buildings:Structure[],expanded:boolean,rotation:number,ignore=-1,decor:YardDecorItem[]=[]):YardPoint|null {
  const points=yardPositions();
  const current=points.findIndex(p=>p[0]===point[0] && p[1]===point[1]);
  for(let step=1;step<=points.length;step++) {
    const candidate=points[(current+step+points.length)%points.length];
    if(candidate[0]===point[0] && candidate[1]===point[1]) continue;
    if(yardValid(candidate,rotation,buildings,expanded,ignore,decor)) return candidate;
  }
  return null;
}
/** Find the closest legal placement that connects this building to its partner. */
export function linkedYard(buildings:LogisticsBuilding[],kind:string,expanded:boolean,rotation:number,ignore:number,preferred:YardPoint,decor:YardDecorItem[]=[],requireBenefit=false):YardPoint|null {
  let best:YardPoint|null=null, distance=Infinity;
  for(const point of yardPositions()) {
    const d=Math.hypot(point[0]-preferred[0],point[1]-preferred[1]);
    if(d>=distance) continue;
    const candidate={kind,level:1,slot:ignore,rotation,position:point};
    if(!yardValid(point,rotation,buildings,expanded,ignore,decor) || !yardPartnerNeighbor(buildings,candidate)) continue;
    if(requireBenefit) {
      const next=[...buildings.filter(b=>b.slot!==ignore),candidate];
      if(fieldServiceRoutes(next)<=fieldServiceRoutes(buildings) && (workshopLinked(buildings) || !workshopLinked(next))) continue;
    }
    if(d<distance) {best=point;distance=d;}
  }
  return best;
}
export function yardMapPosition([x,z]: YardPoint): YardPoint {
  return [240+(x+4.5)*32-(z+6.25)*8,117+(z+6.25)*11];
}
export function mapYardPosition([x,y]: YardPoint): YardPoint {
  const dz=(y-117)/11;
  return [-4.5+(x-240+dz*8)/32,-6.25+dz];
}
