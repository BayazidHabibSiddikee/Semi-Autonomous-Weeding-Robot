# Miniature Field Explorer

The Field Explorer is a simulation-only observer viewpoint in the Three.js field scene.

## Controls
- Select **Become Tiny · Explore Field** while in Field mode.
- Use **W/A/S/D** or arrow keys to walk and turn around the crop plot.
- Select **Ride on Rover** or press **E** to mount the observer perch.
- Press **E** again or choose **Dismount Rover** to return to the ground.
- Select **Exit Field Explorer** or press **Esc** to return to the engineering camera.

## Model and safety boundaries
- The observer is a procedural, miniature visual character scaled to the scene's metre-based world.
- Walking is bounded to the current plot footprint; this first iteration does not yet implement footstep animation, plant/obstacle contact physics, or mobile joystick controls.
- The ride position is a fixed local offset on the rover chassis, so it follows rover translation and heading without changing the rover's mission controller.
- The observer does not issue drive commands, change autonomy mode, or override E-stop/collision behavior.
- This is a client-side visual simulation, not a physical human-scale or passenger-safety model.
