import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRelease } from './release-preflight.mjs';

const valid = () => ({
  env:{ AGRIFARMA_RELEASE_PROJECT_ID:'demo-project', VITE_SERVER_ECONOMY_ENABLED:'true',
    VITE_FIREBASE_APPCHECK_SITE_KEY:'abcdefghijklmnopqrstuvwxyz',
    VITE_PRIVACY_CMP:'google', VITE_GOOGLE_CMP_TAG_ENABLED:'true', VITE_PRIVACY_CONTACT_EMAIL:'privacy@example.org',
    VITE_ADSENSE_CLIENT:'ca-pub-1234567890123456', VITE_ADSENSE_LEARNING_SLOT:'1234567890',
    VITE_REWARDED_AD_PROVIDER:'gam', VITE_GAM_REWARDED_AD_UNIT_PATH:'/12345/reward' },
  firebase:{projectId:'demo-project',firestoreDatabaseId:'career'},
  deployment:{firestore:[{database:'career',rules:'firestore.rules'}]},
  functionsEnv:{FIRESTORE_DATABASE_ID:'career'}, adsText:'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0'
});
test('accepts matching configuration without claiming external approval', () => assert.deepEqual(checkRelease(valid()), []));
test('rejects mismatched database, missing consent and unauthorized ads', () => {
  const v=valid(); v.deployment.firestore[0].database='(default)'; v.env.VITE_PRIVACY_CMP=''; v.adsText='';
  const errors=checkRelease(v);
  assert.ok(errors.some(e=>e.includes('firebase.json')));
  assert.ok(errors.some(e=>e.includes('consent provider')));
  assert.ok(errors.some(e=>e.includes('ads.txt')));
});
test('checks H5 publisher consistency and prevents test mode', () => {
  const v=valid(); Object.assign(v.env,{VITE_REWARDED_AD_PROVIDER:'h5-games',VITE_H5_GAMES_AD_CLIENT:'ca-pub-9999999999999999',VITE_H5_GAMES_TEST_MODE:'true'});
  const errors=checkRelease(v);
  assert.ok(errors.some(e=>e.includes('must match')));
  assert.ok(errors.some(e=>e.includes('test mode')));
});
test('requires an explicitly enabled Google messaging bootstrap', () => {
  const v=valid(); v.env.VITE_GOOGLE_CMP_TAG_ENABLED='false';
  assert.ok(checkRelease(v).some(e=>e.includes('Google messaging tag')));
});

test('requires the server flag when optional product metrics are enabled', () => {
  const v=valid(); v.env.VITE_PRODUCT_METRICS_ENABLED='true';
  assert.ok(checkRelease(v).some(e=>e.includes('product metrics')));
  v.functionsEnv.AGRIFARMA_PRODUCT_METRICS_ENABLED='true';
  assert.deepEqual(checkRelease(v),[]);
});

test('rewarded hints work without a display placement and reject malformed slots',()=>{
  const v=valid();
  v.env.VITE_ADSENSE_LEARNING_SLOT='';
  v.env.VITE_REWARDED_AD_PROVIDER='h5-games';
  v.env.VITE_H5_GAMES_AD_CLIENT=v.env.VITE_ADSENSE_CLIENT;
  assert.deepEqual(checkRelease(v),[]);
  v.env.VITE_ADSENSE_LEARNING_SLOT='example-slot';
  assert.ok(checkRelease(v).some(e=>e.includes('display ad slot')));
});
