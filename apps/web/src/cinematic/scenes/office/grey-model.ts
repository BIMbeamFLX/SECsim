/** Clock-faced bank clerks exported by tools/blender/grey_clerks.py. */
import { type BufferGeometry, Float32BufferAttribute, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ASSET_BASE } from '../../../assets';

const FILE = {
  standing: 'assets/models/props/grey-standing.glb',
  seated: 'assets/models/props/grey-seated.glb',
} as const;

/**
 * Each file is one static mesh. The office and cabin share the same linear RGB
 * material. Blender may export normalized bytes with alpha instead of RGB floats.
 */
function clerkGeometry(scene: Object3D): BufferGeometry | null {
  const meshes: Mesh[] = [];
  scene.traverse((node) => {
    if ((node as Mesh).isMesh) meshes.push(node as Mesh);
  });
  for (const { material } of meshes) {
    for (const part of Array.isArray(material) ? material : [material]) part.dispose();
  }
  if (meshes.length !== 1) {
    for (const mesh of meshes) mesh.geometry.dispose();
    return null;
  }
  const [mesh] = meshes;
  const geo = mesh.geometry;
  const { position, normal, color } = geo.attributes;
  if (!position || !normal || !color || color.itemSize < 3 ||
      color.count !== position.count || normal.count !== position.count) {
    geo.dispose();
    return null;
  }
  mesh.updateWorldMatrix(true, false);
  geo.applyMatrix4(mesh.matrixWorld);
  const rgb = new Float32BufferAttribute(new Float32Array(color.count * 3), 3);
  for (let i = 0; i < color.count; i++) {
    rgb.setXYZ(i, color.getX(i), color.getY(i), color.getZ(i));
  }
  geo.setAttribute('color', rgb);
  for (const key of Object.keys(geo.attributes)) {
    if (!['position', 'normal', 'color'].includes(key)) geo.deleteAttribute(key);
  }
  return geo;
}

/**
 * The procedural pose is visible while loading or when an asset pack is absent. Only swap
 * geometry, keeping placement, instancing, opacity and all animation state on the original mesh.
 */
export function fitGreyModel(
  target: Mesh,
  pose: keyof typeof FILE,
): () => void {
  let disposed = false;
  async function load(): Promise<void> {
    target.removeEventListener('added', load);
    try {
      const { scene } = await new GLTFLoader().loadAsync(ASSET_BASE + FILE[pose]);
      const loaded = clerkGeometry(scene);
      if (!loaded) return;
      if (disposed) {
        loaded.dispose();
        return;
      }
      const previous = target.geometry;
      target.geometry = loaded;
      previous.dispose();
    } catch {
      // A missing optional model must not delay the cut to the office or the ride.
    }
  }
  // The cabin mounts only the seated mesh.
  if (typeof window !== 'undefined') {
    if (target.parent) void load();
    else target.addEventListener('added', load);
  }
  return () => {
    disposed = true;
    target.removeEventListener('added', load);
    target.geometry.dispose();
  };
}
