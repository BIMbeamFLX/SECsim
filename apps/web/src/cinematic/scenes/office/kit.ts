/** Small geometry helpers shared by the office and the cabin sets. */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Placement of one instance: position, yaw (about y) and optional scale or full rotation. */
export interface Place {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const tmpEuler = new Euler();
const tmpQuat = new Quaternion();
const tmpPos = new Vector3();
const tmpScale = new Vector3();

/** Matrix of a placement; rotation order YXZ (yaw, then pitch, then roll). */
export function placeMatrix(p: Place, out = new Matrix4()): Matrix4 {
  tmpEuler.set(p.pitch ?? 0, p.yaw ?? 0, p.roll ?? 0, 'YXZ');
  tmpQuat.setFromEuler(tmpEuler);
  tmpPos.set(p.x, p.y, p.z);
  tmpScale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
  return out.compose(tmpPos, tmpQuat, tmpScale);
}

/** Instanced mesh with one instance per placement; shadows on. */
export function instances(
  geometry: BufferGeometry,
  material: Material | Material[],
  places: readonly Place[],
  name: string,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(places.length, 1));
  mesh.name = name;
  mesh.count = places.length;
  const m = new Matrix4();
  places.forEach((p, i) => mesh.setMatrixAt(i, placeMatrix(p, m)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Axis-aligned box given by its min and max corner. */
export function boxBetween(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): BufferGeometry {
  const g = new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** Box of size w, h, d standing on y = 0 around the origin, moved by (x, y, z). */
export function boxAt(w: number, h: number, d: number, x = 0, y = 0, z = 0): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return g;
}

/** Paint every vertex of a geometry one colour. */
export function tint(geometry: BufferGeometry, hex: number): BufferGeometry {
  const c = new Color(hex);
  const count = geometry.attributes.position.count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** Merge geometries that share attributes; disposes the parts. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const plain = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const merged = mergeGeometries(plain, false);
  for (const p of parts) p.dispose();
  for (const p of plain) p.dispose();
  if (!merged) throw new Error('Geometries could not be merged');
  return merged;
}

/** Scale the uv of a geometry so a texture repeats every `metres` (box faces in world size). */
export function scaleUv(geometry: BufferGeometry, su: number, sv: number): BufferGeometry {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geometry;
}
