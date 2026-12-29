import type { Building, BuildingKind } from './sharedFarm';

type ModuleSpec={name:string;cost:number;effect:string};
export const BUILD_MODULES:Record<BuildingKind,Record<string,ModuleSpec>>={
  irrigation:{solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'},tank:{name:'Water tank',cost:35,effect:'Add a crate to each harvest.'}},
  harvest:{conveyor:{name:'Conveyor',cost:30,effect:'Add a crate to each harvest.'},sorter:{name:'Sorter',cost:40,effect:'Add 3% to crop sales.'}},
  silo:{dryer:{name:'Drying fan',cost:35,effect:'Add 3% to crop sales.'},solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'}},
  workshop:{solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'},
    mixer:{name:'Powered mixer',cost:40,effect:'Cut production time by 25%. One mixer bonus per farm.'},
    packer:{name:'Packing bench',cost:35,effect:'Save 2 coins on branded packaging. One bench bonus per farm.'}},
};
export const BUILD_PAINTS=['original','leaf','ochre','clay','slate'] as const;
export type BuildPlan={name:string;kind:BuildingKind;modules:string[];paint:string;rotation:number};
export function validModules(kind:BuildingKind,modules:string[]):boolean {
  return !!BUILD_MODULES[kind] && Array.isArray(modules) && modules.length<=2 && new Set(modules).size===modules.length &&
    modules.every(m=>Object.hasOwn(BUILD_MODULES[kind],m));
}

/** Reuse built configurations without requiring players to save a plan separately. */
export function recentBuildDesigns(buildings:Building[],plans:BuildPlan[]):Pick<BuildPlan,'kind'|'modules'|'paint'|'rotation'>[] {
  const signature=(p:Pick<BuildPlan,'kind'|'modules'|'paint'|'rotation'>)=>
    JSON.stringify([p.kind,p.modules,p.paint,p.rotation%4]);
  const seen=new Set(plans.map(signature));
  const recent:Pick<BuildPlan,'kind'|'modules'|'paint'|'rotation'>[]=[];
  for(const b of [...buildings].reverse()) {
    const modules=b.modules??(typeof b.module==='string' && b.module?[b.module]:[]);
    if(!validModules(b.kind,modules)) continue;
    const design={kind:b.kind,modules:[...modules],paint:BUILD_PAINTS.some(p=>p===b.paint)?b.paint:'original',
      rotation:Number.isInteger(b.rotation)?((b.rotation%4)+4)%4:0};
    const key=signature(design);
    if(seen.has(key)) continue;
    seen.add(key);recent.push(design);
    if(recent.length===4) break;
  }
  return recent;
}
