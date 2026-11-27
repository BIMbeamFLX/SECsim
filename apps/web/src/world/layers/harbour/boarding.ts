import { DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import type { PhysicsWorld } from '../../../physics/world';
import type { PierIndex } from '../../mesh/piers';
import type { PropPart } from '../props/library';
import { ModelBuilder, rgb, type V3 } from './model';
import type { ShipBerth } from './ship';

const BOARD = [rgb('#68513b'), rgb('#5e4938'), rgb('#624d3c')];
const ROPE = rgb('#9d8964');

/** A slatted gangway. The boards share a continuous top plane across their seams. */
function gangway(model: ModelBuilder, start: V3, end: V3, width: number, quayEntrance = false): void {
  const dx = end[0] - start[0], dz = end[2] - start[2];
  const length = Math.hypot(dx, dz);
  const point = (t: number, side: number, lift = 0): V3 => [
    start[0] + dx * t + side * dz / length,
    start[1] + (end[1] - start[1]) * t + lift,
    start[2] + dz * t - side * dx / length,
  ];
  const half = width / 2;
  const boards = Math.ceil(length / 0.26);
  for (let i = 0; i < boards; i++) {
    const a = i / boards, b = (i + 1) / boards;
    model.quad(point(a, -half), point(b, -half), point(b, half), point(a, half),
      [0, 1, 0], quayEntrance && i < 2 ? rgb('#aa8c62') : BOARD[i % BOARD.length]);
  }
  for (const side of [-half, half]) {
    model.tube(point(0, side, -0.08), point(1, side, -0.08), 0.1, 0.1, 6, BOARD[1]);
    const posts = Math.ceil(length / 2);
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      model.tube(point(t, side), point(t, side, 0.94), 0.055, 0.055, 6, BOARD[1]);
    }
    for (const y of [0.52, 0.92]) {
      model.tube(point(0, side, y), point(1, side, y), 0.035, 0.035, 6, ROPE);
    }
  }
}

/** Board at the waist and climb two flights up the starboard side of the sterncastle. */
export function createShipAccess(
  berth: ShipBerth, sea: number, piers: Pick<PierIndex, 'surfaceAt'>, physics: PhysicsWorld, timberParts: readonly PropPart[],
) {
  const c = Math.cos(berth.yaw), s = Math.sin(berth.yaw);
  const z = 2.5;
  const model = new ModelBuilder();
  let side = 0;
  for (const sign of [-1, 1]) {
    for (let d = 7; d <= 22; d += 0.5) {
      const x = sign * d;
      const wx = berth.x + x * c + z * s, wz = berth.z - x * s + z * c;
      const pier = piers.surfaceAt(wx, wz);
      if (pier === null) continue;
      const y = Math.max(pier, physics.groundBelow(wx, wz)) - sea;
      if (Math.abs(y - 3.55) > (d - 3.9) * 0.48) continue;
      gangway(model, [x, y + 0.035, z], [sign * 3.9, 3.62, z], 1.74, true);
      side = sign;
      break;
    }
    if (side) break;
  }
  if (!side) return null;
  model.tube([-side * 4.4, 4.34, 0.9], [-side * 4.31, 4.38, 4.1], 0.045, 0.045, 6, ROPE);
  gangway(model, [1.9, 3.58, 1.1], [1.9, 7.04, -7.15], 1.65);
  gangway(model, [1.9, 7.04, -7.15], [1.9, 9.15, -10.55], 1.65);
  const mesh = new Mesh(model.geometry(), new MeshStandardMaterial({
    vertexColors: true, side: DoubleSide, roughness: 0.96,
  }));
  mesh.name = 'carrack-gangways';
  mesh.castShadow = mesh.receiveShadow = true;

  // Use the authored low-detail timber below the sails, including deck, rails and hull.
  const vertices = [...model.positions], indices = [...model.indices];
  for (const part of timberParts) {
    if (part.material.name !== 'Tar, oak and painted linen') continue;
    const pos = part.geometry.getAttribute('position'), index = part.geometry.index;
    if (!index) continue;
    const offset = vertices.length / 3;
    for (let i = 0; i < pos.count; i++) vertices.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i+1), d = index.getX(i+2);
      if (Math.max(pos.getY(a), pos.getY(b), pos.getY(d)) < 10.2) {
        indices.push(offset + a, offset + b, offset + d);
      }
    }
  }
  const desc = physics.rapier.ColliderDesc.trimesh(Float32Array.from(vertices), Uint32Array.from(indices),
    physics.rapier.TriMeshFlags.FIX_INTERNAL_EDGES);
  desc.setTranslation(berth.x, sea, berth.z);
  desc.setRotation({x: 0, y: Math.sin(berth.yaw / 2), z: 0, w: Math.cos(berth.yaw / 2)});
  return { mesh, release: physics.addWalkable(desc) };
}
