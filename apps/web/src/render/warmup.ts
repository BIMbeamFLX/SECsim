/**
 * Warm-up before the first frame: link every shader program the scene needs and upload the
 * textures its materials sample, so the first render does not stall on synchronous program
 * links (seconds per program on ANGLE/D3D11) and texture uploads.
 *
 * Programs link in the background with KHR_parallel_shader_compile: compileScene() only starts
 * them, so a caller can start early (after each layer) and wait once at the end.
 */
import {
  BackSide,
  type Camera,
  DoubleSide,
  FrontSide,
  Group,
  HalfFloatType,
  type InstancedMesh,
  type Light,
  type Material,
  type Mesh,
  MeshDepthMaterial,
  type MeshStandardMaterial,
  type Object3D,
  PointLight,
  type Scene,
  type ShaderMaterial,
  type SkinnedMesh,
  SpotLight,
  type Texture,
  VSMShadowMap,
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

/** The part of three's WebGLProgram the warm-up uses. */
interface ProgramEntry {
  usedTimes: number;
  isReady(): boolean;
  /** Reads the link result and the uniform list on its first call (three's onFirstUse). */
  getUniforms(): unknown;
}

/** What the renderer keeps per material: the program and, once compiled, its uniforms. */
interface MaterialState {
  currentProgram?: Pick<ProgramEntry, 'isReady' | 'getUniforms'>;
  uniforms?: Record<string, { value?: unknown } | undefined>;
}

/** Programs whose first use is behind them, per renderer. */
const adopted = new WeakMap<WebGLRenderer, WeakSet<object>>();

function adoptedOf(renderer: WebGLRenderer): WeakSet<object> {
  let set = adopted.get(renderer);
  if (!set) {
    set = new WeakSet();
    adopted.set(renderer, set);
  }
  return set;
}

/**
 * Take the first use of every linked program now. three reads the link status, three info logs
 * and the uniform list of a program when it is first drawn with: synchronous round trips to
 * the GPU process, each of which waits for everything queued before it. For a program linked
 * during loading but first drawn minutes later (the ship's rigging coming into view from a
 * mountain road), that was a stall of 50 to 300 ms in the middle of the ride. Yields to the
 * browser between slices. Returns how many programs were adopted.
 */
export async function adoptPrograms(renderer: WebGLRenderer): Promise<number> {
  const done = adoptedOf(renderer);
  let count = 0;
  let sliceStart = performance.now();
  // A copy: the renderer may add programs while this yields.
  for (const program of [...((renderer.info.programs ?? []) as unknown as ProgramEntry[])]) {
    if (done.has(program) || !program.isReady()) continue;
    program.getUniforms();
    done.add(program);
    count += 1;
    if (performance.now() - sliceStart > UPLOAD_SLICE_MS) {
      await wait(0);
      sliceStart = performance.now();
    }
  }
  return count;
}

/** The first use of one material's program, if it is linked (see adoptPrograms). */
function adoptMaterial(renderer: WebGLRenderer, material: Material): void {
  const program = stateOf(renderer, material)?.currentProgram;
  if (!program || adoptedOf(renderer).has(program) || !program.isReady()) return;
  program.getUniforms();
  adoptedOf(renderer).add(program);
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
        // Its first use now, while it is still hidden, instead of in its first drawn frame.
        adoptMaterial(renderer, material);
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

/** Link representative shadow casters with the same light counts and empty fog as the shadow pass. */
function prepareShadowPrograms(renderer: WebGLRenderer, scene: Scene, camera: Camera): Set<Material> {
  const lights = Object.create(scene) as Scene;
  lights.fog = null;
  lights.environment = null;
  const reverseSide = [BackSide, FrontSide, DoubleSide] as const;
  const casters = new Group();
  const variants = new Set<string>();
  scene.traverse(node => {
    const mesh = node as InstancedMesh & SkinnedMesh;
    if (!mesh.isMesh || !mesh.castShadow) return;
    for (const source of [mesh.material].flat() as MeshStandardMaterial[]) {
      let depth = mesh.customDepthMaterial;
      if (!depth) {
        // Cover the ordinary opaque caster path. Cutouts and displaced meshes have
        // additional shadow settings of their own in WebGLShadowMap.
        if (source.alphaTest || source.alphaMap || source.alphaToCoverage || source.displacementMap ||
            source.clippingPlanes?.length) continue;
        const side = source.shadowSide ?? (renderer.shadowMap.type === VSMShadowMap
          ? source.side : reverseSide[source.side]);
        // Morph target count and layout select a distinct depth program; the near harbour
        // gulls also fetch the wing pose from a per-instance texture.
        const morph = mesh.geometry.morphAttributes;
        const key = [side, source.map?.channel ?? -1, !!mesh.isInstancedMesh,
          morph.position?.length ?? 0, morph.normal?.length ?? 0, morph.color?.length ?? 0,
          !!mesh.morphTexture,
          !!mesh.instanceColor, !!mesh.isSkinnedMesh, !!mesh.geometry.attributes.tangent,
          !!mesh.geometry.attributes.uv1, !!mesh.geometry.attributes.uv2].join('/');
        if (variants.has(key)) continue;
        variants.add(key);
        const material = new MeshDepthMaterial({ side, map: source.map ?? null });
        // Keep the link alive until its source leaves the world on a tier rebuild or exit.
        const release = (): void => {
          material.dispose();
          source.removeEventListener('dispose', release);
        };
        source.addEventListener('dispose', release);
        depth = material;
      }
      const caster = Object.create(mesh) as Mesh;
      caster.children = [];
      caster.parent = casters;
      caster.material = depth;
      casters.children.push(caster);
    }
  });
  return casters.children.length
    ? compileScene(renderer, casters, camera, true, { lightsFrom: lights })
    : new Set();
}

/**
 * Compile the programs of all materials in the scene (see compileScene), upload their
 * textures while the programs link and wait until all are linked, or with defer until only
 * deferrable ones are left (see waitForPrograms); the linked ones then take their first use
 * (adoptPrograms). Returns the number of materials compiled and the materials still linking.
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
  if (renderer.shadowMap.enabled) {
    for (const depth of prepareShadowPrograms(renderer, scene, camera)) materials.add(depth);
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

  const linking = await waitForPrograms(renderer, materials, onProgress, defer);
  await adoptPrograms(renderer);
  return { compiled: materials.size, linking };
}

/** Shader sources whose stage numbers a twin keeps, per renderer. */
const keptSources = new WeakMap<WebGLRenderer, Set<string>>();

/** Key of the shader sources of a material: what three numbers its stages by. */
export function shaderSourceKey(material: ShaderMaterial): string {
  return `${material.vertexShader}\u0000${material.fragmentShader}`;
}

/**
 * Meshes under root whose ShaderMaterial has sources not kept yet, one per source pair, with
 * the key of those sources. Other materials have built-in stages and need no keeping.
 */
export function unkeptShaderMeshes(
  root: Object3D,
  kept: ReadonlySet<string>,
): { mesh: Mesh; key: string }[] {
  const found = new Map<string, Mesh>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    const material = mesh.material as ShaderMaterial | undefined;
    if (!material || Array.isArray(material) || material.isShaderMaterial !== true) return;
    const key = shaderSourceKey(material);
    if (!kept.has(key) && !found.has(key)) found.set(key, mesh);
  });
  return [...found].map(([key, mesh]) => ({ mesh, key }));
}

/**
 * Keep the shader stages of the ShaderMaterials under root alive when their layers dispose
 * them. three numbers each shader source while a material uses it and forgets the number
 * when the last one is disposed; the rebuilt material then gets a new number, so its program
 * key changes and the program retainPrograms kept is linked again (the sky about 4 s on
 * ANGLE/D3D11, the sea 3.5 s, at every setQuality). A twin of each material, compiled once
 * against the same object, lights and target and never disposed, holds the number; it shares
 * the material's program, so nothing links. Call before the layers dispose. Returns how many
 * sources were kept now.
 */
export function keepShaderStages(
  renderer: WebGLRenderer,
  root: Object3D,
  camera: Camera,
  offscreen: boolean,
  lightsFrom: Scene,
): number {
  let kept = keptSources.get(renderer);
  if (!kept) {
    kept = new Set();
    keptSources.set(renderer, kept);
  }
  const meshes = unkeptShaderMeshes(root, kept);
  if (meshes.length === 0) return 0;
  withSceneTarget(renderer, offscreen, () => {
    for (const { mesh, key } of meshes) {
      const material = mesh.material as ShaderMaterial;
      // A shallow copy has every setting, so its program key is the same; its uniforms are
      // empty and it has no listeners or user data, so it holds on to no texture.
      const empty = Object.keys(material.uniforms).map((name) => [name, { value: null }]);
      const prototype = Object.getPrototypeOf(material) as object;
      const twin = Object.assign(Object.create(prototype) as object, material, {
        uniforms: Object.fromEntries(empty),
        userData: {},
        _listeners: undefined,
      }) as ShaderMaterial;
      // A stand-in for the mesh that only swaps the material; it is never added to a parent.
      const proxy = Object.create(mesh) as Mesh;
      proxy.material = twin;
      proxy.children = [];
      proxy.parent = null;
      renderer.compile(proxy, camera, lightsFrom);
      kept.add(key);
    }
  });
  return meshes.length;
}

/** True if node or anything below it is a light. */
function holdsLight(node: Object3D): boolean {
  let found = false;
  node.traverse((object) => {
    if ((object as Light).isLight === true) found = true;
  });
  return found;
}

/**
 * The parts of root to compile one by one against the scene's lights: the largest subtrees
 * without a light, and a childless stand-in for a node that both draws and holds lights. A
 * compiled object's own lights would be counted a second time on top of the scene's, which
 * gives programs nothing ever draws with.
 */
export function lightFreeParts(root: Object3D, into: Object3D[] = []): Object3D[] {
  if ((root as Light).isLight === true) return into;
  if (!holdsLight(root)) {
    into.push(root);
    return into;
  }
  if ((root as Mesh).material) {
    const self = Object.create(root) as Object3D;
    self.children = [];
    self.parent = null;
    into.push(self);
  }
  for (const child of root.children) lightFreeParts(child, into);
  return into;
}

/**
 * Start linking, ahead, the programs another quality tier needs, while the current tier keeps
 * rendering: compile the scene under that tier's lights (dark stand-ins for the lamps it
 * adds), then again under the scene's own lights, so the next frames find their linked
 * programs current. One top-level part per slice; stops early once signal aborts. Materials
 * the other tier shares (most of them; programs differ by the light count) then link nothing
 * when it is built, as retainPrograms keeps these programs across the rebuild. standIns carry
 * materials only the other tier has; they are compiled under its lights alone.
 */
export async function precompileForLights(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  offscreen: boolean,
  expected: LightCounts,
  standIns: readonly Object3D[] = [],
  signal?: AbortSignal,
  pause: () => Promise<void> = () => wait(0),
): Promise<number> {
  let compiled = 0;
  for (const standIn of standIns) {
    if (signal?.aborted) break;
    compileScene(renderer, standIn, camera, offscreen, { lightsFrom: scene, expected });
    compiled += 1;
    await pause();
  }
  for (const root of [...scene.children]) {
    if (signal?.aborted) break;
    if (root.parent !== scene) continue;
    for (const part of lightFreeParts(root)) {
      compileScene(renderer, part, camera, offscreen, { lightsFrom: scene, expected });
      compileScene(renderer, part, camera, offscreen, { lightsFrom: scene });
      compiled += 1;
    }
    await pause();
  }
  return compiled;
}
