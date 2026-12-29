import { BUILDINGS, buildingLevel, level, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BlendPreview from './BlendPreview';

/** One entry point for player made goods and machines. */
export default function FarmStudio({career,onProducts,onRovers}: {
  career:FarmCareer;onProducts:()=>void;onRovers:()=>void;
}) {
  const ft=useFarmText();
  const workshop=buildingLevel(career,'workshop')>0;
  const pending=career.buildings.some(b=>b.kind==='workshop' && (b.days_left??0)>0);
  const designs=career.designs.filter(d=>d.assembly.length>0).length;
  const required=BUILDINGS.workshop.level;
  return <div className="grid gap-3">
    <p className="text-sm">{ft('Create products and machines for your farm.')}</p>
    <button type="button" onClick={onProducts} className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829]">
      <BlendPreview mix={[1,1,0]} pack="branded" className="h-16 w-16 shrink-0"/>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft('Make products')}</strong>
        <span className="block text-sm">{ft(workshop?'Mix crops and name your products.':pending?'Workshop under construction':
          level(career)<required?`Unlocks at level ${required}`:'Build a workshop to make crop blends.')}</span></span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
    <button type="button" onClick={onRovers} className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-left text-[#203829]">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#c2d6a3]">
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" stroke="#344b3c" strokeWidth="2" aria-hidden="true">
          <rect x="7" y="15" width="34" height="19" rx="5" fill="#718d78"/>
          <circle cx="15" cy="35" r="5" fill="#455748"/><circle cx="34" cy="35" r="5" fill="#455748"/>
          <path d="M22 15V8h8"/><circle cx="32" cy="8" r="3" fill="#d7ae54"/>
        </svg>
      </span>
      <span className="min-w-0 flex-1"><strong className="block text-lg">{ft('Robot studio')}</strong>
        <span className="block text-sm">{ft('Design, test and deploy rovers.')}</span>
        {designs>0 && <span className="block text-xs font-bold">{ft('My designs')} · {designs}</span>}</span>
      <span aria-hidden="true" className="text-xl">›</span>
    </button>
  </div>;
}
