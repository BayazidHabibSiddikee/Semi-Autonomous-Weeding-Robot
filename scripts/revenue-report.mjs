import { readFile } from 'node:fs/promises';
import { readAdRows, readCostRows, revenueReport } from './lib/revenue-report.mjs';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: npm run revenue:report -- --input ads.csv [--costs costs.csv] [--json]');
  process.exit(0);
}
function option(name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (!args[i+1] || args[i+1].startsWith('--')) throw new Error('Missing value for ' + name);
  return args[i+1];
}
try {
  const input = option('--input'), costs = option('--costs');
  if (!input) throw new Error('Provide --input ads.csv. See docs/REVENUE_OPERATIONS.md.');
  const report = revenueReport(readAdRows(await readFile(input, 'utf8')), costs ? readCostRows(await readFile(costs, 'utf8')) : []);
  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else for (const r of report) {
    console.log('\n' + r.currency + ' · ' + r.period.join(' to '));
    for (const p of r.providers) console.log(p.provider + ' · estimated earnings ' + p.estimatedEarnings
      + ' · impressions ' + p.impressions + ' · eCPM ' + (p.estimatedEcpm ?? 'n/a') + ' · fill ' + (p.fillRate ?? 'n/a'));
    console.log('Total estimated earnings ' + (r.total?.estimatedEarnings ?? 'n/a'));
    console.log('Recorded costs ' + (r.recordedCosts ?? 'n/a'));
    console.log('Estimated earnings less recorded costs ' + (r.estimatedEarningsLessRecordedCosts ?? 'n/a'));
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
