import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Mesh, MeshStandardMaterial, type Object3D, Shape, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A toasted club, in the Builder's bind space. One material and one draw call, no texture. */
function club(): Mesh<BufferGeometry, MeshStandardMaterial> {
  const pieces: BufferGeometry[] = [];
  const ink = 0x151124;
  const brass = 0xffae35;
  const loaf = 0xffdda0;
  function add(g: BufferGeometry, tint: number, x: number, y: number, z: number, roll = 0) {
    g.rotateZ(roll).translate(x, y, z);
    const part = g.index ? g.toNonIndexed() : g;
    part.deleteAttribute('uv');
    const color = new Color(tint);
    const rgb = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    part.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    pieces.push(part);
  }
  function slab(profile: Shape, depth: number, bevel = 0.006) {
    return new ExtrudeGeometry(profile, {
      depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 5,
    }).translate(0, 0, -depth / 2);
  }
  // Two thick slices with an arched crown, visible crust and a soft centre.
  const toast = new Shape();
  toast.moveTo(-0.15, -0.149);
  toast.lineTo(0.15, -0.149);
  toast.quadraticCurveTo(0.179, -0.149, 0.179, -0.122);
  toast.lineTo(0.179, 0.077);
  toast.bezierCurveTo(0.24, 0.142, 0.14, 0.19, 0, 0.17);
  toast.bezierCurveTo(-0.14, 0.19, -0.24, 0.142, -0.179, 0.077);
  toast.lineTo(-0.179, -0.122);
  toast.quadraticCurveTo(-0.179, -0.149, -0.15, -0.149);
  for (const side of [-1, 1]) {
    add(slab(toast, 0.055, 0.012), 0xc36823, 0, 0, side * 0.122);
    add(slab(toast, 0.008).scale(0.95, 0.94, 1), loaf, 0, 0, side * 0.159);
  }
  const lettuce = new Shape();
  for (let i = 0; i <= 64; i++) {
    const a = i * Math.PI / 32;
    const r = 1 + 0.05 * Math.sin(13 * a);
    const x = 0.206 * Math.sign(Math.cos(a)) * Math.sqrt(Math.abs(Math.cos(a))) * r;
    const y = 0.152 * Math.sign(Math.sin(a)) * Math.sqrt(Math.abs(Math.sin(a))) * r;
    if (i) lettuce.lineTo(x, y);
    else lettuce.moveTo(x, y);
  }
  add(slab(lettuce, 0.033), 0x5daf31, 0, 0.008, -0.061);
  add(new BoxGeometry(0.386, 0.285, 0.046), 0xf05537, 0, 0, -0.017, -0.055);
  add(new BoxGeometry(0.384, 0.291, 0.028), 0xffba16, 0, 0.001, 0.02, 0.15);
  add(slab(lettuce, 0.035), 0xa3d838, 0, 0, 0.06, -0.05);
  // Gold-rimmed shades, glints and a crooked smile.
  const lens = new Shape();
  lens.moveTo(-0.074, 0.04);
  lens.lineTo(0.074, 0.04);
  lens.quadraticCurveTo(0.074, -0.057, 0.014, -0.057);
  lens.lineTo(-0.02, -0.057);
  lens.quadraticCurveTo(-0.074, -0.057, -0.074, 0.04);
  add(new BoxGeometry(0.378, 0.017, 0.019), ink, 0, 0.058, 0.178);
  for (const side of [-1, 1]) {
    const x = side * 0.086;
    add(slab(lens, 0.014), brass, x, 0.032, 0.18);
    add(slab(lens, 0.012, 0.004).scale(0.95, 0.92, 1), ink, x, 0.032, 0.193);
    for (const i of [0, 1]) {
      add(new BoxGeometry(0.009, 0.043 - i * 0.015, 0.002),
        0x89ebf8, x - 0.035 + i * 0.018, 0.035, 0.204, -0.6);
    }
    add(new BoxGeometry(0.014, 0.017, 0.316), ink, side * 0.194, 0.058, 0.032);
  }
  const grin = new Shape();
  grin.moveTo(-0.066, 0);
  grin.quadraticCurveTo(0, -0.023, 0.077, 0.019);
  grin.quadraticCurveTo(0.018, -0.082, -0.066, 0);
  add(slab(grin, 0.006, 0.002), ink, 0, -0.068, 0.172);
  add(slab(grin, 0.005, 0.001).scale(0.76, 0.49, 1), 0xfff4d6, 0.006, -0.069, 0.179);
  // A pimento olive on a cocktail pick, tilted clear of the name tag.
  add(new CylinderGeometry(0.004, 0.005, 0.18, 6), brass, 0.08, 0.178, 0, -0.48);
  add(new SphereGeometry(0.038, 10, 7).scale(1.12, 0.89, 1), 0x8ba62a, 0.1, 0.216, 0);
  add(new SphereGeometry(0.016, 8, 5), 0xe63818, 0.111, 0.217, 0.028);
  const face = new Mesh(mergeGeometries(pieces), new MeshStandardMaterial({
    vertexColors: true, roughness: 0.64,
  }));
  face.name = 'Napfather';
  face.castShadow = face.receiveShadow = true;
  return face;
}

/** Fit before the mixer starts. Return the attachment so the avatar can release it. */
export function fitNapfather(scene: Object3D): ReturnType<typeof club> | null {
  const head = scene.getObjectByName('Head');
  if (!head || !scene.getObjectByName('Builder_Wrap') || head.getObjectByName('Napfather')) return null;
  const face = club();
  face.position.set(0, 1.65, -0.042);
  // Bake the inverse bind transform into the geometry. The head joint carries the mask
  // through all clips, including the procedural look-at and talk animations.
  scene.add(face);
  head.attach(face);
  face.updateMatrix();
  face.geometry.applyMatrix4(face.matrix);
  face.position.set(0, 0, 0);
  face.quaternion.identity();
  face.scale.setScalar(1);
  for (const name of ['Builder_Glow_L', 'Builder_Glow_R', 'Builder_HoodVoid', 'Builder_Wrap']) {
    const mesh = scene.getObjectByName(name);
    if (mesh) mesh.visible = false;
  }
  return face;
}
