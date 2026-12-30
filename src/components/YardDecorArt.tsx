import type { DecorKind } from '../game/farmYard';

/** Small vector objects shared by the yard and its placement preview. */
export default function YardDecorArt({kind,rotation=0}:{kind:DecorKind;rotation?:number}) {
  return <g transform={`scale(${rotation%2?-1:1} 1)`} stroke="#574f36" strokeWidth="1.2" strokeLinejoin="round">
    <ellipse cy="3" rx={kind==='fence'?12:9} ry="3.5" fill="#384b30" opacity=".25" stroke="none"/>
    {kind==='planter'?<>
      <path d="M-10 -2 0 -7 10 -3 0 3Z" fill="#bd8052"/>
      <path d="M-10 -2 0 3 10 -3 9 2 0 7 -9 2Z" fill="#995d3f"/>
      {[-6,0,6].map((x,i)=><g key={x} transform={`translate(${x} ${i===1?-5:-3})`}>
        <path d="M0 1Q-7 -3 -3 -6Q0 -5 0 1Q2 -7 5 -5Q6 -2 0 1" fill="#618c43"/>
        <circle cy="-5" r="2.5" fill={i===1?'#edb74c':'#d76869'}/>
      </g>)}
    </>:kind==='lamp'?<>
      <path d="M-5 2 0 5 5 2 0 0Z" fill="#526565"/>
      <path d="M-1 2 V-18 H2 V2Z" fill="#465a59"/>
      <path d="M-5 -21 0 -24 6 -21 1 -18Z" fill="#687d76"/>
      <path d="M-5 -21 V-16 L1 -13 6 -17 V-21 L1 -18Z" fill="#efd17b"/>
    </>:<>
      <path d="M-11 -8 8 -17 11 -15 -8 -5Z" fill="#bf965d"/>
      <path d="M-11 -3 8 -12 11 -10 -8 0Z" fill="#ab7c45"/>
      {[-9,9].map((x,i)=><path key={x} d={`M${x-2} ${i?-7:1}v-14l3 -2 3 2v13l-3 2Z`} fill="#a77b45"/>)}
    </>}
  </g>;
}
