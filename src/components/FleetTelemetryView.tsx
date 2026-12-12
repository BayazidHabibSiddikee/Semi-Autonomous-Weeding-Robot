import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Pause, Play, Radio, X, Zap } from 'lucide-react';
import { BotRole, FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';

interface FleetTelemetryViewProps {
  snapshot: FleetDigitalTwinSnapshot;
  estopActive: boolean;
  onHide?: () => void;
}

type RoleFilter = 'all' | BotRole;

interface RobotTelemetryDatum {
  deviceId: string;
  shortId: string;
  role: BotRole;
  state: string;
  isCharging: boolean;
  autoRechargeTriggered: boolean;
  operationalStatus: 'Charging' | 'Auto-Chg' | 'Active';
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  batteryPct: number;
  batteryVoltageV: number;
  motorCurrentA: number;
  powerW: number;
  rssiDbm: number;
  signalStrengthScore: number;
  snrDb: number;
  speedMps: number;
}

interface TelemetryTimePoint {
  timeLabel: string;
  batteryVoltageV: number;
  motorCurrentA: number;
  rssiDbm: number;
}

const CHART_MARGIN = { top: 8, right: 8, left: -12, bottom: 2 };
const RSSI_FLOOR_DBM = -115;
const MAX_HISTORY_POINTS = 24;

function formatShortBotId(deviceId: string): string {
  return deviceId
    .replace('rover-0', 'R')
    .replace('rover-', 'R')
    .replace('scout-0', 'S')
    .replace('scout-', 'S')
    .replace('pest-0', 'P')
    .replace('pest-', 'P')
    .replace('aqua-0', 'A')
    .replace('aqua-', 'A')
    .replace('cargo-0', 'T')
    .replace('cargo-', 'T');
}

function getVoltageColor(v: number, state: string): string {
  if (state === 'CHARGING') return '#10B981';
  if (state === 'RETURNING') return '#0284C7';
  if (v >= 22.8) return '#059669';
  if (v >= 21.4) return '#D97706';
  return '#DC2626';
}

function getCurrentColor(amps: number, state: string): string {
  if (state === 'HOLD' || amps <= 0.1) return '#94A3B8';
  if (amps >= 3.0) return '#D97706';
  return '#0284C7';
}

function getSignalColor(rssiDbm: number, online: boolean): string {
  if (!online || rssiDbm < -85) return '#DC2626';
  if (rssiDbm < -72) return '#D97706';
  return '#059669';
}

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: RobotTelemetryDatum }>;
  metric: 'voltage' | 'current' | 'signal';
}

const RobotBarTooltip: React.FC<BarTooltipProps> = ({ active, payload, metric }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-md border border-[#174D36]/20 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-mono font-semibold text-emerald-300">{row.deviceId}</span>
        <span className="text-slate-300 capitalize">
          {row.role} ·{' '}
          <span className={row.isCharging ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
            {row.operationalStatus}
          </span>{' '}
          ({row.state})
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className={metric === 'voltage' ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
          Battery Voltage
        </span>
        <span className="text-right font-semibold text-white">
          {row.batteryVoltageV.toFixed(2)} V ({row.batteryPct}%)
        </span>
        <span className={metric === 'current' ? 'text-sky-300 font-semibold' : 'text-slate-300'}>
          Motor Current
        </span>
        <span className="text-right font-semibold text-white">
          {row.motorCurrentA.toFixed(2)} A ({row.powerW.toFixed(0)} W)
        </span>
        <span className={metric === 'signal' ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
          Signal Strength
        </span>
        <span className="text-right font-semibold text-white">
          {row.online ? `${row.rssiDbm} dBm (${row.linkMode})` : 'OFFLINE'}
        </span>
      </div>
    </div>
  );
};

interface StreamTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TelemetryTimePoint }>;
  targetLabel: string;
}

const StreamLineTooltip: React.FC<StreamTooltipProps> = ({ active, payload, targetLabel }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-md border border-[#174D36]/20 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">{targetLabel}</span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-emerald-300">Battery Voltage</span>
        <span className="text-right font-semibold">{pt.batteryVoltageV.toFixed(2)} V</span>
        <span className="text-sky-300">Motor Current</span>
        <span className="text-right font-semibold">{pt.motorCurrentA.toFixed(2)} A</span>
        <span className="text-amber-300">Signal Strength</span>
        <span className="text-right font-semibold">{pt.rssiDbm.toFixed(0)} dBm</span>
      </div>
    </div>
  );
};

export const FleetTelemetryView: React.FC<FleetTelemetryViewProps> = ({
  snapshot,
  estopActive,
  onHide,
}) => {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [selectedBotId, setSelectedBotId] = useState<string>('fleet-avg');
  const [streamPaused, setStreamPaused] = useState<boolean>(false);
  const [frozenSnapshot, setFrozenSnapshot] = useState<FleetDigitalTwinSnapshot | null>(null);

  const activeSnapshot = streamPaused && frozenSnapshot ? frozenSnapshot : snapshot;

  // Map active robots from snapshot into clean Recharts data objects
  const allRobots = useMemo<RobotTelemetryDatum[]>(
    () =>
      activeSnapshot.nodes.map((node) => {
        const voltage =
          typeof node.payload.battery_voltage_v === 'number'
            ? node.payload.battery_voltage_v
            : Number((20.2 + (node.payload.battery_pct / 100) * 5.0).toFixed(2));
        const current =
          typeof node.payload.motor_current_a === 'number'
            ? node.payload.motor_current_a
            : Number((node.payload.speed_mps * 1.45).toFixed(2));
        const powerW = typeof node.payload.power_w === 'number' ? node.payload.power_w : 38;
        const rssi = node.online ? node.payload.rssi_dbm : RSSI_FLOOR_DBM;
        const isCharging = Boolean(
          !estopActive && (node.payload.recharging || node.payload.state === 'CHARGING')
        );
        const autoRechargeTriggered = Boolean(
          !estopActive && node.payload.auto_recharge_triggered
        );
        return {
          deviceId: node.device_id,
          shortId: formatShortBotId(node.device_id),
          role: node.role,
          state: estopActive ? 'ESTOP' : node.payload.state,
          isCharging,
          autoRechargeTriggered,
          operationalStatus: autoRechargeTriggered
            ? 'Auto-Chg'
            : isCharging
            ? 'Charging'
            : 'Active',
          online: node.online,
          linkMode: node.link_mode,
          batteryPct: node.payload.battery_pct,
          batteryVoltageV: voltage,
          motorCurrentA: estopActive ? 0.01 : current,
          powerW: estopActive ? 4.5 : powerW,
          rssiDbm: rssi,
          signalStrengthScore: Math.max(2, Math.round(rssi - RSSI_FLOOR_DBM)),
          snrDb: node.online ? node.payload.snr_db : 0,
          speedMps: estopActive ? 0 : node.payload.speed_mps,
        };
      }),
    [activeSnapshot.nodes, estopActive]
  );

  const filteredRobots = useMemo(
    () =>
      roleFilter === 'all' ? allRobots : allRobots.filter((bot) => bot.role === roleFilter),
    [allRobots, roleFilter]
  );

  // Rolling per-robot & fleet-average time-series history (throttled ~550ms)
  const historyRef = useRef<Record<string, TelemetryTimePoint[]>>({});
  const lastSampleMsRef = useRef<number>(0);
  const [historyRevision, setHistoryRevision] = useState<number>(0);

  useEffect(() => {
    if (streamPaused) return;
    const nowMs = Date.now();
    if (lastSampleMsRef.current !== 0 && nowMs - lastSampleMsRef.current < 550) {
      return;
    }
    lastSampleMsRef.current = nowMs;

    const now = new Date();
    const timeLabel = now.toLocaleTimeString([], {
      hour12: false,
      minute: '2-digit',
      second: '2-digit',
    });

    const sourceList = filteredRobots.length > 0 ? filteredRobots : allRobots;
    if (sourceList.length === 0) return;

    const avgVoltage =
      sourceList.reduce((acc, b) => acc + b.batteryVoltageV, 0) / sourceList.length;
    const avgCurrent =
      sourceList.reduce((acc, b) => acc + b.motorCurrentA, 0) / sourceList.length;
    const avgRssi = sourceList.reduce((acc, b) => acc + b.rssiDbm, 0) / sourceList.length;

    const pushSample = (key: string, point: TelemetryTimePoint) => {
      const prev = historyRef.current[key] ?? [];
      historyRef.current[key] = [...prev.slice(-(MAX_HISTORY_POINTS - 1)), point];
    };

    pushSample('fleet-avg', {
      timeLabel,
      batteryVoltageV: Number(avgVoltage.toFixed(2)),
      motorCurrentA: Number(avgCurrent.toFixed(2)),
      rssiDbm: Number(avgRssi.toFixed(1)),
    });

    for (const bot of allRobots) {
      pushSample(bot.deviceId, {
        timeLabel,
        batteryVoltageV: bot.batteryVoltageV,
        motorCurrentA: bot.motorCurrentA,
        rssiDbm: bot.rssiDbm,
      });
    }

    setHistoryRevision((r) => r + 1);
  }, [allRobots, filteredRobots, streamPaused]);

  const effectiveTargetId =
    selectedBotId === 'fleet-avg' || allRobots.some((b) => b.deviceId === selectedBotId)
      ? selectedBotId
      : 'fleet-avg';

  const streamSeries = useMemo<TelemetryTimePoint[]>(() => {
    void historyRevision;
    return historyRef.current[effectiveTargetId] ?? [];
  }, [effectiveTargetId, historyRevision]);

  const summary = useMemo(() => {
    if (filteredRobots.length === 0) {
      return {
        onlineCount: 0,
        chargingCount: 0,
        activeCount: 0,
        meshCount: 0,
        avgVoltage: 0,
        minVoltage: 0,
        maxVoltage: 0,
        totalCurrent: 0,
        avgCurrent: 0,
        avgRssi: null as number | null,
        avgSnr: 0,
      };
    }
    const online = filteredRobots.filter((b) => b.online);
    const chargingCount = filteredRobots.filter((b) => b.isCharging).length;
    const activeCount = filteredRobots.length - chargingCount;
    const meshCount = filteredRobots.filter((b) => b.linkMode === 'mesh').length;
    const voltages = filteredRobots.map((b) => b.batteryVoltageV);
    const totalCurrent = filteredRobots.reduce((acc, b) => acc + b.motorCurrentA, 0);
    const avgVoltage = voltages.reduce((acc, v) => acc + v, 0) / voltages.length;
    const avgRssi =
      online.length > 0
        ? Math.round(online.reduce((acc, b) => acc + b.rssiDbm, 0) / online.length)
        : null;
    const avgSnr =
      online.length > 0 ? online.reduce((acc, b) => acc + b.snrDb, 0) / online.length : 0;

    return {
      onlineCount: online.length,
      chargingCount,
      activeCount,
      meshCount,
      avgVoltage,
      minVoltage: Math.min(...voltages),
      maxVoltage: Math.max(...voltages),
      totalCurrent,
      avgCurrent: totalCurrent / filteredRobots.length,
      avgRssi,
      avgSnr,
    };
  }, [filteredRobots]);

  const weedingCount = useMemo(
    () => allRobots.filter((b) => b.role === 'weeding').length,
    [allRobots]
  );
  const scoutCount = useMemo(
    () => allRobots.filter((b) => b.role === 'surveillance').length,
    [allRobots]
  );
  const pestGuardCount = useMemo(
    () => allRobots.filter((b) => b.role === 'pest_control').length,
    [allRobots]
  );
  const waterFeederCount = useMemo(
    () => allRobots.filter((b) => b.role === 'water_feeder').length,
    [allRobots]
  );
  const transportCount = useMemo(
    () => allRobots.filter((b) => b.role === 'transport').length,
    [allRobots]
  );

  const handleTogglePause = () => {
    setStreamPaused((prev) => {
      if (!prev) {
        setFrozenSnapshot(snapshot);
      } else {
        setFrozenSnapshot(null);
      }
      return !prev;
    });
  };

  const targetStreamLabel =
    effectiveTargetId === 'fleet-avg'
      ? roleFilter === 'all'
        ? 'Fleet Average'
        : `${
            roleFilter === 'weeding'
              ? 'Weeding'
              : roleFilter === 'surveillance'
              ? 'Surveillance'
              : roleFilter === 'water_feeder'
              ? 'Water Bots'
              : roleFilter === 'transport'
              ? 'Transport'
              : 'Pest Guard'
          } Mean`
      : effectiveTargetId;

  const angleLabels = filteredRobots.length > 14;

  return (
    <section
      aria-label="Fleet Telemetry"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-5"
    >
      {/* Header & Role Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#174D36]/12 pb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-base font-semibold text-slate-900">Fleet Telemetry</h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 tabular-nums">
            <span>{summary.activeCount} active</span>
            <span aria-hidden="true">·</span>
            <span className={summary.chargingCount > 0 ? 'text-amber-700 font-medium' : ''}>
              {summary.chargingCount} charging
            </span>
            <span aria-hidden="true">·</span>
            <span>{summary.onlineCount} online</span>
            <span aria-hidden="true">·</span>
            <span>Mean {summary.avgVoltage.toFixed(2)} V</span>
            <span aria-hidden="true">·</span>
            <span>
              Signal {summary.avgRssi !== null ? `${summary.avgRssi} dBm` : 'Offline'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={activeSnapshot.auto_recharge.enabled ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
              Auto-Recharge &lt;{activeSnapshot.auto_recharge.threshold_pct}%:{' '}
              {activeSnapshot.auto_recharge.enabled ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Filter fleet telemetry by robot role"
            className="flex items-center gap-1 p-1 bg-[#F2F6F3] border border-[#174D36]/10 rounded-lg"
          >
            {(
              [
                { id: 'all', label: `All (${allRobots.length})` },
                { id: 'weeding', label: `Weeding (${weedingCount})` },
                { id: 'surveillance', label: `Surveillance (${scoutCount})` },
                { id: 'pest_control', label: `Pest Guards (${pestGuardCount})` },
                { id: 'water_feeder', label: `Water Bots (${waterFeederCount})` },
                { id: 'transport', label: `Transport (${transportCount})` },
              ] as const
            ).map((opt) => {
              const active = roleFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleFilter(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleTogglePause}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              streamPaused
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-[#F7F8F2] border-[#174D36]/15 text-slate-700 hover:border-emerald-400'
            }`}
          >
            {streamPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{streamPaused ? 'Resume Stream' : 'Freeze Frame'}</span>
          </button>

          {onHide && (
            <button
              type="button"
              onClick={onHide}
              title="Hide Fleet Telemetry view"
              aria-label="Hide Fleet Telemetry view"
              className="p-1.5 rounded-lg border border-[#174D36]/15 bg-[#F7F8F2] hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {filteredRobots.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-[#FAFDFB] p-8 text-center space-y-3">
          <Radio className="w-6 h-6 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <div className="text-sm font-medium text-slate-800">
              No robots match the selected role filter
            </div>
            <p className="text-xs text-slate-500">
              Reset the filter to inspect battery voltage, motor current, and signal strength across all active units.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
          >
            Show All Robots
          </button>
        </div>
      ) : (
        <>
          {/* 4-Column Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-1">
            <div>
              <div className="text-[11px] text-slate-500">Active vs Charging Fleet</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                {summary.activeCount}
                <span className="text-xs font-normal text-slate-500 mx-1">active</span>
                <span className="text-amber-700 text-lg font-semibold">· {summary.chargingCount} chg</span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-emerald-700 mt-0.5">
                {summary.onlineCount}/{filteredRobots.length} online · {summary.meshCount} mesh hop
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Avg Battery Voltage (6S Pack)</div>
              <div
                className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
                  summary.avgVoltage >= 22.8
                    ? 'text-emerald-700'
                    : summary.avgVoltage >= 21.4
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                {summary.avgVoltage.toFixed(2)}
                <span className="text-xs font-normal text-slate-500 ml-1">V</span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                Range {summary.minVoltage.toFixed(2)}–{summary.maxVoltage.toFixed(2)} V
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Fleet Drive Motor Current</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-sky-800 mt-0.5">
                {summary.totalCurrent.toFixed(1)}
                <span className="text-xs font-normal text-slate-500 ml-1">A</span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                Mean {summary.avgCurrent.toFixed(2)} A / robot
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Mean RF Signal Strength</div>
              <div
                className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
                  summary.avgRssi === null || summary.avgRssi < -85
                    ? 'text-rose-700'
                    : summary.avgRssi < -72
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {summary.avgRssi !== null ? summary.avgRssi : 'OFFLINE'}
                {summary.avgRssi !== null && (
                  <span className="text-xs font-normal text-slate-500 ml-1">dBm</span>
                )}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                Mean SNR {summary.avgSnr.toFixed(1)} dB · {activeSnapshot.radio.transport}
              </div>
            </div>
          </div>

          {/* Per-Robot Recharts Multi-Metric Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 pt-3 border-t border-[#174D36]/12">
            {/* Chart 1: Battery Voltage per Robot */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Battery Voltage (V)
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  21.2 V low cutoff
                </span>
              </div>
              <div className="h-52 w-full rounded-md border border-[#174D36]/10 bg-[#FAFDFB] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredRobots} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" vertical={false} />
                    <XAxis
                      dataKey="shortId"
                      tick={{
                        fontSize: angleLabels ? 9 : 10,
                        fill: '#64748B',
                        fontFamily: 'IBM Plex Mono, monospace',
                      }}
                      interval={0}
                      angle={angleLabels ? -35 : 0}
                      textAnchor={angleLabels ? 'end' : 'middle'}
                      height={angleLabels ? 28 : 20}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[19.5, 25.8]}
                      ticks={[20, 21.5, 23, 24.5, 25.5]}
                      tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v).toFixed(0)}V`}
                    />
                    <Tooltip content={<RobotBarTooltip metric="voltage" />} />
                    <ReferenceLine y={21.2} stroke="#DC2626" strokeDasharray="4 3" strokeWidth={1.1} />
                    <Bar
                      dataKey="batteryVoltageV"
                      name="Battery Voltage (V)"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(data) => {
                        const clicked = (data as unknown as RobotTelemetryDatum)?.deviceId;
                        if (clicked) setSelectedBotId(clicked);
                      }}
                    >
                      {filteredRobots.map((entry) => (
                        <Cell
                          key={entry.deviceId}
                          fill={getVoltageColor(entry.batteryVoltageV, entry.state)}
                          fillOpacity={
                            effectiveTargetId === 'fleet-avg' ||
                            effectiveTargetId === entry.deviceId
                              ? 0.9
                              : 0.42
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Motor Current per Robot */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Motor Current (A)
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  3.0 A high load
                </span>
              </div>
              <div className="h-52 w-full rounded-md border border-[#174D36]/10 bg-[#FAFDFB] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredRobots} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" vertical={false} />
                    <XAxis
                      dataKey="shortId"
                      tick={{
                        fontSize: angleLabels ? 9 : 10,
                        fill: '#64748B',
                        fontFamily: 'IBM Plex Mono, monospace',
                      }}
                      interval={0}
                      angle={angleLabels ? -35 : 0}
                      textAnchor={angleLabels ? 'end' : 'middle'}
                      height={angleLabels ? 28 : 20}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, (max: number) => Math.max(4.2, Math.ceil((max + 0.6) * 2) / 2)]}
                      tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v).toFixed(1)}A`}
                    />
                    <Tooltip content={<RobotBarTooltip metric="current" />} />
                    <ReferenceLine y={3.0} stroke="#D97706" strokeDasharray="4 3" strokeWidth={1.1} />
                    <Bar
                      dataKey="motorCurrentA"
                      name="Motor Current (A)"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(data) => {
                        const clicked = (data as unknown as RobotTelemetryDatum)?.deviceId;
                        if (clicked) setSelectedBotId(clicked);
                      }}
                    >
                      {filteredRobots.map((entry) => (
                        <Cell
                          key={entry.deviceId}
                          fill={getCurrentColor(entry.motorCurrentA, entry.state)}
                          fillOpacity={
                            effectiveTargetId === 'fleet-avg' ||
                            effectiveTargetId === entry.deviceId
                              ? 0.9
                              : 0.42
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 3: Signal Strength per Robot */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Signal Strength (dBm)
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  -85 dBm sensitivity floor
                </span>
              </div>
              <div className="h-52 w-full rounded-md border border-[#174D36]/10 bg-[#FAFDFB] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredRobots} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" vertical={false} />
                    <XAxis
                      dataKey="shortId"
                      tick={{
                        fontSize: angleLabels ? 9 : 10,
                        fill: '#64748B',
                        fontFamily: 'IBM Plex Mono, monospace',
                      }}
                      interval={0}
                      angle={angleLabels ? -35 : 0}
                      textAnchor={angleLabels ? 'end' : 'middle'}
                      height={angleLabels ? 28 : 20}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 75]}
                      ticks={[10, 30, 50, 70]}
                      tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v) + RSSI_FLOOR_DBM}`}
                    />
                    <Tooltip content={<RobotBarTooltip metric="signal" />} />
                    <ReferenceLine
                      y={-85 - RSSI_FLOOR_DBM}
                      stroke="#DC2626"
                      strokeDasharray="4 3"
                      strokeWidth={1.1}
                    />
                    <Bar
                      dataKey="signalStrengthScore"
                      name="Signal Strength (dBm)"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(data) => {
                        const clicked = (data as unknown as RobotTelemetryDatum)?.deviceId;
                        if (clicked) setSelectedBotId(clicked);
                      }}
                    >
                      {filteredRobots.map((entry) => (
                        <Cell
                          key={entry.deviceId}
                          fill={getSignalColor(entry.rssiDbm, entry.online)}
                          fillOpacity={
                            effectiveTargetId === 'fleet-avg' ||
                            effectiveTargetId === entry.deviceId
                              ? 0.9
                              : 0.42
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Live Time-Series Stream + Active Telemetry Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#174D36]/12 items-stretch">
            {/* Live Multi-Metric LineChart */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Live Telemetry Waveform
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    · {targetStreamLabel}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span>Inspect:</span>
                  <select
                    aria-label="Inspect robot live telemetry waveform"
                    value={effectiveTargetId}
                    onChange={(e) => setSelectedBotId(e.target.value)}
                    className="rounded-md border border-[#174D36]/15 bg-[#FAFDFB] px-2 py-1 text-xs font-mono text-slate-800 cursor-pointer"
                  >
                    <option value="fleet-avg">Fleet Average</option>
                    {filteredRobots.map((b) => (
                      <option key={b.deviceId} value={b.deviceId}>
                        {b.deviceId} ({b.role})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="h-52 w-full rounded-md border border-[#174D36]/10 bg-[#FAFDFB] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={streamSeries}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" vertical={false} />
                    <XAxis
                      dataKey="timeLabel"
                      tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                      minTickGap={20}
                    />
                    <YAxis
                      yAxisId="voltage"
                      domain={[19.5, 25.8]}
                      tick={{ fontSize: 10, fill: '#059669', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v).toFixed(0)}V`}
                    />
                    <YAxis
                      yAxisId="current"
                      orientation="right"
                      domain={[0, 6]}
                      tick={{ fontSize: 10, fill: '#0284C7', fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v).toFixed(1)}A`}
                    />
                    <YAxis yAxisId="rssi" hide domain={[-115, -40]} />
                    <Tooltip content={<StreamLineTooltip targetLabel={targetStreamLabel} />} />
                    <Line
                      yAxisId="voltage"
                      type="monotone"
                      dataKey="batteryVoltageV"
                      name="Battery Voltage (V)"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="current"
                      type="monotone"
                      dataKey="motorCurrentA"
                      name="Motor Current (A)"
                      stroke="#0284C7"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="rssi"
                      type="monotone"
                      dataKey="rssiDbm"
                      name="Signal Strength (dBm)"
                      stroke="#D97706"
                      strokeWidth={1.75}
                      strokeDasharray="4 2"
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-emerald-600 inline-block" />
                  Battery Voltage (V)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-sky-600 inline-block" />
                  Motor Current (A)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-amber-600 inline-block" />
                  Signal Strength (dBm)
                </span>
              </div>
            </div>

            {/* Compact Robot Telemetry Ledger */}
            <div className="lg:col-span-5 flex flex-col space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">Active Unit Telemetry Ledger</span>
                <span className="text-[11px] text-slate-500">Click row to isolate waveform</span>
              </div>
              <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden flex-1">
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#F2F6F3] border-b border-[#174D36]/12 text-[11px] text-slate-600">
                      <tr>
                        <th className="py-2 px-2.5 font-semibold">Robot</th>
                        <th className="py-2 px-2 font-semibold">Status</th>
                        <th className="py-2 px-2 font-semibold text-right">Voltage</th>
                        <th className="py-2 px-2 font-semibold text-right">Motor</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Signal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                      {filteredRobots.map((bot) => {
                        const isSelected = effectiveTargetId === bot.deviceId;
                        return (
                          <tr
                            key={bot.deviceId}
                            onClick={() =>
                              setSelectedBotId((prev) =>
                                prev === bot.deviceId ? 'fleet-avg' : bot.deviceId
                              )
                            }
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-50/90 text-slate-900'
                                : 'hover:bg-white text-slate-700'
                            }`}
                          >
                            <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                              {bot.deviceId}
                            </td>
                            <td className="py-1.5 px-2 font-sans text-[11px]">
                              {bot.autoRechargeTriggered ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                                  <Zap className="w-3 h-3 text-rose-500 fill-rose-400 shrink-0" />
                                  Auto &lt;{activeSnapshot.auto_recharge.threshold_pct}%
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
                                bot.batteryVoltageV < 21.4
                                  ? 'text-rose-700'
                                  : bot.batteryVoltageV < 22.8
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {bot.batteryVoltageV.toFixed(2)} V
                            </td>
                            <td className="py-1.5 px-2 text-right text-sky-800">
                              {bot.motorCurrentA.toFixed(2)} A
                            </td>
                            <td
                              className={`py-1.5 px-2.5 text-right ${
                                !bot.online || bot.rssiDbm < -85
                                  ? 'text-rose-700'
                                  : bot.rssiDbm < -72
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {bot.online ? `${bot.rssiDbm} dBm` : 'OFFLINE'}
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
        </>
      )}
    </section>
  );
};
