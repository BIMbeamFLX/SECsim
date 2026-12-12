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
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A built prop: its root and what frees it. */
export interface HeistProp {
  readonly object: Group;
  dispose(): void;
}

/** The crate: a prop whose lid opens. */
export interface CrateProp extends HeistProp {
  /** Swing the lid back (true) or shut it. */
  setOpen(open: boolean): void;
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

/** The vendor's coffee counter: 1.4 m long, two open sacks of beans, a sign, a sats sticker. */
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
  const tops = [-0.38, 0.38].map((x) =>
    new CylinderGeometry(0.13, 0.13, 0.02, 14).translate(x, 1.245, -0.06));
  const sign = new Mesh(new BoxGeometry(0.56, 0.28, 0.03).translate(-0.68, 2.4, -0.2), board);
  const sticker = new Mesh(new CircleGeometry(0.11, 20).translate(0.42, 0.56, 0.277), orange);
  return prop('heist-coffee-stall', [
    solid(timber, wood),
    solid(sacks, burlap),
    solid(tops, beans),
    sign,
    sticker,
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
export function buildTouristFlags(): HeistProp {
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
  return prop('heist-tourist-flags', meshes);
}

/** The crate: 0.9 × 0.62 × 0.62 m of planks, the lock on its front, adapters under the lid. */
export function buildCrate(): CrateProp {
  const wood = new MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.9 });
  const planks = new MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const orange = new MeshStandardMaterial({ color: ORANGE, roughness: 0.4, metalness: 0.3 });
  const dark = new MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.5 });
  const white = new MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6 });
  const body = [new BoxGeometry(0.9, 0.6, 0.62).translate(0, 0.3, 0)];
  const slats: BufferGeometry[] = [];
  for (const y of [0.12, 0.48]) {
    slats.push(new BoxGeometry(0.92, 0.07, 0.64).translate(0, y, 0));
  }
  for (const x of [-0.42, 0.42]) slats.push(new BoxGeometry(0.06, 0.6, 0.64).translate(x, 0.3, 0));
  // Adapters in the open top: little white blocks, seen once the lid is up.
  const adapters: BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    adapters.push(new BoxGeometry(0.09, 0.06, 0.07)
      .translate(-0.28 + (i % 3) * 0.28, 0.605, i < 3 ? -0.12 : 0.12));
  }
  const lock = [new BoxGeometry(0.24, 0.15, 0.03).translate(0.2, 0.36, 0.32)];
  const wheels = [0.15, 0.25].map((x) =>
    new BoxGeometry(0.06, 0.09, 0.02).translate(x, 0.36, 0.34));
  const lid = new Group();
  lid.name = 'crate-lid';
  // The hinge runs along the back edge of the top.
  lid.position.set(0, 0.6, -0.31);
  lid.add(solid([new BoxGeometry(0.92, 0.05, 0.64).translate(0, 0.025, 0.31)], planks));
  const crate = prop('heist-crate', [
    solid(body, wood),
    solid(slats, planks),
    solid(adapters, white),
    solid(lock, orange),
    solid(wheels, dark),
  ]);
  crate.object.add(lid);
  return {
    ...crate,
    setOpen(open: boolean): void {
      lid.rotation.x = open ? -1.9 : 0;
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
