/** Check local release configuration. External approval and deployed behavior require staging tests. */
export function checkRelease({ env, firebase, deployment, functionsEnv, adsText }) {
  const errors = [];
  const require = (condition, message) => { if (!condition) errors.push(message); };
  const value = key => String(env[key] ?? '').trim();
  require(value('AGRIFARMA_RELEASE_PROJECT_ID') === firebase.projectId && Boolean(firebase.projectId),
    'Set AGRIFARMA_RELEASE_PROJECT_ID to the intended Firebase project ID.');
  const db = firebase.firestoreDatabaseId;
  const databases = Array.isArray(deployment.firestore) ? deployment.firestore : [];
  require(Boolean(db) && databases.some(item => item.database === db && item.rules === 'firestore.rules'),
    'firebase.json must deploy firestore.rules to the web app database.');
  require(Boolean(db) && functionsEnv.FIRESTORE_DATABASE_ID === db,
    'Functions FIRESTORE_DATABASE_ID must match the web app database.');
  require(value('VITE_SERVER_ECONOMY_ENABLED') === 'true', 'Enable the server economy for the release build.');
  require(value('VITE_FIREBASE_APPCHECK_SITE_KEY').length >= 20, 'Configure the public App Check site key.');
  if (value('VITE_PRODUCT_METRICS_ENABLED') === 'true') {
    require(functionsEnv.AGRIFARMA_PRODUCT_METRICS_ENABLED === 'true', 'Enable product metrics in Functions or disable the web option.');
  }
  require(['google','custom'].includes(value('VITE_PRIVACY_CMP')), 'Configure the consent provider.');
  if (value('VITE_PRIVACY_CMP') === 'google') {
    require(value('VITE_GOOGLE_CMP_TAG_ENABLED') === 'true',
      'Enable the Google messaging tag after publishing the consent message and reviewing Auto ads.');
  }
  require(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('VITE_PRIVACY_CONTACT_EMAIL')), 'Configure a monitored privacy contact email.');
  const client = value('VITE_ADSENSE_CLIENT');
  require(/^ca-pub-\d{16}$/.test(client), 'Configure a valid AdSense publisher ID.');
  const displaySlot = value('VITE_ADSENSE_LEARNING_SLOT');
  if (displaySlot) require(/^\d+$/.test(displaySlot), 'Configure a numeric learning display ad slot or leave it disabled.');
  const provider = value('VITE_REWARDED_AD_PROVIDER');
  require(['gam','h5-games'].includes(provider), 'Select gam or h5-games for rewarded hints.');
  if (provider === 'gam') require(/^\/\d+\/.+/.test(value('VITE_GAM_REWARDED_AD_UNIT_PATH')), 'Configure the GAM rewarded unit path.');
  if (provider === 'h5-games') {
    require(/^ca-pub-\d{16}$/.test(value('VITE_H5_GAMES_AD_CLIENT')), 'Configure the H5 Games publisher ID.');
    require(value('VITE_H5_GAMES_AD_CLIENT') === client, 'H5 Games and display publisher IDs must match.');
  }
  require(value('VITE_H5_GAMES_TEST_MODE') !== 'true', 'Disable H5 Games test mode for production.');
  const publisher = client.replace(/^ca-/, '');
  const authorized = adsText.split(/\r?\n/).map(line => line.split('#')[0].trim().split(',').map(s => s.trim()))
    .some(([domain,id,relationship]) => domain?.toLowerCase() === 'google.com' && id === publisher &&
      ['DIRECT','RESELLER'].includes(relationship?.toUpperCase()));
  require(authorized, 'public/ads.txt must contain the authorized Google publisher record.');
  return errors;
}
