"""Map 3 — the hop chain, and why boats are load-bearing.

Correct radio-horizon model, 4/3 earth:  r(h) = 4.12 * sqrt(h_m)  km.

A *single link* balloon<->station closes at r_station + r_balloon.
A *relay hop* station A <-> balloon <-> station B closes at
    r_A + 2*r_balloon + r_B
because the balloon must be simultaneously within its own horizon of both
ends, and each end contributes its own horizon. With both ends at sea level
that is 902 km; with Pico Ruivo on one end it is 1080 km.

A boat is therefore a station with h ~= 15 m: it costs 162 km of segment
length compared with a summit mast, but it can be placed anywhere on the
water. That trade is the whole multi-hop mechanic.

    python3 tools/balloon-maps/map-hop-chain.py
"""
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
import matplotlib.patheffects as pe

OUT = Path(__file__).resolve().parents[2] / "docs" / "img" / "balloon"

INK, BAND = "#0b1320", "#0d1522"
PAPER, ORANGE = "#f4ecdb", "#f7931a"
CYAN, AMBER, DIM = "#7fd4e8", "#ffd27a", "#93a7b8"
RED = "#ff6b57"

r = lambda h: 4.12 * np.sqrt(h)
RB = r(12000)          # 451.3 balloon at 12 km float
R_MAST = r(1862)       # 177.8 Pico Ruivo
R_BOAT = r(15)         # 16.0  boat antenna on a cabin roof
R_PICO = r(2351)       # 199.8 Mt Pico, Azores


def hop(ra, rb_=None):
    """Max separation served by ONE balloon between station with horizon ra
    and station with horizon rb_."""
    return ra + 2 * RB + (rb_ if rb_ is not None else 0.0)


print(f"r(12 km balloon) = {RB:.1f} km    r(Ruivo 1862 m) = {R_MAST:.1f}"
      f"    r(boat 15 m) = {R_BOAT:.1f}")
print(f"single link  Ruivo<->balloon      {R_MAST + RB:6.1f} km")
print(f"relay hop    sea  <->balloon<->sea {hop(0):6.1f} km")
print(f"relay hop    Ruivo<->balloon<->sea {hop(R_MAST):6.1f} km")
print(f"relay hop    boat <->balloon<->boat {hop(R_BOAT, R_BOAT):6.1f} km")
print(f"relay hop    Ruivo<->balloon<->boat {hop(R_MAST, R_BOAT):6.1f} km")
print(f"penalty: a boat replaces a sea-level station for {R_BOAT:.0f} km of extra length —"
      f" i.e. it COSTS {R_MAST - R_BOAT:.0f} km against a mast, and buys reach anywhere")
print()

# ---------------- chains, verified before drawing ----------------
CHAINS = [
    dict(name="LISBON", dist=967, boats=[], label="967 km · one balloon · no boat needed"),
    dict(name="AZORES · Faial", dist=1235, boats=[618],
         label="1 235 km · two balloons · boat at 618 km"),
    dict(name="CAPE VERDE · Sal", dist=1881, boats=[618, 1250],
         label="1 881 km · three balloons · boats at 618 / 1250 km"),
]

for ch in CHAINS:
    st = [(0.0, R_MAST, "mast")]
    for b in ch["boats"]:
        st.append((b, R_BOAT, "boat"))
    st.append((ch["dist"], R_BOAT, "dest"))
    print(f"\n{ch['name']}  ({ch['dist']} km)")
    ch_ok = True
    for i in range(len(st) - 1):
        a, ra, ka = st[i]
        b, rb_, kb = st[i + 1]
        gap = b - a
        lim = hop(ra, rb_)
        ok = gap <= lim
        ch_ok &= ok
        print(f"   {ka:5s} {a:6.0f} -> {kb:5s} {b:6.0f}   gap {gap:6.0f} km  limit {lim:6.0f}"
              f"  {'ok' if ok else 'TOO LONG'}")
    ch["ok"] = ch_ok

# no-boat counterfactual for the Azores, to prove the boat is load-bearing
print(f"\nAzores without the boat: 1235 km vs limit {hop(R_MAST):.0f} km -> "
      f"short by {1235 - hop(R_MAST):.0f} km")

# =============================== drawing ===============================
FW, FH = 1600, 1060
fig = plt.figure(figsize=(FW / 100, FH / 100), dpi=100)
fig.patch.set_facecolor(INK)
X0, X1, XMAX = 0.185, 0.955, 2000.0
fx = lambda km: X0 + (km / XMAX) * (X1 - X0)
HALO = [pe.withStroke(linewidth=4.2, foreground=INK)]


def text(x, y, s, color=PAPER, size=10, weight="normal", ha="left", va="center", **kw):
    fig.text(x, y, s, color=color, fontsize=size, weight=weight, ha=ha, va=va,
             path_effects=HALO, **kw)


def arc(xa, xb, y, h, color, lw=2.1, ls="-", alpha=1.0):
    t = np.linspace(0, np.pi, 120)
    fig.add_artist(plt.Line2D(0.5 * (xa + xb) + 0.5 * (xb - xa) * np.cos(t),
                              y + h * np.sin(t), color=color, lw=lw, ls=ls,
                              alpha=alpha, solid_capstyle="round", zorder=3))


def ball(x, y, color):
    fig.patches.append(plt.Circle((x, y), 0.0058, transform=fig.transFigure,
                                  facecolor=color, edgecolor=INK, lw=1.5, zorder=6))


def node(x, y, kind):
    if kind == "mast":
        fig.patches.append(plt.Polygon([[x, y + 0.0105], [x - 0.0082, y - 0.0058],
                                        [x + 0.0082, y - 0.0058]],
                                       transform=fig.transFigure, facecolor=ORANGE,
                                       edgecolor=INK, lw=1.5, zorder=7))
    elif kind == "boat":
        fig.patches.append(plt.Rectangle((x - 0.0065, y - 0.0053), 0.0130, 0.0106,
                                         transform=fig.transFigure, facecolor=CYAN,
                                         edgecolor=INK, lw=1.5, zorder=7))
    else:
        fig.patches.append(plt.Circle((x, y), 0.0070, transform=fig.transFigure,
                                      facecolor="#1b2734", edgecolor=PAPER, lw=1.7, zorder=7))


# axis
AY = 0.108
fig.add_artist(plt.Line2D([X0, X1], [AY, AY], color="#2a3a4d", lw=1.2, zorder=1))
for km in range(0, 2001, 250):
    fig.add_artist(plt.Line2D([fx(km)] * 2, [AY - 0.006, AY + 0.006], color="#2a3a4d", lw=1.2))
    text(fx(km), AY - 0.018, f"{km}", color=DIM, size=8.5, ha="center", va="top")
text(X1, AY - 0.040, "km from Pico Ruivo", color=DIM, size=8.5, ha="right", va="top")

ROWS = [(CHAINS[0], 0.755, 0.105), (CHAINS[1], 0.500, 0.105), (CHAINS[2], 0.245, 0.105)]

# ---- key, in the slot right of the header, before any row is drawn
KX, KY = 0.690, 0.905
text(KX, KY, "KEY", color=DIM, size=8.6, weight="bold", va="top")
fig.patches.append(plt.Polygon([[KX + 0.006, KY - 0.0195], [KX - 0.0022, KY - 0.0358],
                                [KX + 0.0142, KY - 0.0358]],
                               transform=fig.transFigure, facecolor=ORANGE,
                               edgecolor=INK, lw=1.4, zorder=8))
text(KX + 0.020, KY - 0.030, "summit mast (Pico Ruivo, 1862 m)", size=9.2)
fig.patches.append(plt.Rectangle((KX - 0.0005, KY - 0.0635), 0.0130, 0.0106,
                                 transform=fig.transFigure, facecolor=CYAN,
                                 edgecolor=INK, lw=1.4, zorder=8))
text(KX + 0.020, KY - 0.058, "boat station, antenna ≈ 15 m", size=9.2)
fig.patches.append(plt.Circle((KX + 0.006, KY - 0.087), 0.0058, transform=fig.transFigure,
                              facecolor=ORANGE, edgecolor=INK, lw=1.4, zorder=8))
text(KX + 0.020, KY - 0.087, "one balloon relay at 12 km float", size=9.2)
fig.patches.append(plt.Circle((KX + 0.006, KY - 0.116), 0.0070, transform=fig.transFigure,
                              facecolor="#1b2734", edgecolor=PAPER, lw=1.6, zorder=8))
text(KX + 0.020, KY - 0.116, "destination ground end", size=9.2)

for ch, y, h in ROWS:
    text(0.022, y + 0.030, ch["name"], size=14.5, weight="bold", va="bottom")
    text(0.022, y + 0.004, ch["label"], color=DIM, size=9.3, va="bottom")

    st = [(0.0, R_MAST, "mast")] + [(b, R_BOAT, "boat") for b in ch["boats"]] + \
         [(ch["dist"], R_BOAT, "dest")]
    for i in range(len(st) - 1):
        a, ra, ka = st[i]
        b, rb_, kb = st[i + 1]
        gap = b - a
        lim = hop(ra, rb_)
        mid = 0.5 * (a + b)
        if gap <= lim:
            c = ORANGE if ka == "mast" else CYAN
            arc(fx(a), fx(b), y, h, c)
            ball(fx(mid), y + h, c)
        else:
            lim_end = a + lim
            arc(fx(a), fx(lim_end), y, h, RED, ls=(0, (5, 4)))
            fig.add_artist(plt.Line2D([fx(lim_end), fx(b)], [y, y], color=RED, lw=1.5,
                                       ls=(0, (2, 5)), alpha=0.7, zorder=3))
            bx, by = fx(lim_end), y + h * 0.62
            for dx, dy in ((1, 1), (1, -1)):
                fig.add_artist(plt.Line2D([bx - 0.005 * dx, bx + 0.005 * dx],
                                           [by - 0.007 * dy, by + 0.007 * dy],
                                           color=RED, lw=2.6, zorder=9))
            text(fx(lim_end) + 0.012, by, f"stops at {lim:.0f} km", color=RED, size=9)

    for x, kind in [(0.0, "mast")] + [(b, "boat") for b in ch["boats"]] + [(ch["dist"], "dest")]:
        node(fx(x), y, kind)
    text(fx(ch["dist"]) + 0.013, y, f"{ch['dist']:,} km".replace(",", " "),
         size=10.5, weight="bold", va="center")

# counterfactual annotation on the Azores row
y_az = ROWS[1][1]
text(fx(1235) + 0.013, y_az - 0.052,
     "without the boat: 1 235 km against a\n1 080 km limit — short by 155 km",
     color=RED, size=8.7, va="center", linespacing=1.5)

# ---- header
text(0.022, 0.952, "THE HOP CHAIN  ·  BOATS AS THE GROUND ENDS", size=24, weight="bold", va="top")
text(0.022, 0.908,
     "A balloon is a bent pipe: it only relays between two ground stations that can both see it. So N balloons need N+1 ground ends, and where there is\n"
     "no island, a boat is the ground end. Reach per end is 4.12·√h — 451 km from a 12 km balloon, 178 km from Pico Ruivo, 16 km from a boat's cabin roof.",
     color=DIM, size=10, va="top", linespacing=1.75)

# ---- footer trade table
fig.patches.append(plt.Rectangle((0, 0), 1, 96 / FH, transform=fig.transFigure,
                                 facecolor=BAND, edgecolor="none", zorder=0))
ECON = [
    (f"{hop(0):.0f} km", "sea ➜ balloon ➜ sea", "one balloon, no land at either end", CYAN),
    (f"{hop(R_MAST):.0f} km", "Ruivo ➜ balloon ➜ sea", "a summit mast adds its own horizon", ORANGE),
    (f"{hop(R_BOAT, R_BOAT):.0f} km", "boat ➜ balloon ➜ boat", f"the boat's price: {hop(R_MAST, R_BOAT) - hop(R_BOAT, R_BOAT):.0f} km against a mast", AMBER),
    ("anywhere", "boat station", "no summit, no permit, no road — just water", PAPER),
]
for i, (big, mid, small, c) in enumerate(ECON):
    xx = 0.024 + i * 0.242
    text(xx, 0.056, big, color=c, size=16.5, weight="bold")
    text(xx, 0.030, mid, color=PAPER, size=9.4)
    text(xx, 0.010, small, color=DIM, size=8.2)

fig.savefig(OUT / "hop-chain.png", dpi=100, facecolor=INK)
print("\nwrote map_hop_chain.png")
