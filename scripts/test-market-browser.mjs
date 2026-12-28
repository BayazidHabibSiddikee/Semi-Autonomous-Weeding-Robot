import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const h5=process.argv.includes('--h5');
const hints=process.argv.includes('--hints') || h5;
const profile=mkdtempSync(join(homedir(),'.agrifarma-budget-'));
const port=hints ? '4188' : process.env.BUDGET_TEST_PORT || '4186';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'ignore',
  env:hints ? {...process.env,VITE_REWARDED_AD_PROVIDER:h5?'h5-games':'gam',
    VITE_H5_GAMES_AD_CLIENT:'ca-pub-0000000000000000',VITE_H5_GAMES_TEST_MODE:'true',VITE_GAM_REWARDED_AD_UNIT_PATH:'/123/test',
    VITE_PRODUCT_METRICS_ENABLED:'false',VITE_ADSENSE_CLIENT:'',VITE_ADSENSE_LEARNING_SLOT:''} : process.env});
let browser, socket;
async function until(fn,description) {
  for(let i=0;i<150;i++) {try {const value=await fn(); if(value) return value;} catch {} await wait(100);}
  throw new Error('Timed out: '+description);
}
try {
  const url='http://127.0.0.1:'+port+'/tests/browser/'+(hints?'hint':'farm-budget')+'-preview.html';
  await until(async()=> (await fetch(url)).ok,'Vite');
  browser=spawn(process.env.CHROMIUM_PATH || 'chromium',[
    '--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0',
    '--user-data-dir='+profile,'about:blank'
  ],{stdio:'ignore'});
  const debugPort=await until(()=>readFileSync(join(profile,'DevToolsActivePort'),'utf8').split(String.fromCharCode(10))[0],'Chromium');
  const target=await (await fetch('http://127.0.0.1:'+debugPort+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let id=0;
  const pending=new Map();
  socket.addEventListener('message',event=>{
    const data=JSON.parse(event.data), p=pending.get(data.id);
    if (data.method==='Runtime.exceptionThrown') console.error(data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text);
    if (!p) return;
    pending.delete(data.id); clearTimeout(p.timer);
    data.error ? p.reject(new Error(data.error.message)) : p.resolve(data.result);
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const n=++id;
    const timer=setTimeout(()=>{pending.delete(n);reject(new Error(method+' timed out'));},10000);
    pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
  });
  const evaluate=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.bringToFront');
  await until(()=>evaluate("document.querySelector('#result')?.textContent!=='pending' && document.querySelector('#result')?.textContent"),'browser test result');
  const result=await evaluate("document.querySelector('#result')?.textContent");
  assert.equal(result,'passed');
  console.log(hints ? 'One hint per simulated '+(h5?'H5':'GAM')+' and Android reward passed in Chromium.' : 'Farm budget planner passed in Chromium.');
} finally {
  socket?.close(); browser?.kill(); server.kill();
  await wait(200); rmSync(profile,{recursive:true,force:true});
}
