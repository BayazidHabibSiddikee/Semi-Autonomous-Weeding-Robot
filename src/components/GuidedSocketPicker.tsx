import { useState } from 'react';
import { canSnapAtCell, type SnapGridBlock } from '../game/snapGridBuilderEngine';
import type { BuildCell } from '../game/roverBuildPlacement';

/** A small layer view for choosing a reachable socket without orbiting a camera. */
export default function GuidedSocketPicker({ blocks, recommended, selected, onSelect, onClose }: {
  blocks: SnapGridBlock[]; recommended: BuildCell | null; selected: BuildCell | null;
  onSelect: (cell: BuildCell) => void; onClose: () => void;
}) {
  const [layer, setLayer] = useState(selected?.y ?? recommended?.y ?? 1);
  return <section className="grid gap-2 rounded-2xl border border-[#b7c9a0] bg-white p-3" aria-label="Choose attachment position">
    <div className="flex items-center justify-between gap-2">
      <h4 className="font-bold">Choose a position</h4>
      <button type="button" onClick={onClose} className="rounded-lg bg-[#e2efc8] px-3 py-2 font-bold">Done</button>
    </div>
    <p className="text-sm text-[#52694b]">Tap a + socket. Change the layer to place above or below.</p>
    <div className="flex flex-wrap gap-2" aria-label="Placement layer">
      { [0, 1, 2, 3].map(y => <button key={y} type="button" aria-pressed={layer === y}
        onClick={() => setLayer(y)} className={`min-h-10 rounded-lg px-3 font-bold ${layer === y ? 'bg-[#28743b] text-white' : 'bg-[#e2efc8]'}`}>Layer {y + 1}</button>) }
    </div>
    <div className="grid grid-cols-7 gap-1">
      {Array.from({ length: 49 }, (_, i) => {
        const x = i % 7 - 3, z = Math.floor(i / 7) - 3;
        const occupied = blocks.some(b => b.gx === x && b.gy === layer && b.gz === z);
        const valid = !occupied && canSnapAtCell(blocks, x, layer, z).ok;
        const active = selected?.x === x && selected.y === layer && selected.z === z;
        const suggested = recommended?.x === x && recommended.y === layer && recommended.z === z;
        return <button key={i} type="button" disabled={!valid} aria-pressed={active}
          aria-label={`${occupied ? 'Occupied' : valid ? 'Attach' : 'Unavailable'} at ${x}, ${z}, layer ${layer + 1}`}
          onClick={() => onSelect({ x, y: layer, z })}
          className={`aspect-square rounded-md border text-lg font-black ${active ? 'border-[#28743b] bg-[#28743b] text-white' : occupied ? 'border-[#66563e] bg-[#b69a6a]' : valid ? 'border-[#a8b77e] bg-[#e2efc8]' : 'border-[#e0e5d8] bg-[#f4f6ef]'}`}>
          {active ? '✓' : occupied ? '■' : valid ? suggested ? '★' : '+' : ''}
        </button>;
      })}
    </div>
    <p className="text-xs text-[#52694b]">★ Suggested · ■ Installed · + Available</p>
  </section>;
}
