/** Small, self-contained tabletop models, in metres, front towards local +Z. */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** One vertex-coloured draw per prop. No separate textures or shadow-map passes. */
function model(name: string) {
  const parts: BufferGeometry[] = [];
  function tint(g: BufferGeometry, rgb: number) {
    const colors = new Float32Array(g.getAttribute('position').count * 3);
    const tone = new Color(rgb);
    for (let i = 0; i < colors.length; i += 3) tone.toArray(colors, i);
    parts.push(g.setAttribute('color', new Float32BufferAttribute(colors, 3)));
  }
  function box(rgb: number, w: number, h: number, d: number, x: number, y: number, z: number) {
    tint(new BoxGeometry(w, h, d).translate(x, y, z), rgb);
  }
  function finish() {
    const mesh = new Mesh(
      mergeGeometries(parts),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    );
    for (const g of parts) g.dispose();
    mesh.receiveShadow = true;
    mesh.name = name;
    return mesh;
  }
  return { box, tint, finish };
}

/** Tuesday. A sardine tin pressed into service as a relay between the coffee sacks. */
export function sardineRelay() {
  const { box, tint, finish } = model('sardine-relay');
  const tin = 0xc1d6d7, navy = 0x123553, brass = 0xf5b441, ink = 0x1e222a;
  // Two steel rims, a paper band, a recessed board and its printer.
  box(tin, 0.32, 0.012, 0.195, 0, 0.006, 0);
  box(navy, 0.315, 0.083, 0.188, 0, 0.053, 0);
  box(tin, 0.32, 0.012, 0.195, 0, 0.098, 0);
  box(0x08665c, 0.298, 0.004, 0.174, 0, 0.106, 0);
  box(ink, 0.125, 0.044, 0.075, 0.056, 0.13, 0.044);
  for (const z of [-0.035, 0, 0.035]) box(brass, 0.056, 0.014, 0.014, -0.079, 0.115, z);
  // Lid standing open with the fish trademark and ring pull facing the street.
  box(tin, 0.318, 0.192, 0.007, 0, 0.199, -0.094);
  box(0xc43623, 0.298, 0.17, 0.004, 0, 0.199, -0.089);
  tint(new CylinderGeometry(1, 1, 0.004, 10).rotateX(Math.PI / 2)
    .scale(0.075, 0.031, 1).translate(0.008, 0.211, -0.085), brass);
  tint(new CylinderGeometry(0.039, 0.039, 0.004, 3).rotateY(Math.PI / 2)
    .rotateX(Math.PI / 2).translate(-0.088, 0.211, -0.085), brass);
  box(ink, 0.011, 0.011, 0.004, 0.051, 0.22, -0.081);
  tint(new TorusGeometry(0.022, 0.005, 4, 10).translate(0.113, 0.245, -0.08), tin);
  // Aerial and twin status lamps. The single material works without a light source on the desk.
  tint(new CylinderGeometry(0.005, 0.009, 0.32, 6).translate(-0.13, 0.267, 0.022), ink);
  box(0x37ff8a, 0.028, 0.028, 0.028, -0.13, 0.427, 0.022);
  box(0x37ff8a, 0.08, 0.024, 0.01, -0.088, 0.052, 0.098);
  // A thermal strip feeding over the lip, with four lines of print.
  box(0xfff6dd, 0.092, 0.005, 0.116, 0.056, 0.15, 0.089);
  box(0xfff6dd, 0.092, 0.128, 0.005, 0.056, 0.086, 0.145);
  for (const y of [0.06, 0.082, 0.096, 0.123]) box(ink, 0.064, 0.005, 0.002, 0.056, y, 0.149);
  return finish();
}

/** Friday. Two flat, griddle-baked bolos in a folded kraft carton. */
export function boloBox() {
  const { box, tint, finish } = model('bolo-do-caco');
  const kraft = 0xb7804a;
  box(kraft, 0.54, 0.014, 0.292, 0, 0.007, 0);
  box(0xffebc6, 0.522, 0.004, 0.269, 0, 0.016, 0);
  box(kraft, 0.54, 0.056, 0.012, 0, 0.04, 0.14);
  box(0xdeb374, 0.54, 0.286, 0.012, 0, 0.155, -0.14);
  box(0x157267, 0.54, 0.04, 0.002, 0, 0.236, -0.133);
  box(0xfde9bd, 0.128, 0.091, 0.004, 0, 0.218, -0.13);
  for (const y of [0.238, 0.22, 0.202]) box(0x663515, 0.085, 0.006, 0.002, 0, y, -0.127);
  for (const side of [-1, 1]) {
    box(kraft, 0.01, 0.056, 0.268, side * 0.265, 0.04, 0);
    const x = side * 0.128;
    tint(new CylinderGeometry(0.117, 0.099, 0.04, 14).translate(x, 0.038, 0), 0xa45b2a);
    tint(new CylinderGeometry(0.095, 0.117, 0.035, 14).translate(x, 0.0755, 0), 0xf3bb64);
    for (const stripe of [-1, 0, 1]) {
      const mark = new BoxGeometry(stripe ? 0.116 : 0.158, 0.002, 0.012);
      tint(mark.translate(0, 0.093, stripe * 0.041).rotateY(side * 0.48).translate(x, 0, 0),
        0x89411f);
    }
  }
  return finish();
}
