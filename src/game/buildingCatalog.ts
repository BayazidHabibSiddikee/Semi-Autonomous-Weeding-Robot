import type { BuildingKind } from './sharedFarm';

type ModuleSpec={name:string;cost:number;effect:string};
export const BUILD_MODULES:Record<BuildingKind,Record<string,ModuleSpec>>={
  irrigation:{solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'},tank:{name:'Water tank',cost:35,effect:'Add a crate to each harvest.'}},
  harvest:{conveyor:{name:'Conveyor',cost:30,effect:'Add a crate to each harvest.'},sorter:{name:'Sorter',cost:40,effect:'Add 3% to crop sales.'}},
  silo:{dryer:{name:'Drying fan',cost:35,effect:'Add 3% to crop sales.'},solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'}},
  workshop:{solar:{name:'Solar panel',cost:25,effect:'Reduce daily upkeep.'}},
};
export const BUILD_PAINTS=['original','leaf','ochre','clay','slate'] as const;
export type BuildPlan={name:string;kind:BuildingKind;modules:string[];paint:string;rotation:number};
export function validModules(kind:BuildingKind,modules:string[]):boolean {
  return !!BUILD_MODULES[kind] && Array.isArray(modules) && modules.length<=2 && new Set(modules).size===modules.length &&
    modules.every(m=>Object.hasOwn(BUILD_MODULES[kind],m));
}
