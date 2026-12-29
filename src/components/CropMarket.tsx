import { useState } from 'react';
import { CROPS, cropPrice, farmExpenses, marketQuote, marketStock, delivery, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';

const btn='min-h-11 rounded-xl bg-[#e5e9d6] px-3 py-2 font-bold text-[#203829] disabled:opacity-40';
const colors=['#d94b31','#89ad43','#dfac39'];
export default function CropMarket({career,disabled,onSell}: {career:FarmCareer;disabled:boolean;onSell:(units:number[])=>boolean}) {
  const ft=useFarmText();
  const stock=marketStock(career), order=delivery(career), expenses=farmExpenses(career);
  const [units,setUnits]=useState(()=>[...stock]);
  const quote=marketQuote(career,units);
  function change(i:number,n:number) {setUnits(old=>old.map((v,k)=>k===i?v+n:v));}
  return <div className="grid gap-3">
    <p className="text-sm">{career.region} market · Day {career.day}. Prices shown are before building bonuses.</p>
    {CROPS.map((crop,i)=><div key={crop} className="rounded-xl bg-[#e0e8c8] p-3">
      <div className="flex items-center gap-2">
        <span className="h-8 w-8 rounded-full border-2 border-[#6d713e]" style={{backgroundColor:colors[i]}} aria-hidden="true"/>
        <div className="mr-auto"><strong className="block">{ft(crop)}</strong><span className="text-xs">{cropPrice(career,i).toFixed(2)} {ft('coins / crate')}</span></div>
        <button className={btn} aria-label={`Remove ${crop} from sale`} disabled={units[i]<=0} onClick={()=>change(i,-1)}>−</button>
        <span className="w-6 text-center font-bold">{units[i]}</span>
        <button className={btn} aria-label={`Add ${crop} to sale`} disabled={units[i]>=stock[i]} onClick={()=>change(i,1)}>+</button>
      </div>
      <p className="mt-1 text-xs">{stock[i]} {ft('available')} · {ft('Tomorrow')} {cropPrice(career,i,career.day+1).toFixed(2)} {ft('coins / crate')}</p>
      {stock[i]>5 && <input className="mt-2 w-full accent-[#527648]" type="range" min={0} max={stock[i]} value={Math.min(units[i],stock[i])}
        aria-label={`${crop} sale quantity`} onChange={e=>setUnits(old=>old.map((v,k)=>k===i?Number(e.target.value):v))}/>}
    </div>)}
    {order && <p className="text-sm">Crop order: {order.units} {CROPS[order.crop]} reserved until day {order.due}.</p>}
    <div className="rounded-xl bg-[#e0e8c8] p-3 text-sm">
      <p>{ft('Gross')} <strong>{quote?.gross??0}</strong> · {ft('Tax')} {expenses.tax}% <strong>−{quote?.tax??0}</strong></p>
      <p>{ft('Debt repayment')} <strong>−{quote?.repayment??0}</strong></p>
      <p className="mt-1 text-lg font-black">{ft(`Receive ${quote?.net??0} coins`)}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <button className={btn} disabled={!stock.some(Boolean)} onClick={()=>setUnits([...stock])}>{ft('Select all')}</button>
      <button className={btn} disabled={!units.some(Boolean)} onClick={()=>setUnits([0,0,0])}>{ft('Clear')}</button>
    </div>
    <button className={btn+' !bg-[#edc45e]'} disabled={disabled || !quote?.count} onClick={()=>{if(onSell(units))setUnits([0,0,0]);}}>
      {ft(`Sell selected · ${quote?.count??0} crates`)}</button>
  </div>;
}
