import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  SRGBColorSpace, TextureLoader, type Object3D,
} from 'three';
import { sixHundredPortrait } from '../npc/participantPortraits';
import { Builder } from '../interiors/kit';
import { mountRosterFigure, type RosterId } from '../npc/rosterFigures';

const VISITORS: readonly [RosterId, string, number, number, number][] = [
  ['farmer', 'Farmer', 151.0, 734.0, 1.7], ['handpacker', 'handpacker', 159.8, 740.7, 1.72],
  ['honeybadger', 'Honeybadger', 161.5, 734.8, 1.61], ['saltmonster', 'Salt Monster', 150.3, 739.8, 1.95],
];

// Costume studies from the 600 full-body art. Each bench silhouette mixes motifs from
// different drawings. The six places in the cohort stay anonymous pending opt-in.
const SEATS = [
  { x: 152.8, table: 734.6, side: -1, cut: 'brim', print: 'bam', cloth: 0x853c28 },
  { x: 155.5, table: 734.6, side: -1, cut: 'ears', print: 'darren', cloth: 0xcf7129 },
  { x: 158.3, table: 734.6, side: -1, cut: 'diving suit', print: 'sat', cloth: 0x454a44 },
  { x: 152.8, table: 738.6, side: -1, cut: 'field coat', print: 'madmunky', cloth: 0x565447 },
  { x: 157.1, table: 738.6, side:  1, cut: 'mantle', print: 'blackcoffee', cloth: 0x312b30 },
  { x: 159.3, table: 738.6, side:  1, cut: 'striped tail', print: 'snick', cloth: 0xb06430 },
] as const;

const ink = 0x28272a, leather = 0x584033, oat = 0xe5cfaa, brass = 0xbd8544;
type Seat = typeof SEATS[number];
type Shape = Parameters<Builder['part']>[0];

function dressSeat(builder: Builder, seat: Seat, floor: number) {
  const { x, table, side, cut, cloth } = seat;
  const forward = -side, z = table + side * .85;
  // Work in the seated figure's frame: +Z always faces the tabletop.
  function part(shape: Shape, dx: number, h: number, front: number,
    w: number, height: number, depth: number, color: number, roll = 0, pitch = 0) {
    builder.part(shape, x + dx, floor + h, z + front * forward, w, height, depth,
      color, roll, pitch * forward);
  }
  part('ball', 0, .81, 0, .48, .64, .35, cloth);
  part('ball', 0, 1.23, 0, .33, .38, .31, ink);
  for (const s of [-1, 1]) {
    part('box', s * .115, .48, .12, .15, .14, .4, ink);
    part('box', s * .115, .26, .26, .14, .39, .15, ink);
    part('ball', s * .115, .095, .32, .18, .16, .27, leather);
    part('ball', s * .218, .85, .035, .16, .34, .17, cloth, s * .09);
    part('box', s * .212, .74, .22, .135, .125, .34, cloth);
    part('ball', s * .208, .746, .41, .117, .11, .14, leather);
  }
  switch (cut) {
    case 'brim':
      // Rolled felt brim, short shoulder cape and scarf crossed over a rust coat.
      part('tube', 0, 1.39, .008, .66, .055, .56, leather, -.08);
      part('cone', -.015, 1.49, -.015, .36, .19, .34, leather, -.08);
      part('tube', -.008, 1.43, -.002, .348, .048, .328, brass, -.08);
      part('ball', 0, 1.18, .09, .287, .149, .18, 0xad623a);
      part('box', 0, 1.255, .123, .178, .035, .03, brass);
      part('cone', 0, .99, -.012, .62, .26, .4, 0xac6130);
      part('box', -.09, .91, .179, .098, .4, .045, oat, -.36);
      break;
    case 'ears':
      // Tall asymmetric padded ears and the canvas collar of a flight jacket.
      for (const s of [-1, 1]) {
        const length = s > 0 ? .40 : .31;
        part('ball', s * .115, 1.39 + length / 2, -.025, .105, length, .097, oat, -s * .21);
        part('ball', s * .115, 1.40 + length / 2, .017, .046, length * .71, .035, leather, -s * .21);
      }
      part('ball', 0, 1.22, .085, .30, .24, .24, oat);
      part('box', 0, 1.255, .195, .195, .051, .028, ink);
      part('tube', 0, 1.055, 0, .392, .122, .36, oat);
      part('box', 0, .86, .177, .055, .29, .028, brass);
      break;
    case 'diving suit':
      // Round copper helmet, circular porthole, glazed face and a pair of air bottles.
      part('ball', 0, 1.27, 0, .46, .46, .42, brass);
      part('tube', 0, 1.26, .164, .352, .092, .352, leather, 0, Math.PI / 2);
      part('ball', 0, 1.265, .205, .298, .301, .071, 0x253f46);
      part('box', -.055, 1.325, .237, .093, .025, .012, 0x97c0b5, .22);
      part('tube', 0, 1.058, 0, .48, .083, .41, brass);
      for (const s of [-1, 1]) {
        part('tube', s * .23, 1.26, 0, .12, .105, .12, brass, Math.PI / 2);
        part('tube', s * .128, .86, -.206, .146, .45, .146, 0xa97344);
      }
      break;
    case 'field coat':
      // Shaggy shearling collar and a rigid green equipment case at the hip.
      part('cone', 0, .81, -.013, .56, .55, .37, cloth);
      for (const s of [-1, 1]) {
        part('ball', s * .18, 1.035, .035, .29, .205, .24, oat, -s * .32);
        part('cone', s * .166, .96, .116, .16, .14, .13, oat, -s * .4, Math.PI);
      }
      part('ball', 0, 1.193, .09, .281, .168, .19, leather);
      part('box', 0, 1.246, .15, .218, .049, .025, 0x8d925f);
      part('ball', 0, 1.365, -.02, .358, .193, .34, 0x5f5240);
      part('box', -.024, 1.355, .126, .34, .041, .15, 0x5f5240, .045);
      part('box', .31, .71, -.085, .255, .3, .34, 0x446255, -.065);
      part('box', .31, .91, -.085, .095, .064, .14, brass);
      for (const h of [.60,.82]) part('box', .31, h, -.085, .267, .035, .348, brass, -.065);
      break;
    case 'mantle':
      // Flared shoulder plating, a split ochre-lined mantle and a swept helmet crest.
      for (const s of [-1, 1]) {
        part('cone', s * .226, .844, -.09, .225, .52, .27, 0xa75b2b, s * .13);
        part('ball', s * .238, 1.025, 0, .265, .17, .307, brass, s * .21);
        part('box', s * .098, .884, .169, .163, .22, .073, brass, -s * .11);
      }
      part('ball', 0, 1.24, 0, .354, .394, .342, brass);
      part('box', 0, 1.235, .156, .23, .095, .048, ink);
      part('ball', 0, 1.462, -.085, .104, .25, .45, 0x9a3e2e, 0, -.38);
      break;
    case 'striped tail':
      // A curled, banded tail reads from behind the bench; twin goggles read from the table.
      for (const [dx,h,front,w,color,roll] of [
        [-.15,.61,-.205,.19,ink,-.75],[-.29,.72,-.25,.175,oat,-.65],
        [-.38,.84,-.25,.158,ink,-.4],[-.407,.96,-.235,.145,oat,.05],
        [-.385,1.068,-.21,.12,ink,.37],
      ]) part('ball', dx, h, front, w, .21, .16, color, roll);
      part('tube', 0, 1.37, 0, .34, .11, .31, leather);
      part('box', 0, 1.263, .128, .328, .083, .045, leather);
      for (const s of [-1,1]) {
        part('tube', s * .085, 1.26, .149, .129, .055, .129, brass, 0, Math.PI / 2);
        part('tube', s * .085, 1.26, .18, .085, .015, .085, 0x415e65, 0, Math.PI / 2);
      }
      part('box', .028, .86, .175, .085, .48, .045, leather, .42);
      break;
  }
}

// One folded print at each place. Both sides reproduce the art upright, including
// from across the table. There are no participant names or handles on the cards.
function mountArtCards(root: Group, ground: (x: number, z: number) => number) {
  const geometry = new BufferGeometry();
  const points: number[] = [], uvs: number[] = [];
  for (const face of [-1, 1]) {
    const x = .15 * face, foot = .075 * face;
    points.push(-x,0,foot, x,0,foot, x,.29,0, -x,0,foot, x,.29,0, -x,.29,0);
    uvs.push(0,0, 1,0, 1,1, 0,0, 1,1, 0,1);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points,3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs,2));
  const cards = new Group();
  cards.name = 'Tabletop art prints';
  const materials = SEATS.map(seat => {
    const url = sixHundredPortrait(seat.print);
    const texture = typeof document !== 'undefined' && url ? new TextureLoader().load(url) : null;
    if (texture) texture.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({ map: texture, color: 0xfff4df, toneMapped: false });
    const card = new Mesh(geometry,material);
    card.position.set(seat.x+.35, Math.max(ground(152,seat.table),ground(160,seat.table))+.781,
      seat.table + .20 * seat.side);
    cards.add(card);
    return material;
  });
  root.add(cards);
  return () => {
    cards.removeFromParent();
    for (const m of materials) { m.map?.dispose(); m.dispose(); }
    geometry.dispose();
  };
}

/** Four visitors and six seated nyms join the ten regulars and the player for team choice. */
export function mountWorkshopCohort(world: Object3D, ground: (x: number, z: number) => number) {
  const group = new Group(), builder = new Builder();
  group.name = 'Wednesday workshop visitors';
  world.add(group);
  const release = VISITORS.map(([id, displayName, x, z, heightM]) => mountRosterFigure(group, {
    id, displayName, x, y: ground(x, z), z, heightM, maxWidthM: 1.1,
    yaw: Math.atan2(156 - x, 736.5 - z),
  }));
  for (const seat of SEATS) dressSeat(builder, seat, Math.max(ground(152, seat.table), ground(160, seat.table)));
  const seated = builder.build(); seated.root.name = 'Six seated nyms'; group.add(seated.root);
  const releaseCards = mountArtCards(seated.root,ground);
  return () => {group.removeFromParent(); for (const stop of release) stop(); releaseCards(); seated.dispose();};
}
