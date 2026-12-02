import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, BookmarkPlus, Eye, Radar } from 'lucide-react';
import { MissionHistoryRecord } from '../game/fleetNetworkSimulator';

interface MissionAnalyticsChartPanelProps {
  history: MissionHistoryRecord[];
  liveMetrics: {
    mission_success_pct: number;
    area_coverage_pct: number;
    avg_success_pct: number;
    avg_coverage_pct: number;
    total_anomalies: number;
    total_weeds_cleared: number;
  };
  lidarEnabled: boolean;
  lidarRangeM: number;
  activeScanners: number;
  totalBots: number;
  onRecordCheckpoint: () => void;
}

interface TooltipPayloadEntry {
  payload?: MissionHistoryRecord;
}

const CustomChartTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-[#174D36]/20 bg-[#0B1410] px-3 py-2 text-[11px] text-white shadow-lg space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="font-semibold text-emerald-300">{pt.cycleLabel}</span>
        <span className="font-mono text-slate-400 tabular-nums">{pt.timestampLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums">
        <span className="text-slate-300">Mission Success</span>
        <span className="text-right font-semibold text-emerald-300">{pt.successRatePct}%</span>
        <span className="text-slate-300">Area Coverage</span>
        <span className="text-right font-semibold text-amber-300">{pt.areaCoveragePct}%</span>
        <span className="text-slate-300">Weeds Cleared</span>
        <span className="text-right text-white">{pt.weedsCleared}</span>
        <span className="text-slate-300">Scout Flags</span>
        <span className="text-right text-cyan-300">{pt.anomaliesFlagged}</span>
        <span className="text-slate-300">LiDAR Active</span>
        <span className="text-right text-slate-200">{pt.lidarActivePct}%</span>
      </div>
    </div>
  );
};

export const MissionAnalyticsChartPanel: React.FC<MissionAnalyticsChartPanelProps> = ({
  history,
  liveMetrics,
  lidarEnabled,
  lidarRangeM,
  activeScanners,
  totalBots,
  onRecordCheckpoint,
}) => {
  const [windowMode, setWindowMode] = useState<'recent' | 'all'>('recent');

  const chartData = useMemo<MissionHistoryRecord[]>(() => {
    if (windowMode === 'recent' && history.length > 8) {
      return history.slice(-8);
    }
    return history;
  }, [history, windowMode]);

  return (
    <section
      aria-label="Historical Mission Success and Area Coverage Summary"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#174D36]" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Historical Mission Success &amp; Area Coverage
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            Simulated backend cycle ledger ({Math.max(0, history.length - 1)} archived runs + live cycle)
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Avg Success {liveMetrics.avg_success_pct}%</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>Avg Coverage {liveMetrics.avg_coverage_pct}%</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setWindowMode('recent')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                windowMode === 'recent'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Last 7 + Live
            </button>
            <button
              type="button"
              onClick={() => setWindowMode('all')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                windowMode === 'all'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              All History ({history.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onRecordCheckpoint}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#17211D] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Persist current live cycle performance into simulated backend mission history"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#174D36]" />
            <span>Log Cycle Snapshot</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Bar + Chart Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch pt-1">
        <div className="lg:col-span-9 h-56 w-full rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-2.5">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -14, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />
              <XAxis
                dataKey="cycleLabel"
                tick={{ fontSize: 11, fill: '#526457', fontFamily: 'monospace' }}
                axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(val: number) => `${val}%`}
                tick={{ fontSize: 11, fill: '#526457', fontFamily: 'monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar
                dataKey="areaCoveragePct"
                name="Area Coverage %"
                barSize={24}
                radius={[4, 4, 0, 0]}
              >
                {chartData.map((entry: MissionHistoryRecord) => (
                  <Cell
                    key={entry.id}
                    fill={entry.isLive ? '#d97706' : '#5DAA57'}
                    fillOpacity={entry.isLive ? 0.92 : 0.78}
                  />
                ))}
              </Bar>
              <Line
                type="monotone"
                dataKey="successRatePct"
                name="Mission Success %"
                stroke="#174D36"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                activeDot={{ r: 5, fill: '#174D36', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Right Side Breakdown Card */}
        <div className="lg:col-span-3 flex flex-col justify-between gap-2.5 rounded-md border border-[#174D36]/10 bg-[#F7F8F2] p-3 text-xs">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-[#174D36]/10 pb-2">
              <span className="text-[#526457] font-medium">Live Mission Success</span>
              <span className="font-mono text-lg font-semibold text-[#174D36] tabular-nums">
                {liveMetrics.mission_success_pct}%
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#174D36]/10 pb-2">
              <span className="text-[#526457] font-medium">Estate Area Coverage</span>
              <span className="font-mono text-lg font-semibold text-amber-700 tabular-nums">
                {liveMetrics.area_coverage_pct}%
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#526457] inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-700" />
                <span>Surveillance Flags</span>
              </span>
              <span className="font-mono font-semibold text-[#17211D] tabular-nums">
                {liveMetrics.total_anomalies}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#526457] inline-flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5 text-[#174D36]" />
                <span>LiDAR Scanners</span>
              </span>
              <span className="font-mono font-semibold text-[#17211D] tabular-nums">
                {lidarEnabled ? `${activeScanners}/${totalBots} (${lidarRangeM}m)` : 'OFF'}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#174D36]/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#526457]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#174D36] inline-block" />
              Success Rate %
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#5DAA57] inline-block" />
              Area Coverage %
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
