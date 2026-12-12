/**
 * The portal at the end of the Walk (TECH-WALK section 2, SPIKE-CAMARA section 5): the head wall
 * of the seaside tunnel at the route's mouth (walk/route.ts PORTAL), its opening facing back down
 * the route. Built in code like the arrival's coast portal (cinematic/scenes/arrival/coastroad.ts)
 * with the road layer's arch outline: a bore 4.2 x 3.4 m, wings 2 m, the wall top 3 m over the
 * bore. The step between the bay and the collage ground is 6 m: seen from the side, a wall alone
 * reads as a loose box, so wing walls slope down to the ground beside it and a rock block 24 m
 * deep stands behind it, its top rising into the slope. Fixed boxes keep the player out; the
 * player never enters: the cut to the barbecue comes 8 m before the mouth.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  Shape,
} from 'three';
import { PORTAL } from '../../walk/route';
import { archOutline } from '../layers/roads/tunnels';
import type { SolidBox } from './solids';

/** The portal's measures, metres, and its colours (sRGB). */
export const PORTAL_BUILD = {
  bore: { width: 4.2, height: 3.4, wing: 2 },
  /** Thickness of the head wall and of its wing walls. */
  wallDepthM: 1.2,
  /** The wall top over the bore. */
  topOverM: 3,
  /** The rock block behind the wall: its depth, and how far its top rises to the back. */
  blockDepthM: 24,
  blockRiseM: 6,
  /** Wing walls beside the head wall: out from its edge, and their height at the outer end. */
  wingOutM: 8,
  wingEndM: 1.5,
  /** The dark bore behind the opening. */
  boreDepthM: 20,
  /** Everything reaches this far below the ground at the mouth, so no slope shows a gap. */
  footM: 2.5,
  colours: { wall: 0xb9b2a5, rock: 0x6b645a, dark: 0x050506 },
} as const;

/** The portal in the world. */
export interface PortalView {
  readonly object: Group;
  /** The fixed boxes that keep the player out, in world space. */
  readonly solids: readonly SolidBox[];
  dispose(): void;
}

/** Half the head wall's width and its top over the mouth's ground, metres. */
export function portalFrame(): { edge: number; top: number } {
  const { bore, topOverM } = PORTAL_BUILD;
  return { edge: bore.width / 2 + bore.wing, top: bore.height + topOverM };
}

/** Trace a closed outline into a shape or a hole. */
function trace(path: Path, outline: readonly (readonly [number, number])[]): void {
  outline.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
  path.closePath();
}

/** A shape extruded thickness metres back from the front plane (local z 0 to -thickness). */
function slab(shape: Shape, thickness: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.translate(0, 0, -thickness);
  return geometry;
}

/** The head wall: a rectangle with the arch of the bore cut out. */
function headWall(): BufferGeometry {
  const { edge, top } = portalFrame();
  const foot = -PORTAL_BUILD.footM;
  const shape = new Shape();
  trace(shape, [
    [-edge, foot],
    [edge, foot],
    [edge, top],
    [-edge, top],
  ]);
  const hole = new Path();
  trace(hole, archOutline(PORTAL_BUILD.bore));
  shape.holes.push(hole);
  return slab(shape, PORTAL_BUILD.wallDepthM);
}

/** A wing wall on one side (1 right of the opening seen from outside, -1 left), sloping down. */
function wingWall(side: 1 | -1): BufferGeometry {
  const { edge, top } = portalFrame();
  const { wingOutM, wingEndM, footM } = PORTAL_BUILD;
  const shape = new Shape();
  // ExtrudeGeometry winds the mirrored outline itself.
  trace(
    shape,
    [
      [edge, -footM],
      [edge + wingOutM, -footM],
      [edge + wingOutM, wingEndM],
      [edge, top],
    ].map(([x, y]) => [side * x, y] as const),
  );
  return slab(shape, PORTAL_BUILD.wallDepthM);
}

/** The rock block behind the wall, its top rising toward the back. */
function rockBlock(): BufferGeometry {
  const { edge, top } = portalFrame();
  const { blockDepthM, blockRiseM, footM, wallDepthM } = PORTAL_BUILD;
  const height = top + footM;
  const geometry = new BoxGeometry(2 * edge, height, blockDepthM);
  geometry.translate(0, height / 2 - footM, -wallDepthM - blockDepthM / 2);
  const position = geometry.getAttribute('position');
  const backZ = -wallDepthM - blockDepthM;
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) > top - 1e-6 && position.getZ(i) < backZ + 1e-6) {
      position.setY(i, top + blockRiseM);
    }
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** The dark bore: a box whose front shows through the arch, inside the wall's depth. */
function bore(): BufferGeometry {
  const { width, height } = PORTAL_BUILD.bore;
  const { boreDepthM, wallDepthM } = PORTAL_BUILD;
  const geometry = new BoxGeometry(width + 0.4, height + 0.4, boreDepthM);
  geometry.translate(0, (height + 0.4) / 2 - 0.2, -wallDepthM / 2 - boreDepthM / 2);
  return geometry;
}

/** A point of the portal's frame (x across, y up, z out of the opening) in world space. */
function toWorld(x: number, y: number, z: number, ground: number): [number, number, number] {
  const cos = Math.cos(PORTAL.yaw);
  const sin = Math.sin(PORTAL.yaw);
  return [PORTAL.x + x * cos + z * sin, ground + y, PORTAL.z - x * sin + z * cos];
}

/** The fixed boxes: the wall with the block behind it, and the low wing walls. */
export function portalSolids(ground: number): SolidBox[] {
  const { edge, top } = portalFrame();
  const { blockDepthM, wallDepthM, wingOutM, wingEndM, footM } = PORTAL_BUILD;
  const depth = wallDepthM + blockDepthM;
  const body: SolidBox = {
    centre: toWorld(0, (top - footM) / 2, -depth / 2, ground),
    half: [edge, (top + footM) / 2, depth / 2],
    yaw: PORTAL.yaw,
  };
  const wingX = edge + wingOutM / 2;
  const wings = ([1, -1] as const).map(
    (side): SolidBox => ({
      centre: toWorld(side * wingX, (wingEndM - footM) / 2, -wallDepthM / 2, ground),
      half: [wingOutM / 2, (wingEndM + footM) / 2, wallDepthM / 2],
      yaw: PORTAL.yaw,
    }),
  );
  return [body, ...wings];
}

/** The portal on the ground at its mouth; add `object` to the scene, install `solids`. */
export function createPortal(heightAt: (x: number, z: number) => number): PortalView {
  const ground = heightAt(PORTAL.x, PORTAL.z);
  const { colours } = PORTAL_BUILD;
  const wallMaterial = new MeshStandardMaterial({ color: colours.wall, roughness: 0.9 });
  const rockMaterial = new MeshStandardMaterial({
    color: colours.rock,
    roughness: 0.95,
    flatShading: true,
    side: DoubleSide,
  });
  const darkMaterial = new MeshBasicMaterial({ color: colours.dark });
  const object = new Group();
  object.name = 'walk:portal';
  object.position.set(PORTAL.x, ground, PORTAL.z);
  object.rotation.y = PORTAL.yaw;
  const parts: [string, BufferGeometry, Material, boolean][] = [
    ['head-wall', headWall(), wallMaterial, true],
    ['wing-right', wingWall(1), wallMaterial, true],
    ['wing-left', wingWall(-1), wallMaterial, true],
    ['rock', rockBlock(), rockMaterial, true],
    ['bore', bore(), darkMaterial, false],
  ];
  for (const [name, geometry, material, shadow] of parts) {
    const mesh = new Mesh(geometry, material);
    mesh.name = `walk:portal-${name}`;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    object.add(mesh);
  }
  object.updateMatrixWorld(true);
  return {
    object,
    solids: portalSolids(ground),
    dispose(): void {
      object.removeFromParent();
      for (const [, geometry] of parts) geometry.dispose();
      for (const material of [wallMaterial, rockMaterial, darkMaterial]) material.dispose();
    },
  };
}
