/**
 * Sun shadows: two cascades fitted to the view frustum (three's SunLight addon), snapped to
 * the texel grid so they do not shimmer while walking. Works with every built-in lit material.
 * Elevated cameras stretch the same two cascades, so overview shots keep coarse shadows.
 */
import {
  type Color,
  Matrix4,
  type PerspectiveCamera,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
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
  /**
   * The cascades are redrawn every this many frames (1 = every frame). In between the last
   * map and its matrices stay in use, so shadows hold still; only what moves (the figure, a
   * scooter) casts a shadow that is a frame late. Halves the cost of the shadow pass.
   */
  interval: number;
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
    interval: 2,
  },
  medium: {
    mapSize: 2048,
    distanceM: 320,
    casterMarginM: 900,
    radius: 2,
    bias: -0.00008,
    normalBias: 0.08,
    interval: 1,
  },
  high: {
    mapSize: 4096,
    distanceM: 480,
    casterMarginM: 2500,
    radius: 2.5,
    bias: -0.00003,
    normalBias: 0.05,
    interval: 1,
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
 * Largest blur radius in texels. Overview shots stretch the two cascades over kilometres; a
 * wider blur there would smear the coarse texels into grey bands.
 */
const FAR_RADIUS = 1.2;
/**
 * From this scale on the shadow map is only redrawn when the camera or the light moved: an
 * overview that stands still then costs no caster draw calls at all.
 */
const STATIC_FROM_SCALE = 4;
/** Light movement that triggers a redraw of a standing overview, squared radians. */
const STATIC_LIGHT_STEP_SQ = 0.002 ** 2;

/** True if the shadow map of a standing overview has to be drawn again. */
export function overviewShadowsStale(
  cameraMoved: boolean,
  lightMovedSq: number,
  scaleChanged: boolean,
): boolean {
  return cameraMoved || scaleChanged || lightMovedSq > STATIC_LIGHT_STEP_SQ;
}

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
  const drawnDirection = new Vector3();
  const drawnView = new Matrix4();
  const drawnProjection = new Matrix4();
  let scale = 1;
  /** True while the overview mode (static shadows) is on. */
  let overview = false;
  let frame = 0;
  const interval = Math.max(1, Math.round(tier.interval));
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
      const scaleChanged = next !== scale;
      if (scaleChanged) {
        scale = next;
        light.shadow.camera.far = Math.min(tier.distanceM * scale, camera.far);
        light.shadow.normalBias = tier.normalBias * Math.sqrt(scale);
        light.shadow.radius = scale > 4 ? Math.min(tier.radius, FAR_RADIUS) : tier.radius;
      }
      if (scale < STATIC_FROM_SCALE) {
        overview = false;
        frame += 1;
        light.shadow.autoUpdate = interval === 1;
        if (interval > 1 && frame % interval === 0) light.shadow.needsUpdate = true;
        return;
      }
      const cameraMoved =
        !drawnView.equals(camera.matrixWorld) || !drawnProjection.equals(camera.projectionMatrix);
      const lightMovedSq = drawnDirection.distanceToSquared(direction);
      const first = !overview;
      overview = true;
      light.shadow.autoUpdate = false;
      if (first || overviewShadowsStale(cameraMoved, lightMovedSq, scaleChanged)) {
        light.shadow.needsUpdate = true;
        drawnView.copy(camera.matrixWorld);
        drawnProjection.copy(camera.projectionMatrix);
        drawnDirection.copy(direction);
      }
    },
    dispose(): void {
      scene.remove(light);
      light.dispose();
    },
  };
}
