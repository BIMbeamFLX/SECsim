"""Map 4 — the flight HUD. What the player stares at while a balloon is in the air.

Built from SECsim's own UI tokens (style.css :root): #0b1320 ground, #f4ecdb paper,
#f7931a orange, tabular numerals, the same panel radius and line weight as hud.css.
The numbers plotted are the ones the flight module computes, so the mockup and the
code cannot disagree.

The important idea: the HUD has to make the balloon's *limitations* legible. A player
who only sees "signal: good" learns nothing. A player who sees 18.4 J left in a bank
that holds 24.1 J, and a hop clock running against a balloon that goes dark at dusk,
learns why the hardware is shaped the way it is.

    python3 tools/balloon-maps/map-hud.py
"""
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.patches import Arc, Circle, FancyBboxPatch, Rectangle

OUT = Path(__file__).resolve().parents[2] / "docs" / "img" / "balloon"

INK = "#0b1320"
PANEL = "#121722"
LINE = "#3a4250"
PAPER = "#f4ecdb"
TEXT = "#f6f2e8"
DIM = "#9aa6b5"
FAINT = "#6a7686"
ORANGE = "#f7931a"
ORANGE_SOFT = "#3a2a12"
WARN = "#ffd27a"
CYAN = "#7fd4e8"
GREEN = "#8fe0a0"

W, H = 1600, 1000
fig = plt.figure(figsize=(W / 100, H / 100), dpi=100, facecolor=INK)
ax = fig.add_axes((0, 0, 1, 1))
ax.set_xlim(0, W)
ax.set_ylim(0, H)
ax.set_xticks([])
ax.set_yticks([])
for s in ax.spines.values():
    s.set_visible(False)


def text(x, y, s, size=13, color=TEXT, weight="normal", ha="left",
         va="baseline", family="sans-serif", alpha=1.0):
    ax.text(x, y, s, fontsize=size, color=color, weight=weight, ha=ha, va=va,
            family=family, alpha=alpha, zorder=10)


def panel(x, y, w, h, fill=PANEL, edge=LINE, lw=1.5, r=10):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={r}",
                                facecolor=fill, edgecolor=edge, linewidth=lw, zorder=2))


def bar(x, y, w, h, frac, fill, back="#1d2431"):
    ax.add_patch(Rectangle((x, y), w, h, facecolor=back, edgecolor="none", zorder=3))
    ax.add_patch(Rectangle((x, y), w * max(0.0, min(1.0, frac)), h, facecolor=fill,
                           edgecolor="none", zorder=4))


# ---------------------------------------------------------------- sky backdrop
sky = np.zeros((256, 2, 3))
top = np.array([11, 19, 32]) / 255
bot = np.array([26, 38, 58]) / 255
for i in range(256):
    t = i / 255
    sky[i, :, :] = top * (1 - t) + bot * t
ax.imshow(sky, extent=(0, W, 0, H), aspect="auto", zorder=0, origin="lower")

# Horizon glow low in the frame, as if the sea were catching the last light.
for i, a in enumerate(np.linspace(0.16, 0.0, 40)):
    ax.add_patch(Rectangle((0, i * 1.6), W, 1.7, facecolor=ORANGE, alpha=a * 0.10,
                           edgecolor="none", zorder=1))

# ---------------------------------------------------------------- top-left: the balloon
panel(28, H - 132, 500, 104)
text(52, H - 60, "PB-07 · “PADEIRO”", size=19, weight="bold")
text(52, H - 86, "Yokohama 32″ · 270 L · helium", size=12, color=DIM)
ax.add_patch(FancyBboxPatch((322, H - 62), 186, 28, boxstyle="round,pad=0,rounding_size=14",
                            facecolor=ORANGE_SOFT, edgecolor=ORANGE, linewidth=1.2, zorder=6))
text(415, H - 50, "● TRANSMITTING", size=11, color=ORANGE, weight="bold", ha="center")

# ---------------------------------------------------------------- altitude
text(28, H - 178, "FLOAT ALTITUDE", size=11, color=DIM, weight="bold")
text(28, H - 240, "12.29", size=52, weight="bold", family="monospace", va="baseline")
text(254, H - 234, "km", size=20, color=DIM)
text(310, H - 186, "payload 20.0 g", size=12, color=DIM)
text(310, H - 206, "all-up 69.0 g", size=12, color=DIM)
text(310, H - 226, "float from dry mass", size=11, color=FAINT)

# ---------------------------------------------------------------- left: supercap
panel(28, 300, 300, 178)
text(52, 452, "SUPERCAP", size=11, color=DIM, weight="bold")
text(52, 384, "18.4", size=40, weight="bold", family="monospace")
text(196, 384, "J", size=17, color=DIM)
text(222, 384, "of 24.1", size=12, color=DIM)
bar(52, 348, 252, 13, 18.4 / 24.1, ORANGE)
text(52, 328, "one burst left", size=12, color=WARN)
text(52, 306, "charges at dawn", size=11, color=DIM)

# ---------------------------------------------------------------- left: envelope
panel(28, 96, 300, 180)
text(52, 250, "ENVELOPE", size=11, color=DIM, weight="bold")
text(52, 188, "25.7", size=40, weight="bold", family="monospace")
text(196, 188, "%", size=17, color=DIM)
text(222, 188, "69.3 / 270 L", size=11.5, color=DIM)
bar(52, 152, 252, 13, 0.257, CYAN)
text(52, 132, "launched slack", size=12, color=CYAN)
text(52, 110, "goes taut at float", size=11, color=DIM)

# ---------------------------------------------------------------- centre: the hop clock
cx, cy = 790, 560
panel(cx - 250, cy - 275, 500, 505)
text(cx, cy + 206, "NEXT HOP", size=11, color=DIM, weight="bold", ha="center")

RING_R = 112
ax.add_patch(Circle((cx, cy + 72), RING_R, facecolor="none", edgecolor="#252e3d",
                    linewidth=13, zorder=3))
frac = 0.53
ax.add_patch(Arc((cx, cy + 72), 2 * RING_R, 2 * RING_R, theta1=90 - frac * 360, theta2=90,
                 facecolor="none", edgecolor=ORANGE, linewidth=13, zorder=4))
text(cx, cy + 88, "3:12", size=54, weight="bold", family="monospace", ha="center")
text(cx, cy + 38, "to Pico Ruivo", size=13, color=DIM, ha="center")

# Verdict and detail sit below the ring, clear of its stroke: a badge wider than the ring
# looks like a mistake, and at 284 px it was.
ax.add_patch(FancyBboxPatch((cx - 142, cy - 98), 284, 30, boxstyle="round,pad=0,rounding_size=8",
                            facecolor="#16281c", edgecolor="#3f7a4a", linewidth=1.3, zorder=6))
text(cx, cy - 87, "LINK CLOSES · +5.7 dB", size=12.5, color=GREEN, weight="bold", ha="center")
text(cx, cy - 124, "967 km · hop 1 of 2 · el 6.2°", size=12, color=DIM, ha="center")
text(cx, cy - 144, "slant 604 km · 4.12 · √h at 4/3 earth", size=10.5, color=FAINT, ha="center")

# ---------------------------------------------------------------- centre: elevation sketch
sk_x, sk_y = cx - 208, cy - 268
text(sk_x, sk_y + 78, "LINE OF SIGHT", size=11, color=DIM, weight="bold")

ax.add_patch(Rectangle((sk_x - 4, sk_y - 4), 424, 60, facecolor="#0e1622",
                       edgecolor="#222b39", linewidth=1.0, zorder=2))
xs = np.linspace(sk_x + 16, sk_x + 404, 220)
ys = sk_y + 18 + 26 * np.sin(np.linspace(0, np.pi, 220))
ax.plot(xs, ys, color=ORANGE, linewidth=1.4, linestyle=(0, (4, 3)), alpha=0.8, zorder=4)

balloon_x = sk_x + 66
balloon_y = sk_y + 18 + 26 * np.sin(np.pi * 0.13)
station_x = sk_x + 382
station_y = sk_y + 18 + 26 * np.sin(np.pi * 0.92)

ax.plot(balloon_x, balloon_y, "o", ms=9, mfc=CYAN, mec=INK, mew=1.2, zorder=6)
ax.plot(station_x, station_y, "^", ms=10, mfc=ORANGE, mec=INK, mew=1.2, zorder=6)
text(balloon_x - 10, balloon_y - 14, "12 km", size=10.5, color=CYAN, ha="center", va="top")
text(station_x + 4, station_y + 12, "1862 m", size=10.5, color=ORANGE, ha="right", va="bottom")

# ---------------------------------------------------------------- right: the chain
panel(1172, 96, 400, 400)
text(1196, 476, "THE CHAIN", size=11, color=DIM, weight="bold")
nodes = (
    ("Ruivo", "1862 m mast", "summit", ORANGE),
    ("PB-07", "12.29 km · dark 20:04", "balloon", ORANGE),
    ("Lisbon", "shore station", "shore", PAPER),
)
ny = 422
for name, sub, kind, colour in nodes:
    marker = "^" if kind == "summit" else "o"
    ax.plot(1216, ny, marker, ms=12, mfc=colour, mec=colour, mew=2.0, zorder=7)
    text(1246, ny + 6, name, size=15, weight="bold")
    text(1246, ny - 14, sub, size=11, color=DIM)
    ny -= 100
text(1196, 122, "both ends must see it at once", size=10.5, color=FAINT)

# ---------------------------------------------------------------- bottom: the night strip
panel(28, 28, 1544, 56, fill="#0e1420")
text(52, 58, "SOLAR", size=10.5, color=DIM, weight="bold")
sx0, sx1 = 122, 690
ax.add_patch(Rectangle((sx0, 42), sx1 - sx0, 22, facecolor="#1a2230", edgecolor="none", zorder=3))
day0 = sx0 + (7.2 / 24) * (sx1 - sx0)
day1 = sx0 + (20.07 / 24) * (sx1 - sx0)
ax.add_patch(Rectangle((day0, 42), day1 - day0, 22, facecolor=ORANGE, alpha=0.22,
                       edgecolor="none", zorder=5))
for hour, label in ((0, "00"), (6, "06"), (12, "12"), (18, "18"), (24, "24")):
    hx = sx0 + (hour / 24) * (sx1 - sx0)
    ax.plot((hx, hx), (40, 66), color="#2a3342", linewidth=1.0, zorder=4)
    text(hx, 34, label, size=9.5, color="#5b6675", ha="center")
now = sx0 + (17.4 / 24) * (sx1 - sx0)
ax.plot((now, now), (36, 72), color=PAPER, linewidth=2.0, zorder=8)
text(now, 76, "now", size=9.5, color=PAPER, ha="center")
text(706, 58, "07:12 – 20:04", size=12, color=TEXT)
text(706, 40, "balloon deep-sleeps at dusk · boats listen all night", size=11, color=DIM)

ax.plot(1408, 54, "s", ms=11, mfc=WARN, mec=INK, mew=1.2, zorder=8)
text(1426, 58, "Jolly Router", size=12, color=WARN, weight="bold")
text(1426, 40, "holding station", size=10.5, color=DIM)

# ---------------------------------------------------------------- header
text(28, H - 14, "W5 TEST FLIGHT · HUD", size=12, color=DIM, weight="bold", va="top")
text(W - 28, H - 14, "predicted, not measured", size=11.5, color=FAINT, ha="right", va="top")

fig.savefig(OUT / "hud.png", dpi=100, facecolor=INK)
print("wrote hud.png")
