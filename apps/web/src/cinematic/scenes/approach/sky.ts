/**
 * Helpers that touch the world around the approach set: the cloud deck the plane climbs out of
 * in shot 12 (puffs of the backdrop cloud shader, placed by us) and a hole in the backdrop
 * where the airport patch lies (clipping planes on the backdrop's own materials).
 */
import {
  Color,
  type DirectionalLight,
  type Material,
  Mesh,
  type Object3D,
  Plane,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { Rng } from '../../../util/random';
import { PUFF_VARIANTS } from '../../../world/layers/backdrop/cloudfield';
import {
  type CloudBank,
  createCloudBank,
  createPuffAtlas,
} from '../../../world/layers/backdrop/clouds';

/** Shape of the cloud deck. */
export const CLOUD_DECK = {
  /** Height of the puff centres, metres; tops reach about 60 m above. */
  centreM: 860,
  spreadM: 7000,
  puffs: 260,
} as const;

/** Puffs (PUFF_STRIDE floats each) for a flat deck around a centre point. */
export function placeDeckPuffs(centre: Vector3, rng: Rng, count: number): Float32Array {
  const out = new Float32Array(count * 8);
  for (let i = 0; i < count; i += 1) {
    const x = centre.x + rng.range(-0.5, 0.5) * CLOUD_DECK.spreadM;
    const z = centre.z + rng.range(-0.5, 0.5) * CLOUD_DECK.spreadM;
    const width = rng.range(500, 1300);
    const height = width * rng.range(0.22, 0.34);
    const variant = rng.int(PUFF_VARIANTS) + (rng.chance(0.5) ? 0.5 : 0);
    out.set(
      [x, CLOUD_DECK.centreM + rng.range(-40, 25), z, width, height, variant,
        rng.range(0, Math.PI * 2), rng.range(0.75, 0.95)],
      i * 8,
    );
  }
  return out;
}

/** Cloud deck of shot 12, lit like the backdrop clouds. */
export interface CloudDeck {
  readonly mesh: Mesh;
  update(scene: Scene, camera: Vector3, timeS: number): void;
  dispose(): void;
}

/** Build the deck around a centre (the start of the climb). */
export function createCloudDeck(centre: Vector3, rng: Rng): CloudDeck {
  const atlas = createPuffAtlas(512, 'approach:cloud-deck');
  const bank: CloudBank = createCloudBank(placeDeckPuffs(centre, rng, CLOUD_DECK.puffs), atlas);
  bank.mesh.name = 'approach-cloud-deck';
  bank.mesh.renderOrder = 3;
  const sunDir = new Vector3();
  const sunLight = new Color();
  const skyLight = new Color();
  return {
    mesh: bank.mesh,
    update(scene: Scene, camera: Vector3, timeS: number): void {
      const sun = scene.getObjectByName('sun') as DirectionalLight | undefined;
      if (sun) {
        sunDir.subVectors(sun.position, sun.target.position).normalize();
        sunLight.copy(sun.color).multiplyScalar((sun.intensity * 0.95) / Math.PI);
      }
      const haze = scene.fog ? scene.fog.color : new Color(0.6, 0.7, 0.8);
      skyLight.copy(haze).multiplyScalar(0.62);
      bank.uniforms.uSunDir.value.copy(sunDir);
      bank.uniforms.uSunLight.value.copy(sunLight);
      bank.uniforms.uSkyLight.value.copy(skyLight);
      bank.uniforms.uTime.value = timeS;
      bank.sort(camera);
    },
    dispose(): void {
      bank.mesh.removeFromParent();
      bank.dispose();
      atlas.dispose();
    },
  };
}

/** Undo handle of cutBackdrop. */
export interface BackdropCut {
  /** Number of materials that got the clipping planes. */
  readonly materials: number;
  /** Move the hole to another rectangle (the island switch); no recompile. */
  move(rect: [number, number, number, number]): void;
  restore(): void;
}

// Stop-gap until the backdrop layer offers holes itself (integration request).
/**
 * Clip the backdrop (not its clouds) inside a bay-frame rectangle; the handle moves the hole
 * and restores the materials. Covers every island built when it is called.
 */
export function cutBackdrop(
  scene: Scene,
  renderer: WebGLRenderer,
  rect: [number, number, number, number],
  insetM = 2,
): BackdropCut {
  const planes = [
    new Plane(new Vector3(-1, 0, 0), 0),
    new Plane(new Vector3(1, 0, 0), 0),
    new Plane(new Vector3(0, 0, -1), 0),
    new Plane(new Vector3(0, 0, 1), 0),
  ];
  const place = ([west, north, east, south]: [number, number, number, number]): void => {
    planes[0].constant = west + insetM;
    planes[1].constant = -(east - insetM);
    planes[2].constant = north + insetM;
    planes[3].constant = -(south - insetM);
  };
  place(rect);
  const root = scene.getObjectByName('backdrop');
  const saved = new Map<Material, { planes: Plane[] | null; intersection: boolean }>();
  root?.traverse((child: Object3D) => {
    if (!(child instanceof Mesh) || child.name.startsWith('backdrop-cloud')) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials as Material[]) {
      if (saved.has(material)) continue;
      saved.set(material, {
        planes: material.clippingPlanes,
        intersection: material.clipIntersection,
      });
      material.clippingPlanes = planes;
      material.clipIntersection = true;
      material.needsUpdate = true;
    }
  });
  const localBefore = renderer.localClippingEnabled;
  renderer.localClippingEnabled = true;
  return {
    materials: saved.size,
    move: place,
    restore(): void {
      for (const [material, before] of saved) {
        material.clippingPlanes = before.planes;
        material.clipIntersection = before.intersection;
        material.needsUpdate = true;
      }
      saved.clear();
      renderer.localClippingEnabled = localBefore;
    },
  };
}
