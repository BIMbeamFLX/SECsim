/**
 * Static geometry of the cabin set: fuselage shell, floor, bins, ceiling light strips, seats
 * (one instanced module), windows with bezels and shades, trays, cups, biscuits, passengers.
 */
import {
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../../util/random';
import { bustGeometry } from '../office/build';
import { createRainGlass, type ViewPlane } from '../office/glass';
import { boxAt, boxBetween, instances, merge, type Place } from '../office/kit';
import {
  FUSELAGE,
  PLAYER_ROW,
  passengers,
  ROW_Z,
  SEAT,
  SEAT_X,
  WINDOW,
  WINDOW_VIEW,
  wallX,
  windowCentre,
} from './layout';

/** Base pose of one passenger silhouette. */
export interface PassengerBase {
  x: number;
  z: number;
  size: number;
  phase: number;
}

/** Handles to everything the cabin timeline moves. */
export interface CabinParts {
  root: Group;
  heroGlass: ShaderMaterial;
  sideGlass: ShaderMaterial;
  heroShade: Mesh;
  strips: MeshBasicMaterial;
  torsos: InstancedMesh;
  heads: InstancedMesh;
  hair: InstancedMesh;
  hands: InstancedMesh;
  passengerBase: PassengerBase[];
  cups: InstancedMesh;
  coffee: InstancedMesh;
  cupBase: Place[];
  biscuits: InstancedMesh;
  biscuitBase: { x: number; y: number; z: number };
  playerSeat: { x: number; y: number; z: number };
  neighbourSeat: { x: number; y: number; z: number };
}

/** Everyday clothing colours for passengers. */
const CLOTHES = [
  0x2d3a55, 0xe8e6e0, 0x6b6f75, 0xc9b48f, 0x5d6b3a, 0x6e2b33, 0x4a6a8f, 0x1e1f22, 0x2f6f6a,
  0xb5653f, 0xd9c7a7, 0x8a8f99,
] as const;

/** Number of biscuits the tower can hold. */
export const BISCUIT_MAX = 12;

/** Virtual picture plane of the hero window, from WINDOW_VIEW, 3 m outside the eye. */
export function heroViewPlane(distanceM = 3): ViewPlane {
  const eye = new Vector3(...WINDOW_VIEW.eye);
  const forward = new Vector3(...WINDOW_VIEW.forward).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const h = 2 * distanceM * Math.tan(((WINDOW_VIEW.fovDeg * Math.PI) / 180) / 2);
  const w = h * WINDOW_VIEW.aspect;
  const centre = eye.addScaledVector(forward, distanceM);
  const origin = centre.addScaledVector(right, -w / 2).addScaledVector(up, -h / 2);
  return { origin, right: right.multiplyScalar(w), up: up.multiplyScalar(h) };
}

/**
 * A small tiling texture painted in code (seat weave, carpet), so the cabin's surfaces are not
 * flat colour next to the textured world; undefined without a DOM (tests).
 */
function weave(
  repeat: number,
  paint: (g: CanvasRenderingContext2D, size: number) => void,
): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return undefined;
  paint(g, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  return texture;
}

/** Seat cloth: navy with a fine light weave and one orange thread. */
function seatCloth(): CanvasTexture | undefined {
  return weave(3, (g, size) => {
    g.fillStyle = '#26314b';
    g.fillRect(0, 0, size, size);
    const rng = createRng('intro:cabin:cloth');
    for (let y = 0; y < size; y += 4) {
      for (let x = (y / 4) % 2 ? 0 : 4; x < size; x += 8) {
        g.fillStyle = `rgba(160, 180, 220, ${rng.range(0.04, 0.11).toFixed(3)})`;
        g.fillRect(x, y, 4, 2);
      }
    }
    g.fillStyle = 'rgba(247, 147, 26, 0.5)';
    g.fillRect(0, size / 2, size, 2);
    g.fillStyle = 'rgba(10, 16, 30, 0.25)';
    g.fillRect(size / 2, 0, 2, size);
  });
}

/** Carpet: dark blue-grey with speckles. */
function carpet(): CanvasTexture | undefined {
  return weave(10, (g, size) => {
    g.fillStyle = '#3c4350';
    g.fillRect(0, 0, size, size);
    const rng = createRng('intro:cabin:carpet');
    for (let i = 0; i < 900; i += 1) {
      const light = rng.chance(0.5);
      g.fillStyle = light ? 'rgba(170, 180, 200, 0.22)' : 'rgba(10, 12, 20, 0.3)';
      g.fillRect(rng.range(0, size), rng.range(0, size), 2, 2);
    }
  });
}

/** Merge geometries into one with one draw group per entry (for multi-material instancing). */
function grouped(parts: BufferGeometry[]): BufferGeometry {
  const plain = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const merged = mergeGeometries(plain, true);
  for (const p of parts) p.dispose();
  for (const p of plain) p.dispose();
  if (!merged) throw new Error('Seat geometry could not be merged');
  return merged;
}

/** Cross-section of the cabin (inside of the fuselage above the floor) as a shape. */
function sectionShape(): Shape {
  const shape = new Shape();
  const r = FUSELAGE.radiusM;
  const c = FUSELAGE.centreY;
  const a0 = Math.asin(-c / r);
  const steps = 48;
  shape.moveTo(wallX(0), 0);
  for (let i = 1; i <= steps; i += 1) {
    const a = a0 + ((Math.PI - 2 * a0) * i) / steps;
    shape.lineTo(r * Math.cos(a), c + r * Math.sin(a));
  }
  shape.lineTo(wallX(0), 0);
  return shape;
}

function shell(root: Group): void {
  const { radiusM: r, centreY: c, frontZ, backZ } = FUSELAGE;
  const cut = Math.acos(c / r);
  const length = backZ - frontZ;
  const wall = new CylinderGeometry(r, r, length, 64, 1, true, cut, Math.PI * 2 - 2 * cut);
  wall.rotateX(Math.PI / 2);
  wall.translate(0, c, (frontZ + backZ) / 2);
  const plastic = new MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.55, side: DoubleSide });
  const shellMesh = new Mesh(wall, plastic);
  shellMesh.name = 'cabin-shell';
  shellMesh.receiveShadow = true;
  root.add(shellMesh);

  const section = new ShapeGeometry(sectionShape());
  const front = section.clone().translate(0, 0, frontZ);
  const back = section.clone().rotateY(Math.PI).translate(0, 0, backZ);
  section.dispose();
  const bulkhead = new MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.7, side: DoubleSide });
  root.add(new Mesh(merge([front, back]), bulkhead));
  const curtain = new Mesh(
    boxBetween(-0.42, 0, frontZ + 0.02, 0.42, 1.95, frontZ + 0.05),
    new MeshStandardMaterial({ color: 0x27324a, roughness: 0.95 }),
  );
  root.add(curtain);

  const floor = new Mesh(
    boxBetween(-wallX(0), -0.03, frontZ, wallX(0), 0, backZ),
    new MeshStandardMaterial({ color: 0xffffff, map: carpet() ?? null, roughness: 1 }),
  );
  floor.receiveShadow = true;
  root.add(floor);
  const runner = new Mesh(
    boxBetween(-0.22, 0, frontZ, 0.22, 0.004, backZ),
    new MeshStandardMaterial({ color: 0x5a5f6a, roughness: 1 }),
  );
  root.add(runner);
}

/** Overhead bins as extruded sections, one instance per 1.6 m segment, plus the ceiling. */
function bins(root: Group): MeshBasicMaterial {
  const port: [number, number][] = [
    [-1.86, 1.62],
    [-1.13, 1.71],
    [-1.06, 1.99],
    [-1.18, 2.17],
    [-1.6, 2.3],
  ];
  const makeShape = (points: [number, number][]): Shape => {
    const s = new Shape();
    s.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) s.lineTo(x, y);
    s.closePath();
    return s;
  };
  const segment = 1.58;
  const geometry = merge([
    new ExtrudeGeometry(makeShape(port), { depth: segment, bevelEnabled: false }),
    new ExtrudeGeometry(makeShape(port.map(([x, y]) => [-x, y] as [number, number]).reverse()), {
      depth: segment,
      bevelEnabled: false,
    }),
  ]);
  const places: Place[] = [];
  for (let z = FUSELAGE.frontZ + 0.1; z + segment < FUSELAGE.backZ; z += segment + 0.02) {
    places.push({ x: 0, y: 0, z });
  }
  const material = new MeshStandardMaterial({ color: 0xe2dfd8, roughness: 0.45, side: DoubleSide });
  const mesh = instances(geometry, material, places, 'cabin-bins');
  mesh.castShadow = false;
  root.add(mesh);
  const ceiling = new Mesh(
    boxBetween(-1.2, 2.2, FUSELAGE.frontZ, 1.2, 2.24, FUSELAGE.backZ),
    new MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.6, emissive: 0x4a463f }),
  );
  root.add(ceiling);
  const strips = new MeshBasicMaterial({ color: 0xfff4e0 });
  root.add(
    new Mesh(
      merge([
        boxBetween(-1.12, 2.16, FUSELAGE.frontZ, -1.06, 2.2, FUSELAGE.backZ),
        boxBetween(1.06, 2.16, FUSELAGE.frontZ, 1.12, 2.2, FUSELAGE.backZ),
      ]),
      strips,
    ),
  );
  return strips;
}

/** Seat module facing -z: fabric, plastic and headrest cover as three draw groups. */
function seatGeometry(): BufferGeometry {
  const back = boxAt(0.44, 0.68, 0.09);
  back.rotateX(0.15);
  back.translate(0, 0.46, SEAT.backZ);
  const fabric = merge([boxAt(0.44, 0.1, 0.46, 0, 0.38, 0), back]);
  const shellBack = boxAt(0.42, 0.62, 0.02);
  shellBack.rotateX(0.15);
  shellBack.translate(0, 0.48, SEAT.backZ + 0.065);
  const plastic = merge([
    boxAt(0.05, 0.05, 0.42, -0.235, 0.6, 0.02),
    boxAt(0.05, 0.05, 0.42, 0.235, 0.6, 0.02),
    boxAt(0.05, 0.36, 0.05, -0.17, 0, 0.1),
    boxAt(0.05, 0.36, 0.05, 0.17, 0, 0.1),
    boxAt(0.4, 0.04, 0.4, 0, 0.32, 0.05),
    shellBack,
  ]);
  const cover = boxAt(0.4, 0.2, 0.012);
  cover.rotateX(0.15);
  cover.translate(0, 0.92, SEAT.backZ - 0.06);
  return grouped([fabric, plastic, cover]);
}

function seats(root: Group): void {
  const places: Place[] = [];
  for (const z of ROW_Z) for (const x of SEAT_X) places.push({ x, y: 0, z });
  const materials: Material[] = [
    new MeshStandardMaterial({ color: 0xffffff, map: seatCloth() ?? null, roughness: 0.95 }),
    new MeshStandardMaterial({ color: 0x8d8f93, roughness: 0.5 }),
    new MeshStandardMaterial({ color: 0xdadcdf, roughness: 0.9 }),
  ];
  root.add(instances(seatGeometry(), materials, places, 'cabin-seats'));
}

/** Rounded rectangle path centred on the origin. */
function roundedRect(shape: Shape, w: number, h: number, r: number): Shape {
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/** Bezels, glass and shades of every window; the hero window has its own glass and shade. */
function windows(
  root: Group,
  view: Texture,
): { hero: ShaderMaterial; side: ShaderMaterial; heroShade: Mesh } {
  const outer = roundedRect(new Shape(), 0.36, 0.48, 0.1);
  const hole = roundedRect(new Shape(), WINDOW.widthM, WINDOW.heightM, 0.08);
  outer.holes.push(hole);
  const bezelGeometry = new ShapeGeometry(outer, 8);
  const bezel: Place[] = [];
  const glass: Place[] = [];
  const shades: Place[] = [];
  const rng = createRng('intro:cabin:shades');
  let heroGlassPlace: Place = { x: 0, y: 0, z: 0 };
  let heroShadePlace: Place = { x: 0, y: 0, z: 0 };
  ROW_Z.forEach((_, row) => {
    for (const side of [-1, 1] as const) {
      const [x, y, z] = windowCentre(row, side);
      const yaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      bezel.push({ x, y, z, yaw });
      const g: Place = { x: x + side * 0.016, y, z, yaw };
      const shadeTop = WINDOW.centreY + WINDOW.heightM / 2;
      const s: Place = { x: x + side * 0.008, y: shadeTop, z, yaw };
      if (row === PLAYER_ROW && side === -1) {
        heroGlassPlace = g;
        heroShadePlace = s;
        continue;
      }
      glass.push(g);
      const closed = rng.chance(0.3) ? rng.range(0.4, 1) : 0.03;
      shades.push({ ...s, sy: closed });
    }
  });
  const trim = new MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.5, side: DoubleSide });
  const bezelMesh = instances(bezelGeometry, trim, bezel, 'cabin-bezels');
  bezelMesh.castShadow = false;
  root.add(bezelMesh);

  const glassGeometry = new PlaneGeometry(WINDOW.widthM + 0.04, WINDOW.heightM + 0.04);
  const plane = heroViewPlane();
  const side = createRainGlass({ view, plane, mapping: 'uv', rain: 0, haze: 0.08 });
  const hero = createRainGlass({ view, plane, rain: 0, haze: 0.05, dropCellM: 0.02 });
  const sideMesh = instances(glassGeometry, side, glass, 'cabin-glass');
  sideMesh.castShadow = false;
  sideMesh.receiveShadow = false;
  root.add(sideMesh);
  const heroMesh = new Mesh(glassGeometry, hero);
  heroMesh.position.set(heroGlassPlace.x, heroGlassPlace.y, heroGlassPlace.z);
  heroMesh.rotation.y = heroGlassPlace.yaw ?? 0;
  heroMesh.name = 'cabin-glass-hero';
  root.add(heroMesh);

  const shadeGeometry = new PlaneGeometry(WINDOW.widthM + 0.02, WINDOW.heightM + 0.02);
  shadeGeometry.translate(0, -(WINDOW.heightM + 0.02) / 2, 0);
  const shadeMaterial = new MeshStandardMaterial({
    color: 0xd9d5cc,
    roughness: 0.8,
    side: DoubleSide,
  });
  const shadeMesh = instances(shadeGeometry, shadeMaterial, shades, 'cabin-shades');
  shadeMesh.castShadow = false;
  root.add(shadeMesh);
  const heroShade = new Mesh(shadeGeometry, shadeMaterial);
  heroShade.position.set(heroShadePlace.x, heroShadePlace.y, heroShadePlace.z);
  heroShade.rotation.y = heroShadePlace.yaw ?? 0;
  heroShade.name = 'cabin-shade-hero';
  root.add(heroShade);
  return { hero, side, heroShade };
}

/** Passenger silhouettes (bust, head, hair, two hands each), trays, cups, biscuits. */
function people(root: Group): Omit<
  CabinParts,
  'root' | 'heroGlass' | 'sideGlass' | 'heroShade' | 'strips' | 'playerSeat' | 'neighbourSeat'
> {
  const list = passengers();
  const passengerBase: PassengerBase[] = list.map((p) => ({
    x: SEAT_X[p.col],
    z: ROW_Z[p.row],
    size: p.size,
    phase: p.phase,
  }));
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const torsoPlaces = passengerBase.map((b) => ({
    x: b.x,
    y: 0.8 * b.size,
    z: b.z + 0.04,
    yaw: Math.PI,
    pitch: -0.05,
    sx: b.size,
    sy: b.size,
    sz: b.size,
  }));
  const headPlaces = passengerBase.map((b) => ({
    x: b.x,
    y: 1.2 * b.size,
    z: b.z + 0.06,
    yaw: Math.PI,
  }));
  const headGeometry = new SphereGeometry(0.095, 18, 12);
  headGeometry.scale(0.92, 1.12, 1);
  const hairGeometry = new SphereGeometry(0.102, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hairGeometry.scale(0.95, 1.12, 1.05);
  hairGeometry.translate(0, 0.012, -0.01);
  const torsos = instances(bustGeometry(), material, torsoPlaces, 'cabin-busts');
  const heads = instances(headGeometry, material, headPlaces, 'cabin-heads');
  const hair = instances(hairGeometry, material, headPlaces, 'cabin-hair');
  const hands = new InstancedMesh(new SphereGeometry(0.042, 10, 8), material, list.length * 2);
  hands.name = 'cabin-hands';
  // Instances move after the first frame: a cached bounding sphere would cull them.
  hands.frustumCulled = false;
  const rng = createRng('intro:cabin:colours');
  list.forEach((p, i) => {
    // Holiday clothes: they only show once the grade brings colour back.
    const shirt = new Color(rng.pick(CLOTHES)).multiplyScalar(0.6 + p.tone * 0.5);
    torsos.setColorAt(i, shirt);
    const skin = new Color().setHSL(0.07, 0.35, rng.range(0.2, 0.5));
    heads.setColorAt(i, skin);
    hands.setColorAt(2 * i, skin);
    hands.setColorAt(2 * i + 1, skin);
    hair.setColorAt(i, new Color().setHSL(0.08, 0.3, rng.range(0.02, 0.3)));
  });
  root.add(torsos, heads, hair, hands);

  const trays: Place[] = [];
  const cupBase: Place[] = [];
  list.forEach((p) => {
    if (!p.cup) return;
    const z = ROW_Z[p.row] - SEAT.trayAheadM;
    trays.push({ x: SEAT_X[p.col], y: SEAT.trayY, z });
    cupBase.push({ x: SEAT_X[p.col] + rng.range(-0.1, 0.1), y: SEAT.trayY + 0.01, z: z + 0.04 });
  });
  const pz = ROW_Z[PLAYER_ROW] - SEAT.trayAheadM;
  trays.push({ x: SEAT_X[0], y: SEAT.trayY, z: pz }, { x: SEAT_X[1], y: SEAT.trayY, z: pz });
  cupBase.push({ x: SEAT_X[0] + 0.08, y: SEAT.trayY + 0.01, z: pz + 0.03 });
  const tray = new MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.5 });
  root.add(instances(boxAt(0.4, 0.02, 0.28), tray, trays, 'cabin-trays'));
  const cupGeometry = new CylinderGeometry(0.036, 0.027, 0.09, 14, 1, true);
  cupGeometry.translate(0, 0.045, 0);
  const coffeeGeometry = new CircleGeometry(0.034, 14);
  coffeeGeometry.rotateX(-Math.PI / 2);
  coffeeGeometry.translate(0, 0.078, 0);
  const cups = instances(
    cupGeometry,
    new MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6, side: DoubleSide }),
    cupBase,
    'cabin-cups',
  );
  const coffee = instances(
    coffeeGeometry,
    new MeshStandardMaterial({ color: 0x3b2516, roughness: 0.2 }),
    cupBase,
    'cabin-coffee',
  );
  cups.frustumCulled = false;
  coffee.frustumCulled = false;
  root.add(cups, coffee);
  const biscuits = new InstancedMesh(
    boxAt(0.05, 0.009, 0.05),
    new MeshStandardMaterial({ color: 0xc8975a, roughness: 0.8 }),
    BISCUIT_MAX,
  );
  biscuits.name = 'cabin-biscuits';
  biscuits.frustumCulled = false;
  biscuits.castShadow = true;
  root.add(biscuits);
  return {
    torsos,
    heads,
    hair,
    hands,
    passengerBase,
    cups,
    coffee,
    cupBase,
    biscuits,
    biscuitBase: { x: SEAT_X[1] - 0.04, y: SEAT.trayY + 0.01, z: pz + 0.02 },
  };
}

/** Build the whole cabin; `view` is the first window texture (plate or live view). */
export function buildCabin(view: Texture): CabinParts {
  const root = new Group();
  root.name = 'cabin';
  shell(root);
  const strips = bins(root);
  seats(root);
  const w = windows(root, view);
  const crowd = people(root);
  const rz = ROW_Z[PLAYER_ROW];
  return {
    root,
    heroGlass: w.hero,
    sideGlass: w.side,
    heroShade: w.heroShade,
    strips,
    ...crowd,
    playerSeat: { x: SEAT_X[0], y: SEAT.panY + 0.03, z: rz + 0.04 },
    neighbourSeat: { x: SEAT_X[1], y: SEAT.panY + 0.03, z: rz + 0.04 },
  };
}
