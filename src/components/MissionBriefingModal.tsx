import React, { useEffect, useState } from 'react';
import {
  Clock,
  Crosshair,
  Flag,
  Play,
  RotateCcw,
  Target,
  X,
} from 'lucide-react';

export const MISSION_BRIEFING_STORAGE_KEY = 'agrirover_mission_briefing_v1';

export interface MissionBriefingObjectives {
  missionTitle: string;
  targetAreaEnabled: boolean;
  targetAreaPct: number;
  maxDurationEnabled: boolean;
  maxDurationSec: number;
  targetWeedEnabled: boolean;
  targetWeedCount: number;
  autoCompleteOnMet: boolean;
  haltOnTimeout: boolean;
  requireBriefingBeforeStart: boolean;
}

export const DEFAULT_MISSION_BRIEFING: MissionBriefingObjectives = {
  missionTitle: 'Sector Sweep Alpha',
  targetAreaEnabled: true,
  targetAreaPct: 85,
  maxDurationEnabled: true,
  maxDurationSec: 120,
  targetWeedEnabled: true,
  targetWeedCount: 12,
  autoCompleteOnMet: true,
  haltOnTimeout: true,
  requireBriefingBeforeStart: true,
};

export type MissionBriefingOutcome = 'idle' | 'active' | 'achieved' | 'timed_out';

interface MissionTemplate {
  id: string;
  label: string;
  detail: string;
  values: Partial<MissionBriefingObjectives>;
}

const BRIEFING_TEMPLATES: MissionTemplate[] = [
  {
    id: 'quick',
    label: 'Quick Validation',
    detail: '50% area · 45s · 6 weeds',
    values: {
      missionTitle: 'Quick Row Validation',
      targetAreaEnabled: true,
      targetAreaPct: 50,
      maxDurationEnabled: true,
      maxDurationSec: 45,
      targetWeedEnabled: true,
      targetWeedCount: 6,
    },
  },
  {
    id: 'standard',
    label: 'Standard Sweep',
    detail: '85% area · 2m · 12 weeds',
    values: {
      missionTitle: 'Standard Weed Sweep',
      targetAreaEnabled: true,
      targetAreaPct: 85,
      maxDurationEnabled: true,
      maxDurationSec: 120,
      targetWeedEnabled: true,
      targetWeedCount: 12,
    },
  },
  {
    id: 'full',
    label: 'Full Clearance',
    detail: '100% area · 3m · 20 weeds',
    values: {
      missionTitle: 'Full Sector Clearance',
      targetAreaEnabled: true,
      targetAreaPct: 100,
      maxDurationEnabled: true,
      maxDurationSec: 180,
      targetWeedEnabled: true,
      targetWeedCount: 20,
    },
  },
];

export function formatBriefingDuration(seconds: number): string {
  const clamped = Math.max(0, Math.round(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface MissionBriefingModalProps {
  open: boolean;
  initialObjectives: MissionBriefingObjectives;
  activeFieldLabel?: string;
  isSimulationRunning: boolean;
  missionStarted: boolean;
  launchIntent: 'configure' | 'start_mission';
  speedLimitMps: number;
  rowCount: number;
  onClose: () => void;
  onSaveOnly: (objectives: MissionBriefingObjectives) => void;
  onConfirmAndStart: (
    objectives: MissionBriefingObjectives,
    options: { resetRun: boolean }
  ) => void;
}

export const MissionBriefingModal = ({
  open,
  initialObjectives,
  activeFieldLabel,
  isSimulationRunning,
  missionStarted,
  launchIntent,
  speedLimitMps,
  rowCount,
  onClose,
  onSaveOnly,
  onConfirmAndStart,
}: MissionBriefingModalProps) => {
  const [draft, setDraft] = useState<MissionBriefingObjectives>(initialObjectives);
  const [resetBeforeStart, setResetBeforeStart] = useState<boolean>(
    launchIntent === 'start_mission'
  );

  useEffect(() => {
    if (!open) return;
    setDraft(initialObjectives);
    setResetBeforeStart(launchIntent === 'start_mission' || !missionStarted);
  }, [open, initialObjectives, launchIntent, missionStarted]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const atLeastOneGoal =
    draft.targetAreaEnabled || draft.maxDurationEnabled || draft.targetWeedEnabled;

  // Approximate wall-clock row sweep estimate based on 8m rows at 2.4x sim scale
  const approxSweepSec = Math.round(
    (rowCount * 8.0) / Math.max(0.08, speedLimitMps) / 2.4 +
      (draft.targetWeedEnabled ? draft.targetWeedCount * 0.45 : 0) +
      rowCount * 2.5
  );

  const handleApplyAndStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!atLeastOneGoal) return;
    onConfirmAndStart(
      {
        ...draft,
        missionTitle: draft.missionTitle.trim() || 'Sector Sweep Alpha',
        targetAreaPct: Math.max(10, Math.min(100, Math.round(draft.targetAreaPct))),
        maxDurationSec: Math.max(15, Math.min(600, Math.round(draft.maxDurationSec))),
        targetWeedCount: Math.max(1, Math.min(40, Math.round(draft.targetWeedCount))),
      },
      { resetRun: resetBeforeStart }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mission-briefing-title"
      onClick={(e: { target: EventTarget | null; currentTarget: EventTarget | null }) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-[#174D36] shrink-0" />
              <h2
                id="mission-briefing-title"
                className="text-base font-semibold text-slate-900"
              >
                Mission Briefing
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeFieldLabel ? `${activeFieldLabel} · ` : ''}
              Define target area coverage, time budget, and weed count objectives before running the simulation
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close mission briefing"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleApplyAndStart} className="px-6 py-5 space-y-5">
          {/* Mission Callsign + Quick Objective Templates */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6 space-y-1">
                <label
                  htmlFor="briefing-mission-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Mission Name
                </label>
                <input
                  id="briefing-mission-title"
                  type="text"
                  maxLength={48}
                  value={draft.missionTitle}
                  onChange={(e: { target: { value: string } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      missionTitle: e.target.value,
                    }))
                  }
                  placeholder="Sector Sweep Alpha"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#174D36]"
                />
              </div>

              <div className="sm:col-span-6 flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 font-mono tabular-nums pb-2">
                <span>
                  {rowCount} rows · {speedLimitMps.toFixed(2)} m/s
                </span>
                <span aria-hidden="true">·</span>
                <span>Est. sweep {formatBriefingDuration(approxSweepSec)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Templates:</span>
              {BRIEFING_TEMPLATES.map((tpl: MissionTemplate) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      ...tpl.values,
                    }))
                  }
                  className="px-2.5 py-1 rounded border border-slate-200 bg-[#F8FBF9] hover:border-[#174D36]/40 hover:bg-emerald-50/50 text-left transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="text-xs font-medium text-slate-800">{tpl.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 ml-1.5">
                    {tpl.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Objective 1: Target Area Coverage Percentage */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.targetAreaEnabled}
                  onChange={(e: { target: { checked: boolean } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      targetAreaEnabled: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 accent-[#174D36] cursor-pointer"
                />
                <Target className="w-4 h-4 text-emerald-700" />
                <span className="text-sm font-medium text-slate-900">
                  Target Area Coverage
                </span>
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={10}
                  max={100}
                  step={5}
                  disabled={!draft.targetAreaEnabled}
                  value={draft.targetAreaPct}
                  aria-label="Target area coverage percentage"
                  onChange={(e: { target: { value: string } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      targetAreaPct: Math.max(
                        10,
                        Math.min(100, Number(e.target.value) || 10)
                      ),
                    }))
                  }
                  className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-300 rounded text-slate-900 disabled:opacity-45"
                />
                <span className="text-xs font-mono text-slate-500">%</span>
              </div>
            </div>

            <div className="pl-6 space-y-1">
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                disabled={!draft.targetAreaEnabled}
                value={draft.targetAreaPct}
                onChange={(e: { target: { value: string } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    targetAreaPct: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-[#174D36] cursor-pointer disabled:opacity-40"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>10% partial check</span>
                <span>50% half sector</span>
                <span>100% full field sweep</span>
              </div>
            </div>
          </div>

          {/* Objective 2: Maximum Mission Time */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.maxDurationEnabled}
                  onChange={(e: { target: { checked: boolean } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      maxDurationEnabled: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 accent-[#174D36] cursor-pointer"
                />
                <Clock className="w-4 h-4 text-sky-700" />
                <span className="text-sm font-medium text-slate-900">
                  Maximum Time Budget
                </span>
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  disabled={!draft.maxDurationEnabled}
                  value={draft.maxDurationSec}
                  aria-label="Maximum mission duration in seconds"
                  onChange={(e: { target: { value: string } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      maxDurationSec: Math.max(
                        15,
                        Math.min(600, Number(e.target.value) || 15)
                      ),
                    }))
                  }
                  className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-300 rounded text-slate-900 disabled:opacity-45"
                />
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  s ({formatBriefingDuration(draft.maxDurationSec)})
                </span>
              </div>
            </div>

            <div className="pl-6 space-y-1">
              <input
                type="range"
                min={15}
                max={300}
                step={15}
                disabled={!draft.maxDurationEnabled}
                value={Math.min(300, draft.maxDurationSec)}
                onChange={(e: { target: { value: string } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    maxDurationSec: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-sky-700 cursor-pointer disabled:opacity-40"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>15s sprint</span>
                <span>02:00 standard</span>
                <span>05:00 extended window</span>
              </div>
            </div>
          </div>

          {/* Objective 3: Total Weed Count */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.targetWeedEnabled}
                  onChange={(e: { target: { checked: boolean } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      targetWeedEnabled: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 accent-[#174D36] cursor-pointer"
                />
                <Crosshair className="w-4 h-4 text-amber-600" />
                <span className="text-sm font-medium text-slate-900">
                  Total Weed Count
                </span>
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={40}
                  step={1}
                  disabled={!draft.targetWeedEnabled}
                  value={draft.targetWeedCount}
                  aria-label="Target total weed count"
                  onChange={(e: { target: { value: string } }) =>
                    setDraft((prev: MissionBriefingObjectives) => ({
                      ...prev,
                      targetWeedCount: Math.max(
                        1,
                        Math.min(40, Number(e.target.value) || 1)
                      ),
                    }))
                  }
                  className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-300 rounded text-slate-900 disabled:opacity-45"
                />
                <span className="text-xs font-mono text-slate-500">weeds</span>
              </div>
            </div>

            <div className="pl-6 space-y-1">
              <input
                type="range"
                min={2}
                max={32}
                step={1}
                disabled={!draft.targetWeedEnabled}
                value={Math.min(32, draft.targetWeedCount)}
                onChange={(e: { target: { value: string } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    targetWeedCount: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-amber-600 cursor-pointer disabled:opacity-40"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>2 sparse spots</span>
                <span>12 default hooks</span>
                <span>32 dense infestation</span>
              </div>
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Mission Completion & Pre-Start Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoCompleteOnMet}
                onChange={(e: { target: { checked: boolean } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    autoCompleteOnMet: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300 accent-[#174D36] cursor-pointer"
              />
              <span>Complete mission automatically once target area and weed goals are met</span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.haltOnTimeout}
                onChange={(e: { target: { checked: boolean } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    haltOnTimeout: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300 accent-[#174D36] cursor-pointer"
              />
              <span>Pause rover immediately if maximum mission time budget is exceeded</span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireBriefingBeforeStart}
                onChange={(e: { target: { checked: boolean } }) =>
                  setDraft((prev: MissionBriefingObjectives) => ({
                    ...prev,
                    requireBriefingBeforeStart: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300 accent-[#174D36] cursor-pointer"
              />
              <span>Prompt Mission Briefing modal whenever starting a fresh simulation</span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={resetBeforeStart}
                onChange={(e: { target: { checked: boolean } }) =>
                  setResetBeforeStart(e.target.checked)
                }
                className="mt-0.5 rounded border-slate-300 accent-[#174D36] cursor-pointer"
              />
              <span className="inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Reset rover pose and spawn {draft.targetWeedEnabled ? draft.targetWeedCount : 12} fresh weed targets on start
              </span>
            </label>
          </div>

          {!atLeastOneGoal && (
            <p className="text-xs text-rose-700 font-medium">
              Enable at least one mission objective before launching the simulation.
            </p>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!atLeastOneGoal}
                onClick={() => {
                  if (!atLeastOneGoal) return;
                  onSaveOnly({
                    ...draft,
                    missionTitle: draft.missionTitle.trim() || 'Sector Sweep Alpha',
                  });
                }}
                className="px-4 py-2 rounded-md border border-[#174D36]/30 bg-[#F8FBF9] hover:bg-emerald-50 disabled:opacity-40 text-[#174D36] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Save Objectives
              </button>

              <button
                type="submit"
                disabled={!atLeastOneGoal}
                className="px-4 py-2 rounded-md bg-[#174D36] hover:bg-[#123d2b] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {isSimulationRunning && !resetBeforeStart
                    ? 'Update & Continue'
                    : 'Start Simulation'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
