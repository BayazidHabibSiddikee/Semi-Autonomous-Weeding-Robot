import type { BuildingKind } from '../game/sharedFarm';

export function ModuleMark({module}: {module:string}) {
  if(module==='solar') return <g><path d="M-14 4 L-5 -9 L16 -14 L8 1Z" fill="#426b86" stroke="#bdd5d2" strokeWidth="2"/>
    <path d="M-8 0 L12 -5 M-1 -10 L-8 3 M7 -12 L0 2" stroke="#9bbdc7" strokeWidth="1.5"/></g>;
  if(module==='tank') return <g><path d="M-10 -8 V7 Q0 15 10 7 V-8Z" fill="#67969a"/><ellipse cy="-8" rx="10" ry="5" fill="#a3c2bb"/></g>;
  if(module==='conveyor') return <g><path d="M-15 5 L6 -9 L16 -5 L-5 10Z" fill="#596875" stroke="#a8b4a0" strokeWidth="2"/>
    <path d="M-8 4 l5 2 M-1 -1 l5 2 M6 -6 l5 2" stroke="#d1b780" strokeWidth="2"/></g>;
  return <g><path d="M-10 -6 V7 Q0 15 10 7 V-6Z" fill="#788b82"/><ellipse cy="-6" rx="10" ry="5" fill="#b2c0a8"/>
    <path d="M-5 -6 l10 0 M0 -9 v6" stroke="#57665d" strokeWidth="2"/></g>;
}
export default function BuildingArt({kind,paint='original',modules=[]}: {kind:BuildingKind;paint?:string;modules?:string[]}) {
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
    {modules.slice(0,2).map((m,i)=><g key={m} transform={m==='solar'?`translate(${i?8:0} -30) scale(.8)`:
      `translate(${i?28:-28} ${i?12:4}) scale(.85)`}><ModuleMark module={m}/></g>)}
  </g>;
}
