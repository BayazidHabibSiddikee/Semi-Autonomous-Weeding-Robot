import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HardwareTraceLab } from '../../src/components/HardwareTraceLab';
flushSync(() => createRoot(document.getElementById('root')!).render(<HardwareTraceLab />));
const waitFor = async (condition: () => boolean) => {
  for (let i=0; i<100; i++) { if (condition()) return; await new Promise(resolve => setTimeout(resolve,30)); }
  throw new Error('Timed out waiting for trace lab.');
};
const button = (text: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes(text))!;
async function run() {
  button('Load synthetic example').click();
  await waitFor(() => Boolean(document.body.textContent?.includes('Synthetic example loaded')));
  button('Compare trace').click();
  await waitFor(() => Boolean(document.body.textContent?.includes('Comparison results')));
  if (!document.body.textContent?.includes('synthetic') || !document.querySelector('table')) throw new Error('Missing results or provenance.');
  const textarea = document.querySelector('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(textarea,'bad');
  textarea.dispatchEvent(new Event('input',{bubbles:true}));
  await waitFor(() => !document.querySelector('table'));
  button('Compare trace').click();
  await waitFor(() => Boolean(document.body.textContent?.includes('exact CSV header')));
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
