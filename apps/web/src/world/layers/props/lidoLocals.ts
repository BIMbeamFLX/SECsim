import { BufferGeometry, Float32BufferAttribute, Mesh, type MeshStandardMaterial } from 'three';
import { MeshBuilder, type V3 } from '../landmarks/geometry';

/** The two Lido locals are authored in their story poses, facing local +Z. */
export function lidoLocal(mother: boolean, material: MeshStandardMaterial): Mesh {
  const b = new MeshBuilder();
  const skin = mother ? 0xbe957d : 0xc7ac93;
  const hair = mother ? 0xacaaa1 : 0x433e39;
  const shirt = mother ? 0x476e65 : 0x34383a;
  const trousers = mother ? 0x48484d : 0x4e5359;
  const hip = mother ? 0.6 : 0.93;
  const top = hip + 0.49;
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    b.ball('paint', x, y, z, w, h, d, c);
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    b.aabox('paint', x - w / 2, y - h / 2, z - d / 2, w, h, d, c);
  }
  // Tapered eight-sided limbs have a shoulder, knee and ankle silhouette at any angle.
  function limb(a: V3, e: V3, r: number, end: number, color: number) {
    const ax = e[0] - a[0],
      ay = e[1] - a[1],
      az = e[2] - a[2],
      l = Math.hypot(ax, ay, az);
    const v = Math.hypot(ay, az);
    const u: V3 = [0, az / v, -ay / v],
      t: V3 = [-v / l, (ax * ay) / (v * l), (ax * az) / (v * l)];
    const ring = (p: V3, angle: number, radius: number): V3 => [
      p[0] + radius * (u[0] * Math.cos(angle) + t[0] * Math.sin(angle)),
      p[1] + radius * (u[1] * Math.cos(angle) + t[1] * Math.sin(angle)),
      p[2] + radius * (u[2] * Math.cos(angle) + t[2] * Math.sin(angle)),
    ];
    for (let i = 0; i < 8; i++) {
      const phi = (i * Math.PI) / 4,
        next = ((i + 1) * Math.PI) / 4;
      b.facingOut(
        'paint',
        [ring(a, phi, r), ring(a, next, r), ring(e, next, end), ring(e, phi, end)],
        [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2],
        color,
      );
    }
  }
  for (const side of [-1, 1]) {
    const knee: V3 = [side * 0.14, mother ? 0.49 : 0.49, mother ? 0.32 : 0.04];
    const foot: V3 = [side * 0.15, 0.09, mother ? 0.29 : side * 0.055];
    limb([side * 0.125, hip, 0], knee, 0.105, 0.083, trousers);
    limb(knee, foot, 0.084, 0.061, trousers);
    oval(foot[0], 0.07, foot[2] + 0.06, 0.081, 0.066, 0.15, 0x36332e);
    const elbow: V3 = [side * 0.245, top - 0.25, 0.067];
    limb([side * 0.178, top - 0.035, 0], elbow, 0.089, 0.07, shirt);
    limb(elbow, [side * 0.116, top - 0.22, 0.24], 0.066, 0.048, mother ? skin : shirt);
    oval(side * 0.104, top - 0.22, 0.25, 0.048, 0.057, 0.052, skin);
  }
  oval(0, hip + 0.11, -0.008, 0.203, 0.208, 0.136, shirt);
  oval(0, top - 0.16, -0.01, 0.221, 0.238, 0.147, shirt);
  if (mother) {
    for (let i = 0; i < 18; i++) {
      const x = ((i % 5) - 2) * 0.062 + (i % 2) * 0.012,
        y = top - 0.075 - Math.floor(i / 5) * 0.095;
      const z = 0.118 - 0.065 * (Math.abs(x) / 0.145) ** 2;
      oval(x, y, z, 0.014, 0.015, 0.011, i % 3 ? 0xcbac84 : 0xdbb0a3);
    }
  } else {
    oval(0, top - 0.01, -0.06, 0.165, 0.095, 0.13, shirt);
    for (const side of [-1, 1])
      oval(side * 0.105, top - 0.073, 0.105, 0.053, 0.067, 0.025, 0x252429);
    box(0, top - 0.113, 0.141, 0.013, 0.169, 0.011, 0x837f75);
  }
  oval(0, top + 0.005, 0, 0.067, 0.091, 0.071, skin);
  const face = top + 0.16;
  oval(0, face, 0, 0.115, 0.151, 0.109, skin);
  for (const side of [-1, 1]) {
    oval(side * 0.046, face + 0.01, 0.098, 0.017, 0.007, 0.005, 0x382e29);
    box(side * 0.046, face + 0.034, 0.094, 0.039, 0.007, 0.007, hair);
    oval(side * 0.108, face - 0.002, -0.002, 0.019, 0.034, 0.021, skin);
  }
  oval(0, face - 0.012, 0.107, 0.02, 0.028, 0.018, skin);
  box(0, face - 0.06, 0.093, 0.043, 0.006, 0.005, 0x865d52);
  oval(0, face + 0.098, -0.017, 0.119, 0.078, 0.115, hair);
  if (mother) {
    oval(0, face + 0.083, -0.115, 0.073, 0.064, 0.069, hair);
    for (const side of [-1, 1]) {
      const cx = side * 0.052;
      for (const dy of [-0.022, 0.023])
        box(cx, face + 0.01 + dy, 0.114, 0.077, 0.005, 0.005, 0x433d38);
      for (const dx of [-0.038, 0.038])
        box(cx + dx, face + 0.01, 0.114, 0.005, 0.044, 0.005, 0x433d38);
    }
    box(0, face + 0.021, 0.114, 0.028, 0.005, 0.005, 0x433d38);
  } else {
    for (const side of [-1, 1]) oval(side * 0.086, face + 0.075, 0.035, 0.034, 0.046, 0.065, hair);
  }
  const w = mother ? 0.081 : 0.225,
    h = mother ? 0.142 : 0.159;
  box(0, top - 0.195, 0.247, w, h, 0.016, 0x29292b);
  box(0, top - 0.19, 0.257, w - 0.011, h - 0.018, 0.004, mother ? 0xaba9a2 : 0x7c8790);
  const arrays = b.arrays('paint');
  const geometry = new BufferGeometry();
  for (const [name, values] of [
    ['position', arrays.positions],
    ['normal', arrays.normals],
    ['color', arrays.colors],
  ] as const)
    geometry.setAttribute(name, new Float32BufferAttribute(values, 3));
  const model = new Mesh(geometry, material);
  model.name = mother ? 'relay-operators-mother' : 'relay-operator';
  model.castShadow = true;
  model.receiveShadow = true;
  return model;
}
