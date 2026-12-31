"""Export the single threaded web farm and add host error notification."""
import os
import argparse
import re
import subprocess
import shutil
import tempfile
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
OUTPUT = PROJECT.parent / "public" / "farm-game"


def compile_game_scripts(engine: str) -> None:
    """Reject invalid runtime scripts before replacing the published web files."""
    for script in sorted(PROJECT.glob("*.gd")):
        result = subprocess.run([
            engine, "--headless", "--path", str(PROJECT),
            "--check-only", "--script", f"res://{script.name}",
        ], text=True, capture_output=True)
        output = result.stdout + result.stderr
        if result.returncode or "SCRIPT ERROR:" in output or "ERROR:" in output:
            raise RuntimeError(f"Cannot compile {script.name}:\n{output}")


def export_pack(engine: str) -> None:
    """Refresh game resources for the existing Godot 4.7.2 web runtime."""
    version = subprocess.check_output([engine, "--version"], text=True).strip()
    if not version.startswith("4.7.2.stable"):
        raise RuntimeError("Pack-only export requires Godot 4.7.2 stable. Use a full export to change engines.")
    page = OUTPUT / "index.html"
    html = page.read_text()
    with tempfile.TemporaryDirectory() as temp:
        pack = Path(temp) / "index.pck"
        result = subprocess.run([engine, "--headless", "--path", str(PROJECT),
                                 "--export-pack", "Web", str(pack)], text=True, capture_output=True)
        if result.returncode or "SCRIPT ERROR:" in result.stderr or "ERROR:" in result.stderr or not pack.exists():
            raise RuntimeError(result.stdout + result.stderr)
        html, count = re.subn(r'("index\.pck"\s*:\s*)\d+', lambda m: m.group(1) + str(pack.stat().st_size), html)
        if count != 1:
            raise RuntimeError("Could not locate the web shell's pack size.")
        shutil.copy2(pack, OUTPUT / "index.pck")
        page.write_text(html)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pack-only", action="store_true", help="Refresh resources for the existing 4.7.2 web runtime")
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    engine = os.environ.get("GODOT_BIN", "godot")
    if args.pack_only:
        compile_game_scripts(engine)
        export_pack(engine)
        return
    for args in (["--editor", "--import"], ["--quit-after", "3"]):
        result = subprocess.run([engine, "--headless", "--path", str(PROJECT), *args],
                                text=True, capture_output=True)
        if result.returncode or "SCRIPT ERROR:" in result.stderr or "ERROR:" in result.stderr:
            raise RuntimeError(result.stdout + result.stderr)
    compile_game_scripts(engine)
    subprocess.run([
        engine, "--headless", "--path", str(PROJECT),
        "--export-release", "Web", str(OUTPUT / "index.html"),
    ], check=True)
    page = OUTPUT / "index.html"
    html = page.read_text()
    if 'href="../icon.svg"' not in html:
        html = html.replace("</head>", '<link rel="icon" type="image/svg+xml" href="../icon.svg">\n</head>', 1)
    marker = "function displayFailureNotice(err) {"
    if marker not in html:
        raise RuntimeError("Godot HTML shell changed; review the error bridge.")
    html = html.replace(marker, marker + """
		if (parent !== window) parent.postMessage({type:'agrifarma-3d-error'}, location.origin);""", 1)
    status_marker = "const statusOverlay = document.getElementById('status');"
    if status_marker not in html:
        raise RuntimeError("Godot HTML shell changed; review the context loss bridge.")
    html = html.replace(status_marker, """document.getElementById('canvas').addEventListener('webglcontextlost', () => {
		if (parent !== window) {
			parent.postMessage({type:'agrifarma-3d-error'}, location.origin);
		} else {
			const notice = document.createElement('button');
			notice.textContent = '3D view paused. Reload farm';
			notice.style.cssText = 'position:fixed;inset:40% 10% auto;padding:1rem;z-index:10';
			notice.onclick = () => location.reload();
			document.body.appendChild(notice);
		}
	});
	const statusOverlay = document.getElementById('status');""", 1)
    page.write_text(html)
    for license_file in (PROJECT / "licenses").glob("*.txt"):
        shutil.copy2(license_file, OUTPUT / license_file.name)


if __name__ == "__main__":
    main()
