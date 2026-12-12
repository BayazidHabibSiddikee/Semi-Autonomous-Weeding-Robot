import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Flame, Gauge, Zap } from 'lucide-react';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';

interface WeedingPowerRateGaugePanelProps {
  nodes: FleetDigitalTwinSnapshot['nodes'];
  packCapacityWh: number;
  estopActive: boolean;
}

type GaugeScopeMode = 'fleet_total' | 'per_rover_avg';

interface GaugeSlice {
  name: string;
  value: number;
  fill: string;
  whPerHr: number;
  pctOfMax: number;
}

const GaugeTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload?: GaugeSlice }>;
  maxEnvelopeWhHr: number;
  activeCount: number;
  firingCount: number;
}> = ({ active, payload, maxEnvelopeWhHr, activeCount, firingCount }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item || item.name === 'Headroom') return null;

  return (
    <div className="rounded-lg border border-[#174D36]/25 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1 min-w-[195px]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">{item.name}</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {item.pctOfMax.toFixed(1)}% cap
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono tabular-nums">
        <span className="text-slate-300">Drain Rate</span>
        <span className="text-right font-semibold text-white">
          {item.whPerHr.toFixed(1)} Wh/h
        </span>
        <span className="text-slate-300">Envelope Ceiling</span>
        <span className="text-right text-slate-200">{maxEnvelopeWhHr.toFixed(0)} Wh/h</span>
        <span className="text-slate-300">Active Weeding</span>
        <span className="text-right text-emerald-300">{activeCount} units</span>
        <span className="text-slate-300">Tools Firing</span>
        <span className="text-right text-amber-300">{firingCount} active</span>
      </div>
    </div>
  );
};

export const WeedingPowerRateGaugePanel: React.FC<WeedingPowerRateGaugePanelProps> = ({
  nodes,
  packCapacityWh,
  estopActive,
}) => {
  const [scopeMode, setScopeMode] = useState<GaugeScopeMode>('fleet_total');
  const [focusedBotId, setFocusedBotId] = useState<string | null>(null);
  const [isAnimatingGauge, setIsAnimatingGauge] = useState<boolean>(false);
  const gaugeAnimTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (gaugeAnimTimerRef.current !== null) window.clearTimeout(gaugeAnimTimerRef.current);
    };
  }, []);

  const triggerGaugeTransition = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;
    if (gaugeAnimTimerRef.current !== null) window.clearTimeout(gaugeAnimTimerRef.current);
    setIsAnimatingGauge(true);
    gaugeAnimTimerRef.current = window.setTimeout(() => {
      setIsAnimatingGauge(false);
    }, 380);
  };

  const weedingTelemetry = useMemo(() => {
    const allWeeding = nodes.filter((n) => n.role === 'weeding');
    const activeWeeding = allWeeding.filter(
      (n) => !estopActive && n.online && !n.payload.recharging && n.command_mode !== 'hold'
    );
    const chargingWeeding = allWeeding.filter((n) => n.payload.recharging);
    const firingWeeding = activeWeeding.filter((n) => n.firing);

    const totalActiveWhHr = Number(
      activeWeeding.reduce((sum, n) => sum + n.payload.power_w, 0).toFixed(1)
    );
    const avgActiveWhHr =
      activeWeeding.length > 0
        ? Number((totalActiveWhHr / activeWeeding.length).toFixed(1))
        : 0;
    const toolLoadWhHr = Number(
      firingWeeding
        .reduce(
          (sum, n) =>
            sum + (n.tool === 'laser' ? 78 : n.tool === 'grinder' ? 58 : 42),
          0
        )
        .toFixed(1)
    );

    const avgSocPct =
      activeWeeding.length > 0
        ? Number(
            (
              activeWeeding.reduce((sum, n) => sum + n.payload.battery_pct, 0) /
              activeWeeding.length
            ).toFixed(1)
          )
        : allWeeding.length > 0
        ? Number(
            (
              allWeeding.reduce((sum, n) => sum + n.payload.battery_pct, 0) /
              allWeeding.length
            ).toFixed(1)
          )
        : 0;

    const avgPackBurnPctHr =
      packCapacityWh > 0 ? Number(((avgActiveWhHr / packCapacityWh) * 100).toFixed(1)) : 0;

    const usableWhRemaining = activeWeeding.reduce(
      (sum, n) => sum + (Math.max(0, n.payload.battery_pct - 15) / 100) * packCapacityWh,
      0
    );
    const estRuntimeMin =
      totalActiveWhHr > 5
        ? Math.max(0, Math.round((usableWhRemaining / totalActiveWhHr) * 60))
        : 999;

    const sortedRovers = [...allWeeding].sort((a, b) => {
      const aActive = !estopActive && a.online && !a.payload.recharging && a.command_mode !== 'hold';
      const bActive = !estopActive && b.online && !b.payload.recharging && b.command_mode !== 'hold';
      if (aActive !== bActive) return aActive ? -1 : 1;
      return b.payload.power_w - a.payload.power_w;
    });

    return {
      allWeeding,
      activeWeeding,
      chargingWeeding,
      firingWeeding,
      totalActiveWhHr,
      avgActiveWhHr,
      toolLoadWhHr,
      avgSocPct,
      avgPackBurnPctHr,
      estRuntimeMin,
      sortedRovers,
    };
  }, [estopActive, nodes, packCapacityWh]);

  const focusedRover = useMemo(
    () =>
      focusedBotId
        ? weedingTelemetry.allWeeding.find((n) => n.device_id === focusedBotId) ?? null
        : null,
    [focusedBotId, weedingTelemetry.allWeeding]
  );

  const gaugeMetrics = useMemo(() => {
    const nominalPerRoverPeakW = 145;
    const fleetCapacityCeiling = Math.max(
      400,
      Math.ceil((Math.max(1, weedingTelemetry.allWeeding.length) * 125) / 100) * 100
    );

    const maxEnvelopeWhHr = focusedRover
      ? nominalPerRoverPeakW
      : scopeMode === 'per_rover_avg'
      ? nominalPerRoverPeakW
      : fleetCapacityCeiling;

    const currentWhHr = focusedRover
      ? estopActive
        ? 4.5
        : Number(focusedRover.payload.power_w.toFixed(1))
      : scopeMode === 'per_rover_avg'
      ? weedingTelemetry.avgActiveWhHr
      : weedingTelemetry.totalActiveWhHr;

    const clampedWhHr = Math.max(0, Math.min(maxEnvelopeWhHr, currentWhHr));
    const ratio = maxEnvelopeWhHr > 0 ? clampedWhHr / maxEnvelopeWhHr : 0;
    const pctOfMax = Number((ratio * 100).toFixed(1));

    let bandStatus: {
      label: string;
      textClass: string;
      arcColor: string;
    };

    if (estopActive) {
      bandStatus = {
        label: '■ E-Stop Standby',
        textClass: 'text-rose-700',
        arcColor: '#64748B',
      };
    } else if (ratio >= 0.8) {
      bandStatus = {
        label: '✖ Peak Envelope',
        textClass: 'text-rose-700',
        arcColor: '#DC2626',
      };
    } else if (ratio >= 0.55) {
      bandStatus = {
        label: '▲ Elevated Tool Draw',
        textClass: 'text-amber-700',
        arcColor: '#D97706',
      };
    } else {
      bandStatus = {
        label: '● Nominal Drain',
        textClass: 'text-emerald-700',
        arcColor: '#174D36',
      };
    }

    const activeSliceName = focusedRover
      ? `${focusedRover.device_id} Draw`
      : scopeMode === 'per_rover_avg'
      ? 'Mean Weeding Rover'
      : 'Active Weeding Fleet';

    const primaryData: GaugeSlice[] = [
      {
        name: activeSliceName,
        value: Math.max(0.01, clampedWhHr),
        fill: bandStatus.arcColor,
        whPerHr: currentWhHr,
        pctOfMax,
      },
      {
        name: 'Headroom',
        value: Math.max(0.01, maxEnvelopeWhHr - clampedWhHr),
        fill: '#E5EAE2',
        whPerHr: Math.max(0, maxEnvelopeWhHr - currentWhHr),
        pctOfMax: Math.max(0, 100 - pctOfMax),
      },
    ];

    const bandScaleData = [
      { name: 'Nominal Band', value: 55, fill: '#10B981' },
      { name: 'Elevated Band', value: 25, fill: '#D97706' },
      { name: 'Peak Band', value: 20, fill: '#DC2626' },
    ];

    return {
      maxEnvelopeWhHr,
      currentWhHr,
      pctOfMax,
      bandStatus,
      primaryData,
      bandScaleData,
    };
  }, [
    estopActive,
    focusedRover,
    scopeMode,
    weedingTelemetry.allWeeding.length,
    weedingTelemetry.avgActiveWhHr,
    weedingTelemetry.totalActiveWhHr,
  ]);

  return (
    <section
      aria-label="Weeding Rover Power Consumption Rate Gauge"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      {/* Header & Mode Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#174D36]/10 pb-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Gauge className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Active Weeding Rover Power Consumption Rate (Wh/h)
            </h2>
            <span
              className={`text-xs font-mono font-semibold tabular-nums ${gaugeMetrics.bandStatus.textClass}`}
            >
              {gaugeMetrics.bandStatus.label}
            </span>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            Real-time energy drain across {weedingTelemetry.activeWeeding.length} active of{' '}
            {weedingTelemetry.allWeeding.length} weeding rovers
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{weedingTelemetry.firingWeeding.length} treatment tools firing</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>{weedingTelemetry.chargingWeeding.length} docked charging</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {focusedRover && (
            <button
              type="button"
              onClick={() => {
                triggerGaugeTransition();
                setFocusedBotId(null);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#174D36] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              Reset Focus ({focusedRover.device_id})
            </button>
          )}

          <div
            role="group"
            aria-label="Power consumption gauge scope"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            <button
              type="button"
              aria-pressed={!focusedRover && scopeMode === 'fleet_total'}
              onClick={() => {
                if (focusedBotId !== null || scopeMode !== 'fleet_total') triggerGaugeTransition();
                setFocusedBotId(null);
                setScopeMode('fleet_total');
              }}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                !focusedRover && scopeMode === 'fleet_total'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Fleet Total (Wh/h)
            </button>
            <button
              type="button"
              aria-pressed={!focusedRover && scopeMode === 'per_rover_avg'}
              onClick={() => {
                if (focusedBotId !== null || scopeMode !== 'per_rover_avg') triggerGaugeTransition();
                setFocusedBotId(null);
                setScopeMode('per_rover_avg');
              }}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                !focusedRover && scopeMode === 'per_rover_avg'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Per-Rover Mean (Wh/h)
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Split: Recharts Radial Gauge + Active Rover Drain Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Recharts Semi-Circular Power Consumption Gauge */}
        <div className="lg:col-span-5 rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] text-[#526457]">
            <span className="font-medium text-[#17211D]">
              {focusedRover
                ? `Unit Focus: ${focusedRover.device_id}`
                : scopeMode === 'per_rover_avg'
                ? 'Mean Active Rover Drain'
                : 'Aggregate Weeding Fleet Drain'}
            </span>
            <span className="font-mono tabular-nums">
              {gaugeMetrics.pctOfMax.toFixed(1)}% of ceiling
            </span>
          </div>

          <div className="relative h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {/* Outer Threshold Zone Calibration Ring */}
                <Pie
                  data={gaugeMetrics.bandScaleData}
                  dataKey="value"
                  cx="50%"
                  cy="78%"
                  startAngle={180}
                  endAngle={0}
                  innerRadius="93%"
                  outerRadius="98%"
                  paddingAngle={1.5}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {gaugeMetrics.bandScaleData.map((band) => (
                    <Cell key={band.name} fill={band.fill} fillOpacity={0.78} />
                  ))}
                </Pie>

                {/* Primary Live Power Rate Arc */}
                <Pie
                  data={gaugeMetrics.primaryData}
                  dataKey="value"
                  cx="50%"
                  cy="78%"
                  startAngle={180}
                  endAngle={0}
                  innerRadius="66%"
                  outerRadius="89%"
                  cornerRadius={4}
                  stroke="none"
                  isAnimationActive={isAnimatingGauge}
                  animationBegin={0}
                  animationDuration={320}
                  animationEasing="ease-out"
                >
                  {gaugeMetrics.primaryData.map((slice) => (
                    <Cell key={slice.name} fill={slice.fill} />
                  ))}
                </Pie>

                <Tooltip
                  content={
                    <GaugeTooltip
                      maxEnvelopeWhHr={gaugeMetrics.maxEnvelopeWhHr}
                      activeCount={weedingTelemetry.activeWeeding.length}
                      firingCount={weedingTelemetry.firingWeeding.length}
                    />
                  }
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Digital Gauge Readout */}
            <div className="pointer-events-none absolute inset-x-0 bottom-7 flex flex-col items-center text-center">
              <div className="text-[11px] font-medium text-[#526457]">
                {focusedRover ? `${focusedRover.tool.toUpperCase()} UNIT` : 'ENERGY DRAIN RATE'}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-3xl font-semibold tracking-tight text-[#17211D]">
                  {gaugeMetrics.currentWhHr.toFixed(1)}
                </span>
                <span className="text-xs font-medium text-[#526457]">Wh/h</span>
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-[#526457] tabular-nums">
                {focusedRover
                  ? `${focusedRover.payload.battery_voltage_v.toFixed(1)}V · ${focusedRover.payload.motor_current_a.toFixed(2)}A · ${Math.round(focusedRover.payload.battery_pct)}% SoC`
                  : `${weedingTelemetry.avgPackBurnPctHr.toFixed(1)}%/hr avg pack burn`}
              </div>
            </div>
          </div>

          {/* Gauge Scale Bounds & Calibration Legend */}
          <div className="space-y-2 border-t border-[#174D36]/10 pt-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#526457] tabular-nums px-2">
              <span>0 Wh/h</span>
              <span>{(gaugeMetrics.maxEnvelopeWhHr / 2).toFixed(0)} Wh/h</span>
              <span>{gaugeMetrics.maxEnvelopeWhHr.toFixed(0)} Wh/h</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#526457]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-1.5 rounded-xs bg-[#10B981]" />
                <span>Nominal (&lt;55%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-1.5 rounded-xs bg-[#D97706]" />
                <span>Elevated (55–80%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-1.5 rounded-xs bg-[#DC2626]" />
                <span>Peak (&gt;80%)</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: KPI Summary & Per-Rover Weeding Power Ledger */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          {/* 4-Metric Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
              <div className="text-[11px] text-[#526457]">Active Draw</div>
              <div className="mt-0.5 text-base font-mono font-semibold text-[#17211D] tabular-nums">
                {weedingTelemetry.totalActiveWhHr.toFixed(0)} Wh/h
              </div>
              <div className="text-[11px] font-mono text-[#526457] tabular-nums">
                {weedingTelemetry.activeWeeding.length} active rovers
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
              <div className="text-[11px] text-[#526457]">Per-Rover Mean</div>
              <div className="mt-0.5 text-base font-mono font-semibold text-[#17211D] tabular-nums">
                {weedingTelemetry.avgActiveWhHr.toFixed(1)} Wh/h
              </div>
              <div className="text-[11px] font-mono text-[#526457] tabular-nums">
                -{weedingTelemetry.avgPackBurnPctHr.toFixed(1)} %/hr
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
              <div className="text-[11px] text-[#526457]">Tool Firing Load</div>
              <div className="mt-0.5 text-base font-mono font-semibold text-amber-700 tabular-nums">
                {weedingTelemetry.toolLoadWhHr.toFixed(0)} Wh/h
              </div>
              <div className="text-[11px] font-mono text-[#526457] tabular-nums">
                {weedingTelemetry.firingWeeding.length} firing now
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3 py-2">
              <div className="text-[11px] text-[#526457]">Weeding Reserve</div>
              <div className="mt-0.5 text-base font-mono font-semibold text-[#174D36] tabular-nums">
                {weedingTelemetry.estRuntimeMin >= 999
                  ? 'Standby'
                  : `${weedingTelemetry.estRuntimeMin}m`}
              </div>
              <div className="text-[11px] font-mono text-[#526457] tabular-nums">
                {weedingTelemetry.avgSocPct.toFixed(1)}% avg SoC
              </div>
            </div>
          </div>

          {/* Clickable Live Weeding Rover Consumption Table */}
          <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden flex-1 flex flex-col">
            <div className="px-3 py-2 border-b border-[#174D36]/10 bg-[#F2F6F3] flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#17211D] inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#174D36]" />
                <span>Active Weeding Rover Drain (Click row to pin gauge)</span>
              </span>
              <span className="font-mono text-[#526457] tabular-nums">
                {weedingTelemetry.allWeeding.length} units
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#FAFDFB] border-b border-[#174D36]/10 text-[10.5px] text-[#526457]">
                  <tr>
                    <th className="py-1.5 px-3 font-semibold">Rover</th>
                    <th className="py-1.5 px-2 font-semibold">Tool / State</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Bus</th>
                    <th className="py-1.5 px-2 font-semibold text-right">SoC</th>
                    <th className="py-1.5 px-3 font-semibold text-right">Drain (Wh/h)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                  {weedingTelemetry.sortedRovers.map((rover) => {
                    const isFocused = focusedBotId === rover.device_id;
                    const isCharging = rover.payload.recharging;
                    const isIdle = estopActive || rover.command_mode === 'hold' || !rover.online;
                    const drainWhHr = estopActive ? 4.5 : rover.payload.power_w;
                    const barPct = Math.min(100, Math.round((drainWhHr / 145) * 100));

                    return (
                      <tr
                        key={rover.device_id}
                        onClick={() => {
                          triggerGaugeTransition();
                          setFocusedBotId((prev) =>
                            prev === rover.device_id ? null : rover.device_id
                          );
                        }}
                        className={`cursor-pointer transition-colors ${
                          isFocused
                            ? 'bg-emerald-50 text-[#17211D]'
                            : 'hover:bg-white text-[#17211D]'
                        }`}
                      >
                        <td className="py-1.5 px-3 font-semibold">
                          {rover.device_id}
                        </td>
                        <td className="py-1.5 px-2 font-sans text-[11px]">
                          {isCharging ? (
                            <span className="text-sky-700 font-medium">Charging Dock</span>
                          ) : isIdle ? (
                            <span className="text-slate-500 font-medium">Standby Hold</span>
                          ) : rover.firing ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <Flame className="w-3 h-3 text-amber-600 shrink-0" />
                              {rover.tool} firing
                            </span>
                          ) : (
                            <span className="text-emerald-700">Patrol · {rover.tool}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#526457]">
                          {rover.payload.battery_voltage_v.toFixed(1)}V ·{' '}
                          {rover.payload.motor_current_a.toFixed(1)}A
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-medium ${
                            rover.payload.battery_pct < 20
                              ? 'text-rose-700'
                              : rover.payload.battery_pct < 35
                              ? 'text-amber-700'
                              : 'text-[#17211D]'
                          }`}
                        >
                          {Math.round(rover.payload.battery_pct)}%
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <span className="hidden sm:inline-block w-14 h-1.5 rounded-full bg-[#174D36]/10 overflow-hidden">
                              <span
                                className="block h-full rounded-full transition-all duration-200"
                                style={{
                                  width: `${barPct}%`,
                                  backgroundColor:
                                    drainWhHr >= 115
                                      ? '#DC2626'
                                      : drainWhHr >= 80
                                      ? '#D97706'
                                      : '#174D36',
                                }}
                              />
                            </span>
                            <span className="font-semibold text-[#17211D] w-14 text-right">
                              {drainWhHr.toFixed(1)}
                            </span>
                          </div>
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
    </section>
  );
};
