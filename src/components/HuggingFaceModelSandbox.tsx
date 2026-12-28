import { SendModelObservation } from './SendModelObservation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { InferenceClient } from '@huggingface/inference';
import { ArrowUpRight, Download, Image as ImageIcon, LoaderCircle, ShieldAlert, Trash2 } from 'lucide-react';
import { detectionRates, normalizePixelDetection, parseDetectionAnnotations, scoreDetections,
  type DetectionCounts } from '../game/detectionEvaluation';
import { getLiveProvidersForTask, hasKnownProviderTaskMismatch } from '../game/modelProviderCompatibility';

export type Task = 'image-classification' | 'object-detection';
type Box = { xmin: number; ymin: number; xmax: number; ymax: number };
type Prediction = { label: string; score: number; box?: Box };
type Sample = { id: string; image: File; previewUrl: string; expectedLabel: string; annotation: string; width?: number; height?: number };
type EvaluationResult = { sampleId: string; predictions: Prediction[]; elapsedMs: number; matches: boolean | null; error?: string };
type Metric = { label: string; support: number; precision: number; recall: number };
type PinnedRun = { modelId: string; task: Task; datasetKey: string; score: number | null; scoreName: string;
  evaluated: number; total: number; meanLatencyMs: number; observedRevision: string | null };
type ProviderMapping = { provider: string; task: string | null; status: string | null };
export type ModelMetadata = { sha: string | null; license: string | null; pipelineTag: string | null; providerMappingAvailable: boolean; providers: ProviderMapping[] | null };

export interface ModelEvaluationTransport {
  readMetadata: (modelId: string, token: string) => Promise<ModelMetadata>;
  createPredictor: (token: string) => (task: Task, modelId: string, image: File) =>
    Promise<Array<{ label: string; score: number; box?: unknown }>>;
}

const MODEL_SUGGESTIONS: Record<Task, string[]> = {
  'image-classification': ['google/vit-base-patch16-224', 'microsoft/resnet-50'],
  'object-detection': ['facebook/detr-resnet-50'],
};
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_IMAGES = 10;
const MAX_BATCH_BYTES = 20 * 1024 * 1024;
const normalizeLabel = (label: string) => label.trim().toLocaleLowerCase().replace(/\s+/g, ' ');

export function parsePredictions(raw: Array<{ label: string; score: number; box?: unknown }>): Prediction[] {
  if (!Array.isArray(raw) || raw.some(item => !item || typeof item.label !== 'string' ||
      !item.label.trim() || !Number.isFinite(item.score) || item.score < 0 || item.score > 1)) {
    throw new Error('Invalid model predictions.');
  }
  return [...raw].sort((a,b) => b.score-a.score).slice(0,20).map((item) => {
    const box = item.box;
    const validBox = box && typeof box === 'object' && 'xmin' in box && 'ymin' in box && 'xmax' in box && 'ymax' in box
      && [box.xmin, box.ymin, box.xmax, box.ymax].every(value => typeof value === 'number' && Number.isFinite(value))
      ? { xmin:box.xmin as number, ymin:box.ymin as number, xmax:box.xmax as number, ymax:box.ymax as number } : undefined;
    return { label:item.label, score:item.score, ...(validBox ? { box:validBox } : {}) };
  });
}

async function readModelMetadata(modelId: string, token: string): Promise<ModelMetadata> {
  const response = await fetch(`https://huggingface.co/api/models/${modelId.split('/').map(encodeURIComponent).join('/')}?expand[]=inferenceProviderMapping`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Hub metadata request failed (${response.status}).`);
  const data = await response.json() as {
    sha?: unknown;
    pipeline_tag?: unknown;
    cardData?: { license?: unknown };
    inferenceProviderMapping?: Record<string, { task?: unknown; status?: unknown }>;
  };
  const providerMapping = data.inferenceProviderMapping;
  return {
    sha: typeof data.sha === 'string' ? data.sha : null,
    license: typeof data.cardData?.license === 'string' ? data.cardData.license : null,
    pipelineTag: typeof data.pipeline_tag === 'string' ? data.pipeline_tag : null,
    providerMappingAvailable: Boolean(providerMapping && typeof providerMapping === 'object'),
    providers: providerMapping && typeof providerMapping === 'object'
      ? Object.entries(providerMapping).map(([provider, mapping]) => ({
          provider,
          task: typeof mapping?.task === 'string' ? mapping.task : null,
          status: typeof mapping?.status === 'string' ? mapping.status : null,
        }))
      : null,
  };
}

export const hostedTransport: ModelEvaluationTransport = {
  readMetadata:readModelMetadata,
  createPredictor:token => {
    const client = new InferenceClient(token);
    return (task, model, data) => task === 'image-classification'
      ? client.imageClassification({ data, model }) : client.objectDetection({ data, model });
  },
};

export const HuggingFaceModelSandbox: React.FC<{ transport?: ModelEvaluationTransport; onOpenStudio?: () => void }> = ({ transport = hostedTransport, onOpenStudio }) => {
  const [task, setTask] = useState<Task>('image-classification');
  const [modelId, setModelId] = useState(MODEL_SUGGESTIONS['image-classification'][0]);
  const [token, setToken] = useState('');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [pinnedRuns, setPinnedRuns] = useState<PinnedRun[]>([]);
  const [modelMetadata, setModelMetadata] = useState<{ before: ModelMetadata | null; after: ModelMetadata | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const previewUrls = useRef(new Set<string>());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => previewUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const modelValid = /^[\w.-]+\/[\w.-]+$/.test(modelId.trim());
  const compatibleProviders = getLiveProvidersForTask(modelMetadata?.before?.providers ?? null, task);
  const taskMismatch = hasKnownProviderTaskMismatch(Boolean(modelMetadata?.before?.providerMappingAvailable), compatibleProviders);
  const modelCardUrl = `https://huggingface.co/${encodeURIComponent(modelId.trim()).replace('%2F', '/')}`;
  const sampleBytes = samples.reduce((sum, sample) => sum + sample.image.size, 0);
  const resultBySample = useMemo(() => new Map(results.map((result) => [result.sampleId, result])), [results]);
  const scoredSamples = samples.flatMap((sample) => {
    const result = resultBySample.get(sample.id);
    return result && result.matches !== null && result.predictions[0]
      ? [{ expected: normalizeLabel(sample.expectedLabel), predicted: normalizeLabel(result.predictions[0].label) }]
      : [];
  });
  const accuracy = scoredSamples.length ? scoredSamples.filter((sample) => sample.expected === sample.predicted).length / scoredSamples.length : null;
  const classMetrics: Metric[] = task === 'image-classification'
    ? [...new Set(scoredSamples.flatMap((sample) => [sample.expected, sample.predicted]))].sort().map((label) => {
        const tp = scoredSamples.filter((sample) => sample.expected === label && sample.predicted === label).length;
        const fp = scoredSamples.filter((sample) => sample.expected !== label && sample.predicted === label).length;
        const fn = scoredSamples.filter((sample) => sample.expected === label && sample.predicted !== label).length;
        return { label, support: tp + fn, precision: tp + fp ? tp / (tp + fp) : 0, recall: tp + fn ? tp / (tp + fn) : 0 };
      })
    : [];

  const detectionSummary = useMemo(() => {
    const counts: DetectionCounts = { truePositives:0, falsePositives:0, falseNegatives:0 };
    let evaluatedCount = 0;
    if (task !== 'object-detection') return null;
    for (const sample of samples) {
      const result = resultBySample.get(sample.id);
      if (!sample.annotation.trim() || !sample.width || !sample.height || !result || result.error) continue;
      try {
        const truth = parseDetectionAnnotations(sample.annotation);
        const predictions = result.predictions.map(p => {
          if (!p.box) throw new Error('Missing box.');
          return { ...normalizePixelDetection(p.box, sample.width!, sample.height!), label:p.label, score:p.score };
        });
        const scored = scoreDetections(predictions, truth);
        counts.truePositives += scored.truePositives;
        counts.falsePositives += scored.falsePositives;
        counts.falseNegatives += scored.falseNegatives;
        evaluatedCount++;
      } catch { /* Invalid annotations or boxes are excluded from the scored coverage. */ }
    }
    return evaluatedCount ? { evaluatedCount, totalSamples:samples.length, iouThreshold:0.5, counts, ...detectionRates(counts) } : null;
  }, [task, samples, resultBySample]);

  // IDs identify the exact selected files for this browser session. Labels and boxes
  // are included so results cannot be compared after the ground truth changes.
  const datasetKey = JSON.stringify(samples.map(s => [s.id, s.expectedLabel, s.annotation]));
  const comparablePins = pinnedRuns.filter(run => run.task === task && run.datasetKey === datasetKey);
  const currentRun: PinnedRun | null = !busy && samples.length > 0 && results.length === samples.length &&
    results.every(result => !result.error) &&
    !(modelMetadata?.before?.sha && modelMetadata.after?.sha && modelMetadata.before.sha!==modelMetadata.after.sha) &&
    (task === 'image-classification' ? accuracy !== null : detectionSummary !== null)
    ? { modelId:modelId.trim(), task, datasetKey,
        score:task === 'image-classification' ? accuracy : detectionSummary!.f1,
        scoreName:task === 'image-classification' ? 'Top-1 accuracy' : 'F1 at IoU 0.5',
        evaluated:task === 'image-classification' ? scoredSamples.length : detectionSummary!.evaluatedCount,
        total:samples.length, meanLatencyMs:results.reduce((sum,r) => sum + r.elapsedMs,0) / results.length,
        observedRevision:modelMetadata?.before?.sha ?? null }
    : null;
  const pinCurrentRun = () => {
    if (!currentRun) return;
    setPinnedRuns(previous => [...previous.filter(run => !(run.task === task && run.datasetKey === datasetKey &&
      run.modelId === currentRun.modelId)), currentRun].slice(-5));
  };

  const downloadComparison = () => {
    if (!currentRun) return;
    const runs = [...comparablePins.filter(run => run.modelId !== currentRun.modelId), currentRun]
      .map(({ datasetKey: _unused, ...run }) => run);
    const blob = new Blob([JSON.stringify({ format:'agrifarma-model-comparison', formatVersion:1,
      createdAt:new Date().toISOString(), scope:'Same selected samples and labels in this browser session. Hosted revisions are not pinned.', runs }, null, 2)],
      { type:'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'agrifarma-model-comparison.json'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportEvaluation = () => {
    const report = {
      format: 'agrifarma-model-evaluation',
      formatVersion: 1,
      createdAt: new Date().toISOString(),
      task,
      provider: 'Hugging Face Inference API',
      model: {
        id: modelId.trim(),
        observedBefore: modelMetadata?.before ?? null,
        observedAfter: modelMetadata?.after ?? null,
        selectedTask: task,
        compatibleLiveProvidersBeforeInference: compatibleProviders.map(({ provider, task: providerTask }) => ({ provider, task: providerTask })),
        providerCompatibilityVerified: Boolean(modelMetadata?.before?.providerMappingAvailable),
        revisionPinnedForInference: false,
        revisionNote: 'Hub metadata snapshots are recorded before and after inference. The hosted inference request accepts a model ID, so the serving revision is not guaranteed to match either snapshot.',
      },
      scope: 'Descriptive results for the supplied samples; not a representative field benchmark or deployment approval.',
      metrics: task === 'image-classification' ? { evaluatedCount: scoredSamples.length, top1ExactLabelAccuracy: accuracy, classes: classMetrics } : { successfulInferenceCount: results.filter((result) => !result.error).length,
        labeledDetection: detectionSummary, note: 'Label-matched greedy IoU at 0.5, using up to 20 returned predictions per image. Unannotated or invalid samples are excluded.' },
      samples: samples.map((sample, index) => {
        const result = resultBySample.get(sample.id);
        return {
          sample: index + 1,
          expectedLabel: sample.expectedLabel || null,
          annotations: task === 'object-detection' && sample.annotation.trim() ? (() => {
            try { return parseDetectionAnnotations(sample.annotation); } catch { return null; }
          })() : null,
          imageDimensions: sample.width && sample.height ? { width:sample.width, height:sample.height } : null,
          status: result ? result.error ? 'error' : 'complete' : 'not-run',
          elapsedMs: result?.elapsedMs ?? null,
          predictions: result?.predictions ?? [],
          error: result?.error ?? null,
        };
      }),
      privacy: 'Access token and uploaded image bytes are excluded from this report.',
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `agrifarma-model-evaluation-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setResults([]);
    const candidates = Array.from(files);
    const accepted: Sample[] = [];
    let bytes = sampleBytes;
    for (const image of candidates) {
      if (samples.length + accepted.length >= MAX_BATCH_IMAGES) { setError(`A batch can contain up to ${MAX_BATCH_IMAGES} images.`); break; }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) { setError(`${image.name}: choose a JPEG, PNG, or WebP image.`); continue; }
      if (image.size > MAX_IMAGE_BYTES) { setError(`${image.name}: each image must be 10 MB or smaller.`); continue; }
      if (bytes + image.size > MAX_BATCH_BYTES) { setError('The total batch size limit is 20 MB. Remove an image or choose smaller files.'); break; }
      const previewUrl = URL.createObjectURL(image);
      previewUrls.current.add(previewUrl);
      accepted.push({ id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, image, previewUrl, expectedLabel: '', annotation:'' });
      bytes += image.size;
    }
    if (accepted.length) setSamples((previous) => [...previous, ...accepted]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeSample = (id: string) => {
    setSamples((previous) => {
      const removed = previous.find((sample) => sample.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        previewUrls.current.delete(removed.previewUrl);
      }
      return previous.filter((sample) => sample.id !== id);
    });
    setResults((previous) => previous.filter((result) => result.sampleId !== id));
    setError(null);
  };

  const runEvaluation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!samples.length || !token.trim() || !modelValid || busy) return;
    if (task === 'image-classification' && samples.some((sample) => !sample.expectedLabel.trim())) {
      setError('Add the known label for every image before evaluating a classifier.');
      return;
    }
    if (task === 'object-detection') {
      try {
        for (const sample of samples) {
          if (sample.annotation.trim()) parseDetectionAnnotations(sample.annotation);
          if (!sample.width || !sample.height) throw new Error('Wait for each image preview to load.');
        }
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Invalid detection annotations.');
        return;
      }
    }
    setBusy(true);
    setProgress(0);
    setError(null);
    setResults([]);
    setModelMetadata(null);
    let predict: ReturnType<ModelEvaluationTransport['createPredictor']>;
    try {
      predict = transport.createPredictor(token.trim());
    } catch {
      setError('Could not initialize the inference client. Check the token and try again.');
      setBusy(false);
      return;
    }
    let metadataBefore: ModelMetadata | null = null;
    try {
      metadataBefore = await transport.readMetadata(modelId.trim(), token.trim());
      setModelMetadata({ before: metadataBefore, after: null });
    } catch (metadataError) {
      setError(`${metadataError instanceof Error ? metadataError.message : 'Model metadata unavailable'} Inference will continue, but this report will not contain a verified Hub revision or license.`);
    }
    const compatible = getLiveProvidersForTask(metadataBefore?.providers ?? null, task);
    if (hasKnownProviderTaskMismatch(Boolean(metadataBefore?.providerMappingAvailable), compatible)) {
      const declaredTasks = [...new Set((metadataBefore?.providers ?? []).map((provider) => provider.task).filter((value): value is string => Boolean(value)))];
      setError(`This model has no live Hugging Face Inference Provider mapping for ${task}${declaredTasks.length ? ` (listed tasks: ${declaredTasks.join(', ')})` : ''}. Choose a model with a live mapping for the selected task.`);
      setBusy(false);
      return;
    }
    for (let index = 0; index < samples.length; index += 1) {
      const sample = samples[index];
      setProgress(index + 1);
      const started = performance.now();
      try {
        const raw = await predict(task, modelId.trim(), sample.image);
        const predictions = parsePredictions(raw);
        if (task === 'object-detection') {
          for (const prediction of predictions) {
            if (!prediction.box) throw new Error('Missing detection box.');
            normalizePixelDetection(prediction.box, sample.width!, sample.height!);
          }
        }
        const matches = task === 'image-classification' && predictions[0]
          ? normalizeLabel(predictions[0].label) === normalizeLabel(sample.expectedLabel)
          : null;
        setResults((previous) => [...previous, { sampleId: sample.id, predictions, elapsedMs: Math.round(performance.now() - started), matches }]);
      } catch {
        setResults((previous) => [...previous, { sampleId: sample.id, predictions: [], elapsedMs: Math.round(performance.now() - started), matches: null, error: 'Inference failed' }]);
        setError(`Evaluation stopped at image ${index + 1}. Check the model task, provider availability, token permission, and connection. Results already received remain visible.`);
        break;
      }
    }
    try {
      const metadataAfter = await transport.readMetadata(modelId.trim(), token.trim());
      setModelMetadata({ before: metadataBefore, after: metadataAfter });
      if (metadataBefore?.sha && metadataAfter.sha && metadataBefore.sha !== metadataAfter.sha) {
        setError('The Hub model commit changed during this run. The report records both observed revisions; inference was not pinned to either one.');
      }
    } catch {
      setModelMetadata({ before: metadataBefore, after: null });
      if (!metadataBefore) setError((previous) => previous ?? 'Hub metadata could not be read; model revision and license are unknown.');
    }
    setBusy(false);
  };

  return (
    <section className="rounded-xl border border-[#174D36]/15 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="hf-sandbox-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="hf-sandbox-title" className="text-base font-semibold text-[#17211D]">Evaluate a Hugging Face vision model</h3>
          <p className="mt-1 text-xs leading-5 text-[#526457]">Test up to {MAX_BATCH_IMAGES} labeled images sequentially. Compare top predictions with your known labels and review sample latency.</p>
        </div>
        <a href={modelCardUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D36] underline underline-offset-2">Model card <ArrowUpRight className="h-3.5 w-3.5" /></a>
      </div>

      <form onSubmit={(event) => void runEvaluation(event)} className="mt-4 space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Task</span><select disabled={busy} value={task} onChange={(event) => { const next = event.target.value as Task; setTask(next); setModelId(MODEL_SUGGESTIONS[next][0]); setResults([]); setModelMetadata(null); }} className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"><option value="image-classification">Image classification</option><option value="object-detection">Object detection</option></select></label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Hugging Face model ID</span><input disabled={busy} value={modelId} onChange={(event) => { setModelId(event.target.value); setResults([]); setModelMetadata(null); }} placeholder="organization/model-name" autoComplete="off" spellCheck={false} className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm font-mono" /><span className="block text-[11px] text-slate-500">Suggestions: {MODEL_SUGGESTIONS[task].join(' · ')}</span></label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Hugging Face access token</span><input disabled={busy} type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm" placeholder="hf_…" /></label>
          <div className="flex items-end"><label className="block w-full space-y-1"><span className="text-xs font-semibold text-slate-700">Labeled sample images</span><input ref={fileInputRef} disabled={busy || samples.length >= MAX_BATCH_IMAGES} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => addFiles(event.target.files)} className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-[#E8F0E4] file:px-3 file:py-2 file:font-semibold file:text-[#174D36]" /><span className="block text-[11px] text-slate-500">JPEG, PNG, WebP · up to 10 MB each · {samples.length}/{MAX_BATCH_IMAGES} selected · {(sampleBytes / (1024 * 1024)).toFixed(1)}/20 MB</span></label></div>
        </div>

        {modelMetadata && <div className={`rounded-md border px-3 py-2 text-[11px] ${taskMismatch ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}><span className="font-semibold">Hub preflight:</span> task <code>{modelMetadata.before?.pipelineTag ?? 'not declared or unavailable'}</code> · selected <code>{task}</code> · live providers {modelMetadata.before?.providers ? (compatibleProviders.length ? compatibleProviders.map((provider) => provider.provider).join(', ') : 'none for this task') : 'not verified'} · license <span className="font-medium">{modelMetadata.before?.license ?? 'not declared or unavailable'}</span>{taskMismatch && <p className="mt-1 font-semibold">Inference was stopped because the Hub reports no live provider for this task.</p>}<p className="mt-1 text-slate-500">Provider mapping and task are checked before sending images. Repository snapshots do not pin the revision served by hosted inference.</p>{modelMetadata.before?.sha && <p className="mt-1 text-slate-500">Observed revisions: before <code>{modelMetadata.before.sha}</code> · after <code>{modelMetadata.after?.sha ?? 'not read'}</code>.</p>}</div>}

        {samples.length > 0 && <div className="space-y-2" aria-label="Selected labeled images">{samples.map((sample, index) => {
          const result = resultBySample.get(sample.id);
          return <article key={sample.id} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[72px_minmax(0,1fr)_minmax(170px,0.8fr)_auto] sm:items-center">
            <img src={sample.previewUrl} alt={`Evaluation sample ${index + 1}`} onLoad={event => {
              const { naturalWidth:width, naturalHeight:height } = event.currentTarget;
              setSamples(previous => previous.map(item => item.id === sample.id && (item.width !== width || item.height !== height) ? { ...item,width,height } : item));
            }} className="h-16 w-[72px] rounded object-cover" />
            <div className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{sample.image.name}</span><span className="text-[10px] text-slate-500">{(sample.image.size / 1024).toFixed(0)} KB · Sample {index + 1}</span></div>
            {task === 'image-classification' ? <label className="space-y-1"><span className="block text-[10px] font-semibold text-slate-600">Known label</span><input disabled={busy} value={sample.expectedLabel} onChange={(event) => { const value = event.target.value; setSamples((previous) => previous.map((item) => item.id === sample.id ? { ...item, expectedLabel: value } : item)); setResults([]); }} placeholder="e.g. tomato plant" className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs" /></label> : <label className="space-y-1"><span className="block text-[10px] font-semibold">Ground-truth boxes (optional JSON)</span>
              <textarea disabled={busy} value={sample.annotation} rows={3} placeholder='[{"label":"weed","xmin":0.1,"ymin":0.2,"xmax":0.5,"ymax":0.7}]'
                onChange={event => { const annotation = event.target.value; setSamples(previous => previous.map(item => item.id === sample.id ? { ...item,annotation } : item)); setError(null); }}
                className="w-full rounded border border-slate-300 bg-white p-2 font-mono text-[10px]" />
            </label>}
            <div className="flex items-center justify-between gap-3 sm:justify-end">{result ? result.error ? <span role="alert" className="text-[10px] text-rose-700">Failed</span> : <span className={`text-[10px] font-semibold ${result.matches === null ? 'text-slate-600' : result.matches ? 'text-emerald-700' : 'text-rose-700'}`}>{result.matches === null ? 'Detected' : result.matches ? 'Match' : 'Mismatch'} · {result.elapsedMs} ms</span> : <span className="text-[10px] text-slate-400">Not tested</span>}<button type="button" disabled={busy} onClick={() => removeSample(sample.id)} aria-label={`Remove ${sample.image.name}`} className="rounded p-2 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button></div>
            {result && !result.error && <div className="sm:col-start-2 sm:col-span-3"><p className="text-[10px] text-slate-600">{result.predictions.length ? result.predictions.slice(0, 5).map((prediction) => `${prediction.label} ${(prediction.score * 100).toFixed(1)}%${prediction.box ? ` · box ${prediction.box.xmin.toFixed(0)},${prediction.box.ymin.toFixed(0)}–${prediction.box.xmax.toFixed(0)},${prediction.box.ymax.toFixed(0)}` : ''}`).join(' · ') : 'No predictions returned.'}</p></div>}
          </article>;
        })}</div>}

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-950"><div className="flex items-center gap-1.5 font-semibold"><ShieldAlert className="h-3.5 w-3.5" />Privacy and result limits</div>The selected images and token are sent from this browser to Hugging Face for inference and are not saved by this app. Use a limited-scope token and images you are allowed to share. Classification compares exact normalized top labels. For detection, enter a JSON array of labeled boxes with coordinates from 0 to 1, or [] for a negative image. Scoring matches labels at IoU ≥ 0.5 using up to 20 returned boxes. Unannotated images are excluded. Small samples cannot establish field performance.</div>

        <button type="submit" disabled={busy || !samples.length || !token.trim() || !modelValid} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#174D36] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#216343] disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}{busy ? `Testing image ${progress} of ${samples.length}…` : 'Run labeled evaluation'}</button>
        {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}

        {currentRun && <section className="space-y-2 rounded-lg border border-[#174D36]/20 p-3 text-xs">
          <h4 className="font-semibold">Compare models on these samples</h4>
          <p>Pin a completed run, change the model ID, then evaluate again. Only runs with the same files and labels appear here.</p>
          <button type="button" onClick={pinCurrentRun} className="rounded border border-[#174D36] px-3 py-2 font-semibold">Pin this run</button>
          <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Model</th><th>{currentRun.scoreName}</th><th>Scored</th><th>Mean latency</th><th>Observed revision</th></tr></thead>
            <tbody>{[...comparablePins.filter(run => run.modelId !== currentRun.modelId), currentRun].map(run =>
              <tr key={run.modelId} className="border-t"><td className="py-2">{run.modelId}</td>
                <td>{run.score === null ? 'n/a' : (run.score * 100).toFixed(1) + '%'}</td>
                <td>{run.evaluated}/{run.total}</td><td>{run.meanLatencyMs.toFixed(0)} ms</td><td className="font-mono">{run.observedRevision?.slice(0,10) ?? 'unknown'}</td></tr>)}</tbody></table></div>
          {comparablePins.length > 0 && <button type="button" className="rounded border px-3 py-2" onClick={downloadComparison}>Download comparison</button>}
          {comparablePins.length > 0 && <button type="button" className="underline" onClick={() => setPinnedRuns([])}>Clear pinned runs</button>}
          <p className="text-slate-500">Latency includes network time. Hosted revisions are not pinned. Comparisons are descriptive for this sample set.</p>
        </section>}
        {results.length > 0 && <section className="rounded-lg border border-[#174D36]/15 bg-[#F7FAF4] p-4" aria-label="Evaluation summary"><div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className="text-sm font-semibold text-[#17211D]">Sample evaluation summary</h4>{accuracy !== null && <span className="text-xs text-slate-600">{scoredSamples.filter((sample) => sample.expected === sample.predicted).length}/{scoredSamples.length} top-1 matches · {Math.round(accuracy * 100)}% exact-label accuracy</span>}<button type="button" onClick={exportEvaluation} className="inline-flex items-center gap-1 rounded-md border border-[#174D36]/20 px-2.5 py-1.5 text-xs font-semibold text-[#174D36] hover:bg-white"><Download className="h-3.5 w-3.5" />Download JSON report</button></div><p className="mt-1 text-[10px] text-slate-500">Descriptive results for these uploaded samples only. The report omits tokens and image bytes; the model revision is not pinned.</p>{detectionSummary && <div className="mt-3 space-y-1 text-xs">
          <p>Scored {detectionSummary.evaluatedCount}/{detectionSummary.totalSamples} selected images · TP {detectionSummary.counts.truePositives} · FP {detectionSummary.counts.falsePositives} · FN {detectionSummary.counts.falseNegatives}</p>
          <p>{(['precision','recall','f1'] as const).map(key => key.toUpperCase() + ' ' + (detectionSummary[key] === null ? 'n/a' : (detectionSummary[key]! * 100).toFixed(1) + '%')).join(' · ')} · IoU 0.5</p>
        </div>}{classMetrics.length > 0 && <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-[11px]"><thead className="text-slate-500"><tr><th className="py-1 pr-3">Label</th><th className="py-1 pr-3">Samples</th><th className="py-1 pr-3">Precision</th><th className="py-1">Recall</th></tr></thead><tbody>{classMetrics.map((metric) => <tr key={metric.label} className="border-t border-slate-200"><th scope="row" className="max-w-48 truncate py-1.5 pr-3 font-medium text-slate-800">{metric.label}</th><td className="py-1.5 pr-3">{metric.support}</td><td className="py-1.5 pr-3">{Math.round(metric.precision * 100)}%</td><td className="py-1.5">{Math.round(metric.recall * 100)}%</td></tr>)}</tbody></table></div>}</section>}
        {task === 'object-detection' && currentRun && <SendModelObservation key={modelId + datasetKey}
          modelId={modelId.trim()} revision={modelMetadata?.before?.sha ?? null} onOpenStudio={onOpenStudio}
          evaluation={{evaluated:currentRun.evaluated,total:currentRun.total,score:currentRun.score}}
          samples={samples.flatMap(sample => {
            const result=resultBySample.get(sample.id);
            return result && !result.error ? [{ id:sample.id,width:sample.width,height:sample.height,predictions:result.predictions }] : [];
          })} />}
      </form>
    </section>
  );
};
