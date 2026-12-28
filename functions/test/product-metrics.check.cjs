const test=require('node:test');
const assert=require('node:assert/strict');
const { randomUUID }=require('node:crypto');
const { validateMetric, createProductMetricHandler, MAX_EVENTS }=require('../productMetrics.cjs');
const { summarizeMetrics }=require('../productMetricsReport.cjs');
const payload=(event='hint_requested',extra={})=>({sessionId:randomUUID(),eventId:randomUUID(),event,platform:'web',...extra});
class TestError extends Error { constructor(code,message) { super(message); this.code=code; } }
function fakeDb() {
  const docs=new Map();
  const db={doc:path=>path,runTransaction:async fn=>fn({
    get:async ref=>({exists:docs.has(ref),data:()=>docs.get(ref)}),
    set:(ref,data,options)=>{
      const next=options?.merge ? {...docs.get(ref)} : {};
      for (const [key,value] of Object.entries(data)) next[key]=value && value.increment ? (next[key] ?? 0)+value.increment : value;
      docs.set(ref,next);
    },
  })};
  return {db,docs};
}
function handler(db,enabled=()=>true) {
  return createProductMetricHandler({getDb:()=>db,enabled,HttpsError:TestError,
    FieldValue:{increment:n=>({increment:n}),serverTimestamp:()=> 'server-time'},
    Timestamp:{fromMillis:ms=>ms},now:()=>Date.parse('2026-12-27T12:00:00Z')});
}
test('strict allowlist rejects identifiers, arbitrary fields and invalid levels',()=>{
  assert.ok(validateMetric(payload()));
  for (const p of [payload('unknown'),payload('hint_requested',{email:'x'}),payload('hint_requested',{level:2}),
    payload('career_level_completed',{level:1}),payload('career_level_completed',{level:11}),
    payload('hint_requested',{sessionId:[randomUUID()]}),payload('hint_requested',{platform:'other'})]) assert.equal(validateMetric(p),null);
  assert.ok(validateMetric(payload('career_level_completed',{level:10})));
});
test('disabled, duplicates, unique level and bounded sessions',async()=>{
  const {db,docs}=fakeDb(), run=handler(db);
  await assert.rejects(()=>handler(db,()=>false)({data:payload()}),/disabled/);
  const start=payload('session_started');
  assert.equal((await run({data:start})).duplicate,false);
  assert.equal((await run({data:start})).duplicate,true);
  assert.equal((await run({data:{...start,eventId:randomUUID()}})).duplicate,true);
  const level={...start,event:'career_level_completed',level:2,eventId:randomUUID()};
  await run({data:level});
  assert.equal((await run({data:{...level,eventId:randomUUID()}})).duplicate,true);
  for(let i=2;i<MAX_EVENTS;i++) await run({data:{...start,event:'hint_requested',eventId:randomUUID()}});
  await assert.rejects(()=>run({data:{...start,event:'hint_requested',eventId:randomUUID()}}),/limit/);
  const all=[...docs.entries()].filter(([key])=>key.startsWith('productMetricsDaily/')).map(([,v])=>v);
  const report=summarizeMetrics(all);
  assert.equal(report.web.session_started,1);
  assert.equal(report.web.levels[2],1);
  assert.equal(report.web.hint_requested,MAX_EVENTS-2);
  assert.equal(report.web.hintGrantRatio,0);
  assert.equal(report.android.hintGrantRatio,null);
  assert.ok(!JSON.stringify([...docs.keys()]).includes(start.sessionId));
});
