/**
 * Shared 3D viewer of the CDE (assets, npcs, media). One WebGLRenderer per viewer.
 *
 *   const v = createViewer(container);   // fills `container`, which must have a size
 *   const info = await v.load(GAME + path);
 *   v.play('idle'); v.setSkeleton(true); v.setWireframe(true); v.clips();
 *   return () => v.dispose();            // from the view's dispose function
 *
 * - The loader is set up as the game does (player/avatar/model.ts): GLTFLoader with the
 *   Meshopt decoder; it reads EXT_meshopt_compression, EXT_texture_webp, KHR_mesh_quantization.
 * - The model stands on a ground grid (feet on y = 0, centred), the camera is fitted to its
 *   bounding box, OrbitControls turn it. Light: RoomEnvironment plus a hemisphere and a key
 *   light, sRGB output, neutral tone mapping.
 * - The render loop runs only while the canvas is on screen and the tab is visible.
 * - Loading and errors show as an overlay in the container; `load` also rejects on error.
 *   A second `load` replaces the first; a superseded load rejects with name 'AbortError'.
 * - `dispose` stops the loop and frees geometries, materials, textures and the renderer.
 *
 * `loadGltf` and `disposeObject` are exported for other renderers (the asset thumbnails).
 */
import {
  AnimationMixer, Box3, Color, DirectionalLight, GridHelper, HemisphereLight,
  NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, SkeletonHelper, SRGBColorSpace,
  Timer, Vector3, WebGLRenderer, type AnimationClip, type Material, type Mesh, type Object3D,
  type SkinnedMesh, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { fitNapfather } from '../npc/napfather';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { h } from './dom';

/** What the loaded file holds, measured in the viewer. */
export interface ViewerInfo {
  triangles: number;
  meshes: number;
  /** Bones of the largest skeleton; 0 when nothing is skinned. */
  joints: number;
  clips: string[];
  /** Bounding box size in file units (metres for the game's files): x, y (height), z. */
  size: [number, number, number];
}

/** A 3D viewer bound to one container. */
export interface Viewer {
  load(url: string): Promise<ViewerInfo>;
  setSkeleton(on: boolean): void;
  setWireframe(on: boolean): void;
  /** Play a clip by name (looped), or stop all with null. */
  play(clip: string | null): void;
  clips(): string[];
  dispose(): void;
}

let loader: GLTFLoader | null = null;

/** Load a glTF with the game's loader setup (Meshopt decoder). */
export function loadGltf(url: string): Promise<GLTF> {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader.loadAsync(url);
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** Free every geometry, material and texture below `root`. */
export function disposeObject(root: Object3D): void {
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh && !(child as { isLine?: boolean }).isLine) return;
    mesh.geometry?.dispose();
    for (const material of materialsOf(mesh)) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
      }
      material.dispose();
    }
    if ((mesh as unknown as SkinnedMesh).isSkinnedMesh) {
      (mesh as unknown as SkinnedMesh).skeleton?.dispose();
    }
  });
}

/** Triangles, meshes and the largest skeleton of a loaded scene. */
export function measure(root: Object3D): Omit<ViewerInfo, 'clips' | 'size'> {
  let triangles = 0;
  let meshes = 0;
  let joints = 0;
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const g = mesh.geometry;
    const count = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0);
    triangles += Math.floor(count / 3);
    const skinned = mesh as unknown as SkinnedMesh;
    if (skinned.isSkinnedMesh) joints = Math.max(joints, skinned.skeleton.bones.length);
  });
  return { triangles, meshes, joints };
}

/** Put `root` on the ground (min y = 0), centred on x and z; returns its box size. */
export function groundModel(root: Object3D): Vector3 {
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(root, true);
  if (box.isEmpty()) return new Vector3();
  const centre = box.getCenter(new Vector3());
  root.position.x -= centre.x;
  root.position.y -= box.min.y;
  root.position.z -= centre.z;
  root.updateMatrixWorld(true);
  return box.getSize(new Vector3());
}

/** Place `camera` to see a box of `size` standing on the ground, from the front-right. */
export function fitCamera(camera: PerspectiveCamera, size: Vector3, target: Vector3): void {
  const radius = Math.max(size.length() / 2, 0.05);
  const fov = (camera.fov * Math.PI) / 180;
  const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * camera.aspect));
  const dist = (radius / Math.sin(fit / 2)) * 1.05;
  target.set(0, size.y / 2, 0);
  camera.position.set(dist * 0.55, size.y / 2 + dist * 0.3, dist * 0.78);
  camera.near = Math.max(dist / 1000, 0.001);
  camera.far = dist * 20;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

/** Lights for the stylised textures: environment, sky/ground fill and one key light. */
export function addNeutralLight(scene: Scene, renderer: WebGLRenderer): () => void {
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  scene.add(new HemisphereLight(0xf4ecdb, 0x2a2b27, 0.9));
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 6, 4);
  scene.add(key);
  return () => env.dispose();
}

/** Configure a renderer as every CDE view shows models. */
export function setupRenderer(renderer: WebGLRenderer): void {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
}

function abortError(): Error {
  const error = new Error('Load replaced');
  error.name = 'AbortError';
  return error;
}

/** A viewer that fills `container` (it gets position: relative when static). */
export function createViewer(container: HTMLElement): Viewer {
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const renderer = new WebGLRenderer({ antialias: true });
  setupRenderer(renderer);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
  const overlay = h('div', {
    class: 'cde-muted cde-mono',
    style: 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'
      + 'padding:12px;text-align:center;pointer-events:none;font-size:var(--ui-fs-s);'
      + 'white-space:pre-line',
  });
  container.append(canvas, overlay);

  const scene = new Scene();
  scene.background = new Color(0x10110f);
  const freeLight = addNeutralLight(scene, renderer);
  const camera = new PerspectiveCamera(40, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  let grid: GridHelper | null = null;
  let model: Object3D | null = null;
  let skeleton: SkeletonHelper | null = null;
  let mixer: AnimationMixer | null = null;
  let animations: AnimationClip[] = [];
  let showSkeleton = false;
  let wireframe = false;
  let seq = 0;
  let disposed = false;
  let onScreen = true;
  const timer = new Timer();

  const status = (text: string, warn = false) => {
    overlay.textContent = text;
    overlay.style.display = text ? 'flex' : 'none';
    overlay.style.color = warn ? 'var(--ui-warn)' : '';
    overlay.style.background = text ? 'rgb(16 17 15 / 70%)' : '';
  };

  const frame = () => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1);
    mixer?.update(dt);
    controls.update();
    renderer.render(scene, camera);
  };
  const updateLoop = () => {
    const run = !disposed && onScreen && document.visibilityState === 'visible';
    renderer.setAnimationLoop(run ? frame : null);
    if (run) timer.update();
  };
  const resize = () => {
    const w = Math.max(1, container.clientWidth);
    const hgt = Math.max(1, container.clientHeight);
    renderer.setSize(w, hgt, false);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
    if (!onScreen) renderer.render(scene, camera);
  };
  const resizer = new ResizeObserver(resize);
  resizer.observe(container);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    updateLoop();
  });
  seen.observe(container);
  document.addEventListener('visibilitychange', updateLoop);
  resize();
  updateLoop();

  const clearModel = () => {
    mixer?.stopAllAction();
    if (model && mixer) mixer.uncacheRoot(model);
    mixer = null;
    animations = [];
    if (skeleton) {
      scene.remove(skeleton);
      skeleton.dispose();
      skeleton = null;
    }
    if (model) {
      scene.remove(model);
      disposeObject(model);
      model = null;
    }
    if (grid) {
      scene.remove(grid);
      grid.dispose();
      grid = null;
    }
  };

  const applyWireframe = () => {
    model?.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      for (const m of materialsOf(mesh)) {
        if ('wireframe' in m) (m as Material & { wireframe: boolean }).wireframe = wireframe;
      }
    });
  };

  const applySkeleton = () => {
    if (skeleton) skeleton.visible = showSkeleton;
  };

  return {
    async load(url: string): Promise<ViewerInfo> {
      const mine = ++seq;
      clearModel();
      status('loading…');
      let gltf: GLTF;
      try {
        gltf = await loadGltf(url);
      } catch (error) {
        if (mine !== seq || disposed) throw abortError();
        status(`could not load\n${(error as Error).message || String(error)}`, true);
        throw error;
      }
      if (mine !== seq || disposed) {
        disposeObject(gltf.scene);
        throw abortError();
      }
      model = gltf.scene;
      if (url.endsWith('#napfather')) fitNapfather(model);
      // Skinned bounds are those of the bind pose; never cull the animated figure.
      model.traverse((child) => {
        if ((child as Mesh).isMesh) child.frustumCulled = false;
      });
      scene.add(model);
      const size = groundModel(model);
      const span = Math.max(size.x, size.z, size.y, 0.1);
      const step = 10 ** Math.floor(Math.log10(span));
      const cells = Math.max(4, Math.ceil((span * 2) / step));
      grid = new GridHelper(cells * step, cells, 0x6a5a48, 0x2f302c);
      scene.add(grid);
      fitCamera(camera, size, controls.target);
      controls.update();
      animations = gltf.animations;
      const facts = measure(model);
      if (facts.joints > 0) {
        skeleton = new SkeletonHelper(model);
        (skeleton.material as Material).depthTest = false;
        skeleton.renderOrder = 10;
        scene.add(skeleton);
        applySkeleton();
      }
      if (animations.length > 0) mixer = new AnimationMixer(model);
      applyWireframe();
      status('');
      renderer.render(scene, camera);
      return {
        ...facts,
        clips: animations.map((c) => c.name),
        size: [size.x, size.y, size.z],
      };
    },
    setSkeleton(on: boolean) {
      showSkeleton = on;
      applySkeleton();
    },
    setWireframe(on: boolean) {
      wireframe = on;
      applyWireframe();
    },
    play(name: string | null) {
      if (!mixer) return;
      mixer.stopAllAction();
      const clip = name === null ? null : animations.find((c) => c.name === name);
      if (clip) mixer.clipAction(clip).reset().play();
      else if (model) {
        // Back to the rest pose.
        model.traverse((child) => {
          if ((child as SkinnedMesh).isSkinnedMesh) (child as SkinnedMesh).skeleton.pose();
        });
      }
    },
    clips() {
      return animations.map((c) => c.name);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      seq++;
      renderer.setAnimationLoop(null);
      resizer.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', updateLoop);
      clearModel();
      controls.dispose();
      timer.dispose();
      freeLight();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      overlay.remove();
    },
  };
}
