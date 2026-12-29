"""Bake small seamless normal and roughness maps for equipment finishes."""
import math
import random
from pathlib import Path
from PIL import Image

SIZE = 128
ASSETS = Path(__file__).resolve().parents[1] / "assets"


def bake(name, seed, rubber=False):
    rng = random.Random(seed)
    # Periodic frequencies keep both edges continuous.
    phases = [rng.random() * math.tau for _ in range(6)]
    grain = [[rng.uniform(-1, 1) for _ in range(SIZE)] for _ in range(SIZE)]
    height = []
    for y in range(SIZE):
        row = []
        for x in range(SIZE):
            u, v = math.tau * x / SIZE, math.tau * y / SIZE
            if rubber:
                h = (0.42 * math.sin(17*u + 11*v + phases[0])
                     * math.cos(13*u - 19*v + phases[1])
                     + 0.35 * grain[y][x])
            else:
                h = (0.27 * math.sin(43*v + 0.7*math.sin(3*u) + phases[0])
                     + 0.16 * math.sin(61*v + 2*u + phases[1])
                     + 0.10 * grain[y][x]
                     + 0.12 * math.sin(5*u + 7*v + phases[2]))
            row.append(h)
        height.append(row)
    normals, rough = [], []
    for y in range(SIZE):
        for x in range(SIZE):
            dx = (height[y][(x+1)%SIZE] - height[y][(x-1)%SIZE]) * 0.55
            dy = (height[(y+1)%SIZE][x] - height[(y-1)%SIZE][x]) * 0.55
            length = math.sqrt(1 + dx*dx + dy*dy)
            normals.append(tuple(round((c/length*0.5+0.5)*255) for c in (-dx, dy, 1)))
            value = max(0, min(255, round(238 + height[y][x]*16)))
            rough.append(value)
    normal = Image.new("RGB", (SIZE, SIZE))
    normal.putdata(normals)
    normal.save(ASSETS / (name + "-normal.png"), optimize=True)
    mask = Image.new("L", (SIZE, SIZE))
    mask.putdata(rough)
    mask.save(ASSETS / (name + "-roughness.png"), optimize=True)


if __name__ == "__main__":
    bake("equipment-metal", 941)
    bake("equipment-rubber", 182, rubber=True)
