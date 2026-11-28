# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy", "pillow", "opencv-python-headless", "scipy", "scikit-image", "fast-simplification",
# ]
# ///
"""Build small textured, standing story figures from SECsim's approved turnarounds."""

from __future__ import annotations

import io
import json
import struct
from pathlib import Path

import cv2
import fast_simplification
import numpy as np
from PIL import Image
from scipy import ndimage
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "design/assets/cast"
DEST = ROOT / "apps/web/public/models/story"
# Front, side and rear bounds in the art sheet's 500-unit-wide drawing space.
FIGURES = {
    # The alpha-matted local cast uses the sheet's natural pixel coordinates.
    "maxi": (
        "chapter-locals.webp",
        1.74,
        [(134, 3, 290, 466), (571, 3, 669, 465), (965, 3, 1118, 465)],
    ),
    "senhor-to": (
        "chapter-locals.webp",
        1.70,
        [(139, 473, 296, 982), (568, 473, 701, 978), (963, 474, 1117, 980)],
    ),
    "racoodni": (
        "chapter-locals.webp",
        0.47,
        [(121, 994, 295, 1246), (415, 1002, 826, 1240), (969, 994, 1130, 1245)],
    ),
    "rudi": ("rudi-ransom", 1.78, [(142, 32, 209, 246), (221, 32, 267, 246), (283, 32, 349, 246)]),
    "bowline": ("bowline", 1.68, [(206, 4, 277, 211), (297, 4, 344, 211), (363, 4, 427, 211)]),
    "mapsky": ("mapsky", 1.79, [(313, 7, 356, 137), (380, 7, 413, 137), (437, 7, 481, 137)]),
    "sicher": (
        "funchal-week-one",
        1.75,
        [(16, 18, 65, 151), (50, 157, 73, 227), (130, 157, 157, 227)],
    ),
    "graca": (
        "funchal-week-one",
        1.61,
        [(174, 18, 238, 151), (211, 157, 234, 227), (261, 157, 291, 227)],
    ),
    "avo": (
        "funchal-week-one",
        1.51,
        [(352, 29, 393, 150), (375, 160, 397, 227), (457, 160, 483, 227)],
    ),
}
# Front silhouette control points, digitised on the turnarounds in percent of each crop.
# GrabCut only refines the pencil edge. The lower contour keeps the gaps between shoes.
OUTLINES = {
    "rudi": (
        "31,2 47,0 61,2 69,6 65,13 58,16 74,17 93,21 99,34 96,44 82,49 85,60 80,76 "
        "84,93 97,97 98,99 65,99 58,96 54,75 50,60 42,81 36,96 29,99 2,99 3,96 10,92 "
        "10,73 13,50 5,44 0,35 3,25 13,19 37,15 33,12 28,7 "
    ),
    "bowline": (
        "40,1 56,0 67,3 72,8 65,14 78,16 90,21 96,35 93,43 99,50 98,54 88,55 85,53 "
        "82,69 87,89 90,95 99,97 99,99 72,99 60,97 56,82 50,61 43,75 35,89 29,97 25,99 "
        "6,99 6,97 13,93 6,86 14,70 18,56 4,55 0,52 4,43 8,34 10,23 20,17 40,14 35,10 "
        "34,5 "
    ),
    "mapsky": (
        "35,1 54,0 61,2 67,8 62,13 77,16 88,19 95,27 99,39 96,45 90,47 85,53 80,68 "
        "82,89 85,95 98,98 96,99 68,99 56,96 51,82 48,61 40,81 33,96 26,99 1,99 4,95 "
        "12,91 16,66 18,51 12,47 6,45 0,40 5,26 12,20 36,15 32,10 29,5 "
    ),
    "sicher": (
        "43,1 59,0 68,4 72,10 72,14 61,17 84,20 95,26 99,39 96,47 88,50 88,58 81,59 "
        "79,81 80,95 92,98 90,99 56,99 51,97 47,99 15,99 14,97 24,94 20,63 19,59 10,59 "
        "11,51 1,46 0,36 6,23 35,17 32,12 33,4 "
    ),
    "graca": (
        "24,2 37,0 52,1 60,7 63,11 57,15 68,18 77,22 83,17 88,14 98,16 94,22 98,29 "
        "95,37 89,43 87,60 93,76 86,83 74,85 76,94 86,97 87,99 46,99 45,97 48,91 45,84 "
        "38,85 35,95 30,99 9,99 11,96 15,93 13,85 0,83 3,60 8,48 5,42 6,29 12,22 22,19 "
        "10,19 7,14 11,7 "
    ),
    "avo": (
        "29,2 46,0 62,1 73,4 78,10 75,16 66,19 79,23 89,29 99,42 96,53 92,58 96,78 "
        "91,83 78,84 75,94 91,97 90,99 63,99 52,96 47,83 39,83 42,94 37,99 15,99 19,94 "
        "15,83 2,81 5,65 6,57 2,53 1,43 9,31 27,24 38,21 27,20 22,16 9,18 1,14 5,10 "
        "14,9 17,4 "
    ),
}


def front_mask(image: np.ndarray, name: str) -> np.ndarray:
    """Snap the authored outline to garment edges while keeping the figure and its props."""
    height, width = image.shape[:2]
    poly = np.array([list(map(float, p.split(","))) for p in OUTLINES[name].split()])
    poly = np.round(poly * [(width - 1) / 100, (height - 1) / 100]).astype("int32")
    initial = cv2.fillPoly(np.zeros((height, width), np.uint8), [poly], 1)
    kernel = np.ones((7, 7), np.uint8)
    labels = np.where(initial, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype("uint8")
    labels[cv2.erode(initial, kernel) == 1] = cv2.GC_FGD
    labels[cv2.dilate(initial, kernel) == 0] = cv2.GC_BGD
    cv2.setRNGSeed(42)
    cv2.grabCut(image, labels, None, None, None, 4, cv2.GC_INIT_WITH_MASK)
    return ndimage.binary_fill_holes(labels % 2).astype("uint8")


def build_figure(name: str) -> None:
    """Reconstruct a rounded standing volume and bake the three views into its UVs."""
    sheet, height, crops = FIGURES[name]
    alpha_sheet = sheet.endswith(".webp")
    source = Image.open(ART / (sheet if alpha_sheet else f"{sheet}.png"))
    source = source.convert("RGBA" if alpha_sheet else "RGB")
    scale = 1 if alpha_sheet else source.width / 500
    panels = [
        source.crop(tuple(round(v * scale) for v in r)).resize((192, 512), Image.Resampling.LANCZOS)
        for r in crops
    ]
    mask = (
        (np.asarray(panels[0].getchannel("A")) > 128).astype("uint8")
        if alpha_sheet
        else front_mask(np.asarray(panels[0]), name)
    )
    # Extend cloth colour under the silhouette seam to keep mipmaps free of paper fringes.
    views_rgb = []
    side_mask = mask
    for i, img in enumerate(panels):
        rgb = np.asarray(img.convert("RGB"))
        if alpha_sheet:
            inside = np.asarray(img.getchannel("A")) > 160
        elif i == 0:
            inside = cv2.erode(mask, np.ones((5, 5), np.uint8)) > 0
        else:
            paper = np.median(rgb[:24, :8], axis=(0, 1))
            ink = np.linalg.norm(rgb - paper, axis=-1) > 53
            ink = ndimage.binary_closing(ink, iterations=2)
            inside = ndimage.binary_fill_holes(ink)
        _, nearest = ndimage.distance_transform_edt(~inside, return_indices=True)
        views_rgb.append(rgb[tuple(nearest)])
        if i == 1:
            side_mask = inside
    width = (crops[0][2] - crops[0][0]) / (crops[0][3] - crops[0][1])
    depth = (crops[1][2] - crops[1][0]) / (crops[1][3] - crops[1][1])
    height_cells = 200
    w = round(width * height_cells)
    d = round(depth * height_cells)
    outline = cv2.resize(mask, (w, height_cells), interpolation=cv2.INTER_AREA) > 0
    # Both silhouettes affect the volume. Keep separate legs at the instep and smooth the
    # changing depth at the coat hem so a pair of trousers has no shelf in profile.
    side_plane = cv2.resize(side_mask.astype(np.uint8), (d, height_cells)) > 0
    depth_lo, depth_hi = [], []
    for row in side_plane:
        cols = np.flatnonzero(row)
        if cols.size > 3:
            depth_lo.append(cols[0])
            depth_hi.append(cols[-1])
        else:
            depth_lo.append(d * 0.3)
            depth_hi.append(d * 0.7)
    low = ndimage.gaussian_filter1d(depth_lo, 2.5)
    high = ndimage.gaussian_filter1d(depth_hi, 2.5)
    profile_faces_left = name in {"bowline", "sicher"}
    if profile_faces_left:
        low, high = d - 1 - high, d - 1 - low
    centre_z = (low + high) / 2
    radius_z = (high - low) / 2
    lateral = np.zeros_like(outline, dtype=float)
    for j, row in enumerate(outline):
        bounds = np.flatnonzero(np.diff(np.r_[False, row, False]))
        for a, b in zip(bounds[::2], bounds[1::2], strict=True):
            u = (np.arange(a, b) + 0.5 - (a + b) / 2) / max(1, (b - a) / 2)
            # The crown and thin props need less depth than the side silhouette of a whole body.
            radius = min(radius_z[j], (b - a) * 0.72) if j < height_cells * 0.21 else radius_z[j]
            lateral[j, a:b] = np.sqrt(np.maximum(0, 1 - u * u)) * radius
    zz = np.arange(d)
    solid = lateral[:, :, None] > np.abs(zz[None, None, :] - centre_z[:, None, None])
    field = ndimage.gaussian_filter(np.pad(solid.astype(float), 2), 0.83)
    vertices, faces, _, _ = marching_cubes(field, 0.5)
    points, faces = fast_simplification.simplify(vertices.astype(float), faces, target_count=1650)
    points -= 2
    xyz = np.column_stack(
        [
            (points[:, 1] - (w - 1) / 2) / height_cells,
            1 - points[:, 0] / height_cells,
            (points[:, 2] - (d - 1) / 2) / height_cells,
        ]
    )
    # Orient outwards in the final right-handed glTF coordinate system.
    tri = xyz[faces]
    signed = np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum()
    if signed < 0:
        faces = faces[:, ::-1]
    tri = xyz[faces]
    directions = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    smooth = np.zeros_like(xyz)
    for i in range(3):
        np.add.at(smooth, faces[:, i], directions)
    smooth /= np.maximum(np.linalg.norm(smooth, axis=1, keepdims=True), 1e-12)
    normals = smooth[faces].reshape(-1, 3)
    pos = tri.reshape(-1, 3) * height
    # Bake smooth projection weights onto small padded triangle islands. This preserves
    # the face from the front sheet and stitches the side and back without hard seams.
    tile = 24
    columns = 48
    rows = (len(faces) + columns - 1) // columns
    texture = np.zeros((rows * tile, columns * tile, 3), np.uint8)
    yy, xx = np.mgrid[:tile, :tile]
    bary = np.stack(
        [
            1 - (xx - 2) / (tile - 5) - (yy - 2) / (tile - 5),
            (xx - 2) / (tile - 5),
            (yy - 2) / (tile - 5),
        ],
        axis=-1,
    )
    bary = np.maximum(0, bary)
    bary /= bary.sum(axis=-1, keepdims=True)
    uv = []
    for i, face in enumerate(tri):
        point = bary @ face
        norm = bary @ smooth[faces[i]]
        nx, nz = norm[:, :, 0], norm[:, :, 2]
        weights = np.stack([np.maximum(0, nz), abs(nx) * 0.94, np.maximum(0, -nz)], axis=-1) ** 3
        weights[:, :, 0] += 0.00001
        weights /= weights.sum(axis=-1, keepdims=True)
        u = point[:, :, 0] / width
        v = point[:, :, 2] / depth
        if profile_faces_left:
            v = -v
        frame = np.zeros((tile, tile, 3))
        for j, sample_x in enumerate([u, v, -u]):
            sampled = cv2.remap(
                views_rgb[j],
                np.float32((sample_x + 0.5) * 191),
                np.float32((1 - point[:, :, 1]) * 511),
                cv2.INTER_LINEAR,
                borderMode=cv2.BORDER_REPLICATE,
            )
            frame += sampled * weights[:, :, j, None]
        x0, y0 = (i % columns) * tile, (i // columns) * tile
        texture[y0 : y0 + tile, x0 : x0 + tile] = np.clip(frame, 0, 255)
        for tx, ty in [(2, 2), (tile - 3, 2), (2, tile - 3)]:
            uv.append(((x0 + tx + 0.5) / (columns * tile), (y0 + ty + 0.5) / (rows * tile)))
    image = io.BytesIO()
    Image.fromarray(texture).save(image, "JPEG", quality=93, optimize=True, subsampling=0)
    binary = bytearray()
    views = []

    def append(data: bytes) -> int:
        binary.extend(b"\0" * (-len(binary) % 4))
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)})
        binary.extend(data)
        return len(views) - 1

    access = []
    for data, kind in [(pos, "VEC3"), (normals, "VEC3"), (uv, "VEC2")]:
        array = np.asarray(data, dtype="<f4")
        access.append(
            {
                "bufferView": append(array.tobytes()),
                "componentType": 5126,
                "type": kind,
                "count": len(array),
                "min": array.min(axis=0).tolist(),
                "max": array.max(axis=0).tolist(),
            }
        )
    texture = append(image.getvalue())
    doc = {
        "asset": {"version": "2.0", "generator": "SECsim story figures"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": name}],
        "meshes": [
            {
                "primitives": [
                    {"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "material": 0}
                ]
            }
        ],
        "materials": [
            {
                "pbrMetallicRoughness": {
                    "metallicFactor": 0,
                    "roughnessFactor": 0.89,
                    "baseColorTexture": {"index": 0},
                }
            }
        ],
        "textures": [{"source": 0}],
        "images": [{"bufferView": texture, "mimeType": "image/jpeg"}],
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views,
        "accessors": access,
    }
    meta = json.dumps(doc, separators=(",", ":")).encode()
    meta += b" " * (-len(meta) % 4)
    binary.extend(b"\0" * (-len(binary) % 4))
    glb = struct.pack("<4sIIII", b"glTF", 2, 28 + len(meta) + len(binary), len(meta), 0x4E4F534A)
    DEST.mkdir(exist_ok=True, parents=True)
    (DEST / f"{name}.glb").write_bytes(
        glb + meta + struct.pack("<I4s", len(binary), b"BIN\0") + binary
    )


if __name__ == "__main__":
    for character in FIGURES:
        build_figure(character)
