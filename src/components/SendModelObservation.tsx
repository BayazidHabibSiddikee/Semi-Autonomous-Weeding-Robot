import React, { useState } from 'react';
import { createModelObservation, MODEL_OBSERVATION_KEY } from '../game/modelObservationReplay';
import { MODEL_VISION_CONFIG_KEY, parseModelVisionConfig } from '../game/modelVisionSession';

type SampleResult = { id: string; width?: number; height?: number; predictions: Array<{
  label: string; score: number; box?: { xmin: number; ymin: number; xmax: number; ymax: number };
}> };
export function SendModelObservation({ modelId, revision, samples, onOpenStudio, evaluation }: {
  modelId: string; revision: string | null; samples: SampleResult[]; onOpenStudio?: () => void;
  evaluation:{evaluated:number;total:number;score:number|null};
}) {
  const [selected,setSelected]=useState('');
  const [target,setTarget]=useState('weed');
  const [message,setMessage]=useState('');
  const sample=samples.find(s=>s.id===selected) ?? samples[0];
  const observation=sample ? createModelObservation(modelId,revision,target,sample.predictions,sample.width ?? 0,sample.height ?? 0) : null;
  return <section className="space-y-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950" aria-label="Send observation to Robot Studio">
    <h4 className="font-semibold">Replay a detection in Robot Studio</h4>
    <p>Choose a tested image and the label that represents a weed. Studio will replay the highest-scoring matching box through the active design’s logic.</p>
    <label className="block">Tested image
      <select className="ml-2 rounded border bg-white p-2" value={sample?.id ?? ''} onChange={e=>{setSelected(e.target.value);setMessage('');}}>
        {samples.map((s,i)=><option key={s.id} value={s.id}>Image {i+1}</option>)}
      </select>
    </label>
    <label className="block">Target label
      <input className="ml-2 rounded border bg-white p-2" maxLength={100} value={target} onChange={e=>{setTarget(e.target.value);setMessage('');}} />
    </label>
    {observation && <p>{observation.detected ? `Matching detection: ${observation.confidencePct.toFixed(1)}%, offset ${observation.offsetX.toFixed(2)}` : 'No matching valid box. The replay will report no detection.'}</p>}
    <button type="button" disabled={!observation} className="rounded bg-[#174D36] px-3 py-2 font-semibold text-white disabled:opacity-50" onClick={()=>{
      if (!observation) return;
      try {
        sessionStorage.setItem(MODEL_OBSERVATION_KEY,JSON.stringify(observation));
        setMessage('Observation saved for this browser tab.');
        onOpenStudio?.();
      } catch { setMessage('Browser session storage is unavailable.'); }
    }}>{onOpenStudio ? 'Open replay in Robot Studio' : 'Save observation for Robot Studio'}</button>
    <button type="button" disabled={!observation?.detected} className="rounded border border-sky-800 px-3 py-2 font-semibold disabled:opacity-50" onClick={()=>{
      const config=parseModelVisionConfig(JSON.stringify({schema:'agrifarma.model-vision.v1',modelId,targetLabel:target.trim(),
        observedRevision:revision,evaluated:evaluation.evaluated,total:evaluation.total,f1:evaluation.score}));
      if (!config) {setMessage('The evaluated model configuration is invalid.');return;}
      try {
        sessionStorage.setItem(MODEL_VISION_CONFIG_KEY,JSON.stringify(config));
        setMessage('Tested model selected for this tab.');
        onOpenStudio?.();
      } catch {setMessage('Browser session storage is unavailable.');}
    }}>Use tested model in Studio</button>
    <p className="text-xs">Select a label with a matching detection to enable the camera session in Studio. The evaluation score is informational.</p>
    <p role="status">{message}</p>
    <p className="text-xs">Only the derived observation and model metadata are stored in this tab. Images and tokens are excluded. Hosted inference is not revision-pinned.</p>
  </section>;
}
