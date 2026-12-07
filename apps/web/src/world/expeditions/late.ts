import { BufferGeometry, Float32BufferAttribute, Group, Points, PointsMaterial, Vector3 } from 'three';
import { addStoryFigure } from '../../npc/storyFigures';
import { createShip, shipDeckHeight, shipFlagAnchor } from '../layers/harbour/ship';
import { Kit } from './kit';
import { cloudBank, ocean } from './atmosphere';
import { basinEcho, phoneThrow } from './handset';
import { balloonLanding } from './waterfrontGames';
import { elevation, landform, portTown, scree, surface } from './terrain';
import {
  bailoutYacht,
  balloon,
  deckHose,
  fishingBoat,
  jetSki,
  mast,
  quay,
  solarCat,
  submarine,
} from './props';
import { cliffRelay, handover, threshold } from './outcomes';
import type { ExpeditionSite } from './types';

// Maxima in 33 west-to-east columns of the measured summit and São Lourenço collage patches.
const PONTA = [
  84, 60, 89, 82, 110, 66, 8, 29, 72, 104, 104, 101, 60, 6, 2, 20, 22, 34, 48, 71, 83, 67, 44, 50,
  31, 27, 2, 18, 18, 37, 21, 0, -10,
];
const LOBOS = [
  235, 229, 223, 212, 196, 186, 168, 159, 162, 171, 171, 170, 172, 180, 194, 202, 207, 206, 206,
  204, 196, 192, 186, 185, 189, 189, 188, 192, 204, 211, 216, 221,
];
const iron = 0x576264;
function water(k: Kit, y = -1.3) {
  ocean(k.world, y);
}
function pier(world: Group) {
  const k = new Kit(world);
  const waterline = -3.55;
  water(k, waterline);
  portTown(world);
  quay(k, 8, 36);
  k.box(0, -2.7, 0, 7.98, 2.0, 35.98, 0x444643);
  // A breakwater returns to the measured land rather than ending in open water.
  let shore = -24;
  while (shore > -800 && elevation('funchal', 0, shore) < 2) shore -= 8;
  const length = -shore - 18;
  k.box(0, -1.05, -18 - length / 2, 7.4, 2.1, length, 0x676964);
  for (let z = -33; z > shore; z -= 24) {
    k.pole(-3, 1.7, z, 0.1, 3.4, 0x525958);
    k.box(-2.8, 3.48, z, 0.55, 0.17, 0.28, 0xaba595);
  }
  const ship = createShip();
  ship.position.set(-9.6, waterline, -3);
  world.add(ship);
  // The waist opening is at local z=2.5, deck 3.6 m above the waterline.
  for (let i = 0; i < 9; i++) k.box(-3.9 - i * 0.225, 0.044, -0.5, 0.21, 0.078, 1.34, 0x76604b);
  for (const z of [-1.2, 0.2]) {
    k.pole(-4.02, 0.5, z, 0.034, 1, 0x735d45);
    k.pole(-5.68, 0.5, z, 0.034, 1, 0x735d45);
    k.beam([-4.02, 0.93, z], [-5.68, 0.93, z], 0.024, 0xb3a081);
  }
  for (const x of [-18, -25, -32]) fishingBoat(k, x, 12, waterline + 0.12, 0x778989);
  return k;
}
function rocks(k: Kit, x: number, z: number) {
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    k.ellipsoid(
      x + Math.cos(a) * 1.3,
      -0.5 + i * 0.11,
      z + Math.sin(a),
      2.4 - i * 0.17,
      1.3,
      1.55,
      0x4e5051,
    );
  }
}
function stars(world: Group) {
  // Uniform stars plus sparse, offset dust-lane clusters. No repeating grid or spiral.
  let seed = 873021;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const bright of [false, true]) {
    const coords: number[] = [],
      count = bright ? 95 : 950;
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2,
        h = 0.025 + random() * 0.971,
        r = Math.sqrt(1 - h * h) * 1400;
      coords.push(Math.sin(a) * r, 1400 * h, Math.cos(a) * r);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(coords, 3));
    const stars = new Points(
      g,
      new PointsMaterial({
        color: bright ? 0xb6b9b9 : 0x878f9b,
        size: bright ? 2.3 : 1.5,
        fog: false,
        transparent: true,
        opacity: bright ? 0.83 : 0.64,
        depthWrite: false,
      }),
    );
    stars.name = 'stars';
    world.add(stars);
  }
}

const shipRadio: ExpeditionSite = {
  id: 'masthead',
  title: 'Funchal · Masthead node',
  detail: 'Follow the feed line along the quay to the ship.',
  sky: 0xa7b6bf,
  spawn: [0, 13],
  bounds: [-2.85, 2.85, -15, 15],
  stops: [
    {
      x: -2.6,
      z: -3,
      label: 'Check the masthead feed',
      result: 'The ship answers from above the roofs.',
    },
  ],
  build(world) {
    const k = pier(world);
    k.box(3.45, 0.48, -0.7, 0.95, 0.96, 1.26, 0x9c8467);
    for (const dz of [-0.43, 0.43]) k.box(3.45, 0.49, -0.7 + dz, 0.98, 0.99, 0.075, 0x6d6254);
    k.box(3.45, 0.971, -0.7, 0.3, 0.014, 0.4, 0xded4b8);
    const [mx, my, mz] = shipFlagAnchor();
    const feedTop = my - 6.35;
    k.box(-9.32 + mx, feedTop, -3 + mz, 0.46, 0.68, 0.34, 0x757e73);
    k.beam([-9.32, feedTop, -3 + mz], [-9.32, feedTop + 1.85, -3 + mz], 0.045, 0x858985);
    k.box(-3.45, 0.71, -3, 0.74, 1.42, 0.68, 0x7e897b);
    k.beam([-3.45, 1.35, -3], [-9.32, feedTop, -3 + mz], 0.036, 0x393d39);
  },
};
const seaNode: ExpeditionSite = {
  id: 'sea-node',
  title: 'Madeira · Coastal relay',
  detail: 'Inspect the shore receiver opposite the black rock.',
  sky: 0x9dafb7,
  spawn: [0, 9],
  bounds: [-2.5, 2.5, -11, 10],
  stops: [
    { x: 0, z: -8, label: 'Listen for the sea node', result: 'The coastal rock returns a packet.' },
  ],
  build(world) {
    const k = new Kit(world);
    water(k);
    quay(k, 7, 25);
    rocks(k, 1, -24);
    mast(k, 1, -24, 4);
    k.box(-2.98, 0.7, -8, 0.52, 1.4, 0.48, iron);
    k.ridge(PONTA, 250, 36, -120, 0.22, 0, 0x68767b);
  },
};
const berth: ExpeditionSite = {
  id: 'berth-seven',
  title: 'Funchal · Berth 7',
  detail: 'Follow the mooring bollards to the boarding gate.',
  sky: 0x9eabb5,
  spawn: [0, 13],
  bounds: [-2.8, 2.6, -15, 15],
  stops: [
    { x: -2.65, z: -0.5, label: 'Board the three-master', result: 'The boarding line is clear.' },
  ],
  build(world) {
    const k = pier(world);
    for (const [i, z] of [-7, -15, -22].entries()) {
      const x = 8 + i * 2;
      k.ellipsoid(x, -3.38, z, 0.55, 0.48, 0.55, 0xe3dcc4);
      k.pole(x, -2.55, z, 0.1, 2.2, iron);
    }
    // Painted seven on a quay placard, made of two strokes so it survives low resolutions.
    k.box(-3.45, 1.0, 8, 0.8, 1.96, 0.15, 0x33414b);
    k.box(-3.45, 1.6, 8.09, 0.52, 0.07, 0.04, 0xf2e7d1);
    k.box(-3.44, 1.38, 8.09, 0.08, 0.48, 0.04, 0xf2e7d1).rotation.z = -0.4;
  },
};
const hoseDeck: ExpeditionSite = {
  id: 'deck-monitor',
  title: 'Berth 7 · Water monitor',
  detail: 'Walk the open starboard deck to the hose.',
  sky: 0xbabfbb,
  spawn: [1.55, 6],
  bounds: [1.15, 2.15, -6, 6.5],
  stops: [
    {
      x: 1.6,
      z: -4,
      label: 'Aim at the buoy line',
      result: 'The water monitor covers all three moorings.',
    },
  ],
  build(world) {
    const k = new Kit(world),
      deck = shipDeckHeight(0.5);
    const ship = createShip();
    ship.position.y = -deck;
    world.add(ship);
    water(k, -deck);
    deckHose(k, 2.75, -4);
    for (const [i, z] of [-10, -21, -32].entries()) {
      const x = 8 + i * 2;
      k.ellipsoid(x, -deck + 0.05, z, 0.5, 0.52, 0.5, 0xe6ddc1);
      k.pole(x, 0.7 - deck, z, 0.08, 1.6, iron);
    }
  },
};
const solar: ExpeditionSite = {
  id: 'solar-courtyard',
  title: 'Cowork · Solar node',
  detail: 'Check the phone charging beside the cat.',
  sky: 0xc5c3b8,
  spawn: [0, 7.5],
  bounds: [-2.4, 2.3, -8, 8],
  stops: [
    {
      x: 1.8,
      z: -4,
      label: 'Check the solar node',
      result: 'The phone is charging. The cat has the warmest seat.',
    },
  ],
  build(world) {
    const k = new Kit(world);
    k.box(0, -0.12, 0, 12, 0.24, 23, 0x9b958a);
    k.box(4.4, 2.25, -3, 0.55, 4.5, 15, 0xe5dac8);
    k.box(-4, 2.2, 0, 0.55, 4.4, 19, 0xd5c5af);
    for (const z of [-5, 0, 5]) k.box(-3.69, 2.1, z, 0.12, 1.5, 0.92, 0x3d625c);
    solarCat(k, 3.12, -4);
  },
};
const balloonPort: ExpeditionSite = {
  id: 'lobos-balloon',
  title: 'Câmara de Lobos · Balloon station',
  detail: 'Walk past the painted boats to the basket.',
  sky: 0x3c485f,
  night: true,
  spawn: [0, 10],
  bounds: [-2.55, 2.5, -11, 11],
  stops: [
    {
      x: 2,
      z: -5,
      label: 'Check the basket lines',
      result: 'The basket is secured at the launch station.',
    },
  ],
  build(world) {
    const k = new Kit(world);
    water(k);
    quay(k, 8, 26);
    k.ridge(LOBOS, 330, 57, -87, 0.25, 20, 0x596575);
    for (const [i, color] of [0x734c41, 0x4e7788, 0x939574, 0xb29157].entries())
      fishingBoat(k, -7 - i * 2.6, -5 + i * 3, -1.1, color);
    balloon(k, 3.4, -5, false);
  },
};
const summit: ExpeditionSite = {
  id: 'pico-arieiro',
  title: 'Pico do Arieiro · South ridge',
  quietSeconds: 240,
  detail: 'Carry the field mast to the stone socket. Stay as long as you like.',
  sky: 0x263449,
  night: true,
  spawn: [0, 12],
  bounds: [-2.4, 2.4, -14, 14],
  stops: [
    {
      x: 1.7,
      z: -9,
      label: 'Raise the field mast',
      result: 'The ridge is quiet.',
      activate(world) {
        world.userData.raiseStarted = world.userData.elapsed ?? 0;
      },
    },
  ],
  build(world) {
    const k = new Kit(world);
    stars(world);
    const basalt = landform(world, 'arieiro');
    scree(world, 'arieiro', 7293, basalt);
    cloudBank(world, -270, 0.5);
    const towerX = 43,
      towerZ = 55,
      towerY = surface('arieiro', towerX, towerZ);
    k.pole(towerX, towerY + 2.4, towerZ, 4.3, 8.0, 0x6c7074);
    k.ellipsoid(towerX, towerY + 8.4, towerZ, 5.2, 4.95, 5.2, 0xb5b6ae);
    const posts = [-12.3, -8.3, -3.5, 1.1, 6.2, 11.5];
    const right = (z: number) => 3.4 + 0.34 * Math.sin(z * 0.19);
    for (const [i, z] of posts.entries()) {
      const x = right(z),
        y = surface('arieiro', x, z);
      k.pole(x, y + 0.4, z, 0.068, 0.96, 0x665d51);
      if (i) {
        const pz = posts[i - 1],
          px = right(pz),
          py = surface('arieiro', px, pz);
        const mid: [number, number, number] = [(x + px) / 2, (y + py) / 2 + 0.59, (z + pz) / 2];
        k.beam([px, py + 0.8, pz], mid, 0.023, 0x938774);
        k.beam(mid, [x, y + 0.8, z], 0.023, 0x938774);
      }
    }
    const baseY = surface('arieiro', 2.9, -9);
    k.pole(2.9, baseY + 0.16, -9, 0.47, 0.32, 0x68615b);
    const g = new Group();
    g.name = 'field-mast';
    g.position.set(2.9, baseY + 0.32, -9);
    const mastHeight = 4.8;
    mast(new Kit(g), 0, 0, mastHeight, false);
    world.add(g);
    const stays = [-1, 1].map(side => {
      const x = g.position.x + side * 1.3, z = g.position.z - 1.8;
      const y = surface('arieiro', x, z);
      k.pole(x, y, z, 0.055, 0.28, iron);
      const wire = k.pole(x, y, z, 0.016, 1, 0x899397);
      wire.name = 'mast-stay-' + side;
      return { anchor: new Vector3(x, y + 0.11, z), wire };
    });
    const collar = new Vector3(), delta = new Vector3(), up = new Vector3(0, 1, 0);
    const setDeployment = (progress: number) => {
      g.rotation.z = -1.48 * (1 - progress);
      collar.set(0, mastHeight * 0.72, 0).applyQuaternion(g.quaternion).add(g.position);
      for (const { anchor, wire } of stays) {
        delta.subVectors(collar, anchor);
        wire.position.copy(anchor).addScaledVector(delta, 0.5);
        wire.scale.y = delta.length();
        wire.quaternion.setFromUnitVectors(up, delta.normalize());
      }
    };
    setDeployment(0);
    world.userData.setDeployment = setDeployment;
    // Two seated, unnamed hikers share the ridge. Their headlamps are off.
    for (const [i, side] of [-1, 1].entries()) {
      const x = -3.7 + side * 0.64,
        z = -6.9 - i * 0.75,
        y = surface('arieiro', x, z);
      k.ellipsoid(x, y + 0.23, z, 0.5, 0.3, 0.36, 0x625e59);
      const coat = i ? 0x697574 : 0x695e58;
      k.ellipsoid(x, y + 0.79, z, 0.23, 0.35, 0.18, coat);
      k.ellipsoid(x, y + 1.18, z, 0.135, 0.16, 0.14, 0x887668);
      k.ellipsoid(x, y + 1.27, z, 0.143, 0.104, 0.148, 0x575c61);
      for (const leg of [-1, 1]) {
        k.beam(
          [x + 0.12 * leg, y + 0.55, z],
          [x + 0.17 * leg, y + 0.48, z + 0.34],
          0.085,
          0x47484d,
        );
        k.beam(
          [x + 0.17 * leg, y + 0.48, z + 0.34],
          [x + 0.18 * leg, y + 0.13, z + 0.43],
          0.075,
          0x47484d,
        );
      }
    }
  },
  update(world, elapsed, reducedMotion) {
    const start = world.userData.raiseStarted;
    if (start === undefined) return;
    const t = reducedMotion ? 1 : Math.min(1, Math.max(0, (elapsed - start) / 1.2));
    world.userData.setDeployment(t * t * (3 - 2 * t));
    if (t === 1) delete world.userData.raiseStarted;
  },
};
const canical: ExpeditionSite = {
  id: 'canical',
  title: 'Caniçal · Launch quay',
  detail: 'Tó drops you by the water. The jet ski is on the outside of the quay.',
  sky: 0x435268,
  night: true,
  spawn: [0, 12.9],
  bounds: [-2.3, 2.3, -13, 13],
  stops: [
    {
      x: 2,
      z: -9,
      label: 'Board the jet ski',
      result: 'The headland lies beyond the harbour mouth.',
    },
  ],
  build(world) {
    const k = new Kit(world);
    water(k);
    quay(k, 6.4, 30);
    k.ridge(PONTA, 330, 55, -125, 0.46, 0, 0x626c7c);
    const ski = jetSki(world);
    ski.position.set(4.25, -1.17, -9);
    k.box(0, -0.1, 14.5, 13, 0.2, 7, 0x655f56);
    const taxi = new Group(),
      car = new Kit(taxi);
    taxi.name = 'launch-taxi';
    taxi.position.set(-3.1, 0, 12);
    taxi.rotation.y = 0.6;
    car.box(0, 0.6, 0, 1.85, 0.54, 4.35, 0xe2ba45);
    car.box(0, 1.03, -0.15, 1.55, 0.53, 2.1, 0x6e858c);
    car.box(0, 1.38, -0.15, 0.65, 0.18, 0.26, 0xdccc78);
    world.add(taxi);
    addStoryFigure(world, 'senhor-to', -1.78, 0, 10.12, .76);
    for (const x of [-10, -13]) fishingBoat(k, x, 0, -1.12, 0x7d7976);
    k.box(-10, 2.1, 12, 6, 5.8, 8, 0xb4b5a6);
    k.box(-10, 5.2, 12, 6.6, 0.43, 8.5, 0x726256);
  },
};
const passage: ExpeditionSite = {
  id: 'ponta-passage',
  title: 'Ponta de São Lourenço · Offshore',
  detail: 'Ride one kilometre to the meeting point off the headland.',
  sky: 0x34455d,
  night: true,
  vehicle: 'jetski',
  spawn: [0, 0],
  bounds: [-36, 36, -1006, 4],
  stops: [
    {
      x: 0,
      z: -1000,
      label: 'Cut the engine',
      result: 'A vintage submarine surfaces alongside.',
      activate(world) {
        const boat = world.getObjectByName('submarine');
        if (boat) boat.userData.surfacing = true;
      },
    },
  ],
  build(world) {
    const k = new Kit(world);
    water(k, -0.12);
    bailoutYacht(world);
    landform(world, 'ponta');
    for (let i = 1; i <= 10; i++) {
      const z = -i * 100;
      k.ellipsoid(5, -0.06, z, 0.46, 0.51, 0.46, 0xd5d3c3);
      k.pole(5, 0.85, z, 0.085, 1.6, iron);
      k.ellipsoid(5, 1.7, z, 0.14, 0.18, 0.14, 0xe6e1c9);
    }
    const s = submarine(world);
    s.position.set(0, -4.3, -1012);
    s.rotation.y = -0.17;
    jetSki(world);
  },
};
const testBalloon: ExpeditionSite = {
  ...balloonPort,
  id: 'test-balloon',
  title: 'Funchal · Tether station',
  night: false,
  sky: 0xb5b7ae,
  detail: 'Follow the tether up the lookout to the launch crew’s reel.',
  stops: [
    {
      x: 2,
      z: -5,
      label: 'Pay out the tether',
      result: 'The orange envelope rises above the bay.',
      activate(world) {
        const envelope = world.getObjectByName('test-envelope');
        if (envelope) envelope.position.y = 12;
        const line = world.getObjectByName('balloon-tether');
        if (line) {
          line.position.y = 5.65;
          line.scale.y = 9.9;
        }
      },
    },
  ],
  build(world) {
    const k = new Kit(world);
    const town = new Group(),
      height = elevation('funchal', 100, -1350) + 2.7;
    town.rotation.y = Math.PI;
    town.position.set(100, -height, -1350);
    world.add(town);
    portTown(town);
    water(k, -height);
    k.paving(k.box(0, -2, 0, 10, 4, 27, 0x65665a), 'basalt_rock', 3.7);
    k.pole(3.5, 0.4, -5, 0.45, 0.8, 0x5b5d56);
    // The field drone carries its node beneath the centre, clear of all four rotors.
    const drone = new Group(),
      airframe = new Kit(drone);
    drone.position.set(3.55, 0.5, 1.8);
    world.add(drone);
    airframe.box(0, 0.27, 0, 0.27, 0.12, 0.41, 0x676f70);
    for (const dx of [-0.32, 0.32])
      for (const dz of [-0.32, 0.32]) {
        airframe.beam([0, 0.25, 0], [dx, 0.31, dz], 0.032, 0x565c60);
        airframe.pole(dx, 0.33, dz, 0.047, 0.12, 0x343939);
        airframe.box(dx, 0.41, dz, 0.48, 0.016, 0.042, 0x333a3c);
        airframe.beam([dx * 0.4, 0.24, dz * 0.5], [dx * 0.6, -0.5, dz * 0.6], 0.022, 0x6e7474);
      }
    airframe.beam([0, 0.21, 0], [0, -0.18, 0], 0.01, 0xb1b4ab);
    airframe.box(0, -0.27, 0, 0.19, 0.18, 0.12, 0x5e675b);
    k.beam([3.5, 0.7, -5], [3.5, 3.8, -5], 0.02, 0x969a8b).name = 'balloon-tether';
    k.ellipsoid(3.5, 5.3, -5, 1.45, 1.8, 1.45, 0xf29124).name = 'test-envelope';
  },
};

const nightRidge: ExpeditionSite = {
  id: 'night-ridge',
  title: 'Madeira · Above the clouds',
  detail: 'Take the receiver to the end of the ridge.',
  sky: 0x343d50,
  night: true,
  spawn: [0, 8],
  bounds: [-2.4, 2.4, -10, 9],
  stops: [
    {
      x: 1.9,
      z: -6,
      label: 'Read the incoming line',
      result:
        'Rudi: “They cut the lines. Good. Lines were never yours. A crate is coming. Do NOT bless it. Get your nodes UP. HIGH. Higher than their towers.”',
      activate(world) {
        const line = world.getObjectByName('ridge-line');
        if (line) line.visible = true;
      },
    },
  ],
  build(world) {
    const k = new Kit(world);
    stars(world);
    const basalt = landform(world, 'ridge');
    scree(world, 'ridge', 83957, basalt);
    cloudBank(world, -90, 0.83);
    k.box(2.99, 0.54, -6, 0.82, 1.08, 0.5, 0x505954);
    k.box(2.99, 1.23, -6, 0.26, 0.36, 0.06, 0x9d875e);
    k.box(2.99, 1.23, -5.96, 0.2, 0.3, 0.024, 0x6c8296);
    const line = k.box(2.99, 1.23, -5.94, 0.15, 0.018, 0.012, 0xf2a03f);
    line.material.emissive.setHex(0xaf6826);
    line.name = 'ridge-line';
    line.visible = false;
  },
};

const ruivo: ExpeditionSite = {
  id: 'pico-ruivo',
  title: 'Pico Ruivo · Backbone node',
  detail: 'Take the ridge path to the receiver at the summit marker.',
  sky: 0xb7c5cd,
  spawn: [0, 7.8],
  bounds: [-2, 2, -8, 8],
  stops: [
    {
      x: 1.6,
      z: -5.3,
      label: 'Receive the cook’s reply',
      result: 'The cook’s headcount arrives over the ridge.',
    },
  ],
  build(world) {
    const k = new Kit(world);
    const basalt = landform(world, 'ruivo');
    scree(world, 'ruivo', 759201, basalt);
    // Survey mark, stone foundation and the field receiver beside it.
    k.box(2.9, 0.2, -5.3, 1.1, 0.4, 1.1, 0x787168);
    k.pole(2.9, 0.86, -5.3, 0.37, 0.94, 0xd3d1bf);
    k.pole(2.9, 1.43, -5.3, 0.39, 0.25, 0x716f69);
    mast(k, -3, -5.6, 3.6);
    const board = k.box(-3.1, 0.86, -4.95, 0.83, 0.12, 0.69, 0x334351);
    board.rotation.x = -0.21;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.95 + i * 0.34;
      k.ellipsoid(
        3.15 + 1.4 * Math.cos(a),
        0.16,
        -5.4 + 1.6 * Math.sin(a),
        0.39,
        0.28,
        0.33,
        0x68625a,
      );
    }
  },
};

export function lateSites(week: 4 | 5 | 6): readonly ExpeditionSite[] {
  if (week === 4) return [shipRadio, seaNode, cliffRelay, nightRidge, ruivo, phoneThrow];
  if (week === 5) return [berth, hoseDeck, solar, testBalloon, handover];
  return [summit, basinEcho, canical, passage, balloonPort, balloonLanding, threshold];
}
