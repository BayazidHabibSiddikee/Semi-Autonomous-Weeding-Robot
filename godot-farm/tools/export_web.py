"""Export the single threaded web farm and add host error notification."""
import os
import subprocess
import shutil
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
OUTPUT = PROJECT.parent / "public" / "farm-game"


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    engine = os.environ.get("GODOT_BIN", "godot")
    for args in (["--editor", "--import"], ["--quit-after", "3"]):
        result = subprocess.run([engine, "--headless", "--path", str(PROJECT), *args],
                                text=True, capture_output=True)
        if result.returncode or "SCRIPT ERROR:" in result.stderr or "ERROR:" in result.stderr:
            raise RuntimeError(result.stdout + result.stderr)
    subprocess.run([
        engine, "--headless", "--path", str(PROJECT),
        "--export-release", "Web", str(OUTPUT / "index.html"),
    ], check=True)
    page = OUTPUT / "index.html"
    html = page.read_text()
    marker = "function displayFailureNotice(err) {"
    if marker not in html:
        raise RuntimeError("Godot HTML shell changed; review the error bridge.")
    html = html.replace(marker, marker + """
		if (parent !== window) parent.postMessage({type:'agrifarma-3d-error'}, location.origin);""", 1)
    page.write_text(html)
    for license_file in (PROJECT / "licenses").glob("*.txt"):
        shutil.copy2(license_file, OUTPUT / license_file.name)


if __name__ == "__main__":
    main()
