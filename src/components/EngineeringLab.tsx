import { useState } from 'react';
import { CONTROL_SEQUENCES, ENGINEERING_STAGES, evaluateLab, labAccess, labCompleted, simulatedFieldScan } from '../game/engineeringLab';
import type { FarmAction, FarmCareer } from '../game/sharedFarm';

export default function EngineeringLab({ career, disabled, onAction, onStudio }: {
  career: FarmCareer; disabled: boolean; onAction: (action: FarmAction) => boolean; onStudio: () => void;
}) {
  const completed = labCompleted(career.engineering_lab);
  const stage = ENGINEERING_STAGES[completed.length];
  const [value, setValue] = useState<number>(stage?.initial ?? 0);
  const [feedback, setFeedback] = useState('');
  const [scan, setScan] = useState<ReturnType<typeof simulatedFieldScan> | null>(null);
  const access = labAccess(completed.length, career.rank_floor, career.fleet_ids.length > 0);
  const preview = evaluateLab(completed.length, value);
  return <div className="grid gap-3">
    <p className="font-bold">Certificates · {completed.length} / {ENGINEERING_STAGES.length}</p>
    <ol className="grid gap-1 text-sm">
      {ENGINEERING_STAGES.map((s, i) => <li key={s.id} className={'rounded-lg px-3 py-2 ' +
        (i < completed.length ? 'bg-[#dce8bc]' : i === completed.length ? 'bg-[#edc45e]' : 'bg-[#e9e8d5]')}>
        {i + 1}. {s.title} · {i < completed.length ? 'Certified' : `Level ${s.level}`}
      </li>)}
    </ol>
    {!stage ? <><p>All certificates earned. Battery tuning reduces simulated rover motion energy by 10%.</p>
      {career.fleet_ids.length > 0 && <button className="min-h-11 rounded-xl bg-[#edc45e] p-3 font-bold"
        onClick={()=>setScan(simulatedFieldScan(career.plots,completed[4]))}>Run simulated field scan</button>}
      {scan && <p role="status">Detected plots: {scan.detected.join(', ') || 'None'} · ripe found {scan.hits}/{scan.targets} · false alarms {scan.falseAlarms} · missed {scan.missed}</p>}</> :
      <div className="grid gap-3 rounded-xl bg-[#dce8bc] p-3">
        <h3 className="text-lg font-black">{stage.title}</h3>
        <p>{stage.brief}</p>
        {access ? <><p role="status">{access}</p>{stage.id === 'model' && career.fleet_ids.length === 0 &&
          <button className="rounded-xl bg-[#edc45e] p-3 font-bold" onClick={onStudio}>Open Robot Studio</button>}</> : <>
          {stage.id === 'program' ? <select aria-label="Control sequence" value={value}
            onChange={e => {setValue(Number(e.target.value)); setFeedback('');}}>
            {CONTROL_SEQUENCES.map((s,i) => <option key={s} value={i}>{s}</option>)}
          </select> : <label className="grid gap-2 font-bold">{value} {stage.unit}
            <input type="range" min={stage.min} max={stage.max} step={stage.step} value={value}
              onChange={e => {setValue(Number(e.target.value)); setFeedback('');}}/>
          </label>}
          <p>{preview.lines.join(' · ')}</p>
          {stage.id === 'energy' && <p>Certificate bonus: 10% less simulated rover motion energy.</p>}
          <button className="min-h-11 rounded-xl bg-[#edc45e] px-4 font-bold" disabled={disabled} onClick={() => {
            const result = evaluateLab(completed.length, value, true);
            if (!result.passed) {setFeedback(result.lines.join(' · ') + ' · Adjust and retry.'); return;}
            if (onAction({type:'labComplete', value})) {
              setFeedback(result.lines.join(' · ') + ' · Certificate earned.');
              setValue(ENGINEERING_STAGES[completed.length + 1]?.initial ?? 0);
            }
          }}>{stage.id === 'model' ? 'Run held-out test' : 'Run test'} · +{stage.reward} coins</button>
        </>}
      </div>}
    {feedback && <p role="status">{feedback}</p>}
  </div>;
}
