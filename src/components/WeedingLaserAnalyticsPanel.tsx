import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, TrendingUp, Zap } from 'lucide-react';
import {
  WeedingLaserAnalyticsSample,
  WeedingLaserAnalyticsSummary,
} from '../game/fleetNetworkSimulator';

interface WeedingLaserAnalyticsPanelProps {
  history: WeedingLaserAnalyticsSample[];
  summary: WeedingLaserAnalyticsSummary;
  weedingDeviceCount: number;
  estopActive: boolean;
  onTriggerLaserSweep: () => void;
  onArmAllLaser: () => void;
}

type SeriesFocusMode = 'dual' | 'efficiency' | 'energy';
type WindowRangeMode = 'recent' | 'all';

interface WeedingLaserTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: WeedingLaserAnalyticsSample }>;
}

const WeedingLaserChartTooltip: React.FC<WeedingLaserTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-[#174D36]/25 bg-[#0B1410] px-3 py-2.5 text-[11px] text-white shadow-lg space-y-1.5 min-w-[220px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">
          {pt.isLive ? 'Live Fleet Telemetry' : 'Historical Sample'}
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-emerald-300">Weeding Efficiency</span>
        <span className="text-right font-semibold text-white">
          {pt.weedingEfficiencyPct.toFixed(1)}%
        </span>
        <span className="text-amber-300">Total Laser Energy</span>
        <span className="text-right font-semibold text-amber-200">
          {pt.totalLaserEnergyWh.toFixed(2)} Wh
        </span>
        <span className="text-slate-300">Energy (SI)</span>
        <span className="text-right text-slate-200">{pt.totalLaserEnergyKj.toFixed(1)} kJ</span>
        <span className="text-slate-300">Weeds Cleared</span>
        <span className="text-right text-white">{pt.weedsClearedTotal}</span>
        <span className="text-slate-300">Instant Laser Draw</span>
        <span className="text-right text-slate-200">
          {pt.liveLaserPowerW.toFixed(1)} W ({pt.activeLaserUnits} firing)
        </span>
      </div>
    </div>
  );
};

export const WeedingLaserAnalyticsPanel: React.FC<WeedingLaserAnalyticsPanelProps> = ({
  history,
  summary,
  weedingDeviceCount,
  estopActive,
  onTriggerLaserSweep,
  onArmAllLaser,
}) => {
  const [seriesMode, setSeriesMode] = useState<SeriesFocusMode>('dual');
  const [windowMode, setWindowMode] = useState<WindowRangeMode>('all');

  const chartData = useMemo<WeedingLaserAnalyticsSample[]>(() => {
    if (windowMode === 'recent' && history.length > 12) {
      return history.slice(-12);
    }
    return history;
  }, [history, windowMode]);

  const energyDomain = useMemo<[number, number]>(() => {
    if (chartData.length === 0) return [0, 20];
    const minVal = Math.min(...chartData.map((d) => d.totalLaserEnergyWh));
    const maxVal = Math.max(...chartData.map((d) => d.totalLaserEnergyWh));
    const span = Math.max(0.5, maxVal - minVal);
    return [
      Number(Math.max(0, minVal - span * 0.14).toFixed(2)),
      Number((maxVal + span * 0.14).toFixed(2)),
    ];
  }, [chartData]);

  const showEfficiency = seriesMode === 'dual' || seriesMode === 'efficiency';
  const showEnergy = seriesMode === 'dual' || seriesMode === 'energy';
  const allWeedingOnLaser =
    weedingDeviceCount > 0 && summary.laserEquippedCount >= weedingDeviceCount;

  return (
    <section
      aria-label="Real-Time Weeding Efficiency and Total Laser Energy Expended Analytics"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4"
    >
      {/* Header & Interactive Analytics Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#174D36]/10">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Weeding Efficiency &amp; Total Laser Energy Expended
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            <span>Avg {summary.avgWeedingEfficiencyPct.toFixed(1)}% efficiency</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Peak {summary.peakWeedingEfficiencyPct.toFixed(1)}%</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>
              {summary.laserEquippedCount}/{weedingDeviceCount} rovers on 62W laser diode
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{summary.sampleCount} telemetry checkpoints</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Chart Metric Series"
            className="flex items-center gap-0.5 bg-[#F5F2E8] p-1 rounded-md text-xs"
          >
            {(
              [
                { id: 'dual', label: 'Dual Overlay' },
                { id: 'efficiency', label: 'Efficiency %' },
                { id: 'energy', label: 'Laser Wh' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeriesMode(opt.id)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  seriesMode === opt.id
                    ? 'bg-[#174D36] text-white'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Chart Time Window"
            className="flex items-center gap-0.5 bg-[#F5F2E8] p-1 rounded-md text-xs"
          >
            {(
              [
                { id: 'recent', label: 'Last 12' },
                { id: 'all', label: 'Full Timeline' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setWindowMode(opt.id)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  windowMode === opt.id
                    ? 'bg-white text-[#17211D] shadow-xs'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!allWeedingOnLaser && (
            <button
              type="button"
              onClick={onArmAllLaser}
              disabled={estopActive}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
              title="Switch all weeding rovers to 62W laser excision diodes"
            >
              <Flame className="w-3.5 h-3.5 text-amber-600" />
              <span>Arm All Laser</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTriggerLaserSweep}
            disabled={estopActive}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#174D36] hover:bg-[#1E6044] disabled:opacity-45 text-white cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            title="Execute a fleet-wide 62W diode laser excision sweep across crop sectors"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span>Trigger Pulse Sweep</span>
          </button>
        </div>
      </div>

      {/* Main Real-Time & Historical Dual-Axis Analytics Chart */}
      <div className="rounded-lg bg-[#FBF9F4] border border-[#174D36]/10 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-[#526457]">
            {showEfficiency && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#17211D]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#174D36]" aria-hidden="true" />
                Weeding Efficiency (%)
              </span>
            )}
            {showEnergy && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#17211D]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" aria-hidden="true" />
                Cumulative Laser Energy (Wh)
              </span>
            )}
          </div>
          <span className="text-[11px] font-mono text-[#526457] tabular-nums">
            Live sync 4 Hz · Sample interval 2.5s
          </span>
        </div>

        <div className="h-[268px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 14, left: -6, bottom: 2 }}>
              <defs>
                <linearGradient id="weedEffAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#174D36" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#174D36" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="laserEnergyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D97706" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#D97706" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#174D36" strokeOpacity={0.1} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: '#526457', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#174D36', strokeOpacity: 0.16 }}
                minTickGap={18}
              />
              {showEfficiency && (
                <YAxis
                  yAxisId="left"
                  domain={[0, 100]}
                  tick={{ fill: '#174D36', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
              )}
              {showEnergy && (
                <YAxis
                  yAxisId="right"
                  orientation={showEfficiency ? 'right' : 'left'}
                  domain={energyDomain}
                  tick={{ fill: '#B45309', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(1)}Wh`}
                />
              )}
              <Tooltip content={<WeedingLaserChartTooltip />} />
              {showEfficiency && (
                <ReferenceLine
                  yAxisId="left"
                  y={90}
                  stroke="#174D36"
                  strokeOpacity={0.35}
                  strokeDasharray="4 4"
                />
              )}
              {showEfficiency && (
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="weedingEfficiencyPct"
                  name="Weeding Efficiency %"
                  stroke="#174D36"
                  strokeWidth={2.4}
                  fill="url(#weedEffAreaGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: '#174D36', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              )}
              {showEnergy && seriesMode === 'energy' && (
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="totalLaserEnergyWh"
                  name="Total Laser Energy (Wh)"
                  stroke="#D97706"
                  strokeWidth={2.4}
                  fill="url(#laserEnergyAreaGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: '#D97706', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              )}
              {showEnergy && seriesMode === 'dual' && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="totalLaserEnergyWh"
                  name="Total Laser Energy (Wh)"
                  stroke="#D97706"
                  strokeWidth={2.4}
                  dot={false}
                  activeDot={{ r: 4, fill: '#D97706', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* KPI Telemetry Readout Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-md bg-[#FBF9F4] border border-[#174D36]/10 p-3 space-y-0.5">
          <div className="text-[#526457] font-medium">Live Weeding Efficiency</div>
          <div className="text-lg font-semibold text-[#174D36] font-mono tabular-nums">
            {summary.currentWeedingEfficiencyPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#526457] tabular-nums">
            Target ≥ 90.0% · Peak {summary.peakWeedingEfficiencyPct.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-md bg-[#FBF9F4] border border-[#174D36]/10 p-3 space-y-0.5">
          <div className="text-[#526457] font-medium">Total Laser Energy Expended</div>
          <div className="text-lg font-semibold text-amber-800 font-mono tabular-nums">
            {summary.totalLaserEnergyWh.toFixed(2)} Wh
          </div>
          <div className="text-[11px] text-[#526457] font-mono tabular-nums">
            {summary.totalLaserEnergyKj.toFixed(1)} kJ cumulative diode output
          </div>
        </div>

        <div className="rounded-md bg-[#FBF9F4] border border-[#174D36]/10 p-3 space-y-0.5">
          <div className="text-[#526457] font-medium">Laser Excision Yield</div>
          <div className="text-lg font-semibold text-[#17211D] font-mono tabular-nums">
            {summary.weedsPerWh.toFixed(1)} weeds/Wh
          </div>
          <div className="text-[11px] text-[#526457] tabular-nums">
            {summary.weedsClearedTotal} total weeds cleared
          </div>
        </div>

        <div className="rounded-md bg-[#FBF9F4] border border-[#174D36]/10 p-3 space-y-0.5">
          <div className="text-[#526457] font-medium">Active Diode Load</div>
          <div className="text-lg font-semibold text-[#17211D] font-mono tabular-nums">
            {summary.liveLaserPowerW.toFixed(1)} W
          </div>
          <div className="text-[11px] text-[#526457] tabular-nums">
            {summary.activeLaserUnits} firing · {summary.laserEquippedCount} armed
          </div>
        </div>
      </div>
    </section>
  );
};
