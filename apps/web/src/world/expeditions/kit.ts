import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { ASSET_BASE } from '../../assets';

export type Point = [number, number, number];

/** Scene-owned primitives share unit geometry and paint. Coordinates denote centres. */
export class Kit {
  private readonly boxGeo = new BoxGeometry();
  private readonly cylinder = new CylinderGeometry(1, 1, 1, 10);
  private readonly sphere = new SphereGeometry(1, 12, 8);
  private readonly paints = new Map<number, MeshStandardMaterial>();

  constructor(readonly world: Group) {}

  private part(shape: BufferGeometry, x: number, y: number, z: number, color: number) {
    let paint = this.paints.get(color);
    if (!paint) {
      paint = new MeshStandardMaterial({ color, flatShading: true, roughness: 0.78 });
      this.paints.set(color, paint);
    }
    const mesh = new Mesh(shape, paint);
    mesh.position.set(x, y, z);
    this.world.add(mesh);
    return mesh;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const mesh = this.part(this.boxGeo, x, y, z, color);
    mesh.scale.set(w, h, d);
    return mesh;
  }

  /** Local terrain and quay surfaces reuse the bay's 512px material set when installed. */
  paving(
    mesh: Mesh<BoxGeometry | BufferGeometry, MeshStandardMaterial>,
    name: string,
    tile: number,
  ) {
    mesh.name = 'ground-' + name;
    if (typeof document === 'undefined') return;
    new TextureLoader().load(
      ASSET_BASE + 'assets/textures/' + name + '/diff_512.jpg',
      (texture) => {
        if (!mesh.parent) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        texture.wrapS = texture.wrapT = RepeatWrapping;
        texture.repeat.set(mesh.scale.x / tile, mesh.scale.z / tile);
        mesh.material.color.setHex(0xbcbab1);
        mesh.material.map = texture;
        mesh.material.needsUpdate = true;
      },
      undefined,
      () => {
        /* Core geometry retains its local ground colour. */
      },
    );
  }

  ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number) {
    const mesh = this.part(this.sphere, x, y, z, color);
    mesh.scale.set(rx, ry, rz);
    return mesh;
  }

  pole(x: number, y: number, z: number, r: number, h: number, color: number) {
    const mesh = this.part(this.cylinder, x, y, z, color);
    mesh.scale.set(r, h, r);
    return mesh;
  }

  beam(a: Point, b: Point, r: number, color: number) {
    const delta = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mesh = this.pole(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      delta.length(),
      color,
    );
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize());
    return mesh;
  }

  /** Fold two rock faces over a ridge; samples are elevations from the collage DEM. */
  ridge(
    samples: readonly number[],
    width: number,
    depth: number,
    z: number,
    gain: number,
    base: number,
    color: number,
  ) {
    const vertices: number[] = [],
      indices: number[] = [];
    for (const [i, elevation] of samples.entries()) {
      const x = width * (i / (samples.length - 1) - 0.5);
      const y = Math.max(0, elevation - base) * gain;
      vertices.push(
        x,
        -3,
        z,
        x,
        y * 0.46,
        z - depth * 0.28,
        x,
        y,
        z - depth,
        x,
        -6,
        z - depth * 1.4,
      );
      if (i)
        for (let row = 0; row < 3; row++) {
          const a = (i - 1) * 4 + row;
          indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    this.part(g, 0, 0, 0, color);
  }
}

/** Batch fixed scenery only. Named, animated and asynchronously replaceable objects stay live. */
export function batchScenery(world: Group) {
  const batches = new Map<string, Mesh[]>();
  for (const mesh of world.children) {
    if (
      !(mesh instanceof Mesh) ||
      mesh.type !== 'Mesh' ||
      mesh.name ||
      !mesh.visible ||
      Array.isArray(mesh.material)
    )
      continue;
    const id = mesh.geometry.uuid + mesh.material.uuid;
    const items = batches.get(id) ?? [];
    items.push(mesh);
    batches.set(id, items);
  }
  for (const items of batches.values()) {
    if (items.length < 3) continue;
    const first = items[0],
      inst = new InstancedMesh(first.geometry, first.material, items.length);
    for (const [i, part] of items.entries()) {
      part.updateMatrix();
      inst.setMatrixAt(i, part.matrix);
      world.remove(part);
    }
    inst.computeBoundingSphere();
    world.add(inst);
  }
}
