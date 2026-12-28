import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastRevenue } from './revenue-forecast.mjs';

const scenario = () => ({
  currency:'USD', days:30, dailyActiveUsers:1000, fixedMonthlyCosts:30, costPer1000ActiveUserDays:0.1,
  placements:[{name:'Hint',type:'rewarded',opportunitiesPerUserDay:1,requestRate:0.5,
    fillRate:0.8,impressionRate:0.5,netEcpm:2,completionRate:0.75}],
});
test('forecast separates impressions, completed rewards and operating costs', () => {
  const r = forecastRevenue(scenario());
  assert.equal(r.placements[0].requests,15000);
  assert.equal(r.placements[0].impressions,6000);
  assert.ok(Math.abs(r.placements[0].completedRewards - 4500) < 1e-9);
  assert.ok(Math.abs(r.estimatedRevenue - 12) < 1e-9);
  assert.ok(Math.abs(r.variableCosts - 3) < 1e-9);
  assert.ok(Math.abs(r.estimatedOperatingResult + 21) < 1e-9);
  assert.equal(r.breakEvenDau,3334);
});
test('zero or negative contribution cannot cover positive fixed costs', () => {
  const s = scenario(); s.placements[0].netEcpm = 0;
  assert.equal(forecastRevenue(s).breakEvenDau,null);
  s.fixedMonthlyCosts = 0;
  assert.equal(forecastRevenue(s).breakEvenDau,0);
});
test('validates assumptions and keeps display rewards absent', () => {
  const s = scenario(); s.placements[0].type = 'display';
  assert.equal(forecastRevenue(s).placements[0].completedRewards,null);
  for (const change of [
    v => { v.days = 0; }, v => { v.currency = 'usd'; }, v => { v.dailyActiveUsers = -1; },
    v => { v.placements[0].fillRate = 1.1; }, v => { v.placements[0].netEcpm = NaN; },
    v => { v.placements.push(v.placements[0]); }, v => { v.placements[0].completionRate = -1; },
  ]) {
    const invalid = scenario(); change(invalid); assert.throws(() => forecastRevenue(invalid));
  }
});
