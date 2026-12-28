import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync('cargo', ['build','--locked','--manifest-path','mechacore/rigid-lab/Cargo.toml',
  '--release','--target','wasm32-unknown-unknown'], { cwd:root, stdio:'inherit' });
copyFileSync(new URL('../mechacore/rigid-lab/target/wasm32-unknown-unknown/release/agrifarma_rigid_lab.wasm', import.meta.url),
  new URL('../public/rigid-lab-v1.wasm', import.meta.url));
