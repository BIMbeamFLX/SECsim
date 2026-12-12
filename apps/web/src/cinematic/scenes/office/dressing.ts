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
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial as StandardMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  ShapeGeometry,
  type Texture,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { loadArt2d } from '../../../art2d';
import { createRng } from '../../../util/random';
import { lineText } from '../../script/text';
import { boxAt, merge, type Place, placeMatrix } from './kit';
import {
  CLOCK,
  COOLER,
  COUNTER_Y,
  DESK,
  DESK_X,
  deskPlaces,
  DRESSING,
  KITCHEN,
  PILLARS,
  PIZZA,
  PLAYER_DESK,
  SCARF_DESK,
  PRINTER,
  ROOM,
  ROW_Z,
} from './layout';
import { OFFICE_ART, type Picture, paint, swapInPicture, toTexture, wrapSign } from './screens';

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

  /** Add a geometry placed by a full matrix. */
  addMatrix(bucket: Bucket, geometry: BufferGeometry, m: Matrix4): void {
    geometry.applyMatrix4(m);
    this.parts[bucket].push(geometry);
  }

  /** Square bar of thickness t from a to b (brackets, hooks, chair legs). */
  beam(bucket: Bucket, a: Vector3, b: Vector3, t: number): void {
    const dir = new Vector3().subVectors(b, a);
    const len = dir.length();
    const g = new BoxGeometry(t, t, len);
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir.normalize());
    const mid = new Vector3().addVectors(a, b).multiplyScalar(0.5);
    this.addMatrix(bucket, g, new Matrix4().compose(mid, q, new Vector3(1, 1, 1)));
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

/** Upright binders side by side towards +x, spines towards the chair, from (x, z). */
function binders(kit: Kit, x: number, z: number, yaw: number, count: number, seed: string): void {
  const rng = createRng(seed);
  for (let k = 0; k < count; k += 1) {
    const lean = k === count - 1 ? rng.range(0.15, 0.3) : rng.range(-0.03, 0.03);
    kit.box(k % 2 === 0 ? 'grey' : 'metal', 0.065, rng.range(0.29, 0.32), 0.27, {
      x: x + k * 0.07,
      y: DESK.heightM,
      z,
      yaw,
      roll: lean,
    });
  }
}

/** A loose stack of paper with a binder clip, yaw about its centre. */
function paperStack(kit: Kit, x: number, z: number, yaw: number, sheets: number,
  y: number = DESK.heightM): void {
  for (let k = 0; k < sheets; k += 1) {
    kit.box('paper', 0.21, 0.008, 0.297, {
      x: x + (k % 2) * 0.008,
      y: y + k * 0.008,
      z: z - (k % 3) * 0.006,
      yaw: yaw + (k - sheets / 2) * 0.05,
    });
  }
  kit.box('dark', 0.05, 0.014, 0.03, { x, y: y + sheets * 0.008, z: z - 0.14, yaw });
}

/** Clutter, cables and pedestals at every desk; the player's desk is kept clear for the phone. */
function desks(kit: Kit, quality: 'low' | 'medium' | 'high'): void {
  const rng = createRng('intro:office:dressing');
  const plants: readonly number[] = DRESSING.deskPlants;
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
    // Cable mess: the monitor cable over the back edge, a loop on the floor in front of the
    // pedestal, into a power strip; a second cable droops under the desk top.
    if (quality !== 'low') {
      const top = at(0.2, 0.06);
      const floor = at(0.02, 0.5);
      const strip = at(-0.2, 0.3);
      cable(kit, [
        new Vector3(top.x, DESK.heightM + 0.02, top.z),
        new Vector3(top.x + 0.03, DESK.heightM - 0.25, top.z),
        new Vector3(floor.x + 0.1, 0.1, floor.z),
        new Vector3(floor.x, 0.008, floor.z + d.side * 0.08),
        new Vector3(floor.x - 0.15, 0.008, floor.z - d.side * 0.05),
        new Vector3(strip.x + 0.12, 0.012, strip.z),
      ], 0.009);
      const under = at(-0.3, 0.45);
      cable(kit, [
        new Vector3(under.x - 0.25, DESK.heightM - 0.04, under.z),
        new Vector3(under.x, DESK.heightM - 0.3, under.z),
        new Vector3(under.x + 0.25, DESK.heightM - 0.05, under.z),
      ], 0.008);
      kit.box('dark', 0.28, 0.035, 0.06, { ...strip, y: 0, yaw: yaw + 0.3 });
    }
    if (i === PLAYER_DESK) {
      // Kept clear of the phone and the flowers (west of it): paper by the monitor, a pen,
      // coffee rings and two sticky notes on the monitor's edge.
      const stack = at(-0.18, 0.14);
      paperStack(kit, stack.x, stack.z, yaw + 0.25, 4);
      const pen = at(-0.02, 0.36);
      const penAt = { ...pen, y: DESK.heightM + 0.004, pitch: Math.PI / 2, yaw: yaw + 0.7 };
      kit.cyl('dark', 0.004, 0.004, 0.14, penAt, 5);
      // Two coffee rings next to the phone (s07, s08): the desk has seen better Mondays.
      const ring = at(-0.27, 0.42);
      for (const [dx, dz, r] of [[0, 0, 0.042], [0.035, 0.03, 0.04]] as const) {
        const g = new RingGeometry(r - 0.006, r, 20);
        g.rotateX(-Math.PI / 2);
        kit.add('grey', g, { x: ring.x + dx, y: DESK.heightM + 0.001, z: ring.z + dz });
      }
      for (const [dy, roll] of [[0.44, 0.08], [0.37, -0.12]] as const) {
        const n = at(-0.13, 0.17 - 0.021);
        kit.add('paper', new PlaneGeometry(0.065, 0.065), {
          ...n,
          y: DESK.heightM + dy,
          yaw: yaw + Math.PI,
          roll,
        });
      }
      return;
    }
    const hero = i === SCARF_DESK;
    // Pinned memo on the partition, left of the monitor.
    if (hero || rng.chance(0.7)) {
      const memo = at(-0.48 + rng.range(-0.08, 0.08), 0.033);
      kit.add('paper', new PlaneGeometry(0.21, 0.297), {
        ...memo,
        y: 1.0 + rng.range(-0.04, 0.06),
        yaw,
        roll: rng.range(-0.08, 0.08),
      });
    }
    // Left: a desk phone, a tray stack, or upright binders against the partition.
    const left = at(-0.5, 0.27);
    const pick = hero ? 0.5 : rng.next();
    if (pick < 0.35) {
      kit.box('dark', 0.18, 0.05, 0.2, { ...left, y: DESK.heightM, yaw, pitch: 0.12 });
      kit.box('dark', 0.05, 0.04, 0.19, { x: left.x - 0.06, y: DESK.heightM + 0.05, z: left.z, yaw });
    } else if (pick < 0.65) {
      for (let k = 0; k < 2; k += 1) {
        kit.box('metal', 0.25, 0.06, 0.33, { ...left, y: DESK.heightM + k * 0.07, yaw });
        kit.box('paper', 0.21, 0.02, 0.29, { ...left, y: DESK.heightM + k * 0.07 + 0.01, yaw });
      }
      if (hero) paperStack(kit, left.x, left.z, yaw + 0.35, 5, DESK.heightM + 0.13);
    } else {
      const b = at(-0.63, 0.18);
      binders(kit, b.x, b.z, yaw, 3 + rng.int(3), `intro:office:binders:${i}`);
    }
    // Right: the scarf colleague's desk is the hero (s05b): binders, paper, three sticky notes.
    if (hero) {
      const b = at(0.5, 0.17);
      binders(kit, b.x, b.z, yaw, 3, 'intro:office:binders:hero');
    } else if (plants.includes(i)) {
      const c = at(0.6, 0.16);
      deadPlant(kit, c.x, DESK.heightM, c.z, 0.38, `intro:office:deskplant:${i}`);
    } else if (rng.chance(0.6)) {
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
    const notes = hero ? 3 : rng.chance(0.45) ? 1 : 0;
    for (let k = 0; k < notes; k += 1) {
      const note = at(0.4, 0.17 - 0.021);
      kit.add('paper', new PlaneGeometry(0.06, 0.06), {
        ...note,
        y: DESK.heightM + 0.31 + k * 0.07,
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
  // Water cooler in the aisle: tap panel, taps, drip tray, the bottle's collar, a cup tube on
  // its side, a bin of crumpled cups.
  const { x: wx, z: wz } = COOLER;
  const front = wz + 0.165;
  kit.box('dark', 0.22, 0.14, 0.02, { x: wx, y: 0.76, z: front });
  kit.box('light', 0.035, 0.045, 0.06, { x: wx - 0.055, y: 0.8, z: front + 0.025 });
  kit.box('light', 0.035, 0.045, 0.06, { x: wx + 0.055, y: 0.8, z: front + 0.025 });
  kit.box('dark', 0.24, 0.025, 0.09, { x: wx, y: 0.56, z: front + 0.035 });
  kit.cyl('light', 0.04, 0.04, 0.34, { x: wx - 0.2, y: 0.55, z: wz }, 10);
  kit.cyl('dark', 0.07, 0.09, 0.05, { x: wx, y: 1.0, z: wz }, 14);
  kit.cyl('grey', 0.13, 0.11, 0.36, { x: wx + 0.33, y: 0, z: wz + 0.05 }, 12);
  for (let k = 0; k < 3; k += 1) {
    kit.add('paper', new IcosahedronGeometry(0.035, 0), {
      x: wx + 0.3 + k * 0.03,
      y: 0.37 + (k % 2) * 0.02,
      z: wz + 0.03 + k * 0.02,
    });
  }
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
  // Hat shelf on two triangular brackets, a hook board under it with two bowlers hanging on
  // their hooks, and a third bowler upright on the shelf.
  const { x0, x1, y } = DRESSING.hatRail;
  const wall = ROOM.maxZ;
  const mid = (x0 + x1) / 2;
  kit.box('metal', x1 - x0, 0.022, 0.3, { x: mid, y, z: wall - 0.15 });
  for (const bx of [x0 + 0.03, x1 - 0.03]) {
    kit.box('metal', 0.02, 0.24, 0.02, { x: bx, y: y - 0.24, z: wall - 0.01 });
    // Diagonal from the foot of the wall plate to the shelf's front underside.
    const foot = new Vector3(bx, y - 0.23, wall - 0.02);
    kit.beam('metal', foot, new Vector3(bx, y - 0.004, wall - 0.27), 0.02);
  }
  kit.box('dark', x1 - x0 - 0.08, 0.07, 0.02, { x: mid, y: y - 0.17, z: wall - 0.01 });
  for (const [hx, tilt] of [[x0 + 0.15, 0.22], [x1 - 0.15, 0.3]] as const) {
    // Hook: out and up from the board; the bowler sits on its tip, crown up, tipped forward.
    const tip = new Vector3(hx, y - 0.09, wall - 0.17);
    kit.beam('metal', new Vector3(hx, y - 0.14, wall - 0.02), tip, 0.016);
    kit.addMatrix('grey', bowler(), new Matrix4().compose(
      new Vector3(hx, tip.y - 0.1, tip.z),
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -tilt),
      new Vector3(1, 1, 1),
    ));
  }
  kit.add('grey', bowler(), { x: mid, y: y + 0.022, z: wall - 0.15, yaw: 0.4, roll: 0.03 });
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

/** Narrow leaf along +y, length l, half width w. */
function leafShape(l: number, w: number): Shape {
  const leaf = new Shape();
  leaf.moveTo(0, 0);
  leaf.quadraticCurveTo(w, l * 0.4, 0, l);
  leaf.quadraticCurveTo(-w, l * 0.4, 0, 0);
  return leaf;
}

/**
 * A plant that gave up: pot and soil, stems that rise a little and then arch over and hang
 * below their own peak, limp leaves hanging off them, one stem snapped, fallen leaves around
 * the pot. y is the floor (or desk) under the pot.
 */
function deadPlant(kit: Kit, x: number, y: number, z: number, scale: number, seed: string): void {
  const rng = createRng(seed);
  const potH = 0.34 * scale;
  kit.cyl('grey', 0.17 * scale, 0.13 * scale, potH, { x, y, z }, 12);
  kit.cyl('dark', 0.16 * scale, 0.16 * scale, 0.01, { x, y: y + potH - 0.03 * scale, z }, 12);
  const leaf = leafShape(0.2 * scale, 0.035 * scale);
  const down = new Vector3(0, -1, 0);
  const up = new Vector3(0, 1, 0);
  const stems = 5;
  for (let k = 0; k < stems; k += 1) {
    const yaw = (k / stems) * Math.PI * 2 + rng.range(-0.35, 0.35);
    const out = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const h = rng.range(0.42, 0.62) * scale;
    const reach = rng.range(0.26, 0.4) * scale;
    const snapped = k === 2;
    const base = new Vector3(x, y + potH - 0.02 * scale, z);
    const at = (r: number, v: number): Vector3 =>
      base.clone().addScaledVector(out, r * reach).add(new Vector3(0, v * h, 0));
    // Up, over the top, and down past the rim: the arch of a plant without water.
    const points = snapped
      ? [at(0, 0), at(0.08, 0.45), at(0.16, 0.62), at(0.34, 0.5), at(0.44, 0.08), at(0.46, -0.12)]
      : [at(0, 0), at(0.1, 0.5), at(0.32, 0.8), at(0.62, 0.72), at(0.86, 0.38), at(0.95, 0.12)];
    const curve = new CatmullRomCurve3(points);
    kit.parts.plant.push(new TubeGeometry(curve, 10, 0.007 * scale, 3, false));
    const leaves = 3 + rng.int(2);
    for (let n = 0; n < leaves; n += 1) {
      const t = 0.4 + (n / leaves) * 0.6;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      // Limp: mostly down, a little along the stem and out to one side.
      const side = new Vector3().crossVectors(tangent, up).normalize();
      const dir = tangent.clone().multiplyScalar(0.35)
        .addScaledVector(down, 1)
        .addScaledVector(side, (n % 2 === 0 ? 1 : -1) * rng.range(0.15, 0.45))
        .normalize();
      const q = new Quaternion().setFromUnitVectors(up, dir);
      const twist = new Quaternion().setFromAxisAngle(dir, rng.range(0, Math.PI));
      kit.addMatrix('plant', new ShapeGeometry(leaf, 3), new Matrix4().compose(
        p,
        twist.multiply(q),
        new Vector3(1, rng.range(0.8, 1.15), 1),
      ));
    }
    // The last leaf hangs straight down from the tip.
    kit.addMatrix('plant', new ShapeGeometry(leaf, 3), new Matrix4().compose(
      curve.getPointAt(1),
      new Quaternion().setFromUnitVectors(up, down),
      new Vector3(1, 0.9, 1),
    ));
  }
  // Fallen leaves on the floor around the pot, some dried dark.
  for (let k = 0; k < 5; k += 1) {
    const g = new ShapeGeometry(leaf, 2);
    g.rotateX(-Math.PI / 2);
    const r = rng.range(0.2, 0.45) * scale;
    const a = rng.range(0, Math.PI * 2);
    kit.add(k % 2 === 0 ? 'grey' : 'plant', g, {
      x: x + Math.sin(a) * r,
      y: y + 0.004,
      z: z + Math.cos(a) * r,
      yaw: rng.range(0, Math.PI * 2),
    });
  }
}

/** Window reveals and partly raised blinds frame the skyline in the long aisle shots. */
function trim(kit: Kit): void {
  const { minX, maxX, minZ, maxZ, windowTopM, heightM, mullionStepM } = ROOM;
  for (const { x, z } of PILLARS) {
    kit.box('dark', 0.47, 0.115, 0.47, { x, y: 0.001, z });
    kit.box('metal', 0.48, 0.016, 0.48, { x, y: 0.115, z });
    kit.box('grey', 0.49, 0.05, 0.49, { x, y: heightM - 0.052, z });
  }
  // One head rail spans each window bank. The vanes sit inside the glass.
  for (const west of [false, true]) {
    const length = (west ? maxZ - minZ : maxX - minX);
    const at = (distance: number, y: number): Place => ({
      x: minX + (west ? 0.145 : distance),
      y,
      z: minZ + (west ? distance : 0.145),
      yaw: west ? -Math.PI / 2 : 0,
    });
    kit.box('grey', length, 0.085, 0.11, at(length / 2, windowTopM - 0.04));
    kit.box('grey', length, 0.09, 0.025, {
      ...at(length / 2, 0.001),
      x: west ? minX + 0.012 : 0,
      z: west ? 0 : minZ + 0.012,
    });
    const span = 2 * mullionStepM;
    for (let start = 0; start < length; start += span) {
      const width = Math.min(length - start, span);
      const drop = (start / span) % 3;
      for (let i = 0; i < 2 + drop; i++) {
        const p = at(start + width / 2, windowTopM - 0.1 - i * 0.065);
        kit.box('metal', width - 0.035, 0.014, 0.085, { ...p, pitch: 0.46 });
      }
    }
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
const SLOT = { banked: 0, pillar: 1, idle: 2, printer: 3, pizza: 4, cooler: 5 } as const;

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

/**
 * One bank poster in a slot: black frame, ink icon, slogan, the bank's name small. big: a
 * short slogan in large type under a small icon, to read from across the floor. With its
 * picture (black frame and ink illustration in the top 40 %) the words fill the plain paper.
 */
function bankPoster(g: CanvasRenderingContext2D, slot: number, key: string,
  kind: 'coin' | 'watch' | 'lock', big = false, image: Picture = null): void {
  const { x, y, w, h } = slotRect(slot);
  if (image) {
    g.drawImage(image, x, y, w, h);
    g.fillStyle = '#1e2124';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    wrapSign(lineText(key), big ? 8 : 12).forEach((line, i) => {
      if (big) fit(g, line, x + w / 2, y + h * (0.5 + i * 0.14), h * 0.11, 900, w * 0.78);
      else fit(g, line, x + w / 2, y + h * (0.52 + i * 0.075), h * 0.058, 800, w * 0.8);
    });
    g.fillRect(x + w * 0.2, y + h * 0.86, w * 0.6, 2);
    fit(g, lineText('office.dress.bank'), x + w / 2, y + h * 0.9, h * 0.03, 600, w * 0.7);
    return;
  }
  g.fillStyle = '#1e2124';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#e8e6df';
  g.fillRect(x + w * 0.06, y + h * 0.045, w * 0.88, h * 0.91);
  icon(g, kind, x + w / 2, y + h * (big ? 0.2 : 0.3), w * (big ? 0.14 : 0.22));
  g.fillStyle = '#1e2124';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  wrapSign(lineText(key), big ? 8 : 12).forEach((line, i) => {
    if (big) fit(g, line, x + w / 2, y + h * (0.44 + i * 0.15), h * 0.12, 900, w * 0.78);
    else fit(g, line, x + w / 2, y + h * (0.6 + i * 0.075), h * 0.058, 800, w * 0.8);
  });
  g.fillRect(x + w * 0.2, y + h * 0.86, w * 0.6, 2);
  fit(g, lineText('office.dress.bank'), x + w / 2, y + h * 0.9, h * 0.03, 600, w * 0.7);
}

/**
 * A taped note in a slot: tape strips, slightly uneven lines of text. With its picture (taped,
 * or laminated under a sleeve) the words sit on the painted paper.
 */
function note(g: CanvasRenderingContext2D, slot: number, key: string, image: Picture = null): void {
  const { x, y, w, h } = slotRect(slot);
  if (image) {
    g.drawImage(image, x, y, w, h);
  } else {
    g.fillStyle = '#eeece6';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#bfc0bc';
    g.fillRect(x + w * 0.1, y, w * 0.22, h * 0.05);
    g.fillRect(x + w * 0.68, y, w * 0.22, h * 0.05);
  }
  g.fillStyle = '#26292c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = lineText(key).split(/\s+·\s+/).flatMap((part) => wrapSign(part, 11));
  lines.forEach((line, i) => {
    fit(g, line, x + w / 2, y + h * (0.2 + i * 0.12), h * (i === 0 ? 0.1 : 0.075),
      i === 0 ? 800 : 600, w * 0.88);
  });
}

/** The pictures of the poster atlas by slot (ORDERS-b3.md `b3-of-posters`, `b3-of-notes`). */
export const ATLAS_ART = {
  banked: OFFICE_ART.banked,
  pillar: OFFICE_ART.pillar,
  idle: OFFICE_ART.idle,
  printer: OFFICE_ART.taped,
  pizza: OFFICE_ART.taped,
  cooler: OFFICE_ART.laminated,
} as const;

/** Pictures of the atlas slots that have loaded; a missing one keeps its code drawing. */
type AtlasPictures = Partial<Record<keyof typeof ATLAS_ART, CanvasImageSource>>;

/** Poster and note atlas, 1024 x 1024 at most (half on low). */
function drawAtlas(scale: number, pictures: AtlasPictures = {}): ReturnType<typeof paint> {
  const p = paint(1024, 1024);
  const { g } = p;
  g.fillStyle = '#d9d9d5';
  g.fillRect(0, 0, 1024, 1024);
  const pic = (slot: keyof typeof ATLAS_ART): Picture => pictures[slot] ?? null;
  bankPoster(g, SLOT.banked, 'office.dress.poster.banked', 'coin', false, pic('banked'));
  bankPoster(g, SLOT.pillar, 'office.dress.poster.pillar', 'watch', true, pic('pillar'));
  bankPoster(g, SLOT.idle, 'office.dress.poster.idle', 'lock', false, pic('idle'));
  note(g, SLOT.printer, 'office.dress.printer', pic('printer'));
  note(g, SLOT.pizza, 'office.dress.pizza', pic('pizza'));
  note(g, SLOT.cooler, 'office.dress.cooler', pic('cooler'));
  if (scale >= 1) return p;
  const small = paint(512, 512);
  small.g.drawImage(p.canvas, 0, 0, 512, 512);
  return small;
}

/** The atlas texture: code drawings now, the pictures painted in once they have all settled. */
function atlas(scale: number): CanvasTexture {
  const texture = toTexture(drawAtlas(scale));
  const slots = Object.keys(ATLAS_ART) as (keyof typeof ATLAS_ART)[];
  void Promise.all(slots.map((slot) => loadArt2d(ATLAS_ART[slot]))).then((images) => {
    const pictures: AtlasPictures = {};
    slots.forEach((slot, i) => {
      const image = images[i];
      if (image) pictures[slot] = image;
    });
    if (Object.keys(pictures).length === 0) return;
    const canvas = texture.image as HTMLCanvasElement;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.drawImage(drawAtlas(scale, pictures).canvas, 0, 0, canvas.width, canvas.height);
    texture.needsUpdate = true;
  });
  return texture;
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
  put(slotPlane(SLOT.pillar, 0.4, 0.6), count);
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
  // The pizza note again, flat on the counter right of the box, inside the s05c top shot.
  put(slotPlane(SLOT.pizza, 0.14, 0.21), {
    x: PIZZA.x + 0.37,
    y: COUNTER_Y + 0.002,
    z: PIZZA.z + 0.12,
    yaw: 0.07,
    pitch: -Math.PI / 2,
  });
  // Laminated note on the water cooler's front.
  put(slotPlane(SLOT.cooler, 0.12, 0.18), {
    x: COOLER.x,
    y: 0.34,
    z: COOLER.z + 0.167,
    roll: -0.04,
  });
  const mesh = new Mesh(merge(parts), new MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  mesh.name = 'office-dressing-posters';
  root.add(mesh);
  return mesh;
}

/** The banner's canvas: code vinyl, or the painted one (grommets, sag) under the words. */
function bannerPaint(W: number, H: number, image: Picture = null): ReturnType<typeof paint> {
  const p = paint(W, H);
  const { g } = p;
  if (image) {
    g.drawImage(image, 0, 0, W, H);
    // Darken the vinyl under the white letters. The comic grade lifts its midtones.
    g.fillStyle = 'rgba(12,14,16,0.48)';
    g.fillRect(0, 0, W, H);
  } else {
    g.fillStyle = '#1e2124';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8e6df';
    g.fillRect(W * 0.012, H * 0.055, W * 0.976, H * 0.89);
  }
  // Pale words on the painted grey vinyl, dark ink on the code's pale one.
  g.fillStyle = image ? '#ecebe6' : '#1e2124';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = lineText('office.dress.poster.count').split(/(?<=\.)\s+/);
  lines.forEach((line, i) => {
    fit(g, line, W / 2, H * (0.3 + i * 0.36), H * 0.3, 900, W * 0.9);
  });
  g.textAlign = 'right';
  fit(g, lineText('office.dress.bank'), W * 0.965, H * 0.86, H * 0.075, 700, W * 0.3);
  return p;
}

/**
 * The bank's banner over the main aisle on two wires from the ceiling: one sentence per line,
 * large enough to read from the aisle camera. Own texture (1024 x 224, half on low), the
 * painted vinyl banner's aspect.
 */
function banner(kit: Kit, root: Group, textures: Texture[], scale: number): void {
  const b = DRESSING.banner;
  const W = Math.round(1024 * scale);
  const H = Math.round(224 * scale);
  const tex = toTexture(bannerPaint(W, H));
  swapInPicture(OFFICE_ART.banner, tex, (image) => bannerPaint(W, H, image));
  textures.push(tex);
  const material = new MeshStandardMaterial({ map: tex, roughness: 0.8, side: DoubleSide });
  const mesh = new Mesh(new PlaneGeometry(b.w, b.h), material);
  mesh.position.set(b.x, b.y + b.h / 2, b.z);
  mesh.name = 'office-dressing-banner';
  root.add(mesh);
  // Rod along the top edge and two wires up to the ceiling grid.
  kit.box('dark', b.w + 0.06, 0.02, 0.02, { x: b.x, y: b.y + b.h, z: b.z });
  for (const dx of [-b.w / 2 + 0.15, b.w / 2 - 0.15]) {
    kit.box('dark', 0.006, ROOM.heightM - b.y - b.h, 0.006, { x: b.x + dx, y: b.y + b.h, z: b.z });
  }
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

/**
 * Low task chair for the 45 colleague desks (about 250 triangles, clean edges for the ink
 * pass): five-star base on casters, gas lift, seat, tilted back on its stem, two armrests.
 * Front towards +z like the chair model; the player's own chair keeps the model.
 */
export function taskChairGeometry(): BufferGeometry {
  const kit = new Kit();
  for (let k = 0; k < 5; k += 1) {
    const a = (k / 5) * Math.PI * 2;
    const end = new Vector3(Math.sin(a) * 0.3, 0.07, Math.cos(a) * 0.3);
    kit.beam('dark', new Vector3(0, 0.09, 0), end, 0.04);
    kit.box('dark', 0.05, 0.05, 0.05, { x: end.x, y: 0, z: end.z, yaw: a });
  }
  kit.cyl('dark', 0.03, 0.03, 0.34, { x: 0, y: 0.08, z: 0 }, 8);
  kit.box('dark', 0.5, 0.08, 0.47, { x: 0, y: 0.42, z: 0.02 });
  kit.box('dark', 0.06, 0.24, 0.035, { x: 0, y: 0.42, z: -0.235 });
  kit.box('dark', 0.46, 0.5, 0.06, { x: 0, y: 0.6, z: -0.25, pitch: -0.12 });
  for (const x of [-0.25, 0.25]) {
    kit.box('dark', 0.03, 0.2, 0.04, { x, y: 0.46, z: -0.02 });
    kit.box('dark', 0.065, 0.03, 0.25, { x, y: 0.66, z: 0.0 });
  }
  return merge(kit.parts.dark);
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
  DRESSING.plants.forEach((p, i) => {
    deadPlant(kit, p.x, 0, p.z, p.scale, `intro:office:plant:${i}`);
  });
  trim(kit);
  ceiling(kit);
  banner(kit, root, textures, scale);
  let meshes = 1;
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
