"""Dress MakeHuman (MPFB) game figures in Blender: recolour textures, model simple accessories,
skin them to the game rig and merge a figure into one mesh with two atlas materials.

Used by char_cohort_flat.py after char_mpfb_build.py has built the figure and reduced its
skeleton to the 24 game joints. Units are metres, Blender Z is up and the figures face -Y.
Randomness comes from seeded numpy generators, so a build is reproducible.

Textures are worked at their atlas tile size (body 512 px, eyes 128 px, ...). One atlas holds
the opaque parts (skin, clothes, shoes, eyes, flat-coloured accessories), one the alpha-cut
parts (hair, brows, lashes, beards): two materials and two draw calls per figure.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

UPPER = {"Spine", "Spine01", "Spine02", "neck", "Head"} | {
    f"{s}{p}" for s in ("Left", "Right") for p in ("Shoulder", "Arm", "ForeArm", "Hand")
}
TILE = {"body": 512, "garment": 512, "shoes": 256, "eyes": 128, "hair": 512, "brows": 128}
TILE |= {"lashes": 128, "beard": 256, "palette": 256, "pattern": 128}
CUTOUT = {"hair", "brows", "lashes", "beard"}
SWATCH = 32


def shade(value: str, factor: float) -> str:
    """A darker (factor < 1) or lighter version of a '#rrggbb' colour."""
    return "#{:02x}{:02x}{:02x}".format(*(min(int(c * 255 * factor), 255) for c in rgb(value)))


def rgb(value: str) -> np.ndarray:
    """'#rrggbb' as sRGB floats 0..1 (as Blender stores byte image pixels)."""
    v = value.lstrip("#")
    return np.array([int(v[i : i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


# --- images ------------------------------------------------------------------------------


def read_pixels(img: bpy.types.Image) -> np.ndarray:
    """Pixels as (h, w, 4) float32, row 0 at the bottom (v = 0)."""
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)


def save_image(name: str, arr: np.ndarray, folder: Path) -> bpy.types.Image:
    """A new byte image from an (h, w, 4) array, saved as PNG so the exporter can embed it."""
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(np.clip(arr, 0, 1), np.float32).ravel())
    img.filepath_raw = str(folder / f"{name}.png")
    img.file_format = "PNG"
    img.save()
    return img


def resize(arr: np.ndarray, w: int, h: int, premultiply: bool = False) -> np.ndarray:
    """Area mean for whole-number factors, bilinear otherwise; premultiply keeps cutout edges."""
    src = arr.copy()
    if premultiply:
        src[..., :3] *= src[..., 3:4]
    sh, sw = src.shape[:2]
    if sh % h == 0 and sw % w == 0:
        out = src.reshape(h, sh // h, w, sw // w, 4).mean(axis=(1, 3))
    else:
        ys = np.clip((np.arange(h) + 0.5) * sh / h - 0.5, 0, sh - 1)
        xs = np.clip((np.arange(w) + 0.5) * sw / w - 0.5, 0, sw - 1)
        y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
        y1, x1 = np.minimum(y0 + 1, sh - 1), np.minimum(x0 + 1, sw - 1)
        wy, wx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
        top = src[y0][:, x0] * (1 - wx) + src[y0][:, x1] * wx
        bottom = src[y1][:, x0] * (1 - wx) + src[y1][:, x1] * wx
        out = top * (1 - wy) + bottom * wy
    if premultiply:
        a = out[..., 3:4]
        out[..., :3] = np.where(a > 1e-4, out[..., :3] / np.maximum(a, 1e-4), out[..., :3])
    return out.astype(np.float32)


def box_blur(a: np.ndarray, r: int) -> np.ndarray:
    """Three separable box passes (close to a Gaussian of sigma ~ r)."""
    out = a.astype(np.float32)
    if r <= 0:
        return out
    for _ in range(3):
        for axis in (0, 1):
            pad = [(0, 0)] * out.ndim
            pad[axis] = (r + 1, r)
            c = np.cumsum(np.pad(out, pad, mode="edge"), axis=axis, dtype=np.float64)
            n = out.shape[axis]
            hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
            lo = np.take(c, np.arange(0, n), axis=axis)
            out = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return out


def masked_blur(a: np.ndarray, mask: np.ndarray, r: int) -> np.ndarray:
    """Blur of the masked values only (normalised convolution)."""
    m = mask.astype(np.float32)
    if a.ndim == 3:
        num = box_blur(a * m[..., None], r)
        return num / np.maximum(box_blur(m, r), 1e-4)[..., None]
    return box_blur(a * m, r) / np.maximum(box_blur(m, r), 1e-4)


def grow(mask: np.ndarray, px: int) -> np.ndarray:
    """Binary dilation by px pixels (8-neighbourhood)."""
    out = mask.copy()
    for _ in range(px):
        m = out.copy()
        m[1:] |= out[:-1]
        m[:-1] |= out[1:]
        m[:, 1:] |= out[:, :-1]
        m[:, :-1] |= out[:, 1:]
        out = m
    return out


def luma(a: np.ndarray) -> np.ndarray:
    """Rec. 601 luma of sRGB values."""
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


# --- mesh analysis -----------------------------------------------------------------------


def world_coords(obj: bpy.types.Object) -> np.ndarray:
    """Vertex positions in world space (rest pose), (n, 3)."""
    n = len(obj.data.vertices)
    co = np.empty(n * 3, np.float64)
    obj.data.vertices.foreach_get("co", co)
    mw = np.array(obj.matrix_world)
    return co.reshape(n, 3) @ mw[:3, :3].T + mw[:3, 3]


def loop_uvs(me: bpy.types.Mesh) -> np.ndarray:
    """UV of every loop of the active layer, (n_loops, 2)."""
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    return uv.reshape(-1, 2)


def dominant_bones(obj: bpy.types.Object) -> list[str]:
    """Name of the strongest vertex group of each face (summed over its vertices)."""
    names = {g.index: g.name for g in obj.vertex_groups}
    per_vertex = [{names[g.group]: g.weight for g in v.groups} for v in obj.data.vertices]
    out = []
    for poly in obj.data.polygons:
        total: dict[str, float] = {}
        for vi in poly.vertices:
            for name, w in per_vertex[vi].items():
                total[name] = total.get(name, 0.0) + w
        out.append(max(total, key=total.get) if total else "")
    return out


def uv_islands(me: bpy.types.Mesh) -> np.ndarray:
    """Island id per face: faces sharing a vertex with the same UV are connected."""
    parent = list(range(len(me.polygons)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    uv = loop_uvs(me)
    seen: dict[tuple, int] = {}
    for poly in me.polygons:
        for li in poly.loop_indices:
            key = (
                me.loops[li].vertex_index,
                round(float(uv[li, 0]), 4),
                round(float(uv[li, 1]), 4),
            )
            other = seen.setdefault(key, poly.index)
            a, b = find(other), find(poly.index)
            if a != b:
                parent[b] = a
    return np.array([find(i) for i in range(len(me.polygons))])


def face_triangles_uv(me: bpy.types.Mesh, faces: np.ndarray) -> np.ndarray:
    """UV triangles (fan) of the selected faces, (n, 3, 2)."""
    uv = loop_uvs(me)
    tris = []
    for poly in me.polygons:
        if not faces[poly.index]:
            continue
        li = list(poly.loop_indices)
        for k in range(1, len(li) - 1):
            tris.append(uv[[li[0], li[k], li[k + 1]]])
    return np.array(tris, np.float32).reshape(-1, 3, 2)


def raster(tris: np.ndarray, w: int, h: int) -> np.ndarray:
    """Pixels covered by UV triangles, (h, w) bool, row 0 at v = 0."""
    mask = np.zeros((h, w), bool)
    pts = tris * np.array([w, h], np.float32)
    for (ax, ay), (bx, by), (cx, cy) in pts:
        x0, x1 = max(int(min(ax, bx, cx)), 0), min(int(max(ax, bx, cx)) + 1, w - 1)
        y0, y1 = max(int(min(ay, by, cy)), 0), min(int(max(ay, by, cy)) + 1, h - 1)
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
            continue
        xx, yy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l1 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / d
        l2 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / d
        inside = (l1 >= -0.02) & (l2 >= -0.02) & (l1 + l2 <= 1.02)
        mask[y0 : y1 + 1, x0 : x1 + 1] |= inside
    return mask


# --- parts and paint ---------------------------------------------------------------------


@dataclass
class Part:
    """One mesh of the figure with its working texture at tile size."""

    obj: bpy.types.Object
    kind: str
    asset: str
    pixels: np.ndarray | None = None
    tile: str = ""
    swatch: str = ""
    islands: np.ndarray | None = None
    bones: list[str] = field(default_factory=list)
    original: np.ndarray | None = None
    holes: np.ndarray | None = None
    regions: dict[str, np.ndarray] = field(default_factory=dict)


def base_image(obj: bpy.types.Object) -> bpy.types.Image | None:
    """The diffuse image of the object's first material."""
    mat = obj.data.materials[0] if obj.data.materials else None
    if mat is None or mat.node_tree is None:
        return None
    for name in ("DiffuseTexture", "diffuseTexture"):
        node = mat.node_tree.nodes.get(name)
        if node is not None and node.image is not None:
            return node.image
    return next((n.image for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)


def classify(meshes: list[bpy.types.Object], object_type) -> list[Part]:  # noqa: ANN001
    """Parts by MPFB object type; textures loaded at their tile size."""
    parts = []
    for obj in meshes:
        kind = object_type(obj).lower()
        asset = obj.name.split(".")[-1]
        if kind == "proxymeshes":
            kind = "body"
        elif kind == "eyebrows":
            kind = "brows"
        elif kind == "eyelashes":
            kind = "lashes"
        elif kind == "clothes":
            low = asset.lower()
            if "beard" in low or "moustache" in low:
                kind = "beard"
            elif low.startswith("shoes"):
                kind = "shoes"
            else:
                kind = "garment"
        part = Part(obj, kind, asset, tile=kind)
        img = base_image(obj)
        if img is not None:
            size = TILE[kind]
            arr = read_pixels(img)
            part.pixels = resize(arr, size, size, premultiply=kind in CUTOUT)
            if kind not in CUTOUT:
                part.holes = part.pixels[..., 3] < 0.5
                part.pixels[..., 3] = 1.0
            part.original = part.pixels.copy()
        parts.append(part)
    return parts


def trim_transparent(part: Part, keep: float = 0.5, dark: float = 0.0) -> int:
    """Delete the faces whose texels were transparent in the source (a tee cut to shape by its
    alpha: collar, hem, sleeve ends). The figure renders garments opaque, so such faces would
    show as fabric where the asset has none and let the body poke through. Some assets cut by
    a white silhouette on black instead of alpha; dark > 0 treats texels below that luma as
    holes too. Returns the count."""
    if part.holes is None:
        return 0
    if dark > 0:
        part.holes = part.holes | (luma(part.original[..., :3]) < dark)
    if not part.holes.any():
        return 0
    me = part.obj.data
    uv = loop_uvs(me)
    size = part.holes.shape[0]
    solid = ~part.holes
    drop = []
    for poly in me.polygons:
        li = list(poly.loop_indices)
        centre = uv[li].mean(axis=0)
        pts = np.vstack([centre[None, :], uv[li] * 0.6 + centre * 0.4])
        px = np.clip((pts * size).astype(int), 0, size - 1)
        if solid[px[:, 1], px[:, 0]].mean() < keep:
            drop.append(poly.index)
    if not drop:
        return 0
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in drop], context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()
    part.regions.clear()
    part.islands = None
    return len(drop)


def pad_edges(part: Part) -> None:
    """Spread the colours of the texels under the faces into the unused texels around them, so
    texture filtering at UV seams does not pull in the source's background (dark seam lines)."""
    me = part.obj.data
    size = part.pixels.shape[0]
    filled = raster(face_triangles_uv(me, np.ones(len(me.polygons), bool)), size, size)
    if not filled.any():
        return
    arr = part.pixels
    for r in (2, 6, 20, 60):
        if filled.all():
            break
        blur = masked_blur(arr[..., :3], filled, r)
        new = ~filled & (box_blur(filled.astype(np.float32), r) > 1e-3)
        arr[new, :3] = blur[new]
        filled |= new


def region(part: Part, name: str) -> np.ndarray:
    """Face selection of a part (all, upper, lower, bright, dull), judged on the original
    texture and kept, so an earlier recolouring does not move faces between regions."""
    if name not in part.regions:
        part.regions[name] = _region(part, name)
    return part.regions[name]


def _region(part: Part, name: str) -> np.ndarray:
    """Face selection of a part, computed."""
    n = len(part.obj.data.polygons)
    if name == "all":
        return np.ones(n, bool)
    if part.islands is None:
        part.islands = uv_islands(part.obj.data)
        part.bones = dominant_bones(part.obj)
    sel = np.zeros(n, bool)
    if name in ("upper", "lower"):
        for isl in np.unique(part.islands):
            faces = np.nonzero(part.islands == isl)[0]
            up = sum(part.bones[f] in UPPER for f in faces)
            sel[faces] = (up * 2 >= len(faces)) == (name == "upper")
        return sel
    if name in ("bright", "dull"):
        size = part.pixels.shape[0]
        uv = loop_uvs(part.obj.data)
        for isl in np.unique(part.islands):
            faces = np.nonzero(part.islands == isl)[0]
            loops = [li for f in faces for li in part.obj.data.polygons[f].loop_indices]
            px = np.clip((uv[loops] * size).astype(int), 0, size - 1)
            colour = part.original[px[:, 1], px[:, 0], :3]
            sat = colour.max(axis=1) - colour.min(axis=1)
            bright = luma(colour).mean() > 0.55 and sat.mean() < 0.2
            sel[faces] = bright == (name == "bright")
        return sel
    raise ValueError(f"unknown region {name}")


def texture_mask(part: Part, faces: np.ndarray, pad: int = 2) -> np.ndarray:
    """Pixels of the selected faces, grown by pad pixels."""
    size = part.pixels.shape[0]
    return grow(raster(face_triangles_uv(part.obj.data, faces), size, size), pad)


def clean(arr: np.ndarray, mask: np.ndarray) -> int:
    """Paint over prints and logos: pixels far from the local fabric colour; returns count."""
    size = arr.shape[0]
    rgb3 = arr[..., :3]
    ref = masked_blur(rgb3, mask, max(4, size // 24))
    chroma = rgb3 / np.maximum(rgb3.sum(-1, keepdims=True), 1e-3)
    chroma_ref = ref / np.maximum(ref.sum(-1, keepdims=True), 1e-3)
    odd = (np.abs(chroma - chroma_ref).sum(-1) > 0.07) | (np.abs(luma(rgb3) - luma(ref)) > 0.15)
    odd = grow(odd & mask, 2) & mask
    fill = masked_blur(rgb3, mask & ~odd, max(6, size // 16))
    arr[odd, :3] = fill[odd]
    return int(odd.sum())


def colourise(
    arr: np.ndarray,
    mask: np.ndarray,
    colour: np.ndarray,
    detail: float,
    holes: np.ndarray | None = None,
) -> None:
    """New hue, keeping the fabric's shading (folds) as relative brightness. Pixels that were
    transparent in the source (cut-out holes, now shown opaque) get the plain colour."""
    if not mask.any():
        return
    lum = luma(arr[..., :3])
    if holes is not None and (mask & ~holes).any():
        fill = float(np.median(lum[mask & ~holes]))
        lum = np.where(holes, fill, lum)
    ref = float(np.median(lum[mask]))
    low = masked_blur(lum, mask, max(2, arr.shape[0] // 96))
    fine = np.clip(lum - low, -0.05, 0.05)
    rel = 1.0 + detail * ((low + fine) / max(ref, 0.03) - 1.0)
    arr[mask, :3] = np.clip(colour[None, :] * rel[mask][:, None], 0, 1)


def splatter(arr: np.ndarray, mask: np.ndarray, spec: dict, rng: np.random.Generator) -> None:
    """Paint drops: a blob with a few satellite droplets per splash, inside the mask."""
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return
    h, w = mask.shape
    colours = [rgb(c) for c in spec["colours"]]
    rmin, rmax = spec.get("radius", (1.5, 5.0))
    for _ in range(int(spec.get("count", 40))):
        i = rng.integers(len(xs))
        cx, cy = xs[i] + 0.5, ys[i] + 0.5
        colour = colours[rng.integers(len(colours))]
        r = rng.uniform(rmin, rmax)
        blobs = [(cx, cy, r)]
        for _ in range(int(rng.integers(2, 6))):
            dx, dy = rng.normal(0, 1.4 * r, 2)
            blobs.append((cx + dx, cy + dy, r * rng.uniform(0.18, 0.42)))
        for bx, by, br in blobs:
            x0, x1 = max(int(bx - br - 1), 0), min(int(bx + br + 1), w - 1)
            y0, y1 = max(int(by - br - 1), 0), min(int(by + br + 1), h - 1)
            if x1 < x0 or y1 < y0:
                continue
            xx, yy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            disc = ((xx - bx) ** 2 + (yy - by) ** 2 <= br * br) & mask[y0 : y1 + 1, x0 : x1 + 1]
            arr[y0 : y1 + 1, x0 : x1 + 1, :3][disc] = colour * rng.uniform(0.92, 1.0)


def stripes(part: Part, colours: list[str], period_m: float) -> None:
    """Replace the texture by horizontal stripes over the body height (a Breton shirt)."""
    me = part.obj.data
    co = world_coords(part.obj)
    z0, z1 = float(co[:, 2].min()), float(co[:, 2].max())
    size = part.pixels.shape[0]
    rows = (np.arange(size) + 0.5) / size * (z1 - z0) / period_m
    band = (np.floor(rows).astype(int) % 2)[:, None]
    a, b = rgb(colours[0]), rgb(colours[1])
    part.pixels[..., :3] = np.where(band[..., None] == 0, a, b)
    part.pixels[..., 3] = 1.0
    uv = np.empty((len(me.loops), 2), np.float32)
    uv[:, 0] = 0.5
    vi = np.array([lp.vertex_index for lp in me.loops])
    uv[:, 1] = (co[vi, 2] - z0) / max(z1 - z0, 1e-6)
    me.uv_layers.active.data.foreach_set("uv", uv.ravel())


def paint(part: Part, ops: list[dict], seed: int) -> list[str]:
    """Apply paint operations to a part's working texture; returns log lines."""
    log = []
    rng = np.random.default_rng(seed)
    for op in ops:
        kind = op.get("op", "colour")
        if kind == "stripes":
            stripes(part, op["colours"], op["period"])
            log.append(f"{part.asset}: stripes")
            continue
        mask = texture_mask(part, region(part, op.get("region", "all")))
        if part.kind in CUTOUT:
            mask &= part.pixels[..., 3] > 0.02
        if kind == "colour":
            if op.get("clean"):
                log.append(f"{part.asset}: {clean(part.pixels, mask)} px of print removed")
            colourise(part.pixels, mask, rgb(op["colour"]), op.get("detail", 0.85), part.holes)
            log.append(f"{part.asset}: {op.get('region', 'all')} -> {op['colour']}")
        elif kind == "splatter":
            splatter(part.pixels, mask, op, rng)
            log.append(f"{part.asset}: {op.get('count', 40)} splashes")
        else:
            raise ValueError(f"unknown paint op {kind}")
    return log


# --- geometry helpers --------------------------------------------------------------------


def bvh_of(objs: list[bpy.types.Object]) -> BVHTree:
    """BVH of several meshes in world space (rest pose)."""
    verts: list[Vector] = []
    polys: list[list[int]] = []
    for obj in objs:
        base = len(verts)
        verts.extend(Vector(c) for c in world_coords(obj))
        polys.extend([base + i for i in p.vertices] for p in obj.data.polygons)
    return BVHTree.FromPolygons(verts, polys)


def hit_towards(bvh: BVHTree, target: Vector, direction: Vector, reach: float = 0.6) -> Vector:
    """First surface point on a ray from outside travelling along direction through target."""
    d = direction.normalized()
    loc, _, _, _ = bvh.ray_cast(target - d * reach, d, reach * 2)
    return loc if loc is not None else target


def new_object(name: str, verts: list, faces: list, uvs: list | None = None) -> bpy.types.Object:
    """Mesh object from vertices and faces, smooth shaded, linked to the scene."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    layer = me.uv_layers.new(name="UVMap")
    if uvs is not None:
        layer.data.foreach_set("uv", np.asarray(uvs, np.float32).ravel())
    me.shade_smooth()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def grid_object(name: str, grid: list[list[Vector]], uv_rect: bool = True) -> bpy.types.Object:
    """Quad sheet through rows of points; UVs span 0..1 over the grid."""
    rows, cols = len(grid), len(grid[0])
    verts = [p for row in grid for p in row]
    faces = [
        [r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c]
        for r in range(rows - 1)
        for c in range(cols - 1)
    ]
    uvs = []
    for f in faces:
        for vi in f:
            r, c = divmod(vi, cols)
            uvs.append((c / max(cols - 1, 1), r / max(rows - 1, 1)) if uv_rect else (0.5, 0.5))
    obj = new_object(name, verts, faces, uvs)
    weld(obj)
    return obj


def weld(obj: bpy.types.Object, dist: float = 1e-5) -> None:
    """Merge coincident vertices (grid poles), dropping the faces that collapse."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.dissolve_degenerate(bm, dist=dist, edges=bm.edges)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def tube(
    name: str, path: list[Vector], radius: float | list[float], sides: int = 6
) -> bpy.types.Object:
    """Closed-ring tube along a path (open ends)."""
    radii = radius if isinstance(radius, list) else [radius] * len(path)
    rings = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized()
        b = t.cross(a).normalized()
        rings.append(
            [
                p
                + (a * math.cos(k * 2 * math.pi / sides) + b * math.sin(k * 2 * math.pi / sides))
                * radii[i]
                for k in range(sides + 1)
            ]
        )
    return grid_object(name, rings)


def ribbon(
    name: str, path: list[Vector], normals: list[Vector], width: float | list[float]
) -> bpy.types.Object:
    """Flat band along a path, lying on the given surface normals."""
    widths = width if isinstance(width, list) else [width] * len(path)
    rows = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = t.cross(normals[i]).normalized() * (widths[i] / 2)
        rows.append([p - side, p + side])
    return grid_object(name, rows)


def box(
    name: str, size: tuple[float, float, float], bevel: float = 0.0, segments: int = 2
) -> bpy.types.Object:
    """Box centred at the origin, optionally with bevelled (rounded) edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=bm.edges[:] + bm.verts[:],
            offset=bevel,
            segments=segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name="UVMap")
    me.shade_smooth()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def ellipsoid(name: str, centre: Vector, radii: tuple[float, float, float]) -> bpy.types.Object:
    """Low-poly ellipsoid (a knot)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(radii), verts=bm.verts)
    bmesh.ops.translate(bm, vec=centre, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name="UVMap")
    me.shade_smooth()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def solidify(obj: bpy.types.Object, thickness: float) -> None:
    """Give a sheet thickness (inwards, against its normals) and apply it."""
    mod = obj.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = -1.0
    mod.use_even_offset = False
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def face_outwards(obj: bpy.types.Object, outward: Vector | None = None) -> None:
    """Flip all faces if their mean normal points against outward (or into the centroid)."""
    me = obj.data
    me.update()
    co = np.array([v.co for v in me.vertices])
    centre = Vector(co.mean(axis=0))
    score = 0.0
    for p in me.polygons:
        ref = outward if outward is not None else (p.center - centre)
        score += p.normal.dot(ref) * p.area
    if score < 0:
        me.flip_normals()


# --- skinning ----------------------------------------------------------------------------


def attach(obj: bpy.types.Object, rig: bpy.types.Object) -> None:
    """Parent to the rig and add its armature modifier."""
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig


def skin_rigid(obj: bpy.types.Object, rig: bpy.types.Object, weights: dict[str, float]) -> None:
    """Every vertex on the same joints (a rigid prop)."""
    ids = list(range(len(obj.data.vertices)))
    for name, w in weights.items():
        obj.vertex_groups.new(name=name).add(ids, w, "REPLACE")
    attach(obj, rig)


def skin_like(obj: bpy.types.Object, source: list[bpy.types.Object], rig, k: int = 4) -> None:  # noqa: ANN001
    """Copy weights from the nearest source vertices (inverse distance, top four joints)."""
    pts, weights = [], []
    for src in source:
        names = {g.index: g.name for g in src.vertex_groups}
        for co, v in zip(world_coords(src), src.data.vertices, strict=True):
            pts.append(co)
            weights.append({names[g.group]: g.weight for g in v.groups if g.weight > 0})
    tree = KDTree(len(pts))
    for i, p in enumerate(pts):
        tree.insert(p, i)
    tree.balance()
    groups: dict[str, bpy.types.VertexGroup] = {}
    for v, co in zip(obj.data.vertices, world_coords(obj), strict=True):
        total: dict[str, float] = {}
        for _, i, dist in tree.find_n(co, k):
            for name, w in weights[i].items():
                total[name] = total.get(name, 0.0) + w / max(dist, 1e-4)
        top = sorted(total.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        norm = sum(w for _, w in top) or 1.0
        for name, w in top:
            if name not in groups:
                groups[name] = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            groups[name].add([v.index], w / norm, "REPLACE")
    attach(obj, rig)


# --- the figure --------------------------------------------------------------------------


@dataclass
class Figure:
    """A built figure being dressed: rig, parts and landmarks."""

    rig: bpy.types.Object
    parts: list[Part]
    folder: Path
    accessories: list[Part] = field(default_factory=list)
    palette: dict[str, int] = field(default_factory=dict)
    log: list[str] = field(default_factory=list)

    def kind(self, kind: str) -> list[Part]:
        """Parts of one kind."""
        return [p for p in self.parts if p.kind == kind]

    def part(self, asset: str) -> Part:
        """Part by asset name."""
        return next(p for p in self.parts if p.asset == asset)

    def bone(self, name: str, tail: bool = False) -> Vector:
        """World position of a joint (head) or its tail."""
        b = self.rig.data.bones[name]
        return self.rig.matrix_world @ (b.tail_local if tail else b.head_local)

    def head_frame(self) -> tuple[Vector, float, Vector, Vector]:
        """Head centre, eye height and the two eye centres (left = +X)."""
        eyes = world_coords(self.kind("eyes")[0].obj)
        left = Vector(eyes[eyes[:, 0] > 0].mean(axis=0))
        right = Vector(eyes[eyes[:, 0] <= 0].mean(axis=0))
        body = self.kind("body")[0].obj
        co = world_coords(body)
        gi = body.vertex_groups["Head"].index
        head = [
            i
            for i, v in enumerate(body.data.vertices)
            if any(g.group == gi and g.weight > 0.6 for g in v.groups)
        ]
        hc = co[head]
        eye_z = (left.z + right.z) / 2
        centre = Vector((0.0, (hc[:, 1].min() + hc[:, 1].max()) / 2 + 0.004, eye_z + 0.012))
        return centre, eye_z, left, right

    def hull(self, *kinds: str) -> BVHTree:
        """BVH over parts of the given kinds plus accessories made so far."""
        objs = [p.obj for p in self.parts if p.kind in kinds]
        objs += [p.obj for p in self.accessories if p.kind in kinds]
        return bvh_of(objs)

    def swatch(self, colour: str) -> str:
        """Register a flat colour in the palette tile."""
        self.palette.setdefault(colour, len(self.palette))
        return colour

    def add(self, obj: bpy.types.Object, colour: str, kind: str = "accessory") -> Part:
        """Register an accessory mesh with a flat palette colour."""
        part = Part(obj, kind, obj.name, tile="palette", swatch=self.swatch(colour))
        self.accessories.append(part)
        return part

    def add_pattern(self, obj: bpy.types.Object, pixels: np.ndarray, key: str) -> Part:
        """Register an accessory mesh on a pattern tile shared by key (UVs 0..1)."""
        part = Part(obj, "accessory", obj.name, pixels=pixels, tile=f"pattern:{key}")
        self.accessories.append(part)
        return part


def dots(base: str, dot: str, size: int = TILE["pattern"], n: int = 7) -> np.ndarray:
    """A polka-dot tile."""
    arr = np.zeros((size, size, 4), np.float32)
    arr[..., :3] = rgb(base)
    arr[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size] + 0.5
    cell = size / n
    cx = (np.floor(xx / cell) + 0.5) * cell + ((np.floor(yy / cell) % 2) * cell / 2)
    cy = (np.floor(yy / cell) + 0.5) * cell
    r = cell * 0.18
    on = (xx - (cx % size)) ** 2 + (yy - cy) ** 2 <= r * r
    arr[on, :3] = rgb(dot)
    return arr


def shell(
    fig: Figure,
    theta_lo: Callable[[float], float],
    theta_hi: Callable[[float], float],
    n_phi: int = 36,
    n_theta: int = 7,
    offset: float = 0.006,
) -> list[list[Vector]]:
    """Sheet on the outer surface of head and hair between two polar angles per azimuth.

    Azimuth 0 is the face (-Y), pi/2 the figure's left (+X); the seam lies at the back.
    Returns the grid (rows from theta_lo to theta_hi, columns over the azimuth).
    """
    centre, _, _, _ = fig.head_frame()
    bvh = fig.hull("body", "hair")
    phis = [math.pi + 2 * math.pi * j / n_phi for j in range(n_phi + 1)]
    grid = []
    for i in range(n_theta + 1):
        row = []
        for phi in phis:
            lo, hi = theta_lo(phi), theta_hi(phi)
            th = lo + (hi - lo) * i / n_theta
            d = Vector((math.sin(th) * math.sin(phi), -math.sin(th) * math.cos(phi), math.cos(th)))
            p = hit_towards(bvh, centre, -d, reach=0.35)
            row.append((p - centre).length)
        grid.append(row)
    r = np.array(grid)
    for _ in range(3):
        sm = r.copy()
        sm[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
        sm[1:-1] = (sm[:-2] + 2 * sm[1:-1] + sm[2:]) / 4
        r = np.maximum(sm, r)
    out = []
    for i in range(n_theta + 1):
        row = []
        for j, phi in enumerate(phis):
            lo, hi = theta_lo(phi), theta_hi(phi)
            th = lo + (hi - lo) * i / n_theta
            d = Vector((math.sin(th) * math.sin(phi), -math.sin(th) * math.cos(phi), math.cos(th)))
            row.append(centre + d * (r[i, j] + offset))
        out.append(row)
    return out


def head_dir(theta: float, phi: float) -> Vector:
    """Direction from the head centre for polar angle theta and azimuth phi."""
    return Vector(
        (math.sin(theta) * math.sin(phi), -math.sin(theta) * math.cos(phi), math.cos(theta))
    )


def knot_and_tails(at: Vector, out: Vector, length: float) -> list[bpy.types.Object]:
    """Knot at a point of the head wrap and two hanging tails."""
    objs = [ellipsoid("knot", at + out * 0.012, (0.022, 0.016, 0.02))]
    for side in (-1, 1):
        path = []
        normals = []
        for k in range(7):
            t = k / 6
            p = at + out * (0.012 + 0.03 * t) + Vector((side * (0.012 + 0.03 * t), 0, -length * t))
            path.append(p)
            normals.append(out)
        objs.append(ribbon("tail", path, normals, [0.04 - 0.018 * k / 6 for k in range(7)]))
    for o in objs[1:]:
        face_outwards(o, out)
        solidify(o, 0.003)
    return objs


def wear_wrap(fig: Figure, spec: dict) -> None:
    """Bandana (top of the head), headscarf (down to the nape) or headband (a band)."""
    style = spec["kind"]
    theta = {
        "bandana": (0.98, 1.85, 1.42),
        "headscarf": (0.95, 2.2, 1.55),
    }
    if style == "headband":

        def centre_line(phi: float) -> float:
            return 1.18 + 0.22 * (1 - math.cos(phi)) / 2

        def lo(phi: float) -> float:
            return centre_line(phi) - 0.2

        def hi(phi: float) -> float:
            return centre_line(phi) + 0.2

        grid = shell(fig, lo, hi, n_theta=3, offset=0.005)
        knot_theta, knot_phi = centre_line(2.5), 2.5
    else:
        front, back, side = theta[style]

        def lo(phi: float) -> float:
            return 0.0

        def hi(phi: float) -> float:
            c = (1 - math.cos(phi)) / 2
            return front + (side - front) * min(c * 2, 1) + (back - side) * max(c * 2 - 1, 0)

        grid = shell(fig, lo, hi, offset=0.006)
        knot_theta, knot_phi = hi(math.pi) - 0.06, math.pi
    pixels = dots(spec["colour"], spec.get("dots", spec["colour"]))
    wrap = grid_object(style, grid)
    face_outwards(wrap)
    solidify(wrap, 0.003)
    skin_rigid(wrap, fig.rig, {"Head": 1.0})
    fig.add_pattern(wrap, pixels, style)
    centre, _, _, _ = fig.head_frame()
    bvh = fig.hull("body", "hair")
    d = head_dir(knot_theta, knot_phi)
    at = hit_towards(bvh, centre, -d, reach=0.35)
    tails = 0.2 if style == "headscarf" else 0.11
    for obj in knot_and_tails(at, d, tails):
        skin_rigid(obj, fig.rig, {"Head": 1.0})
        fig.add_pattern(obj, pixels, style)
    fig.log.append(f"{style}: {spec['colour']}")


def wear_headphones(fig: Figure, spec: dict) -> None:
    """Over-ear headphones: band over the head, two cups, accent rings."""
    centre, eye_z, _, _ = fig.head_frame()
    bvh = fig.hull("body", "hair")
    y = centre.y + 0.006
    cups = []
    for side in (1, -1):
        ear_target = Vector((0.0, y, eye_z - 0.012))
        ear = hit_towards(bvh, ear_target, Vector((-side, 0, 0)), reach=0.4)
        cups.append(Vector((ear.x + side * 0.018, y, ear.z)))
    path, normals = [], []
    for k in range(17):
        a = math.radians(-78 + 156 * k / 16)
        d = Vector((math.sin(a), 0.0, math.cos(a)))
        p = hit_towards(bvh, Vector((0, y, centre.z)), -d, reach=0.35)
        path.append(p + d * 0.012)
        normals.append(d)
    band = ribbon("band", path, normals, 0.03)
    face_outwards(band)
    solidify(band, 0.008)
    parts = [(band, spec["colour"])]
    for side, c in zip((1, -1), cups, strict=True):
        cup = cylinder_x("cup", c, 0.045, 0.03)
        ring = cylinder_x("ring", c + Vector((side * 0.016, 0, 0)), 0.036, 0.006)
        end = path[-1] if side > 0 else path[0]
        yoke = tube("yoke", [end, Vector((c.x, c.y, c.z + 0.035))], 0.006)
        parts += [(cup, spec["colour"]), (ring, spec["accent"]), (yoke, spec["colour"])]
    for obj, colour in parts:
        skin_rigid(obj, fig.rig, {"Head": 1.0})
        fig.add(obj, colour)
    fig.log.append(f"headphones: {spec['colour']} / {spec['accent']}")


def cylinder_x(name: str, centre: Vector, radius: float, depth: float) -> bpy.types.Object:
    """Closed cylinder along X."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=14, radius1=radius, radius2=radius, depth=depth
    )
    rot = Matrix.Rotation(math.pi / 2, 3, "Y")
    bmesh.ops.rotate(bm, verts=bm.verts, cent=Vector(), matrix=rot)
    bmesh.ops.translate(bm, vec=centre, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name="UVMap")
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def wear_eyepatch(fig: Figure, spec: dict) -> None:
    """A patch over the figure's left eye on a strap around the head."""
    centre, _, left, _ = fig.head_frame()
    face = fig.hull("body", "eyes")
    rings, front = [], []
    for i in range(5):
        row = []
        for k in range(17):
            a = 2 * math.pi * k / 16
            f = (i + 0.25) / 4.25
            u, v = 0.026 * f * math.cos(a), 0.021 * f * math.sin(a)
            target = left + Vector((u, 0, v + 0.004))
            p = hit_towards(face, target, Vector((0, 1, 0)), reach=0.3)
            front.append(p.y)
            row.append(Vector((target.x, p.y, target.z)))
        rings.append(row)
    y0 = min(front) - 0.004
    for row in rings:
        for p in row:
            p.y = min(y0 + 9.0 * ((p.x - left.x) ** 2 + (p.z - left.z) ** 2), p.y - 0.003)
    patch = grid_object("patch", rings)
    face_outwards(patch, Vector((0, -1, 0)))
    solidify(patch, 0.002)
    hull = fig.hull("body", "hair")
    d_e = (left + Vector((0, 0, 0.016)) - centre).normalized()
    q = (Vector((-0.08, 0.0, 0.07))).normalized()
    q = (q - d_e * q.dot(d_e)).normalized()
    path, normals = [], []
    for k in range(41):
        t = 0.2 + (2 * math.pi - 0.4) * k / 40
        d = d_e * math.cos(t) + q * math.sin(t)
        p = hit_towards(hull, centre, -d, reach=0.35)
        path.append(p + d * 0.003)
        normals.append(d)
    strap = ribbon("strap", path, normals, 0.009)
    face_outwards(strap)
    solidify(strap, 0.002)
    for obj in (patch, strap):
        skin_rigid(obj, fig.rig, {"Head": 1.0})
        fig.add(obj, spec["colour"])
    fig.log.append("eyepatch")


def garment_faces(part: Part, which: str) -> np.ndarray:
    """Face selection of a garment region."""
    return region(part, which)


def inflate(part: Part, faces: np.ndarray, amount: float) -> None:
    """Push the vertices of the selected faces outwards along their normals."""
    me = part.obj.data
    me.update()
    vids = {vi for p in me.polygons if faces[p.index] for vi in p.vertices}
    for vi in vids:
        v = me.vertices[vi]
        v.co += v.normal * amount


def wear_hoodie(fig: Figure, spec: dict) -> None:
    """Turn a long-sleeved top into a hoodie: looser, a hood lying on the back, cords, pocket."""
    top = fig.part(spec["garment"])
    faces = garment_faces(top, spec.get("region", "upper"))
    inflate(top, faces, 0.006)
    neck = fig.bone("neck")
    hips = fig.bone("Hips")
    bvh = fig.hull("body", "garment")
    cy = neck.y + 0.012
    z_rim = neck.z - 0.004

    def rim_point(psi: float, lift: float) -> Vector:
        d = Vector((math.sin(psi) * 1.05, math.cos(psi), 0.0)).normalized()
        z = z_rim - 0.06 * (abs(psi) / math.pi) ** 2.5
        hit = hit_towards(bvh, Vector((0.0, cy, z)), -d, reach=0.4)
        return hit + d * lift

    gap = 0.36
    psis = [-math.pi + gap + (2 * math.pi - 2 * gap) * k / 30 for k in range(31)]
    rim_path = [rim_point(p, 0.016) for p in psis]
    radii = [0.012 + 0.006 * math.cos(p / 2) ** 2 for p in psis]
    rim = tube("hood_rim", rim_path, radii, sides=8)
    # The hood itself: a pouch from the back of the rim down the upper back.
    span = 0.55 * math.pi
    cols = 15
    rows = 9
    grid = []
    for r in range(rows):
        t = r / (rows - 1)
        row = []
        for c in range(cols):
            psi = -span + 2 * span * c / (cols - 1)
            s = psi / span
            top_pt = rim_point(psi, 0.012)
            depth = 0.27 * max(1 - s * s, 0.0) ** 0.5
            target = Vector((top_pt.x * (1 - 0.45 * t), cy, top_pt.z - 0.008 - t * depth))
            back = hit_towards(bvh, target, Vector((0, -1, 0)), reach=0.6)
            bulge = 0.014 + 0.045 * math.sin(math.pi * min(t, 1) ** 0.8) * max(1 - s * s, 0) ** 0.5
            p = Vector((target.x, back.y + bulge, target.z))
            row.append(p.lerp(top_pt, 1.0) if r == 0 else p)
        grid.append(row)
    hood = grid_object("hood", grid)
    face_outwards(hood, Vector((0, 1, 0)))
    solidify(hood, 0.005)
    # Cords from the front ends of the rim, lying on the chest.
    cords = []
    for end in (rim_path[0], rim_path[-1]):
        path = []
        for k in range(8):
            z = end.z - 0.015 - 0.16 * k / 7
            target = Vector((end.x * (1.0 + 0.15 * k / 7), cy, z))
            front = hit_towards(bvh, target, Vector((0, 1, 0)), reach=0.6)
            path.append(Vector((target.x, front.y - 0.007, z)))
        cords.append((tube("cord", path[:-1], 0.0035), spec["strings"]))
        cords.append((tube("aglet", path[-2:], 0.0045), spec.get("aglets", spec["strings"])))
    # Kangaroo pocket: a copy of the front belly faces, set off the fabric.
    me = top.obj.data
    co = world_coords(top.obj)
    sel = []
    z_lo, z_hi = hips.z + 0.03, hips.z + 0.2
    for p in me.polygons:
        c = co[list(p.vertices)].mean(axis=0)
        if p.normal.y < -0.3 and abs(c[0]) < 0.13 and z_lo < c[2] < z_hi and faces[p.index]:
            sel.append(p.index)
    pocket = None
    if sel:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        keep = {bm.faces[i] for i in sel}
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES")
        for v in bm.verts:
            v.co = v.co + v.normal * 0.007
        pm = bpy.data.meshes.new("pocket")
        bm.to_mesh(pm)
        bm.free()
        pocket = bpy.data.objects.new("pocket", pm)
        bpy.context.scene.collection.objects.link(pocket)
        pocket.matrix_world = top.obj.matrix_world
        for g in top.obj.vertex_groups:
            pocket.vertex_groups.new(name=g.name)
        # A single sheet: a solid pocket shows its inner faces once LOD1 simplifies it.
        attach(pocket, fig.rig)
    colour = spec["colour"]
    dark = shade(colour, 0.86)
    for obj, col in [(rim, colour), (hood, shade(colour, 0.93)), *cords]:
        skin_like(obj, [top.obj], fig.rig)
        fig.add(obj, col)
    if pocket is not None:
        fig.add(pocket, dark)
    fig.log.append(f"hoodie on {top.asset}: hood, cords, pocket ({len(sel)} faces)")


def torso_hull(fig: Figure) -> BVHTree:
    """Body and garments (straps and bags lie on these, never on hair or head wraps)."""
    return fig.hull("body", "garment")


def wear_hide_under(fig: Figure, spec: dict) -> None:
    """Drop the faces of a garment that overlap another one (a waistband under a tee hem),
    which would otherwise poke through it: a face goes when a short ray from its centre along
    or against its normal meets the covering garment."""
    part = fig.part(spec["garment"])
    bvh = bvh_of([fig.part(spec["cover"]).obj])
    reach = spec.get("reach", 0.03)
    co = world_coords(part.obj)
    turn = part.obj.matrix_world.to_3x3()
    bm = bmesh.new()
    bm.from_mesh(part.obj.data)
    bm.normal_update()
    strict = spec.get("strict", False)
    drop = []
    for f in bm.faces:
        c = Vector(co[[v.index for v in f.verts]].mean(axis=0))
        n = (turn @ f.normal).normalized()
        # strict: the centre and every corner must be covered (the body, where a face only
        # half under a sleeve or collar must stay, or a gap would open at the edge).
        probes = [c] + ([Vector(co[v.index]) for v in f.verts] if strict else [])
        if all(any(bvh.ray_cast(p, d, reach)[0] is not None for d in (n, -n)) for p in probes):
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context="FACES")
    bm.to_mesh(part.obj.data)
    bm.free()
    part.obj.data.update()
    part.regions.clear()
    part.islands = None
    fig.log.append(f"{part.asset}: {len(drop)} faces under {spec['cover']} removed")


def outward_sign(obj: bpy.types.Object) -> float:
    """+1 if the faces of a closed-ish garment are wound outwards, -1 if inwards."""
    me = obj.data
    me.update()
    co = np.array([v.co for v in me.vertices])
    centre = Vector(co.mean(axis=0))
    score = sum(p.normal.dot(p.center - centre) * p.area for p in me.polygons)
    return 1.0 if score >= 0 else -1.0


def tuck_under(
    body: bpy.types.Object, covers: list[bpy.types.Object], reach: float = 0.03, gap: float = 0.004
) -> int:
    """Pull body vertices that poke out through a garment back under it. A vertex counts when
    its nearest garment point lies straight below or above it (not at a garment edge, as on the
    neck just above a collar) and it is less than gap under that surface; it moves to gap under
    the surface. The low-poly body proxy is not the mesh the garments were fitted to, so it
    pokes out at collars and hems. Returns the number of vertices moved."""
    trees = [(bvh_of([c]), outward_sign(c)) for c in covers]
    me = body.data
    mw = body.matrix_world
    inv = mw.inverted()
    moved = 0
    for v in me.vertices:
        p = mw @ v.co
        best = None
        for bvh, sign in trees:
            loc, normal, _, dist = bvh.find_nearest(p, reach)
            if loc is not None and (best is None or dist < best[2]):
                best = (loc, normal.normalized() * sign, dist)
        if best is None:
            continue
        loc, normal, _ = best
        off = p - loc
        s = off.dot(normal)
        if s < -gap or (off - normal * s).length > 0.5 * abs(s) + 0.003:
            continue
        v.co = inv @ (loc - normal * gap)
        moved += 1
    me.update()
    return moved


def bake_masks_covered(
    obj: bpy.types.Object, covers: list[bpy.types.Object], reach: float = 0.08
) -> tuple[int, int]:
    """Like char_mpfb_build.bake_masks, but keep the masked body vertices that a garment does
    not really cover (a ray along the normal misses it), plus one ring of vertices inside every
    garment edge, so no gap opens at sleeve ends, collars and hems. Returns (removed, kept)."""
    masks = [m for m in obj.modifiers if m.type == "MASK" and m.vertex_group]
    if not masks:
        return 0, 0
    me = obj.data
    me.update()
    drop: set[int] = set()
    for mod in masks:
        group = obj.vertex_groups.get(mod.vertex_group)
        index = group.index if group else -1
        for v in me.vertices:
            inside = any(g.group == index and g.weight > mod.threshold for g in v.groups)
            if inside == mod.invert_vertex_group:
                drop.add(v.index)
    bvh = bvh_of(covers)
    co = world_coords(obj)
    turn = obj.matrix_world.to_3x3()
    covered = set()
    for i in drop:
        n = (turn @ me.vertices[i].normal).normalized()
        if bvh.ray_cast(Vector(co[i]), n, reach)[0] is not None:
            covered.add(i)
    ring: dict[int, set[int]] = {}
    for e in me.edges:
        a, b = e.vertices
        ring.setdefault(a, set()).add(b)
        ring.setdefault(b, set()).add(a)
    inner = {i for i in covered if ring.get(i, set()) <= covered}
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in sorted(inner)], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    for mod in masks:
        obj.modifiers.remove(mod)
    return len(inner), len(drop) - len(inner)


def wear_loosen(fig: Figure, spec: dict) -> None:
    """Push a tight garment off the body, e.g. a tee whose hem cuts into the trousers."""
    part = fig.part(spec["garment"])
    inflate(part, np.ones(len(part.obj.data.polygons), bool), spec.get("amount", 0.006))
    fig.log.append(f"{part.asset}: loosened by {spec.get('amount', 0.006)} m")


def wear_backpack(fig: Figure, spec: dict) -> None:
    """A laptop backpack on the upper back with two shoulder straps."""
    bvh = torso_hull(fig)
    shoulder_z = (fig.bone("LeftArm").z + fig.bone("RightArm").z) / 2
    top_z = shoulder_z - 0.05
    h, w, d = 0.4, 0.29, 0.11
    # Rest on the shoulder blades (upper samples) and lean with the back below them: the
    # highest point of a loose tee alone left the pack hovering a few cm off the back.
    upper = [
        hit_towards(bvh, Vector((x, 0, top_z - 0.06)), Vector((0, -1, 0)), reach=0.6).y
        for x in (-0.1, 0.0, 0.1)
    ]
    lower = [
        hit_towards(bvh, Vector((x, 0, top_z - h + 0.04)), Vector((0, -1, 0)), reach=0.6).y
        for x in (-0.1, 0.0, 0.1)
    ]
    y_top, y_low = sorted(upper)[1], sorted(lower)[1]
    tilt = math.atan2(y_top - y_low, h - 0.1)
    back_y = (y_top + y_low) / 2
    pack = box("backpack", (w, d, h), bevel=0.025, segments=4)
    pack.data.transform(
        Matrix.Translation((0.0, back_y + 0.004 + d / 2, top_z - h / 2))
        @ Matrix.Rotation(-tilt, 4, "X")
    )
    zip_line = tube(
        "zip",
        [Vector((x, y_top + 0.004 + d + 0.002, top_z - 0.05)) for x in (-0.11, 0.0, 0.11)],
        0.004,
    )
    parts = [(pack, spec["colour"]), (zip_line, spec["accent"])]
    for side in (1, -1):
        x = side * 0.11
        pivot = Vector((x, (back_y + fig.bone("Spine").y) / 2 - 0.02, shoulder_z - 0.07))
        path, normals = [], []
        for k in range(19):
            beta = math.radians(-15 + 250 * k / 18)
            dvec = Vector((0.0, math.cos(beta), math.sin(beta)))
            # Lie on the highest point under the strap's width, so its edges do not sink into
            # a curved chest.
            lift = max(
                (hit_towards(bvh, pivot + Vector((dx, 0, 0)), -dvec, reach=0.5) - pivot).dot(dvec)
                for dx in (-0.024, -0.012, 0.0, 0.012, 0.024)
            )
            path.append(pivot + dvec * (lift + 0.007))
            normals.append(dvec)
        strap = ribbon("strap", path, normals, 0.042)
        face_outwards(strap)
        solidify(strap, 0.004)
        parts.append((strap, spec.get("straps", spec["colour"])))
    skin_rigid(pack, fig.rig, {"Spine": 0.55, "Spine01": 0.45})
    skin_rigid(zip_line, fig.rig, {"Spine": 0.55, "Spine01": 0.45})
    fig.add(pack, spec["colour"])
    fig.add(zip_line, spec["accent"])
    tops = [p.obj for p in fig.kind("garment")] or [fig.kind("body")[0].obj]
    for obj, colour in parts[2:]:
        skin_like(obj, tops, fig.rig)
        fig.add(obj, colour)
    fig.log.append("backpack")


def smooth_path(path: list[Vector], passes: int = 3) -> list[Vector]:
    """Moving average over inner points (the ends stay), keeping each point at least as far
    out along y as before, so a strap laid on folds and a hood rim runs straight."""
    out = [p.copy() for p in path]
    for _ in range(passes):
        prev = [p.copy() for p in out]
        for i in range(1, len(out) - 1):
            avg = (prev[i - 1] + prev[i] * 2 + prev[i + 1]) / 4
            sign = 1.0 if path[i].y >= 0 else -1.0
            avg.y = sign * max(sign * avg.y, sign * path[i].y)
            out[i] = avg
    return out


def wear_messenger(fig: Figure, spec: dict) -> None:
    """A messenger bag on the back of the left hip, strap over the right shoulder."""
    bvh = torso_hull(fig)
    hips = fig.bone("Hips")
    shoulder = fig.bone("RightArm")
    w, h, d = 0.34, 0.25, 0.075
    centre_xz = (0.1, hips.z - 0.03)
    back_y = max(
        hit_towards(bvh, Vector((x, 0, z)), Vector((0, -1, 0)), reach=0.6).y
        for x in (centre_xz[0] - 0.12, centre_xz[0], centre_xz[0] + 0.12)
        for z in (centre_xz[1] + 0.1, centre_xz[1], centre_xz[1] - 0.1)
    )
    bag = box("bag", (w, d, h), bevel=0.012, segments=3)
    bag.data.transform(
        Matrix.Translation((centre_xz[0], back_y + 0.01 + d / 2, centre_xz[1]))
        @ Matrix.Rotation(math.radians(12), 4, "Z")
    )
    flap = box("flap", (w + 0.008, 0.012, h * 0.62), bevel=0.004)
    flap.data.transform(
        Matrix.Translation((centre_xz[0], back_y + 0.01 + d + 0.004, centre_xz[1] + h * 0.19))
        @ Matrix.Rotation(math.radians(12), 4, "Z")
    )
    a = Vector((shoulder.x * 0.75, 0, shoulder.z + 0.04))
    b = Vector((centre_xz[0] + w / 2 - 0.03, 0, centre_xz[1] + h / 2))
    straps = []
    for facing in (-1, 1):
        path, normals = [], []
        for k in range(13):
            t = k / 12
            p = a.lerp(b, t)
            target = Vector((p.x, 0, p.z))
            hit = hit_towards(bvh, target, Vector((0, -facing, 0)), reach=0.6)
            n = Vector((0, facing, 0))
            path.append(hit + n * 0.006)
            normals.append(n)
        straps.append(ribbon("strap", smooth_path(path), normals, 0.035))
    over = []
    front, back = straps[0].data.vertices, straps[1].data.vertices
    y0 = (front[0].co.y + front[1].co.y) / 2
    y1 = (back[0].co.y + back[1].co.y) / 2
    path, normals = [], []
    for k in range(9):
        y = y0 + (y1 - y0) * k / 8
        hit = hit_towards(bvh, Vector((a.x, y, a.z)), Vector((0, 0, -1)), reach=0.4)
        path.append(hit + Vector((0, 0, 0.006)))
        normals.append(Vector((0, 0, 1)))
    over.append(ribbon("strap_top", path, normals, 0.035))
    for obj, out in zip(straps + over, ((0, -1, 0), (0, 1, 0), (0, 0, 1)), strict=True):
        face_outwards(obj, Vector(out))
        solidify(obj, 0.004)
    skin_rigid(bag, fig.rig, {"Hips": 0.7, "Spine02": 0.3})
    skin_rigid(flap, fig.rig, {"Hips": 0.7, "Spine02": 0.3})
    fig.add(bag, spec["colour"])
    fig.add(flap, spec.get("flap", spec["colour"]))
    tops = [p.obj for p in fig.kind("garment")] or [fig.kind("body")[0].obj]
    for obj in straps + over:
        skin_like(obj, tops, fig.rig)
        fig.add(obj, spec["strap"])
    fig.log.append("messenger bag")


def wear_lanyard(fig: Figure, spec: dict) -> None:
    """A cord around the neck with a badge on the chest (the host)."""
    bvh = torso_hull(fig)
    neck = fig.bone("neck")
    badge_z = neck.z - 0.21
    ring = []
    for k in range(13):
        a = math.pi * k / 12
        d = Vector((math.cos(a), math.sin(a), 0.0))
        p = hit_towards(bvh, Vector((0.0, neck.y, neck.z - 0.015)), -d, reach=0.4)
        ring.append(p + d * 0.004)

    def down_the_chest(start: Vector) -> list[Vector]:
        pts = []
        for k in range(1, 9):
            t = k / 8
            target = Vector((start.x * (1 - t), neck.y, start.z + (badge_z - start.z) * t))
            hit = hit_towards(bvh, target, Vector((0, 1, 0)), reach=0.5)
            pts.append(hit + Vector((0, -0.004, 0)))
        return pts

    path = list(reversed(down_the_chest(ring[0]))) + ring + down_the_chest(ring[-1])
    cord = tube("lanyard", path, 0.0025, sides=5)
    front = hit_towards(bvh, Vector((0.0, neck.y, badge_z - 0.045)), Vector((0, 1, 0)), reach=0.5)
    card = box("badge", (0.06, 0.004, 0.085))
    card.data.transform(Matrix.Translation(front + Vector((0, -0.009, 0))))
    skin_like(cord, [p.obj for p in fig.kind("garment")], fig.rig)
    fig.add(cord, spec["cord"])
    skin_rigid(card, fig.rig, {"Spine": 1.0})
    fig.add(card, spec["card"])
    fig.log.append("lanyard")


WEAR = {
    "hoodie": wear_hoodie,
    "bandana": wear_wrap,
    "headscarf": wear_wrap,
    "headband": wear_wrap,
    "headphones": wear_headphones,
    "eyepatch": wear_eyepatch,
    "backpack": wear_backpack,
    "messenger": wear_messenger,
    "lanyard": wear_lanyard,
    "loosen": wear_loosen,
    "hide_under": wear_hide_under,
}


# --- decimation and merging --------------------------------------------------------------


def decimate(part: Part, ratio: float) -> None:
    """Collapse-decimate a part (vertex groups and UVs are interpolated)."""
    obj = part.obj
    arm = [m for m in obj.modifiers if m.type == "ARMATURE"]
    for m in arm:
        m.show_viewport = False
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = ratio
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for m in arm:
        m.show_viewport = True


def pack_squares(items: list[tuple[str, int]], width: int, height: int) -> dict | None:
    """Place power-of-two squares (largest first) into a width x height atlas."""
    side = min(width, height)
    free = [(x, y, side) for x in range(0, width, side) for y in range(0, height, side)]
    out = {}
    for key, size in sorted(items, key=lambda t: (-t[1], t[0])):
        fits = sorted((f for f in free if f[2] >= size), key=lambda f: (f[2], f[1], f[0]))
        if not fits:
            return None
        x, y, s = fits[0]
        free.remove(fits[0])
        while s > size:
            s //= 2
            free += [(x + s, y, s), (x, y + s, s), (x + s, y + s, s)]
        out[key] = (x, y, size)
    return out


def atlas_layout(items: list[tuple[str, int]]) -> tuple[int, int, dict]:
    """Smallest atlas (512x256 up to 2048x2048) that holds the squares."""
    for w, h in ((256, 256), (512, 256), (512, 512), (1024, 512), (1024, 1024), (2048, 1024)):
        if max((s for _, s in items), default=0) > min(w, h):
            continue
        layout = pack_squares(items, w, h)
        if layout is not None:
            return w, h, layout
    raise RuntimeError("atlas overflow")


def palette_tile(fig: Figure) -> np.ndarray:
    """Flat colour swatches, SWATCH px each, row by row."""
    size = TILE["palette"]
    arr = np.ones((size, size, 4), np.float32)
    per_row = size // SWATCH
    for colour, i in fig.palette.items():
        r, c = divmod(i, per_row)
        arr[r * SWATCH : (r + 1) * SWATCH, c * SWATCH : (c + 1) * SWATCH, :3] = rgb(colour)
    return arr


def merge(fig: Figure, name: str) -> bpy.types.Object:
    """Atlas every texture, remap UVs, join all meshes; returns the single figure mesh."""
    parts = fig.parts + fig.accessories
    if len(fig.palette) > (TILE["palette"] // SWATCH) ** 2:
        raise RuntimeError("palette full")
    groups: dict[str, list[tuple[str, int]]] = {"opaque": [], "cutout": []}
    images: dict[str, np.ndarray] = {}
    for i, part in enumerate(parts):
        if part.tile == "palette":
            continue
        key = part.tile if part.tile.startswith("pattern:") else f"{i}:{part.asset}"
        part.tile = key
        role = "cutout" if part.kind in CUTOUT else "opaque"
        if key not in images:
            images[key] = part.pixels
            groups[role].append((key, part.pixels.shape[0]))
    if fig.palette:
        images["palette"] = palette_tile(fig)
        groups["opaque"].append(("palette", TILE["palette"]))
    materials = {}
    rects = {}
    for role, items in groups.items():
        if not items:
            continue
        w, h, layout = atlas_layout(items)
        atlas = np.zeros((h, w, 4), np.float32)
        if role == "opaque":
            atlas[..., 3] = 1
        for key, (x, y, s) in layout.items():
            atlas[y : y + s, x : x + s] = images[key]
            rects[key] = (role, x / w, y / h, s / w, s / h, 1 / w, 1 / h)
        img = save_image(f"{name}_{role}", atlas, fig.folder)
        mat = bpy.data.materials.new(f"{role}:atlas:{name}")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        bsdf = nodes["Principled BSDF"]
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = img
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if role == "cutout":
            mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        bsdf.inputs["Roughness"].default_value = 0.85
        bsdf.inputs["Metallic"].default_value = 0.0
        materials[role] = mat
        fig.log.append(f"atlas {role}: {w}x{h}, {len(layout)} tiles")
    per_row = TILE["palette"] // SWATCH
    for part in parts:
        me = part.obj.data
        for layer in list(me.uv_layers):
            if layer != me.uv_layers.active:
                me.uv_layers.remove(layer)
        me.uv_layers.active.name = "UVMap"
        uv = loop_uvs(me)
        if part.tile == "palette":
            role, x, y, sw, sh, px, py = rects["palette"]
            r, c = divmod(fig.palette[part.swatch], per_row)
            u = x + (c + 0.5) * SWATCH / TILE["palette"] * sw
            v = y + (r + 0.5) * SWATCH / TILE["palette"] * sh
            uv[:] = (u, v)
        else:
            role, x, y, sw, sh, px, py = rects[part.tile]
            uv = np.clip(uv, 0.0, 1.0)
            uv[:, 0] = x + px + uv[:, 0] * (sw - 2 * px)
            uv[:, 1] = y + py + uv[:, 1] * (sh - 2 * py)
        me.uv_layers.active.data.foreach_set("uv", uv.ravel())
        me.materials.clear()
        me.materials.append(materials[role])
    body = fig.kind("body")[0].obj
    objs = [p.obj for p in parts]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    with bpy.context.temp_override(
        active_object=body, object=body, selected_objects=objs, selected_editable_objects=objs
    ):
        bpy.ops.object.join()
    body.name = name
    body.data.name = name
    order = sorted(body.data.materials, key=lambda m: not m.name.startswith("opaque"))
    if [m.name for m in order] != [m.name for m in body.data.materials]:
        fig.log.append("material order: " + ", ".join(m.name for m in body.data.materials))
    return body
