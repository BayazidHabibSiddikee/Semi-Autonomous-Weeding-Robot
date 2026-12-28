# MechaCore

The first Rust slice is a deterministic, fixed-step rover kernel for repeatable drive traces. It is dependency-free and builds as both an `rlib` and `cdylib`, so the same source can later ship as a native library or WebAssembly module for browser and Cloud Functions use.

`step` and `replay` consume SI-unit rover parameters and quantized throttle/steering input. The replay limit is 18,000 simulation ticks (five minutes at 60 Hz). `state_hash` includes runtime state using a versioned FNV-1a hash; callers must also persist `RUNTIME_VERSION` with any trace. The WebAssembly C ABI exports `mechacore_step`, `mechacore_runtime_version`, `mechacore_max_replay_steps`, `mechacore_fixed_step_seconds`, and `mechacore_state_hash`.

The kernel is an educational game model. Robot Studio's deployed snap-grid rover and Verified Field step through this runtime. Cloud Functions replay Verified Field inputs with the same WASM artifact before awarding game credit. The field engine handles obstacle contacts and crop interactions separately. The kernel does not model suspension, soil deformation, sensors, or calibrated motor curves and cannot validate real hardware.

Run `npm run mechacore:verify` from the project root to build the WebAssembly artifact, run native Rust tests, and exercise the shared JavaScript wrapper in Node. The same artifact is copied to `public/mechacore-v3.wasm` and `functions/lib/mechacore-v3.wasm`; Vite dev/build and Firebase Functions predeploy regenerate it.
