# MechaCore deterministic rover replay kernel: testing

**Updated:** 2026-12-21 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria

- [x] A shared 600-tick drive/tool trace produces state hash `5b54474c4823782a` in native Rust and WebAssembly. *(Rust unit test `replay_is_deterministic_for_the_same_trace`; Node test `WASM runtime replays a drive trace deterministically`)*
- [x] Differential steering produces non-zero heading and lateral position. *(Rust unit test `differential_steering_changes_heading_and_position`)*
- [x] Invalid mass and a trace beyond the configured maximum return errors. *(Rust unit test `trace_limit_and_invalid_physics_are_rejected`)*
- [x] The crate compiles to optimized `wasm32-unknown-unknown`, and Node can instantiate the artifact, call the C ABI step and state hash, and observe tick advancement plus battery draw. *(2026-12-21 Node WebAssembly ABI check)*
- [x] The shared JavaScript adapter replays a 600-tick mixed drive/tool trace deterministically. *(mechacore/wasm.check.mjs › `WASM runtime replays a drive trace deterministically`)*
- [x] The WebAssembly adapter rejects out-of-range controls and invalid mass. *(mechacore/wasm.check.mjs › `WASM runtime rejects invalid controls and physical parameters`)*
- [x] The WebAssembly adapter rejects a trace of 18,001 ticks. *(mechacore/wasm.check.mjs › `WASM runtime enforces its replay limit before simulation`)*
- [x] App startup awaits MechaCore initialization, and the Robot Studio deployed snap-grid rover routes its fixed ticks through the WASM runtime. *(src/App.tsx, src/game/snapGridRoverDynamics.ts, production build)*
- [ ] Browser and Node runs return identical state hashes for shared fixtures. *(not proven: browser execution was unavailable; Node WebAssembly matches the native fixture)*
- [ ] Main field mission simulation and server mission replay use MechaCore. *(not proven: neither path is integrated)*
- [ ] Physical accuracy is calibrated against measured rover data. *(not proven: no calibration data or hardware comparison)*

## Playtest checks

1. After browser integration, replay a saved drive trace on the same device and on the server; compare version and state hash before any reward is accepted.
2. Compare acceleration, turning, traction loss, and energy draw against measured hardware before presenting any output as an engineering validation.

## History

- 2026-12-21: acceptance criteria added with native and WebAssembly build evidence.
