import { createModelObservation, type ModelObservation } from './modelObservationReplay';
import type { ModelVisionConfig } from './modelVisionSession';

export type VisionFrame={file:File;width:number;height:number};
export type VisionDetection={label:string;score:number;box?:{xmin:number;ymin:number;xmax:number;ymax:number}};
export async function runModelVisionSession(options:{
  config:ModelVisionConfig;signal:AbortSignal;maxFrames:number;intervalMs:number;
  capture:()=>Promise<VisionFrame>;predict:(file:File)=>Promise<VisionDetection[]>;
  onObservation:(observation:ModelObservation,index:number)=>void;
  wait:(ms:number,signal:AbortSignal)=>Promise<void>;
}) {
  const {config,signal,maxFrames,intervalMs,capture,predict,onObservation,wait}=options;
  if (!Number.isInteger(maxFrames) || maxFrames<1 || maxFrames>12 || !Number.isFinite(intervalMs) || intervalMs<10000) {
    throw new Error('Invalid camera session limits.');
  }
  const check=()=>{if (signal.aborted) throw new Error('Camera session stopped.');};
  for (let index=1;index<=maxFrames;index++) {
    check();
    const frame=await capture();
    check();
    const predictions=await predict(frame.file);
    check();
    const observation=createModelObservation(config.modelId,config.observedRevision,config.targetLabel,
      predictions,frame.width,frame.height);
    if (!observation) throw new Error('The model observation was invalid.');
    onObservation(observation,index);
    if (index<maxFrames) await wait(intervalMs,signal);
  }
}
