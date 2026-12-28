import { readFile } from 'node:fs/promises';
import { readCostRows } from './lib/revenue-report.mjs';
import { readPayoutRows, reconcilePayouts } from './lib/payout-reconciliation.mjs';
const args=process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: npm run revenue:reconcile -- --input payouts.csv [--costs costs.csv] [--json]');
  process.exit(0);
}
function option(name) {
  const i=args.indexOf(name);
  if (i<0) return undefined;
  if (!args[i+1] || args[i+1].startsWith('--')) throw new Error('Missing value for '+name);
  return args[i+1];
}
try {
  const input=option('--input'), costs=option('--costs');
  if (!input) throw new Error('Provide --input payouts.csv.');
  const report=reconcilePayouts(readPayoutRows(await readFile(input,'utf8')),
    costs ? readCostRows(await readFile(costs,'utf8')) : []);
  if (args.includes('--json')) console.log(JSON.stringify(report,null,2));
  else {
    for (const a of report.accounts) {
      console.log('\n'+a.provider+' / '+a.account+' / '+a.currency+' · '+a.period.join(' to '));
      console.log('Finalized '+a.finalizedEarnings+' · adjustments '+a.adjustments+' · provider balance '+(a.closingProviderBalance ?? 'unknown'));
      console.log('Reported closing '+(a.reportedClosingBalance ?? 'unknown')+' · difference '+(a.balanceDifference ?? 'unknown'));
      console.log('Sent '+a.payoutsSent+' · bank received '+a.bankReceived);
      for (const warning of a.warnings) console.log('Warning: '+warning);
      for (const p of a.payouts) console.log(p.reference+' · '+p.status+' · sent '+(p.sent ?? 'unknown')+' · received '+(p.received ?? 'unknown'));
    }
    for (const c of report.cash) console.log('\n'+c.currency+' · bank cash '+(c.bankReceived ?? 'unknown')+' · recorded costs '+(c.recordedCosts ?? 'unknown')+
      ' · cash less recorded costs '+(c.cashLessRecordedCosts ?? 'unknown'));
  }
} catch (error) { console.error(error.message); process.exitCode=1; }
