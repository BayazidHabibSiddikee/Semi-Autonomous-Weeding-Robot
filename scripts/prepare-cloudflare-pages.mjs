import { readFile, writeFile, readdir, stat, mkdir, rm } from 'node:fs/promises';
import { resolve, join, extname, relative } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { blake3 } from '@noble/hashes/blake3.js';

const root = resolve(process.argv[2] ?? 'dist');
const metadata = resolve(process.argv[3] ?? 'release-metadata');
const game = join(root, 'farm-game');
const original = await readFile(join(game, 'index.wasm'));
const compressed = gzipSync(original, { level: 9 });
if (!gunzipSync(compressed).equals(original)) throw Error('3D runtime compression mismatch');
const partSize = 1024 * 1024;
const count = Math.ceil(compressed.length / partSize);
for (let i = 0; i < count; i++) {
  await writeFile(join(game, 'index.wasm.part-' + String(i).padStart(2, '0')),
    compressed.subarray(i * partSize, (i + 1) * partSize));
}
const loader = (await readFile(new URL('./cloudflare-wasm-loader.js', import.meta.url), 'utf8'))
  .replace('__PARTS__', String(count)).replace('__SIZE__', String(original.length));
await writeFile(join(game, 'split-wasm-loader.js'), loader);
const htmlPath = join(game, 'index.html');
const html = await readFile(htmlPath, 'utf8');
if (!html.includes('<script src="index.js"></script>')) throw Error('Godot entry point changed');
await writeFile(htmlPath, html.replace('<script src="index.js"></script>',
  '<script src="split-wasm-loader.js"></script>\n\t\t<script src="index.js"></script>'));
await rm(join(game, 'index.wasm'));
await rm(join(root, 'assets/aistudio'), { recursive: true, force: true });

const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.wasm':'application/wasm', '.txt':'text/plain',
  '.xml':'application/xml', '.mp4':'video/mp4', '.ttf':'font/ttf', '.woff2':'font/woff2' };
const manifest = {};
const files = [];
async function walk(dir) {
  for (const name of (await readdir(dir)).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), info = await stat(path);
    if (info.isDirectory()) { await walk(path); continue; }
    if (name === '_headers') continue; // Pages consumes this as a deployment form field.
    if (info.size > 25 * 1024 * 1024) throw Error('Pages file exceeds 25 MiB: ' + path);
    const rel = '/' + relative(root, path).split('\\').join('/');
    const bytes = await readFile(path), extension = extname(path).slice(1).toLowerCase();
    const hash = Buffer.from(blake3(new TextEncoder().encode(bytes.toString('base64') + extension)))
      .toString('hex').slice(0, 32);
    manifest[rel] = hash;
    files.push({ path: rel, hash, size: info.size, contentType: types[extname(path).toLowerCase()] ?? 'application/octet-stream' });
  }
}
await walk(root);
await mkdir(metadata, { recursive: true });
await writeFile(join(metadata, 'pages-manifest.json'), JSON.stringify({ manifest, files }, null, 2));
console.log('Pages package:', files.length, 'files;', count, 'compressed 3D parts;', compressed.length, 'bytes');
