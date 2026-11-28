# Simulation Collision System

## Current collision model

The browser simulation uses a deterministic 2D ground-plane movement model for the rover and circular clearance envelopes for solid field hazards. The rendered Three.js meshes are visual representations; they are not yet rigid bodies in a 3D physics engine.

Solid obstacles currently include rocks and harvest crates. Mud patches affect traction but are not treated as solid collision geometry.

## Swept collision detection

Manual and assisted driving now check the complete rover movement segment for intersection with each solid obstacle's clearance circle. This replaces endpoint-only detection, which could miss a small obstacle when a rover moved from one side to the other in a single simulation step.

The clearance envelope is:

`rover clearance + obstacle radius`

The current rover ground-plane clearance radius is `0.165 m`. Obstacle radii are defined on each `FieldObstacle3D` instance.

Recovery behavior is intentional: if the rover is already overlapping an obstacle, movement that increases the distance from that obstacle is allowed; movement that reduces clearance is blocked.

## Safety and navigation distinction

- **Physical collision:** the swept movement path intersects the obstacle clearance envelope. Manual or assisted movement is rejected and the rover enters `OBSTACLE_HOLD`.
- **Proximity stop:** the simulated ToF sensor reports a configured near-field distance. This is a sensor response, not a physical collision, and it does not increment the physical collision counter.
- **Manual mode:** uses a 240 mm simulated ToF stop threshold when the ToF module is installed.
- **Assisted mode:** keeps operator steering but uses a 520 mm simulated ToF stop threshold when the ToF module is installed. If the module is absent, assisted mode falls back to physical collision checks and displays a missing-sensor notice.
- **Autonomous mode:** runs the mission controller and its sensor/planner obstacle handling; it is not the same control path as manual or assisted driving.
- **Autonomous obstacle handling:** the mission engine can hold or request a planned bypass according to the selected obstacle policy and available simulated sensors.

Do not present simulated ToF or collision events as real hardware telemetry.

## Validation checklist

Run these scenarios in the 3D field and record the selected field seed and rover starting pose:

1. Approach a small rock slowly from the front.
2. Approach a rock diagonally while steering.
3. Move quickly across a rock's diameter in one simulation step to check for tunnelling.
4. Touch a rock and reverse away to confirm recovery is possible.
5. Touch a rock and continue pushing toward it to confirm the rover remains blocked.
6. Drive parallel to a rock at just outside the clearance envelope.
7. Repeat with a harvest crate.
8. Place multiple obstacles close together and verify the first blocking obstacle is reported.
9. Compare low and high render frame rates.
10. Confirm a ToF proximity stop is reported separately from a physical collision.

## Known limitations

- This is a 2D ground-plane swept-circle collision model, not full 3D rigid-body physics.
- The rover is approximated by a circular footprint; wheel, chassis, and attachment geometry are not independently collidable.
- The collision response stops at the previous safe simulation pose rather than computing a physical contact impulse or sliding response.
- Autonomous bypass planning and manual physical collision checks are separate control paths and need their own regression coverage.
- The Three.js obstacle meshes do not yet expose wireframe collider overlays or contact normals.

## Next engineering steps

1. Add automated regression tests for the swept-circle geometry.
2. Add a collider debug layer showing rover and obstacle clearance envelopes.
3. Add saved/replayable collision scenarios.
4. Evaluate a 3D physics engine only if the project needs wheel-ground contact, slope dynamics, rolling, or rigid-body impulses. Keep the mission engine independent of the renderer when doing so.
