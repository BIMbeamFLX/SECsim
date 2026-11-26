"""Figure for docs/BALLOONS-IN-SECSIM.md: the real island, the two frames, the hop budget.

Reads `data/madeira_height.png` (the SRTM mosaic the bake already ships) and writes
`docs/img/balloons/fig1-launch-and-hop-budget.png`. Every distance in the figure is computed
here from the same place list the game reads (`data/locations.json`) and the same haversine the
client uses (`apps/web/src/world/frames.ts`), so the picture cannot drift from the code.

Run from the repo root:  python3 tools/figures/balloon_map.py
Requires matplotlib and pillow (dev machines only; not a bake dependency).
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib
import numpy as np
from PIL import Image

matplotlib.use("Agg")
import matplotlib.patheffects as pe  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import Circle  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "img" / "balloons" / "fig1-launch-and-hop-budget.png"

# Raster geometry of data/madeira_height.png (see data/madeira_height.meta.json).
LON0, LON1 = -17.3, -16.62
LAT0, LAT1 = 32.6, 32.9
PIXEL_M = 62.2

# Real positions, from data/locations.json.
AIPORT = (-16.7736775, 32.6988402)
BAY = (-16.9131, 32.6504)
PEAKS = [
    (-16.9427598, 32.7588842, "Pico Ruivo 1792 m"),
    (-16.9286501, 32.7355733, "Pico do Arieiro 1800 m"),
    (-17.045, 32.7555, "Bica da Cana 1283 m"),
]

CTR_KM = 9.26  # 5 NM
HORIZON = 4.12  # km per sqrt(m)

INK, SOFT = "#1b1b1b", "#6b7280"
PAPER = "#fbfaf7"


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance in km, identical to realDistanceKm in the client."""
    radius = 6371.0088
    lon1, lat1 = math.radians(a[0]), math.radians(a[1])
    lon2, lat2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * radius * math.asin(min(1.0, math.sqrt(h)))


def places() -> dict[int, tuple[float, float, str]]:
    data = json.loads((ROOT / "data" / "locations.json").read_text())
    return {p["nr"]: (p["lon"], p["lat"], p["name"]) for p in data["places"]}


def relief() -> tuple[np.ndarray, np.ndarray]:
    rgb = np.asarray(Image.open(ROOT / "data" / "madeira_height.png").convert("RGB"), dtype=np.float32)
    height = (rgb[:, :, 0] * 256 + rgb[:, :, 1]) / 20 - 200
    land = np.where(height > 0.5, height, 0)
    grad_z, grad_x = np.gradient(land, PIXEL_M, PIXEL_M)
    slope = np.pi / 2 - np.arctan(np.hypot(grad_x, grad_z))
    aspect = np.arctan2(-grad_x, grad_z)
    azimuth, altitude = math.radians(315), math.radians(45)
    shade = np.sin(altitude) * np.sin(slope) + np.cos(altitude) * np.cos(slope) * np.cos(
        azimuth - aspect
    )
    return height, shade


def main() -> None:
    height, shade = relief()
    rows, cols = height.shape
    extent = [LON0, LON1, LAT0, LAT1]
    spot = places()
    machico = spot[15][:2]

    fig = plt.figure(figsize=(16.4, 7.6), dpi=150)
    fig.patch.set_facecolor(PAPER)

    # ---- A: the real island -------------------------------------------------------------
    ax = fig.add_axes([0.04, 0.10, 0.435, 0.78])
    ax.imshow(shade, extent=extent, cmap="gray", alpha=0.5, origin="upper")
    ax.imshow(
        np.where(height <= 0.5, np.nan, height),
        extent=extent,
        cmap="terrain",
        vmin=0,
        vmax=1900,
        alpha=0.9,
        origin="upper",
    )
    ax.contour(
        np.linspace(LON0, LON1, cols),
        np.linspace(LAT1, LAT0, rows),
        np.where(height > 0.5, height, 0),
        levels=[600, 1200, 1600],
        colors="#222",
        linewidths=0.45,
        alpha=0.45,
    )
    halo = [pe.withStroke(linewidth=3, foreground="white")]
    ax.add_patch(
        Circle(
            AIPORT,
            CTR_KM / (111.32 * math.cos(math.radians(32.70))),
            fill=False,
            ec="#c81e1e",
            lw=2.2,
        )
    )
    ax.plot(*AIPORT, marker="*", ms=16, color="#c81e1e", mec="white", mew=0.8, zorder=8)
    ax.annotate(
        f"FNC — CTR 5 NM ({CTR_KM:.1f} km)\nlaunching here is what you may not do",
        AIPORT,
        xytext=(-17.285, 32.876),
        fontsize=8.6,
        color="#8d1010",
        fontweight="bold",
        arrowprops=dict(arrowstyle="->", color="#8d1010", lw=1.3, shrinkB=15),
        path_effects=halo,
    )
    ax.plot(*machico, marker="o", ms=7, color="#c81e1e", mec="white", zorder=9)
    ax.annotate(
        f"Machico {haversine_km(machico, AIPORT):.1f} km — inside",
        machico,
        xytext=(-17.02, 32.735),
        fontsize=8,
        color="#8d1010",
        fontweight="bold",
        arrowprops=dict(arrowstyle="->", color="#c81e1e", lw=1.0, shrinkB=5),
        path_effects=halo,
    )
    for lon, lat, label in PEAKS:
        ax.plot(lon, lat, marker="^", ms=12, color="#0b6e4f", mec="white", mew=1.0, zorder=9)
        ax.annotate(
            label,
            (lon, lat),
            xytext=(7, 6),
            textcoords="offset points",
            fontsize=8.4,
            color="#075239",
            fontweight="bold",
            path_effects=halo,
        )
    ax.plot(*BAY, marker="^", ms=12, color="#1f5fa8", mec="white", mew=1.0, zorder=9)
    ax.annotate(
        f"Funchal bay 62 m — {haversine_km(BAY, AIPORT):.1f} km out, outside the zone\n"
        "but only 62 m high: this is why the boat exists",
        BAY,
        xytext=(-17.285, 32.607),
        fontsize=8.2,
        color="#164a80",
        fontweight="bold",
        arrowprops=dict(arrowstyle="->", color="#164a80", lw=1.1, shrinkB=8),
        path_effects=halo,
    )
    ax.annotate(
        "",
        xy=(-16.853, 32.615),
        xytext=(-16.906, 32.639),
        arrowprops=dict(arrowstyle="-|>", color="#1f5fa8", lw=2.4),
    )
    ax.plot(-16.865, 32.620, marker="o", ms=7, color="#1f5fa8", mec="white", zorder=9)
    ax.annotate(
        "boat lane ~5 km", (-16.865, 32.620), xytext=(-16.80, 32.602), fontsize=7.8,
        color="#164a80", fontweight="bold",
    )
    ax.set_xlim(-17.30, -16.72)
    ax.set_ylim(32.598, 32.885)
    ax.set_aspect(1 / math.cos(math.radians(32.75)))
    ax.set_xticks([-17.3, -17.1, -16.9, -16.7])
    ax.set_yticks([32.6, 32.7, 32.8])
    ax.tick_params(labelsize=8)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    ax.set_title(
        "A · The real island: where a balloon may leave, and where it may not",
        fontsize=11, loc="left", fontweight="bold", color=INK,
    )
    handles = [
        plt.Line2D([], [], marker="^", ls="", color="#0b6e4f", ms=10, label="summit launch (park permit)"),
        plt.Line2D([], [], marker="^", ls="", color="#1f5fa8", ms=10, label="bay: boat launch"),
        plt.Line2D([], [], marker="*", ls="", color="#c81e1e", ms=12, label="airport"),
        plt.Line2D([], [], ls="-", color="#c81e1e", lw=2, label=f"CTR 5 NM = {CTR_KM:.2f} km"),
    ]
    ax.legend(handles=handles, loc="lower left", fontsize=7.4, framealpha=0.93, edgecolor="#bbb")

    # ---- B: the two frames --------------------------------------------------------------
    axb = fig.add_axes([0.505, 0.10, 0.215, 0.78])
    axb.axis("off")
    axb.set_xlim(0, 100)
    axb.set_ylim(0, 100)
    axb.set_title("B · Two frames", fontsize=11, loc="left", fontweight="bold", color=INK)
    axb.text(
        0, 93, "the game island is compressed.\nthe balloon is not.",
        fontsize=8.2, color=SOFT, va="top",
    )

    def box(cx: float, cy: float, w: float, h: float, label: str) -> None:
        axb.add_patch(plt.Rectangle((cx - w / 2, cy - h / 2), w, h, fc="#e8e4d8", ec="#c9c4b4", lw=1.2))
        axb.text(cx, cy, label, fontsize=7.0, ha="center", va="center", color=INK)

    axb.add_patch(plt.Rectangle((20, 48), 20, 24, fc="#dbe7f4", ec="#8fb0d0", lw=1.2))
    axb.text(30, 60, "bay\n1:1", fontsize=7.0, ha="center", va="center", color=INK)
    box(22, 82, 13, 12, "summit")
    box(52, 72, 13, 12, "airport")
    box(56, 44, 12, 12, "Machico")
    # The compression, from the layout: bay to summit 10.2 real -> 6.8 game, bay to airport 13.9 -> 7.4.
    axb.annotate("", xy=(23, 76), xytext=(28, 68), arrowprops=dict(arrowstyle="<->", color="#b45309", lw=1.5))
    axb.text(9, 71, "6.8 km\ngame", fontsize=6.8, color="#b45309", fontweight="bold")
    axb.annotate("", xy=(46, 70), xytext=(33, 66), arrowprops=dict(arrowstyle="<->", color="#b45309", lw=1.5))
    axb.text(33, 73, "7.4 km game", fontsize=6.8, color="#b45309", fontweight="bold")
    axb.text(0, 33, "real: 10.2 km and 13.9 km", fontsize=7.4, color=INK, fontweight="bold")
    axb.text(0, 28, "×0.66 and ×0.53 — the collage", fontsize=7.4, color="#b91c1c", fontweight="bold")
    axb.add_patch(plt.Rectangle((63, 22), 34, 54, fc="#e8f0f9", ec="#8fb0d0", lw=1.2))
    axb.text(80, 70, "real globe", fontsize=7.2, color="#164a80", ha="center", fontweight="bold")
    axb.annotate("", xy=(72, 44), xytext=(67, 30), arrowprops=dict(arrowstyle="-|>", color="#164a80", lw=1.7))
    axb.annotate("", xy=(80, 58), xytext=(72, 45), arrowprops=dict(arrowstyle="-|>", color="#164a80", lw=1.7))
    axb.text(67, 26, "real km only", fontsize=6.8, color="#164a80")
    axb.text(
        0, 14, "a 300 km hop drawn in game metres\ncomes out 160–200 km — wrong by 2×",
        fontsize=7.3, color=SOFT, style="italic",
    )

    # ---- C: the hop budget --------------------------------------------------------------
    axc = fig.add_axes([0.795, 0.155, 0.19, 0.70])
    altitudes = np.linspace(0, 15000, 301)
    for ground, label, colour in [
        (3, "3 m boat", "#1f5fa8"),
        (900, "900 m ridge", "#b45309"),
        (1792, "Ruivo 1792 m", "#7c2d12"),
    ]:
        axc.plot(
            altitudes / 1000,
            HORIZON * (np.sqrt(altitudes) + math.sqrt(ground)),
            label=label,
            color=colour,
            lw=2.0,
        )
    for km in (300, 600):
        axc.axhline(km, color="#9ca3af", lw=1.1, ls=":")
        axc.text(14.8, km + 12, f"{km} km", fontsize=8, color="#374151", ha="right", fontweight="bold")
    axc.plot([5], [HORIZON * (math.sqrt(5000) + math.sqrt(3))], marker="o", ms=7, color="#1f5fa8")
    axc.plot([12], [HORIZON * (math.sqrt(12000) + math.sqrt(1792))], marker="o", ms=7, color="#7c2d12")
    axc.annotate(
        "5 km → 298", (5, 298), xytext=(2.6, 120), fontsize=7.6, color="#164a80",
        arrowprops=dict(arrowstyle="->", color="#1f5fa8", lw=1.0),
    )
    axc.annotate(
        "12 km → 627", (12, 627), xytext=(5.9, 755), fontsize=7.6, color="#7c2d12",
        arrowprops=dict(arrowstyle="->", color="#7c2d12", lw=1.0),
    )
    axc.set_xlim(0, 15)
    axc.set_ylim(0, 880)
    axc.grid(alpha=0.25)
    axc.set_xlabel("balloon altitude, km", fontsize=8.4)
    axc.set_ylabel("reach of one hop, km", fontsize=8.4)
    axc.tick_params(labelsize=7.6)
    axc.legend(fontsize=7.2, loc="upper left", framealpha=0.93)
    for spine in ("top", "right"):
        axc.spines[spine].set_visible(False)
    axc.set_title(
        "C · Reach = 4.12·(√h₁+√h₂)\nreal km over real ground",
        fontsize=10, loc="left", fontweight="bold", color=INK,
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT, facecolor=PAPER)
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
