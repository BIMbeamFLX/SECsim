"""Pack the raw cohort-flat GLBs for the game (LOD0 and LOD1) and report what is in them.

LOD0: 1024 px atlases as WebP, meshopt. LOD1: 512 px atlases, mesh simplified to about 40 %.
Uses char_pack.py (glTF-Transform 4.5 CLI, set GLTF_TRANSFORM). Previews before meshopt go to
<out>/preview for Blender renders.

Usage: python -I char_cohort_pack.py <raw dir> <out dir>
"""

from __future__ import annotations

import json
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOD1_RATIO = 0.4


def gltf_json(path: Path) -> dict:
    """The JSON chunk of a GLB."""
    data = path.read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20 : 20 + n])


def summary(path: Path) -> dict:
    """Bytes, triangles, draw calls, materials, joints and clips of a packed GLB."""
    g = gltf_json(path)
    prims = [p for m in g.get("meshes", []) for p in m["primitives"]]
    tris = sum(g["accessors"][p["indices"]]["count"] // 3 for p in prims)
    joints = [g["nodes"][j]["name"] for s in g.get("skins", []) for j in s["joints"]]
    images = [
        (i.get("mimeType"), g["bufferViews"][i["bufferView"]]["byteLength"])
        for i in g.get("images", [])
    ]
    return {
        "bytes": path.stat().st_size,
        "tris": tris,
        "primitives": len(prims),
        "materials": [
            {k: m.get(k) for k in ("name", "alphaMode", "doubleSided") if k in m}
            for m in g.get("materials", [])
        ],
        "images": images,
        "joints": joints,
        "clips": [a["name"] for a in g.get("animations", [])],
        "extensions": g.get("extensionsUsed", []),
    }


def pack(src: Path, dst: Path, px: int, ratio: float, preview: Path) -> None:
    """Run char_pack.py for one file."""
    cmd = [sys.executable, "-I", str(HERE / "char_pack.py"), str(src), str(dst), "--px", str(px)]
    cmd += ["--ratio", str(ratio), "--preview", str(preview)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)


def main() -> None:
    """Pack every figure listed in cohort-flat.json."""
    raw, out = Path(sys.argv[1]), Path(sys.argv[2])
    cast = json.loads((raw / "cohort-flat.json").read_text(encoding="utf-8"))
    for sub in ("lod1", "preview"):
        (out / sub).mkdir(parents=True, exist_ok=True)
    report = {}
    for fig in cast:
        fid = fig["id"]
        lod0, lod1 = out / f"{fid}.glb", out / "lod1" / f"{fid}-lod1.glb"
        pack(raw / f"{fid}.glb", lod0, 1024, 1.0, out / "preview" / f"{fid}.glb")
        pack(raw / f"{fid}.glb", lod1, 512, LOD1_RATIO, out / "preview" / f"{fid}-lod1.glb")
        report[fid] = {"lod0": summary(lod0), "lod1": summary(lod1)}
        print(
            fid,
            report[fid]["lod0"]["bytes"],
            report[fid]["lod0"]["tris"],
            report[fid]["lod1"]["bytes"],
            report[fid]["lod1"]["tris"],
        )
    (out / "pack-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
