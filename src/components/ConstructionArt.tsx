import { useDeadlineClock } from '../game/useDeadlineClock';
import { projectQuote, type Building } from '../game/sharedFarm';

/** Update this scaffold alone while the rest of the farm is idle. */
export default function ConstructionArt({building}: {building:Building}) {
  const now=useDeadlineClock(building.ready_at ? building.ready_at*1000 : undefined);
  const remaining=projectQuote(building,now/1000)?.seconds ?? 0;
  const progress=1-remaining/(Math.max(1,building.pending_level??1)*60);
  const upgrade=building.level>0;
  const beam='M-30 9 V-27 L-3 -42 L26 -27 V9 L-3 25 L-30 9 M-3 25 V-12 L26 -27 M-30 -27 L-3 -12';
  return <g pointerEvents="none" aria-hidden="true">
    {!upgrade && <>
      <path d="M-34 10 L-3 28 L31 10 L0 -7Z" fill="#776444" stroke="#59472e" strokeWidth="2"/>
      <path d="M-30 -17 L-3 -2 L26 -17 L26 8 L-3 24 L-30 8Z" fill="#a27c4d" opacity={.2+.6*progress}/>
    </>}
    <path d={beam} fill="none" stroke="#65492d" strokeWidth="5" strokeLinejoin="round"/>
    <path d={beam} fill="none" stroke="#d6a65f" strokeWidth="2.5" strokeLinejoin="round"/>
    <path d="M-30 -10 L-3 6 L26 -10 M-30 6 L-3 22 L26 6 M-30 -26 L-3 5 M-3 6 L26 -26"
      fill="none" stroke="#9a7040" strokeWidth="2.5"/>
    {!upgrade && <path d="M-32 -28 L-3 -45 L28 -29 L-2 -12Z" fill="#c9ac6d" stroke="#89653e" strokeWidth="2"/>}
    <g transform="translate(0 -48)">
      <rect x="-25" y="-10" width="50" height="18" rx="6" fill="#243c30" stroke="#e4cf91" strokeWidth="1.4"/>
      <rect x="-20" y="3" width="40" height="2" rx="1" fill="#63765b"/>
      <rect x="-20" y="3" width={40*Math.max(0,Math.min(1,progress))} height="2" rx="1" fill="#edc45e"/>
      <text data-construction-seconds={remaining} y="0" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff1c6">
        {remaining>=60?`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`:`${remaining}s`}
      </text>
    </g>
  </g>;
}
