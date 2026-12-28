import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const bytes = await readFile(new URL('../../public/rigid-lab-v1.wasm',import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes,{});
const w = instance.exports;
function run(input) {
  const data = new TextEncoder().encode(JSON.stringify(input));
  const ptr = w.rigid_alloc(data.length);
  assert.ok(ptr);
  let packed;
  try { new Uint8Array(w.memory.buffer,ptr,data.length).set(data); packed=w.rigid_run(ptr,data.length); }
  finally { w.rigid_free(ptr,data.length); }
  const out = Number(packed & 0xffffffffn), len=Number(packed >> 32n);
  try { return JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer,out,len))); }
  finally { w.rigid_free(out,len); }
}
const fixture = () => ({ cellSizeM:0.2,slopeDeg:0,friction:0.7,impulseNs:0,motorRadS:0,
  parts:[{id:'core',cell:[0,0,0],sizeM:[0.2,0.2,0.2],massKg:2,joint:'fixed',motorTorqueNm:0},
    {id:'arm',cell:[1,0,0],sizeM:[0.2,0.2,0.2],massKg:1,joint:'hinge',motorTorqueNm:0}] });
test('WASM returns real poses and releases reusable buffers',() => {
  const a=run(fixture()), b=run(fixture());
  assert.equal(a.engine,'Rapier 0.36.1');
  assert.equal(a.frames.length,31);
  assert.equal(a.jointCount,1);
  assert.ok(Number.isFinite(a.maxAnchorErrorM));
  assert.ok(Number.isFinite(a.horizontalComDisplacementM));
  assert.deepEqual(a,b);
  assert.ok(a.frames[30].parts[0].position[1] < a.frames[0].parts[0].position[1]);
});
test('WASM validates disconnected assemblies',() => {
  const e=fixture(); e.parts[1].cell=[4,0,0];
  assert.match(run(e).error,/Connect every part/);
});
