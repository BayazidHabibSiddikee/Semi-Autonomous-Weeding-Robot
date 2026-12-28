const { initializeApp, applicationDefault, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { summarizeMetrics } = require('./productMetricsReport.cjs');
function argument(name) {
  const args=process.argv.slice(2), i=args.indexOf(name);
  if (i<0 || !args[i+1] || args[i+1].startsWith('--')) throw new Error('Missing '+name);
  return args[i+1];
}
async function main() {
  const project=argument('--project'), database=argument('--database'), from=argument('--from'), to=argument('--to');
  const parse=s=>/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s ? Date.parse(s) : NaN;
  const start=parse(from), end=parse(to);
  if (!/^[a-z][a-z0-9-]{4,62}$/.test(project) || !/^(\(default\)|[a-z0-9-]{4,100})$/.test(database) ||
    !Number.isFinite(start) || !Number.isFinite(end) || end<start || (end-start)/86400000>30) {
    throw new Error('Provide a valid project, database and inclusive date range of at most 31 days.');
  }
  const app=initializeApp({credential:applicationDefault(),projectId:project},'metrics-report');
  try {
    const db=getFirestore(app,database), days=[];
    for (let ms=start;ms<=end;ms+=86400000) {
      const day=new Date(ms).toISOString().slice(0,10);
      const refs=Array.from({length:16},(_,i)=>db.doc('productMetricsDaily/'+day+'/shards/'+i.toString(16)));
      const snaps=await db.getAll(...refs);
      days.push({day,platforms:summarizeMetrics(snaps.filter(s=>s.exists).map(s=>s.data()))});
    }
    console.log(JSON.stringify({project,database,from,to,scope:'Opt-in aggregate events, not unique users or publisher impressions.',days},null,2));
    await db.terminate();
  } finally { await deleteApp(app); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
