import { BUILDINGS } from '../game/sharedFarm';
import { BUILD_MODULES, type BuildPlan } from '../game/buildingCatalog';
import { useFarmText } from '../i18n/farmText';
import BuildingArt from './BuildingArt';

type Design=Pick<BuildPlan,'kind'|'modules'|'paint'|'rotation'> & {name?:string};

/** Preview saved and recently built designs at the selected yard spot. */
export default function YardDesignShelf({plans,recent,farmLevel,coins,disabled,onSelect,canBuild,onBuild}: {
  plans:BuildPlan[];recent:Design[];farmLevel:number;coins:number;disabled:boolean;
  onSelect:(design:Design)=>void;
  canBuild?:(rotation:number)=>boolean;onBuild?:(design:Design)=>void;
}) {
  const ft=useFarmText();
  const designs:Design[]=[...plans,...recent].filter(p=>farmLevel>=BUILDINGS[p.kind].level);
  if(!designs.length) return null;
  return <section className="grid gap-2" aria-label={ft('Your building designs')}>
    <h3 className="font-black">{ft('Your designs')}</h3>
    <div className="flex snap-x gap-2 overflow-x-auto pb-2">
      {designs.map((design,index)=>{
        const cost=BUILDINGS[design.kind].cost+design.modules.reduce((sum,id)=>sum+(BUILD_MODULES[design.kind][id]?.cost??0),0);
        const fittings=design.modules.map(id=>BUILD_MODULES[design.kind][id]?.name).filter(Boolean);
        const fits=canBuild?.(design.rotation)??false;
        return <article key={index} className="grid w-36 shrink-0 snap-start content-start gap-1 rounded-xl border-2 border-[#78945f] bg-[#e0e8c8] p-2">
          <button type="button" disabled={disabled}
          className="grid content-start gap-1 text-left disabled:opacity-45"
          onClick={()=>onSelect(design)}>
          <svg viewBox="-45 -52 90 82" className="h-16 w-full rounded-lg bg-[#cbdab4]" aria-hidden="true">
            <BuildingArt kind={design.kind} paint={design.paint} modules={design.modules}/>
          </svg>
          <strong className="text-sm">{design.name || ft(BUILDINGS[design.kind].name)}</strong>
          <span className="text-xs">{fittings.map(name=>ft(name!)).join(' · ') || ft('Basic building')}</span>
          <span className="text-xs font-bold">{cost} {ft('coins')} · {ft('Preview')} →</span>
          {cost>coins && <span className="text-xs">{cost-coins} {ft('more coins needed')}</span>}
          </button>
          {onBuild && <button type="button" disabled={disabled || !fits || coins<cost}
            className="min-h-10 rounded-lg bg-[#edc45e] px-2 text-sm font-bold text-[#203829] disabled:opacity-45"
            onClick={()=>onBuild(design)}>{ft('Build here')} · {cost}</button>}
          {onBuild && !fits && <p className="text-xs">{ft('Move to a clear spot or expand the yard.')}</p>}
        </article>;
      })}
    </div>
  </section>;
}
