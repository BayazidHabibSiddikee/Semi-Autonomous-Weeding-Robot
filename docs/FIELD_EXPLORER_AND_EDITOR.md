# Field Explorer and Field Editor

## Miniature observer
- Enable **Become Tiny · Explore Field** in Field mode.
- Walk and turn with **W/A/S/D** or arrow keys.
- On narrow screens, use the on-screen directional pad.
- Select **Ride on Rover** or press **E** to mount the chassis observer perch; press E again or dismount to return to the plot.
- **Esc** exits observer mode and restores the engineering camera.

The observer uses a procedural miniature character with a basic gait cycle, a third-person follow camera, plot bounds, and simple circle-clearance checks against active field hazards. The ride point follows the rover transform and does not issue drive commands or bypass E-stop/collision logic. Ground contact is currently a flat plot-plane approximation; crop-bed foot placement and full character physics are not implemented.

## Field editor
- Select **Edit Field**, choose rock, crate, or mud, then click a location inside the active plot to place it.
- Choose **paint** and click the plot to paint a moisture patch using the current soil-moisture setting. Up to 48 brush marks are retained in the active environment.
- Hazard placement is bounded to the plot and rejects overlapping hazard footprints.
- Soil moisture changes the soil material tint/roughness and reduces simulated rover traction as moisture rises.
- Soil compaction contributes to the simplified rolling-traction factor.
- Clear, overcast, and rain presets adjust scene sky/fog atmosphere. Rainfall, puddle formation, water flow, and weather-driven soil simulation are not implemented.
- **Save environment** stores the current crop field, soil profile, weather preset, placed hazards, and painted soil patches in browser local storage. **Load saved** restores that single browser-local preset.

## Simulation boundaries
All values and behaviors are client-side simulation. Soil parameters are simplified educational inputs, not calibrated agronomic or terramechanics models. Saved environments are local to the browser and are not synced between devices or users.
