import React, { useState } from 'react';
import { getCareerCheck } from '../game/careerChecks';
import { careerEconomyStore } from '../services/careerEconomyService';
import { usePlayerLanguage } from '../i18n/PlayerLanguage';
import { careerChecksBn } from '../i18n/careerChecksBn';

export function CareerKnowledgeCheck({level,passed}:{level:number;passed:boolean}) {
  const check=getCareerCheck(level);
  const {language,t}=usePlayerLanguage();
  const bn=language==='bn' ? careerChecksBn[level] : undefined;
  const [answer,setAnswer]=useState('');
  const [message,setMessage]=useState<''|'incorrect'|'saveFailed'>('');
  const [busy,setBusy]=useState(false);
  if (!check) return null;
  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (!check || !answer || busy) return;
    if (answer!==check.correctId) { setMessage('incorrect'); return; }
    setBusy(true);
    const result=await careerEconomyStore.answerCareerCheck(level,answer);
    setMessage(result.ok ? '' : 'saveFailed');
    setBusy(false);
  }
  return <section className="rounded-lg border border-sky-200 bg-white p-3 text-sm text-slate-800">
    <h3 className="font-semibold">{t('check')} · {bn?.topic ?? check.topic}</h3>
    {passed ? <p className="mt-1 text-emerald-800">{t('completed')}. {bn?.explanation ?? check.explanation}</p> :
      <form onSubmit={submit} className="mt-2 space-y-2">
        <fieldset disabled={busy}>
          <legend className="mb-2">{bn?.question ?? check.question}</legend>
          {check.answers.map(option=><label key={option.id} className="flex cursor-pointer items-start gap-2 py-1">
            <input type="radio" name={'career-check-'+level} value={option.id} checked={answer===option.id}
              onChange={()=>{setAnswer(option.id);setMessage('');}} className="mt-1" />
            <span>{bn?.answers[Number(option.id)] ?? option.text}</span>
          </label>)}
        </fieldset>
        <button type="submit" disabled={!answer || busy} className="rounded bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45">
          {busy ? t('saving') : t('checkAnswer')}
        </button>
        <p role="status" className="text-xs text-amber-900">{message ? t(message) : ''}</p>
        <p className="text-xs text-slate-600">{t('retry')}</p>
      </form>}
  </section>;
}
