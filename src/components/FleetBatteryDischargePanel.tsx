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
import { BatteryCharging, Clock, Gauge } from 'lucide-react';
import {
  FleetBatteryDischargeSample,
  FleetBatteryDischargeSummary,
} from '../game/fleetNetworkSimulator';

interface FleetBatteryDischargePanelProps {
  history: FleetBatteryDischargeSample[];
  summary: FleetBatteryDischargeSummary;
  totalDevices: number;
  weedingDevices: number;
  surveillanceDevices: number;
  estopActive: boolean;
}

type FleetScope = 'all' | 'weeding' | 'surveillance';
type PlannedMissionMinutes = 60 | 90 | 120;

interface TooltipPayloadEntry {
  payload?: FleetBatteryDischargeSample;
}

const DischargeChartTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  scope: FleetScope;
}> = ({ active, payload, scope }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const activeRate =
    scope === 'weeding'
      ? pt.weedingDischargeRatePctPerHr
      : scope === 'surveillance'
      ? pt.surveillanceDischargeRatePctPerHr
      : pt.avgDischargeRatePctPerHr;

  return (
    <div className="rounded-lg border border-[#174D36]/20 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">
          {pt.isLive ? 'Live Fleet Sample' : 'Telemetry Checkpoint'}
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-emerald-300">
          {scope === 'all' ? 'Fleet Avg Burn' : scope === 'weeding' ? 'Weeding Burn' : 'Scout Burn'}
        </span>
        <span className="text-right font-semibold text-white">{activeRate.toFixed(1)} %/hr</span>
        <span className="text-slate-300">Weeding Rate</span>
        <span className="text-right text-slate-200">{pt.weedingDischargeRatePctPerHr.toFixed(1)} %/hr</span>
        <span className="text-slate-300">Surveillance Rate</span>
        <span className="text-right text-slate-200">{pt.surveillanceDischargeRatePctPerHr.toFixed(1)} %/hr</span>
        <span className="text-sky-300">Mean Battery SoC</span>
        <span className="text-right font-semibold text-sky-200">{pt.avgBatteryPct.toFixed(1)}%</span>
        <span className="text-slate-300">Avg Draw / Unit</span>
        <span className="text-right text-slate-200">{pt.avgPowerW.toFixed(1)} W</span>
        <span className="text-slate-300">Active / Dock</span>
        <span className="text-right text-slate-200">
          {pt.dischargingUnits} drain · {pt.rechargingUnits} chg
        </span>
      </div>
    </div>
  );
};

export const FleetBatteryDischargePanel: React.FC<FleetBatteryDischargePanelProps> = ({
  history,
  summary,
  totalDevices,
  weedingDevices,
  surveillanceDevices,
  estopActive,
}) => {
  const [scope, setScope] = useState<FleetScope>('all');
  const [plannedMinutes, setPlannedMinutes] = useState<PlannedMissionMinutes>(90);
  const [showSocOverlay, setShowSocOverlay] = useState<boolean>(true);
  const [lowBatteryThreshold, setLowBatteryThreshold] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_low_battery_threshold_v1');
      return raw ? Math.max(10, Math.min(50, Number(raw))) : 25;
    } catch {
      return 25;
    }
  });

  const handleThresholdChange = (val: number) => {
    const clamped = Math.max(10, Math.min(50, val));
    setLowBatteryThreshold(clamped);
    try {
      window.localStorage.setItem('agrirover_low_battery_threshold_v1', String(clamped));
    } catch {
      // Ignore storage errors
    }
  };

  const activeRatePctHr =
    scope === 'weeding'
      ? summary.weeding_discharge_rate_pct_hr
      : scope === 'surveillance'
      ? summary.surveillance_discharge_rate_pct_hr
      : summary.avg_discharge_rate_pct_hr;

  const rateKey =
    scope === 'weeding'
      ? 'weedingDischargeRatePctPerHr'
      : scope === 'surveillance'
      ? 'surveillanceDischargeRatePctPerHr'
      : 'avgDischargeRatePctPerHr';

  // Max safe discharge rate to complete planned mission window before hitting 22% hub-recall floor
  const usableSocPct = Math.max(0, summary.avg_battery_pct - 22);
  const budgetCeilingPctHr = Number(
    Math.max(4, usableSocPct / (plannedMinutes / 60)).toFixed(1)
  );
  const estimatedEnduranceMin =
    activeRatePctHr > 0.5
      ? Math.max(0, Math.round((usableSocPct / activeRatePctHr) * 60))
      : 999;

  const withinBudget = activeRatePctHr <= budgetCeilingPctHr;
  const maxHistoricalRate = useMemo(() => {
    if (history.length === 0) return 60;
    const peak = Math.max(
      ...history.map((h) => h[rateKey]),
      budgetCeilingPctHr
    );
    return Math.max(45, Math.ceil((peak + 8) / 10) * 10);
  }, [budgetCeilingPctHr, history, rateKey]);

  const meanPeriodRate = useMemo(() => {
    if (history.length === 0) return activeRatePctHr;
    const sum = history.reduce((acc, pt) => acc + pt[rateKey], 0);
    return Number((sum / history.length).toFixed(1));
  }, [activeRatePctHr, history, rateKey]);

  const scopeCount =
    scope === 'weeding'
      ? weedingDevices
      : scope === 'surveillance'
      ? surveillanceDevices
      : totalDevices;

  return (
    <section
      aria-label="Fleet Battery Discharge Rate Telemetry"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4"
    >
      {/* Header & Mission Planning Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#174D36]/10 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Fleet Battery Discharge Rate &amp; Endurance Planning
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            {scopeCount} active units · {summary.pack_capacity_wh.toFixed(1)} Wh 6S LiPo baseline
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Mean period burn {meanPeriodRate.toFixed(1)} %/hr</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span className={withinBudget ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {estopActive
                ? 'E-Stop latched (avionics standby draw)'
                : withinBudget
                ? `Within ${plannedMinutes}-min cycle budget`
                : `Exceeds ${plannedMinutes}-min cycle ceiling`}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Fleet Scope Selector */}
          <div
            role="group"
            aria-label="Filter discharge telemetry by robot role"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            {(
              [
                { id: 'all', label: `All Fleet (${totalDevices})` },
                { id: 'weeding', label: `Weeding (${weedingDevices})` },
                { id: 'surveillance', label: `Scouts (${surveillanceDevices})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  scope === opt.id
                    ? 'bg-white text-[#17211D] shadow-xs'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Planned Mission Window Selector */}
          <div
            role="group"
            aria-label="Planned mission window duration"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            {([60, 90, 120] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setPlannedMinutes(mins)}
                className={`px-2.5 py-1 rounded font-mono tabular-nums font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  plannedMinutes === mins
                    ? 'bg-[#174D36] text-white'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {mins}m Cycle
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-[#F5F2E8] px-2.5 py-1 rounded-md text-xs font-medium text-[#17211D]">
            <span className="text-[#526457]">Low Battery Alert:</span>
            <input
              type="number"
              min={10}
              max={50}
              value={lowBatteryThreshold}
              onChange={(e) => handleThresholdChange(Number(e.target.value))}
              className="w-12 px-1.5 py-0.5 rounded border border-[#174D36]/20 bg-white font-mono tabular-nums text-center text-xs"
            />
            <span className="text-[#526457]">%</span>
          </div>

          <button
            type="button"
            aria-pressed={showSocOverlay}
            onClick={() => setShowSocOverlay((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              showSocOverlay
                ? 'bg-sky-50 border-sky-300 text-sky-900'
                : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
            }`}
          >
            {showSocOverlay ? 'Hide SoC %' : 'Overlay SoC %'}
          </button>
        </div>
      </div>

      {/* 4-Column Mission Planning KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <div className="text-[11px] text-[#526457]">Current Fleet Burn Rate</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              withinBudget ? 'text-[#174D36]' : 'text-amber-700'
            }`}
          >
            {activeRatePctHr.toFixed(1)}
            <span className="text-xs font-normal text-[#526457] ml-1">%/hr</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            {summary.avg_power_w.toFixed(1)} W mean per unit
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">
            {plannedMinutes}-Min Cycle Budget Max
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#17211D] mt-0.5">
            {budgetCeilingPctHr.toFixed(1)}
            <span className="text-xs font-normal text-[#526457] ml-1">%/hr</span>
          </div>
          <div
            className={`text-[11px] font-medium mt-0.5 ${
              withinBudget ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {withinBudget
              ? `Margin +${(budgetCeilingPctHr - activeRatePctHr).toFixed(1)} %/hr`
              : `Over by ${(activeRatePctHr - budgetCeilingPctHr).toFixed(1)} %/hr`}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Est. Time to 22% Recall</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              estimatedEnduranceMin >= plannedMinutes
                ? 'text-emerald-700'
                : estimatedEnduranceMin >= 45
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {estimatedEnduranceMin >= 999 ? '∞' : estimatedEnduranceMin}
            {estimatedEnduranceMin < 999 && (
              <span className="text-xs font-normal text-[#526457] ml-1">min</span>
            )}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            Fleet SoC {summary.avg_battery_pct.toFixed(1)}% ({usableSocPct.toFixed(1)}% usable)
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Active vs Charging Bays</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#17211D] mt-0.5">
            {summary.discharging_units}
            <span className="text-xs font-normal text-[#526457] mx-1">/</span>
            {totalDevices}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-sky-700 mt-0.5">
            {summary.recharging_units} recharging at station
          </div>
        </div>
      </div>

      {/* Primary Recharts Discharge Rate Over Time Plot */}
      {history.length === 0 ? (
        <div className="h-56 rounded-md border border-dashed border-[#174D36]/20 bg-[#FBF9F4] flex items-center justify-center text-xs text-[#526457]">
          Collecting fleet discharge samples for mission planning…
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-60 w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2.5">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={history}
                margin={{ top: 10, right: showSocOverlay ? 10 : 16, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="fleetDischargeAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#174D36" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#174D36" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 10.5, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  yAxisId="rate"
                  domain={[0, maxHistoricalRate]}
                  tick={{ fontSize: 10.5, fill: '#174D36', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Number(v).toFixed(0)}%/h`}
                />
                {showSocOverlay && (
                  <YAxis
                    yAxisId="soc"
                    orientation="right"
                    domain={[15, 100]}
                    tick={{ fontSize: 10.5, fill: '#0284C7', fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                  />
                )}
                <Tooltip content={<DischargeChartTooltip scope={scope} />} />
                <ReferenceLine
                  yAxisId="rate"
                  y={budgetCeilingPctHr}
                  stroke="#D97706"
                  strokeDasharray="5 3"
                  strokeWidth={1.35}
                />
                <Area
                  yAxisId="rate"
                  type="monotone"
                  dataKey={rateKey}
                  name="Avg Discharge Rate (%/hr)"
                  stroke="#174D36"
                  strokeWidth={2.2}
                  fill="url(#fleetDischargeAreaFill)"
                  isAnimationActive={false}
                  dot={{ r: 2.2, fill: '#174D36', strokeWidth: 0 }}
                  activeDot={{ r: 4.5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                />
                {showSocOverlay && (
                  <Line
                    yAxisId="soc"
                    type="monotone"
                    dataKey="avgBatteryPct"
                    name="Fleet Mean Battery (%)"
                    stroke="#0284C7"
                    strokeWidth={1.75}
                    strokeDasharray="4 2"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#526457]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-[#174D36] inline-block" />
                Avg Discharge Rate (%/hr)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dashed border-amber-600 inline-block" />
                {plannedMinutes}-Min Cycle Budget Ceiling ({budgetCeilingPctHr.toFixed(1)} %/hr)
              </span>
              {showSocOverlay && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-sky-600 inline-block" />
                  Fleet Mean Battery SoC (%)
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-[#174D36]" />
                Weeding {summary.weeding_discharge_rate_pct_hr.toFixed(1)}%/hr
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-sky-700" />
                Scouts {summary.surveillance_discharge_rate_pct_hr.toFixed(1)}%/hr
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
