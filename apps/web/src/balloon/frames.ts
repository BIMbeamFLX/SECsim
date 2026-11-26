/**
 * The two coordinate frames, and the bridge between them.
 *
 * The balloon arc spans both of the game's worlds and they do not share a coordinate system:
 *
 * - **The real globe** — WGS84 throughout. The intro flies over the actual island, `data/` holds
 *   the real 1 arc-second SRTM, and every figure in `docs/BALLOON-MESH.md` is measured here
 *   (Pico Ruivo 1862 m, the 9.26 km control zone, 967 km to Lisbon). A balloon 300 km offshore is
 *   over water the game has no geometry for, and the honest representation is the real globe.
 *
 * - **The game island** — a cut-and-splice collage of 1:1 patches, deliberately compact, ~174 km²
 *   against real Madeira's ~741 km². Funchal bay is offset 0/0 and bit-identical to real; every
 *   other patch is moved. The offsets live in `tools/bake/collage/layout.py` and are *not* a uniform
 *   scale, so distances and bearings change, not just positions.
 *
 * Measured from the patch rectangles: Pico do Arieiro is **10.24 km** from Funchal centre in the real
 * frame and **6.76 km** in the game frame. For a hop budget that difference is the whole answer, so
 * a hop with both ends on the island must be computed in the game frame, and a hop past the coast in
 * the real one. See `docs/BALLOON-FRAMES.md`.
 *
 * Pure: no three.js, no DOM. Tested in node.
 */

/** Which world a position is meaningful in. */
export type Frame = 'game' | 'global';

/**
 * The bay frame origin, matching `tools/bake/collage/layout.py` `ORIGIN` and
 * `public/world/meta.json`. x is east, z is south, metres.
 */
export const ORIGIN = { lon: -16.915, lat: 32.657 } as const;

/** Metres per degree of latitude, and of longitude at the origin. Matches `tools/bake/geo.py`. */
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320;
const KX = Math.cos((ORIGIN.lat * Math.PI) / 180) * M_PER_DEG_LON;

/** A local position in metres: x east, z south, about ORIGIN. */
export interface Local {
  x: number;
  z: number;
}

/** Project lon/lat degrees to local metres about ORIGIN. Same convention as `tools/bake/geo.py`. */
export function toLocal(lon: number, lat: number): Local {
  return { x: (lon - ORIGIN.lon) * KX, z: -(lat - ORIGIN.lat) * M_PER_DEG_LAT };
}

/** Invert `toLocal`. */
export function toLonLat(x: number, z: number): { lon: number; lat: number } {
  return { lon: x / KX + ORIGIN.lon, lat: -z / M_PER_DEG_LAT + ORIGIN.lat };
}

/**
 * Per-patch offsets from the real frame to the game frame, metres.
 *
 * Read from `PATCHES` in `tools/bake/collage/layout.py` as (real centre - game centre). The bake
 * rounds them to its 25 m cell, so treat these as the design offsets, not surveyed values. Funchal
 * is absent on purpose: it is fixed at 0/0.
 *
 * The client must not re-derive these. If they change, they change in `layout.py` and this table
 * follows; a mismatch shows up as a patch in the wrong place.
 */
export const PATCH_OFFSETS: Readonly<Record<string, Local>> = {
  /** Arieiro, Ruivo and the PR1 ridge. Moved 3.6 km north, not east. */
  summit: { x: 0, z: 3600 },
  /** The aerodrome, moved 5.9 km west and 3.2 km south. */
  airport: { x: -5875, z: 3225 },
  machico: { x: -5875, z: 3225 },
  sao_lourenco: { x: -8200, z: 3225 },
  penha_de_aguia: { x: -2850, z: 8800 },
  santana: { x: -1650, z: 9350 },
  sao_vicente: { x: 6850, z: 8000 },
  paul_da_serra: { x: 9900, z: 6050 },
  rabacal: { x: 10600, z: 6100 },
  porto_moniz: { x: 11700, z: 15350 },
  ponta_pargo: { x: 19100, z: 12250 },
  camara_de_lobos: { x: 1900, z: -200 },
  cabo_girao: { x: 2300, z: -1200 },
  garajau: { x: -2150, z: -200 },
  /** Funchal bay is bit-identical to the real frame; listed so callers can name it. */
  funchal_bay: { x: 0, z: 0 },
};

/** A patch name that exists in the bake layout. */
export type PatchName = keyof typeof PATCH_OFFSETS;

/** Real-frame local metres to game-frame local metres for a named patch. */
export function toGame(local: Local, patch: PatchName): Local {
  const offset = PATCH_OFFSETS[patch];
  return { x: local.x + offset.x, z: local.z + offset.z };
}

/** Game-frame local metres back to the real frame, for drawing the balloon on a globe. */
export function toReal(local: Local, patch: PatchName): Local {
  const offset = PATCH_OFFSETS[patch];
  return { x: local.x - offset.x, z: local.z - offset.z };
}

/** Lon/lat on the real globe to a game-frame local position in a patch. */
export function lonLatToGame(lon: number, lat: number, patch: PatchName): Local {
  return toGame(toLocal(lon, lat), patch);
}

/** A game-frame local position back to real lon/lat. */
export function gameToLonLat(local: Local, patch: PatchName): { lon: number; lat: number } {
  const real = toReal(local, patch);
  return toLonLat(real.x, real.z);
}

/**
 * Measured positions of the two summits in the GAME frame, metres.
 *
 * These are not lat/lon: they are read off the composed game-frame heightfield at the highest node
 * of the summit patch, after the bake's `fix_summits` has lifted Terrarium's flattened peaks to OSM
 * elevation. Ruivo reads 1861.3 m here and Arieiro 1815.9 m, within a metre of their OSM heights.
 *
 * Use these for anything that has to stand on the summit in the game. Translating the real lat/lon
 * through the patch offset gets you within ~85 m, which on a 1:1 ridge is the difference between the
 * top and a slope.
 */
export const GAME_SUMMITS = {
  ruivo: { x: -2625, z: -7675, heightM: 1861.3 },
  arieiro: { x: -1225, z: -5075, heightM: 1815.9 },
} as const;

/** Straight-line distance between two local positions, metres. */
export function distanceM(a: Local, b: Local): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Radius past which the game island is no longer drawn, metres.
 *
 * The collage is about 174 km², so its furthest point from the bay is well inside 30 km. Past that
 * the balloon is over water the game has no geometry for and only the real globe makes sense.
 */
export const GLOBAL_RADIUS_M = 30_000;

/**
 * Which frame a balloon should be drawn in, given how far it has drifted from the launch site.
 *
 * The transition is a distance, not a mode the player picks: the balloon drifts outward, so it
 * crosses over whether anyone wants it to. Below the radius the collage must be drawn, because that
 * is the island the player knows; beyond it, real coordinates are the only meaningful ones.
 */
export function frameAt(distanceFromLaunchM: number): Frame {
  return distanceFromLaunchM > GLOBAL_RADIUS_M ? 'global' : 'game';
}

/**
 * Altitude bands are not the switch. Stated explicitly because it is tempting to switch on
 * altitude instead, and wrong: a balloon at 12 km still directly above Funchal belongs to the game
 * frame, and one at 2 km over the Atlantic 200 km out does not.
 */
export function frameIsAltitudeBased(): false {
  return false;
}
