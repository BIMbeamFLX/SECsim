import { Builder, blue, brass, clay, dark, ink, metal, oak, pale } from './kit';
import { STATION_X, type Interior, type Prop } from './rooms';
import { furnish } from './stations';

/** Each time slice of the flat shares the same windowsill. */
export function hasHomePlanter(id: string) {
  return id === 'old-town-flat' || id === 'bare-flat' || id === 'friday-bedroom';
}

/** Cutaway with a continuous aisle, colour-batched surfaces and a clear view into each station. */
export function buildInterior(room: Interior, activated: ReadonlySet<Prop> = new Set(),
  dressing: { planted?: boolean; maxiLooksUp?: boolean } = {}) {
  const b = new Builder();
  b.box(0, -.15, 0, 6.4, .29, 4.25, dark);
  const tile = room.finish === 'tile', wood = room.finish === 'timber', stone = room.finish === 'basalt';
  const floor = wood ? [0x946e4d, 0x8d6748] : stone ? [0x726e65, 0x625e56] : [0xbeb8a8, 0xaaa99a];
  for (let iz = 0; iz < 6; iz++) for (let ix = 0; ix < (wood ? 3 : 8); ix++) {
    const w = 6.36 / (wood ? 3 : 8);
    b.box(-3.18 + w * (ix + .5), -.003, -2.1 + (iz + .5) * .7, w - .018, .02, .686, floor[(ix + iz) % 2]);
  }
  if (room.id === 'old-town-flat') {
    b.box(.80, .026, .42, 2.42, .026, 1.42, clay);
    for (const z of [-.18, 1.02]) b.box(.8, .042, z, 2.27, .008, .065, pale);
    for (const x of [-.29, 1.89]) b.box(x, .043, .42, .06, .009, 1.21, pale);
  } else if (room.id === 'bare-flat') {
    for (let iz = 0; iz < 2; iz++) for (let ix = 0; ix < 3; ix++)
      b.box(.80 + (ix - 1) * .795, .012, .42 + (iz - .5) * .7,
        .78, .012, .683, (ix + iz) % 2 ? 0xd8d0bd : 0xc9c4b6);
  }
  b.box(0, 1.35, -2.09, 6.4, 2.7, .13, stone ? 0x817d72 : 0xdad1b9);
  b.box(-3.14, .69, -.2, .12, 1.38, 3.74, stone ? 0x67665f : 0xc8bda4);
  b.box(0, .45, -1.995, 6.3, .9, .08, room.trim); b.box(0, .92, -1.96, 6.31, .07, .10, pale);
  if (wood) {
    for (const x of [-3.03, -1.06, 1.06, 3.03])
      b.box(x, 1.72, -1.99, .1, 1.53, .14, oak);
    b.box(0, 2.58, -1.99, 6.32, .18, .19, oak);
    for (let j = 0; j < 6; j++)
      b.box(-2.38 + j % 3 * 1.9, .012, -1.86 + j * .7, .75 + j * .08, .006, .015, 0x755437);
  } else if (stone) {
    for (let row = 0; row < 4; row++) for (let i = 0; i < 10; i++) {
      const x = -2.85 + i * .59 + (row % 2) * .21;
      b.box(x, 1.15 + row * .37, -2.005, .54 + .025 * ((i + row) % 3), .32, .06,
        [0x726d61, 0x7b786a, 0x6c6a61][(i + row * 2) % 3]);
    }
  } else if (tile) {
    for (let i = 0; i < 18; i++) {
      const x = -2.98 + i * .35;
      b.box(x, .60, -1.94, .16, .16, .025, pale, Math.PI / 4);
      b.box(x, .60, -1.924, .065, .065, .019, blue, Math.PI / 4);
    }
    for (const side of [-1, 1]) {
      b.box(side * .83, 1.84, -1.94, .36, .91, .05, room.trim);
      for (let j = 0; j < 7; j++)
        b.box(side * .83, 1.50 + j * .102, -1.90, .27, .055, .035, 0x405f5d);
    }
  } else {
    b.box(0, 2.56, -1.978, 6.35, .06, .07, metal);
    for (const x of [-2.83, 2.83]) b.box(x, 1.89, -1.97, .04, 1.28, .05, metal);
  }
  // Street shutter with sky and a sill, or the high basement vent.
  b.box(0, 1.82, -1.98, 1.24, .91, .10, oak);
  b.box(0, 1.82, -1.905, 1.12, .78, .06, stone ? 0x56585a : 0x9eafb0);
  b.box(0, 1.82, -1.86, .055, .80, .05, pale); b.box(0, 1.43, -1.88, 1.38, .08, .29, pale);
  if (stone) for (let i = 0; i < 4; i++) b.box(0, 1.54 + i * .15, -1.84, 1.11, .05, .06, dark);
  if (hasHomePlanter(room.id)) {
    b.tube(-.37, 1.54, -1.80, .21, .18, clay);
    b.tube(-.37, 1.63, -1.80, .235, .055, clay);
    b.tube(-.37, 1.66, -1.80, .192, .012, dark);
    if (dressing.planted) {
      b.tube(-.37, 1.73, -1.80, .02, .14, 0x64824c);
      for (const side of [-1, 1]) b.part('ball', -.37 + side * .046, 1.81, -1.80,
        .115, .044, .06, side > 0 ? 0x96ae67 : 0x658b49, side * .55);
    }
  }
  if (room.id === 'avo-balcony') {
    for (let j = 0; j < 16; j++)
      b.box(-2.93 + j * .39, .39, 1.96, .038, .78, .038, ink);
    b.box(0, .80, 1.96, 6.15, .07, .08, dark);
    b.box(0, .22, 1.96, 6.15, .05, .06, ink);
    b.box(.70, 2.38, -1.32, 2.9, .023, .024, dark);
    for (const [i, x] of [.18, .84, 1.46].entries())
      b.box(x, 2.08, -1.30, .46, .61, .025, [pale, blue, clay][i], .035);
  }
  if (room.id === 'avo-kitchen' || room.id === 'avo-balcony') {
    // The Maxi's backwards cap, moon-print shirt and gilded phone are fixed in W4–W5.
    const x = 2.79, z = -1.08, skin = 0xbb8f72, shirt = 0x2e3133;
    const search = room.id === 'avo-kitchen';
    for (const side of [-1, 1]) {
      b.box(x + side * .099, .43, z, .16, .8, .20, ink);
      b.box(x + side * .099, .08, z + .03, .17, .11, .29, dark);
      b.box(x + side * .235, 1.20, z + .02, .13, .33, .17, shirt, side * .08);
      if (search) {
        b.box(x + side * .145, .80, z + .084, .16, .12, .047, dark, side * .21);
        b.part('box', x + side * .216, .973, z + .093, .097, .22, .12, skin, -side * .36, -.28);
        b.part('ball', x + side * .174, .856, z + .143, .111, .125, .078, skin);
      } else b.box(x + side * .245, .98, z + .055, .10, .24, .13, skin);
    }
    b.box(x, 1.1, z, .43, .58, .23, shirt);
    b.part('ball', x - .07, 1.23, z + .121, .12, .12, .015, pale);
    b.part('ball', x - .042, 1.248, z + .130, .10, .10, .013, shirt);
    const turn = search && dressing.maxiLooksUp;
    b.part('ball', x, 1.55, z, .29, .39, .28, skin);
    b.part('ball', x, 1.69, z, .31, .19, .31, blue);
    b.part('box', x + (turn ? .15 : 0), 1.66, z - (turn ? .08 : .175),
      .27, .038, .23, blue, 0, 0, turn ? -.98 : 0);
    b.part('ball', x - (turn ? .118 : 0), 1.52, z + (turn ? .08 : .143),
      .057, .071, .055, skin);
    for (const dx of [-.055,.055]) b.part('ball', x + (turn ? -.075 : 0) + dx, search && !turn ? 1.51 : 1.56,
      z + (turn ? .092 : .131), .034, .031, .022, ink);
    if (search) {
      b.box(2.22, .931, -1.12, .132, .035, .215, brass);
      b.box(2.22, .951, -1.12, .110, .014, .185, dark);
    } else {
      b.box(x - .238, .94, z + .14, .12, .21, .033, brass);
      b.box(x - .238, .94, z + .164, .098, .176, .014, blue);
    }
    if (room.id === 'avo-kitchen') {
      for (let i = 0; i < 4; i++) b.tube(.99 + (i % 2) * .085, .909 + .015 * Math.floor(i / 2),
        -1.49, .08, .012, brass);
    }
  }
  if (room.id === 'tube-post') {
    // Racoodni is half inside the bin under the boards, a paper capsule in his paws.
    b.tube(2.77, .34, -.87, .54, .68, 0x69797a);
    b.tube(2.77, .66, -.87, .58, .07, metal);
    b.tube(2.77, .70, -.87, .49, .014, dark);
    b.part('ball', 2.75, .79, -.85, .42, .39, .37, 0x77726a);
    b.part('ball', 2.73, 1.00, -.77, .35, .30, .30, 0x807a70);
    for (const side of [-1, 1]) {
      b.part('cone', 2.73 + .125 * side, 1.15, -.80, .11, .14, .11, dark);
      b.part('ball', 2.73 + .070 * side, 1.01, -.635, .13, .076, .045, dark);
    }
    b.part('ball', 2.73, .967, -.612, .13, .09, .08, pale);
    b.part('tube', 2.69, .87, -.66, .055, .25, .055, pale, 1.27);
  }
  room.stations.forEach(({ prop }, i) => {
    b.ox = STATION_X[i]; b.oz = -1.30; furnish(b, prop, activated.has(prop));
  });
  if (room.id === 'firmware-workbench' || room.id === 'signal-gallery') {
    b.ox = STATION_X[1]; b.oz = -1.30;
    b.tube(.77, .916, -.25, .26, .045, metal);
    b.box(.77, 1.27, -.25, .032, .70, .032, dark);
    b.box(.59, 1.61, -.25, .40, .034, .034, dark);
    b.part('cone', .40, 1.57, -.25, .28, .17, .28, metal);
    b.tube(.40, 1.48, -.25, .23, .018, 0xf3e5cc);
  }
  return b.build();
}
