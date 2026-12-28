import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const profile=mkdtempSync(join(homedir(),'.agrifarma-practice-'));
const port=process.env.PRACTICE_TEST_PORT || '4185';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'ignore'});
let browser, socket;
async function until(fn,description) {
  for(let i=0;i<150;i++) {try {const value=await fn(); if(value) return value;} catch {} await wait(100);}
  throw new Error('Timed out: '+description);
}
try {
  const url='http://127.0.0.1:'+port+'/tests/browser/field-practice-preview.html';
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
  await send('Page.bringToFront');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await until(()=>evaluate("!!document.querySelector('summary')"),'practice UI');
  await evaluate("document.querySelector('summary').click(); document.querySelector('button').click()");
  await until(()=>evaluate("!!document.querySelector('[aria-label=Forward]')"),'practice simulation');
  const points=await evaluate(`(()=>{
    document.querySelector('[aria-label="Field touch controls"]').scrollIntoView({block:'center'});
    return ['Forward','Laser'].map(label=>{const r=document.querySelector('[aria-label="'+label+'"]').getBoundingClientRect();
      return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
  })()`);
  const position=()=>evaluate("document.body.textContent.match(/Position (-?[0-9.]+), (-?[0-9.]+)/)?.slice(1).join(',')");
  const before=await position();
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...points[0],id:1}]});
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...points[0],id:1},{...points[1],id:2}]});
  const pressed="[...document.querySelectorAll('[aria-label=Forward],[aria-label=Laser]')].every(e=>e.getAttribute('aria-pressed')==='true')";
  await until(()=>evaluate(pressed),'multitouch held');
  await wait(900);
  assert.notEqual(await position(),before,'Held forward should move the simulated rover.');
  const pad=await evaluate(`(()=>{const r=document.querySelector('[aria-label="Drive pad"]').getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,dx:r.width/3,dy:r.height/3};})()`);
  const slide=async(x,y)=>send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
    {x:Math.round(pad.x+x*pad.dx),y:Math.round(pad.y+y*pad.dy),id:1},{...points[1],id:2}]});
  const held=()=>evaluate(`Array.from(document.querySelectorAll('[aria-label="Field touch controls"] [aria-pressed=true]'),b=>b.getAttribute('aria-label')).sort().join(',')`);
  await slide(1,-1);
  await until(async()=>await held()==='Forward,Laser,Turn right','diagonal drive with independent tool');
  await slide(0,0);
  await until(async()=>await held()==='Laser','center coasts with tool still held');
  await slide(-1,1);
  await until(async()=>await held()==='Laser,Reverse,Turn left','reverse steering');
  await send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await until(()=>evaluate("[...document.querySelectorAll('[aria-label=Forward],[aria-label=Laser]')].every(e=>e.getAttribute('aria-pressed')==='false')"),'cancel releases controls');
  assert.equal(await held(),'','Cancellation must release every direction and tool.');
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Stop practice').click()");
  assert.equal(await evaluate("!!document.querySelector('[aria-label=Forward]')"),false);
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Start practice').click()");
  await until(()=>evaluate("!!document.querySelector('[aria-label=Forward]')"),'practice restart');
  assert.equal(await evaluate('!!document.querySelector(\'progress[aria-label="Tool progress"]\')'),true);
  const keyboardBefore=await position();
  await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
  await wait(900);
  await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
  assert.notEqual(await position(),keyboardBefore,'Keyboard forward should move the simulated rover.');
  assert.equal(await evaluate("document.querySelector('select').options[1].disabled"),true,'Second exercise starts locked.');
  await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
  await until(()=>evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent==='Complete lesson' && !b.disabled)"),'first practical goal');
  await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Complete lesson').click()");
  assert.equal(await evaluate("localStorage.getItem('agrifarma_field_practical_v1')"),'1');
  assert.equal(await evaluate("document.querySelector('select').value"),'2');
  assert.equal(await evaluate("document.querySelector('select').options[2].disabled"),true);
  await send('Page.reload');
  await until(()=>evaluate("document.querySelector('select')?.value==='2' && document.readyState==='complete'"),'restored practice');
  console.log('Field practice multitouch, motion, sequential completion and persistence passed in Chromium.');
} finally {
  socket?.close(); browser?.kill(); server.kill();
  await wait(200); rmSync(profile,{recursive:true,force:true});
}
