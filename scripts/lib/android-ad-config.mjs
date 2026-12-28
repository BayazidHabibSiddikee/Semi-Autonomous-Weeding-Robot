// Read the public values used by the Android web host. Never log property values.
export const androidFields = ['agriApplicationId','agriWebUrl','agriAdMobAppId',
  'agriRewardedUnitId','agriUnderAge','agriChildDirected'];
export function readAdProperties(text, env) {
  const result={};
  for (const line of text.split(/\r?\n/)) {
    const match=line.match(/^\s*([A-Za-z]+)\s*=\s*(.*?)\s*$/);
    if (match && androidFields.includes(match[1])) result[match[1]]=match[2];
  }
  for (const key of androidFields) {
    const value=env['ORG_GRADLE_PROJECT_'+key];
    if (value!==undefined) result[key]=value;
  }
  return result;
}

export function checkAndroidAds(properties, appAdsText) {
  const errors=[];
  const {agriApplicationId:pkg,agriWebUrl:url,agriAdMobAppId:app,agriRewardedUnitId:unit,
    agriUnderAge:age,agriChildDirected:child}=properties;
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(pkg ?? ''))
    errors.push('Confirm the Android package in agriApplicationId.');
  let validUrl=false;
  try {
    const u=new URL(url);
    validUrl=u.protocol==='https:' && !u.username && !u.password && !/[?#]/.test(url) &&
      !/(^|\.)(localhost|invalid|test|example|example\.(com|net|org))$/i.test(u.hostname);
  } catch { /* Missing or malformed origin. */ }
  if (!validUrl) errors.push('Set agriWebUrl to the deployed HTTPS game URL without credentials, query or fragment.');
  const appMatch=/^ca-app-pub-(\d{16})~\d{10}$/.exec(app ?? '');
  const unitMatch=/^ca-app-pub-(\d{16})\/\d{10}$/.exec(unit ?? '');
  if (!appMatch || appMatch[1]==='3940256099942544') errors.push('Set agriAdMobAppId to the registered app ID.');
  if (!unitMatch || unitMatch[1]==='3940256099942544') errors.push('Set agriRewardedUnitId to a production rewarded unit.');
  if (appMatch && unitMatch && appMatch[1]!==unitMatch[1]) errors.push('AdMob IDs must have the same publisher.');
  if (![age,child].every(flag=>flag==='true'||flag==='false') || (child==='true' && age!=='true'))
    errors.push('Review audience settings and set agriUnderAge and agriChildDirected consistently.');
  const authorized=appMatch && appAdsText.split(/\r?\n/).some(line=>{
    const [domain,publisher,relationship]=line.split('#')[0].split(',').map(s=>s.trim());
    return domain?.toLowerCase()==='google.com' && publisher==='pub-'+appMatch[1] && relationship?.toUpperCase()==='DIRECT';
  });
  if (!authorized) errors.push('Supply the AdMob app-ads.txt DIRECT record for this publisher on the store listing’s developer domain.');
  return errors;
}
