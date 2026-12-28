import type { SensorRuntimeFrame } from './botLogicGraphEngine';

export const MODEL_OBSERVATION_KEY = 'agrifarma_model_observation_v1';
type Detection = { label: string; score: number; box?: { xmin: number; ymin: number; xmax: number; ymax: number } };
export type ModelObservation = {
  schema: 'agrifarma.model-observation.v1'; modelId: string; observedRevision: string | null;
  targetLabel: string; confidencePct: number; offsetX: number; detected: boolean;
};
/** Convert one recorded image detection into a simulated camera observation. */
export function createModelObservation(modelId: string, revision: string | null, targetLabel: string,
  predictions: Detection[], width: number, height: number): ModelObservation | null {
  const label=targetLabel.trim().toLowerCase();
  if (!/^[\w.-]+\/[\w.-]+$/.test(modelId) || !label || label.length>100 ||
      !Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0) return null;
  const matches=predictions.filter(p => {
    const b=p.box;
    return p.label.trim().toLowerCase()===label && Number.isFinite(p.score) && p.score>=0 && p.score<=1 &&
      b && [b.xmin,b.ymin,b.xmax,b.ymax].every(Number.isFinite) &&
      b.xmin>=0 && b.ymin>=0 && b.xmax<=width && b.ymax<=height && b.xmax>b.xmin && b.ymax>b.ymin;
  }).sort((a,b)=>b.score-a.score);
  const best=matches[0];
  return { schema:'agrifarma.model-observation.v1',modelId,observedRevision:revision?.slice(0,100) ?? null,
    targetLabel:label,detected:Boolean(best),confidencePct:best ? best.score*100 : 0,
    offsetX:best?.box ? Math.max(-1,Math.min(1,(best.box.xmin+best.box.xmax)/width-1)) : 0 };
}
export function parseModelObservation(raw: string | null): ModelObservation | null {
  try {
    const o=JSON.parse(raw ?? 'null') as ModelObservation | null;
    if (!o || o.schema!=='agrifarma.model-observation.v1' || typeof o.modelId!=='string' ||
      !/^[\w.-]+\/[\w.-]+$/.test(o.modelId) || o.modelId.length>200 ||
      typeof o.targetLabel!=='string' || !o.targetLabel.length || o.targetLabel.length>100 ||
      !(o.observedRevision===null || typeof o.observedRevision==='string' && o.observedRevision.length<=100) ||
      typeof o.detected!=='boolean' || !Number.isFinite(o.confidencePct) || o.confidencePct<0 || o.confidencePct>100 ||
      !Number.isFinite(o.offsetX) || Math.abs(o.offsetX)>1) return null;
    return o;
  } catch { return null; }
}
/** Other sensors are explicitly neutral placeholders for this isolated graph preview. */
export function observationSensorFrame(o: ModelObservation): SensorRuntimeFrame {
  return { timeSec:0,batteryPct:100,speedMps:0,weedDetected:o.detected,weedConfidencePct:o.confidencePct,
    weedOffsetX:o.offsetX,frontObstacleDistM:10,clearSteer:0,intruderAlert:false,intruderBearing:0,
    soilMoisturePct:50,cropReady:false };
}
