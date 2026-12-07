"""Game files of the nine story figures from their Meshy models (Felix's yes, 2026-12-01).

The eight humans become one rigged GLB each in the roster format: the Meshy auto-rig (24 joints)
with the clips idle, walk and run. Meshy delivers walk and run; the idle is built here (see
idle_tracks). Racoodni, a raccoon without rig, becomes a static GLB. Both are shrunk with the
glTF-Transform 4.5 CLI (meshopt, WebP textures, simplify). Recipe, sources and pins are in
story_meshy.json; the files live below the asset base and are pinned in own.json as well.

    uv run python -m tools.assets.story_meshy --src DIR   build from the Meshy folder, pin, install
    uv run python -m tools.assets.story_meshy --check     verify the installed files

DIR holds the Meshy downloads (<name>-rigged/-walking/-running.glb, <name>-mesh.glb, tasks.json).
They are only read. Set GLTF_TRANSFORM to the CLI command (default: npx @gltf-transform/cli@4.5.1).
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from . import glb, own

log = logging.getLogger("assets")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("story_meshy.json")
DEST = "apps/web/public/assets/models/story"
GLTF_TRANSFORM = "npx --yes @gltf-transform/cli@4.5.1"
LICENSE = "own asset of the project owner (Meshy output, paid plan)"
CLIPS = {"walk": "walking", "run": "running"}
# Joints whose idle pose is the mean of the walk cycle: the arms hang where they swing.
ARM_JOINTS = ("Shoulder", "Arm", "ForeArm", "Hand")
# Breathing idle: one loop of IDLE_SECONDS keyed every IDLE_STEP seconds. Each swaying joint
# turns about a model axis (x pitches forwards, y turns left) by amplitude degrees, phase in
# loops; the spine joints add up to about 1.5 degrees of chest pitch.
IDLE_SECONDS = 4.0
IDLE_STEP = 0.25
IDLE_SWAY = (
    ("Spine01", (1.0, 0.0, 0.0), 0.75, 0.0),
    ("Spine", (1.0, 0.0, 0.0), 0.75, 0.0),
    ("Head", (0.0, 1.0, 0.0), 3.0, 0.25),
    ("LeftArm", (1.0, 0.0, 0.0), 2.0, 0.5),
    ("RightArm", (1.0, 0.0, 0.0), 2.0, 0.5),
)
_COMPONENTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
IDENTITY = {
    "matrix": [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    "translation": [0, 0, 0],
    "rotation": [0, 0, 0, 1],
    "scale": [1, 1, 1],
}
_DTYPES = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}

Doc = dict[str, Any]


def read_accessor(doc: Doc, binary: bytes, index: int) -> np.ndarray:
    """Values of a plain (uncompressed, unstrided) accessor, one row per element."""
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    width = _COMPONENTS[acc["type"]]
    offset = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    data = np.frombuffer(binary, _DTYPES[acc["componentType"]], acc["count"] * width, offset)
    return data.reshape(acc["count"], width)


def mean_quaternion(quats: np.ndarray) -> np.ndarray:
    """Normalised mean of unit quaternions (x, y, z, w) after aligning their signs."""
    aligned = np.where((quats @ quats[0] < 0)[:, None], -quats, quats)
    mean = aligned.mean(axis=0)
    return mean / np.linalg.norm(mean)


def clip_tracks(doc: Doc, binary: bytes) -> dict[tuple[str, str], tuple[np.ndarray, np.ndarray]]:
    """Tracks of the first animation as (joint name, path) -> (times from 0, values)."""
    tracks = {}
    anim = doc["animations"][0]
    for channel in anim["channels"]:
        sampler = anim["samplers"][channel["sampler"]]
        if sampler.get("interpolation", "LINEAR") != "LINEAR":
            raise ValueError("only linear Meshy clips are supported")
        times = read_accessor(doc, binary, sampler["input"])[:, 0].astype("<f4")
        values = read_accessor(doc, binary, sampler["output"]).astype("<f4")
        name = doc["nodes"][channel["target"]["node"]]["name"]
        tracks[(name, channel["target"]["path"])] = (times - times[0], values)
    return tracks


def quat_mul(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Hamilton product of quaternions (x, y, z, w): rotate by b, then by a."""
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return np.array(
        [
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz,
        ]
    )


def quat_inv(q: np.ndarray) -> np.ndarray:
    """Inverse of a unit quaternion (x, y, z, w)."""
    return np.array([-q[0], -q[1], -q[2], q[3]])


def axis_angle(axis: tuple[float, float, float], degrees: float) -> np.ndarray:
    """Unit quaternion (x, y, z, w) turning by degrees about axis."""
    half = np.radians(degrees) / 2
    return np.array([*(np.asarray(axis) / np.linalg.norm(axis) * np.sin(half)), np.cos(half)])


def idle_tracks(doc: Doc, walk: dict) -> dict[tuple[str, str], tuple[np.ndarray, np.ndarray]]:
    """Breathing loop on the standing pose: rig rest pose, arms at the mean of the walk cycle.

    IDLE_SWAY turns some joints on a sine about model axes; the turn is moved into each joint's
    frame through the standing pose of its parents, so the axes hold whatever the rig's bones.
    """
    nodes = {node.get("name"): node for node in doc["nodes"]}
    parent = {
        doc["nodes"][child].get("name"): node.get("name")
        for node in doc["nodes"]
        for child in node.get("children", [])
    }
    pose: dict[tuple[str, str], np.ndarray] = {}
    for name, path in walk:
        if path == "scale":
            continue
        if path == "rotation" and name.removeprefix("Left").removeprefix("Right") in ARM_JOINTS:
            pose[(name, path)] = mean_quaternion(walk[(name, path)][1].astype(float))
        else:
            rest = {"rotation": [0, 0, 0, 1], "translation": [0, 0, 0]}[path]
            pose[(name, path)] = np.asarray(nodes[name].get(path, rest), float)

    def standing(name: str | None) -> np.ndarray:
        """Model-space rotation of a joint in the standing pose."""
        if name is None:
            return np.array([0.0, 0.0, 0.0, 1.0])
        own = pose.get((name, "rotation"), np.asarray(nodes[name].get("rotation", [0, 0, 0, 1])))
        return quat_mul(standing(parent.get(name)), own)

    still = np.array([0, IDLE_SECONDS], "<f4")
    tracks = {key: (still, np.tile(value.astype("<f4"), (2, 1))) for key, value in pose.items()}
    times = np.arange(0, IDLE_SECONDS + IDLE_STEP / 2, IDLE_STEP).astype("<f4")
    for name, axis, degrees, phase in IDLE_SWAY:
        if (name, "rotation") not in pose:
            continue
        frame = standing(parent.get(name))
        keys = []
        for t in times:
            turn = axis_angle(axis, degrees * np.sin(2 * np.pi * (t / IDLE_SECONDS + phase)))
            local = quat_mul(quat_mul(quat_inv(frame), turn), frame)
            keys.append(quat_mul(local, pose[(name, "rotation")]))
        tracks[(name, "rotation")] = (times, np.array(keys, "<f4"))
    return tracks


def append_accessor(doc: Doc, out: bytearray, values: np.ndarray, kind: str) -> int:
    """Append float values as a new accessor (with bounds) to the document; returns its index."""
    values = np.ascontiguousarray(values, "<f4")
    out.extend(b"\0" * (-len(out) % 4))
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(out), "byteLength": values.nbytes})
    out.extend(values.tobytes())
    rows = values.reshape(len(values), -1)
    doc["accessors"].append(
        {
            "bufferView": len(doc["bufferViews"]) - 1,
            "componentType": 5126,
            "count": len(values),
            "type": kind,
            "min": rows.min(axis=0).tolist(),
            "max": rows.max(axis=0).tolist(),
        }
    )
    doc["buffers"] = [{"byteLength": len(out)}]
    return len(doc["accessors"]) - 1


def smooth_normals(
    points: np.ndarray, normals: np.ndarray, tris: np.ndarray, crease_deg: float
) -> np.ndarray:
    """Area-weighted normals across UV seams; faces past the crease angle stay apart.

    Meshy splits vertices at every UV seam and gives the copies differing normals, which shades
    faces as facets. Each vertex gets the mean of the faces around its position whose normal is
    within crease_deg of its own, so sharp edges and back-to-back sheets keep their sides.
    """
    key = np.unique(np.round(points, 6), axis=0, return_inverse=True)[1].ravel()
    area = np.cross(
        points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]]
    )
    unit = area / np.maximum(np.linalg.norm(area, axis=1, keepdims=True), 1e-20)
    corner_pos = key[tris].ravel()
    order = np.argsort(corner_pos, kind="stable")
    corner_face = np.repeat(np.arange(len(tris)), 3)[order]
    counts = np.bincount(corner_pos, minlength=key.max() + 1)
    starts = np.cumsum(counts) - counts
    per_vertex = counts[key]
    vertex = np.repeat(np.arange(len(points)), per_vertex)
    offset = np.arange(per_vertex.sum()) - np.repeat(np.cumsum(per_vertex) - per_vertex, per_vertex)
    face = corner_face[np.repeat(starts[key], per_vertex) + offset]
    keep = np.einsum("ij,ij->i", unit[face], normals[vertex]) > np.cos(np.radians(crease_deg))
    summed = np.zeros_like(points)
    np.add.at(summed, vertex[keep], area[face[keep]])
    length = np.linalg.norm(summed, axis=1, keepdims=True)
    return np.where(length > 1e-20, summed / np.maximum(length, 1e-20), normals)


def resmooth(doc: Doc, binary: bytes, out: bytearray, crease_deg: float) -> None:
    """Replace the normals of every indexed primitive with smooth_normals."""
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            attrs = primitive["attributes"]
            points = read_accessor(doc, binary, attrs["POSITION"]).astype(float)
            normals = read_accessor(doc, binary, attrs["NORMAL"]).astype(float)
            tris = read_accessor(doc, binary, primitive["indices"]).reshape(-1, 3).astype(np.int64)
            smooth = smooth_normals(points, normals, tris, crease_deg)
            attrs["NORMAL"] = append_accessor(doc, out, smooth, "VEC3")


def box_blur(plane: np.ndarray, radius: int) -> np.ndarray:
    """Mean over a (2 radius + 1) square around each pixel, edges clamped; any trailing axes."""
    out = plane.astype(float)
    for axis in (0, 1):
        pad = [(0, 0)] * out.ndim
        pad[axis] = (radius + 1, radius)
        sums = np.cumsum(np.pad(out, pad, mode="edge"), axis=axis)
        size = out.shape[axis]
        upper = np.take(sums, np.arange(2 * radius + 1, 2 * radius + 1 + size), axis=axis)
        lower = np.take(sums, np.arange(size), axis=axis)
        out = (upper - lower) / (2 * radius + 1)
    return out


def soft_blur(plane: np.ndarray, radius: int) -> np.ndarray:
    """Three box blurs: close to a Gaussian of sigma about radius."""
    for _ in range(3):
        plane = box_blur(plane, radius)
    return plane


def region_faces(
    points: np.ndarray, tris: np.ndarray, low: list[float], high: list[float], side: float
) -> np.ndarray:
    """Triangles whose centre lies in the box low..high and whose normal faces sideways (|x|)."""
    centre = points[tris].mean(axis=1)
    inside = np.all((centre >= low) & (centre <= high), axis=1)
    normal = np.cross(
        points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]]
    )
    length = np.maximum(np.linalg.norm(normal, axis=1), 1e-20)
    return inside & (np.abs(normal[:, 0]) / length >= side)


# Barycentric sample points per face for its plain colour: centre, inner ring, near the corners.
_SAMPLES = np.array(
    [
        [1, 1, 1],
        [4, 1, 1],
        [1, 4, 1],
        [1, 1, 4],
        [2, 2, 1],
        [2, 1, 2],
        [1, 2, 2],
        [6, 1, 1],
        [1, 6, 1],
        [1, 1, 6],
        [3, 3, 1],
        [1, 3, 3],
    ],
    float,
)
_SAMPLES /= _SAMPLES.sum(axis=1, keepdims=True)
_LUMA = np.array([0.2126, 0.7152, 0.0722])


def face_colours(image: np.ndarray, uv: np.ndarray, tris: np.ndarray) -> np.ndarray:
    """Plain colour of each face: the median of the texture at _SAMPLES, so thin lines drop out."""
    height, width = image.shape[:2]
    at = np.einsum("sk,fkc->fsc", _SAMPLES, uv[tris])
    cols = np.clip((at[..., 0] * width).astype(int), 0, width - 1)
    rows = np.clip((at[..., 1] * height).astype(int), 0, height - 1)
    return np.median(image[rows, cols], axis=1)


def smooth_colours(
    key: np.ndarray,
    tris: np.ndarray,
    colour: np.ndarray,
    free: np.ndarray,
    held: np.ndarray,
    steps: int,
) -> np.ndarray:
    """Colour per position key after smoothing the free faces over the surface.

    A position key joins the copies of a vertex that Meshy split at UV seams, so the smoothing
    runs over the 3D surface, not the UV atlas. Only free and held faces count; held faces keep
    their colour and hold the rim, so the repaint meets them without a step, and other faces
    (another material) do not tint it.
    """
    corners = key[tris]
    counted = free | held
    count = np.bincount(corners[counted].ravel(), minlength=key.max() + 1).astype(float)
    colour = colour.copy()

    def per_vertex() -> np.ndarray:
        summed = np.zeros((len(count), 3))
        np.add.at(summed, corners[counted].ravel(), np.repeat(colour[counted], 3, axis=0))
        return summed / np.maximum(count, 1)[:, None]

    for _ in range(steps):
        colour[free] = per_vertex()[corners[free]].mean(axis=1)
    return per_vertex()


def repaint_faces(
    image: np.ndarray,
    uv: np.ndarray,
    tris: np.ndarray,
    corner_colour: np.ndarray,
    grain: np.ndarray,
    grow_px: float,
) -> np.ndarray:
    """Fill each face's UV triangle (grown by grow_px) with its corner colours plus grain."""
    height, width = image.shape[:2]
    out = image.copy()
    top = np.array([width - 1, height - 1])
    for tri, colours in zip(uv[tris] * [width, height], corner_colour, strict=True):
        low = np.clip(np.floor(tri.min(axis=0) - grow_px).astype(int), 0, top)
        high = np.clip(np.ceil(tri.max(axis=0) + grow_px).astype(int), 0, top)
        xs, ys = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
        a, b, c = tri
        det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(det) < 1e-9:
            continue
        px, py = xs + 0.5 - c[0], ys + 0.5 - c[1]
        w0 = ((b[1] - c[1]) * px + (c[0] - b[0]) * py) / det
        w1 = ((c[1] - a[1]) * px + (a[0] - c[0]) * py) / det
        weights = np.stack([w0, w1, 1 - w0 - w1], axis=-1)
        # A pixel may lie up to grow_px outside an edge; in barycentric terms that is about
        # grow_px over the triangle's height on that edge.
        edges = [np.linalg.norm(b - c), np.linalg.norm(c - a), np.linalg.norm(a - b)]
        heights = abs(det) / np.maximum(edges, 1e-9)
        inside = np.all(weights >= -grow_px / heights, axis=-1)
        weights = np.clip(weights, 0, None)
        weights /= np.maximum(weights.sum(axis=-1, keepdims=True), 1e-9)
        fill = np.clip(weights @ colours + grain[ys, xs], 0, 1)
        out[ys[inside], xs[inside]] = fill[inside]
    return out


def plain_regions(
    doc: Doc, binary: bytes, out: bytearray, regions: list[dict], recipe: dict
) -> int:
    """Repaint marks off the base colour texture where regions cover the mesh; returns pixels.

    Each region is a box (metres, rest pose of the rigged mesh) and a side threshold. Its faces
    on light material (plain colour brighter than min_light) are repainted as their colour
    smoothed over the surface (smooth_steps) plus the texture's grain finer than two pixels,
    clipped to grain: printed marks and their lines go, the surface stays.
    """
    primitive = doc["meshes"][0]["primitives"][0]
    attrs = primitive["attributes"]
    points = read_accessor(doc, binary, attrs["POSITION"]).astype(float)
    uv = read_accessor(doc, binary, attrs["TEXCOORD_0"]).astype(float)
    tris = read_accessor(doc, binary, primitive["indices"]).reshape(-1, 3).astype(np.int64)
    material = doc["materials"][primitive["material"]]
    texture = doc["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
    image_doc = doc["images"][texture["source"]]
    view = doc["bufferViews"][image_doc["bufferView"]]
    start = view.get("byteOffset", 0)
    image = Image.open(io.BytesIO(binary[start : start + view["byteLength"]])).convert("RGB")
    pixels = np.asarray(image, float) / 255
    colour = face_colours(pixels, uv, tris)
    chosen = np.zeros(len(tris), bool)
    for region in regions:
        chosen |= region_faces(points, tris, region["low"], region["high"], region["side"])
    light = colour @ _LUMA > recipe["min_light"]
    chosen &= light
    key = np.unique(np.round(points, 6), axis=0, return_inverse=True)[1].ravel()
    vertex = smooth_colours(key, tris, colour, chosen, light & ~chosen, recipe["smooth_steps"])
    grain = np.clip(pixels - soft_blur(pixels, 1), -recipe["grain"], recipe["grain"])
    plain = repaint_faces(
        pixels, uv, tris[chosen], vertex[key[tris[chosen]]], grain, recipe["grow_px"]
    )
    encoded = io.BytesIO()
    Image.fromarray(np.rint(plain * 255).astype(np.uint8)).save(encoded, "PNG")
    out.extend(b"\0" * (-len(out) % 4))
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(out), "byteLength": encoded.tell()})
    out.extend(encoded.getvalue())
    doc["buffers"] = [{"byteLength": len(out)}]
    image_doc |= {"bufferView": len(doc["bufferViews"]) - 1, "mimeType": "image/png"}
    return int(np.count_nonzero(np.abs(plain - pixels).max(axis=2) > 1 / 255))


def merge_clips(
    rigged: bytes,
    clips: dict[str, bytes],
    crease_deg: float,
    plain: list[dict] | None = None,
    plain_recipe: dict | None = None,
) -> bytes:
    """Rigged Meshy GLB with smooth normals, idle and the given clips instead of its bind pose.

    plain lists texture regions to clear of marks (plain_regions) with plain_recipe.
    """
    doc, binary = glb.read_glb(rigged)
    out = bytearray(binary)
    if plain:
        changed = plain_regions(doc, binary, out, plain, plain_recipe or {})
        log.info("plain texture: %d pixels painted over", changed)
    joints = {node.get("name"): i for i, node in enumerate(doc["nodes"])}
    named: dict[str, dict] = {}
    for clip, data in clips.items():
        other, other_bin = glb.read_glb(data)
        names = [node.get("name") for node in other["nodes"]]
        if names != [node.get("name") for node in doc["nodes"]]:
            raise ValueError(f"clip {clip} has another skeleton")
        named[clip] = clip_tracks(other, other_bin)
    named = {"idle": idle_tracks(doc, named["walk"]), **named}
    doc["animations"] = []
    for clip, tracks in named.items():
        samplers, channels = [], []
        for (name, path), (times, values) in tracks.items():
            kind = "VEC4" if path == "rotation" else "VEC3"
            samplers.append(
                {
                    "input": append_accessor(doc, out, times, "SCALAR"),
                    "output": append_accessor(doc, out, values, kind),
                    "interpolation": "LINEAR",
                }
            )
            channels.append(
                {
                    "sampler": len(samplers) - 1,
                    "target": {"node": joints[name], "path": path},
                }
            )
        doc["animations"].append({"name": clip, "samplers": samplers, "channels": channels})
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            primitive["attributes"].pop("TANGENT", None)
    resmooth(doc, binary, out, crease_deg)
    return glb.write_glb(doc, bytes(out))


def place_static(mesh: bytes, length_m: float, crease_deg: float) -> bytes:
    """Static Meshy mesh with smooth normals, z extent length_m, centred, standing on y = 0."""
    doc, binary = glb.read_glb(mesh)
    out = bytearray(binary)
    node = doc["nodes"][0]
    moved = any(node.get(k) not in (None, v) for k, v in IDENTITY.items())
    if len(doc["meshes"]) != 1 or len(doc["nodes"]) != 1 or moved:
        raise ValueError("expected one untransformed mesh")
    resmooth(doc, binary, out, crease_deg)
    attrs = doc["meshes"][0]["primitives"][0]["attributes"]
    points = read_accessor(doc, binary, attrs["POSITION"]).astype(float)
    low, high = points.min(axis=0), points.max(axis=0)
    centre = (low + high) / 2
    centre[1] = low[1]
    placed = (points - centre) * (length_m / (high[2] - low[2]))
    attrs["POSITION"] = append_accessor(doc, out, placed, "VEC3")
    return glb.write_glb(doc, bytes(out))


def triangles(data: bytes) -> int:
    """Triangles over all primitives, from the accessor counts in the JSON chunk."""
    doc, _ = glb.read_glb(data)
    total = 0
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            index = primitive.get("indices", primitive["attributes"]["POSITION"])
            total += doc["accessors"][index]["count"] // 3
    return total


def shrink(raw: Path, out: Path, recipe: dict) -> None:
    """Texture to WebP at texture_px, then a light simplify and meshopt, via glTF-Transform."""
    cli = shlex.split(os.environ.get("GLTF_TRANSFORM", GLTF_TRANSFORM), posix=False)
    found = shutil.which(cli[0])
    if found is None:
        raise SystemExit(f"glTF-Transform not found: {cli[0]}")
    px = str(recipe["texture_px"])
    sized, webp = out.with_suffix(".sized.glb"), out.with_suffix(".webp.glb")
    steps = [
        ["resize", str(raw), str(sized), "--width", px, "--height", px],
        ["webp", str(sized), str(webp), "--quality", str(recipe["webp_quality"])],
        [
            "optimize",
            str(webp),
            str(out),
            "--compress",
            "meshopt",
            "--texture-compress",
            "false",
            "--simplify-ratio",
            str(recipe["simplify_ratio"]),
            "--simplify-error",
            str(recipe["simplify_error"]),
        ],
    ]
    for step in steps:
        subprocess.run([found, *cli[1:], *step], check=True, stdout=subprocess.DEVNULL)


def sha256_bytes(data: bytes) -> str:
    """Hex sha256 of some bytes."""
    return hashlib.sha256(data).hexdigest()


def source_files(name: str, rigged: bool) -> dict[str, str]:
    """Role to Meshy file name for one figure."""
    if not rigged:
        return {"mesh": f"{name}-mesh.glb"}
    return {"rigged": f"{name}-rigged.glb", **{c: f"{name}-{f}.glb" for c, f in CLIPS.items()}}


def build_one(entry: dict, recipe: dict, src: Path, tmp: Path) -> bytes:
    """Build one figure from the Meshy folder; returns the game GLB."""
    files = {role: (src / file).read_bytes() for role, file in entry["sources"].items()}
    for role, data in files.items():
        if entry.get("source_sha256", {}).get(role) not in (None, sha256_bytes(data)):
            raise ValueError(f"{entry['asset']}: {role} differs from its pin")
    entry["source_sha256"] = {role: sha256_bytes(data) for role, data in files.items()}
    if "rigged" in files:
        raw = merge_clips(
            files["rigged"],
            {c: files[c] for c in CLIPS},
            recipe["crease_deg"],
            entry.get("plain_texture"),
            recipe.get("plain_texture"),
        )
    else:
        raw = place_static(files["mesh"], entry["length_m"], recipe["crease_deg"])
    (tmp / "raw.glb").write_bytes(raw)
    shrink(tmp / "raw.glb", tmp / "out.glb", recipe)
    return (tmp / "out.glb").read_bytes()


def own_entry(entry: dict) -> dict:
    """The own.json pin of a built figure."""
    tasks = ", ".join(f"{k} {v}" for k, v in entry["meshy"].items())
    return {
        "asset": f"story_{entry['asset']}",
        "path": entry["path"],
        "source": "meshy",
        "origin": f"tools/assets/story_meshy.py from Meshy ({tasks})",
        "license": LICENSE,
        "bytes": entry["bytes"],
        "sha256": entry["sha256"],
    }


def build(src: Path, root: Path = ROOT) -> None:
    """Build every figure, install it below the asset base and update both manifests."""
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    tasks = json.loads((src / "tasks.json").read_text(encoding="utf-8"))
    recipe = manifest["recipe"]
    for entry in manifest["figures"]:
        name = entry["asset"]
        task = tasks[name]
        entry["meshy"] = {
            "mesh": task["mesh_id"],
            **({"rig": task["rig_id"]} if "rig_id" in task else {}),
        }
        entry["sources"] = source_files(name, "rig_id" in task)
        with tempfile.TemporaryDirectory() as folder:
            data = build_one(entry, recipe, src, Path(folder))
        target = root / entry["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        doc, _ = glb.read_glb(data)
        entry |= {
            "clips": [anim["name"] for anim in doc.get("animations", [])],
            "triangles": triangles(data),
            "bytes": len(data),
            "sha256": sha256_bytes(data),
        }
        log.info("%s: %d triangles, %d bytes", name, entry["triangles"], entry["bytes"])
    MANIFEST.write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    pins = [e for e in own.load_own() if e["source"] != "meshy" or "/story/" not in e["path"]]
    pins += [own_entry(entry) for entry in manifest["figures"]]
    own.MANIFEST.write_text(json.dumps(pins, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    """Build the story figures from a Meshy folder, or check the installed ones."""
    parser = argparse.ArgumentParser(prog="tools.assets.story_meshy", description=__doc__)
    parser.add_argument("--src", type=Path, help="folder with the Meshy downloads")
    parser.add_argument("--check", action="store_true", help="only verify installed files")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if args.src and not args.check:
        build(args.src)
    figures = json.loads(MANIFEST.read_text(encoding="utf-8"))["figures"]
    bad = own.check([own_entry(entry) for entry in figures])
    for path in bad:
        log.error("missing or changed: %s", path)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
