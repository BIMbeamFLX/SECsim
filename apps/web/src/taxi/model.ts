/**
 * The taxi built in code: a stylised Funchal taxi (yellow, one blue band, white roof box, no
 * logo, no brand) from a few boxes and cylinders, about 300 triangles in one geometry with
 * vertex colours, so a parked row is one instanced draw call. The rank sign is a pole with a
 * board. Origin at the ground between the wheels, the nose points +z.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
    // Lower body, the blue band along both sides, the cabin and its glass.
    box(TAXI_SIZE.widthM, 0.62, TAXI_SIZE.lengthM, C.body, 0, 0.62, 0),
    box(TAXI_SIZE.widthM + 0.02, 0.13, TAXI_SIZE.lengthM - 0.5, C.band, 0, 0.66, 0),
    box(1.58, 0.5, 2.2, C.body, 0, 1.18, -0.2),
    box(1.6, 0.34, 1.9, C.glass, 0, 1.17, -0.2),
    box(1.5, 0.34, 2.24, C.glass, 0, 1.17, -0.2),
    // Roof box "TAXI" (the word sits on its own canvas only on the rank sign; the box is plain).
    box(0.72, 0.2, 0.3, C.roof, 0, 1.53, -0.15),
    // Lights and plates; the plate text is invented (TAXI_UI.plate), drawn nowhere in 3D.
    box(0.3, 0.12, 0.04, C.light, halfW - 0.3, 0.72, TAXI_SIZE.lengthM / 2),
    box(0.3, 0.12, 0.04, C.light, -halfW + 0.3, 0.72, TAXI_SIZE.lengthM / 2),
    box(0.52, 0.12, 0.04, C.plate, 0, 0.45, TAXI_SIZE.lengthM / 2 + 0.01),
    box(0.52, 0.12, 0.04, C.plate, 0, 0.45, -TAXI_SIZE.lengthM / 2 - 0.01),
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
export function createParkedTaxis(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  poses: readonly { x: number; y: number; z: number; heading: number }[],
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(poses.length, 1));
  mesh.name = 'taxi:parked';
  mesh.count = poses.length;
  const m = new Matrix4();
  poses.forEach((pose, i) => {
    m.makeRotationY(pose.heading).setPosition(pose.x, pose.y, pose.z);
    mesh.setMatrixAt(i, m);
  });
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

/** Canvas of the sign's board: black "TAXI" on yellow; null without a DOM (tests). */
function signTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#f2c418';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#1f57b8';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 58);
  g.fillStyle = '#101316';
  g.font = 'bold 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(TAXI_UI.sign, 64, 35);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Rank signs: a grey pole with a yellow board at each spot, facing yaw. */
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
    side: DoubleSide,
  });
  for (const spot of spots) {
    const pole = new Mesh(poleGeometry, poleMaterial);
    pole.position.set(spot.x, spot.y + 1.2, spot.z);
    const board = new Mesh(boardGeometry, boardMaterial);
    board.position.set(spot.x, spot.y + 2.2, spot.z);
    board.rotation.y = spot.yaw;
    object.add(pole, board);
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
