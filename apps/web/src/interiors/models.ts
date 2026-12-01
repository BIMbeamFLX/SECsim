import { Builder, blue, brass, clay, dark, ink, metal, oak, pale } from './kit';
import { STATION_X, type Interior, type Prop } from './rooms';
import { furnish } from './stations';
import { createDawnSheets, dawnBoardPicture } from './papers';
import { NOTICES } from './courier';

/** Each time slice of the flat shares the same windowsill. */
export function hasHomePlanter(id: string) {
  return id === 'old-town-flat' || id === 'bare-flat' || id === 'friday-bedroom';
}

/** Cutaway with a continuous aisle, colour-batched surfaces and a clear view into each station. */
export function buildInterior(room: Interior, activated: ReadonlySet<Prop> = new Set(),
  dressing: { planted?: boolean } = {}) {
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
  const roofView = room.id === 'old-town-flat' || room.id === 'bare-flat';
  if (roofView) {
    // Shallow relief behind the sash: warm roofs against the cooler uphill houses.
    for (const [x, width, top, tint] of [[-.36, .36, 1.89, 0xc5b7a3], [.04, .39, 1.95, 0xd9c9ac],
      [.37, .29, 2.02, 0xc3b5a5]]) {
      b.box(x, (1.44 + top) / 2, -1.864, width, top - 1.44, .012, tint);
      b.box(x, top, -1.855, width, .043, .012, 0xac6852, .08);
    }
    for (const [x, width, top] of [[-.30, .48, 1.73], [.19, .47, 1.80]]) {
      b.box(x, (1.44 + top) / 2, -1.844, width, top - 1.44, .012, pale);
      b.box(x, top, -1.834, width, .065, .012, clay, -.09);
      for (const side of [-1, 1]) b.box(x + side * .11, top - .11, -1.833, .043, .076, .012, ink);
    }
  }
  b.box(0, 1.82, roofView ? -1.81 : -1.86, .055, .80, .05, pale); b.box(0, 1.43, -1.88, 1.38, .08, .29, pale);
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
    // The gold-plated SicherPhone goes dark in the kitchen.
    if (room.id === 'avo-kitchen') {
      b.box(2.22, .931, -1.12, .132, .035, .215, brass);
      b.box(2.22, .951, -1.12, .110, .014, .185, dark);
    } else {
      b.box(2.73, .96, -1.72, .65, .07, .38, oak);
      b.box(2.73, 1.010, -1.70, .132, .035, .215, brass);
      b.box(2.73, 1.033, -1.70, .11, .014, .185, blue);
    }
    if (room.id === 'avo-kitchen') {
      for (let i = 0; i < 4; i++) b.tube(.99 + (i % 2) * .085, .909 + .015 * Math.floor(i / 2),
        -1.49, .08, .012, brass);
    }
  }
  if (room.id === 'old-town-flat') {
    b.box(2.15, .632, -1.36, .106, .018, .20, dark);
    b.box(2.15, .644, -1.36, .088, .008, .165, blue);
  }
  if (room.id === 'tube-post') {
    // Racoodni is half inside the bin under the boards, a paper capsule at his front paws:
    // it lies on the lid across his snout (cast.ts stands him at yaw -.4), clear of his head.
    b.tube(2.77, .34, -.87, .54, .68, 0x69797a);
    b.tube(2.77, .66, -.87, .58, .07, metal);
    b.tube(2.77, .70, -.87, .49, .014, dark);
    b.part('tube', 2.678, .73, -.647, .045, .17, .045, pale, Math.PI / 2, 0, -.4);
  }
  // The captain's notices hang as painted sheets once their picture is in (papers.ts).
  const painted = dawnBoardPicture() !== null;
  room.stations.forEach(({ prop }, i) => {
    b.ox = STATION_X[i]; b.oz = -1.30; furnish(b, prop, activated.has(prop), painted);
  });
  if (room.id === 'firmware-workbench' || room.id === 'signal-gallery') {
    b.ox = STATION_X[1]; b.oz = -1.30;
    b.tube(.77, .916, -.25, .26, .045, metal);
    b.box(.77, 1.27, -.25, .032, .70, .032, dark);
    b.box(.59, 1.61, -.25, .40, .034, .034, dark);
    b.part('cone', .40, 1.57, -.25, .28, .17, .28, metal);
    b.tube(.40, 1.48, -.25, .23, .018, 0xf3e5cc);
  }
  const model = b.build();
  const board = room.stations.findIndex(s => s.prop === 'signed-board');
  const sheets = board >= 0 && painted
    ? createDawnSheets(STATION_X[board], -1.30, NOTICES.map(n => n.signer)) : null;
  if (!sheets) return model;
  model.root.add(sheets.root);
  return { root: model.root, dispose() { model.dispose(); sheets.dispose(); } };
}
