import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const required = ['index.html', 'privacy.html', 'robots.txt', 'sw.js', 'manifest.webmanifest', 'ads.txt',
  'app-ads.txt', 'mechacore-v3.wasm'];
const errors = required.filter(name => !existsSync(resolve(root, name)))
  .map(name => `Missing ${name}`);
if (existsSync(resolve(root, 'index.html'))) {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  if (!/<script[^>]+src="\/assets\/[^"]+\.js"/.test(html)) errors.push('Missing production JavaScript entry');
  if (!/<h1>AgriFarma<\/h1>/.test(html)) errors.push('Missing public game heading');
  const publisher = html.match(/name="google-adsense-account"\s+content="ca-(pub-\d{16})"/)?.[1];
  if (!publisher) errors.push('Missing AdSense publisher metadata');
  for (const name of ['ads.txt', 'app-ads.txt']) {
    if (publisher && existsSync(resolve(root, name)) &&
        !readFileSync(resolve(root, name), 'utf8').includes(`google.com, ${publisher}, DIRECT,`)) {
      errors.push(`${name} does not match the website publisher metadata`);
    }
  }
}
for (const name of ['ads.txt', 'app-ads.txt']) {
  if (!existsSync(resolve(root, name))) continue;
  const text = readFileSync(resolve(root, name), 'utf8');
  if (!/^google\.com,\s*pub-\d{16},\s*DIRECT,\s*f08c47fec0942fa0\s*$/m.test(text)) {
    errors.push(`Invalid Google publisher record in ${name}`);
  }
}
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else console.log('Hosting artifact contains the required production files.');
