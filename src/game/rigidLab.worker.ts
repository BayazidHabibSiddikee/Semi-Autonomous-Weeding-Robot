import type { RigidExperiment } from './rigidLab';
type Exports = {
  memory: WebAssembly.Memory;
  rigid_alloc: (length: number) => number;
  rigid_free: (ptr: number, length: number) => void;
  rigid_run: (ptr: number, length: number) => bigint;
};
let modulePromise: Promise<Exports> | undefined;
function loadModule() {
  if (!modulePromise) modulePromise = (async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}rigid-lab-v1.wasm`);
    if (!response.ok) throw new Error('Could not load the rigid-body runtime.');
    const result = await WebAssembly.instantiate(await response.arrayBuffer(), {});
    return result.instance.exports as unknown as Exports;
  })().catch(error => { modulePromise = undefined; throw error; });
  return modulePromise;
}
const worker = self as unknown as { onmessage: (event: MessageEvent<RigidExperiment>) => void; postMessage: (value: unknown) => void };
worker.onmessage = async (event) => {
  try {
    const wasm = await loadModule();
    const bytes = new TextEncoder().encode(JSON.stringify(event.data));
    const ptr = wasm.rigid_alloc(bytes.length);
    if (!ptr) throw new Error('Experiment exceeds the input limit.');
    let packed: bigint;
    try {
      new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
      packed = wasm.rigid_run(ptr, bytes.length);
    } finally { wasm.rigid_free(ptr, bytes.length); }
    const resultPtr = Number(packed & 0xffffffffn);
    const length = Number(packed >> 32n);
    if (!resultPtr || !length || length > 4_000_000) throw new Error('Invalid runtime response.');
    let report: unknown;
    try { report = JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, resultPtr, length))); }
    finally { wasm.rigid_free(resultPtr, length); }
    worker.postMessage({ report });
  } catch (error) { worker.postMessage({ error:error instanceof Error ? error.message : 'Simulation failed.' }); }
};
