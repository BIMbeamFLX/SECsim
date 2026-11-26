/**
 * The island has two frames, and mixing them is the easiest way to lie in this game.
 *
 * - The **bay** is 1:1 and does not move: the local frame of `public/world/meta.json`, origin
 *   (lon -16.915, lat 32.657), x east and z south in metres.
 * - Every other **landmark** of the collage is a real 1:1 cut moved by a pure translation, so the
 *   distance between two patches of the game island is SHORTER than the real distance. The island
 *   is compressed on purpose (docs/WORLD-COLLAGE.md, layout v5, about 174 km²).
 *
 * Consequence, and the reason this file exists: a local mesh hop may be measured in the frame it
 * is played in, but a **balloon hop is a real distance**. Compute it in real km (`realDistanceKm`),
 * draw it on the real globe, and never convert it through the game island.
 *
 * `LAYOUT` mirrors `tools/bake/collage/layout.py`. It is duplicated rather than imported because
 * the bake tooling is Python; `tests/frames.test.ts` guards the two against drift for the patches
 * the game actually places.
 */
import { lonLatToLocal, localToLonLat } from './projection';

/** Origin of the bay frame: lon, lat of `public/world/meta.json`. */
export const BAY_ORIGIN = { lon: -16.915, lat: 32.657 } as const;

/** Real-island position of a patch centre, and the game position it moves to (null = stays). */
interface PatchFrame {
  name: string;
  /** Centre in the real-island frame, metres. */
  realCentre: readonly [number, number];
  /** Centre in the game frame, metres; null when the patch is the bay itself and does not move. */
  gameCentre: readonly [number, number] | null;
}

/**
 * The patches whose frame the game code needs. Values from `tools/bake/collage/layout.py`
 * (layout v5); keep them in step with that file.
 */
export const LAYOUT: readonly PatchFrame[] = [
  { name: 'funchal_bay', realCentre: [0, 0], gameCentre: null },
  { name: 'camara_de_lobos', realCentre: [-5600, 500], gameCentre: [-3700, 300] },
  { name: 'cabo_girao', realCentre: [-8400, 50], gameCentre: [-6100, -1150] },
  { name: 'garajau', realCentre: [5950, 1650], gameCentre: [3800, 1450] },
  { name: 'airport', realCentre: [13175, -4525], gameCentre: [7300, -1300] },
  { name: 'machico', realCentre: [13850, -7250], gameCentre: [7975, -4025] },
  { name: 'sao_lourenco', realCentre: [22400, -9100], gameCentre: [14200, -5875] },
  { name: 'penha_de_aguia', realCentre: [7000, -13600], gameCentre: [4150, -4800] },
  { name: 'santana', realCentre: [3150, -16750], gameCentre: [1500, -7400] },
  { name: 'summit', realCentre: [-2100, -10025], gameCentre: [-2100, -6425] },
  { name: 'sao_vicente', realCentre: [-12400, -16450], gameCentre: [-5550, -8450] },
  { name: 'paul_da_serra', realCentre: [-17100, -11150], gameCentre: [-7200, -5100] },
  { name: 'rabacal', realCentre: [-20100, -11400], gameCentre: [-9500, -5300] },
  { name: 'porto_moniz', realCentre: [-23900, -23400], gameCentre: [-12200, -8050] },
  { name: 'ponta_pargo', realCentre: [-32300, -17600], gameCentre: [-13200, -5350] },
];

/** The patch with that name, or undefined. */
export function patchFor(name: string): PatchFrame | undefined {
  return LAYOUT.find((p) => p.name === name);
}

/** Centre of a patch's real cut, in the real-island frame, metres. */
export function bayFramePointFor(name: string): readonly [number, number] {
  const patch = patchFor(name);
  if (!patch) throw new Error(`unknown patch: ${name}`);
  return patch.realCentre;
}

/** A point of a patch's real cut, in real-island metres, moved into the game frame. */
export function realToGame(name: string, x: number, z: number): [number, number] {
  const patch = patchFor(name);
  if (!patch) throw new Error(`unknown patch: ${name}`);
  if (!patch.gameCentre) return [x, z];
  return [x + patch.gameCentre[0] - patch.realCentre[0], z + patch.gameCentre[1] - patch.realCentre[1]];
}

/** A game-frame point of a patch, back to real-island metres. */
export function gameToReal(name: string, x: number, z: number): [number, number] {
  const patch = patchFor(name);
  if (!patch) throw new Error(`unknown patch: ${name}`);
  if (!patch.gameCentre) return [x, z];
  return [x + patch.realCentre[0] - patch.gameCentre[0], z + patch.realCentre[1] - patch.gameCentre[1]];
}

/** Mean compression of the collage, real km per game km; a property of the layout, for the notebook. */
export const REAL_KM_PER_GAME_KM = 1.5;

/** Earth radius, km (IUGG mean). */
export const EARTH_RADIUS_KM = 6371.0088;

/**
 * Great-circle distance between two real positions in km, haversine. This is the only distance a
 * balloon hop may use: the collage compresses the game island and must never enter a radio budget.
 */
export function realDistanceKm(
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const [lonA, latA] = a;
  const [lonB, latB] = b;
  const dLat = ((latB - latA) * Math.PI) / 180;
  const dLon = ((lonB - lonA) * Math.PI) / 180;
  const la1 = (latA * Math.PI) / 180;
  const la2 = (latB * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Real position of a bay-frame point, lon/lat, for a globe renderer that reads only geography. */
export function gamePointToLonLat(x: number, z: number): { lon: number; lat: number } {
  return localToLonLat(BAY_ORIGIN, x, z);
}

/** Bay-frame metres of a real position, for placing something that is measured geographically. */
export function lonLatToBay(lon: number, lat: number): [number, number] {
  return lonLatToLocal(BAY_ORIGIN, lon, lat);
}
