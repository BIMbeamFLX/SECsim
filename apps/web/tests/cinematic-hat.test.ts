import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  fitPaperHat,
  flapAt,
  flapHeight,
  type HatFit,
  type HeadScan,
  hullOutline,
  PAPER_HAT,
  paperHatGeometry,
  scanHead,
} from '../src/cinematic/scenes/cabin/hat';
import { buildSitPose } from '../src/cinematic/scenes/cabin/sit';
import { type Figure, loadFigure } from '../src/cinematic/scenes/office/figure';
import { CAST, castLod2File } from '../src/npc/cast';

/** Metres per unit of a synthetic head. */
const UNIT = 1;

/**
 * A head as an ellipsoid of skin running down the neck, with a shell of hair 4 mm outside it
 * from `hairline` up: the shape of the neighbour's head, about 15 by 19 cm.
 */
function syntheticHead(hairline: number): HeadScan {
  const points: [number, number, number][] = [];
  const hair: boolean[] = [];
  const [a, b, c, centre] = [0.075, 0.12, 0.095, 0.04];
  for (let i = 0; i <= 80; i += 1) {
    const lat = -Math.PI / 2 + (Math.PI * i) / 80;
    for (let j = 0; j < 64; j += 1) {
      const lon = (2 * Math.PI * j) / 64;
      const at = (grow: number): [number, number, number] => [
        (a + grow) * Math.cos(lat) * Math.sin(lon),
        centre + (b + grow) * Math.sin(lat),
        (c + grow) * Math.cos(lat) * Math.cos(lon),
      ];
      points.push(at(0));
      hair.push(false);
      const shell = at(0.004);
      if (shell[1] >= hairline) {
        points.push(shell);
        hair.push(true);
      }
    }
  }
  // The neck, the lowest of the skin.
  for (let k = 0; k < 16; k += 1) {
    const t = (2 * Math.PI * k) / 16;
    points.push([0.05 * Math.sin(t), -0.09, 0.05 * Math.cos(t)]);
    hair.push(false);
  }
  return { points, hair, unitM: UNIT };
}

/** Metres to the joint frame of a fit. */
function m(fit: HatFit, metres: number): number {
  return metres / fit.unitM;
}

/**
 * The hat sits: the brim is at the hairline, touches the head in front and behind over the
 * width of the head, and no scanned point lies outside a flap above the brim.
 */
function expectSeated(fit: HatFit, scan: HeadScan, label: string): void {
  expect(fit.brimY, label).toBeCloseTo(fit.hairline, 6);
  // Touch: every column over the head has a point within a few millimetres of its brim.
  const touch = m(fit, 0.006);
  for (const column of fit.ring.slice(1, -1)) {
    for (const z of [column.front, column.back]) {
      const near = scan.points.some(([x, y, pz]) =>
        Math.hypot(x - column.x, y - fit.brimY, pz - z) < touch);
      expect(near, `${label}: brim at x ${column.x.toFixed(3)} z ${z.toFixed(3)}`).toBe(true);
    }
  }
  // No paper through hair or skin: above the brim every point is inside both flaps.
  const tolerance = m(fit, 0.0015);
  const half = m(fit, PAPER_HAT.spanM / 2);
  let inside = 0;
  for (const [x, y, z] of scan.points) {
    const h = y - fit.brimY;
    if (h <= m(fit, PAPER_HAT.sinkM) || Math.abs(x - fit.centreX) >= half) continue;
    expect(h, `${label}: point over the crest`).toBeLessThanOrEqual(flapHeight(fit, x));
    const flap = flapAt(fit, x, h);
    expect(z, `${label}: through the front flap`).toBeLessThanOrEqual(flap.front + tolerance);
    expect(z, `${label}: through the back flap`).toBeGreaterThanOrEqual(flap.back - tolerance);
    inside += 1;
  }
  expect(inside, label).toBeGreaterThan(50);
}

describe('paper hat fit', () => {
  it('reads the front and back of a convex outline per column', () => {
    const circle = Array.from({ length: 72 }, (_, i) => {
      const t = (2 * Math.PI * i) / 72;
      return [0.1 * Math.sin(t), 0.1 * Math.cos(t)] as const;
    });
    // A dent does not pull the outline in: paper stretches over it.
    const dented = [...circle, [0, 0.02] as const];
    const { front, back } = hullOutline(dented, [-0.2, 0, 0.05]);
    expect(front[0]).toBeNull();
    expect(front[1]).toBeCloseTo(0.1, 3);
    expect(back[1]).toBeCloseTo(-0.1, 3);
    expect(front[2]).toBeCloseTo(Math.sqrt(0.01 - 0.0025), 2);
  });

  it('puts the brim on the measured hairline of a synthetic head', () => {
    for (const hairline of [0.08, 0.1, 0.12]) {
      const scan = syntheticHead(hairline);
      const fit = fitPaperHat(scan);
      // The lowest hair at the front of the forehead, within the sampling of the shell.
      expect(Math.abs(fit.hairline - hairline), String(hairline)).toBeLessThan(0.006);
      expect(fit.top).toBeCloseTo(0.04 + 0.124, 3);
      expectSeated(fit, scan, `synthetic ${hairline}`);
    }
  });

  it('builds the hat on its fit: brim ring at the hairline, crest over the hair', () => {
    const fit = fitPaperHat(syntheticHead(0.1));
    const geometry = paperHatGeometry(fit);
    const position = geometry.getAttribute('position');
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < position.count; i += 1) {
      low = Math.min(low, position.getY(i));
      high = Math.max(high, position.getY(i));
    }
    expect(low).toBeCloseTo(fit.brimY, 6);
    expect(high).toBeLessThanOrEqual(fit.brimY + PAPER_HAT.crestM + 1e-6);
    expect(high).toBeGreaterThan(fit.brimY + PAPER_HAT.crestM * 0.95);
    expect(high).toBeGreaterThan(fit.top);
    expect(geometry.getIndex()!.count / 3).toBeLessThan(800);
  });
});

/** The app's public folder: the asset base of a local checkout. */
const PUBLIC = 'public';
const FILES = [CAST.pax_neighbour.file, castLod2File('pax_neighbour')];
/** The cast files are pipeline output, absent in a bare clone. */
const INSTALLED = FILES.every((file) => existsSync(join(PUBLIC, file)));

/** A cast file without its atlas: node has no image decoder (the geometry is what counts). */
function withoutImages(path: string): ArrayBuffer {
  const data = readFileSync(path);
  const length = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + length).toString('utf8'));
  for (const material of json.materials ?? []) {
    delete material.pbrMetallicRoughness?.baseColorTexture;
  }
  delete json.textures;
  delete json.images;
  delete json.samplers;
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 0x20);
  text.copy(padded);
  const out = Buffer.concat([data.subarray(0, 12), Buffer.alloc(8), padded,
    data.subarray(20 + length)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(padded.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  return Uint8Array.from(out).buffer;
}

describe.skipIf(!INSTALLED)('paper hat on the neighbour as the cabin loads him', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', async (url: string): Promise<Response> =>
      new Response(withoutImages(join(PUBLIC, url))));
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });
  const height = CAST.pax_neighbour.heightM;
  // As the cabin seats him (cabin.ts): hands on the tray, knees together.
  const seat = (model: Parameters<typeof buildSitPose>[0]) =>
    buildSitPose(model, { hands: 'tray', kneeSpread: -0.12 });

  it('sits on the measured hairline of the seated, far and standing figure', async () => {
    const figures: [string, Figure][] = [
      ['seated', await loadFigure('', FILES[0], height, seat, undefined, 0.4)],
      ['far', await loadFigure('', FILES[1], height, seat, undefined, 0.4)],
      ['standing', await loadFigure('', FILES[0], height, 'stand', undefined, 0.8)],
    ];
    const hairlines: number[] = [];
    for (const [label, figure] of figures) {
      figure.update(0);
      const scan = scanHead(figure);
      expect(scan, label).not.toBeNull();
      const fit = fitPaperHat(scan!);
      // The hairline lies between the brows and the top of the head.
      const below = (fit.top - fit.hairline) * fit.unitM;
      expect(below, label).toBeGreaterThan(0.03);
      expect(below, label).toBeLessThan(0.07);
      expectSeated(fit, scan!, label);
      hairlines.push(fit.hairline * fit.unitM);
      figure.dispose();
    }
    // One head in three builds and poses: the same hairline within a few millimetres.
    expect(Math.max(...hairlines) - Math.min(...hairlines)).toBeLessThan(0.005);
  });
});
