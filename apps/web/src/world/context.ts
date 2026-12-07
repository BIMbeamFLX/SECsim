import type {
  Color,
  DirectionalLight,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Quality, QualitySettings } from '../config';
import type { PhysicsWorld } from '../physics/world';
import type { TextureRegistry } from '../render/textures';
import type { Rng } from '../util/random';
import type { WorldData } from './format';
import type { HeightGrid } from './heightfield';

/** World clock shared by all layers. */
export interface WorldTime {
  /** Local solar time of day, 0..24. */
  hours: number;
  /** Seconds since the world started. */
  elapsed: number;
}

/**
 * Light and atmosphere shared between layers. The app writes sunDirection and daylight every
 * frame before the layers update; the sky layer owns the colours and the environment map.
 */
export interface WorldEnv {
  /** Unit vector towards the sun in the local frame; points below the horizon at night. */
  sunDirection: Vector3;
  /** Unit vector towards the moon, supplied by the sky. */
  moonDirection: Vector3;
  /** Illuminated fraction attenuated by the horizon, 0..1. */
  moonVisibility: number;
  /** 0 at night, 1 in full daylight. */
  daylight: number;
  /** Colour of the direct sun light. */
  sunColor: Color;
  /** Colour of the sky at the horizon; fog and distant scenery fade into it. */
  horizonColor: Color;
  /** Prefiltered sky for reflections, also set as scene.environment; null until provided. */
  envMap: Texture | null;
}

/** Weather shared between layers; static for now, see CONFIG.weather. */
export interface Weather {
  /** Unit vector on the ground plane the wind blows towards (x east, z south). */
  windDirection: { x: number; z: number };
  windSpeedMps: number;
  /** Sky fraction covered by clouds, 0..1. */
  cloudCover: number;
  /** Atmospheric haze, 0 (crisp) .. 1 (milky). */
  haze: number;
}

/** Everything a layer may use. Layers must not keep state outside of what they create. */
export interface WorldContext {
  /** Current story chapter, including the free-roam state after the last mission. */
  chapter?: () => number;
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  /** Scene target scale before the final pass resolves into the canvas. */
  renderScale?: number;
  physics: PhysicsWorld;
  data: WorldData;
  /** Sampling grid behind heightAt, for the pure helpers in heightfield.ts. */
  grid: HeightGrid;
  /** Ground height in metres at local (x, z); identical to the terrain mesh and collider. */
  heightAt(x: number, z: number): number;
  quality: Quality;
  /** Budget of the current quality tier. */
  settings: QualitySettings;
  /** The sun; owned by the app, positioned by the sky layer. */
  sun: DirectionalLight;
  time: WorldTime;
  /** Point the world is centred on for shadows: the player's feet. Read-only for layers. */
  focus: Vector3;
  /** Shared texture sets by name; get(name) uses the current quality. Never dispose them. */
  textures: TextureRegistry;
  /** Fresh deterministic generator for a seed name, e.g. ctx.rng('vegetation:palms'). */
  rng(seedName: string): Rng;
  env: WorldEnv;
  weather: Weather;
  /** App base URL with a trailing slash; optional assets live below it (assets/...). */
  assetBaseUrl: string;
  /** True while the HUD is hidden; layers then hide their name plates too. Set by the app. */
  labelsHidden?: boolean;
}

/**
 * One independently replaceable part of the world.
 * init adds objects to ctx.scene (top-level objects added during init count as the layer's own
 * in the debug statistics); dispose removes them and frees geometries and materials.
 */
export interface Layer {
  name: string;
  /**
   * Optional: work init will need for ctx.quality that touches neither the scene nor the
   * renderer (plans, placements), done ahead while another tier is shown. Runs in slices
   * between frames; results go to module caches keyed by ctx.data, which init then reuses.
   * May return stand-ins (meshes carrying materials only that tier has) whose programs the
   * app links ahead; the app disposes their materials after the switch.
   */
  prepare?(ctx: WorldContext): Promise<Object3D[] | void>;
  init(ctx: WorldContext): Promise<void>;
  update?(dt: number, ctx: WorldContext): void;
  dispose(): void;
}
