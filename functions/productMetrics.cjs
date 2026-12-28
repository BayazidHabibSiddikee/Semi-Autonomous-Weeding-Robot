// Optional, anonymous aggregate product metrics. No raw event payloads are stored.
const { createHash } = require('node:crypto');
const EVENT_NAMES = new Set(['session_started','hint_requested','hint_granted','hint_unavailable','career_level_completed']);
const MAX_EVENTS = 60;
function validateMetric(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !['sessionId','eventId','event','platform','level'].includes(k)) ||
      typeof input.sessionId !== 'string' || typeof input.eventId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.sessionId ?? '') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.eventId ?? '') ||
      !EVENT_NAMES.has(input.event) || !['web','android'].includes(input.platform) ||
      (input.event === 'career_level_completed' ? !Number.isInteger(input.level) || input.level < 2 || input.level > 10 : input.level !== undefined)) return null;
  return { sessionId:input.sessionId, eventId:input.eventId, event:input.event, platform:input.platform, level:input.level };
}
function createProductMetricHandler({ getDb, FieldValue, Timestamp, HttpsError, enabled = () => false, now = Date.now }) {
  return async request => {
    if (!enabled()) throw new HttpsError('failed-precondition','Product metrics are disabled.');
    const metric=validateMetric(request.data);
    if (!metric) throw new HttpsError('invalid-argument','Invalid product metric.');
    const ms=now(), day=new Date(ms).toISOString().slice(0,10);
    const hash=createHash('sha256').update(metric.sessionId).digest('hex');
    const db=getDb(), sessionRef=db.doc('productMetricSessions/'+hash);
    const shardRef=db.doc('productMetricsDaily/'+day+'/shards/'+hash[0]);
    return db.runTransaction(async tx => {
      const snap=await tx.get(sessionRef);
      const previous=snap.exists ? snap.data() : {};
      const seen=Array.isArray(previous.seen) ? previous.seen : [];
      if (seen.includes(metric.eventId)) return { accepted:true, duplicate:true };
      if (seen.length>=MAX_EVENTS) throw new HttpsError('resource-exhausted','Session metric limit reached.');
      // A tab may only report one start and one completion per level.
      const uniqueKey=metric.event === 'session_started' ? 'session_started' :
        metric.event === 'career_level_completed' ? 'level_'+metric.level : null;
      const unique=Array.isArray(previous.unique) ? previous.unique : [];
      if (uniqueKey && unique.includes(uniqueKey)) return { accepted:true, duplicate:true };
      const key=metric.platform+'_'+metric.event+(metric.level ? '_'+metric.level : '');
      tx.set(sessionRef,{ seen:[...seen,metric.eventId], unique:uniqueKey ? [...unique,uniqueKey] : unique,
        expiresAt:Timestamp.fromMillis(ms+2*86400000) });
      tx.set(shardRef,{ [key]:FieldValue.increment(1), updatedAt:FieldValue.serverTimestamp() },{merge:true});
      return { accepted:true, duplicate:false };
    });
  };
}
module.exports={ validateMetric, createProductMetricHandler, MAX_EVENTS };
