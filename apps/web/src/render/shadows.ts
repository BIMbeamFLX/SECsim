/**
 * Sun shadows: two cascades fitted to the view frustum (three's SunLight addon), snapped to
 * the texel grid so they do not shimmer while walking. Works with every built-in lit material.
 */
import { type Color, type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import type { Quality } from '../config';

/** Shadow budget of one quality tier. */
export interface ShadowTier {
  /** Edge length of one cascade in texels; the atlas is twice as wide. */
  mapSize: number;
  /** Distance from the camera up to which shadows are drawn, metres. */
  distanceM: number;
  /** How far towards the light casters outside the view are still captured, metres. */
  casterMarginM: number;
  /** Blur radius of the shadow edge, texels. */
  radius: number;
  /** Depth bias in units of the shadow depth range. */
  bias: number;
  /** Offset along the surface normal, metres. */
  normalBias: number;
}

/** Shadow budgets per quality tier. */
export const SHADOW_TIERS: Record<Quality, ShadowTier> = {
  low: {
    mapSize: 1024,
    distanceM: 160,
    casterMarginM: 600,
    radius: 1.5,
    bias: -0.00012,
    normalBias: 0.12,
  },
  medium: {
    mapSize: 2048,
    distanceM: 320,
    casterMarginM: 900,
    radius: 2,
    bias: -0.00008,
    normalBias: 0.08,
  },
  high: {
    mapSize: 4096,
    distanceM: 480,
    casterMarginM: 2500,
    radius: 2.5,
    bias: -0.00003,
    normalBias: 0.05,
  },
};

/** Lowest elevation the shadow light is allowed to have, radians (avoids endless streaks). */
export const MIN_LIGHT_ELEVATION_RAD = 0.07;
/** Camera height above ground from which the shadow distance starts to grow, metres. */
const SCALE_START_HEIGHT_M = 25;
/** Ratio between two steps of the shadow distance; steps keep the cascades stable. */
const SCALE_STEP = 1.25;
const SCALE_MAX = 16;
/**
 * From this scale on a shadow texel covers more than anything that still casts, so the shadow
 * pass is skipped: overview shots save every caster's draw call.
 */
const SCALE_SHADOWS_OFF = 8;

/**
 * Factor on the shadow distance for a camera high above the ground (photo and overview
 * shots), in fixed steps so the cascades only change size occasionally. 1 while walking.
 */
export function shadowDistanceScale(
  heightAboveGroundM: number,
  viewDistanceToGroundM: number,
  baseDistanceM: number,
): number {
  if (!(heightAboveGroundM > SCALE_START_HEIGHT_M)) return 1;
  const reach = Math.min(viewDistanceToGroundM, heightAboveGroundM * 6);
  const wanted = (reach * 1.6) / baseDistanceM;
  if (!(wanted > 1)) return 1;
  const steps = Math.ceil(Math.log(wanted) / Math.log(SCALE_STEP) - 1e-9);
  return Math.min(SCALE_STEP ** steps, SCALE_MAX);
}

/** Raise a light direction to the minimum elevation, keeping its azimuth; returns out. */
export function clampLightDirection(
  direction: { x: number; y: number; z: number },
  out: Vector3,
): Vector3 {
  const minY = Math.sin(MIN_LIGHT_ELEVATION_RAD);
  if (direction.y >= minY) return out.set(direction.x, direction.y, direction.z).normalize();
  const flat = Math.hypot(direction.x, direction.z);
  if (flat < 1e-6) return out.set(0, 1, 0);
  const scale = Math.cos(MIN_LIGHT_ELEVATION_RAD) / flat;
  return out.set(direction.x * scale, minY, direction.z * scale);
}

/** The shadow casting key light of the scene. */
export interface SunShadows {
  /** The light; its position is the unit vector towards the sun or moon. */
  readonly light: SunLight;
  readonly tier: ShadowTier;
  /**
   * Aim the light. direction points towards the light; heightAboveGroundM and
   * viewDistanceToGroundM extend the shadow distance for elevated cameras.
   */
  update(
    direction: { x: number; y: number; z: number },
    color: Color,
    intensity: number,
    heightAboveGroundM: number,
    viewDistanceToGroundM: number,
  ): void;
  dispose(): void;
}

/** Create the key light with cascaded shadows and add it to the scene. */
export function createSunShadows(
  scene: Scene,
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  quality: Quality,
): SunShadows {
  const tier = SHADOW_TIERS[quality];
  const light = new SunLight(0xffffff, 0);
  light.name = 'sun-cascades';
  light.castShadow = true;
  const maxSize = Math.floor(renderer.capabilities.maxTextureSize / 2);
  const mapSize = Math.min(tier.mapSize, maxSize);
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.radius = tier.radius;
  light.shadow.bias = tier.bias;
  light.shadow.normalBias = tier.normalBias;
  light.shadow.camera.near = tier.casterMarginM;
  light.shadow.camera.far = tier.distanceM;
  scene.add(light);
  const direction = new Vector3();
  let scale = 1;
  return {
    light,
    tier,
    update(towards, color, intensity, heightAboveGroundM, viewDistanceToGroundM): void {
      clampLightDirection(towards, direction);
      light.position.copy(direction);
      light.updateMatrixWorld();
      light.color.copy(color);
      light.intensity = intensity;
      const next = shadowDistanceScale(heightAboveGroundM, viewDistanceToGroundM, tier.distanceM);
      if (next !== scale) {
        scale = next;
        light.shadow.camera.far = Math.min(tier.distanceM * scale, camera.far);
        light.shadow.normalBias = tier.normalBias * Math.sqrt(scale);
        const off = scale >= SCALE_SHADOWS_OFF;
        light.shadow.intensity = off ? 0 : 1;
        renderer.shadowMap.autoUpdate = !off;
        renderer.shadowMap.needsUpdate = !off;
      }
    },
    dispose(): void {
      scene.remove(light);
      light.dispose();
      renderer.shadowMap.autoUpdate = true;
    },
  };
}
