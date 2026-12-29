import { CROPS, delivery, deliveryOffer, deliveryReady, farmExpenses, level, seedQuote, type FarmAction, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';

export default function CropOrders({career,disabled,onAction}: {
  career:FarmCareer;disabled:boolean;onAction:(action:FarmAction)=>boolean;
}) {
  const ft=useFarmText(), order=delivery(career);
  const available=level(career)>=2 && career.day>=Number(career.delivery_next_day??1);
  if(level(career)<2) return null;
  const held=order?Math.min(order.units,career.crop_stock[String(order.crop)]??0):0;
  const tax=farmExpenses(career).tax;
  const payout=(gross:number)=>{
    const after=gross-Math.ceil(gross*tax/100);
    return after-Math.min(career.debt,Math.floor(after/2));
  };
  return <details className="rounded-xl bg-[#e0e8c8] p-3" open={!!order || undefined}>
    <summary className="cursor-pointer font-black">{ft('Crop orders')}{order?' · 1':''}</summary>
    <div className="mt-3 grid gap-2">
      {order ? <>
        <strong>{ft(CROPS[order.crop])} · {held}/{order.units} {ft('crates')}</strong>
        <p className="text-sm">{ft('Due day')} {order.due} · {ft('After tax and debt')} {payout(order.gross)} {ft('coins')}</p>
        <div className="h-2 overflow-hidden rounded-full bg-[#b7c99a]"><div className="h-full bg-[#527648]" style={{width:`${held/order.units*100}%`}}/></div>
        <button className={btn+' !bg-[#edc45e]'} disabled={disabled || !deliveryReady(career)}
          onClick={()=>onAction({type:'deliver'})}>{ft('Deliver order')}</button>
        <button className={btn} disabled={disabled} onClick={()=>onAction({type:'cancel'})}>{ft('Cancel order')}</button>
      </> : !available ? <p className="text-sm">{ft('New offers on day')} {Number(career.delivery_next_day??career.day+1)}</p> :
        CROPS.map((crop,i)=>{
          if((seedQuote(career,0,i)?.level??Infinity)>level(career)) return null;
          const offer=deliveryOffer(career,i);
          return <button key={crop} className={btn+' text-left'} disabled={disabled}
            onClick={()=>onAction({type:'offer',crop:i})}>
            {ft(crop)} · {offer.units} {ft('crates')} → {payout(offer.gross)} {ft('coins')}
            <span className="block text-xs font-normal">{ft('Accept order')} · {ft('Due day')} {offer.due}</span>
          </button>;
        })}
    </div>
  </details>;
}
