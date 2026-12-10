import React, { useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Cpu,
  Flower2,
  Leaf,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Trees,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../game/soundEngine';
import { FLOWER_GARDENS, ALL_CULTIVATED_FIELDS } from '../game/worldLayout';

interface BiodiversityManagerPanelProps {
  activeMouseCount: number;
  capturedMiceTotal: number;
  ecoIndex: number;
  pollinatorCorridorsActive: boolean;
  onTogglePollinatorCorridors: () => void;
  onDispatchPestSquad: () => void;
  onTriggerEcoSweep: () => void;
}

export const BiodiversityManagerPanel: React.FC<BiodiversityManagerPanelProps> = ({
  activeMouseCount,
  capturedMiceTotal,
  ecoIndex,
  pollinatorCorridorsActive,
  onTogglePollinatorCorridors,
  onDispatchPestSquad,
  onTriggerEcoSweep,
}) => {
  const [selectedTab, setSelectedTab] = useState<'flora' | 'fauna' | 'interaction' | 'controls'>('flora');
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState<boolean>(() => !soundEngine.isMuted());

  React.useEffect(() => {
    return soundEngine.subscribe((isMuted) => setSoundEffectsEnabled(!isMuted));
  }, []);

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-xl border border-emerald-200/80 shadow-lg p-5 flex flex-col gap-4 text-slate-800">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700 shadow-inner">
            <Trees className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 tracking-tight flex items-center gap-2">
              Biodiversity & Agroecology Manager
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                Active Biosphere v2.4
              </span>
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              Flora buffers, wildlife habitat & weed-fauna interaction telemetry
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const nextEnabled = !soundEffectsEnabled;
              soundEngine.setMuted(!nextEnabled);
              if (nextEnabled) soundEngine.unlock();
              setSoundEffectsEnabled(nextEnabled);
            }}
            className={`p-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
              soundEffectsEnabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
            title="Toggle Fleet & Laser Sound Effects"
          >
            {soundEffectsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <div className="text-right px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200/70 font-mono">
            <div className="text-[10px] uppercase text-emerald-600 font-semibold tracking-wider">
              Ecosystem Index
            </div>
            <div className="text-sm font-bold text-emerald-900 tabular-nums">
              {ecoIndex.toFixed(1)}% <span className="text-xs font-normal text-emerald-700">Optimal</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-medium">
        <button
          onClick={() => setSelectedTab('flora')}
          className={`py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
            selectedTab === 'flora'
              ? 'bg-white text-emerald-900 shadow-sm font-semibold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Flower2 className="w-3.5 h-3.5 text-emerald-600" />
          Flora Sanctuaries
        </button>
        <button
          onClick={() => setSelectedTab('fauna')}
          className={`py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
            selectedTab === 'fauna'
              ? 'bg-white text-emerald-900 shadow-sm font-semibold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bug className="w-3.5 h-3.5 text-amber-600" />
          Fauna & Wildlife
        </button>
        <button
          onClick={() => setSelectedTab('interaction')}
          className={`py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
            selectedTab === 'interaction'
              ? 'bg-white text-emerald-900 shadow-sm font-semibold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Target className="w-3.5 h-3.5 text-cyan-600" />
          Weed-Mouse Dynamics
        </button>
        <button
          onClick={() => setSelectedTab('controls')}
          className={`py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
            selectedTab === 'controls'
              ? 'bg-white text-emerald-900 shadow-sm font-semibold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-violet-600" />
          Eco Controls
        </button>
      </div>

      {/* Tab Contents */}
      <div className="min-h-[190px] flex flex-col justify-between">
        {selectedTab === 'flora' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-emerald-900">Wildflower Buffers (Zone A-C)</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900 font-bold">
                    {FLOWER_GARDENS.length} Sanctuaries
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mb-2">
                  Perennial strips planted along lane boundaries to attract beneficial pollinators and beneficial hoverflies.
                </p>
                <div className="flex items-center justify-between text-xs font-mono text-emerald-800">
                  <span>Pollinator Density:</span>
                  <span className="font-bold">94.2%</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-amber-900">Cover Crops & Clover</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 font-bold">
                    {ALL_CULTIVATED_FIELDS.length} Plots
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mb-2">
                  Nitrogen-fixing ground cover between crop rows preventing soil erosion and weed seed germination.
                </p>
                <div className="flex items-center justify-between text-xs font-mono text-amber-800">
                  <span>Soil Moisture Retention:</span>
                  <span className="font-bold">88.5%</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-700 font-medium flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-600" />
                Pollinator Corridors Status:
              </span>
              <span
                className={`font-mono font-bold px-2 py-0.5 rounded ${
                  pollinatorCorridorsActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {pollinatorCorridorsActive ? 'ACTIVE & BLOOMING' : 'STANDBY'}
              </span>
            </div>
          </div>
        )}

        {selectedTab === 'fauna' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                <div className="text-[10px] font-mono text-slate-500 uppercase">Field Mice (Foraging)</div>
                <div className="text-xl font-bold font-mono text-amber-800 mt-1">{activeMouseCount}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Cluster Gradients</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                <div className="text-[10px] font-mono text-slate-500 uppercase">Neutralized / Caught</div>
                <div className="text-xl font-bold font-mono text-emerald-800 mt-1">{capturedMiceTotal}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Pest-Guard Intercepts</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                <div className="text-[10px] font-mono text-slate-500 uppercase">Wild Fauna (Birds/Hares)</div>
                <div className="text-xl font-bold font-mono text-indigo-800 mt-1">11 Units</div>
                <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Rabbits, Chickens, Crows</div>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              Fauna behavior models mimic natural farm ecology. Field mice forage in un-cleared weed clusters for seeds, while pest-control guardian rovers autonomously patrol and intercept rodents to protect crop seedlings.
            </p>
          </div>
        )}

        {selectedTab === 'interaction' && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-cyan-50/70 border border-cyan-200">
              <h4 className="text-xs font-semibold text-cyan-900 mb-1 flex items-center gap-1.5">
                <Target className="w-4 h-4 text-cyan-700" />
                Weed Density & Rodent Foraging Correlation
              </h4>
              <p className="text-[11px] text-slate-600 mb-2">
                Real-time simulation links weed patches in cultivated rows with field mice movement patterns. High weed density areas attract higher rodent foraging activity. When laser rovers excise weeds, mouse foraging pressure drops in that quadrant.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="bg-white p-2 rounded border border-cyan-100 flex justify-between">
                  <span className="text-slate-600">Active Weed Patches:</span>
                  <span className="font-bold text-cyan-900">14 Cells</span>
                </div>
                <div className="bg-white p-2 rounded border border-cyan-100 flex justify-between">
                  <span className="text-slate-600">Rodent Attraction Index:</span>
                  <span className="font-bold text-amber-800">Medium-Low</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'controls' && (
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={onTogglePollinatorCorridors}
              className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
                pollinatorCorridorsActive
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Flower2 className="w-5 h-5 text-emerald-600" />
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white font-bold">
                  {pollinatorCorridorsActive ? 'ON' : 'OFF'}
                </span>
              </div>
              <div>
                <div className="text-xs font-semibold">Pollinator Buffers</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Toggle wildflower bloom vitality</div>
              </div>
            </button>

            <button
              onClick={onDispatchPestSquad}
              className="p-3 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-left transition-all flex flex-col justify-between text-amber-900 shadow-sm"
            >
              <div className="flex items-center justify-between mb-2">
                <ShieldAlert className="w-5 h-5 text-amber-700" />
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-200 font-bold">
                  DISPATCH
                </span>
              </div>
              <div>
                <div className="text-xs font-semibold">Pest-Guard Patrol</div>
                <div className="text-[10px] text-amber-700/80 mt-0.5">Send guardian bots to weed hotspots</div>
              </div>
            </button>

            <button
              onClick={onTriggerEcoSweep}
              className="p-3 rounded-lg border border-cyan-200 bg-cyan-50/70 hover:bg-cyan-100 text-left transition-all flex flex-col justify-between text-cyan-900 shadow-sm"
            >
              <div className="flex items-center justify-between mb-2">
                <RefreshCw className="w-5 h-5 text-cyan-700" />
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-200 font-bold">
                  RECALIBRATE
                </span>
              </div>
              <div>
                <div className="text-xs font-semibold">Eco-Restoration Sweep</div>
                <div className="text-[10px] text-cyan-700/80 mt-0.5">Rebalance soil microbiome telemetry</div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
