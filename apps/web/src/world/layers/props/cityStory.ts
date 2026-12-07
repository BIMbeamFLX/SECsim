import {
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  SRGBColorSpace,
} from 'three';
import { addStoryFigure } from '../../../npc/storyFigures';
import type { WorldContext } from '../../context';
import type { Vec2, WorldLocation } from '../../format';
import { MeshBuilder } from '../landmarks/geometry';
import { drape } from '../landmarks/furniture';
import type { LampPost, PropBox } from './posts';
import { lidoLocal } from './lidoLocals';
import { buildZarco, ZARCO_STEPS } from './zarco';
import { terrainSurfaceSampler } from '../terrain/sampling';
import { ART2D } from '../../../art2d';
import { paintedTexture, plateCanvas } from '../../painted';
import {
  BOARD_NOTICE_ROW,
  CITY_PLATES,
  type CityPlate,
  MEMORIAL_CENTRE_Y,
  NOTICE_PAPERS,
  NOTICES_ART,
  noticeArea,
  paintAtm,
  paintAtmSlip,
  paintBailoutNote,
  paintBailoutParcel,
  paintBoardFace,
  paintBoardHeader,
  paintCorrection,
  paintFascia,
  paintJar,
  paintMemorial,
  paintNotice,
  paintSicher,
  paintZarco,
} from './cityArt';

type CityContext = Pick<WorldContext, 'data' | 'heightAt' | 'time' | 'chapter'> &
  Partial<Pick<WorldContext, 'focus' | 'grid' | 'settings'>>;
/** Height of the drawn ground, which the low tier's coarser terrain can lift above heightAt. */
type Surface = (x: number, z: number) => number;

/** Standing positions on the Funchal bake, in front of the scene furniture. */
export const CITY_APPROACHES = {
  bank: { x: 574.6, z: 1104.35 },
  bankAlley: { x: 580, z: 1063.4 },
  harbourBar: { x: 320, z: 1268.6 },
  lido: { x: -1671, z: 2353.6 },
} as const;

type Asset =
  'branch' | 'parcel' | 'billiards' | 'cards' | 'pingPong' | 'board' | 'plaque' | 'bench' | 'zarco';
interface Placement {
  id: string;
  asset: Asset;
  x: number;
  z: number;
  yaw: number;
  label?: string;
  /** Width, height, depth and local x/z offset of the solid footprint. */
  solid: readonly [number, number, number, number, number];
}

export const CITY_PROPS: readonly Placement[] = [
  {
    id: 'zarco-monument',
    asset: 'zarco',
    // OSM node 689469805, projected into the Funchal bake.
    x: 494.24,
    z: 1007.51,
    yaw: .21,
    solid: [2.20, 4.20, 2.20, 0, 0],
  },
  {
    id: 'fiat-lux',
    asset: 'branch',
    x: 573.9,
    z: 1100.82,
    yaw: 0.165,
    solid: [5.4, 2.65, 0.85, 0, 0.32],
  },
  {
    id: 'bank-back-door',
    asset: 'parcel',
    x: 580,
    z: 1065.1,
    yaw: -2.91,
    solid: [1.15, 0.95, 0.52, 0, 0.2],
  },
  {
    id: 'harbour-billiards',
    asset: 'billiards',
    x: 321.8,
    z: 1272.8,
    yaw: 0.16,
    solid: [2.65, 0.87, 1.48, 0, 0],
  },
  {
    id: 'printing-table',
    asset: 'cards',
    x: 316.5,
    z: 1272.5,
    yaw: 0.16,
    solid: [1.5, 0.78, 0.88, 0, 0],
  },
  {
    id: 'lido-table-tennis',
    asset: 'pingPong',
    x: -1675.5,
    z: 2357,
    yaw: 0.29,
    solid: [2.74, 0.76, 1.525, 0, 0],
  },
  {
    id: 'lido-board',
    asset: 'board',
    x: -1671,
    z: 2356.3,
    yaw: Math.PI,
    label: 'LIDO',
    solid: [1.64, 1.88, 0.17, 0, 0],
  },
  {
    id: 'lido-seats',
    asset: 'bench',
    x: -1676.8,
    z: 2360.3,
    yaw: Math.PI,
    solid: [1.95, 0.78, 0.5, 0, 0],
  },
  {
    id: 'inflation-memorial',
    asset: 'plaque',
    x: 595.2,
    z: 985,
    yaw: -1.38,
    solid: [0.72, 1.12, 0.55, 0, 0],
  },
  {
    id: 'courtyard-board',
    asset: 'board',
    x: 149.1,
    z: 731.9,
    yaw: 1.57,
    label: 'COURTYARD',
    solid: [1.64, 1.88, 0.17, 0, 0],
  },
  {
    id: 'pier-board',
    asset: 'board',
    x: -1614,
    z: 2385.2,
    yaw: Math.PI,
    label: 'LIDO PIER',
    solid: [1.64, 1.88, 0.17, 0, 0],
  },
];

/** The collage and fixture have their own coordinates. */
export function hasCityStory(locations: readonly WorldLocation[]): boolean {
  return locations.some((p) => p.nr === 9 && Math.hypot(p.x + 1649.63, p.z - 2368.94) < 2);
}

/** Keep generic bins, kiosks and seating off the authored props and their player approaches. */
export function cityFurnitureClearance(locations: readonly WorldLocation[]) {
  if (!hasCityStory(locations)) return undefined;
  const circles = CITY_PROPS.map((p) => ({
    x: p.x,
    z: p.z,
    radius: Math.hypot(p.solid[0], p.solid[2]) / 2 + 1,
  }));
  for (const point of Object.values(CITY_APPROACHES)) circles.push({ ...point, radius: 1.5 });
  return (x: number, z: number, radius: number) =>
    circles.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < (radius + c.radius) ** 2);
}

const steel = 0x42484a,
  basalt = 0x464641,
  dark = 0x292b2a,
  wood = 0x79513d;
const brass = 0xae8c54,
  ivory = 0xe3dac1,
  paper = 0xeee9db,
  felt = 0x374e59;
/** Paints a plate's picture and its words; w and h are the canvas pixels. */
type PlatePaint = (
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  image: CanvasImageSource,
) => void;
/** A label shows this picture under its words once it has loaded (ORDERS-b3.md A1). */
interface LabelArt {
  plate: CityPlate;
  paint: PlatePaint;
}
type Label = (
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bg: string,
  ink?: string,
  art?: LabelArt,
) => Mesh | undefined;
/**
 * A picture-only plate centred at (x, y, z): hidden until its picture is in, then shown;
 * `onPicture` hides the plain parts it replaces.
 */
type Plate = (
  name: string,
  plate: CityPlate,
  x: number,
  y: number,
  z: number,
  paint: PlatePaint,
  onPicture?: () => void,
) => Mesh | undefined;
/** Where the plain papers of a noticeboard go, and how to hide them once painted ones are in. */
interface Papers {
  builder: MeshBuilder;
  hide(): void;
}

/** Build in metres around the placement; +z looks out of the front of each piece. */
function furniture(
  p: Placement,
  label: Label,
  plate: Plate,
  week: number,
  papers: Papers,
): MeshBuilder {
  const b = new MeshBuilder();
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number) {
    b.aabox('paint', x - w / 2, y, z - d / 2, w, h, d, tint);
  }
  function post(x: number, y: number, z: number, r: number, h: number, c: number) {
    b.prism('paint', x, y, z, r, h, 12, c);
  }
  function table(w: number, h: number, d: number, top: number, legs: number) {
    box(0, h - 0.11, 0, w, 0.11, d, top);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        box(x * (w / 2 - 0.14), -0.22, z * (d / 2 - 0.14), 0.12, h + 0.11, 0.12, legs);
  }
  switch (p.asset) {
    case 'zarco':
      buildZarco(b);
      label('JOÃO GONÇALVES ZARCO', 0, 3.93, .869, 1.54, .25, '#a7a398', '#353c35', {
        plate: CITY_PLATES.zarco,
        paint: (g, w, h, image) => paintZarco(g, w, h, 'JOÃO GONÇALVES ZARCO', image),
      });
      break;
    case 'branch': {
      box(0, -0.22, 0.05, 5.4, 2.89, 0.24, basalt);
      box(0, 2.24, 0.28, 5.55, 0.49, 0.59, dark);
      const lit = week > 3 ? null : ['#344039', '#184428', '#105627'][week - 1];
      label('FIAT LUX', 0, 2.48, 0.582, 3.05, 0.35, lit ?? '#222522', lit ? '#c6ebc0' : '#636760', {
        plate: lit ? CITY_PLATES.fasciaLit : CITY_PLATES.fasciaDead,
        paint: (g, w, h, image) => paintFascia(g, w, h, 'FIAT LUX', lit, image),
      });
      if (week >= 5) {
        // The closed shutter covers the counter and cash point at blackout and after.
        box(0, -0.18, 0.28, 5.12, 2.39, 0.34, 0x505352);
        for (let i = 0; i < 13; i++) box(0, i * 0.17, 0.46, 5.12, 0.025, 0.022, steel);
        break;
      }
      // The teller, the pen fixed to its counter and Sicher's hydraulic barber chair.
      box(-0.32, 0.12, 0.25, 2.2, 0.77, 0.49, wood);
      box(-0.32, 0.89, 0.32, 2.32, 0.09, 0.64, ivory);
      box(-0.35, 1.08, 0.21, 1.9, 0.89, 0.085, steel);
      box(-0.35, 1.12, 0.258, 1.8, 0.8, 0.035, 0x647674);
      box(-0.38, 1.12, 0.285, 0.045, 0.8, 0.035, steel);
      box(-0.9, 0.98, 0.45, 0.22, 0.025, 0.15, dark);
      post(-0.9, 1.0, 0.46, 0.018, 0.14, steel);
      // A loose, blue-capped ballpoint in W1. On the return visit, its chain is back.
      if (week > 1) {
        box(-1.02, 0.981, 0.53, 0.157, 0.015, 0.016, 0x314153);
        box(-1.09, 0.981, 0.53, 0.045, 0.021, 0.021, 0x222f49);
        box(-0.933, 0.983, 0.53, 0.018, 0.009, 0.009, brass);
      }
      if (week === 3)
        for (let i = 0; i < 10; i++) {
          const t = i / 9;
          box(
            -0.9 - 0.18 * t,
            1.11 - 0.115 * t - 0.055 * Math.sin(Math.PI * t),
            0.46 + 0.07 * t,
            0.024,
            i % 2 ? 0.009 : 0.016,
            0.009,
            steel,
          );
        }
      // SicherBot occupies its own small CRT on the counter.
      box(0.4, 0.98, 0.38, 0.39, 0.33, 0.34, steel);
      box(0.4, 1.02, 0.556, 0.32, 0.24, 0.018, 0x344d40);
      if (week === 2) {
        for (const x of [0.34, 0.46]) box(x, 1.15, 0.571, 0.035, 0.035, 0.008, 0x99bd9f);
        box(0.4, 1.085, 0.571, 0.13, 0.015, 0.008, 0x99bd9f);
      }
      // The painted CRT covers the box face once it is in: the smile in week 2.
      plate('sicherbot-screen', CITY_PLATES[week === 2 ? 'sicherSmile' : 'sicherNeutral'], 0.4,
        1.14, 0.577, (g, w, h, image) => paintSicher(g, w, h, week === 2, image));
      box(1.63, -0.15, 0.36, 1.31, 2.22, 0.56, steel);
      box(1.63, 1.23, 0.652, 0.88, 0.49, 0.06, dark);
      label('MULTIBANCO', 1.63, 1.93, 0.647, 1.02, 0.18, '#394540');
      if (week < 4) {
        const screenLabel = label('FIAT LUX', 1.63, 1.5, 0.686, 0.69, 0.19, '#24382e', '#afceab');
        // The painted screen writes the name in its header band and replaces the plain label.
        plate('atm-screen', CITY_PLATES[week === 3 ? 'atmPrinting' : 'atmIdle'], 1.63, 1.475,
          0.6835, (g, w, h, image) => paintAtm(g, w, h, week === 3, image), () => {
            if (screenLabel) screenLabel.visible = false;
          });
      }
      box(1.63, 1.04, 0.7, 0.64, 0.06, 0.22, ivory);
      for (const x of [1.49, 1.56, 1.63])
        for (const z of [0.66, 0.71, 0.76]) box(x, 1.1, z, 0.045, 0.012, 0.036, steel);
      box(2.1, 1.14, 0.655, 0.2, 0.03, 0.05, dark);
      box(1.63, 0.75, 0.652, 0.57, 0.055, 0.045, dark);
      if (week !== 3) break;
      // Thermal ticket dispenser at the edge of the counter, with a curled paper end.
      box(-1.19, 0.98, 0.39, 0.29, 0.24, 0.24, steel);
      box(-1.19, 1.1, 0.516, 0.2, 0.023, 0.024, dark);
      box(-1.19, 1.091, 0.557, 0.17, 0.012, 0.08, paper);
      box(-1.19, 1.026, 0.592, 0.17, 0.067, 0.012, paper);
      post(-2.1, -0.18, 1.27, 0.38, 0.32, steel);
      post(-2.1, 0.14, 1.27, 0.14, 0.37, brass);
      box(-2.1, 0.51, 1.27, 0.64, 0.17, 0.61, dark);
      box(-2.1, 0.64, 1.02, 0.59, 0.56, 0.13, dark);
      for (const x of [-2.46, -1.74]) box(x, 0.77, 1.28, 0.075, 0.075, 0.49, steel);
      box(-2.1, 1.18, 1.03, 0.34, 0.17, 0.13, dark);
      post(-2.52, -0.12, 0.73, 0.034, 2.17, steel);
      box(-2.34, 2.03, 0.73, 0.4, 0.04, 0.04, steel);
      post(-2.14, 1.94, 0.73, 0.11, 0.11, steel);
      post(-2.14, 1.933, 0.73, 0.099, 0.011, 0xffdfac);
      // Folded cape and tools laid out while the customer approaches the empty chair.
      box(-2.1, 0.68, 1.26, 0.48, 0.029, 0.47, 0x706d67);
      box(-1.95, 0.69, 1.51, 0.18, 0.012, 0.047, 0x383331);
      for (let i = 0; i < 9; i++) box(-2.03 + i * 0.019, 0.69, 1.55, 0.006, 0.009, 0.052, 0x383331);
      box(-2.27, 0.7, 1.48, 0.035, 0.009, 0.143, steel);
      for (const dx of [-0.024, 0.024]) post(-2.27 + dx, 0.705, 1.41, 0.024, 0.009, steel);
      break;
    }
    case 'parcel':
      box(0, -0.18, 0.18, 1.13, 0.92, 0.53, wood);
      box(0, 0.74, 0.18, 1.17, 0.07, 0.55, steel);
      if (week >= 3) {
        box(-0.21, 0.81, 0.2, 0.52, 0.29, 0.3, paper);
        label('Bailout package', -0.21, 0.96, 0.354, 0.44, 0.12, '#ddd7bd', '#22221c', {
          plate: CITY_PLATES.bailoutParcel,
          paint: paintBailoutParcel,
        });
        // The stack is the grey-beige of the painted play note on top (bank items are grey).
        for (let i = 0; i < 6; i++) {
          const x = 0.3 + 0.006 * (i % 2);
          box(x, 0.81 + i * 0.023, 0.27, 0.269, 0.021, 0.137, i % 2 ? 0xc9c6bb : 0xd8d5ca);
        }
        box(0.312, 0.81, 0.27, 0.05, 0.145, 0.143, 0xb8a277);
        label('€50', 0.388, 0.931, 0.343, 0.088, 0.037, '#d8d5ca', '#3a3934');
      }
      box(0, 2.6, 0.13, 0.04, 0.05, 0.46, steel);
      post(0, 2.45, 0.34, 0.055, 0.15, brass);
      break;
    case 'billiards':
      table(2.65, 0.86, 1.48, wood, wood);
      box(0, 0.86, 0, 2.43, 0.03, 1.27, felt);
      for (const x of [-1.29, 1.29]) box(x, 0.86, 0, 0.095, 0.065, 1.48, dark);
      for (const z of [-0.7, 0.7]) box(0, 0.86, z, 2.55, 0.065, 0.09, dark);
      for (const x of [-1.19, 0, 1.19])
        for (const z of [-0.62, 0.62]) post(x, 0.89, z, 0.066, 0.008, dark);
      for (const [x, z, col] of [
        [-0.72, 0.23, paper],
        [0.53, 0.1, brass],
        [0.6, 0.16, dark],
      ])
        b.ball('paint', x, 0.926, z, 0.037, 0.037, 0.037, col);
      box(-0.27, 0.893, -0.4, 1.44, 0.026, 0.026, ivory);
      // The quay terrace has a billiard lamp on its own canopy, independent of the street lamps.
      for (const x of [-1.19, 1.19]) box(x, 0.86, 0.63, 0.075, 2.02, 0.075, steel);
      for (let i = 0; i < 7; i++) {
        const x = -1.65 + i * 0.47;
        box(x + 0.235, 2.88, 0, 0.47, 0.09, 2.23, i % 2 ? ivory : 0x58645f);
        box(x + 0.235, 2.7, -1.08, 0.47, 0.18, 0.04, i % 2 ? ivory : 0x58645f);
      }
      box(0, 2.56, 0, 0.025, 0.32, 0.025, dark);
      box(0, 2.44, 0, 1.04, 0.12, 0.22, brass);
      box(0, 2.425, 0, 0.92, 0.018, 0.16, ivory);
      break;
    case 'cards':
      table(1.5, 0.78, 0.88, wood, dark);
      // A clear jar is mounted around this growing pile. Its label faces the quay.
      for (let i = 0; i < week; i++)
        post(-0.44 + (i % 2) * 0.02, 0.79 + i * 0.022, -0.23, 0.055, 0.023, brass);
      box(-0.44, 0.91, -0.048, 0.3, 0.12, 0.01, paper);
      label('TIMECHAIN', -0.44, 0.973, -0.039, 0.29, 0.1, '#e0d9bd', '#322e25', {
        plate: CITY_PLATES.jar,
        paint: (g, w, h, image) => paintJar(g, w, h, 'TIMECHAIN', image),
      });
      if (week === 6) {
        box(0.14, 0.781, -0.2, 0.22, 0.31, 0.025, paper);
        label('ROUND PAID', 0.14, 0.96, -0.183, 0.21, 0.09, '#e3dbc5', '#3b3932');
      }
      for (const [x, z, h] of [
        [-0.28, 0.1, 0.025],
        [0.19, 0.16, 0.025],
        [0.39, -0.14, 0.11],
      ]) {
        box(x, 0.78, z, 0.125, h, 0.18, paper);
        box(x, 0.78 + h, z, 0.098, 0.004, 0.15, 0x364152);
      }
      for (const x of [-0.54, 0.53]) {
        post(x, 0.78, 0.19, 0.075, 0.11, ivory);
        post(x, 0.89, 0.19, 0.061, 0.002, 0x3d2b22);
      }
      break;
    case 'pingPong':
      table(2.74, 0.76, 1.525, felt, steel);
      for (const z of [-0.745, 0, 0.745]) box(0, 0.76, z, 2.71, 0.004, 0.016, paper);
      for (const x of [-1.35, 1.35]) box(x, 0.76, 0, 0.016, 0.005, 1.5, paper);
      box(0, 0.765, 0, 0.018, 0.144, 1.71, dark);
      box(0, 0.909, 0, 0.026, 0.015, 1.72, paper);
      post(-0.85, 0.77, 0.35, 0.1, 0.02, 0x794035);
      box(-1.01, 0.77, 0.35, 0.16, 0.022, 0.048, wood);
      break;
    case 'board': {
      for (const x of [-0.72, 0.72]) box(x, -0.2, 0, 0.11, 2.12, 0.15, wood);
      box(0, 0.84, 0, 1.65, 1.03, 0.12, wood);
      box(0, 0.92, 0.065, 1.49, 0.85, 0.022, 0x9c825e);
      plate('noticeboard-face', CITY_PLATES.boardFace, 0, 0.92 + 0.85 / 2, 0.079,
        (g, w, h, image) => paintBoardFace(g, w, h, image));
      label(p.label!, 0, 1.63, 0.083, 1.25, 0.2, '#414238', undefined, {
        plate: CITY_PLATES.boardHeader,
        paint: (g, w, h, image) => paintBoardHeader(g, w, h, p.label!, image),
      });
      // Plain papers and pins in their own mesh: the painted notices replace them.
      const row = BOARD_NOTICE_ROW[p.id] ?? 0;
      for (const [i, { paper: [x, y, w, h] }] of NOTICE_PAPERS.entries()) {
        papers.builder.aabox('paint', x - w / 2, y, 0.077, w, h, 0.012, paper);
        papers.builder.aabox('paint', x - 0.009, y + h - 0.028, 0.091, 0.018, 0.018, 0.012, dark);
        const notice = { key: NOTICES_ART, area: noticeArea(row, i), widthM: w, heightM: h };
        plate(`notice-${i}`, notice, x, y + h / 2, 0.082,
          (g, cw, ch, image) => paintNotice(g, cw, ch, row, i, image), papers.hide);
      }
      if (p.id === 'pier-board') {
        post(0.72, 1.92, 0, 0.048, 0.63, steel);
        box(0.72, 2.52, 0.14, 0.065, 0.06, 0.34, steel);
        b.cone('paint', 0.72, 2.38, 0.28, 0.16, 0.15, 12, [dark]);
        post(0.72, 2.35, 0.28, 0.093, 0.03, ivory);
      }
      break;
    }
    case 'plaque': {
      box(0, -0.18, 0, 0.74, 1.3, 0.55, basalt);
      const cast = [
        label('CONSTRUCTION COST', 0, 0.93, 0.278, 0.64, 0.16, '#93815c', '#24221c'),
        label('€2 MILLION', 0, 0.74, 0.279, 0.46, 0.12, '#93815c', '#24221c'),
        label('€4 MILLION', 0, 0.6, 0.279, 0.46, 0.12, '#93815c', '#24221c'),
      ];
      for (const y of [0.59, 0.73]) box(0, y, 0.286, 0.46, 0.013, 0.007, dark);
      const sum = label('€9 MILLION', 0.07, 0.44, 0.281, 0.47, 0.13, '#d1c783', '#24221c');
      // The cast bronze plaque and the scratched correction replace the plain labels; the two
      // strike bars stay in front of the old sums.
      plate('memorial-plaque', CITY_PLATES.memorial, 0, MEMORIAL_CENTRE_Y, 0.2772,
        (g, w, h, image) => paintMemorial(g, w, h, image), () => {
          for (const part of cast) if (part) part.visible = false;
        });
      plate('memorial-correction', CITY_PLATES.correction, 0.07, 0.44, 0.2795,
        (g, w, h, image) => paintCorrection(g, w, h, image), () => {
          if (sum) sum.visible = false;
        });
      break;
    }
    case 'bench':
      for (const x of [-0.75, 0.75]) box(x, -0.18, 0, 0.18, 0.64, 0.44, basalt);
      for (const z of [-0.19, 0, 0.19]) box(0, 0.46, z, 1.95, 0.07, 0.16, wood);
      box(0, 0.6, -0.22, 1.95, 0.19, 0.06, wood);
      break;
  }
  return b;
}

function geometryOf(builder: MeshBuilder): BufferGeometry {
  const a = builder.arrays('paint');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(a.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(a.normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(a.colors, 3));
  return geometry;
}

/** Ground-hugging finishes use the very same height sampler as the player's feet. */
function lidoSurfaces(ctx: CityContext, material: MeshStandardMaterial): Mesh {
  const b = new MeshBuilder();
  const terrace: Vec2[] = [
    [-1683, 2353],
    [-1668, 2349],
    [-1662, 2357],
    [-1663, 2362],
    [-1680, 2364],
  ];
  drape(b, 'paint', terrace, 1, ctx.heightAt, (x, z) =>
    (Math.floor(x) + Math.floor(z)) % 2 ? 0xb3aba0 : 0xb9b1a5,
  );
  // Shore landing beside the existing breakwater. Leave both pool rims and the sea clear.
  const landing: Vec2[] = [
    [-1618, 2382],
    [-1611, 2381],
    [-1609, 2387],
    [-1616, 2389],
  ];
  drape(b, 'paint', landing, 0.45, ctx.heightAt, (_x, z) =>
    Math.floor(z / 0.45) % 2 ? 0x89725a : 0x947e64,
  );
  const mesh = new Mesh(geometryOf(b), material);
  mesh.name = 'lido-terrace-and-landing';
  mesh.receiveShadow = true;
  return mesh;
}

/** Moonlit silhouettes on the promenade. No blockers: the cohort can pass between them. */
function frozenClerks(): Mesh {
  const builder = new MeshBuilder();
  for (const x of [-2.7, 0, 2.7]) {
    for (const side of [-1, 1]) {
      const dx = x + side * 0.13;
      builder.aabox('paint', dx - 0.08, -0.1, -0.09, 0.16, 0.96, 0.18, steel);
      builder.aabox('paint', dx - 0.09, -0.08, -0.08, 0.18, 0.18, 0.31, dark);
      builder.aabox('paint', x + (side < 0 ? -0.74 : 0.18), 1.37, -0.11, 0.56, 0.15, 0.2, steel);
      builder.ball('paint', x + side * 0.77, 1.43, -0.005, 0.09, 0.065, 0.075, 0xb69984);
    }
    builder.aabox('paint', x - 0.23, 0.78, -0.16, 0.46, 0.72, 0.32, steel);
    builder.aabox('paint', x - 0.04, 1.14, 0.166, 0.08, 0.32, 0.018, 0x6b7262);
    builder.ball('paint', x, 1.67, 0, 0.146, 0.187, 0.139, 0xb69984);
    builder.prism('paint', x, 1.78, 0, 0.2, 0.035, 12, dark);
    builder.prism('paint', x, 1.81, 0, 0.145, 0.09, 12, steel);
  }
  const mesh = new Mesh(geometryOf(builder), new MeshStandardMaterial({ vertexColors: true }));
  mesh.name = 'moonlit-bank-clerks';
  return mesh;
}

/** Resources are unique to one placement except for the shared vertex-colour material. */
function releasePlacement(node: Group | Mesh, shared: MeshStandardMaterial) {
  node.removeFromParent();
  node.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    part.geometry.dispose();
    for (const m of Array.isArray(part.material) ? part.material : [part.material]) {
      if (m === shared) continue;
      m.map?.dispose();
      m.dispose();
    }
  });
}

function makePlacement(
  ctx: CityContext,
  p: Placement,
  shared: MeshStandardMaterial,
  week: number,
  surfaceAt: Surface,
) {
  const asset = new Group();
  asset.name = p.id;
  const y = ctx.heightAt(p.x, p.z);
  asset.position.set(p.x, y, p.z);
  asset.rotation.y = p.yaw;
  const label: Label = (text, x, y, z, width, height, bg, ink = '#f4efdf', art) => {
    if (typeof document === 'undefined') return;
    let texture: CanvasTexture | null;
    if (art) {
      // A painted label has the aspect of its plate; the plain look stays until it loads.
      const [w, h] = plateCanvas(width, height);
      texture = paintedTexture(art.plate.key, w, h, (g, image) => {
        if (image) {
          art.paint(g, w, h, image);
          return;
        }
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.fillStyle = ink;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `bold ${Math.round(h * 0.615)}px sans-serif`;
        g.fillText(text, w / 2, h * 0.51, w * 0.947);
      });
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 96;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.fillStyle = bg;
      g.fillRect(0, 0, 512, 96);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 59px sans-serif';
      g.fillText(text, 256, 49, 485);
      texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
    }
    if (!texture) return;
    const mat = p.asset === 'zarco'
      ? new MeshStandardMaterial({ map: texture, roughness: 0.92 })
      : new MeshBasicMaterial({ map: texture });
    const mesh = new Mesh(new PlaneGeometry(width, height), mat);
    mesh.name = text;
    mesh.position.set(x, y, z);
    asset.add(mesh);
    return mesh;
  };
  const plate: Plate = (name, art, x, y, z, paint, onPicture) => {
    const [w, h] = plateCanvas(art.widthM, art.heightM);
    let mesh: Mesh | undefined;
    const texture = paintedTexture(art.key, w, h, (g, image) => {
      if (image) paint(g, w, h, image);
    }, () => {
      if (mesh) mesh.visible = true;
      onPicture?.();
    });
    if (!texture) return undefined;
    // A picture with a transparent edge (the ATM slip) cuts it out.
    const alphaTest = ART2D[art.key].alpha ? 0.5 : 0;
    const material = new MeshBasicMaterial({ map: texture, alphaTest });
    mesh = new Mesh(new PlaneGeometry(art.widthM, art.heightM), material);
    mesh.name = 'plate:' + name;
    mesh.position.set(x, y, z);
    mesh.visible = false;
    asset.add(mesh);
    return mesh;
  };
  let paperMesh: Mesh | undefined;
  const papers: Papers = {
    builder: new MeshBuilder(),
    hide: () => {
      if (paperMesh) paperMesh.visible = false;
    },
  };
  const body = new Mesh(geometryOf(furniture(p, label, plate, week, papers)), shared);
  body.castShadow = true;
  body.receiveShadow = true;
  asset.add(body);
  if (papers.builder.triangles() > 0) {
    paperMesh = new Mesh(geometryOf(papers.builder), shared);
    paperMesh.name = 'board-papers';
    paperMesh.castShadow = true;
    paperMesh.receiveShadow = true;
    asset.add(paperMesh);
  }
  if (p.asset === 'parcel') {
    const bulb = new Mesh(
      new SphereGeometry(0.068, 10, 7),
      new MeshBasicMaterial({ color: 0xffe1aa }),
    );
    bulb.name = 'bare-bulb';
    bulb.scale.y = 1.32;
    bulb.position.set(0, 2.4, 0.34);
    asset.add(bulb);
    if (week >= 3) {
      const lights = new Group();
      lights.name = 'alley-light-pool';
      const warm = new PointLight(0xffce91, 19, 5.1, 2);
      warm.position.set(0, 2.34, 0.42);
      lights.add(warm);
      if (week <= 4) {
        const spill = new PointLight(0x6acc90, 3.2, 3.1, 2);
        spill.position.set(-0.94, 1.27, 0.32);
        lights.add(spill);
      }
      asset.add(lights);
      label('50 EURO', 0.392, 0.95, 0.27, 0.099, 0.064, '#dfbd96', '#76583b', {
        plate: CITY_PLATES.bailoutNote,
        paint: paintBailoutNote,
      });
      const note = asset.getObjectByName('50 EURO');
      if (note) note.rotation.x = -Math.PI / 2;
    }
  }
  if (week === 2 && (p.asset === 'pingPong' || p.asset === 'bench')) {
    const mother = p.asset === 'bench';
    const local = lidoLocal(mother, shared);
    const dx = mother ? 0.08 : 1.93;
    const dz = mother ? 0.025 : 0.045;
    const [x, z] = transformPoint(p, dx, dz);
    local.position.set(dx, mother ? 0 : ctx.heightAt(x, z) - y, dz);
    local.rotation.y = mother ? -0.1 : -1.43;
    asset.add(local);
  }
  if (p.asset === 'branch' && (week === 1 || week === 3)) {
    const dx = week === 1 ? -1.83 : -1.55;
    const [x, z] = transformPoint(p, dx, 0.63);
    addStoryFigure(asset, 'sicher', dx, ctx.heightAt(x, z) - y, 0.63, week === 1 ? 0.43 : -0.54);
    if (week === 1) {
      const b = new MeshBuilder();
      b.aabox('paint', -0.1, 0, -0.013, 0.18, 0.023, 0.023, 0x69716f);
      b.aabox('paint', -0.1, 0, -0.013, 0.057, 0.028, 0.027, 0x293e62);
      b.aabox('paint', 0.08, 0.006, -0.006, 0.018, 0.013, 0.012, brass);
      const pen = new Mesh(geometryOf(b), shared);
      pen.name = 'released-pen';
      pen.position.set(-1.18, 0.984, 0.33);
      pen.rotation.y = 0.29;
      asset.add(pen);
    }
    if (week === 3) {
      // Printed paper drops below the slot. The painted slip hangs from the slot and replaces
      // the two plain lines once its picture is in.
      const lines = ['Thank you for your', 'donation to stability.'];
      const plain = [
        label(lines[0], 1.63, 0.696, 0.697, 0.48, 0.095, '#ede5d5', '#302e28'),
        label(lines[1], 1.63, 0.604, 0.697, 0.48, 0.095, '#ede5d5', '#302e28'),
      ];
      const { heightM } = CITY_PLATES.atmSlip;
      const printed = plate('atm-slip', CITY_PLATES.atmSlip, 1.63, 0.75 - heightM / 2, 0.698,
        paintAtmSlip, () => {
          for (const line of plain) if (line) line.visible = false;
        });
      const slip = new Group();
      slip.name = 'atm-printed-slip';
      slip.position.set(1.63, 0.75, 0.697);
      for (const part of [...plain, printed]) {
        if (part) {
          part.position.sub(slip.position);
          slip.add(part);
        }
      }
      slip.scale.y = 0.02;
      asset.add(slip);
    }
  }
  if (p.asset === 'branch' && week === 4) {
    const [x, z] = transformPoint(p, 0, 3.2);
    const silhouettes = frozenClerks();
    silhouettes.position.set(0, ctx.heightAt(x, z) - y, 3.2);
    silhouettes.visible = false;
    asset.add(silhouettes);
  }
  if (p.asset === 'branch' && week === 6) {
    // He stands free on the steep street: on the drawn ground, which the low tier lifts.
    const [x, z] = transformPoint(p, 0, 1.55);
    const feet = surfaceAt(x, z) - y;
    addStoryFigure(asset, 'sicher', 0, feet, 1.55);
    const card = new Mesh(geometryOf(cardboard()), shared);
    card.name = 'cardboard-job-sign';
    card.position.set(0, feet, 1.55);
    asset.add(card);
    label('Need a job.', 0, feet + 1.1, 1.92, 0.67, 0.18, '#bba17b', '#342d26');
    label('Experience: trust.', 0, feet + 0.92, 1.92, 0.67, 0.15, '#bba17b', '#342d26');
  }
  if (p.asset === 'cards') {
    const glass = new Mesh(
      new CylinderGeometry(0.17, 0.15, 0.4, 16, 1, true),
      new MeshStandardMaterial({
        color: 0xadc5bc,
        roughness: 0.15,
        transparent: true,
        opacity: 0.29,
        depthWrite: false,
      }),
    );
    glass.name = 'timechain-jar';
    glass.position.set(-0.44, 0.98, -0.23);
    asset.add(glass);
  }
  return asset;
}

/** The cardboard sits between the hands of the standing manager. */
function cardboard() {
  const b = new MeshBuilder();
  b.aabox('paint', -0.39, 0.8, 0.31, 0.78, 0.44, 0.05, 0xbba17b);
  return b;
}

/** Update the chapter-sensitive furnishings only when the campaign crosses a week boundary. */
export function createCityStory(ctx: CityContext) {
  const root = new Group();
  root.name = 'funchal-city-story';
  const solids: PropBox[] = [];
  const steps: LampPost[] = [];
  const shared = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const dynamic = new Map<Placement, Group>();
  const surfaceAt: Surface =
    ctx.grid && ctx.settings
      ? terrainSurfaceSampler(ctx.grid, ctx.settings.terrainStride)
      : ctx.heightAt;
  const readWeek = () => Math.max(1, Math.min(6, ctx.chapter?.() ?? 1));
  let week = readWeek();
  let clerks: Mesh | undefined;
  let slip: Group | undefined;
  let pen: Mesh | undefined;
  let alleyLights: Group | undefined;
  let approachAt: number | null = null;
  if (hasCityStory(ctx.data.locations)) {
    for (const p of CITY_PROPS) {
      const g = makePlacement(ctx, p, shared, week, surfaceAt);
      root.add(g);
      if (p.asset === 'zarco') {
        for (const step of ZARCO_STEPS)
          steps.push({ ...step, x: p.x, z: p.z, y: g.position.y + step.y });
      }
      if (['branch', 'cards', 'parcel', 'pingPong', 'bench'].includes(p.asset)) dynamic.set(p, g);
      const [w, h, d, sx, sz] = p.solid;
      const [x, z] = transformPoint(p, sx, sz);
      solids.push({ x, z, y: ctx.heightAt(p.x, p.z), rot: p.yaw, half: [w / 2, h, d / 2] });
    }
    root.add(lidoSurfaces(ctx, shared));
    clerks = root.getObjectByName('moonlit-bank-clerks') as Mesh | undefined;
    slip = root.getObjectByName('atm-printed-slip') as Group | undefined;
    pen = root.getObjectByName('released-pen') as Mesh | undefined;
    alleyLights = root.getObjectByName('alley-light-pool') as Group | undefined;
  }
  return {
    root,
    solids,
    steps,
    update() {
      const next = readWeek();
      if (next !== week) {
        week = next;
        for (const [p, old] of dynamic) {
          releasePlacement(old, shared);
          const g = makePlacement(ctx, p, shared, week, surfaceAt);
          root.add(g);
          dynamic.set(p, g);
        }
        clerks = root.getObjectByName('moonlit-bank-clerks') as Mesh | undefined;
        slip = root.getObjectByName('atm-printed-slip') as Group | undefined;
        pen = root.getObjectByName('released-pen') as Mesh | undefined;
        alleyLights = root.getObjectByName('alley-light-pool') as Group | undefined;
        approachAt = null;
      }
      if (clerks) clerks.visible = ctx.time.hours >= 20 || ctx.time.hours < 6;
      if (alleyLights && ctx.focus) {
        const target = CITY_APPROACHES.bankAlley;
        alleyLights.visible =
          Math.abs(ctx.focus.x - target.x) < 18 && Math.abs(ctx.focus.z - target.z) < 18;
      }
      if ((slip || pen) && ctx.focus) {
        const approach = CITY_APPROACHES.bank;
        if (
          approachAt === null &&
          Math.hypot(ctx.focus.x - approach.x, ctx.focus.z - approach.z) < 5
        )
          approachAt = ctx.time.elapsed;
        if (approachAt !== null) {
          const reach = Math.min(1, (ctx.time.elapsed - approachAt) * 2);
          if (slip) slip.scale.y = 0.02 + 0.98 * reach;
          if (pen) pen.position.z = 0.33 + 0.24 * reach;
        }
      }
    },
    dispose() {
      releasePlacement(root, shared);
      shared.dispose();
      dynamic.clear();
    },
  };
}

function transformPoint(p: Placement, x: number, z: number): Vec2 {
  return [
    p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw),
    p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw),
  ];
}

/** World-space centres of the two subjects under the bank lamp. */
export const BANK_PHOTO = (() => {
  const table = CITY_PROPS.find(p => p.asset === 'parcel')!;
  return {
    table,
    parcel: transformPoint(table, -0.21, 0.2),
    cash: transformPoint(table, 0.31, 0.26),
  };
})();
