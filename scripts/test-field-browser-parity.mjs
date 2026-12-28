import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { loadMechaCore, replayVerifiedField } = require('../functions/lib/verified-field.cjs');
const fixtures = JSON.parse(readFileSync(new URL('../tests/browser/verified-field-parity.json', import.meta.url)));
const runtime = await loadMechaCore(readFileSync(new URL('../functions/lib/mechacore-v3.wasm', import.meta.url)));
const expected = fixtures.map(f => replayVerifiedField(f.seed, f.trace, f.kind, runtime, f.cropId, f.location, f.robot ?? null));
const port = process.env.FIELD_PARITY_PORT || '4178';
const profile = mkdtempSync(join(tmpdir(), 'agrifarma-chromium-'));
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], { stdio: 'ignore' });
const url = 'http://127.0.0.1:' + port + '/tests/browser/verified-field-parity.html';
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('Vite exited before starting.');
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  if (!ready) throw new Error('Vite did not start.');
  const { stdout } = await promisify(execFile)(process.env.CHROMIUM_PATH || 'chromium', [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--user-data-dir=' + profile, '--virtual-time-budget=10000', '--dump-dom', url
  ], { timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
  const match = stdout.match(/<pre id="result">([^<]+)<\/pre>/);
  if (!match) throw new Error('Browser did not produce a parity result.');
  assert.deepEqual(JSON.parse(match[1]), expected);
  console.log('Chromium and Cloud Functions field replay results match.');
} finally {
  server.kill();
  rmSync(profile, { recursive: true, force: true });
}
