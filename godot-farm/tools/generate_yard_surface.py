"""Bake a seamless gravel apron texture and normal map using the standard library."""
import math
import random

from generate_materials import OUT, SIZE, png


def main():
    rng = random.Random(7319)
    cells = 32
    palette = [(130, 126, 110), (116, 115, 101), (140, 132, 114), (101, 102, 91)]
    stones = [[(rng.uniform(0.16, 0.84), rng.uniform(0.16, 0.84), rng.choice(palette))
               for _ in range(cells)] for _ in range(cells)]
    albedo, heights = [], []
    for y in range(SIZE):
        for x in range(SIZE):
            u, v = x * cells / SIZE, y * cells / SIZE
            ix, iy = math.floor(u), math.floor(v)
            distances = []
            for dy in range(-1, 2):
                for dx in range(-1, 2):
                    sx, sy, rgb = stones[(iy + dy) % cells][(ix + dx) % cells]
                    d = (u - ix - dx - sx) ** 2 + (v - iy - dy - sy) ** 2
                    distances.append((d, rgb))
            distances.sort(key=lambda item: item[0])
            nearest, rgb = distances[0]
            edge = min(1.0, max(0.0, (distances[1][0] - nearest) * 4.5))
            grain = rng.uniform(-3.0, 3.0)
            soil = (103, 100, 86)
            albedo.extend(max(0, min(255, round(a + (b - a) * edge + grain))) for a, b in zip(soil, rgb))
            heights.append(edge * max(0.0, 1.0 - nearest) + grain * 0.003)
    normal = []
    for y in range(SIZE):
        for x in range(SIZE):
            dx = (heights[y * SIZE + (x + 1) % SIZE] - heights[y * SIZE + (x - 1) % SIZE]) * 0.8
            dy = (heights[((y + 1) % SIZE) * SIZE + x] - heights[((y - 1) % SIZE) * SIZE + x]) * 0.8
            length = math.sqrt(1.0 + dx * dx + dy * dy)
            normal.extend(round((n / length * 0.5 + 0.5) * 255) for n in (-dx, dy, 1.0))
    png(OUT / "yard-gravel.png", albedo)
    png(OUT / "yard-normal.png", normal)


if __name__ == "__main__":
    main()
