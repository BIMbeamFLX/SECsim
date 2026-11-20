/**
 * Seek-set contract of the office and cabin sets: own scene and camera, posed by storyboard shot
 * and time. Structurally equal to SeekSet in ../../engine/adapters.ts, which wraps these sets as
 * CinematicScene (see createScene in ../office.ts and ../cabin.ts).
 */
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';

/** What a cinematic set receives from the director when it loads. */
export interface CinematicContext {
  /** Renderer of the app, for PMREM environments and render targets. */
  readonly renderer: WebGLRenderer;
  /** App base URL, e.g. `import.meta.env.BASE_URL`; models live under `${baseUrl}models/`. */
  readonly baseUrl: string;
  /** Render tier; 'low' halves canvas textures and turns shadows off. */
  readonly quality: 'low' | 'medium' | 'high';
  /** Reduced motion: no camera shake, no whip pans, no strobing flicker. */
  readonly reducedMotion: boolean;
}

/** One intro set: own scene, own camera, poses itself for a shot at a given time. */
export interface CinematicSet {
  readonly name: string;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Shot numbers of `docs/INTRO.md` this set films. */
  readonly shots: readonly number[];
  /** Tone mapping exposure the set is lit for; the director copies it to the renderer. */
  readonly exposure: number;
  /** Load models and build textures; resolves when the set can render. */
  load(ctx: CinematicContext): Promise<void>;
  /** Pose camera and props for a shot, t seconds after its start; any order, any t (seekable). */
  seek(shot: number, t: number): void;
  /** Free-running motion that needs no seeking (rain, idle breathing), dt in seconds. */
  update(dt: number): void;
  /** Viewport aspect ratio (width / height). */
  setAspect(aspect: number): void;
  /** Remove everything from the scene and free GPU resources. */
  dispose(): void;
}
