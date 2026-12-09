import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  CreateMaintenanceWindowInput,
  MaintenanceChargeWindow,
  MaintenanceTaskKind,
  RobotShiftSlotPlan,
  ScheduleRecurrence,
  ShiftRotationPolicy,
  ShiftRotationStrategy,
  ShiftRotationSummary,
} from '../game/fleetNetworkSimulator';

interface ChargingMaintenanceSchedulerPanelProps {
  summary: ShiftRotationSummary;
  estopActive: boolean;
  selectedBotId: string;
  onSelectBot: (deviceId: string) => void;
  onUpdatePolicy: (patch: Partial<ShiftRotationPolicy>) => void;
  onOptimizeNow: () => void;
  onAddWindow: (input: CreateMaintenanceWindowInput) => void;
  onUpdateWindowTime: (id: string, nextTime: string) => void;
  onToggleWindow: (id: string) => void;
  onTriggerWindowNow: (id: string) => void;
  onDeleteWindow: (id: string) => void;
  onDispatchService: (deviceId: string, kind: MaintenanceTaskKind) => void;
  onReleaseFromBay: (deviceId: string) => void;
}

const STRATEGY_OPTIONS: Array<{ id: ShiftRotationStrategy; label: string; hint: string }> = [
  {
    id: 'staggered_continuous',
    label: 'Staggered Continuous',
    hint: 'Evenly spaces bay arrivals for peak uptime',
  },
  {
    id: 'zone_balanced',
    label: 'Zone Balanced',
    hint: 'Caps 1 unit per crop zone charging simultaneously',
  },
  {
    id: 'offpeak_batch',
    label: 'Off-Peak Batch',
    hint: 'Batches deeper drains up to bay capacity',
  },
];

const TASK_KIND_LABEL: Record<MaintenanceTaskKind, string> = {
  charge_rotation: 'Battery Charge',
  tool_calibration: 'Cutter Calib.',
  lidar_optics: 'LiDAR Wipe',
  drivetrain_check: 'Drivetrain',
};

function plusMinutesHHMM(minutesAhead: number): string {
  const next = new Date(Date.now() + minutesAhead * 60_000);
  return `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;
}

export const ChargingMaintenanceSchedulerPanel: React.FC<ChargingMaintenanceSchedulerPanelProps> = ({
  summary,
  estopActive,
  selectedBotId,
  onSelectBot,
  onUpdatePolicy,
  onOptimizeNow,
  onAddWindow,
  onUpdateWindowTime,
  onToggleWindow,
  onTriggerWindowNow,
  onDeleteWindow,
  onDispatchService,
  onReleaseFromBay,
}) => {
  const { policy, windows, robotPlans, timelineBlocks, bayOccupancy } = summary;

  // Add window form state
  const [winTime, setWinTime] = useState<string>(() => plusMinutesHHMM(15));
  const [winKind, setWinKind] = useState<MaintenanceTaskKind>('tool_calibration');
  const [winScope, setWinScope] = useState<string>('weeding');
  const [winRecurrence, setWinRecurrence] = useState<ScheduleRecurrence>('daily');
  const [queueFilter, setQueueFilter] = useState<'all' | 'attention' | 'docked'>('all');
  const [hoveredTimelineId, setHoveredTimelineId] = useState<string | null>(null);

  const handleSubmitWindow = (e: React.FormEvent) => {
    e.preventDefault();
    onAddWindow({
      kind: winKind,
      startTime: winTime,
      recurrence: winRecurrence,
      targetScope: winScope,
      durationMin: winKind === 'charge_rotation' ? 20 : 16,
      enabled: true,
    });
  };

  // Pick top 8 timeline rows sorted by earliest shift start so Gantt stays clean & readable
  const timelineRows = useMemo(() => {
    const blocksByBot = new Map<string, typeof timelineBlocks>();
    for (const blk of timelineBlocks) {
      const existing = blocksByBot.get(blk.deviceId) ?? [];
      existing.push(blk);
      blocksByBot.set(blk.deviceId, existing);
    }
    return Array.from(blocksByBot.entries())
      .map(([deviceId, blocks]) => ({
        deviceId,
        earliestStart: Math.min(...blocks.map((b) => b.startMinOffset)),
        blocks,
      }))
      .sort((a, b) => a.earliestStart - b.earliestStart || a.deviceId.localeCompare(b.deviceId))
      .slice(0, 8);
  }, [timelineBlocks]);

  const filteredPlans = useMemo(() => {
    if (queueFilter === 'docked') {
      return robotPlans.filter(
        (p) => p.shiftStatus === 'charging' || p.shiftStatus === 'maintenance'
      );
    }
    if (queueFilter === 'attention') {
      return robotPlans.filter(
        (p) =>
          p.shiftStatus === 'service_due' ||
          p.shiftStatus === 'queued_charge' ||
          p.batteryPct <= policy.rotationSocTriggerPct + 8 ||
          p.wearPct >= policy.maintenanceWearTriggerPct - 10
      );
    }
    return robotPlans;
  }, [robotPlans, queueFilter, policy.rotationSocTriggerPct, policy.maintenanceWearTriggerPct]);

  const hoveredBlock = useMemo(() => {
    if (!hoveredTimelineId) return null;
    for (const row of timelineRows) {
      for (const blk of row.blocks) {
        if (`${blk.deviceId}-${blk.startMinOffset}` === hoveredTimelineId) {
          return blk;
        }
      }
    }
    return null;
  }, [hoveredTimelineId, timelineRows]);

  const strategyMeta =
    STRATEGY_OPTIONS.find((s) => s.id === policy.strategy) ?? STRATEGY_OPTIONS[0];

  return (
    <section className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/10 pb-3.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <BatteryCharging className="w-5 h-5 text-[#174D36] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#17211D]">
              Automated Battery Charging &amp; Maintenance Scheduler
            </h2>
            <p className="text-xs text-[#526457] font-mono tabular-nums mt-0.5">
              Rev #{summary.revision} · Last optimized {summary.lastOptimizedAt} · {strategyMeta.label} · Max {policy.maxConcurrentChargingBays}/12 concurrent dock bays
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onUpdatePolicy({ enabled: !policy.enabled })}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              policy.enabled
                ? 'bg-[#174D36]/10 text-[#174D36] hover:bg-[#174D36]/15 border border-[#174D36]/25'
                : 'bg-[#F5F2E8] text-[#526457] hover:text-[#17211D] border border-[#174D36]/15'
            }`}
          >
            {policy.enabled ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>Auto Shift Rotation: ON</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Auto Shift Rotation: PAUSED</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOptimizeNow}
            disabled={estopActive}
            className="px-3.5 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1E6044] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Optimize Shift Plan</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[#174D36]/10 pb-4">
        <div>
          <div className="text-[11px] font-medium text-[#526457]">Projected Field Uptime</div>
          <div className="text-xl font-bold text-[#17211D] font-mono tabular-nums mt-0.5">
            {summary.projectedUptimePct}%
          </div>
          <div className="text-[11px] text-[#526457] font-mono tabular-nums">
            Schedule score {summary.optimizationScorePct}%
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#526457]">Charging &amp; Service Bays</div>
          <div className="text-xl font-bold text-[#174D36] font-mono tabular-nums mt-0.5">
            {summary.activeChargingOrServiceCount} / {policy.maxConcurrentChargingBays} cap
          </div>
          <div className="text-[11px] text-[#526457] font-mono tabular-nums">
            12 physical dock slots available
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#526457]">Avg Shift Turnaround</div>
          <div className="text-xl font-bold text-[#17211D] font-mono tabular-nums mt-0.5">
            {summary.avgTurnaroundMin} min
          </div>
          <div className="text-[11px] text-[#526457] font-mono tabular-nums">
            Dispatch ≤{policy.rotationSocTriggerPct}% · Release ≥{policy.targetReleaseSocPct}%
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#526457]">Maintenance &amp; Charge Queue</div>
          <div className="text-xl font-bold text-[#17211D] font-mono tabular-nums mt-0.5">
            {summary.serviceDueCount} due · {summary.queuedCount} next
          </div>
          <div className="text-[11px] text-[#526457] font-mono tabular-nums">
            Wear trigger ≥{policy.maintenanceWearTriggerPct}%
          </div>
        </div>
      </div>

      {/* Policy Optimizer Bar */}
      <div className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#174D36]" />
            <span>Shift Rotation Policy Parameters</span>
          </div>
          <span className="text-[11px] text-[#526457]">{strategyMeta.hint}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
          <label className="space-y-1">
            <span className="text-[#526457] font-medium block">Rotation Strategy</span>
            <select
              aria-label="Shift rotation optimization strategy"
              value={policy.strategy}
              onChange={(e) =>
                onUpdatePolicy({ strategy: e.target.value as ShiftRotationStrategy })
              }
              className="w-full px-2.5 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] font-medium focus:outline-none focus:border-[#174D36] cursor-pointer"
            >
              {STRATEGY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[#526457]">
            <span className="flex justify-between font-mono tabular-nums">
              <span>Rotate SoC Trigger</span>
              <span className="font-semibold text-[#17211D]">{policy.rotationSocTriggerPct}%</span>
            </span>
            <input
              aria-label="Rotation SoC Trigger percent"
              type="range"
              min={18}
              max={55}
              step={1}
              value={policy.rotationSocTriggerPct}
              onChange={(e) => onUpdatePolicy({ rotationSocTriggerPct: Number(e.target.value) })}
              className="w-full accent-[#174D36] cursor-pointer"
            />
          </label>

          <label className="space-y-1 text-[#526457]">
            <span className="flex justify-between font-mono tabular-nums">
              <span>Release Target SoC</span>
              <span className="font-semibold text-[#174D36]">{policy.targetReleaseSocPct}%</span>
            </span>
            <input
              aria-label="Release Target SoC percent"
              type="range"
              min={80}
              max={100}
              step={1}
              value={policy.targetReleaseSocPct}
              onChange={(e) => onUpdatePolicy({ targetReleaseSocPct: Number(e.target.value) })}
              className="w-full accent-[#174D36] cursor-pointer"
            />
          </label>

          <label className="space-y-1 text-[#526457]">
            <span className="flex justify-between font-mono tabular-nums">
              <span>Max Concurrent Bays</span>
              <span className="font-semibold text-[#17211D]">
                {policy.maxConcurrentChargingBays} / 12
              </span>
            </span>
            <input
              aria-label="Max concurrent charging bays"
              type="range"
              min={2}
              max={12}
              step={1}
              value={policy.maxConcurrentChargingBays}
              onChange={(e) =>
                onUpdatePolicy({ maxConcurrentChargingBays: Number(e.target.value) })
              }
              className="w-full accent-[#174D36] cursor-pointer"
            />
          </label>

          <div className="space-y-1 text-[#526457]">
            <label className="flex justify-between font-mono tabular-nums">
              <span>Service Wear Limit</span>
              <span className="font-semibold text-amber-800">
                {policy.maintenanceWearTriggerPct}%
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                aria-label="Maintenance wear limit percent"
                type="range"
                min={50}
                max={95}
                step={1}
                value={policy.maintenanceWearTriggerPct}
                onChange={(e) =>
                  onUpdatePolicy({ maintenanceWearTriggerPct: Number(e.target.value) })
                }
                className="flex-1 accent-[#D97706] cursor-pointer"
              />
              <label
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#17211D] cursor-pointer shrink-0"
                title="Automatically bundle maintenance checks during charging dock rotation"
              >
                <input
                  type="checkbox"
                  checked={policy.autoMaintenanceEnabled}
                  onChange={(e) =>
                    onUpdatePolicy({ autoMaintenanceEnabled: e.target.checked })
                  }
                  className="accent-[#174D36] cursor-pointer"
                />
                <span>Auto Svc</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* 12-Bay Dock Matrix + 4-Hour Staggered Shift Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: 12 Charging & Service Bays Status */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#17211D]">
              12-Bay Charging &amp; Maintenance Apron
            </span>
            <span className="font-mono text-[11px] text-[#526457] tabular-nums">
              Bays 1–6 Solar Canopy · 7–12 Overflow
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {bayOccupancy.map((bay) => {
              const isOccupied = bay.occupiedBy !== null;
              const isSelected = bay.occupiedBy === selectedBotId;
              const isMaint = bay.status === 'maintenance';
              const withinCap = bay.bayId <= policy.maxConcurrentChargingBays;
              return (
                <button
                  key={bay.bayId}
                  type="button"
                  onClick={() => {
                    if (bay.occupiedBy) onSelectBot(bay.occupiedBy);
                  }}
                  disabled={!isOccupied}
                  className={`text-left rounded border p-2 transition-colors ${
                    isOccupied
                      ? isMaint
                        ? 'bg-amber-50 border-amber-300 hover:border-amber-500 cursor-pointer'
                        : 'bg-emerald-50 border-emerald-300 hover:border-emerald-500 cursor-pointer'
                      : withinCap
                      ? 'bg-[#F7F8F2] border-[#174D36]/15'
                      : 'bg-slate-50/70 border-slate-200/70 opacity-65'
                  } ${isSelected ? 'ring-2 ring-[#174D36]' : ''}`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[#526457]">
                    <span className="font-semibold text-[#17211D]">
                      #{String(bay.bayId).padStart(2, '0')}
                    </span>
                    <span>{bay.covered ? 'Solar' : 'Apron'}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-semibold truncate text-[#17211D]">
                    {bay.occupiedBy ?? (withinCap ? 'Reserved Cap' : 'Standby')}
                  </div>
                  <div
                    className={`text-[10px] font-mono tabular-nums ${
                      isMaint
                        ? 'text-amber-800 font-semibold'
                        : isOccupied
                        ? 'text-emerald-800 font-semibold'
                        : 'text-[#718071]'
                    }`}
                  >
                    {isOccupied
                      ? `${isMaint ? 'Service' : 'Charge'} · ${bay.socPct}%`
                      : 'Free'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: 4-Hour Staggered Shift Rotation Timeline (SVG Gantt) */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              4-Hour Staggered Shift Rotation Timeline
            </span>
            <div className="flex items-center gap-3 text-[11px] text-[#526457]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2 rounded-xs bg-[#10b981]" />
                Charging Slot
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2 rounded-xs bg-[#d97706]" />
                Maintenance + Charge
              </span>
              {hoveredBlock && (
                <span className="font-mono text-[#17211D] font-semibold tabular-nums">
                  {hoveredBlock.deviceId} · Bay #{hoveredBlock.bayId} · +{hoveredBlock.startMinOffset}m ({hoveredBlock.durationMin}m)
                </span>
              )}
            </div>
          </div>

          <div className="border border-[#174D36]/12 rounded-md bg-[#FBF9F4] p-2.5">
            {timelineRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#526457]">
                No shift rotation slots scheduled yet.
              </div>
            ) : (
              <svg
                viewBox="0 0 600 184"
                className="w-full h-auto select-none"
                role="img"
                aria-label="Staggered 4-hour robot charging and maintenance shift timeline"
              >
                {/* Time gridlines: Now, +1h, +2h, +3h, +4h */}
                {[0, 60, 120, 180, 240].map((minTick) => {
                  const x = 92 + (minTick / 240) * 492;
                  return (
                    <g key={minTick}>
                      <line
                        x1={x}
                        y1={18}
                        x2={x}
                        y2={176}
                        stroke="#174D36"
                        strokeOpacity={minTick === 0 ? 0.3 : 0.12}
                        strokeDasharray={minTick === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={x}
                        y={11}
                        textAnchor={minTick === 240 ? 'end' : minTick === 0 ? 'start' : 'middle'}
                        fontSize={9}
                        fontFamily="monospace"
                        fill="#526457"
                      >
                        {minTick === 0 ? 'Now' : `+${minTick / 60}h`}
                      </text>
                    </g>
                  );
                })}

                {timelineRows.map((row, rIdx) => {
                  const y = 24 + rIdx * 19;
                  const isSel = row.deviceId === selectedBotId;
                  return (
                    <g
                      key={row.deviceId}
                      className="cursor-pointer"
                      onClick={() => onSelectBot(row.deviceId)}
                    >
                      <rect
                        x={4}
                        y={y - 2}
                        width={588}
                        height={16}
                        rx={3}
                        fill={isSel ? 'rgba(23,77,54,0.08)' : rIdx % 2 === 0 ? 'rgba(23,77,54,0.025)' : 'transparent'}
                      />
                      <text
                        x={10}
                        y={y + 9}
                        fontSize={9.5}
                        fontFamily="monospace"
                        fontWeight={isSel ? '700' : '600'}
                        fill={isSel ? '#174D36' : '#17211D'}
                      >
                        {row.deviceId}
                      </text>
                      {/* Base shift work bar */}
                      <line
                        x1={92}
                        y1={y + 6}
                        x2={584}
                        y2={y + 6}
                        stroke="#174D36"
                        strokeOpacity={0.14}
                        strokeWidth={2}
                      />
                      {row.blocks.map((blk) => {
                        const x = 92 + (blk.startMinOffset / 240) * 492;
                        const w = Math.max(12, (blk.durationMin / 240) * 492);
                        const fill = blk.kind === 'maintenance' ? '#d97706' : '#10b981';
                        const blkKey = `${blk.deviceId}-${blk.startMinOffset}`;
                        return (
                          <g
                            key={blkKey}
                            onMouseEnter={() => setHoveredTimelineId(blkKey)}
                            onMouseLeave={() => setHoveredTimelineId(null)}
                          >
                            <rect
                              x={x}
                              y={y + 0.5}
                              width={w}
                              height={11}
                              rx={2.5}
                              fill={fill}
                              fillOpacity={0.9}
                            />
                            {w >= 26 && (
                              <text
                                x={x + w / 2}
                                y={y + 8.5}
                                textAnchor="middle"
                                fontSize={7.5}
                                fontFamily="monospace"
                                fontWeight="700"
                                fill="#ffffff"
                              >
                                B{blk.bayId}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Lower Split: Scheduled Maintenance Windows & Per-Robot Shift Readiness Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-[#174D36]/10">
        {/* Left: Maintenance & Charging Window Rules */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
              <CalendarClock className="w-3.5 h-3.5 text-[#174D36]" />
              <span>Scheduled Charging &amp; Service Windows</span>
            </div>
            <span className="text-[11px] font-mono text-[#526457] tabular-nums">
              {windows.filter((w) => w.enabled).length} armed
            </span>
          </div>

          <form
            onSubmit={handleSubmitWindow}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-2.5 text-xs"
          >
            <input
              aria-label="Maintenance window time"
              type="time"
              value={winTime}
              onChange={(e) => setWinTime(e.target.value)}
              required
              className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-xs text-[#17211D]"
            />
            <select
              aria-label="Maintenance task kind"
              value={winKind}
              onChange={(e) => setWinKind(e.target.value as MaintenanceTaskKind)}
              className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] cursor-pointer"
            >
              <option value="charge_rotation">Battery Charge</option>
              <option value="tool_calibration">Cutter Calib.</option>
              <option value="lidar_optics">LiDAR Wipe</option>
              <option value="drivetrain_check">Drivetrain</option>
            </select>
            <select
              aria-label="Maintenance target fleet scope"
              value={winScope}
              onChange={(e) => setWinScope(e.target.value)}
              className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] cursor-pointer"
            >
              <option value="all">All Land Bots</option>
              <option value="weeding">Weeding Rovers</option>
              <option value="surveillance">Scouts</option>
              <option value="pest_control">Pest Guards</option>
              <option value="transport">Transport</option>
            </select>
            <div className="flex items-center gap-1">
              <select
                aria-label="Maintenance recurrence"
                value={winRecurrence}
                onChange={(e) => setWinRecurrence(e.target.value as ScheduleRecurrence)}
                className="flex-1 min-w-0 px-1.5 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] cursor-pointer"
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="once">Once</option>
              </select>
              <button
                type="submit"
                title="Add maintenance or charging window"
                className="px-2.5 py-1.5 rounded bg-[#174D36] hover:bg-[#1E6044] text-white font-semibold inline-flex items-center cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <div className="max-h-60 overflow-auto divide-y divide-[#174D36]/10 border-y border-[#174D36]/10 text-xs">
            {windows.map((win: MaintenanceChargeWindow) => (
              <div
                key={win.id}
                className="py-2 flex items-center justify-between gap-2 hover:bg-[#F9F7F0] px-1"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    aria-label={`Start time for ${win.label}`}
                    type="time"
                    value={win.startTime}
                    onChange={(e) => {
                      if (e.target.value) onUpdateWindowTime(win.id, e.target.value);
                    }}
                    className="px-1.5 py-1 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-[11px] font-semibold text-[#17211D] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-[#17211D] truncate">{win.label}</div>
                    <div className="text-[11px] text-[#526457] font-mono tabular-nums truncate">
                      {TASK_KIND_LABEL[win.kind]} · {win.targetScope} · {win.recurrence} ·{' '}
                      <span
                        className={
                          win.status === 'blocked_estop'
                            ? 'text-rose-700 font-semibold'
                            : win.enabled
                            ? 'text-[#174D36] font-semibold'
                            : 'text-[#718071]'
                        }
                      >
                        {win.status === 'blocked_estop'
                          ? 'E-STOP HELD'
                          : win.enabled
                          ? 'ARMED'
                          : 'PAUSED'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWindow(win.id)}
                    title={win.enabled ? 'Pause window' : 'Arm window'}
                    className="p-1.5 rounded bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] cursor-pointer"
                  >
                    {win.enabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerWindowNow(win.id)}
                    disabled={estopActive}
                    className="px-2 py-1 rounded text-[11px] font-medium bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer"
                  >
                    Run
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWindow(win.id)}
                    aria-label={`Delete ${win.label}`}
                    className="p-1 rounded text-[#526457] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Fleet Shift Rotation & Maintenance Readiness Queue */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
              <Wrench className="w-3.5 h-3.5 text-[#174D36]" />
              <span>Fleet Shift &amp; Service Readiness Queue</span>
            </div>

            <div className="flex items-center gap-1 bg-[#F5F2E8] p-0.5 rounded-md text-[11px]">
              {(
                [
                  { id: 'all', label: `All (${robotPlans.length})` },
                  { id: 'attention', label: 'Due / Low SoC' },
                  {
                    id: 'docked',
                    label: `In Bay (${summary.activeChargingOrServiceCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQueueFilter(tab.id)}
                  className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                    queueFilter === tab.id
                      ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                      : 'text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-72 overflow-auto border-y border-[#174D36]/10">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#174D36]/10 text-[#526457] font-medium sticky top-0 bg-white">
                  <th className="py-2 pr-2">Unit</th>
                  <th className="py-2 px-2">SoC %</th>
                  <th className="py-2 px-2">Wear %</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Assigned Shift Slot</th>
                  <th className="py-2 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174D36]/8">
                {filteredPlans.map((plan: RobotShiftSlotPlan) => {
                  const selected = plan.deviceId === selectedBotId;
                  const inBay =
                    plan.shiftStatus === 'charging' || plan.shiftStatus === 'maintenance';
                  const statusLabel =
                    plan.shiftStatus === 'maintenance'
                      ? `Servicing (${Math.ceil(plan.maintenanceRemainingS)}s)`
                      : plan.shiftStatus === 'charging'
                      ? 'Charging'
                      : plan.shiftStatus === 'service_due'
                      ? 'Service Due'
                      : plan.shiftStatus === 'queued_charge'
                      ? 'Queued'
                      : plan.shiftStatus === 'hold'
                      ? 'Hold'
                      : 'On Shift';
                  const statusColor =
                    plan.shiftStatus === 'maintenance' || plan.shiftStatus === 'service_due'
                      ? 'text-amber-700 font-semibold'
                      : plan.shiftStatus === 'charging'
                      ? 'text-emerald-700 font-semibold'
                      : plan.shiftStatus === 'queued_charge'
                      ? 'text-sky-700 font-semibold'
                      : plan.shiftStatus === 'hold'
                      ? 'text-slate-500'
                      : 'text-[#174D36]';

                  return (
                    <tr
                      key={plan.deviceId}
                      onClick={() => onSelectBot(plan.deviceId)}
                      className={`h-9 cursor-pointer transition-colors ${
                        selected ? 'bg-[#EFECE2]' : 'hover:bg-[#F9F7F0]'
                      }`}
                    >
                      <td className="py-1.5 pr-2 whitespace-nowrap">
                        <div className="font-mono font-semibold text-[#17211D]">
                          {plan.deviceId}
                        </div>
                        <div className="text-[10px] text-[#526457] capitalize">
                          {plan.role.replace('_', ' ')} · {plan.zoneId.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            plan.batteryPct <= policy.rotationSocTriggerPct
                              ? 'text-amber-700 font-semibold'
                              : 'text-[#17211D]'
                          }
                        >
                          {plan.batteryPct}%
                        </span>
                      </td>
                      <td className="py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            plan.wearPct >= policy.maintenanceWearTriggerPct
                              ? 'text-amber-700 font-semibold'
                              : 'text-[#526457]'
                          }
                        >
                          {plan.wearPct}%
                        </span>
                      </td>
                      <td className={`py-1.5 px-2 font-mono text-[11px] whitespace-nowrap ${statusColor}`}>
                        {statusLabel}
                      </td>
                      <td className="py-1.5 px-2 font-mono tabular-nums text-[11px] text-[#526457] whitespace-nowrap">
                        {plan.assignedBayId ? `Bay #${plan.assignedBayId} · ` : ''}
                        {plan.shiftWindowLabel}
                        {!inBay && (
                          <span className="text-[#718071] ml-1">(in {plan.nextRotationInMin}m)</span>
                        )}
                      </td>
                      <td
                        className="py-1.5 pl-2 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {inBay ? (
                          <button
                            type="button"
                            onClick={() => onReleaseFromBay(plan.deviceId)}
                            disabled={estopActive}
                            className="px-2 py-1 rounded text-[11px] font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Resume Shift</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onDispatchService(
                                  plan.deviceId,
                                  plan.role === 'surveillance'
                                    ? 'lidar_optics'
                                    : plan.role === 'transport'
                                    ? 'drivetrain_check'
                                    : 'tool_calibration'
                                )
                              }
                              disabled={estopActive}
                              title="Send to dock bay for maintenance & charging"
                              className="px-2 py-1 rounded text-[11px] font-medium bg-amber-50 hover:bg-amber-600 hover:text-white text-amber-800 border border-amber-200 disabled:opacity-40 cursor-pointer"
                            >
                              Service
                            </button>
                            <button
                              type="button"
                              onClick={() => onDispatchService(plan.deviceId, 'charge_rotation')}
                              disabled={estopActive}
                              title="Rotate into free charging bay"
                              className="px-2 py-1 rounded text-[11px] font-medium bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer"
                            >
                              Charge
                            </button>
                          </div>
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
    </section>
  );
};
