/**
 * The taxi built in code: a stylised Funchal taxi (yellow, one blue band, white roof box, no
 * logo, no brand) from tapered bodywork and wheels, under 400 triangles in one geometry with
 * vertex colours, so a parked row is one instanced draw call. The rank sign is a pole with a
 * board. Origin at the ground between the wheels, the nose points +z.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  FrontSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Art2dKey } from '../art2d';
import { paintedTexture } from '../world/painted';
import { TAXI_COLORS, TAXI_UI } from './data';

/** Size of the taxi, metres. */
export const TAXI_SIZE = { lengthM: 4.4, widthM: 1.76, heightM: 1.62 } as const;

function part(geometry: BufferGeometry, color: number, x: number, y: number, z: number):
  BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.translate(x, y, z);
  const c = new Color().setHex(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  return flat;
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number):
  BufferGeometry {
  return part(new BoxGeometry(w, h, d), color, x, y, z);
}

/** Eight-sided horizontal section with clipped corners, in metres from the axles' midpoint. */
function section(y: number, w: number, rear: number, nose: number, cut: number): number[][] {
  return [[-w, y, rear + cut], [-w + cut, y, rear], [w - cut, y, rear], [w, y, rear + cut],
    [w, y, nose - cut], [w - cut, y, nose], [-w + cut, y, nose], [-w, y, nose - cut]];
}

function bodywork(): BufferGeometry {
  const C = TAXI_COLORS;
  const positions: number[] = [], colors: number[] = [];
  function triangle(a: number[], b: number[], c: number[], tint: number): void {
    positions.push(...a, ...b, ...c);
    const color = new Color(tint);
    for (const point of [a, b, c]) {
      const sky = tint === C.glass && point[1] > 1.4;
      const shade = sky ? new Color(0x506474) : color;
      colors.push(shade.r, shade.g, shade.b);
    }
  }
  function belt(lower: number[][], upper: number[][], tint: number, windows = false): void {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      const color = windows && i % 2 === 0 ? C.body : tint;
      triangle(lower[i], upper[i], upper[j], color);
      triangle(lower[i], upper[j], lower[j], color);
    }
  }
  const base = section(0.34, 0.81, -2.10, 2.09, 0.18);
  const waist = section(0.65, 0.88, -2.20, 2.20, 0.15);
  const stripe = section(0.74, 0.88, -2.20, 2.20, 0.15);
  const shoulder = section(0.92, 0.84, -2.09, 2.03, 0.17);
  const sill = section(0.96, 0.79, -1.53, 1.23, 0.11);
  const roof = section(1.43, 0.66, -0.99, 0.52, 0.10);
  belt(base, waist, C.body);
  belt(waist, stripe, C.band);
  belt(stripe, shoulder, C.body);
  belt(shoulder, sill, C.body);
  belt(sill, roof, C.glass, true);
  for (let i = 1; i < 7; i++) {
    triangle(roof[0], roof[i + 1], roof[i], C.body);
    triangle(base[0], base[i], base[i + 1], C.tyre);
  }
  // The black centre pillar follows the rake of each side window.
  for (const sign of [-1, 1]) {
    const pillar = [[0.793, 0.96, -0.35], [0.663, 1.43, -0.35],
      [0.663, 1.43, -0.24], [0.793, 0.96, -0.24]].map(([x, y, z]) => [sign * x, y, z]);
    if (sign < 0) pillar.reverse();
    triangle(pillar[0], pillar[1], pillar[2], C.tyre);
    triangle(pillar[0], pillar[2], pillar[3], C.tyre);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function wheel(x: number, z: number): BufferGeometry {
  const g = new CylinderGeometry(0.32, 0.32, 0.22, 10, 1);
  g.applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2));
  return part(g, TAXI_COLORS.tyre, x, 0.32, z);
}

/** The taxi's geometry with vertex colours; one per game, shared by every taxi. */
export function createTaxiGeometry(): BufferGeometry {
  const C = TAXI_COLORS;
  const halfW = TAXI_SIZE.widthM / 2;
  const parts = [
    bodywork(),
    box(0.64, 0.18, 0.29, C.roof, 0, 1.52, -0.16),
    box(0.50, 0.13, 0.05, C.plate, 0, 0.63, -2.19),
    box(0.50, 0.13, 0.05, C.plate, 0, 0.63, 2.19),
    ...[-1, 1].flatMap(side => [
      box(0.36, 0.13, 0.065, 0xa52e24, side * 0.53, 0.76, -2.17),
      box(0.37, 0.12, 0.065, C.light, side * 0.53, 0.76, 2.17),
      ...[-1.35, 1.35].map(z => part(new CircleGeometry(0.17, 10)
        .rotateY(side * Math.PI / 2), 0x93999a, side * (halfW + 0.032), 0.32, z)),
    ]),
    wheel(halfW - 0.08, 1.35),
    wheel(-halfW + 0.08, 1.35),
    wheel(halfW - 0.08, -1.35),
    wheel(-halfW + 0.08, -1.35),
  ];
  const merged = mergeGeometries(parts, false);
  for (const geometry of parts) geometry.dispose();
  if (!merged) throw new Error('taxi: geometry merge failed');
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/** Shared material of every taxi. */
export function createTaxiMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
}

/** A parked row of taxis: one instanced draw call. */
/** Where a taxi stands: the ground point between its wheels and its heading. */
export interface ParkedTaxiPose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/**
 * Pose tangent to the ground under the four wheels, like parked traffic: on a sloping street
 * a level car would sink one end into the paving.
 */
export function parkedTaxiMatrix(
  pose: ParkedTaxiPose,
  heightAt?: (x: number, z: number) => number,
): Matrix4 {
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  const grade = (dx: number, dz: number, radius: number): number =>
    heightAt
      ? (heightAt(pose.x + dx * radius, pose.z + dz * radius) -
          heightAt(pose.x - dx * radius, pose.z - dz * radius)) /
        (2 * radius)
      : 0;
  const forward = new Vector3(sin, grade(sin, cos, TAXI_SIZE.lengthM * 0.35), cos).normalize();
  const right = new Vector3(cos, grade(cos, -sin, TAXI_SIZE.widthM * 0.4), -sin);
  const up = new Vector3().crossVectors(forward, right).normalize();
  right.crossVectors(up, forward);
  return new Matrix4().makeBasis(right, up, forward).setPosition(pose.x, pose.y, pose.z);
}

export function createParkedTaxis(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  poses: readonly ParkedTaxiPose[],
  heightAt?: (x: number, z: number) => number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(poses.length, 1));
  mesh.name = 'taxi:parked';
  mesh.count = poses.length;
  poses.forEach((pose, i) => mesh.setMatrixAt(i, parkedTaxiMatrix(pose, heightAt)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The moving taxi of a ride. */
export function createRideTaxi(geometry: BufferGeometry, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = 'taxi:ride';
  mesh.castShadow = true;
  mesh.visible = false;
  return mesh;
}

/** The enamel rank plate (art2d.ts, ORDERS-b3.md A1): yellow, a blue band, a car at the left. */
export const TAXI_RANK_ART: Art2dKey = 'world-taxi-rank';

/** Canvas of the rank board, pixels: the 2:1 of the 0.8 x 0.4 m board. */
export const TAXI_RANK_CANVAS = { width: 256, height: 128 } as const;

/**
 * Paint the rank board: the enamel plate with "TAXI" in the field right of its car, or, until
 * it loads and when it fails, black "TAXI" on yellow in a blue frame.
 */
export function paintRankSign(g: CanvasRenderingContext2D, image: CanvasImageSource | null): void {
  const { width: w, height: h } = TAXI_RANK_CANVAS;
  g.fillStyle = '#101316';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (image) {
    g.drawImage(image, 0, 0, w, h);
    g.font = `bold ${Math.round(h * 0.56)}px system-ui, sans-serif`;
    g.fillText(TAXI_UI.sign, w * 0.62, h * 0.46, w * 0.66);
    return;
  }
  g.fillStyle = '#f2c418';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#1f57b8';
  g.lineWidth = h * 0.094;
  g.strokeRect(h * 0.047, h * 0.047, w - h * 0.094, h - h * 0.094);
  g.fillStyle = '#101316';
  g.font = `bold ${Math.round(h * 0.625)}px system-ui, sans-serif`;
  g.fillText(TAXI_UI.sign, w / 2, h * 0.547);
}

/** Canvas of the sign's board; null without a DOM (tests). */
function signTexture(): CanvasTexture | null {
  return paintedTexture(TAXI_RANK_ART, TAXI_RANK_CANVAS.width, TAXI_RANK_CANVAS.height,
    paintRankSign);
}

/**
 * Rank signs: a grey pole with a yellow board at each spot, facing yaw. The board is two
 * front-side planes back to back, so the plate reads the right way round from both sides.
 */
export function createRankSigns(
  spots: readonly { x: number; y: number; z: number; yaw: number }[],
): { object: Group; dispose(): void } {
  const object = new Group();
  object.name = 'taxi:ranks';
  const poleGeometry = new CylinderGeometry(0.04, 0.04, 2.4, 6, 1);
  const poleMaterial = new MeshStandardMaterial({ color: 0x6c7178, roughness: 0.6 });
  const boardGeometry = new PlaneGeometry(0.8, 0.4);
  const texture = signTexture();
  const boardMaterial = new MeshStandardMaterial({
    color: texture ? 0xffffff : TAXI_COLORS.body,
    map: texture,
    roughness: 0.7,
    side: FrontSide,
  });
  for (const spot of spots) {
    const pole = new Mesh(poleGeometry, poleMaterial);
    pole.position.set(spot.x, spot.y + 1.2, spot.z);
    object.add(pole);
    for (const turn of [0, Math.PI]) {
      const board = new Mesh(boardGeometry, boardMaterial);
      board.position.set(spot.x, spot.y + 2.2, spot.z);
      board.rotation.y = spot.yaw + turn;
      object.add(board);
    }
  }
  return {
    object,
    dispose(): void {
      object.removeFromParent();
      poleGeometry.dispose();
      poleMaterial.dispose();
      boardGeometry.dispose();
      boardMaterial.dispose();
      texture?.dispose();
    },
  };
}
