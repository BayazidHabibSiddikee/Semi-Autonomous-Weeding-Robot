import { blendBatchSettlement, blendRequestSale, matchesBlendRequest, type FarmAction, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import BlendPreview from './BlendPreview';
import { useDeadlineClock } from '../game/useDeadlineClock';

/** Production orders keep their quoted value until collected. */
export default function ProductionOrders({career,disabled,onAction}:{
  career:FarmCareer;disabled:boolean;onAction:(action:FarmAction)=>boolean;
}) {
  const ft=useFarmText(), jobs=career.blend_jobs??[];
  const now=useDeadlineClock(jobs.length ? Math.max(...jobs.map(job=>job.ready_at*1000)) : undefined);
  if(!jobs.length) return null;
  return <section className="grid gap-2" aria-label={ft('Production orders')}>
    <h3 className="text-lg font-black">{ft('Production orders')}</h3>
    {jobs.map((job,index)=>{
      const seconds=Math.max(0,Math.ceil((job.ready_at*1000-now)/1000));
      const buyer=matchesBlendRequest(career,job.lot);
      const buyerFits=(career.blend_lots?.length??0)+job.count-1<=12;
      const payout=blendBatchSettlement(career,job.lot.gross,job.count).net;
      return <article key={`${job.ready_at}-${index}`} className="grid gap-2 rounded-xl bg-[#e0e8c8] p-3">
        <div className="flex items-center gap-3">
          <BlendPreview mix={job.lot.mix} pack={job.lot.pack} label={job.lot.label} name={job.lot.name} className="h-14 w-14 shrink-0"/>
          <div><strong className="block">{job.lot.name} · {job.count}</strong>
            <span className="text-sm" role="status">{seconds?`${ft('Finishes in')} ${seconds}s`:ft('Ready to collect')}</span></div>
        </div>
        {!seconds && <div className="flex flex-wrap gap-2">
          {buyer && <button className="min-h-11 rounded-xl bg-[#edc45e] px-3 font-bold disabled:opacity-40" disabled={disabled || !buyerFits}
            onClick={()=>onAction({type:'blendCollect',index,toBuyer:true})}>
            {ft('Deliver 1 to buyer')} · +{blendRequestSale(career,job.lot).net} {ft('coins')}
          </button>}
          {buyer && job.count>1 && <p className="text-xs">{ft('Remaining batches go to storage.')}</p>}
          <button className={'min-h-11 rounded-xl px-3 font-bold '+(buyer?'bg-[#f5f0dc]':'bg-[#edc45e]')} disabled={disabled}
            onClick={()=>onAction({type:'blendCollect',index,sellNow:true})}>{ft('Collect and sell')} · +{payout} {ft('coins')}</button>
          {!buyer && <button className="min-h-11 rounded-xl bg-[#f5f0dc] px-3 font-bold" disabled={disabled || (career.blend_lots?.length??0)+job.count>12}
            onClick={()=>onAction({type:'blendCollect',index})}>{ft('Collect to storage')}</button>}
        </div>}
      </article>;
    })}
  </section>;
}
