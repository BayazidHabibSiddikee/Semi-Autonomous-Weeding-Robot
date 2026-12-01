# Agricultural Robotics Game — Product & Development Roadmap

> Status: Planning document. This roadmap describes a proposed game direction; it does not claim that the planned gameplay systems are implemented.
>
> Working concept: an agricultural robotics engineering game in which players operate a farm, design and assemble robots, program them, develop and evaluate real AI models, and coordinate a multi-robot fleet.

## 1. Product vision

Turn the existing agricultural field / Three.js prototype into an accessible game that teaches engineering through practical missions.

The player begins as a farmer facing operational problems (weeds, soil uncertainty, crop damage from animals, and eventually large-farm coordination). Instead of buying finished machines, the player visits a workshop, assembles robots from components, programs their behavior, tests them, and deploys them.

The long-term learning path should cover:

- Mechanical design: chassis, wheel choice, torque, traction, payload, mounting and mechanisms.
- Electronics: sensors, motor drivers, microcontrollers, power distribution and communication.
- Programming: visual blocks first, then text-based programming and debugging.
- Robotics: kinematics, localization, path planning, obstacle handling, control loops and safety.
- AI: dataset collection, annotation, real model training/fine-tuning, evaluation and deployment decisions.
- Networking: telemetry, fleet communication, packet loss, latency, coverage and coordination.
- Systems engineering: requirements, testing, fault diagnosis, trade-offs and mission planning.

The game is educational, but should remain enjoyable without requiring prior engineering knowledge.

## 2. Product boundaries and integration principles

### The game owns

- Farm world, crops, weeds, animals, weather, resources and mission progression.
- Robot assembly gameplay, mounting constraints and robot configuration.
- Robot motion, environment interaction, path planning and mission execution.
- Visual programming experience and game-side behavior execution.
- Fleet control room, mission assignment, status display and scoring.
- Evaluation of imported AI prediction results against game ground truth.

### External engineering tools own their engineering domains

The game should integrate with specialist tools rather than reimplement every engineering application.

- **RoboSim**: simulation/design workflows and engineering verification where supported.
- **RoboCAD (future product)**: intended broader mechanical CAD, PCB/electronics and fluid-power design environment.
- **KiCad or other PCB tools**: may be used by players for board design.
- **External ML tools**: train and fine-tune actual models outside the game when desired.

For the planned PCB workflow, the player imports a GLB for visual placement in the robot. The corresponding design is verified by RoboSim/RoboCAD through its own project and verification workflow. The game trusts a valid, version-matched verification result; it must not pretend that GLB geometry alone proves electrical correctness. The game only checks game-specific compatibility such as dimensions, mounting, supported interfaces and robot configuration.

### Real AI model workflow

The game does not need to execute heavy neural networks. Players may train real models externally and provide prediction/evaluation outputs in a documented interchange format. The game compares predictions with its held-out ground-truth dataset and calculates supported metrics.

Keep separate:
1. Model-reported metrics.
2. Metrics independently recomputed by the game from predictions and ground truth.
3. Hardware benchmark evidence measured on actual hardware.
4. Simulated hardware estimates.

Never label self-reported FPS or latency as independently verified. The game can evaluate precision, recall, F1, confusion matrix, IoU/mAP where applicable, false positives/negatives, and inference latency/FPS when valid timing evidence is supplied.

## 3. Core gameplay loop

1. Discover a farm problem through a mission.
2. Inspect the field and collect evidence.
3. Visit the workshop and choose a robot role.
4. Assemble a robot from compatible components.
5. Program its behavior using visual blocks or an advanced text interface.
6. Test it in a safe workshop / test-field environment.
7. Diagnose failures and improve the design or program.
8. Deploy it to the farm and assign a mission.
9. Monitor results from the control room.
10. Unlock harder engineering problems and expand the farm/fleet.

The first complete loop should be fun and understandable before the project adds advanced engineering depth.

## 4. Mission and learning progression

### Mission 0 — Learn the farm
- Explore the field, workshop and control room.
- Identify crop rows, paths, boundaries, charging location and basic farm resources.
- Learn the difference between a robot, a mission and a program.

### Mission 1 — First weeding rover
- Assemble a basic differential-drive rover.
- Configure chassis, wheels, motors, battery and a weed-removal attachment.
- Use a simple visual program: start, follow row, detect target, stop safely, perform treatment, continue.
- Test row following and safe stopping before deployment.

**Learning:** torque/speed trade-offs, differential drive, sensor-actuator logic, state machines and safety.

### Mission 2 — Better weed perception
- Collect farm-camera images with varied lighting, viewpoints, crop stages and backgrounds.
- Label weed/crop/other classes.
- Import real model predictions from an external training workflow.
- Evaluate on a held-out test set; inspect false positives and false negatives.
- Compare model quality with processing speed and the robot's compute budget.

**Learning:** dataset quality, annotation, train/validation/test separation, precision, recall, F1, mAP/IoU where relevant, latency and FPS.

### Mission 3 — Soil survey robot
- Add soil sensors and a sampling mission.
- Traverse a defined survey pattern and record measurements.
- Build a spatial soil map and identify low-moisture or unusual regions.

**Learning:** sensor calibration, sampling strategy, measurement noise, interpolation and data visualization.

### Mission 4 — Crop protection / security robot
- Detect mice or other specified crop-damaging animals.
- Build a labelled dataset and evaluate a real recognition model using the same model interchange and validation framework.
- Add safe deterrence actions (lights, sound or alerts), not harmful autonomous attacks.
- Distinguish detection confidence from a confirmed animal event.

**Learning:** classification/detection, class imbalance, false alarms, precision/recall trade-offs and responsible automation.

### Mission 5 — Fleet operations
- Deploy multiple specialist robots.
- Assign non-conflicting missions from the control room.
- Share telemetry and selected observations.
- Monitor battery, communication quality, mission progress and faults.
- Handle lost communication without unsafe behavior.

**Learning:** distributed systems, communication protocols, task allocation, fleet supervision and fail-safe behavior.

### Mission 6 — Large-farm operations
- Expand the farm and introduce longer routes, varied terrain and changing conditions.
- Coordinate charging, work zones, path reservations and mission priorities.
- Diagnose hardware faults, blocked routes, sensor failures and poor model performance.

**Learning:** systems integration, planning, reliability, optimization and engineering trade-offs.

## 5. Path planning and navigation roadmap

Path planning must be developed as a dedicated subsystem, not a hard-coded movement animation. Separate global route planning, local obstacle avoidance, path tracking and safety supervision.

### Navigation architecture

- **World model:** farm boundary, crop rows, headlands, paths, no-go zones, obstacles, terrain cost, charging stations and work areas.
- **Robot state:** pose, velocity, footprint, localization confidence, payload, battery and current mission.
- **Global planner:** computes a route or coverage plan from start to goal / work region.
- **Local planner:** adapts motion around dynamic obstacles and temporary blockages.
- **Controller:** tracks the selected path using bounded velocity/steering commands.
- **Safety supervisor:** enforces boundary limits, collision margins, speed limits, E-stop and stop-on-uncertainty rules.
- **Mission manager:** checkpoints, pause/resume, recovery and task completion.

Global planning and local control must not bypass the existing hardware safety architecture. On physical hardware, the ESP32 E-stop/watchdog and local safety interlocks remain authoritative.

### Path-planning phases

#### P0 — Formalize the navigation world
- Define one coordinate convention and units for the farm world.
- Represent the field perimeter, crop rows, headlands, lanes, obstacles, no-go areas and charging points as structured world data.
- Define robot footprint and configurable safety clearance.
- Separate static map data from dynamic obstacle observations.
- Add deterministic test maps and a debug visualization of routes, costs and collision margins.

**Acceptance:** coordinates and units are documented; robot footprint and boundaries are used consistently; test maps can be loaded reproducibly.

#### P1 — Reliable row coverage
- Build a coverage planner for parallel crop rows and headland turns.
- Support row ordering, entry/exit points, skipped rows and partial completion.
- Preserve the existing serpentine coverage behavior as a baseline where appropriate.
- Add coverage accounting so the planner can identify completed, skipped and remaining work.

**Acceptance:** a robot covers a defined row set without leaving the allowed field polygon; no row is silently marked complete before its coverage condition is met.

#### P2 — Global route planning
- Convert traversable farm space into a grid or graph representation.
- Implement A* as the first explainable global planner.
- Include terrain, crop-damage risk, slope/rough-ground penalties, restricted areas and robot clearance in traversal cost.
- Compare planned path length and cost against a simple baseline.
- Keep planner resolution configurable to balance detail and CPU usage.

**Acceptance:** deterministic maps produce valid paths; paths do not cross obstacles, crop-protection zones or boundaries; unreachable goals return an explicit failure.

#### P3 — Local obstacle handling
- Add a local obstacle layer from simulated sensors and dynamic objects.
- Start with a conservative local planner (e.g. dynamic window / velocity sampling or a bounded waypoint detour approach).
- Replan when the path is blocked or the local costmap changes.
- Avoid oscillation, repeated dead ends and unsafe blind detours.
- If a safe path cannot be found, stop and request operator intervention.

**Acceptance:** static and moving obstacles are handled in test scenarios; collision margin is respected; blocked routes lead to safe stop/replan rather than uncontrolled motion.

#### P4 — Path tracking and localization
- Track global paths using a suitable controller such as pure pursuit for differential-drive / Ackermann-compatible configurations, with speed limits based on curvature and conditions.
- Keep low-level wheel control separate from path planning.
- Model localization error and sensor noise in simulation.
- Add recovery behavior for localization uncertainty, slip and missed waypoints.
- Compare simulated path tracking with the existing encoder/IMU navigation stack.

**Acceptance:** cross-track error, heading error, overshoot and completion rate are measured over repeatable routes; loss of localization causes a safe hold.

#### P5 — Multi-robot planning
- Add robot footprints, time-aware reservations or work-zone locks to prevent conflicting routes.
- Plan around other robots as dynamic obstacles.
- Prioritize missions and handle charging / low-battery return.
- Add deadlock detection and a safe yield / wait policy before attempting complex optimization.
- Keep communication loss behavior local and safe.

**Acceptance:** repeatable scenarios with several robots complete without collisions or permanent deadlocks; robots can wait, yield, replan and recover from a disconnected peer.

#### P6 — Robustness and performance
- Test varying map resolution, farm size, obstacle density, robot count and sensor noise.
- Record planning time, route cost, distance, coverage, collision count, boundary violations, replans and mission completion.
- Profile CPU and memory on modest PCs.
- Add deterministic seeded scenarios for regression testing.
- Do not claim real-world safety from simulation results alone.

**Acceptance:** documented performance budgets and regression thresholds exist; known failure modes and limitations are visible to the player.

### Planning algorithms: implementation order

1. Row-coverage / boustrophedon-style coverage for crop fields.
2. A* global path planning on a farm costmap.
3. Conservative local obstacle avoidance and replanning.
4. Pure-pursuit or equivalent path tracking.
5. Multi-robot reservations, yielding and deadlock recovery.
6. Later research options: Hybrid A*, D* Lite, RRT* or model-predictive control only when a concrete gameplay need justifies them.

Do not start with a complex algorithm collection. Each algorithm must solve a demonstrated problem and have tests and visible diagnostics.

## 6. AI dataset and evaluation subsystem

Build one reusable pipeline for weed detection, animal recognition and future crop-health models.

### Dataset workflow
- Capture or select images from the simulated farm.
- Store labels, class definitions, image provenance and scenario metadata.
- Split train/validation/test sets without leakage.
- Include environmental variation (lighting, weather, viewpoint, growth stage and occlusion).
- Keep the test set hidden from the training workflow where practical.

### Prediction interchange
Define a versioned format containing:
- Dataset and image identifiers.
- Model identifier, version and class map.
- Prediction class, confidence and bounding box (for detection tasks).
- Ground-truth references or a separate game-controlled label source.
- Runtime/hardware metadata and per-image timing evidence where available.

The game should recompute metrics from predictions and its ground truth. It should reject malformed, unknown-image, mismatched-class or duplicate records. A model's weights do not need to be loaded by the game.

### Hardware progression
Raspberry Pi 4B, Pi 5 and supported accelerator profiles can be progression choices. Distinguish measured benchmark evidence from simulated estimates. Hardware upgrades should introduce trade-offs involving cost, power, cooling, memory, compatibility and speed.

## 7. Robot workshop and component system

Start with a small, coherent component catalog:
- Chassis and mounting points.
- Differential-drive motors, wheels and tracks.
- Battery and power distribution.
- MCU / compute module profiles.
- Camera, ultrasonic/ToF, IMU, encoder and soil sensors.
- Motor driver and communication module.
- Task-specific tools: weed cutter, soil probe and non-harmful animal deterrents.

Each component should expose explicit capabilities, dimensions, mass, power demand, interfaces and limitations. Use data-driven component definitions rather than hard-coding every robot type.

Visual assembly and functional compatibility are separate checks. A component that looks mounted must not automatically be considered electrically connected.

## 8. Visual programming and advanced code

- Provide beginner-friendly blocks: sensor read, condition, loop, move, turn, stop, detect, send/receive message, return to base and emergency stop.
- Compile blocks into a shared behavior representation / runtime.
- Add advanced text programming only after the block runtime and safety boundaries are stable.
- Keep game scripting sandboxed; never execute untrusted user code in the main game process.
- Safety-critical stop and boundary logic must remain outside player-overridable mission code.

## 9. Fleet control room and communications

Reuse the existing fleet radio prototype as a starting point, but label simulated capabilities honestly.

Planned progression:
1. Fleet status and mission assignment.
2. Simulated telemetry, latency, jitter, packet loss and range.
3. Robot-to-robot messages and shared observations.
4. Multi-hop routing simulation with hop limits, duplicate suppression, route expiry and recovery.
5. Gateway loss and network partition scenarios.
6. Physical radio integration only after separate hardware and regulatory validation.

LoRa should be used for low-rate telemetry and events, not continuous video or a high-rate teleoperation control loop. The current experimental implementation is not yet a true dynamic mesh network.

## 10. Delivery phases and scope control

This project must fit alongside the developer's other active projects and coursework. Prefer small, reviewable milestones and avoid parallelizing every subsystem.

| Release stage | Deliverable | Exit condition |
|---|---|---|
| G0 — Design freeze | Game concept, architecture, coordinate conventions, mission 1 specification | Scope and first playable loop agreed |
| G1 — Playable foundation | Farm world, workshop entry, one assembled rover, basic mission | Player can build, test and deploy one rover |
| G2 — Navigation foundation | Row coverage, A*, route display, safe obstacle stop/replan | Repeatable route tests pass |
| G3 — Programming | Visual blocks, shared behavior runtime, debug tools | Player program controls the rover in the test field |
| G4 — AI laboratory | Dataset labels, prediction import, ground-truth evaluation | Real external predictions can be evaluated reproducibly |
| G5 — Specialist robots | Soil survey and security missions | Two additional robot roles work end-to-end |
| G6 — Fleet operations | Control room, multi-robot missions, communication simulation | Several robots can complete coordinated tasks safely |
| G7 — Educational polish | Lessons, engineering notebook, tutorials, accessibility and save system | New player can complete the learning path without developer assistance |
| G8 — Release candidate | Performance, QA, packaging, store materials and user testing | Stable demo validated on target minimum PC |

### Work-in-progress limit

- Keep only **one major game milestone active** at a time.
- Put new ideas into the backlog instead of expanding the current milestone.
- Prefer documentation, interfaces and small vertical slices before large rewrites.
- Reuse existing project systems only after inspecting and testing them.
- Do not start RoboCAD's full CAD/PCB/Fluid Power scope inside this game repository.

## 11. Performance strategy for modest development PCs

- Use chunked terrain and level-of-detail for the large farm.
- Separate rendering, physics, sensor updates, AI result ingestion and fleet telemetry rates.
- Do not render every robot camera continuously; generate observations on demand or at mission-specific rates.
- Use simplified collision geometry and bounded simulation substeps.
- Run model training outside the game.
- Import predictions and timing records instead of executing multiple neural networks in the game.
- Make robot count, sensor update frequency, map resolution and visual quality configurable.
- Profile before adding complexity; provide a low-spec preset.

## 12. Safety, honesty and scope rules

- Simulation success is not proof of physical robot safety.
- The physical rover's E-stop, watchdog, boundary guard and local interlocks remain authoritative.
- Unknown obstacle or invalid safety sensor readings must result in a safe stop, not a blind autonomous dodge.
- The game must distinguish real benchmark measurements from simulated estimates.
- The game must distinguish model-reported metrics from independently recomputed metrics.
- A GLB is a visual asset, not an electrical design or proof of PCB correctness.
- A RoboSim/RoboCAD verification result must be tied to the exact project revision and imported asset revision.
- Do not advertise true mesh routing, real RF behavior, certified PCB verification or hardware compatibility until implemented and tested.

## 13. Immediate next actions

1. Keep the existing Three.js field and fleet panel stable; do not rewrite them as part of the game concept change.
2. Create a separate game design branch and a minimal playable-mission issue list.
3. Inspect the current farm scene and identify reusable assets, world coordinates, controls and performance bottlenecks.
4. Define the first mission and a data-driven robot/component schema.
5. Implement a small test-field coverage planner and route visualization before expanding the world.
6. Add automated tests for field boundaries, obstacle clearance, unreachable goals and deterministic route generation.
7. Only then connect the planner to the rover movement controller.

## 14. Definition of a successful first demo

A new player can:
- Explore a farm and discover a weed problem.
- Enter a workshop and assemble a basic rover.
- Connect a small set of components.
- Program a simple row-following / weed-removal behavior.
- Test the robot in a safe test area.
- Deploy it to a field with visible planned coverage.
- Observe obstacles causing safe replanning or stopping.
- Complete the mission and see an engineering report explaining what worked and why.

The first demo does not require a huge open world, dozens of robots, full PCB import, live model training, dynamic mesh networking or every advanced path-planning algorithm. Those are later milestones.
