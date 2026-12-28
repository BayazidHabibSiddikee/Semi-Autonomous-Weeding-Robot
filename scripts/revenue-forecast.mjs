import { readFile } from 'node:fs/promises';
import { forecastRevenue } from './lib/revenue-forecast.mjs';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: npm run revenue:forecast -- --input scenario.json [--json]');
  process.exit(0);
}
try {
  const i = args.indexOf('--input');
  if (i < 0 || !args[i+1] || args[i+1].startsWith('--')) throw new Error('Provide --input scenario.json.');
  const result = forecastRevenue(JSON.parse(await readFile(args[i+1], 'utf8')));
  if (args.includes('--json')) console.log(JSON.stringify(result,null,2));
  else {
    const money = n => result.currency + ' ' + n.toFixed(2);
    console.log('Planning estimate · ' + result.days + ' days · ' + result.dailyActiveUsers + ' daily active users');
    for (const p of result.placements) console.log(p.name + ' · ' + Math.round(p.impressions) + ' impressions · ' +
      money(p.estimatedRevenue) + (p.completedRewards === null ? '' : ' · ' + Math.round(p.completedRewards) + ' completed rewards'));
    console.log('Estimated revenue ' + money(result.estimatedRevenue));
    console.log('Fixed costs ' + money(result.fixedCosts) + ' · variable costs ' + money(result.variableCosts));
    console.log('Estimated operating result ' + money(result.estimatedOperatingResult));
    console.log('Break-even daily active users ' + (result.breakEvenDau ?? 'unreachable with these assumptions'));
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
