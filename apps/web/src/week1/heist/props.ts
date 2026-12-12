/**
 * The heist's props, built in code (no asset, docs/W1-DEMO-SPEC.md 5.1): the vendor's coffee
 * counter, the tourist stall's little flags, the crate on the mole with its two-digit lock, the
 * scooter's open top box and the 1 kg coffee bag. Each faces +z in its own frame; dispose()
 * frees its geometry and materials. Sizes in metres.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { sardineRelay } from '../story-props';

/** A built prop: its root and what frees it. */
export interface HeistProp {
  readonly object: Group;
  dispose(): void;
}

/** The crate: a prop whose lid opens. */
export interface CrateProp extends HeistProp {
  /** Restores and reduced motion go straight to the matching pose. */
  setOpen(open: boolean, immediate?: boolean): void;
  reject(): void;
  scan(): void;
  tick(dt: number): void;
}

const ORANGE = 0xf7931a;

/** Merge parts into one shadowed mesh of one material; the parts are freed. */
function solid(parts: BufferGeometry[], material: Material): Mesh {
  const mesh = new Mesh(mergeGeometries(parts), material);
  for (const part of parts) part.dispose();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A prop of meshes under one root, freed together. */
function prop(name: string, meshes: Mesh[], extra: { dispose(): void }[] = []): HeistProp {
  const object = new Group();
  object.name = name;
  for (const mesh of meshes) object.add(mesh);
  return {
    object,
    dispose(): void {
      object.removeFromParent();
      const materials = new Set<Material>();
      object.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        materials.add(node.material as Material);
      });
      for (const material of materials) material.dispose();
      for (const item of extra) item.dispose();
    },
  };
}

/** The counter's sign: "CAFÉ" over "SATS ONLY" on a dark board; null without a page. */
function signTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#23201c';
  g.fillRect(0, 0, 256, 128);
  g.textAlign = 'center';
  g.fillStyle = '#f4efe6';
  g.font = 'bold 52px sans-serif';
  g.fillText('CAFÉ', 128, 60);
  g.fillStyle = '#f7931a';
  g.font = 'bold 28px sans-serif';
  g.fillText('SATS ONLY', 128, 104);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The vendor's coffee counter: 1.4 m long, two open sacks of beans, a sign and a brass cup emblem. */
export function buildCoffeeStall(): HeistProp {
  const wood = new MeshStandardMaterial({ color: 0x7a4e2c, roughness: 0.85 });
  const burlap = new MeshStandardMaterial({ color: 0xa3825a, roughness: 1 });
  const beans = new MeshStandardMaterial({ color: 0x3b2414, roughness: 0.7 });
  const orange = new MeshStandardMaterial({ color: ORANGE, roughness: 0.5 });
  const texture = signTexture();
  const board = new MeshStandardMaterial({ color: texture ? 0xffffff : 0x23201c, map: texture });
  const timber = [
    new BoxGeometry(1.4, 0.88, 0.55).translate(0, 0.44, 0),
    new BoxGeometry(1.5, 0.04, 0.66).translate(0, 0.9, 0),
    // The sign's post at the right end, as the street sees it: the board hangs above head
    // height, so the follow camera sees the vendor's face under it from every end of the counter.
    new BoxGeometry(0.05, 2.26, 0.05).translate(-0.68, 1.13, -0.2),
  ];
  const sacks = [-0.38, 0.38].map((x) =>
    new CylinderGeometry(0.15, 0.17, 0.32, 14).translate(x, 1.08, -0.06));
  const tops: BufferGeometry[] = [-0.38, 0.38].map((x) =>
    new CylinderGeometry(0.13, 0.13, 0.02, 14).translate(x, 1.245, -0.06));
  const sign = new Mesh(new BoxGeometry(0.56, 0.28, 0.03).translate(-0.68, 2.4, -0.2), board);
  const relay = sardineRelay();
  relay.position.set(0, 0.92, 0.09);
  // Keep the sacks and the beans batched. Staggered rings leave the burlap rim clear.
  for (const x of [-0.38, 0.38]) {
    for (let i = 0; i < 38; i++) {
      const r = 0.019 * Math.sqrt(i);
      const a = i * 2.4;
      tops.push(new SphereGeometry(1, 6, 4).scale(0.024, 0.014, 0.015)
        .rotateY(a * 0.45).translate(x + r * Math.cos(a), 1.28 - 0.24 * r, r * Math.sin(a) - 0.06));
    }
  }
  // A cup and saucer in relief. A blank orange disc here looked like an objective marker.
  const cup = solid([
    new CylinderGeometry(0.104, 0.07, 0.123, 14).scale(1, 1, 0.22).translate(0, 0.55, 0.277),
    new TorusGeometry(0.046, 0.011, 5, 14).translate(0.093, 0.56, 0.285),
    new BoxGeometry(0.247, 0.012, 0.027).translate(0, 0.477, 0.28),
    ...[-0.042, 0.01, 0.062].map((x) =>
      new BoxGeometry(0.01, 0.05, 0.015).rotateZ(-0.22).translate(x, 0.661, 0.28)),
  ], orange);
  return prop('heist-coffee-stall', [
    relay,
    solid(timber, wood),
    solid(sacks, burlap),
    solid(tops, beans),
    sign,
    cup,
  ], texture ? [texture] : []);
}

/** A flag hanging from the string: a triangle 0.18 m wide and 0.22 m deep, point down. */
function pennant(x: number, y: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    x - 0.09, y, 0, x + 0.09, y, 0, x, y - 0.22, 0,
  ], 3));
  geometry.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
  geometry.setIndex([0, 2, 1]);
  return geometry;
}

/** The tourist stall's little flags: two poles 3.2 m apart and eleven flags in three colours. */
export function buildTouristFlags(): HeistProp & { tick(dt: number): void } {
  const pole = new MeshStandardMaterial({ color: 0xdedad2, roughness: 0.6 });
  const colours = [0xd62828, 0x2a9d3c, 0xf2c230].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.8, side: DoubleSide }),
  );
  const frame = [
    new CylinderGeometry(0.025, 0.03, 2.75, 8).translate(-1.6, 1.375, 0),
    new CylinderGeometry(0.025, 0.03, 2.75, 8).translate(1.6, 1.375, 0),
    new BoxGeometry(3.2, 0.012, 0.012).translate(0, 2.68, 0),
  ];
  const flags: BufferGeometry[][] = [[], [], []];
  for (let i = 0; i < 11; i += 1) flags[i % 3].push(pennant(-1.45 + i * 0.29, 2.675));
  const meshes = [solid(frame, pole)];
  flags.forEach((parts, i) => {
    const mesh = solid(parts, colours[i]);
    mesh.castShadow = false;
    meshes.push(mesh);
  });
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const cloth = meshes.slice(1).map((m) => m.geometry);
  let time = 0;
  return {
    ...prop('heist-tourist-flags', meshes),
    tick(dt) {
      if (reduced?.matches || dt <= 0) return;
      time += dt;
      // Bend each triangle around its stitched edge. A gust travels down the string.
      for (const geometry of cloth) {
        const { position, normal } = geometry.attributes;
        for (let tip = 2; tip < position.count; tip += 3) {
          const x = position.getX(tip);
          const angle = 0.27 + 0.24 * Math.sin(3 * time - x * 2) + 0.11 * Math.sin(7 * time - x);
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          position.setXYZ(tip, x, 2.675 - 0.22 * c, 0.22 * s);
          for (let i = tip - 2; i <= tip; i++) normal.setXYZ(i, 0, s, c);
        }
        position.needsUpdate = normal.needsUpdate = true;
      }
    },
  };
}

/** A two-digit lock on a shipping crate, with twelve adapters in a fitted tray. */
export function buildCrate(): CrateProp {
  const wood = new MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.9 });
  const planks = new MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const orange = new MeshStandardMaterial({ color: ORANGE, roughness: 0.4, metalness: 0.3 });
  const dark = new MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.5 });
  const white = new MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6 });
  const steel = new MeshStandardMaterial({ color: 0xb3b8bd, roughness: 0.38, metalness: 0.55 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new BoxGeometry(w, h, d).translate(x, y, z);
  const body = [box(0.9, 0.49, 0.62, 0, 0.245, 0)];
  const slats: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    body.push(box(0.9, 0.11, 0.04, 0, 0.545, side * 0.29),
      box(0.04, 0.11, 0.54, side * 0.43, 0.545, 0));
    slats.push(box(0.06, 0.6, 0.64, side * 0.42, 0.3, 0));
  }
  for (const y of [0.12, 0.435]) slats.push(box(0.92, 0.07, 0.64, 0, y, 0));

  // The recess keeps the sockets below the lid even when the crate is closed.
  const foam: BufferGeometry[] = [box(0.81, 0.012, 0.53, 0, 0.496, 0)];
  const cases: BufferGeometry[] = [];
  const pins: BufferGeometry[] = [];
  for (const z of [-0.19, -0.02, 0.15]) {
    for (const x of [-0.3, -0.1, 0.1, 0.3]) {
      cases.push(box(0.112, 0.079, 0.098, x, 0.5415, z));
      for (const dx of [-0.022, 0.022]) {
        foam.push(new CylinderGeometry(0.011, 0.011, 0.003, 8).translate(x + dx, 0.581, z));
        pins.push(box(0.012, 0.012, 0.044, x + dx, 0.54, z + 0.071));
      }
    }
  }
  const adapters = solid(cases, white);
  adapters.name = 'crate-adapters';

  // The catch stays on the front. Its tongue and two straps travel with the lid.
  const lock = solid([box(0.24, 0.15, 0.035, 0.12, 0.36, 0.327),
    ...[0.04, 0.2].map((x) => box(0.024, 0.063, 0.043, x, 0.474, 0.341))], orange);
  lock.name = 'crate-lock';
  const bolt = solid([box(0.2, 0.026, 0.022, 0, 0, 0)], steel);
  bolt.name = 'crate-bolt';
  bolt.position.set(0.12, 0.474, 0.355);
  const wheels = [0.072, 0.168].map((x, i) => {
    const dial = solid([new CylinderGeometry(0.039, 0.039, 0.061, 10).rotateZ(Math.PI / 2)], dark);
    dial.name = 'crate-wheel-' + i;
    dial.position.set(x, 0.36, 0.336);
    const marks = Array.from({ length: 10 }, (_, k) =>
      box(k === 0 ? 0.05 : 0.028, 0.005, 0.003, 0, 0, 0.039).rotateX(k * Math.PI / 5));
    dial.add(solid(marks, steel));
    return dial;
  });
  const lid = new Group();
  lid.name = 'crate-lid';
  lid.position.set(0, 0.6, -0.32);
  lid.add(solid(Array.from({ length: 5 }, (_, i) =>
    box(0.92, 0.05, 0.126, 0, 0.025, 0.064 + i * 0.128)), planks));
  lid.add(solid([box(0.08, 0.2, 0.012, 0.12, -0.075, 0.645),
    ...[-0.335, 0.335].map((x) => box(0.047, 0.011, 0.64, x, 0.055, 0.32))], steel));
  const tray = new Group();
  tray.name = 'crate-tray';
  tray.add(solid(foam, dark), adapters, solid(pins, steel));
  tray.visible = false;
  const crate = prop('heist-crate', [solid(body, wood), solid(slats, planks), lock, bolt, ...wheels]);
  crate.object.add(lid, tray);

  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let open = false;
  let action: 'reject' | 'scan' | 'release' | null = null;
  let time = 0;
  const start = [0, 0];
  function rest(): void {
    action = null;
    bolt.position.x = open ? 0.28 : 0.12;
    lid.rotation.x = open ? -1.9 : 0;
    tray.visible = open;
    orange.color.setHex(open ? 0x44dc9b : ORANGE);
    for (const wheel of wheels) wheel.rotation.x = 0;
  }
  return {
    ...crate,
    setOpen(value, immediate = false) {
      if (value === open && !immediate) return;
      open = value;
      if (!open || immediate || motion?.matches) return rest();
      wheels.forEach((wheel, i) => { start[i] = wheel.rotation.x; });
      orange.color.setHex(ORANGE);
      action = 'release';
      time = 0;
    },
    reject() {
      if (open) return;
      action = 'reject';
      time = 0;
      orange.color.setHex(0xf23c28);
    },
    scan() {
      if (open) return;
      rest();
      action = 'scan';
      time = 0;
    },
    tick(dt) {
      if (!action) return;
      time += Math.max(0, dt);
      if (action === 'reject') {
        const t = Math.min(1, time / 0.38);
        if (!motion?.matches) bolt.position.x = 0.12 + 0.014 * Math.sin(5 * Math.PI * t) * (1 - t);
        if (t === 1) rest();
      } else if (action === 'scan') {
        if (!motion?.matches) {
          wheels[0].rotation.x = time * 3;
          wheels[1].rotation.x = time * 30;
        }
      } else if (motion?.matches || time >= 1.08) {
        rest();
      } else {
        // Stop the drums in sequence, retract the bolt, then let the lid rebound on its stop.
        wheels.forEach((wheel, i) => {
          const turn = Math.ceil(start[i] / (2 * Math.PI)) * 2 * Math.PI + (i + 1) * Math.PI * 2;
          const progress = MathUtils.smoothstep(time, 0, 0.22 + i * 0.08);
          wheel.rotation.x = MathUtils.lerp(start[i], turn, progress);
        });
        bolt.position.x = 0.12 + 0.16 * MathUtils.smoothstep(time, 0.26, 0.42);
        if (time >= 0.42 && !tray.visible) {
          orange.color.setHex(0x44dc9b);
          tray.visible = true;
        }
        lid.rotation.x = -1.98 * MathUtils.smoothstep(time, 0.42, 0.95)
          + 0.08 * MathUtils.smoothstep(time, 0.95, 1.08);
      }
    },
  };
}

/**
 * The scooter's open top box: 0.36 × 0.2 × 0.32 m, its floor on the rack. Open, so the coffee
 * bag shows above its rim.
 */
export function buildTopBox(): HeistProp {
  const shell = new MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.6 });
  const stripe = new MeshStandardMaterial({ color: ORANGE, roughness: 0.5 });
  const walls = [
    new BoxGeometry(0.36, 0.02, 0.32).translate(0, 0.01, 0),
    new BoxGeometry(0.36, 0.2, 0.015).translate(0, 0.1, 0.1525),
    new BoxGeometry(0.36, 0.2, 0.015).translate(0, 0.1, -0.1525),
    new BoxGeometry(0.015, 0.2, 0.32).translate(0.1725, 0.1, 0),
    new BoxGeometry(0.015, 0.2, 0.32).translate(-0.1725, 0.1, 0),
  ];
  const band = [new BoxGeometry(0.364, 0.03, 0.324).translate(0, 0.185, 0)];
  return prop('heist-top-box', [solid(walls, shell), solid(band, stripe)]);
}

/** One kilo of coffee: a kraft bag 0.12 × 0.24 × 0.08 m, its top folded, an orange label. */
export function buildCoffeeBag(): HeistProp {
  const kraft = new MeshStandardMaterial({ color: 0xb68c5c, roughness: 0.95 });
  const label = new MeshStandardMaterial({ color: ORANGE, roughness: 0.6 });
  const paper = [
    new BoxGeometry(0.12, 0.22, 0.08).translate(0, 0.11, 0),
    new BoxGeometry(0.124, 0.035, 0.03).translate(0, 0.235, 0),
  ];
  const band = [new BoxGeometry(0.122, 0.06, 0.082).translate(0, 0.12, 0)];
  return prop('heist-coffee-bag', [solid(paper, kraft), solid(band, label)]);
}
