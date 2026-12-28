import React, { useState } from 'react';
import { canAssessLesson, LEARNING_ASSESSMENTS } from '../game/learningAssessment';

export function LessonAssessment({ lessonId, mastered, careerLevel, onMastered, onOpenLesson, lessonTitles }: {
  lessonId: string; mastered: readonly string[]; careerLevel: number; onMastered: (id: string) => void;
  onOpenLesson: (id: string) => void; lessonTitles: Record<string, string>;
}) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [review, setReview] = useState(false);
  const assessment = LEARNING_ASSESSMENTS[lessonId];
  if (!assessment) return null;
  const done = mastered.includes(lessonId);
  const available = canAssessLesson(lessonId, mastered, careerLevel);
  const question = assessment.questions[index];
  const missing = assessment.prerequisites.filter(id => !mastered.includes(id));
  const resetQuestion = () => { setChoice(null); setChecked(false); };
  return <section className="mt-5 rounded-lg border border-[#B9D2B1] bg-[#F7FAF4] p-4" aria-label="Knowledge check">
    <h3 className="text-sm font-semibold text-[#174D36]">Knowledge check</h3>
    {done && !review ? <>
      <p className="mt-2 text-sm">Mastered on this device. Your next lessons can now unlock.</p>
      <button type="button" className="mt-2 text-xs font-semibold underline" onClick={() => { setIndex(0); resetQuestion(); setReview(true); }}>Review questions</button>
    </> : !available ? <div className="mt-2 space-y-2 text-sm">
      {careerLevel < assessment.minCareerLevel && <p>Unlocks at career level {assessment.minCareerLevel}.</p>}
      {missing.length > 0 && <><p>Complete these knowledge checks first.</p>
        <ul className="space-y-1">{missing.map(id => <li key={id}><button type="button" onClick={() => onOpenLesson(id)}
          className="font-semibold text-[#174D36] underline">{lessonTitles[id] ?? id}</button></li>)}</ul></>}
    </div> : <>
      <p className="mt-1 text-xs text-[#526457]">Question {index + 1} of {assessment.questions.length} · Retry as needed</p>
      <fieldset className="mt-3 space-y-2">
        <legend className="mb-2 text-sm font-medium">{question.prompt}</legend>
        {question.choices.map((text, i) => <label key={text} className="flex items-start gap-2 rounded border border-[#174D36]/15 bg-white p-2 text-sm">
          <input type="radio" name={`assessment-${lessonId}`} checked={choice === i} disabled={checked}
            onChange={() => setChoice(i)} className="mt-1" />{text}
        </label>)}
      </fieldset>
      {checked && <p role="status" className="mt-3 text-sm">
        {choice === question.correct ? 'Correct. ' : 'Try again. '}{question.explanation}
      </p>}
      {!checked ? <button type="button" disabled={choice === null} onClick={() => setChecked(true)}
        className="mt-3 rounded-lg bg-[#174D36] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Check answer</button>
      : <button type="button" className="mt-3 rounded-lg bg-[#174D36] px-4 py-2 text-xs font-semibold text-white" onClick={() => {
        if (choice !== question.correct) { resetQuestion(); return; }
        if (index + 1 < assessment.questions.length) { setIndex(index + 1); resetQuestion(); return; }
        if (!done) onMastered(lessonId);
        setReview(false); setIndex(0); resetQuestion();
      }}>{choice !== question.correct ? 'Try again' : index + 1 < assessment.questions.length ? 'Next question' : 'Finish check'}</button>}
    </>}
  </section>;
}
