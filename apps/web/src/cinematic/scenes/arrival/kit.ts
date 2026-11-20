/** Small helper for procedural sets: tracks what it creates and frees it in one call. */
import {
  type BufferGeometry,
  CanvasTexture,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  type Object3D,
  SRGBColorSpace,
  type Texture,
} from 'three';

/** Owner of the geometries, materials and textures of one set. */
export interface Kit {
  material(params: MeshStandardMaterialParameters): MeshStandardMaterial;
  /** Add a mesh at (x, y, z) to parent; casts and receives shadows. */
  mesh(
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    x?: number,
    y?: number,
    z?: number,
  ): Mesh;
  /** Canvas texture drawn by draw; null without a DOM (tests). */
  canvas(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void):
    Texture | null;
  track<T extends BufferGeometry | Material | Texture>(item: T): T;
  dispose(): void;
}

/** Create an empty kit. */
export function createKit(): Kit {
  const owned: (BufferGeometry | Material | Texture)[] = [];
  const kit: Kit = {
    material(params: MeshStandardMaterialParameters): MeshStandardMaterial {
      return kit.track(new MeshStandardMaterial(params));
    },
    mesh(parent, geometry, material, x = 0, y = 0, z = 0): Mesh {
      kit.track(geometry);
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
    canvas(width, height, draw): Texture | null {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      draw(ctx);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      return kit.track(texture);
    },
    track<T extends BufferGeometry | Material | Texture>(item: T): T {
      owned.push(item);
      return item;
    },
    dispose(): void {
      for (const item of owned) item.dispose();
      owned.length = 0;
    },
  };
  return kit;
}
