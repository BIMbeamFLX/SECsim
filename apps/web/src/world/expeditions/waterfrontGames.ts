import { Group } from 'three';
import { writeStored } from '../../collectibles/store';
import { ocean } from './atmosphere';
import { fishingVillage } from './earlyScenery';
import { Kit } from './kit';
import { balloon, fishingBoat, solarCat } from './props';
import type { ExpeditionSite, Stop } from './types';

function since(world: Group, start: string, now: number) {
  const began: unknown = world.userData[start];
  return typeof began === 'number' ? Math.max(0, now - began) : -1;
}

function feature(world: Group, name: string) {
  const group = new Group();
  group.name = name;
  world.add(group);
  return group;
}

/** A round crest and eight separate droplets read against the black shoreline. */
function splash(world: Group, name: string, x: number, y: number, z: number) {
  const crest = feature(world, name);
  const k = new Kit(crest);
  crest.position.set(x, y, z);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const radius = 0.48 + 0.06 * (i % 3);
    const dx = radius * Math.cos(a),
      dz = radius * Math.sin(a);
    k.ellipsoid(dx, 0.06, dz, 0.16, 0.065, 0.13, 0xb4d6da);
    k.beam([dx, 0.04, dz], [dx * 1.3, 0.28 + (i % 3) * 0.12, dz * 1.3], 0.034, 0xa2cad4);
    k.ellipsoid(dx * 1.46, 0.39 + (i % 4) * 0.13, dz * 1.46, 0.039, 0.067, 0.039, 0xdeeaeb);
  }
  crest.visible = false;
  return crest;
}

function animateSplash(world: Group, name: string, time: number, reduced: boolean) {
  const ring = world.getObjectByName(name)!;
  ring.visible = time >= 0 && time < 1.35;
  if (!ring.visible) return;
  const spread = reduced ? 1 : 0.36 + time * 1.45;
  ring.scale.set(
    spread,
    reduced ? 0.54 : Math.max(0.09, Math.sin((Math.PI * (time + 0.04)) / 1.5)),
    spread,
  );
}

function swimmer(k: Kit, x: number, z: number, shirt: number) {
  k.ellipsoid(x, -2.22, z, 0.24, 0.25, 0.16, shirt);
  k.ellipsoid(x, -1.93, z, 0.111, 0.148, 0.114, 0xad8064);
  k.ellipsoid(x, -1.845, z - 0.016, 0.115, 0.078, 0.117, 0x504237);
  k.beam([x + 0.18, -2.18, z], [x + 0.33, -2.08, z + 0.05], 0.056, shirt);
  k.beam([x + 0.33, -2.08, z + 0.05], [x + 0.25, -1.9, z + 0.12], 0.045, 0xad8064);
}

export const lidoWaterfight: ExpeditionSite = {
  id: 'lido-waterfight',
  title: 'Lido · Last swim',
  detail: 'Step onto the basalt lip after the barbecue. The crew is already in the water.',
  sky: 0xe8bc91,
  optional: true,
  spawn: [0, 5.6],
  bounds: [-1.75, 1.75, 2.6, 6.1],
  build(world) {
    const k = new Kit(world);
    ocean(world, -2.22);
    k.paving(k.box(0, -1.38, 5.1, 4.4, 2.76, 6.65, 0x57534c), 'cobble_basalt', 2.4);
    k.box(-1.8, 0.025, 2.6, 0.46, 0.05, 0.46, 0xddd0ae);
    for (let i = 0; i < 14; i++) {
      const x = -4.3 - i * 1.3;
      const z = 1.5 + Math.sin(i) * 1.8;
      k.ellipsoid(x, -1.5, z, 1.65, 1.1 + (i % 3) * 0.12, 1.7, i % 2 ? 0x514d47 : 0x696056);
    }
    // Pool ladders on a low concrete gallery across the water, beside rough basalt.
    k.box(8, -1.49, -8, 8, 1.4, 2.5, 0xb5aa99);
    // The bathing terrace curves around the blue pool, with canvas parasols on its upper step.
    k.box(14, -0.96, -13.6, 19, 2.2, 10.2, 0xacaa96);
    for (let i = 0; i < 4; i++) {
      const x = 6 + i * 3.4;
      k.pole(x, 0.99, -12, 0.037, 1.78, 0x7a7261);
      k.ellipsoid(x, 1.87, -12, 1.1, 0.2, 1.1, i % 2 ? 0xd7cd9c : 0x789f9a);
      k.box(x, 0.31, -10.3, 1.35, 0.08, 0.6, 0x697f78);
      k.box(x + 0.6, 0.48, -10.3, 0.17, 0.39, 0.6, 0xa6b6aa).rotation.z = 0.22;
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 0.1,
        x = -7.5 + 5.5 * Math.sin(a),
        z = -13.3 - 4 * Math.cos(a);
      k.ellipsoid(x, -2.02, z, 0.64, 0.24, 0.46, 0x8d9c96);
    }
    for (const side of [-0.35, 0.35]) {
      k.beam([6 + side, -2.36, -6.47], [6 + side, -0.6, -6.47], 0.036, 0xa6aba7);
      k.beam([6 + side, -0.6, -6.47], [6 + side, -0.6, -7.08], 0.036, 0xa6aba7);
    }
    for (let i = 0; i < 4; i++)
      k.beam([5.65, -2.1 + i * 0.3, -6.47], [6.35, -2.1 + i * 0.3, -6.47], 0.026, 0xa6aba7);
    swimmer(k, -0.82, -5.8, 0x58685c);
    swimmer(k, 1.34, -7.0, 0x776069);
    splash(world, 'jump-foam', 0, -2.19, -2.15);
    splash(world, 'crew-splash', -0.82, -2.19, -5.65);
    splash(world, 'return-splash', 0.55, -2.19, -2.4);
  },
  stops: [
    {
      x: 0,
      z: 2.85,
      label: 'Jump from the basalt ledge',
      result: 'Your feet break the water. Someone cups a handful.',
      activate(world) {
        world.userData.jump = world.userData.elapsed ?? 0;
      },
    },
    {
      x: 0,
      z: 3.15,
      label: 'Splash the swimmer',
      result: 'Two handfuls come right back.',
      ready: (world) => since(world, 'jump', world.userData.elapsed) >= 1.1,
      activate(world) {
        world.userData.throw = world.userData.elapsed ?? 0;
      },
    },
  ],
  cameraOffset(world, time, reduced) {
    const jump = since(world, 'jump', time);
    if (jump < 0) return [0, 0, 0];
    const t = reduced ? 1 : Math.min(jump / 0.9, 1);
    // The virtual swimmer floats at eye level above the Atlantic after the jump.
    return [0, Math.sin(Math.PI * t) * 0.78 - 3.44 * t, -5.35 * t];
  },
  update(world, time, reduced) {
    animateSplash(world, 'jump-foam', since(world, 'jump', time) - 0.76, reduced);
    const thrown = since(world, 'throw', time);
    animateSplash(world, 'crew-splash', thrown - 0.18, reduced);
    animateSplash(world, 'return-splash', thrown - 0.78, reduced);
  },
};

type Landing = 'keys' | 'leverage';
/** Brings the basket down, empty on the player's key or with the trader's dummy in it. */
function land(mode: Landing) {
  return (world: Group) => {
    writeStored('secsim.balloon.crew-position', mode);
    world.userData.landing = mode;
    world.userData.release = world.userData.elapsed ?? 0;
    world.getObjectByName('launch-desks')!.visible = false;
    world.getObjectByName('landing-courtyard')!.visible = mode === 'keys';
    world.getObjectByName('basket-trader')!.visible = mode === 'leverage';
  };
}

const credit: Stop = {
  x: 2.85,
  z: 0.4,
  label: 'Land it on the trader’s ticket',
  result: 'The trader takes a second line against the first. Only his dummy is in the basket.',
  activate: land('leverage'),
};
export const balloonLanding: ExpeditionSite = {
  id: 'balloon-landing',
  title: 'Câmara de Lobos · The landing',
  night: true,
  sky: 0x404c65,
  detail:
    'Two desks. Land the basket with your own key on the left, or on the trader’s leveraged ' +
    'ticket on the right. Nobody rides the basket.',
  spawn: [0, 5.7],
  bounds: [-4.45, 4.45, -0.65, 6.3],
  build(world) {
    const k = new Kit(world);
    ocean(world, -0.76);
    fishingVillage(k, false);
    k.paving(k.box(0, -0.48, 4.4, 12, 0.96, 11, 0x65615a), 'cobble_basalt', 2.4);
    fishingBoat(k, -8, -8, -0.8, 0x415876);
    fishingBoat(k, 9.5, -5.6, -0.8, 0x844c44);
    const desks = new Kit(feature(world, 'launch-desks'));
    for (const x of [-2.85, 2.85]) {
      desks.box(x, 0.44, -1.02, 1.05, 0.88, 0.62, 0x685141);
      desks.box(x, 0.91, -1.02, 1.1, 0.07, 0.66, 0xb9a07e);
    }
    desks.ellipsoid(-3.0, 0.985, -1, 0.11, 0.032, 0.09, 0xcdb479);
    desks.box(-2.83, 0.975, -1, 0.28, 0.03, 0.055, 0xcdb479);
    desks.box(-2.73, 0.973, -0.96, 0.033, 0.028, 0.1, 0xcdb479);
    for (let i = 0; i < 4; i++) desks.box(2.85, 0.96 + i * 0.026, -1, 0.32, 0.024, 0.19, 0xb7b498);
    const court = feature(world, 'landing-courtyard'),
      c = new Kit(court);
    c.paving(c.box(0, -0.39, -7, 11, 0.78, 9.8, 0xbbafa0), 'cobble_basalt', 2.4);
    c.box(-4.8, 1.12, -8, 0.45, 2.25, 4, 0xdfd4bd);
    c.box(0, 1.32, -11, 10, 2.64, 0.45, 0xd8cbbb);
    for (const x of [-3.5, 0, 3.5]) c.box(x, 1.35, -10.75, 1.1, 1.32, 0.08, 0x4d695e);
    solarCat(c, 2.4, -6.4);
    court.visible = false;
    const basket = feature(world, 'landing-basket');
    balloon(new Kit(basket), 0, 0, false);
    const canopy = feature(basket, 'landing-canopy');
    for (const part of [...basket.children]) if (part.position.y > 1.2) canopy.add(part);
    basket.position.set(0, 0, -6.7);
    // The trader's dummy: a suit stuffed with straw, a sack for a head, no face and no hands.
    // The trader himself stays on the quay.
    const trader = feature(basket, 'basket-trader'),
      t = new Kit(trader),
      straw = 0xe6c23a;
    t.ellipsoid(0.2, 1.16, 0.19, 0.225, 0.33, 0.14, 0x9caab3);
    t.box(0.2, 1.6, 0.19, 0.21, 0.25, 0.2, straw);
    t.box(0.2, 1.22, 0.33, 0.046, 0.23, 0.018, 0x4f535b);
    t.beam([0.02, 1.3, 0.2], [-0.09, 1.04, 0.45], 0.069, 0x9caab3);
    t.beam([0.39, 1.3, 0.2], [0.49, 1.03, 0.45], 0.066, 0x9caab3);
    for (const [x, z] of [
      [-0.12, 0],
      [0.1, 0.05],
      [0, -0.11],
      [0.04, 0.12],
    ]) {
      t.beam([0.2, 1.7, 0.19], [0.2 + x, 1.93, 0.19 + z], 0.014, straw);
    }
    t.beam([-0.09, 1.04, 0.45], [-0.15, 0.92, 0.58], 0.03, straw);
    t.beam([0.49, 1.03, 0.45], [0.55, 0.91, 0.58], 0.03, straw);
    trader.visible = false;
    splash(world, 'basket-spray', 0, -0.74, -6.7);
  },
  stops: [
    {
      x: -2.85,
      z: 0.4,
      label: 'Land it with your own key',
      result: 'Your key calls the basket down. You stay on the quay.',
      activate: land('keys'),
      alternatives: [credit],
    },
    {
      x: 0,
      z: 1.4,
      label: 'Watch the landing',
      result: 'The basket has touched down.',
      ready: (world) => since(world, 'release', world.userData.elapsed) >= 4.5,
      activate(world) {
        const wet = world.userData.landing === 'leverage';
        return wet
          ? 'The trader watches his dummy sink: “Technically a higher low.”'
          : 'The courtyard cat barely looks up.';
      },
    },
  ],
  update(world, time, reduced) {
    const t = since(world, 'release', time),
      basket = world.getObjectByName('landing-basket')!;
    if (t < 0) return;
    const wet = world.userData.landing === 'leverage';
    const u = reduced ? 1 : Math.min(1, t / 4.5);
    const descent = wet ? u ** 2.8 : u * u * (3 - 2 * u);
    basket.position.y = 5.3 * (1 - descent) - (wet ? 1.48 : 0) * descent;
    basket.rotation.z = wet ? -0.21 * descent : 0;
    if (wet) {
      const fold = reduced ? 1 : Math.min(1, Math.max(0, t - 4.5) / 1.1);
      const canopy = world.getObjectByName('landing-canopy')!;
      canopy.scale.set(1 + 0.18 * fold, 1 - 0.82 * fold, 1 + 0.23 * fold);
      canopy.rotation.x = -0.7 * fold;
      canopy.position.z = -1.2 * fold;
    }
    if (wet && u >= 1 && !reduced)
      basket.position.y += Math.sin((t - 4.5) * 5) * Math.exp(-Math.max(0, t - 4.5) * 1.3) * 0.21;
    animateSplash(world, 'basket-spray', wet ? t - 4.3 : -1, reduced);
  },
};
