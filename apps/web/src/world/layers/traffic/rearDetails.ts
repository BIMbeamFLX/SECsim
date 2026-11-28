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
};

type Point = readonly [number, number];
type Depth = number | ((y: number) => number);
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
  const quad = (corners: readonly Point[], depth: Depth, hex: number, glow = 0) => {
    const first = glows.length;
    colour.setHex(hex);
    for (const [x, h] of corners) {
      positions.push(-x, h, typeof depth === 'number' ? depth : depth(h));
      colours.push(colour.r, colour.g, colour.b, 1);
      glows.push(glow);
    }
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
  panel(-0.27, y - 0.064, 0.27, y + 0.064, z, 0x282b2b);
  panel(-0.26, y - 0.055, 0.26, y + 0.055, z - 0.002, 0xe6e3d5);
  panel(-0.26, y - 0.055, -0.213, y + 0.055, z - 0.004, 0x244c8b);
  for (let i = 0; i < registration.length; i++) {
    const x = -0.188 + i * 0.058 + Math.floor(i / 2) * 0.031;
    for (const segment of LETTERS[registration[i]]) {
      const [a, b] = STROKES[segment];
      stroke(
        [x + a[0] * 0.031, y - 0.033 + a[1] * 0.066],
        [x + b[0] * 0.031, y - 0.033 + b[1] * 0.066],
        0.008,
        z - 0.005,
        0x222723,
      );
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
      if (key === 'normal') out.setXYZ(i, 0, 0, -1);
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
