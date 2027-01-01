import { BUILDINGS, CAREER_STEPS, careerStep, level, LEVELS, landUnits, PLOT_COSTS, PLOT_LEVELS, seedQuote, upkeep, type BuildingKind, type FarmCareer } from '../game/sharedFarm';
import BuildingArt from './BuildingArt';
import PlotExpansionPreview from './PlotExpansionPreview';
import { useFarmText } from '../i18n/farmText';
import { firstProductStage } from '../game/productJourney';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const extras:Record<number,string[]>={
  1:['Tomatoes','Robot studio'],2:['Beans','Crop orders'],
  3:['Rice','First yard expansion','Upgrade buildings to level 2'],4:['Second yard expansion','Upgrade buildings to level 3'],
};
function unlocks(rank:number):string[] {
  const plots=PLOT_LEVELS.flatMap((n,i)=>n===rank && i>0 ? [`Plot ${i+1} · ${PLOT_COSTS[i]} coins`] : []);
  const buildings=Object.values(BUILDINGS).filter(b=>b.level===rank).map(b=>b.name);
  return [...(extras[rank]??[]),...buildings,...plots];
}
export function availableBuilding(career:FarmCareer):BuildingKind|undefined {
  return (['workshop','irrigation','harvest','silo'] as BuildingKind[]).find(kind=>
    BUILDINGS[kind].level<=level(career) && !career.buildings.some(b=>b.kind===kind));
}
export default function FarmPath({career,disabled,onLevel,onPlot,onMarket,onDay,onBuild,onBuildKind,onDesign,onWorkshop,onProducts,onClaimCareer,onStudio}: {
  career:FarmCareer;disabled:boolean;onLevel:()=>void;onPlot:(i:number)=>void;onMarket:()=>void;onDay:()=>void;onBuild:()=>void;onBuildKind:(kind:BuildingKind)=>void;onDesign:()=>void;onWorkshop:()=>void;onProducts:()=>void;onClaimCareer:()=>void;onStudio:()=>void;
}) {
  const ft=useFarmText();
  const rank=level(career), next=career.plots.indexOf('locked'), target=rank<7?LEVELS[rank]:0;
  const ready=rank<7 && career.sales>=target;
  const start=LEVELS[rank-1];
  const nextBuildings=(Object.keys(BUILDINGS) as BuildingKind[]).filter(k=>BUILDINGS[k].level===rank+1);
  const readyBuilding=availableBuilding(career);
  const milestone=careerStep(career);
  function openMilestone() {
    if(!milestone) return;
    if(milestone.ready) {onClaimCareer();return;}
    switch(milestone.id) {
      case 'level': if(ready) onLevel(); else if(career.crates>0) onMarket(); else if(task) task.run(); else onMarket();break;
      case 'workshop': onWorkshop();break;
      case 'custom': onDesign();break;
      case 'product': onProducts();break;
      case 'rover': onStudio();break;
      case 'workshopUpgrade': onWorkshop();break;
      case 'refine':
      case 'refinedSale': onProducts();break;
      case 'roverWork': {
        const plot=career.plots.findIndex(p=>['ripe','planted','empty'].includes(p));
        if(plot>=0) onPlot(plot); else onStudio();break;
      }
    }
  }
  const milestoneAction=milestone?.ready?`Claim +${milestone.reward} coins`:
    milestone?.id==='level'?(ready?'Level up':career.crates>0?'Open crop market':'Show next action'):
    milestone?.id==='workshop'?(career.buildings.some(b=>b.kind==='workshop')?'View workshop':'Build workshop'):
    milestone?.id==='custom'?'Add fittings':milestone?.id==='product'?'Open product step':
    milestone?.id==='workshopUpgrade'?'Open workshop':milestone?.id==='refine' || milestone?.id==='refinedSale'?'Open products':
    milestone?.id==='roverWork'?'Show farm work':'Open robot studio';
  const ripe=career.plots.indexOf('ripe'), planted=career.plots.indexOf('planted');
  const growing=career.plots.indexOf('watered'), empty=career.plots.indexOf('empty');
  const task=ready?{title:'Level up',detail:'Your crop sales meet the next level requirement.',label:`Level up to ${rank+1}`,run:onLevel}:
    career.crates>0?{title:'Sell your crops',detail:'Turn stored crates into coins and level progress.',label:'Open crop market',run:onMarket}:
    ripe>=0?{title:'Harvest a plot',detail:`Plot ${ripe+1} is ready to collect.`,label:'Show harvest plot',run:()=>onPlot(ripe)}:
    planted>=0?{title:'Water a plot',detail:`Plot ${planted+1} needs water.`,label:'Show planted plot',run:()=>onPlot(planted)}:
    growing>=0?{title:'Grow your crops',detail:`Advance the day · ${upkeep(career)} coins upkeep.${career.coins<upkeep(career)?' Unpaid upkeep becomes debt.':''}`,label:'Advance day',run:onDay}:
    empty>=0?{title:'Plant a crop',detail:`Plot ${empty+1} · ${seedQuote(career,empty)?.cost??0} coins for seeds.`,label:'Show empty plot',run:()=>onPlot(empty)}:
    next>=0?{title:'Expand your farm',detail:`Plot ${next+1} · level ${PLOT_LEVELS[next]} · ${PLOT_COSTS[next]} coins.`,label:'Show next plot',run:()=>onPlot(next)}:null;
  return <div className="grid gap-3">
    <div className="rounded-xl bg-[#e0e8c8] p-3">
      <p className="text-xl font-black">Level {rank} · {landUnits(career)*.25} ha</p>
      <p className="text-sm">{career.plots.filter(p=>p!=='locked').length} plots · {career.sales} crates sold</p>
      {rank<7 && <><p className="mt-2 font-bold">{ft('Next level')} · {Math.max(0,target-career.sales)} {ft('crates left to sell')}</p>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#b7c99a]" role="progressbar" aria-label="Next level" aria-valuenow={Math.min(target-start,Math.max(0,career.sales-start))} aria-valuemin={0} aria-valuemax={target-start}>
          <div className="h-full rounded-full bg-[#527648]" style={{width:`${Math.min(100,Math.max(0,(career.sales-start)/(target-start)*100))}%`}}/>
        </div></>}
      {rank===7 && <p className="mt-2 font-bold">Maximum farm level</p>}
    </div>
    <section className="grid gap-2 rounded-xl border border-[#a9bd83] bg-[#e0e8c8] p-3" aria-label="Career rewards">
      <p className="text-xs font-bold uppercase tracking-wider text-[#536444]">
        {milestone?`Career step ${milestone.index+1} / ${CAREER_STEPS.length}`:'Career complete'}
      </p>
      {milestone ? <>
        <strong className="text-lg">{ft(milestone.title)}</strong>
        <p className="text-sm">{ft(milestone.detail)}</p>
        <button className={btn+' !bg-[#edc45e]'} disabled={disabled} onClick={openMilestone}>{ft(milestoneAction)}</button>
      </> : <p className="font-bold">All career rewards claimed.</p>}
    </section>
    {task && <section className="grid gap-2 rounded-xl border border-[#a9bd83] bg-[#f5f0dc] p-3" aria-label={ft('Next farm action')}>
      <p className="text-xs font-bold uppercase tracking-wider text-[#536444]">{ft('Next farm action')}</p>
      <strong className="text-lg">{ft(task.title)}</strong><p className="text-sm">{ft(task.detail)}</p>
      <button className={btn+' !bg-[#edc45e]'} disabled={disabled} onClick={task.run}>{ft(task.label)}</button>
    </section>}
    {rank>=2 && firstProductStage(career)!=='done' && <section className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-3">
      <svg viewBox="-50 -56 100 86" className="h-16 w-16 shrink-0 rounded-lg bg-[#dce8bc]" aria-hidden="true"><BuildingArt kind="workshop"/></svg>
      <div className="min-w-0 flex-1"><strong className="block">{ft('Make your first product')}</strong>
        <p className="text-sm">{ft('Follow the workshop guide from crops to sale.')}</p></div>
      <button className={btn} onClick={onProducts}>{ft('Guide')}</button>
    </section>}
    {next>=0 && <div className="rounded-xl bg-[#e0e8c8] p-3">
      <p className="font-black">Next plot · {PLOT_COSTS[next]} coins</p>
      <p className="text-sm">{rank<PLOT_LEVELS[next]?`Reach level ${PLOT_LEVELS[next]}.`:career.sales<1?'Sell a crop first.':career.coins<PLOT_COSTS[next]?'Earn more coins to open this plot.':'Ready to expand.'}</p>
      <div className="mt-2"><PlotExpansionPreview career={career} index={next}/></div>
      <button className={btn+' mt-2'} onClick={()=>onPlot(next)}>Show plot</button>
    </div>}
    {readyBuilding && <div className="flex items-center gap-3 rounded-xl bg-[#e0e8c8] p-3">
      <svg viewBox="-50 -56 100 86" className="h-20 w-20 shrink-0 rounded-lg bg-[#dce8bc]" aria-hidden="true"><BuildingArt kind={readyBuilding}/></svg>
      <div className="min-w-0 flex-1"><strong className="block">{ft(BUILDINGS[readyBuilding].name)}</strong>
        <p className="text-sm">{ft(BUILDINGS[readyBuilding].effect)}</p>
        <button className={btn+' mt-2 !bg-[#edc45e]'} disabled={disabled} onClick={()=>onBuildKind(readyBuilding)}>
          {ft('Design building')} · {BUILDINGS[readyBuilding].cost} {ft('coins')}</button></div>
    </div>}
    {rank<7 && <div className="rounded-xl bg-[#e0e8c8] p-3"><p className="font-black">Level {rank+1} unlocks</p>
      <p className="text-sm">{unlocks(rank+1).join(' · ')}</p>
      {nextBuildings.length>0 && <div className="mt-2 grid grid-cols-2 gap-2">
        {nextBuildings.map(kind=><div key={kind} className="rounded-xl bg-[#f5f0dc] p-2">
          <svg viewBox="-50 -56 100 86" className="h-20 w-full rounded-lg bg-[#dce8bc]" aria-hidden="true"><BuildingArt kind={kind}/></svg>
          <strong className="block">{ft(BUILDINGS[kind].name)}</strong>
          <p className="text-xs">{ft(BUILDINGS[kind].effect)}</p>
          <p className="text-xs font-bold">{BUILDINGS[kind].cost} {ft('coins')}</p>
        </div>)}
      </div>}
    </div>}
    {rank>=2 && <button className={btn} onClick={onBuild}>Open building yard</button>}
    <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-black">All level unlocks</summary>
      <div className="mt-2 grid gap-2">{Array.from({length:7},(_,i)=>i+1).map(n=><div key={n} className={'rounded-lg p-2 '+(n===rank?'bg-[#f3d787]':'bg-[#f5f0dc]')}>
        <p className="font-black">Level {n} · {n<rank?'Reached':n===rank?'Current':`${LEVELS[n-1]} crates sold`}</p>
        <p className="text-sm">{unlocks(n).join(' · ')}</p>
      </div>)}</div>
    </details>
  </div>;
}
