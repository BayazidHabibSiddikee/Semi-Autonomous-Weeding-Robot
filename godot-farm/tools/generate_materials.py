"""Generate small, tileable farm material textures using only the standard library."""
import math
import random
import struct
import zlib
from pathlib import Path

SIZE = 256
OUT = Path(__file__).resolve().parents[1] / "assets"


def png(path, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    rows = b"".join(b"\0" + bytes(pixels[y * SIZE * 3:(y + 1) * SIZE * 3]) for y in range(SIZE))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def noise_grid(rng, n):
    return [[rng.uniform(-1, 1) for _ in range(n)] for _ in range(n)]


def noise(grid, x, y):
    n = len(grid)
    u, v = x * n / SIZE, y * n / SIZE
    i, j = math.floor(u), math.floor(v)
    a, b = u - i, v - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    return ((1-a)*grid[j % n][i % n] + a*grid[j % n][(i+1) % n])*(1-b) + ((1-a)*grid[(j+1) % n][i % n] + a*grid[(j+1) % n][(i+1) % n])*b


def color(rgb, value):
    return [max(0, min(255, round(c * value))) for c in rgb]


def meadow_variation():
    """A low frequency, seamless mask for broad patches in the meadow."""
    rng = random.Random(9321)
    layers = [noise_grid(rng, n) for n in (4, 8, 16)]
    pixels = []
    for y in range(SIZE):
        for x in range(SIZE):
            value = sum(noise(layer, x, y) * weight
                        for layer, weight in zip(layers, (0.60, 0.28, 0.12)))
            shade = max(0, min(255, round(127.5 + value * 127.5)))
            pixels.extend((shade, shade, shade))
    png(OUT / "meadow-variation.png", pixels)


def painted_roof():
    """Weathered painted sheet metal with sparse, muted patches of oxidation."""
    rng = random.Random(682)
    layers = [noise_grid(rng, n) for n in (4, 16, 64, 128)]
    pixels, red_pixels = [], []
    for y in range(SIZE):
        for x in range(SIZE):
            broad, medium, fine, grain = (noise(layer, x, y) for layer in layers)
            oxidation = max(0.0, min(1.0, (broad * 0.7 + medium * 0.3 - 0.34) * 2.0))
            base = (84, 100, 94)
            rust = (125, 86, 61)
            rgb = tuple(round(a + (b - a) * oxidation) for a, b in zip(base, rust))
            shade = 1.0 + medium * 0.055 + fine * 0.035 + grain * 0.025
            pixels.extend(color(rgb, shade))
            red = tuple(round(a + (b - a) * oxidation) for a, b in zip((163, 69, 45), (104, 65, 42)))
            red_pixels.extend(color(red, shade))
    png(OUT / "roof-albedo.png", pixels)
    png(OUT / "roof-red-albedo.png", red_pixels)


def mineral_surface():
    """Tileable fine aggregate and lime plaster; neutral so materials can tint it."""
    rng = random.Random(417)
    layers = [noise_grid(rng, n) for n in (4, 16, 64, 128)]
    pixels = []
    for y in range(SIZE):
        for x in range(SIZE):
            broad, medium, grain, grit = (noise(layer, x, y) for layer in layers)
            pores = max(0.0, (grit - 0.48) * 1.9)
            value = round(232 + 8*broad + 5*medium + 5*grain + 4*grit - 24*pores)
            pixels.extend((value, value, value))
    png(OUT / "mineral-albedo.png", pixels)


def bark_surface():
    """Seamless vertical fissures for the shared tree trunk material."""
    rng = random.Random(952)
    layers = [noise_grid(rng, n) for n in (4, 16, 64)]
    heights = []
    for y in range(SIZE):
        for x in range(SIZE):
            broad, grain, grit = (noise(layer, x, y) for layer in layers)
            ridge = math.sin(math.tau * 23 * x / SIZE + 3.4*broad + 0.8*grain)
            split = max(0.0, (ridge - 0.42) / 0.58) ** 2
            heights.append(0.55 + 0.12*grain + 0.06*grit - 0.35*split)
    albedo, normal = [], []
    for y in range(SIZE):
        for x in range(SIZE):
            h = heights[y*SIZE+x]
            value = max(0, min(255, round(168 + 115*h)))
            albedo.extend((value, value, value))
            dx = heights[y*SIZE+(x-1)%SIZE] - heights[y*SIZE+(x+1)%SIZE]
            dy = heights[((y-1)%SIZE)*SIZE+x] - heights[((y+1)%SIZE)*SIZE+x]
            length = math.sqrt(dx*dx + dy*dy + 1)
            normal.extend(round(127.5 + 127.5*v/length) for v in (dx, dy, 1))
    png(OUT / "bark-albedo.png", albedo)
    png(OUT / "bark-normal.png", normal)


def main():
    rng = random.Random(731)
    grids = [noise_grid(rng, n) for n in (4, 16, 64, 128)]
    gravel, wood = [], []
    for y in range(SIZE):
        for x in range(SIZE):
            n = sum(noise(g, x, y)*w for g, w in zip(grids, (0.09, 0.10, 0.15, 0.12)))
            gravel.extend(color((154, 131, 96), 1+n))
            warp = noise(grids[0], x, y)*3 + noise(grids[1], x, y)*0.7
            grain = math.sin(x*math.tau*36/SIZE + warp) * 0.09
            fine = math.sin(x*math.tau*93/SIZE + warp*2) * 0.05
            wood.extend(color((151, 72, 46), 0.97+grain+fine+noise(grids[2], x, y)*0.08))
    png(OUT / "track-gravel.png", gravel)
    png(OUT / "barn-wood.png", wood)
    meadow_variation()
    painted_roof()
    mineral_surface()
    bark_surface()


if __name__ == "__main__":
    main()
