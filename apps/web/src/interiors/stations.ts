import { Builder, blue, brass, clay, dark, ink, metal, oak, pale } from './kit';
import { COURIER_SCREEN_ART, PRESS_LABEL_ART, READING_LIST_ART } from './papers';
import type { Prop } from './rooms';

/**
 * Faces of the painted planes, in metres: a reading list as big as its paper (0.54 x 0.74, the
 * 256 x 352 picture), the courier screen over the lit glass at the 512 x 296 aspect (it laps
 * 2 cm onto the bezel top and bottom, inside the 1.08 x 0.62 case), and the press label as big
 * as the paper on the reader (0.32 x 0.23, the 256 x 184 picture).
 */
export const PLANE_FACES = {
  readingList: [.54, .74],
  courierScreen: [1, 1 / (512 / 296)],
  pressLabel: [.32, .23],
} as const;

/** Draw the silhouette, working surface and contact points for one interactive station. */
export function furnish(b: Builder, prop: Prop, active: boolean, painted = false) {
  switch (prop) {
    case 'dinner': case 'kitchen':
      b.table(); b.tube(0, 1.07, -.08, .55, .35, blue); b.tube(0, 1.26, -.08, .59, .06, metal);
      b.tube(0, 1.31, -.08, .09, .055, dark);
      for (const side of [-1, 1]) b.box(side * .32, 1.11, -.08, .16, .07, .09, dark);
      const settings = prop === 'dinner' ? [[-.72, .15], [.72, .15], [.44, -.25]]
        : [[-.62, .12], [.62, .12]];
      for (const [x, z] of settings) {
        b.tube(x, .913, z, .35, .034, pale);
        b.cup(x + Math.sign(x) * .22, .90, z + .08);
      }
      if (prop === 'kitchen') {
        b.box(0, 1.82, -.51, 2, .09, .36, oak); b.screen(.35, 2.03, -.5, .5, .34, 0x141a1d);
        for (const x of [-.74, -.5]) b.tube(x, 2, -.51, .15, .26, pale);
      }
      break;
    case 'bed':
      b.box(-.3, .25, 0, 1.47, .36, 1.18, oak); b.box(-.3, .5, 0, 1.43, .20, 1.17, pale);
      b.box(-.3, .61, .19, 1.45, .055, .72, blue); b.box(-.3, .66, -.39, .87, .15, .27, 0xf7eadc);
      b.box(.7, .31, -.2, .46, .62, .5, oak); b.tube(.7, .8, -.25, .06, .38, brass);
      b.part('cone', .7, 1.02, -.25, .4, .25, .4, pale); break;
    case 'bare-floor':
      // The floor itself carries the missing rug's pale outline; the room is empty.
      break;
    case 'signed-board':
      b.box(0, 1.44, -.20, 1.76, 1.32, .13, oak);
      b.box(0, 1.44, -.12, 1.62, 1.18, .05, 0xae865b);
      // Painted notice sheets (papers.ts) replace the plain papers, photos, lines and pins.
      if (!painted) for (const x of [-.52, 0, .52]) {
        b.box(x, 1.47, -.078, .44, .84, .027, pale);
        b.part('ball', x, 1.69, -.05, .135, .135, .022, 0x50923f);
        for (const y of [1.48, 1.38, 1.28]) b.box(x, y, -.04, .32, .025, .015, ink);
        b.part('ball', x - .19, 1.82, -.04, .035, .035, .02, brass);
      }
      for (const x of [-.61, .61]) b.box(x, .42, -.20, .075, .84, .08, oak);
      break;
    case 'messages':
      b.table(1.38, .78);
      b.box(0, .931, .04, .25, .075, .45, brass);
      b.box(0, .973, .04, .214, .015, .391, dark);
      for (const z of [-.044, .092]) b.box(0, .985, z, .153, .009, .075, pale);
      break;
    case 'account': case 'checker': {
      b.table(1.74);
      b.screen(0, 1.32, -.19, 1.08, .62, prop === 'account' ? 0x637668 : 0x59546d);
      b.box(0, .929, .08, 1.06, .075, .51, metal);
      // The painted screen carries its own avatar circle and seal ring; the boxes stand in.
      const face = COURIER_SCREEN_ART[prop];
      if (b.has(face)) {
        const [w, h] = PLANE_FACES.courierScreen;
        b.plane(face, 0, 1.32, -.136, w, h, { glow: true });
      } else for (const x of [-.23, .23]) {
        b.box(x, 1.38, -.13, .21, .19, .015, pale);
        b.part('ball', x, 1.405, -.114, .073, .073, .017, ink);
      }
      b.paper(-.62, .912, .03); break;
    }
    case 'satchel':
      b.table(); b.box(-.30, 1.17, -.05, .73, .48, .36, 0x876c43);
      b.box(-.30, 1.35, .146, .55, .18, .052, oak);
      for (const x of [-.54, -.09]) b.box(x, 1.22, .153, .046, .29, .023, brass);
      b.box(-.30, 1.46, -.03, .36, .055, .06, dark);
      for (const x of [.32, .68]) b.paper(x, .913, .03);
      break;
    case 'bay-window':
      b.box(0, 1.58, -.50, 2.21, 1.33, .10, oak);
      b.box(0, 1.58, -.43, 2.07, 1.19, .06, 0x314153);
      b.box(0, 1.29, -.386, 2.06, .49, .03, 0x293b47);
      for (let i = 0; i < 18; i++) {
        const x = -.9 + i * .103, y = 1.39 + .14 * Math.sin(i * .73);
        b.part('ball', x, y, -.36, .03, .027, .018, 0xefae71);
      }
      b.box(0, 1.6, -.33, .045, 1.18, .05, oak);
      b.box(0, .91, -.43, 2.23, .08, .3, pale); break;
    case 'relay-board': {
      b.table();
      b.box(-.1, .923, 0, .62, .055, .45, 0x506b5d);
      b.box(-.15, .978, -.065, .20, .058, .18, dark);
      for (let i = 0; i < 7; i++) b.box(-.32 + i * .06, .979, -.167, .026, .065, .035, brass);
      b.box(.225, .98, .02, .11, .091, .125, metal);
      const plugX = active ? .328 : .53;
      b.box(plugX, .974, .02, .16, .075, .094, dark);
      b.box((plugX + .93) / 2, .950, .02, .93 - plugX, .033, .035, ink);
      b.part('ball', -.29, .98, .16, .07, .045, .07, active ? 0xb186f0 : dark);
      break;
    }
    case 'failed-radio':
      b.table();
      for (const x of [-.58, .52]) {
        b.box(x, 1.02, -.12, .58, .24, .40, ink);
        b.tube(x - .20, 1.41, -.20, .036, .59, metal);
        b.box(x, 1.035, .091, .34, .135, .018, brass);
        b.box(x - .075, 1.03, .104, .058, .061, .014, x < 0 ? blue : pale);
        b.box(x + .075, 1.03, .104, .063, .061, .014, dark);
      }
      b.paper(-.28, .91, .27); break;
    case 'parcel':
      b.table(); b.box(-.15, 1.05, -.03, .74, .31, .52, 0xac8664);
      b.box(-.15, 1.204, -.03, .61, .038, .42, dark);
      b.box(-.15, 1.25, active ? -.33 : -.03, .77, .047, .54, 0xb9956d);
      if (active) {
        b.box(-.15, 1.24, .01, .47, .065, .29, ink);
        b.box(.50, .926, .08, .22, .05, .14, metal);
      }
      b.paper(.58, .91, -.05); break;
    case 'capsules':
      for (let i = 0; i < 4; i++) {
        const x = -.79 + i * .5, accent = [blue, brass, 0x766089, clay][i];
        b.tube(x, 1.34, -.2, .22, 2.5, metal);
        for (const y of [.42, 1.9]) b.tube(x, y, -.2, .28, .13, accent);
        b.box(x, .78, -.04, .36, .45, .35, ink);
        b.box(x, .81, .145, .23, .22, .02, dark);
      }
      b.table(2.2, .5); b.part('tube', .42, 1.02, .11, .17, .58, .17, brass, 1.57);
      break;
    case 'notice': {
      b.box(0, 1.34, -.18, 1.95, 1.32, .16, oak);
      b.box(0, 1.34, -.088, 1.78, 1.15, .03, 0xb38a57);
      const lists = [READING_LIST_ART.brainorb, READING_LIST_ART.shadrach];
      for (const [i, x] of [-.44, .42].entries()) {
        b.box(x, 1.35, -.058, .54, .74, .025, pale, x * .09);
        b.tube(x, .4, -.18, .09, .8, dark);
        // The painted list on the paper's face; the blue lines stand in until it loads.
        if (b.has(lists[i])) {
          const [w, h] = PLANE_FACES.readingList;
          b.plane(lists[i], x, 1.35, -.0445, w, h, { rz: x * .09 });
        } else for (let j = 0; j < 3; j++) b.box(x, 1.52 - j * .16, -.036, .33, .035, .018, blue);
      } break;
    }
    case 'guest':
      b.table();
      for (const x of [-.52, .52]) {
        b.box(x, 1.25, 0, .82, .67, .54, ink);
        b.screen(x, 1.29, .27, .78, .53, 0x84a2ab); b.box(x, 1.22, .334, .53, .065, .04, dark);
        b.box(x, 1.58, .02, .82, .05, .61, metal);
      } break;
    case 'reader':
      b.table(); b.box(-.31, .99, -.08, .85, .18, .52, dark);
      b.box(-.61, 1.24, -.2, .14, .50, .2, metal);
      b.box(-.34, 1.47, -.2, .66, .13, .18, metal);
      b.tube(-.15, 1.25, -.17, .17, .34, brass);
      if (b.has(PRESS_LABEL_ART)) {
        // The printed label, face up on its paper, its top towards the press.
        const [w, h] = PLANE_FACES.pressLabel;
        b.box(-.2, 1.09, -.04, w, .016, h, pale);
        b.plane(PRESS_LABEL_ART, -.2, 1.0985, -.04, w, h, { rx: -Math.PI / 2 });
      } else b.paper(-.2, 1.09, -.04);
      for (const x of [.44, .75]) { b.box(x, .939, .04, .15, .08, .4, ink); b.box(x, .937, .28, .12, .05, .10, metal); }
      break;
    case 'pingpong': case 'pool': {
      const pool = prop === 'pool';
      b.table(2.55, 1.17, pool ? 0x376955 : 0x437985);
      if (pool) {
        for (const side of [-1, 1]) {
          b.box(side * 1.21, .96, 0, .10, .13, 1.17, oak);
          b.box(0, .96, side * .535, 2.52, .13, .10, oak);
          for (const x of [-1.18, 0, 1.18]) b.tube(x, 1.025, side * .50, .13, .015, dark);
        }
        b.part('tube', -.19, 1.02, -.23, .025, 1.7, .025, pale, 1.57, -.12);
      } else {
        b.box(0, 1.03, 0, .025, .22, 1.26, ink);
        b.box(0, 1.154, 0, .032, .026, 1.26, pale);
        b.box(0, .922, .01, 2.38, .009, .014, pale);
      }
      b.part('ball', .69, .979, .18, .10, .10, .10, pale);
      break;
    }
    case 'cards': case 'till':
      b.table(2.12, .92, prop === 'cards' ? 0x616b52 : undefined);
      b.cup(-.73, .924, -.14); b.cup(.65, .924, -.18);
      if (prop === 'till') {
        b.box(0, 1.05, 0, .60, .31, .44, metal); b.screen(0, 1.33, -.05, .45, .28);
      } else for (const [i, x] of [-.30, 0, .30].entries()) {
        b.paper(x, .925, .18); b.tube(x, .938, .18, .04 + .018 * i, .008, clay);
      } break;
    case 'phone':
      b.table(1.2, .82); b.box(0, .927, 0, .32, .07, .61, brass);
      b.box(0, .968, 0, .27, .02, .52, 0x587eac);
      b.box(0, .98, .08, .20, .008, .025, pale); break;
    case 'ridge':
      b.table(); b.box(0, .94, -.02, 1.94, .09, .71, blue);
      for (let i = 0; i < 5; i++)
        b.part('cone', -.71 + i * .34, 1.12 + .04 * i, -.12, .62, .38 + i * .07, .49, 0x687454);
      b.box(.4, 1.02, .21, .31, .11, .13, pale); break;
    case 'radio': case 'router':
      b.table(1.75); b.box(0, 1.09, -.02, .92, .38, .49, ink);
      b.screen(-.1, 1.11, .24, .51, .23, prop === 'router' ? dark : 0x80927b);
      for (const x of [-.38, .38]) b.tube(x, 1.66, -.16, .035, .79, dark);
      b.box(.31, 1.10, .25, .12, .13, .07, metal); break;
    case 'basket': {
      for (const x of [-.95, .95]) b.box(x, 1.19, 0, .09, 2.37, .12, oak);
      b.box(0, 2.28, 0, 1.96, .025, .035, pale);
      const centre = active ? .55 : -.54;
      for (const x of [centre - .21, centre + .21]) b.box(x, 1.63, 0, .025, 1.3, .025, pale);
      b.tube(centre, .87, 0, .57, .38, oak);
      for (const y of [.73, .89, 1.06]) b.tube(centre, y, 0, .59, .032, brass);
      b.paper(centre, 1.08, 0); break;
    }
    case 'candle':
      b.table(1.45); b.tube(0, .933, 0, .36, .07, brass); b.tube(0, 1.12, 0, .11, .35, pale);
      b.tube(0, 1.31, 0, .019, .044, dark);
      if (active) b.part('cone', 0, 1.38, 0, .080, .16, .080, 0xffe4a5);
      b.box(.33, .925, .14, .20, .06, .13, clay); break;
    case 'bulb':
      b.box(0, 2.36, -.27, .024, .82, .024, dark);
      b.part('cone', 0, 1.97, -.27, .52, .22, .52, metal);
      b.part('ball', 0, 1.86, -.27, .18, .21, .18, 0xffebbf); break;
    case 'registry': case 'tickets':
      if (prop === 'registry') {
        b.box(0, .49, 0, 2.12, .98, .85, 0x85958b);
        b.box(0, 1.02, 0, 2.24, .09, .98, pale);
        for (const x of [-.97, .97]) b.box(x, 1.58, -.13, .07, 1.1, .09, metal);
        b.box(0, 2.14, -.13, 2.03, .08, .09, metal);
        b.box(0, 1.62, -.13, .72, .06, .10, metal);
      } else {
        b.tube(0, .58, 0, .13, 1.15, metal); b.tube(0, .04, 0, .56, .08, dark);
        b.box(0, 1.28, 0, .64, .35, .38, clay); b.box(0, 1.22, .19, .40, .06, .09, dark);
        b.box(0, 1.14, .24, .22, .15, .02, pale); b.screen(0, 1.82, -.22, .75, .35, 0x495655);
      } break;
    case 'envelopes': case 'wallet': case 'laptop':
      b.table();
      if (prop === 'envelopes') {
        for (let i = 0; i < 3; i++) b.box(-.63 + i * .55, .92, .02, .43 - .06 * i, .05, .32 - .04 * i, [clay, brass, pale][i]);
      } else if (prop === 'wallet') {
        b.box(-.35, 1.07, -.05, .67, .34, .46, oak); b.box(-.35, 1.25, -.05, .70, .05, .49, brass);
        b.box(.44, .94, .05, .23, .08, .38, dark); b.box(.44, .986, .01, .16, .017, .13, blue);
      } else {
        b.screen(-.26, 1.22, -.2, .88, .57, ink); b.box(-.26, .922, .04, .9, .05, .51, metal);
        for (let j = 0; j < 4; j++) b.box(-.26, .952, -.09 + .075 * j, .70, .008, .027, dark);
        b.paper(.57, .916, .04);
      } break;
    case 'fungi':
      b.box(0, 1.02, -.16, 1.87, .12, .74, oak);
      b.box(0, 1.16, -.12, 1.45, .18, .49, 0x5d4f3a);
      for (const [x, y, w] of [[-.30, 1.50, .47], [.29, 1.42, .34]]) {
        b.tube(x, (y + 1.24) / 2, -.12, .12, y - 1.24, pale);
        b.part('ball', x, y, -.12, w, w * .44, w, clay);
        b.box(x + .17, 1.36, .11, .08, .18, .055, metal);
      } break;
    case 'sensor':
      b.table(1.7); b.box(0, 1.10, -.06, .83, .39, .41, oak);
      b.screen(-.16, 1.13, .15, .41, .21, 0x729981);
      b.part('tube', .23, 1.12, .2, .16, .09, .16, metal, 0, Math.PI / 2);
      b.box(.23, 1.12, .253, .016, .11, .018, dark, active ? -.7 : .7);
      for (let i = 0; i < 5; i++)
        b.box(-.29 + .066 * i, 1.13, .212, .025, active ? .027 : .03 + (i % 3) * .03, .008, ink);
      b.box(-.52, .92, -.08, .48, .032, .04, dark); break;
    case 'machines': case 'rack': {
      const count = prop === 'machines' ? 3 : 1;
      const w = count === 1 ? 1.12 : .48, h = count === 1 ? 2.0 : .85;
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * .69;
        b.box(x, h / 2, 0, w, h, .52, dark);
        for (let j = 0; j < 5; j++) {
          const y = .14 + j * h * .18;
          b.box(x, y, .28, w * .86, h * .12, .06, metal);
          b.box(x - w * .25, y, .317, w * .20, .027, .014, ink);
          b.part('ball', x + w * .26, y, .318, .042, .042, .03, 0x8fba91);
        }
      } break;
    }
    case 'drain':
      b.box(0, 1.06, -.22, 1.18, 2.12, .18, metal);
      b.box(0, 1.07, -.11, .98, 1.94, .055, ink);
      b.tube(.71, 1.18, -.18, .14, 2.36, metal);
      b.part('tube', .89, .23, -.18, .14, .47, .14, metal, Math.PI / 2);
      b.box(.73, .016, .12, .46, .012, .37, blue); b.box(.32, 1, -.043, .20, .06, .09, brass);
      break;
    case 'bottle':
      b.table(1.55); b.tube(-.33, 1.21, -.03, .31, .63, 0x665337);
      b.part('cone', -.33, 1.57, -.03, .31, .18, .31, 0x665337);
      b.tube(-.33, 1.73, -.03, .11, .22, 0x665337); b.tube(-.33, 1.84, -.03, .12, .04, brass);
      b.paper(.31, .91, .06); break;
  }
}
