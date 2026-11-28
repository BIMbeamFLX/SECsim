import { Group, Mesh, MeshStandardMaterial } from 'three';
import { ocean } from './atmosphere';
import { Kit } from './kit';
import { fishingBoat, quay } from './props';
import type { ExpeditionSite } from './types';

const tide = -1.18;
function basin(world: Group) {
  const k = new Kit(world);
  quay(k, 7.6, 26);
  ocean(world, tide);
  for (const [i, c] of [0x487887, 0xb4a36c, 0x715a65, 0x815143].entries())
    fishingBoat(k, 9.2 + i * 2.6, -16 + i * 2, tide + 0.12, c);
  // Basalt waterfront and the stacked limewashed fishing houses beyond it.
  k.box(0, -1.8, -36, 115, 6, 8, 0x585958);
  for (let i = 0; i < 12; i++) {
    const x = -42 + i * 7.1,
      z = -40 - (i % 3) * 2.4,
      w = 5.2 + (i % 4) * 0.43,
      h = 3.1 + (i % 3) * 1.2;
    k.box(x, 1 + h / 2, z, w, h, 4.6, i % 3 === 0 ? 0xd2c09a : 0xd5d1bf);
    for (const sign of [-1, 1])
      k.box(x + w * 0.25 * sign, h + 1.3, z, w * 0.56, 0.21, 5, 0x94634d).rotation.z = -sign * 0.29;
    for (const offset of [-1, 1])
      k.box(x + offset, h * 0.74 + 1, z + 2.35, 0.68, 0.8, 0.1, 0x526b68);
  }
  const glow = k.ellipsoid(6.8, tide + 0.034, -10, 0.22, 0.032, 0.25, 0x42769a);
  glow.name = 'submerged-glow';
  glow.material.transparent = true;
  glow.material.depthWrite = false;
  glow.material.emissive.setHex(0x315d7f);
  return k;
}

function replacement(k: Kit) {
  const x = 2.96,
    z = -8;
  k.box(x, 0.39, z, 1.04, 0.78, 0.68, 0x927c64);
  k.box(x, 0.79, z, 1.07, 0.045, 0.7, 0x45484a);
  const lid = k.box(x, 0.84, z, 1.08, 0.09, 0.72, 0x917d67);
  lid.name = 'case-lid';
  for (const side of [-1, 1]) {
    k.box(x + side * 0.35, 0.39, z + 0.347, 0.05, 0.77, 0.025, 0x625c52);
    k.box(x + side * 0.35, 0.76, z + 0.373, 0.074, 0.104, 0.034, 0x9d9786);
  }
  const contents = new Group();
  contents.name = 'case-contents';
  contents.visible = false;
  k.world.add(contents);
  const inside = new Kit(contents);
  const handset = inside.box(x - 0.23, 0.827, z + 0.04, 0.145, 0.026, 0.29, 0x252a2a);
  handset.name = 'replacement-phone';
  inside.box(x - 0.23, 0.842, z + 0.04, 0.13, 0.009, 0.24, 0x968979);
  inside.box(x + 0.18, 0.85, z, 0.18, 0.07, 0.23, 0x676f6c);
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      inside.beam(
        [x + 0.18, 0.86, z],
        [x + 0.18 + side * 0.1, 0.88, z + end * 0.14],
        0.017,
        0x6a6e68,
      );
      inside.box(x + 0.18 + side * 0.1, 0.894, z + end * 0.14, 0.036, 0.018, 0.11, 0x4b4f4f);
    }
}

export const phoneThrow: ExpeditionSite = {
  id: 'handset-basin',
  title: 'Câmara de Lobos · The harbour basin',
  detail: 'The rematch is still waiting for the eighty-gigabyte update.',
  spawn: [0, 8],
  bounds: [-2.6, 2.35, -10, 9],
  sky: 0x66748a,
  stops: [
    { x: 1.8, z: 1, label: 'Refuse the seed request', result: 'Great decision! 🙂' },
    {
      x: 1.6,
      z: -3,
      label: 'Throw the SicherPhone',
      result: '',
      activate(world) {
        world.userData.telephoneThrown = world.userData.elapsed ?? 0;
      },
    },
    {
      x: 1.8,
      z: -8.1,
      label: 'Open Rudi’s box',
      result: 'GrapheneOS. A folded drone beside it. Rudi: “Hold what you hold.”',
      ready(world) {
        return (world.userData.elapsed ?? 0) - (world.userData.telephoneThrown ?? Infinity) >= 5;
      },
      activate(world) {
        world.getObjectByName('case-contents')!.visible = true;
        const lid = world.getObjectByName('case-lid');
        if (lid) {
          lid.position.y = 1.12;
          lid.position.z -= 0.34;
          lid.rotation.x = -1.37;
        }
      },
    },
  ],
  build(world) {
    const k = basin(world),
      p = new Group(),
      c = new Kit(p);
    p.name = 'sicherphone';
    p.position.set(2.8, 0.96, -3.8);
    p.rotation.x = -0.5;
    world.add(p);
    c.box(0, 0, 0, 0.18, 0.34, 0.045, 0xbca66a);
    const display = c.box(0, 0, 0.026, 0.15, 0.28, 0.012, 0x678fae);
    display.material.emissive.setHex(0x466b87);
    // The rim-mounted phone starts above a mooring bollard before the throw.
    k.pole(2.8, 0.42, -3.8, 0.21, 0.84, 0x565956);
    replacement(k);
    world.getObjectByName('submerged-glow')!.visible = false;
  },
  update(world, time, reduced) {
    const start = world.userData.telephoneThrown;
    if (start === undefined) return;
    const t = time - start,
      fly = Math.min(1, t / 1.2);
    const phone = world.getObjectByName('sicherphone')!;
    phone.position.set(
      2.8 + 4 * fly,
      0.96 + 2.7 * Math.sin(fly * Math.PI) + (tide - 0.96) * fly - 0.4 * Math.max(0, t - 1.2),
      -3.8 - 6.2 * fly,
    );
    if (!reduced) phone.rotation.z = fly * 3.9;
    phone.visible = t < 2;
    const glow = world.getObjectByName('submerged-glow') as Mesh;
    glow.visible = t >= 1.2 && t < 3;
    (glow.material as MeshStandardMaterial).opacity = Math.max(0, 1 - (t - 1.2) / 1.8);
  },
};

export const basinEcho: ExpeditionSite = {
  id: 'harbour-echo',
  title: 'Câmara de Lobos · One unread message',
  detail: 'At the old mooring, something blue is still lit below the water.',
  optional: true,
  spawn: [0, 5],
  bounds: [-2.5, 2.3, -11, 7],
  sky: 0x3b4b60,
  night: true,
  stops: [{ x: 2.2, z: -7.2, label: 'Look into the basin', result: 'You have 1 unread message.' }],
  build(world) {
    basin(world);
  },
  update(world, time, reduced) {
    const glow = world.getObjectByName('submerged-glow') as Mesh;
    (glow.material as MeshStandardMaterial).opacity = reduced
      ? 0.58
      : 0.5 + 0.24 * Math.cos(time * Math.PI * 0.5);
  },
};
