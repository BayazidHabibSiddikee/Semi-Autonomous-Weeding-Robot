"""Compile the Blood balance models and refresh the Godot data files."""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
BLOOD = os.environ.get("BLOOD_BIN", "blood")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-generated", action="store_true",
                        help="report stale generated data without modifying it")
    args = parser.parse_args()
    generated = {}
    with tempfile.TemporaryDirectory(prefix="agrifarma-blood-") as temporary:
        for source, folder, destination in (
            ("material_model.blood", PROJECT / "blood", "soil_response.json"),
            ("orchard_material.blood", PROJECT / "blood/orchard", "orchard_material.json"),
            ("rules.blood", PROJECT / "blood/economy", "farm_rules.json"),
            ("motion.blood", PROJECT / "blood/motion", "crop_motion.json"),
            ("vegetation.blood", PROJECT / "blood/vegetation", "vegetation_material.json"),
            ("crops.blood", PROJECT / "blood/crops", "crop_materials.json"),
            ("finish.blood", PROJECT / "blood/equipment", "equipment_finishes.json"),
            ("surface.blood", PROJECT / "blood/mineral", "mineral_surfaces.json"),
            ("water.blood", PROJECT / "blood/water", "water_surfaces.json"),
        ):
            subprocess.run([BLOOD, "check", source], cwd=folder, check=True)
            binary = Path(temporary) / destination.removesuffix(".json")
            subprocess.run([BLOOD, "build", "main", "-o", str(binary)], cwd=folder, check=True)
            result = subprocess.check_output([str(binary)])
            json.loads(result)
            generated[PROJECT / destination] = result

    # Do not change any game data if a compiler or JSON validation step fails.
    if args.check_generated:
        stale = [str(path.relative_to(PROJECT)) for path, data in generated.items()
                 if not path.exists() or path.read_bytes() != data]
        if stale:
            raise SystemExit("Stale generated data: " + ", ".join(stale))
        return
    for path, data in generated.items():
        path.write_bytes(data)


if __name__ == "__main__":
    main()
