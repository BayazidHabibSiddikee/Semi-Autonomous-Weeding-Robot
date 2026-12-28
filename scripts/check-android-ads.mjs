import {existsSync,readFileSync} from 'node:fs';
import {readAdProperties,checkAndroidAds} from './lib/android-ad-config.mjs';

const args=process.argv.slice(2);
function getFile(flag,fallback) {
  const index=args.indexOf(flag);
  const file=index===-1 ? fallback : args[index+1];
  if (index!==-1 && (!file || !existsSync(file))) throw Error('Missing input file for '+flag);
  return existsSync(file) ? readFileSync(file,'utf8') : '';
}
const properties=readAdProperties(getFile('--properties','webview_android/gradle.properties'),process.env);
const errors=checkAndroidAds(properties,getFile('--app-ads','public/app-ads.txt'));
if (errors.length) {
  for (const issue of errors) console.error('- '+issue);
  process.exitCode=1;
} else console.log('Android ad configuration is consistent locally. Verify the live domain, approval and test-device behavior separately.');
