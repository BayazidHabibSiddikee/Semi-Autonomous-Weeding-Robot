import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MouseHandlerDataParam } from 'recharts/types/synchronisation/types';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  MoveHorizontal,
  Pause,
  Play,
  RotateCcw,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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

  // Interactive Pan & Zoom state
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const [interactionMode, setInteractionMode] = useState<'zoom' | 'pan'>('zoom');
  const [dragSelectRelRange, setDragSelectRelRange] = useState<[number, number] | null>(null);
  const [isPanDragging, setIsPanDragging] = useState<boolean>(false);
  const [isGridTransitioning, setIsGridTransitioning] = useState<boolean>(false);

  const fadeSwapTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const gridPulseTimerRef = useRef<number | null>(null);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const panGestureRef = useRef<{
    startClientX: number;
    initialStart: number;
    initialEnd: number;
    containerWidth: number;
    directionSign: 1 | -1;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (fadeSwapTimerRef.current !== null) window.clearTimeout(fadeSwapTimerRef.current);
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
      if (gridPulseTimerRef.current !== null) window.clearTimeout(gridPulseTimerRef.current);
    };
  }, []);

  const triggerGridSweep = () => {
    if (gridPulseTimerRef.current !== null) window.clearTimeout(gridPulseTimerRef.current);
    setIsGridTransitioning(true);
    gridPulseTimerRef.current = window.setTimeout(() => {
      setIsGridTransitioning(false);
    }, 390);
  };

  const scheduleFadeTransition = (
    nextWindow: TrendWindowMode,
    nextChartMode: TrendChartMode,
    resetViewport = false
  ) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (fadeSwapTimerRef.current !== null) window.clearTimeout(fadeSwapTimerRef.current);
    if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);

    if (prefersReducedMotion) {
      if (resetViewport) setZoomRange(null);
      setDragSelectRelRange(null);
      setRenderedWindowMode(nextWindow);
      setRenderedChartMode(nextChartMode);
      setIsChartFadingOut(false);
      setIsAnimatingTransition(false);
      return;
    }

    setIsChartFadingOut(true);

    fadeSwapTimerRef.current = window.setTimeout(() => {
      if (resetViewport) setZoomRange(null);
      setDragSelectRelRange(null);
      setRenderedWindowMode(nextWindow);
      setRenderedChartMode(nextChartMode);
      setIsAnimatingTransition(true);
      setIsChartFadingOut(false);
      triggerGridSweep();

      animTimerRef.current = window.setTimeout(() => {
        setIsAnimatingTransition(false);
      }, 460);
    }, 150);
  };

  const handleSelectWindow = (nextWindow: TrendWindowMode) => {
    if (nextWindow === windowMode) return;
    setWindowMode(nextWindow);
    scheduleFadeTransition(nextWindow, chartMode, true);
  };

  const handleSelectChartMode = (nextMode: TrendChartMode) => {
    if (nextMode === chartMode) return;
    setChartMode(nextMode);
    scheduleFadeTransition(windowMode, nextMode, false);
  };

  const activeSource = frozenHistory ?? history;

  const fullChartData = useMemo<FleetBatteryDischargeSample[]>(
    () => buildHorizonDischargeSeries(activeSource, renderedWindowMode),
    [activeSource, renderedWindowMode]
  );

  const totalPoints = fullChartData.length;
  const minZoomSpan = Math.min(5, Math.max(2, totalPoints));

  const effectiveRange = useMemo<[number, number]>(() => {
    if (totalPoints === 0) return [0, 0];
    if (!zoomRange) return [0, totalPoints - 1];
    let [s, e] = zoomRange;
    s = Math.max(0, Math.min(totalPoints - 1, Math.round(s)));
    e = Math.max(s, Math.min(totalPoints - 1, Math.round(e)));
    if (e - s + 1 < minZoomSpan) {
      const mid = Math.round((s + e) / 2);
      s = Math.max(0, mid - Math.floor(minZoomSpan / 2));
      e = Math.min(totalPoints - 1, s + minZoomSpan - 1);
      s = Math.max(0, e - minZoomSpan + 1);
    }
    return [s, e];
  }, [zoomRange, totalPoints, minZoomSpan]);

  const [viewStartIdx, viewEndIdx] = effectiveRange;
  const isZoomed =
    totalPoints > minZoomSpan && (viewStartIdx > 0 || viewEndIdx < totalPoints - 1);

  const chartData = useMemo<FleetBatteryDischargeSample[]>(() => {
    if (totalPoints === 0) return [];
    return fullChartData.slice(viewStartIdx, viewEndIdx + 1);
  }, [fullChartData, totalPoints, viewStartIdx, viewEndIdx]);

  const zoomFactor =
    totalPoints > 0 && chartData.length > 0
      ? Number((totalPoints / chartData.length).toFixed(1))
      : 1;

  const applyZoomRange = (nextStart: number, nextEnd: number) => {
    if (totalPoints <= minZoomSpan) {
      setZoomRange(null);
      return;
    }
    let s = Math.max(0, Math.min(totalPoints - 1, Math.round(nextStart)));
    let e = Math.max(s, Math.min(totalPoints - 1, Math.round(nextEnd)));
    if (e - s + 1 < minZoomSpan) {
      const center = Math.round((s + e) / 2);
      s = Math.max(0, center - Math.floor(minZoomSpan / 2));
      e = Math.min(totalPoints - 1, s + minZoomSpan - 1);
      s = Math.max(0, e - minZoomSpan + 1);
    }
    if (s <= 0 && e >= totalPoints - 1) {
      setZoomRange(null);
    } else {
      setZoomRange([s, e]);
    }
    triggerGridSweep();
  };

  const handleZoomBy = (direction: 'in' | 'out', anchorRatio = 0.5) => {
    if (totalPoints <= minZoomSpan) return;
    const currentSpan = viewEndIdx - viewStartIdx + 1;
    const clampedAnchor = Math.max(0.05, Math.min(0.95, anchorRatio));
    if (direction === 'in') {
      const nextSpan = Math.max(minZoomSpan, Math.round(currentSpan * 0.68));
      if (nextSpan >= currentSpan && currentSpan <= minZoomSpan) return;
      const anchorIdx = viewStartIdx + clampedAnchor * (currentSpan - 1);
      const nextStart = Math.round(anchorIdx - clampedAnchor * (nextSpan - 1));
      const boundedStart = Math.max(0, Math.min(totalPoints - nextSpan, nextStart));
      applyZoomRange(boundedStart, boundedStart + nextSpan - 1);
    } else {
      if (!isZoomed) return;
      const nextSpan = Math.min(totalPoints, Math.max(currentSpan + 2, Math.round(currentSpan * 1.45)));
      if (nextSpan >= totalPoints) {
        setZoomRange(null);
        triggerGridSweep();
        return;
      }
      const anchorIdx = viewStartIdx + clampedAnchor * (currentSpan - 1);
      const nextStart = Math.round(anchorIdx - clampedAnchor * (nextSpan - 1));
      const boundedStart = Math.max(0, Math.min(totalPoints - nextSpan, nextStart));
      applyZoomRange(boundedStart, boundedStart + nextSpan - 1);
    }
  };

  const handlePanBy = (deltaPoints: number) => {
    if (!isZoomed || deltaPoints === 0) return;
    const span = viewEndIdx - viewStartIdx;
    const boundedStart = Math.max(0, Math.min(totalPoints - 1 - span, viewStartIdx + deltaPoints));
    if (boundedStart === viewStartIdx) return;
    setZoomRange([boundedStart, boundedStart + span]);
    triggerGridSweep();
  };

  const handleResetZoom = () => {
    if (!isZoomed) return;
    setZoomRange(null);
    setDragSelectRelRange(null);
    triggerGridSweep();
  };

  // Engage Ctrl/Alt/Pinch wheel zoom and horizontal pan without hijacking regular vertical scroll
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const wantsZoom = e.ctrlKey || e.metaKey || e.altKey;
      const wantsHorizontalPan =
        isZoomed && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY));

      if (!wantsZoom && !wantsHorizontalPan) return;
      e.preventDefault();

      if (wantsZoom) {
        const rect = el.getBoundingClientRect();
        const ratio = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
        handleZoomBy(e.deltaY < 0 ? 'in' : 'out', ratio);
      } else if (wantsHorizontalPan) {
        const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const step = Math.max(1, Math.round((viewEndIdx - viewStartIdx + 1) * 0.2));
        handlePanBy(primaryDelta > 0 ? step : -step);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // Window-level pointer drag pan when dragging inside canvas or scrubber
  useEffect(() => {
    if (!isPanDragging) return;
    const onPointerMove = (e: PointerEvent) => {
      const g = panGestureRef.current;
      if (!g) return;
      const dx = e.clientX - g.startClientX;
      const span = g.initialEnd - g.initialStart;
      if (span <= 0 || totalPoints <= 1) return;
      const deltaIdx = Math.round(
        ((dx * g.directionSign) / Math.max(120, g.containerWidth)) * Math.max(4, span * 1.15)
      );
      const boundedStart = Math.max(
        0,
        Math.min(totalPoints - 1 - span, g.initialStart + deltaIdx)
      );
      setZoomRange([boundedStart, boundedStart + span]);
    };
    const onPointerUp = () => {
      panGestureRef.current = null;
      setIsPanDragging(false);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [isPanDragging, totalPoints]);

  const parseTooltipIndex = (param: MouseHandlerDataParam): number | null => {
    const raw = param?.activeTooltipIndex;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const handleChartMouseDown = (param: MouseHandlerDataParam) => {
    if (interactionMode !== 'zoom' || isPanDragging) return;
    const relIdx = parseTooltipIndex(param);
    if (relIdx === null || relIdx < 0 || relIdx >= chartData.length) return;
    setDragSelectRelRange([relIdx, relIdx]);
  };

  const handleChartMouseMove = (param: MouseHandlerDataParam) => {
    if (!dragSelectRelRange || interactionMode !== 'zoom') return;
    const relIdx = parseTooltipIndex(param);
    if (relIdx === null || relIdx < 0 || relIdx >= chartData.length) return;
    setDragSelectRelRange((prev) => (prev ? [prev[0], relIdx] : null));
  };

  const handleChartMouseUp = () => {
    if (!dragSelectRelRange) return;
    const [a, b] = dragSelectRelRange;
    setDragSelectRelRange(null);
    if (Math.abs(b - a) < 2) return;
    const loRel = Math.min(a, b);
    const hiRel = Math.max(a, b);
    applyZoomRange(viewStartIdx + loRel, viewStartIdx + hiRel);
  };

  const dragSelectLabels = useMemo(() => {
    if (!dragSelectRelRange || chartData.length === 0) return null;
    const lo = Math.max(0, Math.min(chartData.length - 1, Math.min(dragSelectRelRange[0], dragSelectRelRange[1])));
    const hi = Math.max(0, Math.min(chartData.length - 1, Math.max(dragSelectRelRange[0], dragSelectRelRange[1])));
    if (hi - lo < 1) return null;
    return {
      x1: chartData[lo].timeLabel,
      x2: chartData[hi].timeLabel,
    };
  }, [dragSelectRelRange, chartData]);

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

      {/* Interactive Pan & Zoom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-2.5 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Drag Mode Switcher: Select Zoom Box vs Drag Pan */}
          <div
            role="group"
            aria-label="Chart pointer interaction mode"
            className="inline-flex items-center rounded bg-[#F5F2E8] p-0.5 border border-[#174D36]/10"
          >
            <button
              type="button"
              aria-pressed={interactionMode === 'zoom'}
              onClick={() => setInteractionMode('zoom')}
              title="Drag horizontally on chart to select a zoom region"
              className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                interactionMode === 'zoom'
                  ? 'bg-white text-[#174D36] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <ZoomIn className="w-3 h-3" />
              <span>Select Zoom</span>
            </button>
            <button
              type="button"
              aria-pressed={interactionMode === 'pan'}
              onClick={() => setInteractionMode('pan')}
              title="Drag horizontally across chart to pan when zoomed"
              className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                interactionMode === 'pan'
                  ? 'bg-white text-[#174D36] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <MoveHorizontal className="w-3 h-3" />
              <span>Drag Pan</span>
            </button>
          </div>

          <div className="h-3.5 w-px bg-[#174D36]/15 mx-0.5 hidden sm:block" />

          {/* Pan & Zoom Stepper Controls */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={!isZoomed || viewStartIdx <= 0}
              onClick={() => handlePanBy(-Math.max(1, Math.round(chartData.length * 0.25)))}
              title="Pan earlier in timeline"
              aria-label="Pan chart left"
              className="cc-hover-scale p-1 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] disabled:opacity-40 disabled:cursor-not-allowed text-[#174D36] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isZoomed || viewEndIdx >= totalPoints - 1}
              onClick={() => handlePanBy(Math.max(1, Math.round(chartData.length * 0.25)))}
              title="Pan later toward live telemetry"
              aria-label="Pan chart right"
              className="cc-hover-scale p-1 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] disabled:opacity-40 disabled:cursor-not-allowed text-[#174D36] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={chartData.length <= minZoomSpan}
              onClick={() => handleZoomBy('in')}
              title="Zoom in (or Ctrl/Alt + Mouse Wheel, or drag-select on chart)"
              aria-label="Zoom in chart"
              className="cc-hover-scale p-1 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] disabled:opacity-40 disabled:cursor-not-allowed text-[#174D36] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isZoomed}
              onClick={() => handleZoomBy('out')}
              title="Zoom out"
              aria-label="Zoom out chart"
              className="cc-hover-scale p-1 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] disabled:opacity-40 disabled:cursor-not-allowed text-[#174D36] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isZoomed}
              onClick={handleResetZoom}
              title="Reset pan & zoom to full horizon (or double-click chart)"
              className="cc-hover-scale px-2 py-0.5 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] disabled:opacity-40 disabled:cursor-not-allowed text-[#174D36] font-medium flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[#526457]">
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
              isZoomed
                ? 'bg-[#174D36] border-[#174D36] text-white'
                : 'bg-white border-[#174D36]/15 text-[#174D36]'
            }`}
          >
            {isZoomed ? `${zoomFactor.toFixed(1)}x Zoom` : '1.0x Full'}
          </span>
          {chartData.length > 0 && (
            <span>
              {chartData[0].timeLabel} → {chartData[chartData.length - 1].timeLabel} ({chartData.length}/{totalPoints} pts)
            </span>
          )}
          <span className="hidden lg:inline text-[10px] opacity-75">
            · Drag to {interactionMode === 'zoom' ? 'zoom' : 'pan'} · Ctrl+Wheel zoom · Dbl-click toggle
          </span>
        </div>
      </div>

      {/* Main Recharts Time-Series Canvas with Animated Grid, Smooth Fade & Interactive Pan/Zoom */}
      <div
        ref={chartContainerRef}
        onPointerDown={(e) => {
          const wantsPan = (interactionMode === 'pan' || e.shiftKey) && isZoomed;
          if (!wantsPan) return;
          const rect = chartContainerRef.current?.getBoundingClientRect();
          panGestureRef.current = {
            startClientX: e.clientX,
            initialStart: viewStartIdx,
            initialEnd: viewEndIdx,
            containerWidth: rect?.width ?? 600,
            directionSign: -1,
          };
          setIsPanDragging(true);
        }}
        onDoubleClick={(e) => {
          if (isZoomed) {
            handleResetZoom();
          } else {
            const rect = chartContainerRef.current?.getBoundingClientRect();
            const ratio = rect && rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
            handleZoomBy('in', ratio);
          }
        }}
        className={`recharts-power-grid-wrap relative h-64 w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2.5 overflow-hidden select-none ${
          isPanDragging
            ? 'cursor-grabbing'
            : interactionMode === 'pan' && isZoomed
            ? 'cursor-grab'
            : 'cursor-crosshair'
        }`}
        data-grid-paused={estopActive || Boolean(frozenHistory) ? 'true' : 'false'}
        data-grid-transitioning={isGridTransitioning ? 'true' : 'false'}
      >
        <div
          className={`h-full w-full transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            isChartFadingOut ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'
          }`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 12, right: 18, left: 0, bottom: 2 }}
              onMouseDown={handleChartMouseDown}
              onMouseMove={handleChartMouseMove}
              onMouseUp={handleChartMouseUp}
              onMouseLeave={() => {
                if (dragSelectRelRange) setDragSelectRelRange(null);
              }}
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

              <CartesianGrid
                strokeDasharray="5 5"
                stroke="rgba(23,77,54,0.14)"
                vertical={true}
                horizontal={true}
              />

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

              {dragSelectLabels && (
                <ReferenceArea
                  yAxisId="left"
                  x1={dragSelectLabels.x1}
                  x2={dragSelectLabels.x2}
                  stroke="#174D36"
                  strokeOpacity={0.55}
                  strokeDasharray="3 3"
                  fill="#174D36"
                  fillOpacity={0.14}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Timeline Overview / Pan Scrubber Bar */}
      {totalPoints > 1 && (
        <div className="flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-[#526457]">
          <span className="shrink-0">{fullChartData[0]?.timeLabel}</span>
          <div
            ref={scrubberTrackRef}
            role="slider"
            aria-label="Historical power timeline pan scrubber"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, totalPoints - 1)}
            aria-valuenow={viewStartIdx}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handlePanBy(-1);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handlePanBy(1);
              } else if (e.key === '+' || e.key === '=') {
                e.preventDefault();
                handleZoomBy('in');
              } else if (e.key === '-') {
                e.preventDefault();
                handleZoomBy('out');
              }
            }}
            onPointerDown={(e) => {
              const track = scrubberTrackRef.current;
              if (!track || totalPoints <= 1) return;
              const rect = track.getBoundingClientRect();
              const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0.5;
              const span = viewEndIdx - viewStartIdx;
              if (isZoomed) {
                const targetCenter = Math.round(ratio * (totalPoints - 1));
                const nextStart = Math.max(
                  0,
                  Math.min(totalPoints - 1 - span, targetCenter - Math.floor(span / 2))
                );
                setZoomRange([nextStart, nextStart + span]);
                panGestureRef.current = {
                  startClientX: e.clientX,
                  initialStart: nextStart,
                  initialEnd: nextStart + span,
                  containerWidth: rect.width,
                  directionSign: 1,
                };
                setIsPanDragging(true);
              }
            }}
            className={`relative flex-1 h-4 rounded border border-[#174D36]/15 bg-[#F5F2E8] overflow-hidden select-none ${
              isZoomed ? 'cursor-pointer' : 'cursor-default'
            }`}
            title={
              isZoomed
                ? 'Click or drag across the overview bar to pan the zoomed power window'
                : 'Zoom in to pan across the historical power timeline'
            }
          >
            {/* Subtle timeline tick marks */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex justify-between px-2 items-center opacity-35"
            >
              {Array.from({ length: 7 }).map((_, i) => (
                <span key={i} className="w-px h-2 bg-[#174D36]/40" />
              ))}
            </div>
            {/* Active viewport window thumb */}
            {(() => {
              const denom = Math.max(1, totalPoints - 1);
              const widthPct = Math.max(8, ((viewEndIdx - viewStartIdx) / denom) * 100);
              const leftPct = Math.min(100 - widthPct, (viewStartIdx / denom) * 100);
              return (
                <div
                  className={`absolute top-0.5 bottom-0.5 rounded-xs border transition-[left,width,background-color] duration-150 ease-out motion-reduce:transition-none ${
                    isZoomed
                      ? 'bg-[#174D36]/20 border-[#174D36] shadow-xs'
                      : 'bg-[#174D36]/10 border-[#174D36]/30'
                  }`}
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                  }}
                />
              );
            })()}
          </div>
          <span className="shrink-0">{fullChartData[totalPoints - 1]?.timeLabel}</span>
        </div>
      )}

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
