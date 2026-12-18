import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CloudRain,
  Compass,
  Droplets,
  Gauge,
  Radar,
  RotateCcw,
  ShieldAlert,
  Tractor,
  Wind,
  X,
} from 'lucide-react';
import { AgriRegionId } from '../game/farmCareerCatalog';
import { GameHudSnapshot } from '../game/types';
import {
  computeWeatherPathfindingImpact,
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  formatWindCompassLabel,
  getRegionalDisasterForRegion,
  WEATHER_DISASTER_SPECS,
  WeatherDisasterId,
  WeatherOverlayConfig,
} from '../game/weatherPhysics';

interface RoverWeatherOverlayPanelProps {
  open: boolean;
  weatherConfig: WeatherOverlayConfig;
  soilMoisturePct: number;
  soilCompactionPct: number;
  activeRegion?: AgriRegionId;
  hudSnapshot?: Partial<GameHudSnapshot>;
  onChangeWeather: (next: WeatherOverlayConfig, logMessage?: string) => void;
  onChangeSoil: (moisturePct: number, compactionPct: number) => void;
  onTriggerDisaster?: (disasterId: WeatherDisasterId) => void;
  onClearDisaster?: () => void;
  onClose: () => void;
}

interface WeatherPresetItem {
  id: string;
  label: string;
  config: WeatherOverlayConfig;
}

const WEATHER_PRESETS: WeatherPresetItem[] = [
  {
    id: 'calm',
    label: 'Calm',
    config: {
      enabled: true,
      windSpeedKmh: 6,
      windDirectionDeg: 180,
      rainIntensityPct: 0,
      dustStormPct: 0,
      disasterId: 'none',
      disasterSeverityPct: 0,
    },
  },
  {
    id: 'crosswind',
    label: 'Crosswind',
    config: {
      enabled: true,
      windSpeedKmh: 28,
      windDirectionDeg: 270,
      rainIntensityPct: 10,
      dustStormPct: 15,
      disasterId: 'none',
      disasterSeverityPct: 0,
    },
  },
  {
    id: 'light_rain',
    label: 'Light Rain',
    config: {
      enabled: true,
      windSpeedKmh: 16,
      windDirectionDeg: 225,
      rainIntensityPct: 45,
      dustStormPct: 0,
      disasterId: 'none',
      disasterSeverityPct: 0,
    },
  },
  {
    id: 'squall',
    label: 'Storm Squall',
    config: {
      enabled: true,
      windSpeedKmh: 40,
      windDirectionDeg: 315,
      rainIntensityPct: 85,
      dustStormPct: 20,
      disasterId: 'none',
      disasterSeverityPct: 0,
    },
  },
];

const DISASTER_BUTTON_ORDER: Array<Exclude<WeatherDisasterId, 'none'>> = [
  'monsoon_flash_flood',
  'desert_sandstorm',
  'alpine_blizzard',
  'temperate_squall',
];

const COMPASS_POINTS: Array<{ label: string; deg: number }> = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

export const RoverWeatherOverlayPanel: React.FC<RoverWeatherOverlayPanelProps> = ({
  open,
  weatherConfig,
  soilMoisturePct,
  soilCompactionPct,
  activeRegion = 'temperate',
  hudSnapshot,
  onChangeWeather,
  onChangeSoil,
  onTriggerDisaster,
  onClearDisaster,
  onClose,
}) => {
  const impact = useMemo(
    () => computeWeatherPathfindingImpact(weatherConfig, soilMoisturePct, soilCompactionPct),
    [weatherConfig, soilMoisturePct, soilCompactionPct]
  );

  const compassLabel = useMemo(
    () => formatWindCompassLabel(weatherConfig.windDirectionDeg),
    [weatherConfig.windDirectionDeg]
  );

  const regionalDisasterId = getRegionalDisasterForRegion(activeRegion);
  const regionalDisasterSpec = WEATHER_DISASTER_SPECS[regionalDisasterId];
  const activeDisasterId: WeatherDisasterId = weatherConfig.enabled
    ? weatherConfig.disasterId ?? 'none'
    : 'none';
  const activeDisasterSpec =
    activeDisasterId !== 'none' ? WEATHER_DISASTER_SPECS[activeDisasterId] : null;

  if (!open) return null;

  const tractionPct = hudSnapshot?.soilTractionPct ?? impact.soilTractionPct;
  const wheelSlipPct = hudSnapshot?.wheelSlipPct ?? impact.wheelSlipPct;
  const lidarReachPct = hudSnapshot?.lidarReachPct ?? Math.round(impact.lidarRangeFactor * 100);
  const dustPct = weatherConfig.dustStormPct ?? 0;

  const tractionColor =
    tractionPct >= 86
      ? 'text-emerald-300'
      : tractionPct >= 72
      ? 'text-amber-300'
      : 'text-rose-300';

  const efficiencyColor =
    !weatherConfig.enabled
      ? 'text-slate-300'
      : impact.pathfindingEfficiencyPct >= 85
      ? 'text-emerald-300'
      : impact.pathfindingEfficiencyPct >= 65
      ? 'text-amber-300'
      : 'text-rose-300';

  const handleLaunchDisaster = (id: Exclude<WeatherDisasterId, 'none'>) => {
    if (onTriggerDisaster) {
      onTriggerDisaster(id);
      return;
    }
    const spec = WEATHER_DISASTER_SPECS[id];
    onChangeSoil(spec.suggestedMoisturePct, spec.suggestedCompactionPct);
    onChangeWeather(
      { ...spec.config },
      `[Disaster Sim] Triggered ${spec.name} (${spec.config.windSpeedKmh} km/h wind, ${spec.config.rainIntensityPct}% rain, ${spec.config.dustStormPct}% airborne grit).`
    );
  };

  const handleStopDisaster = () => {
    if (onClearDisaster) {
      onClearDisaster();
      return;
    }
    onChangeSoil(32, 45);
    onChangeWeather(
      { ...DEFAULT_WEATHER_OVERLAY_CONFIG },
      '[Disaster Sim] Cleared severe weather disaster back to baseline.'
    );
  };

  return (
    <aside
      aria-label="Simulation Lab Weather and Soil Traction Overlay"
      className="absolute top-16 right-4 z-20 w-[min(404px,calc(100vw-2rem))] max-h-[calc(100%-132px)] flex flex-col rounded-xl border border-white/15 bg-[#111917]/95 text-white shadow-2xl pointer-events-auto overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CloudRain className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="truncate">Weather &amp; Disaster Physics</span>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 truncate">
            {weatherConfig.enabled
              ? `${weatherConfig.windSpeedKmh} km/h ${compassLabel} · ${weatherConfig.rainIntensityPct}% rain · ${dustPct}% dust · ${tractionPct}% grip`
              : `Weather Off · Soil grip ${tractionPct}% (${impact.slipRiskLabel})`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={weatherConfig.enabled}
            onClick={() => {
              const nextEnabled = !weatherConfig.enabled;
              const next = { ...weatherConfig, enabled: nextEnabled };
              const nextImpact = computeWeatherPathfindingImpact(
                next,
                soilMoisturePct,
                soilCompactionPct
              );
              onChangeWeather(
                next,
                nextEnabled
                  ? `[Weather Sim] Enabled (${next.windSpeedKmh} km/h ${nextImpact.compassLabel}, ${next.rainIntensityPct}% rain, ${nextImpact.soilTractionPct}% traction).`
                  : `[Weather Sim] Weather overlay disabled (${nextImpact.soilTractionPct}% base soil traction).`
              );
            }}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
              weatherConfig.enabled
                ? 'border-sky-400/75 bg-sky-500/20 text-sky-200'
                : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {weatherConfig.enabled ? 'ACTIVE' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close weather overlay panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* Regional Weather Disaster Simulations */}
        <section aria-labelledby="weather-disasters-heading" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="weather-disasters-heading"
              className="text-xs font-semibold text-amber-200 flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Weather Disaster Stress Tests</span>
            </h3>
            {activeDisasterSpec ? (
              <button
                type="button"
                onClick={handleStopDisaster}
                className="px-2 py-0.5 rounded border border-rose-400/60 bg-rose-500/20 hover:bg-rose-500/30 text-[10.5px] font-mono font-semibold text-rose-100 cursor-pointer"
              >
                Clear Storm
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLaunchDisaster(regionalDisasterId)}
                className="px-2 py-0.5 rounded border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-[10.5px] font-mono font-semibold text-amber-100 cursor-pointer"
              >
                Trigger Biome Storm
              </button>
            )}
          </div>

          {activeDisasterSpec && (
            <div className="rounded-lg border border-amber-400/45 bg-amber-500/12 px-2.5 py-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between font-mono font-semibold text-amber-200">
                <span>▲ {activeDisasterSpec.name}</span>
                {typeof hudSnapshot?.disasterRemainingS === 'number' && hudSnapshot.disasterRemainingS > 0 && (
                  <span className="tabular-nums text-amber-300">{hudSnapshot.disasterRemainingS}s</span>
                )}
              </div>
              <p className="text-slate-300 leading-snug">{activeDisasterSpec.hazardDescription}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {DISASTER_BUTTON_ORDER.map((id) => {
              const spec = WEATHER_DISASTER_SPECS[id];
              const isSelected = activeDisasterId === id;
              const isBiomeMatch = id === regionalDisasterId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleLaunchDisaster(id)}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-amber-400/80 bg-amber-500/25 text-amber-100'
                      : 'border-white/12 bg-white/5 hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                    <span className="truncate">{spec.shortLabel}</span>
                    {isBiomeMatch && (
                      <span className="text-[9.5px] font-mono text-emerald-300 uppercase shrink-0">
                        Biome
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-400 truncate mt-0.5">
                    {spec.config.windSpeedKmh} km/h · {spec.config.rainIntensityPct}%R · {spec.config.dustStormPct}%D
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick Condition Presets */}
        <section aria-labelledby="weather-presets-heading" className="pt-3 border-t border-white/10 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="weather-presets-heading" className="text-xs font-semibold text-slate-100">
              Atmosphere Presets
            </h3>
            <span className="text-[11px] font-mono text-slate-400">{impact.conditionLabel}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {WEATHER_PRESETS.map((preset) => {
              const selected =
                weatherConfig.enabled &&
                activeDisasterId === 'none' &&
                weatherConfig.windSpeedKmh === preset.config.windSpeedKmh &&
                weatherConfig.rainIntensityPct === preset.config.rainIntensityPct;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    const nextImpact = computeWeatherPathfindingImpact(
                      preset.config,
                      soilMoisturePct,
                      soilCompactionPct
                    );
                    onChangeWeather(
                      { ...preset.config },
                      `[Weather Sim] Preset "${preset.label}" applied (${preset.config.windSpeedKmh} km/h wind, ${preset.config.rainIntensityPct}% rain, ${nextImpact.soilTractionPct}% traction).`
                    );
                  }}
                  aria-pressed={selected}
                  className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer truncate ${
                    selected
                      ? 'border-sky-400/75 bg-sky-500/20 text-sky-100 font-semibold'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Rain & Airborne Dust / Sand Particulate */}
        <section className="pt-3 border-t border-white/10 space-y-3">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                <span>Rain / Precipitation</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-cyan-300">
                {weatherConfig.rainIntensityPct}% · {impact.rainLabel}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={weatherConfig.rainIntensityPct}
              aria-label="Dynamic Rain Intensity Percent"
              onChange={(e) =>
                onChangeWeather({
                  ...weatherConfig,
                  enabled: true,
                  rainIntensityPct: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Airborne Sand / Particulate</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-amber-300">
                {dustPct}% · {impact.particulateLabel}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={dustPct}
              aria-label="Airborne Sandstorm and Dust Particulate Percent"
              onChange={(e) =>
                onChangeWeather({
                  ...weatherConfig,
                  enabled: true,
                  dustStormPct: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>
        </section>

        {/* Wind Speed & Compass Vector */}
        <section className="pt-3 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <label className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                  <Wind className="w-3.5 h-3.5 text-sky-400" />
                  <span>Wind Speed</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-sky-300">
                  {weatherConfig.windSpeedKmh} km/h
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                step={1}
                value={weatherConfig.windSpeedKmh}
                aria-label="Simulation Wind Speed km/h"
                onChange={(e) =>
                  onChangeWeather({
                    ...weatherConfig,
                    enabled: true,
                    windSpeedKmh: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>

            {/* Compact Live SVG Wind Compass Indicator */}
            <div
              className="w-11 h-11 rounded-lg border border-white/15 bg-[#0c1311] flex flex-col items-center justify-center shrink-0"
              title={`Wind vector: ${weatherConfig.windDirectionDeg}° (${compassLabel})`}
            >
              <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="rgba(148,163,184,0.28)"
                  strokeWidth="1.2"
                />
                <text
                  x="18"
                  y="7.5"
                  textAnchor="middle"
                  fontSize="5"
                  fill="rgba(148,163,184,0.8)"
                  fontFamily="monospace"
                >
                  N
                </text>
                <g transform={`rotate(${weatherConfig.windDirectionDeg} 18 18)`}>
                  <line
                    x1="18"
                    y1="26"
                    x2="18"
                    y2="10"
                    stroke="#38bdf8"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <polygon points="18,7 14.8,13 21.2,13" fill="#38bdf8" />
                </g>
              </svg>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Compass className="w-3.5 h-3.5 text-sky-400" />
                <span>Wind Heading</span>
              </span>
              <span className="font-mono tabular-nums text-slate-200 font-semibold">
                {weatherConfig.windDirectionDeg}° ({compassLabel})
              </span>
            </div>

            <div className="grid grid-cols-8 gap-1">
              {COMPASS_POINTS.map((dir) => {
                const active =
                  weatherConfig.enabled &&
                  Math.abs(((weatherConfig.windDirectionDeg - dir.deg + 540) % 360) - 180) <= 22;
                return (
                  <button
                    key={dir.label}
                    type="button"
                    onClick={() =>
                      onChangeWeather({
                        ...weatherConfig,
                        enabled: true,
                        windDirectionDeg: dir.deg,
                      })
                    }
                    className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100 font-semibold'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {dir.label}
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={355}
              step={5}
              value={weatherConfig.windDirectionDeg}
              aria-label="Simulation Wind Heading Degrees"
              onChange={(e) =>
                onChangeWeather({
                  ...weatherConfig,
                  enabled: true,
                  windDirectionDeg: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>
        </section>

        {/* Soil Traction & Moisture Controls */}
        <section className="pt-3 border-t border-white/10 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
              <Tractor className="w-3.5 h-3.5 text-amber-300" />
              <span>Soil Traction Model</span>
            </h3>
            <span className={`text-[11px] font-mono tabular-nums font-semibold ${tractionColor}`}>
              {tractionPct}% · {hudSnapshot?.slipRiskLabel ?? impact.slipRiskLabel}
            </span>
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Base Soil Moisture</span>
              <span className="font-mono tabular-nums text-sky-300">
                {soilMoisturePct}% (Eff {impact.effectiveMoisturePct}%)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={soilMoisturePct}
              aria-label="Weather Panel Base Soil Moisture Percent"
              onChange={(e) => onChangeSoil(Number(e.target.value), soilCompactionPct)}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Soil Compaction</span>
              <span className="font-mono tabular-nums text-amber-300">{soilCompactionPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={soilCompactionPct}
              aria-label="Weather Panel Soil Compaction Percent"
              onChange={(e) => onChangeSoil(soilMoisturePct, Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>
        </section>

        {/* Live Telemetry Impact Readout */}
        <section className="pt-3 border-t border-white/10 space-y-2">
          <div className="text-xs font-semibold text-slate-100">
            Live Rover Traction &amp; Avoidance Telemetry
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide flex items-center gap-1">
                <Gauge className="w-3 h-3 text-slate-400" />
                <span>Wheel Traction</span>
              </div>
              <div className={`text-sm font-mono tabular-nums font-bold mt-0.5 ${tractionColor}`}>
                {tractionPct}% · {wheelSlipPct}% slip
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Path Efficiency
              </div>
              <div className={`text-sm font-mono tabular-nums font-bold mt-0.5 ${efficiencyColor}`}>
                {impact.pathfindingEfficiencyPct}%
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Storm Reroutes
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-emerald-300 mt-0.5">
                {hudSnapshot?.replanCount ?? 0} total · {hudSnapshot?.disasterAvoidanceCount ?? 0} storm
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide flex items-center gap-1">
                <Radar className="w-3 h-3 text-cyan-400" />
                <span>LiDAR Reach</span>
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-cyan-300 mt-0.5">
                {lidarReachPct}% ({hudSnapshot?.tofDistanceMm ?? 1850} mm)
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Wind Drift / Slip
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                +{impact.lateralSlipCm.toFixed(1)} cm · {impact.windDriftDegPerSec.toFixed(1)}°/s
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Rolling Drag / Slips
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-amber-200 mt-0.5">
                {impact.rollingDragFactor.toFixed(2)}× · {hudSnapshot?.tractionLossEvents ?? 0} events
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 bg-[#0d1412] shrink-0">
        <span className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
          {hudSnapshot?.obstaclePolicy === 'reroute' ? '● Auto Reroute Armed' : '▲ Hold Policy Active'}
        </span>
        <button
          type="button"
          onClick={handleStopDisaster}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </aside>
  );
};
