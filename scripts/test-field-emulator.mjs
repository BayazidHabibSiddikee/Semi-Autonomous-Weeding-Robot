import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const jar = process.env.FIRESTORE_EMULATOR_JAR || resolve(homedir(), '.cache/firebase/emulators/cloud-firestore-emulator-v1.19.8.jar');
if (!existsSync(jar)) throw new Error('Set FIRESTORE_EMULATOR_JAR to the Firestore emulator JAR.');
const port = Number(process.env.FIELD_EMULATOR_PORT || 18781);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid emulator port.');
const project = 'demo-agrifarma';
const ready = () => new Promise(resolveReady => {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolveReady(true); });
  socket.once('error', () => resolveReady(false));
});
if (await ready()) throw new Error('Emulator port is already in use.');
const emulator = spawn('java', ['-jar', jar, '--host', '127.0.0.1', '--port', String(port), '--project_id', project, '--rules', 'firestore.rules'], { stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
emulator.stdout.on('data', data => { logs = (logs + data).slice(-8000); });
emulator.stderr.on('data', data => { logs = (logs + data).slice(-8000); });
let exited = false;
emulator.on('exit', () => { exited = true; });
try {
  let started = false;
  for (let i = 0; i < 150 && !exited; i++) {
    if (await ready()) { started = true; break; }
    await new Promise(resolveWait => setTimeout(resolveWait, 200));
  }
  if (!started) throw new Error(`Firestore emulator failed to start.\n${logs}`);
  const status = await new Promise((resolveStatus, reject) => {
    const test = spawn(process.execPath, [process.env.PRODUCT_METRICS === '1' ? 'functions/test/product-metrics-emulator.cjs' : process.env.ACCOUNT_ERASURE === '1' ? 'functions/test/account-erasure-emulator.cjs' : process.env.NAMED_RULES === '1' ? 'scripts/test-named-rules.mjs' : process.env.CAREER_JOURNEY === '1' ? 'functions/test/career-journey-emulator.cjs' : 'functions/test/verified-field-emulator.cjs'], {
      stdio: 'inherit', env: { ...process.env, GCLOUD_PROJECT: project, FIRESTORE_EMULATOR_HOST: `127.0.0.1:${port}` },
    });
    test.on('error', reject); test.on('exit', code => resolveStatus(code ?? 1));
  });
  if (status !== 0) process.exitCode = status;
} finally { emulator.kill('SIGTERM'); }
