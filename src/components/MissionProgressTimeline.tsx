import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CornerDownRight,
  Flag,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Route,
} from 'lucide-react';
import { FieldWaypoint, NavRouteMode } from './WaypointEditorPanel';

export interface MissionProgressTimelineProps {
  navRouteMode: NavRouteMode;
  missionMode: 'nav_only' | 'treatment_hook';
  phase: string;
  running: boolean;
  missionStarted: boolean;
  estopActive: boolean;
  isFaulted: boolean;
  faultReason: string | null;
  currentRow: number;
  totalRows: number;
  rowProgress: number[];
  rowLengthM: number;
  rowWidthM: number;
  speedLimitMps: number;
  liveTurnProgressPct: number;
  elapsedWallSec: number;
  hooksServiced: number;
  totalHooks: number;
  waypoints: FieldWaypoint[];
  activeWaypointIdx: number;
  roverX: number;
  roverY: number;
  rowEndTurnMode: 'alert_and_confirm' | 'auto_execute';
  activeFieldLabel?: string;
  nextFieldLabel?: string | null;
  onStartOrResume: () => void;
  onPause: () => void;
  onReset: () => void;
}

interface TimelineMilestone {
  id: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  kind: 'row' | 'turn' | 'waypoint';
  status: 'completed' | 'active' | 'upcoming';
  progressPct: number;
  distanceM: number;
  remainingWallSec: number;
  estDurationWallSec: number;
  treatWeed?: boolean;
}

const SIM_TIME_SCALE = 2.4;

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortEta(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  if (clamped === 0) return '0s';
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function formatPhaseLabel(phase: string): string {
  switch (phase) {
    case 'FOLLOW_CROP_ROW':
      return 'Following Crop Row';
    case 'ROW_END_STOP':
      return 'Row-End Headland Stop';
    case 'NAV2_HEADLAND_TURN':
      return 'Executing Headland U-Turn';
    case 'TREATMENT_HOOK_HOLD':
      return 'Weed Treatment Pause';
    case 'AUTO_DOCK_RETURN':
      return 'Auto-Docking to CHG-01';
    case 'CHARGING_DOCKED':
      return 'Docked · Recharging';
    case 'OBSTACLE_HOLD':
      return 'Obstacle Hold';
    case 'FAULT':
      return 'Fault Hold';
    case 'ESTOP_HALTED':
      return 'E-Stop Halted';
    case 'PAUSED':
      return 'Paused';
    case 'MISSION_COMPLETE':
      return 'Field Task Complete';
    default:
      return phase;
  }
}

export const MissionProgressTimeline: React.FC<MissionProgressTimelineProps> = ({
  navRouteMode,
  missionMode,
  phase,
  running,
  missionStarted,
  estopActive,
  isFaulted,
  faultReason,
  currentRow,
  totalRows,
  rowProgress,
  rowLengthM,
  rowWidthM,
  speedLimitMps,
  liveTurnProgressPct,
  elapsedWallSec,
  hooksServiced,
  totalHooks,
  waypoints,
  activeWaypointIdx,
  roverX,
  roverY,
  rowEndTurnMode,
  activeFieldLabel,
  nextFieldLabel,
  onStartOrResume,
  onPause,
  onReset,
}) => {
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);

  const computed = useMemo(() => {
    const isComplete = phase === 'MISSION_COMPLETE';
    const effRowSpeed = Math.max(0.06, speedLimitMps * 0.94);
    const effTurnSpeed = Math.max(0.05, Math.min(speedLimitMps, 0.16) * 0.85);

    if (navRouteMode === 'waypoints') {
      if (waypoints.length === 0) {
        return {
          milestones: [] as TimelineMilestone[],
          completionPct: 0,
          remainingWallSec: 0,
          totalEstWallSec: elapsedWallSec,
          completedDistM: 0,
          totalDistM: 0,
          remainingDistM: 0,
          activeMilestoneId: null as string | null,
          activeTitle: 'No Waypoints Defined',
        };
      }

      const startOrigin = { x: 1.45, y: 0.9 };
      const legDists: number[] = waypoints.map((wp, idx) => {
        const prev = idx === 0 ? startOrigin : waypoints[idx - 1];
        return Math.max(0.25, Math.hypot(wp.x - prev.x, wp.y - prev.y));
      });

      const totalDistM = legDists.reduce((acc, d) => acc + d, 0);
      let completedDistM = 0;
      let remainingSimSec = 0;
      let activeId: string | null = null;
      let activeTitle = 'Queued';

      const milestones: TimelineMilestone[] = waypoints.map((wp, idx) => {
        const legM = legDists[idx];
        const treatSimSec = wp.treatWeed ? 0.85 : 0;
        const estStageSimSec = legM / effRowSpeed + treatSimSec;
        const visited = isComplete || wp.visited;
        const isCurrent = !visited && idx === activeWaypointIdx;

        let frac = 0;
        let stageRemDistM = legM;
        let stageRemSimSec = estStageSimSec;

        if (visited) {
          frac = 1;
          stageRemDistM = 0;
          stageRemSimSec = 0;
        } else if (isCurrent) {
          const distToTarget = Math.hypot(wp.x - roverX, wp.y - roverY);
          stageRemDistM = Math.min(legM, distToTarget);
          frac = Math.max(0, Math.min(0.98, 1 - stageRemDistM / legM));
          stageRemSimSec = stageRemDistM / effRowSpeed + (phase === 'TREATMENT_HOOK_HOLD' ? 0.45 : treatSimSec);
          activeId = `wp-${wp.id}`;
          activeTitle = `WP ${idx + 1} — ${wp.label}`;
        }

        completedDistM += legM * frac;
        remainingSimSec += stageRemSimSec;

        return {
          id: `wp-${wp.id}`,
          shortLabel: `WP ${idx + 1}`,
          title: wp.label,
          subtitle: `(${wp.x.toFixed(1)}, ${wp.y.toFixed(1)}) m${wp.treatWeed ? ' · Treat' : ''}`,
          kind: 'waypoint',
          status: visited ? 'completed' : isCurrent ? 'active' : 'upcoming',
          progressPct: Math.round(frac * 100),
          distanceM: legM,
          remainingWallSec: stageRemSimSec / SIM_TIME_SCALE,
          estDurationWallSec: estStageSimSec / SIM_TIME_SCALE,
          treatWeed: wp.treatWeed,
        };
      });

      const remainingDistM = Math.max(0, totalDistM - completedDistM);
      const completionPct = isComplete
        ? 100
        : Math.max(0, Math.min(99.9, (completedDistM / Math.max(0.01, totalDistM)) * 100));
      const remainingWallSec = isComplete ? 0 : remainingSimSec / SIM_TIME_SCALE;

      return {
        milestones,
        completionPct,
        remainingWallSec,
        totalEstWallSec: elapsedWallSec + remainingWallSec,
        completedDistM,
        totalDistM,
        remainingDistM,
        activeMilestoneId: activeId,
        activeTitle: isComplete ? 'All Waypoints Cleared' : activeTitle,
      };
    }

    // Standard 4-Row Boustrophedon Sweep
    const turnLenM = 0.62 + rowWidthM + 0.72;
    const rowEndHoldSimSec = rowEndTurnMode === 'auto_execute' ? 1.1 : 1.4;
    const hooksPerRow = totalRows > 0 ? totalHooks / totalRows : 0;
    const hookHoldSimSec = missionMode === 'treatment_hook' ? 0.75 : 0;

    const milestones: TimelineMilestone[] = [];
    let totalDistM = 0;
    let completedDistM = 0;
    let remainingSimSec = 0;
    let activeId: string | null = null;
    let activeTitle = `Row ${currentRow} Sweep`;

    for (let r = 0; r < totalRows; r++) {
      const rowFrac = isComplete ? 1 : Math.max(0, Math.min(1, rowProgress[r] ?? 0));
      const rowCompleted = isComplete || r < currentRow - 1 || (r === currentRow - 1 && (phase === 'NAV2_HEADLAND_TURN' || phase === 'ROW_END_STOP')) || rowFrac >= 0.995;
      const rowActive = !rowCompleted && r === currentRow - 1;
      const effectiveFrac = rowCompleted ? 1 : rowFrac;

      const remDist = rowLengthM * (1 - effectiveFrac);
      const estRowSimSec = rowLengthM / effRowSpeed + hooksPerRow * hookHoldSimSec;
      const remHooksEst = Math.max(0, Math.round(hooksPerRow * (1 - effectiveFrac)));
      const remRowSimSec = rowCompleted ? 0 : remDist / effRowSpeed + remHooksEst * hookHoldSimSec;

      totalDistM += rowLengthM;
      completedDistM += rowLengthM * effectiveFrac;
      remainingSimSec += remRowSimSec;

      const rowId = `row-${r + 1}`;
      if (rowActive) {
        activeId = rowId;
        activeTitle = `Row ${r + 1} (${r % 2 === 0 ? 'Eastbound' : 'Westbound'})`;
      }

      milestones.push({
        id: rowId,
        shortLabel: `Row ${r + 1}`,
        title: `Row ${r + 1} Crop Sweep`,
        subtitle: `${r % 2 === 0 ? 'Eastbound' : 'Westbound'} · ${rowLengthM.toFixed(1)} m`,
        kind: 'row',
        status: rowCompleted ? 'completed' : rowActive ? 'active' : 'upcoming',
        progressPct: Math.round(effectiveFrac * 100),
        distanceM: rowLengthM,
        remainingWallSec: remRowSimSec / SIM_TIME_SCALE,
        estDurationWallSec: estRowSimSec / SIM_TIME_SCALE,
      });

      if (r < totalRows - 1) {
        const turnDone = isComplete || currentRow - 1 > r;
        const turnExecuting = !turnDone && currentRow - 1 === r && phase === 'NAV2_HEADLAND_TURN';
        const turnWaiting = !turnDone && currentRow - 1 === r && phase === 'ROW_END_STOP';
        const turnFrac = turnDone ? 1 : turnExecuting ? Math.max(0, Math.min(0.99, liveTurnProgressPct / 100)) : 0;

        const turnRemDist = turnLenM * (1 - turnFrac);
        const estTurnSimSec = turnLenM / effTurnSpeed + rowEndHoldSimSec;
        const remTurnSimSec = turnDone
          ? 0
          : turnRemDist / effTurnSpeed + (turnExecuting ? 0 : rowEndHoldSimSec);

        totalDistM += turnLenM;
        completedDistM += turnLenM * turnFrac;
        remainingSimSec += remTurnSimSec;

        const turnId = `turn-${r + 1}-${r + 2}`;
        if (turnExecuting || turnWaiting) {
          activeId = turnId;
          activeTitle = turnWaiting
            ? `Row ${r + 1} Headland Stop (Next: Row ${r + 2})`
            : `Headland U-Turn (Row ${r + 1} → Row ${r + 2})`;
        }

        milestones.push({
          id: turnId,
          shortLabel: `T${r + 1}→${r + 2}`,
          title: `Headland Turn ${r + 1} → ${r + 2}`,
          subtitle: `${r % 2 === 0 ? 'Right' : 'Left'} 180° U-Turn · ${turnLenM.toFixed(1)} m`,
          kind: 'turn',
          status: turnDone ? 'completed' : turnExecuting || turnWaiting ? 'active' : 'upcoming',
          progressPct: Math.round(turnFrac * 100),
          distanceM: turnLenM,
          remainingWallSec: remTurnSimSec / SIM_TIME_SCALE,
          estDurationWallSec: estTurnSimSec / SIM_TIME_SCALE,
        });
      }
    }

    const remainingDistM = Math.max(0, totalDistM - completedDistM);
    const completionPct = isComplete
      ? 100
      : Math.max(0, Math.min(99.9, (completedDistM / Math.max(0.01, totalDistM)) * 100));
    const remainingWallSec = isComplete ? 0 : remainingSimSec / SIM_TIME_SCALE;

    return {
      milestones,
      completionPct,
      remainingWallSec,
      totalEstWallSec: elapsedWallSec + remainingWallSec,
      completedDistM,
      totalDistM,
      remainingDistM,
      activeMilestoneId: activeId,
      activeTitle: isComplete ? 'All 4 Rows Completed' : activeTitle,
    };
  }, [
    navRouteMode,
    missionMode,
    phase,
    currentRow,
    totalRows,
    rowProgress,
    rowLengthM,
    rowWidthM,
    speedLimitMps,
    liveTurnProgressPct,
    elapsedWallSec,
    totalHooks,
    waypoints,
    activeWaypointIdx,
    roverX,
    roverY,
    rowEndTurnMode,
  ]);

  const isComplete = phase === 'MISSION_COMPLETE';
  const isHeld =
    estopActive ||
    isFaulted ||
    phase === 'OBSTACLE_HOLD' ||
    phase === 'ROW_END_STOP' ||
    !running;

  const statusTone = estopActive || isFaulted
    ? {
        bar: 'bg-rose-600',
        text: 'text-rose-700',
        label: estopActive ? 'Halted — E-Stop' : faultReason ? 'Halted — Fault' : 'Fault Hold',
      }
    : isComplete
    ? {
        bar: 'bg-emerald-600',
        text: 'text-emerald-700',
        label: 'Completed',
      }
    : phase === 'OBSTACLE_HOLD'
    ? {
        bar: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Held — Obstacle Ahead',
      }
    : phase === 'ROW_END_STOP' && rowEndTurnMode === 'alert_and_confirm'
    ? {
        bar: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Awaiting Turn Confirm',
      }
    : !running
    ? {
        bar: 'bg-amber-500',
        text: 'text-amber-700',
        label: missionStarted ? 'Paused' : 'Ready to Start',
      }
    : {
        bar: 'bg-emerald-600',
        text: 'text-emerald-700',
        label: 'In Progress',
      };

  const inspectedMilestone =
    computed.milestones.find((m) => m.id === selectedMilestoneId) ||
    computed.milestones.find((m) => m.id === computed.activeMilestoneId) ||
    computed.milestones[0] ||
    null;

  return (
    <section
      aria-label="Mission Progress Timeline"
      className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-4"
    >
      {/* Top Summary Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Mission Progress Timeline
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {activeFieldLabel && (
              <>
                <span className="font-medium text-slate-800">{activeFieldLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>
              {navRouteMode === 'waypoints'
                ? `Custom Waypoint Cycle (${waypoints.length} points)`
                : `${totalRows}-Row Boustrophedon Sweep`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {missionMode === 'treatment_hook' ? 'Treatment Hook Active' : 'Nav-Only Pass'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium ${statusTone.text}`}>{statusTone.label}</span>
            {nextFieldLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>Next Queue: {nextFieldLabel}</span>
              </>
            )}
          </div>
        </div>

        {/* Right Primary Metrics + Action */}
        <div className="flex flex-wrap items-center gap-6 shrink-0">
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Estimated Completion</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-emerald-700 leading-tight">
              {computed.completionPct.toFixed(1)}%
            </div>
          </div>

          <div className="h-8 w-px bg-emerald-900/10 hidden sm:block" aria-hidden="true" />

          <div className="text-right">
            <div className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>Est. Time Remaining</span>
            </div>
            <div
              className={`text-2xl font-mono font-semibold tabular-nums leading-tight ${
                isComplete
                  ? 'text-emerald-700'
                  : isHeld
                  ? 'text-amber-700'
                  : 'text-slate-900'
              }`}
            >
              {isComplete ? '00:00' : formatClock(computed.remainingWallSec)}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isComplete ? (
              <button
                type="button"
                onClick={onReset}
                className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart Task</span>
              </button>
            ) : running && !estopActive && !isFaulted ? (
              <button
                type="button"
                onClick={onPause}
                className="px-3.5 py-2 text-xs font-semibold rounded-md bg-[#F3F8F5] hover:bg-emerald-50 border border-emerald-900/15 text-slate-800 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 text-amber-600" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartOrResume}
                disabled={estopActive || isFaulted}
                className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{missionStarted ? 'Resume' : 'Start Task'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Master Progress Bar */}
      <div className="space-y-1.5">
        <div
          role="progressbar"
          aria-label="Active field task completion"
          aria-valuenow={Math.round(computed.completionPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="relative h-2.5 w-full rounded-full bg-[#EAF2ED] overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all duration-150 ${statusTone.bar}`}
            style={{ width: `${Math.max(1.5, computed.completionPct)}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          <span>
            {computed.completedDistM.toFixed(1)} m / {computed.totalDistM.toFixed(1)} m covered
          </span>
          <span>
            {isComplete
              ? `Task finished in ${formatClock(elapsedWallSec)}`
              : `${computed.remainingDistM.toFixed(1)} m remaining · Elapsed ${formatClock(
                  elapsedWallSec
                )} / Est. Total ${formatClock(computed.totalEstWallSec)}`}
          </span>
        </div>
      </div>

      {/* Horizontal Connected Milestone Timeline */}
      {computed.milestones.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500 border-t border-emerald-900/10">
          Add field waypoints below or switch to Auto Rows to track stage-by-stage mission progress.
        </div>
      ) : (
        <div className="pt-2 border-t border-emerald-900/10 overflow-x-auto">
          <ol className="flex items-stretch gap-2 min-w-[680px]">
            {computed.milestones.map((step, idx) => {
              const isSelected = inspectedMilestone?.id === step.id;
              const isActive = step.status === 'active';
              const isDone = step.status === 'completed';

              return (
                <li key={step.id} className="flex-1 min-w-[92px] flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedMilestoneId(step.id)}
                    className={`w-full text-left rounded-md px-2.5 py-2 border transition-colors cursor-pointer space-y-1.5 ${
                      isActive
                        ? 'bg-emerald-50/80 border-emerald-400'
                        : isSelected
                        ? 'bg-[#F6FAF7] border-emerald-300'
                        : isDone
                        ? 'bg-[#FAFDFB] border-emerald-900/10 hover:border-emerald-300'
                        : 'bg-white border-slate-200/90 hover:border-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 min-w-0">
                        {isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : isActive && (estopActive || isFaulted || phase === 'OBSTACLE_HOLD') ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        ) : step.kind === 'turn' ? (
                          <CornerDownRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        ) : step.kind === 'waypoint' ? (
                          <MapPin
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        ) : (
                          <Flag
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        )}
                        <span
                          className={`text-xs font-semibold truncate ${
                            isActive
                              ? 'text-emerald-900'
                              : isDone
                              ? 'text-slate-800'
                              : 'text-slate-600'
                          }`}
                        >
                          {step.shortLabel}
                        </span>
                      </span>

                      <span
                        className={`text-[10px] font-mono tabular-nums font-semibold shrink-0 ${
                          isDone
                            ? 'text-emerald-700'
                            : isActive
                            ? 'text-emerald-800'
                            : 'text-slate-400'
                        }`}
                      >
                        {step.progressPct}%
                      </span>
                    </div>

                    {/* Per-stage mini progress bar */}
                    <div className="h-1 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          isDone
                            ? 'bg-emerald-600'
                            : isActive
                            ? statusTone.bar
                            : 'bg-slate-300'
                        }`}
                        style={{ width: `${step.progressPct}%` }}
                      />
                    </div>

                    <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                      {isDone
                        ? 'Done'
                        : isActive
                        ? `~${formatShortEta(step.remainingWallSec)} left`
                        : `~${formatShortEta(step.estDurationWallSec)}`}
                    </div>
                  </button>

                  {idx < computed.milestones.length - 1 && (
                    <div
                      aria-hidden="true"
                      className={`w-2.5 h-0.5 shrink-0 ${
                        isDone ? 'bg-emerald-500' : 'bg-slate-200'
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Compact Unboxed Hairline Detail Footer */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-emerald-900/10 text-xs">
        <div>
          <div className="text-[11px] text-slate-500">Active Phase</div>
          <div className="font-medium text-slate-900 mt-0.5 truncate">
            {formatPhaseLabel(phase)}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Selected Stage</div>
          <div className="font-medium text-slate-900 mt-0.5 truncate">
            {inspectedMilestone
              ? `${inspectedMilestone.title} (${inspectedMilestone.progressPct}%)`
              : computed.activeTitle}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Stage Span &amp; Pace</div>
          <div className="font-mono tabular-nums text-slate-800 mt-0.5 truncate">
            {inspectedMilestone
              ? `${inspectedMilestone.distanceM.toFixed(1)} m · ${speedLimitMps.toFixed(2)} m/s`
              : `${speedLimitMps.toFixed(2)} m/s`}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Field Task Counter</div>
          <div className="font-mono tabular-nums text-slate-800 mt-0.5 truncate">
            {navRouteMode === 'waypoints'
              ? `${waypoints.filter((w) => w.visited).length}/${waypoints.length} waypoints visited`
              : missionMode === 'treatment_hook'
              ? `${hooksServiced}/${totalHooks} weed hooks serviced`
              : `Row ${currentRow}/${totalRows} · ${Math.round(rowWidthM * 100)} cm spacing`}
          </div>
        </div>
      </div>
    </section>
  );
};
