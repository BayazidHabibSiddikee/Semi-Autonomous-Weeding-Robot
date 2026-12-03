import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CloudRain,
  Download,
  FolderOpen,
  Layers,
  RefreshCw,
  Save,
  ShieldAlert,
  Shuffle,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CollaborativePathMode,
  ScenarioRobotPoseRecord,
  StaticBarrierCell,
} from '../game/fleetNetworkSimulator';
import { makeBarrierPreset } from '../game/gridPathfinder';
import { WeatherOverlayConfig, computeWeatherPathfindingImpact } from '../game/weatherPhysics';
import { ALL_CULTIVATED_FIELDS } from '../game/worldLayout';

export const SCENARIO_PRESETS_STORAGE_KEY = 'agrirover_workbench_scenario_presets_v1';

export interface ScenarioObstacle2D {
  id: number;
  x: number;
  y: number;
  r: number;
}

export interface ScenarioHeroPose {
  x: number;
  y: number;
  yaw: number;
  rowIdx: number;
  dir: 1 | -1;
  speedLimit: number;
  stanleyGain: number;
  rowWidthCm: number;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  updatedAt: string;
  obstacles2D: ScenarioObstacle2D[];
  staticBarriers: StaticBarrierCell[];
  heroPose: ScenarioHeroPose;
  fleetRobots: ScenarioRobotPoseRecord[];
  coordinationMode: CollaborativePathMode;
  weather: WeatherOverlayConfig;
  dynamicObstaclesEnabled?: boolean;
}

function buildDistributedRobots(
  count: number,
  seedOffset = 0
): ScenarioRobotPoseRecord[] {
  const tools = ['laser', 'flame', 'grinder'] as const;
  const list: ScenarioRobotPoseRecord[] = [];
  for (let i = 0; i < count; i++) {
    const plot = ALL_CULTIVATED_FIELDS[(i + seedOffset) % ALL_CULTIVATED_FIELDS.length];
    const angle = ((i * 1.15 + seedOffset * 0.4) % (Math.PI * 2));
    const offsetX = Math.cos(angle) * 1.85;
    const offsetZ = Math.sin(angle) * 1.25;
    list.push({
      deviceId: `rover-${String(i + 1).padStart(2, '0')}`,
      role: 'weeding',
      xM: Number((plot.centerX + offsetX).toFixed(2)),
      zM: Number((plot.centerZ + offsetZ).toFixed(2)),
      headingRad: Number(((i * 0.92 + seedOffset * 0.35) % (Math.PI * 2)).toFixed(2)),
      tool: tools[i % tools.length],
      commandMode: 'auto',
      userSpawned: i >= 12,
    });
  }
  return list;
}

export const BUILT_IN_SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'builtin_baseline_clear',
    name: 'Baseline Clear Plot',
    description: 'Clean corridor benchmark with 8 distributed bots and calm dry conditions.',
    builtIn: true,
    updatedAt: 'Built-in benchmark',
    obstacles2D: [],
    staticBarriers: [],
    heroPose: {
      x: 1.45,
      y: 0.95,
      yaw: 0.04,
      rowIdx: 0,
      dir: 1,
      speedLimit: 0.18,
      stanleyGain: 1.8,
      rowWidthCm: 60,
    },
    fleetRobots: buildDistributedRobots(8, 0),
    coordinationMode: 'sector_split',
    weather: {
      enabled: true,
      windSpeedKmh: 6,
      windDirectionDeg: 180,
      rainIntensityPct: 0,
    },
    dynamicObstaclesEnabled: false,
  },
  {
    id: 'builtin_chicane_crosswind',
    name: 'Chicane Crosswind Trial',
    description: 'Slalom grid barriers, 2 furrow blocks, 12 adaptive bots, and 28 km/h W crosswind.',
    builtIn: true,
    updatedAt: 'Built-in benchmark',
    obstacles2D: [
      { id: 9101, x: 4.3, y: 0.92, r: 0.24 },
      { id: 9102, x: 6.7, y: 1.52, r: 0.26 },
    ],
    staticBarriers: makeBarrierPreset('chicane'),
    heroPose: {
      x: 1.9,
      y: 0.92,
      yaw: 0.02,
      rowIdx: 0,
      dir: 1,
      speedLimit: 0.16,
      stanleyGain: 2.1,
      rowWidthCm: 60,
    },
    fleetRobots: buildDistributedRobots(12, 2),
    coordinationMode: 'adaptive_swarm',
    weather: {
      enabled: true,
      windSpeedKmh: 28,
      windDirectionDeg: 270,
      rainIntensityPct: 15,
    },
    dynamicObstaclesEnabled: false,
  },
  {
    id: 'builtin_storm_berm_swarm',
    name: 'Storm Berm Swarm',
    description: 'Double soil berms, 3 crop-row hazards, 16 row-sync bots, and heavy rain squall.',
    builtIn: true,
    updatedAt: 'Built-in benchmark',
    obstacles2D: [
      { id: 9201, x: 3.6, y: 0.94, r: 0.25 },
      { id: 9202, x: 5.8, y: 1.5, r: 0.28 },
      { id: 9203, x: 7.4, y: 2.12, r: 0.24 },
    ],
    staticBarriers: makeBarrierPreset('double_berm'),
    heroPose: {
      x: 1.55,
      y: 1.54,
      yaw: -0.05,
      rowIdx: 1,
      dir: 1,
      speedLimit: 0.14,
      stanleyGain: 2.4,
      rowWidthCm: 60,
    },
    fleetRobots: buildDistributedRobots(16, 4),
    coordinationMode: 'row_sync',
    weather: {
      enabled: true,
      windSpeedKmh: 38,
      windDirectionDeg: 315,
      rainIntensityPct: 80,
    },
    dynamicObstaclesEnabled: true,
  },
];

interface ScenarioPresetsPanelProps {
  presets: ScenarioPreset[];
  activePresetId: string | null;
  currentObstacles2DCount: number;
  currentStaticBarriersCount: number;
  currentRobotCount: number;
  currentCoordinationMode: CollaborativePathMode;
  currentWeather: WeatherOverlayConfig;
  dynamicObstaclesEnabled: boolean;
  dynamicObstacleCount: number;
  totalPathReroutes: number;
  onToggleDynamicObstacles: () => void;
  onSpawnDynamicObstacles?: () => void;
  onSaveNewPreset: (name: string, description: string) => void;
  onLoadPreset: (preset: ScenarioPreset) => void;
  onOverwritePreset: (presetId: string) => void;
  onDeletePreset: (presetId: string) => void;
}

export const ScenarioPresetsPanel = ({
  presets,
  activePresetId,
  currentObstacles2DCount,
  currentStaticBarriersCount,
  currentRobotCount,
  currentCoordinationMode,
  currentWeather,
  dynamicObstaclesEnabled,
  dynamicObstacleCount,
  totalPathReroutes,
  onToggleDynamicObstacles,
  onSpawnDynamicObstacles,
  onSaveNewPreset,
  onLoadPreset,
  onOverwritePreset,
  onDeletePreset,
}: ScenarioPresetsPanelProps) => {
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'custom' | 'builtin'>('all');

  const weatherImpact = useMemo(
    () => computeWeatherPathfindingImpact(currentWeather),
    [currentWeather]
  );

  const customCount = useMemo(
    () => presets.filter((p) => !p.builtIn).length,
    [presets]
  );

  const filteredPresets: ScenarioPreset[] = useMemo(() => {
    if (filterKind === 'custom') return presets.filter((p) => !p.builtIn);
    if (filterKind === 'builtin') return presets.filter((p) => p.builtIn);
    return presets;
  }, [filterKind, presets]);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? null,
    [activePresetId, presets]
  );

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (!trimmedName) return;
    onSaveNewPreset(
      trimmedName,
      draftDescription.trim() ||
        `Captured ${currentObstacles2DCount} field obs, ${currentStaticBarriersCount} barriers, ${currentRobotCount} robots`
    );
    setDraftName('');
    setDraftDescription('');
    setFeedbackMsg(`Saved "${trimmedName}"`);
    window.setTimeout(() => setFeedbackMsg(null), 2400);
  };

  return (
    <section
      aria-label="Scenario Presets Manager"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Scenario Management &amp; Presets
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure live dynamic obstacles and save or restore obstacles, robot positions, coordination mode, and weather conditions
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
          {activePreset ? (
            <span className="text-emerald-700 font-medium">
              Active: {activePreset.name}
            </span>
          ) : (
            <span className="text-slate-500">Custom Live State</span>
          )}
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span className="text-slate-600">
            {customCount} saved · {presets.length - customCount} built-in
          </span>
        </div>
      </div>

      {/* Real-Time Dynamic Obstacles Scenario Control */}
      <div
        className={`rounded-md border p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          dynamicObstaclesEnabled
            ? 'bg-rose-50/45 border-rose-200'
            : 'bg-[#F8FBF9] border-slate-200'
        }`}
      >
        <div className="min-w-0 flex items-start gap-2.5">
          <AlertTriangle
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              dynamicObstaclesEnabled ? 'text-rose-700' : 'text-slate-500'
            }`}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="text-xs font-semibold text-slate-900">
                Dynamic Obstacles
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-600">
                {dynamicObstaclesEnabled
                  ? `${dynamicObstacleCount} active hazards · ${totalPathReroutes} live A* reroutes`
                  : `Disabled · ${totalPathReroutes} cumulative A* reroutes`}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              When enabled, spawns random transient obstacles (vehicles, equipment, wildlife) across the D3 grid and recalculates affected robot trajectories in real time.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dynamicObstaclesEnabled && onSpawnDynamicObstacles && (
            <button
              type="button"
              onClick={onSpawnDynamicObstacles}
              className="px-2.5 py-1.5 rounded border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Spawn Wave</span>
            </button>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={dynamicObstaclesEnabled}
            aria-label="Toggle Dynamic Obstacles"
            onClick={onToggleDynamicObstacles}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              dynamicObstaclesEnabled
                ? 'bg-rose-700 border-rose-800 text-white hover:bg-rose-800'
                : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
            }`}
          >
            <span
              className={`w-7 h-4 rounded-full relative inline-flex items-center transition-colors ${
                dynamicObstaclesEnabled ? 'bg-rose-950/40' : 'bg-slate-200'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full bg-white transition-transform ${
                  dynamicObstaclesEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>{dynamicObstaclesEnabled ? 'Dynamic Obstacles: ON' : 'Dynamic Obstacles: OFF'}</span>
          </button>
        </div>
      </div>

      {/* Live Snapshot Capture Form */}
      <form
        onSubmit={handleCreatePreset}
        className="bg-[#F8FBF9] border border-slate-200 rounded-md p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span className="font-semibold uppercase tracking-wider text-slate-500">
            Current Test Snapshot
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-700">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              {currentObstacles2DCount} 2D obs
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-slate-600" />
              {currentStaticBarriersCount} barriers
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-700" />
              {currentRobotCount} robots ({currentCoordinationMode.replace('_', ' ')})
            </span>
            <span className="inline-flex items-center gap-1">
              <AlertTriangle
                className={`w-3.5 h-3.5 ${
                  dynamicObstaclesEnabled ? 'text-rose-700' : 'text-slate-400'
                }`}
              />
              {dynamicObstaclesEnabled
                ? `${dynamicObstacleCount} dynamic obs (ON)`
                : 'Dynamic obs off'}
            </span>
            <span className="inline-flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5 text-sky-700" />
              {currentWeather.enabled
                ? `${currentWeather.windSpeedKmh} km/h ${weatherImpact.compassLabel} · ${currentWeather.rainIntensityPct}% rain`
                : 'Weather off'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <input
            type="text"
            value={draftName}
            onChange={(e: { target: { value: string } }) => setDraftName(e.target.value)}
            placeholder="Preset name (e.g. Narrow Gate + 30km/h Wind)"
            maxLength={48}
            aria-label="Scenario preset name"
            className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#174D36]"
          />
          <input
            type="text"
            value={draftDescription}
            onChange={(e: { target: { value: string } }) => setDraftDescription(e.target.value)}
            placeholder="Optional notes (test objective or target row)"
            maxLength={90}
            aria-label="Scenario preset notes"
            className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#174D36]"
          />
          <button
            type="submit"
            disabled={!draftName.trim()}
            className="sm:col-span-2 px-3 py-1.5 rounded bg-[#174D36] hover:bg-[#123d2b] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {feedbackMsg ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Preset</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Preset Library Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${presets.length})` },
              { id: 'custom', label: `Saved (${customCount})` },
              { id: 'builtin', label: `Built-in (${presets.length - customCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filterKind === tab.id
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-500 font-semibold'
                  : 'bg-[#F8FBF9] text-slate-600 border border-slate-200 hover:border-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {feedbackMsg && (
          <span className="text-xs font-mono text-emerald-700">{feedbackMsg}</span>
        )}
      </div>

      {/* Presets List */}
      <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
        {filteredPresets.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 text-center bg-slate-50/50">
            No custom scenario presets saved yet. Capture your current obstacles, robot positions, and weather above.
          </div>
        ) : (
          filteredPresets.map((preset: ScenarioPreset) => {
            const isActive = preset.id === activePresetId;
            const weedingCount = preset.fleetRobots.filter(
              (r: ScenarioRobotPoseRecord) => r.role === 'weeding'
            ).length;
            const presetImpact = computeWeatherPathfindingImpact(preset.weather);

            return (
              <div
                key={preset.id}
                className={`p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                  isActive ? 'bg-emerald-50/45' : 'bg-white hover:bg-slate-50/70'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Bookmark
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {preset.name}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      {preset.builtIn ? 'Built-in' : 'Saved'} · {preset.updatedAt}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 truncate pl-5">
                    {preset.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-5 text-[11px] font-mono tabular-nums text-slate-600">
                    <span>{preset.obstacles2D.length} 2D obs</span>
                    <span>{preset.staticBarriers.length} barriers</span>
                    <span>
                      {weedingCount} bots · {preset.coordinationMode.replace('_', ' ')}
                    </span>
                    <span>
                      {preset.dynamicObstaclesEnabled ? 'Dyn obstacles ON' : 'Static only'}
                    </span>
                    <span>
                      {preset.weather.enabled
                        ? `${preset.weather.windSpeedKmh} km/h ${presetImpact.compassLabel} · ${preset.weather.rainIntensityPct}% rain`
                        : 'Weather off'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-5 md:pl-0">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadPreset(preset);
                      setFeedbackMsg(`Loaded "${preset.name}"`);
                      window.setTimeout(() => setFeedbackMsg(null), 2400);
                    }}
                    className={`px-2.5 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-[#F8FBF9] hover:bg-emerald-50 text-emerald-900 border border-emerald-600/35'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isActive ? 'Reload' : 'Load'}</span>
                  </button>

                  {!preset.builtIn && (
                    <>
                      <button
                        type="button"
                        title="Update preset with current workbench state"
                        onClick={() => {
                          onOverwritePreset(preset.id);
                          setFeedbackMsg(`Updated "${preset.name}"`);
                          window.setTimeout(() => setFeedbackMsg(null), 2400);
                        }}
                        className="px-2 py-1.5 rounded border border-slate-200 hover:border-slate-300 bg-white text-slate-700 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Update</span>
                      </button>
                      <button
                        type="button"
                        title="Delete saved preset"
                        aria-label={`Delete preset ${preset.name}`}
                        onClick={() => {
                          onDeletePreset(preset.id);
                          setFeedbackMsg(`Deleted "${preset.name}"`);
                          window.setTimeout(() => setFeedbackMsg(null), 2400);
                        }}
                        className="p-1.5 rounded border border-slate-200 hover:border-rose-300 hover:text-rose-700 bg-white text-slate-500 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
