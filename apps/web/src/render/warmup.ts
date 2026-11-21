/**
 * Warm-up before the first frame: link every shader program the scene needs and upload the
 * textures its materials sample, so the first render does not stall on synchronous program
 * links (seconds per program on ANGLE/D3D11) and texture uploads.
 *
 * Programs link in the background with KHR_parallel_shader_compile: compileScene() only starts
 * them, so a caller can start early (after each layer) and wait once at the end.
 */
import {
  type Camera,
  Group,
  HalfFloatType,
  type Light,
  type Material,
  type Object3D,
  PointLight,
  type Scene,
  SpotLight,
  type Texture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

/** Warm-up step a progress report refers to. */
export type WarmUpStep = 'shaders' | 'textures';

/** Callback with the step and how many of its items are done. */
export type WarmUpProgress = (step: WarmUpStep, done: number, total: number) => void;

/** Lights whose count changes the program of every lit material (three's light hash). */
export interface LightCounts {
  spot: number;
  point: number;
}

/** When warm-up may stop waiting for slow programs and let the frame start without them. */
export interface DeferOptions {
  /** Wait at most this long once only deferrable programs are left, milliseconds. */
  budgetMs: number;
  /** Materials that may stay hidden until their program links; others are always awaited. */
  canDefer(material: Material): boolean;
}

/** Materials hidden until their programs link; update() shows the linked ones again. */
export interface HiddenUntilLinked {
  /** Materials still hidden. */
  readonly pending: number;
  /** Show every material whose program is linked now; true once none is left. */
  update(): boolean;
  /** Show all again, linked or not. */
  dispose(): void;
}

/** Interval between two readiness checks of the programs, milliseconds. */
const POLL_MS = 16;
/** Main thread time spent on uploads before yielding to the browser, milliseconds. */
const UPLOAD_SLICE_MS = 40;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** What the renderer keeps per material: the program and, once compiled, its uniforms. */
interface MaterialState {
  currentProgram?: { isReady(): boolean };
  uniforms?: Record<string, { value?: unknown } | undefined>;
}

/** The part of three's WebGLProgram the program cache needs. */
interface ProgramEntry {
  usedTimes: number;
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

/** True when programs are still linking and every one of them may be deferred. */
export function onlyDeferrable(
  pending: readonly Material[],
  canDefer: (material: Material) => boolean,
): boolean {
  return pending.length > 0 && pending.every(canDefer);
}

/** Spot and point lights the renderer counts in a scene: visible ones, as three's compile. */
export function lightCounts(root: Object3D): LightCounts {
  const counts: LightCounts = { spot: 0, point: 0 };
  root.traverseVisible((object) => {
    const light = object as Light;
    if ((light as SpotLight).isSpotLight === true) counts.spot += 1;
    else if ((light as PointLight).isPointLight === true) counts.point += 1;
  });
  return counts;
}

/** Lights still to come: expected minus present, never below zero. */
export function missingLights(expected: LightCounts, present: LightCounts): LightCounts {
  return {
    spot: Math.max(expected.spot - present.spot, 0),
    point: Math.max(expected.point - present.point, 0),
  };
}

/**
 * Dark lights that stand in for lights a later layer adds, so programs compiled early get
 * the light count of the finished scene. Never casting shadows; intensity 0.
 */
export function standInLights(counts: LightCounts): Group {
  const group = new Group();
  group.name = 'warmup-stand-in-lights';
  for (let i = 0; i < counts.spot; i += 1) {
    const light = new SpotLight(0xffffff, 0);
    group.add(light, light.target);
  }
  for (let i = 0; i < counts.point; i += 1) group.add(new PointLight(0xffffff, 0));
  return group;
}

/** Run fn with the render target the frame draws the scene into (null: the canvas). */
function withSceneTarget<T>(renderer: WebGLRenderer, offscreen: boolean, fn: () => T): T {
  const previous = renderer.getRenderTarget();
  const target = offscreen ? new WebGLRenderTarget(1, 1, { type: HalfFloatType }) : null;
  try {
    renderer.setRenderTarget(target);
    return fn();
  } finally {
    renderer.setRenderTarget(previous);
    target?.dispose();
  }
}

/**
 * Start linking the programs of all materials under object, hidden detail levels included,
 * without waiting. Lights and environment come from lightsFrom (default: object itself);
 * expected adds dark stand-ins for lights that are not there yet. offscreen must say where the
 * frame draws the scene: true when a post pass renders it into a render target (no tone
 * mapping in the material), false when it draws to the canvas. Returns the materials.
 */
export function compileScene(
  renderer: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  offscreen: boolean,
  options: { lightsFrom?: Scene; expected?: LightCounts } = {},
): Set<Material> {
  const lightsFrom = options.lightsFrom ?? null;
  const host: Object3D = lightsFrom ?? object;
  const missing = options.expected ? missingLights(options.expected, lightCounts(host)) : null;
  const rig = missing && missing.spot + missing.point > 0 ? standInLights(missing) : null;
  if (rig) host.add(rig);
  try {
    return withSceneTarget(renderer, offscreen, () =>
      renderer.compile(object, camera, lightsFrom),
    );
  } finally {
    rig?.removeFromParent();
  }
}

/**
 * Resolve once every material's program is linked; reports progress while it waits. With
 * defer, it resolves early once only deferrable programs are left and budgetMs has passed
 * since then. Returns the materials whose programs are still linking (empty without defer).
 */
export async function waitForPrograms(
  renderer: WebGLRenderer,
  materials: Iterable<Material>,
  onProgress?: WarmUpProgress,
  defer?: DeferOptions,
): Promise<Material[]> {
  let pending = [...materials];
  const total = pending.length;
  let onlySlowSince: number | null = null;
  while (pending.length > 0) {
    pending = pendingMaterials(pending, (material) => isMaterialReady(renderer, material));
    onProgress?.('shaders', total - pending.length, total);
    if (pending.length === 0) break;
    if (defer && onlyDeferrable(pending, defer.canDefer)) {
      onlySlowSince ??= performance.now();
      if (performance.now() - onlySlowSince >= defer.budgetMs) return pending;
    } else {
      onlySlowSince = null;
    }
    await wait(POLL_MS);
  }
  return [];
}

/**
 * Hide materials (material.visible) until their programs link, so the frame can start without
 * waiting and never blocks on a synchronous link. Call update() once per frame.
 */
export function hideUntilLinked(
  renderer: WebGLRenderer,
  materials: Iterable<Material>,
): HiddenUntilLinked {
  const hidden = new Map<Material, boolean>();
  for (const material of materials) {
    hidden.set(material, material.visible);
    material.visible = false;
  }
  return {
    get pending(): number {
      return hidden.size;
    },
    update(): boolean {
      for (const [material, visible] of hidden) {
        if (!isMaterialReady(renderer, material)) continue;
        material.visible = visible;
        hidden.delete(material);
      }
      return hidden.size === 0;
    },
    dispose(): void {
      for (const [material, visible] of hidden) material.visible = visible;
      hidden.clear();
    },
  };
}

/** Start linking the programs under object and resolve once they are all linked. */
export async function compileObjectAsync(
  renderer: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  offscreen: boolean,
  lightsFrom?: Scene,
): Promise<void> {
  const materials = compileScene(renderer, object, camera, offscreen, { lightsFrom });
  await waitForPrograms(renderer, materials);
}

/**
 * Keep every program linked so far alive when its materials are disposed, so a rebuild with
 * the same materials (setQuality back to a tier, shared models, depth passes) reuses it
 * instead of linking again. Bounded by the number of distinct program variants. Returns how
 * many programs were newly kept.
 */
export function retainPrograms(renderer: WebGLRenderer, kept: WeakSet<object>): number {
  const programs = (renderer.info.programs ?? []) as unknown as ProgramEntry[];
  let added = 0;
  for (const program of programs) {
    if (kept.has(program)) continue;
    kept.add(program);
    program.usedTimes += 1;
    added += 1;
  }
  return added;
}

/**
 * Compile the programs of all materials in the scene (see compileScene), upload their
 * textures while the programs link and wait until all are linked, or with defer until only
 * deferrable ones are left (see waitForPrograms). Returns the number of materials compiled
 * and the materials still linking.
 */
export async function precompileScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  offscreen: boolean,
  onProgress?: WarmUpProgress,
  defer?: DeferOptions,
): Promise<{ compiled: number; linking: Material[] }> {
  const materials = compileScene(renderer, scene, camera, offscreen);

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

  const linking = await waitForPrograms(renderer, materials, onProgress, defer);
  return { compiled: materials.size, linking };
}
