import type { DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Quality, QualitySettings } from '../config';
import type { PhysicsWorld } from '../physics/world';
import type { WorldData } from './format';
import type { HeightGrid } from './heightfield';

/** World clock shared by all layers. */
export interface WorldTime {
  /** Local solar time of day, 0..24. */
  hours: number;
  /** Seconds since the world started. */
  elapsed: number;
}

/** Everything a layer may use. Layers must not keep state outside of what they create. */
export interface WorldContext {
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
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
}

/** One independently replaceable part of the world. */
export interface Layer {
  name: string;
  init(ctx: WorldContext): Promise<void>;
  update?(dt: number, ctx: WorldContext): void;
  dispose(): void;
}
