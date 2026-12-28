import test from 'node:test';
import assert from 'node:assert/strict';
import { readPayoutRows, reconcilePayouts } from './payout-reconciliation.mjs';
import { readCostRows } from './revenue-report.mjs';
const header='date,provider,account,currency,kind,reference,amount\n';
const row=(date,kind,ref,amount,code='USD',provider='adsense')=>[date,provider,'main',code,kind,ref,amount].join(',')+'\n';

test('reconciles finalized earnings, adjustments, sent payouts and bank cash separately',()=>{
  const rows=readPayoutRows(header+
    row('2026-11-01','opening_balance','opening','10')+
    row('2026-11-30','finalized_earnings','nov','100.123456')+
    row('2026-12-01','adjustment','invalid_traffic','-5.12')+
    row('2026-12-02','payout_sent','pay1','100')+
    row('2026-12-05','bank_received','pay1','99')+
    row('2026-12-06','payout_sent','pay2','2')+
    row('2026-12-06','bank_received','other','1'));
  const costs=readCostRows('date,category,currency,amount\n2026-12-05,hosting,USD,20\n2026-12-05,hosting,EUR,4\n');
  const {accounts,cash}=reconcilePayouts(rows,costs);
  assert.equal(accounts[0].closingProviderBalance,'3.003456');
  assert.equal(accounts[0].finalizedEarnings,'100.123456');
  assert.deepEqual(accounts[0].payouts.map(p=>p.status),['unmatched_receipt','amount_mismatch','pending']);
  assert.equal(accounts[0].payouts[1].difference,'1.000000');
  assert.equal(cash.find(c=>c.currency==='USD').cashLessRecordedCosts,'80.000000');
  assert.equal(cash.find(c=>c.currency==='EUR').bankReceived,null);
});

test('flags missing opening balances and keeps accounts and currencies separate',()=>{
  const rows=readPayoutRows(header+
    row('2026-12-01','payout_sent','a','5')+
    row('2026-12-02','bank_received','a','5')+
    row('2026-12-02','finalized_earnings','b','4','EUR','admob'));
  const {accounts}=reconcilePayouts(rows);
  assert.equal(accounts.length,2);
  const usd=accounts.find(a=>a.currency==='USD');
  assert.equal(usd.closingProviderBalance,null);
  assert.equal(usd.payouts[0].status,'matched');
  assert.equal(usd.warnings.length,1);
});

test('rejects duplicates, malformed amounts and misplaced openings',()=>{
  const entry=row('2026-12-01','finalized_earnings','earn','1');
  assert.throws(()=>readPayoutRows(header+entry+entry),/Duplicate/);
  assert.throws(()=>readPayoutRows(header+row('2026-12-01','payout_sent','p','0')),/positive/);
  assert.throws(()=>readPayoutRows(header+row('2026-12-01','finalized_earnings','e','-1')),/amount/);
  assert.throws(()=>readPayoutRows(header+row('2026-02-30','adjustment','a','-1')),/date/);
  assert.throws(()=>reconcilePayouts(readPayoutRows(header+entry+
    row('2026-12-02','opening_balance','o','0'))),/precede/);
  assert.throws(()=>reconcilePayouts(readPayoutRows(header+
    row('2026-12-01','opening_balance','o','0')+
    row('2026-12-01','opening_balance','o2','0'))),/one opening/);
});

test('matches prior-period payouts without subtracting them twice',()=>{
  const rows=readPayoutRows(header+
    row('2026-12-01','opening_balance','opening','20')+
    row('2026-11-28','payout_in_transit','previous','50')+
    row('2026-12-03','bank_received','previous','50'));
  const {accounts}=reconcilePayouts(rows);
  assert.equal(accounts[0].closingProviderBalance,'20.000000');
  assert.equal(accounts[0].payoutsSent,'0.000000');
  assert.equal(accounts[0].payouts[0].status,'matched');
  assert.equal(accounts[0].payouts[0].carriedIn,true);
  assert.throws(()=>reconcilePayouts(readPayoutRows(header+
    row('2026-11-28','payout_in_transit','previous','50'))),/opening balance/);
});

test('compares the calculated balance against the provider statement',()=>{
  const rows=readPayoutRows(header+
    row('2026-12-01','opening_balance','open','10')+
    row('2026-12-15','finalized_earnings','dec','20')+
    row('2026-12-31','closing_balance','close','29.5'));
  const account=reconcilePayouts(rows).accounts[0];
  expectBalance(account);
  function expectBalance(a) {
    assert.equal(a.closingProviderBalance,'30.000000');
    assert.equal(a.reportedClosingBalance,'29.500000');
    assert.equal(a.balanceDifference,'0.500000');
    assert.match(a.warnings[0],/differ/);
  }
  assert.throws(()=>reconcilePayouts(readPayoutRows(header+
    row('2026-12-01','closing_balance','close','0')+
    row('2026-12-02','finalized_earnings','dec','1'))),/follow activity/);
});
