import test from 'node:test';
import assert from 'node:assert/strict';
import {readAdProperties,checkAndroidAds} from './android-ad-config.mjs';

const sample={agriApplicationId:'com.game.farm',agriWebUrl:'https://farm.mytestdomain.org/',
  agriAdMobAppId:'ca-app-pub-1234567890123456~1234567890',agriRewardedUnitId:'ca-app-pub-1234567890123456/0123456789',
  agriUnderAge:'true',agriChildDirected:'false'};
const record='google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0';
test('accepts matching public Android settings and ignores unrelated properties',()=>{
  const data=readAdProperties('other=unused\nagriWebUrl=invalid\n'+Object.entries(sample).slice(2).map(([k,v])=>k+'='+v).join('\n'),
    {ORG_GRADLE_PROJECT_agriApplicationId:sample.agriApplicationId,ORG_GRADLE_PROJECT_agriWebUrl:sample.agriWebUrl});
  assert.deepEqual(data,sample);
  assert.deepEqual(checkAndroidAds(data,record),[]);
});
test('rejects placeholder, incomplete and conflicting settings',()=>{
  for(const invalid of [{agriWebUrl:'https://example.com/'},{agriWebUrl:'https://me:pw@farm.host/'},{agriWebUrl:'http://farm.host'},
    {agriApplicationId:'farm'},{agriAdMobAppId:'ca-app-pub-3940256099942544~3347511713'},
    {agriRewardedUnitId:'ca-app-pub-9999999999999999/0123456789'},{agriChildDirected:'true',agriUnderAge:'false'}]) {
    assert.ok(checkAndroidAds({...sample,...invalid},record).length>0);
  }
  assert.ok(checkAndroidAds(sample,'# '+record).length>0);
  assert.ok(checkAndroidAds(sample,record.replace('123456','654321')).length>0);
});
