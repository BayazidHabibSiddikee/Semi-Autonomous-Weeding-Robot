# Rigid assembly lab

Open Engineering Lab, then Rigid assembly. The lab loads the active saved Robot Studio design. Set slope, friction, a forward impulse and axle motor speed, then run the experiment. Play or scrub the 3-second trajectory and export the settings and sampled poses as JSON.

The browser runs a Rust/Rapier simulation in a WebAssembly worker. The same crate can run natively. It uses a 60 Hz fixed step, gravity, collision contacts, fixed and revolute joints, and catalog masses. The report includes center-of-mass displacement and the maximum separation of paired joint anchors over the simulation. The impulse is applied to the first part, normally the chassis core, at one second. A zero motor speed requests a stopped motor where torque is available.

## Model boundaries

Parts are approximated by catalog-sized boxes. The adapter connects face-adjacent cells with a spanning tree and infers joint type from the child part. Powered axle housings are fixed to their inferred parent. Axle direction follows the part's quarter-turn rotation. Hinge presets, detailed tire geometry, closed kinematic loops, soil deformation, electronics and hardware-specific motor curves are not modeled. The slope is represented in ground-local coordinates through gravity components. Results are educational estimates and require calibration against measured hardware before engineering use.

This lab is separate from the existing differential-drive game replay. It does not award coins, authorize cloud progression or change the Verified Field solver. The same native crate can be embedded by other tools through its Rust API, while browser integrations can use the bounded JSON WebAssembly interface.

## Verification and build

Run `npm run rigid-lab:verify` to build the WASM artifact and run native and WASM checks. The build requires Rust with the `wasm32-unknown-unknown` target. Run `npm run test:rigid-lab-browser` with Chromium installed to exercise the actual worker and playback. The normal development and production build scripts also build the artifact.

Native tests cover falling contact, slope motion, impulse response, motor response and invalid assemblies. WASM tests verify deterministic repeat runs and input rejection. Browser testing uses the real WASM module. Before hardware use, compare traces with measured parts and independently review joint definitions and contact parameters.
