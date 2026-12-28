import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const port = process.env.MODEL_EVALUATION_TEST_PORT || '4184';
const profile = mkdtempSync(join(tmpdir(),'agrifarma-model-evaluation-'));
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],
  {stdio:'ignore',env:process.env});
const url = 'http://127.0.0.1:'+port+'/tests/browser/model-evaluation-preview.html';
try {
  let ready = false;
  for (let i=0;i<100;i++) {
    if (server.exitCode !== null) throw new Error('Vite exited before starting.');
    try { if ((await fetch(url)).ok) { ready=true; break; } } catch {}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  if (!ready) throw new Error('Vite did not start.');
  const {stdout} = await promisify(execFile)(process.env.CHROMIUM_PATH || 'chromium',[
    '--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
    '--user-data-dir='+profile,'--virtual-time-budget=5000','--dump-dom',url,
  ],{timeout:45000,maxBuffer:4*1024*1024});
  assert.match(stdout,/<pre id="result">passed<\/pre>/);
  console.log('Model evaluation comparison passed in Chromium with a simulated provider.');
} finally { server.kill(); rmSync(profile,{recursive:true,force:true}); }
