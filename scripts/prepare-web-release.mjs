import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

// Run from the project root. This command never deploys or builds Android.
const root = resolve(import.meta.dirname, '..');
const env = { ...process.env };
env.NODE_OPTIONS ??= '--max-old-space-size=1152';

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root, env, stdio: 'inherit',
    shell: process.platform === 'win32' && command === 'npm',
  });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, ['scripts/release-preflight.mjs']);
run('npm', ['run', 'build']);
run(process.execPath, ['scripts/check-hosting-artifact.mjs', 'dist']);
console.log('Web release artifact prepared in dist. Nothing was deployed.');
