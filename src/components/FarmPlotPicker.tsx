import React, { useEffect, useRef } from 'react';
import { VERIFIED_FIELD_PLOTS, type VerifiedPlotId } from '../game/verifiedFieldPhysics';

type Direction = 'left' | 'right' | 'up' | 'down';
const VECTORS: Record<Direction, [number, number]> = {
  left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};

/** Find the nearest unlocked plot in the requested direction. */
export function adjacentFarmPlot(id: VerifiedPlotId, direction: Direction, stage: number): VerifiedPlotId | null {
  const origin = VERIFIED_FIELD_PLOTS.find(plot => plot.id === id);
  if (!origin) return null;
  const [vx, vz] = VECTORS[direction];
  return VERIFIED_FIELD_PLOTS.filter(plot => plot.id !== id && plot.minStage <= stage)
    .map(plot => {
      const dx = plot.x - origin.x, dz = plot.z - origin.z;
      const forward = dx * vx + dz * vz;
      const sideways = Math.abs(dx * vz - dz * vx);
      return { id: plot.id, forward, score: forward + sideways * 2 };
    })
    .filter(plot => plot.forward > 0.1)
    .sort((a, b) => a.score - b.score)[0]?.id ?? null;
}

export function FarmPlotPicker({ stage, selected, onSelect }: {
  stage: number; selected: VerifiedPlotId; onSelect: (id: VerifiedPlotId) => void;
}) {
  const root = useRef<HTMLFieldSetElement>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  function focusPlot(id: VerifiedPlotId) {
    root.current?.querySelector<HTMLButtonElement>(`[data-plot="${id}"]`)?.focus();
  }
  useEffect(() => {
    let frame = 0, lastMove = 0, pressed = false, neutral = false;
    const poll = (now: number) => {
      frame = requestAnimationFrame(poll);
      if (document.hidden) return;
      let pad: Gamepad | undefined;
      try { pad = Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard') ?? undefined; }
      catch { neutral = false; pressed = false; return; }
      if (!pad) { neutral = false; pressed = false; return; }
      const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
      const direction: Direction | null = pad.buttons[14]?.pressed || x < -0.6 ? 'left'
        : pad.buttons[15]?.pressed || x > 0.6 ? 'right'
        : pad.buttons[12]?.pressed || y < -0.6 ? 'up'
        : pad.buttons[13]?.pressed || y > 0.6 ? 'down' : null;
      const confirm = Boolean(pad.buttons[0]?.pressed);
      if (!direction && !confirm) neutral = true;
      if (!neutral || !root.current) return;
      const active = document.activeElement as HTMLElement | null;
      const inside = Boolean(active && root.current.contains(active));
      if (direction && now - lastMove > 200 && (inside || active === document.body)) {
        const current = inside ? active?.dataset.plot as VerifiedPlotId | undefined : undefined;
        focusPlot(current ? adjacentFarmPlot(current, direction, stage) ?? current : selectedRef.current);
        lastMove = now;
      }
      if (confirm && !pressed && inside && active instanceof HTMLButtonElement) active.click();
      pressed = confirm;
    };
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [stage]);
  const unlocked = VERIFIED_FIELD_PLOTS.filter(plot => plot.minStage <= stage).length;
  return <fieldset ref={root} className="space-y-2 rounded-lg border border-emerald-900/20 p-3">
    <legend className="px-1 text-sm font-semibold">Farm plots</legend>
    <p className="text-xs text-slate-600">{unlocked} of {VERIFIED_FIELD_PLOTS.length} plots unlocked · Select a plot to work.</p>
    <div className="grid max-w-sm grid-cols-5 grid-rows-5 gap-1.5">
      {VERIFIED_FIELD_PLOTS.map(plot => <button key={plot.id} type="button" data-plot={plot.id}
        style={{ gridColumn: Math.round(plot.x / 12.75) + 3, gridRow: Math.round(plot.z / 11) + 3 }}
        disabled={plot.minStage > stage} aria-pressed={selected === plot.id}
        aria-label={`Plot ${plot.shortLabel}${plot.minStage > stage ? `, unlocks at stage ${plot.minStage}` : ''}`}
        title={`Plot ${plot.shortLabel} · Stage ${plot.minStage}`}
        onClick={() => onSelect(plot.id)}
        onKeyDown={event => {
          const direction = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, Direction>)[event.key];
          if (!direction) return;
          event.preventDefault();
          const next = adjacentFarmPlot(plot.id, direction, stage);
          if (next) focusPlot(next);
        }}
        className={`min-h-10 rounded border text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${selected === plot.id ? 'border-emerald-900 bg-emerald-800 text-white' : plot.minStage > stage ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-emerald-700 bg-emerald-50 text-emerald-900'}`}>
        {plot.shortLabel}
      </button>)}
    </div>
    <p className="text-xs text-slate-600">Selected plot · {VERIFIED_FIELD_PLOTS.find(p => p.id === selected)?.shortLabel}. Use arrow keys or the controller to move focus.</p>
  </fieldset>;
}
