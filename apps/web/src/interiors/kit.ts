import {
  BoxGeometry, Color, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4,
  MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';

export const oak = 0x976841, dark = 0x252d31, pale = 0xeee3cb, metal = 0x8c999c;
export const ink = 0x2f4650, clay = 0xb5684b, brass = 0xb89a62, blue = 0x477789;
const shapes = () => ({
  box: new BoxGeometry(1, 1, 1), tube: new CylinderGeometry(.5, .5, 1, 12),
  cone: new CylinderGeometry(.12, .5, 1, 12), ball: new SphereGeometry(.5, 12, 8),
});
type Shape = keyof ReturnType<typeof shapes>;

/** Shared primitives and per-instance colours keep the whole room within four mesh draws. */
export class Builder {
  parts = new Map<Shape, { matrix: Matrix4; color: number }[]>();
  ox = 0;
  oz = 0;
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
    return { root, dispose() {
      for (const child of root.children) (child as InstancedMesh).dispose();
      for (const g of Object.values(geometries)) g.dispose();
      material.dispose();
    } };
  }
}
