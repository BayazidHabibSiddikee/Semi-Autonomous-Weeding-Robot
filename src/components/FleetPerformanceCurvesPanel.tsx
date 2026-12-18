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
import {
  Activity,
  Flame,
  Gauge,
  Layers,
  Pause,
  Play,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  FleetDigitalTwinSnapshot,
  PerformanceTelemetrySample,
  ThermalLoadThresholdConfig,
} from '../game/fleetNetworkSimulator';

interface FleetPerformanceCurvesPanelProps {
  performance: FleetDigitalTwinSnapshot['performance_monitoring'];
  thermalConfig: ThermalLoadThresholdConfig;
  nodes: FleetDigitalTwinSnapshot['nodes'];
  selectedBotId: string;
  estopActive: boolean;
  onSelectBot: (deviceId: string) => void;
  onTriggerLaserSweep?: () => void;
}

type CurveScopeMode = 'fleet' | 'unit';
type CurveLayoutMode = 'synchronized' | 'combined';
type WindowSpanMode = 'all' | 'recent';

interface NormalizedPerfPoint {
  id: string;
  timeLabel: string;
  simSeconds: number;
  motorTempPeak: number;
  motorTempAvg: number;
  laserVoltPeak: number;
  laserVoltAvg: number;
  wheelSlipPeak: number;
  wheelSlipAvg: number;
  activeLaserCount: number;
  highSlipCount: number;
  soilTractionPct: number;
  isLive: boolean;
}

interface PerfTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: NormalizedPerfPoint }>;
  scopeMode: CurveScopeMode;
  selectedBotId: string;
  metric: 'temp' | 'voltage' | 'slip' | 'combined';
}

const PerfCurveTooltip: React.FC<PerfTooltipProps> = ({
  active,
  payload,
  scopeMode,
  selectedBotId,
  metric,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const isUnit = scopeMode === 'unit';

  return (
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[225px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              pt.isLive ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
          />
          <span>{isUnit ? selectedBotId : 'Fleet Telemetry'}</span>
        </span>
        <span className="font-mono text-slate-300 tabular-nums">{pt.timeLabel}</span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums">
        {(metric === 'temp' || metric === 'combined') && (
          <>
            <span className="text-orange-300">
              {isUnit ? 'Motor Temp' : 'Peak Motor Temp'}
            </span>
            <span className="text-right font-semibold text-orange-200">
              {pt.motorTempPeak.toFixed(1)} °C
            </span>
            {!isUnit && (
              <>
                <span className="text-emerald-300">Fleet Mean Temp</span>
                <span className="text-right text-emerald-200">
                  {pt.motorTempAvg.toFixed(1)} °C
                </span>
              </>
            )}
          </>
        )}

        {(metric === 'voltage' || metric === 'combined') && (
          <>
            <span className="text-amber-300">
              {isUnit ? 'Laser Firing Bus' : 'Peak Laser Voltage'}
            </span>
            <span className="text-right font-semibold text-amber-200">
              {pt.laserVoltPeak.toFixed(2)} V
            </span>
            {!isUnit && (
              <>
                <span className="text-teal-300">Active Firing Mean</span>
                <span className="text-right text-teal-200">
                  {pt.laserVoltAvg.toFixed(2)} V
                </span>
              </>
            )}
            <span className="text-slate-400">Active Diodes</span>
            <span className="text-right text-slate-200">{pt.activeLaserCount} firing</span>
          </>
        )}

        {(metric === 'slip' || metric === 'combined') && (
          <>
            <span className="text-rose-300">
              {isUnit ? 'Wheel Slip' : 'Peak Wheel Slip'}
            </span>
            <span className="text-right font-semibold text-rose-200">
              {pt.wheelSlipPeak.toFixed(1)}%
            </span>
            {!isUnit && (
              <>
                <span className="text-sky-300">Fleet Mean Slip</span>
                <span className="text-right text-sky-200">
                  {pt.wheelSlipAvg.toFixed(1)}%
                </span>
              </>
            )}
            <span className="text-slate-400">Soil Traction</span>
            <span className="text-right text-slate-200">{pt.soilTractionPct}%</span>
          </>
        )}
      </div>
    </div>
  );
};

function normalizeSampleForScope(
  sample: PerformanceTelemetrySample,
  scopeMode: CurveScopeMode,
  selectedBotId: string
): NormalizedPerfPoint {
  if (scopeMode === 'unit' && sample.botMetrics && sample.botMetrics[selectedBotId]) {
    const unit = sample.botMetrics[selectedBotId];
    return {
      id: sample.id,
      timeLabel: sample.timeLabel,
      simSeconds: sample.simSeconds,
      motorTempPeak: unit.motorTempC,
      motorTempAvg: unit.motorTempC,
      laserVoltPeak: unit.laserFiringVoltageV,
      laserVoltAvg: unit.laserFiringVoltageV,
      wheelSlipPeak: unit.wheelSlipPct,
      wheelSlipAvg: unit.wheelSlipPct,
      activeLaserCount: sample.activeLaserFiringCount,
      highSlipCount: sample.highSlipCount,
      soilTractionPct: sample.soilTractionPct,
      isLive: sample.isLive,
    };
  }

  return {
    id: sample.id,
    timeLabel: sample.timeLabel,
    simSeconds: sample.simSeconds,
    motorTempPeak: sample.peakMotorTempC,
    motorTempAvg: sample.avgMotorTempC,
    laserVoltPeak: sample.peakLaserFiringVoltageV,
    laserVoltAvg: sample.avgLaserFiringVoltageV,
    wheelSlipPeak: sample.peakWheelSlipPct,
    wheelSlipAvg: sample.avgWheelSlipPct,
    activeLaserCount: sample.activeLaserFiringCount,
    highSlipCount: sample.highSlipCount,
    soilTractionPct: sample.soilTractionPct,
    isLive: sample.isLive,
  };
}

export const FleetPerformanceCurvesPanel: React.FC<FleetPerformanceCurvesPanelProps> = ({
  performance,
  thermalConfig,
  nodes,
  selectedBotId,
  estopActive,
  onSelectBot,
  onTriggerLaserSweep,
}) => {
  const [scopeMode, setScopeMode] = useState<CurveScopeMode>('fleet');
  const [layoutMode, setLayoutMode] = useState<CurveLayoutMode>('synchronized');
  const [windowSpan, setWindowSpan] = useState<WindowSpanMode>('all');
  const [pausedSeries, setPausedSeries] = useState<PerformanceTelemetrySample[] | null>(null);

  const isPaused = pausedSeries !== null;
  const activeHistory = pausedSeries ?? performance.history;

  const selectedNode = useMemo(
    () => nodes.find((n) => n.device_id === selectedBotId) ?? nodes[0],
    [nodes, selectedBotId]
  );

  const chartData = useMemo<NormalizedPerfPoint[]>(() => {
    const sliced =
      windowSpan === 'recent' && activeHistory.length > 12
        ? activeHistory.slice(-12)
        : activeHistory;
    return sliced.map((s) => normalizeSampleForScope(s, scopeMode, selectedBotId));
  }, [activeHistory, windowSpan, scopeMode, selectedBotId]);

  const latestPoint = chartData[chartData.length - 1];
  const liveMotorTemp =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.motor_temp_c
      : performance.peak_motor_temp_c;
  const liveMeanMotorTemp =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.motor_temp_c
      : performance.avg_motor_temp_c;

  const liveLaserVolt =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.laser_firing_voltage_v
      : performance.avg_laser_firing_voltage_v;
  const livePeakLaserVolt =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.laser_firing_voltage_v
      : performance.peak_laser_firing_voltage_v;

  const liveWheelSlip =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.wheel_slip_pct
      : performance.peak_wheel_slip_pct;
  const liveMeanWheelSlip =
    scopeMode === 'unit' && selectedNode
      ? selectedNode.payload.wheel_slip_pct
      : performance.avg_wheel_slip_pct;

  const tempYMax = useMemo(() => {
    const maxObserved = Math.max(
      thermalConfig.tempCriticalC + 8,
      ...chartData.map((d) => d.motorTempPeak + 4)
    );
    return Math.ceil(maxObserved / 5) * 5;
  }, [chartData, thermalConfig.tempCriticalC]);

  const slipYMax = useMemo(() => {
    const maxObserved = Math.max(30, ...chartData.map((d) => d.wheelSlipPeak + 5));
    return Math.min(60, Math.ceil(maxObserved / 5) * 5);
  }, [chartData]);

  const handleTogglePause = () => {
    if (isPaused) {
      setPausedSeries(null);
    } else {
      setPausedSeries([...performance.history]);
    }
  };

  return (
    <section
      aria-label="Real-Time Motor Temperature, Laser Firing Voltage, and Wheel Slip Curves"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4"
    >
      {/* Header & Interactive Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#174D36]/10">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Real-Time Performance Curves: Motor Thermal, Laser Bus &amp; Wheel Slip
            </h2>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                estopActive
                  ? 'bg-rose-600 text-white'
                  : isPaused
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {estopActive ? 'E-STOP INHIBITED' : isPaused ? 'STREAM FROZEN' : '● LIVE 2.5s STREAM'}
            </span>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            Synchronized Recharts telemetry curves tracking stator heat (°C), 24V diode laser firing bus sag (V), and terrain traction slip (%)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Selector */}
          <div
            role="group"
            aria-label="Telemetry Scope"
            className="flex items-center gap-0.5 bg-[#F5F2E8] p-1 rounded-md text-xs"
          >
            <button
              type="button"
              onClick={() => setScopeMode('fleet')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                scopeMode === 'fleet'
                  ? 'bg-[#174D36] text-white font-semibold'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Fleet Aggregate
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('unit')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                scopeMode === 'unit'
                  ? 'bg-[#174D36] text-white font-semibold'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Selected Unit ({selectedBotId})
            </button>
          </div>

          {scopeMode === 'unit' && (
            <select
              aria-label="Select Rover for Performance Curves"
              value={selectedBotId}
              onChange={(e) => onSelectBot(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#174D36]/15 bg-[#FBF9F4] text-xs font-mono text-[#17211D] focus:outline-none focus:border-[#174D36]"
            >
              {nodes.map((n) => (
                <option key={n.device_id} value={n.device_id}>
                  {n.device_id} ({n.role})
                </option>
              ))}
            </select>
          )}

          {/* Chart Layout Mode */}
          <div
            role="group"
            aria-label="Chart Layout Mode"
            className="flex items-center gap-0.5 bg-[#F5F2E8] p-1 rounded-md text-xs"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('synchronized')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap flex items-center gap-1 transition-colors ${
                layoutMode === 'synchronized'
                  ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3-Curve Stack</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('combined')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                layoutMode === 'combined'
                  ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Multi-Axis Overlay
            </button>
          </div>

          {/* Window Span */}
          <div className="flex items-center gap-0.5 bg-[#F5F2E8] p-1 rounded-md text-xs">
            <button
              type="button"
              onClick={() => setWindowSpan('recent')}
              className={`px-2 py-1 rounded font-mono text-[11px] cursor-pointer ${
                windowSpan === 'recent'
                  ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                  : 'text-[#526457]'
              }`}
            >
              12 pts
            </button>
            <button
              type="button"
              onClick={() => setWindowSpan('all')}
              className={`px-2 py-1 rounded font-mono text-[11px] cursor-pointer ${
                windowSpan === 'all'
                  ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                  : 'text-[#526457]'
              }`}
            >
              Full ({activeHistory.length})
            </button>
          </div>

          {/* Freeze/Live & Laser Pulse */}
          <button
            type="button"
            onClick={handleTogglePause}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              isPaused
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#17211D] hover:bg-[#F5F2E8]'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          {onTriggerLaserSweep && (
            <button
              type="button"
              disabled={estopActive}
              onClick={onTriggerLaserSweep}
              className="px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-amber-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Trigger active laser firing sweep to observe live diode bus voltage curve response"
            >
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>Pulse Laser</span>
            </button>
          )}
        </div>
      </div>

      {/* 3 Live KPI Telemetry Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div
          className={`rounded-md border px-3.5 py-2.5 ${
            liveMotorTemp >= thermalConfig.tempCriticalC
              ? 'border-rose-400 bg-rose-50/45'
              : liveMotorTemp >= thermalConfig.tempWarningC
              ? 'border-amber-300 bg-amber-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#526457]">
            <span className="flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5 text-orange-600" />
              <span>{scopeMode === 'unit' ? `${selectedBotId} Motor Temp` : 'Fleet Peak / Mean Temp'}</span>
            </span>
            <Flame className="w-3.5 h-3.5 text-[#174D36]/60" />
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-[#17211D]">{liveMotorTemp.toFixed(1)}°C</span>
            {scopeMode === 'fleet' && (
              <span className="text-xs text-[#526457]">avg {liveMeanMotorTemp.toFixed(1)}°C</span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-[#526457]">
            Warn ≥{thermalConfig.tempWarningC}°C · Crit ≥{thermalConfig.tempCriticalC}°C
          </div>
        </div>

        <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#526457]">
            <span className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>{scopeMode === 'unit' ? `${selectedBotId} Laser Firing Bus` : 'Laser Diode Firing Voltage'}</span>
            </span>
            <span className="font-mono text-[10px] text-emerald-800 font-semibold">
              {performance.active_laser_firing_count}/{performance.laser_equipped_count} firing
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-amber-800">{liveLaserVolt.toFixed(2)} V</span>
            {scopeMode === 'fleet' && (
              <span className="text-xs text-[#526457]">peak {livePeakLaserVolt.toFixed(2)} V</span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-[#526457]">
            24.0V firing rail · 12.4V standby · 20.5V sag floor
          </div>
        </div>

        <div
          className={`rounded-md border px-3.5 py-2.5 ${
            liveWheelSlip >= 28
              ? 'border-rose-400 bg-rose-50/45'
              : liveWheelSlip >= 18
              ? 'border-amber-300 bg-amber-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#526457]">
            <span className="flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-rose-600" />
              <span>{scopeMode === 'unit' ? `${selectedBotId} Wheel Slip` : 'Fleet Peak / Mean Wheel Slip'}</span>
            </span>
            <span className="font-mono text-[10px] text-[#526457]">
              Grip {performance.soil_traction_pct}%
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-rose-700">{liveWheelSlip.toFixed(1)}%</span>
            {scopeMode === 'fleet' && (
              <span className="text-xs text-[#526457]">avg {liveMeanWheelSlip.toFixed(1)}%</span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-[#526457]">
            {performance.high_slip_count} UGV(s) ≥18% slip · 28% mud limit
          </div>
        </div>
      </div>

      {/* Recharts Performance Curves */}
      {layoutMode === 'synchronized' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Curve 1: Motor Temperature (°C) */}
          <div
            className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2"
            data-grid-paused={estopActive || isPaused ? 'true' : 'false'}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#17211D]">1. Motor Temperature (°C)</span>
              <span className="font-mono text-[11px] text-orange-700 font-semibold tabular-nums">
                {latestPoint ? `${latestPoint.motorTempPeak.toFixed(1)} °C` : '—'}
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  syncId="ccPerfMonitoringSync"
                  margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="perfMotorTempFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EA580C" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="#EA580C" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" />
                  <XAxis
                    dataKey="timeLabel"
                    minTickGap={24}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[20, tempYMax]}
                    tickFormatter={(v: number) => `${v}°`}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <PerfCurveTooltip
                        scopeMode={scopeMode}
                        selectedBotId={selectedBotId}
                        metric="temp"
                      />
                    }
                  />
                  <ReferenceLine
                    y={thermalConfig.tempWarningC}
                    stroke="#D97706"
                    strokeDasharray="3 3"
                  />
                  <ReferenceLine
                    y={thermalConfig.tempCriticalC}
                    stroke="#DC2626"
                    strokeDasharray="3 3"
                  />
                  <Area
                    type="monotone"
                    dataKey="motorTempPeak"
                    name="Peak Motor Temp (°C)"
                    stroke="#EA580C"
                    strokeWidth={2}
                    fill="url(#perfMotorTempFill)"
                    isAnimationActive={false}
                  />
                  {scopeMode === 'fleet' && (
                    <Line
                      type="monotone"
                      dataKey="motorTempAvg"
                      name="Mean Motor Temp (°C)"
                      stroke="#174D36"
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 2: Laser Firing Voltage (V) */}
          <div
            className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2"
            data-grid-paused={estopActive || isPaused ? 'true' : 'false'}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#17211D]">2. Laser Firing Voltage (V)</span>
              <span className="font-mono text-[11px] text-amber-700 font-semibold tabular-nums">
                {latestPoint ? `${latestPoint.laserVoltAvg.toFixed(2)} V` : '—'}
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  syncId="ccPerfMonitoringSync"
                  margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="perfLaserVoltFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#D97706" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#D97706" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" />
                  <XAxis
                    dataKey="timeLabel"
                    minTickGap={24}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 26]}
                    ticks={[0, 6, 12, 18, 24]}
                    tickFormatter={(v: number) => `${v}V`}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <PerfCurveTooltip
                        scopeMode={scopeMode}
                        selectedBotId={selectedBotId}
                        metric="voltage"
                      />
                    }
                  />
                  <ReferenceLine y={24} stroke="#059669" strokeDasharray="3 3" />
                  <ReferenceLine y={20.5} stroke="#DC2626" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="laserVoltPeak"
                    name="Peak Laser Bus (V)"
                    stroke="#D97706"
                    strokeWidth={2}
                    fill="url(#perfLaserVoltFill)"
                    isAnimationActive={false}
                  />
                  {scopeMode === 'fleet' && (
                    <Line
                      type="monotone"
                      dataKey="laserVoltAvg"
                      name="Active Laser Mean (V)"
                      stroke="#0D9488"
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 3: Wheel Slip Metrics (%) */}
          <div
            className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2"
            data-grid-paused={estopActive || isPaused ? 'true' : 'false'}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#17211D]">3. Wheel Slip Metrics (%)</span>
              <span className="font-mono text-[11px] text-rose-700 font-semibold tabular-nums">
                {latestPoint ? `${latestPoint.wheelSlipPeak.toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  syncId="ccPerfMonitoringSync"
                  margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="perfWheelSlipFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E11D48" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#E11D48" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" />
                  <XAxis
                    dataKey="timeLabel"
                    minTickGap={24}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, slipYMax]}
                    tickFormatter={(v: number) => `${v}%`}
                    tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <PerfCurveTooltip
                        scopeMode={scopeMode}
                        selectedBotId={selectedBotId}
                        metric="slip"
                      />
                    }
                  />
                  <ReferenceLine y={18} stroke="#D97706" strokeDasharray="3 3" />
                  <ReferenceLine y={28} stroke="#DC2626" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="wheelSlipPeak"
                    name="Peak Wheel Slip (%)"
                    stroke="#E11D48"
                    strokeWidth={2}
                    fill="url(#perfWheelSlipFill)"
                    isAnimationActive={false}
                  />
                  {scopeMode === 'fleet' && (
                    <Line
                      type="monotone"
                      dataKey="wheelSlipAvg"
                      name="Mean Wheel Slip (%)"
                      stroke="#2563EB"
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        /* Combined Multi-Axis Overlay View */
        <div
          className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3.5 space-y-2.5"
          data-grid-paused={estopActive || isPaused ? 'true' : 'false'}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              Correlated Multi-Axis Overlay: Motor Temp (°C) · Laser Firing Voltage (V) · Wheel Slip (%)
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-orange-700">
                <span className="w-2.5 h-0.5 bg-orange-600 inline-block" /> Motor °C (L)
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-700">
                <span className="w-2.5 h-0.5 bg-amber-600 inline-block" /> Laser V (R1)
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700">
                <span className="w-2.5 h-0.5 bg-rose-600 inline-block" /> Slip % (L)
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="combinedTempFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EA580C" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#EA580C" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="combinedSlipFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E11D48" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#E11D48" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" />
                <XAxis
                  dataKey="timeLabel"
                  minTickGap={22}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, Math.max(tempYMax, slipYMax)]}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="volt"
                  orientation="right"
                  domain={[0, 26]}
                  tickFormatter={(v: number) => `${v}V`}
                  tick={{ fontSize: 10, fill: '#B45309', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <PerfCurveTooltip
                      scopeMode={scopeMode}
                      selectedBotId={selectedBotId}
                      metric="combined"
                    />
                  }
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="motorTempPeak"
                  name="Motor Temp (°C)"
                  stroke="#EA580C"
                  strokeWidth={2}
                  fill="url(#combinedTempFill)"
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="wheelSlipPeak"
                  name="Wheel Slip (%)"
                  stroke="#E11D48"
                  strokeWidth={2}
                  fill="url(#combinedSlipFill)"
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="volt"
                  type="monotone"
                  dataKey="laserVoltAvg"
                  name="Laser Firing Voltage (V)"
                  stroke="#D97706"
                  strokeWidth={2.2}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
};
