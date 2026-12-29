import type { BuildingKind } from '../game/sharedFarm';

export default function BuildingArt({kind,paint='original'}: {kind:BuildingKind;paint?:string}) {
  const roof:Record<string,string>={original:'#98583b',leaf:'#577b42',ochre:'#c18b38',clay:'#a65035',slate:'#596875'};
  return <g>
    <ellipse cy="18" rx="35" ry="9" fill="#384b30" opacity=".25"/>
    {kind==='irrigation' ? <>
      <path d="M-17 -4 L-13 16 M12 -7 L15 15 M-3 3 V22" stroke="#665440" strokeWidth="5"/>
      <path d="M-22 -24 V-4 Q0 15 22 -4 V-24Z" fill="#6497a0" stroke="#456b70" strokeWidth="2"/>
      <ellipse cy="-24" rx="22" ry="10" fill={roof[paint]??roof.original}/>
      <path d="M20 0 h10 v13 h-7" fill="none" stroke="#456b70" strokeWidth="5"/>
    </> : <>
      <path d="M-26 -13 L0 0 V21 L-26 8Z" fill="#916744"/>
      <path d="M0 0 L28 -15 V6 L0 21Z" fill="#c69e66"/>
      <path d="M-30 -14 L-13 -33 L13 -45 L32 -16 L0 2Z" fill={roof[paint]??roof.original} stroke="#594533" strokeWidth="2"/>
      <path d="M-13 -33 L13 -45 M-13 -33 L0 2" stroke="#e4c48a" strokeWidth="2" opacity=".65"/>
      {kind==='silo' ? <g><path d="M-31 -19 V8 Q-21 18 -11 8 V-19Z" fill="#a7aa91"/><ellipse cx="-21" cy="-19" rx="10" ry="5" fill="#d4d1ae"/></g> :
        kind==='workshop' ? <g><path d="M6 4 l15 -8 v13 l-15 8Z" fill="#485b57"/><path d="M-22 -5 l13 7 v9 l-13 -7Z" fill="#e6b866"/></g> :
        <path d="M5 4 l16 -9 v15 l-16 9Z" fill="#60422e"/>}
    </>}
  </g>;
}
