/**
 * Warm-up before the first frame: link every shader program the scene needs and upload the
 * textures its materials sample, so the first render does not stall on synchronous program
 * links (seconds per program on ANGLE/D3D11) and texture uploads.
 */
import {
  type Camera,
  HalfFloatType,
  type Material,
  type Scene,
  type Texture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

/** Warm-up step a progress report refers to. */
export type WarmUpStep = 'shaders' | 'textures';

/** Callback with the step and how many of its items are done. */
export type WarmUpProgress = (step: WarmUpStep, done: number, total: number) => void;

/** Interval between two readiness checks of the programs, milliseconds. */
const POLL_MS = 16;
/** Main thread time spent on uploads before yielding to the browser, milliseconds. */
const UPLOAD_SLICE_MS = 40;

/** What the renderer keeps per material: the program and, once compiled, its uniforms. */
interface MaterialState {
  currentProgram?: { isReady(): boolean };
  uniforms?: Record<string, { value?: unknown } | undefined>;
}

function stateOf(renderer: WebGLRenderer, material: Material): MaterialState | undefined {
  return renderer.properties.get(material) as MaterialState | undefined;
}

/** True if the program of a material is linked, or if the material has none (disposed). */
function isMaterialReady(renderer: WebGLRenderer, material: Material): boolean {
  const program = stateOf(renderer, material)?.currentProgram;
  return program === undefined || program.isReady();
}

function isTexture(value: unknown): value is Texture {
  return (value as Texture | null)?.isTexture === true;
}

/** Textures among plain values, arrays and uniform objects; others are ignored. */
export function collectTextures(
  values: Iterable<unknown>,
  into = new Set<Texture>(),
): Set<Texture> {
  for (const value of values) {
    if (isTexture(value)) into.add(value);
    else if (Array.isArray(value)) collectTextures(value, into);
    else if (value && typeof value === 'object' && 'value' in value) {
      collectTextures([(value as { value: unknown }).value], into);
    }
  }
  return into;
}

/** Materials of a set whose programs are still linking. */
export function pendingMaterials(
  materials: Iterable<Material>,
  isReady: (material: Material) => boolean,
): Material[] {
  const pending: Material[] = [];
  for (const material of materials) if (!isReady(material)) pending.push(material);
  return pending;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compile the programs of all materials in the scene, hidden detail levels included, upload
 * their textures while the programs link (off the main thread with KHR_parallel_shader_compile)
 * and wait until all are linked. offscreen must say where the frame draws the scene: true when
 * a post pass renders it into a render target (no tone mapping in the material), false when
 * it draws to the canvas. Returns the number of materials compiled.
 */
export async function precompileScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  offscreen: boolean,
  onProgress?: WarmUpProgress,
): Promise<number> {
  const previous = renderer.getRenderTarget();
  const target = offscreen ? new WebGLRenderTarget(1, 1, { type: HalfFloatType }) : null;
  let materials: Set<Material>;
  try {
    renderer.setRenderTarget(target);
    materials = renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    target?.dispose();
  }

  const textures = new Set<Texture>();
  for (const material of materials) {
    collectTextures(Object.values(material), textures);
    collectTextures(Object.values(stateOf(renderer, material)?.uniforms ?? {}), textures);
  }
  const uploads = [...textures].filter((texture) => texture.version > 0);
  let sliceStart = performance.now();
  for (const [index, texture] of uploads.entries()) {
    renderer.initTexture(texture);
    if (performance.now() - sliceStart > UPLOAD_SLICE_MS) {
      onProgress?.('textures', index + 1, uploads.length);
      await wait(0);
      sliceStart = performance.now();
    }
  }
  if (uploads.length > 0) onProgress?.('textures', uploads.length, uploads.length);

  const total = materials.size;
  let pending = [...materials];
  while (pending.length > 0) {
    pending = pendingMaterials(pending, (material) => isMaterialReady(renderer, material));
    onProgress?.('shaders', total - pending.length, total);
    if (pending.length > 0) await wait(POLL_MS);
  }
  return total;
}
