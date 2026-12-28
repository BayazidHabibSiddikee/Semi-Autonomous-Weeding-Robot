import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { LearningResourceLibrary } from '../../src/components/LearningResourceLibrary';
import { LessonAssessment } from '../../src/components/LessonAssessment';

function Harness() {
  const [mastered,setMastered] = useState<string[]>([]);
  const [lesson,setLesson] = useState('field-sensing');
  const [library,setLibrary] = useState(false);
  return <><button onClick={() => setLesson('field-sensing')}>Open next lesson</button>
    <button onClick={() => setLibrary(true)}>Open resource library</button>
    {library ? <LearningResourceLibrary onOpenLesson={id => { setLesson(id); setLibrary(false); }} /> : <LessonAssessment key={lesson} lessonId={lesson} mastered={mastered} careerLevel={1}
    onMastered={id => setMastered(previous => [...previous,id])} onOpenLesson={setLesson}
    lessonTitles={{'rover-anatomy':'Meet the agricultural rover','field-sensing':'Read the field'}} />}</>;
}
flushSync(() => createRoot(document.getElementById('root')!).render(<Harness />));
const delay = () => new Promise(resolve => setTimeout(resolve,30));
function clickButton(text: string) {
  const button = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes(text));
  if (!button || button.disabled) throw new Error('Button unavailable: '+text);
  button.click();
}
async function choose(index: number) {
  const radio = document.querySelectorAll<HTMLInputElement>('input[type=radio]')[index];
  if (!radio) throw new Error('Missing answer.');
  radio.click(); await delay(); clickButton('Check answer'); await delay();
}
async function run() {
  await delay();
  if (!document.body.textContent?.includes('Complete these knowledge checks first')) throw new Error('Prerequisite did not lock.');
  clickButton('Meet the agricultural rover'); await delay();
  await choose(1);
  if (!document.body.textContent?.includes('Try again.')) throw new Error('Incorrect answer not explained.');
  clickButton('Try again'); await delay();
  await choose(0); clickButton('Next question'); await delay();
  await choose(1); clickButton('Finish check'); await delay();
  if (!document.body.textContent?.includes('Mastered on this device')) throw new Error('Mastery not recorded.');
  clickButton('Open next lesson'); await delay();
  if (!document.querySelector('input[type=radio]')) throw new Error('Next lesson did not unlock.');
  clickButton('Open resource library'); await delay();
  const input = document.querySelector<HTMLInputElement>('input[placeholder]')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'precision');
  input.dispatchEvent(new Event('input',{bubbles:true})); await delay();
  if (!document.body.textContent?.includes('Accuracy, Recall and Precision') ||
      document.body.textContent?.includes('Servo Motor Basics')) throw new Error('Resource search did not filter.');
  clickButton('Open related lesson'); await delay();
  if (!document.body.textContent?.includes('Unlocks at career level 3')) throw new Error('Related lesson gate was bypassed.');
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
