import { useState } from 'react';
import { CONTROL_SEQUENCES, FAULT_POLICIES, ENGINEERING_STAGES, evaluateLab, labAccess, labCompleted } from '../game/engineeringLab';
import { buildingLevel, deployedRover, holdingHarvest, precisionHarvestQuote, roverCanWork, roverEnergy,
  type FarmAction, type FarmCareer, type ScanMode } from '../game/sharedFarm';

type Props = {
  career: FarmCareer; disabled: boolean; onAction: (action: FarmAction) => boolean; onStudio: () => void;
};
const button='min-h-11 rounded-xl bg-[#edc45e] px-3 py-2 font-bold disabled:opacity-50';
const panel='grid gap-2 rounded-xl bg-[#dce8bc] p-3';
const control='min-h-11 w-full min-w-0 rounded-xl border border-[#a6b38e] bg-[#fff8e2] px-2 text-sm font-bold';

function FieldScanner({career,disabled,onAction,onStudio,completed}:Props & {completed:number[]}) {
  const harvesters=career.fleet_ids.filter(r=>roverCanWork(career,r,'harvest'));
  const [rover,setRover]=useState(harvesters[0]);
  const id=harvesters.includes(rover)?rover:harvesters[0]??0;
  const [mode,setMode]=useState<ScanMode>('camera');
  const [checked,setChecked]=useState('');
  const plan=precisionHarvestQuote(career,id,mode);
  const {scan}=plan;
  const key=[mode,id,career.day,career.plots.join(',')].join('/');
  const reviewed=key===checked;
  const name=(r:number)=>career.designs.find(d=>d.id===r)?.name ?? 'Rover '+r;
  const automated=buildingLevel(career,'harvest')>=2 ||
    harvesters.some(r=>deployedRover(career,r)?.program.includes('work'));
  const held=holdingHarvest(career);
  return <section aria-label="Precision harvest" className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h3 className="text-lg font-black">Precision harvest</h3>
      <span className="rounded-lg bg-[#273f2e] px-2 py-1 text-xs font-bold text-white">Simulation</span>
    </div>
    <p className="text-sm">Find ripe crops with your calibrated sensors. A claw saves one extra crate per plot. Scanning is free.</p>
    {completed.length>=6 && <div className="grid grid-cols-2 gap-2">
      {(['camera','fusion'] as const).map(m=><button key={m} aria-pressed={mode===m}
        className={control+(mode===m?' !border-[#294632] !bg-[#36573e] text-white':'')} onClick={()=>setMode(m)}>
        {m==='camera'?'Camera':'Camera + lidar'}
      </button>)}
    </div>}
    <div className="rounded-xl bg-[#fff8e2] p-2" data-field-scan={mode}>
      <p className="mb-2 flex flex-wrap justify-between gap-1 text-xs font-bold">
        <span>Day {career.day} · threshold {plan.threshold}%</span>
        <span>{mode==='fusion'?completed[5]+'% camera · '+(100-completed[5])+'% lidar':'Synthetic readings'}</span>
      </p>
      <ol className="grid grid-cols-4 gap-1" aria-label="Scan results">
        {career.plots.map((state,i)=>{
          if(state==='locked') return null;
          const detected=scan.detected.includes(i+1),ripe=state==='ripe',chosen=plan.indices.includes(i);
          const label=chosen?'Pick':detected && ripe?'Found':detected?'Alert':ripe?'Missed':'Unripe';
          return <li key={i} className={'grid justify-items-center rounded-lg py-1 text-xs font-bold '+
            (chosen?'bg-[#36573e] text-white':ripe?'bg-[#f5ce74]':detected?'bg-[#ffd0af]':'bg-[#ece9d7]')}>
            <span className="text-base">{i+1}</span>{label}
          </li>;
        })}
      </ol>
      <p role="status" className="mt-2 text-sm font-bold">{scan.hits}/{scan.targets} ripe found · {scan.missed} missed · {scan.falseAlarms} false alarms</p>
      {scan.missed>0 && <p className="text-xs">Missed plots can still be picked by hand. Readings change each farm day.</p>}
    </div>
    {harvesters.length>1 && <select aria-label="Harvest rover" className={control} value={id} onChange={e=>setRover(Number(e.target.value))}>
      {harvesters.map(r=><option key={r} value={r}>{name(r)} · {roverEnergy(career,r)} battery</option>)}
    </select>}
    {plan.reason ? <div className="grid gap-2 text-sm">
      <p role="status" className="font-bold">{plan.reason}</p>
      {plan.needsEquipment &&
        <button className={button} onClick={onStudio}>Open Robot Studio</button>}
    </div> : <>
      <p className="text-sm font-bold">{name(id)} · {plan.indices.length} plots · {plan.fuelCost} coins fuel · {roverEnergy(career,id)} → {roverEnergy(career,id)-plan.energyCost} battery</p>
      {career.auto_replant && <p className="text-sm">Replant {plan.replant.length} plots · {plan.seedCost} coins for seeds</p>}
      {scan.hits>plan.bonus && <p className="text-sm">Only highlighted plots fit today's fuel and battery budget.</p>}
      {plan.needsReview ? <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
        <input type="checkbox" className="h-5 w-5" checked={reviewed} onChange={e=>setChecked(e.target.checked?key:'')}/>
        Skip the false alarms and pick only ripe plots
      </label> : scan.falseAlarms>0 && <p className="text-sm">Your fault controller skipped the false alarms.</p>}
      <button data-precision-pick className={button} disabled={disabled || (plan.needsReview&&!reviewed)}
        onClick={()=>onAction({type:'precisionHarvest',id,mode,indices:plan.indices,reviewed})}>
        Pick {plan.crates} crates · +{plan.bonus} included
      </button>
    </>}
    {!!id && (automated || held) && <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
      <input className="h-5 w-5 shrink-0" type="checkbox" checked={held} disabled={disabled}
        onChange={e=>onAction({type:'holdHarvest',enabled:e.target.checked})}/>
      Reserve ripe plots for scanning. Pause automatic harvesting.
    </label>}
  </section>;
}

export default function EngineeringLab(props:Props) {
  const {career,disabled,onAction,onStudio}=props;
  const completed=labCompleted(career.engineering_lab);
  const index=completed.length, stage=ENGINEERING_STAGES[index];
  const [value,setValue]=useState(stage?.initial??0);
  const [feedback,setFeedback]=useState('');
  const access=labAccess(index,career.rank_floor,career.fleet_ids.length);
  const preview=evaluateLab(index,value);
  const adjust=(v:number)=>{setValue(Number(v.toFixed(2)));setFeedback('');};
  const scanner=index>=5 && <FieldScanner {...props} completed={completed}/>;
  const fieldFirst=career.plots.includes('ripe') || holdingHarvest(career) || !stage;
  return <div className="grid min-w-0 gap-3">
    <details>
      <summary className="min-h-11 cursor-pointer font-bold">Certificates · {index} / {ENGINEERING_STAGES.length}
        <span className="mt-1 flex gap-1" aria-hidden="true">
          {ENGINEERING_STAGES.map((s,i)=><span key={s.id} className={'h-2 flex-1 rounded '+
            (i<index?'bg-[#487344]':i===index?'bg-[#d6a337]':'bg-[#d5d8bc]')}/>)}
        </span>
      </summary>
      <ol className="mt-1 grid gap-1 text-sm">
        {ENGINEERING_STAGES.map((s,i)=><li key={s.id} className={i===index?'font-black':''}>
          {i+1}. {s.title} · {i<index?'Certified':'Level '+s.level}
        </li>)}
      </ol>
    </details>
    {feedback && <p role="status" className="rounded-xl bg-[#f8e5a9] p-2 text-sm font-bold">{feedback}</p>}
    {fieldFirst && scanner}
    {!stage ? <p className="text-sm">All certificates earned. Two or more deployed rovers use 15% less simulated motion energy.</p> :
      <section className={panel}>
        <h3 className="text-lg font-black">{index+1}. {stage.title}</h3>
        {access ? <><p role="status">{access}</p>{access.startsWith('Deploy') &&
          <button className={button} onClick={onStudio}>Open Robot Studio</button>}</> : <>
          <p className="text-sm">{stage.brief}</p>
          {stage.id==='model' && <p className="text-sm">Precision tells you how many alerts are right. Recall tells you how many ripe crops you found.</p>}
          {stage.id==='program' || stage.id==='fault' ? <select className={control} aria-label="Control sequence" value={value}
            onChange={e=>adjust(Number(e.target.value))}>
            {(stage.id==='fault'?FAULT_POLICIES:CONTROL_SEQUENCES).map((s,i)=><option key={s} value={i}>{s}</option>)}
          </select> : <div className="grid gap-1">
            <output className="text-center text-lg font-black">{value} {stage.unit}</output>
            <div className="flex items-center gap-2">
              <button className={button+' min-w-11'} aria-label="Decrease setting" disabled={value<=stage.min} onClick={()=>adjust(value-stage.step)}>−</button>
              <input type="range" className="h-11 min-w-0 flex-1 accent-[#315432]" aria-label={stage.title} min={stage.min} max={stage.max} step={stage.step}
                value={value} onChange={e=>adjust(Number(e.target.value))}/>
              <button className={button+' min-w-11'} aria-label="Increase setting" disabled={value>=stage.max} onClick={()=>adjust(value+stage.step)}>+</button>
            </div>
          </div>}
          <p className="rounded-xl bg-[#fff8e2] p-2 text-sm font-bold">{preview.lines.join(' · ')}</p>
          {stage.id==='energy' && <p className="text-sm">Earn 10% lower simulated motion energy use.</p>}
          {stage.id==='model' && <p className="text-sm">Unlock precision harvests with a camera and a harvest claw.</p>}
          {stage.id==='fault' && <p className="text-sm">Let the controller skip false alarms without manual review.</p>}
          {stage.id==='fleet' && <p className="text-sm">Earn 15% lower motion energy use with two or more deployed rovers.</p>}
          <button className={button} disabled={disabled} onClick={()=>{
            const result=evaluateLab(index,value,true);
            if(!result.passed) {setFeedback(result.lines.join(' · ')+' · Adjust and retry.');return;}
            if(onAction({type:'labComplete',value})) {
              setFeedback(stage.title+' certified · +'+stage.reward+' coins');
              setValue(ENGINEERING_STAGES[index+1]?.initial??0);
            }
          }}>{stage.id==='model'||stage.id==='fusion'?'Run held-out test':'Run test'} · +{stage.reward} coins</button>
        </>}
      </section>}
    {!fieldFirst && scanner}
    <p className="text-xs">Practice with simulated measurements and sample data. Results apply only inside AgriFarma.</p>
  </div>;
}
