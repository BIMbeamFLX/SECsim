/**
 * Geometry of the bedroom (packing set): the player's small grey flat before sunrise on the day
 * of the flight. Everything is procedural and deterministic, baked into a few layers
 * (batch.ts): `matte` (walls, floor, cloth), `satin` (wood, plastic, the suitcase shell),
 * `glow` (unlit: the view outside, lamp shade, screens) and the moving parts of the suitcase
 * (`lid`, `tape` and the five things of PACK!). No DOM, no renderer: tests build it as it is.
 *
 * Detail goes where a camera of shots.ts looks: the window wall, the head wall, the bed and
 * what stands round it. The fourth wall is behind the cameras; the door wall is seen edge-on.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  TorusKnotGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Quality } from '../../../config';
import { createRng, valueNoise2 } from '../../../util/random';
import {
  CALENDAR,
  CARDS,
  CLOCK,
  CORK,
  DUVET,
  grainWindow,
  KEYS,
  LINING,
  MESH,
  OUTSIDE,
  PHONE,
  PLASTER,
  POSTER_MAP,
  POSTER_MOON,
  RUG,
  SCREEN,
  SOCKET,
  TAG_ANTENNA,
  TAG_BAT,
  TAG_CABLES,
  veneerWindow,
} from './atlas';
import { Batch, type Paint, place, type Rect } from './batch';
import {
  BED,
  BED_TOP_M,
  CASE,
  CASE_WALL_M,
  DUVET_EDGE_X,
  FURNITURE,
  floorOcclusion,
  LAMP,
  LID_HEIGHT_M,
  PACK_ITEMS,
  PACK_REST,
  ROOM,
  sheetOcclusion,
  smoothstep,
  wallOcclusion,
} from './layout';

/** Layers of the set; each becomes one mesh. */
export const LAYERS = ['matte', 'satin', 'glow', 'lid', 'tape', ...PACK_ITEMS] as const;
export type Layer = (typeof LAYERS)[number];

/** The built set: one geometry per layer (null if a layer is empty) and its triangle counts. */
export interface BedroomGeometry {
  layers: Record<Layer, BufferGeometry | null>;
  triangles: Record<Layer, number>;
}

/** Colour of the suitcase: the one saturated orange of the room. */
export const CASE_ORANGE = 0xd8742a;

const WOOD = 0xb39a7c;
const WOOD_DARK = 0x8c765c;
const WHITE_PAINT = 0xeeebe4;
const DARK = 0x2b2c30;
const CARDBOARD = 0xa89274;

/** A surface over a grid: f maps (u, w) in 0..1 to a point; u runs right, w down the grid. */
function surface(
  nx: number,
  nz: number,
  f: (u: number, w: number, out: Vector3) => void,
): BufferGeometry {
  const geometry = new PlaneGeometry(1, 1, nx, nz);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const point = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    f(uv.getX(i), 1 - uv.getY(i), point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Baked shade that darkens towards the foot of a piece of furniture. */
function grounded(y0: number, rise = 0.35, floor = 0.72): Paint['shade'] {
  return (p) => floor + (1 - floor) * smoothstep(y0, y0 + rise, p.y);
}

/** Baked shade of cloth: folds read darker where they turn away from the sky. */
function folds(base = 0.72): Paint['shade'] {
  return (_p, n) => base + (1 - base) * Math.max(n.y, 0) ** 1.5;
}

/** Create the bedroom's geometry for a quality tier. */
export function buildBedroom(quality: Quality): BedroomGeometry {
  const low = quality === 'low';
  const batches = Object.fromEntries(LAYERS.map((layer) => [layer, new Batch()])) as Record<
    Layer,
    Batch
  >;
  const { matte, satin, glow } = batches;
  const rng = createRng('bedroom');
  const { backZ, sideX, rightX, frontZ, heightM: H, window: win } = ROOM;

  const box = (
    batch: Batch,
    size: [number, number, number],
    at: [number, number, number],
    paint: Paint = {},
    ry = 0,
    rx = 0,
    rz = 0,
  ): void => batch.add(new BoxGeometry(...size), paint, place(at[0], at[1], at[2], ry, rx, rz));
  const soft = (
    batch: Batch,
    size: [number, number, number],
    radius: number,
    at: [number, number, number],
    paint: Paint = {},
    ry = 0,
    rx = 0,
    rz = 0,
  ): void => {
    const geometry = low
      ? new BoxGeometry(...size)
      : new RoundedBoxGeometry(size[0], size[1], size[2], 1, radius);
    batch.add(geometry, paint, place(at[0], at[1], at[2], ry, rx, rz));
  };
  /** A board: one strip of grain along the part's u. */
  const wood = (strip: number, color = WOOD): Paint => ({
    color,
    tex: grainWindow(strip, rng.next()),
  });
  /** A veneered panel; turn runs the figure along the part's v (upright doors and sides). */
  const veneer = (color = WOOD, turn = false): Paint => ({
    color,
    tex: veneerWindow(rng.next(), rng.next()),
    turn,
  });

  // --- Floor: boards along x, each its own window of the grain, with baked occlusion.
  {
    const boardM = 0.16;
    const lengthM = 1.3;
    const floorShade: Paint['shade'] = (p) => floorOcclusion(p.x, p.z);
    for (let z = backZ; z < frontZ - 1e-6; z += boardM) {
      let x = sideX - rng.range(0, lengthM);
      while (x < rightX) {
        const x0 = Math.max(x, sideX);
        const x1 = Math.min(x + lengthM, rightX);
        x += lengthM;
        if (x1 - x0 < 0.02) continue;
        const tone = 0.86 + rng.range(0, 0.14);
        const grey = Math.round(tone * 0xa4);
        const color = (grey << 16) | (Math.round(grey * 0.9) << 8) | Math.round(grey * 0.77);
        const segments = low ? 1 : Math.max(1, Math.round((x1 - x0) / 0.33));
        const geometry = new PlaneGeometry(x1 - x0, boardM, segments, 1).rotateX(-Math.PI / 2);
        const window = grainWindow(rng.int(4), rng.next());
        const part = (x1 - x0) / lengthM;
        matte.add(
          geometry,
          { color, tex: { ...window, w: window.w * part }, shade: floorShade },
          place((x0 + x1) / 2, 0, z + boardM / 2),
        );
      }
    }
  }

  // --- Walls: woodchip wallpaper in cells, darker towards floor, ceiling and corners.
  {
    const cellM = low ? 1.26 : 0.42;
    const tileM = 1.26;
    /** Fraction of v in 0..1, with a value a rounding error below an integer taken as 0. */
    const wrap = (v: number): number => {
      const f = v - Math.floor(v + 1e-6);
      return f < 1e-6 ? 0 : f;
    };
    /** A wall along x (facing +z) or along z (facing +x or -x), from a to b and y0 to y1. */
    const wall = (
      axis: 'x' | 'z',
      fixed: number,
      a: number,
      b: number,
      y0: number,
      y1: number,
      facing: 1 | -1,
      shade: NonNullable<Paint['shade']>,
    ): void => {
      for (let s = a; s < b - 1e-6; ) {
        const s1 = Math.min(b, (Math.floor(s / cellM + 1e-6) + 1) * cellM);
        for (let y = y0; y < y1 - 1e-6; ) {
          const yTop = Math.min(y1, (Math.floor(y / cellM + 1e-6) + 1) * cellM);
          const geometry = new PlaneGeometry(s1 - s, yTop - y);
          // Cells sit on the tile grid, so a cell never crosses a tile edge of the wallpaper.
          const ua = wrap(s / tileM);
          const va = wrap(y / tileM);
          const uv = geometry.attributes.uv;
          for (let i = 0; i < uv.count; i += 1) {
            uv.setXY(
              i,
              Math.min(ua + (uv.getX(i) * (s1 - s)) / tileM, 1),
              Math.min(va + (uv.getY(i) * (yTop - y)) / tileM, 1),
            );
          }
          const mid = (s + s1) / 2;
          const matrix =
            axis === 'x'
              ? place(mid, (y + yTop) / 2, fixed)
              : place(fixed, (y + yTop) / 2, mid, (facing * Math.PI) / 2);
          matte.add(geometry, { color: 0xe6e3dc, tex: PLASTER, shade }, matrix);
          y = yTop;
        }
        s = s1;
      }
    };
    const desk = FURNITURE.desk;
    const backShade: NonNullable<Paint['shade']> = (p) => {
      let light = wallOcclusion(p.y, Math.min(p.x - sideX, rightX - p.x));
      // Under the desk and behind the bed it is dimmer.
      if (p.x > desk.x0 - 0.1 && p.y < desk.heightM) light *= 0.72;
      if (p.x < BED.frameHalfX && p.y < BED_TOP_M + 0.1) light *= 0.8;
      return light;
    };
    wall('x', backZ, sideX, win.x0, 0, H, 1, backShade);
    wall('x', backZ, win.x1, rightX, 0, H, 1, backShade);
    wall('x', backZ, win.x0, win.x1, 0, win.y0, 1, backShade);
    wall('x', backZ, win.x0, win.x1, win.y1, H, 1, backShade);
    const wardrobe = FURNITURE.wardrobe;
    wall('z', sideX, backZ, 3.0, 0, H, 1, (p) => {
      let light = wallOcclusion(p.y, p.z - backZ);
      if (p.z > wardrobe.z0 - 0.25 && p.y < wardrobe.heightM + 0.2) {
        light *= 0.62 + 0.38 * smoothstep(0, 0.25, wardrobe.z0 - p.z);
      }
      if (Math.abs(p.z) < BED.frameHalfZ + 0.1 && p.y < BED.headboardTopM + 0.12) light *= 0.78;
      return light;
    });
    wall('z', rightX, backZ, 1.6, 0, H, -1, (p) => wallOcclusion(p.y, p.z - backZ) * 0.92);
    // Skirting boards.
    const skirt: Paint = { color: WHITE_PAINT, shade: () => 0.9 };
    box(satin, [rightX - sideX, 0.08, 0.016], [(sideX + rightX) / 2, 0.04, backZ + 0.008], skirt);
    box(satin, [0.016, 0.08, 2.9 - backZ], [sideX + 0.008, 0.04, (backZ + 2.9) / 2], skirt);
    box(satin, [0.016, 0.08, 1.6 - backZ], [rightX - 0.008, 0.04, (backZ + 1.6) / 2], skirt);
    // The door, in the wall at the foot end (the cameras only graze it).
    box(satin, [0.03, 2.02, 0.86], [rightX - 0.02, 1.01, 0.55], { color: 0xdedbd3 });
    box(satin, [0.05, 2.08, 0.06], [rightX - 0.025, 1.04, 0.09], { color: WHITE_PAINT });
    box(satin, [0.05, 2.08, 0.06], [rightX - 0.025, 1.04, 1.01], { color: WHITE_PAINT });
    box(satin, [0.05, 0.06, 0.98], [rightX - 0.025, 2.07, 0.55], { color: WHITE_PAINT });
    box(satin, [0.05, 0.02, 0.12], [rightX - 0.06, 1.02, 0.22], { color: 0x8d9096 });
  }

  // --- Window: reveal, frame, sill, radiator, the street outside, curtains on a rod.
  const mid = (win.x0 + win.x1) / 2;
  const wide = win.x1 - win.x0;
  const high = win.y1 - win.y0;
  {
    const reveal: Paint = { color: 0xdcd9d2, shade: () => 0.8 };
    box(matte, [0.03, high + 0.06, 0.2], [win.x0 - 0.015, win.y0 + high / 2, backZ - 0.1], reveal);
    box(matte, [0.03, high + 0.06, 0.2], [win.x1 + 0.015, win.y0 + high / 2, backZ - 0.1], reveal);
    box(matte, [wide, 0.03, 0.2], [mid, win.y1 + 0.015, backZ - 0.1], reveal);
    box(matte, [wide, 0.03, 0.2], [mid, win.y0 - 0.015, backZ - 0.1], reveal);
    const frame: Paint = { color: WHITE_PAINT };
    const fz = backZ - 0.12;
    const bars: readonly (readonly [number, number, number, number])[] = [
      [mid, win.y0 + 0.03, wide, 0.06],
      [mid, win.y1 - 0.03, wide, 0.06],
      [win.x0 + 0.03, win.y0 + high / 2, 0.06, high],
      [win.x1 - 0.03, win.y0 + high / 2, 0.06, high],
      [mid, win.y0 + high / 2, 0.07, high],
      [mid, win.y0 + high * 0.66, wide, 0.04],
    ];
    for (const [x, y, w, h] of bars) box(satin, [w, h, 0.05], [x, y, fz], frame);
    box(satin, [0.02, 0.1, 0.03], [mid + 0.06, win.y0 + high * 0.4, fz + 0.035],
      { color: 0x9a9da3 });
    box(satin, [wide + 0.14, 0.035, 0.13], [mid, win.y0 - 0.0175, backZ + 0.035], frame);
    // Radiator under the sill.
    const iron: Paint = { color: 0xe2e0da, shade: grounded(0.14, 0.5, 0.8) };
    if (low) {
      box(satin, [1.0, 0.58, 0.08], [mid, 0.45, backZ + 0.07], iron);
    } else {
      for (let i = 0; i < 12; i += 1) {
        soft(satin, [0.06, 0.58, 0.085], 0.02, [mid - 0.47 + i * 0.085, 0.45, backZ + 0.075], iron);
      }
      box(satin, [1.0, 0.03, 0.03], [mid, 0.2, backZ + 0.075], iron);
      box(satin, [0.03, 0.2, 0.03], [mid + 0.55, 0.1, backZ + 0.075], iron);
      satin.add(new CylinderGeometry(0.03, 0.03, 0.06, 10).rotateZ(Math.PI / 2),
        { color: 0xd0d0cc },
        place(mid + 0.56, 0.62, backZ + 0.075));
    }
    // Outside: the blocks across the street under a dawn sky (unlit, bright in the HDR target).
    const outside = new PlaneGeometry(3.8, 2.6);
    glow.add(outside, { tex: OUTSIDE, gain: 1.7 }, place(mid, 1.62, backZ - 1.0));
    // Curtains: the left one half drawn, the right one pushed aside.
    const cloth: Paint = {
      color: 0xb3ab9d,
      shade: (p, n) =>
        (0.38 + 0.62 * Math.abs(n.z) ** 1.6) * (0.8 + 0.2 * smoothstep(0.1, 0.9, p.y)),
    };
    const curtain = (x0: number, x1: number, waves: number, seed: number): void => {
      const top = win.y1 + 0.15;
      const bottom = 0.14;
      matte.add(
        surface(low ? waves * 2 : waves * 6, low ? 1 : 3, (u, w, out) => {
          const sway = 0.012 * valueNoise2(u * 5, w * 3, seed) * w;
          const fold = Math.sin(u * waves * Math.PI * 2 + seed) * (0.034 + 0.014 * w);
          out.set(x0 + (x1 - x0) * u + sway, top - (top - bottom) * w, backZ + 0.155 + fold);
        }),
        cloth,
      );
    };
    curtain(win.x0 - 0.22, win.x0 + 0.42, 5, 1.3);
    curtain(win.x1 - 0.1, win.x1 + 0.3, 4, 4.1);
    const rod: Paint = { color: DARK };
    satin.add(new CylinderGeometry(0.011, 0.011, wide + 0.9, 8).rotateZ(Math.PI / 2), rod,
      place(mid, win.y1 + 0.17, backZ + 0.155));
    for (const side of [-1, 1]) {
      satin.add(new SphereGeometry(0.022, 8, 6), rod,
        place(mid + (side * (wide + 0.9)) / 2, win.y1 + 0.17, backZ + 0.155));
      box(satin, [0.02, 0.02, 0.15], [mid + side * (wide / 2 + 0.36), win.y1 + 0.17, backZ + 0.075],
        rod);
    }
  }

  // --- Bed: frame and headboard, mattress, a creased sheet, pillow, the duvet kicked to the foot.
  {
    const frame = wood(0);
    const shade = grounded(0, 0.3, 0.6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(satin, [0.07, 0.2, 0.07], [sx * 0.99, 0.1, sz * 0.69], { color: WOOD_DARK, shade });
      }
    }
    for (const sz of [-1, 1]) {
      box(satin, [2.1, 0.17, 0.035], [0, 0.265, sz * (BED.frameHalfZ - 0.0175)],
        { ...frame, shade });
    }
    box(satin, [0.035, 0.17, 1.43], [BED.frameHalfX - 0.0175, 0.265, 0], { ...frame, shade });
    box(satin, [2.02, 0.02, 1.42], [0, 0.2, 0], { color: 0x1c1a18 });
    box(satin, [0.05, BED.headboardTopM - 0.18, 1.56], [-1.085, (BED.headboardTopM + 0.18) / 2, 0],
      veneer());
    box(satin, [0.075, 0.03, 1.6], [-1.085, BED.headboardTopM, 0], wood(2, WOOD_DARK));
    for (const z of [-0.26, 0.26]) {
      box(satin, [0.004, BED.headboardTopM - 0.24, 0.012],
        [-1.058, (BED.headboardTopM + 0.2) / 2, z],
        { color: 0x6c5a45 });
    }
    soft(matte, [BED.halfX * 2, 0.2, BED.halfZ * 2], 0.05, [0, BED_TOP_M - 0.1, 0], {
      color: 0xd2cfc8,
      shade: (p) => 0.78 + 0.22 * smoothstep(0.27, 0.44, p.y),
    });
    const nx = low ? 10 : 26;
    const nz = low ? 7 : 18;
    matte.add(
      surface(nx, nz, (u, w, out) => {
        const x = -0.975 + 1.95 * u;
        const z = -0.685 + 1.37 * w;
        // Slept-in: soft hollows plus a few long wrinkles running from the pillow side.
        const crease =
          0.012 * valueNoise2(x * 6, z * 3.2, 11) +
          0.004 * Math.sin(x * 23 + z * 9) +
          0.005 * Math.max(0, Math.sin(z * 17 + x * 4)) * smoothstep(0.4, -0.6, x);
        // Flat under the case, so the sheet never shows through its floor.
        const dx = Math.max(Math.abs(x - CASE.x) - CASE.length / 2, 0);
        const dz = Math.max(Math.abs(z - CASE.z) - CASE.depth / 2, 0);
        const free =
          smoothstep(0, 0.12, Math.hypot(dx, dz)) *
          smoothstep(DUVET_EDGE_X + 0.02, DUVET_EDGE_X - 0.2, x);
        out.set(x, BED_TOP_M + 0.004 + (low ? 0 : crease * free), z);
      }),
      {
        color: 0xe0ddd6,
        shade: (p, n) => sheetOcclusion(p.x, p.z) * (0.78 + 0.22 * Math.max(n.y, 0) ** 12),
      },
    );
    // Pillow: a squashed cushion with a dent where a head lay.
    {
      const hx = 0.2;
      const hy = 0.075;
      const hz = 0.33;
      const geometry = new SphereGeometry(1, low ? 10 : 20, low ? 6 : 12);
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        const px = Math.sign(x) * Math.abs(x) ** 0.55;
        const pz = Math.sign(z) * Math.abs(z) ** 0.55;
        const dent = 1 - 0.3 * Math.exp(-(px * px + (pz - 0.15) ** 2) * 5) * (y > 0 ? 1 : 0);
        position.setXYZ(i, px * hx, y * hy * dent, pz * hz);
      }
      geometry.computeVertexNormals();
      matte.add(geometry, { color: 0xebe8e1, shade: folds(0.74) },
        place(-0.78, BED_TOP_M + hy * 0.82, 0.02, 0.05));
    }
    // Duvet: thrown back to the foot end, hanging over the foot and both long sides.
    {
      const x0 = DUVET_EDGE_X;
      const x1 = 1.17;
      const zHalf = 0.86;
      // The drop starts just outside the mattress, and low keeps enough rows and columns that
      // no chord over the drop cuts the mattress corner.
      matte.add(
        surface(low ? 14 : 20, low ? 32 : 44, (u, w, out) => {
          const z = -zHalf + 2 * zHalf * w;
          const start =
            x0 + 0.07 * (valueNoise2(z * 2.3, 0.5, 9) - 0.5) + 0.03 * Math.sin(z * 4.1);
          const x = start + (x1 - start) * u;
          const edge = smoothstep(0, 0.14, u);
          const roll = 0.06 * Math.exp(-(((u - 0.16) / 0.13) ** 2));
          const ridge =
            0.026 * Math.sin(z * 8.5 + x * 5) + 0.05 * (valueNoise2(x * 7, z * 4.5, 5) - 0.5);
          const over = smoothstep(BED.halfX + 0.01, BED.halfX + 0.13, x);
          const side = smoothstep(BED.halfZ + 0.01, BED.halfZ + 0.12, Math.abs(z));
          const drop = Math.max(over * (0.2 + 0.1 * (u - 0.8)), side * 0.24);
          const lift = 0.055 + roll + ridge * (1 - 0.6 * Math.max(over, side));
          const top = BED_TOP_M + 0.006 + edge * lift;
          out.set(
            x + over * 0.012 * Math.sin(z * 11),
            top - drop,
            z + side * 0.01 * Math.sin(x * 14),
          );
        }),
        { tex: DUVET, shade: folds(0.62) },
      );
    }
    // A storage box under the bed.
    box(matte, [0.5, 0.15, 0.36], [-0.35, 0.085, 0.52], { color: 0x857f76, shade: () => 0.6 });
  }

  // --- The suitcase: an open shell on the bed. The lid, the tape and the things of PACK! move.
  {
    const { length: L, depth: D, height: Hc } = CASE;
    const t = CASE_WALL_M;
    const orange: Paint = { color: CASE_ORANGE };
    const trim: Paint = { color: 0xbf6220 };
    const lining: Paint = { color: 0x3a3f47 };
    const shell = place(CASE.x, BED_TOP_M, CASE.z);
    satin.within(shell, () => {
      box(satin, [L, t, D], [0, t / 2, 0], orange);
      box(satin, [L, Hc, t], [0, Hc / 2, D / 2 - t / 2], orange);
      box(satin, [L, Hc, t], [0, Hc / 2, -D / 2 + t / 2], orange);
      box(satin, [t, Hc, D], [L / 2 - t / 2, Hc / 2, 0], orange);
      box(satin, [t, Hc, D], [-L / 2 + t / 2, Hc / 2, 0], orange);
      // Lining of floor and walls.
      satin.add(new PlaneGeometry(L - 2 * t, D - 2 * t).rotateX(-Math.PI / 2),
        { tex: LINING, shade: () => 0.9 }, place(0, t + 0.002, 0));
      box(satin, [L - 2 * t, Hc - t - 0.012, 0.003], [0, (Hc + t) / 2 - 0.006, D / 2 - t - 0.0015],
        lining);
      box(satin, [L - 2 * t, Hc - t - 0.012, 0.003], [0, (Hc + t) / 2 - 0.006, -D / 2 + t + 0.0015],
        lining);
      box(satin, [0.003, Hc - t - 0.012, D - 2 * t], [L / 2 - t - 0.0015, (Hc + t) / 2 - 0.006, 0],
        lining);
      box(satin, [0.003, Hc - t - 0.012, D - 2 * t], [-L / 2 + t + 0.0015, (Hc + t) / 2 - 0.006, 0],
        lining);
      // Ribs of the hard shell, corner guards, the zip along the rim.
      for (const y of [0.075, 0.165]) {
        box(satin, [L + 0.008, 0.014, 0.006], [0, y, D / 2 + 0.002], trim);
        box(satin, [L + 0.008, 0.014, 0.006], [0, y, -D / 2 - 0.002], trim);
        box(satin, [0.006, 0.014, D + 0.008], [L / 2 + 0.002, y, 0], trim);
        box(satin, [0.006, 0.014, D + 0.008], [-L / 2 - 0.002, y, 0], trim);
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          soft(satin, [0.04, Hc * 0.94, 0.04], 0.012,
            [sx * (L / 2 - 0.014), Hc * 0.47, sz * (D / 2 - 0.014)], trim);
        }
      }
      const zip: Paint = { color: 0x35363b };
      box(satin, [L + 0.004, 0.007, 0.004], [0, Hc - 0.0035, D / 2 + 0.001], zip);
      box(satin, [0.004, 0.007, D + 0.004], [L / 2 + 0.001, Hc - 0.0035, 0], zip);
      box(satin, [0.004, 0.007, D + 0.004], [-L / 2 - 0.001, Hc - 0.0035, 0], zip);
      // Carry handle on the front, wheels at the foot end, the pull handle's housing at the head.
      const grip: Paint = { color: DARK };
      soft(satin, [0.17, 0.024, 0.02], 0.008, [0, Hc * 0.5, D / 2 + 0.02], grip);
      for (const sx of [-1, 1]) box(satin, [0.02, 0.03, 0.022],
        [sx * 0.085, Hc * 0.5, D / 2 + 0.011], grip);
      for (const sz of [-1, 1]) {
        box(satin, [0.035, 0.06, 0.05], [L / 2 + 0.012, 0.035, sz * (D / 2 - 0.07)], grip);
        satin.add(new CylinderGeometry(0.026, 0.026, 0.03, 12).rotateX(Math.PI / 2),
          { color: 0x1d1e21 },
          place(L / 2 + 0.03, 0.03, sz * (D / 2 - 0.07)));
      }
      box(satin, [0.016, 0.03, 0.2], [-L / 2 - 0.008, Hc - 0.04, 0], grip);
    });

    // Lid: a shallow tray hinged on the far edge; its frame is the hinge (x right, z to the front).
    const lid = batches.lid;
    const Hl = LID_HEIGHT_M;
    box(lid, [L, 0.012, D], [0, Hl - 0.006, D / 2], orange);
    box(lid, [L, Hl, t], [0, Hl / 2, D - t / 2], orange);
    box(lid, [L, Hl, t], [0, Hl / 2, t / 2], orange);
    box(lid, [t, Hl, D], [L / 2 - t / 2, Hl / 2, D / 2], orange);
    box(lid, [t, Hl, D], [-L / 2 + t / 2, Hl / 2, D / 2], orange);
    for (const z of [D * 0.3, D * 0.68]) {
      soft(lid, [L * 0.86, 0.01, 0.045], 0.004, [0, Hl + 0.003, z], trim);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [0, 1]) {
        soft(lid, [0.04, Hl, 0.04], 0.012,
          [sx * (L / 2 - 0.014), Hl / 2 + 0.002, sz * (D - 0.028) + 0.014], trim);
      }
    }
    soft(lid, [0.18, 0.024, 0.04], 0.008, [0, Hl + 0.012, D * 0.84], { color: DARK });
    for (const sx of [-1, 1]) box(lid, [0.05, 0.032, 0.012], [sx * 0.22, Hl * 0.42, D + 0.005],
      { color: 0x8d9096 });
    // Inside of the lid: a netting divider with a zip and two straps.
    lid.add(new PlaneGeometry(L - 2 * t, D - 2 * t).rotateX(Math.PI / 2), { tex: MESH },
      place(0, 0.01, D / 2));
    box(lid, [L - 2 * t, 0.003, D - 2 * t], [0, Hl - 0.014, D / 2], { color: 0x3a3f47 });

    // End of s10: grey tape round the closed case and a cable end that sticks out like a tail.
    const tape = batches.tape;
    tape.within(shell, () => {
      const band: Paint = { color: 0xa3a6aa };
      const tall = Hc + Hl + 0.035;
      box(tape, [0.058, tall, D + 0.024], [0.12, tall / 2 - 0.004, 0], band);
      box(tape, [0.058, tall, D + 0.024], [-0.2, tall / 2 - 0.004, 0], band, 0.035);
      box(tape, [0.058, 0.002, 0.11], [0.12, tall - 0.012, D / 2 + 0.06], band, 0, 0.5);
      const curve = new CatmullRomCurve3([
        new Vector3(L / 2 - 0.02, Hc + 0.02, 0.06),
        new Vector3(L / 2 + 0.07, Hc + 0.05, 0.1),
        new Vector3(L / 2 + 0.13, Hc - 0.03, 0.15),
        new Vector3(L / 2 + 0.1, Hc - 0.11, 0.21),
        new Vector3(L / 2 + 0.16, Hc - 0.15, 0.25),
      ]);
      tape.add(new TubeGeometry(curve, 24, 0.007, 6, false), { color: 0x1d1f22 });
      box(tape, [0.022, 0.012, 0.03], [L / 2 + 0.165, Hc - 0.155, 0.262], { color: 0xdedede }, 0.5);
      // The bat's handle out of the seam at the front (as on the belt, arrival/extras.ts).
      box(tape, [0.03, 0.02, 0.1], [-0.28, Hc + 0.004, D / 2 + 0.035], { color: 0xd9b98a }, 0.35);
    });

    // PACK!: the things thrown into the case, each in its own frame (centre, y up), so the set
    // can fly, spin and squash them (layout.ts PACK_REST, PACK_TIMES).
    /** A tag propped up on a thing, upright for the camera at the foot of the bed. */
    const tag = (batch: Batch, tex: Rect, w: number, at: [number, number, number], yaw: number) =>
      batch.add(new PlaneGeometry(w, w * (tex.h / tex.w)).rotateX(-Math.PI / 2 + 0.75),
        { tex, shade: () => 1 }, place(at[0], at[1], at[2], -yaw));
    {
      const laptop = batches.laptop;
      // The one laptop: silver, a dark seam where the lid closes.
      soft(laptop, [0.34, 0.022, 0.24], 0.006, [0, 0, 0], { color: 0xa9adb4 });
      box(laptop, [0.3, 0.002, 0.004], [0, 0.003, 0.121], { color: 0x3a3c40 });
    }
    {
      const second = batches.laptop2;
      soft(second, [0.34, 0.022, 0.24], 0.006, [0, 0, 0], { color: 0x56606e });
      // The sticky note of the second laptop: just in case.
      box(second, [0.08, 0.002, 0.08], [0.09, 0.0115, 0.05], { color: 0xd9e6a0 }, 0.38);
    }
    {
      const cables = batches.cables;
      for (let i = 0; i < 6; i += 1) {
        const knot = new TorusKnotGeometry(
          0.085, 0.005, low ? 16 : 28, low ? 3 : 4, 2 + (i % 3), 3 + (i % 4));
        cables.add(knot, { color: i % 3 === 0 ? 0xf2f2f2 : 0x1d1f22 },
          place(rng.range(-0.04, 0.04), rng.range(-0.03, 0.03), rng.range(-0.04, 0.04), i, i * 2));
      }
      for (let i = 0; i < 3; i += 1) {
        box(cables, [0.035, 0.014, 0.022], [0.09 - i * 0.07, 0.06 + i * 0.02, 0.09 - i * 0.05],
          { color: 0xdedede }, i * 0.9);
      }
      tag(cables, TAG_CABLES, 0.075, [0.02, 0.11, 0.1], PACK_REST.cables.yaw);
    }
    {
      const bat = batches.bat;
      const rubber: Paint = { color: 0xa8282c };
      bat.add(new CylinderGeometry(0.075, 0.075, 0.012, low ? 14 : 24), rubber);
      bat.add(new CylinderGeometry(0.076, 0.076, 0.005, low ? 14 : 24), { color: 0xd9b98a });
      box(bat, [0.1, 0.022, 0.03], [0.12, 0, 0], { color: 0xd9b98a });
      tag(bat, TAG_BAT, 0.16, [0.02, 0.035, -0.02], PACK_REST.bat.yaw);
    }
    {
      const antenna = batches.antenna;
      const black: Paint = { color: 0x1d1f22 };
      antenna.add(new CylinderGeometry(0.005, 0.009, 0.8, 6).rotateZ(Math.PI / 2), black,
        place(0.04, 0, 0));
      antenna.add(new CylinderGeometry(0.017, 0.017, 0.08, 10).rotateZ(Math.PI / 2), black,
        place(-0.4, 0, 0));
      antenna.add(new SphereGeometry(0.01, 8, 6), black, place(0.44, 0, 0));
      tag(antenna, TAG_ANTENNA, 0.15, [0.05, 0.03, 0.03], PACK_REST.antenna.yaw);
    }
  }

  // --- Bedside table: lamp, the phone on its charger, alarm clock, a book.
  {
    const b = FURNITURE.bedside;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const shade = grounded(0, 0.4, 0.66);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(satin, [0.03, 0.12, 0.03], [cx + sx * 0.18, 0.06, cz + sz * 0.17],
          { color: WOOD_DARK, shade });
      }
    }
    box(satin, [0.42, 0.38, 0.4], [cx, 0.31, cz], { ...veneer(WOOD_DARK), shade });
    box(satin, [0.45, 0.022, 0.43], [cx, b.heightM - 0.011, cz], veneer(WOOD_DARK));
    box(satin, [0.008, 0.15, 0.35], [b.x1 + 0.004, 0.4, cz], { color: 0x9c856a });
    box(satin, [0.008, 0.13, 0.35], [b.x1 + 0.002, 0.22, cz], { color: 0x3b3128 });
    satin.add(new SphereGeometry(0.014, 8, 6), { color: 0x8d9096 }, place(b.x1 + 0.016, 0.4, cz));
    // Lamp: foot, stem and a paper shade that glows.
    const metal: Paint = { color: 0x55524d };
    satin.add(new CylinderGeometry(0.055, 0.07, 0.025, 14), metal,
      place(LAMP.x, b.heightM + 0.0125, LAMP.z));
    satin.add(new CylinderGeometry(0.009, 0.009, 0.22, 8), metal,
      place(LAMP.x, b.heightM + 0.13, LAMP.z));
    glow.add(new CylinderGeometry(0.075, 0.13, 0.17, low ? 10 : 18, 1, true), {
      color: 0xffdcae,
      gain: 1.25,
      shade: (p) => 0.7 + 0.75 * Math.exp(-(((p.y - LAMP.y + 0.02) / 0.07) ** 2)),
    }, place(LAMP.x, LAMP.y, LAMP.z));
    // Phone, face up, charging: the cable runs off the table to the socket in the head wall.
    const phone = place(cx + 0.11, b.heightM + 0.004, cz - 0.1, 0.5);
    satin.add(new BoxGeometry(0.074, 0.008, 0.152), { color: 0x17181b }, phone);
    glow.add(new PlaneGeometry(0.066, 0.14).rotateX(-Math.PI / 2), { tex: PHONE, gain: 0.9 },
      place(cx + 0.11, b.heightM + 0.0085, cz - 0.1, 0.5));
    const plugZ = b.z0 - 0.09;
    box(satin, [0.03, 0.05, 0.045], [sideX + 0.017, 0.32, plugZ], { color: 0xe9e7e2 });
    for (const y of [0.32, 0.41]) {
      satin.add(new PlaneGeometry(0.085, 0.085), { tex: SOCKET },
        place(sideX + 0.003, y, plugZ, Math.PI / 2));
    }
    if (!low) {
      const cable = new CatmullRomCurve3([
        new Vector3(cx + 0.075, b.heightM + 0.004, cz - 0.165),
        new Vector3(cx + 0.03, b.heightM + 0.006, cz - 0.2),
        new Vector3(cx - 0.02, b.heightM - 0.03, b.z0 - 0.02),
        new Vector3(cx - 0.1, 0.4, b.z0 - 0.06),
        new Vector3(sideX + 0.05, 0.3, plugZ + 0.01),
        new Vector3(sideX + 0.03, 0.32, plugZ),
      ]);
      satin.add(new TubeGeometry(cable, 20, 0.0035, 5, false), { color: 0xe4e2de });
    }
    // Alarm clock and last night's book.
    box(satin, [0.05, 0.056, 0.115], [cx - 0.1, b.heightM + 0.028, cz + 0.12], { color: 0x1b1c1f },
      -0.45);
    glow.add(new PlaneGeometry(0.1, 0.046), { tex: CLOCK, gain: 1.5 },
      place(cx - 0.1 + 0.0235, b.heightM + 0.028, cz + 0.12 + 0.0115, Math.PI / 2 - 0.45));
    soft(satin, [0.13, 0.026, 0.19], 0.004, [cx + 0.08, b.heightM + 0.013, cz + 0.1],
      { color: 0x4b6f78 }, 0.25);
    box(satin, [0.124, 0.02, 0.184], [cx + 0.082, b.heightM + 0.013, cz + 0.1], { color: 0xe8e4d8 },
      0.25);
  }

  // --- Head wall: two posters over the bed, a shelf of books over the bedside table.
  {
    const x = sideX + 0.004;
    matte.add(new PlaneGeometry(0.8, 0.56), { tex: POSTER_MAP, shade: () => 0.96 },
      place(x, 1.54, -0.67, Math.PI / 2, 0, 0.018));
    matte.add(new PlaneGeometry(0.4, 0.566), { tex: POSTER_MOON, shade: () => 0.96 },
      place(x, 1.58, -0.03, Math.PI / 2, 0, -0.03));
    const tape: Paint = { color: 0xe9e2cc };
    for (const [y, z, roll] of [[1.81, -1.05, 0.7], [1.83, -0.29, -0.7], [1.27, -1.06, -0.7],
      [1.28, -0.28, 0.7], [1.86, -0.03, 0]] as const) {
      matte.add(new PlaneGeometry(0.06, 0.022), tape, place(x + 0.001, y, z, Math.PI / 2, 0, roll));
    }
    const shelfY = 1.5;
    box(satin, [0.2, 0.025, 0.96], [sideX + 0.1, shelfY, 0.78], wood(1, WOOD_DARK));
    for (const z of [0.42, 1.14]) {
      box(satin, [0.16, 0.012, 0.012], [sideX + 0.08, shelfY - 0.018, z], { color: DARK });
      box(satin, [0.012, 0.13, 0.012], [sideX + 0.006, shelfY - 0.07, z], { color: DARK });
    }
    const spines = [0x2d3a55, 0xd9d2c0, 0x5d6b3a, 0x6e2b4a, 0xe8e6e0, 0x4a6a8f, 0x3f5f58, 0x8a8f98];
    let z = 0.33;
    const books = low ? 6 : 10;
    for (let i = 0; i < books; i += 1) {
      const thick = rng.range(0.024, 0.05);
      const tall = rng.range(0.17, 0.24);
      const deep = rng.range(0.12, 0.15);
      const lean = i === books - 1 ? 0.22 : 0;
      box(satin, [deep, tall, thick],
        [sideX + 0.02 + deep / 2, shelfY + 0.0125 + tall / 2 - lean * 0.02,
        z + thick / 2 + lean * 0.03],
        { color: spines[i % spines.length] }, 0, lean);
      z += thick + 0.003;
    }
    // A plant that has seen better days, and a small frame.
    satin.add(new CylinderGeometry(0.055, 0.042, 0.09, 12), { color: 0xc9cdd0 },
      place(sideX + 0.1, shelfY + 0.0575, 1.0));
    const leaf: Paint = { color: 0x5f7a52, shade: folds(0.6) };
    for (let i = 0; i < (low ? 3 : 7); i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const droop = 0.9 + 0.35 * ((i * 37) % 5) / 5;
      matte.add(new SphereGeometry(1, 6, 4), leaf,
        place(sideX + 0.1 + Math.sin(a) * 0.045, shelfY + 0.14, 1.0 + Math.cos(a) * 0.045,
          a, droop, 0, [0.022, 0.085, 0.008]));
    }
    box(satin, [0.014, 0.13, 0.1], [sideX + 0.05, shelfY + 0.077, 1.18], { color: DARK }, 0.25);
    box(satin, [0.002, 0.1, 0.07], [sideX + 0.058, shelfY + 0.077, 1.182], { color: 0xb8c4c8 },
      0.25);
  }

  // --- Wardrobe on the head wall: two doors (one ajar), handles, a moving box on top.
  {
    const w = FURNITURE.wardrobe;
    const deep = w.x1 - w.x0;
    const span = w.z1 - w.z0;
    const cz = (w.z0 + w.z1) / 2;
    const shade = grounded(0, 0.5, 0.74);
    const paint = (): Paint => ({ ...veneer(0xd3cec3, true), shade });
    box(satin, [deep - 0.03, w.heightM - 0.06, span],
      [w.x0 + (deep - 0.03) / 2, 0.06 + (w.heightM - 0.06) / 2, cz], paint());
    box(satin, [deep - 0.08, 0.06, span - 0.04], [w.x0 + (deep - 0.08) / 2, 0.03, cz],
      { color: 0x34322f });
    box(satin, [0.004, w.heightM - 0.08, span - 0.02],
      [w.x1 - 0.031, 0.06 + (w.heightM - 0.06) / 2, cz], { color: 0x2a2826 });
    const doorZ = span / 2 - 0.004;
    const door = (hingeZ: number, dir: 1 | -1, ajar: number): void => {
      satin.within(place(w.x1 - 0.028, 0, hingeZ, dir * ajar), () => {
        box(satin, [0.024, w.heightM - 0.1, doorZ],
          [0.012, 0.07 + (w.heightM - 0.1) / 2, (dir * doorZ) / 2], paint());
        soft(satin, [0.02, 0.18, 0.014], 0.005, [0.036, 1.05, dir * (doorZ - 0.05)],
          { color: 0x8d9096 });
      });
    };
    door(w.z0, 1, 0.16);
    door(w.z1, -1, 0);
    // The shirt for the flight, on a hanger hooked over the door that stands ajar.
    const hung = place(w.x1 - 0.028, 0, w.z0, 0.16);
    satin.within(hung, () => {
      box(satin, [0.05, 0.012, 0.012], [0.02, w.heightM - 0.024, 0.24], { color: 0x8d9096 });
      box(satin, [0.012, 0.16, 0.012], [0.045, w.heightM - 0.1, 0.24], { color: 0x8d9096 });
      box(satin, [0.014, 0.014, 0.4], [0.045, w.heightM - 0.18, 0.24], { color: WOOD_DARK });
    });
    matte.within(hung, () => {
      matte.add(
        surface(low ? 4 : 10, low ? 4 : 12, (u, v, out) => {
          const across = (u - 0.5) * 2;
          const shoulder = 0.07 * Math.abs(across) ** 1.4;
          const sleeve = Math.abs(across) > 0.72 ? 1 : 0;
          const length = sleeve ? 0.34 : 0.72;
          const wave = 0.012 * Math.sin(u * 13 + v * 3) * v;
          out.set(0.05 + 0.014 * (1 - Math.abs(across)) + wave,
            w.heightM - 0.17 - shoulder - length * v,
            0.24 + across * (0.21 + 0.03 * v));
        }),
        { color: 0xa9bfd6, shade: (_p, n) => 0.6 + 0.4 * Math.abs(n.x) ** 0.7 },
      );
    });
    box(matte, [0.44, 0.27, 0.5], [w.x0 + 0.3, w.heightM + 0.135, cz - 0.16],
      { color: CARDBOARD, shade: folds(0.8) }, 0.12);
    box(matte, [0.445, 0.004, 0.06], [w.x0 + 0.3, w.heightM + 0.272, cz - 0.16],
      { color: 0xcfc3a6 }, 0.12);
    if (!low) {
      box(matte, [0.3, 0.16, 0.34], [w.x0 + 0.26, w.heightM + 0.08, cz + 0.3],
        { color: 0x9d886c, shade: folds(0.8) }, -0.2);
    }
  }

  // --- Desk on the window wall: laptop still open, a mug, papers, a lamp; calendar and pin board.
  {
    const d = FURNITURE.desk;
    const cx = (d.x0 + d.x1) / 2;
    const cz = (d.z0 + d.z1) / 2;
    const top = d.heightM;
    box(satin, [d.x1 - d.x0, 0.03, d.z1 - d.z0], [cx, top - 0.015, cz], veneer(0xbfae95));
    const leg: Paint = { color: 0x303236, shade: grounded(0, 0.4, 0.6) };
    for (const z of [d.z0 + 0.04, d.z1 - 0.04]) box(satin, [0.04, top - 0.03, 0.04],
      [d.x0 + 0.04, (top - 0.03) / 2, z], leg);
    box(satin, [0.04, 0.04, d.z1 - d.z0 - 0.08], [d.x0 + 0.04, 0.12, cz], leg);
    box(satin, [0.38, top - 0.05, d.z1 - d.z0 - 0.04], [d.x1 - 0.2, (top - 0.05) / 2 + 0.01, cz],
      { ...veneer(0xcbc6bb, true), shade: grounded(0, 0.4, 0.66) });
    for (const y of [0.56, 0.36, 0.16]) {
      box(satin, [0.34, 0.004, 0.004], [d.x1 - 0.2, y - 0.09, d.z1 - 0.018], { color: 0x55524d });
      box(satin, [0.09, 0.014, 0.014], [d.x1 - 0.2, y, d.z1 - 0.012], { color: 0x8d9096 });
    }
    // Laptop: base with keys, the lid up, the screen lit.
    const laptop = place(cx - 0.14, top, cz - 0.02, 0.22);
    satin.within(laptop, () => {
      box(satin, [0.33, 0.016, 0.23], [0, 0.008, 0], { color: 0x4a4c52 });
      satin.add(new PlaneGeometry(0.31, 0.21).rotateX(-Math.PI / 2), { tex: KEYS },
        place(0, 0.0165, 0));
      satin.within(place(0, 0.016, -0.115, 0, -0.32), () => {
        box(satin, [0.33, 0.215, 0.008], [0, 0.1075, 0], { color: 0x4a4c52 });
      });
    });
    glow.within(laptop, () => {
      glow.within(place(0, 0.016, -0.115, 0, -0.32), () => {
        glow.add(new PlaneGeometry(0.31, 0.192), { tex: SCREEN, gain: 1.25 },
          place(0, 0.108, 0.0045));
      });
    });
    // Mug with yesterday's coffee.
    const mug = place(cx + 0.2, top, cz + 0.1);
    satin.within(mug, () => {
      satin.add(new CylinderGeometry(0.04, 0.036, 0.095, low ? 8 : 14), { color: 0xe6e3dc },
        place(0, 0.0475, 0));
      satin.add(new CylinderGeometry(0.0408, 0.0395, 0.022, low ? 8 : 14), { color: 0x4f7f86 },
        place(0, 0.05, 0));
      satin.add(new CircleGeometry(0.034, 12).rotateX(-Math.PI / 2), { color: 0x2a1c12 },
        place(0, 0.088, 0));
      satin.add(new TorusGeometry(0.026, 0.007, 5, 10, Math.PI), { color: 0xe6e3dc },
        place(0.04, 0.05, 0, 0, 0, -Math.PI / 2));
    });
    // Papers, a note, a pen cup, the desk lamp (off).
    box(satin, [0.21, 0.012, 0.297], [d.x1 - 0.2, top + 0.006, cz - 0.04], { color: 0xecebe6 },
      0.2);
    box(satin, [0.21, 0.002, 0.297], [d.x1 - 0.19, top + 0.013, cz - 0.03], { color: 0xf5f4ef },
      0.32);
    box(satin, [0.076, 0.002, 0.076], [cx + 0.02, top + 0.001, cz + 0.17], { color: 0xb9dcae },
      0.2);
    if (!low) {
      satin.add(new CylinderGeometry(0.036, 0.032, 0.1, 10), { color: 0x3b3e44 },
        place(d.x0 + 0.1, top + 0.05, d.z0 + 0.12));
      for (const [dx, dz, tilt, color] of [[0.01, 0, 0.12, 0x2d3a55],
        [-0.012, 0.01, -0.15, 0xd9d2c0], [0, -0.012, 0.05, 0x6e2b4a]] as const) {
        satin.add(new CylinderGeometry(0.004, 0.004, 0.15, 5), { color },
          place(d.x0 + 0.1 + dx, top + 0.1, d.z0 + 0.12 + dz, 0, tilt, tilt));
      }
      const lamp: Paint = { color: 0x4b5a55 };
      const lx = d.x1 - 0.1;
      const lz = d.z0 + 0.1;
      satin.add(new CylinderGeometry(0.065, 0.07, 0.02, 14), lamp, place(lx, top + 0.01, lz));
      box(satin, [0.014, 0.3, 0.014], [lx - 0.05, top + 0.16, lz], lamp, 0, 0, 0.35);
      box(satin, [0.014, 0.28, 0.014], [lx - 0.2, top + 0.34, lz], lamp, 0, 0, 1.15);
      satin.add(new CylinderGeometry(0.03, 0.07, 0.1, 12, 1, false), lamp,
        place(lx - 0.34, top + 0.37, lz + 0.01, 0, 0, 0.5));
      // Power strip on the floor under the desk, its lead to the wall.
      box(satin, [0.3, 0.04, 0.06], [d.x0 + 0.4, 0.02, d.z0 + 0.12],
        { color: 0xe4e2de, shade: () => 0.7 });
      box(satin, [0.02, 0.006, 0.02], [d.x0 + 0.28, 0.042, d.z0 + 0.12],
        { color: 0xb53a44, shade: () => 0.8 });
    }
    // Wall above the desk: calendar with the days crossed out, pin board with postcards.
    matte.add(new PlaneGeometry(0.3, 0.4), { tex: CALENDAR },
      place(d.x0 + 0.2, 1.5, backZ + 0.005, 0, 0, -0.02));
    box(satin, [0.66, 0.5, 0.012], [cx + 0.2, 1.46, backZ + 0.006], wood(0, WOOD_DARK));
    matte.add(new PlaneGeometry(0.62, 0.46), { tex: CORK }, place(cx + 0.2, 1.46, backZ + 0.0125));
    const pinned: readonly (readonly [number, number, number])[] = [
      [-0.17, 0.1, 0.06],
      [0.14, 0.11, -0.05],
      [0.02, -0.1, 0.03],
    ];
    pinned.forEach(([dx, dy, roll], i) => {
      const card = CARDS[i];
      if (!card) return;
      matte.add(new PlaneGeometry(0.2, 0.142), { tex: card },
        place(cx + 0.2 + dx, 1.46 + dy, backZ + 0.0145, 0, 0, roll));
    });
    for (const [dx, dy, color] of [[-0.2, -0.12, 0xb9dcae], [0.22, -0.1, 0xe6c3d0],
      [0.24, -0.02, 0xbcd3e6]] as const) {
      matte.add(new PlaneGeometry(0.075, 0.075), { color },
        place(cx + 0.2 + dx, 1.46 + dy, backZ + 0.0145, 0, 0, dx));
    }
  }

  // --- Chair, pulled out: the clothes for the trip folded on the seat, a hoodie over the back.
  {
    const c = FURNITURE.chair;
    const chair = place((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2, -0.85);
    const seat = wood(1, WOOD_DARK);
    const leg: Paint = { color: WOOD_DARK, shade: grounded(0, 0.3, 0.6) };
    satin.within(chair, () => {
      for (const sx of [-1, 1]) {
        box(satin, [0.032, 0.44, 0.032], [sx * 0.18, 0.22, 0.17], leg);
        box(satin, [0.032, 0.9, 0.032], [sx * 0.18, 0.45, -0.19], leg);
      }
      box(satin, [0.42, 0.03, 0.42], [0, 0.455, 0], seat);
      box(satin, [0.36, 0.14, 0.02], [0, 0.78, -0.19], seat);
      box(satin, [0.36, 0.04, 0.02], [0, 0.6, -0.19], seat);
    });
    matte.within(chair, () => {
      // Folded stack on the seat: jeans, a jumper, two shirts, rolled socks on top.
      const stack: readonly (readonly [number, number, number])[] = [
        [0x44597a, 0.045, 0.06],
        [0x7c8a6e, 0.05, -0.08],
        [0xd9d6cf, 0.028, 0.12],
        [0x6f9fd0, 0.028, -0.04],
      ];
      let y = 0.47;
      for (const [color, thick, turn] of stack) {
        soft(matte, [0.3, thick, 0.25], Math.min(0.012, thick / 2.2), [0.01, y + thick / 2, 0.02],
          { color, shade: folds(0.7) }, turn);
        y += thick;
      }
      if (!low) {
        for (const dx of [-0.05, 0.05]) {
          matte.add(new SphereGeometry(0.035, 8, 6), { color: 0x3b3e44, shade: folds(0.7) },
            place(dx, y + 0.028, 0.05, 0, 0, 0, [1.4, 0.8, 1]));
        }
      }
      // Hoodie over the backrest: down the front, over the top rail, down the back.
      matte.add(
        surface(low ? 4 : 10, low ? 6 : 14, (u, w, out) => {
          const across = -0.2 + 0.4 * u;
          const arc = Math.min(Math.max((w - 0.42) / 0.16, 0), 1);
          const front = w < 0.5 ? 1 : -1;
          const hang = w < 0.42 ? (0.42 - w) / 0.42 : w > 0.58 ? (w - 0.58) / 0.42 : 0;
          const wave = 0.012 * Math.sin(u * 9 + w * 4) * hang;
          const lap = w < 0.42 ? 0.022 : w > 0.58 ? -0.022 : 0.022 * Math.cos(arc * Math.PI);
          const z = -0.19 + lap;
          const y0 = 0.86 + 0.022 * Math.sin(arc * Math.PI) - hang * (front > 0 ? 0.3 : 0.38);
          out.set(across * (1 + 0.08 * hang), y0, z + front * (0.012 * hang + wave));
        }),
        { color: 0x59687a, shade: (_p, n) => 0.62 + 0.38 * Math.abs(n.z) ** 0.6 },
      );
    });
  }

  // --- On the floor: the rug, slippers, the backpack leaning on the bed.
  {
    const r = FURNITURE.rug;
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    box(matte, [r.x1 - r.x0, r.heightM - 0.001, r.z1 - r.z0], [cx, (r.heightM - 0.001) / 2, cz],
      { color: 0x6e6a66 });
    const rug = new PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0, low ? 1 : 6, low ? 1 : 4);
    matte.add(rug.rotateX(-Math.PI / 2),
      { tex: RUG, shade: (p) => 0.75 + 0.25 * smoothstep(0, 0.3, p.z - BED.frameHalfZ) },
      place(cx, r.heightM, cz));
    if (!low) {
      for (const [x, z, yaw] of [[-0.36, 1.02, 0.25], [-0.2, 1.06, 0.1]] as const) {
        soft(matte, [0.1, 0.03, 0.26], 0.012, [x, r.heightM + 0.015, z], { color: 0x55606e }, yaw);
        soft(matte, [0.104, 0.05, 0.14], 0.02,
          [x + Math.sin(yaw) * -0.055, r.heightM + 0.036, z - Math.cos(yaw) * 0.055],
          { color: 0x4a5461, shade: folds(0.7) }, yaw);
      }
    }
    const pack = place(0.72, 0, 0.9, 0.12, -0.2);
    matte.within(pack, () => {
      soft(matte, [0.3, 0.44, 0.17], 0.05, [0, 0.22, 0],
        { color: 0x3f4652, shade: grounded(0, 0.3, 0.7) });
      soft(matte, [0.23, 0.2, 0.06], 0.025, [0, 0.15, 0.1],
        { color: 0x383e49, shade: grounded(0, 0.3, 0.7) });
      box(matte, [0.24, 0.006, 0.01], [0, 0.26, 0.13], { color: 0x1d2330 });
      if (!low) {
        matte.add(new TorusGeometry(0.04, 0.008, 5, 10, Math.PI), { color: 0x1d2330 },
          place(0, 0.44, 0));
      }
    });
  }

  const layers = {} as Record<Layer, BufferGeometry | null>;
  const triangles = {} as Record<Layer, number>;
  for (const layer of LAYERS) {
    triangles[layer] = batches[layer].triangles;
    layers[layer] = batches[layer].build();
  }
  return { layers, triangles };
}
