import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, RadioReceiver } from 'lucide-react';
import { BotRole, FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';

interface SensorHealthPanelProps {
  nodes: FleetDigitalTwinSnapshot['nodes'];
  gatewayFailed: boolean;
  configuredPacketLossPct: number;
  selectedBotId?: string;
  onSelectBot?: (deviceId: string) => void;
}

type HealthFilter = 'all' | 'warning' | 'healthy';
type RoleFilter = 'all' | BotRole;

interface SensorHealthDatum {
  deviceId: string;
  shortId: string;
  role: BotRole;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  nextHop: string | null;
  rssiDbm: number;
  snrDb: number;
  txPackets: number;
  rxPackets: number;
  droppedPackets: number;
  packetLossPct: number;
  connectivityPct: number;
  status: 'Healthy' | 'Warning';
}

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

function getConnectivityBarColor(connectivityPct: number): string {
  if (connectivityPct < 80) return '#DC2626';
  if (connectivityPct < 90) return '#D97706';
  return '#059669';
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: SensorHealthDatum }>;
}

const SensorHealthTooltip: React.FC<ChartTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-[#174D36]/20 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1 min-w-[210px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-mono font-semibold text-emerald-300">{row.deviceId}</span>
        <span
          className={`font-semibold ${
            row.status === 'Warning' ? 'text-rose-300' : 'text-emerald-300'
          }`}
        >
          {row.status}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-slate-300">Connectivity</span>
        <span
          className={`text-right font-semibold ${
            row.connectivityPct < 80 ? 'text-rose-300' : 'text-emerald-300'
          }`}
        >
          {row.connectivityPct.toFixed(1)}%
        </span>
        <span className="text-slate-300">Packet Loss</span>
        <span className="text-right text-amber-300 font-semibold">
          {row.packetLossPct.toFixed(1)}%
        </span>
        <span className="text-slate-300">Packets (Rx / Tx)</span>
        <span className="text-right text-slate-200">
          {row.rxPackets} / {row.txPackets}
        </span>
        <span className="text-slate-300">Dropped Frames</span>
        <span className="text-right text-slate-200">{row.droppedPackets}</span>
        <span className="text-slate-300">RF Link</span>
        <span className="text-right text-slate-200">
          {row.online ? `${row.rssiDbm} dBm (${row.linkMode})` : 'OFFLINE'}
        </span>
      </div>
    </div>
  );
};

export const SensorHealthPanel: React.FC<SensorHealthPanelProps> = ({
  nodes,
  gatewayFailed,
  configuredPacketLossPct,
  selectedBotId,
  onSelectBot,
}) => {
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const allRobots = useMemo<SensorHealthDatum[]>(() => {
    return nodes.map((n) => {
      const connectivityPct =
        typeof n.payload.sensor_connectivity_pct === 'number'
          ? n.payload.sensor_connectivity_pct
          : n.online
          ? 100
          : 0;
      const packetLossPct =
        typeof n.payload.sensor_packet_loss_pct === 'number'
          ? n.payload.sensor_packet_loss_pct
          : Number((100 - connectivityPct).toFixed(1));
      const status: 'Healthy' | 'Warning' =
        connectivityPct < 80 || n.payload.sensor_health_status === 'Warning'
          ? 'Warning'
          : 'Healthy';

      return {
        deviceId: n.device_id,
        shortId: formatShortBotId(n.device_id),
        role: n.role,
        online: n.online,
        linkMode: n.link_mode,
        nextHop: n.next_hop,
        rssiDbm: n.payload.rssi_dbm,
        snrDb: n.payload.snr_db,
        txPackets: n.payload.sensor_tx_packets ?? 0,
        rxPackets: n.payload.sensor_rx_packets ?? 0,
        droppedPackets: n.payload.sensor_dropped_packets ?? 0,
        packetLossPct,
        connectivityPct,
        status,
      };
    });
  }, [nodes]);

  const roleScopedRobots = useMemo(
    () => (roleFilter === 'all' ? allRobots : allRobots.filter((b) => b.role === roleFilter)),
    [allRobots, roleFilter]
  );

  const warningBots = useMemo(
    () => roleScopedRobots.filter((b) => b.status === 'Warning'),
    [roleScopedRobots]
  );

  const healthyBots = useMemo(
    () => roleScopedRobots.filter((b) => b.status === 'Healthy'),
    [roleScopedRobots]
  );

  const filteredRobots = useMemo(() => {
    if (healthFilter === 'warning') return warningBots;
    if (healthFilter === 'healthy') return healthyBots;
    return roleScopedRobots;
  }, [healthFilter, healthyBots, roleScopedRobots, warningBots]);

  const sortedLedgerRobots = useMemo(() => {
    return [...filteredRobots].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'Warning' ? -1 : 1;
      return a.connectivityPct - b.connectivityPct;
    });
  }, [filteredRobots]);

  const metrics = useMemo(() => {
    if (roleScopedRobots.length === 0) {
      return {
        avgConnectivityPct: 100,
        avgPacketLossPct: 0,
        totalDropped: 0,
        totalTx: 0,
      };
    }
    const sumConn = roleScopedRobots.reduce((acc, b) => acc + b.connectivityPct, 0);
    const sumLoss = roleScopedRobots.reduce((acc, b) => acc + b.packetLossPct, 0);
    const totalDropped = roleScopedRobots.reduce((acc, b) => acc + b.droppedPackets, 0);
    const totalTx = roleScopedRobots.reduce((acc, b) => acc + b.txPackets, 0);

    return {
      avgConnectivityPct: Number((sumConn / roleScopedRobots.length).toFixed(1)),
      avgPacketLossPct: Number((sumLoss / roleScopedRobots.length).toFixed(1)),
      totalDropped,
      totalTx,
    };
  }, [roleScopedRobots]);

  const angleLabels = filteredRobots.length > 14;

  return (
    <section
      aria-label="Sensor Health and Packet Loss Monitor"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header & Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#174D36]/10 pb-3.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <RadioReceiver className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Sensor Health &amp; Packet Loss Monitor
            </h2>
          </div>
          <div className="text-xs text-[#526457] flex flex-wrap items-center gap-x-2 tabular-nums">
            <span>{healthyBots.length} healthy (&ge;80%)</span>
            <span aria-hidden="true">·</span>
            <span className={warningBots.length > 0 ? 'text-rose-700 font-semibold' : ''}>
              {warningBots.length} warning (&lt;80%)
            </span>
            <span aria-hidden="true">·</span>
            <span>Mean connectivity {metrics.avgConnectivityPct.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>Packet loss {metrics.avgPacketLossPct.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>Channel baseline {configuredPacketLossPct}%</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Filter sensor health by status"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            {(
              [
                { id: 'all', label: `All (${roleScopedRobots.length})` },
                { id: 'warning', label: `Warning (${warningBots.length})` },
                { id: 'healthy', label: `Healthy (${healthyBots.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHealthFilter(opt.id)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  healthFilter === opt.id
                    ? opt.id === 'warning' && warningBots.length > 0
                      ? 'bg-rose-700 text-white'
                      : 'bg-white text-[#17211D] shadow-xs'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter sensor health by robot role"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            {(
              [
                { id: 'all', label: 'All Roles' },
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
                onClick={() => setRoleFilter(opt.id)}
                className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  roleFilter === opt.id
                    ? 'bg-white text-[#17211D] shadow-xs'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Low-Connectivity Warning Callout (only shown when >= 1 unit < 80%) */}
      {(warningBots.length > 0 || gatewayFailed) && (
        <div
          role="status"
          className="rounded-md border border-rose-300 bg-rose-50/75 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            <span className="font-semibold">
              {gatewayFailed
                ? 'Gateway Outage: All robot telemetry sensors are experiencing packet loss.'
                : `Sensor Connectivity Warning (<80% threshold): ${warningBots.length} ${
                    warningBots.length === 1 ? 'robot requires' : 'robots require'
                  } RF link inspection.`}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-rose-800">
            {warningBots
              .slice(0, 5)
              .map((b) => `${b.deviceId} (${b.connectivityPct.toFixed(0)}%)`)
              .join(' · ')}
            {warningBots.length > 5 ? ` · +${warningBots.length - 5} more` : ''}
          </div>
        </div>
      )}

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-1">
        <div>
          <div className="text-[11px] text-[#526457]">Fleet Sensor Connectivity</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              metrics.avgConnectivityPct < 80
                ? 'text-rose-700'
                : metrics.avgConnectivityPct < 90
                ? 'text-amber-700'
                : 'text-[#174D36]'
            }`}
          >
            {metrics.avgConnectivityPct.toFixed(1)}
            <span className="text-xs font-normal text-[#526457] ml-0.5">%</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            Target &ge;80.0% per unit
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Mean Packet Loss Rate</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              metrics.avgPacketLossPct > 20
                ? 'text-rose-700'
                : metrics.avgPacketLossPct > 10
                ? 'text-amber-700'
                : 'text-[#17211D]'
            }`}
          >
            {metrics.avgPacketLossPct.toFixed(1)}
            <span className="text-xs font-normal text-[#526457] ml-0.5">%</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            20-frame sliding telemetry window
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Units Below 80% Warning</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              warningBots.length > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {warningBots.length}
            <span className="text-xs font-normal text-[#526457] mx-1">/</span>
            {roleScopedRobots.length}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            {warningBots.length === 0 ? 'All sensors nominal' : 'Connectivity degraded'}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Total Dropped Sensor Frames</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#17211D] mt-0.5">
            {metrics.totalDropped}
            <span className="text-xs font-normal text-[#526457] ml-1">
              / {metrics.totalTx} tx
            </span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#526457] mt-0.5">
            Cumulative session packet accounting
          </div>
        </div>
      </div>

      {/* Main Split: Per-Robot Connectivity BarChart + Individual Sensor Health Ledger */}
      {filteredRobots.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#174D36]/20 bg-[#FBF9F4] p-6 text-center text-xs text-[#526457]">
          No robots match the selected Sensor Health filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#174D36]/10 items-stretch">
          <div className="lg:col-span-6 flex flex-col space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#17211D]">
                Per-Robot Sensor Connectivity (%)
              </span>
              <span className="font-mono tabular-nums text-[11px] text-amber-700">
                80% warning cutoff
              </span>
            </div>
            <div className="h-60 w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={filteredRobots}
                  margin={{ top: 10, right: 8, left: -14, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(23,77,54,0.12)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortId"
                    tick={{
                      fontSize: angleLabels ? 9 : 10,
                      fill: '#526457',
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                    interval={0}
                    angle={angleLabels ? -35 : 0}
                    textAnchor={angleLabels ? 'end' : 'middle'}
                    height={angleLabels ? 30 : 20}
                    axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{
                      fontSize: 10,
                      fill: '#174D36',
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(23, 77, 54, 0.06)' }}
                    content={<SensorHealthTooltip />}
                  />
                  <ReferenceLine
                    y={80}
                    stroke="#D97706"
                    strokeDasharray="4 3"
                    strokeWidth={1.35}
                  />
                  <Bar
                    dataKey="connectivityPct"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                    cursor="pointer"
                    onClick={(data) => {
                      const clicked = (data as unknown as SensorHealthDatum)?.deviceId;
                      if (clicked && onSelectBot) onSelectBot(clicked);
                    }}
                  >
                    {filteredRobots.map((entry) => (
                      <Cell
                        key={entry.deviceId}
                        fill={getConnectivityBarColor(entry.connectivityPct)}
                        fillOpacity={
                          !selectedBotId || selectedBotId === entry.deviceId ? 0.92 : 0.48
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Individual Robot Sensor Packet Loss Table */}
          <div className="lg:col-span-6 flex flex-col space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#17211D]">
                Individual Robot Sensor Packet Loss Ledger
              </span>
              <span className="text-[11px] text-[#526457]">Sorted lowest connectivity</span>
            </div>
            <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden flex-1">
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#F2F6F3] border-b border-[#174D36]/12 text-[11px] text-[#526457]">
                    <tr>
                      <th className="py-2 px-2.5 font-semibold">Robot</th>
                      <th className="py-2 px-2 font-semibold">Link</th>
                      <th className="py-2 px-2 font-semibold text-right">Packet Loss</th>
                      <th className="py-2 px-2 font-semibold text-right">Connectivity</th>
                      <th className="py-2 px-2 font-semibold text-right">Rx / Tx</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                    {sortedLedgerRobots.map((bot) => {
                      const isSelected = selectedBotId === bot.deviceId;
                      const isWarning = bot.status === 'Warning';
                      return (
                        <tr
                          key={bot.deviceId}
                          onClick={() => onSelectBot?.(bot.deviceId)}
                          className={`transition-colors ${
                            onSelectBot ? 'cursor-pointer' : ''
                          } ${
                            isWarning
                              ? isSelected
                                ? 'bg-rose-100/80 text-slate-900'
                                : 'bg-rose-50/55 hover:bg-rose-50 text-slate-900'
                              : isSelected
                              ? 'bg-emerald-50/90 text-slate-900'
                              : 'hover:bg-white text-slate-700'
                          }`}
                        >
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                            {bot.deviceId}
                          </td>
                          <td className="py-1.5 px-2 font-sans text-[11px] text-slate-600 capitalize">
                            {bot.online
                              ? bot.linkMode === 'mesh' && bot.nextHop
                                ? `Mesh (${formatShortBotId(bot.nextHop)})`
                                : bot.linkMode
                              : 'Offline'}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-semibold ${
                              bot.packetLossPct > 20
                                ? 'text-rose-700'
                                : bot.packetLossPct > 10
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {bot.packetLossPct.toFixed(1)}%
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-semibold ${
                              bot.connectivityPct < 80
                                ? 'text-rose-700'
                                : bot.connectivityPct < 90
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {bot.connectivityPct.toFixed(1)}%
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-600">
                            {bot.rxPackets}/{bot.txPackets}
                          </td>
                          <td className="py-1.5 px-2.5 font-sans text-[11px] text-right">
                            {isWarning ? (
                              <span className="inline-flex items-center justify-end gap-1 font-semibold text-rose-700">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Warning
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-end gap-1 font-medium text-emerald-700">
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                Healthy
                              </span>
                            )}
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
