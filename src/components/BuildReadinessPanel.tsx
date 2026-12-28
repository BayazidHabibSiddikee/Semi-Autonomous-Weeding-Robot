import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { readinessPartLabel, type BuildMission, type BuildReadinessCheck } from '../game/buildReadiness';
import type { SnapGridPartId } from '../game/snapGridBuilderEngine';

interface Props {
  checks: BuildReadinessCheck[]; mission: BuildMission; onMissionChange: (mission: BuildMission) => void;
  onInspectPart: (part: SnapGridPartId) => void; onHighlight: (blockId: string) => void;
}
export function BuildReadinessPanel({ checks:readiness, mission:buildMission, onMissionChange, onInspectPart, onHighlight }: Props) {
  const readyCount = readiness.filter(check => check.passed).length;
  return (
          <section className="space-y-2 rounded-lg border border-[#174D36]/20 bg-[#F5F8F5] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#174D36]">Mission preparation</h4>
              <span className="text-xs font-mono">{readyCount}/{readiness.length}</span>
            </div>
            <label className="flex items-center gap-2 text-xs">Mission
              <select value={buildMission} onChange={event => onMissionChange(event.target.value as BuildMission)}
                className="rounded border border-slate-300 bg-white px-2 py-1">
                <option value="harvest">Harvest</option><option value="patrol">Patrol</option>
              </select>
            </label>
            <progress className="w-full accent-[#174D36]" value={readyCount} max={readiness.length} aria-label="Mechanical checks passed" />
            {readiness.map(check => <div key={check.id} className="space-y-1 border-t border-slate-200 pt-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                {check.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" /> : <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />}
                {check.title}
              </div>
              {!check.passed && <>
                <p className="text-slate-600">{check.detail}</p>
                <div className="flex flex-wrap gap-2">
                  {check.blockId && <button type="button" className="underline" onClick={() => onHighlight(check.blockId!)}>Highlight block</button>}
                  {check.partId && <button type="button" className="underline" onClick={() => onInspectPart(check.partId!)}>View {readinessPartLabel(check.partId)}</button>}
                </div>
              </>}
            </div>)}
            <p className="text-[10px] text-slate-600">These checks cover the assembly. Save and test the program in Robot Studio before autonomous field work.</p>
          </section>

  );
}
