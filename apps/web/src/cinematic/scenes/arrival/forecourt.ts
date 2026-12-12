/**
 * Camera set for shots 20 to 24: the arrivals front of an invented terminal (glass wall,
 * sliding doors, canopy, calcada paving, palms) and a corner of the baggage hall with one belt.
 * No collision. Frame: x along the facade, +z out of the terminal, y = 0 on the paving.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RepeatWrapping,
  TorusGeometry,
} from 'three';
import { getTextureSet } from '../../../render/textures';
import type { Rng } from '../../../util/random';
import { lineText } from '../../script/text';
import {
  AIRPORT_ART,
  artSize,
  paintArrivals,
  paintBankAd,
  paintBelt,
  paintedCanvas,
  paintWelcome,
} from './airport-art';
import type { Kit } from './kit';
import { mergeStaticMeshes } from './merge';
import { createPalm } from './props';

/** Layout of the forecourt set, metres in its frame. */
export const FORECOURT = {
  /** Plane of the glass facade. */
  facadeZ: -6,
  /** Kerb between paving and road. */
  kerbZ: 1.5,
  roadWidthM: 7,
  halfLengthM: 34,
  hallDepthM: 18,
  hallHeightM: 6.2,
  doorHalfWidthM: 1.5,
  doorHeightM: 2.7,
  /** Centre of the baggage belt loop, its straight half length and turn radius. */
  belt: { x: 7, z: -15, halfM: 3.2, radiusM: 1.3, topY: 0.42 },
  beltMps: 0.55,
  roadY: -0.14,
  /** Extent of the base slab around the set, used for the skirt in the world. */
  slab: { minX: -40, maxX: 40, minZ: -26, maxZ: 26 },
} as const;

/** The built set. */
export interface ForecourtSet {
  readonly root: Group;
  /** Open the sliding doors: 0 closed, 1 open. */
  setDoors(open: number): void;
  readonly beltLengthM: number;
  /** Pose the slats by absolute distance so seeking the shot works. */
  moveBelt(distanceM: number): void;
  /** Point on the belt loop for u in [0, 1): position and heading of the travel direction. */
  beltPoint(u: number): { x: number; y: number; z: number; heading: number };
}

/** Material from a texture set with UVs in metres / repeat. */
function textured(
  kit: Kit,
  name: string,
  tint: number,
  roughness = 0.8,
): MeshStandardMaterial {
  const set = getTextureSet(name);
  const material = kit.material({
    color: tint,
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    roughness,
  });
  material.userData.repeatMeters = set.repeatMeters;
  return material;
}

/** Horizontal plane of w x d metres whose UVs repeat every repeatM. */
function groundPlane(w: number, d: number, repeatM: number): PlaneGeometry {
  const geometry = new PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (uv.getX(i) * w) / repeatM, (uv.getY(i) * d) / repeatM);
  }
  return geometry;
}

function repeatOf(material: Material): number {
  const value = (material.userData as { repeatMeters?: unknown }).repeatMeters;
  return typeof value === 'number' && value > 0 ? value : 2;
}

/** Build the forecourt set. */
export function createForecourt(kit: Kit, rng: Rng): ForecourtSet {
  const F = FORECOURT;
  const root = new Group();
  root.name = 'arrival-forecourt';
  const L = F.halfLengthM;
  const plaster = kit.material({ color: 0xf1eee6, roughness: 0.85 });
  const concrete = textured(kit, 'concrete', 0xd9d6cf);
  const calcada = textured(kit, 'calcada', 0xffffff, 0.85);
  const asphalt = textured(kit, 'asphalt', 0xffffff, 0.9);
  const grass = textured(kit, 'grass', 0xb9c9a0, 0.95);
  const frame = kit.material({ color: 0x3a3f45, roughness: 0.4, metalness: 0.6 });
  const glass = kit.material({
    color: 0x9fb6c4,
    roughness: 0.06,
    metalness: 0.85,
    transparent: true,
    opacity: 0.27,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
  });
  const floor = textured(kit, 'concrete', 0xe5dfd6, 0.38);
  const rubber = kit.material({ color: 0x232427, roughness: 0.8 });
  const steel = kit.material({ color: 0xb8bcc1, roughness: 0.3, metalness: 0.8 });
  const panel = kit.track(new MeshBasicMaterial({ color: 0xfff6e2 }));

  // Ground: base slab with skirt, paving, road, far verge.
  // The foundation must sit below the asphalt, otherwise it buries the road markings.
  const slab = F.slab;
  kit.mesh(root, new BoxGeometry(slab.maxX - slab.minX, 12, slab.maxZ - slab.minZ), concrete,
    (slab.minX + slab.maxX) / 2, F.roadY - 6.02, (slab.minZ + slab.maxZ) / 2);
  const pavingDepth = F.kerbZ - F.facadeZ;
  kit.mesh(root, groundPlane(L * 2, pavingDepth, repeatOf(calcada)), calcada, 0, 0.003,
    F.facadeZ + pavingDepth / 2);
  const roadZ = F.kerbZ + F.roadWidthM / 2;
  kit.mesh(root, groundPlane(L * 2, F.roadWidthM, repeatOf(asphalt)), asphalt, 0, F.roadY, roadZ);
  kit.mesh(root, new BoxGeometry(L * 2, 0.15, 0.2), concrete, 0, -0.07, F.kerbZ + 0.1);
  const vergeZ = F.kerbZ + F.roadWidthM;
  kit.mesh(root, new BoxGeometry(L * 2, 0.15, 0.2), concrete, 0, -0.07, vergeZ - 0.1);
  kit.mesh(root, groundPlane(L * 2, slab.maxZ - vergeZ, repeatOf(grass)), grass, 0, 0.002,
    (vergeZ + slab.maxZ) / 2);
  const lines = kit.track(new MeshBasicMaterial({ color: 0xe8e4d8 }));
  for (let x = -L + 2; x < L; x += 6) {
    kit.mesh(root, new PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2), lines, x, F.roadY + 0.005, roadZ)
      .castShadow = false;
  }

  // Crossing in front of the exit, clear of the coach bay.
  for (let i = -2; i <= 2; i++) {
    kit.mesh(root, new PlaneGeometry(0.36, F.roadWidthM - 1.1).rotateX(-Math.PI / 2),
      lines, i * 0.71, F.roadY + 0.01, roadZ).castShadow = false;
  }

  // Terminal box: glass front with mullions, white band, roof, closed ends.
  const fz = F.facadeZ;
  const hallBack = fz - F.hallDepthM;
  const glassTop = 8.5;
  const band = 3.2;
  kit.mesh(root, new BoxGeometry(L * 2, band, 0.5), plaster, 0, glassTop + band / 2, fz - 0.2);
  kit.mesh(root, new BoxGeometry(L * 2 + 1, 0.6, F.hallDepthM + 1), plaster, 0,
    glassTop + band + 0.3, fz - F.hallDepthM / 2);
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(0.6, glassTop + band, F.hallDepthM), plaster, side * L,
      (glassTop + band) / 2, fz - F.hallDepthM / 2);
  }
  kit.mesh(root, new BoxGeometry(L * 2, glassTop + band, 0.4), plaster, 0, (glassTop + band) / 2,
    hallBack);
  const door = F.doorHalfWidthM;
  const leftGlass = L - door;
  for (const side of [-1, 1]) {
    const pane = kit.mesh(root, new PlaneGeometry(leftGlass, glassTop), glass,
      side * (door + leftGlass / 2), glassTop / 2, fz);
    pane.castShadow = false;
    pane.receiveShadow = false;
  }
  kit.mesh(root, new PlaneGeometry(door * 2, glassTop - F.doorHeightM - 0.2), glass, 0,
    F.doorHeightM + 0.2 + (glassTop - F.doorHeightM - 0.2) / 2, fz).castShadow = false;
  for (let x = -L; x <= L + 0.01; x += 2.4) {
    if (Math.abs(x) < door + 0.2) continue;
    kit.mesh(root, new BoxGeometry(0.08, glassTop, 0.16), frame, x, glassTop / 2, fz);
  }
  for (const y of [0.05, 3.4, glassTop - 0.05]) {
    kit.mesh(root, new BoxGeometry(L * 2, 0.1, 0.16), frame, 0, y, fz);
  }
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(0.14, F.doorHeightM + 0.2, 0.2), frame, side * (door + 0.07),
      (F.doorHeightM + 0.2) / 2, fz);
  }
  kit.mesh(root, new BoxGeometry(door * 2 + 0.3, 0.22, 0.24), frame, 0, F.doorHeightM + 0.11, fz);
  const doors: Object3D[] = [];
  for (const side of [-1, 1]) {
    const leaf = kit.mesh(root, new BoxGeometry(door, F.doorHeightM, 0.04), glass,
      side * (door / 2), F.doorHeightM / 2, fz + 0.05);
    leaf.castShadow = false;
    leaf.userData.keep = true;
    kit.mesh(leaf, new BoxGeometry(door, 0.06, 0.06), frame, 0, F.doorHeightM / 2 - 0.03, 0);
    kit.mesh(leaf, new BoxGeometry(0.05, F.doorHeightM, 0.06), frame, side * (door / 2 - 0.025),
      0, 0);
    // The camera approaches from inside. Safety bands move with the panes.
    for (const y of [-0.33, -0.26]) {
      kit.mesh(leaf, new BoxGeometry(door, 0.024, 0.046), frame, 0, y, 0);
    }
    for (let i = 0; i < 8; i++) {
      kit.mesh(leaf, new BoxGeometry(0.075, 0.075, 0.046), frame, (i - 3.5) * 0.18,
        0.11, 0).rotation.z = Math.PI / 4;
    }
    mergeStaticMeshes(leaf, (geometry) => kit.track(geometry));
    doors.push(leaf);
  }

  // Entry mat, sill grooves and a lintel light around the automatic doors.
  kit.mesh(root, new BoxGeometry(3.6, 0.012, 1.92), rubber, 0, 0.008, fz - 1.08);
  for (let i = 0; i < 16; i++) {
    kit.mesh(root, new BoxGeometry(3.55, 0.007, 0.024), frame, 0, 0.016, fz - 0.2 - 0.117 * i);
  }
  kit.mesh(root, new BoxGeometry(2 * door, 0.045, 0.012), panel, 0, F.doorHeightM + 0.1,
    fz - 0.124).castShadow = false;

  // Canopy over the kerb on slim columns, with the Arrivals sign on its fascia.
  const canopyY = 5.4;
  const canopyFront = F.kerbZ + 1;
  const canopyDepth = canopyFront - fz;
  kit.mesh(root, new BoxGeometry(L * 2, 0.35, canopyDepth), plaster, 0, canopyY,
    fz + canopyDepth / 2);
  for (let x = -L + 4; x < L; x += 9) {
    kit.mesh(root, new CylinderGeometry(0.14, 0.14, canopyY, 12), plaster, x, canopyY / 2,
      canopyFront - 0.6);
  }
  for (let x = -15; x <= 15; x += 3) {
    kit.mesh(root, new BoxGeometry(0.085, 0.15, canopyDepth), frame, x, canopyY - 0.245,
      fz + canopyDepth / 2);
    kit.mesh(root, new PlaneGeometry(0.06, 4.6).rotateX(Math.PI / 2), panel, x,
      canopyY - 0.325, fz + canopyDepth / 2).castShadow = false;
  }
  const arrivalsPx = artSize(AIRPORT_ART.arrivals);
  const sign = paintedCanvas(kit, AIRPORT_ART.arrivals, arrivalsPx.width, arrivalsPx.height,
    paintArrivals(lineText('arrival.s20.sign.arrivals')));
  if (sign) {
    const signMaterial = kit.material({ map: sign, roughness: 0.6, emissive: 0xffffff,
      emissiveMap: sign, emissiveIntensity: 0.25 });
    // 4.6 m wide at the picture's aspect (about 0.86 m high).
    const signH = (4.6 * arrivalsPx.height) / arrivalsPx.width;
    kit.mesh(root, new PlaneGeometry(4.6, signH), signMaterial, 0, canopyY + 0.68,
      canopyFront + 0.01).castShadow = false;
    kit.mesh(root, new BoxGeometry(4.8, 1.0, 0.12), frame, 0, canopyY + 0.68, canopyFront - 0.06);
  }

  // Street furniture: bollards on the kerb, a bench, palms in planters, palms across the road.
  for (let x = -L + 3; x < L; x += 3) {
    if (Math.abs(x) < 6) continue;
    kit.mesh(root, new CylinderGeometry(0.09, 0.11, 0.85, 10), frame, x, 0.42, F.kerbZ - 0.35);
  }
  const bench = new Group();
  bench.position.set(-6.5, 0, fz + 2.2);
  root.add(bench);
  kit.mesh(bench, new BoxGeometry(2, 0.06, 0.45), steel, 0, 0.45, 0);
  kit.mesh(bench, new BoxGeometry(2, 0.4, 0.05), steel, 0, 0.7, -0.2);
  for (const x of [-0.85, 0.85]) kit.mesh(bench, new BoxGeometry(0.06, 0.45, 0.45), frame, x,
    0.22, 0);
  for (const x of [-15, -8.5, 9, 16, 24, -23]) {
    const planter = new Group();
    planter.position.set(x, 0, fz + 2.6);
    root.add(planter);
    kit.mesh(planter, new CylinderGeometry(0.9, 0.8, 0.5, 18), concrete, 0, 0.25, 0);
    kit.mesh(planter, new CylinderGeometry(0.82, 0.82, 0.04, 18), grass, 0, 0.5, 0);
    const palm = createPalm(kit, rng.fork(`planter${x}`), rng.range(4.6, 6));
    palm.position.y = 0.45;
    planter.add(palm);
  }
  for (let x = -L + 2; x < L; x += rng.range(5, 8)) {
    const palm = createPalm(kit, rng.fork(`verge${x}`), rng.range(5.5, 8));
    palm.position.set(x, 0, vergeZ + rng.range(1.5, 4));
    root.add(palm);
  }

  // Hall corner: floor, ceiling lights, the belt loop with its sign.
  kit.mesh(root, groundPlane(L * 2, F.hallDepthM, repeatOf(floor)), floor, 0, 0.004,
    fz - F.hallDepthM / 2);
  for (let i = -9; i <= 9; i++) {
    kit.mesh(root, new PlaneGeometry(0.014, F.hallDepthM).rotateX(-Math.PI / 2),
      frame, i * 1.2, 0.007, fz - F.hallDepthM / 2).castShadow = false;
  }
  for (let i = 1; i < F.hallDepthM / 1.2; i++) {
    kit.mesh(root, new PlaneGeometry(22, 0.014).rotateX(-Math.PI / 2),
      frame, 0, 0.007, fz - i * 1.2).castShadow = false;
  }
  const ceiling = kit.mesh(root, new PlaneGeometry(L * 2, F.hallDepthM).rotateX(Math.PI / 2),
    plaster, 0, F.hallHeightM, fz - F.hallDepthM / 2);
  ceiling.castShadow = false;
  for (let x = -L + 3; x < L; x += 5) {
    for (let z = fz - 2.5; z > hallBack + 1; z -= 4) {
      kit.mesh(root, new PlaneGeometry(1.6, 0.5).rotateX(Math.PI / 2), panel, x,
        F.hallHeightM - 0.01, z).castShadow = false;
    }
  }
  const belt = F.belt;
  const beltGroup = new Group();
  beltGroup.position.set(belt.x, 0, belt.z);
  root.add(beltGroup);
  // Carousel: brushed steel skirt on a black kick base, overlapping rubber plates (a canvas
  // pattern, metres along the belt), a stainless lip and a rubber bumper round the edge.
  const plates = kit.canvas(256, 64, (ctx) => {
    ctx.fillStyle = '#3a3c40';
    ctx.fillRect(0, 0, 256, 64);
    for (let x = 0; x < 256; x += 32) {
      const g = ctx.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, '#26272a');
      g.addColorStop(0.2, '#4a4d52');
      g.addColorStop(1, '#383a3e');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 32, 64);
      ctx.fillStyle = '#121314';
      ctx.fillRect(x, 0, 2, 64);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 6; y < 64; y += 9) ctx.fillRect(0, y, 256, 1);
  });
  if (plates) {
    plates.wrapS = RepeatWrapping;
    plates.wrapT = RepeatWrapping;
  }
  const plateMat = plates
    ? kit.material({ map: plates, roughness: 0.75 })
    : rubber;
  // Ten repeats give eighty plates. Unroll the UVs continuously around both ends,
  // so the slats run in opposite directions on the two straight stretches.
  const straight = belt.halfM * 2;
  const r = belt.radiusM - 0.15;
  const arc = Math.PI * r;
  const loop = 2 * (straight + arc);
  const repeats = 10;
  const stops = [0];
  for (const offset of [0, straight + arc]) {
    for (let i = 0; i <= 32; i++) stops.push(offset + straight + arc * i / 32);
  }
  const strip = new PlaneGeometry(1, 1, stops.length - 1).rotateX(-Math.PI / 2);
  const vertices = strip.getAttribute('position');
  const uv = strip.getAttribute('uv');
  for (const [i, s] of stops.entries()) {
    const side = s <= straight + arc ? 1 : -1;
    const a = s === 0 ? 0 : (s - straight - (side < 0 ? straight + arc : 0)) / r;
    const x = s === 0 ? -belt.halfM : side * belt.halfM;
    for (const row of [0, 1]) {
      const v = row * stops.length + i;
      const radius = row ? belt.radiusM + 0.25 : belt.radiusM - 0.45;
      vertices.setXYZ(v, x + side * Math.sin(a) * radius, 0, side * Math.cos(a) * radius);
      uv.setXY(v, s * repeats / loop, 1 - row);
    }
  }
  kit.mesh(beltGroup, strip, plateMat, 0, belt.topY, 0);
  const kick = kit.material({ color: 0x15161a, roughness: 0.7 });
  kit.mesh(beltGroup, new BoxGeometry(belt.halfM * 2, 0.08, belt.radiusM * 2 + 0.44), kick, 0,
    0.04, 0);
  kit.mesh(beltGroup, new BoxGeometry(belt.halfM * 2, belt.topY - 0.14, belt.radiusM * 2 - 0.5),
    steel, 0, 0.08 + (belt.topY - 0.14) / 2, 0);
  const lipR = belt.radiusM + 0.25;
  for (const side of [-1, 1]) {
    // Straight run: skirt panels with seams, plates, lip and bumper.
    kit.mesh(beltGroup, new BoxGeometry(belt.halfM * 2, belt.topY - 0.1, 0.04), steel, 0,
      0.08 + (belt.topY - 0.1) / 2 - 0.02, side * (lipR - 0.02));
    for (let x = -belt.halfM + 1.1; x < belt.halfM; x += 1.1) {
      kit.mesh(beltGroup, new BoxGeometry(0.01, belt.topY - 0.14, 0.006), frame, x,
        0.08 + (belt.topY - 0.14) / 2, side * (lipR + 0.002));
    }
    kit.mesh(beltGroup, new CylinderGeometry(0.03, 0.03, belt.halfM * 2, 10)
      .rotateZ(Math.PI / 2), steel, 0, belt.topY - 0.01, side * lipR);
    kit.mesh(beltGroup, new CylinderGeometry(0.035, 0.035, belt.halfM * 2, 10)
      .rotateZ(Math.PI / 2), kick, 0, 0.12, side * (lipR + 0.01));
    // Turns.
    const start = side > 0 ? 0 : Math.PI;
    const turn = kit.mesh(beltGroup, new CylinderGeometry(lipR, lipR, belt.topY - 0.08, 32, 1,
      true, start, Math.PI), steel, side * belt.halfM, 0.08 + (belt.topY - 0.08) / 2, 0);
    turn.castShadow = true;
    kit.mesh(beltGroup, new CylinderGeometry(lipR + 0.02, lipR + 0.02, 0.08, 32, 1, true, start,
      Math.PI), kick, side * belt.halfM, 0.04, 0);
    kit.mesh(beltGroup, new CylinderGeometry(lipR - 0.01, lipR - 0.01, 0.02, 32, 1, false,
      start, Math.PI), kick, side * belt.halfM, belt.topY - 0.02, 0);
    const lip = new TorusGeometry(lipR, 0.03, 8, 32, Math.PI).rotateX(-Math.PI / 2)
      .rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    kit.mesh(beltGroup, lip, steel, side * belt.halfM, belt.topY - 0.01, 0);
  }
  // The walls of the hall (s20): a dark tiled dado and panel joints along the back wall and the
  // end wall behind the belt, there a welcome poster of the island and a lit ad of the
  // Time-Savings Bank from the office, still after the player (invented bank, docs/INTRO.md).
  // They were plain plaster (audit 2026-11-26).
  const wallZ = hallBack + 0.22;
  const endX = L - 0.32;
  const hallMidZ = fz - F.hallDepthM / 2;
  const dado = kit.material({ color: 0x5b5f64, roughness: 0.4 });
  const joint = kit.material({ color: 0xa9a49a, roughness: 0.9 });
  const jointH = F.hallHeightM - 1.2;
  kit.mesh(root, new BoxGeometry(L * 2, 1.15, 0.04), dado, 0, 0.575, wallZ);
  kit.mesh(root, new BoxGeometry(L * 2, 0.06, 0.07), steel, 0, 1.17, wallZ + 0.01);
  kit.mesh(root, new BoxGeometry(0.04, 1.15, F.hallDepthM), dado, endX, 0.575, hallMidZ);
  kit.mesh(root, new BoxGeometry(0.07, 0.06, F.hallDepthM), steel, endX - 0.01, 1.17, hallMidZ);
  for (let x = -L + 1.8; x < L; x += 1.8) {
    kit.mesh(root, new BoxGeometry(0.025, jointH, 0.02), joint, x, 1.2 + jointH / 2, wallZ)
      .castShadow = false;
  }
  for (let z = hallBack + 1.8; z < fz - 0.5; z += 1.8) {
    kit.mesh(root, new BoxGeometry(0.02, jointH, 0.025), joint, endX, 1.2 + jointH / 2, z)
      .castShadow = false;
  }
  const welcomePx = artSize(AIRPORT_ART.welcome);
  const welcome = paintedCanvas(kit, AIRPORT_ART.welcome, welcomePx.width, welcomePx.height,
    paintWelcome(lineText('arrival.s20.sign.welcome')));
  if (welcome) {
    const material = kit.track(new MeshBasicMaterial({ map: welcome }));
    kit.mesh(root, new PlaneGeometry(6, 3).rotateY(-Math.PI / 2), material, endX - 0.05, 3.1,
      F.belt.z + 1.5).castShadow = false;
    kit.mesh(root, new BoxGeometry(0.06, 3.2, 6.2), frame, endX - 0.01, 3.1, F.belt.z + 1.5);
  }
  const bankPx = artSize(AIRPORT_ART.bank);
  const bankAd = paintedCanvas(kit, AIRPORT_ART.bank, bankPx.width, bankPx.height,
    paintBankAd(lineText('arrival.s20.sign.bank'), lineText('arrival.s20.sign.bankline')));
  if (bankAd) {
    const material = kit.track(new MeshBasicMaterial({ map: bankAd }));
    kit.mesh(root, new PlaneGeometry(1.6, 2.4).rotateY(-Math.PI / 2), material, endX - 0.07, 2.6,
      F.belt.z - 4).castShadow = false;
    kit.mesh(root, new BoxGeometry(0.1, 2.55, 1.75), frame, endX - 0.02, 2.6, F.belt.z - 4);
  }
  // Two baggage trolleys parked by the wall.
  for (const [k, tx] of [[0, -2.2], [1, -1.4]] as const) {
    const trolley = new Group();
    trolley.position.set(belt.x + tx, 0, belt.z + belt.radiusM + 2.4 + k * 0.1);
    trolley.rotation.y = 0.2 + k * 0.08;
    root.add(trolley);
    kit.mesh(trolley, new BoxGeometry(0.55, 0.03, 0.85), frame, 0, 0.3, 0);
    kit.mesh(trolley, new BoxGeometry(0.55, 0.5, 0.03), frame, 0, 0.55, -0.42);
    for (const x of [-0.26, 0.26]) {
      kit.mesh(trolley, new CylinderGeometry(0.015, 0.015, 1, 6), steel, x, 0.75, -0.44)
        .rotation.x = -0.15;
      for (const z of [-0.35, 0.35]) {
        kit.mesh(trolley, new CylinderGeometry(0.07, 0.07, 0.04, 12).rotateZ(Math.PI / 2), kick,
          x, 0.07, z);
      }
    }
    kit.mesh(trolley, new CylinderGeometry(0.02, 0.02, 0.6, 8).rotateZ(Math.PI / 2), kick, 0,
      1.22, -0.52);
  }
  const beltPx = artSize(AIRPORT_ART.belt);
  const beltSign = paintedCanvas(kit, AIRPORT_ART.belt, beltPx.width, beltPx.height,
    paintBelt('3', lineText('arrival.s20.sign.belt')));
  if (beltSign) {
    const material = kit.track(new MeshBasicMaterial({ map: beltSign, side: DoubleSide }));
    kit.mesh(root, new PlaneGeometry(1.6, 0.5), material, belt.x, 3.2, belt.z).castShadow = false;
    kit.mesh(root, new CylinderGeometry(0.03, 0.03, F.hallHeightM - 3.45, 6), frame, belt.x,
      (F.hallHeightM + 3.45) / 2, belt.z);
  }

  mergeStaticMeshes(root, (geometry) => kit.track(geometry));
  return {
    root,
    beltLengthM: loop,
    moveBelt(distanceM: number): void {
      if (plates) plates.offset.x = -distanceM * repeats / loop;
    },
    setDoors(open: number): void {
      const k = Math.min(Math.max(open, 0), 1);
      doors[0].position.x = -door / 2 - k * door * 0.95;
      doors[1].position.x = door / 2 + k * door * 0.95;
    },
    beltPoint(u: number): { x: number; y: number; z: number; heading: number } {
      let s = (((u % 1) + 1) % 1) * loop;
      const y = belt.topY;
      if (s < straight) {
        return { x: belt.x - belt.halfM + s, y, z: belt.z + r, heading: Math.PI / 2 };
      }
      s -= straight;
      if (s < arc) {
        const a = s / r;
        return {
          x: belt.x + belt.halfM + Math.sin(a) * r,
          y,
          z: belt.z + Math.cos(a) * r,
          heading: Math.PI / 2 + a,
        };
      }
      s -= arc;
      if (s < straight) {
        return { x: belt.x + belt.halfM - s, y, z: belt.z - r, heading: -Math.PI / 2 };
      }
      s -= straight;
      const a = s / r;
      return {
        x: belt.x - belt.halfM - Math.sin(a) * r,
        y,
        z: belt.z - Math.cos(a) * r,
        heading: -Math.PI / 2 + a,
      };
    },
  };
}
