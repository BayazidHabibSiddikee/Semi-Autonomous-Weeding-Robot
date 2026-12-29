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
    </> : kind==='silo' ? <>
      <path d="M-27 10 L-5 22 L29 4 L7 -7Z" fill="#827756"/>
      <path d="M-24 -26 V8 Q-6 22 13 8 V-26Z" fill="#aeb4a4" stroke="#65776b" strokeWidth="2"/>
      <path d="M-17 -23 V11 M-7 -20 V15 M5 -23 V11" stroke="#d5d5bc" strokeWidth="2"/>
      <path d="M-24 -13 Q-5 -3 13 -13 M-24 -1 Q-5 9 13 -1" fill="none" stroke="#748577" strokeWidth="2"/>
      <path d="M-26 -26 Q-7 -53 15 -26 Q-5 -12 -26 -26Z" fill={roof[paint]??roof.original} stroke="#594d37" strokeWidth="2"/>
      <path d="M-6 -41 v-5 h5 v5 M16 -16 v24 m5 -27 v24 m-5 -17 l5 -3 m-5 10 l5 -3 m-5 10 l5 -3" fill="none" stroke="#637367" strokeWidth="2"/>
    </> : <>
      <path d="M-26 -13 L0 0 V21 L-26 8Z" fill="#916744"/>
      <path d="M0 0 L28 -15 V6 L0 21Z" fill="#c69e66"/>
      <path d="M-30 -14 L-13 -33 L13 -45 L32 -16 L0 2Z" fill={roof[paint]??roof.original} stroke="#594533" strokeWidth="2"/>
      <path d="M-13 -33 L13 -45 M-13 -33 L0 2" stroke="#e4c48a" strokeWidth="2" opacity=".65"/>
      <path d="M-23 -21 L-8 -38 M-15 -16 L1 -41 M-7 -11 L9 -43 M1 -6 L17 -38 M9 -9 L23 -30 M18 -13 L28 -22"
        stroke="#402f26" strokeWidth="1.5" opacity=".28"/>
      <path d="M-24 -9 L-24 7 M-16 -5 V11 M-8 -1 V15" stroke="#694b33" strokeWidth="1.5" opacity=".65"/>
      {kind==='workshop' ? <g>
        <path d="M6 4 l15 -8 v13 l-15 8Z" fill="#485b57" stroke="#6b5439" strokeWidth="2"/>
        <path d="M-22 -5 l13 7 v9 l-13 -7Z" fill="#e6b866" stroke="#705439" strokeWidth="2"/>
        <path d="M16 -36 v-13 l7 -3 v13Z" fill="#746953"/><path d="M15 -49 l8 -4 3 2 -8 4Z" fill="#b2a584"/>
      </g> : <g>
        <path d="M5 4 l16 -9 v15 l-16 9Z" fill="#60422e" stroke="#6f4c30" strokeWidth="2"/>
        <path d="M7 6 l12 5 M19 -3 L7 16" stroke="#ad8152" strokeWidth="1.5"/>
        <path d="M-23 -4 l11 6 v7 l-11 -6Z" fill="#d9b777" stroke="#6e4e32" strokeWidth="1.5"/>
      </g>}
    </>}
    {modules.slice(0,2).map((m,i)=><g key={m} transform={m==='solar'?`translate(${i?8:0} -30) scale(.8)`:
      `translate(${i?28:-28} ${i?12:4}) scale(.85)`}><ModuleMark module={m}/></g>)}
  </g>;
}
