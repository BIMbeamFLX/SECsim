/**
 * Barreirinha (place 5): the bar café and the Igreja do Socorro on their OSM outlines, the
 * Largo do Socorro paved in calçada and the bar terrace with parasols facing the sea.
 */
import { bathingPlatform } from './baths';
import type { Vec2 } from '../../format';
import { centroid, facade, gableRoof, hipRoof, type Detail, type Palette } from './facade';
import {
  bench,
  drape,
  parasolTable,
  rectangle,
  stringLights,
  type GroundAt,
} from './furniture';
import {
  frameBox,
  frameOf,
  framePoint,
  frameQuad,
  type Frame,
  type MeshBuilder,
  type V3,
} from './geometry';
import { SIGN_UV } from './signs';
import { BARREIRINHA } from './sites';

const CHURCH: Palette = {
  wall: 0xf6f3ec,
  stone: 0x393837,
  shutter: 0,
  door: 0x4a2c1a,
  railing: 0x1f2422,
  roof: 0xb4553a,
  glass: 0x2b3440,
  lit: [0xffcf86, 0xffe2a8],
};

const BAR: Palette = {
  wall: 0xf2d897,
  stone: 0x3b3938,
  shutter: 0x9b4938,
  door: 0x6a4024,
  railing: 0x1f2422,
  roof: 0xb24f35,
  glass: 0x2a3640,
  lit: [0xffc070, 0xffd59a, 0xffb060],
};

const CALCADA_WHITE = 0xf3efe6;
const CALCADA_BLACK = 0x46464a;
const BULBS = [0xffd38a, 0xffb86b, 0xfff0c8] as const;
const CANOPIES = [
  [0xf4ebd9, 0xfff7e6],
  [0xe7dbc1, 0xf6efdf],
] as const;

/** Tower edge length and height above the church floor, metres. */
export const TOWER = { sizeM: 4.1, heightM: 20.5, capM: 3.4 } as const;
/** Stone cross on the Largo, clear of the two mapped trees. */
export const CROSS = { x: 1616.5, z: 1106.2 } as const;
/** Church walls up to the eave, above the floor at the door, metres. */
export const CHURCH_EAVE_M = 11.5;

function lowest(ring: readonly Vec2[], groundAt: GroundAt): number {
  let low = Infinity;
  for (const [x, z] of ring) low = Math.min(low, groundAt(x, z));
  return low - 1.2;
}

/** Floor of the church: the ground in front of its door. */
export function churchFloor(groundAt: GroundAt): number {
  const [, , sw, se] = BARREIRINHA.church;
  const f = frameOf(sw, se, centroid(BARREIRINHA.church));
  const p = framePoint(f, (f.length - TOWER.sizeM) / 2, 0, 1.4);
  return groundAt(p[0], p[2]);
}

/** Floor of the bar: the ground in front of its middle door. */
export function barFloor(groundAt: GroundAt): number {
  const [sw, se] = BARREIRINHA.bar;
  const f = frameOf(sw, se, centroid(BARREIRINHA.bar));
  const p = framePoint(f, f.length / 2, 0, 0.8);
  return groundAt(p[0], p[2]);
}

/** Stone arch of segments over an opening centred at s, springing at y. */
function arch(b: MeshBuilder, f: Frame, s: number, y: number, radius: number, tint: number): void {
  const blocks = 9;
  const point = (angle: number, r: number, depth: number) =>
    framePoint(f, s + Math.cos(angle) * r, y + Math.sin(angle) * r, depth);
  const inside = framePoint(f, s, y, -1);
  for (let i = 0; i < blocks; i++) {
    const a = i * Math.PI / blocks, end = (i + 1) * Math.PI / blocks;
    const outer = radius + (i === 4 ? 0.29 : 0.22);
    const depth = i === 4 ? 0.18 : 0.14;
    b.facingOut('stone', [point(a,radius,depth), point(end,radius,depth),
      point(end,outer,depth), point(a,outer,depth)], inside, tint);
    b.facingOut('stone', [point(a,radius,0), point(end,radius,0),
      point(end,radius,depth), point(a,radius,depth)], point((a+end)/2,outer,0), tint);
  }
}

/** Church front: door with arch, rose window, steps, pilasters, gable coping and cross. */
function churchFront(b: MeshBuilder, f: Frame, floor: number, eave: number, ridge: number,
  detail: Detail): void {
  const nave = f.length - TOWER.sizeM;
  const sc = nave / 2;
  const stone = CHURCH.stone;
  frameQuad(b, f, 'paint', sc - 1.05, sc + 1.05, floor, floor + 3.8, 0.012, CHURCH.door);
  frameQuad(b, f, 'lit', sc - 0.18, sc + 0.18, floor + 6.9, floor + 8.3, 0.015, CHURCH.lit[0]);
  if (detail === 'far') return;
  frameBox(b, f, 'stone', sc - 1.45, sc - 1.05, floor, floor + 3.8, 0, 0.14, stone);
  frameBox(b, f, 'stone', sc + 1.05, sc + 1.45, floor, floor + 3.8, 0, 0.14, stone);
  frameBox(b, f, 'stone', sc - 1.55, sc + 1.55, floor + 3.8, floor + 4.05, 0, 0.18, stone);
  frameQuad(b, f, 'paint', sc - 1.0, sc + 1.0, floor + 4.05, floor + 4.9, 0.01, 0x2f2a26);
  arch(b, f, sc, floor + 4.05, 1.15, stone);
  // Rose window: octagon of glass in a basalt ring.
  const ry = floor + 7.6;
  const ring: V3[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ring.push(framePoint(f, sc + Math.cos(a) * 0.95, ry + Math.sin(a) * 0.95, 0.02));
  }
  b.polygon('lit', ring, CHURCH.lit[1]);
  b.polygon('lit', [...ring].reverse(), CHURCH.lit[1]);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const s = sc + Math.cos(a) * 1.05;
    const y = ry + Math.sin(a) * 1.05;
    frameBox(b, f, 'stone', s - 0.22, s + 0.22, y - 0.22, y + 0.22, 0, 0.12, stone);
  }
  // Side windows of the front.
  for (const s of [sc - 2.9, sc + 2.9]) {
    frameQuad(b, f, 'glass', s - 0.45, s + 0.45, floor + 4.6, floor + 6.4, 0.015, CHURCH.glass);
    frameBox(b, f, 'stone', s - 0.62, s + 0.62, floor + 6.4, floor + 6.65, 0, 0.12, stone);
    frameBox(b, f, 'stone', s - 0.62, s + 0.62, floor + 4.4, floor + 4.6, 0, 0.16, stone);
  }
  // Pilasters and cornice of the nave front.
  for (const s of [0, nave - 0.6]) frameBox(b, f, 'stone', s, s + 0.6, floor - 2, eave, 0, 0.16,
    stone);
  frameBox(b, f, 'stone', -0.3, nave, eave - 0.45, eave, 0, 0.45, stone);
  // Raking coping of the gable and the cross on its apex.
  const apexS = f.length / 2;
  for (const s0 of [-0.2, f.length + 0.2]) {
    const start = framePoint(f, s0, eave - 0.1, 0);
    const end = framePoint(f, apexS, ridge + 0.05, 0);
    b.box('stone', start, [end[0] - start[0], end[1] - start[1], end[2] - start[2]],
      [0, 0.34, 0], [f.nx * 0.3, 0, f.nz * 0.3], stone);
  }
  frameBox(b, f, 'paint', apexS - 0.06, apexS + 0.06, ridge, ridge + 1.6, 0.05, 0.17, 0x2a2a2a);
  frameBox(b, f, 'paint', apexS - 0.45, apexS + 0.45, ridge + 1.0, ridge + 1.12, 0.05, 0.17,
    0x2a2a2a);
  // Three basalt steps down to the square.
  for (let i = 0; i < 3; i += 1) {
    frameBox(b, f, 'stone', 0.7 - i * 0.2, nave - 0.7 + i * 0.2, floor - 1.5,
      floor - i * 0.17, 0, 0.45 * (i + 1), stone);
  }
  // Lanterns beside the door.
  for (const s of [sc - 1.9, sc + 1.9]) {
    const p = framePoint(f, s, floor + 3.1, 0.3);
    b.blob('glow', p[0], p[1], p[2], 0.13, 0.2, 0.13, 0xffc56e);
  }
}

/** Bell tower in the south-east corner of the church, with belfry, clock and a tiled cap. */
function tower(b: MeshBuilder, front: Frame, floor: number, bottom: number, eave: number,
  detail: Detail): void {
  const size = TOWER.sizeM;
  const top = floor + TOWER.heightM;
  const s0 = front.length - size;
  const corner = (s: number, d: number): Vec2 => {
    const p = framePoint(front, s, 0, d);
    return [p[0], p[2]];
  };
  const ring: Vec2[] = [
    corner(s0 - 0.05, 0.15),
    corner(front.length + 0.1, 0.15),
    corner(front.length + 0.1, -size),
    corner(s0 - 0.05, -size),
  ];
  const inside = centroid(ring);
  const stone = CHURCH.stone;
  for (let i = 0; i < 4; i += 1) {
    const f = frameOf(ring[i], ring[(i + 1) % 4], inside);
    frameQuad(b, f, 'wall', 0, f.length, bottom, top, 0, CHURCH.wall);
    const mid = f.length / 2;
    frameQuad(b, f, 'paint', mid - 0.6, mid + 0.6, floor + 15.0, floor + 17.6, 0.012, 0x161616);
    frameBox(b, f, 'stone', -0.2, f.length + 0.2, top - 0.5, top, 0, 0.3, stone);
    if (detail === 'far') continue;
    frameBox(b, f, 'stone', 0, 0.45, bottom, top - 0.5, 0, 0.1, stone);
    frameBox(b, f, 'stone', f.length - 0.45, f.length, bottom, top - 0.5, 0, 0.1, stone);
    frameBox(b, f, 'stone', -0.1, f.length + 0.1, floor + 14.4, floor + 14.75, 0, 0.22, stone);
    frameBox(b, f, 'stone', 0, f.length, eave - 0.4, eave, 0, 0.2, stone);
    frameBox(b, f, 'stone', mid - 0.78, mid - 0.6, floor + 15.0, floor + 17.6, 0, 0.1, stone);
    frameBox(b, f, 'stone', mid + 0.6, mid + 0.78, floor + 15.0, floor + 17.6, 0, 0.1, stone);
    arch(b, f, mid, floor + 17.6, 0.7, stone);
    frameBox(b, f, 'stone', mid - 0.8, mid + 0.8, floor + 14.75, floor + 15.0, 0, 0.18, stone);
    if (i === 0) {
      // Clock over the nave eave, facing the square.
      const face: V3[] = [];
      for (let k = 0; k < 10; k += 1) {
        const a = (k / 10) * Math.PI * 2;
        face.push(framePoint(f, mid + Math.cos(a) * 0.7, floor + 12.7 + Math.sin(a) * 0.7, 0.05));
      }
      b.polygon('paint', face, 0xf4f0e2);
      b.polygon('paint', [...face].reverse(), 0xf4f0e2);
      frameBox(b, f, 'paint', mid - 0.03, mid + 0.03, floor + 12.7, floor + 13.2, 0.06, 0.09,
        0x1a1a1a);
      frameBox(b, f, 'paint', mid, mid + 0.4, floor + 12.67, floor + 12.73, 0.06, 0.09, 0x1a1a1a);
    }
  }
  // Bell in the belfry.
  const bell = framePoint(front, s0 + size / 2, floor + 16.2, -size / 2);
  b.cone('paint', bell[0], bell[1] - 0.6, bell[2], 0.55, 1.0, 8, [0x8a6a2a], true);
  // Tiled pyramid cap and the iron cross.
  const apex: V3 = [inside[0], top + TOWER.capM, inside[1]];
  const cap = ring.map((p): V3 => [p[0], top, p[1]]);
  for (let i = 0; i < 4; i += 1) {
    const a = cap[i];
    const c = cap[(i + 1) % 4];
    b.facingOut('roof', [a, c, apex, apex], [inside[0], top + 0.5, inside[1]], CHURCH.roof);
  }
  b.aabox('paint', apex[0] - 0.05, apex[1] - 0.1, apex[2] - 0.05, 0.1, 1.5, 0.1, 0x2a2a2a);
  b.aabox('paint', apex[0] - 0.4, apex[1] + 0.85, apex[2] - 0.05, 0.8, 0.1, 0.1, 0x2a2a2a);
}

/** Igreja do Socorro. */
function church(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const ring = BARREIRINHA.church;
  const inside = centroid(ring);
  const floor = churchFloor(groundAt);
  const eave = floor + CHURCH_EAVE_M;
  const bottom = lowest(ring, groundAt);
  const front = frameOf(ring[2], ring[3], inside);
  frameQuad(b, front, 'wall', 0, front.length, bottom, eave, 0, CHURCH.wall);
  const sides = { bottom, palette: CHURCH, detail, groundAt, ground: 'blank' as const };
  facade(b, {
    ...sides,
    frame: frameOf(ring[1], ring[2], inside),
    levels: [floor, floor + 4.2, eave],
    bayM: 4.2,
    windowM: 1.2,
    windowShare: 0.62,
    litShare: 0.7,
  });
  facade(b, {
    ...sides,
    frame: frameOf(ring[3], ring[0], inside),
    levels: [floor, floor + 4.2, eave],
    bayM: 4.2,
    windowM: 1.2,
    windowShare: 0.62,
    litShare: 0.7,
    blank: [[0, TOWER.sizeM + 0.6]],
  });
  facade(b, {
    ...sides,
    frame: frameOf(ring[0], ring[1], inside),
    levels: [floor, eave],
    blank: [[0, 99]],
  });
  const ridge = gableRoof(b, ring, 0, eave, 0.62, 0.45, CHURCH.roof, CHURCH.wall);
  churchFront(b, front, floor, eave, ridge, detail);
  tower(b, front, floor, bottom, eave, detail);
}

/** Barreirinha Bar Café: two storeys, hip roof, sign band and lanterns. */
function bar(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const ring = BARREIRINHA.bar;
  const inside = centroid(ring);
  const floor = barFloor(groundAt);
  const levels = [floor, floor + 3.6, floor + 6.6];
  const bottom = lowest(ring, groundAt);
  const common = { bottom, levels, palette: BAR, detail, groundAt };
  const front = frameOf(ring[0], ring[1], inside);
  facade(b, {
    ...common,
    frame: front,
    ground: 'doors',
    windowM: 1.3,
    balconies: 0.5,
    litShare: 0.95,
  });
  facade(b, { ...common, frame: frameOf(ring[3], ring[0], inside), ground: 'windows',
    litShare: 0.8 });
  facade(b, { ...common, frame: frameOf(ring[2], ring[3], inside), ground: 'blank',
    litShare: 0.6 });
  // East wall: party wall with the neighbour.
  facade(b, { ...common, frame: frameOf(ring[1], ring[2], inside), ground: 'blank',
    blank: [[0, 99]], pilasters: false });
  hipRoof(b, ring, levels[2], 0.5, 0.5, BAR.roof);
  // Retractable canvas shades the street-side doors, leaving the sign visible above.
  const awning = (s: number, d: number) => framePoint(front, s, floor + 2.91 - d * 0.18, d);
  const panels = detail === 'far' ? 1 : 13;
  const width = (front.length - 0.96) / panels;
  for (let i = 0; i < panels; i++) {
    const s = 0.48 + i * width;
    const canvas = i % 2 === 0 ? 0xe6d6a9 : 0xb8884a;
    const backLeft = awning(s, 0.08), backRight = awning(s + width, 0.08);
    const left = awning(s, 1.52), right = awning(s + width, 1.52);
    b.quad('paint', backLeft, left, right, backRight, canvas);
    b.quad('paint', backRight, right, left, backLeft, canvas);
    b.quad('paint', left, [left[0], left[1] - 0.16, left[2]],
      [right[0], right[1] - 0.16, right[2]], right, canvas);
  }
  // Sign band over the ground floor.
  const y0 = floor + 2.98;
  const y1 = y0 + 0.55;
  frameBox(b, front, 'paint', 0.9, front.length - 0.9, y0 - 0.06, y1 + 0.06, 0.02, 0.1, 0x16301f);
  b.decal('sign', [
    framePoint(front, 1.0, y0, 0.11),
    framePoint(front, front.length - 1.0, y0, 0.11),
    framePoint(front, front.length - 1.0, y1, 0.11),
    framePoint(front, 1.0, y1, 0.11),
  ], SIGN_UV.bar, 0xffffff);
  if (detail === 'far') return;
  for (const s of [0.6, front.length - 0.6]) {
    const p = framePoint(front, s, floor + 2.7, 0.4);
    frameBox(b, front, 'paint', s - 0.03, s + 0.03, floor + 2.75, floor + 2.95, 0, 0.4, 0x1d1d1d);
    b.blob('glow', p[0], p[1], p[2], 0.12, 0.18, 0.12, 0xffc56e);
  }
}

/** Largo do Socorro: calçada with a wave pattern and a basalt border, cross, benches, trees. */
function largo(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  if (detail === 'far') return;
  const { x0, x1, z0, z1 } = BARREIRINHA.largo;
  const cell = detail === 'full' ? 1 : 2;
  drape(b, 'paving', rectangle(x0, z0, x1, z1), cell, groundAt, (x, z) => {
    if (x - x0 < 1 || x1 - x < 1 || z - z0 < 0.8 || z1 - z < 1) return CALCADA_BLACK;
    const wave = Math.sin(x * 0.55 + Math.sin(z * 0.6) * 2.2);
    return wave > 0.55 ? CALCADA_BLACK : CALCADA_WHITE;
  });
  // Stone cross on stepped base.
  const { x: cx, z: cz } = CROSS;
  const y = groundAt(cx, cz);
  b.aabox('stone', cx - 1.1, y - 0.3, cz - 1.1, 2.2, 0.6, 2.2, 0x4a4845);
  b.aabox('stone', cx - 0.7, y + 0.3, cz - 0.7, 1.4, 0.35, 1.4, 0x4a4845);
  b.aabox('stone', cx - 0.16, y + 0.65, cz - 0.16, 0.32, 2.6, 0.32, 0x3c3a39);
  b.aabox('stone', cx - 0.6, y + 2.6, cz - 0.12, 1.2, 0.24, 0.24, 0x3c3a39);
  bench(b, 1621.5, 1110.6, 3, true, groundAt);
  bench(b, 1631.5, 1110.6, 3, true, groundAt);
}

/** Bar terrace above the beach: tiles, balustrade with lanterns, parasols and a poncha board. */
function terrace(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  const { x0, x1, z0, z1 } = BARREIRINHA.terrace;
  if (detail !== 'far') {
    const cell = detail === 'full' ? 1 : 2;
    drape(b, 'paving', rectangle(x0, z0, x1, z1), cell, groundAt, (x, z) =>
      Math.abs(z - z1 + 1.2 + 0.35 * Math.sin(x * 0.45)) < 0.5 ? 0x575353 : 0xe6dfcd,
    );
  }
  // Balustrade along the sea side, in segments that follow the ground.
  const segment = 2.5;
  const rail = 0x548991;
  for (let x = x0; x < x1 - 1e-6; x += segment) {
    const xe = Math.min(x + segment, x1);
    const y = groundAt(x,z1), ye = groundAt(xe,z1);
    b.box('wall', [x,y-0.25,z1-0.32], [xe-x,ye-y,0], [0,0.79,0], [0,0,0.32], 0xe4ddd0);
    b.box('paint', [x,y+1.04,z1-0.2], [xe-x,ye-y,0], [0,0.065,0], [0,0,0.065], rail);
    b.aabox('paint', x,y+0.54,z1-0.2,0.07,0.53,0.07,rail);
  }
  // Five parasols east of the terrace tree (a mapped tree stands at its west end).
  for (let i = 0; i < 5; i += 1) {
    const x = x0 + 6.7 + i * 4.4;
    parasolTable(b, x, (z0 + z1) / 2 - 0.2, groundAt, CANOPIES[i % 2], detail);
  }
  if (detail === 'far') return;
  // Poncha board at the street end of the terrace.
  const px = x0 + 0.2;
  const pz = z0 + 0.7;
  const py = groundAt(px, pz);
  for (const side of [-1, 1]) {
    const outside = (h: number) => px + side * (0.24 - 0.22 * h);
    b.box('paint', [outside(0), py, pz - 0.35], [-0.035 * side, 0, 0],
      [-0.22 * side, 1, 0], [0, 0, 0.7], 0x5b3a22);
    const face = (h: number, across: number): V3 =>
      [outside(h) + side * 0.004, py + h, pz - side * across];
    b.decal('sign', [face(0.09, -0.32), face(0.09, 0.32),
      face(0.97, 0.32), face(0.97, -0.32)], SIGN_UV.poncha, 0xffffff);
  }
}

/** Light strings across the street from the bar to the terrace. */
function streetLights(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  if (detail === 'far') return;
  const [sw, se] = BARREIRINHA.bar;
  const front = frameOf(sw, se, centroid(BARREIRINHA.bar));
  const y = barFloor(groundAt) + 3.3;
  const { x0, z1 } = BARREIRINHA.terrace;
  for (const [s, x] of [
    [1.2, x0 + 5],
    [front.length - 1.2, x0 + 10],
  ] as const) {
    const from = framePoint(front, s, y, 0.2);
    const to: V3 = [x, groundAt(x, z1) + 2.9, z1 - 0.13];
    b.prism('paint', x, groundAt(x, z1) + 1.2, z1 - 0.13, 0.04, 1.9, 5, 0x2a2a2a, false);
    stringLights(b, from, to, 0.6, detail === 'full' ? 0.6 : 1.2, BULBS, detail);
  }
}

/** Build the Barreirinha site at one detail level into b. */
export function buildBarreirinha(b: MeshBuilder, groundAt: GroundAt, detail: Detail): void {
  church(b, groundAt, detail);
  bar(b, groundAt, detail);
  largo(b, groundAt, detail);
  terrace(b, groundAt, detail);
  streetLights(b, groundAt, detail);
  bathingPlatform(b, groundAt, detail);
}
