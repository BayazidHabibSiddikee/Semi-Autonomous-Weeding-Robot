import React, { useMemo, useState } from 'react';
import { evaluateBotLogicGraph } from '../game/botLogicGraphEngine';
import { MODEL_OBSERVATION_KEY, observationSensorFrame, parseModelObservation } from '../game/modelObservationReplay';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

export function ModelObservationReplay() {
  const [observation,setObservation]=useState(() => {
    try { return parseModelObservation(sessionStorage.getItem(MODEL_OBSERVATION_KEY)); } catch { return null; }
  });
  const [snap,setSnap]=useState(()=>careerEconomyStore.getSnapshot());
  React.useEffect(()=>careerEconomyStore.subscribe(()=>setSnap(careerEconomyStore.getSnapshot())),[]);
  const preview=useMemo(()=>{
    if (!observation || !snap.activeDesign) return null;
    const capabilities=solveSnapGridEngineering(snap.activeDesign.blocks).capabilities;
    return evaluateBotLogicGraph(snap.activeDesign.graph,capabilities,observationSensorFrame(observation));
  },[observation,snap.activeDesign]);
  if (!observation || !preview) return null;
  return <section className="space-y-2 border-b border-sky-200 bg-sky-50 p-4 text-sm text-sky-950" aria-label="Model observation replay">
    <h2 className="font-semibold">Recorded model observation</h2>
    <p>Model {observation.modelId} · target {observation.targetLabel} · {observation.detected ? `confidence ${observation.confidencePct.toFixed(1)}%, horizontal offset ${observation.offsetX.toFixed(2)}` : 'no matching boxed detection'}</p>
    <p>Active design {snap.activeDesign.name} · simulated tool request {preview.fireLaser ? 'on' : 'off'} · drive request {preview.axleThrottle.toFixed(2)} · steering {preview.steerNorm.toFixed(2)}</p>
    {preview.missingHardwareWarnings.length>0 && <p>{preview.missingHardwareWarnings.join(' ')}</p>}
    <p className="text-xs">One recorded image is replayed through the design’s logic. Other sensors use neutral example values. No live model, physical robot or farm rewards are connected.</p>
    <button type="button" className="rounded border border-sky-700 px-3 py-1" onClick={()=>{
      try { sessionStorage.removeItem(MODEL_OBSERVATION_KEY); } catch { /* Clear the visible preview. */ }
      setObservation(null);
    }}>Clear replay</button>
  </section>;
}
