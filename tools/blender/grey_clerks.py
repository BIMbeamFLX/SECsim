"""Build the original Branch 384 clockwork auditors. All measurements are metres.

Run Blender 5.1 from the checkout root:
blender -b -t 4 --factory-startup -P tools/blender/grey_clerks.py -- --out <directory>

The exports use a single material and vertex colour per figure. A ring in this file
is expressed in the game's Y-up coordinates with +Z facing the player. The studio,
camera and lights are added after the glTF exports.
"""

import argparse
import math
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

type Point = tuple[float, float, float]
type Profile = list[tuple[float, float, float, float, float]]

INK = 0x101318
ONYX = 0x21242A
COAT = 0x494F58
FLAP = 0x373E49
TROUSERS = 0x333840
HAT = 0x30353E
SILK = 0x8F97A4
RIM = 0xC8D1D7
WHITE = 0xF4F5F1
HIDE = 0x242832
DIAL = 0x14191F
HEM = 0x727D8D
STEEL = 0xA2B0BC


def rgb(value: int) -> tuple[float, float, float, float]:
    """Decode a painted sRGB swatch to linear colour."""
    r, g, b = ((value >> k & 255) / 255 for k in (16, 8, 0))
    return (r**2.2, g**2.2, b**2.2, 1.0)


class Tailor:
    """A single mesh, with hard seams between tailored panels."""

    def __init__(self) -> None:
        self.verts: list[Point] = []
        self.faces: list[tuple[int, ...]] = []
        self.colors: list[int] = []
        self.smooth: list[bool] = []

    def _face(self, idx: tuple[int, ...], c: int, smooth: bool) -> None:
        self.faces.append(idx)
        self.colors.append(c)
        self.smooth.append(smooth)

    def _shell(self, rings: list[list[Point]], c: int, soft: bool = True) -> None:
        n = len(rings[0])
        base = len(self.verts)
        for row in rings:
            self.verts.extend(row)
        self._face(tuple(base + i for i in reversed(range(n))), c, False)
        for j in range(len(rings) - 1):
            for i in range(n):
                a = base + n * j + i
                b = base + n * j + (i + 1) % n
                self._face((a, b, b + n, a + n), c, soft)
        self._face(tuple(range(len(self.verts) - n, len(self.verts))), c, False)

    def loft(self, c: int, rows: Profile, n: int = 18, expo: float = 1, soft: bool = True) -> None:
        """Tailor successive oval sections from (height, centre x, centre z, radii x, z)."""
        ring = []
        for i in range(n):
            u, v = sin(i * tau / n), cos(i * tau / n)
            ring.append((math.copysign(abs(u) ** expo, u), math.copysign(abs(v) ** expo, v)))
        self._shell(
            [[(x + rx * u, y, z + rz * v) for u, v in ring] for y, x, z, rx, rz in rows], c, soft
        )

    def oval(self, c: int, pos: Point, r: Point, n: int = 10) -> None:
        """An ellipsoid with six sections from pole to pole."""
        x, y, z = pos
        rx, ry, rz = r
        self.loft(
            c,
            [
                (y + ry * sin(t), x, z, rx * cos(t), rz * cos(t))
                for t in (-1.49, -1.05, -0.53, 0, 0.53, 1.05, 1.49)
            ],
            n,
        )

    def pipe(
        self, c: int, a: Point, b: Point, r: float, r2: float | None = None, n: int = 7
    ) -> None:
        """A tapered circular tube."""
        axis = (Vector(b) - Vector(a)).normalized()
        normal = axis.orthogonal().normalized()
        cross = axis.cross(normal)
        offsets = [normal * cos(i * tau / n) + cross * sin(i * tau / n) for i in range(n)]
        self._shell(
            [
                [tuple(Vector(pt) + v * radius) for v in offsets]
                for pt, radius in [(a, r), (b, r2 or r)]
            ],
            c,
        )

    def block(self, c: int, origin: Point, size: Point, bevel: float = 0.003) -> None:
        """A compact, bevelled rectangular prism."""
        x, y, z = origin
        w, h, d = (extent * 0.5 for extent in size)
        b = min(bevel, w * 0.45, h * 0.45, d * 0.45)
        self.loft(
            c,
            [
                (y - h, x, z, w - b, d - b),
                (y - h + b, x, z, w, d),
                (y + h - b, x, z, w, d),
                (y + h, x, z, w - b, d - b),
            ],
            16,
            0.22,
            False,
        )

    def patch(self, c: int, points: list[Point]) -> None:
        """Overlay a raised front panel, winding its outward face toward the viewer."""
        idx = tuple(range(len(self.verts), len(self.verts) + len(points)))
        self.verts.extend(points)
        area = sum(
            a[0] * b[1] - a[1] * b[0] for a, b in zip(points, points[1:] + points[:1], strict=True)
        )
        self._face(idx if area > 0 else idx[::-1], c, False)

    def finish(self, name: str, mat: bpy.types.Material) -> bpy.types.Object:
        """Convert the authored mesh to Blender coordinates, retaining flat panel seams."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x, -z, y) for x, y, z in self.verts], [], self.faces)
        assert not mesh.validate()
        mesh.materials.append(mat)
        colors = mesh.color_attributes.new(name="Cloth", type="BYTE_COLOR", domain="CORNER")
        for f, c, soft in zip(mesh.polygons, self.colors, self.smooth, strict=True):
            f.use_smooth = soft
            col = rgb(c)
            for i in f.loop_indices:
                colors.data[i].color = col
        mesh.update()
        mesh.calc_loop_triangles()
        print(name, len(mesh.loop_triangles), "triangles")
        assert len(mesh.loop_triangles) < 30000
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def clock(t: Tailor, x: float, y: float, z: float, r: float, hand: float) -> None:
    """A recessed dial. Its long hand always points at the twenty-first second."""
    for radius, dz, c in [
        (1, 0, ONYX),
        (0.96, 0.05, STEEL),
        (0.9, 0.075, HIDE),
        (0.86, 0.09, DIAL),
    ]:
        t.pipe(c, (x, y, z + dz * r), (x, y, z + (dz + 0.05) * r), r * radius, n=32)
    for i in range(12):
        angle = tau * i / 12
        t.pipe(
            RIM,
            (x + 0.72 * r * sin(angle), y + 0.72 * r * cos(angle), z + 0.15 * r),
            (x + 0.83 * r * sin(angle), y + 0.83 * r * cos(angle), z + 0.15 * r),
            r * (0.035 if i % 3 == 0 else 0.016),
            n=5,
        )
    for length, angle in [(0.72, tau * 21 / 60), (0.47, hand)]:
        t.pipe(
            WHITE,
            (x, y, z + 0.17 * r),
            (x + length * r * sin(angle), y + length * r * cos(angle), z + 0.17 * r),
            0.052 * r,
            0.025 * r,
        )
    t.pipe(WHITE, (x, y, z + 0.15 * r), (x, y, z + 0.23 * r), 0.085 * r, n=10)


def head(t: Tailor, seat: bool) -> None:
    """A porcelain hourglass housing topped by a curled felt bowler."""
    k = len(t.verts)
    t.loft(HIDE, [(1.493, 0, 0, 0.05, 0.05), (1.63, 0, 0, 0.056, 0.052)])
    t.loft(
        0x6C7380,
        [
            (1.527, 0, 0.045, 0.029, 0.031),
            (1.541, 0, 0.037, 0.056, 0.058),
            (1.596, 0, 0.009, 0.088, 0.092),
            (1.649, 0, 0, 0.098, 0.107),
            (1.701, 0, -0.002, 0.095, 0.102),
            (1.733, 0, 0, 0.071, 0.070),
        ],
        24,
        0.9,
    )
    for side in (-1, 1):
        for col, x, r in [(ONYX, 0.088, 0.034), (STEEL, 0.099, 0.025), (HAT, 0.103, 0.019)]:
            t.pipe(col, (x * side, 1.615, 0), ((x + 0.009) * side, 1.615, 0), r, n=14)
    clock(t, 0, 1.617, 0.098, 0.069, -tau * 0.19)
    # Upturned edge at the sides, tipped down in front.
    edge = len(t.verts)
    t.loft(
        HAT,
        [
            (1.688, 0, 0, 0.142, 0.159),
            (1.691, 0, 0, 0.156, 0.169),
            (1.701, 0, 0, 0.156, 0.169),
            (1.702, 0, 0, 0.108, 0.122),
        ],
        32,
    )
    t.loft(INK, [(1.691, 0, 0, 0.157, 0.17), (1.695, 0, 0, 0.157, 0.17)], 32)
    for i in range(edge, len(t.verts)):
        x, y, z = t.verts[i]
        t.verts[i] = (x, y + 0.016 * (x / 0.156) ** 4 - 0.053 * z, z)
    t.loft(
        HAT,
        [
            (1.692, 0, 0, 0.115, 0.127),
            (1.747, 0, 0, 0.115, 0.127),
            (1.784, 0, 0, 0.108, 0.118),
            (1.811, 0, 0, 0.09, 0.096),
            (1.829, 0, 0, 0.064, 0.071),
            (1.837, 0, 0, 0.032, 0.04),
            (1.839, 0, 0, 0.008, 0.009),
        ],
        32,
    )
    t.loft(INK, [(1.704, 0, 0, 0.117, 0.129), (1.739, 0, 0, 0.117, 0.129)], 32)
    t.loft(SILK, [(1.737, 0, 0, 0.1175, 0.1295), (1.74, 0, 0, 0.1175, 0.1295)], 32)
    t.block(ONYX, (0.108, 1.721, 0.057), (0.029, 0.033, 0.054))
    t.block(STEEL, (0.123, 1.721, 0.058), (0.004, 0.036, 0.008))
    if seat:
        for i in range(k, len(t.verts)):
            x, y, z = t.verts[i]
            t.verts[i] = (
                x,
                1.50 + (y - 1.50) * 0.982 - 0.188 * z,
                0.035 + z * 0.982 + 0.188 * (y - 1.5),
            )


def jacket(t: Tailor, seat: bool) -> None:
    """Cut the lapels, overlap and notched collar over a fitted wool shell."""
    hem = 0.795 if seat else 0.508
    t.loft(
        COAT,
        [
            (hem, 0, -0.005, 0.246, 0.159),
            (hem + 0.018, 0, -0.005, 0.246, 0.159),
            (0.95, 0, 0, 0.211, 0.14),
            (1.13, 0, 0, 0.175, 0.125),
            (1.34, 0, 0, 0.211, 0.14),
            (1.426, 0, -0.009, 0.232, 0.115),
            (1.459, 0, -0.009, 0.218, 0.095),
            (1.50, 0, 0, 0.081, 0.07),
        ],
        26,
        0.81,
    )
    t.loft(
        FLAP,
        [(hem - 0.002, 0, -0.005, 0.246, 0.159), (hem + 0.012, 0, -0.005, 0.248, 0.16)],
        26,
        0.81,
    )
    t.loft(WHITE, [(1.44, 0, 0, 0.074, 0.076), (1.513, 0, 0, 0.069, 0.07)])
    t.patch(WHITE, [(-0.088, 1.494, 0.089), (0.088, 1.494, 0.089), (0, 1.285, 0.147)])
    t.patch(
        ONYX,
        [
            (-0.019, 1.432, 0.126),
            (0.018, 1.432, 0.126),
            (0.033, 1.30, 0.154),
            (0, 1.246, 0.162),
            (-0.033, 1.3, 0.154),
        ],
    )
    t.patch(
        INK,
        [
            (-0.034, 1.466, 0.115),
            (0.034, 1.466, 0.115),
            (0.014, 1.424, 0.13),
            (-0.014, 1.424, 0.13),
        ],
    )
    for s in (-1, 1):
        t.patch(
            WHITE,
            [
                (0, 1.473, 0.116),
                (s * 0.073, 1.513, 0.068),
                (s * 0.091, 1.477, 0.103),
                (s * 0.046, 1.408, 0.143),
            ],
        )
        t.patch(
            FLAP,
            [
                (s * 0.069, 1.529, 0.045),
                (s * 0.172, 1.446, 0.109),
                (s * 0.113, 1.424, 0.135),
                (s * 0.091, 1.458, 0.119),
            ],
        )
        t.patch(
            HEM,
            [
                (s * 0.089, 1.467, 0.119),
                (s * 0.188, 1.392, 0.108),
                (s * 0.066, 1.236, 0.155),
                (0, 1.205, 0.153),
            ],
        )
        t.patch(SILK, [(s * 0.09, 1.466, 0.12), (s * 0.101, 1.453, 0.126), (0, 1.208, 0.155)])
        t.patch(
            FLAP,
            [
                (s * 0.085, 1.018, 0.14),
                (s * 0.174, 1.056, 0.103),
                (s * 0.176, 1.001, 0.118),
                (s * 0.087, 0.968, 0.148),
            ],
        )
        t.pipe(HEM, (s * 0.085, 1.018, 0.145), (s * 0.174, 1.056, 0.108), 0.005)
        for h, z in [(1.2, 0.125), (1.08, 0.122), (0.96, 0.135)]:
            x = s * 0.067
            t.pipe(INK, (x, h, z - 0.013), (x, h, z + 0.016), 0.017, n=12)
            t.pipe(STEEL, (x, h, z + 0.016), (x, h, z + 0.019), 0.011, n=12)
    t.pipe(FLAP, (0.054, 1.207, 0.142), (0.054, 1.05, 0.134), 0.003)
    t.pipe(FLAP, (0.054, 1.05, 0.134), (0.054, 0.95, 0.142), 0.003)
    t.pipe(FLAP, (0.054, 0.95, 0.142), (0.054, hem, 0.156), 0.003)
    clock(t, 0.113, 1.373, 0.139, 0.029, -1)
    for idx in range(14):
        u = idx / 13
        t.oval(
            RIM,
            (0.115 + 0.05 * u, 1.349 - 0.038 * sin(u * math.pi) + u * 0.008, 0.145 - 0.024 * u),
            (0.0039, 0.004, 0.004),
            6,
        )


def shoes(t: Tailor, s: int, seated: bool) -> None:
    """Two-piece leather shoes with thick stitched soles and raised heel."""
    x = s * 0.104
    z = 0.337 if seated else s * 0.037
    t.loft(
        INK,
        [
            (0, x, z + 0.041, 0.071, 0.142),
            (0.018, x, z + 0.041, 0.074, 0.144),
            (0.03, x, z + 0.041, 0.072, 0.144),
        ],
        16,
        0.65,
    )
    t.loft(
        HIDE,
        [
            (0.028, x, z + 0.041, 0.072, 0.142),
            (0.062, x, z + 0.041, 0.07, 0.14),
            (0.072, x, z + 0.03, 0.064, 0.124),
            (0.095, x, z, 0.063, 0.085),
            (0.132, x, z - 0.009, 0.057, 0.063),
        ],
        16,
        0.77,
    )
    t.loft(
        FLAP, [(0.024, x, z + 0.041, 0.074, 0.144), (0.03, x, z + 0.041, 0.074, 0.144)], 16, 0.65
    )
    for i in range(3):
        t.pipe(
            HEM,
            (x - 0.025, 0.092 - i * 0.006, z + 0.083 + i * 0.014),
            (x + 0.025, 0.092 - i * 0.006, z + 0.083 + i * 0.014),
            0.0026,
        )
    height = 0.53 if seated else 0.74
    t.loft(
        TROUSERS,
        [
            (0.092, x, z, 0.078, 0.091),
            (0.124, x, z, 0.076, 0.087),
            (0.139, x, z, 0.08, 0.085),
            (0.162, x, z, 0.067, 0.077),
            (0.356, x, z, 0.071, 0.081),
            (0.436, x, z + 0.012, 0.066, 0.073),
            (height, x, z + 0.006 if seated else z * 0.28, 0.081, 0.078),
        ],
        14,
        0.81,
    )
    t.pipe(FLAP, (x, 0.14, z + 0.086), (x, 0.356, z + 0.081), 0.0024)
    t.pipe(FLAP, (x, 0.356, z + 0.081), (x, 0.438, z + 0.085), 0.0024)


def glove(t: Tailor, s: int, seat: bool) -> None:
    """Fit an elbow, cuff and curled fingers to each prop."""
    elbow = (s * 0.259, 1.13, -0.048 if seat else 0.013)
    wrist = (s * 0.151, 0.991, 0.34) if seat else (s * 0.301, 0.855, 0.045)
    t.loft(
        COAT,
        [
            (1.113, s * 0.258, elbow[2], 0.065, 0.07),
            (1.295, s * 0.243, -0.017, 0.078, 0.086),
            (1.398, s * 0.207, -0.009, 0.081, 0.084),
            (1.442, s * 0.198, -0.01, 0.066, 0.071),
            (1.46, s * 0.184, -0.015, 0.035, 0.047),
        ],
        16,
    )
    t.oval(COAT, elbow, (0.065, 0.061, 0.066))
    t.pipe(COAT, elbow, wrist, 0.068, 0.056, 14)
    d = (Vector(wrist) - Vector(elbow)).normalized()
    for ink, lo, hi, r in [
        (FLAP, -0.069, -0.012, 0.062),
        (HEM, -0.016, -0.009, 0.063),
        (WHITE, -0.008, 0.013, 0.052),
    ]:
        t.pipe(ink, tuple(Vector(wrist) + lo * d), tuple(Vector(wrist) + hi * d), r, n=14)
    if seat:
        x = s * 0.112
        t.oval(HIDE, (x, 1.001, 0.37), (0.061, 0.04, 0.046))
        for j in range(4):
            t.pipe(
                HIDE,
                (x, 1.005, 0.349 + j * 0.016),
                (s * 0.059, 0.988, 0.355 + j * 0.016),
                0.011,
                0.009,
            )
        t.pipe(ONYX, (x, 1.021, 0.357), (s * 0.06, 1.013, 0.352), 0.016, 0.012)
    else:
        x = s * 0.303
        t.oval(HIDE, (x, 0.81, 0.047), (0.04, 0.057, 0.054))
        for j in range(4):
            z = 0.014 + 0.022 * j
            t.pipe(HIDE, (x + s * 0.019, 0.795, z), (x + s * 0.015, 0.752, z), 0.013, 0.011)
            t.pipe(ONYX, (x + s * 0.015, 0.752, z), (x - s * 0.013, 0.748, z), 0.011, 0.009)
        t.pipe(ONYX, (x - s * 0.02, 0.825, 0.069), (x - s * 0.029, 0.779, 0.089), 0.017, 0.012)


def case(t: Tailor) -> None:
    """A narrow dispatch case with edge binding, two locks and a clock seal."""
    x = 0.338
    t.block(HIDE, (x, 0.552, 0.046), (0.121, 0.282, 0.406), 0.012)
    for side in (-1, 1):
        t.block(INK, (x + side * 0.048, 0.552, 0.046), (0.009, 0.284, 0.41))
        z = 0.046 + side * 0.144
        t.block(HEM, (x, 0.687, z), (0.127, 0.031, 0.043))
        t.block(STEEL, (x, 0.693, z), (0.073, 0.018, 0.03))
        t.pipe(ONYX, (x, 0.676, 0.046 + side * 0.067), (0.303, 0.764, 0.046 + side * 0.067), 0.012)
    t.pipe(INK, (0.303, 0.764, -0.023), (0.303, 0.764, 0.115), 0.015)
    t.block(STEEL, (x, 0.602, 0.251), (0.067, 0.031, 0.004))
    t.block(ONYX, (x, 0.602, 0.254), (0.038, 0.008, 0.002))
    for side in (-1, 1):
        for h in (0.431, 0.674):
            t.block(HEM, (x + side * 0.053, h, 0.241), (0.021, 0.034, 0.027))
        t.block(HEM, (x + side * 0.057, 0.557, 0.045), (0.008, 0.048, 0.408))
        t.block(INK, (x + side * 0.057, 0.557, 0.249), (0.01, 0.022, 0.012))


def ledger(t: Tailor) -> None:
    """Place an open, ruled daybook and pen on the operator's knees."""
    t.block(INK, (0, 0.932, 0.35), (0.379, 0.025, 0.253))
    for side in (-1, 1):
        t.block(WHITE, (side * 0.089, 0.958, 0.35), (0.175, 0.032, 0.23))
        t.block(SILK, (side * 0.089, 0.976, 0.264), (0.146, 0.002, 0.014))
        for i in range(8):
            t.block(HEM, (side * 0.089, 0.976, 0.29 + i * 0.021), (0.145, 0.002, 0.002))
        t.block(HEM, (side * 0.12, 0.976, 0.36), (0.002, 0.002, 0.175))
    t.pipe(ONYX, (0.044, 0.978, 0.37), (0.137, 1.093, 0.366), 0.004, 0.007)
    t.pipe(STEEL, (0.135, 1.091, 0.366), (0.147, 1.105, 0.365), 0.007)


def clerk(seat: bool) -> Tailor:
    """Build the two poses with shared tailoring."""
    t = Tailor()
    for s in (-1, 1):
        shoes(t, s, seat)
        if seat:
            t.pipe(
                TROUSERS, (s * 0.103, 0.566, -0.047), (s * 0.103, 0.544, 0.348), 0.094, 0.086, 14
            )
            t.oval(TROUSERS, (s * 0.103, 0.545, 0.345), (0.087, 0.087, 0.081))
    upper = len(t.verts)
    head(t, seat)
    jacket(t, seat)
    for s in (-1, 1):
        glove(t, s, seat)
    if seat:
        ledger(t)
        for i in range(upper, len(t.verts)):
            x, y, z = t.verts[i]
            t.verts[i] = (x, y - 0.29, z)
    else:
        case(t)
    return t


def studio(folder: Path, figures: list[bpy.types.Object]) -> None:
    """Set up an independent proof sheet for visual inspection."""
    figures[0].location.x = -0.53
    figures[0].rotation_euler.z = 0.36
    figures[1].location.x = 0.50
    figures[1].rotation_euler.z = -0.33
    bpy.ops.mesh.primitive_cube_add(location=(0.5, 0, 0.235), scale=(0.234, 0.23, 0.235))
    chair = bpy.context.object
    chair.name = "Display block"
    chair.rotation_euler.z = -0.33
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor = bpy.context.object
    bg = bpy.data.materials.new("Studio")
    bg.diffuse_color = (0.27, 0.295, 0.32, 1)
    floor.data.materials.append(bg)
    chair.data.materials.append(bg)
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(1.75, -6.0, 2.25))
    scene.camera = bpy.context.object
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 2.53
    scene.camera.rotation_euler = (
        (Vector((0, -0.06, 0.905)) - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    )
    for pt, energy, sz, colour in [
        ((-3, -4, 4), 480, 3.4, (1, 0.93, 0.83)),
        ((2, 1, 3), 650, 2, (0.81, 0.9, 1)),
        ((4, -3, 1.3), 200, 3, (0.78, 0.86, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pt)
        obj = bpy.context.object
        obj.data.energy = energy
        obj.data.color = colour
        obj.data.size = sz
        obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.24, 0.26, 0.27)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1120
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(folder / "grey-clerks.png")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "grey-clerks.blend"))
    bpy.ops.render.render(write_still=True)


def main() -> None:
    """Export static game meshes in neutral transforms, then create the studio pair."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--models-only", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    folder = args.out.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = bpy.data.materials.new("Branch 384")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.61
    palette = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    palette.layer_name = "Cloth"
    mat.node_tree.links.new(palette.outputs["Color"], shader.inputs["Base Color"])
    figures = []
    for seated, name in [(False, "grey-standing"), (True, "grey-seated")]:
        obj = clerk(seated).finish(name, mat)
        figures.append(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(folder / (name + ".glb")),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_animations=False,
            export_vertex_color="ACTIVE",
            export_texcoords=False,
            export_normals=True,
            export_materials="EXPORT",
        )
        obj.select_set(False)
    if not args.models_only:
        studio(folder, figures)


if __name__ == "__main__":
    main()
