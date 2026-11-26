/**
 * Packing set (INTRO.md chapter 2): a bedroom with the open orange suitcase on the bed. It is
 * the first real picture after the comic office (the bridge t10 drains into it), so it is a
 * room, not a table top: plank floor, two walls, a window the morning sun falls through onto
 * the bed, a bedside table with a lamp. In t10 the camera pushes in from the door, in s10 it
 * cranes up over the bed to the top view of PACK! (mg2), where the game draws the things in 2D
 * over the frozen picture, into a grid that matches the case (anchors CASE_A and CASE_B). In
 * mg2r the player sits on the closed lid, tape round it, a cable end sticking out like a tail.
 * The v1 jump cuts (packingCut) stay for any other shot. Own small scene, studio stage.
 *
 * Frame: metres, y up, bed centred at the origin along x, mattress top at 0.45 m; the window
 * wall stands at z = -1.2, the side wall at x = -2.3. Walls and furniture stay outside the top
 * view of shots.ts (top-down over the origin, -z up on screen), so PACK! sees bed and floor only.
 */
import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  type Object3D,
  type Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  type Texture,
  TorusKnotGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Anchor, CinematicContext, CinematicScene } from '../engine/types';
import { lineText } from '../script/text';
import { createKit, type Kit } from './arrival/kit';
import { type Figure, loadBuilder } from './office/figure';

/** Mattress top, metres. */
const BED_TOP_M = 0.45;
/** Suitcase shell: length along x, depth along z, height. */
export const CASE = { x: 0.15, z: 0.12, length: 0.78, depth: 0.52, height: 0.24 } as const;
/** Wall thickness of the shell. */
const WALL_M = 0.015;

/** The room: the window wall behind the bed and the side wall at its head, metres. */
export const ROOM = {
  backZ: -1.2,
  sideX: -2.3,
  heightM: 2.7,
  /** Window opening in the back wall: x range and y range. */
  window: { x0: -0.6, x1: 0.9, y0: 0.95, y1: 2.15 },
} as const;

/** Exposure the bedroom is lit for (the real look multiplies it by REAL_GAIN). */
export const PACKING_EXPOSURE = 0.6;

/** Corners of the inside of the case floor (min x and z, max x and z), set frame. */
export function caseCorners(): { a: [number, number, number]; b: [number, number, number] } {
  const y = BED_TOP_M + WALL_M;
  return {
    a: [CASE.x - CASE.length / 2 + WALL_M, y, CASE.z - CASE.depth / 2 + WALL_M],
    b: [CASE.x + CASE.length / 2 - WALL_M, y, CASE.z + CASE.depth / 2 - WALL_M],
  };
}

/** Where the player sits on the closed case in mg2r: hips on its front edge, facing +z. */
export function sitSpot(): { x: number; z: number; yaw: number } {
  return { x: CASE.x + 0.04, z: CASE.z + CASE.depth / 2 - 0.02, yaw: 0.3 };
}

/** How the set looks in a shot: lid angle, what is shown. */
export interface PackingPose {
  /** Lid angle, radians: 0 closed, PI open flat behind the case. */
  lid: number;
  /** v1 jump cut whose items are in the case, or -1 for an empty case. */
  items: number;
  sitting: boolean;
  /** Tape round the closed case and the cable end sticking out (mg2r). */
  taped: boolean;
}

/** Pose of the set for a shot id at t seconds into it. */
export function packingPose(shotId: string, t: number): PackingPose {
  if (shotId === 't10' || shotId === 's10' || shotId === 'mg2') {
    return { lid: LID_BY_CUT[0], items: -1, sitting: false, taped: false };
  }
  if (shotId === 'mg2r') {
    // KA-CHUNK! at 0.2 s: the player drops onto the lid; the tape goes round at 1.2 s.
    const closed = t >= 0.2 ? Math.PI * 0.025 : LID_BY_CUT[2];
    return { lid: closed, items: -1, sitting: t >= 0.2, taped: t >= 1.2 };
  }
  const cut = packingCut(t);
  return { lid: LID_BY_CUT[cut], items: cut, sitting: cut === 3, taped: false };
}
/** Lid angle per cut, radians: 0 closed, PI open flat behind the case. */
const LID_BY_CUT = [Math.PI * 0.97, Math.PI * 0.97, Math.PI * 0.42, Math.PI * 0.07] as const;
/** Seconds into the shot at which each jump cut starts. */
const CUTS_S = [0, 2, 4, 6] as const;

/** Index of the jump cut at t seconds into the shot. */
export function packingCut(t: number): number {
  let cut = 0;
  for (const [i, start] of CUTS_S.entries()) if (t >= start) cut = i;
  return cut;
}

interface Item {
  object: Object3D;
  /** First cut in which the item is in the case. */
  from: number;
}

function box(kit: Kit, parent: Object3D, size: [number, number, number], color: number,
  at: [number, number, number], yaw = 0): Object3D {
  const mesh = kit.mesh(parent, new BoxGeometry(...size),
    kit.material({ color, roughness: 0.8 }), ...at);
  mesh.rotation.y = yaw;
  return mesh;
}

/** A laptop: dark base and lid folded shut, a sticky note on top if labelled. */
function laptop(kit: Kit, parent: Object3D, label: string | null): Group {
  const group = new Group();
  box(kit, group, [0.34, 0.022, 0.24], 0x2b2d31, [0, 0.011, 0]);
  box(kit, group, [0.335, 0.004, 0.235], 0x3b3e44, [0, 0.024, 0]);
  if (label) {
    const texture = kit.canvas(128, 128, (g) => {
      g.fillStyle = '#f4e27a';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#2a2a2a';
      g.font = '600 26px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(label.split(' ').slice(0, 2).join(' '), 64, 56);
      g.fillText(label.split(' ').slice(2).join(' '), 64, 88);
    });
    const note = kit.mesh(group, new PlaneGeometry(0.09, 0.09).rotateX(-Math.PI / 2),
      kit.material({ color: 0xffffff, map: texture, roughness: 0.9 }), 0.08, 0.027, 0.04);
    note.rotation.y = 0.2;
  }
  parent.add(group);
  return group;
}

/** Create the packing set. */
export function createScene(): CinematicScene {
  const scene = new Scene();
  scene.name = 'intro-packing';
  scene.background = new Color(0x1a1b1e);
  const kit = createKit();
  const root = new Group();
  scene.add(root);
  const items: Item[] = [];
  let lid: Group | null = null;
  let tape: Object3D | null = null;
  let tail: Object3D | null = null;
  let figure: Figure | null = null;
  let ctx: CinematicContext | null = null;
  let sitting = false;

  /** A tiling canvas texture (planks, weave); null without a DOM. */
  function tiled(size: number, repeat: [number, number],
    draw: (g: CanvasRenderingContext2D, size: number) => void): Texture | null {
    const texture = kit.canvas(size, size, (g) => draw(g, size));
    if (!texture) return null;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(...repeat);
    return texture;
  }

  /** Walls, floor, window and the little furniture of the room. */
  function room(): void {
    const rng = ctx?.rng('room');
    const planks = tiled(512, [5, 4], (g, size) => {
      const rows = 4;
      for (let r = 0; r < rows; r += 1) {
        const shade = 96 + Math.round(rng?.range(-10, 10) ?? 0);
        g.fillStyle = `rgb(${shade + 38}, ${shade + 6}, ${shade - 26})`;
        g.fillRect(0, (r * size) / rows, size, size / rows);
        g.fillStyle = 'rgba(40, 26, 14, 0.5)';
        g.fillRect(0, (r * size) / rows, size, 3);
        g.fillRect((r * 197) % size, (r * size) / rows, 3, size / rows);
        g.strokeStyle = 'rgba(60, 40, 22, 0.16)';
        for (let i = 0; i < 5; i += 1) {
          const y = (r * size) / rows + 14 + i * 22 + (rng?.range(-4, 4) ?? 0);
          g.beginPath();
          g.moveTo(0, y);
          g.bezierCurveTo(size * 0.3, y + 5, size * 0.6, y - 5, size, y + 2);
          g.stroke();
        }
      }
    });
    kit.mesh(root, new PlaneGeometry(9, 7.2).rotateX(-Math.PI / 2),
      kit.material({ color: 0xffffff, map: planks, roughness: 0.7 }), 0.5, 0, 1.2);
    const rugMap = kit.canvas(256, 176, (g) => {
      g.fillStyle = '#8f8a84';
      g.fillRect(0, 0, 256, 176);
      g.strokeStyle = '#d9d2c6';
      g.lineWidth = 6;
      g.strokeRect(14, 14, 228, 148);
      g.strokeStyle = '#c96f2c';
      g.lineWidth = 3;
      g.strokeRect(26, 26, 204, 124);
    });
    kit.mesh(root, new PlaneGeometry(1.6, 1.1).rotateX(-Math.PI / 2),
      kit.material({ color: 0xffffff, map: rugMap, roughness: 1 }), 0.2, 0.004, 1.25);

    const plaster = kit.material({ color: 0xf3f0ea, roughness: 0.95 });
    const white = kit.material({ color: 0xf4f1ea, roughness: 0.6 });
    const { backZ, sideX, heightM: h, window: w } = ROOM;
    const t = 0.12;
    const x0 = sideX - t;
    const x1 = 4.2;
    const wall = (ax: number, ay: number, bx: number, by: number): Mesh =>
      kit.mesh(root, new BoxGeometry(bx - ax, by - ay, t), plaster,
        (ax + bx) / 2, (ay + by) / 2, backZ - t / 2);
    // The window wall, built round its opening so the sun really comes through it.
    wall(x0, 0, w.x0, h);
    wall(w.x1, 0, x1, h);
    wall(w.x0, 0, w.x1, w.y0);
    wall(w.x0, w.y1, w.x1, h);
    kit.mesh(root, new BoxGeometry(t, h, 5.4), plaster, sideX - t / 2, h / 2, backZ + 2.7 - t);
    // Skirting boards, window frame with a cross bar, the sill.
    kit.mesh(root, new BoxGeometry(x1 - x0, 0.09, 0.02), white, (x0 + x1) / 2, 0.045, backZ + 0.01);
    kit.mesh(root, new BoxGeometry(0.02, 0.09, 5.2), white, sideX + 0.01, 0.045, backZ + 2.6);
    const mid = (w.x0 + w.x1) / 2;
    const wide = w.x1 - w.x0;
    const high = w.y1 - w.y0;
    const frame: readonly (readonly [number, number, number, number])[] = [
      [mid, w.y0, wide + 0.1, 0.06],
      [mid, w.y1, wide + 0.1, 0.06],
      [w.x0, w.y0 + high / 2, 0.06, high],
      [w.x1, w.y0 + high / 2, 0.06, high],
      [mid, w.y0 + high / 2, 0.04, high],
      [mid, w.y0 + high * 0.62, wide, 0.04],
    ];
    for (const [fx, fy, fw, fh] of frame) {
      kit.mesh(root, new BoxGeometry(fw, fh, 0.06), white, fx, fy, backZ - 0.03);
    }
    kit.mesh(root, new BoxGeometry(wide + 0.2, 0.04, 0.2), white, mid, w.y0 - 0.02, backZ + 0.07);
    // The morning outside: a bright sky plane behind the glass (unlit, above 1 in the HDR target).
    const skyMap = kit.canvas(8, 128, (g) => {
      const fill = g.createLinearGradient(0, 0, 0, 128);
      fill.addColorStop(0, '#9cc4ea');
      fill.addColorStop(0.7, '#dce9f2');
      fill.addColorStop(1, '#f3ead9');
      g.fillStyle = fill;
      g.fillRect(0, 0, 8, 128);
    });
    const sky = kit.track(new MeshBasicMaterial({ color: new Color(2.2, 2.2, 2.2), map: skyMap }));
    const pane = kit.mesh(root, new PlaneGeometry(wide + 1.6, high + 1.6), sky,
      mid, w.y0 + high / 2, backZ - 0.5);
    pane.castShadow = false;
    pane.receiveShadow = false;
    // Curtains pushed to the sides, on a rod.
    const cloth = kit.material({ color: 0xcdb99a, roughness: 1 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        kit.mesh(root, new BoxGeometry(0.1, high + 0.35, 0.07), cloth,
          mid + side * (wide / 2 + 0.1 + i * 0.09), w.y0 + high / 2 - 0.05,
          backZ + 0.06 + (i % 2) * 0.03);
      }
    }
    const dark = kit.material({ color: 0x2f2c29, roughness: 0.5 });
    kit.mesh(root, new CylinderGeometry(0.012, 0.012, wide + 0.9, 8).rotateZ(Math.PI / 2), dark,
      mid, w.y1 + 0.16, backZ + 0.08);
    // Bedside table with a lamp, a framed picture, a shelf of books on the side wall.
    box(kit, root, [0.42, 0.5, 0.42], 0x6a4e36, [-1.98, 0.25, -0.86]);
    box(kit, root, [0.44, 0.02, 0.44], 0x7a5c40, [-1.98, 0.51, -0.86]);
    kit.mesh(root, new CylinderGeometry(0.05, 0.07, 0.03, 12), dark, -1.98, 0.535, -0.86);
    kit.mesh(root, new CylinderGeometry(0.01, 0.01, 0.26, 8), dark, -1.98, 0.67, -0.86);
    const shade = kit.mesh(root, new CylinderGeometry(0.09, 0.14, 0.18, 16, 1, true),
      kit.material({ color: 0xf1e3c4, roughness: 0.9, emissive: 0x6b5330, side: DoubleSide }),
      -1.98, 0.87, -0.86);
    shade.castShadow = false;
    const picture = kit.canvas(128, 96, (g) => {
      g.fillStyle = '#dfe9ee';
      g.fillRect(0, 0, 128, 96);
      g.fillStyle = '#5f8fb5';
      g.fillRect(0, 60, 128, 36);
      g.fillStyle = '#5c7a4a';
      g.beginPath();
      g.moveTo(18, 62);
      g.lineTo(50, 30);
      g.lineTo(70, 44);
      g.lineTo(88, 34);
      g.lineTo(114, 62);
      g.closePath();
      g.fill();
    });
    box(kit, root, [0.62, 0.48, 0.03], 0x2f2c29, [2.0, 1.55, backZ + 0.02]);
    kit.mesh(root, new PlaneGeometry(0.54, 0.4),
      kit.material({ color: 0xffffff, map: picture, roughness: 0.8 }), 2.0, 1.55, backZ + 0.04);
    box(kit, root, [0.2, 0.02, 0.9], 0x7a5c40, [sideX + 0.1, 1.52, 0.55]);
    const spines = [0xb5653f, 0x2d3a55, 0xd9c7a7, 0x5d6b3a, 0x6e2b33, 0xe8e6e0, 0x4a6a8f];
    spines.forEach((color, i) => {
      box(kit, root, [0.15, 0.2 + (i % 3) * 0.02, 0.045], color,
        [sideX + 0.1, 1.63 + (i % 3) * 0.01, 0.22 + i * 0.055]);
    });
  }

  function build(): void {
    room();
    // The bed with headboard, pillow and a rumpled duvet.
    const duvet = tiled(128, [3, 5], (g, size) => {
      g.fillStyle = '#74808d';
      g.fillRect(0, 0, size, size);
      g.fillStyle = 'rgba(255, 255, 255, 0.07)';
      g.fillRect(0, 0, size, size / 2);
      g.fillStyle = 'rgba(20, 30, 40, 0.1)';
      g.fillRect(0, 0, 6, size);
    });
    const cover = kit.material({ color: 0xffffff, map: duvet, roughness: 0.95 });
    box(kit, root, [2.1, 0.3, 1.5], 0x9a7650, [0, 0.15, 0]);
    box(kit, root, [0.06, 0.95, 1.5], 0x9a7650, [-1.08, 0.475, 0]);
    box(kit, root, [2.0, 0.15, 1.42], 0xd4cfc6, [0, 0.375, 0]);
    box(kit, root, [0.42, 0.12, 0.7], 0xece8e0, [-0.78, 0.5, 0], 0.05);
    kit.mesh(root, new BoxGeometry(0.42, 0.07, 1.44), cover, 0.78, 0.485, 0.02).rotation.y = -0.03;
    kit.mesh(root, new BoxGeometry(0.3, 0.05, 1.3), cover, 0.8, 0.54, 0.05).rotation.y = 0.08;

    // Suitcase: a shell with an open top and a lid hinged on its far edge (-z).
    const shell = new Group();
    shell.position.set(CASE.x, BED_TOP_M, CASE.z);
    root.add(shell);
    const caseColor = 0xd8742a;
    const wall = WALL_M;
    const { length, depth, height } = CASE;
    box(kit, shell, [length, wall, depth], caseColor, [0, wall / 2, 0]);
    box(kit, shell, [length, height, wall], caseColor, [0, height / 2, depth / 2 - wall / 2]);
    box(kit, shell, [length, height, wall], caseColor, [0, height / 2, -depth / 2 + wall / 2]);
    box(kit, shell, [wall, height, depth], caseColor, [length / 2 - wall / 2, height / 2, 0]);
    box(kit, shell, [wall, height, depth], caseColor, [-length / 2 + wall / 2, height / 2, 0]);
    box(kit, shell, [length * 0.96, 0.004, depth * 0.95], 0x3a3f47, [0, wall + 0.002, 0]);
    lid = new Group();
    lid.position.set(0, height, -depth / 2);
    shell.add(lid);
    box(kit, lid, [length, 0.07, depth], caseColor, [0, 0.035, depth / 2]);
    box(kit, lid, [0.18, 0.03, 0.04], 0x2b2b2b, [0, 0.085, depth * 0.85]);
    // mg2r: grey tape round the closed case and a cable end that sticks out like a tail.
    const band: [number, number, number] = [0.06, height + 0.1, depth + 0.02];
    tape = box(kit, shell, band, 0x9a9ca0, [0.12, (height + 0.07) / 2, 0]);
    const curve = new CatmullRomCurve3([
      new Vector3(length / 2 - 0.02, height + 0.02, 0.06),
      new Vector3(length / 2 + 0.07, height + 0.05, 0.1),
      new Vector3(length / 2 + 0.13, height - 0.03, 0.15),
      new Vector3(length / 2 + 0.1, height - 0.11, 0.21),
      new Vector3(length / 2 + 0.16, height - 0.15, 0.25),
    ]);
    tail = kit.mesh(shell, new TubeGeometry(curve, 24, 0.007, 6, false),
      kit.material({ color: 0x1d1f22, roughness: 0.6 }));

    // Contents, in packing order: shirt, laptop, laptop "just in case", cables, adapters.
    const shirt = box(kit, shell, [0.42, 0.04, 0.34], 0x6f9fd0, [-0.12, 0.04, 0.02], 0.08);
    items.push({ object: shirt, from: 0 });
    const first = laptop(kit, shell, null);
    first.position.set(0.14, 0.06, -0.02);
    first.rotation.y = -0.06;
    items.push({ object: first, from: 0 });
    const second = laptop(kit, shell, lineText('mg2.tag.laptop2'));
    second.position.set(0.1, 0.09, 0.04);
    second.rotation.y = 0.18;
    items.push({ object: second, from: 1 });
    const cables = new Group();
    const rng = ctx?.rng('cables');
    const cableMaterial = kit.material({ color: 0x1d1f22, roughness: 0.6 });
    for (let i = 0; i < 14; i += 1) {
      const p = 2 + (i % 3);
      const q = 3 + (i % 4);
      const knot = kit.mesh(cables, new TorusKnotGeometry(0.06, 0.004, 64, 6, p, q),
        i % 4 === 0 ? kit.material({ color: 0xf2f2f2, roughness: 0.5 }) : cableMaterial,
        (rng?.range(-0.09, 0.09) ?? 0), 0.02 + i * 0.006, (rng?.range(-0.07, 0.07) ?? 0));
      knot.rotation.set(rng?.range(0, 3) ?? i, rng?.range(0, 3) ?? i * 2, 0);
    }
    cables.position.set(-0.17, 0.1, 0.03);
    shell.add(cables);
    items.push({ object: cables, from: 1 });
    const tower = new Group();
    const plug = kit.material({ color: 0xf0f0ee, roughness: 0.5 });
    for (let i = 0; i < 5; i += 1) {
      const block = kit.mesh(tower, new BoxGeometry(0.06, 0.045, 0.05), plug, 0, i * 0.045, 0);
      block.rotation.y = i * 0.5;
      kit.mesh(tower, new CylinderGeometry(0.004, 0.004, 0.02, 6), cableMaterial,
        0.012, i * 0.045 + 0.03, 0);
    }
    tower.position.set(0.27, 0.06, 0.12);
    shell.add(tower);
    items.push({ object: tower, from: 1 });

    // Lit like the game's world: a warm sun with shadows (here through the window, 34 degrees
    // up) and a sky-and-ground fill that keeps the shade readable.
    const hemi = new HemisphereLight(0xf0f4f8, 0xd9d0c2, 3.8);
    const sun = new DirectionalLight(0xfff0d8, 4.4);
    sun.target.position.set(0.25, BED_TOP_M, 0.2);
    sun.position.set(0.25 - 1.5, BED_TOP_M + 5.5, 0.2 - 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -4;
    sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 4;
    sun.shadow.camera.bottom = -4;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 20;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    // What the sunlit floor throws back at the window wall: a weak warm fill, no shadows.
    const bounce = new DirectionalLight(0xffe9cc, 1.1);
    bounce.position.set(1.5, 1.2, 4);
    bounce.target.position.set(0, 1.4, ROOM.backZ);
    scene.add(hemi, sun, sun.target, bounce, bounce.target);
  }

  function pose(shotId: string, t: number): void {
    const look = packingPose(shotId, t);
    if (lid) lid.rotation.x = -look.lid;
    for (const item of items) item.object.visible = look.items >= item.from;
    if (figure) figure.object.visible = look.sitting;
    if (tape) tape.visible = look.taped;
    if (tail) tail.visible = look.taped;
    sitting = look.sitting;
  }

  return {
    id: 'packing',
    camera: null,
    scene,
    exposure: PACKING_EXPOSURE,
    async init(context: CinematicContext): Promise<void> {
      ctx = context;
      build();
      try {
        figure = await loadBuilder(context.assetBaseUrl, true);
        // On the front edge of the closed lid, facing the room: thighs over the edge, the
        // lower legs down in front of the case (not through its lid).
        const top = BED_TOP_M + CASE.height + 0.07;
        const seat = sitSpot();
        figure.object.position.set(seat.x, top - figure.hipHeightM + 0.02, seat.z);
        figure.object.rotation.y = seat.yaw;
        figure.object.visible = false;
        root.add(figure.object);
      } catch {
        figure = null;
      }
    },
    update(timeS: number, dt: number): void {
      if (!ctx) return;
      const { shot, localS } = ctx.locate(timeS);
      if (shot.scene !== 'packing') return;
      pose(shot.id, localS);
      figure?.update(sitting ? dt : 0);
    },
    anchor(id: string): Anchor | null {
      const { a, b } = caseCorners();
      if (id === 'CASE_A') return { position: new Vector3(...a), radiusM: 0.01 };
      if (id === 'CASE_B') return { position: new Vector3(...b), radiusM: 0.01 };
      if (id === 'PLAYER' && figure?.object.visible) {
        const head = figure.model.joints.head?.getWorldPosition(new Vector3());
        return head ? { position: head, radiusM: 0.13, face: true } : null;
      }
      return null;
    },
    faces: (): readonly string[] => ['PLAYER'],
    dispose(): void {
      figure?.dispose();
      figure = null;
      scene.clear();
      kit.dispose();
      items.length = 0;
      lid = null;
      tape = null;
      tail = null;
      ctx = null;
    },
  };
}
