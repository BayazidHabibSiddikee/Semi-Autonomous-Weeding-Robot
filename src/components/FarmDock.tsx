import { useFarmText } from '../i18n/farmText';

type Destination='farm'|'build'|'market'|'studio';
const items:{id:Destination;label:string}[]=[
  {id:'farm',label:'Farm'},{id:'build',label:'Build'},{id:'market',label:'Market'},{id:'studio',label:'Studio'}
];
function Icon({id}:{id:Destination}) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {id==='farm' ? <><path d="M12 21V10 M12 15C5 15 3 11 3 6c6 0 9 3 9 9Z M12 11c0-5 3-8 9-9 0 6-3 9-9 9Z"/></> :
     id==='build' ? <><path d="M3 10 12 3l9 7 M5 9v11h14V9 M9 20v-7h6v7"/></> :
     id==='market' ? <><path d="M3 8h18l-2 12H5L3 8Z M3 8l4-5h10l4 5 M8 12h8 M9 16h6"/></> :
     <><path d="M4 19l4-1 12-12-3-3L5 15l-1 4Z M14 6l4 4 M4 19l4-1"/><path d="M5 4l5 5 M4 3l2 1-2 2-1-2 M15 16l5 5 M17 14l5 5"/></>}
  </svg>;
}
export default function FarmDock({onSelect,crates,products=0,level=1}:{onSelect:(id:Destination)=>void;crates:number;products?:number;level?:number}) {
  const ft=useFarmText();
  const destinations=items.filter(item=>level>=2 || item.id==='farm' || item.id==='market');
  return <nav aria-label="Farm actions" className={'sticky bottom-0 z-10 mt-auto grid gap-1 rounded-2xl border border-[#78945f] bg-[#243c30] p-1 text-[#fff1c6] shadow-lg '+(level>=2?'grid-cols-4':'grid-cols-2')}
    style={{paddingBottom:'max(4px, env(safe-area-inset-bottom))'}}>
    {destinations.map(item=><button key={item.id} type="button" onClick={()=>onSelect(item.id)}
      aria-current={item.id==='farm'?'page':undefined}
      className={'relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-bold focus-visible:outline-2 focus-visible:outline-[#edc45e] '+
        (item.id==='farm'?'bg-[#496346]':'hover:bg-[#385341]')}>
      {item.id==='market' && crates+products>0 && <span className="absolute right-1 top-0 rounded-full bg-[#edc45e] px-1 text-[10px] text-[#203829]" aria-label={`${crates} crates, ${products} product batches`}>{crates+products}</span>}
      <Icon id={item.id}/>{ft(item.label)}
    </button>)}
  </nav>;
}
