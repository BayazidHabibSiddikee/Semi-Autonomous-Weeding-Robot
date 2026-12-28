import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname, sep, join } from 'node:path';
import { homedir } from 'node:os';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const root = resolve(process.argv[2] ?? 'dist');
const testWebgl = process.env.AGRIFARMA_TEST_WEBGL === 'true';
// A home-directory profile also works with sandboxed Chromium installations.
const profile = await mkdtemp(join(homedir(), '.agrifarma-smoke-'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache' }).end(bytes);
  } catch { res.writeHead(404).end(); }
});
const sleep = ms => new Promise(resolveWait => setTimeout(resolveWait, ms));
async function until(fn, description) {
  for (let i = 0; i < 300; i++) {
    try { const value = await fn(); if (value) return value; } catch { /* Retry while starting. */ }
    await sleep(100);
  }
  throw new Error('Timed out: ' + description);
}
let browser, socket;
try {
  assert.ok(existsSync(join(root, 'index.html')), 'Build the web app first.');
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const name of ['ads.txt', 'app-ads.txt']) {
    const response = await fetch(origin + '/' + name);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /^google\.com,\s*pub-\d{16},\s*DIRECT,/m);
  }
  const privacyPage = await (await fetch(origin + '/privacy.html')).text();
  assert.match(privacyPage, /Privacy and cookies/);
  assert.doesNotMatch(privacyPage, /<script\b/i, 'Privacy page must remain free of scripts');
  const landing = await (await fetch(origin + '/')).text();
  assert.match(landing, /<h1>AgriFarma<\/h1>/);
  assert.match(landing, /Robot Studio/);
  assert.match(await (await fetch(origin + '/robots.txt')).text(), /User-agent: \*/);
  browser = spawn(process.env.CHROMIUM_PATH ?? 'chromium', [
    '--headless', '--no-sandbox',
    ...(testWebgl ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : ['--disable-gpu', '--disable-webgl']),
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });
  const port = await until(async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chromium');
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(origin), { method: 'PUT' })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    socket.addEventListener('open', resolveOpen, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  const exceptions = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id); clearTimeout(request.timer);
    message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolveCall, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')); }, 10000);
    pending.set(id, { resolve: resolveCall, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Runtime.enable');
  await until(() => evaluate("document.body?.textContent.includes('Getting started')"), 'career home');
  if (testWebgl) {
    await until(() => evaluate(`(() => {
      const canvas = document.querySelector('canvas');
      const gl = canvas?.getContext('webgl2');
      return Boolean(gl && !gl.isContextLost() && canvas.width > 0 && canvas.height > 0);
    })()`), '3D WebGL2 canvas');
    await send('Page.bringToFront');
    await until(() => evaluate("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Manual')"), 'manual mode');
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Manual').click()");
    await until(() => evaluate("!!document.querySelector('[aria-label=\"Drive forward\"]')"), 'manual controls');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    try {
      await until(() => evaluate(`parseFloat(document.querySelector('[aria-label="Rover speed"]')?.textContent ?? '0') > 0`),
        'manual driving speed');
    } finally {
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    }
  }
  await evaluate("Array.from(document.querySelectorAll('summary')).find(e=>e.textContent.includes('Getting started')).click()");
  await until(() => evaluate("Array.from(document.querySelectorAll('button')).some(e=>e.textContent.includes('Crop planner'))"), 'guide planner action');
  await evaluate("Array.from(document.querySelectorAll('button')).find(e=>e.textContent.includes('Crop planner')).click()");
  await until(() => evaluate("Array.from(document.querySelectorAll('details[open] > summary')).some(e=>e.textContent.includes('Crop planner'))"), 'open planner');
  await until(() => evaluate("!!navigator.serviceWorker?.controller"), 'service worker activation');
  await send('Network.enable');
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await send('Page.reload');
  await until(() => evaluate("document.body?.textContent.includes('Getting started')"), 'offline home');
  assert.ok(await evaluate("fetch('/mechacore-v3.wasm').then(r=>r.ok && r.arrayBuffer()).then(b=>b.byteLength > 0)"),
    'Core physics asset should be available offline');
  assert.ok(await evaluate("fetch('/privacy.html').then(r=>r.ok && r.text()).then(t=>t.includes('Privacy and cookies'))"),
    'Privacy policy should be available offline');
  assert.deepEqual(exceptions, [], 'Unexpected browser exceptions');
  console.log('Production home, guide navigation, publisher files and offline core passed' +
    (testWebgl ? ' with software WebGL2 and manual driving.' : ' (WebGL disabled).'));
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) {
    browser.kill();
    await Promise.race([new Promise(done => browser.once('exit', done)), sleep(2000)]);
  }
  server.close();
  await rm(profile, { recursive: true, force: true });
}
