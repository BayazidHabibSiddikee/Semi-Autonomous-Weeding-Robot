// Run from an operator-controlled environment using Application Default Credentials.
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { prepareErasure, eraseAccount, cleanupErasureLock } = require('./accountErasure.cjs');

const args = process.argv.slice(2);
function option(name) { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; }
const project = option('--project'), database = option('--database'), uid = option('--uid');
const phase = option('--phase') || 'inspect';
const confirm = option('--confirm');
async function main() {
  if (!project || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
      !database || !/^(\(default\)|[a-z][a-z0-9-]{2,61}[a-z0-9])$/.test(database) ||
      !uid || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) ||
      !['inspect','prepare','erase','cleanup'].includes(phase)) {
    throw new Error('Supply --project PROJECT --database DATABASE --uid UID [--phase inspect|prepare|erase|cleanup] [--confirm PROJECT/UID].');
  }
  if (phase !== 'inspect' && confirm !== project + '/' + uid) throw new Error('Explicit project/UID confirmation is required.');
  const app = initializeApp({ projectId: project, credential: applicationDefault() });
  const db = getFirestore(app, database), auth = getAuth(app);
  if (phase === 'inspect') {
    const lock = await db.doc('privacyDeletionLocks/' + uid).get();
    let account = 'missing';
    try { account = (await auth.getUser(uid)).disabled ? 'disabled' : 'enabled'; }
    catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
    console.log(JSON.stringify({ project, database, uid, account, lockState: lock.exists ? lock.data().state : null }));
    return;
  }
  const options = { db, auth, uid, serverTimestamp: () => FieldValue.serverTimestamp() };
  if (phase === 'prepare') await prepareErasure(options);
  if (phase === 'erase') await eraseAccount(options);
  if (phase === 'cleanup') await cleanupErasureLock(options);
  console.log(JSON.stringify({ project, database, uid, phase, status: 'complete' }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
