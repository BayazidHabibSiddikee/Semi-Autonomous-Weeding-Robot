import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MODEL_VISION_CONFIG_KEY, MODEL_VISION_DESIGNS_KEY, modelFrameSize, parseModelVisionConfig, parseAttachedVisionModels } from '../game/modelVisionSession';
import { runModelVisionSession, type VisionFrame } from '../game/modelVisionRunner';
import { observationSensorFrame, type ModelObservation } from '../game/modelObservationReplay';
import { evaluateBotLogicGraph } from '../game/botLogicGraphEngine';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { getLiveProvidersForTask, hasKnownProviderTaskMismatch } from '../game/modelProviderCompatibility';
import { careerEconomyStore } from '../services/careerEconomyService';
import type { ModelEvaluationTransport } from './HuggingFaceModelSandbox';

export type ModelBenchServices={
  openCamera:()=>Promise<()=>void>;
  capture:()=>Promise<VisionFrame>;
  transport:ModelEvaluationTransport;
};

function waitForFrame(ms:number,signal:AbortSignal):Promise<void> {
  return new Promise((resolve,reject)=>{
    if (signal.aborted) {reject(new Error('Camera session stopped.'));return;}
    const abort=()=>{clearTimeout(timer);reject(new Error('Camera session stopped.'));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
    signal.addEventListener('abort',abort,{once:true});
  });
}
async function captureVideo(video:HTMLVideoElement):Promise<VisionFrame> {
  const size=modelFrameSize(video.videoWidth,video.videoHeight);
  if (!size) throw new Error('Camera frame is not ready.');
  const canvas=document.createElement('canvas');
  canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('Camera capture is unavailable.');
  ctx.drawImage(video,0,0,size.width,size.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b ? resolve(b) : reject(new Error('Could not encode camera frame.')),'image/jpeg',0.8));
  return {...size,file:new File([blob],'camera-frame.jpg',{type:'image/jpeg'})};
}

export function ModelVisionBench({services}:{services?:ModelBenchServices}={}) {
  const [snapshot,setSnapshot]=useState(()=>careerEconomyStore.getSnapshot());
  const [config,setConfig]=useState(()=>{
    try {
      return parseModelVisionConfig(sessionStorage.getItem(MODEL_VISION_CONFIG_KEY)) ??
        parseAttachedVisionModels(localStorage.getItem(MODEL_VISION_DESIGNS_KEY))[snapshot.activeDesign?.designId ?? ''] ?? null;
    } catch {return null;}
  });
  const [token,setToken]=useState('');
  const [consent,setConsent]=useState(false);
  const [limit,setLimit]=useState(3);
  const [running,setRunning]=useState(false);
  const [message,setMessage]=useState('');
  const [observation,setObservation]=useState<ModelObservation|null>(null);
  const video=useRef<HTMLVideoElement>(null);
  const stream=useRef<MediaStream|null>(null);
  const controller=useRef<AbortController|null>(null);
  const closeTestCamera=useRef<(()=>void)|null>(null);
  const mounted=useRef(true);
  const designId=snapshot.activeDesign?.designId;
  const previousDesign=useRef(designId);
  useEffect(()=>{
    if (previousDesign.current===designId) return;
    previousDesign.current=designId;
    controller.current?.abort();
    releaseCamera();
    setToken('');setConsent(false);
    try {
      setConfig(parseAttachedVisionModels(localStorage.getItem(MODEL_VISION_DESIGNS_KEY))[designId ?? ''] ??
        parseModelVisionConfig(sessionStorage.getItem(MODEL_VISION_CONFIG_KEY)));
    } catch {setConfig(null);}
    setObservation(null);
  },[designId]);
  function releaseCamera() {
    closeTestCamera.current?.();closeTestCamera.current=null;
    stream.current?.getTracks().forEach(track=>track.stop());
    stream.current=null;
    if (video.current) video.current.srcObject=null;
  }
  useEffect(()=>{
    mounted.current=true;
    const unsubscribe=careerEconomyStore.subscribe(()=>setSnapshot(careerEconomyStore.getSnapshot()));
    return ()=>{mounted.current=false;controller.current?.abort();releaseCamera();unsubscribe();};
  },[]);
  const preview=useMemo(()=>{
    if (!observation || !snapshot.activeDesign) return null;
    const design=snapshot.activeDesign;
    return evaluateBotLogicGraph(design.graph,solveSnapGridEngineering(design.blocks).capabilities,observationSensorFrame(observation));
  },[observation,snapshot.activeDesign]);
  function stop() {
    controller.current?.abort();
    releaseCamera();
    setToken('');setConsent(false);
    setMessage('Stopping camera session. An already-sent request may still finish.');
  }
  async function start() {
    if (!config || !token.trim() || !consent || controller.current) return;
    const abort=new AbortController();
    controller.current=abort;
    setRunning(true);setObservation(null);setMessage('Requesting camera permission…');
    const accessToken=token.trim();
    try {
      if (services) {
        const close=await services.openCamera();
        if (abort.signal.aborted || !mounted.current) {close();return;}
        closeTestCamera.current=close;
      } else {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this browser.');
        const camera=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
        if (abort.signal.aborted || !mounted.current) {camera.getTracks().forEach(t=>t.stop());return;}
        stream.current=camera;
        if (!video.current) throw new Error('Camera preview is unavailable.');
        video.current.srcObject=camera;
        await video.current.play();
      }
      if (abort.signal.aborted) return;
      const {hostedTransport,parsePredictions}=await import('./HuggingFaceModelSandbox');
      const transport=services?.transport ?? hostedTransport;
      const metadata=await transport.readMetadata(config.modelId,accessToken);
      if (abort.signal.aborted) return;
      if (config.observedRevision && metadata.sha && config.observedRevision!==metadata.sha) {
        throw new Error('The Hub revision changed. Evaluate the model again before starting.');
      }
      if (hasKnownProviderTaskMismatch(metadata.providerMappingAvailable,getLiveProvidersForTask(metadata.providers,'object-detection'))) {
        throw new Error('No live object-detection provider is available for this model.');
      }
      const predict=transport.createPredictor(accessToken);
      await runModelVisionSession({config,signal:abort.signal,maxFrames:limit,intervalMs:10000,wait:waitForFrame,
        capture:()=>{if (services) return services.capture(); if (!video.current) throw new Error('Camera stopped.');return captureVideo(video.current);},
        predict:async file=>parsePredictions(await predict('object-detection',config.modelId,file)),
        onObservation:(next,index)=>{
          if (!mounted.current || abort.signal.aborted) return;
          setObservation(next);setMessage('Received frame '+index+' of '+limit+'.');
        }});
      if (mounted.current && !abort.signal.aborted) setMessage('Camera session completed.');
    } catch (error) {
      if (mounted.current && !abort.signal.aborted) setMessage(error instanceof Error ? error.message : 'Camera session failed.');
    } finally {
      releaseCamera();
      if (controller.current===abort) controller.current=null;
      if (mounted.current) {setRunning(false);setToken('');setConsent(false);}
    }
  }
  if (!config) return null;
  return <section className="space-y-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950" aria-label="Model camera bench">
    <h2 className="font-semibold">Model camera bench</h2>
    <p>Model {config.modelId} · target {config.targetLabel} · labeled samples {config.evaluated}/{config.total}
      {config.f1!==null ? ' · sample F1 '+(config.f1*100).toFixed(1)+'%' : ''}</p>
    <p>Camera frames are sent to Hugging Face for hosted inference. Requests may incur provider charges. The active design receives the detected label, confidence and horizontal offset for a logic preview only.</p>
    <video ref={video} muted playsInline className={running ? 'max-h-60 w-full rounded bg-slate-900 object-contain' : 'hidden'} />
    {!running && <>
      <label className="block">Hugging Face token
        <input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} className="ml-2 rounded border bg-white px-2 py-1" />
      </label>
      <label className="block">Maximum frames
        <select value={limit} onChange={e=>setLimit(Number(e.target.value))} className="ml-2 rounded border bg-white px-2 py-1">
          {[1,3,6,12].map(n=><option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="flex items-start gap-2"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} />
        I agree to send up to {limit} camera frames to Hugging Face, at least 10 seconds apart.</label>
      <button type="button" disabled={!token.trim() || !consent} onClick={()=>void start()} className="rounded bg-sky-900 px-3 py-2 text-white disabled:opacity-50">Start camera session</button>
    </>}
    {running && <button type="button" onClick={stop} className="rounded border border-sky-800 px-3 py-2">Stop camera session</button>}
    <p role="status">{message}</p>
    {observation && preview && <div className="rounded border border-sky-200 bg-white p-3">
      <p>{observation.detected ? 'Detection '+observation.confidencePct.toFixed(1)+'% · offset '+observation.offsetX.toFixed(2) : 'No matching detection.'}</p>
      <p>Design {snapshot.activeDesign?.name} · tool request {preview.fireLaser ? 'on' : 'off'} · drive {preview.axleThrottle.toFixed(2)} · steering {preview.steerNorm.toFixed(2)}</p>
      {preview.missingHardwareWarnings.map((warning,i)=><p key={i}>{warning}</p>)}
    </div>}
    <p className="text-xs">Other sensor values are neutral examples. No hardware is controlled and no cloud career credit is earned. Hosted inference is not revision-pinned. Tokens and frames are not saved.</p>
    {!running && <button type="button" className="rounded border px-2 py-1" onClick={()=>{
      try {
        sessionStorage.removeItem(MODEL_VISION_CONFIG_KEY);
        if (designId) {
          const saved=parseAttachedVisionModels(localStorage.getItem(MODEL_VISION_DESIGNS_KEY));
          delete saved[designId];localStorage.setItem(MODEL_VISION_DESIGNS_KEY,JSON.stringify(saved));
        }
      } catch {setMessage('Could not clear the saved model selection.');return;}
      setConfig(null);setToken('');setObservation(null);
    }}>Remove model from bench and active design</button>}
    {!running && designId && <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded border px-2 py-1" onClick={()=>{
        try {
          if (!/^[a-zA-Z0-9_-]{1,64}$/.test(designId)) throw new Error('Invalid design ID.');
          const saved=parseAttachedVisionModels(localStorage.getItem(MODEL_VISION_DESIGNS_KEY));
          if (!saved[designId] && Object.keys(saved).length>=30) throw new Error('Remove an old attachment first.');
          saved[designId]=config;
          localStorage.setItem(MODEL_VISION_DESIGNS_KEY,JSON.stringify(saved));
          setMessage('Model configuration attached to this design on this device. No token was saved.');
        } catch (error) {setMessage(error instanceof Error ? error.message : 'Could not save the attachment.');}
      }}>Attach to active design on this device</button>
      <button type="button" className="rounded border px-2 py-1" onClick={()=>{
        try {
          const saved=parseAttachedVisionModels(localStorage.getItem(MODEL_VISION_DESIGNS_KEY));
          delete saved[designId];localStorage.setItem(MODEL_VISION_DESIGNS_KEY,JSON.stringify(saved));
          setMessage('Device attachment removed.');
        } catch {setMessage('Could not remove the attachment.');}
      }}>Remove device attachment</button>
    </div>}
  </section>;
}
