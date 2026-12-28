import { records, day, currency, micros } from './revenue-report.mjs';

const providers=new Set(['adsense','gam','admob']);
const kinds=new Set(['opening_balance','closing_balance','finalized_earnings','adjustment','payout_sent','payout_in_transit','bank_received']);
const signedAmount=value=>{
  const negative=value.startsWith('-');
  const amount=micros(negative ? value.slice(1) : value);
  return negative ? -amount : amount;
};
const money=value=>(value<0n ? '-' : '')+( (value<0n ? -value : value)/1000000n ).toString()
  +'.'+((value<0n ? -value : value)%1000000n).toString().padStart(6,'0');

export function readPayoutRows(text) {
  const seen=new Set();
  return records(text,['date','provider','account','currency','kind','reference','amount']).map(r=>{
    const date=day(r.date), code=currency(r.currency);
    if (!providers.has(r.provider) || !kinds.has(r.kind) ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(r.account) || !/^[a-zA-Z0-9_-]{1,80}$/.test(r.reference)) {
      throw new Error('Invalid provider, account alias, kind or reference.');
    }
    const key=JSON.stringify([r.provider,r.account,code,r.kind,r.reference]);
    if (seen.has(key)) throw new Error('Duplicate payout ledger entry: '+key);
    seen.add(key);
    const amount=['opening_balance','closing_balance','adjustment'].includes(r.kind) ? signedAmount(r.amount) : micros(r.amount);
    if (['payout_sent','payout_in_transit','bank_received'].includes(r.kind) && amount<=0n) throw new Error('Payout amounts must be positive.');
    return {date,provider:r.provider,account:r.account,currency:code,kind:r.kind,reference:r.reference,amount};
  });
}

export function reconcilePayouts(rows,costs=[]) {
  if (!rows.length) throw new Error('No payout ledger rows to reconcile.');
  const groups=new Map();
  for (const row of rows) {
    const key=JSON.stringify([row.provider,row.account,row.currency]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  const accounts=[];
  for (const entries of groups.values()) {
    const {provider,account,currency}=entries[0];
    const openings=entries.filter(r=>r.kind==='opening_balance');
    if (openings.length>1) throw new Error('Use one opening balance per account and currency.');
    const opening=openings[0];
    const closings=entries.filter(r=>r.kind==='closing_balance');
    if (closings.length>1) throw new Error('Use one closing balance per account and currency.');
    const reported=closings[0];
    if (reported && entries.some(r=>r.date>reported.date)) throw new Error('Closing balance must follow activity.');
    if (opening && entries.some(r=>r.kind!=='payout_in_transit' && r.date<opening.date)) throw new Error('Opening balance must precede activity.');
    if (entries.some(r=>r.kind==='payout_in_transit' && (!opening || r.date>opening.date))) {
      throw new Error('In-transit payouts require an opening balance and a prior sent date.');
    }
    const sum=kind=>entries.filter(r=>r.kind===kind).reduce((n,r)=>n+r.amount,0n);
    const earned=sum('finalized_earnings'), adjustments=sum('adjustment'), sent=sum('payout_sent'), received=sum('bank_received');
    const closing=opening ? opening.amount+earned+adjustments-sent : null;
    const balanceDifference=closing!==null && reported ? closing-reported.amount : null;
    const refs=new Map();
    for (const r of entries.filter(r=>['payout_sent','payout_in_transit','bank_received'].includes(r.kind))) {
      if (!refs.has(r.reference)) refs.set(r.reference,{});
      refs.get(r.reference)[r.kind]=r;
    }
    const payouts=[...refs].sort(([a],[b])=>a.localeCompare(b)).map(([reference,pair])=>{
      if (pair.payout_sent && pair.payout_in_transit) throw new Error('Duplicate sent and in-transit payout reference.');
      const s=pair.payout_sent ?? pair.payout_in_transit, b=pair.bank_received;
      const status=!s ? 'unmatched_receipt' : !b ? 'pending' : b.date<s.date ? 'date_mismatch' :
        s.amount===b.amount ? 'matched' : 'amount_mismatch';
      return {reference,status,carriedIn:Boolean(pair.payout_in_transit),sent:s ? money(s.amount) : null,received:b ? money(b.amount) : null,
        difference:s && b ? money(s.amount-b.amount) : null};
    });
    accounts.push({provider,account,currency,period:entries.filter(r=>r.kind!=='payout_in_transit').map(r=>r.date).sort().filter((_,i,a)=>i===0 || i===a.length-1),
      openingBalance:opening ? money(opening.amount) : null,finalizedEarnings:money(earned),adjustments:money(adjustments),
      payoutsSent:money(sent),bankReceived:money(received),closingProviderBalance:closing===null ? null : money(closing),
      reportedClosingBalance:reported ? money(reported.amount) : null,
      balanceDifference:balanceDifference===null ? null : money(balanceDifference),
      warnings:[...(!opening ? ['Opening balance missing. Provider balance is unavailable.'] : []),
        ...(closing!==null && closing<0n ? ['Closing provider balance is negative.'] : []),
        ...(balanceDifference!==null && balanceDifference!==0n ? ['Calculated and reported closing balances differ.'] : [])],payouts});
  }
  const codes=[...new Set([...rows.map(r=>r.currency),...costs.map(r=>r.currency)])].sort();
  const cash=codes.map(currency=>{
    const hasLedger=rows.some(r=>r.currency===currency);
    const received=rows.filter(r=>r.currency===currency && r.kind==='bank_received').reduce((n,r)=>n+r.amount,0n);
    const expenses=costs.filter(r=>r.currency===currency);
    const cost=expenses.reduce((n,r)=>n+r.amount,0n);
    return {currency,bankReceived:hasLedger ? money(received) : null,recordedCosts:expenses.length ? money(cost) : null,
      cashLessRecordedCosts:hasLedger && expenses.length ? money(received-cost) : null};
  });
  return {accounts:accounts.sort((a,b)=>JSON.stringify([a.provider,a.account,a.currency]).localeCompare(JSON.stringify([b.provider,b.account,b.currency]))),cash};
}
