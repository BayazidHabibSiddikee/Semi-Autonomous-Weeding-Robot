import {useState} from 'react';
import {TOOL_HANDLES, TOOL_HEADS, toolQuote, type FarmAction, type FarmCareer, type ToolDesign} from '../game/sharedFarm';
import {useDeadlineClock} from '../game/useDeadlineClock';
import {useFarmText} from '../i18n/farmText';

const button='min-h-11 rounded-xl px-3 py-2 font-bold bg-[#fff8e2] aria-pressed:bg-[#243c30] aria-pressed:text-white disabled:opacity-50';

export default function ToolBench({career,disabled,onAction,market=false}:{
  career:FarmCareer;disabled:boolean;onAction:(a:FarmAction)=>boolean;market?:boolean;
}) {
  const ft=useFarmText();
  const order=career.tool_order;
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState<ToolDesign>(career.tool_design??{name:'Meadow Rake',head:'Rake',handle:'Bamboo'});
  const design=order?.design??draft;
  const now=useDeadlineClock(order?.readyAt);
  const left=order?Math.max(0,Math.ceil((order.readyAt-now)/1000)):0;
  const q=toolQuote(career,design,order?.day);
  if(market && !order) return null;
  return <section className="grid gap-2 rounded-2xl border-2 border-[#a9bd83] bg-[#e0e8c8] p-3 text-[#203829]">
    <div className="flex items-center gap-3">
      <svg aria-hidden="true" viewBox="0 0 80 80" className="h-16 w-16 shrink-0">
        <circle cx="40" cy="40" r="39" fill="#c2d6a3"/>
        <g transform="rotate(35 40 40)" strokeLinecap="round">
          <path d="M40 11V56" stroke={design.handle==='Ash'?'#824422':'#c98e35'} strokeWidth="7"/>
          <path d="M39 14V48" stroke="#ffe7a5" strokeWidth="2"/>
          <path d={design.head==='Spade'?'M29 51H51V62L40 72 29 62Z':design.head==='Fork'?'M29 70V53H51V70M40 53V70':'M20 54H60M20 54V63M30 54V63M40 54V63M50 54V63M60 54V63'} stroke="#304846" strokeWidth="4" fill="#819898"/>
        </g>
      </svg>
      <div className="min-w-0 flex-1">
        {order?<strong className="break-words">{design.name} · {ft(design.head)}</strong>:
          <button className="min-h-11 w-full text-left text-lg font-black" aria-expanded={open} onClick={()=>setOpen(!open)}>{ft('Design a tool')} {open?'−':'+'}</button>}
        <p className="text-sm">{order?ft(design.handle):ft('In demand')+' · '+ft(q.wanted)+' +6'}</p>
      </div>
    </div>
    {order ? left ? <div role="status">{ft('Finishes in')} {left}s
      <progress className="block w-full accent-green-800" value={Math.max(0,q.seconds-left)} max={q.seconds}/></div> :
      <button className={button+' !bg-[#edc45e]'} disabled={disabled} onClick={()=>onAction({type:'sellTool'})}>{ft('Sell tool')} · +{q.net} {ft('coins')}</button>
    : open && <>
      <label className="grid gap-1 font-bold">{ft('Tool name')}
        <input className={button+' w-full min-w-0'} maxLength={24} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
      </label>
      <div className="grid grid-cols-3 gap-1">{TOOL_HEADS.map(head=>
        <button key={head} className={button} aria-pressed={head===draft.head} onClick={()=>setDraft({...draft,head,
          name:draft.name==='Meadow '+draft.head?'Meadow '+head:draft.name})}>{ft(head)}</button>)}</div>
      <div className="grid grid-cols-2 gap-1">{TOOL_HANDLES.map(handle=>
        <button key={handle} className={button} aria-pressed={handle===draft.handle} onClick={()=>setDraft({...draft,handle})}>{ft(handle)}</button>)}</div>
      <button className={button+' !bg-[#edc45e]'} disabled={disabled||!draft.name.trim()||career.coins<q.cost}
        onClick={()=>onAction({type:'makeTool',design:draft})}>{ft('Make tool')} · {q.cost} {ft('coins')} · {q.seconds}s</button>
      {career.coins<q.cost && <p>{ft('Need more coins')} · {q.cost-career.coins}</p>}
    </>}
    {(open||order) && <p className="text-sm">{ft('Estimated payout')} {q.net} · {ft('Tax')} {q.tax} · {ft('Debt payment')} {q.repayment}</p>}
  </section>;
}
