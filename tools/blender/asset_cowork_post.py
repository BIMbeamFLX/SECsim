"""Post-process the cowork-tech models (no Blender): licence note and lighter texture copies.

For every folder with a manifest.json below apps/web/public/assets/models/cowork-tech:
tools.assets.glb.process_prop writes asset.copyright into lod0.glb and lod1.glb, adds
lod0_512.glb (and lod0_1024.glb) where the textures are larger, and records every file with
bytes and sha256 in the manifest. Our own models (licence MIT) get a plain project note.
Then the group index manifest.json is rewritten.

Run from the repository root: uv run python tools/blender/asset_cowork_post.py [folder]
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.assets import glb  # noqa: E402

DEFAULT = ROOT / "apps/web/public/assets/models/cowork-tech"
OWN_NOTE = "{title}, SEC Simulator, MIT; built by tools/blender/asset_devices_build.py"


def restamp(folder: Path, text: str) -> None:
    """Replace asset.copyright in every GLB of a folder and refresh the file records."""
    manifest_path = folder / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for name in manifest.get("files", {}):
        path = folder / name
        doc, binary = glb.read_glb(path.read_bytes())
        if glb.stamp(doc, text):
            path.write_bytes(glb.write_glb(doc, binary))
        data = path.read_bytes()
        manifest["files"][name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    manifest_path.write_text(
        json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def main() -> int:
    """Process every model folder; print a line per model."""
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    names = []
    for sub in sorted(p for p in folder.iterdir() if (p / "manifest.json").is_file()):
        glb.process_prop(sub)
        manifest = json.loads((sub / "manifest.json").read_text(encoding="utf-8"))
        if manifest.get("license") == "MIT":
            restamp(sub, OWN_NOTE.format(title=manifest.get("title", sub.name)))
            manifest = json.loads((sub / "manifest.json").read_text(encoding="utf-8"))
        names.append(sub.name)
        sizes = {name: entry["bytes"] for name, entry in manifest["files"].items()}
        print(sub.name, manifest["triangles"], sizes)
    index = {"version": 1, "group": "cowork-tech", "props": names}
    (folder / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
