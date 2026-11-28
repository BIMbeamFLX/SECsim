import { Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type StoryFigure = 'rudi' | 'bowline' | 'mapsky' | 'sicher' | 'graca' | 'avo';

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
  });
  return anchor;
}
