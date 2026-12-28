import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { CareerWorkshopPanel } from '../../src/components/CareerWorkshopPanel';

function Harness() {
  const [level,setLevel]=useState(1);
  return <><button onClick={()=>setLevel(10)}>Unlock career</button><CareerWorkshopPanel careerLevel={level} onOpenLab={()=>{ document.body.dataset.lab='opened'; }} /></>;
}
flushSync(()=>createRoot(document.getElementById('root')!).render(<Harness />));
const delay=()=>new Promise(resolve=>setTimeout(resolve,35));
function button(text: string) {
  const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes(text));
  if (!b) throw new Error('Missing '+text);
  return b;
}
function setRange(index: number, value: number) {
  const input=document.querySelectorAll<HTMLInputElement>('input[type=range]')[index];
  if (!input) throw new Error('Missing range');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,String(value));
  input.dispatchEvent(new Event('input',{bubbles:true}));
}
async function run() {
  await delay();
  if (!button('Level 2').disabled) throw new Error('Career lock missing');
  button('Test solution').click(); await delay();
  if (!document.querySelector('[role=status]')?.textContent?.includes('Meet both')) throw new Error('Retry feedback missing');
  setRange(0,20); setRange(1,30); await delay(); button('Test solution').click(); await delay();
  if (!document.body.textContent?.includes('1/10 completed')) throw new Error('First workshop not saved');
  if (!button('Level 2').disabled) throw new Error('Career gate bypassed');
  button('Unlock career').click(); await delay();
  button('Continue to next workshop').click(); await delay();
  if (!document.body.textContent?.includes('Choose a drivetrain')) throw new Error('Next workshop did not open');
  setRange(0,25); await delay(); button('Test solution').click(); await delay();
  if (!document.body.textContent?.includes('2/10 completed')) throw new Error('Second workshop not saved');
  button('Open Robot Studio').click();
  if (document.body.dataset.lab !== 'opened') throw new Error('Lab link failed');
  if (JSON.parse(localStorage.getItem('agrifarma_career_workshops_v1') ?? '[]').join(',') !== '1,2') throw new Error('Progress not persisted');
  document.getElementById('result')!.textContent='passed';
}
void run().catch(e=>{ document.getElementById('result')!.textContent='failed: '+String(e); });
