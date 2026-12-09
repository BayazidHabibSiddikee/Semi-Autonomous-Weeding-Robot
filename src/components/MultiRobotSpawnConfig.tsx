import React from 'react';
import { Bot, Crosshair, GitBranch, Plus, RotateCcw, Rows3, Sparkles, Trash2, Users } from 'lucide-react';
import {
  AdaptivePathingPlanSummary,
  CollaborativeLinkRecord,
  CollaborativePathMode,
  ParallelSweepPattern,
  SpawnLocationPreset,
  SwarmFormationConfig,
  SwarmFormationSnapshot,
} from '../game/fleetNetworkSimulator';
import { TreatmentToolType } from '../game/types';
import { FleetWeedingBotOverlay } from './D3FieldGridMap';

export interface MultiWeedingVisualizationConfig {
  showCollaborativeRoutes: boolean;
  showFuturePaths: boolean;
  showCoverageHeatmap: boolean;
  showCoordinationLinks: boolean;
  spawnOnMapClick: boolean;
  spawnLocation: SpawnLocationPreset;
  spawnTool: TreatmentToolType;
}

export const DEFAULT_MULTI_WEEDING_VIZ_CONFIG: MultiWeedingVisualizationConfig = {
  showCollaborativeRoutes: true,
  showFuturePaths: true,
  showCoverageHeatmap: true,
  showCoordinationLinks: true,
  spawnOnMapClick: false,
  spawnLocation: 'distributed',
  spawnTool: 'laser',
};

interface MultiRobotSpawnConfigProps {
  bots: FleetWeedingBotOverlay[];
  collaborativeLinks: CollaborativeLinkRecord[];
  coordinationMode: CollaborativePathMode;
  vizConfig: MultiWeedingVisualizationConfig;
  coverageAreaPct?: number;
  adaptivePathingEnabled?: boolean;
  adaptivePathingSummary?: AdaptivePathingPlanSummary;
  onToggleAdaptivePathing?: () => void;
  onChangeCoordinationMode: (mode: CollaborativePathMode) => void;
  onChangeVizConfig: (next: MultiWeedingVisualizationConfig) => void;
  onSpawnRobot: (options?: {
    spawnLocation?: SpawnLocationPreset;
    tool?: TreatmentToolType;
  }) => void;
  onSetRobotCount: (count: number) => void;
  onRemoveRobot: (deviceId: string) => void;
  onResetDefaultFleet: () => void;
  onResetCoverageHeatmap?: () => void;
  formation?: SwarmFormationSnapshot;
  onToggleFormationControl?: () => void;
  onUpdateFormationConfig?: (patch: Partial<SwarmFormationConfig>) => void;
}

const COORDINATION_MODES: Array<{
  id: CollaborativePathMode;
  label: string;
  detail: string;
}> = [
  { id: 'sector_split', label: 'Sector Split', detail: 'Disjoint plots' },
  { id: 'row_sync', label: 'Row Sync', detail: 'Parallel lanes' },
  { id: 'adaptive_swarm', label: 'Adaptive', detail: 'Zone + D3 weeds' },
];

const SPAWN_LOCATIONS: Array<{ id: SpawnLocationPreset; label: string }> = [
  { id: 'distributed', label: 'Distributed' },
  { id: 'active_plot', label: 'Active Plot' },
  { id: 'hub', label: 'Control Hub' },
];

const SPAWN_TOOLS: Array<{ id: TreatmentToolType; label: string }> = [
  { id: 'laser', label: 'Laser' },
  { id: 'flame', label: 'Flame' },
  { id: 'grinder', label: 'Grinder' },
];

export const MultiRobotSpawnConfig = ({
  bots,
  collaborativeLinks,
  coordinationMode,
  vizConfig,
  coverageAreaPct = 0,
  adaptivePathingEnabled = true,
  adaptivePathingSummary,
  onToggleAdaptivePathing,
  onChangeCoordinationMode,
  onChangeVizConfig,
  onSpawnRobot,
  onSetRobotCount,
  onRemoveRobot,
  onResetDefaultFleet,
  onResetCoverageHeatmap,
  formation,
  onToggleFormationControl,
  onUpdateFormationConfig,
}: MultiRobotSpawnConfigProps) => {
  const avgEffPct =
    bots.length > 0
      ? Math.round(bots.reduce((acc, b) => acc + b.efficiencyPct, 0) / bots.length)
      : 100;

  return (
    <section
      aria-label="Collaborative Weeding Fleet Configuration"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header + Primary Spawn CTA */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Collaborative Weeding Fleet
            </h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {bots.length} / 20 bots
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {collaborativeLinks.length} peer links
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700">
              {avgEffPct}% avg path eff
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onSpawnRobot({
              spawnLocation: vizConfig.spawnLocation,
              tool: vizConfig.spawnTool,
            })
          }
          disabled={bots.length >= 20}
          className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#123d2b] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Spawn Robot</span>
        </button>
      </div>

      {/* Fleet Count Slider & Quick Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">Active Weeding Robots</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {bots.length} units
          </span>
        </div>
        <input
          type="range"
          min={1}
          max={20}
          step={1}
          value={bots.length}
          aria-label="Active Weeding Robot Fleet Count"
          onChange={(e: { target: { value: string } }) =>
            onSetRobotCount(parseInt(e.target.value, 10))
          }
          className="w-full accent-emerald-700 cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1.5">
          {[4, 8, 12, 16].map((presetCount: number) => (
            <button
              key={presetCount}
              type="button"
              onClick={() => onSetRobotCount(presetCount)}
              className={`py-1 rounded border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                bots.length === presetCount
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                  : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-emerald-300'
              }`}
            >
              {presetCount} Bots
            </button>
          ))}
        </div>
      </div>

      {/* Coordination Strategy Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <GitBranch className="w-3.5 h-3.5 text-[#174D36]" />
            <span>Coordination Strategy</span>
          </span>
          <button
            type="button"
            onClick={onResetDefaultFleet}
            className="text-[11px] font-medium text-slate-500 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset 12</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {COORDINATION_MODES.map((m) => {
            const active = coordinationMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeCoordinationMode(m.id)}
                className={`py-1.5 px-1.5 rounded border text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                <div className="text-[11px] leading-tight">{m.label}</div>
                <div className="text-[10px] text-slate-500 leading-tight">{m.detail}</div>
              </button>
            );
          })}
        </div>

        {onToggleAdaptivePathing && (
          <div className="pt-1.5 space-y-1.5">
            <button
              type="button"
              onClick={onToggleAdaptivePathing}
              className={`w-full px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                adaptivePathingEnabled
                  ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                  : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-amber-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Adaptive Weed-Cluster Routing</span>
              </span>
              <span className="font-mono text-[10px] shrink-0">
                {adaptivePathingEnabled ? 'ACTIVE' : 'OFF'}
              </span>
            </button>

            {adaptivePathingEnabled && adaptivePathingSummary && (
              <div className="rounded-md bg-[#F8FBF9] border border-slate-200 px-2.5 py-2 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-slate-600 font-mono tabular-nums">
                  <span>
                    {adaptivePathingSummary.highWeedTargetsCount} dense clusters queued
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    -{adaptivePathingSummary.estimatedDistanceSavedPct}% route dist
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {adaptivePathingSummary.zones.map((z) => (
                    <div
                      key={z.zoneId}
                      className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono tabular-nums"
                      title={z.label}
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold text-slate-800">{z.shortCode}</span>
                        <span className="text-amber-700">{z.avgResidualDensity}%</span>
                      </div>
                      <div className="text-[9.5px] text-slate-500">
                        {z.botCount} bots · {z.highWeedPlots} hot
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {onToggleFormationControl && formation && (
          <div className="pt-2 space-y-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onToggleFormationControl}
              className={`w-full px-2.5 py-2 rounded-md border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                formation.config.enabled
                  ? 'bg-sky-600 border-sky-700 text-white font-semibold'
                  : 'bg-[#F8FBF9] border-slate-200 text-slate-700 hover:border-sky-400'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Rows3 className="w-3.5 h-3.5 shrink-0" />
                <span>Parallel Sweep Formation Control</span>
              </span>
              <span className="font-mono text-[10px] shrink-0">
                {formation.config.enabled ? 'LOCKED ON' : 'OFF'}
              </span>
            </button>

            {formation.config.enabled && (
              <div className="rounded-md bg-sky-50/70 border border-sky-200 p-2.5 space-y-2.5 text-[11px]">
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'parallel_abreast', label: 'Abreast', desc: 'Line sweep' },
                      { id: 'staggered_echelon', label: 'Echelon', desc: 'Staggered' },
                      { id: 'dual_counter_sweep', label: 'Counter', desc: 'Opposing' },
                    ] as Array<{ id: ParallelSweepPattern; label: string; desc: string }>
                  ).map((pat) => {
                    const active = formation.config.pattern === pat.id;
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => onUpdateFormationConfig?.({ pattern: pat.id })}
                        className={`py-1 px-1 rounded border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-700 border-sky-800 text-white font-semibold'
                            : 'bg-white border-sky-200 text-slate-700 hover:border-sky-400'
                        }`}
                      >
                        <div className="text-[10.5px] leading-tight">{pat.label}</div>
                        <div
                          className={`text-[9.5px] leading-tight ${
                            active ? 'text-sky-100' : 'text-slate-500'
                          }`}
                        >
                          {pat.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex justify-between font-mono text-slate-700 tabular-nums text-[10.5px]">
                      <span>Lane Spacing</span>
                      <span className="font-semibold text-sky-900">
                        {formation.config.laneSpacingM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={2.0}
                      step={0.1}
                      value={formation.config.laneSpacingM}
                      onChange={(e) =>
                        onUpdateFormationConfig?.({
                          laneSpacingM: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between font-mono text-slate-700 tabular-nums text-[10.5px]">
                      <span>Sweep Speed</span>
                      <span className="font-semibold text-sky-900">
                        {formation.config.syncSpeedMps.toFixed(2)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.55}
                      max={1.35}
                      step={0.05}
                      value={formation.config.syncSpeedMps}
                      onChange={(e) =>
                        onUpdateFormationConfig?.({
                          syncSpeedMps: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[10px]">
                  <div className="rounded border border-sky-200 bg-white px-1.5 py-1">
                    <div className="text-slate-500">Cohesion</div>
                    <div className="font-bold text-sky-800">{formation.cohesionPct}%</div>
                  </div>
                  <div className="rounded border border-sky-200 bg-white px-1.5 py-1">
                    <div className="text-slate-500">Squads</div>
                    <div className="font-bold text-slate-900">
                      {formation.activeSquadrons} ({formation.activeUnits}u)
                    </div>
                  </div>
                  <div className="rounded border border-sky-200 bg-white px-1.5 py-1">
                    <div className="text-slate-500">Pass #{formation.sweepPassIndex}</div>
                    <div className="font-bold text-emerald-700">
                      {formation.sweepDirection === 'eastbound' ? 'East →' : '← West'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Spawn Anchor & Treatment Tool */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div className="space-y-1">
          <div className="text-[11px] text-slate-500">Spawn Origin</div>
          <div className="grid grid-cols-3 gap-1">
            {SPAWN_LOCATIONS.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => onChangeVizConfig({ ...vizConfig, spawnLocation: loc.id })}
                className={`py-1 px-1 rounded border text-[10px] font-medium truncate cursor-pointer ${
                  vizConfig.spawnLocation === loc.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                {loc.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11px] text-slate-500">Weeding Tool</div>
          <div className="grid grid-cols-3 gap-1">
            {SPAWN_TOOLS.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onChangeVizConfig({ ...vizConfig, spawnTool: tool.id })}
                className={`py-1 px-1 rounded border text-[10px] font-medium truncate cursor-pointer ${
                  vizConfig.spawnTool === tool.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                {tool.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive D3 Click-to-Spawn + Collaborative Overlay Toggles */}
      <div className="pt-3 border-t border-[#174D36]/12 space-y-2">
        <button
          type="button"
          onClick={() =>
            onChangeVizConfig({
              ...vizConfig,
              spawnOnMapClick: !vizConfig.spawnOnMapClick,
            })
          }
          className={`w-full px-3 py-2 rounded-md border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
            vizConfig.spawnOnMapClick
              ? 'bg-emerald-600 border-emerald-700 text-white font-semibold'
              : 'bg-[#F8FBF9] border-slate-200 text-slate-700 hover:border-emerald-400'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {vizConfig.spawnOnMapClick
                ? 'Click Anywhere on D3 Grid to Spawn'
                : 'Enable Click-to-Spawn on D3 Grid'}
            </span>
          </span>
          <span className="font-mono text-[10px]">
            {vizConfig.spawnOnMapClick ? 'ACTIVE' : 'OFF'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeVizConfig({
                ...vizConfig,
                showFuturePaths: !vizConfig.showFuturePaths,
              })
            }
            className={`px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              vizConfig.showFuturePaths
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                : 'bg-[#F8FBF9] border-slate-200 text-slate-500'
            }`}
          >
            Future Paths: {vizConfig.showFuturePaths ? 'Shown' : 'Hidden'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeVizConfig({
                ...vizConfig,
                showCoverageHeatmap: !vizConfig.showCoverageHeatmap,
              })
            }
            className={`px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              vizConfig.showCoverageHeatmap
                ? 'bg-amber-50 border-amber-400 text-amber-900'
                : 'bg-[#F8FBF9] border-slate-200 text-slate-500'
            }`}
          >
            Heatmap ({coverageAreaPct.toFixed(0)}%): {vizConfig.showCoverageHeatmap ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeVizConfig({
                ...vizConfig,
                showCollaborativeRoutes: !vizConfig.showCollaborativeRoutes,
              })
            }
            className={`px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              vizConfig.showCollaborativeRoutes
                ? 'bg-teal-50 border-teal-400 text-teal-900'
                : 'bg-[#F8FBF9] border-slate-200 text-slate-500'
            }`}
          >
            Motion Trails: {vizConfig.showCollaborativeRoutes ? 'Shown' : 'Hidden'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeVizConfig({
                ...vizConfig,
                showCoordinationLinks: !vizConfig.showCoordinationLinks,
              })
            }
            className={`px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              vizConfig.showCoordinationLinks
                ? 'bg-sky-50 border-sky-400 text-sky-900'
                : 'bg-[#F8FBF9] border-slate-200 text-slate-500'
            }`}
          >
            Peer Links: {vizConfig.showCoordinationLinks ? 'Shown' : 'Hidden'}
          </button>
        </div>

        {onResetCoverageHeatmap && (
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
            <span className="font-mono tabular-nums">
              Fleet swept area: {coverageAreaPct.toFixed(1)}%
            </span>
            <button
              type="button"
              onClick={onResetCoverageHeatmap}
              className="text-[11px] font-medium text-slate-600 hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear Heatmap</span>
            </button>
          </div>
        )}
      </div>

      {/* Active Spawned Robots Roster */}
      <div className="pt-3 border-t border-[#174D36]/12 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">Active Weeding Fleet Routing</span>
          <span>Target · Partner · Efficiency</span>
        </div>
        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 pr-0.5">
          {bots.map((bot: FleetWeedingBotOverlay) => {
            const partnerShort = bot.coordinationPartnerId
              ? bot.coordinationPartnerId.replace('rover-', 'R')
              : '—';
            const effColor =
              bot.efficiencyPct >= 85
                ? 'text-emerald-700'
                : bot.efficiencyPct >= 65
                ? 'text-amber-700'
                : 'text-rose-700';

            return (
              <div
                key={bot.deviceId}
                className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Bot className="w-3 h-3 text-emerald-700 shrink-0" />
                  <span className="font-mono font-semibold text-slate-900">
                    {bot.deviceId}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-slate-600 truncate">
                    → {bot.targetFieldLabel || 'Sector'}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span className="text-sky-700" title="Collaborative partner">
                    ↔ {partnerShort}
                  </span>
                  <span className={`font-semibold ${effColor}`}>{bot.efficiencyPct}%</span>
                  {bot.deviceId !== 'rover-01' && (
                    <button
                      type="button"
                      onClick={() => onRemoveRobot(bot.deviceId)}
                      title={`Remove ${bot.deviceId}`}
                      className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
