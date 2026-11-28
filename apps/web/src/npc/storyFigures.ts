import { Group, Mesh, MeshStandardMaterial, Scene, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeCastIllustration } from './castIllustration';

export type StoryFigure = 'rudi' | 'bowline' | 'mapsky' | 'sicher' | 'graca' | 'avo'
  | 'maxi' | 'senhor-to' | 'racoodni';

const HEIGHTS: Record<StoryFigure, number> = {
  rudi: 1.78, bowline: 1.68, mapsky: 1.79, sicher: 1.75, graca: 1.61, avo: 1.51,
  maxi: 1.74, 'senhor-to': 1.70, racoodni: 0.47,
};

/** Place the foot origin immediately; the chapter owns the loaded geometry and textures. */
export function addStoryFigure(world: Group, id: StoryFigure, x: number, y: number, z: number,
  yaw = 0, onLoad?: () => void): Group {
  const anchor = new Group();
  anchor.name = id;
  anchor.position.set(x,y,z);
  anchor.rotation.y = yaw;
  world.add(anchor);
  if (typeof document === 'undefined') return anchor;
  new GLTFLoader().load(`${import.meta.env.BASE_URL}models/story/${id}.glb`, gltf => {
    let visibleScene = false;
    anchor.traverseAncestors(parent => { if (parent instanceof Scene) visibleScene = true; });
    if (visibleScene) {
      anchor.add(gltf.scene);
      onLoad?.();
      return;
    }
    // A player can leave the room before its first model request completes.
    gltf.scene.traverse(part => {
      if (!(part instanceof Mesh)) return;
      part.geometry.dispose();
      for (const mat of Array.isArray(part.material) ? part.material : [part.material]) {
        if (mat instanceof MeshStandardMaterial) mat.map?.dispose();
        mat.dispose();
      }
    });
  }, undefined, () => {
    const owners: Object3D[] = [anchor];
    anchor.traverseAncestors(parent => owners.push(parent));
    if (!owners.some(parent => parent instanceof Scene)) return;
    const illustration = makeCastIllustration(id, HEIGHTS[id], undefined, onLoad);
    if (!illustration) return;
    anchor.add(illustration.object);
    function release() {
      for (const owner of owners) owner.removeEventListener('removed', release);
      illustration?.dispose();
    }
    for (const owner of owners) owner.addEventListener('removed', release);
  });
  return anchor;
}
