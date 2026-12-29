import { useId } from 'react';
import type { BlendPack } from '../game/sharedFarm';
import { BLEND_LABELS, cleanBlendLabel, type BlendLabel } from '../game/blendLabels';

const colors=['#cc4931','#779c3c','#dbab3b'];
function labelLines(name:string,width:number):[string,string] {
  const chars=Array.from(name.trim().replace(/\s+/g,' '));
  if(chars.length<=width) return [chars.join(''),''];
  const space=chars.slice(0,width+1).lastIndexOf(' '), split=space>0?space:width;
  const rest=chars.slice(split+(space>0?1:0));
  return [chars.slice(0,split).join(''),rest.length>width?rest.slice(0,width-1).join('')+'…':rest.join('')];
}

/** A small vector preview of the contents of a finished batch. */
export default function BlendPreview({mix,pack='standard',label='forest',name='',className='h-20 w-20'}:{mix:number[];pack?:BlendPack;label?:BlendLabel;name?:string;className?:string}) {
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const labelColor=BLEND_LABELS[cleanBlendLabel(label)].color;
  const lineWidth=pack==='branded'?9:6;
  const lines=labelLines(name,lineWidth);
  const total=mix.reduce((sum,n)=>sum+Math.max(0,n),0);
  let bottom=78;
  const layers=mix.map((n,i)=>{
    if(!total || n<=0) return null;
    const height=46*n/total;
    bottom-=height;
    return <rect key={i} x="18" y={bottom} width="44" height={height+1} fill={colors[i]??'#ad8650'}/>;
  });
  return <svg viewBox="0 0 80 88" className={className} role="img" aria-label={`${name?name+' · ':''}${pack==='branded'?'Branded':'Standard'} ${total?'product jar':'empty jar'} preview`}>
    <defs><clipPath id={id}><path d="M24 23 H56 L56 29 Q63 34 63 42 V71 Q63 80 54 81 H26 Q17 80 17 71 V42 Q17 34 24 29Z"/></clipPath></defs>
    <ellipse cx="41" cy="83" rx="26" ry="4" fill="#536c43" opacity=".2"/>
    <g clipPath={`url(#${id})`}>
      <rect x="17" y="23" width="46" height="59" fill="#cbdcd1"/>
      {layers}
      <path d="M22 36 Q19 42 20 66" stroke="white" strokeWidth="3" opacity=".46" fill="none" strokeLinecap="round"/>
      <path d="M58 34 Q63 48 58 76" stroke="#435a42" strokeWidth="3" opacity=".2" fill="none"/>
    </g>
    <path d="M24 23 H56 L56 29 Q63 34 63 42 V71 Q63 80 54 81 H26 Q17 80 17 71 V42 Q17 34 24 29Z" fill="none" stroke="#526952" strokeWidth="2"/>
    <rect x="21" y="14" width="38" height="12" rx="3" fill={pack==='branded'?labelColor:'#a88a55'} stroke="#675638" strokeWidth="2"/>
    <path d="M25 17 H55 M28 20 v3 M34 20 v3 M40 20 v3 M46 20 v3 M52 20 v3" stroke="#e1c68a" strokeWidth="1.5" strokeLinecap="round"/>
    <rect x={pack==='branded'?20:27} y="47" width={pack==='branded'?40:26} height="17" rx="3" fill={pack==='branded'?labelColor:'#f4e6b8'} stroke="#887544"/>
    {lines[0] ? <g fill={pack==='branded'?'#fff1c6':'#534527'} fontWeight="bold" fontSize={pack==='branded'?6:5} textAnchor="middle" aria-hidden="true">
      <text x="40" y={lines[1]?54:58} textLength={lines[0].length>=lineWidth? (pack==='branded'?34:22):undefined} lengthAdjust="spacingAndGlyphs">{lines[0]}</text>
      {lines[1] && <text x="40" y="60" textLength={lines[1].length>=lineWidth?(pack==='branded'?34:22):undefined} lengthAdjust="spacingAndGlyphs">{lines[1]}</text>}
    </g> : pack==='branded'?<path d="M35 57 Q35 50 45 50 Q45 57 38 59 M35 60 l6 -7" fill="none" stroke="#f4e6b8" strokeWidth="1.7" strokeLinecap="round"/>:
      <path d="M34 56 H46 M37 59 H43" stroke="#816741" strokeWidth="1.5" strokeLinecap="round"/>}
  </svg>;
}
