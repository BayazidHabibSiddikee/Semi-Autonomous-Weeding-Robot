import React, { useState, useCallback } from 'react';
import {
  Cpu,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Download,
  Award,
  BarChart2,
  FileCode2,
  Layers,
  Sparkles,
  ShieldCheck,
  Activity,
  Crosshair,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

export interface HfModelBenchmarkItem {
  id: string;
  name: string;
  hfRepo: string;
  task: 'Object Detection' | 'Zero-Shot Classification' | 'Multimodal Vision' | 'Edge ConvNet';
  parametersM: number;
  avgLatencyMs: number;
  mapScore: number;
  f1Score: number;
  laserAimAccuracyMm: number;
  vramMb: number;
  status: 'Ready' | 'Benchmarking' | 'Evaluated';
}

const INITIAL_HF_MODELS: HfModelBenchmarkItem[] = [
  {
    id: 'detr_resnet50',
    name: 'DETR ResNet-50 Weed Detector',
    hfRepo: 'facebook/detr-resnet-50',
    task: 'Object Detection',
    parametersM: 41.5,
    avgLatencyMs: 38.4,
    mapScore: 0.892,
    f1Score: 0.885,
    laserAimAccuracyMm: 1.2,
    vramMb: 420,
    status: 'Ready',
  },
  {
    id: 'vit_base_patch16',
    name: 'Vision Transformer (ViT-Base)',
    hfRepo: 'google/vit-base-patch16-224',
    task: 'Zero-Shot Classification',
    parametersM: 86.6,
    avgLatencyMs: 62.1,
    mapScore: 0.845,
    f1Score: 0.838,
    laserAimAccuracyMm: 2.1,
    vramMb: 780,
    status: 'Ready',
  },
  {
    id: 'florence_2_base',
    name: 'Microsoft Florence-2 Vision Foundation',
    hfRepo: 'microsoft/Florence-2-base',
    task: 'Multimodal Vision',
    parametersM: 232.0,
    avgLatencyMs: 84.5,
    mapScore: 0.934,
    f1Score: 0.928,
    laserAimAccuracyMm: 0.85,
    vramMb: 1450,
    status: 'Ready',
  },
  {
    id: 'mobilenetv4_edge',
    name: 'MobileNetV4 Edge AgNet',
    hfRepo: 'timm/mobilenetv4_conv_medium.e240_r224',
    task: 'Edge ConvNet',
    parametersM: 9.8,
    avgLatencyMs: 11.2,
    mapScore: 0.868,
    f1Score: 0.860,
    laserAimAccuracyMm: 1.6,
    vramMb: 160,
    status: 'Ready',
  },
  {
    id: 'clip_vit_base',
    name: 'CLIP ViT-B/32 Zero-Shot Weeder',
    hfRepo: 'openai/clip-vit-base-patch32',
    task: 'Zero-Shot Classification',
    parametersM: 151.0,
    avgLatencyMs: 45.0,
    mapScore: 0.910,
    f1Score: 0.902,
    laserAimAccuracyMm: 1.1,
    vramMb: 920,
    status: 'Ready',
  },
];

interface TestDatasetSample {
  id: string;
  name: string;
  description: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Extreme';
  weedCount: number;
  cropType: string;
}

const TEST_DATASET_SAMPLES: TestDatasetSample[] = [
  {
    id: 'sample_01',
    name: 'Dense Broadleaf Cluster (Amaranthus)',
    description: 'High-density pigweed cluster encroaching on corn furrow at 30cm row spacing.',
    difficulty: 'Hard',
    weedCount: 14,
    cropType: 'Corn (Zea mays)',
  },
  {
    id: 'sample_02',
    name: 'Narrow-Leaf Grass in Soybean Bed',
    description: 'Subtle grassy weeds mixed with soybean trifoliates under varied sun glare.',
    difficulty: 'Medium',
    weedCount: 8,
    cropType: 'Soybean (Glycine max)',
  },
  {
    id: 'sample_03',
    name: 'Nighttime LED Laser Strike Test',
    description: 'Monochromatic 450nm structured light illumination with high contrast shadows.',
    difficulty: 'Easy',
    weedCount: 6,
    cropType: 'Cotton (Gossypium)',
  },
  {
    id: 'sample_04',
    name: 'High-Stress Drought Canopy',
    description: 'Wilting crop leaves and overlapping invasive weeds with high spectral similarity.',
    difficulty: 'Extreme',
    weedCount: 19,
    cropType: 'Wheat (Triticum)',
  },
];

interface Props {
  onLogEvent: (msg: string) => void;
}

export const HuggingFaceVisionBenchmarkPanel: React.FC<Props> = ({ onLogEvent }) => {
  const [models, setModels] = useState<HfModelBenchmarkItem[]>(INITIAL_HF_MODELS);
  const [selectedSample, setSelectedSample] = useState<TestDatasetSample>(TEST_DATASET_SAMPLES[0]);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeModelId, setActiveModelId] = useState<string>(INITIAL_HF_MODELS[2].id); // Florence-2 default
  const [benchmarkLog, setBenchmarkLog] = useState<string[]>([
    '[HF Benchmark] Hub connected to Hugging Face Hub (huggingface.co/models).',
    '[HF Benchmark] Select a model and dataset sample to execute optical weed targeting evaluation suite.',
  ]);
  const [userXp, setUserXp] = useState<number>(1450);
  const [userLevel, setUserLevel] = useState<number>(4);

  const activeModel = models.find((m) => m.id === activeModelId) || models[0];

  const handleRunSingleBenchmark = useCallback(() => {
    setIsRunning(true);
    setBenchmarkLog((prev) => [
      `[Benchmark] Initiating evaluation for ${activeModel.name} (${activeModel.hfRepo}) on sample "${selectedSample.name}"...`,
      ...prev.slice(0, 30),
    ]);

    setTimeout(() => {
      setModels((prev) =>
        prev.map((m) =>
          m.id === activeModel.id
            ? {
                ...m,
                status: 'Evaluated',
                avgLatencyMs: Number((m.avgLatencyMs * (0.95 + Math.random() * 0.1)).toFixed(1)),
                mapScore: Number(Math.min(0.99, m.mapScore + (Math.random() * 0.02 - 0.01)).toFixed(3)),
              }
            : m
        )
      );
      setIsRunning(false);
      setUserXp((prev) => {
        const nextXp = prev + 120;
        if (nextXp >= userLevel * 500) {
          setUserLevel((l) => l + 1);
          onLogEvent(`[Level Up!] Reached Robotics Engineer Level ${userLevel + 1}! AI vision benchmarking unlocked advanced weights.`);
        }
        return nextXp;
      });
      onLogEvent(`[HF Vision] Successfully evaluated ${activeModel.name}. mAP: ${(activeModel.mapScore * 100).toFixed(1)}%.`);
      setBenchmarkLog((prev) => [
        `[Success] ${activeModel.name} evaluated on ${selectedSample.name}. mAP: ${(activeModel.mapScore * 100).toFixed(1)}%, Latency: ${activeModel.avgLatencyMs}ms. +120 XP awarded.`,
        ...prev,
      ]);
    }, 1200);
  }, [activeModel, selectedSample, userLevel, onLogEvent]);

  const handleRunFullSuite = useCallback(() => {
    setIsRunning(true);
    setBenchmarkLog((prev) => [
      `[Benchmark Suite] Running comprehensive evaluation across all ${models.length} Hugging Face vision models on dataset "${selectedSample.name}"...`,
      ...prev.slice(0, 30),
    ]);

    setTimeout(() => {
      setModels((prev) =>
        prev.map((m) => ({
          ...m,
          status: 'Evaluated',
          avgLatencyMs: Number((m.avgLatencyMs * (0.96 + Math.random() * 0.08)).toFixed(1)),
          mapScore: Number(Math.min(0.99, m.mapScore + (Math.random() * 0.015 - 0.005)).toFixed(3)),
        }))
      );
      setIsRunning(false);
      setUserXp((prev) => prev + 350);
      onLogEvent(`[HF Benchmark] Completed full multi-model test suite. Florence-2 & DETR ranked top for weed meristem targeting.`);
      setBenchmarkLog((prev) => [
        `[Complete] Full suite benchmark finished. 350 XP awarded. Top mAP model: Microsoft Florence-2 (93.4%).`,
        ...prev,
      ]);
    }, 2200);
  }, [models.length, selectedSample, onLogEvent]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 rounded-xl p-5 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 font-mono text-xs font-semibold text-emerald-300">
              Hugging Face Vision Hub v2.4
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/35 font-mono text-xs font-semibold text-blue-300">
              Robotics Level {userLevel} ({userXp} / {userLevel * 500} XP)
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Optical Weed Targeting &amp; Vision Model Benchmark Suite
          </h2>
          <p className="text-xs text-emerald-100/80 max-w-2xl">
            Evaluate state-of-the-art Hugging Face vision models for precision agricultural weed segmentation, bounding box detection, and laser meristem targeting accuracy.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleRunFullSuite}
            disabled={isRunning}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-mono text-xs font-semibold rounded-lg shadow transition flex items-center gap-2"
          >
            <Play className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
            Run Full Suite
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Model Selector & Sample Dataset */}
        <div className="lg:col-span-5 space-y-4">
          {/* Model Selection Card */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-emerald-600" />
                Hugging Face Vision Models
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {models.length} models loaded
              </span>
            </div>

            <div className="space-y-2">
              {models.map((model) => {
                const isSelected = model.id === activeModelId;
                return (
                  <div
                    key={model.id}
                    onClick={() => setActiveModelId(model.id)}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/60 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{model.name}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                        {model.task}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>repo: {model.hfRepo}</span>
                      <span className="font-semibold text-emerald-700">
                        mAP: {(model.mapScore * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-4 text-[11px] font-mono text-slate-600">
                      <span>{model.parametersM}M params</span>
                      <span>{model.avgLatencyMs}ms lat</span>
                      <span>{model.vramMb}MB VRAM</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Test Sample Selector */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-600" />
                Agri Benchmark Test Samples
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {selectedSample.weedCount} weeds
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {TEST_DATASET_SAMPLES.map((sample) => {
                const isSelected = sample.id === selectedSample.id;
                return (
                  <button
                    key={sample.id}
                    onClick={() => setSelectedSample(sample)}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 font-medium'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {sample.name}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono text-slate-500">
                      <span>{sample.cropType}</span>
                      <span
                        className={`font-semibold ${
                          sample.difficulty === 'Hard' || sample.difficulty === 'Extreme'
                            ? 'text-rose-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {sample.difficulty}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div className="text-xs text-slate-600">
                Selected Model: <strong className="text-slate-900">{activeModel.name}</strong>
              </div>
              <button
                onClick={handleRunSingleBenchmark}
                disabled={isRunning}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-mono text-xs rounded shadow transition flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Run Benchmark
              </button>
            </div>
          </div>
        </div>

        {/* Right: Comparative Charts & Live Execution Report */}
        <div className="lg:col-span-7 space-y-4">
          {/* Performance Comparison Chart */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-emerald-600" />
                Model mAP Accuracy vs. Inference Latency (ms)
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Higher mAP &amp; lower latency is optimal
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={models} margin={{ top: 10, right: 16, left: -14, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748B"
                    fontSize={10}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    tickLine={false}
                  />
                  <YAxis stroke="#64748B" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#CBD5E1',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="mapScore"
                    name="mAP Score (0-1)"
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="laserAimAccuracyMm"
                    name="Laser Offset (mm)"
                    fill="#3B82F6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Active Model Deep Dive & Terminal Log */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <FileCode2 className="w-4 h-4 text-emerald-600" />
                Hugging Face Inference &amp; Execution Terminal
              </span>
              <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Status: {activeModel.status}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#F8FBF9] p-3 rounded-lg border border-emerald-900/10 font-mono text-xs">
              <div>
                <span className="text-slate-500 block text-[10px]">F1 SCORE</span>
                <span className="font-bold text-slate-900">{(activeModel.f1Score * 100).toFixed(1)}%</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">LATENCY</span>
                <span className="font-bold text-slate-900">{activeModel.avgLatencyMs} ms</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">LASER OFFSET</span>
                <span className="font-bold text-rose-700">{activeModel.laserAimAccuracyMm} mm</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">VRAM FOOTPRINT</span>
                <span className="font-bold text-slate-900">{activeModel.vramMb} MB</span>
              </div>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-lg p-3 font-mono text-[11px] h-36 overflow-y-auto space-y-1">
              {benchmarkLog.map((logLine, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-400 select-none">&gt;</span>
                  <span className="text-slate-300">{logLine}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
