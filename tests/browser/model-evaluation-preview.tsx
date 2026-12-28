import React from 'react';
import { ModelObservationReplay } from '../../src/components/ModelObservationReplay';
import { ModelVisionBench } from '../../src/components/ModelVisionBench';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HuggingFaceModelSandbox, type ModelEvaluationTransport } from '../../src/components/HuggingFaceModelSandbox';

const transport: ModelEvaluationTransport = {
  async readMetadata() { return { sha:'test-revision', license:'test', pipelineTag:'object-detection',
    providerMappingAvailable:true, providers:[{provider:'test',task:'object-detection',status:'live'}] }; },
  createPredictor: () => async () => [{label:'weed',score:0.9,box:{xmin:0,ymin:0,xmax:1,ymax:1}}],
};
flushSync(() => createRoot(document.getElementById('root')!).render(<HuggingFaceModelSandbox transport={transport} />));
const waitFor = async (fn: () => boolean) => {
  for (let i=0;i<100;i++) { if (fn()) return; await new Promise(resolve => setTimeout(resolve,30)); }
  throw new Error('Timed out waiting for model evaluation.');
};
function setText(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto,'value')!.set!.call(element,value);
  element.dispatchEvent(new Event('input',{bubbles:true}));
}
function button(text: string) { return Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes(text))!; }
async function run() {
  const task = document.querySelector('select')!;
  task.value = 'object-detection'; task.dispatchEvent(new Event('change',{bubbles:true}));
  await waitFor(() => Boolean(document.querySelector('input[type=password]')));
  setText(document.querySelector('input[type=password]')!, 'test-token');
  const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVqkAAAAASUVORK5CYII='), c => c.charCodeAt(0));
  const transfer = new DataTransfer(); transfer.items.add(new File([bytes], 'sample.png', {type:'image/png'}));
  const file = document.querySelector<HTMLInputElement>('input[type=file]')!;
  file.files = transfer.files; file.dispatchEvent(new Event('change',{bubbles:true}));
  await waitFor(() => Boolean(document.querySelector('textarea')) && Boolean(document.querySelector('img')?.naturalWidth));
  setText(document.querySelector('textarea')!, '[{"label":"weed","xmin":0,"ymin":0,"xmax":1,"ymax":1}]');
  await waitFor(() => !button('Run labeled evaluation').disabled);
  button('Run labeled evaluation').click();
  await waitFor(() => Boolean(button('Pin this run')));
  if (!document.body.textContent?.includes('F1 100.0%')) throw new Error('Detection score missing.');
  button('Save observation for Robot Studio').click();
  const observation=JSON.parse(sessionStorage.getItem('agrifarma_model_observation_v1') ?? 'null');
  if (!observation?.detected || observation.targetLabel !== 'weed') throw new Error('Replay observation not saved.');
  button('Use tested model in Studio').click();
  const selected=JSON.parse(sessionStorage.getItem('agrifarma_model_vision_config_v1') ?? 'null');
  if (selected?.modelId!=='facebook/detr-resnet-50' || selected.evaluated!==1) throw new Error('Tested model not selected.');
  let closed=0,captured=0,predicted=0;
  const benchRoot=document.createElement('div');document.body.append(benchRoot);
  flushSync(()=>createRoot(benchRoot).render(<ModelVisionBench services={{
    openCamera:async()=>()=>{closed++;},
    capture:async()=>{captured++;return {file:new File(['x'],'frame.jpg',{type:'image/jpeg'}),width:1,height:1};},
    transport:{...transport,createPredictor:()=>async()=>{predicted++;return [{label:'weed',score:0.9,box:{xmin:0,ymin:0,xmax:1,ymax:1}}];}}
  }} />));
  const benchButton=(text:string)=>Array.from(benchRoot.querySelectorAll('button')).find(b=>b.textContent?.includes(text))!;
  setText(benchRoot.querySelector('input[type=password]')!,'test-token');
  benchRoot.querySelector('select')!.value='1';
  benchRoot.querySelector('select')!.dispatchEvent(new Event('change',{bubbles:true}));
  benchRoot.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
  await waitFor(()=>!benchButton('Start camera session').disabled);
  benchButton('Start camera session').click();
  await waitFor(()=>Boolean(benchRoot.textContent?.includes('Camera session completed.')));
  if (closed!==1 || captured!==1 || predicted!==1 || !benchRoot.textContent?.includes('Detection 90.0%')) throw new Error('Camera bench did not process and close.');
  benchButton('Attach to active design').click();
  if (!localStorage.getItem('agrifarma_model_vision_designs_v1')) throw new Error('Design attachment missing.');
  button('Pin this run').click();
  const model = Array.from(document.querySelectorAll('input')).find(i => i.placeholder === 'organization/model-name')!;
  setText(model,'example/second-model');
  await waitFor(() => !document.querySelector('table'));
  button('Run labeled evaluation').click();
  await waitFor(() => Boolean(document.body.textContent?.includes('Download comparison')));
  if (!document.body.textContent?.includes('example/second-model') || !document.body.textContent?.includes('facebook/detr-resnet-50'))
    throw new Error('Comparable models missing.');
  const replayRoot=document.createElement('div'); document.body.append(replayRoot);
  flushSync(()=>createRoot(replayRoot).render(<ModelObservationReplay />));
  await waitFor(()=>Boolean(replayRoot.textContent?.includes('Recorded model observation')));
  if (!replayRoot.textContent?.includes('facebook/detr-resnet-50')) throw new Error('Studio replay model missing.');
  button('Clear replay').click();
  await waitFor(()=>!replayRoot.textContent?.includes('Recorded model observation'));
  if (sessionStorage.getItem('agrifarma_model_observation_v1')) throw new Error('Replay was not cleared.');
  document.getElementById('result')!.textContent = 'passed';
}
void run().catch(error => { document.getElementById('result')!.textContent = 'failed: '+String(error); });
