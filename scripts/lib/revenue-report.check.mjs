import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, readAdRows, readCostRows, revenueReport } from './revenue-report.mjs';

const header = 'date,provider,placement,currency,requests,matchedRequests,impressions,clicks,estimatedEarnings\n';
test('CSV handles quoted content and rejects invalid quotes', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"hello, world","a""b\nc"\r\n'), [['a','b'],['hello, world','a"b\nc']]);
  assert.throws(() => parseCsv('a,"broken'), /Unclosed/);
});
test('reports exact earnings, cost and fill without mixing currencies', () => {
  const ads = readAdRows(header + '2026-12-01,adsense,learn,USD,100,80,75,2,0.120001\n'
    + '2026-12-01,admob,hint,USD,50,40,40,1,0.300009\n'
    + '2026-12-01,gam,hint,EUR,,,10,0,0.01\n');
  const costs = readCostRows('date,category,currency,amount\n2026-12-01,hosting,USD,0.5\n');
  const [eur,usd] = revenueReport(ads,costs);
  assert.equal(eur.total.estimatedEarnings,'0.010000');
  assert.equal(eur.total.fillRate,null);
  assert.equal(eur.recordedCosts,null);
  assert.equal(usd.total.estimatedEarnings,'0.420010');
  assert.equal(usd.total.fillRate,'80.00%');
  assert.equal(usd.estimatedEarningsLessRecordedCosts,'-0.079990');
});
test('rejects duplicate, invalid date, inconsistent counts and unsupported amounts', () => {
  const row = '2026-12-01,adsense,learn,USD,10,8,8,1,0.2\n';
  assert.throws(() => readAdRows(header + row + row), /Duplicate/);
  assert.throws(() => readAdRows(header + row.replace('12-01','02-30')), /date/);
  assert.throws(() => readAdRows(header + row.replace(',10,8,',',10,11,')), /Matched/);
  assert.throws(() => readAdRows(header + row.replace('0.2','-1')), /amount/);
});
