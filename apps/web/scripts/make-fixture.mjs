// Generates a small synthetic world following data contract version 1.
// Output: apps/web/public/world-fixture/. Deterministic, no network access, committed to git.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'world-fixture');

const ORIGIN = { lon: -16.915, lat: 32.657 };
const SIZE = { x: 1600, z: 2000 };
const CELL = 8;
const COLS = SIZE.x / CELL + 1;
const ROWS = SIZE.z / CELL + 1;
const HEIGHT_SCALE = 0.1;
const HEIGHT_OFFSET = -100;
const M_PER_DEG_LON = 111320;
const M_PER_DEG_LAT = 110574;
const COS_LAT = Math.cos((ORIGIN.lat * Math.PI) / 180);

const LC = { sea: 1, urban: 2, forest: 3, farmland: 4, grass: 5, sand: 6, rock: 7, scrub: 8 };

/** Deterministic PRNG (mulberry32). */
function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round2 = (v) => Math.round(v * 100) / 100;
const point = (x, z) => [round2(x), round2(z)];

function toLonLat(x, z) {
  return {
    lon: ORIGIN.lon + x / (COS_LAT * M_PER_DEG_LON),
    lat: ORIGIN.lat - z / M_PER_DEG_LAT,
  };
}

/** z coordinate of the shoreline at x; land lies north of it (smaller z). */
function coastZ(x) {
  return 500 + 60 * Math.sin(x / 200) + 18 * Math.sin(x / 47 + 1);
}

/** Terrain height in metres; negative in the sea, at least 0.5 on land. */
function terrainHeight(x, z) {
  const inland = coastZ(x) - z;
  if (inland <= 0) return Math.max(-60, -1 + inland * 0.09);
  const ramp = Math.min(inland / 400, 1);
  const hills =
    14 * Math.sin(x / 130 + 0.4) * Math.cos(z / 170) + 5 * Math.sin(x / 37) * Math.sin(z / 43 + 2);
  const peak = 260 * Math.exp(-((x - 250) ** 2 + (z + 650) ** 2) / (2 * 330 ** 2));
  const ravine = -22 * Math.exp(-((x + 420) ** 2) / (2 * 45 ** 2)) * ramp;
  return Math.max(0.5, 0.5 + inland * 0.1 + hills * ramp * ramp + peak + ravine * ramp);
}

function buildRasters() {
  const heights = new Uint16Array(COLS * ROWS);
  const landcover = new Uint8Array(COLS * ROWS);
  const metres = new Float32Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const x = -SIZE.x / 2 + col * CELL;
      const z = -SIZE.z / 2 + row * CELL;
      const stored = Math.round((terrainHeight(x, z) - HEIGHT_OFFSET) / HEIGHT_SCALE);
      heights[row * COLS + col] = stored;
      metres[row * COLS + col] = stored * HEIGHT_SCALE + HEIGHT_OFFSET;
    }
  }
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const i = row * COLS + col;
      const x = -SIZE.x / 2 + col * CELL;
      const z = -SIZE.z / 2 + row * CELL;
      const inland = coastZ(x) - z;
      const east = metres[row * COLS + Math.min(col + 1, COLS - 1)];
      const west = metres[row * COLS + Math.max(col - 1, 0)];
      const south = metres[Math.min(row + 1, ROWS - 1) * COLS + col];
      const north = metres[Math.max(row - 1, 0) * COLS + col];
      const slope = Math.hypot(east - west, south - north) / (2 * CELL);
      let cls = LC.grass;
      if (metres[i] < 0) cls = LC.sea;
      else if (inland < 24) cls = LC.sand;
      else if (slope > 0.75) cls = LC.rock;
      else if (Math.abs(x) < 380 && inland < 420 && z > 120) cls = LC.urban;
      else if (metres[i] > 150) cls = LC.forest;
      else if (Math.sin(x / 90) + Math.cos(z / 110) > 0.9) cls = LC.farmland;
      else if (Math.sin(x / 60 + 2) * Math.cos(z / 75) > 0.45) cls = LC.scrub;
      landcover[i] = cls;
    }
  }
  return { heights, landcover };
}

function rotatedRect(cx, cz, width, depth, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Counter-clockwise seen from above (x east, north = -z up): SW, SE, NE, NW.
  const corners = [
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
    [width / 2, -depth / 2],
    [-width / 2, -depth / 2],
  ];
  return corners.map(([dx, dz]) => point(cx + dx * cos - dz * sin, cz + dx * sin + dz * cos));
}

function buildBuildings(random) {
  const buildings = [];
  const rowsZ = [385, 315, 235, 165];
  const colsX = [-250, -180, -110, -40, 40, 110, 180, 250];
  const colours = ['#f4efe4', '#efe0b0', '#e8c9b0', undefined];
  const roofs = ['#b5573a', undefined, '#8f8a82'];
  let id = 1;
  for (const z of rowsZ) {
    for (const x of colsX) {
      if (buildings.length >= 30) break;
      const width = 9 + random() * 7;
      const depth = 8 + random() * 6;
      const angle = (random() - 0.5) * 0.3;
      const levels = 1 + Math.floor(random() * 4);
      const building = {
        id: `fx-${id}`,
        ring: rotatedRect(x, z, width, depth, angle),
        height_m: round2(levels * 3 + 1),
        levels,
        roof_shape: random() < 0.6 ? 'hipped' : 'flat',
        kind: random() < 0.8 ? 'residential' : 'commercial',
      };
      const colour = colours[Math.floor(random() * colours.length)];
      const roof = roofs[Math.floor(random() * roofs.length)];
      if (colour) building.colour = colour;
      if (roof) building.roof_colour = roof;
      buildings.push(building);
      id += 1;
    }
  }
  // One courtyard block with a hole (hole is clockwise seen from above).
  buildings[5].ring = rotatedRect(110, 385, 24, 22, 0);
  buildings[5].holes = [rotatedRect(110, 385, 10, 9, 0).reverse()];
  buildings[5].name = 'Courtyard block';
  // One concave L-shaped footprint, counter-clockwise seen from above.
  buildings[12].ring = [
    point(30, 322), point(52, 322), point(52, 314), point(40, 314), point(40, 304), point(30, 304),
  ];
  buildings[12].name = 'L-shaped house';
  return buildings;
}

function line(from, to, steps, wobble = 0) {
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = from[0] + (to[0] - from[0]) * t;
    const z = from[1] + (to[1] - from[1]) * t;
    points.push(point(x + wobble * Math.sin(t * 9), z + wobble * Math.cos(t * 7)));
  }
  return points;
}

function buildRoads() {
  const promenade = [];
  for (let x = -360; x <= 360; x += 40) promenade.push(point(x, coastZ(x) - 34));
  return [
    {
      id: 'fx-r1', kind: 'pedestrian', name: 'Promenade', width_m: 6, surface: 'paving_stones',
      bridge: false, tunnel: false, points: promenade,
    },
    {
      id: 'fx-r2', kind: 'secondary', name: 'Main Street', width_m: 8, surface: 'asphalt',
      bridge: false, tunnel: false, points: line([0, 460], [0, -150], 12),
    },
    {
      id: 'fx-r3', kind: 'residential', name: 'Lower Street', width_m: 6, surface: 'asphalt',
      bridge: false, tunnel: false, points: line([-320, 350], [320, 350], 8),
    },
    {
      id: 'fx-r4', kind: 'residential', name: 'Upper Street', width_m: 6, surface: 'asphalt',
      bridge: false, tunnel: false, points: line([-320, 200], [320, 200], 8),
    },
    {
      id: 'fx-r5', kind: 'path', name: 'Hill Path', width_m: 2, surface: 'ground',
      bridge: false, tunnel: false, points: line([0, -150], [240, -620], 24, 14),
    },
  ];
}

function buildFeatures(random, landcover) {
  const trees = [];
  let guard = 0;
  while (trees.length < 220 && guard < 20000) {
    guard += 1;
    const x = (random() - 0.5) * (SIZE.x - 40);
    const z = (random() - 0.5) * (SIZE.z - 40);
    const col = Math.round((x + SIZE.x / 2) / CELL);
    const row = Math.round((z + SIZE.z / 2) / CELL);
    const cls = landcover[row * COLS + col];
    if (cls === LC.sea || cls === LC.sand || cls === LC.urban || cls === LC.rock) continue;
    if (Math.abs(x) < 8) continue;
    trees.push(point(x, z));
  }
  for (let x = -300; x <= 300; x += 50) trees.push(point(x, coastZ(x) - 42));
  return {
    trees,
    areas: [{ kind: 'park', ring: rotatedRect(-330, 270, 60, 90, 0) }],
    piers: [{ line: [point(60, coastZ(60) - 6), point(60, coastZ(60) + 90)], width_m: 6 }],
    water: [{ ring: rotatedRect(-330, 270, 18, 12, 0.3) }],
    pois: [
      { name: 'Viewpoint', kind: 'viewpoint', x: 240, z: -620 },
      { name: 'Fixture Pier', kind: 'pier', x: 60, z: round2(coastZ(60) + 80) },
    ],
  };
}

function buildLocations() {
  const entries = [
    { nr: 2, name: 'Coworking', purpose: 'Base, workshops, demo day, table tennis', x: 0, z: 275 },
    { nr: 4, name: 'Harbour', purpose: 'Atlantic jump, pirate ship berth', x: 75, z: 452 },
    { nr: 8, name: 'Monte', purpose: 'Toboggan race', x: 240, z: -620 },
  ];
  return entries.map((entry) => {
    const { lon, lat } = toLonLat(entry.x, entry.z);
    return {
      nr: entry.nr,
      name: entry.name,
      purpose: entry.purpose,
      lat: Math.round(lat * 1e7) / 1e7,
      lon: Math.round(lon * 1e7) / 1e7,
      x: entry.x,
      z: entry.z,
      verified: false,
    };
  });
}

function main() {
  const random = createRandom(21);
  const { heights, landcover } = buildRasters();
  const west = toLonLat(-SIZE.x / 2, 0).lon;
  const east = toLonLat(SIZE.x / 2, 0).lon;
  const north = toLonLat(0, -SIZE.z / 2).lat;
  const south = toLonLat(0, SIZE.z / 2).lat;
  const meta = {
    version: 1,
    bbox: { west, south, east, north },
    origin: ORIGIN,
    size_m: SIZE,
    grid: { cols: COLS, rows: ROWS, cell_x_m: CELL, cell_z_m: CELL },
    height: { file: 'height.u16', scale_m: HEIGHT_SCALE, offset_m: HEIGHT_OFFSET },
    landcover: {
      file: 'landcover.u8',
      classes: {
        0: 'unknown', 1: 'sea', 2: 'urban', 3: 'forest', 4: 'farmland', 5: 'grass', 6: 'sand',
        7: 'rock', 8: 'scrub',
      },
    },
    sea_level_m: 0,
    generated_at: '2026-11-20T00:00:00Z',
    sources: [
      {
        name: 'SECsim synthetic fixture',
        license: 'MIT',
        attribution: 'Synthetic test terrain (apps/web/scripts/make-fixture.mjs)',
        url: 'https://example.invalid/secsim-fixture',
      },
    ],
  };

  mkdirSync(OUT_DIR, { recursive: true });
  const heightBytes = Buffer.alloc(heights.length * 2);
  heights.forEach((value, i) => heightBytes.writeUInt16LE(value, i * 2));
  writeFileSync(join(OUT_DIR, 'height.u16'), heightBytes);
  writeFileSync(join(OUT_DIR, 'landcover.u8'), Buffer.from(landcover));
  const writeJson = (name, value) =>
    writeFileSync(join(OUT_DIR, name), `${JSON.stringify(value)}\n`);
  writeJson('meta.json', meta);
  writeJson('buildings.json', { buildings: buildBuildings(random) });
  writeJson('roads.json', { roads: buildRoads() });
  writeJson('features.json', buildFeatures(random, landcover));
  writeJson('locations.json', { locations: buildLocations() });
  process.stdout.write(`Fixture written to ${OUT_DIR} (${COLS} x ${ROWS} nodes)\n`);
}

main();
