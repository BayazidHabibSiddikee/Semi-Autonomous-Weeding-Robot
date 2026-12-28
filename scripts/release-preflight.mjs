import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { checkRelease } from './lib/release-preflight.mjs';

const args = process.argv.slice(2);
const index = args.indexOf('--env-file');
const file = index >= 0 ? args[index + 1] : '.env.production';
if (!file || !existsSync(file)) {
  console.error('Release check requires an explicit environment file or .env.production.');
  process.exit(1);
}
const readEnv = path => existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
const env = index >= 0
  ? { ...readEnv(file), ...process.env }
  : { ...readEnv('.env'), ...readEnv('.env.local'), ...readEnv('.env.production'),
      ...readEnv('.env.production.local'), ...process.env };
const firebase = JSON.parse(readFileSync('firebase-applet-config.json','utf8'));
const functionsEnv = { ...readEnv('functions/.env'), ...readEnv(`functions/.env.${firebase.projectId}`) };
const deployment = JSON.parse(readFileSync('firebase.json','utf8'));
const adsText = existsSync('public/ads.txt') ? readFileSync('public/ads.txt','utf8') : '';
const errors = checkRelease({ env, firebase, deployment, functionsEnv, adsText });
if (errors.length) {
  console.error('Release configuration needs attention:');
  for (const error of errors) console.error('- '+error);
  process.exitCode = 1;
} else {
  console.log('Local release configuration checks passed. Verify live approvals, consent, rules and payouts in staging.');
}
