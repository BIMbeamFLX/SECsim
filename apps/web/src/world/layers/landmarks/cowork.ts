/**
 * The coworking space (place 2, fictional): an old town house of four storeys with the SEC gate,
 * a double-height hall for talks and Demo Day, and a covered courtyard with calçada, plants,
 * string lights, long tables and the grill. The table tennis table comes from the props layer.
 */
import type { Vec2 } from '../../format';
import { facade, hipRoof, type Detail, type Palette } from './facade';
import { longTable, plant, stringLights, type GroundAt } from './furniture';
import { frameBox, frameOf, framePoint, hash01, type MeshBuilder, type V3 } from './geometry';
import { paveCowork } from './coworkCalcada';
import { gallery, passageTiles, portal } from './coworkPortal';
import { SIGN_UV } from './signs';
import { COWORK, rectRing, type Rect } from './sites';
import { coffeeMachine, ledgerPress } from './coffeeWorkshop';

const HOUSE: Palette = {
  wall: 0xf8e8cc,
  // The shared stone map is warm brown. Cool it towards volcanic grey.
  stone: 0x809fda,
  shutter: 0x2f6b4a,
  door: 0x5a3a22,
  railing: 0x1f2422,
  roof: 0xb4553a,
  glass: 0x2a3640,
  lit: [0xffc477, 0xffd9a0, 0x7fe9ff, 0xff7adf, 0xffb35c],
};

const HALL: Palette = {
  ...HOUSE,
  wall: 0xf1e7d2,
  shutter: 0,
  lit: [0xffd08a, 0x8ff0ff],
};

const BULBS = [0xffd38a, 0xffb86b, 0xfff0c8] as const;

/** Ground floor level of the house and the hall, from the ground at the courtyard side. */
export function coworkLevels(groundAt: GroundAt): { house: number[]; hall: number[] } {
  const houseFloor = groundAt(159.25, 742.2);
  const hallFloor = groundAt(147.8, 736);
  const house = [houseFloor];
  for (let i = 0; i < COWORK.floors; i += 1) {
    house.push(house[i] + (i === 0 ? COWORK.groundFloorM : COWORK.upperFloorM));
  }
  return { house, hall: [hallFloor, hallFloor + COWORK.hallHeightM] };
}

function lowest(ring: readonly Vec2[], groundAt: GroundAt): number {
  let low = Infinity;
  for (const [x, z] of ring) low = Math.min(low, groundAt(x, z));
  return low - 1.2;
}

function centreOf(r: Rect): Vec2 {
  return [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
}

/** The four storeys over the whole house and the gate through the ground floor. */
function house(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const levels = coworkLevels(groundAt).house;
  const floor = levels[0];
  const gateTop = floor + 3.5;
  const whole: Rect = { x0: COWORK.houseWest.x0, x1: COWORK.houseEast.x1, z0: 743, z1: 755 };
  const bottom = lowest(rectRing(whole), groundAt);
  const inside = centreOf(whole);
  const gate0 = COWORK.houseWest.x1;
  const gate1 = COWORK.houseEast.x0;
  const common = { bottom, levels, palette: HOUSE, detail, groundAt };
  // South front, towards the sea: the gate, raised windows over a high basalt base.
  const south = frameOf([whole.x0, whole.z1], [whole.x1, whole.z1], inside);
  facade(b, {
    ...common,
    frame: south,
    ground: 'windows',
    balconies: 0.45,
    litShare: 0.6,
    openings: [{ s0: gate0 - whole.x0, s1: gate1 - whole.x0, y1: gateTop }],
  });
  // Courtyard side.
  const north = frameOf([whole.x1, whole.z0], [whole.x0, whole.z0], inside);
  facade(b, {
    ...common,
    frame: north,
    ground: 'doors',
    balconies: 0.3,
    litShare: 0.65,
    openings: [{ s0: whole.x1 - gate1, s1: whole.x1 - gate0, y1: gateTop }],
  });
  const east = frameOf([whole.x1, whole.z1], [whole.x1, whole.z0], inside);
  facade(b, { ...common, frame: east, ground: 'windows', litShare: 0.5, bayM: 3 });
  // West side: a fire wall behind the hall.
  const west = frameOf([whole.x0, whole.z0], [whole.x0, whole.z1], inside);
  facade(b, { ...common, frame: west, ground: 'blank', blank: [[0, 99]], pilasters: false });
  // Gate passage: side walls and ceiling.
  for (const [x, into] of [
    [gate0, gate0 - 4],
    [gate1, gate1 + 4],
  ] as const) {
    const frame = frameOf([x, whole.z0], [x, whole.z1], [into, 749]);
    facade(b, {
      ...common,
      frame,
      levels: [floor, gateTop],
      ground: 'blank',
      pilasters: false,
    });
    if (detail !== 'far') passageTiles(b, frame, groundAt);
    if (detail !== 'far' && x === gate1) {
      const y = floor + 1.25;
      b.decal('sign', [
        framePoint(frame, 2.2, y, 0.12), framePoint(frame, 5.4, y, 0.12),
        framePoint(frame, 5.4, y + 1.76, 0.12), framePoint(frame, 2.2, y + 1.76, 0.12),
      ], SIGN_UV.pingPong, 0xffffff);
    }
  }
  b.quad('wall', [gate0, gateTop, whole.z0], [gate1, gateTop, whole.z0],
    [gate1, gateTop, whole.z1], [gate0, gateTop, whole.z1], 0xd9cbb6);
  hipRoof(b, rectRing(whole), levels[levels.length - 1], 0.55, 0.55, HOUSE.roof);
  if (detail === 'far') {
    rooftopSign(b, levels[levels.length - 1], detail);
    return;
  }
  gallery(b, south, (gate0 + gate1) / 2 - whole.x0, levels);
  gate(b, south, gate0 - whole.x0, gate1 - whole.x0, groundAt, gateTop, true);
  gate(b, north, whole.x1 - gate1, whole.x1 - gate0, groundAt, gateTop, false);
  rooftopSign(b, levels[levels.length - 1], detail);
}

/** Basalt surround of the gate, opened green wings and the SEC sign over the south gate. */
function gate(
  b: MeshBuilder,
  f: ReturnType<typeof frameOf>,
  s0: number,
  s1: number,
  groundAt: GroundAt,
  top: number,
  sign: boolean,
): void {
  portal(b, f, s0, s1, top, sign, groundAt);
  if (!sign) return;
  const y0 = top + 0.5;
  const y1 = y0 + 0.75;
  const a = framePoint(f, s0 - 0.3, y0, 0.3);
  const c = framePoint(f, s1 + 0.3, y1, 0.3);
  frameBox(b, f, 'paint', s0 - 0.38, s1 + 0.38, y0 - 0.08, y1 + 0.08, 0.05, 0.28, 0x151515);
  b.decal('sign', [a, framePoint(f, s1 + 0.3, y0, 0.3), c, framePoint(f, s0 - 0.3, y1, 0.3)],
    SIGN_UV.secWide, 0xffffff);
  frameBox(b, f, 'paint', s0 - 0.5, s1 + 0.5, y1 + 0.08, y1 + 0.23, 0, 0.4, 0x625f57);
}

/** Big SEC sign on the roof facing the bay, with two antennas: the old house went online. */
function rooftopSign(b: MeshBuilder, eave: number, detail: Detail): void {
  const z = 749.6;
  const x0 = 155.2;
  const x1 = 163.4;
  // The hip roof (pitch 0.55, 13.1 m deep with its overhang) peaks 3.6 m over the eave; the
  // plate stands just south of the ridge and clears it, so the bay sees all of it.
  const y0 = eave + 3.75;
  const y1 = y0 + 2.3;
  b.decal('sign', [[x0, y0, z + 0.06], [x1, y0, z + 0.06], [x1, y1, z + 0.06], [x0, y1, z + 0.06]],
    SIGN_UV.sec, 0xffffff);
  b.aabox('paint', x0 - 0.1, y0 - 0.1, z - 0.1, x1 - x0 + 0.2, y1 - y0 + 0.2, 0.15, 0x1a1a1a);
  for (const x of [x0 + 0.6, x1 - 0.8]) b.aabox('paint', x, eave, z - 0.05, 0.2, y0 - eave, 0.2,
    0x1a1a1a);
  if (detail === 'far') return;
  // Mesh radio masts on the ridge: the cohort's first nodes.
  for (const [x, h] of [
    [151.5, 4.2],
    [168.5, 3.4],
  ] as const) {
    b.prism('paint', x, eave + 1.5, 749, 0.05, h, 5, 0x2a2a2a, false);
    b.blob('glow', x, eave + 1.5 + h + 0.05, 749, 0.07, 0.07, 0.07, 0xff5a3c);
  }
  b.cone('paint', 170.5, eave + 1.8, 751.5, 0.55, 0.25, 8, [0xdddddd], true);
}

/** The double-height hall with its tall windows. */
function hall(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const r = COWORK.hall;
  const levels = coworkLevels(groundAt).hall;
  const bottom = lowest(rectRing(r), groundAt);
  const inside = centreOf(r);
  const common = {
    bottom,
    levels,
    palette: HALL,
    detail,
    groundAt,
    ground: 'tall' as const,
    bayM: 4.2,
    windowM: 1.4,
    litShare: 0.85,
  };
  facade(b, { ...common, frame: frameOf([r.x0, r.z0], [r.x0, r.z1], inside) });
  facade(b, { ...common, frame: frameOf([r.x0, r.z1], [r.x1, r.z1], inside) });
  facade(b, { ...common, frame: frameOf([r.x1, r.z0], [r.x0, r.z0], inside) });
  // Courtyard side up to the house; the rest of this wall stands inside the house.
  facade(b, {
    ...common,
    frame: frameOf([r.x1, COWORK.houseWest.z0], [r.x1, r.z0], inside),
    bayM: 3.4,
  });
  const eave = levels[1];
  hipRoof(b, rectRing(r), eave + 0.5, 0.3, 0.45, HOUSE.roof);
  // Parapet band so the low roof sits on a clear cornice.
  if (detail === 'far') return;
  const f = frameOf([r.x1, COWORK.houseWest.z0], [r.x1, r.z0], inside);
  const y0 = levels[0] + COWORK.hallHeightM - 1.6;
  frameBox(b, f, 'paint', 1.2, 12.8, y0 - 0.05, y0 + 0.75, 0.05, 0.12, 0x151515);
  b.decal('sign', [
    framePoint(f, 1.3, y0, 0.13),
    framePoint(f, 12.7, y0, 0.13),
    framePoint(f, 12.7, y0 + 0.7, 0.13),
    framePoint(f, 1.3, y0 + 0.7, 0.13),
  ], SIGN_UV.talks, 0xffffff);
}

/** Courtyard: calçada, pergola, plants, tables, grill and string lights. */
function courtyard(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  if (detail !== 'far') paveCowork(b, groundAt, detail === 'full');
  pergola(b, groundAt, detail);
  if (detail === 'far') return;
  const { x0, x1, z0, z1 } = COWORK.pergola;
  longTable(b, 152, 160, 734.6, groundAt, detail);
  longTable(b, 152, 160, 738.6, groundAt, detail);
  const tableTop = (z: number) => Math.max(groundAt(152, z), groundAt(160, z)) + 0.78;
  coffeeMachine(b, 154.8, tableTop(734.6), 734.6);
  ledgerPress(b, 155.2, tableTop(738.6), 738.6);
  grill(b, groundAt);
  const plants: [number, number, number, number | null][] = [
    [148.3, 730.6, 1.1, 0xd23c8c],
    [148.3, 733.8, 0.9, null],
    [148.3, 737.2, 1.2, 0xe06a2c],
    [163.2, 742.0, 1.0, 0xd23c8c],
    [166.8, 742.0, 1.3, null],
    [169.2, 724.9, 1.2, 0xd23c8c],
    [178.0, 734.6, 1.1, null],
  ];
  for (const [x, z, size, flower] of plants) {
    plant(b, x, z, groundAt, size, 0x3f7a3a, flower, detail);
  }
  // Light strings: across the pergola and from it to the convent wall over the open corner.
  const top = pergolaTop(groundAt) - 0.15;
  const strands: [V3, V3][] = [
    [[x0 + 0.3, top, z0 + 3], [x1 - 0.3, top, z0 + 3]],
    [[x0 + 0.3, top, z1 - 3], [x1 - 0.3, top, z1 - 3]],
    [[x1, top, z0 + 0.4], [176.3, top + 1.2, 723.6]],
    [[x1, top, z0 + 4.5], [178.9, top + 1.2, 730.5]],
    [[x1, top, z0 + 8.5], [180.2, top + 1.2, 735.8]],
    [[x1, top, z1 - 0.4], [175.6, top + 1.0, 741.6]],
  ];
  const spacing = detail === 'full' ? 0.65 : 1.3;
  for (const [from, to] of strands) stringLights(b, from, to, 0.7, spacing, BULBS, detail);
}

/** Height of the pergola beams: above the highest ground under it. */
export function pergolaTop(groundAt: GroundAt): number {
  const { x0, x1, z0, z1 } = COWORK.pergola;
  let high = -Infinity;
  for (let x = x0; x <= x1; x += 2) {
    for (let z = z0; z <= z1; z += 2) high = Math.max(high, groundAt(x, z));
  }
  return high + 3.3;
}

// Keep the approach from the long tables to the drum grill clear and the
// south-west post outside the stone hood of the second barbecue.
export function pergolaPosts(): Vec2[] {
  const { x0, x1, z0, z1 } = COWORK.pergola;
  const east = [x0 + ((x1 - x0) * 2) / 3, x1 - 0.35];
  return [
    ...[x0 + 0.15, 151.5, ...east].map((x): Vec2 => [x, z0 + 0.15]),
    ...[151.0, 155.5, ...east].map((x): Vec2 => [x, z1 - 0.35]),
  ];
}

/** Timber pergola with slats and climbing plants. */
function pergola(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const { x0, x1, z0, z1 } = COWORK.pergola;
  const top = pergolaTop(groundAt);
  const wood = 0x8b5e3c;
  const dark = 0x6d4528;
  if (detail === 'far') {
    b.aabox('paint', x0, top - 0.2, z0, x1 - x0, 0.25, z1 - z0, 0x6f8f4a);
    return;
  }
  for (const [x, z] of pergolaPosts()) {
    const y = groundAt(x + 0.1, z + 0.1) - 0.2;
    b.aabox('paint', x, y, z, 0.22, top - y, 0.22, wood);
  }
  for (const z of [z0 + 0.15, (z0 + z1) / 2, z1 - 0.35]) {
    b.aabox('paint', x0, top - 0.32, z, x1 - x0, 0.32, 0.2, dark);
  }
  const slatStep = detail === 'full' ? 0.75 : 1.5;
  for (let x = x0 + 0.2; x < x1; x += slatStep) {
    b.aabox('paint', x, top, z0, 0.08, 0.16, z1 - z0, wood);
  }
  // Funchal's quinta verandas carry bougainvillea over the beams. Keep the
  // growth on the wood, out of the radio and the solar panel on the NE corner.
  for (const [x, z] of pergolaPosts()) {
    if (x > 165 && z < 731) continue;
    const length = Math.min(3.5, x1 - x - 0.1);
    const sign = length < 1 ? -1 : 1;
    const count = detail === 'full' ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const px = x + 0.1 + (sign * Math.max(0, t - 0.3) * 4.5);
      const py = top + 0.04 - Math.max(0, 0.36 - t) * 3.5 + 0.15 * hash01(i, x, z);
      const pz = z + 0.1 + (hash01(i, x) - 0.5) * 0.34;
      const r = 0.34 + hash01(i, z) * 0.34;
      const leaf = hash01(i, x, z) < 0.5 ? 0x407343 : 0x66883b;
      if (detail === 'full') b.ball('paint', px, py, pz, r, r * 0.72, r, leaf);
      else b.blob('paint', px, py, pz, r, r * 0.76, r, leaf);
      for (let j = 0; j < (detail === 'full' ? 4 : 2); j++) {
        const angle = Math.PI * (hash01(i, x, j) + j);
        const tint = hash01(i, z, j) < 0.55 ? 0xbe215f : 0xf04d93;
        b.blob('paint', px + Math.cos(angle) * r * 0.73, py - r * hash01(i, j) * 0.6,
          pz + Math.sin(angle) * r * 0.73, 0.17, 0.24, 0.16, tint);
      }
    }
  }
}

/** Basalt barbecue against the house wall, with a hood and a chimney up the facade. */
function grill(b: MeshBuilder, groundAt: GroundAt): void {
  const x = 148.4;
  const z = 741.4;
  const y = groundAt(x + 1, z + 0.6);
  const stone = HOUSE.stone;
  b.aabox('stone', x, y - 0.2, z, 2.2, 1.05, 1.4, stone);
  b.aabox('paint', x + 0.15, y + 0.85, z + 0.15, 1.9, 0.04, 1.1, 0x121212);
  b.blob('glow', x + 0.7, y + 0.88, z + 0.7, 0.35, 0.05, 0.3, 0xff6a2a);
  b.blob('glow', x + 1.4, y + 0.88, z + 0.6, 0.3, 0.05, 0.3, 0xff8a3a);
  b.box('stone', [x - 0.1, y + 2.0, z - 0.05], [2.4, 0, 0], [0, 0.5, 0], [0, 0, 1.6], stone);
  b.aabox('stone', x + 0.75, y + 2.5, z + 1.0, 0.7, 4.5, 0.6, stone);
  for (const px of [x + 0.05, x + 2.0]) b.aabox('stone', px, y + 0.85, z + 0.05, 0.15, 1.2, 0.15,
    stone);
}

/** Build the coworking at one detail level into b. */
export function buildCowork(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  house(b, groundAt, detail);
  hall(b, groundAt, detail);
  courtyard(b, groundAt, detail);
  if (detail === 'far') return;
  // Slender cypresses in terracotta tubs stand clear of the scooter lane.
  for (const x of [156.1, 162.4]) {
    const z = 756.3;
    const y = groundAt(x, z);
    b.prism('paint', x, y - 0.16, z, 0.38, 0.63, 9, 0xb15634);
    b.prism('paint', x, y + 0.41, z, 0.42, 0.11, 9, 0xd37a48);
    b.prism('paint', x, y + 0.52, z, 0.36, 0.01, 9, 0x583c2e);
    b.prism('paint', x, y + 0.53, z, 0.07, 0.57, 6, 0x764d3a);
    b.ball('paint', x, y + 1.49, z, 0.45, 0.76, 0.45, 0x255739);
    b.ball('paint', x, y + 2.18, z, 0.35, 0.86, 0.36, 0x366641);
    b.cone('paint', x, y + 2.62, z, 0.3, 0.8, 7, [0x366641, 0x457442], false);
  }
}
