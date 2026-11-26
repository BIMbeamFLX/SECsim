"""Dense terrain viewshed over the game's own heightmap, 4/3-earth curvature.

Rays are cast at 0.05 deg spacing (>7200 azimuths), which keeps the sample spacing below one
pixel out to ~70 km, so the mask is filled rather than streaked. Curvature uses K = 4/3, the
standard radio-refraction model.

Reads data/madeira_height.png, the same 1 arc-second SRTM the game renders, so the maps show
the terrain the player actually stands on rather than a basemap from somewhere else.

    python3 tools/balloon-maps/viewshed.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]

LON0, LON1 = -17.3, -16.62
LAT0, LAT1 = 32.6, 32.9
PIX_M = 62.2
K = 4.0 / 3.0
R_E = 6371000.0
LAT_MID = 0.5 * (LAT0 + LAT1)
M_PER_DEG_LAT = 111320.0
M_PER_DEG_LON = M_PER_DEG_LAT * np.cos(np.radians(LAT_MID))


def load_dem() -> np.ndarray:
    """Heightfield in metres, decoded from the packed PNG the game loads.

    The heightmap stores height as (R*256 + G)/20 - 200, which is 0.05 m resolution over
    -200..+3074 m: enough for Madeira's 1862 m summit with room to spare.
    """
    image = Image.open(ROOT / "data" / "madeira_height.png").convert("RGB")
    rgb = np.asarray(image).astype(np.float64)
    return (rgb[:, :, 0] * 256 + rgb[:, :, 1]) / 20.0 - 200.0


h = load_dem()
NY, NX = h.shape
H = np.where(h <= 0.5, 0.0, h)


def to_rc(lat, lon):
    x = (lon - LON0) / (LON1 - LON0) * (NX - 1)
    y = (LAT1 - lat) / (LAT1 - LAT0) * (NY - 1)
    return int(round(y)), int(round(x))


def to_ll(y, x):
    return (LAT1 - y / (NY - 1) * (LAT1 - LAT0), LON0 + x / (NX - 1) * (LON1 - LON0))


AZ_N = 7200
_az = np.linspace(0, 2 * np.pi, AZ_N, endpoint=False)
_dy = -np.cos(_az)          # north is -y in image coords
_dx = np.sin(_az)


def viewshed(lat, lon, r_max_km=120.0):
    """Boolean mask of every pixel visible from a point, over terrain and earth curvature."""
    y0, x0 = to_rc(lat, lon)
    h0 = H[y0, x0]
    out = np.zeros((NY, NX), dtype=bool)
    out[y0, x0] = True
    maxang = np.full(AZ_N, -np.inf)
    step = PIX_M
    n = int(r_max_km * 1000.0 / step) + 1
    rr = np.arange(1, n + 1) * step
    curv = rr * rr / (2 * K * R_E)
    for i in range(n):
        d = rr[i]
        ys = np.rint(y0 + d * _dy / PIX_M).astype(np.int32)
        xs = np.rint(x0 + d * _dx / PIX_M).astype(np.int32)
        ok = (ys >= 0) & (ys < NY) & (xs >= 0) & (xs < NX)
        if not ok.any():
            continue
        idx = np.flatnonzero(ok)
        ang = (H[ys[idx], xs[idx]] - curv[i] - h0) / d
        vis = ang > maxang[idx]
        if vis.any():
            j = idx[vis]
            maxang[j] = ang[vis]
            out[ys[j], xs[j]] = True
    return out


SITES = {
    "Arieiro":   (32.7355733, -16.9286501, 1818),
    "Ruivo":     (32.7585, -16.9422, 1862),
    "Poiso":     (32.7167, -16.9000, 1400),
    "BicaCana":  (32.7547, -17.0575, 1620),
    "PaulSerra": (32.7500, -17.1300, 1500),
    "Harbour":   (32.6455, -16.9103, 3),
}

POI = {
    "Funchal":      (32.6482, -16.9082),
    "Airport":      (32.6947, -16.7781),
    "Machico":      (32.7167, -16.7667),
    "Santana":      (32.8000, -16.8833),
    "Porto Moniz":  (32.8667, -17.1667),
    "SaoVicente":   (32.8000, -17.0500),
    "PontaSolar":   (32.6833, -17.1000),
    "Calheta":      (32.7167, -17.1833),
    "RibeiraBrava": (32.6667, -17.0667),
    "CamaraLobos":  (32.6500, -16.9833),
}

if __name__ == "__main__":
    land = H > 0.5
    print(f"DEM {NX}x{NY} px, {PIX_M:.1f} m/px, {H.min():.0f}..{H.max():.0f} m")
    for name, (la, lo, el) in SITES.items():
        m = viewshed(la, lo)
        row = []
        for pn, (pla, plo) in POI.items():
            y, x = to_rc(pla, plo)
            row.append(f"{pn[:9]}:{'Y' if m[y, x] else '.'}")
        print(f"{name:10s} {100 * m.sum() / land.sum():5.1f}% island | " + " ".join(row))
