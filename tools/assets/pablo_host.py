"""Dress the existing fictional, rigged CC0 Pablo in the cowork host's apron.

Run from the repository root with uv run python -m tools.assets.pablo_host.
The read-only cast source keeps its packed body, bind pose, textures and all five clips.
A separate skinned mesh supplies the apron, shoulder straps, paddle and service cloth.
"""

from __future__ import annotations

import io
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from .glb import read_glb, write_glb

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "apps/web/public/assets/models/cast/cohort-flat/pablo.glb"
OUTPUT = ROOT / "apps/web/public/models/story/pablo.glb"
BONES = ("Hips", "Spine01", "Spine", "LeftUpLeg", "RightUpLeg")
TEX = 512
Point = tuple[float, float, float]
Uv = tuple[float, float]
SWATCHES = {
    "leather": (130, 75, 41),
    "copper": (192, 104, 64),
    "brass": (218, 175, 95),
    "ply": (210, 173, 111),
    "rubber": (161, 65, 48),
    "edge": (54, 49, 47),
    "linen": (222, 211, 178),
    "stripe": (98, 108, 126),
    "indigo": (39, 71, 74),
}


def painted_atlas() -> bytes:
    """Paint waxed canvas, top stitching, the embroidered cup and solid accessory swatches."""
    y, x = np.indices((TEX, TEX))
    grain = np.random.default_rng(21).normal(0, 2.1, (TEX, TEX))
    grain += (x % 3 == 0) * 0.8 - (y % 4 == 0) * 1.6
    rgb = np.array([47, 89, 92]) + grain[:, :, None]
    image = Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))
    ink = ImageDraw.Draw(image)
    for col in (5, 10, 438, 443):
        for h in range(8, 504, 8):
            ink.line((col, h, col, h + 4), fill=(149, 153, 125), width=1)
    # Divided waist pocket with stitched top edge, a shallow pleat and copper rivets.
    ink.rounded_rectangle(
        (66, 259, 381, 391), radius=12, fill=(40, 76, 78), outline=(32, 65, 66), width=3
    )
    for h in (263, 268, 384):
        for w in range(73, 377, 9):
            ink.line((w, h, w + 5, h), fill=(147, 144, 111), width=1)
    for h in range(266, 384, 8):
        ink.line((219, h, 219, h + 4), fill=(142, 141, 109), width=2)
    for w in (75, 373):
        ink.ellipse((w - 4, 266, w + 4, 274), fill=(172, 126, 77))
    # One small cup embroidered on the bib. The ball over its rim echoes the table.
    cream = (229, 215, 177)
    ink.rounded_rectangle((189, 94, 245, 121), radius=9, fill=cream)
    ink.arc((231, 93, 259, 114), start=260, end=105, fill=cream, width=5)
    ink.line((185, 126, 250, 126), fill=cream, width=4)
    ink.ellipse((204, 76, 215, 87), fill=(214, 165, 114))
    for i, color in enumerate(SWATCHES.values()):
        row = 6 + i * 48
        ink.rectangle((465, row, 505, row + 32), fill=color)
    out = io.BytesIO()
    image.save(out, format="WEBP", quality=88, method=6)
    return out.getvalue()


def swatch(name: str) -> Uv:
    """Centre of a flat colour tile, away from its mip border."""
    return 0.949, (22 + list(SWATCHES).index(name) * 48) / TEX


class Garment:
    """Unindexed flat facets, subsequently bound to the original animated joints."""

    def __init__(self) -> None:
        self.pos: list[Point] = []
        self.normals: list[Point] = []
        self.uv: list[Uv] = []

    def face(self, points: list[Point], uv: list[Uv] | str) -> None:
        """Write a triangle fan with one UV per corner or a single atlas swatch."""
        coords = [swatch(uv)] * len(points) if isinstance(uv, str) else uv
        for i in range(1, len(points) - 1):
            indices = [0, i, i + 1]
            a, b, c = (np.asarray(points[j]) for j in indices)
            normal = np.cross(b - a, c - a)
            normal /= max(1.0e-10, np.linalg.norm(normal))
            for j in indices:
                self.pos.append(points[j])
                self.normals.append(tuple(normal))
                self.uv.append(coords[j])

    def ribbon(self, path: list[Point], width: float, material: str) -> None:
        """Sew a strap along a front-to-back path over the shoulder."""
        for a, b in zip(path, path[1:], strict=False):
            self.face(
                [
                    (a[0] - width / 2, a[1], a[2]),
                    (a[0] + width / 2, a[1], a[2]),
                    (b[0] + width / 2, b[1], b[2]),
                    (b[0] - width / 2, b[1], b[2]),
                ],
                material,
            )


def host_garment() -> Garment:
    """Cut the flared work apron around the measured rest-pose torso and thighs."""
    g = Garment()
    # Bottom to top: height, wrap, half width, half depth and centre in front of the spine.
    rows = [
        (0.636, 1.60, 0.232, 0.143, 0.035),
        (0.72, 1.63, 0.223, 0.145, 0.034),
        (0.83, 1.67, 0.217, 0.151, 0.035),
        (0.96, 1.70, 0.202, 0.155, 0.029),
        (1.045, 1.55, 0.204, 0.166, 0.038),
        (1.12, 0.97, 0.198, 0.153, 0.035),
        (1.23, 0.80, 0.21, 0.158, 0.038),
        (1.34, 0.69, 0.208, 0.157, 0.029),
        (1.388, 0.63, 0.20, 0.153, 0.024),
    ]

    def panel(row: tuple, s: float) -> Point:
        h, angle, rx, rz, z = row
        a = (2 * s - 1) * angle
        return math.sin(a) * rx, h, z + math.cos(a) * rz + 0.004 * math.cos(a * 7)

    for a, b in zip(rows, rows[1:], strict=False):
        for i in range(12):
            s, t = i / 12, (i + 1) / 12
            pts = [panel(a, s), panel(a, t), panel(b, t), panel(b, s)]
            uvs = [
                (0.01 + u * 0.86, 0.985 - (row[0] - 0.636) / 0.752 * 0.97)
                for row, u in ((a, s), (a, t), (b, t), (b, s))
            ]
            g.face(pts, uvs)
    for side in [-1, 1]:
        g.ribbon(
            [
                (side * 0.118, 1.37, 0.151),
                (side * 0.127, 1.438, 0.107),
                (side * 0.120, 1.482, 0.038),
                (side * 0.12, 1.461, -0.049),
                (side * 0.098, 1.367, -0.102),
                (-side * 0.145, 1.050, -0.109),
            ],
            0.035,
            "leather",
        )
        g.ribbon([(side * 0.117, 1.369, 0.155), (side * 0.122, 1.392, 0.146)], 0.023, "brass")
    # Belt follows the body rather than a straight board across the waist.
    for i in range(20):
        a, b = (i * math.tau / 20, (i + 1) * math.tau / 20)

        def belt(v: float, h: float) -> Point:
            return 0.209 * math.sin(v), h, 0.035 + 0.178 * math.cos(v)

        g.face([belt(a, 1.010), belt(b, 1.010), belt(b, 1.043), belt(a, 1.043)], "leather")
    # The terracotta neckerchief lies inside the apron straps and is visible in a dialogue crop.
    for i in range(16):
        a, b = i * math.tau / 16, (i + 1) * math.tau / 16

        def collar(v: float, h: float) -> Point:
            return (
                (0.084 + 0.010 * (1.506 - h) / 0.04) * math.sin(v),
                h - 0.010 * math.cos(v),
                0.030 + (0.070 + 0.017 * (1.506 - h) / 0.04) * math.cos(v),
            )

        g.face([collar(a, 1.466), collar(b, 1.466), collar(b, 1.506), collar(a, 1.506)], "copper")
    g.face([(-0.05, 1.474, 0.118), (0.06, 1.478, 0.117), (0.009, 1.408, 0.149)], "copper")
    # Fold a real striped service towel from the opposite hip. Its edge breaks the outline.
    for i in range(7):
        s, t = i / 7, (i + 1) / 7

        def hem(u: float, v: float) -> Point:
            return (
                0.185 + 0.058 * v + 0.012 * math.cos(u * math.pi * 6),
                1.04 - 0.275 * v + 0.014 * u,
                0.103 - 0.119 * u + 0.017 * v,
            )

        for start, end, color in [
            (0, 0.68, "linen"),
            (0.68, 0.73, "stripe"),
            (0.73, 0.80, "linen"),
            (0.80, 0.85, "stripe"),
            (0.85, 1, "linen"),
        ]:
            g.face([hem(s, start), hem(t, start), hem(t, end), hem(s, end)], color)

    # A compact loop holds the paddle by its handle. Rubber, ply edge and handle read in profile.
    def paddle(u: float, v: float, depth: float) -> Point:
        return -0.15 + 0.92 * u - 0.39 * v, 0.984 + 0.39 * u + 0.92 * v, 0.151 + 0.18 * u + depth

    outline = [
        (0.068 * math.cos(t), 0.133 + 0.083 * math.sin(t))
        for t in np.linspace(0, math.tau, 23)[:-1]
    ]
    g.face([paddle(u, v, 0.012) for u, v in outline], "rubber")
    g.face([paddle(u, v, -0.003) for u, v in reversed(outline)], "edge")
    for a, b in zip(outline, outline[1:] + outline[:1], strict=True):
        g.face(
            [paddle(*a, -0.003), paddle(*b, -0.003), paddle(*b, 0.012), paddle(*a, 0.012)], "ply"
        )
    for lo, hi, half, color in [
        (-0.053, 0.068, 0.016, "ply"),
        (-0.047, 0.039, 0.010, "leather"),
        (-0.017, 0.006, 0.033, "indigo"),
    ]:
        g.face(
            [
                paddle(-half, lo, 0.014),
                paddle(half, lo, 0.014),
                paddle(half, hi, 0.014),
                paddle(-half, hi, 0.014),
            ],
            color,
        )
    return g


def node_transforms(doc: dict) -> dict[int, np.ndarray]:
    """World rest transforms for free geometry attached to the existing cast skeleton."""
    result = {}

    def visit(i: int, parent: np.ndarray) -> None:
        node = doc["nodes"][i]
        x, y, z, w = node.get("rotation", [0, 0, 0, 1])
        r = np.array(
            [
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
            ]
        )
        m = np.eye(4)
        m[:3, :3] = r @ np.diag(node.get("scale", [1, 1, 1]))
        m[:3, 3] = node.get("translation", [0, 0, 0])
        result[i] = parent @ m
        for child in node.get("children", []):
            visit(child, result[i])

    for i in doc["scenes"][0]["nodes"]:
        visit(i, np.eye(4))
    return result


def build() -> None:
    """Save the dressed character with its embedded art and the original body animation."""
    d, data = read_glb(SOURCE.read_bytes())
    blob = bytearray(data)

    def chunk(raw: bytes) -> int:
        blob.extend(b"\0" * (-len(blob) % 4))
        off = len(blob)
        blob.extend(raw)
        d["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": len(raw)})
        return len(d["bufferViews"]) - 1

    def accessor(array: np.ndarray, component: int, shape: str, position: bool = False) -> int:
        desc = {
            "bufferView": chunk(array.tobytes()),
            "componentType": component,
            "count": len(array),
            "type": shape,
        }
        if position:
            desc.update(min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
        d["accessors"].append(desc)
        return len(d["accessors"]) - 1

    g = host_garment()
    transforms = node_transforms(d)
    indices = [next(i for i, n in enumerate(d["nodes"]) if n["name"] == s) for s in BONES]
    weights = []
    joints = []
    for x, y, _ in g.pos:
        if y < 0.94:
            mix = min(1.0, (0.94 - y) / 0.11)
            joint = 3 if x > 0 else 4
        elif y < 1.10:
            mix = max(0, (y - 0.93) / 0.17)
            joint = 1
        else:
            joints.append([1, 2, 0, 0])
            v = min(1, (y - 1.10) / 0.13)
            weights.append([1 - v, v, 0, 0])
            continue
        joints.append([0, joint, 0, 0])
        weights.append([1 - mix, mix, 0, 0])
    inv = np.array([np.linalg.inv(transforms[i]).T for i in indices], dtype="<f4")
    d["skins"].append(
        {
            "name": "Pablo's apron",
            "joints": indices,
            "inverseBindMatrices": accessor(inv, 5126, "MAT4"),
        }
    )
    d["images"].append(
        {
            "name": "Canvas, towel and paddle",
            "mimeType": "image/webp",
            "bufferView": chunk(painted_atlas()),
        }
    )
    d["textures"].append({"extensions": {"EXT_texture_webp": {"source": len(d["images"]) - 1}}})
    d["materials"].append(
        {
            "name": "Cowork host's waxed apron",
            "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": len(d["textures"]) - 1},
                "metallicFactor": 0,
                "roughnessFactor": 0.89,
            },
        }
    )
    vertices, unique, triangles = np.unique(
        np.column_stack((g.pos, g.normals, g.uv)).astype("<f4"),
        axis=0,
        return_index=True,
        return_inverse=True,
    )
    mesh_indices = accessor(triangles.reshape(-1).astype("<u2"), 5123, "SCALAR")
    attrs = {
        "POSITION": accessor(vertices[:, :3], 5126, "VEC3", True),
        "NORMAL": accessor(vertices[:, 3:6], 5126, "VEC3"),
        "TEXCOORD_0": accessor(vertices[:, 6:8], 5126, "VEC2"),
        "JOINTS_0": accessor(np.array(joints, "u1")[unique], 5121, "VEC4"),
        "WEIGHTS_0": accessor(np.array(weights, "<f4")[unique], 5126, "VEC4"),
    }
    d["meshes"].append(
        {
            "name": "Host apron and tools",
            "primitives": [
                {
                    "attributes": attrs,
                    "indices": mesh_indices,
                    "material": len(d["materials"]) - 1,
                    "mode": 4,
                }
            ],
        }
    )
    d["nodes"].append(
        {"name": "Pablo's host outfit", "mesh": len(d["meshes"]) - 1, "skin": len(d["skins"]) - 1}
    )
    d["scenes"][0]["nodes"].append(len(d["nodes"]) - 1)
    d["buffers"][0]["byteLength"] = len(blob)
    OUTPUT.write_bytes(write_glb(d, bytes(blob)))


if __name__ == "__main__":
    build()
