# Two coordinate frames: the real globe and the game island

The balloon arc spans both of the game's worlds, and they do not share a coordinate system. This
note states the difference, gives the measured numbers, and says which frame each calculation must
run in.

## The two frames

**Real frame — WGS84, 1:1 throughout.** The intro flies over the actual island, and `data/` carries
the real 1 arc-second SRTM at 62.2 m/px. Every figure in `docs/BALLOON-MESH.md` — Pico Ruivo 1862 m,
the 9.26 km control zone, 967 km to Lisbon — is measured in this frame, because that is the frame
the balloon leaves into.

**Game frame — the collage.** Playable Madeira is a cut-and-splice of 1:1 patches, offset so the
island is compact. `tools/bake/collage/layout.py` holds the offsets; `tools/bake/geo.py`
`Projection` converts between metres and degrees about `ORIGIN = (-16.915, 32.657)`.

Funchal bay is offset **0/0** and bit-identical to real. Every other patch is moved:

| Patch | Real centre (x, z) m | Game centre (x, z) m | Offset (dx, dz) m |
|---|---|---|---|
| Funchal bay | (0, 0) | (0, 0) | 0, 0 — fixed |
| Summit (Arieiro, Ruivo) | (−2100, −10025) | (−2100, −6425) | **0, +3600** |
| Airport | (13175, −4525) | (7300, −1300) | **−5875, +3225** |
| Paúl da Serra | (−16150, −10175) | (−7200, −5100) | +8950, +5075 |
| Porto Moniz | (−23900, −22900) | (−12200, −8050) | +11700, +14850 |

## Why this is load-bearing for the mesh

The offsets are not a uniform scale, so **distances and bearings change**, not just positions.
Measured from real lat/lon through the patch offsets:

- **Pico Ruivo to Funchal: 12.61 km in the real frame, 9.17 km in the game frame.**
- **Pico do Arieiro to Funchal: 9.85 km real, 6.36 km in game.**
- The summit patch moved north by 3.6 km and not at all east, so the ridge sits **more directly
  above Funchal** in the game than in reality.
- **The aerodrome to Funchal: 13.23 km real, 6.60 km in game** — the airport is half as far from the
  city as it is in life, which changes every hop that touches it.

An earlier version of this note quoted 10.24 → 6.76 km. That was the distance between *patch
rectangle centres*, not between Arieiro and Funchal, and it was wrong. The figures above are
computed from the places themselves.

For a walking game this is invisible. For a mesh it is not: hop distances decide which hops close,
so a hop computed on real coordinates is simply the wrong hop for the island the player is standing
on. The collage is also about **174 km²** against real Madeira's ~741 km² — roughly a quarter of the
area — so every ground-ground distance inside the island is compressed.

**Rule: any hop with both ends on the island must be computed in the game frame.** `sites.ts`
currently carries real lat/lon with real terrain coverage, which is correct for the global layer and
needs the game-frame bridge for the local one.

## The global network is the opposite case

Past the coastline the collage stops existing. A balloon at 12 km float, 300 km out, is over water
that the game has no geometry for, and the honest representation there is the real globe with real
GIS: real coastlines, real distances, real airspace. Which is what the hop-reach map already draws on
Natural Earth.

So the two layers are:

- **Local mesh** (island, weeks 4–5): game frame, collage geometry, the player's map.
- **Global mesh** (week 6 finale): real frame, real GIS, the globe.

## The handover

The balloon drifts outward, so the transition is not a mode the player picks — it is a distance.

- **On the pad to ~1 km**: game frame. The player is watching an object on a hillside.
- **~1 to ~30 km**: ambiguous. The island is still on screen, the balloon is above it, and both
  frames overlap. The collage must be drawn, because that is the island the player knows.
- **Beyond ~30 km**: real frame. The game island is a speck or off-screen; the balloon's position is
  only meaningful in real coordinates.

The game already owns exactly this transition, run the other way: the intro flies the **real**
island and switches to the **collage** in the banking turn (`docs/WORLD-COLLAGE.md`). The balloon
finale is the same cut in reverse — collage out to real globe — and it should reuse that machinery
rather than invent a second one.

Recommended shape: one `Frame` value carried on the balloon (`'game' | 'global'`) with the switch at a
declared radius, and a single `toGlobe(gameX, gameZ)` that applies the patch offset before
projecting. The patch offsets are already baked in `layout.py`; the client should not reimplement
them.

## What must not happen

- Do not place a summit mast at real lat/lon inside the game frame. It lands 3.6 km off the ridge.
- Do not compute an island hop with real haversines. The airport is 5.9 km from where the game thinks
  it is.
- Do not scale the collage to fit a global map. It is deliberately not to scale, and stretching it
  would undo the layout Felix accepted.

## Honest status

The patch offsets above are read from `layout.py`'s `PATCHES`, and the distances are computed from
those rectangles, not measured in the running game. The `Frame` switch radius is a proposal, not a
decision — it needs a look at the real draw distances before it is fixed.
