/**
 * Set dressing of the grey office (round 23): partition trim, desk clutter and cable mess,
 * pedestals and filing cabinets, the hero printer's lid, panel and trays, kitchen fronts, the
 * coffee machine's carafe, the water cooler's taps, dying plants, the Grey Gentlemen's bowler
 * hats and cold ash trays, troffer louvres, ceiling diffusers, the clock's second hand and the
 * bank's posters. Everything static is merged by material into seven meshes plus one atlas
 * mesh for posters and notes, so the whole dressing costs about eight draw calls. Flat greys
 * only; no orange (the script keeps orange for the phone, the flowers and the zine).
 */
import {
  type BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial as StandardMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  type Texture,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { createRng } from '../../../util/random';
import { lineText } from '../../script/text';
import { boxAt, merge, type Place, placeMatrix } from './kit';
import {
  CLOCK,
  COUNTER_Y,
  DESK,
  DESK_X,
  deskPlaces,
  DRESSING,
  KITCHEN,
  PLAYER_DESK,
  PRINTER,
  ROOM,
  ROW_Z,
} from './layout';
import { paint, toTexture, wrapSign } from './screens';

/** Materials of the merged dressing meshes; grey values only. */
type Bucket = 'metal' | 'dark' | 'light' | 'paper' | 'grey' | 'plant' | 'glass';

/** Handles of the dressing. */
export interface OfficeDressing {
  /** Second hand of the wall clock; rotation.z is set per shot (layout clockSeconds). */
  secondHand: Object3D;
  /** Draw calls the dressing adds in the colour pass (for the budget test). */
  meshes: number;
  textures: Texture[];
}

const FONT = 'system-ui, sans-serif';

class Kit {
  readonly parts: Record<Bucket, BufferGeometry[]> = {
    metal: [],
    dark: [],
    light: [],
    paper: [],
    grey: [],
    plant: [],
    glass: [],
  };

  /** Add a geometry placed by p. */
  add(bucket: Bucket, geometry: BufferGeometry, p: Place): void {
    geometry.applyMatrix4(placeMatrix(p));
    this.parts[bucket].push(geometry);
  }

  /** Box w, h, d standing on p (yaw about its centre). */
  box(bucket: Bucket, w: number, h: number, d: number, p: Place): void {
    this.add(bucket, boxAt(w, h, d), p);
  }

  /** Upright cylinder standing on p. */
  cyl(bucket: Bucket, r0: number, r1: number, h: number, p: Place, seg = 10): void {
    const g = new CylinderGeometry(r0, r1, h, seg);
    g.translate(0, h / 2, 0);
    this.add(bucket, g, p);
  }
}

/** Partition trim: aluminium posts at every panel joint and a dark kick strip on both faces. */
function partitionTrim(kit: Kit): void {
  const blocks: [number, number][] = [
    [DESK_X[0] - DESK.widthM / 2, DESK_X[3] + DESK.widthM / 2],
    [DESK_X[4] - DESK.widthM / 2, DESK_X[6] + DESK.widthM / 2],
  ];
  const ph = DESK.partitionHeightM;
  for (const rowZ of ROW_Z) {
    for (const [x0, x1] of blocks) {
      for (let x = x0; x <= x1 + 1e-6; x += DESK.widthM) {
        kit.box('metal', 0.05, ph + 0.03, 0.085, { x, y: 0, z: rowZ });
      }
      kit.box('dark', x1 - x0, 0.07, 0.075, { x: (x0 + x1) / 2, y: 0, z: rowZ });
    }
  }
}

/** Under-desk pedestal with three drawers, its front towards the chair. */
function pedestal(kit: Kit, x: number, z: number, yaw: number): void {
  kit.box('metal', 0.4, 0.58, 0.52, { x, y: 0.02, z, yaw });
  const fx = Math.sin(yaw) * 0.265;
  const fz = Math.cos(yaw) * 0.265;
  [0.06, 0.24, 0.42].forEach((y, i) => {
    const h = i === 2 ? 0.15 : 0.16;
    kit.box('metal', 0.37, h, 0.012, { x: x + fx, y: y + 0.02, z: z + fz, yaw });
    kit.box('dark', 0.12, 0.014, 0.02, { x: x + fx * 1.04, y: y + h - 0.03, z: z + fz * 1.04, yaw });
  });
}

/** Sagging cable from a point under the desk top down to the floor and along it. */
function cable(kit: Kit, points: Vector3[], radius = 0.0065): void {
  const curve = new CatmullRomCurve3(points);
  kit.parts.dark.push(new TubeGeometry(curve, 10, radius, 3, false));
}

/** Clutter, cables and pedestals at every desk; the player's desk gets only a mouse and cable. */
function desks(kit: Kit, quality: 'low' | 'medium' | 'high'): void {
  const rng = createRng('intro:office:dressing');
  deskPlaces().forEach((d, i) => {
    const yaw = d.side === 1 ? 0 : Math.PI;
    const at = (dx: number, dz: number): { x: number; z: number } => ({
      x: d.x + dx,
      z: d.rowZ + d.side * dz,
    });
    // Mouse and pad right of the keyboard.
    const mouse = at(0.47, 0.55);
    kit.box('dark', 0.2, 0.003, 0.17, { ...mouse, y: DESK.heightM, yaw });
    kit.box('dark', 0.06, 0.025, 0.1, { ...mouse, y: DESK.heightM + 0.003, yaw: yaw + 0.15 });
    pedestal(kit, at(0.42, 0.33).x, at(0.42, 0.33).z, yaw);
    // Monitor cable over the back edge, a loop on the floor, into the power strip.
    if (quality !== 'low') {
      const top = at(0.2, 0.06);
      const floor = at(0.32, 0.12);
      const strip = at(0.05, 0.22);
      cable(kit, [
        new Vector3(top.x, DESK.heightM + 0.02, top.z),
        new Vector3(top.x + 0.03, DESK.heightM - 0.2, top.z),
        new Vector3(floor.x, 0.12, floor.z),
        new Vector3(floor.x - 0.05, 0.008, floor.z + d.side * 0.08),
        new Vector3(strip.x + 0.12, 0.012, strip.z),
      ]);
      kit.box('dark', 0.28, 0.035, 0.06, { ...strip, y: 0, yaw: yaw + 0.3 });
    }
    if (i === PLAYER_DESK) return;
    // Pinned memo on the partition, left of the monitor.
    if (rng.chance(0.7)) {
      const memo = at(-0.48 + rng.range(-0.08, 0.08), 0.033);
      kit.add('paper', new PlaneGeometry(0.21, 0.297), {
        ...memo,
        y: 1.0 + rng.range(-0.04, 0.06),
        yaw,
        roll: rng.range(-0.08, 0.08),
      });
    }
    // Desk phone or a tray stack on the left; a pen cup on the right.
    const left = at(-0.5, 0.27);
    if (rng.chance(0.55)) {
      kit.box('dark', 0.18, 0.05, 0.2, { ...left, y: DESK.heightM, yaw, pitch: 0.12 });
      kit.box('dark', 0.05, 0.04, 0.19, { x: left.x - 0.06, y: DESK.heightM + 0.05, z: left.z, yaw });
    } else {
      for (let k = 0; k < 2; k += 1) {
        kit.box('metal', 0.25, 0.06, 0.33, { ...left, y: DESK.heightM + k * 0.07, yaw });
        kit.box('paper', 0.21, 0.02, 0.29, { ...left, y: DESK.heightM + k * 0.07 + 0.01, yaw });
      }
    }
    if (rng.chance(0.6)) {
      const cup = at(0.6, 0.18);
      kit.cyl('grey', 0.035, 0.032, 0.1, { ...cup, y: DESK.heightM }, 8);
      for (let k = 0; k < 3; k += 1) {
        kit.cyl('dark', 0.004, 0.004, 0.15, {
          x: cup.x + (k - 1) * 0.012,
          y: DESK.heightM + 0.03,
          z: cup.z,
          roll: (k - 1) * 0.18,
        }, 4);
      }
    }
    // Sticky notes on the monitor bezel.
    if (rng.chance(0.45)) {
      const note = at(0.4, 0.17 - 0.021);
      kit.add('paper', new PlaneGeometry(0.06, 0.06), {
        ...note,
        y: DESK.heightM + 0.31,
        yaw: yaw + Math.PI,
        roll: rng.range(-0.25, 0.25),
      });
    }
  });
}

/** Four-drawer (tall) or two-drawer (lateral) filing cabinet, front towards yaw. */
function cabinet(kit: Kit, x: number, z: number, yaw: number, w: number, h: number, d: number,
  drawers: number): void {
  kit.box('metal', w, h, d, { x, y: 0, z, yaw });
  const fx = Math.sin(yaw) * (d / 2 + 0.006);
  const fz = Math.cos(yaw) * (d / 2 + 0.006);
  const step = (h - 0.06) / drawers;
  for (let k = 0; k < drawers; k += 1) {
    const y = 0.04 + k * step;
    kit.box('metal', w - 0.03, step - 0.02, 0.012, { x: x + fx, y, z: z + fz, yaw });
    kit.box('dark', 0.16, 0.022, 0.03, { x: x + fx, y: y + step * 0.62, z: z + fz, yaw });
    kit.box('paper', 0.09, 0.035, 0.016, { x: x + fx, y: y + step * 0.78, z: z + fz, yaw });
  }
}

/** Filing cabinets: tall ones by the printer, lateral ones under the north windows. */
function cabinets(kit: Kit): void {
  for (const c of DRESSING.tallCabinets) cabinet(kit, c.x, c.z, Math.PI, 0.47, 1.32, 0.62, 4);
  const { z, spans } = DRESSING.lowCabinets;
  const rng = createRng('intro:office:binders');
  for (const [x0, x1] of spans) {
    const n = Math.floor((x1 - x0) / 0.9);
    for (let k = 0; k < n; k += 1) {
      const x = x0 + 0.45 + k * 0.9;
      cabinet(kit, x, z, 0, 0.88, 0.75, 0.45, 2);
      // Binders lying in front of the window board on some of them.
      if (rng.chance(0.5)) {
        const count = 1 + rng.int(3);
        for (let b = 0; b < count; b += 1) {
          kit.box('grey', 0.3, 0.055, 0.25, {
            x: x - 0.2 + rng.range(-0.03, 0.03),
            y: 0.75 + b * 0.056,
            z: z + 0.11,
            yaw: rng.range(-0.12, 0.12),
          });
        }
      }
    }
  }
}

/** The hero printer: scanner lid, control panel, paper drawers, vents, boxes and a jam. */
function printer(kit: Kit): void {
  const { x, z, cabinetY: y } = PRINTER;
  kit.box('light', 0.54, 0.045, 0.44, { x, y: y + 0.22, z });
  kit.box('dark', 0.5, 0.012, 0.03, { x, y: y + 0.265, z: z + 0.2 });
  kit.box('dark', 0.17, 0.035, 0.1, { x: x + 0.16, y: y + 0.222, z: z - 0.22, pitch: -0.35 });
  kit.box('glass', 0.08, 0.004, 0.05, { x: x + 0.14, y: y + 0.255, z: z - 0.235, pitch: -0.35 });
  for (let k = 0; k < 2; k += 1) {
    const dy = 0.1 + k * 0.3;
    kit.box('light', 0.58, 0.26, 0.012, { x, y: dy, z: z - 0.255 });
    kit.box('dark', 0.2, 0.025, 0.025, { x, y: dy + 0.2, z: z - 0.265 });
  }
  for (let k = 0; k < 4; k += 1) {
    kit.box('dark', 0.006, 0.012, 0.3, { x: x + 0.262, y: y + 0.05 + k * 0.035, z });
  }
  kit.box('light', 0.32, 0.22, 0.24, { x: x - 0.68, y: 0, z: z + 0.15, yaw: 0.1 });
  kit.box('light', 0.32, 0.22, 0.24, { x: x - 0.66, y: 0.22, z: z + 0.13, yaw: -0.08 });
  kit.add('paper', new IcosahedronGeometry(0.045, 0), { x: x - 0.25, y: 0.035, z: z - 0.42 });
  kit.add('paper', new IcosahedronGeometry(0.04, 0), { x: x - 0.4, y: 0.03, z: z - 0.55 });
}

/** Kitchen fronts, coffee machine carafe and hopper, water cooler taps and cups, microwave. */
function kitchen(kit: Kit): void {
  const wall = ROOM.maxZ;
  const { counterMinX: x0, counterMaxX: x1 } = KITCHEN;
  const doors = 4;
  const step = (x1 - x0) / doors;
  for (let k = 0; k <= doors; k += 1) {
    const x = x0 + k * step;
    kit.box('dark', 0.008, 0.8, 0.006, { x, y: 0.02, z: wall - 0.622 });
    kit.box('dark', 0.008, 0.63, 0.006, { x, y: 1.51, z: wall - 0.352 });
  }
  kit.box('dark', x1 - x0, 0.008, 0.006, { x: (x0 + x1) / 2, y: 0.78, z: wall - 0.622 });
  for (let k = 0; k < doors; k += 1) {
    const x = x0 + (k + 0.5) * step + (k % 2 === 0 ? 0.2 : -0.2);
    kit.box('metal', 0.012, 0.12, 0.025, { x, y: 0.6, z: wall - 0.63 });
    kit.box('metal', 0.012, 0.12, 0.025, { x, y: 1.55, z: wall - 0.36 });
  }
  // Coffee machine: carafe on the plate, buttons, hopper lid.
  const cx = KITCHEN.coffeeX;
  kit.cyl('dark', 0.09, 0.09, 0.015, { x: cx + 0.3, y: COUNTER_Y, z: wall - 0.36 }, 12);
  kit.cyl('glass', 0.06, 0.07, 0.12, { x: cx + 0.3, y: COUNTER_Y + 0.015, z: wall - 0.36 }, 12);
  kit.cyl('dark', 0.035, 0.06, 0.03, { x: cx + 0.3, y: COUNTER_Y + 0.135, z: wall - 0.36 }, 12);
  kit.box('light', 0.3, 0.05, 0.3, { x: cx, y: COUNTER_Y + 0.5, z: wall - 0.3 });
  for (let k = 0; k < 3; k += 1) {
    kit.cyl('light', 0.012, 0.012, 0.01, {
      x: cx - 0.1 + k * 0.05,
      y: COUNTER_Y + 0.44,
      z: wall - 0.511,
      pitch: Math.PI / 2,
    }, 8);
  }
  // Microwave west of the pizza box.
  kit.box('light', 0.48, 0.28, 0.36, { x: x0 + 0.26, y: COUNTER_Y, z: wall - 0.24 });
  kit.box('dark', 0.3, 0.2, 0.006, { x: x0 + 0.21, y: COUNTER_Y + 0.04, z: wall - 0.42 });
  // Water cooler: taps, drip tray, cup tube on its side, the bottle's collar.
  const wx = KITCHEN.coolerX;
  const front = wall - 0.3 - 0.165;
  kit.box('dark', 0.2, 0.12, 0.02, { x: wx, y: 0.78, z: front });
  kit.box('light', 0.03, 0.04, 0.05, { x: wx - 0.05, y: 0.83, z: front - 0.02 });
  kit.box('light', 0.03, 0.04, 0.05, { x: wx + 0.05, y: 0.83, z: front - 0.02 });
  kit.box('dark', 0.22, 0.02, 0.08, { x: wx, y: 0.6, z: front - 0.03 });
  kit.cyl('light', 0.04, 0.04, 0.34, { x: wx + 0.2, y: 0.5, z: wall - 0.3 }, 10);
  kit.cyl('dark', 0.07, 0.09, 0.05, { x: wx, y: 1.0, z: wall - 0.3 }, 14);
}

/** Bowler hat as a lathe: brim and crown, axis +y. */
function bowler(): BufferGeometry {
  const profile = [
    [0.0, 0.0],
    [0.145, 0.0],
    [0.152, 0.01],
    [0.14, 0.018],
    [0.098, 0.016],
    [0.1, 0.07],
    [0.093, 0.112],
    [0.072, 0.138],
    [0.04, 0.151],
    [0.0, 0.154],
  ].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(profile, 14);
}

/** The Grey Gentlemen's touches: hats on hooks, a coat stand with a hat, cold ash trays. */
function greyTouches(kit: Kit): void {
  // Shelf with two bowler hats sitting upright (a clear silhouette), coat hooks under it.
  const { x0, x1, y } = DRESSING.hatRail;
  const wall = ROOM.maxZ;
  const mid = (x0 + x1) / 2;
  kit.box('metal', x1 - x0, 0.022, 0.3, { x: mid, y, z: wall - 0.15 });
  for (const dx of [-0.2, 0.2]) {
    kit.box('metal', 0.02, 0.16, 0.025, { x: mid + dx, y: y - 0.16, z: wall - 0.0125 });
    kit.box('metal', 0.02, 0.02, 0.24, { x: mid + dx, y: y - 0.16, z: wall - 0.12, pitch: 0.55 });
  }
  for (let k = 0; k < 3; k += 1) {
    const x = x0 + 0.08 + k * ((x1 - x0 - 0.16) / 2);
    kit.box('metal', 0.012, 0.012, 0.08, { x, y: y - 0.12, z: wall - 0.04, pitch: -0.4 });
  }
  kit.add('grey', bowler(), { x: x0 + 0.13, y: y + 0.022, z: wall - 0.16, yaw: 0.4 });
  kit.add('grey', bowler(), { x: x1 - 0.13, y: y + 0.022, z: wall - 0.15, yaw: -0.2, roll: 0.05 });
  const s = DRESSING.coatStand;
  kit.cyl('metal', 0.018, 0.022, 1.78, { x: s.x, y: 0, z: s.z }, 8);
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2;
    kit.box('metal', 0.34, 0.025, 0.035, { x: s.x + Math.cos(a) * 0.14, y: 0, z: s.z - Math.sin(a) * 0.14, yaw: a });
    kit.box('metal', 0.012, 0.012, 0.16, {
      x: s.x + Math.cos(a) * 0.06,
      y: 1.62,
      z: s.z - Math.sin(a) * 0.06,
      yaw: a + Math.PI / 2,
      pitch: -0.5,
    });
  }
  kit.add('grey', bowler(), { x: s.x, y: 1.76, z: s.z, roll: 0.08 });
  for (const a of DRESSING.ashTrays) {
    kit.cyl('glass', 0.07, 0.06, 0.025, { x: a.x, y: a.y, z: a.z }, 12);
    kit.cyl('grey', 0.0, 0.045, 0.018, { x: a.x, y: a.y + 0.02, z: a.z }, 8);
    const stub = new CylinderGeometry(0.009, 0.009, 0.07, 6);
    stub.rotateZ(Math.PI / 2 - 0.15);
    kit.add('grey', stub, { x: a.x + 0.035, y: a.y + 0.034, z: a.z, yaw: a.x });
  }
}

/** A plant that gave up: pot, soil, bent stems, drooping leaves and a few on the floor. */
function deadPlant(kit: Kit, x: number, z: number, scale: number, seed: string): void {
  const rng = createRng(seed);
  kit.cyl('grey', 0.17 * scale, 0.13 * scale, 0.34 * scale, { x, y: 0, z }, 12);
  kit.cyl('dark', 0.16 * scale, 0.16 * scale, 0.01, { x, y: 0.31 * scale, z }, 12);
  const leaf = new Shape();
  leaf.moveTo(0, 0);
  leaf.quadraticCurveTo(0.045, 0.07, 0, 0.16);
  leaf.quadraticCurveTo(-0.045, 0.07, 0, 0);
  const stems = 4;
  for (let k = 0; k < stems; k += 1) {
    const yaw = (k / stems) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const lean = rng.range(0.15, 0.45);
    const h = rng.range(0.55, 0.9) * scale;
    kit.cyl('plant', 0.006, 0.011, h, { x, y: 0.3 * scale, z, yaw, pitch: lean }, 4);
    const leaves = 3 + rng.int(3);
    for (let n = 0; n < leaves; n += 1) {
      const f = 0.35 + (n / leaves) * 0.6;
      const tip = new Vector3(0, f * h, 0).applyMatrix4(
        placeMatrix({ x, y: 0.3 * scale, z, yaw, pitch: lean }),
      );
      const g = new ShapeGeometry(leaf, 2);
      kit.add('plant', g, {
        x: tip.x,
        y: tip.y,
        z: tip.z,
        yaw: yaw + rng.range(-1.2, 1.2),
        pitch: Math.PI - rng.range(0.2, 0.7),
        sx: scale,
        sy: scale,
      });
    }
  }
  for (let k = 0; k < 4; k += 1) {
    const g = new ShapeGeometry(leaf, 2);
    g.rotateX(-Math.PI / 2);
    kit.add('plant', g, {
      x: x + rng.range(-0.45, 0.45),
      y: 0.004,
      z: z + rng.range(-0.4, 0.4),
      yaw: rng.range(0, Math.PI * 2),
    });
  }
}

/** Ceiling: square air diffusers between the light panels. */
function ceiling(kit: Kit): void {
  for (let x = -7.2; x <= 8; x += 4.8) {
    for (const z of [-3.6, 1.2, 3.6]) {
      kit.box('light', 0.6, 0.015, 0.6, { x, y: ROOM.heightM - 0.016, z });
      kit.box('dark', 0.34, 0.006, 0.34, { x, y: ROOM.heightM - 0.021, z });
    }
  }
}

/** Troffer face of the light panels: a parabolic louvre grid in a frame (128 x 256 px). */
function troffer(): CanvasTexture {
  const p = paint(128, 256);
  const { g } = p;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#c2c6ca';
  for (let i = 1; i < 4; i += 1) g.fillRect((i * 128) / 4 - 2, 0, 4, 256);
  for (let j = 1; j < 8; j += 1) g.fillRect(0, (j * 256) / 8 - 2, 128, 4);
  g.strokeStyle = '#8a8f94';
  g.lineWidth = 10;
  g.strokeRect(0, 0, 128, 256);
  return toTexture(p);
}

/** Slots of the poster atlas (3 x 2, each 2:3). */
const SLOT = { banked: 0, count: 1, idle: 2, printer: 3, pizza: 4, memo: 5 } as const;

function slotRect(slot: number): { x: number; y: number; w: number; h: number } {
  return { x: (slot % 3) * 341, y: Math.floor(slot / 3) * 512, w: 341, h: 512 };
}

function fit(g: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  weight: number, maxW: number): void {
  g.font = `${weight} ${size}px ${FONT}`;
  const w = g.measureText(value).width;
  if (w > maxW) g.font = `${weight} ${(size * maxW) / w}px ${FONT}`;
  g.fillText(value, x, y);
}

/** Icon of a bank poster, ink on paper: coin slot, stopwatch, or folded hands' padlock. */
function icon(g: CanvasRenderingContext2D, kind: 'coin' | 'watch' | 'lock', cx: number, cy: number,
  r: number): void {
  g.strokeStyle = '#1e2124';
  g.fillStyle = '#1e2124';
  g.lineWidth = r * 0.1;
  const face = (x: number, y: number, rr: number): void => {
    g.beginPath();
    g.arc(x, y, rr, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - rr * 0.7);
    g.moveTo(x, y);
    g.lineTo(x + rr * 0.45, y + rr * 0.1);
    g.stroke();
  };
  if (kind === 'coin') {
    // A clock-faced coin dropping into a bank slot.
    g.fillRect(cx - r * 1.1, cy + r * 0.75, r * 2.2, r * 0.5);
    g.fillStyle = '#e8e6df';
    g.fillRect(cx - r * 0.7, cy + r * 0.85, r * 1.4, r * 0.12);
    face(cx, cy - r * 0.15, r * 0.62);
  } else if (kind === 'watch') {
    face(cx, cy + r * 0.1, r * 0.85);
    g.fillRect(cx - r * 0.15, cy - r * 1.0, r * 0.3, r * 0.2);
    g.fillRect(cx - r * 0.06, cy - r * 0.82, r * 0.12, r * 0.1);
  } else {
    g.beginPath();
    g.arc(cx, cy - r * 0.25, r * 0.45, Math.PI, 0);
    g.stroke();
    g.fillRect(cx - r * 0.7, cy - r * 0.25, r * 1.4, r * 1.0);
    g.fillStyle = '#e8e6df';
    g.beginPath();
    g.arc(cx, cy + r * 0.15, r * 0.12, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx - r * 0.04, cy + r * 0.15, r * 0.08, r * 0.3);
  }
}

/** One bank poster in a slot: black frame, ink icon, slogan, the bank's name small. */
function bankPoster(g: CanvasRenderingContext2D, slot: number, key: string,
  kind: 'coin' | 'watch' | 'lock'): void {
  const { x, y, w, h } = slotRect(slot);
  g.fillStyle = '#1e2124';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#e8e6df';
  g.fillRect(x + w * 0.06, y + h * 0.045, w * 0.88, h * 0.91);
  icon(g, kind, x + w / 2, y + h * 0.3, w * 0.22);
  g.fillStyle = '#1e2124';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  wrapSign(lineText(key), 12).forEach((line, i) => {
    fit(g, line, x + w / 2, y + h * (0.6 + i * 0.075), h * 0.058, 800, w * 0.8);
  });
  g.fillRect(x + w * 0.2, y + h * 0.86, w * 0.6, 2);
  fit(g, lineText('office.dress.bank'), x + w / 2, y + h * 0.9, h * 0.03, 600, w * 0.7);
}

/** A taped note in a slot: tape strips, slightly uneven lines of text. */
function note(g: CanvasRenderingContext2D, slot: number, key: string): void {
  const { x, y, w, h } = slotRect(slot);
  g.fillStyle = '#eeece6';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#bfc0bc';
  g.fillRect(x + w * 0.1, y, w * 0.22, h * 0.05);
  g.fillRect(x + w * 0.68, y, w * 0.22, h * 0.05);
  g.fillStyle = '#26292c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = lineText(key).split(/\s+·\s+/).flatMap((part) => wrapSign(part, 11));
  lines.forEach((line, i) => {
    fit(g, line, x + w / 2, y + h * (0.2 + i * 0.12), h * (i === 0 ? 0.1 : 0.075),
      i === 0 ? 800 : 600, w * 0.88);
  });
}

/** A memo without words: heading bar, lines and a little bar chart going sideways. */
function memo(g: CanvasRenderingContext2D, slot: number): void {
  const { x, y, w, h } = slotRect(slot);
  g.fillStyle = '#e8e7e2';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#4c5055';
  g.fillRect(x + w * 0.1, y + h * 0.08, w * 0.5, h * 0.04);
  g.fillStyle = '#8d9196';
  for (let i = 0; i < 6; i += 1) g.fillRect(x + w * 0.1, y + h * (0.2 + i * 0.05), w * (0.8 - (i % 3) * 0.12), h * 0.014);
  g.fillStyle = '#5d6166';
  for (let i = 0; i < 5; i += 1) g.fillRect(x + w * (0.15 + i * 0.15), y + h * 0.86 - h * 0.18, w * 0.09, h * 0.18);
}

/** Poster and note atlas, 1024 x 1024 at most (half on low). */
function atlas(scale: number): CanvasTexture {
  const p = paint(1024, 1024);
  const { g } = p;
  g.fillStyle = '#d9d9d5';
  g.fillRect(0, 0, 1024, 1024);
  bankPoster(g, SLOT.banked, 'office.dress.poster.banked', 'coin');
  bankPoster(g, SLOT.count, 'office.dress.poster.count', 'watch');
  bankPoster(g, SLOT.idle, 'office.dress.poster.idle', 'lock');
  note(g, SLOT.printer, 'office.dress.printer');
  note(g, SLOT.pizza, 'office.dress.pizza');
  memo(g, SLOT.memo);
  if (scale >= 1) return toTexture(p);
  const small = paint(512, 512);
  small.g.drawImage(p.canvas, 0, 0, 512, 512);
  return toTexture(small);
}

/** Plane w x h mapped onto an atlas slot. */
function slotPlane(slot: number, w: number, h: number): PlaneGeometry {
  const g = new PlaneGeometry(w, h);
  const { x, y } = slotRect(slot);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (x + uv.getX(i) * 341) / 1024, 1 - (y + (1 - uv.getY(i)) * 512) / 1024);
  }
  return g;
}

/** Posters and notes merged into one mesh over the atlas. */
function posters(root: Group, textures: Texture[], scale: number): Mesh {
  const tex = atlas(scale);
  textures.push(tex);
  const parts: BufferGeometry[] = [];
  const put = (g: BufferGeometry, p: Place): void => {
    g.applyMatrix4(placeMatrix(p));
    parts.push(g);
  };
  const { banked, count, idle } = DRESSING.posters;
  put(slotPlane(SLOT.banked, 0.5, 0.75), banked);
  put(slotPlane(SLOT.count, 0.4, 0.6), count);
  put(slotPlane(SLOT.idle, 0.5, 0.75), idle);
  put(slotPlane(SLOT.printer, 0.21, 0.315), {
    x: PRINTER.x + 0.05,
    y: 1.22,
    z: ROOM.maxZ - 0.012,
    yaw: Math.PI,
    roll: 0.04,
  });
  put(slotPlane(SLOT.pizza, 0.21, 0.315), {
    x: KITCHEN.coffeeX - 0.5,
    y: 1.84,
    z: ROOM.maxZ - 0.352,
    yaw: Math.PI,
    roll: -0.05,
  });
  const mesh = new Mesh(merge(parts), new MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  mesh.name = 'office-dressing-posters';
  root.add(mesh);
  return mesh;
}

/** Second hand of the wall clock with its counterweight, pivot at the clock centre. */
function secondHand(root: Group): Object3D {
  const g = new Group();
  const hub = new CylinderGeometry(0.008, 0.008, 0.006, 10);
  hub.rotateX(Math.PI / 2);
  const hand = new Mesh(
    merge([
      boxAt(0.004, CLOCK.radiusM * 1.05, 0.002, 0, -0.035, 0),
      boxAt(0.014, 0.03, 0.002, 0, -0.04, 0),
      hub,
    ]),
    new MeshBasicMaterial({ color: 0x2a2c2f }),
  );
  g.add(hand);
  g.position.set(CLOCK.x, CLOCK.y, CLOCK.z - 0.036);
  // Faces the room (-z) like the other hands; the set negates the angle.
  g.rotation.y = Math.PI;
  g.name = 'office-clock-seconds';
  root.add(g);
  return g;
}

const MATERIALS: Record<Bucket, () => StandardMaterial> = {
  metal: () => new MeshStandardMaterial({ color: 0x868a8f, roughness: 0.5, metalness: 0.45 }),
  dark: () => new MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.6 }),
  light: () => new MeshStandardMaterial({ color: 0xc3c4c3, roughness: 0.55 }),
  paper: () => new MeshStandardMaterial({ color: 0xe3e2dc, roughness: 0.9, side: DoubleSide }),
  grey: () => new MeshStandardMaterial({ color: 0x55585c, roughness: 0.85 }),
  plant: () => new MeshStandardMaterial({ color: 0x6a6f5a, roughness: 0.9, side: DoubleSide }),
  glass: () => new MeshStandardMaterial({ color: 0xa7abae, roughness: 0.2, metalness: 0.3 }),
};

/** Buckets whose meshes cast shadows (large furniture); clutter does not. */
const SHADOWS: ReadonlySet<Bucket> = new Set(['metal', 'light']);

/**
 * Build the dressing under root and give the light panels their troffer face. quality 'low'
 * drops the cables and halves the atlas.
 */
export function buildDressing(
  root: Group,
  quality: 'low' | 'medium' | 'high',
  panels: readonly MeshBasicMaterial[],
): OfficeDressing {
  const scale = quality === 'low' ? 0.5 : 1;
  const textures: Texture[] = [];
  const kit = new Kit();
  partitionTrim(kit);
  desks(kit, quality);
  cabinets(kit);
  printer(kit);
  kitchen(kit);
  greyTouches(kit);
  DRESSING.plants.forEach((p, i) => deadPlant(kit, p.x, p.z, p.scale, `intro:office:plant:${i}`));
  ceiling(kit);
  let meshes = 0;
  for (const bucket of Object.keys(kit.parts) as Bucket[]) {
    const list = kit.parts[bucket];
    if (list.length === 0) continue;
    const mesh = new Mesh(merge(list), MATERIALS[bucket]());
    mesh.name = `office-dressing-${bucket}`;
    mesh.castShadow = SHADOWS.has(bucket);
    mesh.receiveShadow = true;
    root.add(mesh);
    meshes += 1;
  }
  posters(root, textures, scale);
  meshes += 1;
  const louvre = troffer();
  textures.push(louvre);
  for (const m of panels) {
    m.map = louvre;
    m.needsUpdate = true;
  }
  const hand = secondHand(root);
  meshes += 1;
  return { secondHand: hand, meshes, textures };
}
