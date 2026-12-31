import { level, plotExpansionQuote, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';

/** The totals use the same regional upkeep calculation as advancing a day. */
export default function PlotExpansionPreview({career,index}:{career:FarmCareer;index:number}) {
  const ft=useFarmText(), quote=plotExpansionQuote(career,index);
  if(!quote) return null;
  const blocker=level(career)<quote.requiredLevel?`${ft('Reach farm level')} ${quote.requiredLevel}`:
    career.sales===0?ft('Sell crops first'):career.coins<quote.cost?
      `${quote.cost-career.coins} ${ft('more coins needed')}`:null;
  return <div className="grid gap-1 rounded-lg bg-[#e0e8c8] p-2 text-sm text-[#203829]" aria-label={ft('Expansion forecast')}>
    <p className="font-bold">{ft('Unlock plot')} {index+1} · {quote.cost} {ft('coins')}</p>
    {blocker && <p role="status" className="text-xs font-bold text-[#66552e]">{blocker}</p>}
    <p className="font-bold">+{quote.area} ha · {ft('Total area')} {quote.totalArea} ha</p>
    <div className="grid grid-cols-2 gap-2">
      <div><span className="block text-xs text-[#536444]">{ft('Daily upkeep')}</span>
        <strong>{quote.daily} {ft('coins')}</strong> <span className="text-xs">(+{quote.dailyIncrease})</span></div>
      <div><span className="block text-xs text-[#536444]">{ft('Monthly extra')}</span>
        <strong>{quote.monthly} {ft('coins')}</strong> <span className="text-xs">(+{quote.monthlyIncrease})</span></div>
    </div>
    <p className="text-xs text-[#536444]">{ft(career.region)} · {quote.tax}% {ft('sales tax')}</p>
  </div>;
}
