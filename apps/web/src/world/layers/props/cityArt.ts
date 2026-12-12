/**
 * Painted plates of the Funchal city story (ORDERS-b3.md A1): the bank fascia, the ATM and
 * SicherBot screens, the Zarco inscription, the inflation memorial, the noticeboards and their
 * notices, and the TIMECHAIN jar label. Each plate keeps the aspect of its picture's used area;
 * the words stay code, painted over the picture by the functions here. cityStory.ts places the
 * plates and keeps the plain code look until a picture has loaded, or when it fails.
 */
import type { Art2dKey } from '../../../art2d';
import { type Area, centredArea, drawArea } from '../../painted';

/** A plate: its picture, the used area of it, and its size on the prop in metres. */
export interface CityPlate {
  readonly key: Art2dKey;
  readonly area: Area;
  readonly widthM: number;
  readonly heightM: number;
}

function plate(key: Art2dKey, area: Area, widthM: number, heightM: number): CityPlate {
  return { key, area, widthM, heightM };
}

/** Every painted plate of the city story. */
export const CITY_PLATES = {
  zarco: plate('world-zarco-plaque', centredArea('world-zarco-plaque', 1024, 166), 1.54, 0.25),
  // The order stretches the fascia 9 % wider onto the bank's 3.05 x 0.35 m band.
  fasciaLit: plate('world-bank-fascia-lit', [0, 0, 1024, 128], 3.05, 0.35),
  fasciaDead: plate('world-bank-fascia-dead', [0, 0, 1024, 128], 3.05, 0.35),
  atmIdle: plate('world-atm-idle', centredArea('world-atm-idle', 920, 512), 0.88, 0.49),
  atmPrinting: plate('world-atm-printing', centredArea('world-atm-printing', 920, 512), 0.88,
    0.49),
  sicherNeutral: plate('world-sicherbot-neutral', centredArea('world-sicherbot-neutral', 512,
    384), 0.32, 0.24),
  sicherSmile: plate('world-sicherbot-smile', centredArea('world-sicherbot-smile', 512, 384),
    0.32, 0.24),
  memorial: plate('world-memorial-plaque', [0, 0, 512, 512], 0.64, 0.64),
  correction: plate('world-memorial-correction', [0, 0, 512, 128], 0.52, 0.13),
  boardFace: plate('world-noticeboard-face', centredArea('world-noticeboard-face', 896, 512),
    1.49, 0.85),
  // Inside the ordered 1024 x 164: the plank's rounded ends and edges are left out, they are
  // white paper in the picture.
  boardHeader: plate('world-noticeboard-header', [43, 54, 938, 150], 1.25, 0.2),
  jar: plate('world-jar-label', centredArea('world-jar-label', 512, 176), 0.29, 0.1),
  // Week 3, the bank's back alley (ORDERS-b4.md W): the parcel's kraft wrap and the play note
  // on top of the bundle; the code writes their words.
  bailoutParcel: plate('world-bailout-parcel', [0, 0, 512, 140], 0.44, 0.12),
  bailoutNote: plate('world-bailout-note', [0, 0, 512, 332], 0.099, 0.064),
  // The thermal slip out of the ATM, inside its transparent margin.
  atmSlip: plate('world-atm-slip', [16, 8, 480, 206], 0.48, 0.206),
} as const satisfies Record<string, CityPlate>;

/** Name of a painted plate. */
export type CityPlateName = keyof typeof CITY_PLATES;

/** The atlas of pinned notices: two rows of three papers on cork. */
export const NOTICES_ART: Art2dKey = 'world-notices';

/**
 * The papers of a noticeboard: the cell in the notices picture (x, y, w, h of row 0), and the
 * paper on the board in metres (centre x, bottom y, width, height), in the order of the boxes.
 */
export const NOTICE_PAPERS = [
  { cell: [0, 0, 200, 256], paper: [-0.47, 1.21, 0.22, 0.28] },
  { cell: [240, 0, 320, 256], paper: [-0.15, 1.09, 0.25, 0.2] },
  { cell: [600, 0, 338, 256], paper: [0.32, 1.22, 0.33, 0.25] },
] as const;

/** Which row of notices hangs on which board. */
export const BOARD_NOTICE_ROW: Record<string, 0 | 1> = {
  'courtyard-board': 0,
  'lido-board': 1,
  'pier-board': 0,
};

/** A line on a notice: text, x, y (cell pixels, centre), font px, max width, ink. */
type NoticeLine = readonly [string, number, number, number, number, string];

/** The readable lines the game sets on the notices, by row and paper (cell pixels). */
export const NOTICE_LINES: readonly (readonly (readonly NoticeLine[])[])[] = [
  [
    [['LOST CAT', 106, 70, 20, 84, '#3a3128']],
    [
      ['Table tennis', 160, 40, 21, 220, '#2b2622'],
      ['Friday 13:00', 160, 65, 21, 220, '#2b2622'],
      ['Mandatory.', 160, 92, 27, 220, '#b8402c'],
    ],
    [],
  ],
  [
    [
      ['Follow the', 102, 50, 17, 120, '#3a3128'],
      ['white rabbit.', 102, 72, 17, 120, '#3a3128'],
    ],
    [],
    [
      ['TIME-SAVINGS BANK', 165, 58, 19, 210, '#45494b'],
      ['Save your time with us.', 150, 88, 15, 180, '#45494b'],
    ],
  ],
];

/** The cell of a notice in the picture. */
export function noticeArea(row: 0 | 1, index: number): Area {
  const [x, y, w, h] = NOTICE_PAPERS[index].cell;
  return [x, y + row * 256, w, h];
}

/** Bold sans for the plates, like the plain labels of the code. */
function font(px: number): string {
  return `bold ${Math.round(px)}px sans-serif`;
}

function centred(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number,
  maxWidth: number, ink: string): void {
  g.font = font(px);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(text, x, y, maxWidth);
}

/** The whole picture area into the whole canvas. */
function ground(g: CanvasRenderingContext2D, plate: CityPlate, image: CanvasImageSource,
  w: number, h: number): void {
  drawArea(g, image, plate.area, 0, 0, w, h);
}

/** Zarco's name cut into the limestone: a light lower lip under dark letters. */
export function paintZarco(g: CanvasRenderingContext2D, w: number, h: number, text: string,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.zarco, image, w, h);
  const px = h * 0.46;
  const max = w * 0.86;
  centred(g, text, w / 2 + 1, h / 2 + 2, px, max, 'rgba(244, 238, 222, 0.75)');
  centred(g, text, w / 2, h / 2 + 1, px, max, '#353c35');
}

/** Mix a hex colour towards white by share t. */
function towardsWhite(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

/**
 * The bank fascia: steel and granite tinted by the week's green while the bank is lit; the
 * dusty plate from week 4 on. The name between the hourglass emblems.
 */
export function paintFascia(g: CanvasRenderingContext2D, w: number, h: number, text: string,
  tint: string | null, image: CanvasImageSource): void {
  ground(g, tint ? CITY_PLATES.fasciaLit : CITY_PLATES.fasciaDead, image, w, h);
  if (tint) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = towardsWhite(tint, 0.62);
    g.fillRect(0, 0, w, h);
    g.restore();
  }
  centred(g, text, w / 2, h * 0.52, h * 0.56, w * 0.74, tint ?? '#474b45');
}

/** The ATM screen: the grey UI picture with the bank's name in its header band. */
export function paintAtm(g: CanvasRenderingContext2D, w: number, h: number, printing: boolean,
  image: CanvasImageSource): void {
  ground(g, printing ? CITY_PLATES.atmPrinting : CITY_PLATES.atmIdle, image, w, h);
  centred(g, 'FIAT LUX', w / 2, h * 0.088, h * 0.072, w * 0.5, '#afceab');
}

/** SicherBot's CRT: the face is in the picture, no words. */
export function paintSicher(g: CanvasRenderingContext2D, w: number, h: number, smile: boolean,
  image: CanvasImageSource): void {
  ground(g, smile ? CITY_PLATES.sicherSmile : CITY_PLATES.sicherNeutral, image, w, h);
}

/** Centre height of the memorial plaque on its plinth, metres. */
export const MEMORIAL_CENTRE_Y = 0.7;

/**
 * The memorial's cost lines: text, centre height and letter size in metres. The old sums sit on
 * the two strike bars of the plinth (0.73 and 0.59 m, 13 mm high), which cross their middle.
 */
export const MEMORIAL_LINES = [
  ['CONSTRUCTION COST', 0.93, 0.056],
  ['€2 MILLION', 0.7365, 0.07],
  ['€4 MILLION', 0.5965, 0.07],
] as const;

/** The bronze plaque with the cost and the two old sums, set where the plain labels were. */
export function paintMemorial(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.memorial, image, w, h);
  const { heightM } = CITY_PLATES.memorial;
  const top = MEMORIAL_CENTRE_Y + heightM / 2;
  for (const [text, y, size] of MEMORIAL_LINES) {
    const cy = ((top - y) / heightM) * h;
    const px = (size / heightM) * h;
    centred(g, text, w / 2 + 1, cy + 1, px, w * 0.74, 'rgba(26, 18, 10, 0.8)');
    centred(g, text, w / 2, cy, px, w * 0.74, '#f0dcae');
  }
}

/** The crude correction plate: the new sum between its two screws. */
export function paintCorrection(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.correction, image, w, h);
  centred(g, '€9 MILLION', w / 2, h * 0.53, h * 0.52, w * 0.7, '#24221c');
}

/** The board's painted plank with its name. */
export function paintBoardHeader(g: CanvasRenderingContext2D, w: number, h: number,
  text: string, image: CanvasImageSource): void {
  ground(g, CITY_PLATES.boardHeader, image, w, h);
  centred(g, text, w / 2, h * 0.53, h * 0.56, w * 0.8, '#3a2a17');
}

/** The cork face of a noticeboard: no words. */
export function paintBoardFace(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.boardFace, image, w, h);
}

/** One pinned notice: its cell of the atlas and the lines the game sets on it (cell pixels). */
export function paintNotice(g: CanvasRenderingContext2D, w: number, h: number, row: 0 | 1,
  index: number, image: CanvasImageSource): void {
  const area = noticeArea(row, index);
  drawArea(g, image, area, 0, 0, w, h);
  g.save();
  g.scale(w / area[2], h / area[3]);
  for (const [text, x, y, px, max, ink] of NOTICE_LINES[row][index]) {
    centred(g, text, x, y, px, max, ink);
  }
  g.restore();
}

/** The hand-cut jar label with its one word. */
export function paintJar(g: CanvasRenderingContext2D, w: number, h: number, text: string,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.jar, image, w, h);
  centred(g, text, w / 2, h * 0.53, h * 0.42, w * 0.8, '#322e25');
}

/** Ink of the bank's papers: grey, never orange. */
const BANK_INK = '#3a3934';

/** The parcel's kraft wrap: the words above the string, clear of the hourglass seal. */
export function paintBailoutParcel(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.bailoutParcel, image, w, h);
  centred(g, 'Bailout package', w * 0.44, h * 0.27, h * 0.3, w * 0.74, BANK_INK);
}

/** The play note: the sum in the right rosette, the name in the top cartouche. */
export function paintBailoutNote(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.bailoutNote, image, w, h);
  centred(g, 'EURO', w / 2, h * 0.125, h * 0.11, w * 0.5, BANK_INK);
  centred(g, '50', w * 0.85, h * 0.5, h * 0.24, w * 0.17, BANK_INK);
}

/** The ATM's thermal slip: two printed lines under the hourglass band. */
export function paintAtmSlip(g: CanvasRenderingContext2D, w: number, h: number,
  image: CanvasImageSource): void {
  ground(g, CITY_PLATES.atmSlip, image, w, h);
  centred(g, 'Thank you for your', w / 2, h * 0.47, h * 0.15, w * 0.84, BANK_INK);
  centred(g, 'donation to stability.', w / 2, h * 0.68, h * 0.15, w * 0.84, BANK_INK);
}
