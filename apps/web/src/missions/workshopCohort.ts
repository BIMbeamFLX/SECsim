import { Group, type Object3D } from 'three';
import { Builder } from '../interiors/kit';
import { mountRosterFigure, type RosterId } from '../npc/rosterFigures';

const VISITORS: readonly [RosterId, number, number, number][] = [
  ['farmer', 151.0, 734.0, 1.7], ['handpacker', 159.8, 740.7, 1.72],
  ['honeybadger', 161.5, 734.8, 1.61], ['saltmonster', 150.3, 739.8, 1.95],
];
// [x, table centre, side, jacket, hood, visor]. All six sit on the existing long benches.
const SEATS = [
  [152.8, 734.6, -1, 0x7c353f, 0x593039, 0xfacf75],
  [155.5, 734.6, -1, 0x41736a, 0x214943, 0x9bc4ae],
  [158.3, 734.6, -1, 0x5c6682, 0x30374b, 0x95a8d6],
  [152.8, 738.6, -1, 0x476784, 0x293d50, 0x85b8b6],
  [157.1, 738.6, 1, 0xb37542, 0x623f35, 0xdbbc92],
  [159.3, 738.6, 1, 0x75506a, 0x473048, 0xe3a2ab],
] as const;

/** Four visitors and six seated nyms join the ten regulars and the player for team choice. */
export function mountWorkshopCohort(world: Object3D, ground: (x: number, z: number) => number) {
  const group = new Group(), builder = new Builder();
  group.name = 'Wednesday workshop visitors';
  world.add(group);
  const release = VISITORS.map(([id, x, z, heightM]) => mountRosterFigure(group, {
    id, x, y: ground(x, z), z, heightM, maxWidthM: 1.1,
    yaw: Math.atan2(156 - x, 736.5 - z),
  }));
  for (const [i, seat] of SEATS.entries()) {
    const [x, table, side, jacket, hood, visor] = seat;
    const z = table + side * .85;
    const y = Math.max(ground(152, table), ground(160, table));
    builder.part('ball', x, y + .78, z, .43, .62, .31, jacket);
    builder.part('ball', x, y + 1.22, z, .30, .35, .29, hood);
    builder.box(x, y + 1.24, z - side * .133, .22, .073, .045, visor);
    if (i % 3 === 0) {
      builder.box(x, y + 1.34, z - side * .09, .31, .045, .27, jacket);
    } else if (i % 3 === 1) {
      builder.box(x, y + 1.39, z, .24, .034, .05, hood);
      for (const dx of [-.148, .148]) builder.part('ball', x + dx, y + 1.22, z, .08, .15, .14, visor);
    } else {
      builder.box(x, y + .81, z + side * .15, .32, .34, .16, hood);
      builder.box(x, y + .85, z + side * .24, .21, .032, .015, visor);
    }
    for (const sign of [-1, 1]) {
      builder.box(x + sign * .106, y + .47, z - side * .115, .137, .13, .37, 0x343c43);
      builder.box(x + sign * .106, y + .25, z - side * .265, .122, .38, .13, 0x343c43);
      builder.box(x + sign * .106, y + .082, z - side * .31, .145, .125, .22, hood);
      builder.part('ball', x + sign * .194, y + .83, z - side * .045, .13, .32, .15, jacket);
      builder.box(x + sign * .198, y + .724, z - side * .22, .13, .12, .34, jacket);
      builder.part('ball', x + sign * .198, y + .742, z - side * .42, .105, .105, .14, hood);
    }
  }
  const seated = builder.build(); seated.root.name = 'Six seated nyms'; group.add(seated.root);
  return () => {group.removeFromParent(); for (const stop of release) stop(); seated.dispose();};
}
