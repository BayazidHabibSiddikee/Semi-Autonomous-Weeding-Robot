"""Create a source archive without local environment files or build caches."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse
import os

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=None)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
output = (args.output or root.parent / "AgriFarma-source.zip").resolve()
if output.is_relative_to(root):
    raise SystemExit("Place the archive outside the project directory.")
excluded = {"node_modules", "target", "dist", "dev-dist", "gradle-8.7", ".git",
            ".gradle", ".idea", ".aistudio", "__pycache__", ".pytest_cache",
            ".venv", "build", ".firebase", ".vite"}
count = 0
with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=6) as archive:
    for directory, directories, files in os.walk(root, followlinks=False):
        directories[:] = sorted(name for name in directories if name not in excluded
                                and not (Path(directory) / name).is_symlink())
        for name in sorted(files):
            path = Path(directory) / name
            relative = path.relative_to(root)
            if path.is_symlink() or not path.is_file():
                continue
            if path.name.startswith(".env") and path.name != ".env.example":
                continue
            if path.suffix.lower() in {".pem", ".key", ".pyc"} or any(
                word in path.name.lower() for word in ("serviceaccount", "service-account")
            ):
                continue
            archive.write(path, Path("AgriFarma") / relative)
            count += 1

with ZipFile(output) as archive:
    if archive.testzip() is not None:
        raise SystemExit("Archive integrity check failed.")
print(f"{output}: {count} files")
