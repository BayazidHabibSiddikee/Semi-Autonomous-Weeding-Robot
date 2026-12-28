import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artifact = resolve(projectRoot, 'mechacore/target/wasm32-unknown-unknown/release/mechacore.wasm');
const destinations = [
  resolve(projectRoot, 'public/mechacore-v3.wasm'),
  resolve(projectRoot, 'functions/lib/mechacore-v3.wasm'),
];

execFileSync('cargo', [
  'build', '--manifest-path', resolve(projectRoot, 'mechacore/Cargo.toml'),
  '--release', '--target', 'wasm32-unknown-unknown',
], { cwd: projectRoot, stdio: 'inherit' });

for (const destination of destinations) {
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(artifact, destination);
}
for (const staleArtifact of [
  resolve(projectRoot, 'public/mechacore-v2.wasm'),
  resolve(projectRoot, 'functions/lib/mechacore-v2.wasm'),
  resolve(projectRoot, 'public/mechacore-v1.wasm'),
  resolve(projectRoot, 'functions/lib/mechacore-v1.wasm'),
]) rmSync(staleArtifact, { force: true });
console.log('MechaCore v3 WebAssembly copied to public/ and functions/lib/.');
