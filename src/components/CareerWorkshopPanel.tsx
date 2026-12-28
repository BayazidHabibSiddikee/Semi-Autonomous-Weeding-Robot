import React, { useState } from 'react';
import { CAREER_WORKSHOPS, canOpenWorkshop, normalizeWorkshopProgress } from '../game/careerWorkshops';
import { type LearningLabTarget } from '../game/learningAssessment';

const STORAGE_KEY = 'agrifarma_career_workshops_v1';
function loadProgress(): number[] {
  try { return normalizeWorkshopProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')); }
  catch { return []; }
}
const TARGET_LABELS: Record<LearningLabTarget,string> = {
  game:'Farm World',studio:'Robot Studio',vision:'Vision Lab',navigation:'Engineering Lab',
  'control-center':'Control Center',models:'Model Lab',
};

function WorkshopExercise({ level, onPass, onOpenLab, done }: {
  level: number; onPass: () => void; onOpenLab: (target: LearningLabTarget) => void; done: boolean;
}) {
  const workshop = CAREER_WORKSHOPS[level-1];
  const [values,setValues] = useState(() => workshop.controls.map(c => c.initial));
  const [feedback,setFeedback] = useState('');
  const outcome = workshop.evaluate(values);
  return <article className="space-y-4 rounded-xl border border-[#174D36]/15 bg-white p-5" aria-label="Workshop exercise">
    <p className="text-xs font-semibold text-[#526457]">Career level {level} {done && '· Completed'}</p>
    <h2 className="text-2xl font-semibold text-[#174D36]">{workshop.title}</h2>
    <p className="text-sm leading-6">{workshop.brief}</p>
    <p className="rounded-lg bg-[#F1F5EA] p-3 text-sm">{workshop.formula}</p>
    {workshop.controls.map((c,i) => <label key={c.label} className="block space-y-2 text-sm font-medium">
      <span className="flex justify-between"><span>{c.label}</span><output>{Number(values[i].toFixed(2))} {c.unit}</output></span>
      <input className="w-full accent-[#174D36]" type="range" min={c.min} max={c.max} step={c.step} value={values[i]}
        onChange={e => { setValues(previous => previous.map((v,j) => i===j ? Number(e.target.value) : v)); setFeedback(''); }} />
    </label>)}
    <dl className="grid gap-2 sm:grid-cols-2">{outcome.metrics.map(m => <div key={m.label} className="rounded-lg border border-[#174D36]/15 p-3">
      <dt className="text-xs text-[#526457]">{m.label}</dt><dd className="font-semibold">{m.value}</dd>
    </div>)}</dl>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => {
        setFeedback(outcome.feedback);
        if (outcome.passed && !done) onPass();
      }} className="rounded-lg bg-[#174D36] px-4 py-2 text-sm font-semibold text-white">Test solution</button>
      <button type="button" onClick={() => { setValues(workshop.controls.map(c => c.initial)); setFeedback(''); }}
        className="rounded-lg border border-[#174D36]/30 px-4 py-2 text-sm">Reset controls</button>
      <button type="button" onClick={() => onOpenLab(workshop.target)}
        className="rounded-lg border border-[#174D36]/30 px-4 py-2 text-sm">Open {TARGET_LABELS[workshop.target]}</button>
    </div>
    <p role="status" className="text-sm font-medium text-[#174D36]">{feedback}</p>
    <p className="text-xs text-[#526457]">These are simplified learning exercises. Completion is saved on this device and does not award coins or change your career level.</p>
  </article>;
}
export function CareerWorkshopPanel({ careerLevel, onOpenLab }: { careerLevel: number; onOpenLab: (target: LearningLabTarget) => void }) {
  const [completed,setCompleted] = useState<number[]>(loadProgress);
  const [selected,setSelected] = useState(() => {
    const progress=loadProgress();
    return Math.min(Math.max(1,careerLevel), Math.min(10,progress.length+1));
  });
  const pass = () => {
    if (!canOpenWorkshop(selected,careerLevel,completed)) return;
    const next=normalizeWorkshopProgress([...completed,selected]);
    setCompleted(next);
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(next)); } catch { /* Session progress remains available. */ }
  };
  return <section className="space-y-4" aria-label="Career workshops">
    <div><h2 className="text-xl font-semibold text-[#174D36]">Career workshops</h2>
      <p className="mt-1 text-sm text-[#526457]">Practice one applied challenge per career level. {completed.length}/10 completed.</p></div>
    <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
      <ol className="space-y-2">{CAREER_WORKSHOPS.map(w => {
        const available=canOpenWorkshop(w.level,careerLevel,completed);
        return <li key={w.level}><button type="button" disabled={!available} aria-pressed={selected===w.level}
          onClick={() => setSelected(w.level)} className={`w-full rounded-lg border p-3 text-left text-sm disabled:opacity-50 ${selected===w.level ? 'border-[#174D36] bg-white' : 'border-[#174D36]/15 bg-[#F8F8F3]'}`}>
          <span className="block text-xs text-[#526457]">Level {w.level} · {completed.includes(w.level) ? 'Completed' : available ? 'Available' : w.level>careerLevel ? 'Career level locked' : 'Complete previous workshop'}</span>
          <span className="font-semibold">{w.title}</span></button></li>;
      })}</ol>
      <div className="space-y-3"><WorkshopExercise key={selected} level={selected} onPass={pass} onOpenLab={onOpenLab} done={completed.includes(selected)} />
        {selected<10 && canOpenWorkshop(selected+1,careerLevel,completed) &&
          <button type="button" onClick={() => setSelected(selected+1)} className="rounded-lg bg-[#174D36] px-4 py-2 text-sm font-semibold text-white">Continue to next workshop</button>}
      </div>
    </div>
  </section>;
}
