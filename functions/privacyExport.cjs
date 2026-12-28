const { FieldPath, Timestamp, GeoPoint } = require('firebase-admin/firestore');

const COLLECTIONS = Object.freeze([
  'account', 'careerProfiles', 'botDesigns', 'coinLedger', 'fieldSessions', 'fieldSessionState',
  'fieldNotes', 'missionPrefs', 'roverOrders',
]);
const PAGE_SIZE = 5;
const MAX_AUTH_AGE_SECONDS = 300;

function encodeValue(value) {
  if (value instanceof Timestamp) return { seconds: value.seconds, nanoseconds: value.nanoseconds, type: 'timestamp' };
  if (value instanceof GeoPoint) return { latitude: value.latitude, longitude: value.longitude, type: 'geopoint' };
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { type: 'base64', data: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value && typeof value === 'object') {
    if (typeof value.path === 'string' && typeof value.get === 'function') return { type: 'reference', path: value.path };
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encodeValue(item)]));
  }
  return value;
}

function createPrivacyExportHandler({ getDb, HttpsError, now = () => Date.now() }) {
  return async request => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to export your cloud data.');
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(request.auth.uid)) throw new HttpsError('invalid-argument', 'Unsupported account ID.');
    if ((await getDb().doc('privacyDeletionLocks/' + request.auth.uid).get()).exists) {
      throw new HttpsError('failed-precondition', 'This account is pending deletion.');
    }
    const authTime = request.auth.token?.auth_time;
    const age = Math.floor(now() / 1000) - authTime;
    if (!Number.isSafeInteger(authTime) || age < 0 || age > MAX_AUTH_AGE_SECONDS) {
      throw new HttpsError('failed-precondition', 'Sign in again before exporting cloud data.');
    }
    const { collection, cursor } = request.data ?? {};
    if (!COLLECTIONS.includes(collection) ||
        (cursor != null && (typeof cursor !== 'string' || !cursor.length || cursor.length > 1500 || cursor.includes('/')))) {
      throw new HttpsError('invalid-argument', 'Invalid export page.');
    }
    if (collection === 'account') {
      if (cursor) throw new HttpsError('invalid-argument', 'Invalid account export cursor.');
      const account = await getDb().collection('users').doc(request.auth.uid).get();
      return { documents: account.exists ? [{ id: account.id, data: encodeValue(account.data()) }] : [], nextCursor: null };
    }
    // The path is always derived from the authenticated user, never from request data.
    let query = getDb().collection('users').doc(request.auth.uid).collection(collection)
      .orderBy(FieldPath.documentId()).limit(PAGE_SIZE + 1);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get();
    const docs = snapshot.docs.slice(0, PAGE_SIZE);
    return {
      documents: docs.map(doc => ({ id: doc.id, data: encodeValue(doc.data()) })),
      nextCursor: snapshot.docs.length > PAGE_SIZE ? docs[docs.length - 1].id : null,
    };
  };
}

module.exports = { COLLECTIONS, createPrivacyExportHandler };
