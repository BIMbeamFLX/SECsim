import { Group } from 'three';
import { addStoryFigure } from '../../npc/storyFigures';
import { mountRosterFigure } from '../../npc/rosterFigures';
import { Kit } from './kit';
import type { ExpeditionSite } from './types';

export const cliffRelay: ExpeditionSite = {
  id: 'wind-relay',
  title: 'Above Funchal · Seventeen minutes',
  detail: 'Hold the rope for handpacker. Read the three gusts from the cliff path.',
  sky: 0xacbbc2,
  spawn: [0, 8],
  bounds: [-2, 2, -8, 9],
  build(world) {
    const k = new Kit(world);
    k.box(0, -0.25, 0, 8, 0.5, 22, 0x6e705a);
    for (let i = 0; i < 9; i++)
      k.ellipsoid(-3.7, -0.2, -8 + i * 2.2, 1.4, 0.67 + (i % 2) * 0.3, 1.6, 0x595a55);
    k.box(0, -23, -190, 850, 0.4, 570, 0x889da0);
    const h = new Group(),
      p = new Kit(h);
    h.position.set(2.75, 0, -4);
    world.add(h);
    for (const side of [-1, 1]) {
      p.box(side * 0.24, 0.05, 0.02, 0.17, 0.1, 0.24, 0xa07b60);
      p.beam([side * 0.24, 0.08, 0], [side * 0.21, 0.62, -0.03], 0.065, 0xaf8c70);
      p.beam([side * 0.13, 1.04, 0], [side * 0.17, 1.78, -0.1], 0.095, 0x514c47);
      p.box(side * 0.17, 1.84, -0.05, 0.18, 0.19, 0.32, 0x4f4135);
    }
    p.ellipsoid(0, 0.4, 0, 0.14, 0.18, 0.14, 0xb99375);
    p.ellipsoid(0, 0.85, 0, 0.23, 0.32, 0.18, 0xc1b298);
    p.box(0, 0.89, -0.23, 0.39, 0.48, 0.27, 0x645f43);
    p.box(0.13, 0.88, -0.39, 0.19, 0.31, 0.09, 0x353a38);
    mountRosterFigure(world, {
      id: 'handpacker', x: 2.75, y: 0, z: -4, yaw: -0.28, heightM: 1.84, handstand: true,
    }, () => { h.visible = false; });
    k.beam([2.88, 1.0, -4.4], [2.75, 2.65, -4.1], 0.025, 0x788185).name = 'wire';
    k.beam([1.8, 0.65, -2.6], [2.75, 1.02, -4], 0.035, 0xb7ab81);
    k.ellipsoid(24, 13, -90, 2.7, 3.1, 2.7, 0xd5d4c6);
    k.beam([24, 10.5, -90], [24, 8.1, -90], 0.05, 0xa3a6a1);
  },
  stops: [0, 1, 2].map((i) => ({
    x: 1.7,
    z: -3.2,
    label: ['Call the first gust', 'Call the second gust', 'Call the last gust'][i],
    result: [
      'The wire lifts between his boots.',
      'The pack radio catches a carrier.',
      'The offshore balloon answers.',
    ][i],
    activate(world: Group) {
      const wire = world.getObjectByName('wire');
      if (wire) wire.rotation.z += i === 1 ? -0.23 : 0.14;
    },
  })),
};

export const handover: ExpeditionSite = {
  id: 'key-handover',
  title: 'Cowork · Key handover',
  detail: 'Check what Racoodni brought back to the table.',
  sky: 0xd1b6a1,
  spawn: [0, 8],
  bounds: [-2.3, 2.3, -7, 9],
  stops: [
    {
      x: 1.8,
      z: -4,
      label: 'Count the balls',
      result: 'All twenty-one. The keyring is beside the empty bag.',
    },
  ],
  build(world) {
    const k = new Kit(world);
    k.box(0, -0.1, 0, 12, 0.2, 23, 0x99938b);
    k.box(4.6, 2.25, -3, 0.5, 4.5, 15, 0xe2d3be);
    k.box(4.31, 1.85, -5, 0.12, 1.12, 1.8, 0xa18a66);
    k.box(3.35, 0.74, -4, 1.52, 0.07, 2.74, 0x355653);
    for (const x of [2.78, 3.92])
      for (const z of [-5.15, -2.85]) k.box(x, 0.37, z, 0.08, 0.74, 0.08, 0x474b46);
    k.box(3.35, 0.87, -4, 1.6, 0.18, 0.035, 0xc3c2b3);
    k.ellipsoid(3.65, 0.88, -3.1, 0.26, 0.14, 0.24, 0x7a6b5e);
    addStoryFigure(world, 'racoodni', 3.69, .775, -4.72, -.79);
    for (let i = 0; i < 21; i++) {
      const ball = k.ellipsoid(
        2.86 + (i % 4) * 0.13,
        0.807,
        -3.86 + Math.floor(i / 4) * 0.16,
        0.032,
        0.032,
        0.032,
        0xf0eede,
      );
      ball.name = 'table-ball-' + (i + 1);
    }
    k.pole(3, 0.79, -4.42, 0.058, 0.018, 0xb7b8ad);
    for (const dx of [-0.035, 0.035]) k.box(3 + dx, 0.795, -4.51, 0.026, 0.014, 0.16, 0xb7b8ad);
  },
};

export const threshold: ExpeditionSite = {
  id: 'palace-threshold',
  title: 'The Palace · Threshold',
  detail: 'Cross the dark courtyard to the old timber door.',
  sky: 0x252a35,
  night: true,
  spawn: [0, 7],
  bounds: [-2.5, 2.5, -5.5, 8],
  stops: [
    {
      x: 0,
      z: -4.5,
      label: 'Open the door',
      result: 'A sliver of silver light crosses the stone.',
      activate(world) {
        const door = world.getObjectByName('palace-door'),
          light = world.getObjectByName('threshold-light');
        if (door) door.rotation.y = -0.12;
        if (light) light.visible = true;
      },
    },
  ],
  build(world) {
    const k = new Kit(world);
    k.box(0, -0.12, 0, 17, 0.24, 24, 0x4c4a49);
    for (const x of [-4.6, 4.6]) k.box(x, 2, -7, 6.8, 4, 0.63, 0x474747);
    k.box(0, 3.54, -7, 2.4, 0.92, 0.63, 0x575859);
    const g = new Group(),
      door = new Kit(g);
    world.add(g);
    g.name = 'palace-door';
    g.position.set(-1.2, 0, -6.9);
    for (let i = 0; i < 8; i++)
      door.box(0.15 + i * 0.3, 1.55, 0, 0.29, 3.08, 0.16, i % 2 ? 0x51453a : 0x493f36);
    for (const y of [0.57, 2.45]) door.box(1.2, y, 0.11, 2.27, 0.08, 0.06, 0x363938);
    door.box(2.06, 1.27, 0.18, 0.09, 0.24, 0.09, 0x7e7a69);
    const light = k.box(1.13, 1.49, -7.03, 0.11, 2.98, 0.12, 0xdeecef);
    light.material.emissive.setHex(0xe2f3f5);
    light.name = 'threshold-light';
    light.visible = false;
  },
};
