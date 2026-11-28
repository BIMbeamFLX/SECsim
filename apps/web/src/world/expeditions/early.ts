import { Kit } from './kit';
import { lidoWaterfight } from './waterfrontGames';
import { readStored, writeStored } from '../../collectibles/store';
import { mountRosterFigure } from '../../npc/rosterFigures';
import type { ExpeditionSite } from './types';
import { fishingVillage, levadaTrail, monteChurch } from './earlyScenery';
import { ocean } from './atmosphere';

const BASALT = 0x464449;
const EARTH = 0x795b42;
const WATER = 0x448e96;
const WICKER = 0xb78955;

/** Stepped retaining walls outside the walkable lane, with crops following each contour. */
function terraces(k: Kit) {
  k.box(0, -0.18, 0, 16, 0.36, 25, 0x928571);
  for (let i = 0; i < 4; i++) {
    const x = -5 - 3.5 * i,
      top = 0.8 + 0.95 * i;
    k.box(x, top / 2 - 0.1, 0, 3.6, top, 27, BASALT);
    k.box(x, top, 0, 3.55, 0.18, 27, EARTH);
    for (let j = 0; j < 7; j++) {
      k.ellipsoid(x, top + 0.4, -11 + j * 3.5, 0.86, 0.53, 1.2, j % 2 ? 0x56663d : 0x486248);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.cos(i * 1.4) * 24;
    k.ellipsoid(x, -1, -32 - i * 2.7, 12, 5 + (i % 4), 8, i % 2 ? 0x647760 : 0x51665a);
  }
}

const levada: ExpeditionSite = {
  id: 'monte-levada',
  title: 'Monte · Levada walk',
  detail: 'Follow the water to the wooden gate.',
  sky: 0xb2c4bc,
  bounds: [-2, 2, -8, 9],
  spawn: [0, 8],
  build(world) {
    const k = new Kit(world);
    terraces(k);
    levadaTrail(k);
    for (const x of [-3.15, -2.14]) k.box(x, 0.24, 0, 0.18, 0.5, 24, BASALT);
    k.box(-2.64, 0.18, 3.9, 0.84, 0.09, 16.2, WATER);
    k.box(-2.64, 0.07, -8.1, 0.84, 0.08, 7.8, 0x554d43);
    const flow = k.box(-2.64, 0.17, -8.1, 0.84, 0.08, 7.8, WATER);
    flow.name = 'lower-channel';
    flow.visible = false;
    for (const x of [-3.1, -2.18]) k.box(x, 0.63, -4.2, 0.12, 1.25, 0.16, 0x745035);
    const gate = k.box(-2.64, 0.42, -4.2, 0.91, 0.65, 0.11, 0x966a45);
    gate.name = 'sluice';
    k.beam([-3.19, 1.04, -4.2], [-2.1, 1.04, -4.2], 0.065, 0x49474a);
  },
  stops: [
    {
      x: -1.5,
      z: -4.2,
      label: 'Lift the sluice',
      result: 'Water reaches the lower terrace.',
      activate(world) {
        const gate = world.getObjectByName('sluice'),
          flow = world.getObjectByName('lower-channel');
        if (gate) gate.position.y = 0.94;
        if (flow) flow.visible = true;
      },
    },
  ],
};

const fishingHarbour: ExpeditionSite = {
  id: 'camara-de-lobos',
  title: 'Câmara de Lobos · Fishing harbour',
  detail: 'Walk along the black-stone quay to the fishing boats.',
  sky: 0xffcdad,
  bounds: [-2.4, 2.4, -8, 8],
  spawn: [0, 7],
  build(world) {
    const k = new Kit(world);
    k.box(0, -0.26, 0, 6, 0.52, 24, BASALT);
    ocean(world, -0.62);
    fishingVillage(k);
    for (let i = 0; i < 5; i++) {
      const z = i * 4.5 - 9;
      const paint = [0x315b78, 0xab503c, 0x3d7766, 0xc69545, 0x49919c][i];
      k.ellipsoid(-6.1, -0.4, z, 1.12, 0.5, 1.96, paint);
      k.ellipsoid(-6.1, -0.12, z, 0.89, 0.24, 1.67, 0xf0ddab);
      for (const dz of [-0.63, 0.46]) k.box(-6.1, 0.11, z + dz, 1.5, 0.08, 0.23, 0x815939);
      k.pole(-2.77, 0.3, z, 0.15, 0.58, 0x36383b);
      k.beam([-2.77, 0.4, z], [-6.1, -0.14, z + 1.78], 0.023, 0xbaa27d);
      k.box(6.3, 1.55, z, 4.8, 3.1, 4.1, i % 2 ? 0xddd2af : 0xdfbc98);
      for (const side of [-1, 1]) {
        k.box(6.3 + side * 1.27, 3.55, z, 2.76, 0.18, 4.35, 0xa74e37).rotation.z = -side * 0.32;
      }
      k.box(3.88, 1, z, 0.08, 2, 0.88, paint);
    }
  },
  stops: [
    {
      x: -2,
      z: -6,
      label: 'Walk to the moorings',
      result: 'The fishing boats pull gently against their lines.',
    },
  ],
};

const farm: ExpeditionSite = {
  id: 'irrigation-workshop',
  title: 'Funchal terraces · Farmer’s workshop',
  detail: 'Trace the irrigation pipe from the beds to the controller.',
  sky: 0xc3d1c2,
  bounds: [-2, 2, -8, 8],
  spawn: [0, 7],
  build(world) {
    const k = new Kit(world);
    terraces(k);
    k.box(4.9, 1.24, -4.9, 5, 2.5, 0.24, 0xe1d0ab);
    mountRosterFigure(world, { id: 'farmer', x: 2.85, y: 0, z: -2.4, yaw: -0.65, heightM: 1.77 });
    k.box(5, 2.59, -3.9, 5.5, 0.16, 2.6, 0x996950).rotation.x = 0.09;
    k.box(3.38, 1.15, -4.58, 1.08, 0.86, 0.34, 0x393c38);
    const toolColours = [0x9f9b91, 0x4d6266, 0x8a5838, 0x5a5549];
    for (let i = 0; i < 4; i++) {
      const x = 3.12 + (i % 2) * 0.51,
        y = 0.95 + Math.floor(i / 2) * 0.41;
      k.box(x, y, -4.399, 0.45, 0.35, 0.015, 0x495c46);
      for (let pin = 0; pin < 3; pin++)
        k.box(x - 0.12 + pin * 0.11, y, -4.38, 0.045, 0.12, 0.02, toolColours[i]);
      const panel = k.box(x, y, -4.35, 0.47, 0.36, 0.035, 0xbab5a5);
      panel.name = 'controller-panel-' + i;
      const fastener = k.ellipsoid(x + 0.16, y + 0.12, -4.32, 0.016, 0.016, 0.009, toolColours[i]);
      fastener.name = 'fastener-' + i;
    }
    k.beam([3.4, 0.08, -4.66], [3.4, 0.91, -4.66], 0.07, 0x4b504a);
    k.beam([3.4, 0.08, -4.66], [-3.3, 0.08, -4.66], 0.07, 0x4b504a);
    k.box(-2.82, 0.07, -1.6, 0.55, 0.1, 6.2, EARTH);
    const wet = k.box(-2.82, 0.13, -1.6, 0.42, 0.025, 6.2, WATER);
    wet.name = 'irrigated-bed';
    wet.visible = false;
    const seed = k.ellipsoid(2.9, 0.93, -4.05, 0.064, 0.038, 0.046, 0xdab97b);
    seed.name = 'farmer-seed';
    seed.visible = false;
    k.box(4.6, 0.5, 3, 1.6, 0.68, 2.3, 0x627651);
    k.box(4.6, 1.07, 2.5, 1.02, 0.48, 1.24, 0x99794c);
    k.box(4.6, 1.05, 3.9, 0.7, 0.23, 0.6, 0x3d3938);
    for (const dx of [-0.85, 0.85])
      for (const dz of [-0.85, 0.85]) {
        const tyre = k.pole(4.6 + dx, 0.52, 3 + dz, 0.53, 0.28, 0x302f32);
        tyre.rotation.z = Math.PI / 2;
      }
  },
  stops: [
    'Lift the latch',
    'Undo the hex bolt',
    'Loosen the rusted screw',
    'Turn the last catch',
  ].map((label, i) => ({
    x: 1.8,
    z: -3.4,
    label,
    result:
      i === 3
        ? 'Water returns to the terrace. Farmer leaves you a seed.'
        : 'Another section of the board is exposed.',
    activate(world) {
      for (const prefix of ['controller-panel-', 'fastener-']) {
        const part = world.getObjectByName(prefix + i);
        if (part) part.visible = false;
      }
      if (i === 3) {
        if (readStored('secsim.farmer.seed') !== 'planted')
          writeStored('secsim.farmer.seed', 'carried');
        for (const id of ['irrigated-bed', 'farmer-seed']) {
          const part = world.getObjectByName(id);
          if (part) part.visible = true;
        }
      }
    },
  })),
};

const rooftop: ExpeditionSite = {
  id: 'cowork-roof',
  title: 'Cowork · First rooftop node',
  detail: 'Carry the radio from the stair door to the roof bracket.',
  sky: 0xc6d8e0,
  spawn: [0, 4],
  bounds: [-3, 3, -4, 5],
  build(world) {
    const k = new Kit(world);
    k.box(0, -4, 0, 9, 8, 13, 0xcdad90);
    k.box(0, -0.08, 0, 9.2, 0.16, 13.2, 0xbda889);
    for (const x of [-4.4, 4.4]) k.box(x, 0.4, 0, 0.22, 0.8, 13.1, 0xd7c4ab);
    for (const z of [-6.4, 6.4]) k.box(0, 0.4, z, 9, 0.8, 0.22, 0xd7c4ab);
    k.box(-1.8, 1.1, 6.1, 2.3, 2.2, 1.7, 0xc1a18a);
    k.box(-1.8, 0.96, 5.22, 0.95, 1.92, 0.12, 0x557168);
    k.box(-1.8, 2.3, 6.1, 2.55, 0.22, 1.9, 0x9c5542);
    k.box(3.8, 0.53, -4, 0.42, 1.06, 0.54, 0x686766);
    const node = k.box(-2.6, 0.18, 4.9, 0.38, 0.36, 0.2, 0x58594e);
    node.name = 'portable-node';
    const whip = k.pole(-2.75, 0.69, 4.9, 0.018, 0.72, 0x444446);
    whip.name = 'portable-whip';
    // Roof ridges sit below eye level. The sea stays visible between the chimneys.
    k.box(0, -9, -48, 160, 0.18, 85, 0x547f96);
    for (let i = 0; i < 12; i++) {
      const x = (i % 6) * 6 - 15,
        z = -13 - Math.floor(i / 6) * 8;
      const y = -3 + (i % 3) * 0.55;
      k.box(x, y - 2, z, 4.8, 4, 5.3, 0xdbbca5);
      for (const s of [-1, 1])
        k.box(x + s * 1.26, y + 0.41, z, 2.72, 0.18, 5.56, 0xa65340).rotation.z = -s * 0.32;
      k.box(x + 1.1, y + 0.96, z - 0.8, 0.4, 0.92, 0.52, 0xe4d4c0);
    }
  },
  stops: [
    {
      x: -1.9,
      z: 4.3,
      label: 'Pick up the radio',
      result: 'The roof bracket is at the far corner.',
      activate(world) {
        for (const id of ['portable-node', 'portable-whip']) {
          const p = world.getObjectByName(id);
          if (p) p.visible = false;
        }
      },
    },
    {
      x: 2.6,
      z: -3.9,
      label: 'Seat the node in its bracket',
      result: 'The courtyard has a rooftop relay.',
      activate(world) {
        const box = world.getObjectByName('portable-node'),
          whip = world.getObjectByName('portable-whip');
        if (box) {
          box.position.set(3.8, 1.24, -4);
          box.visible = true;
        }
        if (whip) {
          whip.position.set(3.65, 1.75, -4);
          whip.visible = true;
        }
      },
    },
  ],
};

const sled: ExpeditionSite = {
  id: 'monte-sled',
  title: 'Monte · Carros de cesto',
  detail: 'Find the wicker sled at the head of the lane.',
  sky: 0xacc7d1,
  bounds: [-2, 2, -8, 8],
  spawn: [0, 7],
  build(world) {
    const k = new Kit(world);
    terraces(k);
    monteChurch(k);
    for (const x of [-3.1, 4.9]) k.box(x, 0.42, -2, 0.35, 0.84, 19, BASALT);
    const x = 3.45,
      z = -4;
    for (const dx of [-0.54, 0.54])
      k.beam([x + dx, 0.12, z - 1.15], [x + dx, 0.12, z + 1.3], 0.09, 0x77513a);
    k.box(x, 0.3, z, 1.45, 0.22, 1.8, WICKER);
    k.box(x, 0.48, z + 0.45, 1.35, 0.25, 0.62, 0x704139);
    for (let row = 0; row < 8; row++) {
      const y = 0.39 + row * 0.077,
        r = 0.65 + row * 0.014;
      const tint = row % 2 ? WICKER : 0xc1a276;
      for (const side of [-1, 1])
        k.beam([x + side * r, y, z - 0.83 + row * 0.022], [x + side * r, y, z + 0.85], 0.044, tint);
      k.beam([x - r, y, z + 0.85], [x + r, y, z + 0.85], 0.044, tint);
    }
  },
  stops: [
    {
      x: 1.8,
      z: -4,
      label: 'Inspect the runners',
      result: 'Woven wicker sits on two wooden runners.',
    },
  ],
};

export function earlySites(week: 1 | 2 | 3): readonly ExpeditionSite[] {
  if (week === 1) return [levada, fishingHarbour];
  return week === 2 ? [rooftop, farm, lidoWaterfight] : [sled];
}
