/**
 * Simplified detail levels made at load time with meshoptimizer. Only the index buffer is
 * rewritten: the level shares every vertex attribute with the full mesh, so skinning, colours
 * and texture coordinates stay valid and no vertex is stored twice.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

/** How far a mesh is reduced. */
export interface SimplifyOptions {
  /** Share of the triangles to keep, 0..1. */
  ratio: number;
  /** Largest deviation allowed, as a share of the extent of the mesh. */
  error: number;
  /** Allow collapses across attribute seams when the object covers few pixels. */
  permissive?: boolean;
}

/** Positions of a geometry as plain floats, whatever its attribute is stored as. */
export function positionsOf(geometry: BufferGeometry): Float32Array {
  const attribute = geometry.getAttribute('position');
  const out = new Float32Array(attribute.count * 3);
  for (let i = 0; i < attribute.count; i += 1) {
    out[i * 3] = attribute.getX(i);
    out[i * 3 + 1] = attribute.getY(i);
    out[i * 3 + 2] = attribute.getZ(i);
  }
  return out;
}

/** Indices of the drawn triangles of a geometry (0, 1, 2 ... if it has no index). */
export function indicesOf(geometry: BufferGeometry): Uint32Array {
  const index = geometry.getIndex();
  const count = index ? index.count : geometry.getAttribute('position').count;
  const out = new Uint32Array(count - (count % 3));
  for (let i = 0; i < out.length; i += 1) out[i] = index ? index.getX(i) : i;
  return out;
}

/**
 * A geometry with the vertex attributes of the given one and fewer triangles, or null if the
 * mesh cannot be reduced by at least a quarter (too small, or the error bound forbids it).
 * The result owns only its index: dispose it without touching the source.
 */
export async function simplifyGeometry(
  geometry: BufferGeometry,
  options: SimplifyOptions,
): Promise<BufferGeometry | null> {
  if (!geometry.getAttribute('position') || geometry.groups.length > 1) return null;
  await MeshoptSimplifier.ready;
  const indices = indicesOf(geometry);
  const target = Math.floor((indices.length / 3) * options.ratio) * 3;
  if (target < 3) return null;
  const [reduced] = MeshoptSimplifier.simplify(
    indices,
    positionsOf(geometry),
    3,
    target,
    options.error,
    options.permissive ? ['Permissive'] : undefined,
  );
  if (reduced.length < 3 || reduced.length > indices.length * 0.75) return null;
  const out = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    out.setAttribute(name, attribute);
  }
  out.morphAttributes = geometry.morphAttributes;
  out.morphTargetsRelative = geometry.morphTargetsRelative;
  const vertexCount = geometry.getAttribute('position').count;
  out.setIndex(
    new BufferAttribute(vertexCount > 65535 ? reduced : new Uint16Array(reduced), 1),
  );
  out.boundingBox = geometry.boundingBox?.clone() ?? null;
  out.boundingSphere = geometry.boundingSphere?.clone() ?? null;
  return out;
}

/** Triangles a geometry draws. */
export function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return Math.floor((index ? index.count : geometry.getAttribute('position').count) / 3);
}

/** Resolves once simplifyToError may be called. */
export async function simplifierReady(): Promise<void> {
  await MeshoptSimplifier.ready;
}

/**
 * The triangles left of an index list when it is reduced as far as an error of errorM, in the
 * units of the positions, allows; `locked` vertices are kept where they are. Call after
 * simplifierReady().
 */
export function simplifyToError(
  indices: Uint32Array,
  positions: Float32Array,
  errorM: number,
  locked: readonly number[] = [],
): Uint32Array {
  const lock = new Uint8Array(positions.length / 3);
  for (const vertex of locked) lock[vertex] = 1;
  const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
    indices,
    positions,
    3,
    new Float32Array(0),
    0,
    [],
    lock,
    6,
    errorM,
    ['ErrorAbsolute'],
  );
  return reduced;
}
