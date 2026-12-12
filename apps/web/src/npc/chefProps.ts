/** The charcoal apron, laurel sprig and turning espetada follow the corresponding bones
 * of the chef's rig. Each moving part is a single vertex-coloured draw. */
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Mesh,
  MeshStandardMaterial, SphereGeometry, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Only the polo occupies the lower left of this rig's atlas. Each actor owns its geometry. */
function fitChefShirt(actor: Object3D): void {
  actor.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)
      || mesh.material.name !== 'atlas:pax_dad' || mesh.geometry.hasAttribute('color')) return;
    const uv = mesh.geometry.getAttribute('uv');
    if (!uv) return;
    const colors = new Float32BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3);
    for (let i = 0; i < uv.count; i++) {
      // Linear factors from the baked blue (#2f6f8f) to the portrait's sage (#b5b37d).
      if (uv.getX(i) < 0.5 && uv.getY(i) > 0.5) colors.setXYZ(i, 16.26, 2.84, 0.747);
    }
    mesh.geometry.setAttribute('color', colors);
    mesh.material.vertexColors = true;
    mesh.material.needsUpdate = true;
  });
}

export function chefProps(actor: Object3D, head: Object3D, chest: Object3D, waist: Object3D) {
  fitChefShirt(actor);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const pieces: BufferGeometry[] = [];
  const meshes: Mesh[] = [];
  function add(geo: BufferGeometry, tint: number, x: number, y: number, z: number): void {
    const count = geo.attributes.position.count;
    const colors = new Float32Array(3 * count);
    const colour = new Color(tint);
    for (let i = 0; i < count; i++) colour.toArray(colors, 3 * i);
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    pieces.push(geo.translate(x, y, z));
  }
  function mount(parent: Object3D, name: string): Mesh {
    const mesh = new Mesh(mergeGeometries(pieces), material);
    mesh.name = 'chef-' + name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (const piece of pieces) piece.dispose();
    pieces.length = 0;
    meshes.push(mesh);
    parent.add(mesh);
    return mesh;
  }
  const charcoal = 0x363743;
  // A curved bib, cotton straps and brass rivets.
  add(new CylinderGeometry(0.215, 0.215, 0.34, 12, 1, true, -0.79, 1.58)
    .scale(1, 1, 0.87), charcoal, 0, 0.023, 0.05);
  for (const s of [-1, 1]) {
    add(new BoxGeometry(0.027, 0.16, 0.012).rotateX(-0.42), charcoal, s * 0.098, 0.23, 0.194);
    add(new BoxGeometry(0.027, 0.012, 0.12), charcoal, s * 0.098, 0.301, 0.103);
    add(new BoxGeometry(0.027, 0.012, 0.12).rotateX(-0.86), charcoal, s * 0.098, 0.258, 0.007);
    add(new SphereGeometry(0.01, 6, 4), 0xdca252, s * 0.098, 0.17, 0.221);
  }
  mount(chest, 'bib');
  add(new CylinderGeometry(0.214, 0.261, 0.49, 12, 1, true, -1.18, 2.36)
    .scale(1, 1, 0.9).rotateX(-0.16), charcoal, 0, -0.19, 0.047);
  add(new BoxGeometry(0.19, 0.014, 0.014), 0xa57950, 0, -0.095, 0.251);
  mount(waist, 'apron');
  // Little bay leaves behind one ear, as in the crew portrait.
  for (let i = 0; i < 5; ++i) {
    add(new SphereGeometry(1, 6, 4).scale(0.012, 0.037, 0.008).rotateZ(0.34 + 0.25 * i),
      i % 2 ? 0x8eac3d : 0x4a7625, -0.098, 0.108 - i * 0.011, 0.025 - i * 0.01);
  }
  mount(head, 'laurel');
  add(new CylinderGeometry(0.009, 0.017, 1.46, 7).rotateX(Math.PI / 2), 0x9b6b37, 0, 0, 0.62);
  add(new CylinderGeometry(0.028, 0.028, 0.21, 8).rotateX(Math.PI / 2), 0x623316, 0, 0, 0.014);
  for (let i = 0; i < 6; ++i) {
    const z = 0.61 + i * 0.124;
    add(new BoxGeometry(0.091, 0.08, 0.109).rotateZ(i * 1.15).rotateY(0.13 * Math.sin(i)),
      i % 2 === 0 ? 0x9e4320 : 0x7e3120, 0, 0, z);
    add(new BoxGeometry(0.067, 0.021, 0.099).rotateZ(i * 1.15), 0xde9250,
      -Math.sin(i * 1.15) * 0.04, Math.cos(i * 1.15) * 0.04, z);
  }
  const skewer = mount(actor, 'skewer');
  return {
    skewer,
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      material.dispose();
    },
  };
}
