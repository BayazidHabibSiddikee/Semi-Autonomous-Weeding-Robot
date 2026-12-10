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
import { Cpu, Fan, Search, Thermometer } from 'lucide-react';
import {
  BotCommandMode,
  BotRole,
  ComponentHealthSample,
  ComponentHealthState,
  ComponentHealthSummary,
  FleetDigitalTwinSnapshot,
  VisionPipelineMode,
} from '../game/fleetNetworkSimulator';

interface ComponentHealthDashboardPanelProps {
  nodes: FleetDigitalTwinSnapshot['nodes'];
  history: ComponentHealthSample[];
  summary: ComponentHealthSummary;
  selectedBotId: string;
  estopActive: boolean;
  onSelectBot: (deviceId: string) => void;
  onChangeVisionMode: (mode: VisionPipelineMode) => void;
  onToggleCoolingBoost: (enabled: boolean) => void;
  onDispatchCommand: (target: string, mode: BotCommandMode) => void;
}

type SortKey = 'temp_desc' | 'latency_desc' | 'unit_asc';
type RoleScope = 'all' | BotRole;

interface LatencyTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ComponentHealthSample }>;
  targetMs: number;
}

const LatencyChartTooltip: React.FC<LatencyTooltipProps> = ({ active, payload, targetMs }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-[#174D36]/25 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">
          {pt.isLive ? 'Live Vision Frame' : 'OpenCV Checkpoint'}
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-emerald-300">Mean Latency</span>
        <span className="text-right font-semibold text-white">{pt.avgOpencvLatencyMs.toFixed(1)} ms</span>
        <span className="text-amber-300">P95 Tail Latency</span>
        <span className="text-right font-semibold text-amber-200">{pt.p95OpencvLatencyMs.toFixed(1)} ms</span>
        <span className="text-slate-300">Pipeline Throughput</span>
        <span className="text-right text-slate-200">{pt.avgOpencvFps.toFixed(1)} fps</span>
        <span className="text-slate-300">Frame Budget</span>
        <span className="text-right text-slate-200">≤ {targetMs.toFixed(1)} ms</span>
      </div>
    </div>
  );
};

interface ThermalTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ComponentHealthSample }>;
}

const ThermalChartTooltip: React.FC<ThermalTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-[#174D36]/25 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-sky-300">
          {pt.isLive ? 'Live Stator Sensors' : 'Thermal Checkpoint'}
        </span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-sky-300">Mean Motor Temp</span>
        <span className="text-right font-semibold text-white">{pt.avgMotorTempC.toFixed(1)} °C</span>
        <span className="text-orange-300">Peak Unit Temp</span>
        <span className="text-right font-semibold text-orange-200">{pt.peakMotorTempC.toFixed(1)} °C</span>
        <span className="text-slate-300">Watch / Critical</span>
        <span className="text-right text-slate-200">
          {pt.elevatedCount} watch · {pt.criticalCount} crit
        </span>
      </div>
    </div>
  );
};

function healthIndicatorMeta(state: ComponentHealthState): {
  glyph: string;
  label: string;
  textClass: string;
} {
  if (state === 'critical') {
    return { glyph: '✖', label: 'Critical', textClass: 'text-rose-700 font-semibold' };
  }
  if (state === 'elevated') {
    return { glyph: '▲', label: 'Watch', textClass: 'text-amber-700 font-semibold' };
  }
  return { glyph: '●', label: 'Nominal', textClass: 'text-emerald-700 font-medium' };
}

function roleShortLabel(role: BotRole): string {
  if (role === 'weeding') return 'Weeding';
  if (role === 'surveillance') return 'Scout';
  if (role === 'pest_control') return 'Guard';
  if (role === 'water_feeder') return 'Water';
  return 'Cargo';
}

export const ComponentHealthDashboardPanel: React.FC<ComponentHealthDashboardPanelProps> = ({
  nodes,
  history,
  summary,
  selectedBotId,
  estopActive,
  onSelectBot,
  onChangeVisionMode,
  onToggleCoolingBoost,
  onDispatchCommand,
}) => {
  const [roleScope, setRoleScope] = useState<RoleScope>('all');
  const [alertsOnly, setAlertsOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('temp_desc');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const latencyWithinBudget = summary.avg_opencv_latency_ms <= summary.target_opencv_latency_ms;
  const thermalPeakStatus =
    summary.peak_motor_temp_c >= summary.thermal_critical_limit_c
      ? 'Critical'
      : summary.peak_motor_temp_c >= summary.thermal_watch_limit_c
      ? 'Watch'
      : 'Nominal';

  const maxLatencyAxis = useMemo(() => {
    const peak = Math.max(
      summary.target_opencv_latency_ms + 12,
      ...history.map((h) => h.p95OpencvLatencyMs)
    );
    return Math.max(50, Math.ceil(peak / 10) * 10);
  }, [history, summary.target_opencv_latency_ms]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = nodes.filter((n) => {
      if (roleScope !== 'all' && n.role !== roleScope) return false;
      if (alertsOnly && n.payload.component_health === 'nominal') return false;
      if (q) {
        const hay = `${n.device_id} ${n.role} ${n.payload.state} ${n.payload.component_health}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'temp_desc') {
        return b.payload.motor_temp_c - a.payload.motor_temp_c;
      }
      if (sortBy === 'latency_desc') {
        return b.payload.opencv_latency_ms - a.payload.opencv_latency_ms;
      }
      return a.device_id.localeCompare(b.device_id);
    });
  }, [alertsOnly, nodes, roleScope, searchQuery, sortBy]);

  const visionModeLabel =
    summary.vision_pipeline_mode === '480p_fast'
      ? '640x480 Fast'
      : summary.vision_pipeline_mode === '720p_std'
      ? '1280x720 Standard'
      : '1920x1080 Stereo';

  return (
    <section
      aria-label="Real-Time OpenCV Vision Latency and Motor Temperature Sensors"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4"
    >
      {/* Header & Real-Time Pipeline / Thermal Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#174D36]/10">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Component Health Telemetry: OpenCV Pipeline &amp; Motor Sensors
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            <span>{summary.nominal_units} Nominal</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span className={summary.elevated_units > 0 ? 'text-amber-700 font-medium' : ''}>
              {summary.elevated_units} Watch
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span className={summary.critical_units > 0 ? 'text-rose-700 font-semibold' : ''}>
              {summary.critical_units} Critical
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Ambient {summary.ambient_temp_c.toFixed(1)} °C</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Watch ≥ {summary.thermal_watch_limit_c} °C / Crit ≥ {summary.thermal_critical_limit_c} °C</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="OpenCV Pipeline Resolution"
            className="flex items-center gap-1 bg-[#F5F2E8] p-1 rounded-md text-xs"
          >
            {(
              [
                { id: '480p_fast', label: '480p Fast' },
                { id: '720p_std', label: '720p Std' },
                { id: '1080p_stereo', label: '1080p Stereo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeVisionMode(opt.id)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  summary.vision_pipeline_mode === opt.id
                    ? 'bg-[#174D36] text-white'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleCoolingBoost(!summary.active_cooling_boost)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              summary.active_cooling_boost
                ? 'bg-sky-700 border-sky-700 text-white'
                : 'bg-white border-[#174D36]/15 text-[#17211D] hover:bg-[#EFECE2]'
            }`}
            title="Enable high-flow stator blower cooling and peak current thermal derate across the fleet"
          >
            <Fan className="w-3.5 h-3.5" />
            <span>{summary.active_cooling_boost ? 'Cooling Boost: On' : 'Cooling Boost: Auto'}</span>
          </button>
        </div>
      </div>

      {/* 4-Column Calibrated Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-3 border-b border-[#174D36]/10">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[#526457]">OpenCV Mean Frame Latency</div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                latencyWithinBudget ? 'text-[#17211D]' : 'text-amber-700'
              }`}
            >
              {summary.avg_opencv_latency_ms.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#526457]">ms</span>
          </div>
          <div className="text-xs text-[#526457] font-mono tabular-nums">
            P95 {summary.p95_opencv_latency_ms.toFixed(1)} ms · Budget ≤ {summary.target_opencv_latency_ms.toFixed(1)} ms
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-[#526457]">Vision Inference Throughput</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-[#174D36]">
              {summary.avg_opencv_fps.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#526457]">fps</span>
          </div>
          <div className="text-xs text-[#526457] tabular-nums">
            <span>{visionModeLabel}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span className={latencyWithinBudget ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {latencyWithinBudget ? '● Within budget' : '▲ Above budget'}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-[#526457]">Mean Motor Stator Temp</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-[#17211D]">
              {summary.avg_motor_temp_c.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#526457]">°C</span>
          </div>
          <div className="text-xs text-[#526457] font-mono tabular-nums">
            Spread {summary.min_motor_temp_c.toFixed(1)}–{summary.peak_motor_temp_c.toFixed(1)} °C
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-[#526457] flex items-center justify-between">
            <span>Peak Stator Thermistor</span>
            <Thermometer className="w-3.5 h-3.5 text-[#526457]" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                summary.peak_motor_temp_c >= summary.thermal_critical_limit_c
                  ? 'text-rose-700'
                  : summary.peak_motor_temp_c >= summary.thermal_watch_limit_c
                  ? 'text-amber-700'
                  : 'text-[#17211D]'
              }`}
            >
              {summary.peak_motor_temp_c.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#526457]">°C</span>
          </div>
          <div className="text-xs text-[#526457] font-mono tabular-nums">
            <span>{summary.peak_motor_unit_id}</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span
              className={
                thermalPeakStatus === 'Critical'
                  ? 'text-rose-700 font-semibold'
                  : thermalPeakStatus === 'Watch'
                  ? 'text-amber-700 font-medium'
                  : 'text-emerald-700 font-medium'
              }
            >
              {thermalPeakStatus}
            </span>
          </div>
        </div>
      </div>

      {/* Dual Real-Time Telemetry Wave Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Chart: OpenCV Frame Processing Latency */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">OpenCV Frame Processing Latency (ms)</span>
            <span className="text-[#526457] font-mono tabular-nums">
              Mean vs P95 Tail · Budget {summary.target_opencv_latency_ms.toFixed(1)} ms
            </span>
          </div>
          <div className="h-52 w-full rounded-md bg-[#F9FBF9] border border-[#174D36]/10 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="opencvLatencyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(23, 77, 54, 0.1)" />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 10, fill: '#526457' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(23, 77, 54, 0.18)' }}
                  minTickGap={22}
                />
                <YAxis
                  domain={[0, maxLatencyAxis]}
                  tick={{ fontSize: 10, fill: '#526457' }}
                  tickLine={false}
                  axisLine={false}
                  unit="ms"
                />
                <Tooltip content={<LatencyChartTooltip targetMs={summary.target_opencv_latency_ms} />} />
                <ReferenceLine
                  y={summary.target_opencv_latency_ms}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{
                    value: `Budget ${summary.target_opencv_latency_ms}ms`,
                    position: 'insideTopRight',
                    fill: '#065F46',
                    fontSize: 10,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avgOpencvLatencyMs"
                  name="Mean Latency"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#opencvLatencyFill)"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="p95OpencvLatencyMs"
                  name="P95 Latency"
                  stroke="#D97706"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Chart: Motor Stator Temperature Envelope */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">Motor Stator Temperature Sensors (°C)</span>
            <span className="text-[#526457] font-mono tabular-nums">
              Fleet Mean vs Peak Stator · 63 °C Watch / 76 °C Crit
            </span>
          </div>
          <div className="h-52 w-full rounded-md bg-[#F9FBF9] border border-[#174D36]/10 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="motorTempFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(23, 77, 54, 0.1)" />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 10, fill: '#526457' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(23, 77, 54, 0.18)' }}
                  minTickGap={22}
                />
                <YAxis
                  domain={[20, 90]}
                  tick={{ fontSize: 10, fill: '#526457' }}
                  tickLine={false}
                  axisLine={false}
                  unit="°C"
                />
                <Tooltip content={<ThermalChartTooltip />} />
                <ReferenceLine
                  y={summary.thermal_watch_limit_c}
                  stroke="#D97706"
                  strokeDasharray="4 4"
                  label={{
                    value: `Watch ${summary.thermal_watch_limit_c}°C`,
                    position: 'insideTopRight',
                    fill: '#92400E',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={summary.thermal_critical_limit_c}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{
                    value: `Crit ${summary.thermal_critical_limit_c}°C`,
                    position: 'insideBottomRight',
                    fill: '#991B1B',
                    fontSize: 10,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avgMotorTempC"
                  name="Mean Temp"
                  stroke="#0284C7"
                  strokeWidth={2}
                  fill="url(#motorTempFill)"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="peakMotorTempC"
                  name="Peak Motor Temp"
                  stroke="#EA580C"
                  strokeWidth={1.85}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Per-Unit Sensor Telemetry Filter Bar & Data Table */}
      <div className="pt-2 border-t border-[#174D36]/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 bg-[#F5F2E8] p-1 rounded-md text-xs">
              {(
                [
                  { id: 'all', label: 'All Units' },
                  { id: 'weeding', label: 'Weeding' },
                  { id: 'surveillance', label: 'Scouts' },
                  { id: 'pest_control', label: 'Guards' },
                  { id: 'water_feeder', label: 'Water' },
                  { id: 'transport', label: 'Cargo' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleScope(tab.id)}
                  className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    roleScope === tab.id
                      ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                      : 'text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAlertsOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                alertsOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
              }`}
            >
              {alertsOnly ? 'Showing Watch & Critical' : 'Watch & Critical Only'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#718071] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search unit or state..."
                aria-label="Filter component health sensors by unit"
                className="pl-8 pr-3 py-1.5 w-44 rounded-md border border-[#174D36]/15 bg-[#FBF9F4] text-xs text-[#17211D] placeholder:text-[#718071] focus:outline-none focus:border-[#174D36]"
              />
            </div>

            <select
              aria-label="Sort component health units"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-2.5 py-1.5 rounded-md border border-[#174D36]/15 bg-[#FBF9F4] text-xs text-[#17211D] focus:outline-none focus:border-[#174D36]"
            >
              <option value="temp_desc">Sort: Highest Temp</option>
              <option value="latency_desc">Sort: Highest Latency</option>
              <option value="unit_asc">Sort: Unit ID</option>
            </select>
          </div>
        </div>

        {filteredNodes.length === 0 ? (
          <div className="py-8 text-center space-y-2 border-y border-[#174D36]/10">
            <p className="text-xs text-[#526457]">
              No robot sensors match the active role, alert, or search filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setRoleScope('all');
                setAlertsOnly(false);
                setSearchQuery('');
              }}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#174D36] text-white cursor-pointer"
            >
              Reset Sensor Filters
            </button>
          </div>
        ) : (
          <div className="max-h-72 overflow-auto border-y border-[#174D36]/10">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#174D36]/10 text-[#526457] font-medium sticky top-0 bg-white z-10">
                  <th className="py-2 pr-3">Unit</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2 text-right">OpenCV Latency</th>
                  <th className="py-2 px-2 text-right">Throughput</th>
                  <th className="py-2 px-2 text-right">Motor Temp</th>
                  <th className="py-2 px-2 text-right">Drive Load</th>
                  <th className="py-2 px-2">Health</th>
                  <th className="py-2 pl-2 text-right">Thermal Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174D36]/8">
                {filteredNodes.map((node) => {
                  const isSelected = node.device_id === selectedBotId;
                  const lat = node.payload.opencv_latency_ms;
                  const fps = node.payload.opencv_fps;
                  const temp = node.payload.motor_temp_c;
                  const status = healthIndicatorMeta(node.payload.component_health);
                  const isHeld = node.command_mode === 'hold';
                  const latBarPct = Math.min(100, Math.max(8, (lat / 70) * 100));
                  const tempBarPct = Math.min(100, Math.max(8, ((temp - 20) / 65) * 100));

                  return (
                    <tr
                      key={node.device_id}
                      onClick={() => onSelectBot(node.device_id)}
                      className={`h-10 cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EFECE2]' : 'hover:bg-[#F9F7F0]'
                      }`}
                    >
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-[#17211D]">
                          {node.device_id}
                        </span>
                        <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
                        <span className="text-[#526457]">{roleShortLabel(node.role)}</span>
                      </td>
                      <td className="py-1.5 px-2 font-mono text-[#526457] whitespace-nowrap">
                        {node.payload.state}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span className="w-12 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <span
                              className={`block h-full ${
                                lat >= 56
                                  ? 'bg-rose-600'
                                  : lat > summary.target_opencv_latency_ms
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                              }`}
                              style={{ width: `${latBarPct}%` }}
                            />
                          </span>
                          <span
                            className={
                              lat >= 56
                                ? 'text-rose-700 font-semibold'
                                : lat > summary.target_opencv_latency_ms
                                ? 'text-amber-700 font-medium'
                                : 'text-[#17211D]'
                            }
                          >
                            {lat.toFixed(1)} ms
                          </span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#526457] whitespace-nowrap">
                        {fps.toFixed(1)} fps
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span className="w-12 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <span
                              className={`block h-full ${
                                temp >= summary.thermal_critical_limit_c
                                  ? 'bg-rose-600'
                                  : temp >= summary.thermal_watch_limit_c
                                  ? 'bg-amber-500'
                                  : 'bg-sky-600'
                              }`}
                              style={{ width: `${tempBarPct}%` }}
                            />
                          </span>
                          <span
                            className={
                              temp >= summary.thermal_critical_limit_c
                                ? 'text-rose-700 font-semibold'
                                : temp >= summary.thermal_watch_limit_c
                                ? 'text-amber-700 font-semibold'
                                : 'text-[#17211D]'
                            }
                          >
                            {temp.toFixed(1)} °C
                          </span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#526457] whitespace-nowrap">
                        {node.payload.motor_current_a.toFixed(2)} A · {node.payload.power_w.toFixed(0)} W
                      </td>
                      <td className={`py-1.5 px-2 whitespace-nowrap ${status.textClass}`}>
                        <span aria-hidden="true" className="mr-1">
                          {status.glyph}
                        </span>
                        {status.label}
                      </td>
                      <td
                        className="py-1.5 pl-2 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={estopActive && isHeld}
                          onClick={() =>
                            onDispatchCommand(
                              node.device_id,
                              isHeld ? (node.role === 'surveillance' ? 'patrol' : 'auto') : 'hold'
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                            isHeld
                              ? 'bg-[#174D36] text-white hover:bg-[#1f6246]'
                              : 'bg-[#F5F2E8] text-[#17211D] hover:bg-[#EAE5D5]'
                          }`}
                        >
                          {isHeld ? 'Resume' : 'Cooldown'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
