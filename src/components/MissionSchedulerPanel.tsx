import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CreateScheduleInput,
  ScheduleRecurrence,
  WeedingCycleSchedule,
} from '../game/fleetNetworkSimulator';
import { TreatmentToolType } from '../game/types';
import { ESTATE_FIELD_BY_ID, ESTATE_FIELDS, EstateFieldId } from '../game/worldLayout';

interface MissionSchedulerPanelProps {
  schedules: WeedingCycleSchedule[];
  schedulerMeta: {
    backend_name: string;
    revision: number;
    last_persisted_at: string;
    armed_count: number;
  };
  estopActive: boolean;
  defaultSector: 'all' | EstateFieldId;
  onCreateSchedule: (input: CreateScheduleInput) => void;
  onUpdateStartTime: (id: string, nextTime: string) => void;
  onToggleSchedule: (id: string) => void;
  onTriggerNow: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
}

function formatTodayDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function plusMinutesHHMM(minutesAhead: number): string {
  const next = new Date(Date.now() + minutesAhead * 60_000);
  return formatHHMM(next);
}

function computeNextCountdownLabel(sched: WeedingCycleSchedule, now: Date): string {
  if (!sched.enabled) return 'Paused';

  const [hh, mm] = sched.startTime.split(':').map((n) => Number.parseInt(n, 10));
  if (Number.isNaN(hh) || Number.isNaN(mm)) return 'Invalid time';

  const todayStr = formatTodayDate(now);
  const candidate = new Date(now);
  candidate.setSeconds(0, 0);

  if (sched.recurrence === 'once') {
    const [sy, sm, sd] = sched.startDate.split('-').map((n) => Number.parseInt(n, 10));
    if (!Number.isNaN(sy) && !Number.isNaN(sm) && !Number.isNaN(sd)) {
      candidate.setFullYear(sy, sm - 1, sd);
    }
    candidate.setHours(hh, mm, 0, 0);
    const diffMs = candidate.getTime() - now.getTime();
    if (diffMs <= 0) {
      return sched.lastTriggeredDate === todayStr ? 'Completed today' : 'Due now';
    }
    return formatDurationMs(diffMs);
  }

  candidate.setHours(hh, mm, 0, 0);
  if (candidate.getTime() <= now.getTime() || sched.lastTriggeredDate === todayStr) {
    candidate.setDate(candidate.getDate() + 1);
  }

  if (sched.recurrence === 'weekdays') {
    while (candidate.getDay() === 0 || candidate.getDay() === 6) {
      candidate.setDate(candidate.getDate() + 1);
    }
  }

  return formatDurationMs(candidate.getTime() - now.getTime());
}

function formatDurationMs(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `in ${days}d ${hrs}h`;
  if (hrs > 0) return `in ${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `in ${mins}m ${String(secs).padStart(2, '0')}s`;
  return `in ${secs}s`;
}

export const MissionSchedulerPanel: React.FC<MissionSchedulerPanelProps> = ({
  schedules,
  schedulerMeta,
  estopActive,
  defaultSector,
  onCreateSchedule,
  onUpdateStartTime,
  onToggleSchedule,
  onTriggerNow,
  onDeleteSchedule,
}) => {
  const [label, setLabel] = useState<string>('');
  const [startTime, setStartTime] = useState<string>(() => plusMinutesHHMM(2));
  const [recurrence, setRecurrence] = useState<ScheduleRecurrence>('daily');
  const [startDate, setStartDate] = useState<string>(() => formatTodayDate(new Date()));
  const [targetSector, setTargetSector] = useState<'all' | EstateFieldId>(defaultSector);
  const [mode, setMode] = useState<'auto' | 'patrol'>('auto');
  const [tool, setTool] = useState<TreatmentToolType>('flame');
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  useEffect(() => {
    setTargetSector(defaultSector);
  }, [defaultSector]);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateSchedule({
      label: label.trim() || undefined,
      startTime,
      startDate,
      recurrence,
      targetSector,
      mode,
      tool,
      enabled: true,
    });
    setLabel('');
  };

  return (
    <section
      aria-label="Autonomous Weeding Cycle Scheduler"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Autonomous Weeding Cycle Scheduler
            </h2>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            Define autonomous start windows across fleet sectors ·{' '}
            <span className="font-mono text-[#174D36] font-medium">
              {schedulerMeta.armed_count} armed
            </span>{' '}
            · Persisted in simulated backend (rev #{schedulerMeta.revision}, saved{' '}
            {schedulerMeta.last_persisted_at})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#526457]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F7F8F2] border border-[#174D36]/12 text-[#17211D]">
            <Clock className="w-3.5 h-3.5 text-[#174D36]" />
            <span>Local {nowClock.toLocaleTimeString()}</span>
          </span>
          {estopActive && (
            <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
              <ShieldAlert className="w-3.5 h-3.5" />
              E-Stop Active (Triggers Held)
            </span>
          )}
        </div>
      </div>

      {/* Create Schedule Form */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end bg-[#F7F8F2] border border-[#174D36]/12 rounded-lg p-3"
      >
        <label className="lg:col-span-3 space-y-1 text-xs">
          <span className="text-[#526457] font-medium block">Cycle Label</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Dawn Chili Row Pass"
            maxLength={48}
            className="w-full px-2.5 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] placeholder:text-[#718071] focus:outline-none focus:ring-2 focus:ring-[#174D36]/20 focus:border-[#174D36]"
          />
        </label>

        <div className="lg:col-span-3 space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sched-start-time" className="text-[#526457] font-medium">
              Start Time
            </label>
            <div className="flex items-center gap-1 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setStartTime(plusMinutesHHMM(1))}
                className="px-1.5 py-0.5 rounded bg-white border border-[#174D36]/15 text-[#174D36] hover:bg-[#174D36]/10 cursor-pointer"
                title="Set start time 1 minute from now"
              >
                +1m
              </button>
              <button
                type="button"
                onClick={() => setStartTime('06:00')}
                className="px-1.5 py-0.5 rounded bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D] cursor-pointer"
              >
                06:00
              </button>
              <button
                type="button"
                onClick={() => setStartTime('18:30')}
                className="px-1.5 py-0.5 rounded bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D] cursor-pointer"
              >
                18:30
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              id="sched-start-time"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="flex-1 px-2 py-1.5 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-xs text-[#17211D] focus:outline-none focus:ring-2 focus:ring-[#174D36]/20 focus:border-[#174D36]"
            />
            <select
              aria-label="Schedule recurrence"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as ScheduleRecurrence)}
              className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] focus:outline-none focus:border-[#174D36] cursor-pointer"
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="once">Once</option>
            </select>
          </div>
          {recurrence === 'once' && (
            <input
              aria-label="One-time run date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full px-2 py-1 rounded border border-[#174D36]/15 bg-white font-mono text-[11px] text-[#17211D]"
            />
          )}
        </div>

        <label className="lg:col-span-2 space-y-1 text-xs">
          <span className="text-[#526457] font-medium block">Target Scope</span>
          <select
            aria-label="Target field sector"
            value={targetSector}
            onChange={(e) => setTargetSector(e.target.value as 'all' | EstateFieldId)}
            className="w-full px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] focus:outline-none focus:border-[#174D36] cursor-pointer"
          >
            <option value="all">All 12 Rovers</option>
            {ESTATE_FIELDS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.shortLabel} ({f.defaultCrop})
              </option>
            ))}
          </select>
        </label>

        <div className="lg:col-span-2 space-y-1 text-xs">
          <span className="text-[#526457] font-medium block">Cycle Mode &amp; Tool</span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Cycle mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'auto' | 'patrol')}
              className="flex-1 px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] focus:outline-none focus:border-[#174D36] cursor-pointer"
            >
              <option value="auto">Weed Sweep</option>
              <option value="patrol">Row Patrol</option>
            </select>
            <select
              aria-label="Weeding attachment tool"
              value={tool}
              onChange={(e) => setTool(e.target.value as TreatmentToolType)}
              className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] focus:outline-none focus:border-[#174D36] cursor-pointer"
            >
              <option value="flame">Flame</option>
              <option value="grinder">Grinder</option>
              <option value="laser">Laser</option>
            </select>
          </div>
        </div>

        <div className="lg:col-span-2">
          <button
            type="submit"
            className="w-full px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1E6044] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Schedule</span>
          </button>
        </div>
      </form>

      {/* Persisted Schedules Table */}
      {schedules.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#174D36]/20 bg-[#F7F8F2] py-6 text-center text-xs text-[#526457]">
          No autonomous weeding cycles scheduled. Define a start time above to persist a cycle in the simulated backend.
        </div>
      ) : (
        <div className="overflow-x-auto border-y border-[#174D36]/10">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#174D36]/10 text-[#526457] font-medium">
                <th className="py-2 pr-3">Start Time</th>
                <th className="py-2 px-2">Cycle Label</th>
                <th className="py-2 px-2">Scope &amp; Tool</th>
                <th className="py-2 px-2">Next Trigger</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 pl-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#174D36]/8">
              {schedules.map((sched: WeedingCycleSchedule) => {
                const sectorName =
                  sched.targetSector === 'all'
                    ? 'All 12 Rovers'
                    : ESTATE_FIELD_BY_ID[sched.targetSector]?.shortLabel ?? sched.targetSector;
                const ToolIcon =
                  sched.tool === 'flame' ? Flame : sched.tool === 'laser' ? Zap : Wrench;
                const countdown = computeNextCountdownLabel(sched, nowClock);

                const statusBadge =
                  sched.status === 'blocked_estop'
                    ? { label: 'E-STOP HELD', cls: 'bg-rose-50 text-rose-700 border-rose-300' }
                    : sched.status === 'triggered'
                    ? { label: 'COMPLETED', cls: 'bg-emerald-50 text-[#174D36] border-emerald-300' }
                    : sched.enabled
                    ? { label: 'ARMED', cls: 'bg-[#F3FAF6] text-[#174D36] border-[#174D36]/25' }
                    : { label: 'PAUSED', cls: 'bg-[#F5F2E8] text-[#526457] border-[#174D36]/15' };

                return (
                  <tr key={sched.id} className="hover:bg-[#F9F7F0] transition-colors">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <input
                        aria-label={`Edit start time for ${sched.label}`}
                        type="time"
                        value={sched.startTime}
                        onChange={(e) => {
                          if (e.target.value) {
                            onUpdateStartTime(sched.id, e.target.value);
                          }
                        }}
                        className="px-2 py-1 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-xs font-semibold text-[#17211D] focus:outline-none focus:border-[#174D36] cursor-pointer"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <div className="font-medium text-[#17211D]">{sched.label}</div>
                      <div className="text-[11px] text-[#526457] capitalize">
                        {sched.recurrence === 'once'
                          ? `Once · ${sched.startDate}`
                          : sched.recurrence}
                        {sched.lastTriggeredAt && (
                          <span className="font-mono ml-2 text-[#718071]">
                            · Last ran {sched.lastTriggeredAt}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <div className="text-[#17211D] font-medium">{sectorName}</div>
                      <div className="text-[11px] text-[#526457] inline-flex items-center gap-1 capitalize">
                        <ToolIcon className="w-3 h-3 text-[#174D36]" />
                        <span>
                          {sched.mode === 'patrol' ? 'Row Patrol' : 'Weed Sweep'} · {sched.tool}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums text-[#17211D] whitespace-nowrap">
                      {countdown}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                    </td>
                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleSchedule(sched.id)}
                          title={sched.enabled ? 'Pause schedule' : 'Arm schedule'}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {sched.enabled ? (
                            <>
                              <Pause className="w-3 h-3" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />
                              <span>Arm</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onTriggerNow(sched.id)}
                          disabled={estopActive}
                          title="Dispatch this scheduled cycle immediately"
                          className="px-2 py-1 rounded text-[11px] font-medium bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer transition-colors"
                        >
                          Run Now
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSchedule(sched.id)}
                          aria-label={`Delete schedule ${sched.label}`}
                          title="Delete schedule"
                          className="p-1.5 rounded text-[#526457] hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
