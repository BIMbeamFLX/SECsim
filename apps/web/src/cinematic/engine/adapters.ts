/**
 * Adapters from set contracts written before the engine existed to CinematicScene. A seek set
 * (scenes/office.ts) owns its scene and camera and poses itself for (storyboard shot, t).
 */
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Quality } from '../../config';
import type { CinematicContext, CinematicScene, SceneFactory } from './types';

/** The office-style contract: own scene and camera, seekable by storyboard shot number. */
export interface SeekSet {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Tone mapping exposure the set is lit for. */
  readonly exposure: number;
  load(ctx: {
    renderer: WebGLRenderer;
    baseUrl: string;
    quality: Quality;
    reducedMotion: boolean;
  }): Promise<void>;
  /** Pose for storyboard shot nr, t seconds after its start. */
  seek(shot: number, t: number): void;
  update(dt: number): void;
  setAspect(aspect: number): void;
  dispose(): void;
}

/** Seconds into the storyboard shot (shots split into cuts share one number). */
export function storyboardLocal(ctx: CinematicContext, timeS: number): { nr: number; t: number } {
  const { shot } = ctx.locate(timeS);
  const first = ctx.shots.find((item) => item.nr === shot.nr) ?? shot;
  return { nr: shot.nr, t: Math.max(timeS - first.startS, 0) };
}

/** Wrap a seek set as a studio CinematicScene. */
export function adaptSeekSet(id: string, create: () => SeekSet): SceneFactory {
  return (): CinematicScene => {
    const set = create();
    let ctx: CinematicContext | null = null;
    let aspect = 0;
    return {
      id,
      camera: set.camera,
      scene: set.scene,
      exposure: set.exposure,
      async init(context: CinematicContext): Promise<void> {
        ctx = context;
        await set.load({
          renderer: context.renderer,
          baseUrl: context.assetBaseUrl,
          quality: context.quality,
          reducedMotion: context.reducedMotion,
        });
      },
      update(timeS: number, dt: number): void {
        if (!ctx) return;
        const canvas = ctx.renderer.domElement;
        const next = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
        if (next > 0 && Math.abs(next - aspect) > 1e-4) {
          aspect = next;
          set.setAspect(next);
        }
        const { nr, t } = storyboardLocal(ctx, timeS);
        set.seek(nr, t);
        set.update(dt);
      },
      dispose(): void {
        set.dispose();
      },
    };
  };
}
