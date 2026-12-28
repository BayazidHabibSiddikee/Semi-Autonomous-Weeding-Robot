import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT;
if (!host || !project?.startsWith('demo-')) throw new Error('Run with the demo Firestore emulator only.');
const config = JSON.parse(readFileSync('firebase-applet-config.json', 'utf8'));
const deployment = JSON.parse(readFileSync('firebase.json', 'utf8'));
assert.ok(deployment.firestore.some(item => item.database === config.firestoreDatabaseId && item.rules === 'firestore.rules'));
const base = `http://${host}/v1/projects/${project}/databases/${config.firestoreDatabaseId}/documents`;
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function token(uid) {
  const now = Math.floor(Date.now()/1000);
  return `${encode({alg:'none',typ:'JWT'})}.${encode({
    iss:`https://securetoken.google.com/${project}`, aud:project, sub:uid, user_id:uid,
    iat:now, exp:now+3600, auth_time:now, email_verified:true, email:`${uid}@example.test`,
    firebase:{sign_in_provider:'password',identities:{}}
  })}.`;
}
const path = '/users/rules-player/careerProfiles/main';
const seed = await fetch(base+path,{method:'PATCH',headers:{authorization:'Bearer owner','content-type':'application/json'},
  body:JSON.stringify({fields:{ownerId:{stringValue:'rules-player'}}})});
assert.equal(seed.status,200,await seed.text());
const anonymous = await fetch(base+path);
assert.equal(anonymous.status,403);
const owner = await fetch(base+path,{headers:{authorization:'Bearer '+token('rules-player')}});
assert.equal(owner.status,200,await owner.text());
const other = await fetch(base+path,{headers:{authorization:'Bearer '+token('other-player')}});
assert.equal(other.status,403);
const write = await fetch(base+path,{method:'PATCH',headers:{authorization:'Bearer '+token('rules-player'),'content-type':'application/json'},
  body:JSON.stringify({fields:{coins:{integerValue:'999999'}}})});
assert.equal(write.status,403);
const lock = await fetch(base+'/privacyDeletionLocks/rules-player',{method:'PATCH',headers:{authorization:'Bearer owner','content-type':'application/json'},
  body:JSON.stringify({fields:{state:{stringValue:'prepared'}}})});
assert.equal(lock.status,200);
const lockedOwner = await fetch(base+path,{headers:{authorization:'Bearer '+token('rules-player')}});
assert.equal(lockedOwner.status,403);
console.log('Named database rules deny anonymous, cross-user and client career writes.');
