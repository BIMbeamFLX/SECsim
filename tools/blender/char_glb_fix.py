"""Set glTF alpha modes from the material role prefixes written by char_mpfb_build.py.

"cutout:*" -> MASK at 0.5, double sided (hair cards, brows, lashes, beards);
"opaque:*" -> OPAQUE; the body ("opaque:proxymeshes:*") is single sided, clothes stay double
sided because their shells are open (collars, sleeves). The prefix is removed from the name.

Usage: python -I char_glb_fix.py <in.glb> <out.glb>
"""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path


def read_glb(path: Path) -> tuple[dict, bytes]:
    """Return the JSON and BIN chunks of a GLB."""
    data = path.read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + n])
    rest = data[20 + n :]
    binary = b""
    if rest:
        m = struct.unpack_from("<I", rest, 0)[0]
        binary = rest[8 : 8 + m]
    return gltf, binary


def write_glb(path: Path, gltf: dict, binary: bytes) -> None:
    """Write JSON and BIN chunks as GLB with 4-byte padding."""
    js = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    js += b" " * (-len(js) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(js) + (8 + len(binary) if binary else 0)
    out = struct.pack("<III", 0x46546C67, 2, total)
    out += struct.pack("<II", len(js), 0x4E4F534A) + js
    if binary:
        out += struct.pack("<II", len(binary), 0x004E4942) + binary
    path.write_bytes(out)


def main() -> None:
    """Fix alpha modes and names of all materials."""
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    gltf, binary = read_glb(src)
    for mat in gltf.get("materials", []):
        name = mat.get("name", "")
        role, _, rest = name.partition(":")
        if role == "cutout":
            mat["alphaMode"] = "MASK"
            mat["alphaCutoff"] = 0.5
            mat["doubleSided"] = True
        elif role == "opaque":
            mat.pop("alphaMode", None)
            mat.pop("alphaCutoff", None)
            mat["doubleSided"] = not rest.startswith(("proxymeshes", "eyes"))
        else:
            continue
        mat["name"] = rest
        print(f"{name} -> {mat.get('alphaMode', 'OPAQUE')} doubleSided={mat['doubleSided']}")
    write_glb(dst, gltf, binary)


if __name__ == "__main__":
    main()
