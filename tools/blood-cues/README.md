# Planting cue asset

Godot plays the committed WAV as a short interface cue. Blood is an optional
offline asset authoring tool; players do not need its compiler.

With Blood 0.0.25 installed, run from this directory:

    blood run -- "$PWD/../../godot-farm/assets/sounds/plant_mode.wav"

The standard library Python reference can regenerate the same cue without
Blood:

    python3 reference.py ../../godot-farm/assets/sounds/plant_mode.wav

The Blood compiler download could not be completed in the current environment;
the Blood source has not been compiled here. The committed WAV was rendered
with the Python reference.
