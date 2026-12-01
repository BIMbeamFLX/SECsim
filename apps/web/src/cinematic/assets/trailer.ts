/**
 * Procedural single-axle trailer for the orange scooter, with its cargo: a crate of antennas
 * labelled "FOR LATER", an espresso machine under three straps, a seat box and a free slot for
 * the suitcase. Origin on the ground under the axle centre, +z towards the hitch, metres.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
  Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Art2dKey, withArt2d } from '../../art2d';
import { BITCOIN_ORANGE } from '../../vehicles/logo';
import { TRAILER } from '../../vehicles/trailer';
import { mergeStaticMeshes } from '../scenes/arrival/merge';
import { lineText } from '../script/text';

/** Names of the nodes a trailer model exposes. */
export const TRAILER_NODES = {
  hitch: 'trailer-hitch',
  seat: 'trailer-seat',
  wheelLeft: 'trailer-wheel-left',
  wheelRight: 'trailer-wheel-right',
  suitcaseSlot: 'trailer-suitcase-slot',
  espresso: 'trailer-espresso',
  crate: 'trailer-crate',
  /** The antenna that falls off at a bump. */
  looseAntenna: 'trailer-antenna-loose',
} as const;

/** Bed measurements, metres in the trailer frame. */
export const TRAILER_BED = {
  floorY: 0.4,
  sideHeightM: 0.3,
  halfWidthM: 0.54,
  rearZ: -0.62,
  frontZ: 0.72,
  /** Top of the seat box above the floor. */
  seatTopM: 0.32,
} as const;

/** A built trailer. */
export interface TrailerModel {
  readonly object: Group;
  readonly wheels: readonly Object3D[];
  /** Node by name from TRAILER_NODES; throws if missing. */
  node(name: string): Object3D;
  dispose(): void;
}

/** Options of createTrailerModel. */
export interface TrailerModelOptions {
  /** Draw the canvas labels; default true when a DOM is present. */
  labels?: boolean;
}

/**
 * The painted cardboard labels (ORDERS-b4.md `b4-ar-cardboard`): a label strip with a thin inset
 * border, empty for the marker words, at twice the canvas of each label.
 */
export const LABEL_ART = {
  crate: 'airport-cardboard-crate',
  espresso: 'airport-cardboard-espresso',
} as const satisfies Record<string, Art2dKey>;

/**
 * Draw a hand-lettered cardboard label: on the painted cardboard of `art` once it has loaded,
 * on the code's plain card until then.
 */
function labelTexture(text: string, width: number, height: number, ink: string,
  art?: Art2dKey): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawLabel(ctx, text, width, height, ink, null);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (art) {
    void withArt2d(art, (_url, image) => {
      drawLabel(ctx, text, width, height, ink, image);
      texture.needsUpdate = true;
    });
  }
  return texture;
}

/** The cardboard (painted, or plain with a pressed border) and the marker words on it. */
function drawLabel(ctx: CanvasRenderingContext2D, text: string, width: number, height: number,
  ink: string, image: CanvasImageSource | null): void {
  if (image) {
    ctx.drawImage(image, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#c9a777';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(90, 60, 30, 0.35)';
    ctx.lineWidth = height * 0.03;
    ctx.strokeRect(height * 0.05, height * 0.05, width - height * 0.1, height - height * 0.1);
  }
  ctx.fillStyle = ink;
  // Hand lettering in the intro's free faces (public/fonts), never a brand font.
  ctx.font = `bold ${Math.round(height * 0.5)}px "Patrick Hand", "Comic Neue", cursive`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.04);
  ctx.fillText(text, 0, height * 0.04, width * (image ? 0.82 : 0.9));
  ctx.restore();
}

/** Build the trailer with its cargo. */
export function createTrailerModel(options: TrailerModelOptions = {}): TrailerModel {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const mat = (color: number | string, roughness = 0.6, metalness = 0): MeshStandardMaterial => {
    const material = new MeshStandardMaterial({ color, roughness, metalness });
    materials.push(material);
    return material;
  };
  const paint = mat(0xefe8da, 0.45);
  const orange = mat(BITCOIN_ORANGE, 0.42);
  const frame = mat(0x2b2d31, 0.55, 0.4);
  const rubber = mat(0x18181a, 0.9);
  const rim = mat(0xb9bec4, 0.35, 0.7);
  rim.side = DoubleSide;
  const wood = mat(0xb4864f, 0.8);
  const woodDark = mat(0x8a6236, 0.85);
  const black = mat(0x141416, 0.5);
  const steel = mat(0xd5d8dc, 0.22, 0.85);
  const strap = mat(0xe8b21e, 0.7);
  const lamp = mat(0xd0241c, 0.35);
  const cushion = mat(0x2f6b4a, 0.85);

  const root = new Group();
  root.name = 'trailer';
  const add = (
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
    name = '',
  ): Mesh => {
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number): BoxGeometry => new BoxGeometry(w, h, d);

  const bed = TRAILER_BED;
  const length = bed.frontZ - bed.rearZ;
  const midZ = (bed.frontZ + bed.rearZ) / 2;
  const width = bed.halfWidthM * 2;
  const wall = 0.03;
  /** A box with rounded edges: the bed reads as pressed sheet, not as blocks. */
  const soft = (w: number, h: number, d: number, r = 0.012): BufferGeometry =>
    new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  add(root, box(width - 0.02, 0.04, length - 0.02), paint, 0, bed.floorY - 0.02, midZ);
  // Floor planks: thin dark grooves across the bed.
  for (let z = bed.rearZ + 0.17; z < bed.frontZ - 0.1; z += 0.17) {
    add(root, box(width - 0.08, 0.004, 0.012), frame, 0, bed.floorY + 0.001, z);
  }
  add(root, soft(width + 0.02, 0.06, length + 0.02, 0.02), frame, 0, bed.floorY - 0.07, midZ);
  const sideY = bed.floorY + bed.sideHeightM / 2;
  for (const side of [-1, 1]) {
    const x = side * (bed.halfWidthM - wall / 2);
    add(root, soft(wall, bed.sideHeightM, length), paint, x, sideY, midZ);
    // Swaged stiffening ribs and the orange stripe, a rolled top rail.
    add(root, soft(wall + 0.008, 0.05, length - 0.06, 0.01), orange, x,
      bed.floorY + bed.sideHeightM - 0.075, midZ);
    for (const y of [0.07, 0.16]) {
      add(root, soft(wall + 0.006, 0.02, length - 0.12, 0.008), paint, x, bed.floorY + y, midZ);
    }
    add(root, new CylinderGeometry(0.022, 0.022, length + 0.04, 10).rotateX(Math.PI / 2), paint,
      x, bed.floorY + bed.sideHeightM, midZ);
  }
  for (const z of [bed.rearZ + wall / 2, bed.frontZ - wall / 2]) {
    add(root, soft(width, bed.sideHeightM, wall), paint, 0, sideY, z);
    add(root, new CylinderGeometry(0.022, 0.022, width + 0.04, 10).rotateZ(Math.PI / 2), paint,
      0, bed.floorY + bed.sideHeightM, z);
  }
  // Corner posts and the drop-side hinges on the tail board.
  for (const x of [-1, 1]) {
    for (const z of [bed.rearZ, bed.frontZ]) {
      add(root, soft(0.05, bed.sideHeightM + 0.03, 0.05, 0.015), frame, x * bed.halfWidthM,
        sideY + 0.005, z);
    }
    add(root, new CylinderGeometry(0.012, 0.012, 0.08, 8).rotateZ(Math.PI / 2), steel,
      x * (bed.halfWidthM - 0.14), bed.floorY + 0.01, bed.rearZ - 0.01);
  }
  for (const side of [-1, 1]) {
    add(root, soft(0.08, 0.05, 0.02, 0.008), frame, side * (bed.halfWidthM - 0.08),
      bed.floorY + 0.06, bed.rearZ - 0.012);
    add(root, soft(0.065, 0.035, 0.014, 0.006), lamp, side * (bed.halfWidthM - 0.08),
      bed.floorY + 0.06, bed.rearZ - 0.02);
  }

  const wheels: Object3D[] = [];
  const axleY = TRAILER.wheelRadiusM;
  const r = TRAILER.wheelRadiusM;
  add(root, new CylinderGeometry(0.025, 0.025, TRAILER.trackM, 8).rotateZ(Math.PI / 2), frame,
    0, axleY, 0);
  // Tyre: flat tread, rounded shoulders, sidewall down to the bead (lathe about the axle).
  const tyreProfile = [
    [r - 0.085, -0.05], [r - 0.03, -0.058], [r - 0.008, -0.05], [r, -0.03], [r, 0.03],
    [r - 0.008, 0.05], [r - 0.03, 0.058], [r - 0.085, 0.05],
  ].map(([a, b]) => new Vector2(a, b));
  // Pressed steel rim: lip, dished face, hub.
  const rimProfile = [
    [r - 0.08, -0.05], [r - 0.075, -0.042], [r - 0.09, -0.03], [0.07, -0.02], [0.05, -0.045],
    [0.035, -0.05], [0.001, -0.05],
  ].map(([a, b]) => new Vector2(a, b));
  for (const side of [-1, 1]) {
    const pivot = new Object3D();
    pivot.name = side > 0 ? TRAILER_NODES.wheelLeft : TRAILER_NODES.wheelRight;
    pivot.position.set((side * TRAILER.trackM) / 2, axleY, 0);
    root.add(pivot);
    const outward = (g: BufferGeometry): BufferGeometry =>
      g.rotateZ(side > 0 ? Math.PI / 2 : -Math.PI / 2);
    add(pivot, outward(new LatheGeometry(tyreProfile, 28)), rubber, 0, 0, 0);
    add(pivot, outward(new LatheGeometry(rimProfile, 24)), rim, 0, 0, 0);
    // Four wheel nuts round the hub, so the spin reads.
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2;
      add(pivot, new CylinderGeometry(0.009, 0.009, 0.02, 6).rotateZ(Math.PI / 2), frame,
        side * 0.052, Math.cos(a) * 0.045, Math.sin(a) * 0.045);
    }
    add(pivot, box(0.075, 0.05, 0.05), frame, -side * 0.02, 0.07, 0);
    mergeStaticMeshes(pivot, (geometry) => {
      geometries.push(geometry);
      return geometry;
    });
    wheels.push(pivot);
    // Mudguard with a rolled edge, on two stays.
    const gx = (side * TRAILER.trackM) / 2;
    const guard = new CylinderGeometry(0.26, 0.26, 0.14, 24, 1, true, 0, Math.PI);
    add(root, guard.rotateZ(Math.PI / 2), orange, gx, axleY, 0);
    for (const edge of [-1, 1]) {
      const lip = new TorusGeometry(0.26, 0.008, 6, 24, Math.PI).rotateY(Math.PI / 2);
      add(root, lip, orange, gx + edge * 0.07, axleY, 0);
    }
    for (const z of [-0.18, 0.18]) {
      add(root, box(0.02, 0.12, 0.02), frame, gx - side * 0.05, bed.floorY - 0.12, z);
    }
    // Leaf spring under the bed.
    add(root, soft(0.05, 0.03, 0.6, 0.012), frame, side * 0.42, axleY + 0.04, 0);
  }

  const hitchZ = TRAILER.drawbarM;
  const hitchY = TRAILER.hitchHeightM;
  for (const side of [-1, 1]) {
    const fromX = side * 0.36;
    const fromZ = bed.frontZ;
    const toX = side * 0.03;
    const toZ = hitchZ - 0.1;
    const bar = Math.hypot(toX - fromX, toZ - fromZ);
    const mesh = add(root, box(0.04, 0.04, bar), frame, (fromX + toX) / 2, bed.floorY - 0.07,
      (fromZ + toZ) / 2);
    mesh.rotation.y = Math.atan2(toX - fromX, toZ - fromZ);
  }
  const hitch = new Object3D();
  hitch.name = TRAILER_NODES.hitch;
  hitch.position.set(0, hitchY, hitchZ);
  root.add(hitch);
  add(root, box(0.07, 0.06, 0.16), frame, 0, hitchY + 0.03, hitchZ - 0.06);
  add(root, new SphereGeometry(0.035, 10, 8), steel, 0, hitchY, hitchZ);

  // Seat box with a green cushion, rear left.
  const seatX = 0.25;
  const seatZ = bed.rearZ + 0.26;
  const boxH = bed.seatTopM - 0.04;
  add(root, box(0.42, boxH, 0.4), wood, seatX, bed.floorY + boxH / 2, seatZ);
  add(root, box(0.42, 0.05, 0.4), cushion, seatX, bed.floorY + bed.seatTopM - 0.02, seatZ);
  const seat = new Object3D();
  seat.name = TRAILER_NODES.seat;
  seat.position.set(seatX, bed.floorY + bed.seatTopM, seatZ + 0.04);
  root.add(seat);

  const slot = new Object3D();
  slot.name = TRAILER_NODES.suitcaseSlot;
  slot.position.set(-0.26, bed.floorY, bed.rearZ + 0.3);
  root.add(slot);

  // Antenna crate, front left.
  const crate = new Group();
  crate.name = TRAILER_NODES.crate;
  crate.position.set(0.25, bed.floorY, bed.frontZ - 0.24);
  root.add(crate);
  const crateW = 0.44;
  const crateH = 0.36;
  const crateD = 0.36;
  add(crate, box(crateW, crateH, crateD), wood, 0, crateH / 2, 0);
  for (const y of [0.06, crateH - 0.06]) {
    add(crate, box(crateW + 0.01, 0.035, crateD + 0.01), woodDark, 0, y, 0);
  }
  const antennaSpecs: [number, number, number, number][] = [
    [-0.14, -0.1, 0.62, 0.05],
    [-0.03, 0.08, 0.78, -0.04],
    [0.08, -0.06, 0.55, 0.09],
    [0.15, 0.1, 0.7, -0.08],
  ];
  antennaSpecs.forEach(([x, z, height, tilt], i) => {
    const antenna = new Group();
    antenna.name = i === 1 ? TRAILER_NODES.looseAntenna : `trailer-antenna-${i}`;
    antenna.position.set(x, crateH, z);
    antenna.rotation.z = tilt;
    crate.add(antenna);
    add(antenna, new CylinderGeometry(0.008, 0.012, height, 6), black, 0, height / 2, 0);
    add(antenna, new SphereGeometry(0.018, 8, 6), black, 0, height, 0);
    add(antenna, new CylinderGeometry(0.022, 0.022, 0.05, 8), frame, 0, 0.025, 0);
  });

  // Espresso machine under three straps, front right.
  const espresso = new Group();
  espresso.name = TRAILER_NODES.espresso;
  espresso.position.set(-0.25, bed.floorY, bed.frontZ - 0.25);
  root.add(espresso);
  add(espresso, box(0.34, 0.36, 0.3), steel, 0, 0.18, 0);
  add(espresso, box(0.36, 0.03, 0.32), black, 0, 0.375, 0);
  add(espresso, box(0.3, 0.1, 0.02), black, 0, 0.27, -0.155);
  add(espresso, new CylinderGeometry(0.045, 0.045, 0.05, 14), steel, 0, 0.2, -0.175);
  const handle = add(espresso, box(0.025, 0.025, 0.14), black, 0, 0.17, -0.25);
  handle.rotation.x = 0.15;
  const gauge = add(espresso, new CylinderGeometry(0.035, 0.035, 0.012, 16), orange, 0.1, 0.29,
    -0.162);
  gauge.rotation.x = Math.PI / 2;
  for (const x of [-0.08, 0.06]) {
    add(espresso, new CylinderGeometry(0.025, 0.02, 0.045, 10), paint, x, 0.414, 0.05);
  }
  for (const x of [-0.11, 0, 0.11]) {
    add(espresso, box(0.035, 0.012, 0.34), strap, x, 0.396, 0);
    for (const side of [-1, 1]) {
      add(espresso, box(0.035, 0.4, 0.012), strap, x, 0.2, side * 0.157);
    }
  }

  const wantLabels = options.labels ?? typeof document !== 'undefined';
  if (wantLabels) {
    const later = labelTexture(lineText('arrival.s22.crate'), 512, 160, '#1d1d1f',
      LABEL_ART.crate);
    if (later) {
      textures.push(later);
      const material = new MeshStandardMaterial({ map: later, roughness: 0.9 });
      materials.push(material);
      const faces: [number, number, number, number][] = [
        [crateW / 2 + 0.002, 0, Math.PI / 2, 0.34],
        [-crateW / 2 - 0.002, 0, -Math.PI / 2, 0.34],
        [0, crateD / 2 + 0.002, 0, 0.3],
        [0, -crateD / 2 - 0.002, Math.PI, 0.3],
      ];
      for (const [x, z, yaw, size] of faces) {
        const label = add(crate, new PlaneGeometry(size, size * 0.32), material, x,
          crateH * 0.52, z);
        label.rotation.y = yaw;
        label.castShadow = false;
      }
    }
    const sign = labelTexture(lineText('arrival.s22.espresso'), 640, 128, '#b3261e',
      LABEL_ART.espresso);
    if (sign) {
      textures.push(sign);
      const material = new MeshStandardMaterial({ map: sign, roughness: 0.9 });
      materials.push(material);
      const plate = add(root, new PlaneGeometry(0.5, 0.1), material, 0,
        bed.floorY + bed.sideHeightM * 0.55, bed.rearZ - 0.002);
      plate.rotation.y = Math.PI;
      plate.rotation.z = 0.03;
      plate.castShadow = false;
    }
  }

  // Bake the static body into few draw calls; named nodes move or are looked up later.
  for (const name of Object.values(TRAILER_NODES)) {
    const node = root.getObjectByName(name);
    if (node) node.userData.keep = true;
  }
  mergeStaticMeshes(root, (geometry) => {
    geometries.push(geometry);
    return geometry;
  });
  root.updateMatrixWorld(true);
  return {
    object: root,
    wheels,
    node(name: string): Object3D {
      const found = root.getObjectByName(name);
      if (!found) throw new Error(`trailer node ${name} missing`);
      return found;
    },
    dispose(): void {
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}
