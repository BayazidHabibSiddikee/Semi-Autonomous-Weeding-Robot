"""Bake small tileable normal maps from farm textures (offline; requires Pillow)."""
from pathlib import Path
from PIL import Image, ImageFilter

ASSETS = Path(__file__).resolve().parents[1] / "assets"
SIZE = 128


def bake(source, destination, strength):
    image = Image.open(ASSETS / source).convert("L").resize((SIZE, SIZE))
    image = image.filter(ImageFilter.GaussianBlur(0.65))
    pixels = image.load()
    output = Image.new("RGB", (SIZE, SIZE))
    result = output.load()
    for y in range(SIZE):
        for x in range(SIZE):
            dx = (pixels[(x + 1) % SIZE, y] - pixels[(x - 1) % SIZE, y]) / 255 * strength
            dy = (pixels[x, (y + 1) % SIZE] - pixels[x, (y - 1) % SIZE]) / 255 * strength
            length = (dx * dx + dy * dy + 1) ** 0.5
            result[x, y] = tuple(round((v / length * 0.5 + 0.5) * 255) for v in (-dx, dy, 1))
    output.save(ASSETS / destination, optimize=True)


def main():
    for source, destination, strength in (
        ("loam-albedo.png", "loam-normal.png", 3.0),
        ("meadow-albedo.png", "meadow-normal.png", 2.0),
        ("track-gravel.png", "track-normal.png", 3.0),
        ("barn-wood.png", "wood-normal.png", 2.5),
        ("roof-albedo.png", "roof-normal.png", 2.0),
        ("mineral-albedo.png", "mineral-normal.png", 5.0),
    ):
        bake(source, destination, strength)
    source = Image.open(ASSETS / "barn-wood.png").convert("L")
    timber = Image.new("RGB", source.size)
    timber.putdata([(min(255, round(v * 1.48)), min(255, round(v * 1.05)),
                     min(255, round(v * 0.66))) for v in source.getdata()])
    timber.save(ASSETS / "timber-albedo.png", optimize=True)


if __name__ == "__main__":
    main()
