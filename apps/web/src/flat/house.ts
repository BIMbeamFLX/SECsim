/**
 * Old Town, Sunday evening. Cutaway walls face the camera. Distances are in metres,
 * the floor is y=0, and the table sits at the origin. All furniture is built locally.
 */
import { Group, InstancedMesh, MeshBasicMaterial } from 'three';
import { Builder, dark, metal, pale } from '../interiors/kit';
import { createDinnerTable } from './table';

const plaster = 0xffedcd, stone = 0xe2bc87, wood = 0x9e5735, walnut = 0x613829;
const turquoise = 0x126867, cobalt = 0x245093, sky = 0x60d8ef, maize = 0xfabc43;
const red = 0xd94f43, mint = 0x6cba8e, indigo = 0x253754, linen = 0xfff6dd;
const doors = [-2, 2];
const beds = [
  { x: -5.1, z: -2.65, quilt: turquoise },
  { x: 5.1, z: -2.65, quilt: red },
  { x: -5.1, z: 1.4, quilt: cobalt },
];
const desk = { x: 3.94, z: .71, width: 2.28, depth: .8 };
const sofa = { x: 5.4, z: 2.57, width: .92, depth: 2.18 };

/** Player clearance around the door jambs and furniture, including the two stools. */
export function canWalkHome(x: number, z: number): boolean {
  const inside = (cx: number, cz: number, w: number, d: number) =>
    Math.abs(x - cx) < w / 2 + .24 && Math.abs(z - cz) < d / 2 + .24;
  if (!(Math.abs(x) < 5.65 && Math.abs(z) < 3.65)) return false;
  if (Math.abs(Math.abs(x) - 2.4) < .34 &&
      !doors.some(door => Math.abs(z - door) < .56)) return false;
  if (Math.abs(x) > 2.15 && Math.abs(z) < .34) return false;
  if (inside(0, -3.58, 4.8, .86) || inside(0, 0, 1.3, .8) ||
      inside(x < 0 ? -1.05 : 1.05, 0, .36, .36)) return false;
  if (beds.some(b => inside(b.x, b.z, 1.34, 2.18))) return false;
  if (inside(x < 0 ? -3.43 : 3.43, -3.51, 1.35, .7)) return false;
  if (inside(-3.43, .5, 1.35, .7) || inside(-5.13, 3.45, 1.15, .55)) return false;
  if (inside(2, 3.47, .57, .57) || inside(-2, 3.47, .57, .57)) return false;
  if (inside(5.53, .7, .5, .5) || inside(4.62, 3.51, .54, .54)) return false;
  return !inside(desk.x, desk.z, desk.width, desk.depth) &&
    !inside(sofa.x, sofa.z, sofa.width, sofa.depth);
}

function pot(b: Builder, x: number, y: number, z: number, scale = 1) {
  const s = scale;
  b.tube(x, y + s * .22, z, .45 * s, .44 * s, 0xb4532b);
  b.tube(x, y + s * .41, z, .52 * s, .095 * s, 0xec8751);
  b.tube(x, y + s * .46, z, .42 * s, .01 * s, walnut);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = (.1 + i * .019) * s;
    b.part('ball', x + r * Math.sin(a), y + (.93 - i * .024) * s, z + r * Math.cos(a),
      .23 * s, .085 * s, .8 * s, [0x1a7354, 0x5da333, 0x84c646][i % 3], 0, -.92 + i * .057, a);
  }
}

/** Glazed blue tiles and the chalky limestone frames of the old shutters. */
function windowFrame(b: Builder, x: number) {
  b.box(x, 1.56, -3.85, 1.68, 1.54, .17, stone);
  b.box(x, 1.56, -3.74, 1.47, 1.32, .08, indigo);
  for (const side of [-1, 1]) {
    b.box(x + side * .34, 1.56, -3.68, .61, 1.19, .06, 0x83bdd1);
    b.box(x + side * .34, 1.55, -3.63, .65, .045, .055, linen);
    b.box(x + side * 1.05, 1.56, -3.79, .51, 1.4, .12, turquoise);
    for (let i = 0; i < 9; i++) b.box(x + side * 1.05, 1 + i * .14, -3.7, .4, .076, .08, 0x269583);
  }
  b.box(x, .89, -3.74, 1.86, .11, .39, linen);
}

function shell(b: Builder) {
  b.box(0, -.23, 0, 12.25, .3, 8.25, walnut);
  b.box(0, -.065, 0, 12, .1, 8, stone);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 20; j++) {
    const x = i * .4 - 2.2, z = j * .4 - 3.8;
    const border = i === 1 || i === 10 || j === 1 || j === 18;
    b.box(x, -.012, z, .388, .024, .388, border ? linen :
      [0xd58052, 0xc57148, 0xd0774b, 0xe0905c][(i * 11 + j * 7 + i * j) % 4]);
    if (border) b.part('box', x, .002, z, .21, .005, .21, cobalt, 0, 0, Math.PI / 4);
  }
  b.box(0, 1.27, -4, 12.18, 2.54, .19, plaster);
  b.box(0, 2.55, -4, 12.26, .1, .29, wood);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      b.box(4.2 * s, -.012, i * .25 - 3.875, 3.6, .024, .244,
        [0xcc8754, 0xd49562, 0xc77d4d][i % 3]);
    }
    windowFrame(b, s * 4.2);
    b.box(6 * s, .52, 0, .19, 1.04, 8, plaster);
    b.box(6 * s, 1.05, 0, .23, .07, 8, wood);
    b.box(4.2 * s, .16, 4, 3.6, .32, .17, plaster);
    b.box(4.2 * s, .34, 4, 3.66, .055, .22, wood);
    b.box(4.2 * s, .64, 0, 3.6, 1.28, .16, plaster);
    b.box(4.2 * s, 1.3, 0, 3.6, .07, .22, wood);
    for (const z of [-3.4, 0, 3.4]) {
      const width = z === 0 ? 2.4 : 1.2;
      const h = z < 0 ? 2.5 : z > 0 ? .55 : 1.04;
      b.box(2.4 * s, h / 2, z, .18, h, width, plaster);
      b.box(2.4 * s, h, z, .21, .08, width, stone);
      for (let i = 0; i < width / .2; i++) {
        const tz = z - width / 2 + .1 + i * .2;
        b.box(2.4 * s, .22, tz, .2, .4, .198, linen);
        b.box(2.4 * s, .22, tz, .21, .19, .12, cobalt);
      }
    }
    for (const z of doors) {
      b.box(2.4 * s, .015, z, .3, .03, 1.6, walnut);
      for (const end of [-.8, .8]) {
        const h = z + end < -2 ? 2.56 : 1.17;
        b.box(2.4 * s, h / 2, z + end, .24, h, .12, turquoise);
        b.box(2.4 * s, h, z + end, .28, .09, .17, mint);
      }
    }
    pot(b, s * 2, 0, 3.47, .92);
  }
}

function bedrooms(b: Builder) {
  for (const { x, z, quilt } of beds) {
    const side = Math.sign(x);
    b.box(x, .22, z, 1.34, .42, 2.18, walnut);
    b.box(x, .48, z - 1.06, 1.36, .92, .09, wood);
    b.box(x, .52, z, 1.31, .2, 2.1, linen);
    b.box(x, .61, z + .28, 1.36, .14, 1.59, quilt);
    b.box(x, .7, z - .41, 1.38, .06, .26, pale);
    for (const offset of [.68, .77]) b.box(x, .688, z + offset, 1.37, .02, .045, maize);
    b.part('ball', x, .69, z - .77, .97, .21, .48, linen);
    b.box(x - side * 1.34, .012, z + .56, .96, .022, 1.84, linen);
    for (const i of [-1, 1]) b.box(x - side * 1.34, .026, z + .56 + .79 * i, .95, .012, .09, quilt);
    const dx = side * 3.43, dz = z < 0 ? -3.51 : .5;
    b.box(dx, .4, dz, 1.34, .8, .68, wood);
    for (let i = 0; i < 3; i++) {
      b.box(dx, .17 + .23 * i, dz + .35, 1.24, .2, .06, stone);
      b.box(dx, .17 + .23 * i, dz + .39, .25, .03, .04, walnut);
      b.box(dx + .26, .83 + .056 * i, dz, .36, .05, .28, [red, maize, quilt][i]);
    }
    b.tube(dx - .34, .96, dz, .05, .34, walnut);
    b.part('cone', dx - .34, 1.18, dz, .43, .33, .43, maize);
  }
  // The suitcase is still packed.
  b.box(-5.13, .35, 3.45, 1.12, .7, .52, turquoise);
  b.box(-5.13, .736, 3.45, .35, .07, .08, walnut);
  for (const x of [-5.48, -4.78]) b.box(x, .35, 3.45, .09, .73, .55, stone);
  b.box(-5.06, .45, 3.72, .24, .16, .02, maize, .25);
}

function lounge(b: Builder, glow: Builder) {
  b.box(3.88, .012, 2.47, 2.52, .024, 2.38, indigo);
  for (const end of [-1, 1]) {
    b.box(3.88, .03, 2.47 + end, 2.5, .012, .074, maize);
    b.box(sofa.x, .46, sofa.z + end, sofa.width, .58, .17, turquoise);
  }
  b.box(sofa.x, .21, sofa.z, sofa.width, .36, sofa.depth, walnut);
  b.box(5.75, .64, sofa.z, .24, .77, sofa.depth, turquoise);
  for (let i = -1; i <= 1; i++) {
    b.box(5.31, .45, sofa.z + i * .6, .76, .21, .58, 0x259487);
    b.box(5.51, .79, sofa.z + i * .6, .27, .5, .5, [maize, mint, red][i + 1], -.33);
  }
  const { x, z, width, depth } = desk;
  b.box(x, .75, z, width, .09, depth, walnut);
  for (const dx of [-.97, .97]) b.box(x + dx, .36, z, .08, .72, .66, dark);
  for (const dx of [-.58, .32]) {
    const cx = x + dx;
    b.box(cx, .82, z, .57, .045, .39, metal);
    for (let i = 0; i < 4; i++) b.box(cx, .845, z - .1 + .045 * i, .47, .01, .032, dark);
    b.box(cx, .845, z + .12, .14, .01, .08, pale);
    b.part('box', cx, 1.015, z - .23, .57, .39, .035, dark, 0, -.27);
    for (let i = 0; i < 6; i++) {
      const w = .12 + (i * 7 % 5) * .06;
      glow.box(cx - .22 + w / 2, 1.14 - i * .049, z - .239 + i * .014, w, .021, .012,
        i === 0 ? maize : dx > 0 ? sky : mint);
    }
  }
  b.cup(x + .87, .8, z);
  b.box(2.95, .84, z, .19, .09, .32, dark);
  for (const dx of [-.04, .04]) b.tube(2.95 + dx, 1.04, z - .1, .021, .33, dark);
  for (let i = 0; i < 4; i++) glow.box(2.89 + i * .04, .85, z + .165, .02, .018, .01, mint);
  // Power leads hanging over the desk and a trail of takeaway cartons.
  for (const cx of [3.08, 3.93]) {
    b.box(cx, .81, .91, .023, .023, .47, dark);
    b.box(cx, .42, 1.14, .023, .8, .023, dark);
    b.box(cx + .16, .036, 1.14, .34, .022, .022, dark);
    b.box(cx + .34, .066, 1.14, .19, .1, .13, pale);
  }
  for (let i = 0; i < 3; i++) b.part('box', 4.62, .08 + i * .104, 3.51, .54, .1, .54, i === 1 ? red : stone, 0, 0, i * .18);
  b.paper(3.41, .05, 3.34);
  b.cup(3.08, .04, 3.44);
  pot(b, 5.53, 0, .7);
}

function kitchen(b: Builder) {
  b.box(0, .45, -3.58, 4.5, .9, .8, turquoise);
  b.box(0, .93, -3.58, 4.56, .08, .85, stone);
  for (let i = -3; i <= 3; i++) {
    const x = i * .639;
    b.box(x, .47, -3.16, .6, .76, .05, 0x258d81);
    b.box(x, .74, -3.11, .23, .035, .06, maize);
  }
  for (let i = -9; i <= 9; i++) for (let j = 0; j < 3; j++) {
    b.box(i * .23, 1.085 + j * .23, -3.88, .222, .222, .08, linen);
    b.box(i * .23, 1.085 + j * .23, -3.835, .132, .132, .013, (i + j) % 2 ? cobalt : turquoise, .785);
  }
  b.box(0, 1.79, -3.74, 4.42, .085, .38, walnut);
  for (let i = -5; i <= 5; i++) {
    b.tube(i * .32, 1.98, -3.74, .215, .29, [maize, red, linen, turquoise][(i + 5) % 4]);
    b.tube(i * .32, 2.14, -3.74, .23, .055, wood);
  }
  b.box(-1.26, .98, -3.53, 1, .04, .61, dark);
  for (const x of [-1.48, -1.05]) b.tube(x, 1.02, -3.5, .32, .03, metal);
  b.tube(-1.48, 1.19, -3.5, .38, .32, red);
  b.tube(-1.48, 1.37, -3.5, .41, .05, linen);
  b.tube(-1.48, 1.42, -3.5, .1, .08, dark);
  b.box(.8, .98, -3.53, .85, .035, .55, metal);
  b.box(.8, 1, -3.53, .71, .016, .44, indigo);
  b.tube(.8, 1.17, -3.82, .052, .37, metal);
  b.box(.8, 1.35, -3.7, .057, .05, .29, metal);
  b.cup(-.44, .98, -3.41);
  pot(b, 1.8, .98, -3.53, .6);
}

function party(b: Builder, glow: Builder) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const x = s * (2.28 - .17 * Math.cos(i * 1.8)), y = 1.8 + .07 * i, z = -2.98 - .26 * Math.sin(i);
      b.part('ball', x, y, z, .45, .29, .42, i % 2 ? 0x457832 : 0x77903a);
      b.part('ball', x - .14 * s, y + .06, z + .16, .24, .22, .25, i % 3 ? 0xeb3980 : 0xf976a7);
    }
  }
  // A low swag along the kitchen and a second across the courtyard.
  for (const z of [-2.82, -.95]) {
    const height = (x: number) => 2.26 + .087 * x * x;
    for (let i = -10; i < 10; i++) {
      const x = i * .24, dy = height(x + .24) - height(x);
      b.box(x + .12, height(x + .12), z, Math.hypot(.24, dy) + .01, .025, .025, walnut, Math.atan2(dy, .24));
      if (i % 2) {
        b.tube(x, height(x) - .048, z, .054, .1, walnut);
        glow.part('ball', x, height(x) - .14, z, .115, .155, .115, 0xffea9a);
      } else if (z < -2) {
        b.part('cone', x, height(x) - .17, z, .25, .32, .034, [red, sky, maize, mint][(i + 10) / 2 % 4], Math.PI);
      }
    }
    if (z > -2) for (const x of [-2.4, 2.4]) b.tube(x, 1.41, z, .07, 2.82, walnut);
  }
  b.tube(0, .937, .12, .244, .02, red);
  for (const x of [-.4, 0, .4]) {
    b.tube(x, .805, x ? .18 : -.22, .17, .035, maize);
    b.tube(x + .16, .843, x ? -.02 : -.27, .084, .145, turquoise);
  }
}

export function createHouse() {
  const b = new Builder(), glow = new Builder();
  shell(b);
  kitchen(b);
  bedrooms(b);
  lounge(b, glow);
  party(b, glow);
  // The left windowsill carries Farmer's pot on return visits.
  const x = -4.43, z = -3.68;
  b.tube(x, 1.035, z, .21, .18, 0xb4532b);
  b.tube(x, 1.12, z, .25, .05, 0xec8751);
  b.tube(x, 1.15, z, .21, .015, walnut);
  const sprout = new Builder();
  sprout.part('ball', x, 1.24, z, .026, .21, .026, 0x458339);
  for (const side of [-1, 1])
    sprout.part('ball', x + side * .078, 1.32, z, .21, .056, .11, 0x84c646, side * .63);
  const seedling = sprout.build();
  seedling.root.name = 'windowsill-sprout';
  seedling.root.visible = false;
  const room = b.build(), lights = glow.build(), table = createDinnerTable();
  const unlit = new MeshBasicMaterial();
  for (const part of lights.root.children) {
    if (part instanceof InstancedMesh) {
      part.material = unlit;
      part.castShadow = false;
    }
  }
  const object = new Group();
  object.name = 'old-town-courtyard';
  object.add(room.root, lights.root, table.object, seedling.root);
  return {
    object,
    setPlanted(planted: boolean) { seedling.root.visible = planted; },
    dispose() {
      object.removeFromParent();
      seedling.dispose();
      room.dispose();
      lights.dispose();
      unlit.dispose();
      table.dispose();
    },
  };
}
