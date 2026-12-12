import React, { useMemo } from 'react';
import { CloudRain, Compass, Droplets, Gauge, Radar, Wind } from 'lucide-react';
import {
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  WeatherOverlayConfig,
  WeatherPathfindingImpact,
  computeWeatherPathfindingImpact,
  formatWindCompassLabel,
} from '../game/weatherPhysics';

export type { WeatherOverlayConfig, WeatherPathfindingImpact };
export { DEFAULT_WEATHER_OVERLAY_CONFIG, computeWeatherPathfindingImpact };

interface WeatherOverlayPanelProps {
  weatherConfig: WeatherOverlayConfig;
  onChange: (next: WeatherOverlayConfig, logMessage?: string) => void;
}

interface WeatherPreset {
  id: string;
  label: string;
  config: WeatherOverlayConfig;
}

const WEATHER_PRESETS: WeatherPreset[] = [
  {
    id: 'calm',
    label: 'Calm',
    config: { enabled: true, windSpeedKmh: 6, windDirectionDeg: 180, rainIntensityPct: 0 },
  },
  {
    id: 'crosswind',
    label: 'Crosswind',
    config: { enabled: true, windSpeedKmh: 28, windDirectionDeg: 270, rainIntensityPct: 10 },
  },
  {
    id: 'light_rain',
    label: 'Light Rain',
    config: { enabled: true, windSpeedKmh: 16, windDirectionDeg: 225, rainIntensityPct: 45 },
  },
  {
    id: 'squall',
    label: 'Storm Squall',
    config: { enabled: true, windSpeedKmh: 40, windDirectionDeg: 315, rainIntensityPct: 85 },
  },
];

const COMPASS_BUTTONS: Array<{ label: string; deg: number }> = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

export const WeatherOverlayPanel = ({
  weatherConfig,
  onChange,
}: WeatherOverlayPanelProps) => {
  const impact = useMemo(() => computeWeatherPathfindingImpact(weatherConfig), [weatherConfig]);
  const compassLabel = useMemo(
    () => formatWindCompassLabel(weatherConfig.windDirectionDeg),
    [weatherConfig.windDirectionDeg]
  );

  const effBadgeClass =
    !weatherConfig.enabled
      ? 'bg-slate-100 border-slate-300 text-slate-600'
      : impact.pathfindingEfficiencyPct >= 85
      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
      : impact.pathfindingEfficiencyPct >= 65
      ? 'bg-amber-50 border-amber-300 text-amber-800'
      : 'bg-rose-50 border-rose-300 text-rose-800';

  const effTextClass =
    !weatherConfig.enabled
      ? 'text-slate-600'
      : impact.pathfindingEfficiencyPct >= 85
      ? 'text-emerald-700'
      : impact.pathfindingEfficiencyPct >= 65
      ? 'text-amber-700'
      : 'text-rose-700';

  return (
    <section
      aria-label="Simulated Weather Overlay Controls"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header + Master Toggle */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <CloudRain className="w-4 h-4 text-sky-700 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">Weather Overlay</h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulated wind &amp; rain on D3 map + weeding fleet pathfinding
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={weatherConfig.enabled}
          onClick={() => {
            const nextEnabled = !weatherConfig.enabled;
            const next = { ...weatherConfig, enabled: nextEnabled };
            const nextImpact = computeWeatherPathfindingImpact(next);
            onChange(
              next,
              `[Weather Overlay] ${
                nextEnabled
                  ? `Enabled (${next.windSpeedKmh} km/h ${nextImpact.compassLabel}, ${next.rainIntensityPct}% rain → ${nextImpact.pathfindingEfficiencyPct}% path efficiency)`
                  : 'Disabled — fleet pathfinding restored to 100% baseline'
              }.`
            );
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border transition-colors cursor-pointer shrink-0 ${
            weatherConfig.enabled
              ? 'bg-sky-50 border-sky-400 text-sky-900'
              : 'bg-slate-100 border-slate-300 text-slate-500'
          }`}
        >
          <span>{weatherConfig.enabled ? 'ACTIVE' : 'OFF'}</span>
        </button>
      </div>

      {/* Quick Weather Condition Presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {WEATHER_PRESETS.map((preset: WeatherPreset) => {
          const isMatch =
            weatherConfig.enabled &&
            weatherConfig.windSpeedKmh === preset.config.windSpeedKmh &&
            weatherConfig.rainIntensityPct === preset.config.rainIntensityPct;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                const nextImpact = computeWeatherPathfindingImpact(preset.config);
                onChange(
                  { ...preset.config },
                  `[Weather Overlay] Preset "${preset.label}" applied (${preset.config.windSpeedKmh} km/h wind, ${preset.config.rainIntensityPct}% rain → ${nextImpact.pathfindingEfficiencyPct}% path efficiency).`
                );
              }}
              className={`px-1.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer truncate ${
                isMatch
                  ? 'bg-sky-50 border-sky-500 text-sky-900 font-semibold'
                  : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-sky-300 hover:text-sky-900'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Wind Speed Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <Wind className="w-3.5 h-3.5 text-sky-700" />
            <span>Simulated Wind Speed</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {weatherConfig.windSpeedKmh} km/h · {compassLabel}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={45}
          step={1}
          value={weatherConfig.windSpeedKmh}
          aria-label="Simulated Wind Speed km/h"
          onChange={(e: { target: { value: string } }) =>
            onChange({
              ...weatherConfig,
              enabled: true,
              windSpeedKmh: parseInt(e.target.value, 10),
            })
          }
          className="w-full accent-sky-600 cursor-pointer"
        />
      </div>

      {/* Wind Direction Compass & Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <Compass className="w-3.5 h-3.5 text-sky-700" />
            <span>Wind Vector Heading</span>
          </span>
          <span className="font-mono tabular-nums text-slate-800 font-semibold">
            {weatherConfig.windDirectionDeg}° ({compassLabel})
          </span>
        </div>
        <div className="grid grid-cols-8 gap-1">
          {COMPASS_BUTTONS.map((dir) => {
            const active =
              weatherConfig.enabled &&
              Math.abs(((weatherConfig.windDirectionDeg - dir.deg + 540) % 360) - 180) <= 22;
            return (
              <button
                key={dir.label}
                type="button"
                onClick={() =>
                  onChange({
                    ...weatherConfig,
                    enabled: true,
                    windDirectionDeg: dir.deg,
                  })
                }
                className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 border-sky-700 text-white font-semibold'
                    : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-sky-300'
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
          aria-label="Wind Vector Heading Degrees"
          onChange={(e: { target: { value: string } }) =>
            onChange({
              ...weatherConfig,
              enabled: true,
              windDirectionDeg: parseInt(e.target.value, 10),
            })
          }
          className="w-full accent-sky-600 cursor-pointer"
        />
      </div>

      {/* Rain Intensity Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <Droplets className="w-3.5 h-3.5 text-cyan-700" />
            <span>Rain Intensity</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-cyan-800">
            {weatherConfig.rainIntensityPct}% · {impact.rainLabel}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={weatherConfig.rainIntensityPct}
          aria-label="Simulated Rain Intensity Percent"
          onChange={(e: { target: { value: string } }) =>
            onChange({
              ...weatherConfig,
              enabled: true,
              rainIntensityPct: parseInt(e.target.value, 10),
            })
          }
          className="w-full accent-cyan-600 cursor-pointer"
        />
      </div>

      {/* Computed Pathfinding Efficiency Telemetry */}
      <div className="pt-3 border-t border-[#174D36]/12 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800">Fleet Pathfinding Efficiency</span>
          <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${effBadgeClass}`}>
            {impact.conditionLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <Gauge className="w-3 h-3 text-slate-500" />
              <span>Path Efficiency</span>
            </div>
            <div className={`text-base font-mono tabular-nums font-bold mt-0.5 ${effTextClass}`}>
              {impact.pathfindingEfficiencyPct}%
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide">Cruise Speed</div>
            <div className="text-base font-mono tabular-nums font-bold text-slate-800 mt-0.5">
              {Math.round(impact.speedMultiplier * 100)}%
              <span className="text-[11px] font-normal text-slate-500 ml-1">
                ({impact.speedMultiplier.toFixed(2)}×)
              </span>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <Radar className="w-3 h-3 text-cyan-700" />
              <span>LiDAR Reach</span>
            </div>
            <div className="text-sm font-mono tabular-nums font-semibold text-cyan-800 mt-0.5">
              {Math.round(impact.lidarRangeFactor * 100)}%
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide">Wind Drift / Slip</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
              +{impact.lateralSlipCm.toFixed(1)} cm
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide">Soil Traction</div>
            <div
              className={`text-sm font-mono tabular-nums font-semibold mt-0.5 ${
                impact.soilTractionPct >= 86
                  ? 'text-emerald-700'
                  : impact.soilTractionPct >= 72
                  ? 'text-amber-700'
                  : 'text-rose-700'
              }`}
            >
              {impact.soilTractionPct}% · {impact.slipRiskLabel}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F8FBF9] p-2">
            <div className="text-[10px] text-slate-500 uppercase tracking-wide">Soil Wetness / Drag</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
              {impact.effectiveMoisturePct}% · {impact.rollingDragFactor.toFixed(2)}×
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
