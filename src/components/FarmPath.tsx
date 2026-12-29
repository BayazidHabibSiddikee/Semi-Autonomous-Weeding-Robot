import { BUILDINGS, level, LEVELS, landUnits, PLOT_COSTS, PLOT_LEVELS, type FarmCareer } from '../game/sharedFarm';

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
export default function FarmPath({career,disabled,onLevel,onPlot,onMarket,onBuild}: {
  career:FarmCareer;disabled:boolean;onLevel:()=>void;onPlot:(i:number)=>void;onMarket:()=>void;onBuild:()=>void;
}) {
  const rank=level(career), next=career.plots.indexOf('locked'), target=rank<7?LEVELS[rank]:0;
  const ready=rank<7 && career.sales>=target;
  return <div className="grid gap-3">
    <div className="rounded-xl bg-[#e0e8c8] p-3">
      <p className="text-xl font-black">Level {rank} · {landUnits(career)*.25} ha</p>
      <p className="text-sm">{career.plots.filter(p=>p!=='locked').length} plots · {career.sales} crates sold</p>
      {rank<7 && <><p className="mt-2 font-bold">Next level · {Math.min(career.sales,target)}/{target} crates sold</p>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#b7c99a]" role="progressbar" aria-label="Next level" aria-valuenow={Math.min(career.sales,target)} aria-valuemin={0} aria-valuemax={target}>
          <div className="h-full rounded-full bg-[#527648]" style={{width:`${Math.min(100,career.sales/target*100)}%`}}/>
        </div></>}
      {rank===7 && <p className="mt-2 font-bold">Maximum farm level</p>}
    </div>
    {ready ? <button className={btn+' !bg-[#edc45e]'} disabled={disabled} onClick={onLevel}>Level up to {rank+1}</button> : rank<7 &&
      <button className={btn} onClick={onMarket}>Open crop market</button>}
    {next>=0 && <div className="rounded-xl bg-[#e0e8c8] p-3">
      <p className="font-black">Next plot · {PLOT_COSTS[next]} coins</p>
      <p className="text-sm">{rank<PLOT_LEVELS[next]?`Reach level ${PLOT_LEVELS[next]}.`:career.sales<1?'Sell a crop first.':career.coins<PLOT_COSTS[next]?'Earn more coins to open this plot.':'Ready to expand.'}</p>
      <button className={btn+' mt-2'} onClick={()=>onPlot(next)}>Show plot</button>
    </div>}
    {rank<7 && <div className="rounded-xl bg-[#e0e8c8] p-3"><p className="font-black">Level {rank+1} unlocks</p>
      <p className="text-sm">{unlocks(rank+1).join(' · ')}</p></div>}
    {rank>=2 && <button className={btn} onClick={onBuild}>Open building yard</button>}
    <details className="rounded-xl bg-[#e0e8c8] p-3"><summary className="cursor-pointer font-black">All level unlocks</summary>
      <div className="mt-2 grid gap-2">{Array.from({length:7},(_,i)=>i+1).map(n=><div key={n} className={'rounded-lg p-2 '+(n===rank?'bg-[#f3d787]':'bg-[#f5f0dc]')}>
        <p className="font-black">Level {n} · {n<rank?'Reached':n===rank?'Current':`${LEVELS[n-1]} crates sold`}</p>
        <p className="text-sm">{unlocks(n).join(' · ')}</p>
      </div>)}</div>
    </details>
  </div>;
}
