const assert=require('node:assert/strict');
const { randomUUID }=require('node:crypto');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required.');
process.env.FIRESTORE_DATABASE_ID='(default)';
process.env.AGRIFARMA_PRODUCT_METRICS_ENABLED='true';
const functions=require('../index.cjs');
const { getFirestore }=require('firebase-admin/firestore');
(async()=>{
  const data={sessionId:randomUUID(),eventId:randomUUID(),event:'hint_granted',platform:'android'};
  const results=await Promise.all(Array.from({length:5},()=>functions.recordProductMetric.run({data})));
  assert.equal(results.filter(r=>!r.duplicate).length,1);
  const db=getFirestore();
  const { summarizeMetrics }=require('../productMetricsReport.cjs');
  const day=new Date().toISOString().slice(0,10);
  const docs=await db.collection('productMetricsDaily').doc(day).collection('shards').get();
  assert.equal(summarizeMetrics(docs.docs.map(d=>d.data())).android.hint_granted,1);
  await assert.rejects(()=>functions.recordProductMetric.run({data:{...data,extra:'bad'}}),/Invalid/);
  const { promisify }=require('node:util');
  const { execFile }=require('node:child_process');
  const { stdout }=await promisify(execFile)(process.execPath,['functions/report-product-metrics.cjs',
    '--project','demo-agrifarma','--database','(default)','--from',day,'--to',day]);
  const report=JSON.parse(stdout);
  assert.equal(report.days[0].platforms.android.hint_granted,1);
  await db.terminate();
  console.log('Product metrics transaction and deduplication passed in Firestore emulator.');
})().catch(e=>{console.error(e);process.exitCode=1;});
