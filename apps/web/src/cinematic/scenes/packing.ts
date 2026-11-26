/**
 * Packing set (INTRO.md chapter 2): a bed seen from above with the open orange suitcase. In
 * s10 and PACK! (mg2) the suitcase stands open and empty: the game draws the things in 2D over
 * the frozen top view, into a grid that matches the case (anchors CASE_A and CASE_B). In mg2r
 * the player sits on the closed lid, tape round it, a cable end sticking out like a tail. The
 * v1 jump cuts (packingCut) stay for any other shot. Own small scene, studio stage.
 *
 * Frame: metres, y up, bed centred at the origin along x, mattress top at 0.45 m. The engine
 * camera films it from the track in shots.ts (top-down over the origin, -z up on screen).
 */
import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Object3D,
  PlaneGeometry,
  Scene,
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

/** Corners of the inside of the case floor (min x and z, max x and z), set frame. */
export function caseCorners(): { a: [number, number, number]; b: [number, number, number] } {
  const y = BED_TOP_M + WALL_M;
  return {
    a: [CASE.x - CASE.length / 2 + WALL_M, y, CASE.z - CASE.depth / 2 + WALL_M],
    b: [CASE.x + CASE.length / 2 - WALL_M, y, CASE.z + CASE.depth / 2 - WALL_M],
  };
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

  function build(): void {
    // Room: floorboards, a rug, the bed with pillow and a rumpled duvet.
    kit.mesh(root, new PlaneGeometry(8, 6).rotateX(-Math.PI / 2),
      kit.material({ color: 0x6b5a48, roughness: 0.85 }), 0, 0, 0);
    kit.mesh(root, new PlaneGeometry(1.6, 1.1).rotateX(-Math.PI / 2),
      kit.material({ color: 0x8a8f96, roughness: 1 }), 0.2, 0.002, 1.25);
    box(kit, root, [2.1, 0.3, 1.5], 0x4a3c30, [0, 0.15, 0]);
    box(kit, root, [2.0, 0.15, 1.42], 0xb9b5ae, [0, 0.375, 0]);
    box(kit, root, [0.42, 0.12, 0.7], 0xcfccc6, [-0.78, 0.5, 0], 0.05);
    box(kit, root, [0.42, 0.07, 1.44], 0x6f7a86, [0.78, 0.485, 0.02], -0.03);
    box(kit, root, [0.3, 0.05, 1.3], 0x66717c, [0.8, 0.54, 0.05], 0.08);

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

    const hemi = new HemisphereLight(0xf2f4f8, 0x5a5048, 1.1);
    const sun = new DirectionalLight(0xfff4e6, 2.2);
    sun.position.set(-2.5, 4, 1.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -2;
    sun.shadow.camera.right = 2;
    sun.shadow.camera.top = 2;
    sun.shadow.camera.bottom = -2;
    sun.shadow.bias = -0.0005;
    scene.add(hemi, sun, sun.target);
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
    exposure: 1,
    async init(context: CinematicContext): Promise<void> {
      ctx = context;
      build();
      try {
        figure = await loadBuilder(context.assetBaseUrl, true);
        const top = BED_TOP_M + CASE.height + 0.07;
        figure.object.position.set(CASE.x, top - figure.hipHeightM + 0.04, CASE.z + 0.05);
        figure.object.rotation.y = Math.PI / 2;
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
