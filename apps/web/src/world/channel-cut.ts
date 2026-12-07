import { BufferAttribute, BufferGeometry } from 'three';
import { CutIndex, makeCutShape, type CutShape } from './layers/roads/cut';
import { createFootprintIndex, type FootprintIndex } from './footprints';
import type { Vec2 } from './format';

const footprints = new WeakMap<readonly CutShape[], FootprintIndex>();

/** Horizontal extent of the excavated channels, shared by vegetation placement and streaming. */
export function channelFootprint(cuts?: readonly CutShape[]): FootprintIndex | undefined {
  if (!cuts?.length) return undefined;
  let footprint = footprints.get(cuts);
  if (!footprint) {
    const outlines = cuts.map(({ points }) => {
      const ring: Vec2[] = [];
      for (let i = 0; i < points.length; i += 2) ring.push([points[i], points[i + 1]]);
      return { ring };
    });
    footprint = createFootprintIndex(outlines);
    footprints.set(cuts, footprint);
  }
  return footprint;
}

/** Paired left and right bank coordinates, in the game's x/z frame. */
export type BankSection = [number, number, number, number];

export function bankCuts(sections: BankSection[]): CutShape[] {
  return sections.slice(1).map((next, i) => {
    const a = sections[i];
    return makeCutShape(new Float64Array([...a, next[2], next[3], next[0], next[1]]), 0);
  });
}

// Barycentric weights carry height, normals and tint through each cut. Using weights
// also handles a vertical tile skirt, whose projection on the map is only a line.
type Vertex = [x: number, z: number, u: number, v: number];

function subtractBank(polygon: Vertex[], cut: CutShape): Vertex[][] {
  let inside = polygon;
  const pieces: Vertex[][] = [];
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8;
    const x = cut.points[i], z = cut.points[i + 1];
    const dx = cut.points[j] - x, dz = cut.points[j + 1] - z;
    const distance = (p: Vertex) => dx * (p[1] - z) - dz * (p[0] - x);
    const sign = Math.sign(distance([cut.points[(i + 4) % 8], cut.points[(i + 5) % 8], 0, 0]));
    const rest: Vertex[] = [], outside: Vertex[] = [];
    for (let k = 0; k < inside.length; k++) {
      const p = inside[k], q = inside[(k + 1) % inside.length];
      const d = sign * distance(p), e = sign * distance(q);
      (d >= 0 ? rest : outside).push(p);
      if ((d < 0 && e > 0) || (e < 0 && d > 0)) {
        const t = d / (d - e);
        const intersection = p.map((v, n) => v + t * (q[n] - v)) as Vertex;
        rest.push(intersection);
        outside.push(intersection);
      } else if (d === 0) outside.push(p);
    }
    if (rest.length < 3) return [polygon];
    if (outside.length >= 3) pieces.push(outside);
    inside = rest;
  }
  return pieces;
}

/** Excavate only intersecting triangles, interpolating the original normals and water tints. */
export function cutChannel(geometry: BufferGeometry, cuts?: CutShape[]): BufferGeometry {
  if (!cuts?.length || !geometry.index) return geometry;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const nearby = cuts.filter(c => c.maxX >= bounds.min.x && c.minX <= bounds.max.x &&
    c.maxZ >= bounds.min.z && c.minZ <= bounds.max.z);
  if (!nearby.length) return geometry;

  const spatial = nearby.length > 24 ? new CutIndex(nearby) : null;
  const query = makeCutShape(new Float64Array(0), -1);
  const pos = geometry.getAttribute('position');
  const attrs = Object.entries(geometry.attributes);
  const extra = attrs.map(() => [] as number[]);
  const indices: number[] = [];
  let count = pos.count;
  for (let i = 0; i < geometry.index.count; i += 3) {
    const ids = [0, 1, 2].map(j => geometry.index!.getX(i + j));
    const [a, b, c] = ids;
    const ax = pos.getX(a), az = pos.getZ(a);
    const bx = pos.getX(b) - ax, bz = pos.getZ(b) - az;
    const cx = pos.getX(c) - ax, cz = pos.getZ(c) - az;
    const tri: Vertex[] = [[ax, az, 0, 0], [ax + bx, az + bz, 1, 0], [ax + cx, az + cz, 0, 1]];
    let pieces = [tri];
    const x0 = Math.min(ax, ax+bx, ax+cx), x1 = Math.max(ax, ax+bx, ax+cx);
    const z0 = Math.min(az, az+bz, az+cz), z1 = Math.max(az, az+bz, az+cz);
    query.minX = x0; query.maxX = x1;
    query.minZ = z0; query.maxZ = z1;
    for (const cut of spatial ? spatial.above(query) : nearby) {
      if (cut.maxX < x0 || cut.minX > x1 || cut.maxZ < z0 || cut.minZ > z1) continue;
      pieces = pieces.flatMap(p => subtractBank(p, cut));
    }
    if (pieces.length === 1 && pieces[0] === tri) {
      indices.push(a, b, c);
      continue;
    }
    for (const piece of pieces) {
      const first = count;
      for (const [, , u, v] of piece) {
        attrs.forEach(([, attr], k) => {
          for (let n = 0; n < attr.itemSize; n++) {
            extra[k].push(attr.getComponent(a, n) * (1-u-v) +
              attr.getComponent(b, n) * u + attr.getComponent(c, n) * v);
          }
        });
        if (count >= first + 2) indices.push(first, count - 1, count);
        count++;
      }
    }
  }
  attrs.forEach(([name, attr], k) => {
    if (!extra[k].length) return;
    const values = new Float32Array(count * attr.itemSize);
    values.set(attr.array);
    values.set(extra[k], attr.count * attr.itemSize);
    geometry.setAttribute(name, new BufferAttribute(values, attr.itemSize));
  });
  geometry.setIndex(indices);
  return geometry;
}
