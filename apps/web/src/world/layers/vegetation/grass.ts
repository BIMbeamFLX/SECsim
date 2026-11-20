/**
 * Ground tufts streamed around the player: cheap crossed cards placed on a fixed lattice, so
 * a tuft is always at the same spot no matter from where the player arrives.
 */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type Material,
} from 'three';
import { hash2i, hashInt } from '../../../util/random';
import { Landcover } from '../../format';
import { heightAt, landcoverAt, type HeightGrid } from '../../heightfield';
import { Tile, tileRect } from './atlas';
import { MeshBuilder, rgb, type Rgb, type V3 } from './builder';
import { Occ, type Occupancy } from './occupancy';
import { groundClass, type Ground } from './placement';

/** Tuft mesh: three crossed cards, origin at the foot. */
export function buildTuftGeometry(): BufferGeometry {
  const b = new MeshBuilder();
  const rect = tileRect(Tile.Grass);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI + 0.3;
    const right: V3 = [Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38];
    b.card([0, 0.2, 0], right, [0, 0.22, 0], rect, [1, 1, 1], 0.04);
  }
  const geometry = b.build();
  const normals = geometry.getAttribute('normal');
  const positions = geometry.getAttribute('position');
  const colours = geometry.getAttribute('color');
  for (let i = 0; i < normals.count; i += 1) {
    normals.setXYZ(i, 0, 1, 0);
    const tone = positions.getY(i) < 0.1 ? 0.55 : 1;
    colours.setXYZ(i, tone, tone, tone);
  }
  return geometry;
}

/** In built-up land tufts keep this distance to roads, paths and buildings, metres. */
export const URBAN_TUFT_CLEARANCE_M = 5;

/** Chance of a tuft per lattice point and its colour, by ground class. */
export const TUFT_GROUND: Record<Ground, { chance: number; colour: Rgb }> = {
  none: { chance: 0, colour: [0, 0, 0] },
  grass: { chance: 0.8, colour: rgb(0x667f38) },
  park: { chance: 0.7, colour: rgb(0x628238) },
  cemetery: { chance: 0.4, colour: rgb(0x647e3a) },
  scrub: { chance: 0.45, colour: rgb(0x8a8a50) },
  forest: { chance: 0.5, colour: rgb(0x4c6a34) },
  farm: { chance: 0.35, colour: rgb(0x667f38) },
  vineyard: { chance: 0.35, colour: rgb(0x70853e) },
  urban: { chance: 0.55, colour: rgb(0x627a38) },
  flowerbed: { chance: 0.3, colour: rgb(0x5f8038) },
  rock: { chance: 0.1, colour: rgb(0x85855a) },
};

/** One tuft: position, size and colour. */
export interface Tuft {
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
  colour: Rgb;
}

/** Tufts on the world lattice within radius of (cx, cz); deterministic per lattice point. */
export function tuftsAround(
  grid: HeightGrid,
  occupancy: Occupancy,
  cx: number,
  cz: number,
  radius: number,
  spacing: number,
  seed: number,
  limit: number,
): Tuft[] {
  const out: Tuft[] = [];
  const i0 = Math.floor((cx - radius) / spacing);
  const i1 = Math.ceil((cx + radius) / spacing);
  const j0 = Math.floor((cz - radius) / spacing);
  const j1 = Math.ceil((cz + radius) / spacing);
  for (let j = j0; j <= j1 && out.length < limit; j += 1) {
    for (let i = i0; i <= i1 && out.length < limit; i += 1) {
      const h = hash2i(i, j, seed);
      const x = (i + (h & 1023) / 1023) * spacing;
      const z = (j + ((h >>> 10) & 1023) / 1023) * spacing;
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      const cover = landcoverAt(grid, x, z);
      if (cover === Landcover.Sea || cover === Landcover.Sand) continue;
      const kind = groundClass(occupancy.zoneAt(x, z), cover);
      const ground = TUFT_GROUND[kind];
      if (((h >>> 20) & 1023) / 1023 >= ground.chance) continue;
      const clearance = kind === 'urban' ? URBAN_TUFT_CLEARANCE_M : 0;
      if (occupancy.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, clearance)) continue;
      const y = heightAt(grid, x, z);
      if (y < grid.seaLevel + 0.4) continue;
      const g = hashInt(h ^ 0x7f4a7c15);
      const light = 0.85 + 0.3 * ((g & 255) / 255);
      out.push({
        x,
        y: y - 0.03,
        z,
        scale: 0.6 + 0.9 * (((g >>> 8) & 255) / 255) ** 2,
        rot: (((g >>> 16) & 255) / 255) * Math.PI,
        colour: [ground.colour[0] * light, ground.colour[1] * light, ground.colour[2] * light],
      });
    }
  }
  return out;
}

/** Instanced tufts that follow a focus point. */
export interface TuftField {
  mesh: InstancedMesh;
  /** Refill around (x, z) if the focus moved far enough. */
  update(x: number, z: number): void;
  dispose(): void;
}

/** Create the tuft pool; radius and spacing set how many tufts it can hold. */
export function createTuftField(
  grid: HeightGrid,
  occupancy: Occupancy,
  material: Material,
  radius: number,
  spacing: number,
  seed: number,
): TuftField {
  const capacity = Math.ceil((Math.PI * (radius + 4) ** 2) / (spacing * spacing));
  const mesh = new InstancedMesh(buildTuftGeometry(), material, capacity);
  mesh.name = 'vegetation-tufts';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const colours = new Float32Array(capacity * 3);
  mesh.instanceColor = new InstancedBufferAttribute(colours, 3);
  mesh.instanceColor.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  const matrices = mesh.instanceMatrix.array as Float32Array;
  let lastX = Infinity;
  let lastZ = Infinity;
  return {
    mesh,
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) < 3) return;
      lastX = x;
      lastZ = z;
      const tufts = tuftsAround(grid, occupancy, x, z, radius + 3, spacing, seed, capacity);
      tufts.forEach((tuft, n) => {
        const cos = Math.cos(tuft.rot) * tuft.scale;
        const sin = Math.sin(tuft.rot) * tuft.scale;
        matrices.set(
          [cos, 0, -sin, 0, 0, tuft.scale, 0, 0, sin, 0, cos, 0, tuft.x, tuft.y, tuft.z, 1],
          n * 16,
        );
        colours.set(tuft.colour, n * 3);
      });
      mesh.count = tufts.length;
      mesh.visible = tufts.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    },
  };
}
