import { Group, Mesh, type Material, Scene, type Object3D, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ASSET_BASE, STORY_DIR } from '../assets';
import { createAnimator } from '../player/avatar/animator';
import { loadCharacterModel } from '../player/avatar/model';
import { makeCastIllustration } from './castIllustration';

export type StoryFigure = 'rudi' | 'bowline' | 'mapsky' | 'sicher' | 'graca' | 'avo'
  | 'maxi' | 'senhor-to' | 'racoodni';

/** Body heights in metres; Racoodni's is nose to tail. */
export const STORY_HEIGHTS: Readonly<Record<StoryFigure, number>> = {
  rudi: 1.78, bowline: 1.68, mapsky: 1.79, sicher: 1.75, graca: 1.61, avo: 1.51,
  maxi: 1.74, 'senhor-to': 1.70, racoodni: 0.47,
};

/** Figures without a rig, placed at the size and axes of their file (feet on y = 0, facing +z). */
const STATIC: ReadonlySet<StoryFigure> = new Set(['racoodni']);

/** Path of a story figure below the asset base. */
export function storyFigureFile(id: StoryFigure): string {
  return `${STORY_DIR}${id}.glb`;
}

interface Loaded {
  object: Object3D;
  dispose(): void;
}

/** Free the geometries, materials and textures of a loaded tree. */
function disposeTree(root: Object3D): void {
  root.removeFromParent();
  const textures = new Set<Texture>();
  root.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.geometry.dispose();
    for (const mat of (Array.isArray(part.material) ? part.material : [part.material]) as Material[]) {
      for (const value of Object.values(mat)) if ((value as Texture | null)?.isTexture) textures.add(value);
      mat.dispose();
    }
  });
  for (const texture of textures) texture.dispose();
}

function loadStatic(url: string): Promise<Loaded> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url).then(gltf => ({
    object: gltf.scene,
    dispose: () => disposeTree(gltf.scene),
  }));
}

/** A rigged figure at its body height, playing idle whenever it is drawn. */
async function loadAnimated(url: string, heightM: number): Promise<Loaded> {
  const model = await loadCharacterModel(url, heightM);
  const animator = createAnimator(model);
  animator.update(0.18, 0);
  // One mesh carries the clock; skinned meshes are never culled, so it ticks whenever drawn.
  const meshes: Mesh[] = [];
  model.object.traverse(part => { if (part instanceof Mesh) meshes.push(part); });
  const hook = meshes.find(mesh => (mesh as { isSkinnedMesh?: boolean }).isSkinnedMesh) ?? meshes[0];
  // Nothing moves story figures: they stand in idle. A scene drawn on demand keeps the last pose.
  let last = -1;
  if (hook) hook.onBeforeRender = () => {
    const now = performance.now();
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (dt > 0) animator.update(dt, 0);
  };
  return {
    object: model.object,
    dispose() {
      animator.dispose();
      model.dispose();
    },
  };
}

/**
 * Place the foot origin immediately and load the figure from the asset base. If the file fails,
 * the bundled illustration of the same actor stands in. The figure is released when the anchor or
 * one of its parents is removed.
 */
export function addStoryFigure(world: Group, id: StoryFigure, x: number, y: number, z: number,
  yaw = 0, onLoad?: () => void): Group {
  const anchor = new Group();
  anchor.name = id;
  anchor.position.set(x,y,z);
  anchor.rotation.y = yaw;
  world.add(anchor);
  if (typeof document === 'undefined') return anchor;
  const owners = () => {
    const list: Object3D[] = [anchor];
    anchor.traverseAncestors(parent => list.push(parent));
    return list;
  };
  // A player can leave the room before its first model request completes.
  const shown = (list: Object3D[]) => list.some(parent => parent instanceof Scene);
  function keep(list: Object3D[], release: () => void) {
    function once() {
      for (const owner of list) owner.removeEventListener('removed', once);
      release();
    }
    for (const owner of list) owner.addEventListener('removed', once);
  }
  const url = ASSET_BASE + storyFigureFile(id);
  const load = STATIC.has(id) ? loadStatic(url) : loadAnimated(url, STORY_HEIGHTS[id]);
  load.then(figure => {
    const list = owners();
    if (!shown(list)) {
      figure.dispose();
      return;
    }
    anchor.add(figure.object);
    keep(list, () => figure.dispose());
    onLoad?.();
  }, () => {
    const list = owners();
    if (!shown(list)) return;
    const illustration = makeCastIllustration(id, STORY_HEIGHTS[id], undefined, onLoad);
    if (!illustration) return;
    anchor.add(illustration.object);
    keep(list, () => illustration.dispose());
  });
  return anchor;
}
