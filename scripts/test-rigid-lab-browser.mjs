import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const port = process.env.RIGID_LAB_TEST_PORT || '4191';
const profile = await mkdtemp(join(tmpdir(),'agrifarma-rigid-'));
const url = 'http://127.0.0.1:'+port+'/tests/browser/rigid-lab-preview.html';
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'ignore'});
let chrome, socket;
const probe = createServer();
await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
const debugPort = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(fn, label) {
  for (let i=0;i<300;i++) { try { const value=await fn(); if (value) return value; } catch {} await delay(200); }
  throw new Error('Timed out waiting for '+label);
}
try {
  await until(async () => (await fetch(url)).ok,'Vite');
  chrome = spawn(process.env.CHROMIUM_PATH || 'chromium',[
    '--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
    '--user-data-dir='+profile,'--remote-debugging-port='+debugPort,url
  ],{stdio:'ignore'});
  const target = await until(async () => (await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json()).find(t => t.type==='page' && t.url.includes('rigid-lab-preview')),'page target');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject) => { socket.onopen=resolve; socket.onerror=reject; });
  let sequence=0;
  const pending=new Map();
  socket.onmessage=event => { const message=JSON.parse(event.data); const resolve=pending.get(message.id); if (resolve) { pending.delete(message.id); resolve(message); } };
  const evaluate = expression => new Promise(resolve => {
    const id=++sequence; pending.set(id,resolve);
    socket.send(JSON.stringify({ id,method:'Runtime.evaluate',params:{expression,returnByValue:true} }));
  });
  const result = await until(async () => {
    const response=await evaluate("document.getElementById('result')?.textContent");
    const value=response.result?.result?.value;
    return value && value !== 'running' ? value : null;
  },'real WASM worker simulation');
  assert.equal(result,'passed');
  console.log('Rigid assembly simulation passed in Chromium with the real WASM worker.');
} finally {
  socket?.close(); chrome?.kill(); server.kill();
  if (chrome && chrome.exitCode === null) await Promise.race([new Promise(resolve => chrome.once('exit',resolve)),delay(3000)]);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
