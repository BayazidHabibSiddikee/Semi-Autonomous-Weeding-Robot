# MechaCore deterministic rover replay kernel

**Status:** in progress · **Updated:** 2026-12-21 · [Game roadmap](../../AGRICULTURAL_ROBOTICS_GAME_ROADMAP.md) · [Implementation](implementation.md) · [Testing](testing.md)

MechaCore is the shared, deterministic simulation base for AgriFarma and the future MechaCAD, MechaLab, and MechaSim tools. The initial slice gives builders and farm players repeatable differential-drive rover motion, so a design can be tested consistently and a recorded input trace can later be replayed by the server. This serves the engineering-learning pillar. Results are gameplay estimates until models are calibrated against measured hardware.

## Rules

1. The runtime consumes SI-unit rover parameters and quantized signed throttle/steering inputs.
2. Each update advances exactly one fixed simulation tick; variable render time must be handled by the caller.
3. Wheel torque is limited by motor speed and soil traction; slope and rolling resistance affect motion, while tool and drivetrain load draw battery energy.
4. Replaying the same initial state, parameters, runtime version, and ordered inputs produces the same state and state hash on supported runtimes.
5. A replay longer than the maximum trace is rejected; malformed physical parameters and non-finite initial state are rejected.
6. The current kernel does not claim calibrated engineering accuracy and does not yet simulate suspension, chassis collisions, soil deformation, sensor outputs, weed interactions, or field mission success.

## Numbers

| Name | Value | Unit | What to watch in playtests |
|---|---:|---|---|
| Fixed simulation rate | 60 | Hz | Stability and speed on target devices |
| Maximum replay length | 18,000 | ticks (5 min at 60 Hz) | Trace size and server replay cost |
| Runtime version | 2 | version | Browser/server compatibility |
| State hash | 64-bit FNV-1a | bits | Cross-runtime replay equality |

## Edge cases

- Reject invalid mass, dimensions, torque, speed, battery capacity, non-finite input parameters, and initial battery outside capacity.
- Tick overflow returns an error; energy draw cannot make battery negative.
- Runtime version must be stored with traces; traces from another version cannot be silently replayed by a different algorithm.

## History

- 2026-12-21: initial deterministic differential-drive kernel and C ABI added; browser/backend integration remains pending.
- 2026-12-21: Robot Studio custom rover switched to the shared WebAssembly kernel; ABI version bumped for added tool power, mechanical power, step-rate, and replay-limit values.
