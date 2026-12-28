const assert = require('node:assert/strict');
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith('demo-')) {
  throw new Error('A demo Firestore emulator is required.');
}
process.env.FIRESTORE_DATABASE_ID = '(default)';
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { prepareErasure, eraseAccount, cleanupErasureLock } = require('../accountErasure.cjs');
const functions = require('../index.cjs');

(async () => {
  const db = getFirestore(undefined, '(default)');
  const uid = 'erase-test-player';
  let user = { disabled: false }, revoked = false, failDelete = true;
  const missing = () => Object.assign(new Error('missing'), { code: 'auth/user-not-found' });
  const auth = {
    async updateUser(id, changes) { assert.equal(id, uid); Object.assign(user, changes); },
    async revokeRefreshTokens() { revoked = true; },
    async getUser() { if (!user) throw missing(); return user; },
    async deleteUser() { if (failDelete) { failDelete = false; throw new Error('temporary failure'); } user = null; },
  };
  const opts = { db, auth, uid, serverTimestamp: () => FieldValue.serverTimestamp() };
  const child = db.doc('users/' + uid + '/botDesigns/example');
  const other = db.doc('users/untouched/botDesigns/example');
  await child.set({ name: 'erase' }); await other.set({ name: 'keep' });
  await assert.rejects(() => eraseAccount(opts), /Prepare/);
  await prepareErasure(opts);
  assert.equal(user.disabled, true); assert.equal(revoked, true);
  const token = { email_verified: true, auth_time: Math.floor(Date.now()/1000) };
  await assert.rejects(() => functions.applyCareerEconomyCommand.run({ auth:{uid,token}, data:{command:'bootstrap'} }), /pending deletion/);
  await assert.rejects(() => functions.exportPlayerData.run({ auth:{uid,token}, data:{collection:'account'} }), /pending deletion/);
  await assert.rejects(() => eraseAccount(opts), /65 minutes/);
  await assert.rejects(() => cleanupErasureLock(opts), /completed locks/);
  const later = { ...opts, now: () => Date.now() + 66 * 60 * 1000 };
  await assert.rejects(() => eraseAccount(later), /temporary failure/);
  assert.equal((await child.get()).exists, false);
  assert.equal((await other.get()).exists, true);
  await eraseAccount(later);
  assert.equal(user, null);
  await assert.rejects(() => cleanupErasureLock(later), /completed locks/);
  await cleanupErasureLock({ ...opts, now: () => Date.now() + 25 * 60 * 60 * 1000 });
  assert.equal((await db.doc('privacyDeletionLocks/' + uid).get()).exists, false);
  console.log('Account erasure emulator workflow passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
