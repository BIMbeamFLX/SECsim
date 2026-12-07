import { BufferAttribute, BufferGeometry, Color, type TypedArrayConstructor } from 'three';
import {
  deinterleaveGeometry,
  mergeGeometries,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Mounts measured at the centre of each body's rear face, in the packed GLB frame. */
const MOUNTS: Record<string, readonly [height: number, z: number, registration: string]> = {
  car_coupe: [0.53, -2.134, 'AC21CA'],
  car_hatch: [0.65, -1.975, 'AC22CB'],
  car_sedan: [0.52, -2.184, 'AC23CE'],
  car_sport: [0.61, -2.119, 'AC25CF'],
  car_suv: [0.75, -2.154, 'AC26CA'],
  taxi: [0.58, -2.226, 'AC28CB'],
  van: [0.94, -2.367, 'AC29CE'],
  truck_box: [0.62, -3.214, 'AC32BE'],
};

type Point = readonly [number, number];
type Depth = number | ((y: number, x: number) => number);
const LETTERS: Record<string, string> = {
  A: 'abcefg',
  B: 'cdefg',
  C: 'adef',
  E: 'adefg',
  F: 'aefg',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '5': 'acdfg',
  '6': 'acdefg',
  '8': 'abcdefg',
  '9': 'abcdfg',
};
const STROKES: Record<string, readonly [Point, Point]> = {
  a: [
    [0, 1],
    [1, 1],
  ],
  b: [
    [1, 1],
    [1, 0.5],
  ],
  c: [
    [1, 0.5],
    [1, 0],
  ],
  d: [
    [0, 0],
    [1, 0],
  ],
  e: [
    [0, 0],
    [0, 0.5],
  ],
  f: [
    [0, 0.5],
    [0, 1],
  ],
  g: [
    [0, 0.5],
    [1, 0.5],
  ],
};

/** Attach small fittings to the existing indexed vehicle mesh, preserving its packed attributes. */
export function dressVehicleRear(body: BufferGeometry, name: string): BufferGeometry {
  const mount = Object.hasOwn(MOUNTS, name) ? MOUNTS[name] : undefined;
  if (!mount || !body.index) return body;
  const [y, z, registration] = mount;
  const positions: number[] = [],
    colours: number[] = [],
    glows: number[] = [],
    indices: number[] = [];
  const colour = new Color();
  let face = -1;
  let sideFace = false;
  const normalX: number[] = [], normalZ: number[] = [];

  const quad = (corners: readonly Point[], depth: Depth, hex: number, glow = 0) => {
    const first = glows.length;
    colour.setHex(hex);
    for (const [x, h] of corners) {
      const offset = typeof depth === 'number' ? depth : depth(h, x);
      if (sideFace) positions.push(offset, h, -face * x);
      else positions.push(face * x, h, offset);
      colours.push(colour.r, colour.g, colour.b, 1);
      glows.push(glow);
    }
    normalX.push(sideFace ? face : 0);
    normalZ.push(sideFace ? 0 : face);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const panel = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    depth: Depth,
    hex: number,
    glow = 0,
  ) =>
    quad(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      depth,
      hex,
      glow,
    );
  const stroke = (a: Point, b: Point, width: number, depth: Depth, hex: number) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const scale = width / (2 * Math.hypot(dx, dy));
    const ox = -dy * scale,
      oy = dx * scale;
    quad(
      [
        [a[0] - ox, a[1] - oy],
        [b[0] - ox, b[1] - oy],
        [b[0] + ox, b[1] + oy],
        [a[0] + ox, a[1] + oy],
      ],
      depth,
      hex,
    );
  };

  // Reflective 520 × 110 mm plate on a rubber mounting surround, with blue country strip.
  const plate = (y: number, z: number) => {
    panel(-0.27, y - 0.064, 0.27, y + 0.064, z, 0x282b2b);
    panel(-0.26, y - 0.055, 0.26, y + 0.055, z + face * 0.002, 0xe6e3d5);
    panel(-0.26, y - 0.055, -0.213, y + 0.055, z + face * 0.004, 0x244c8b);
    for (let i = 0; i < registration.length; i++) {
      const x = -0.188 + i * 0.058 + Math.floor(i / 2) * 0.031;
      for (const segment of LETTERS[registration[i]]) {
        const [a, b] = STROKES[segment];
        stroke(
          [x + a[0] * 0.031, y - 0.033 + a[1] * 0.066],
          [x + b[0] * 0.031, y - 0.033 + b[1] * 0.066],
          0.008,
          z + face * 0.005,
          0x222723,
        );
      }
    }
  };
  plate(y, z);
  if (name === 'car_coupe') {
    face = 1;
    plate(.352, 2.124);
    // Each half of the grille follows the shallow ridge along the bonnet centreline.
    const nose = (h: number, x: number) =>
      2.108 - (h - .49) * .425 - Math.abs(x) * .039;
    for (const side of [-1, 1]) {
      const left = side < 0 ? -.32 : .008;
      const right = side < 0 ? -.008 : .32;
      quad([[left * .9, .473], [right * .9, .473], [right, .553], [left, .553]], nose, 0x262c30);
      for (const h of [.495, .523]) {
        panel(left * .93, h, right * .93, h + .006, (y, x) => nose(y, x) + .003, 0x758087);
      }
    }
  }
  if (name === 'taxi') {
    face = 1;
    plate(.345, 2.257);
    // The nose slopes back above the plate and creases along the centreline.
    const nose = (h: number, x: number) => 2.258 - (h - .49) * .39 - Math.abs(x) * .027;
    const glass = (h: number, x: number) => .897 - (h - .85) * 1.57
      - Math.abs(x) * .012 - Math.max(0, Math.abs(x) - .45) * .29;
    // The inside mirror seen through the opaque pane. Follow the steeper upper glass.
    const upperGlass = (h: number) => .348 - (h - 1.16) * 1.94;
    panel(-.012, 1.158, .012, 1.199, upperGlass, 0x50606a);
    quad([[-.090, 1.112], [.090, 1.112], [.105, 1.158], [-.105, 1.158]],
      upperGlass, 0x37444c);
    for (const side of [-1, 1]) {
      const inner = side * .014, outer = side * .322;
      const left = Math.min(inner, outer), right = Math.max(inner, outer);
      panel(left, .493, right, .579, nose, 0x323738);
      for (const h of [.517, .549]) {
        panel(left, h, right, h + .009, (y, x) => nose(y, x) + .003, 0x879093);
      }
      const pivot = side * .31;
      stroke([pivot - .12, .856], [pivot + .05, .874], .012, glass, 0x282e31);
      stroke([pivot - .18, .872], [pivot + .20, .894], .018, glass, 0x33383a);
    }
    // Pressed-steel vents inside the 175 mm silver discs of the two axles.
    sideFace = true;
    for (const side of [-1, 1]) {
      face = side;
      for (const [axleZ, trackHalf] of [[1.28585, .8505], [-1.34355, .8486]]) {
        const depth = side * (trackHalf + .002);
        const rim = (angle: number, radius: number): Point =>
          [-side * axleZ + Math.cos(angle) * radius, .28235 + Math.sin(angle) * radius];
        for (let vent = 0; vent < 8; vent++) {
          const a = vent * Math.PI / 4;
          quad([rim(a - .15, .094), rim(a - .23, .141),
            rim(a + .23, .141), rim(a + .15, .094)], depth, 0x303439);
        }
      }
    }
  }
  if (name === 'car_hatch' || name === 'car_sedan') {
    face = 1;
    // The panes share a rake, but the hatch cowl sits higher and its side facets start sooner.
    const hatch = name === 'car_hatch';
    const sill = hatch ? .951 : .815;
    plate(hatch ? .381 : .331, hatch ? 1.971 : 2.233);
    if (hatch) {
      // The bumper folds back beneath each headlamp, 31 cm from the centre.
      const grille = (h: number, x: number) => 1.994 - (h - .512) * .366
        - Math.abs(x) * .036 - Math.max(0, Math.abs(x) - .31) * .205;
      for (const [left, right] of [[-.41, -.31], [-.31, 0], [0, .31], [.31, .41]]) {
        const low = (x: number) => Math.abs(x) > .31 ? .534 : .512;
        quad([[left, low(left)], [right, low(right)], [right, .595], [left, .595]],
          grille, 0x242a2d);
        for (const h of [.542, .569]) {
          panel(left, h, right, h + .007, (y, x) => grille(y, x) + .002, 0x657177);
        }
      }
    }
    const crease = hatch ? .40 : .47;
    const glass = (h: number, x: number) =>
      (hatch ? .94 : .928) - (h - sill) * 1.575 - Math.abs(x) * .015 -
      Math.max(0, Math.abs(x) - crease) * .31;
    for (const pivot of [-.38, .26]) {
      stroke([pivot, sill + .021], [pivot + .14, sill + .046], .015, glass, 0x353b3c);
      const bladeHeight = (x: number) => sill + .032 + (x - pivot + .13) * .06;
      const bend = Math.sign(pivot) * crease;
      const bladeDepth = (h: number, x: number) => glass(h, x) + .004;
      stroke([pivot - .13, bladeHeight(pivot - .13)], [bend, bladeHeight(bend)], .017,
        bladeDepth, 0x232829);
      stroke([bend, bladeHeight(bend)], [pivot + .35, bladeHeight(pivot + .35)], .017,
        bladeDepth, 0x232829);
    }
  }
  if (name === 'car_sport') {
    face = 1;
    plate(.404, 2.180);
    // The nose sweeps back towards the wings. Split the intake at its centre crease.
    const intake = (_h: number, x: number) => 2.128 - Math.abs(x) * .12;
    const glass = (h: number, x: number) =>
      .881 - (h - .96) * 1.98 - Math.max(0, Math.abs(x) - .32) * .25;
    for (const side of [-1, 1]) {
      const edge = side * .34;
      const left = Math.min(0, edge), right = Math.max(0, edge);
      quad([[left, .246], [right, .246], [right * 1.1, .315], [left * 1.1, .315]], intake, 0x303538);
      panel(left, .28, right, .289,
        (h, x) => intake(h, x) + .003, 0x697276);
      // Lens divider, running-light strip and amber reflector follow each headlamp.
      const lens = (h: number, x: number) =>
        2.058 - (Math.abs(x) - .42) * .39 - (h - .56) * .29;
      const l = side > 0 ? .425 : -.618, r = side > 0 ? .618 : -.425;
      panel(l, .567, r, .579, lens, 0x59616a);
      panel(l, .599, r, .615, lens, 0xe9f0e9, .55);
      panel(side * .626 - .012, .54, side * .626 + .012, .591, lens, 0xd68b3e);
      const arm = side * .31;
      stroke([arm - .12, .95], [arm + .07, .968], .015, glass, 0x272c30);
      stroke([arm - .17, .964], [arm + .17, .985], .019, glass, 0x35393b);
    }
    // The two axles have different track widths. Leave the source alloy face
    // visible around each pocket so that it forms the spokes and outer lip.
    sideFace = true;
    for (const side of [-1, 1]) {
      face = side;
      const handleDepth = (_h: number, x: number) => side * (.821 + .055 * side * x);
      const handleX = side * .48;
      panel(handleX - .102, .716, handleX + .102, .752, handleDepth, 0x343b42);
      panel(handleX - .084, .736, handleX + .084, .751,
        (h, x) => handleDepth(h, x) + side * .004, 0xa1a8aa);
      for (const [axleZ, trackHalf] of [[1.3862, .8312], [-1.3909, .8072]]) {
        const depth = side * (trackHalf + .003);
        const rim = (angle: number, radius: number): Point =>
          [-side * axleZ + Math.cos(angle) * radius, .3106 + Math.sin(angle) * radius];
        for (let spoke = 0; spoke < 5; spoke++) {
          const a = spoke * Math.PI * 2 / 5;
          quad([rim(a + .17, .062), rim(a + .04, .169),
            rim(a + .98, .169), rim(a + .87, .062)], depth, 0x30363b);
          quad([rim(a + .04, .169), rim(a + .04, .178),
            rim(a + .98, .178), rim(a + .98, .169)], depth, 0x8e9397);
        }
      }
    }
  }
  if (name === 'van') {
    // The source has a blank white plate projecting from the lower bumper. Its mounting
    // pad stays on the bumper; the legible registration now sits on the tailgate.
    const position = body.getAttribute('position');
    const tint = body.getAttribute('color');
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) > -2.36 || Math.abs(position.getX(i)) > 0.228 || position.getY(i) > 0.531) continue;
      position.setZ(i, -2.361 + (position.getZ(i) + 2.361) * 0.12);
      tint.setXYZ(i, 0.052, 0.055, 0.057);
    }
    // The Kenney rear pane slopes 224 mm between its lower and upper edges.
    const glassZ = (h: number) => -2.295 + (h - 1.455) * (0.224 / 0.512) - 0.012;
    const rubber = 0x292c30;
    stroke([-0.559, 1.455], [0.559, 1.455], 0.023, glassZ, rubber);
    stroke([-0.559, 1.455], [-0.477, 1.967], 0.018, glassZ, rubber);
    stroke([0.559, 1.455], [0.477, 1.967], 0.018, glassZ, rubber);
    stroke([-0.477, 1.967], [0.477, 1.967], 0.018, glassZ, rubber);
    stroke([-0.29, 1.475], [0.23, 1.52], 0.018, (h) => glassZ(h) - 0.008, rubber);
    stroke([-0.035, 1.495], [0.345, 1.527], 0.025, (h) => glassZ(h) - 0.014, rubber);
    // Pressed tailgate reveal and low bumper reflectors are inset from the hatch corners.
    panel(-0.665, 0.817, 0.665, 0.830, -2.368, 0x696761);
    panel(-0.665, 1.149, -0.65, 1.303, -2.368, 0x696761);
    panel(0.65, 1.149, 0.665, 1.303, -2.368, 0x696761);
    panel(-0.66, 0.53, -0.49, 0.552, -2.368, 0x932f2b);
    panel(0.49, 0.53, 0.66, 0.552, -2.368, 0x932f2b);
    panel(-0.1, 1.165, 0.1, 1.198, -2.369, rubber);
    for (const side of [-1, 1]) {
      const x = side * 0.536;
      panel(x - 0.178, 0.978, x + 0.178, 1.141, -2.365, 0x69292a);
      panel(x - 0.161, 1.045, x + 0.161, 1.126, -2.369, 0xbc3032, 0.82);
      panel(x - 0.16, 0.991, x - 0.012, 1.028, -2.369, side < 0 ? 0xdfd4b7 : 0xd38e3b, 0.3);
      panel(x + 0.002, 0.991, x + 0.161, 1.028, -2.369, side < 0 ? 0xd38e3b : 0xdfd4b7, 0.3);
    }
  }

  if (name === 'truck_box') {
    const gasket = 0x393f42, alloy = 0xa6a8a3;
    // Two flush door skins replace the coarse corrugated shutter behind the lock rods.
    panel(-.815, .936, -.013, 2.757, -3.202, 0xb3b7b4);
    panel(.013, .936, .815, 2.757, -3.202, 0xb3b7b4);
    panel(-0.016, 0.94, 0.016, 2.76, -3.204, gasket);
    for (const side of [-1, 1]) {
      const rod = side * 0.38;
      panel(rod - .016, .99, rod + .016, 2.73, -3.211, alloy);
      for (const h of [1.11, 1.81, 2.61]) {
        panel(rod - .05, h, rod + .05, h + .05, -3.214, gasket);
        const hinge = side * .76;
        panel(hinge - .09, h, hinge + .09, h + .043, -3.207, alloy);
      }
      panel(rod - .105, 1.28, rod + .105, 1.321, -3.218, gasket);
      const lamp = side * .81;
      panel(lamp - .127, .76, lamp + .127, .899, -3.205, gasket);
      panel(lamp - .107, .78, lamp + .041, .879, -3.209, 0xb73331);
      panel(lamp + .05, .78, lamp + .106, .879, -3.209, 0xd58b32);
    }
    face = 1;
    // Recess the two thick blank number-plate blocks into the bumpers.
    const pos = body.getAttribute('position'), tint = body.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      const depth = pos.getZ(i);
      if (Math.abs(depth) < 3.195 || Math.abs(pos.getX(i)) > .265 || pos.getY(i) > .792) continue;
      const centre = depth > 0 ? .45 : .62;
      pos.setY(i, centre + (pos.getY(i) - centre) * .4);
      pos.setZ(i, Math.sign(depth) * (3.196 + (Math.abs(depth) - 3.196) * .10));
      tint.setXYZ(i, .06, .064, .061);
    }
    plate(.45, 3.214);
    // The bonnet ends at z=3.10 m. Fit the grille and headlight lenses to its upright face.
    panel(-.40, .947, .40, 1.24, 3.106, gasket);
    for (const h of [.985, 1.052, 1.119, 1.186]) {
      panel(-.371, h, .371, h + .015, 3.110, alloy);
    }
    const windscreen = (h: number) => 2.285 - (h - 1.479) * .440 + .012;
    for (const side of [-1, 1]) {
      const lamp = side * .615;
      panel(lamp - .185, 1.115, lamp + .185, 1.28, 3.106, gasket);
      panel(lamp - .157, 1.132, lamp + .157, 1.262, 3.111, 0xd5d8ce);
      const outer = side * .747;
      panel(outer - .018, 1.132, outer + .018, 1.262, 3.115, 0xde953e);
      const arm = side * .32;
      stroke([arm - .16, 1.50], [arm + .04, 1.55], .018, windscreen, gasket);
      stroke([arm - .19, 1.53], [arm + .21, 1.57], .024, windscreen, gasket);
    }
    // Aluminium edge rails and short amber reflectors run the length of the cargo box.
    sideFace = true;
    for (const side of [-1, 1]) {
      face = side;
      const left = side === 1 ? -.92 : -3.14;
      const right = side === 1 ? 3.14 : .92;
      for (const h of [.98, 2.81]) panel(left, h, right, h + .04, side * .979, alloy);
      for (const x of [left + .12, (left + right) / 2, right - .12]) {
        panel(x - .06, 1.035, x + .06, 1.075, side * .981, 0xec9838);
      }
    }
  }

  if (name === 'car_sedan') {
    face = -1;
    // The rear pane changes rake at the middle vertex row of the packed body.
    const rearPane = (height: number, x: number) => {
      const lower = height < .955;
      const t = lower ? (height - .883) / .072 : (height - .955) / .151;
      const centre = lower ? -1.441 + .173 * t : -1.268 + .348 * t;
      const bend = lower ? .014 - .006 * t : .008 * (1 - t);
      const edge = lower ? .048 - .019 * t : .029 * (1 - t);
      const width = Math.abs(x);
      return centre + bend * Math.min(width / .374, 1)
        + (edge - bend) * Math.max(0, (width - .374) / .26) - .006;
    };
    for (let row = 0; row < 6; row++) {
      const h = .912 + row * .032;
      const edge = .62 - row * .016;
      for (const [left, right] of [[-edge, -.374], [-.374, 0], [0, .374], [.374, edge]]) {
        panel(left, h, right, h + .0018, rearPane, 0x645b53);
      }
    }
    // The centre stop lamp is unlit on a parked vehicle.
    panel(-.165, .885, .165, .904, rearPane, 0x25282a);
    panel(-.145, .89, .145, .9, (h, x) => rearPane(h, x) - .003, 0x762824);

    // Six pressed openings inside each hubcap. The packed axles have asymmetric tracks.
    sideFace = true;
    for (const side of [-1, 1]) {
      face = side;
      for (const [z, track] of [[1.2717, side > 0 ? .8421 : .8402],
        [-1.3288, side > 0 ? .8402 : .8384]]) {
        const depth = side * (track + .0025);
        const rim = (angle: number, radius: number): Point =>
          [-side * z + radius * Math.cos(angle), .2792 + radius * Math.sin(angle)];
        for (let vent = 0; vent < 6; vent++) {
          const a = vent * Math.PI / 3;
          quad([rim(a - .20, .079), rim(a - .29, .139),
            rim(a + .29, .139), rim(a + .20, .079)], depth, 0x32353a);
          quad([rim(a - .29, .139), rim(a - .27, .148),
            rim(a + .27, .148), rim(a + .29, .139)], depth, 0x91969a);
        }
      }
    }
  }

  const detail = new BufferGeometry();
  // Match source packing (including normalized integer colours and normals) for one draw batch.
  for (const [key, attr] of Object.entries(body.attributes)) {
    const type = attr.array.constructor as TypedArrayConstructor;
    const out = new BufferAttribute(
      new type(glows.length * attr.itemSize),
      attr.itemSize,
      attr.normalized,
    );
    for (let i = 0; i < glows.length; i++) {
      if (key === 'position')
        out.setXYZ(i, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      if (key === 'normal') out.setXYZ(i, normalX[i >> 2], 0, normalZ[i >> 2]);
      if (key === 'color') {
        out.setXYZ(i, colours[i * 4], colours[i * 4 + 1], colours[i * 4 + 2]);
        if (attr.itemSize === 4) out.setW(i, 1);
      }
      if (key === 'aGlow') out.setX(i, glows[i]);
    }
    detail.setAttribute(key, out);
  }
  detail.setIndex(indices);
  // Meshopt normals and colours may share an interleaved buffer with a different GPU type.
  deinterleaveGeometry(body);
  const merged = mergeGeometries([body, detail]);
  detail.dispose();
  if (!merged) return body;
  body.dispose();
  return merged;
}
