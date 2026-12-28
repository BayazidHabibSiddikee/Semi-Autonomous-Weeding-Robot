# AgriFarma material field

This separate Godot 4.7 scene explores soil, crops, wood, and metal for the
existing web game. Open project.godot in Godot and run the scene. The water
and dry buttons change the soil's visual appearance. The scene uses small
generated soil and grass albedo textures, a single light and an orthographic camera.
The image was created for this project. The prototype has not yet been
checked for seamless tiling or calibrated against field samples.

The Blood program generates soil_response.json, a 101-entry table read by
the Godot scene. GDScript falls back to a matching visual approximation if
the table is unavailable. The table is a build-time connection and does not
require the Blood runtime in the game. This study is not yet connected to the
Rust runtime or the existing web and Android games.

To regenerate the table with Blood 0.0.25, run blood build main -o <binary>
from the blood directory, then run the binary with its output redirected to
godot-farm/soil_response.json. Run blood test material_model.blood, blood
check material_model.blood and blood lint material_model.blood after edits. No real-world soil behavior has been
validated. The plant shapes and textures are procedural placeholders, and the
soil moisture control is a visual demonstration rather than sensor input.

The Blood code is intended for the pre-alpha 0.0.25 compiler. Before adopting
it in a released game, verify the compiler and an appropriate interoperability
path, and benchmark the memory and web export impact.

Check the scene with Godot 4.7 using godot --headless --path godot-farm --script res://tests/material_response.gd after importing the project.
