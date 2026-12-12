import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Clock, Pause, Play, Zap } from 'lucide-react';
import {
  FleetBatteryDischargeSample,
  FleetBatteryDischargeSummary,
} from '../game/fleetNetworkSimulator';

interface FleetPowerConsumptionTrendPanelProps {
  history: FleetBatteryDischargeSample[];
  summary: FleetBatteryDischargeSummary;
  autoRechargeThresholdPct: number;
  totalDevices: number;
  estopActive: boolean;
}

type TrendChartMode = 'power_split' | 'power_vs_soc' | 'cumulative_wh';
type TrendWindowMode = '1h' | '6h' | '24h';

const WINDOW_OPTIONS: ReadonlyArray<{
  id: TrendWindowMode;
  label: string;
  cadenceLabel: string;
  spanLabel: string;
}> = [
  { id: '1h', label: '1h', cadenceLabel: '2.5m cadence', spanLabel: 'Last 1 Hour' },
  { id: '6h', label: '6h', cadenceLabel: '15m cadence', spanLabel: 'Last 6 Hours' },
  { id: '24h', label: '24h', cadenceLabel: '1h cadence', spanLabel: 'Last 24 Hours' },
];

const CHART_MODE_OPTIONS: ReadonlyArray<{ id: TrendChartMode; label: string }> = [
  { id: 'power_split', label: 'Subsystem Load (W)' },
  { id: 'power_vs_soc', label: 'Power vs SoC (%)' },
  { id: 'cumulative_wh', label: 'Cumulative Energy (Wh)' },
];

interface PowerTooltipPayloadItem {
  payload?: FleetBatteryDischargeSample;
}

function formatClockHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatEnergyValue(wh: number): string {
  if (wh >= 1000) {
    return `${(wh / 1000).toFixed(2)} kWh`;
  }
  return `${wh.toFixed(1)} Wh`;
}

function buildHorizonDischargeSeries(
  source: FleetBatteryDischargeSample[],
  windowMode: TrendWindowMode
): FleetBatteryDischargeSample[] {
  if (source.length === 0) return [];

  const latest = source[source.length - 1];
  const anchorFirst = source[0];
  const now = new Date();
  const totalBots = Math.max(1, latest.dischargingUnits + latest.rechargingUnits);

  const baseWeedW = Math.max(140, latest.weedingPowerW || 380);
  const baseSupportW = Math.max(80, latest.supportPowerW || 220);

  if (windowMode === '1h') {
    // 24 evenly distributed vertices: first 12 cover -60m..-25m, last 12 sample live active history up to Live
    const prePoints: FleetBatteryDischargeSample[] = [];
    const preCount = 12;
    const preEnergyStepHr = 3 / 60;
    const estPreEnergyWh = (anchorFirst.totalFleetPowerW || 550) * (35 / 60) * 0.18;
    let runningWh = Math.max(1.2, anchorFirst.cumulativeEnergyWh - estPreEnergyWh);

    for (let i = 0; i < preCount; i++) {
      const minsAgo = 60 - i * 3;
      const ts = new Date(now.getTime() - minsAgo * 60_000);
      const t = i / (preCount - 1);
      const wave = 0.86 + 0.14 * Math.sin(i * 0.72) + 0.06 * Math.cos(i * 1.1);
      const weedW = Number(
        (anchorFirst.weedingPowerW * wave * (0.94 + 0.06 * t)).toFixed(1)
      );
      const supportW = Number(
        (anchorFirst.supportPowerW * (0.92 + 0.09 * Math.cos(i * 0.55))).toFixed(1)
      );
      const totalW = Number((weedW + supportW).toFixed(1));
      const avgPowerW = Number((totalW / totalBots).toFixed(1));
      const ratePctHr = Number(((avgPowerW / 115.4) * 100).toFixed(1));
      const socBoost = (1 - t) * 7.8;
      runningWh = Math.min(anchorFirst.cumulativeEnergyWh, runningWh + totalW * preEnergyStepHr * 0.18);

      prePoints.push({
        id: `h1-pre-${i}`,
        timeLabel: formatClockHHMM(ts),
        simSeconds: -minsAgo * 60,
        avgDischargeRatePctPerHr: ratePctHr,
        weedingDischargeRatePctPerHr: Number((ratePctHr * 1.12).toFixed(1)),
        surveillanceDischargeRatePctPerHr: Number((ratePctHr * 0.78).toFixed(1)),
        avgBatteryPct: Number(Math.min(99.5, anchorFirst.avgBatteryPct + socBoost).toFixed(1)),
        avgPowerW,
        totalFleetPowerW: totalW,
        weedingPowerW: weedW,
        supportPowerW: supportW,
        cumulativeEnergyWh: Number(runningWh.toFixed(1)),
        dischargingUnits: anchorFirst.dischargingUnits,
        rechargingUnits: anchorFirst.rechargingUnits,
        isLive: false,
      });
    }

    const tailCount = 12;
    const tailPoints: FleetBatteryDischargeSample[] = [];
    for (let i = 0; i < tailCount; i++) {
      if (i === tailCount - 1) {
        tailPoints.push(latest);
      } else {
        const idx = Math.min(
          source.length - 1,
          Math.round((i / (tailCount - 1)) * (source.length - 1))
        );
        tailPoints.push(source[idx]);
      }
    }

    return [...prePoints, ...tailPoints];
  }

  // 6h (15m cadence, 24 points) or 24h (1h cadence, 24 points)
  const totalSlots = 24;
  const stepMinutes = windowMode === '6h' ? 15 : 60;
  const stepHr = stepMinutes / 60;

  const rawPoints: Array<{
    ts: Date;
    minsAgo: number;
    weedW: number;
    supportW: number;
    totalW: number;
    socPct: number;
    discharging: number;
    recharging: number;
  }> = [];

  for (let i = 0; i < totalSlots; i++) {
    const minsAgo = (totalSlots - 1 - i) * stepMinutes;
    const ts = new Date(now.getTime() - minsAgo * 60_000);
    const progress = i / (totalSlots - 1);

    if (i === totalSlots - 1) {
      rawPoints.push({
        ts,
        minsAgo: 0,
        weedW: latest.weedingPowerW,
        supportW: latest.supportPowerW,
        totalW: latest.totalFleetPowerW,
        socPct: latest.avgBatteryPct,
        discharging: latest.dischargingUnits,
        recharging: latest.rechargingUnits,
      });
      continue;
    }

    let dutyFactor = 1;
    let socWave = 0;
    let extraRecharging = 0;

    if (windowMode === '6h') {
      // 6-hour cyclic field sweep + mid-window charging rotation
      const cyclePhase = Math.sin(progress * Math.PI * 3.1 - 0.4);
      const rechargeDip = Math.exp(-Math.pow((progress - 0.56) / 0.12, 2));
      dutyFactor = 0.88 + 0.22 * cyclePhase - 0.24 * rechargeDip;
      socWave = 9.5 * Math.cos(progress * Math.PI * 2.4) + 11.5 * rechargeDip;
      extraRecharging = rechargeDip > 0.45 ? 3 : cyclePhase < -0.5 ? 2 : 0;
    } else {
      // 24-hour diurnal farm telemetry curve based on local hour of day
      const hour = ts.getHours() + ts.getMinutes() / 60;
      const isNight = hour < 6 || hour >= 20;
      const solarPeak = Math.exp(-Math.pow((hour - 13.5) / 4.2, 2));
      const dawnRamp = Math.exp(-Math.pow((hour - 7.5) / 1.8, 2));
      dutyFactor = isNight
        ? 0.36 + 0.08 * Math.sin(hour * 0.8)
        : 0.62 + 0.52 * solarPeak + 0.22 * dawnRamp;
      socWave = isNight
        ? 14 + 4 * Math.sin(hour * 0.5)
        : 4 - 11 * solarPeak + 4 * Math.cos(hour * 0.9);
      extraRecharging = isNight ? Math.round(totalBots * 0.35) : solarPeak > 0.7 ? 2 : 1;
    }

    // Smoothly blend last 2 steps toward current live operational baseline
    const tailBlend = Math.pow(progress, 4);
    const weedRaw = baseWeedW * Math.max(0.28, dutyFactor * (0.95 + 0.08 * Math.sin(i * 1.1)));
    const supportRaw = baseSupportW * Math.max(0.45, 0.72 + 0.34 * dutyFactor);
    const weedW = Number((weedRaw * (1 - tailBlend * 0.35) + latest.weedingPowerW * (tailBlend * 0.35)).toFixed(1));
    const supportW = Number(
      (supportRaw * (1 - tailBlend * 0.35) + latest.supportPowerW * (tailBlend * 0.35)).toFixed(1)
    );
    const totalW = Number((weedW + supportW).toFixed(1));
    const socPct = Number(
      Math.max(24, Math.min(98.5, latest.avgBatteryPct + socWave * (1 - tailBlend * 0.85))).toFixed(1)
    );
    const recharging = Math.min(totalBots - 2, Math.max(latest.rechargingUnits, extraRecharging));
    const discharging = Math.max(1, totalBots - recharging);

    rawPoints.push({
      ts,
      minsAgo,
      weedW,
      supportW,
      totalW,
      socPct,
      discharging,
      recharging,
    });
  }

  let cumulativeWh = Math.max(18, latest.cumulativeEnergyWh * 0.35);
  return rawPoints.map((pt, idx) => {
    const isLast = idx === rawPoints.length - 1;
    if (idx > 0) {
      cumulativeWh += pt.totalW * stepHr * 0.42;
    }
    const avgPowerW = Number((pt.totalW / totalBots).toFixed(1));
    const avgRate = isLast
      ? latest.avgDischargeRatePctPerHr
      : Number(((avgPowerW / 115.4) * 100).toFixed(1));

    return {
      id: `${windowMode}-pt-${idx}`,
      timeLabel: isLast ? latest.timeLabel : formatClockHHMM(pt.ts),
      simSeconds: -pt.minsAgo * 60,
      avgDischargeRatePctPerHr: avgRate,
      weedingDischargeRatePctPerHr: isLast
        ? latest.weedingDischargeRatePctPerHr
        : Number(((pt.weedW / Math.max(1, pt.discharging * 0.55) / 115.4) * 100).toFixed(1)),
      surveillanceDischargeRatePctPerHr: isLast
        ? latest.surveillanceDischargeRatePctPerHr
        : Number((avgRate * 0.76).toFixed(1)),
      avgBatteryPct: pt.socPct,
      avgPowerW: isLast ? latest.avgPowerW : avgPowerW,
      totalFleetPowerW: pt.totalW,
      weedingPowerW: pt.weedW,
      supportPowerW: pt.supportW,
      cumulativeEnergyWh: Number(
        Math.max(latest.cumulativeEnergyWh, cumulativeWh).toFixed(1)
      ),
      dischargingUnits: pt.discharging,
      rechargingUnits: pt.recharging,
      isLive: isLast ? latest.isLive : false,
    };
  });
}

const PowerTrendTooltip: React.FC<{
  active?: boolean;
  payload?: PowerTooltipPayloadItem[];
  windowMode: TrendWindowMode;
}> = ({ active, payload, windowMode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[232px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              pt.isLive ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
          />
          <span>{pt.isLive ? 'Live Telemetry' : `${windowMode.toUpperCase()} Archive Sample`}</span>
        </span>
        <span className="font-mono text-slate-300 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
          <span>Total Fleet Draw</span>
        </span>
        <span className="text-right font-semibold text-emerald-300">
          {pt.totalFleetPowerW.toFixed(0)} W
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FBBF24]" />
          <span>Weeding Sub-Fleet</span>
        </span>
        <span className="text-right text-amber-300">{pt.weedingPowerW.toFixed(0)} W</span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
          <span>Support Sub-Fleet</span>
        </span>
        <span className="text-right text-sky-300">{pt.supportPowerW.toFixed(0)} W</span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF]" />
          <span>Cumulative Energy</span>
        </span>
        <span className="text-right text-teal-300">{formatEnergyValue(pt.cumulativeEnergyWh)}</span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
          <span>Mean Fleet SoC</span>
        </span>
        <span className="text-right text-white">{pt.avgBatteryPct.toFixed(1)}%</span>
        <span className="text-slate-300 pl-3">Discharge Rate</span>
        <span className="text-right text-rose-300">
          -{pt.avgDischargeRatePctPerHr.toFixed(1)} %/hr
        </span>
        <span className="text-slate-300 pl-3">Active / Docked</span>
        <span className="text-right text-slate-200">
          {pt.dischargingUnits} / {pt.rechargingUnits}
        </span>
      </div>
    </div>
  );
};

export const FleetPowerConsumptionTrendPanel: React.FC<FleetPowerConsumptionTrendPanelProps> = ({
  history,
  summary,
  autoRechargeThresholdPct,
  totalDevices,
  estopActive,
}) => {
  const [chartMode, setChartMode] = useState<TrendChartMode>('power_split');
  const [windowMode, setWindowMode] = useState<TrendWindowMode>('1h');
  const [renderedChartMode, setRenderedChartMode] = useState<TrendChartMode>('power_split');
  const [renderedWindowMode, setRenderedWindowMode] = useState<TrendWindowMode>('1h');
  const [frozenHistory, setFrozenHistory] = useState<FleetBatteryDischargeSample[] | null>(null);
  const [isAnimatingTransition, setIsAnimatingTransition] = useState<boolean>(false);
  const [isChartFadingOut, setIsChartFadingOut] = useState<boolean>(false);

  const fadeSwapTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fadeSwapTimerRef.current !== null) window.clearTimeout(fadeSwapTimerRef.current);
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const scheduleFadeTransition = (
    nextWindow: TrendWindowMode,
    nextChartMode: TrendChartMode
  ) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (fadeSwapTimerRef.current !== null) window.clearTimeout(fadeSwapTimerRef.current);
    if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);

    if (prefersReducedMotion) {
      setRenderedWindowMode(nextWindow);
      setRenderedChartMode(nextChartMode);
      setIsChartFadingOut(false);
      setIsAnimatingTransition(false);
      return;
    }

    setIsChartFadingOut(true);

    fadeSwapTimerRef.current = window.setTimeout(() => {
      setRenderedWindowMode(nextWindow);
      setRenderedChartMode(nextChartMode);
      setIsAnimatingTransition(true);
      setIsChartFadingOut(false);

      animTimerRef.current = window.setTimeout(() => {
        setIsAnimatingTransition(false);
      }, 460);
    }, 150);
  };

  const handleSelectWindow = (nextWindow: TrendWindowMode) => {
    if (nextWindow === windowMode) return;
    setWindowMode(nextWindow);
    scheduleFadeTransition(nextWindow, chartMode);
  };

  const handleSelectChartMode = (nextMode: TrendChartMode) => {
    if (nextMode === chartMode) return;
    setChartMode(nextMode);
    scheduleFadeTransition(windowMode, nextMode);
  };

  const activeSource = frozenHistory ?? history;

  const chartData = useMemo<FleetBatteryDischargeSample[]>(
    () => buildHorizonDischargeSeries(activeSource, renderedWindowMode),
    [activeSource, renderedWindowMode]
  );

  const stats = useMemo(() => {
    if (chartData.length === 0) {
      return {
        latestPowerW: 0,
        latestWeedingW: 0,
        latestSupportW: 0,
        meanPowerW: 0,
        peakPowerW: 0,
        latestEnergyWh: 0,
        windowEnergyDeltaWh: 0,
        latestSocPct: summary.avg_battery_pct,
        latestRatePctHr: summary.avg_discharge_rate_pct_hr,
      };
    }
    const latest = chartData[chartData.length - 1];
    const first = chartData[0];
    const sumPower = chartData.reduce((acc, d) => acc + d.totalFleetPowerW, 0);
    const peakPowerW = chartData.reduce((mx, d) => Math.max(mx, d.totalFleetPowerW), 0);

    return {
      latestPowerW: latest.totalFleetPowerW,
      latestWeedingW: latest.weedingPowerW,
      latestSupportW: latest.supportPowerW,
      meanPowerW: Number((sumPower / chartData.length).toFixed(1)),
      peakPowerW: Number(peakPowerW.toFixed(1)),
      latestEnergyWh: latest.cumulativeEnergyWh,
      windowEnergyDeltaWh: Number(
        Math.max(0, latest.cumulativeEnergyWh - first.cumulativeEnergyWh).toFixed(1)
      ),
      latestSocPct: latest.avgBatteryPct,
      latestRatePctHr: latest.avgDischargeRatePctPerHr,
    };
  }, [chartData, summary.avg_battery_pct, summary.avg_discharge_rate_pct_hr]);

  const handleToggleFreeze = () => {
    if (frozenHistory) {
      setFrozenHistory(null);
      scheduleFadeTransition(windowMode, chartMode);
    } else {
      setFrozenHistory(history.map((item) => ({ ...item })));
    }
  };

  const activeWindowMeta =
    WINDOW_OPTIONS.find((opt) => opt.id === windowMode) ?? WINDOW_OPTIONS[0];
  const activeWindowIndex = Math.max(
    0,
    WINDOW_OPTIONS.findIndex((opt) => opt.id === windowMode)
  );
  const activeChartModeIndex = Math.max(
    0,
    CHART_MODE_OPTIONS.findIndex((opt) => opt.id === chartMode)
  );

  return (
    <section
      aria-label="Historical Fleet Power Consumption and Battery Discharge Trend"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-[#174D36]/10 pb-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Zap className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Historical Fleet Power Consumption &amp; Discharge Trend
            </h2>
            <span
              className={`text-xs font-mono font-semibold tabular-nums transition-colors duration-200 ${
                estopActive
                  ? 'text-rose-700'
                  : frozenHistory
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {estopActive
                ? '■ E-Stop Idle'
                : frozenHistory
                ? '❚❚ Snapshot Frozen'
                : '● Live 2.5s Stream'}
            </span>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            <span>{activeWindowMeta.spanLabel}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{activeWindowMeta.cadenceLabel}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{totalDevices} units ({summary.pack_capacity_wh} Wh/unit)</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Metric View Switcher with Smooth Sliding Thumb */}
          <div
            role="group"
            aria-label="Power trend chart mode"
            className="relative grid grid-cols-3 rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
              style={{
                width: 'calc((100% - 4px) / 3)',
                transform: `translateX(${activeChartModeIndex * 100}%)`,
              }}
            />
            {CHART_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={chartMode === opt.id}
                onClick={() => handleSelectChartMode(opt.id)}
                className={`relative z-10 px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors duration-200 text-center ${
                  chartMode === opt.id
                    ? 'text-[#17211D]'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Time Horizon Switcher (1h / 6h / 24h) with Smooth Sliding Indicator */}
          <div
            role="group"
            aria-label="Battery discharge trend time window"
            className="relative grid grid-cols-3 rounded-md bg-[#F5F2E8] p-0.5 text-[11px] min-w-[144px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded bg-[#174D36] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
              style={{
                width: 'calc((100% - 4px) / 3)',
                transform: `translateX(${activeWindowIndex * 100}%)`,
              }}
            />
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={windowMode === opt.id}
                onClick={() => handleSelectWindow(opt.id)}
                className={`relative z-10 px-2.5 py-1 rounded font-mono font-semibold cursor-pointer whitespace-nowrap transition-colors duration-200 text-center ${
                  windowMode === opt.id
                    ? 'text-white'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Freeze / Live Toggle */}
          <button
            type="button"
            onClick={handleToggleFreeze}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors duration-200 ${
              frozenHistory
                ? 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#1E6044]'
                : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#17211D] hover:bg-[#EAE5D5]'
            }`}
          >
            {frozenHistory ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Resume Stream</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#174D36]" />
                <span>Freeze Window</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div
        className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 transition-opacity duration-150 ease-out motion-reduce:transition-none ${
          isChartFadingOut ? 'opacity-45' : 'opacity-100'
        }`}
      >
        <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
          <div className="text-[11px] font-medium text-[#526457]">Active Fleet Draw</div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-[#17211D] tabular-nums">
            {stats.latestPowerW.toFixed(0)} W
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums">
            Weed {stats.latestWeedingW.toFixed(0)} W · Support {stats.latestSupportW.toFixed(0)} W
          </div>
        </div>

        <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
          <div className="text-[11px] font-medium text-[#526457]">
            {renderedWindowMode.toUpperCase()} Peak / Mean Draw
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-[#17211D] tabular-nums">
            {stats.peakPowerW.toFixed(0)} / {stats.meanPowerW.toFixed(0)} W
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums">
            Avg {summary.avg_power_w.toFixed(1)} W per rover
          </div>
        </div>

        <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
          <div className="text-[11px] font-medium text-[#526457]">
            {renderedWindowMode.toUpperCase()} Cumulative Energy
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-[#17211D] tabular-nums">
            {formatEnergyValue(stats.latestEnergyWh)}
          </div>
          <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
            +{formatEnergyValue(stats.windowEnergyDeltaWh)} over {renderedWindowMode}
          </div>
        </div>

        <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
          <div className="text-[11px] font-medium text-[#526457]">Mean SoC &amp; Drain</div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-[#17211D] tabular-nums">
            {stats.latestSocPct.toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums">
            -{stats.latestRatePctHr.toFixed(1)} %/hr · Est {summary.estimated_endurance_min}m left
          </div>
        </div>
      </div>

      {/* Main Recharts Time-Series Canvas with Smooth Fade + Curve Transition */}
      <div className="relative h-64 w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2.5 overflow-hidden">
        <div
          className={`h-full w-full transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            isChartFadingOut ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'
          }`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 12, right: 18, left: 0, bottom: 2 }}
            >
              <defs>
                <linearGradient id="fleetPowerAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#174D36" stopOpacity={0.38} />
                  <stop offset="45%" stopColor="#1E6B4B" stopOpacity={0.18} />
                  <stop offset="82%" stopColor="#5DAA57" stopOpacity={0.05} />
                  <stop offset="100%" stopColor="#5DAA57" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="weedingPowerAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D97706" stopOpacity={0.28} />
                  <stop offset="52%" stopColor="#F59E0B" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="supportPowerAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity={0.24} />
                  <stop offset="55%" stopColor="#38BDF8" stopOpacity={0.08} />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="fleetEnergyAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity={0.36} />
                  <stop offset="50%" stopColor="#10B981" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="instantPowerOverlayFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D97706" stopOpacity={0.22} />
                  <stop offset="55%" stopColor="#F59E0B" stopOpacity={0.07} />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="socOverlayAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity={0.18} />
                  <stop offset="65%" stopColor="#38BDF8" stopOpacity={0.04} />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />

              <XAxis
                dataKey="timeLabel"
                minTickGap={22}
                tick={{ fontSize: 10.5, fill: '#526457', fontFamily: 'monospace' }}
                axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                tickLine={false}
              />

              {renderedChartMode === 'cumulative_wh' ? (
                <YAxis
                  yAxisId="left"
                  tickFormatter={(val: number) =>
                    val >= 1000 ? `${(val / 1000).toFixed(1)}kWh` : `${val}Wh`
                  }
                  width={56}
                  tick={{ fontSize: 10.5, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
              ) : (
                <YAxis
                  yAxisId="left"
                  tickFormatter={(val: number) => `${val}W`}
                  width={48}
                  tick={{ fontSize: 10.5, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
              )}

              {renderedChartMode === 'power_vs_soc' && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  ticks={[0, 15, 50, 75, 100]}
                  tickFormatter={(val: number) => `${val}%`}
                  width={40}
                  tick={{ fontSize: 10.5, fill: '#0284C7', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
              )}

              {renderedChartMode === 'cumulative_wh' && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(val: number) => `${val}W`}
                  width={46}
                  tick={{ fontSize: 10.5, fill: '#D97706', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
              )}

              <Tooltip
                content={<PowerTrendTooltip windowMode={renderedWindowMode} />}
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

              {renderedChartMode === 'power_split' && (
                <>
                  <ReferenceLine
                    yAxisId="left"
                    y={stats.meanPowerW}
                    stroke="#526457"
                    strokeDasharray="4 4"
                    label={{
                      value: `Mean ${stats.meanPowerW.toFixed(0)}W`,
                      position: 'insideTopRight',
                      fill: '#526457',
                      fontSize: 10,
                      fontFamily: 'monospace',
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="totalFleetPowerW"
                    name="Total Fleet Draw (W)"
                    stroke="#174D36"
                    strokeWidth={2.25}
                    fill="url(#fleetPowerAreaFill)"
                    activeDot={{ r: 4.5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="weedingPowerW"
                    name="Weeding Fleet (W)"
                    stroke="#D97706"
                    strokeWidth={1.85}
                    fill="url(#weedingPowerAreaFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="supportPowerW"
                    name="Scouts, Guards & Logistics (W)"
                    stroke="#0284C7"
                    strokeWidth={1.85}
                    fill="url(#supportPowerAreaFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#0284C7', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                </>
              )}

              {renderedChartMode === 'power_vs_soc' && (
                <>
                  <ReferenceLine
                    yAxisId="right"
                    y={autoRechargeThresholdPct}
                    stroke="#DC2626"
                    strokeDasharray="4 3"
                    label={{
                      value: `Auto-Recharge ${autoRechargeThresholdPct}%`,
                      position: 'insideBottomRight',
                      fill: '#DC2626',
                      fontSize: 10,
                      fontFamily: 'monospace',
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="totalFleetPowerW"
                    name="Total Fleet Draw (W)"
                    stroke="#174D36"
                    strokeWidth={2.15}
                    fill="url(#fleetPowerAreaFill)"
                    activeDot={{ r: 4.5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="avgBatteryPct"
                    name="Mean Fleet SoC (%)"
                    stroke="#0284C7"
                    strokeWidth={2.15}
                    fill="url(#socOverlayAreaFill)"
                    dot={{ r: 2.2, fill: '#0284C7', strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: '#0284C7', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                </>
              )}

              {renderedChartMode === 'cumulative_wh' && (
                <>
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="cumulativeEnergyWh"
                    name="Cumulative Energy (Wh)"
                    stroke="#059669"
                    strokeWidth={2.25}
                    fill="url(#fleetEnergyAreaFill)"
                    activeDot={{ r: 4.5, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="totalFleetPowerW"
                    name="Instant Fleet Draw (W)"
                    stroke="#D97706"
                    strokeWidth={1.85}
                    fill="url(#instantPowerOverlayFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={isAnimatingTransition}
                    animationBegin={0}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Inline Legend & Operational Footnote */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526457] transition-opacity duration-150 ease-out motion-reduce:transition-none ${
          isChartFadingOut ? 'opacity-45' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4 font-mono">
          {renderedChartMode === 'power_split' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#174D36]" />
                <span>Total Fleet Power (W)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#D97706]" />
                <span>Weeding Sub-Fleet (W)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#0284C7]" />
                <span>Support &amp; Logistics (W)</span>
              </span>
            </>
          )}
          {renderedChartMode === 'power_vs_soc' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#174D36]" />
                <span>Total Fleet Power (W, Left)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#0284C7]" />
                <span>Mean Fleet SoC (%, Right)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-[#DC2626]" />
                <span>Auto-Recharge Reserve ({autoRechargeThresholdPct}%)</span>
              </span>
            </>
          )}
          {renderedChartMode === 'cumulative_wh' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#059669]" />
                <span>Cumulative Fleet Energy (Wh, Left)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#D97706]" />
                <span>Instant Fleet Draw (W, Right)</span>
              </span>
            </>
          )}
        </div>

        <div className="inline-flex items-center gap-3 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#174D36]" />
            <span>{activeWindowMeta.spanLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-[#174D36]" />
            <span>
              {summary.discharging_units} discharging · {summary.recharging_units} charging
            </span>
          </span>
        </div>
      </div>
    </section>
  );
};
