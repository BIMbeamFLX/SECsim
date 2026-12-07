import { CanvasTexture, Group, SRGBColorSpace } from 'three';
import { Kit } from './kit';

const steel = 0x586573,
  rubber = 0x262829,
  basalt = 0x414247;

/** Field versions keep a silhouette even if the optional vehicle kit is offline. */
export function bailoutYacht(world: Group) {
  const hull = new Group(),
    k = new Kit(hull);
  hull.name = 'bank-yacht';
  hull.position.set(-47, 0, -370);
  hull.rotation.y = Math.PI / 2.7;
  world.add(hull);
  k.ellipsoid(0, 0.42, 0, 3.0, 1.65, 14.7, 0xd9ddd7);
  k.box(0, 2.45, -0.9, 4.75, 1.85, 11.2, 0x7e969d);
  k.box(0, 3.5, -0.85, 5.7, 0.34, 12.6, 0xdce0da);
  k.box(0, 4.15, -0.3, 3.7, 1.05, 6.8, 0xafb5ad);
  const banner = new Kit(world).box(-45, 3.4, -366.6, 10.4, 1.85, 0.11, 0xe1dac1);
  banner.name = 'bailout-banner';
  banner.rotation.y = Math.PI / 8;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    if (c) {
      c.fillStyle = '#ded6bd';
      c.fillRect(0, 0, 768, 128);
      c.textAlign = 'center';
      c.fillStyle = '#243236';
      c.font = 'bold 60px sans-serif';
      c.fillText('BAILOUT: RECEIVED', 384, 85, 725);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      banner.material.map = map;
    }
  }
}

/** Guyed field mast with a weather case, dipole and two independent feed lines. */
export function mast(k: Kit, x: number, z: number, height: number, fixedGuys = true) {
  k.pole(x, height / 2, z, 0.11, height, steel);
  k.beam([x - 0.95, height, z], [x + 0.95, height, z], 0.045, steel);
  k.box(x + 0.25, 0.62, z, 0.5, 0.8, 0.35, 0x767968);
  for (const direction of [-1, 1]) {
    if (fixedGuys)
      k.beam([x, height * 0.72, z], [x + direction * 1.3, 0, z - 1.8], 0.016, 0x899397);
    k.beam([x + direction * 0.2, 0.8, z], [x + direction * 0.1, height - 0.16, z], 0.024, rubber);
  }
}

/** Fixed marinised monitor, hose coil, pivot and a silver nozzle. */
export function deckHose(k: Kit, x: number, z: number) {
  k.pole(x, 0.36, z, 0.34, 0.72, steel);
  k.pole(x, 0.78, z, 0.24, 0.16, 0xabbaaa);
  k.beam([x, 0.82, z], [x + 0.62, 1.28, z - 0.22], 0.13, 0x777e75);
  k.beam([x + 0.57, 1.24, z - 0.2], [x + 0.86, 1.42, z - 0.3], 0.09, 0xb8b8ab);
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        b = ((i + 1) * Math.PI) / 6;
      k.beam(
        [x + 1 + 0.48 * Math.cos(a), 0.07 + n * 0.095, z + 0.48 * Math.sin(a)],
        [x + 1 + 0.48 * Math.cos(b), 0.07 + n * 0.095, z + 0.48 * Math.sin(b)],
        0.054,
        rubber,
      );
    }
  }
}

export function jetSki(parent: Group) {
  const model = new Group(),
    k = new Kit(model);
  model.name = 'jet-ski';
  k.ellipsoid(0, 0.18, 0, 0.59, 0.29, 1.48, 0xd4d4c5);
  k.ellipsoid(0, 0.35, -0.1, 0.49, 0.24, 1.22, 0x335c68);
  k.ellipsoid(0, 0.56, 0.24, 0.31, 0.21, 0.68, rubber);
  k.box(0, 0.63, -0.64, 0.36, 0.44, 0.4, 0x263b43).rotation.x = -0.25;
  k.beam([-0.35, 0.86, -0.59], [0.35, 0.86, -0.59], 0.055, rubber);
  parent.add(model);
  return model;
}

export function submarine(parent: Group) {
  const g = new Group(),
    k = new Kit(g);
  g.name = 'submarine';
  k.ellipsoid(0, 0, 0, 7.6, 1.6, 1.7, 0x4f5756);
  k.box(0.5, 1.6, 0, 2.6, 1.75, 1.25, 0x515c59);
  k.ellipsoid(0.5, 2.5, 0, 1.32, 0.18, 0.65, 0x69716c);
  k.pole(-0.2, 3.08, 0, 0.12, 1.12, 0x818983);
  k.beam([-0.2, 3.6, 0], [0.1, 3.6, 0], 0.13, 0x899089);
  k.pole(1.2, 2.82, 0, 0.34, 0.32, 0x2b3332);
  for (const x of [-3.9, -2.9, 3.1, 4.1]) k.ellipsoid(x, 0.64, 1.32, 0.13, 0.14, 0.09, 0x182326);
  k.box(-6.4, 0.22, 0, 1.55, 0.15, 3.5, 0x434b4b);
  k.box(-6.7, 0.75, 0, 1.14, 1.9, 0.19, 0x474f4e);
  parent.add(g);
  return g;
}

export function balloon(k: Kit, x: number, z: number, test: boolean) {
  const hull = test ? 0xd4c8a2 : 0x9686a8;
  k.ellipsoid(x, 7.1, z, 2.7, 3.4, 2.7, hull);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    k.beam([x + dx * 1.6, 4.55, z + dz * 1.6], [x + dx * 0.54, 1.05, z + dz * 0.54], 0.027, rubber);
  }
  k.box(x, 0.55, z, 1.15, 1.05, 1.05, 0x997144);
  k.box(x, 1.02, z, 1.22, 0.13, 1.13, 0x675137);
}

export function solarCat(k: Kit, x: number, z: number) {
  k.box(x, 0.78, z, 1.5, 1.5, 0.72, basalt);
  k.box(x - 0.65, 1.64, z - 0.06, 1.18, 0.11, 0.9, 0x293c52).rotation.z = 0.14;
  k.box(x + 0.35, 1.7, z, 0.72, 0.35, 0.54, 0x797e71);
  k.ellipsoid(x + 0.34, 1.99, z, 0.35, 0.17, 0.21, 0x78776c);
  k.ellipsoid(x + 0.57, 2.06, z + 0.09, 0.15, 0.14, 0.15, 0x888679);
  k.ellipsoid(x + 0.5, 2.2, z + 0.08, 0.05, 0.09, 0.045, 0x5e6058);
  k.ellipsoid(x + 0.65, 2.18, z + 0.08, 0.05, 0.055, 0.045, 0x5e6058);
  k.box(x - 0.1, 1.535, z + 0.29, 0.12, 0.025, 0.22, 0x171b1e);
  k.beam([x - 0.1, 1.55, z + 0.18], [x + 0.08, 1.66, z + 0.2], 0.012, 0xc0bcae);
}

export function quay(k: Kit, width: number, length: number) {
  k.paving(k.box(0, -0.9, 0, width, 1.8, length, basalt), 'cobble_basalt', 2.6);
  for (let z = -length / 2 + 2; z < length / 2; z += 4) {
    k.pole(-width / 2 + 0.65, 0.25, z, 0.15, 0.5, 0x333838);
    k.pole(-width / 2 + 0.65, 0.5, z, 0.22, 0.11, 0x555958);
    k.box(width / 2 - 0.5, 0.014, z, 0.14, 0.026, 2.6, 0xadaca0);
  }
}

/** Small fishing boat with an open cockpit and a bright gunwale. */
export function fishingBoat(k: Kit, x: number, z: number, y: number, color: number) {
  k.ellipsoid(x, y, z, 0.92, 0.48, 3.0, color);
  k.ellipsoid(x, y + 0.28, z, 0.79, 0.26, 2.6, 0xc5b6a0);
  k.ellipsoid(x, y + 0.36, z, 0.64, 0.22, 2.35, 0x57554b);
  for (const dz of [-0.9, 0.5]) k.box(x, y + 0.58, z + dz, 1.29, 0.1, 0.26, 0xaf9475);
}
