"""Map 2 — hop reach. 300 km design point vs 600-650 km from a summit mast.

The 600 km figure is not a marketing number: it falls out of the radio horizon
between a 1862 m mast and a balloon at 12 km float (630 km at 4/3 earth), which is
why it only exists where the ground end is on a peak.
"""
import json
import sys
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.patches import Circle
import matplotlib.patheffects as pe

OUT = Path(__file__).resolve().parents[2] / "docs" / "img" / "balloon"

INK, BAND = "#0b1320", "#0d1522"
PAPER, ORANGE = "#f4ecdb", "#f7931a"
CYAN, AMBER, DIM = "#7fd4e8", "#ffd27a", "#93a7b8"
RED = "#ff6b57"

LAT_C, LON_C = 32.7585, -16.9422          # centred on Pico Ruivo
KM_LAT = 111.195
KM_LON = KM_LAT * np.cos(np.radians(LAT_C))
km = lambda la, lo: ((lo - LON_C) * KM_LON, (la - LAT_C) * KM_LAT)

# ---- coastline from Natural Earth 50m land
COAST = Path(__file__).resolve().parents[2] / "data" / "ne_atlantic_land.geojson"
with open(COAST) as f:
    gj = json.load(f)


def rings(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "Polygon":
        return [c[0]]
    if t == "MultiPolygon":
        return [p[0] for p in c]
    return []

W, Hh = 1600, 1180
fig = plt.figure(figsize=(W / 100, Hh / 100), dpi=100)
fig.patch.set_facecolor(INK)
ax = fig.add_axes([0, 78 / Hh, 1, 1 - 176 / Hh])
ax.set_facecolor("#081020")
ax.set_aspect("equal")

for feat in gj["features"]:
    for ring in rings(feat["geometry"]):
        arr = np.asarray(ring)
        x, y = km(arr[:, 1], arr[:, 0])
        ax.fill(x, y, color="#1b2734", ec="#33465c", lw=0.7, zorder=2)

# range rings from Pico Ruivo
for r, c, ls, lw, lab in [
    (300, CYAN, (0, (7, 3)), 1.5, ""),
    (630, ORANGE, (0, (2, 4)), 1.7, ""),
]:
    ax.add_patch(Circle((0, 0), r, fill=False, ec=c, lw=lw, ls=ls, zorder=5, alpha=0.9))
    ax.annotate(f"{r} km", (0, r), xytext=(6, 8), textcoords="offset points",
                color=c, fontsize=11, weight="bold", va="bottom", ha="left",
                path_effects=[pe.withStroke(linewidth=3.6, foreground=INK)], zorder=10)

HALO = dict(path_effects=[pe.withStroke(linewidth=3.6, foreground=INK)])

# ---- named targets
TARGETS = [
    ("Pico Ruivo", 32.7585, -16.9422, "origin", 0, 0),
    ("Porto Santo", 33.0667, -16.3333, "66 km · 1 hop", 0, 14),
    ("Desertas", 32.5167, -16.5000, "49 km · 1 hop", 0, -14),
    ("Selvagens", 30.1400, -15.8600, "309 km · 2 hops", 0, 16),
    ("Tenerife", 28.2726, -16.6425, "500 km · 2 hops", 0, 16),
    ("Gran Canaria", 27.9600, -15.6000, "549 km · 2 hops", 12, -6),
    ("Lisbon", 38.7223, -9.1393, "967 km · 3 hops", 0, 16),
    ("Azores", 38.5300, -28.6300, "1234 km · 4 hops", 0, 16),
    ("Cape Verde", 16.7300, -22.9400, "1881 km · 5 hops", 0, 16),
    ("Bermuda", 32.2900, -64.7800, "4446 km · 8 hops", 0, 16),
    ("New York", 40.7100, -74.0100, "5072 km · 9 hops", 0, 16),
]
for name, la, lo, tag, dx, dy in TARGETS:
    x, y = km(la, lo)
    origin = tag == "origin"
    ax.plot(x, y, "o", ms=13 if origin else 9,
            mfc=ORANGE if origin else ("#1b2734"), mec=ORANGE if origin else PAPER,
            mew=1.8, zorder=9)
    if origin:
        ax.annotate("Pico Ruivo\n1862 m", (x, y), xytext=(-22, -34), textcoords="offset points",
                    color=ORANGE, fontsize=11.5, weight="bold", va="top", ha="right", **HALO)
    else:
        ax.annotate(f"{name}\n{tag}", (x, y), xytext=(dx, dy), textcoords="offset points",
                    color=PAPER, fontsize=10, va="center" if dy else "bottom", ha="center",
                    linespacing=1.45, **HALO)

ax.set_xlim(-1150, 1150)
ax.set_ylim(-1120, 900)
ax.set_xticks([]); ax.set_yticks([])
for s in ax.spines.values():
    s.set_visible(False)

ax.plot([780, 900], [780, 780], color=PAPER, lw=2.6, solid_capstyle="butt")
for xx, t, ha in ((780, "0", "left"), (840, "500", "center"), (900, "1000 km", "left")):
    ax.plot([xx, xx], [770, 790], color=PAPER, lw=1.6)
    ax.text(xx, 802, t, color=PAPER, fontsize=9.5, ha=ha, va="bottom", **HALO)

# ---- header
fig.text(0.020, 0.968, "HOP REACH  ·  WHY 300 km BECOMES 600 km", color=PAPER,
         fontsize=24, weight="bold", va="top")
fig.text(0.020, 0.930,
         "A balloon at 12 km float sees the horizon 452 km away over open sea, but 630 km away from a "
         "1862 m summit mast.\nThe 600 km hop is not a better radio — it is the same radio with one end "
         "standing on Pico Ruivo.",
         color=DIM, fontsize=10.2, va="top", linespacing=1.7)

# ---- footer table
fig.patches.append(plt.Rectangle((0, 0), 1, 78 / Hh, transform=fig.transFigure,
                                 facecolor=BAND, edgecolor="none", zorder=0))
rows = [
    ("sea-level station → balloon, 12 km float", "452 km", CYAN),
    ("1500 m Paúl da Serra → balloon, 12 km float", "611 km", CYAN),
    ("1862 m Pico Ruivo → balloon, 12 km float", "630 km", ORANGE),
    ("peak to peak, both ends ≈ 1780 m", "348 km", DIM),
    ("hops to circle the globe at 630 km", "≈ 64", PAPER),
]
fig.text(0.020, 0.918 - 0.62, "", color=PAPER)
for i, (a, b, c) in enumerate(rows):
    xx = 0.020 + i * 0.196
    fig.text(xx, 0.049, b, color=c, fontsize=13.5, weight="bold", va="center")
    for j, line in enumerate(a.split(" → ")):
        fig.text(xx, 0.026 - j * 0.016, line, color=DIM, fontsize=8.2, va="center")

fig.savefig(OUT / "hop-reach.png", dpi=100, facecolor=INK)
print("ok")
