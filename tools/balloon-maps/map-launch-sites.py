"""Map 1 (final) — Madeira launch geometry.

Layout is a full-bleed map framed by a header and a footer band, so no label ever has to
fight the terrain for space. Local metric projection, so the 5 NM circle is a circle.

    python3 tools/balloon-maps/map-launch-sites.py
"""
import sys
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.colors import LightSource
from matplotlib.patches import Circle
import matplotlib.patheffects as pe

sys.path.insert(0, str(Path(__file__).resolve().parent))
import viewshed as V

OUT = Path(__file__).resolve().parents[2] / "docs" / "img" / "balloon"

h = V.h
SEA = h <= 0.5

INK, BAND = "#0b1320", "#0d1522"
PAPER, ORANGE = "#f4ecdb", "#f7931a"
CYAN, AMBER, DIM = "#7fd4e8", "#ffd27a", "#93a7b8"

LAT_C, LON_C = 0.5 * (V.LAT0 + V.LAT1), 0.5 * (V.LON0 + V.LON1)
KM_LAT = 111.195
KM_LON = KM_LAT * np.cos(np.radians(LAT_C))
km = lambda la, lo: ((lo - LON_C) * KM_LON, (la - LAT_C) * KM_LAT)

ny, nx = h.shape
x_km = (np.linspace(V.LON0, V.LON1, nx) - LON_C) * KM_LON
y_km = (np.linspace(V.LAT1, V.LAT0, ny) - LAT_C) * KM_LAT

ls = LightSource(azdeg=315, altdeg=45)
shade = ls.hillshade(np.where(SEA, 0.0, h), vert_exag=2.4, dx=62.2, dy=62.2)
shade = 0.40 + 0.60 * np.clip(shade, 0, 1) ** 0.8
lo, hi = np.array([0.15, 0.20, 0.25]), np.array([0.60, 0.67, 0.70])
rgb = np.clip(lo + (hi - lo) * shade[..., None], 0, 1)
rgb[SEA] = np.array([0.028, 0.052, 0.090])

W, Hh = 1600, 1060
fig = plt.figure(figsize=(W / 100, Hh / 100), dpi=100)
fig.patch.set_facecolor(INK)
ax = fig.add_axes([0, 90 / Hh, 1, 1 - 158 / Hh])
ax.set_facecolor(INK)
ext = [x_km[0], x_km[-1], y_km[-1], y_km[0]]

ax.imshow(rgb, extent=ext, origin="upper", interpolation="bilinear", zorder=1)
ax.contour(x_km, y_km, np.ma.masked_where(SEA, h), levels=[400, 800, 1200, 1600],
           colors=ORANGE, linewidths=0.5, alpha=0.15, zorder=2)

union = np.zeros_like(SEA)
for s in ("Arieiro", "Ruivo", "Poiso", "PaulSerra"):
    # Computed here rather than loaded from a cached .npy, so the script is self-contained.
    la, lo, _el = V.SITES[s]
    union |= V.viewshed(la, lo)
wash = np.zeros(SEA.shape + (4,))
wash[..., 0], wash[..., 1], wash[..., 2], wash[..., 3] = 0.30, 0.80, 0.88, 0.0
wash[union, 3] = 0.22
ax.imshow(wash, extent=ext, origin="upper", interpolation="nearest", zorder=3)


def dot(lat, lon, marker="o", ms=10, fc=ORANGE, ec=INK, z=9, mew=1.3):
    x, y = km(lat, lon)
    ax.plot(x, y, marker, ms=ms, mfc=fc, mec=ec, mew=mew, zorder=z, lw=0)


dot(32.7585, -16.9422); dot(32.7356, -16.9287)
dot(32.7167, -16.9000); dot(32.7500, -17.1300)
dot(32.7547, -17.0575, "o", 8, "none", CYAN, 9, 1.7)
dot(32.6455, -16.9103, "s", 9.5, CYAN)
dot(32.6947, -16.7781, "^", 11, AMBER)
for la, lo in [(32.6482, -16.9082), (32.7167, -16.7667), (32.8667, -17.1667),
               (32.8000, -16.8833), (32.7167, -17.1833)]:
    dot(la, lo, "o", 5, PAPER)

HALO = dict(path_effects=[pe.withStroke(linewidth=3.6, foreground=INK)])


def lab(txt, lat, lon, dx=0, dy=0, color=PAPER, size=10.5, ha="left", weight="normal", **kw):
    ax.annotate(txt, km(lat, lon), xytext=(dx, dy), textcoords="offset points",
                color=color, fontsize=size, ha=ha, va="center", zorder=11,
                weight=weight, **HALO, **kw)


lab("Pico Ruivo  1862 m", 32.7585, -16.9422, 13, 11, weight="bold")
lab("Arieiro  1818 m", 32.7356, -16.9287, 13, -12, weight="bold")
lab("Poiso  1400 m", 32.7167, -16.9000, 13, -8, weight="bold")
lab("Paul da Serra  1500 m", 32.7500, -17.1300, 13, -4, weight="bold")
lab("Bica da Cana  1620 m · candidate", 32.7547, -17.0575, 13, 15, CYAN, 9.5)
lab("harbour · boat launch", 32.6455, -16.9103, 11, -17, CYAN, 9.5)
lab("FUNCHAL", 32.6482, -16.9082, 9, 14, PAPER, 8.5)
lab("MACHICO", 32.7167, -16.7667, 9, -12, PAPER, 8.5)
lab("PORTO MONIZ", 32.8667, -17.1667, 9, -13, PAPER, 8.5)
lab("SANTANA", 32.8000, -16.8833, 9, 14, PAPER, 8.5)
lab("CALHETA", 32.7167, -17.1833, 9, 14, PAPER, 8.5)
lab("LPMA", 32.6947, -16.7781, 10, 17, AMBER, 11, weight="bold")

ARP = km(32.694166, -16.778055)
ax.add_patch(Circle(ARP, 5 * 1.852, fill=False, ec=AMBER, lw=1.8, ls=(0, (7, 3)), zorder=6))
a = np.radians(250)
ax.annotate("CTR · 5 NM · SFC → 2000 ft",
            (ARP[0] + 9.26 * np.sin(a), ARP[1] + 9.26 * np.cos(a)),
            xytext=(ARP[0] - 11.6, ARP[1] - 2.6), color=AMBER, fontsize=9.5,
            va="center", ha="right", **HALO)

ax.set_xlim(x_km[0], x_km[-1]); ax.set_ylim(y_km[-1], y_km[0])
ax.set_xticks([]); ax.set_yticks([])
for s in ax.spines.values():
    s.set_visible(False)

# ---- header band
fig.text(0.020, 0.958, "MADEIRA  ·  LAUNCH GEOMETRY", color=PAPER,
         fontsize=25, weight="bold", va="top")
fig.text(0.020, 0.900,
         "Terrain is the game's own raster — data/madeira_height.png, SRTM 1 arc-second, 62.2 m/px, "
         "bbox 32.60–32.90 N / 17.30–16.62 W.",
         color=DIM, fontsize=9.8, va="top")
fig.text(0.020, 0.872,
         "Cyan wash = union of ray-marched viewsheds from the four summit masts, 4/3-earth "
         "curvature, 120 km range. The whole island sits inside Madeira TMA class C (300 m → FL245).",
         color=DIM, fontsize=9.8, va="top")

# ---- footer band
fig.patches.append(plt.Rectangle((0, 0), 1, 90 / Hh, transform=fig.transFigure,
                                 facecolor=BAND, edgecolor="none", zorder=0))
fy = 45 / Hh

items = [("●", ORANGE, "summit mast"), ("◯", CYAN, "candidate"),
         ("■", CYAN, "sea launch"), ("▲", AMBER, "LPMA"),
         ("●", PAPER, "town")]
x = 0.020
for m, c, t in items:
    fig.text(x, fy, m, color=c, fontsize=10.5, va="center", ha="left")
    fig.text(x + 0.015, fy, t, color=PAPER, fontsize=9.8, va="center", ha="left")
    x += 0.015 + 0.0105 * len(t) + 0.026

fig.patches.append(plt.Rectangle((x, fy - 0.012), 0.030, 0.020,
                                 transform=fig.transFigure, facecolor=(0.30, 0.80, 0.88, 0.30),
                                 edgecolor="none"))
fig.text(x + 0.036, fy, "mast line-of-sight", color=PAPER, fontsize=9.8, va="center")

# scale bar, 0-10 km, in the footer right
sx, sw = 0.775, 0.155
fig.add_artist(plt.Line2D([sx, sx + sw], [fy + 0.008] * 2, color=PAPER, lw=2.6,
                           solid_capstyle="butt"))
for f, t in ((0.0, "0"), (0.5, "5"), (1.0, "10 km")):
    fig.add_artist(plt.Line2D([sx + sw * f] * 2, [fy + 0.001, fy + 0.015], color=PAPER, lw=1.6))
    fig.text(sx + sw * f, fy + 0.024, t, color=PAPER, fontsize=9.5, ha="center", va="bottom")
fig.text(sx + sw / 2, fy - 0.017, "5 km ≈ 2.7 NM", color=DIM, fontsize=8.6, ha="center", va="top")

fig.savefig(OUT / "launch-sites.png", dpi=100, facecolor=INK)
print("ok")
