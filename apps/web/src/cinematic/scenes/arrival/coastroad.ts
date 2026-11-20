/**
 * Camera set for shot 25: about 170 m of coast road on a ledge above the sea, parapet wall
 * and railing, a banana terrace uphill and a tunnel portal at the west end. No collision.
 * Frame: the road runs along -x (westwards), +z is the sea side, y = 0 on the road.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
} from 'three';
import { getTextureSet } from '../../../render/textures';
import type { Rng } from '../../../util/random';
import { archOutline } from '../../../world/layers/roads/tunnels';
import type { Kit } from './kit';
import { mergeStaticMeshes } from './merge';

/** Layout of the coast road set, metres in its frame. */
export const COAST = {
  eastX: 40,
  /** Head wall of the tunnel portal. */
  portalX: -128,
  westX: -150,
  halfWidthM: 3.6,
  /** Height of the road above the sea. */
  deckAboveSeaM: 70,
  /** Small bump in the road where the loose antenna falls off. */
  bumpX: -62,
  portal: { width: 8.4, height: 5.4, wing: 2.4 },
} as const;

function tiled(kit: Kit, name: string, tint: number, roughness = 0.85): MeshStandardMaterial {
  const set = getTextureSet(name);
  const material = kit.material({
    color: tint,
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    roughness,
    side: DoubleSide,
  });
  material.userData.repeatMeters = set.repeatMeters;
  return material;
}

/** Quad strip from four corners with UVs in metres / repeat. */
function quad(
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  repeatM: number,
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / repeatM;
  const ad = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / repeatM;
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, ab, 0, ab, ad, 0, ad], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

function repeatOf(material: MeshStandardMaterial): number {
  const value = (material.userData as { repeatMeters?: unknown }).repeatMeters;
  return typeof value === 'number' && value > 0 ? value : 2;
}

/** A banana leaf: long, wide, drooping, split in places. */
function bananaLeaf(length: number, width: number): BufferGeometry {
  const steps = 8;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = i / steps;
    const along = s * length;
    const y = -0.45 * s * s * length;
    const half = width * Math.sin(Math.PI * Math.min(0.15 + s * 0.9, 1)) * 0.5;
    positions.push(-half, y - half * 0.15, along, 0, y + 0.02, along, half, y - half * 0.15, along);
    if (i < steps) {
      const a = i * 3;
      const b = a + 3;
      index.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Build the coast road set. */
export function createCoastRoad(kit: Kit, rng: Rng): { root: Group } {
  const C = COAST;
  const root = new Group();
  root.name = 'arrival-coastroad';
  const asphalt = tiled(kit, 'asphalt', 0xffffff, 0.9);
  const basalt = tiled(kit, 'basalt_rock', 0xb8b2a8, 0.95);
  const plaster = tiled(kit, 'plaster', 0xf2efe7, 0.85);
  const soil = tiled(kit, 'soil', 0xc7b394, 0.95);
  const rail = kit.material({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.7 });
  const lines = kit.track(new MeshBasicMaterial({ color: 0xece6d6 }));
  const leaf = kit.material({ color: 0x5c8a2e, roughness: 0.7, side: DoubleSide });
  const stem = kit.material({ color: 0x7f8f44, roughness: 0.85 });
  const dark = kit.track(new MeshBasicMaterial({ color: 0x050506 }));
  const length = C.eastX - C.westX;
  const midX = (C.eastX + C.westX) / 2;
  const w = C.halfWidthM;

  // Road deck with a centre line and the small bump.
  kit.mesh(root, quad([C.eastX, 0, w], [C.westX, 0, w], [C.westX, 0, -w], [C.eastX, 0, -w],
    repeatOf(asphalt)), asphalt);
  for (let x = C.eastX - 2; x > C.westX; x -= 7) {
    kit.mesh(root, new PlaneGeometry(3.5, 0.13).rotateX(-Math.PI / 2), lines, x, 0.012, 0)
      .castShadow = false;
  }
  kit.mesh(root, new BoxGeometry(0.5, 0.05, w * 2 - 0.2), asphalt, C.bumpX, 0.02, 0);

  // Sea side: parapet, railing, the cliff face down to the sea.
  kit.mesh(root, new BoxGeometry(length, 0.7, 0.4), plaster, midX, 0.35, w + 0.2);
  for (const y of [1.0, 1.25]) {
    kit.mesh(root, new CylinderGeometry(0.03, 0.03, length, 6).rotateZ(Math.PI / 2), rail, midX,
      y, w + 0.25);
  }
  for (let x = C.eastX; x > C.westX; x -= 2.5) {
    kit.mesh(root, new CylinderGeometry(0.03, 0.03, 0.6, 6), rail, x, 0.98, w + 0.25);
  }
  const sea = -C.deckAboveSeaM;
  kit.mesh(root, quad([C.eastX, -0.2, w + 0.4], [C.eastX, sea - 4, w + 34],
    [C.westX, sea - 4, w + 34], [C.westX, -0.2, w + 0.4], repeatOf(basalt) * 3), basalt);

  // Uphill: retaining wall, three banana terraces, rock above.
  const terrace = [
    { z: -w - 3.2, y: 3.2 },
    { z: -w - 7.2, y: 5.8 },
    { z: -w - 11.2, y: 8.4 },
  ];
  let front = -w;
  let base = 0;
  for (const step of terrace) {
    kit.mesh(root, quad([C.eastX, base, front], [C.westX, base, front], [C.westX, step.y, front],
      [C.eastX, step.y, front], repeatOf(basalt)), basalt);
    kit.mesh(root, quad([C.eastX, step.y, front], [C.westX, step.y, front],
      [C.westX, step.y, step.z], [C.eastX, step.y, step.z], repeatOf(soil)), soil);
    const leafGeometry = kit.track(bananaLeaf(1.9, 0.55));
    for (let x = C.eastX - 1.5; x > C.portalX + 6; x -= rng.range(2.2, 3.2)) {
      const plant = new Group();
      plant.position.set(x, step.y, (front + step.z) / 2 + rng.range(-0.6, 0.6));
      plant.rotation.y = rng.range(0, Math.PI * 2);
      root.add(plant);
      const height = rng.range(2.2, 3.4);
      kit.mesh(plant, new CylinderGeometry(0.09, 0.13, height, 7), stem, 0, height / 2, 0);
      const leaves = 6 + rng.int(3);
      for (let k = 0; k < leaves; k += 1) {
        const pivot = new Group();
        pivot.rotation.order = 'YXZ';
        pivot.rotation.y = (k / leaves) * Math.PI * 2 + rng.range(-0.3, 0.3);
        pivot.rotation.x = -rng.range(0.4, 0.9);
        pivot.position.y = height - 0.1;
        plant.add(pivot);
        kit.mesh(pivot, leafGeometry, leaf);
      }
    }
    front = step.z;
    base = step.y;
  }
  kit.mesh(root, quad([C.eastX, base, front], [C.westX, base, front], [C.westX, base + 40,
    front - 30], [C.eastX, base + 40, front - 30], repeatOf(basalt) * 2), basalt);

  // Tunnel portal at the west end, using the arch outline of the road layer.
  const size = C.portal;
  const outline = archOutline(size);
  const edge = size.width / 2 + size.wing;
  const top = size.height + 3;
  const wallShape = new Shape();
  wallShape.moveTo(-edge, -0.5);
  wallShape.lineTo(edge, -0.5);
  wallShape.lineTo(edge, top);
  wallShape.lineTo(-edge, top);
  wallShape.closePath();
  const hole = new Path();
  outline.forEach(([x, y], i) => (i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)));
  hole.closePath();
  wallShape.holes.push(hole);
  const head = kit.mesh(root, new ExtrudeGeometry(wallShape, { depth: 1.2, bevelEnabled: false }),
    plaster, C.portalX, 0, 0);
  head.rotation.y = -Math.PI / 2;
  const tube = kit.mesh(root, new BoxGeometry(40, size.height + 0.4, size.width + 0.4), dark,
    C.portalX - 21.2, (size.height + 0.4) / 2 - 0.2, 0);
  tube.castShadow = false;
  kit.mesh(root, quad([C.portalX - 1.2, top, -edge - 14], [C.portalX - 1.2, top, edge + 2],
    [C.portalX - 40, top + 26, edge + 2], [C.portalX - 40, top + 26, -edge - 14],
    repeatOf(basalt) * 2), basalt);
  for (const side of [-1, 1]) {
    kit.mesh(root, quad([C.portalX - 1.2, -0.5, side * edge], [C.portalX - 1.2, top, side * edge],
      [C.portalX - 1.2, top + 6, side * (edge + 12)], [C.portalX - 1.2, -2, side * (edge + 12)],
      repeatOf(basalt)), basalt);
  }
  mergeStaticMeshes(root, (geometry) => kit.track(geometry));
  return { root };
}
