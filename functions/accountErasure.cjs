// Operator-only workflow. No callable endpoint exposes these operations.
const MIN_WAIT_MS = 65 * 60 * 1000;
const CLEANUP_WAIT_MS = 24 * 60 * 60 * 1000;

async function prepareErasure({ db, auth, uid, serverTimestamp }) {
  const lock = db.doc('privacyDeletionLocks/' + uid);
  const attempt = require('node:crypto').randomUUID();
  await db.runTransaction(async tx => {
    const snap = await tx.get(lock);
    if (snap.exists && !['locked', 'preparing', 'prepared'].includes(snap.data().state)) {
      throw new Error('Erasure is already in progress or complete.');
    }
    if (!snap.exists) tx.create(lock, { createdAt: serverTimestamp(), state: 'preparing', attempt });
    else tx.set(lock, { state: 'preparing', attempt }, { merge: true });
  });
  await auth.updateUser(uid, { disabled: true });
  await auth.revokeRefreshTokens(uid);
  // Start the waiting period only after disabling and revoking have succeeded.
  await db.runTransaction(async tx => {
    const snap = await tx.get(lock);
    if (!snap.exists || snap.data().state !== 'preparing' || snap.data().attempt !== attempt) {
      throw new Error('Preparation was superseded. Inspect the account before retrying.');
    }
    tx.set(lock, { state: 'prepared', preparedAt: serverTimestamp() }, { merge: true });
  });
}

async function eraseAccount({ db, auth, uid, now = Date.now }) {
  const lock = db.doc('privacyDeletionLocks/' + uid);
  await db.runTransaction(async tx => {
    const snap = await tx.get(lock);
    if (!snap.exists) throw new Error('Prepare the account before erasing it.');
    const data = snap.data();
    if (!['prepared', 'erasing', 'erased'].includes(data.state) || !data.preparedAt || now() - data.preparedAt.toMillis() < MIN_WAIT_MS) {
      throw new Error('Wait at least 65 minutes after preparation.');
    }
    tx.set(lock, { state: 'erasing' }, { merge: true });
  });
  let user;
  try { user = await auth.getUser(uid); }
  catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
  if (user && !user.disabled) throw new Error('The authentication account must be disabled.');
  await db.recursiveDelete(db.doc('users/' + uid));
  if (user) {
    try { await auth.deleteUser(uid); }
    catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
  }
  await lock.set({ state: 'erased', erasedAt: require('firebase-admin/firestore').FieldValue.serverTimestamp() }, { merge: true });
}

async function cleanupErasureLock({ db, auth, uid, now = Date.now }) {
  const lock = db.doc('privacyDeletionLocks/' + uid);
  const snap = await lock.get();
  if (!snap.exists) return;
  const data = snap.data();
  if (data.state !== 'erased' || !data.erasedAt || now() - data.erasedAt.toMillis() < CLEANUP_WAIT_MS) {
    throw new Error('Only completed locks older than 24 hours may be removed.');
  }
  try { await auth.getUser(uid); throw new Error('Authentication account still exists.'); }
  catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
  await lock.delete();
}

module.exports = { prepareErasure, eraseAccount, cleanupErasureLock };
