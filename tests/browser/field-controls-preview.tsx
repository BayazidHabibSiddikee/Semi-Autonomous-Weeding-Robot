import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { FieldControlSettings } from '../../src/components/FieldControlSettings';
import { loadFieldInput, saveFieldInput } from '../../src/game/verifiedFieldInput';
function Harness() {
  const [settings,setSettings] = useState(loadFieldInput);
  useEffect(() => { saveFieldInput(settings); }, [settings]);
  return <FieldControlSettings settings={settings} onChange={setSettings} />;
}
flushSync(() => createRoot(document.getElementById('root')!).render(<Harness />));
const delay = () => new Promise(resolve => setTimeout(resolve,30));
async function run() {
  document.querySelector('summary')!.click(); await delay();
  const buttons = Array.from(document.querySelectorAll('button'));
  const forward = buttons.find(b => b.textContent === 'W')!;
  forward.click(); await delay();
  forward.dispatchEvent(new KeyboardEvent('keydown',{key:'s',code:'KeyS',bubbles:true})); await delay();
  if (!document.body.textContent?.includes('unused letter')) throw new Error('Conflict not rejected.');
  forward.dispatchEvent(new KeyboardEvent('keydown',{key:'i',code:'KeyI',bubbles:true})); await delay();
  if (loadFieldInput().keys.forward !== 'KeyI') throw new Error('Binding not persisted.');
  buttons.find(b => b.textContent?.includes('Reset controls'))!.click(); await delay();
  if (loadFieldInput().keys.forward !== 'KeyW') throw new Error('Reset failed.');
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
