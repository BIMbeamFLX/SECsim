import {
  BoxGeometry, Color, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace, Texture,
  Vector3,
} from 'three';
import { type Art2dKey, loadArt2d } from '../art2d';

export const oak = 0x976841, dark = 0x252d31, pale = 0xeee3cb, metal = 0x8c999c;
export const ink = 0x2f4650, clay = 0xb5684b, brass = 0xb89a62, blue = 0x477789;
const shapes = () => ({
  box: new BoxGeometry(1, 1, 1), tube: new CylinderGeometry(.5, .5, 1, 12),
  cone: new CylinderGeometry(.12, .5, 1, 12), ball: new SphereGeometry(.5, 12, 8),
});
type Shape = keyof ReturnType<typeof shapes>;

/** A loaded picture of a textured plane. */
export type PlanePicture = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

/** A painted paper or screen face: its picture on a plane, w x h metres. */
interface Plane { key: Art2dKey; matrix: Matrix4; glow: boolean }

/**
 * Pictures of the textured planes that have loaded. A room is built at once with the plain
 * boxes; once its pictures are in, it is built again with the planes (view.ts).
 */
const planePictures = new Map<Art2dKey, PlanePicture>();

/** Load the pictures of the textured planes; true when at least one came in. */
export async function loadPlanePictures(keys: readonly Art2dKey[]): Promise<boolean> {
  const images = await Promise.all(keys.map(async (key) => {
    const image = await loadArt2d(key);
    if (image) planePictures.set(key, image);
    return image;
  }));
  return images.some(image => image !== null);
}

/** True once every picture of `keys` has loaded (or there is none). */
export function planePicturesIn(keys: readonly Art2dKey[]): boolean {
  return keys.every(key => planePictures.has(key));
}

/** Shared primitives and per-instance colours keep the whole room within four mesh draws. */
export class Builder {
  parts = new Map<Shape, { matrix: Matrix4; color: number }[]>();
  planes: Plane[] = [];
  /** The loaded plane pictures this room may use (tests hand in their own). */
  pictures: ReadonlyMap<Art2dKey, PlanePicture> = planePictures;
  ox = 0;
  oz = 0;
  /** True when the picture of `key` is in: the station then draws its plane, not plain boxes. */
  has(key: Art2dKey) {
    return this.pictures.has(key);
  }
  /**
   * A textured plane facing +z (rx turns it, -PI/2 lays it face up), w x h metres, its picture
   * unstretched when w / h is the picture's aspect. `glow` lights a screen face from within.
   */
  plane(key: Art2dKey, x: number, y: number, z: number, w: number, h: number,
    { rx = 0, rz = 0, glow = false }: { rx?: number; rz?: number; glow?: boolean } = {}) {
    if (!this.has(key)) return;
    const matrix = new Matrix4().compose(new Vector3(x + this.ox, y, z + this.oz),
      new Quaternion().setFromEuler(new Euler(rx, 0, rz)), new Vector3(w, h, 1));
    this.planes.push({ key, matrix, glow });
  }
  part(shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number,
    color: number, rz = 0, rx = 0, ry = 0) {
    const matrix = new Matrix4().compose(new Vector3(x + this.ox, y, z + this.oz),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(w, h, d));
    const batch = this.parts.get(shape) ?? [];
    batch.push({ matrix, color });
    this.parts.set(shape, batch);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rz = 0) {
    this.part('box', x, y, z, w, h, d, color, rz);
  }
  tube(x: number, y: number, z: number, diameter: number, h: number, color: number) {
    this.part('tube', x, y, z, diameter, h, diameter, color);
  }
  table(w = 2.18, d = .88, cloth?: number) {
    this.box(0, .83, 0, w, .13, d, oak);
    for (const x of [-1, 1]) for (const z of [-1, 1])
      this.box(x * (w / 2 - .12), .39, z * (d / 2 - .12), .12, .78, .12, dark);
    if (cloth !== undefined) this.box(0, .905, 0, w - .12, .024, d - .1, cloth);
  }
  paper(x: number, y: number, z: number, tint = pale) {
    this.box(x, y, z, .32, .016, .23, tint);
    for (const i of [-1, 0, 1]) this.box(x, y + .009, z + .045 * i, .20, .005, .009, ink);
  }
  screen(x: number, y: number, z: number, w = .8, h = .51, lit = blue) {
    this.box(x, y, z, w, h, .08, dark);
    this.box(x, y, z + .045, w - .08, h - .09, .015, lit);
  }
  cup(x: number, y: number, z: number) {
    this.tube(x, y + .014, z, .23, .028, pale);
    this.tube(x, y + .087, z, .14, .12, pale);
    this.tube(x, y + .149, z, .109, .006, 0x513627);
    this.box(x + .08, y + .095, z, .07, .045, .03, pale);
  }
  build() {
    const geometries = shapes(), material = new MeshStandardMaterial({ roughness: .84 });
    const root = new Group();
    for (const [shape, instances] of this.parts) {
      const mesh = new InstancedMesh(geometries[shape], material, instances.length);
      for (const [i, { matrix, color }] of instances.entries()) {
        mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, new Color(color));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    const sheet = new PlaneGeometry(1, 1);
    const looks = new Map<string, MeshStandardMaterial>();
    for (const { key, matrix, glow } of this.planes) {
      const id = `${key}${glow ? ':glow' : ''}`;
      let look = looks.get(id);
      if (!look) {
        const map = new Texture(this.pictures.get(key));
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = 4;
        map.needsUpdate = true;
        look = new MeshStandardMaterial(glow
          ? { map, roughness: .5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .45 }
          : { map, roughness: .9 });
        looks.set(id, look);
      }
      const face = new Mesh(sheet, look);
      face.name = `plane:${key}`;
      matrix.decompose(face.position, face.quaternion, face.scale);
      face.receiveShadow = true;
      root.add(face);
    }
    return { root, dispose() {
      for (const child of root.children)
        if (child instanceof InstancedMesh) child.dispose();
      for (const g of Object.values(geometries)) g.dispose();
      material.dispose();
      sheet.dispose();
      for (const look of looks.values()) {
        look.map?.dispose();
        look.dispose();
      }
    } };
  }
}
