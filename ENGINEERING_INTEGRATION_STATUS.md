# Engineering Integration Status

## Available in this AgriFarma project

- A Three.js rover game and farm environment.
- A snap-grid robot builder with purchased components and staged part unlocks.
- Robot Studio's typed visual graph for wiring sensors, logic, and actuators.
- Deployed snap-grid bots use a fixed-step differential-drive game model with design mass, axle torque, wheel geometry, regional/soil resistance, estimated battery use, and field-derived obstacle/weed observations.
- Local design estimates and engineering tools already present in the source.
- Report import/export paths that associate external design information with a design revision.

These game and design tools are not a validated engineering simulator. The differential-drive model and local mass, torque, power, connectivity, physics, and autonomy values use catalog assumptions and must be presented as estimates unless a named external solver has actually run and returned a result for the exact design revision.

## External tools and future integration

The supplied archive does not include MechaSim or MechaLAB source code, a live ROS 2/Gazebo runtime, or an API contract for connecting to them. MechaCore is available as a limited Rust/WebAssembly differential-drive runtime for Robot Studio and Verified Field. It does not implement the full proposed engineering suite. Do not label an export, imported report, or local estimate as live MechaSim/MechaLAB/ROS 2/Gazebo verification.

To make a real integration, define a versioned exchange format carrying the design revision, coordinate and unit conventions, parts, joints, masses, actuators, sensors, and controller configuration. An external adapter should submit that exact revision to the selected tool, retain its run identity and solver version, and return status plus results. Stale or mismatched results should be marked clearly and never treated as validation for the current design.

## Repositories staged for review

Ten shallow upstream repositories are held under `~/.agents/skills/agrifarma-3d-toolkit/repos` as references. Only browser-compatible components should be considered for this React/Vite/Three.js runtime. Godot extensions and standalone native engines do not become compatible by being present locally. See the toolkit skill's `references/repository-fit.md` before choosing an integration.

## Rigid assembly lab update

A separate headless Rust/Rapier crate now runs bounded assembly experiments natively or in a browser WASM worker. The engineering UI imports the active design using approximate catalog boxes and inferred joints. See [Rigid assembly lab](docs/RIGID_ASSEMBLY_LAB.md). Full CAD joint definitions, calibrated wheel/soil models, electronics simulation and ROS 2 integration remain outstanding. The game replay remains on the existing differential-drive kernel.
