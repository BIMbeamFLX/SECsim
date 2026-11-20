import { BufferAttribute, BufferGeometry } from 'three';
import type { MeshArrays } from './terrain';

/** Wrap plain mesh arrays into an indexed BufferGeometry with vertex colours. */
export function geometryFromArrays(arrays: MeshArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3));
  geometry.setAttribute('color', new BufferAttribute(arrays.colors, 3));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
