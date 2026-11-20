/** Prefiltered environment map (PMREM) captured from the sky dome, for image based light. */
import {
  type Mesh,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

/** Captures the sky into a texture usable as scene.environment. */
export interface SkyEnvironment {
  /** Capture the sky as it is now; the texture returned before becomes invalid. */
  capture(): Texture;
  dispose(): void;
}

/** Create the capture rig around the environment twin of the sky dome. */
export function createSkyEnvironment(
  renderer: WebGLRenderer,
  envMesh: Mesh,
  sizePx: number,
): SkyEnvironment {
  const generator = new PMREMGenerator(renderer);
  const scene = new Scene();
  scene.add(envMesh);
  let target: WebGLRenderTarget | null = null;
  return {
    capture(): Texture {
      const next = generator.fromScene(scene, 0, 0.1, 10, { size: sizePx });
      target?.dispose();
      target = next;
      return next.texture;
    },
    dispose(): void {
      scene.remove(envMesh);
      target?.dispose();
      target = null;
      generator.dispose();
    },
  };
}
