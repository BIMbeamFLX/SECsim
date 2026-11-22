"""Build the generic tech devices of the cowork, the barrel grill and a cable bundle.

Every model is made from simple solids on one shared 512 px atlas (asset_devices_atlas.py):
no brands, no lettering, no logos. Each gets lod0.glb (with the atlas), lod1.glb (at most 80
triangles, no images) and manifest.json under apps/web/public/assets/models/cowork-tech/<name>/.
Frame as the props: metres, origin at the foot (or at the top for hanging things), front -y in
Blender = +z in glTF.

Run from the repository root:
  uv run python tools/blender/asset_devices_atlas.py <build>
  blender --background --factory-startup --python tools/blender/asset_devices_build.py --
      --atlas <build> [--out apps/web/public/assets/models/cowork-tech] [--only a,b]
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_cowork_common import (  # noqa: E402
    OUTPUT_DIR,
    bounds_entry,
    export_glb,
    file_entry,
    load_image,
    positions_of,
    reset_scene,
    textured_material,
    to_web,
    triangle_count,
    write_index,
    write_manifest,
)

LOG = logging.getLogger("asset_devices_build")
MATERIAL = "cowork_devices_atlas"
# Atlas cells that glow (LEDs, displays, charcoal).
GLOWING = frozenset(
    {
        "oled",
        "signer_screen",
        "led_strip",
        "ports",
        "led_green",
        "led_orange",
        "led_red",
        "led_cyan",
        "embers",
        "grill_top",
        "node_front",
    }
)
# Cells of one even colour: faces sample only their middle half, so smaller mip levels do not
# blend in the neighbouring cells (thin legs and antennas seen from afar).
FLAT = frozenset(
    {
        "plastic_black",
        "plastic_grey",
        "plastic_white",
        "orange",
        "aluminium",
        "copper",
        "rubber",
        "galvanised",
        "steel_black",
        "led_green",
        "led_orange",
        "led_red",
        "led_cyan",
        "glass_white",
        "rust",
        "orange_dark",
        "concrete",
        "hinge",
        "chip",
        "wood",
        "wood_dark",
    }
)
# Inset of patterned cells, texels: about one texel at the second mip level.
PATTERN_INSET_PX = 3.0
# Emission strength written as KHR_materials_emissive_strength: LEDs read as lit by day.
EMIT_STRENGTH = 2.0
LOD1_LIMIT = 80

Point = tuple[float, float, float]
Cells = str | dict[str, str]


class Geo:
    """One mesh under construction: faces with atlas UVs, built under a transform stack."""

    def __init__(self, layout: dict) -> None:
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.size = float(layout["size"])
        self.unit = float(layout["unit"])
        self.cells: dict[str, list[int]] = layout["cells"]
        self.matrix = Matrix.Identity(4)
        self.glow_verts: list[bmesh.types.BMVert] = []

    @contextmanager
    def at(self, matrix: Matrix) -> Iterator[None]:
        """Build the enclosed parts in the frame of matrix (relative to the current frame)."""
        saved = self.matrix
        self.matrix = saved @ matrix
        try:
            yield
        finally:
            self.matrix = saved

    def rect(self, cell: str, sub: tuple[float, float, float, float] = (0, 0, 1, 1)) -> tuple:
        """UV rectangle (u0, v0, u1, v1) of a cell, inset from its edges, optionally a sub-part."""
        col, row, w, h = self.cells[cell]
        inset = (self.unit * 0.25 if cell in FLAT else PATTERN_INSET_PX) / self.size
        u0 = col * self.unit / self.size + inset
        u1 = (col + w) * self.unit / self.size - inset
        v1 = 1 - row * self.unit / self.size - inset
        v0 = 1 - (row + h) * self.unit / self.size + inset
        su0, sv0, su1, sv1 = sub
        return (
            u0 + (u1 - u0) * su0,
            v0 + (v1 - v0) * sv0,
            u0 + (u1 - u0) * su1,
            v0 + (v1 - v0) * sv1,
        )

    def face(
        self,
        points: list,
        uvs: list,
        cell: str,
        out: Vector | None = None,
        smooth: bool = False,
        verts: list | None = None,
    ) -> None:
        """Add one polygon; with out, flip it so its normal points that way (local frame)."""
        local = [Vector(p) for p in points]
        if out is not None:
            normal = Vector((0.0, 0.0, 0.0))
            for i, a in enumerate(local):
                b = local[(i + 1) % len(local)]
                normal.x += (a.y - b.y) * (a.z + b.z)
                normal.y += (a.z - b.z) * (a.x + b.x)
                normal.z += (a.x - b.x) * (a.y + b.y)
            if normal.dot(out) < 0:
                local.reverse()
                uvs = list(reversed(uvs))
                if verts is not None:
                    verts = list(reversed(verts))
        if verts is None:
            verts = [self.bm.verts.new(self.matrix @ p) for p in local]
        face = self.bm.faces.new(verts)
        for loop, uv in zip(face.loops, uvs, strict=True):
            loop[self.uv].uv = uv
        face.smooth = smooth
        if cell in GLOWING:
            self.glow_verts.extend(verts)

    def quad(
        self,
        p0: Point,
        p1: Point,
        p2: Point,
        p3: Point,
        cell: str,
        sub: tuple[float, float, float, float] = (0, 0, 1, 1),
        out: Vector | None = None,
    ) -> None:
        """Quad with the cell mapped u along p0->p1 and v along p0->p3."""
        u0, v0, u1, v1 = self.rect(cell, sub)
        self.face([p0, p1, p2, p3], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], cell, out)

    def box(self, lo: Point, hi: Point, cells: Cells) -> None:
        """Axis-aligned box; cells per side (top, bottom, front, back, left, right, all)."""
        x0, y0, z0 = lo
        x1, y1, z1 = hi

        def pick(side: str) -> str:
            if isinstance(cells, str):
                return cells
            return cells.get(side, cells.get("all", "plastic_black"))

        sides = {
            "top": ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
            "bottom": ([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], (0, 0, -1)),
            "front": ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
            "back": ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], (0, 1, 0)),
            "left": ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], (-1, 0, 0)),
            "right": ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
        }
        for side, (points, normal) in sides.items():
            cell = pick(side)
            if cell == "none":
                continue
            u0, v0, u1, v1 = self.rect(cell)
            self.face(points, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], cell, Vector(normal))

    def boxc(
        self, cx: float, cy: float, z0: float, sx: float, sy: float, sz: float, cells: Cells
    ) -> None:
        """Box centred on (cx, cy) in plan, standing on z0."""
        self.box((cx - sx / 2, cy - sy / 2, z0), (cx + sx / 2, cy + sy / 2, z0 + sz), cells)

    def ring_prism(
        self,
        ring: list[tuple[float, float]],
        z0: float,
        z1: float,
        side: str,
        top: str | None,
        bottom: str | None,
        scale_top: float = 1.0,
        smooth: bool = True,
        centre: tuple[float, float] = (0.0, 0.0),
    ) -> None:
        """Vertical prism over a counter-clockwise ring (shared side vertices, flat caps)."""
        n = len(ring)
        cx, cy = centre
        top_ring = [(cx + (x - cx) * scale_top, cy + (y - cy) * scale_top) for x, y in ring]
        low = [self.bm.verts.new(self.matrix @ Vector((x, y, z0))) for x, y in ring]
        high = [self.bm.verts.new(self.matrix @ Vector((x, y, z1))) for x, y in top_ring]
        lengths = [math.dist(ring[i], ring[(i + 1) % n]) for i in range(n)]
        total = sum(lengths) or 1.0
        u0, v0, u1, v1 = self.rect(side)
        along = 0.0
        for i in range(n):
            j = (i + 1) % n
            ua = u0 + (u1 - u0) * along / total
            along += lengths[i]
            ub = u0 + (u1 - u0) * along / total
            mid = ((ring[i][0] + ring[j][0]) / 2 - cx, (ring[i][1] + ring[j][1]) / 2 - cy, 0.0)
            self.face(
                [
                    (ring[i][0], ring[i][1], z0),
                    (ring[j][0], ring[j][1], z0),
                    (top_ring[j][0], top_ring[j][1], z1),
                    (top_ring[i][0], top_ring[i][1], z1),
                ],
                [(ua, v0), (ub, v0), (ub, v1), (ua, v1)],
                side,
                Vector(mid),
                smooth,
                [low[i], low[j], high[j], high[i]],
            )
        xs = [p[0] for p in ring]
        ys = [p[1] for p in ring]
        span_x = (max(xs) - min(xs)) or 1.0
        span_y = (max(ys) - min(ys)) or 1.0
        for cell, z, points, sign in ((top, z1, top_ring, 1), (bottom, z0, ring, -1)):
            if cell is None:
                continue
            cu0, cv0, cu1, cv1 = self.rect(cell)
            uvs = [
                (
                    cu0 + (cu1 - cu0) * (x - min(xs)) / span_x,
                    cv0 + (cv1 - cv0) * (y - min(ys)) / span_y,
                )
                for x, y in points
            ]
            self.face([(x, y, z) for x, y in points], uvs, cell, Vector((0, 0, sign)))

    def prism(
        self,
        cx: float,
        cy: float,
        z0: float,
        z1: float,
        radius: float,
        radius_top: float | None = None,
        sides: int = 8,
        side: str = "aluminium",
        top: str | None = None,
        bottom: str | None = None,
        start: float = 0.0,
    ) -> None:
        """Vertical cylinder (smooth sides)."""
        ring = [
            (
                cx + radius * math.cos(start + 2 * math.pi * k / sides),
                cy + radius * math.sin(start + 2 * math.pi * k / sides),
            )
            for k in range(sides)
        ]
        scale = (radius_top if radius_top is not None else radius) / radius
        self.ring_prism(ring, z0, z1, side, top, bottom, scale, True, (cx, cy))

    def rounded(
        self,
        cx: float,
        cy: float,
        z0: float,
        z1: float,
        w: float,
        d: float,
        r: float,
        segs: int,
        side: str,
        top: str | None,
        bottom: str | None,
    ) -> None:
        """Box with rounded vertical edges (an enclosure)."""
        ring: list[tuple[float, float]] = []
        corners = (
            (w / 2 - r, -d / 2 + r, -90),
            (w / 2 - r, d / 2 - r, 0),
            (-w / 2 + r, d / 2 - r, 90),
            (-w / 2 + r, -d / 2 + r, 180),
        )
        for ox, oy, start in corners:
            for k in range(segs + 1):
                a = math.radians(start + 90 * k / segs)
                ring.append((cx + ox + r * math.cos(a), cy + oy + r * math.sin(a)))
        self.ring_prism(ring, z0, z1, side, top, bottom, 1.0, True, (cx, cy))

    def beam(self, p0: Point, p1: Point, w: float, h: float, cells: Cells) -> None:
        """Square bar from p0 to p1."""
        a = Vector(p0)
        b = Vector(p1)
        direction = b - a
        turn = Vector((0, 0, 1)).rotation_difference(direction.normalized()).to_matrix().to_4x4()
        with self.at(Matrix.Translation(a) @ turn):
            self.box((-w / 2, -h / 2, 0), (w / 2, h / 2, direction.length), cells)

    def tube(self, points: list[Point], rx: float, ry: float, sides: int, cell: str) -> None:
        """Smooth tube along a polyline; u along the length, v around."""
        path = [Vector(p) for p in points]
        rings: list[list] = []
        u0, v0, u1, v1 = self.rect(cell)
        lengths = [0.0]
        for i in range(1, len(path)):
            lengths.append(lengths[-1] + (path[i] - path[i - 1]).length)
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            up = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
            n = t.cross(up).normalized()
            b = n.cross(t).normalized()
            ring = []
            for k in range(sides):
                a = 2 * math.pi * k / sides
                ring.append(p + n * math.cos(a) * rx + b * math.sin(a) * ry)
            rings.append([(q, self.bm.verts.new(self.matrix @ q)) for q in ring])
        total = lengths[-1] or 1.0
        for i in range(len(path) - 1):
            ua = u0 + (u1 - u0) * lengths[i] / total
            ub = u0 + (u1 - u0) * lengths[i + 1] / total
            for k in range(sides):
                m = (k + 1) % sides
                va = v0 + (v1 - v0) * k / sides
                vb = v0 + (v1 - v0) * (k + 1) / sides
                quad = [rings[i][k], rings[i + 1][k], rings[i + 1][m], rings[i][m]]
                centre = (path[i] + path[i + 1]) / 2
                out = (quad[0][0] + quad[2][0]) / 2 - centre
                self.face(
                    [q[0] for q in quad],
                    [(ua, va), (ub, va), (ub, vb), (ua, vb)],
                    cell,
                    out,
                    True,
                    [q[1] for q in quad],
                )

    def to_object(
        self, name: str, material: bpy.types.Material
    ) -> tuple[bpy.types.Object, np.ndarray]:
        """Turn the faces into a mesh object; also returns the mask of glowing vertices."""
        mesh = bpy.data.meshes.new(name)
        self.bm.verts.index_update()
        glow = np.zeros(len(self.bm.verts), dtype=bool)
        for vert in self.glow_verts:
            glow[vert.index] = True
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj, glow


# --- The models -----------------------------------------------------------------------------


def miner(g: Geo, lod: int) -> None:
    """Open-source style mining board: PCB, heat sink, 40 mm fan, small display, parts."""
    zb, thick = 0.006, 0.0016
    zt = zb + thick
    hx = 0.018
    if lod:
        g.boxc(0, 0, 0, 0.11, 0.085, zt, "pcb_dark")
        g.boxc(hx, 0, zt, 0.045, 0.045, 0.03, {"top": "fan", "all": "fins"})
        g.boxc(-0.034, 0.02, zt, 0.03, 0.02, 0.0097, {"top": "oled", "all": "pcb_dark"})
        return
    g.boxc(0, 0, zb, 0.11, 0.085, thick, "pcb_dark")
    for x in (-0.049, 0.049):
        for y in (-0.0365, 0.0365):
            g.prism(x, y, 0, zb, 0.0028, sides=6, side="aluminium")
    g.boxc(hx, 0, zt, 0.045, 0.045, 0.004, "aluminium")
    for i in range(7):
        g.boxc(hx - 0.0195 + i * 0.0065, 0, zt + 0.004, 0.0022, 0.045, 0.016, "aluminium")
    g.boxc(hx, 0, zt + 0.02, 0.04, 0.04, 0.01, {"top": "fan", "all": "plastic_black"})
    g.boxc(-0.034, 0.0305, zt, 0.022, 0.003, 0.0085, "header")
    g.boxc(-0.034, 0.02, zt + 0.0085, 0.03, 0.02, 0.0012, {"top": "oled", "all": "pcb_dark"})
    g.boxc(-0.03, -0.039, zt, 0.009, 0.007, 0.0032, "aluminium")
    g.boxc(-0.046, -0.026, zt, 0.012, 0.014, 0.011, "plastic_black")
    for x, y in ((-0.012, -0.03), (-0.004, -0.03), (0.004, -0.03), (-0.047, 0.004)):
        g.prism(x, y, zt, zt + 0.007, 0.003, sides=8, side="aluminium", top="aluminium")
    for x, y, s in ((-0.014, 0.0, 0.009), (-0.03, -0.012, 0.006), (0.046, -0.032, 0.005)):
        g.boxc(x, y, zt, s, s, 0.0012, {"top": "chip", "all": "plastic_black"})
    for x in (0.034, 0.044):
        g.boxc(x, -0.036, zt, 0.006, 0.006, 0.0025, {"top": "plastic_white", "all": "plastic_grey"})
    g.boxc(0.05, 0.035, zt, 0.003, 0.002, 0.0012, "led_green")
    g.boxc(0.05, 0.03, zt, 0.003, 0.002, 0.0012, "led_orange")


def mesh_radio(g: Geo, lod: int) -> None:
    """Pocket mesh radio, standing: case, small display, two buttons, stubby antenna."""
    if lod:
        g.boxc(0, 0, 0, 0.064, 0.026, 0.1, "orange")
        g.quad(
            (-0.02, -0.0135, 0.058),
            (0.02, -0.0135, 0.058),
            (0.02, -0.0135, 0.08),
            (-0.02, -0.0135, 0.08),
            "oled",
            out=Vector((0, -1, 0)),
        )
        g.prism(
            0.018,
            0,
            0.1,
            0.185,
            0.0062,
            0.005,
            sides=4,
            side="rubber",
            top="rubber",
            start=math.pi / 4,
        )
        return
    g.rounded(0, 0, 0, 0.1, 0.064, 0.026, 0.008, 4, "orange", "orange", "orange")
    g.box((-0.027, -0.0138, 0.012), (0.027, -0.0125, 0.09), "plastic_black")
    g.quad(
        (-0.02, -0.0141, 0.058),
        (0.02, -0.0141, 0.058),
        (0.02, -0.0141, 0.08),
        (-0.02, -0.0141, 0.08),
        "oled",
        out=Vector((0, -1, 0)),
    )
    for x in (-0.016, 0.008):
        g.box(
            (x, -0.0149, 0.03),
            (x + 0.008, -0.0138, 0.038),
            {"front": "plastic_white", "all": "plastic_grey"},
        )
    g.box((-0.003, -0.0146, 0.045), (0.003, -0.0138, 0.048), "led_green")
    g.prism(0.018, 0, 0.1, 0.108, 0.0045, sides=8, side="aluminium")
    g.prism(0.018, 0, 0.108, 0.185, 0.0062, 0.0052, sides=8, side="rubber", top="rubber")
    g.box((0.0318, -0.004, 0.02), (0.0329, 0.004, 0.0235), "aluminium")
    g.box((-0.012, 0.0128, 0.03), (0.012, 0.0158, 0.085), "plastic_black")


def router(g: Geo, lod: int) -> None:
    """Home router: white case, status lights in front, ports at the back, four antennas."""
    xs = (-0.09, -0.03, 0.03, 0.09)
    if lod:
        g.boxc(
            0,
            0,
            0,
            0.22,
            0.15,
            0.04,
            {"front": "led_strip", "back": "ports", "all": "plastic_white"},
        )
        for i, x in enumerate(xs):
            tilt = math.radians((-7, -3, 3, 7)[i])
            with g.at(Matrix.Translation((x, 0.07, 0.035)) @ Matrix.Rotation(tilt, 4, "Y")):
                g.boxc(0, 0, 0, 0.013, 0.008, 0.165, "plastic_white")
        return
    g.rounded(
        0, 0, 0.006, 0.04, 0.22, 0.15, 0.012, 2, "plastic_white", "plastic_white", "plastic_grey"
    )
    for x in (-0.095, 0.095):
        for y in (-0.06, 0.06):
            g.boxc(x, y, 0, 0.014, 0.014, 0.006, "rubber")
    g.box((-0.08, 0.0, 0.04), (0.08, 0.05, 0.0404), {"top": "vents", "all": "plastic_white"})
    g.quad(
        (-0.06, -0.0752, 0.016),
        (0.06, -0.0752, 0.016),
        (0.06, -0.0752, 0.028),
        (-0.06, -0.0752, 0.028),
        "led_strip",
        out=Vector((0, -1, 0)),
    )
    g.quad(
        (0.07, 0.0752, 0.012),
        (-0.07, 0.0752, 0.012),
        (-0.07, 0.0752, 0.034),
        (0.07, 0.0752, 0.034),
        "ports",
        out=Vector((0, 1, 0)),
    )
    g.boxc(0.085, -0.074, 0.03, 0.008, 0.003, 0.004, "orange")
    for i, x in enumerate(xs):
        tilt = math.radians((-7, -3, 3, 7)[i])
        g.boxc(x, 0.071, 0.03, 0.018, 0.012, 0.012, "plastic_white")
        with g.at(
            Matrix.Translation((x, 0.073, 0.036))
            @ Matrix.Rotation(tilt, 4, "Y")
            @ Matrix.Rotation(math.radians(-4), 4, "X")
        ):
            g.prism(
                0, 0, 0, 0.165, 0.0075, 0.006, sides=6, side="plastic_white", top="plastic_white"
            )


def node(g: Geo, lod: int) -> None:
    """Bitcoin node: a mini PC with an orange 'syncing' light and an external drive."""
    turn = Matrix.Translation((0.088, 0.004, 0)) @ Matrix.Rotation(math.radians(8), 4, "Z")
    if lod:
        g.boxc(
            -0.02,
            0,
            0,
            0.117,
            0.112,
            0.051,
            {"front": "node_front", "top": "plastic_grey", "all": "vents"},
        )
        with g.at(turn):
            g.boxc(0, 0, 0, 0.075, 0.11, 0.012, {"top": "ssd_label", "all": "plastic_black"})
        return
    g.rounded(-0.02, 0, 0, 0.051, 0.117, 0.112, 0.01, 3, "vents", "plastic_grey", "plastic_black")
    g.quad(
        (-0.06, -0.0562, 0.0055),
        (0.02, -0.0562, 0.0055),
        (0.02, -0.0562, 0.0455),
        (-0.06, -0.0562, 0.0455),
        "node_front",
        out=Vector((0, -1, 0)),
    )
    g.box(
        (-0.065, -0.03, 0.051),
        (0.025, 0.03, 0.0514),
        {"top": "plastic_black", "all": "plastic_grey"},
    )
    with g.at(turn):
        g.boxc(0, 0, 0, 0.075, 0.11, 0.012, {"top": "ssd_label", "all": "plastic_black"})
    g.tube(
        [
            (0.052, 0.032, 0.006),
            (0.047, 0.045, 0.012),
            (0.041, 0.044, 0.02),
            (0.0385, 0.036, 0.026),
        ],
        0.0022,
        0.0022,
        4,
        "rubber",
    )


def signer(g: Geo, lod: int) -> None:
    """Hardware signing device lying screen up: display, two orange buttons, a lens."""
    screen = ((-0.019, 0.0085), (0.019, 0.0275))
    if lod:
        g.boxc(0, 0, 0, 0.05, 0.088, 0.014, "plastic_black")
    else:
        g.rounded(
            0, 0, 0, 0.014, 0.05, 0.088, 0.009, 4, "plastic_black", "plastic_black", "plastic_black"
        )
    (x0, y0), (x1, y1) = screen
    z = 0.0142
    g.quad(
        (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), "signer_screen", out=Vector((0, 0, 1))
    )
    if lod:
        return
    g.quad(
        (x0 - 0.003, y0 - 0.003, z - 0.0001),
        (x1 + 0.003, y0 - 0.003, z - 0.0001),
        (x1 + 0.003, y1 + 0.003, z - 0.0001),
        (x0 - 0.003, y1 + 0.003, z - 0.0001),
        "plastic_grey",
        out=Vector((0, 0, 1)),
    )
    for x in (-0.011, 0.011):
        g.prism(x, -0.02, 0.014, 0.0168, 0.0055, sides=8, side="orange", top="orange")
    g.prism(0, 0.037, 0.014, 0.0152, 0.004, sides=8, side="plastic_grey", top="chip")
    g.box((-0.0045, -0.0446, 0.0045), (0.0045, -0.0438, 0.0085), "aluminium")


def sbc(g: Geo, lod: int) -> None:
    """Credit-card sized single board computer: green board, ports, pin header."""
    if lod:
        g.boxc(0, 0, 0, 0.085, 0.056, 0.0044, "pcb_green")
        g.box(
            (0.0255, -0.027, 0.0044),
            (0.0435, 0.027, 0.0204),
            {"right": "sbc_ports", "all": "aluminium"},
        )
        g.boxc(
            -0.0045, 0.0245, 0.0044, 0.051, 0.005, 0.0085, {"top": "header", "all": "plastic_black"}
        )
        return
    g.boxc(0, 0, 0.003, 0.085, 0.056, 0.0014, "pcb_green")
    for x in (-0.0385, 0.0385):
        for y in (-0.0245, 0.0245):
            g.prism(x, y, 0, 0.003, 0.003, sides=6, side="rubber")
    zt = 0.0044
    g.boxc(-0.012, 0.004, zt, 0.015, 0.015, 0.0012, {"top": "chip", "all": "plastic_black"})
    g.boxc(-0.012, 0.004, zt + 0.0012, 0.014, 0.014, 0.006, {"top": "fins", "all": "aluminium"})
    g.boxc(0.007, 0.004, zt, 0.01, 0.012, 0.001, {"top": "chip", "all": "plastic_black"})
    g.box(
        (0.0255, -0.027, zt),
        (0.0435, 0.027, zt + 0.016),
        {"right": "sbc_ports", "all": "aluminium"},
    )
    g.boxc(-0.0045, 0.0245, zt, 0.051, 0.005, 0.0085, {"top": "header", "all": "plastic_black"})
    for x in (-0.03, -0.017):
        g.boxc(x, -0.0255, zt, 0.0065, 0.0075, 0.003, "aluminium")
    g.boxc(-0.0385, -0.0255, zt, 0.009, 0.0075, 0.0032, "aluminium")
    g.boxc(-0.04, -0.012, zt, 0.002, 0.003, 0.0008, "led_red")
    g.boxc(-0.04, -0.007, zt, 0.002, 0.003, 0.0008, "led_green")
    g.boxc(-0.028, 0.012, zt, 0.012, 0.01, 0.0014, "aluminium")
    g.boxc(0.0, -0.016, zt, 0.022, 0.003, 0.0055, "plastic_black")


def lora_antenna(g: Geo, lod: int) -> None:
    """LoRa collinear antenna on a mast pipe with two clamps and its cable."""
    ax = 0.075
    if lod:
        g.prism(
            0, 0, 0, 0.75, 0.021, sides=4, side="galvanised", top="galvanised", start=math.pi / 4
        )
        g.prism(
            ax,
            0,
            0.42,
            1.38,
            0.0125,
            0.0095,
            sides=4,
            side="glass_white",
            top="glass_white",
            start=math.pi / 4,
        )
        g.box((-0.01, -0.012, 0.44), (ax, 0.012, 0.47), "galvanised")
        return
    g.prism(0, 0, 0, 0.75, 0.021, sides=8, side="galvanised", top="galvanised")
    g.prism(ax, 0, 0.42, 0.48, 0.014, sides=8, side="aluminium", bottom="aluminium")
    g.prism(ax, 0, 0.48, 1.38, 0.0125, 0.0095, sides=8, side="glass_white", top="glass_white")
    for z in (0.44, 0.62):
        g.box((0.02, -0.012, z), (ax, 0.012, z + 0.03), "galvanised")
        g.boxc(0, 0, z, 0.05, 0.05, 0.03, "galvanised")
    g.tube(
        [
            (ax, 0, 0.42),
            (0.072, 0.0, 0.39),
            (0.04, 0.024, 0.35),
            (0.024, 0.024, 0.27),
            (0.024, 0.024, 0.06),
        ],
        0.0045,
        0.0045,
        4,
        "rubber",
    )


def solar_panel(g: Geo, lod: int) -> None:
    """Small solar panel for a mesh node on a tilted stand, facing the front."""
    tilt = Matrix.Translation((0, 0, 0.085)) @ Matrix.Rotation(math.radians(35), 4, "X")
    with g.at(tilt):
        g.boxc(0, 0, -0.01, 0.35, 0.25, 0.02, {"top": "solar", "all": "aluminium"})
        if not lod:
            g.boxc(0, 0.04, -0.03, 0.07, 0.045, 0.02, "plastic_black")
    if lod:
        g.box((-0.15, 0.09, 0), (0.15, 0.11, 0.15), "aluminium")
        return
    for x in (-0.15, 0.15):
        g.box((x - 0.01, 0.09, 0), (x + 0.01, 0.11, 0.155), "aluminium")
        g.box((x - 0.012, -0.12, 0), (x + 0.012, 0.12, 0.012), "aluminium")


def barrel_grill(g: Geo, lod: int) -> None:
    """Oil drum barbecue on legs: open lid, glowing charcoal, sausages, side shelf."""
    length, radius, axis_z = 0.86, 0.29, 0.82
    half = length / 2
    segs = 4 if lod else 10

    def arc(start: float, end: float, n: int) -> list[tuple[float, float]]:
        return [
            (
                radius * math.cos(start + (end - start) * k / n),
                axis_z + radius * math.sin(start + (end - start) * k / n),
            )
            for k in range(n + 1)
        ]

    def shell(
        points: list[tuple[float, float]], cell: str, inward: bool, hinge: Matrix | None
    ) -> None:
        u0, v0, u1, v1 = g.rect(cell)
        frame = hinge if hinge is not None else Matrix.Identity(4)
        if inward:
            # The inner skin sits 4 mm inside the outer one: never coplanar, no fighting.
            shrink = (radius - 0.004) / radius
            points = [(y * shrink, axis_z + (z - axis_z) * shrink) for y, z in points]
        with g.at(frame):
            for k in range(len(points) - 1):
                (ya, za), (yb, zb) = points[k], points[k + 1]
                radial = Vector((0, (ya + yb) / 2, (za + zb) / 2 - axis_z))
                out = -radial if inward else radial
                ua = u0 + (u1 - u0) * k / (len(points) - 1)
                ub = u0 + (u1 - u0) * (k + 1) / (len(points) - 1)
                g.face(
                    [(-half, ya, za), (half, ya, za), (half, yb, zb), (-half, yb, zb)],
                    [(ua, v0), (ua, v1), (ub, v1), (ub, v0)],
                    cell,
                    out,
                    not lod,
                )
            for x, sign in ((-half, -1), (half, 1)):
                cu0, cv0, cu1, cv1 = g.rect(cell)
                uvs = [
                    (
                        cu0 + (cu1 - cu0) * (y / radius + 1) / 2,
                        cv0 + (cv1 - cv0) * (z - axis_z + radius) / (2 * radius),
                    )
                    for y, z in points
                ]
                g.face(
                    [(x, y, z) for y, z in points],
                    uvs,
                    cell,
                    Vector((sign * (-1 if inward else 1), 0, 0)),
                )

    bottom = arc(math.pi, 2 * math.pi, segs)
    shell(bottom, "steel_black", False, None)
    if not lod:
        shell(bottom, "rust", True, None)
    hinge = (
        Matrix.Translation((0, radius, axis_z))
        @ Matrix.Rotation(math.radians(-105), 4, "X")
        @ Matrix.Translation((0, -radius, -axis_z))
    )
    lid = arc(0, math.pi, segs)
    if lod:
        with g.at(hinge):
            g.box((-half, -radius, axis_z), (half, radius, axis_z + radius * 0.6), "steel_black")
    else:
        shell(lid, "steel_black", False, hinge)
        shell(lid, "rust", True, hinge)
        with g.at(hinge):
            g.box(
                (-0.12, -radius - 0.045, axis_z + 0.02),
                (0.12, -radius - 0.02, axis_z + 0.05),
                "wood_dark",
            )
            for x in (-0.1, 0.1):
                g.box(
                    (x - 0.008, -radius - 0.02, axis_z + 0.025),
                    (x + 0.008, -radius + 0.01, axis_z + 0.045),
                    "steel_black",
                )
    top = axis_z - 0.02
    g.quad(
        (-half * 0.97, -radius * 0.96, top),
        (half * 0.97, -radius * 0.96, top),
        (half * 0.97, radius * 0.96, top),
        (-half * 0.97, radius * 0.96, top),
        "grill_top",
        out=Vector((0, 0, 1)),
    )
    if lod:
        for y in (-0.22, 0.22):
            g.box((-0.4, y - 0.015, 0), (0.4, y + 0.015, axis_z - 0.2), "steel_black")
        g.box((-0.44, 0.1, axis_z), (-0.38, 0.16, axis_z + 0.32), "steel_black")
        return
    for x in (-0.36, 0.36):
        for y in (-0.2, 0.2):
            foot = (x * 1.17, y * 1.35, 0)
            g.beam(foot, (x, y, axis_z - 0.22), 0.028, 0.028, "steel_black")
    g.box((-0.38, -0.24, 0.26), (0.38, 0.24, 0.28), "steel_black")
    g.box(
        (half + 0.02, -0.2, axis_z - 0.06),
        (half + 0.34, 0.2, axis_z - 0.035),
        {"top": "wood", "all": "wood_dark"},
    )
    g.beam((half + 0.3, 0.0, axis_z - 0.06), (0.4, 0.0, axis_z - 0.3), 0.022, 0.022, "steel_black")
    g.prism(-half - 0.03, 0.15, axis_z - 0.05, axis_z + 0.33, 0.04, sides=8, side="steel_black")
    for y in (-0.25, 0.25):
        with g.at(Matrix.Translation((-0.42, y, 0.09)) @ Matrix.Rotation(math.pi / 2, 4, "X")):
            g.prism(
                0,
                0,
                -0.02,
                0.02,
                0.09,
                sides=8,
                side="rubber",
                top="steel_black",
                bottom="steel_black",
            )
    for i, x in enumerate((-0.26, -0.13, 0.0, 0.13, 0.26)):
        with g.at(
            Matrix.Translation((x, 0.0, top + 0.015))
            @ Matrix.Rotation(math.pi / 2, 4, "X")
            @ Matrix.Rotation(math.radians(6 * (i - 2)), 4, "Y")
        ):
            g.prism(
                0, 0, -0.08, 0.08, 0.015, sides=6, side="sausage", top="sausage", bottom="sausage"
            )


def cable_bundle(g: Geo, lod: int) -> None:
    """Bundle of cables hanging 0.45 m between two points 3 m apart; origin between them."""
    span, sag = 1.5, 0.45
    n = 4 if lod else 10
    points = [
        (span * (2 * k / n - 1), 0.0, -sag * (1 - (2 * k / n - 1) ** 2)) for k in range(n + 1)
    ]
    g.tube(points, 0.03, 0.022, 4 if lod else 6, "cables")


@dataclass(frozen=True)
class Device:
    """One model: its builder and what the manifest says about it."""

    name: str
    title: str
    build: Callable[[Geo, int], None]
    kind: str
    collectible: str | None = None
    origin: str = "foot"


DEVICES: tuple[Device, ...] = (
    Device("miner", "Open-source mining board (generic)", miner, "device", "bitaxe"),
    Device("mesh_radio", "Pocket mesh radio (generic)", mesh_radio, "device", "meshtastic"),
    Device("router", "Home router with four antennas (generic)", router, "device", "router"),
    Device("node", "Bitcoin node: mini PC and external drive (generic)", node, "device", "node"),
    Device("signer", "Hardware signing device (generic)", signer, "device", "signer"),
    Device("sbc", "Single board computer (generic)", sbc, "device", "sbc"),
    Device(
        "lora_antenna", "LoRa antenna on a mast clamp (generic)", lora_antenna, "device", "lora"
    ),
    Device("solar_panel", "Small solar panel on a stand (generic)", solar_panel, "device", "solar"),
    Device("barrel_grill", "Oil drum barbecue", barrel_grill, "furniture"),
    Device("cable_bundle", "Hanging cable bundle, 3 m span", cable_bundle, "cable", origin="top"),
)


def atlas_material(atlas: Path) -> bpy.types.Material:
    """The shared atlas material: colour, metal/rough, emission."""
    return textured_material(
        MATERIAL,
        load_image(atlas / "atlas_base.png", True),
        load_image(atlas / "atlas_orm.png", False),
        emit=load_image(atlas / "atlas_emit.png", True),
        emit_strength=EMIT_STRENGTH,
        clamp=True,
    )


def build(device: Device, layout: dict, atlas: Path, out_dir: Path) -> dict:
    """Build both levels of one model and write its folder; returns the manifest."""
    reset_scene()
    material = atlas_material(atlas)
    folder = out_dir / device.name
    folder.mkdir(parents=True, exist_ok=True)
    triangles: dict[str, int] = {}
    files: dict[str, dict] = {}
    detail = None
    light = None
    for lod in (0, 1):
        geo = Geo(layout)
        device.build(geo, lod)
        obj, glow = geo.to_object(f"{device.name}_lod{lod}", material)
        count = triangle_count(obj.data)
        if lod == 1 and count > LOD1_LIMIT:
            raise RuntimeError(f"{device.name}: lod1 has {count} triangles, limit {LOD1_LIMIT}")
        triangles[f"lod{lod}"] = count
        name = f"lod{lod}.glb"
        export_glb(obj, folder / name, with_images=lod == 0)
        files[name] = file_entry(folder / name)
        if lod == 0:
            detail = positions_of(obj.data)
            if glow.any():
                points = detail[glow]
                light = to_web((points.min(axis=0) + points.max(axis=0)) / 2)
    size, bounds, apex = bounds_entry(detail)
    manifest = {
        "name": device.name,
        "title": device.title,
        "author": "SEC Simulator",
        "author_url": "",
        "source": "tools/blender/asset_devices_build.py",
        "license": "MIT",
        "size_m": size,
        "bounds": bounds,
        "origin": device.origin,
        "triangles": triangles,
        "materials": [MATERIAL],
        "alpha_materials": [],
        "vertex_colours": False,
        "glow": light is not None,
        "light": light,
        "apex": apex,
        "paint": None,
        "texture_px": int(layout["size"]),
        "files": files,
        "built_with": f"Blender {bpy.app.version_string}",
        "group": "cowork-tech",
        "kind": device.kind,
        "collectible": device.collectible,
        "shared_material": True,
    }
    write_manifest(folder, manifest)
    LOG.info("%s: size %s, triangles %s, glow %s", device.name, size, triangles, light is not None)
    return manifest


def main() -> None:
    """Build the models named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--atlas", required=True, help="folder with atlas_*.png and atlas.json")
    parser.add_argument("--out", default=str(OUTPUT_DIR))
    parser.add_argument("--only", default="")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[2]))
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    root = Path(args.root)
    out_dir = Path(args.out) if Path(args.out).is_absolute() else root / args.out
    atlas = Path(args.atlas)
    layout = json.loads((atlas / "atlas.json").read_text(encoding="utf-8"))
    wanted = {name for name in args.only.split(",") if name}
    summary = {}
    for device in DEVICES:
        if wanted and device.name not in wanted:
            continue
        summary[device.name] = build(device, layout, atlas, out_dir)["triangles"]
    LOG.info("index: %s", write_index(out_dir))
    print("DEVICES", json.dumps(summary))


main()
