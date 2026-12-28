# MechaCore deterministic rover replay kernel: implementation

**Updated:** 2026-12-21 · [Design](design.md) · [Testing](testing.md)

## Approach

MechaCore is a dependency-free Rust crate that compiles as a native library or WebAssembly `cdylib`. The pure Rust `step` and `replay` APIs model fixed-tick differential-drive movement; a C ABI and shared JavaScript wrapper expose stepping, state hashing, runtime version, fixed-step duration, and replay limit. App startup waits for the WASM runtime before exposing the simulator. Robot Studio's deployed snap-grid rover and Verified Field use this kernel. The Firebase callable replays Verified Field motion with the same WASM artifact. Other field modes retain their existing simulation.

## Code map

| File / module | Role in this feature |
|---|---|
| `mechacore/src/lib.rs` | SI-unit parameter validation, fixed 60 Hz dynamics, replay, FNV-1a state hash, C ABI exports, and unit tests |
| `mechacore/wasm.mjs` / `wasm.d.mts` | Shared browser/Node WebAssembly memory adapter and typed API |
| `mechacore/wasm.check.mjs` | Node checks for replay determinism, invalid input, and replay limit |
| `mechacore/examples/replay_fixture.rs` | Prints the shared 600-tick native parity fixture |
| `mechacore/Cargo.toml` | Rust package metadata and release build settings |
| `scripts/build-mechacore.mjs` | Builds the optimized module and copies one artifact to web and Functions paths |
| `src/App.tsx` | Loads MechaCore and fleet simulation together before enabling game tabs |
| `src/game/snapGridRoverDynamics.ts` | Loads the versioned artifact and adapts Robot Studio rover state and power reporting to MechaCore |
| `src/components/Rover3DGame.tsx` | Supplies built rover parameters and uses MechaCore mechanical/tool energy for deployed rover battery draw |
| `mechacore/README.md` | Build command, current limitations, and intended consumers |

## Data and config

- `FIXED_STEP_S` = 1/60 s; `FIXED_STEP_NS` = 16,666,667 ns for trace tick metadata.
- `MAX_REPLAY_STEPS` = 18,000 fixed ticks.
- `RUNTIME_VERSION` = 3.
- Persistence: none. The runtime accepts state and input slices from its caller.
- The generated WebAssembly artifact is copied to `public/mechacore-v3.wasm` and `functions/lib/mechacore-v3.wasm`; root dev/build and Functions predeploy regenerate both from the same Rust source.

## Deviations from design

- Verified Field uses MechaCore for motion and battery accounting. The TypeScript field engine still handles crops, tools and obstacle contacts. Other field modes retain their existing motion model.
- The browser and cloud replay use the same fixed-step WASM kernel. Verified Field advances three physics ticks per input interval.
- Field contacts and objective verification are handled by the shared field engine and cloud replay. The Rust kernel does not yet include general rigid-body collision.

## Risks and TODO

- Run the parity fixture in an actual browser and verify the deployed rover's control, collision, and battery behavior on target devices.
- Port the remaining local field modes before claiming one runtime for the complete game.
- Add validated rigid-body collision, joints, actuators, sensor models, and calibrated terrain behavior as separately versioned modules.
