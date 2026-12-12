import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BatteryCharging, Clock, Gauge, Zap } from 'lucide-react';
import {
  BotRole,
  FleetBatteryDischargeSample,
  FleetBatteryDischargeSummary,
  FleetDigitalTwinSnapshot,
  PerRobotDischargeHistoryPoint,
} from '../game/fleetNetworkSimulator';

interface FleetBatteryDischargePanelProps {
  history: FleetBatteryDischargeSample[];
  perRobotHistory15m?: PerRobotDischargeHistoryPoint[];
  nodes?: FleetDigitalTwinSnapshot['nodes'];
  summary: FleetBatteryDischargeSummary;
  totalDevices: number;
  weedingDevices: number;
  surveillanceDevices: number;
  estopActive: boolean;
  autoRecharge?: FleetDigitalTwinSnapshot['auto_recharge'];
  lowBatteryWarningPct?: number;
  onLowBatteryWarningChange?: (pct: number) => void;
}

type RoleFilter15m = 'all' | BotRole;

const ROBOT_LINE_PALETTE = [
  '#174D36',
  '#0284C7',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#059669',
  '#0EA5E9',
  '#EA580C',
  '#0D9488',
  '#65A30D',
  '#DB2777',
  '#4F46E5',
];

interface PerRobotChartRow {
  id: string;
  timeLabel: string;
  minutesAgo: number;
  isLive?: boolean;
  socByBotId: Record<string, number>;
  [deviceId: string]: string | number | boolean | Record<string, number> | undefined;
}

interface PerRobotTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: PerRobotChartRow }>;
  bots: Array<{ deviceId: string; color: string }>;
  focusedBotId: string | null;
}

const PerRobot15mTooltip: React.FC<PerRobotTooltipProps> = ({
  active,
  payload,
  bots,
  focusedBotId,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const ranked = bots
    .map((b) => ({
      deviceId: b.deviceId,
      color: b.color,
      rate: Number(row[b.deviceId] ?? 0),
      soc: row.socByBotId?.[b.deviceId] ?? 0,
    }))
    .sort((a, b) => {
      if (focusedBotId && a.deviceId === focusedBotId) return -1;
      if (focusedBotId && b.deviceId === focusedBotId) return 1;
      return b.rate - a.rate;
    })
    .slice(0, 7);

  return (
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[225px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              row.isLive ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
          />
          <span>{row.isLive ? 'Live Discharge Snapshot' : `${row.minutesAgo}m Ago Sample`}</span>
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{row.timeLabel}</span>
      </div>
      <div className="space-y-0.5 font-mono tabular-nums">
        {ranked.map((entry) => (
          <div key={entry.deviceId} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span className={focusedBotId === entry.deviceId ? 'font-semibold text-white' : ''}>
                {entry.deviceId}
              </span>
            </span>
            <span className="text-right">
              <span className={entry.rate === 0 ? 'text-amber-300' : 'text-emerald-300 font-semibold'}>
                {entry.rate === 0 ? 'CHG 0.0' : entry.rate.toFixed(1)} %/h
              </span>
              <span className="text-slate-400 ml-1.5">({Math.round(entry.soc)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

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
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[228px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              pt.isLive ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
          />
          <span>{pt.isLive ? 'Live Fleet Sample' : 'Telemetry Checkpoint'}</span>
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
          <span>{scope === 'all' ? 'Fleet Avg Burn' : scope === 'weeding' ? 'Weeding Burn' : 'Scout Burn'}</span>
        </span>
        <span className="text-right font-semibold text-white">{activeRate.toFixed(1)} %/hr</span>
        <span className="text-slate-300 pl-3">Weeding Rate</span>
        <span className="text-right text-slate-200">{pt.weedingDischargeRatePctPerHr.toFixed(1)} %/hr</span>
        <span className="text-slate-300 pl-3">Surveillance Rate</span>
        <span className="text-right text-slate-200">{pt.surveillanceDischargeRatePctPerHr.toFixed(1)} %/hr</span>
        <span className="inline-flex items-center gap-1.5 text-sky-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
          <span>Mean Battery SoC</span>
        </span>
        <span className="text-right font-semibold text-sky-200">{pt.avgBatteryPct.toFixed(1)}%</span>
        <span className="text-slate-300 pl-3">Avg Draw / Unit</span>
        <span className="text-right text-slate-200">{pt.avgPowerW.toFixed(1)} W</span>
        <span className="text-slate-300 pl-3">Active / Dock</span>
        <span className="text-right text-slate-200">
          {pt.dischargingUnits} drain · {pt.rechargingUnits} chg
        </span>
      </div>
    </div>
  );
};

export const FleetBatteryDischargePanel: React.FC<FleetBatteryDischargePanelProps> = ({
  history,
  perRobotHistory15m = [],
  nodes = [],
  summary,
  totalDevices,
  weedingDevices,
  surveillanceDevices,
  estopActive,
  autoRecharge,
  lowBatteryWarningPct,
  onLowBatteryWarningChange,
}) => {
  const autoThresholdPct = autoRecharge?.threshold_pct ?? 15;
  const [scope, setScope] = useState<FleetScope>('all');
  const [roleFilter15m, setRoleFilter15m] = useState<RoleFilter15m>('all');
  const [focusedBotId, setFocusedBotId] = useState<string | null>(null);
  const [plannedMinutes, setPlannedMinutes] = useState<PlannedMissionMinutes>(90);
  const [showSocOverlay, setShowSocOverlay] = useState<boolean>(true);
  const [isAnimatingScope, setIsAnimatingScope] = useState<boolean>(false);
  const scopeAnimTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scopeAnimTimerRef.current !== null) window.clearTimeout(scopeAnimTimerRef.current);
    };
  }, []);

  const triggerScopeAnimation = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;
    if (scopeAnimTimerRef.current !== null) window.clearTimeout(scopeAnimTimerRef.current);
    setIsAnimatingScope(true);
    scopeAnimTimerRef.current = window.setTimeout(() => {
      setIsAnimatingScope(false);
    }, 480);
  };
  const [localLowBatteryThreshold, setLocalLowBatteryThreshold] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('agrirover_low_battery_threshold_v1');
      return raw ? Math.max(10, Math.min(55, Number(raw))) : 25;
    } catch {
      return 25;
    }
  });

  const lowBatteryThreshold = lowBatteryWarningPct ?? localLowBatteryThreshold;

  const handleThresholdChange = (val: number) => {
    if (Number.isNaN(val)) return;
    const clamped = Math.max(10, Math.min(55, Math.round(val)));
    setLocalLowBatteryThreshold(clamped);
    onLowBatteryWarningChange?.(clamped);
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

  const filteredPerRobotMeta = useMemo(() => {
    const matched =
      roleFilter15m === 'all' ? nodes : nodes.filter((n) => n.role === roleFilter15m);
    return matched.map((n, idx) => {
      const isCharging = Boolean(
        !estopActive && (n.payload.recharging || n.payload.state === 'CHARGING')
      );
      const isAutoRecharge = Boolean(!estopActive && n.payload.auto_recharge_triggered);
      const samples = perRobotHistory15m
        .map((pt) => pt.ratesByBotId[n.device_id])
        .filter((v): v is number => typeof v === 'number');
      const activeSamples = samples.filter((v) => v > 0.1);
      const meanRate15m =
        activeSamples.length > 0
          ? Number((activeSamples.reduce((a, b) => a + b, 0) / activeSamples.length).toFixed(1))
          : 0;
      const currentRate =
        perRobotHistory15m.length > 0
          ? Number(
              (perRobotHistory15m[perRobotHistory15m.length - 1].ratesByBotId[n.device_id] ?? 0).toFixed(
                1
              )
            )
          : 0;
      const socPct = n.payload.battery_pct;
      const usableToAlert = Math.max(0, socPct - lowBatteryThreshold);
      const estMinToAlert = isCharging
        ? Number.POSITIVE_INFINITY
        : socPct <= lowBatteryThreshold
        ? 0
        : meanRate15m > 0.5
        ? Math.round((usableToAlert / meanRate15m) * 60)
        : 999;

      return {
        deviceId: n.device_id,
        role: n.role,
        color: ROBOT_LINE_PALETTE[idx % ROBOT_LINE_PALETTE.length],
        socPct,
        isCharging,
        isAutoRecharge,
        meanRate15m,
        currentRate,
        estMinToAlert,
      };
    });
  }, [estopActive, lowBatteryThreshold, nodes, perRobotHistory15m, roleFilter15m]);

  const sortedForecastBots = useMemo(() => {
    return [...filteredPerRobotMeta].sort((a, b) => {
      if (a.isCharging !== b.isCharging) return a.isCharging ? 1 : -1;
      return a.estMinToAlert - b.estMinToAlert;
    });
  }, [filteredPerRobotMeta]);

  const perRobotChartData = useMemo<PerRobotChartRow[]>(() => {
    return perRobotHistory15m.map((pt) => {
      const row: PerRobotChartRow = {
        id: pt.id,
        timeLabel: pt.timeLabel,
        minutesAgo: pt.minutesAgo,
        isLive: pt.isLive,
        socByBotId: pt.socByBotId,
      };
      for (const bot of filteredPerRobotMeta) {
        row[bot.deviceId] = pt.ratesByBotId[bot.deviceId] ?? 0;
      }
      return row;
    });
  }, [filteredPerRobotMeta, perRobotHistory15m]);

  const maxPerRobotRate = useMemo(() => {
    let maxVal = 40;
    for (const row of perRobotChartData) {
      for (const bot of filteredPerRobotMeta) {
        const val = Number(row[bot.deviceId] ?? 0);
        if (val > maxVal) maxVal = val;
      }
    }
    return Math.ceil((maxVal + 6) / 10) * 10;
  }, [filteredPerRobotMeta, perRobotChartData]);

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
                onClick={() => {
                  if (opt.id !== scope) triggerScopeAnimation();
                  setScope(opt.id);
                }}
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
              max={55}
              value={lowBatteryThreshold}
              onChange={(e) => handleThresholdChange(Number(e.target.value))}
              className="w-12 px-1.5 py-0.5 rounded border border-[#174D36]/20 bg-white font-mono tabular-nums text-center text-xs"
            />
            <span className="text-[#526457]">%</span>
          </div>

          <button
            type="button"
            aria-pressed={showSocOverlay}
            onClick={() => {
              triggerScopeAnimation();
              setShowSocOverlay((v) => !v);
            }}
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
                    <stop offset="0%" stopColor="#174D36" stopOpacity={0.36} />
                    <stop offset="48%" stopColor="#1E6B4B" stopOpacity={0.16} />
                    <stop offset="85%" stopColor="#5DAA57" stopOpacity={0.04} />
                    <stop offset="100%" stopColor="#5DAA57" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="fleetDischargeSocFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284C7" stopOpacity={0.16} />
                    <stop offset="65%" stopColor="#38BDF8" stopOpacity={0.04} />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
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
                <Tooltip
                  content={<DischargeChartTooltip scope={scope} />}
                  isAnimationActive={true}
                  animationDuration={180}
                  animationEasing="ease-out"
                  cursor={{
                    stroke: 'rgba(23, 77, 54, 0.34)',
                    strokeWidth: 1.5,
                    strokeDasharray: '4 3',
                  }}
                  wrapperStyle={{
                    transition:
                      'transform 160ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease-out',
                    pointerEvents: 'none',
                    zIndex: 30,
                  }}
                />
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
                  strokeWidth={2.25}
                  fill="url(#fleetDischargeAreaFill)"
                  isAnimationActive={isAnimatingScope}
                  animationBegin={0}
                  animationDuration={400}
                  animationEasing="ease-out"
                  dot={{ r: 2.2, fill: '#174D36', strokeWidth: 0 }}
                  activeDot={{ r: 4.5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                />
                {showSocOverlay && (
                  <>
                    <ReferenceLine
                      yAxisId="soc"
                      y={autoThresholdPct}
                      stroke="#DC2626"
                      strokeDasharray="3 3"
                      strokeWidth={1.1}
                    />
                    <Area
                      yAxisId="soc"
                      type="monotone"
                      dataKey="avgBatteryPct"
                      name="Fleet Mean Battery (%)"
                      stroke="#0284C7"
                      strokeWidth={1.75}
                      strokeDasharray="4 2"
                      fill="url(#fleetDischargeSocFill)"
                      dot={false}
                      activeDot={{ r: 4, fill: '#0284C7', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                      isAnimationActive={isAnimatingScope}
                      animationBegin={0}
                      animationDuration={400}
                      animationEasing="ease-out"
                    />
                  </>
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
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 border-t-2 border-dashed border-sky-600 inline-block" />
                    Fleet Mean Battery SoC (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 border-t-2 border-dashed border-rose-600 inline-block" />
                    Auto-Recharge Floor ({autoThresholdPct}%)
                  </span>
                </>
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

      {/* Per-Robot 15-Minute Historical Discharge Rate Recharts LineChart & Charging Forecast */}
      {perRobotChartData.length > 0 && filteredPerRobotMeta.length > 0 && (
        <div className="pt-4 border-t border-[#174D36]/12 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#17211D]">
                Per-Robot Historical Discharge Rate (Last 15 Minutes)
              </h3>
              <p className="text-[11px] text-[#526457] tabular-nums">
                Individual unit drain trajectories (%/hr) over 15 min ·{' '}
                {focusedBotId
                  ? `Isolating ${focusedBotId} (click again to reset)`
                  : `Showing ${filteredPerRobotMeta.length} robots · click a unit row to highlight its curve`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Filter 15-minute per-robot discharge chart by role"
                className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: 'all', label: `All (${nodes.length})` },
                    { id: 'weeding', label: 'Weeding' },
                    { id: 'surveillance', label: 'Scouts' },
                    { id: 'pest_control', label: 'Pest' },
                    { id: 'water_feeder', label: 'Water' },
                    { id: 'transport', label: 'Cargo' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRoleFilter15m(opt.id);
                      setFocusedBotId(null);
                    }}
                    className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      roleFilter15m === opt.id
                        ? 'bg-white text-[#17211D] shadow-xs'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {focusedBotId && (
                <button
                  type="button"
                  onClick={() => setFocusedBotId(null)}
                  className="px-2 py-1 rounded border border-[#174D36]/15 bg-[#FAFDFB] text-[11px] font-medium text-[#174D36] hover:bg-emerald-50 cursor-pointer"
                >
                  Show All Lines
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 h-64 rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2.5">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={perRobotChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                    tickLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    domain={[0, maxPerRobotRate]}
                    tick={{ fontSize: 10, fill: '#174D36', fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%/h`}
                  />
                  <Tooltip
                    isAnimationActive={true}
                    animationDuration={180}
                    animationEasing="ease-out"
                    cursor={{
                      stroke: 'rgba(23, 77, 54, 0.34)',
                      strokeWidth: 1.5,
                      strokeDasharray: '4 3',
                    }}
                    wrapperStyle={{
                      transition:
                        'transform 160ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease-out',
                      pointerEvents: 'none',
                      zIndex: 30,
                    }}
                    content={
                      <PerRobot15mTooltip
                        bots={filteredPerRobotMeta}
                        focusedBotId={focusedBotId}
                      />
                    }
                  />
                  {filteredPerRobotMeta.map((bot) => {
                    const isFocused = focusedBotId === bot.deviceId;
                    const dimmed = focusedBotId !== null && !isFocused;
                    return (
                      <Line
                        key={bot.deviceId}
                        type="monotone"
                        dataKey={bot.deviceId}
                        name={bot.deviceId}
                        stroke={bot.color}
                        strokeWidth={isFocused ? 2.6 : dimmed ? 1.0 : 1.65}
                        strokeOpacity={dimmed ? 0.16 : 0.9}
                        dot={false}
                        activeDot={{ r: 3.5, stroke: '#FFFFFF', strokeWidth: 1 }}
                        isAnimationActive={false}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Per-Robot Charging Needs Forecast Ledger */}
            <div className="lg:col-span-5 rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden flex flex-col">
              <div className="px-3 py-2 border-b border-[#174D36]/10 bg-[#F2F6F3] flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#17211D]">
                  Charging Needs Forecast ({lowBatteryThreshold}% threshold)
                </span>
                <span className="text-[#526457]">Sorted soonest</span>
              </div>
              <div className="max-h-56 overflow-y-auto flex-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#FAFDFB] border-b border-[#174D36]/10 text-[10.5px] text-[#526457]">
                    <tr>
                      <th className="py-1.5 px-2.5 font-semibold">Robot</th>
                      <th className="py-1.5 px-2 font-semibold">Status</th>
                      <th className="py-1.5 px-2 font-semibold text-right">SoC</th>
                      <th className="py-1.5 px-2 font-semibold text-right">15m Avg</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">To Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                    {sortedForecastBots.map((bot) => {
                      const isFocused = focusedBotId === bot.deviceId;
                      return (
                        <tr
                          key={bot.deviceId}
                          onClick={() =>
                            setFocusedBotId((prev) =>
                              prev === bot.deviceId ? null : bot.deviceId
                            )
                          }
                          className={`cursor-pointer transition-colors ${
                            isFocused ? 'bg-emerald-50 text-slate-900' : 'hover:bg-white text-slate-700'
                          }`}
                        >
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: bot.color }}
                              />
                              {bot.deviceId}
                            </span>
                          </td>
                          <td className="py-1.5 px-2 font-sans text-[11px]">
                            {bot.isAutoRecharge ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                                <Zap className="w-3 h-3 text-rose-500 fill-rose-400 shrink-0" />
                                Auto &lt;{autoThresholdPct}%
                              </span>
                            ) : bot.isCharging ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <Zap className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />
                                Charging
                              </span>
                            ) : (
                              <span className="font-medium text-emerald-700">Active</span>
                            )}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-medium ${
                              bot.socPct <= lowBatteryThreshold
                                ? 'text-rose-700'
                                : bot.socPct <= lowBatteryThreshold + 15
                                ? 'text-amber-700'
                                : 'text-slate-800'
                            }`}
                          >
                            {Math.round(bot.socPct)}%
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-700">
                            {bot.meanRate15m.toFixed(1)}%/h
                          </td>
                          <td
                            className={`py-1.5 px-2.5 text-right font-semibold ${
                              bot.isCharging
                                ? 'text-amber-700'
                                : bot.estMinToAlert <= 20
                                ? 'text-rose-700'
                                : bot.estMinToAlert <= 45
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {bot.isCharging
                              ? 'Docked'
                              : bot.estMinToAlert === 0
                              ? 'Alerting'
                              : bot.estMinToAlert >= 999
                              ? '—'
                              : `${bot.estMinToAlert}m`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
