/**
 * The four walls of the annex as SVG comic panels (docs/DEMO-DAY.md §1 Look): ink outlines,
 * halftone, terracotta floor, azulejo dado, timber beams. No triangles in the world; strings
 * only. Hotspots carry data-hot; view.ts adds the state (lamps, notes, rope, icons).
 *
 * Each wall and each hotspot object is a comic-ink picture below the asset base once it has
 * loaded (pictures.ts); until then, and when it fails, the code drawing stands in. What the game
 * writes (labels, digits, prints, lamps, LEDs) stays code on top, aligned to the picture.
 */
import { ART2D } from '../art2d';
import type { HotspotId, Wall } from './engine';
import { CROWD_ART, FIGURE_ART, ICON_ART, OBJECT_ART, PLATE_ART, pictureUrl } from './pictures';
import { ICONS } from './rooms/w1';

import brainorbSprite from './sprites/brainorb.webp';
import bitblitboiSprite from './sprites/bitblitboi.webp';
import franchovySprite from './sprites/franchovy.webp';

/** Ink colour of every outline. */
const INK = '#1b1510';
/** Shared attributes of an ink stroke. */
const STROKE = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;

/** Walls keep their aspect and fit the stage. */
const FIT = 'preserveAspectRatio="xMidYMid meet"';

/** Icon drawings, 40 x 40, used by every print (also the seals of interiors/papers.ts). */
export const ICON_PATHS: Record<string, string> = {
  anchor:
    '<circle cx="20" cy="8" r="4" fill="none"/><path d="M20 12v22M11 17h18M6 24c2 9 9 11 14 11' +
    's12-2 14-11" fill="none"/>',
  banana: '<path d="M7 10c2 15 13 23 27 18-11-2-19-9-21-20z" fill="#f4d23c"/>',
  cup:
    '<path d="M8 13h20v9a10 10 0 0 1-20 0z" fill="#e9e1d3"/><path d="M28 15h3a4 4 0 0 1 0 8h-3"' +
    ' fill="none"/><path d="M14 4c-2 3 2 4 0 7M21 4c-2 3 2 4 0 7" fill="none"/>',
  fish: '<path d="M5 20c7-9 18-9 24 0-6 9-17 9-24 0zM29 20l7-6v12z" fill="#5fa8d3"/>',
  octopus:
    '<path d="M10 20a10 10 0 0 1 20 0v3H10z" fill="#c76bb0"/><path d="M11 23c-2 6-5 8-6 11M17 ' +
    '23c0 6-2 9-3 12M23 23c0 6 2 9 3 12M29 23c2 6 5 8 6 11" fill="none"/>',
  parrot:
    '<path d="M12 34c-2-12 0-24 11-26 7 0 10 6 7 10l-6-1c-5 4-5 11-4 17z" fill="#3fae5a"/>' +
    '<circle cx="23" cy="13" r="1.8" fill="#1b1510"/><path d="M30 18l-6-1 3 5z" fill="#f7931a"/>',
  star: '<path d="M20 4l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#f7c948"/>',
  wave: '<path d="M4 26c5-10 10-10 14 0s9 10 14 0 6-6 4-12c-7 2-9 8-14 4" fill="#2f7fb5"/>',
};

/** The picture of a print icon once it has loaded, else null (the code drawing stands in). */
function iconUrl(name: string): string | null {
  return name in ICON_ART ? pictureUrl(ICON_ART[name as keyof typeof ICON_ART]) : null;
}

/** SVG defs: halftone, tiles, floor, the icon symbols and the grade filters. */
export function svgDefs(): string {
  const icons = ICONS.map((name) => {
    const url = iconUrl(name);
    const body = url
      ? `<image href="${url}" width="40" height="40"/>`
      : `<g ${STROKE.replace('5', '3')}>${ICON_PATHS[name]}</g>`;
    return `<symbol id="li-i-${name}" viewBox="0 0 40 40">${body}</symbol>`;
  }).join('');
  return (
    '<defs>' +
    '<pattern id="li-dots" width="9" height="9" patternUnits="userSpaceOnUse">' +
    '<circle cx="4.5" cy="4.5" r="1.7" fill="#000" opacity="0.22"/></pattern>' +
    '<pattern id="li-tiles" width="60" height="60" patternUnits="userSpaceOnUse">' +
    '<rect width="60" height="60" fill="#f1ede2"/><path d="M30 6l24 24-24 24L6 30z" ' +
    'fill="#2d5fa1"/><circle cx="30" cy="30" r="8" fill="#f1ede2"/><circle cx="30" cy="30" ' +
    'r="4" fill="#d9a23a"/><path d="M0 0h60v60H0z" fill="none" stroke="#2d5fa1" ' +
    'stroke-width="2"/></pattern>' +
    '<pattern id="li-floor" width="80" height="40" patternUnits="userSpaceOnUse">' +
    '<rect width="80" height="40" fill="#b5553a"/><path d="M0 0h80M0 0v40M40 0v40" ' +
    'stroke="#7a3322" stroke-width="3"/></pattern>' +
    `${icons}</defs>`
  );
}

/** A print as four icons in a row, size px per icon. */
export function printSvg(icons: readonly string[], print: string, size = 34): string {
  const parts = [...print].map(
    (digit, i) =>
      `<use href="#li-i-${icons[Number(digit)]}" x="${i * size}" width="${size}" ` +
      `height="${size}"/>`,
  );
  const names = [...print].map((d) => icons[Number(d)]).join(' ');
  return (
    `<svg class="li-print" viewBox="0 0 ${size * 4} ${size}" width="${size * 4}" ` +
    `height="${size}" role="img" aria-label="${names}">` +
    `${parts.join('')}</svg>`
  );
}

/** A print inside the wall SVG at (x, y). */
function printAt(icons: readonly string[], print: string, x: number, y: number, size = 30): string {
  return [...print]
    .map(
      (digit, i) =>
        `<use href="#li-i-${icons[Number(digit)]}" x="${x + i * size}" y="${y}" ` +
        `width="${size}" height="${size}"/>`,
    )
    .join('');
}

/**
 * A centred SVG text in the comic font classes of lockin.css. The colour is a style, so it wins
 * over the ink fill of the class (labels on the dark screens of the pictures need it).
 */
function txt(x: number, y: number, cls: string, text: string, fill = INK): string {
  const at = `x="${x}" y="${y}" class="${cls}" text-anchor="middle"`;
  return `<text ${at} style="fill:${fill}">${text}</text>`;
}

/** A clickable thing: orange outline marks what can be used. */
function hot(id: HotspotId, label: string, body: string): string {
  return (
    `<g class="li-hot" data-hot="${id}" role="button" tabindex="0" aria-label="${label}">` +
    `<title>${label}</title>${body}</g>`
  );
}

/** The backplate picture of a wall or the stage, or null while it loads or when it failed. */
function backplate(name: keyof typeof PLATE_ART): string | null {
  const url = pictureUrl(PLATE_ART[name]);
  return url ? `<image href="${url}" width="1600" height="900"/>` : null;
}

/** Where an object picture stands: centre x, bottom edge y, width; its aspect gives the height. */
export interface Spot {
  readonly cx: number;
  readonly bottom: number;
  readonly w: number;
}

/**
 * Spots of the object pictures in the 1600 x 900 viewBox, inside the hotspot boxes of
 * assets-incoming/2d/b2-guides. Wall things (clock, board, checker) keep their box; furniture
 * with feet or wheels stands on the floor, below the wall base at y 700.
 */
export const SPOTS = {
  clock: { cx: 275, bottom: 318, w: 400 },
  machine: { cx: 800, bottom: 716, w: 425 },
  cart: { cx: 1275, bottom: 712, w: 355 },
  board: { cx: 290, bottom: 522.5, w: 365 },
  checker: { cx: 690, bottom: 642, w: 264 },
  drawer: { cx: 990, bottom: 716, w: 225 },
  door: { cx: 1425, bottom: 727, w: 275 },
  glass: { cx: 225, bottom: 716, w: 330 },
  mushrooms: { cx: 362, bottom: 712, w: 96 },
  'node-desk': { cx: 560, bottom: 714, w: 330 },
  oldnet: { cx: 850, bottom: 714, w: 170 },
  cat: { cx: 1080, bottom: 712, w: 215 },
  keywall: { cx: 1120, bottom: 540, w: 360 },
  'box-you': { cx: 165, bottom: 716, w: 230 },
  'box-brainorb': { cx: 410, bottom: 716, w: 230 },
  book: { cx: 660, bottom: 716, w: 290 },
  press: { cx: 890, bottom: 716, w: 165 },
  // The bank's counter top at y 505: the printer, the recovery desk and the ticket machine
  // stand on it, the master key and the card lie on its front.
  desk: { cx: 1290, bottom: 734.6, w: 608 },
  printer: { cx: 1115, bottom: 508.5, w: 155 },
  recovery: { cx: 1270, bottom: 507, w: 128 },
  ticket: { cx: 1385, bottom: 507.7, w: 75 },
  masterkey: { cx: 1140, bottom: 584, w: 96 },
  bankcard: { cx: 1310, bottom: 662, w: 165 },
} as const satisfies Record<string, Spot>;

/** A picture placed on a wall, and a map from fractions of it to wall coordinates. */
interface Placed {
  /** The `<image>`; the hotspot around it takes the clicks. */
  readonly svg: string;
  /** Wall x at the fraction u of the picture's width. */
  x(u: number): number;
  /** Wall y at the fraction v of the picture's height. */
  y(v: number): number;
  readonly w: number;
  readonly h: number;
}

/** One decimal: tidy SVG numbers. */
const r1 = (n: number): number => Math.round(n * 10) / 10;

/** An object picture at a spot, at its own aspect; null while it loads or when it failed. */
function placed(name: keyof typeof OBJECT_ART, spot: Spot): Placed | null {
  const key = OBJECT_ART[name];
  const url = pictureUrl(key);
  if (!url) return null;
  const pic = ART2D[key];
  const { w } = spot;
  const h = (w * pic.height) / pic.width;
  const x0 = spot.cx - w / 2;
  const y0 = spot.bottom - h;
  return {
    svg: `<image href="${url}" x="${r1(x0)}" y="${r1(y0)}" width="${r1(w)}" height="${r1(h)}"/>`,
    x: (u) => r1(x0 + u * w),
    y: (v) => r1(y0 + v * h),
    w,
    h,
  };
}

/** Room shell shared by all walls: beams, stucco, dado, floor, chandelier. */
function shell(dado = true): string {
  const beams = [0, 1, 2, 3, 4, 5, 6, 7]
    .map((i) => `<rect x="${i * 210 - 10}" y="0" width="40" height="70" fill="#5b3a22" ${STROKE}/>`)
    .join('');
  return (
    `<rect width="1600" height="900" fill="#e6d6b8"/>` +
    `<rect width="1600" height="900" fill="url(#li-dots)"/>` +
    `<rect y="0" width="1600" height="44" fill="#6b4529" ${STROKE}/>${beams}` +
    (dado ? `<rect y="560" width="1600" height="150" fill="url(#li-tiles)" ${STROKE}/>` : '') +
    `<rect y="700" width="1600" height="200" fill="url(#li-floor)" ${STROKE}/>` +
    `<rect y="700" width="1600" height="200" fill="url(#li-dots)"/>` +
    // Orange LED strip under the beams (cyberpunk in old-building charm).
    `<rect x="0" y="70" width="1600" height="8" fill="#f7931a" opacity="0.85"/>`
  );
}

/**
 * BrainOrb: a brain in a glass orb, one eye, black eyepatch, black tricorn with orange trim,
 * orange and cyan circuits, angry. No skeleton in the roster either: the orb floats and bobs,
 * its shadow on the floor in front of the wall (y 715).
 */
function brainorbFigure(x: number, y: number): string {
  return `<ellipse cx="${x}" cy="${y + 215}" rx="60" ry="12" fill="#000" opacity=".25"/>` +
    `<g class="li-bob"><image href="${brainorbSprite}" x="${x - 104}" y="${y - 199}" ` +
    `width="208" height="228"/></g>`;
}

/** BitBlitBoi at his node: slender, PCB-panel coat with gold traces, a debugger clipped on. */
function bitblitboiFigure(x: number, y: number): string {
  return `<image href="${bitblitboiSprite}" x="${x - 63}" y="${y - 90}" width="126" height="160"/>`;
}

/** BitBlitBoi's picture at k of its wall size, centred on x, its top edge at y. */
function bitblitboiAt(x: number, top: number, k: number): string {
  const w = r1(126 * k);
  return (
    `<image href="${bitblitboiSprite}" x="${r1(x - w / 2)}" y="${r1(top)}" width="${w}" ` +
    `height="${r1(160 * k)}"/>`
  );
}

/** Mushrooms with blinking sensors, outside BitBlitBoi's window and now next to his node. */
function sensorMushrooms(x: number, y: number): string {
  return [0, 1, 2]
    .map((i) => {
      const mx = x + i * 34;
      const h = 34 + (i % 2) * 18;
      return (
        `<path d="M${mx - 5} ${y}v-${h}h10v${h}z" fill="#efe6d2" ${STROKE.replace('5', '3')}/>` +
        `<path d="M${mx - 18} ${y - h}q18-30 36 0z" fill="#c0392b" ${STROKE.replace('5', '3')}/>` +
        `<circle class="li-blink" cx="${mx}" cy="${y - h - 8}" r="4" fill="#43c463"/>`
      );
    })
    .join('');
}

/** Shadrach's box: the 400 x 660 picture at 0.6, his boots 4 % above its bottom edge. */
export const SHADRACH_BOX = { width: 240, height: 396, feet: 380 } as const;

/**
 * Shadrach: a lion with a big mane, one glowing teal eye, a black maritime coat with teal
 * accents, standing on the floor with his feet at (x, feet). Code shapes until his picture loads.
 */
export function shadrachFigure(x: number, feet: number): string {
  const shadow = `<ellipse cx="${x}" cy="${feet}" rx="74" ry="12" fill="#000" opacity=".25"/>`;
  const url = pictureUrl(FIGURE_ART.shadrach);
  if (url) {
    const { width, height, feet: sole } = SHADRACH_BOX;
    return (
      shadow +
      `<image href="${url}" x="${x - width / 2}" y="${feet - sole}" width="${width}" ` +
      `height="${height}" preserveAspectRatio="xMidYMax meet"/>`
    );
  }
  const f = feet;
  return (
    shadow +
    `<path d="M${x - 34} ${f}v-150h26v150zM${x + 8} ${f}v-150h26v150z" fill="#4a3424" ${STROKE}/>` +
    `<path d="M${x - 72} ${f - 40}l16-210q56-26 112 0l16 210z" fill="#1d1d22" ${STROKE}/>` +
    `<path d="M${x} ${f - 248}v200" stroke="#1f9e9a" stroke-width="6"/>` +
    `<circle cx="${x}" cy="${f - 300}" r="62" fill="#b8732e" ${STROKE}/>` +
    `<circle cx="${x}" cy="${f - 292}" r="36" fill="#d9a35a" ${STROKE}/>` +
    `<circle cx="${x + 13}" cy="${f - 300}" r="5" fill="#2fe0d0"/>` +
    `<circle cx="${x - 13}" cy="${f - 300}" r="4" fill="${INK}"/>`
  );
}

/** Franchovy, the SEC chef, behind the grill in the courtyard: fox, tricorn with emerald trim. */
function franchovyFigure(x: number, y: number): string {
  return (
    `<image href="${franchovySprite}" x="${x - 64}" y="${y - 118}" width="128" height="182"/>` +
    // The grill in front of him, drawn last so he stands behind it: grate, coals, legs, smoke.
    `<rect x="${x - 70}" y="${y + 40}" width="140" height="26" fill="#2b2f36" ${STROKE}/>` +
    `<path d="M${x - 56} ${y + 46}h112M${x - 56} ${y + 58}h112" ` +
    `stroke="#e2542a" stroke-width="4"/>` +
    `<path d="M${x - 60} ${y + 66}l-12 56M${x + 60} ${y + 66}l12 56" ${STROKE}/>` +
    `<path d="M${x - 30} ${y + 38}q-14-20 0-40M${x + 26} ${y + 38}q14-20 0-40" fill="none" ` +
    `stroke="#6f6f6f" stroke-width="5"/>`
  );
}

/**
 * Franchovy at his grill in the courtyard, seen through the open door: the grill stands at
 * (x, feet), k scales him with the door picture. Code shapes for the grill until it loads.
 */
function franchovyAtGrill(x: number, feet: number, k: number): string {
  const s = 0.62 * k;
  const grill = placed('grill', { cx: x, bottom: feet, w: r1(118 * k) });
  if (!grill) {
    // The code figure's grill legs end 122 below its anchor: stand them on the courtyard floor.
    return (
      `<g transform="translate(${x} ${feet}) scale(${r1(s * 100) / 100}) translate(-1470 -642)">` +
      `${franchovyFigure(1470, 520)}</g>`
    );
  }
  const w = r1(128 * s);
  const h = r1(182 * s);
  return (
    `<image href="${franchovySprite}" x="${r1(x - w / 2)}" y="${r1(grill.y(0.42) - h)}" ` +
    `width="${w}" height="${h}"/>${grill.svg}`
  );
}

/** What the walls need from the room state. */
export interface WallModel {
  icons: readonly string[];
  /** Lamps lit, in order key, ledger, coins. */
  lamps: readonly boolean[];
  /** Notes still on the board. */
  board: readonly ('m' | 'b' | 'c' | 'd')[];
  boxOpen: boolean;
  ropeDown: boolean;
  printerFull: boolean;
  glassOpen: boolean;
  /** Shadrach has handed over his old page 3. */
  shadrachPage: boolean;
  clock: string;
  /** Patterns: you, BrainOrb, Shadrach, captain. */
  patterns: { you: string; brainorb: string; shadrach: string; captain: string };
}

const LAMP_GLYPH = [
  // key, book, coin: shapes, so colour is never the only cue.
  (x: number, y: number) =>
    `<circle cx="${x - 8}" cy="${y}" r="9" fill="none"/>` +
    `<path d="M${x} ${y}h16v8M${x + 10} ${y}v6" fill="none"/>`,
  (x: number, y: number) =>
    `<path d="M${x - 14} ${y - 10}h12v20h-12zM${x + 2} ${y - 10}h12v20h-12z"/>`,
  (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="13" fill="none"/><path d="M${x} ${y - 7}v14"/>`,
];

/** The three lamps of the machine at xs, y, radius r: green when lit, each with its glyph. */
function machineLamps(lamps: readonly boolean[], xs: readonly number[], y: number, r: number) {
  const k = r1(r / 40);
  return lamps
    .map((lit, i) => {
      const x = xs[i];
      const fill = lit ? '#43c463' : '#7d7d7d';
      const glyph = LAMP_GLYPH[i](x, y);
      return (
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${STROKE}/>` +
        `<g transform="translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})" ` +
        `${STROKE.replace('5', '4')} fill="${INK}">${glyph}</g>` +
        (lit
          ? `<circle cx="${x}" cy="${y}" r="${r1(r * 1.3)}" fill="none" stroke="#43c463" ` +
            'stroke-width="4"/>'
          : '')
      );
    })
    .join('');
}

function north(m: WallModel): string {
  const clockArt = placed('clock', SPOTS.clock);
  // The bank's clock ("their only product", it falls when the bank leaves): the case and its
  // label stay grey like everything of the bank; only the running digits keep their red.
  const clock = hot(
    'clock',
    'Deadline clock',
    clockArt
      ? // Label and digits inside the dark face (0.42 to 0.74), below its brass top bezel.
        `<g class="li-grey">${clockArt.svg}` +
          txt(clockArt.x(0.503), clockArt.y(0.51), 'li-svg-micro', 'DEMO DAY IN', '#d6d6d6') +
          '</g>' +
          txt(
            clockArt.x(0.503),
            clockArt.y(0.73),
            'li-svg-digits li-clock-text',
            m.clock,
            '#ff6b3d',
          )
      : `<g class="li-grey"><rect x="110" y="170" width="330" height="140" rx="10" ` +
          `fill="#2b2f36" ${STROKE}/>${txt(275, 215, 'li-svg-small', 'DEMO DAY IN', '#d6d6d6')}` +
          `</g>${txt(275, 285, 'li-svg-clock li-clock-text', m.clock, '#ff6b3d')}`,
  );
  const machineArt = placed('machine', SPOTS.machine);
  const machine = hot(
    'machine',
    'Coffee machine',
    machineArt
      ? // The lamps sit in the three sockets; the labels go on the cream front: the first, in
        // the micro class, between the sockets (bottom 0.408) and the rule-card plate (top
        // 0.433), the others between the plates (bottom 0.51) and the wooden rail (0.535).
        machineArt.svg +
          machineLamps(
            m.lamps,
            [machineArt.x(0.296), machineArt.x(0.496), machineArt.x(0.696)],
            machineArt.y(0.345),
            r1(machineArt.w * 0.042),
          ) +
          txt(machineArt.x(0.496), machineArt.y(0.431), 'li-svg-micro', 'KEY · LEDGER · COINS') +
          txt(machineArt.x(0.38), machineArt.y(0.531), 'li-svg-micro', 'SLIP SLOT') +
          txt(machineArt.x(0.705), machineArt.y(0.531), 'li-svg-micro', 'RULE CARD')
      : `<rect x="590" y="200" width="420" height="440" rx="26" fill="#c89b3c" ${STROKE}/>` +
          `<rect x="590" y="200" width="420" height="440" rx="26" fill="url(#li-dots)"/>` +
          `<path d="M650 200v-50h300v50" fill="#a87b2a" ${STROKE}/>` +
          machineLamps(m.lamps, [680, 800, 920], 300, 40) +
          `${txt(800, 380, 'li-svg-small', 'KEY · LEDGER · COINS')}` +
          `<rect x="650" y="410" width="130" height="24" fill="${INK}"/>` +
          `${txt(715, 460, 'li-svg-tiny', 'SLIP SLOT')}` +
          `<rect x="820" y="410" width="130" height="24" fill="${INK}"/>` +
          `${txt(885, 460, 'li-svg-tiny', 'RULE CARD')}` +
          `<path d="M760 490h80v60h-80z" fill="#3b2a1a" ${STROKE}/>` +
          `<path d="M770 600q30 30 60 0v-30h-60z" fill="#e9e1d3" ${STROKE}/>`,
  );
  // The picture ties the cart with the bank's rope and weight (up) or drops it (down).
  const cartArt = placed(m.ropeDown ? 'cart-down' : 'cart-up', SPOTS.cart);
  const rope = m.ropeDown
    ? `<path d="M1120 690q140 10 300 -6" fill="none" stroke="#c0392b" stroke-width="10"/>`
    : `<path d="M1110 470q155 70 320 0" fill="none" stroke="#c0392b" stroke-width="10"/>` +
      `<rect x="1230" y="490" width="90" height="40" fill="#9c9c9c" ${STROKE}/>` +
      `${txt(1275, 518, 'li-svg-tiny', 'TSB')}`;
  const cart = hot(
    'cart',
    'Demo cart',
    cartArt
      ? cartArt.svg +
          // While the weight hangs in the middle of the screen, DEMO stands left of it.
          txt(
            cartArt.x(m.ropeDown ? 0.5 : 0.34),
            cartArt.y(0.45),
            'li-svg-tiny',
            'DEMO',
            '#f7931a',
          ) +
          (m.ropeDown ? '' : txt(cartArt.x(0.503), cartArt.y(0.515), 'li-svg-micro', 'TSB', '#eee'))
      : `<rect x="1130" y="470" width="290" height="150" rx="8" fill="#8f6a44" ${STROKE}/>` +
          `<rect x="1170" y="400" width="210" height="70" fill="#3a3f4a" ${STROKE}/>` +
          `${txt(1275, 447, 'li-svg-small', 'DEMO', '#f7931a')}` +
          `<circle cx="1180" cy="650" r="28" fill="#2b2f36" ${STROKE}/>` +
          `<circle cx="1370" cy="650" r="28" fill="#2b2f36" ${STROKE}/>${rope}` +
          `<path d="M1100 380v320M1450 380v320" ${STROKE}/>`,
  );
  // Stucco rosette with a disco ball, cables through the chandelier (the backplate paints them).
  const deco =
    `<circle cx="800" cy="92" r="40" fill="#efe6d2" ${STROKE}/>` +
    `<path d="M800 132v28M560 78q240 120 480 0" fill="none" stroke="#2b2f36" stroke-width="4"/>` +
    `<circle cx="800" cy="176" r="18" fill="#cfd8e3" ${STROKE}/>`;
  return (backplate('north') ?? shell() + deco) + clock + machine + cart;
}

/** A note on the cork board, its letter on top; x, y top left, size s, tilt in degrees. */
function boardNote(id: 'm' | 'b' | 'c' | 'd', x: number, y: number, s: number, tilt: number) {
  const art = placed('note', { cx: x + s / 2, bottom: y + s, w: s });
  const letter = id.toUpperCase();
  const turn = `rotate(${tilt} ${r1(x + s / 2)} ${r1(y + s / 2)})`;
  if (art) {
    return (
      `<g transform="${turn}">${art.svg}` +
      `<text x="${art.x(0.5)}" y="${art.y(0.7)}" class="li-svg-big" text-anchor="middle">` +
      `${letter}</text></g>`
    );
  }
  return (
    `<g transform="${turn}"><rect x="${x}" y="${y}" width="${s}" height="${s}" fill="#fbf6e9" ` +
    `${STROKE}/><text x="${x + s / 2}" y="${y + 70}" class="li-svg-big" text-anchor="middle">` +
    `${letter}</text><circle cx="${x + s / 2}" cy="${y + 10}" r="8" fill="#c0392b"/></g>`
  );
}

function east(m: WallModel): string {
  const boardArt = placed('board', SPOTS.board);
  // The code board is 360 wide at (110, 160); the picture keeps its notes where they were.
  const bx = boardArt ? boardArt.x(0) : 110;
  const by = boardArt ? boardArt.y(0) : 160;
  const k = boardArt ? boardArt.w / 360 : 1;
  const notes = (['m', 'b', 'c', 'd'] as const)
    .map((id, i) => {
      if (!m.board.includes(id)) return '';
      const x = r1(bx + (40 + (i % 2) * 150) * k);
      const y = r1(by + (40 + Math.floor(i / 2) * 150) * k);
      return boardNote(id, x, y, r1(120 * k), i % 2 ? 4 : -3);
    })
    .join('');
  const board = hot(
    'board',
    'Cork board',
    (boardArt
      ? boardArt.svg
      : `<rect x="110" y="160" width="360" height="360" fill="#b98a55" ${STROKE}/>` +
        `<rect x="110" y="160" width="360" height="360" fill="url(#li-dots)"/>`) + notes,
  );
  const checkerArt = placed('checker', SPOTS.checker);
  const checker = hot(
    'checker',
    'Verify-o-matic',
    checkerArt
      ? checkerArt.svg +
          txt(checkerArt.x(0.497), checkerArt.y(0.395), 'li-svg-tiny', 'VERIFY', '#43c463')
      : `<path d="M560 640v-220h260v220z" fill="#b08d3c" ${STROKE}/>` +
          `<rect x="590" y="330" width="200" height="90" fill="#2b2f36" ${STROKE}/>` +
          `${txt(690, 385, 'li-svg-small', 'VERIFY', '#43c463')}` +
          [0, 1, 2, 3, 4, 5]
            .map(
              (i) =>
                `<rect x="${585 + (i % 3) * 70}" y="${450 + Math.floor(i / 3) * 60}" ` +
                `width="60" height="44" rx="6" fill="#efe6d2" ${STROKE}/>`,
            )
            .join(''),
  );
  const drawerArt = placed('drawer', SPOTS.drawer);
  const drawer = hot(
    'drawer',
    'Adapter drawer',
    drawerArt
      ? drawerArt.svg +
          [0.339, 0.451, 0.558, 0.666]
            .map((u) => txt(drawerArt.x(u), drawerArt.y(0.56), 'li-svg-tiny', '_'))
            .join('')
      : `<rect x="880" y="470" width="220" height="170" fill="#6f4a2c" ${STROKE}/>` +
          `<rect x="900" y="510" width="180" height="50" fill="#2b2f36" ${STROKE}/>` +
          `${txt(990, 545, 'li-svg-small', '_ _ _ _', '#f7931a')}` +
          `<circle cx="990" cy="600" r="12" fill="#c89b3c" ${STROKE}/>`,
  );
  const brainorb = hot('brainorb', 'BrainOrb', brainorbFigure(1195, 500));
  // Franchovy is part of the door hotspot on purpose: he stands in the courtyard seen
  // through the door and has no examine target of his own, so a click reads the door.
  const doorArt = placed('door', SPOTS.door);
  const door = hot(
    'door',
    'Courtyard door',
    doorArt
      ? doorArt.svg +
          franchovyAtGrill(doorArt.x(0.515), doorArt.y(0.9), doorArt.w / 275) +
          // The pizza note is pinned to the lintel; the game writes it.
          `<g transform="rotate(-3 ${doorArt.x(0.5)} ${doorArt.y(0.295)})">` +
          `<rect x="${doorArt.x(0.5) - 52}" y="${doorArt.y(0.295) - 14}" width="104" height="26" ` +
          `fill="#fbf6e9" ${STROKE.replace('5', '3')}/>` +
          `${txt(doorArt.x(0.5), doorArt.y(0.295) + 5, 'li-svg-micro', 'PIZZA AT 9')}</g>`
      : `<rect x="1360" y="180" width="200" height="520" fill="#ffe39a" ${STROKE}/>` +
          `<path d="M1360 180l-70 40v520l70-40z" fill="#7a4a2a" ${STROKE}/>` +
          `${txt(1460, 260, 'li-svg-tiny', 'PIZZA AT 9')}` +
          `<path d="M1400 520q60-90 120 0" fill="#3fae5a" ${STROKE}/>` +
          franchovyFigure(1470, 520),
  );
  return (backplate('east') ?? shell()) + board + checker + drawer + brainorb + door;
}

/** Icon size of a key-wall print: "SHADRACH" (about 70) and four icons fit one plate with a gap. */
export const KEY_PLATE_ICON = 26;

/** A name and a print on one plate of the key wall picture: plate centre y, its left and right. */
function keyPlate(
  icons: readonly string[],
  who: string,
  print: string,
  y: number,
  l: number,
  r: number,
) {
  const size = KEY_PLATE_ICON;
  return (
    `<text x="${r1(l + 8)}" y="${r1(y + 5)}" class="li-svg-micro">${who.toUpperCase()}</text>` +
    printAt(icons, print, r1(r - 8 - size * 4), r1(y - size / 2), size)
  );
}

function south(m: WallModel): string {
  const glassArt = placed(m.glassOpen ? 'glass-open' : 'glass-closed', SPOTS.glass);
  // The swung-open door moves the case to the left of the picture: book and lock follow.
  const gu = m.glassOpen ? 0.43 : 0.497;
  const glass = hot(
    'glass',
    'Rule book behind glass',
    glassArt
      ? glassArt.svg +
          txt(glassArt.x(gu), glassArt.y(0.567), 'li-svg-micro', 'RULES', '#f1e3c0') +
          `<rect x="${glassArt.x(gu) - 34}" y="${glassArt.y(0.747) - 13}" width="68" height="26" ` +
          `rx="4" fill="#2b2f36" ${STROKE.replace('5', '3')}/>` +
          txt(
            glassArt.x(gu),
            glassArt.y(0.747) + 6,
            'li-svg-label',
            m.glassOpen ? 'OPEN' : '_ _',
            '#f7931a',
          )
      : `<rect x="100" y="200" width="300" height="300" fill="#9fd3e6" opacity="0.55" ${STROKE}/>` +
          `<rect x="170" y="290" width="160" height="120" fill="#7b2d26" ${STROKE}/>` +
          `${txt(250, 358, 'li-svg-small', 'RULES', '#f1e3c0')}` +
          `<rect x="200" y="460" width="100" height="44" fill="#2b2f36" ${STROKE}/>` +
          txt(250, 492, 'li-svg-small', m.glassOpen ? 'OPEN' : '_ _', '#f7931a'),
  );
  const deskArt = placed('node-desk', SPOTS['node-desk']);
  const mushArt = placed('mushrooms', SPOTS.mushrooms);
  // BitBlitBoi works behind his monitor: the desk picture goes over him.
  const desk = deskArt
    ? bitblitboiAt(deskArt.x(0.5), deskArt.y(0.069) - 58, 0.9) +
      deskArt.svg +
      txt(deskArt.x(0.5), deskArt.y(0.235), 'li-svg-tiny', 'NODE', '#43c463')
    : bitblitboiFigure(580, 400) +
      `<path d="M470 560h220l30 40H440z" fill="#9aa3ad" ${STROKE}/>` +
      `<rect x="480" y="420" width="200" height="140" fill="#2b2f36" ${STROKE}/>` +
      `${txt(580, 500, 'li-svg-small', 'NODE', '#43c463')}`;
  // His sensor mushrooms: the LEDs are off in the picture and blink in the game.
  const sensors: readonly (readonly [number, number])[] = [
    [0.518, 0.195],
    [0.218, 0.52],
    [0.777, 0.558],
  ];
  const mushrooms = mushArt
    ? mushArt.svg +
      sensors
        .map(
          ([u, v]) =>
            `<circle class="li-blink" cx="${mushArt.x(u)}" cy="${mushArt.y(v)}" r="3.5" ` +
            'fill="#43c463"/>',
        )
        .join('')
    : sensorMushrooms(390, 600);
  const nodeBit = hot('node-bitblitboi', "BitBlitBoi's node", desk + mushrooms);
  // Shadrach's node: a beige box from the early net, a teal sticker, a map on the lid.
  const oldArt = placed('oldnet', SPOTS.oldnet);
  const nodeShadrach = hot(
    'node-shadrach',
    "Shadrach's node",
    oldArt
      ? oldArt.svg +
          // The game's label goes on the teal sticker of the lid, a little larger than painted.
          `<rect x="${oldArt.x(0.757) - 30}" y="${oldArt.y(0.663) - 9}" width="60" height="18" ` +
          `rx="2" fill="#1f9e9a" ${STROKE.replace('5', '2')}/>` +
          txt(oldArt.x(0.757), oldArt.y(0.663) + 4.5, 'li-svg-micro', 'OLD NET', '#10201f')
      : `<rect x="780" y="560" width="140" height="120" rx="6" fill="#d8ccb0" ${STROKE}/>` +
          `<rect x="800" y="580" width="100" height="56" fill="#2b2f36" ${STROKE}/>` +
          `${txt(850, 616, 'li-svg-tiny', 'OLD NET', '#1f9e9a')}` +
          `<path d="M800 520h100l20 40H780z" fill="#c9b994" ${STROKE}/>` +
          `<path d="M812 540q20-12 36 0t40-4" fill="none" stroke="#1f9e9a" stroke-width="4"/>`,
  );
  const catArt = placed('cat', SPOTS.cat);
  const cat = hot(
    'cat',
    'Router and cat',
    catArt
      ? catArt.svg +
          // The router's LEDs: dark in the picture, blinking in the game.
          [0.388, 0.495, 0.602]
            .map(
              (u, i) =>
                `<circle class="li-blink" cx="${catArt.x(u)}" cy="${catArt.y(0.804)}" r="3" ` +
                `fill="#43c463" style="animation-delay:${i * 0.4}s"/>`,
            )
            .join('')
      : `<rect x="980" y="600" width="200" height="60" rx="8" fill="#2b2f36" ${STROKE}/>` +
          `<path d="M1000 600v-40M1160 600v-40" ${STROKE}/>` +
          `<path d="M1010 600q80-90 160 0z" fill="#e08a3c" ${STROKE}/>` +
          `<path d="M1150 560l10-26 10 26" fill="#e08a3c" ${STROKE}/>`,
  );
  const plates: [string, string][] = [
    ['you', m.patterns.you],
    ['BrainOrb', m.patterns.brainorb],
    ['Shadrach', m.patterns.shadrach],
    ['captain', m.patterns.captain],
  ];
  const keyArt = placed('keywall', SPOTS.keywall);
  const keywall = hot(
    'keywall',
    'Key wall',
    keyArt
      ? keyArt.svg +
          plates
            .map(([who, print], i) =>
              keyPlate(
                m.icons,
                who,
                print,
                keyArt.y([0.415, 0.535, 0.655, 0.785][i]),
                keyArt.x(0.214),
                keyArt.x(0.779),
              ),
            )
            .join('')
      : `<rect x="960" y="140" width="320" height="380" fill="#efe6d2" ${STROKE}/>` +
          plates
            .map(
              ([who, print], i) =>
                `<text x="980" y="${200 + i * 85}" class="li-svg-tiny">` +
                `${who.toUpperCase()}</text>` +
                printAt(m.icons, print, 1100, 172 + i * 85, 40),
            )
            .join(''),
  );
  const shadrach = hot('shadrach', 'Shadrach', shadrachFigure(1430, 715));
  return (
    (backplate('south') ?? shell()) + glass + nodeBit + nodeShadrach + cat + keywall + shadrach
  );
}

/** The gentleman's box: the 320 x 640 picture at 0.5; his own desk edge ends 7 % above it. */
export const GENTLEMAN_BOX = { width: 160, height: 320, desk: 299 } as const;

/**
 * The grey gentleman of the Time-Savings Bank behind his desk, the bottom of his desk edge at
 * (x, desk). Grey shapes until his picture loads; the li-grey grade keeps both grey.
 */
export function greyGentleman(x: number, desk: number): string {
  const url = pictureUrl(FIGURE_ART.gentleman);
  if (url) {
    const { width, height, desk: edge } = GENTLEMAN_BOX;
    return (
      `<image href="${url}" x="${x - width / 2}" y="${desk - edge}" width="${width}" ` +
      `height="${height}" preserveAspectRatio="xMidYMax meet"/>`
    );
  }
  const top = desk - 10;
  return (
    `<circle cx="${x}" cy="${top - 200}" r="40" fill="#9c9c9c" ${STROKE}/>` +
    `<path d="M${x - 50} ${top - 240}h100l-10-30h-80z" fill="#6b6b6b" ${STROKE}/>` +
    `<path d="M${x - 60} ${top}q60-170 120 0" fill="#7d7d7d" ${STROKE}/>`
  );
}

function west(m: WallModel): string {
  const box = (
    id: 'box-you' | 'box-brainorb',
    label: string,
    x: number,
    print: string,
    open: boolean,
  ) => {
    const art = placed(open ? 'box-open' : 'box-closed', SPOTS[id]);
    // The print goes on the brass plate of the box picture, the same plate open or closed.
    const size = art ? r1((art.w * 0.42) / 4) : 30;
    return hot(
      id,
      label,
      art
        ? art.svg + printAt(m.icons, print, art.x(0.503) - size * 2, art.y(0.783) - size / 2, size)
        : `<rect x="${x}" y="420" width="190" height="160" fill="#8a5a33" ${STROKE}/>` +
            (open
              ? `<path d="M${x} 420l30-70h190l-30 70z" fill="#a8703f" ${STROKE}/>`
              : `<rect x="${x}" y="400" width="190" height="30" fill="#a8703f" ${STROKE}/>`) +
            `<rect x="${x + 20}" y="470" width="150" height="70" fill="#c89b3c" ${STROKE}/>` +
            printAt(m.icons, print, x + 35, 488, 30),
    );
  };
  const bookArt = placed('book', SPOTS.book);
  const book = hot(
    'book',
    "The cohort's book",
    bookArt
      ? bookArt.svg
      : `<path d="M480 520l40-150h200l40 150z" fill="#5b3a22" ${STROKE}/>` +
          `<path d="M500 380q60-30 120 0q60-30 120 0v110q-60-30-120 0q-60-30-120 0z" ` +
          `fill="#fbf6e9" ${STROKE}/>`,
  );
  const pressArt = placed('press', SPOTS.press);
  const press = hot(
    'press',
    'The press',
    pressArt
      ? pressArt.svg
      : `<rect x="820" y="420" width="140" height="160" fill="#b08d3c" ${STROKE}/>` +
          `<path d="M840 420l50-90 50 90z" fill="#c89b3c" ${STROKE}/>` +
          `<path d="M890 330v-40h60" fill="none" ${STROKE}/>` +
          `<rect x="845" y="470" width="90" height="40" fill="#2b2f36" ${STROKE}/>`,
  );
  // The grey desk of the Time-Savings Bank: stays grey until the end (no grade). The gentleman
  // stands behind its counter; the props stand on it or lie on its front.
  const deskArt = placed('desk', SPOTS.desk);
  const desk = deskArt
    ? greyGentleman(1500, 510) + deskArt.svg
    : `<rect x="1010" y="500" width="560" height="200" fill="#8c8c8c" ${STROKE}/>` +
      greyGentleman(1500, 510);
  const printerArt = placed(m.printerFull ? 'printer-full' : 'printer-empty', SPOTS.printer);
  const printer = hot(
    'printer',
    'Money printer',
    printerArt
      ? printerArt.svg
      : `<rect x="1040" y="400" width="150" height="100" fill="#9c9c9c" ${STROKE}/>` +
          (m.printerFull
            ? `<rect x="1065" y="370" width="100" height="40" fill="#fbf6e9" ${STROKE}/>`
            : ''),
  );
  const recoveryArt = placed('recovery', SPOTS.recovery);
  const recovery = hot(
    'recovery',
    'Key recovery desk',
    recoveryArt
      ? recoveryArt.svg +
          // A paper sign over the hanging keys; the game writes it. 92 wide holds "24 WORDS?"
          // (about 77 in the micro class) with a margin on both sides.
          `<rect x="${recoveryArt.x(0.54) - 46}" y="${recoveryArt.y(0.25) - 10}" width="92" ` +
          `height="20" fill="#f4f4f4" ${STROKE.replace('5', '2')}/>` +
          txt(recoveryArt.x(0.54), recoveryArt.y(0.25) + 4.5, 'li-svg-micro', '24 WORDS?')
      : `<rect x="1210" y="420" width="120" height="80" fill="#b0b0b0" ${STROKE}/>` +
          `${txt(1270, 468, 'li-svg-tiny', '24 WORDS?')}`,
  );
  const keyArt = placed('key', SPOTS.masterkey);
  const masterkey = hot(
    'masterkey',
    'Master key',
    keyArt
      ? keyArt.svg
      : `<circle cx="1110" cy="560" r="16" fill="none" ${STROKE}/><path d="M1126 560h60v14" ` +
          `fill="none" ${STROKE}/>`,
  );
  const ticketArt = placed('ticket', SPOTS.ticket);
  const ticket = hot(
    'ticket',
    'Ticket machine',
    ticketArt
      ? ticketArt.svg + txt(ticketArt.x(0.52), ticketArt.y(0.79), 'li-svg-micro', '9999', '#ddd')
      : `<rect x="1350" y="380" width="70" height="120" fill="#6b6b6b" ${STROKE}/>` +
          `${txt(1385, 430, 'li-svg-tiny', '9999', '#ddd')}`,
  );
  const cardArt = placed('card', SPOTS.bankcard);
  const bankcard = hot(
    'bankcard',
    "The bank's card",
    cardArt
      ? cardArt.svg +
          txt(cardArt.x(0.56), cardArt.y(0.8), 'li-svg-micro', 'TSB · FINISH', '#f1f1f1')
      : `<rect x="1230" y="580" width="160" height="80" fill="#d9d9d9" ${STROKE}/>` +
          `${txt(1310, 628, 'li-svg-tiny', 'TSB · FINISH')}`,
  );
  return (
    (backplate('west') ?? shell()) +
    box('box-you', 'Your box', 70, m.patterns.you, m.boxOpen) +
    box('box-brainorb', "BrainOrb's box", 280, m.patterns.brainorb, false) +
    book +
    press +
    `<g class="li-grey">${desk}${printer}${recovery}${masterkey}${ticket}${bankcard}</g>`
  );
}

/** The SVG of one wall. */
export function wallSvg(wall: Wall, model: WallModel): string {
  const body = { north, east, south, west }[wall](model);
  return `<svg class="li-wall" viewBox="0 0 1600 900" ${FIT}>${body}</svg>`;
}

/** Row-two seats of the flatmates without the audience picture: back picture, lore colour. */
const FLATMATE_SEATS: Record<number, readonly [keyof typeof CROWD_ART, string]> = {
  1: ['brainorb', '#22c7e0'],
  2: ['bitblitboi', '#2e7d4f'],
  4: ['shadrach', '#1f9e9a'],
  5: ['franchovy', '#e07a2a'],
};

/** The cohort without the flatmates, when the audience picture is missing. */
const CREW_BACKS = ['crew-1', 'crew-2', 'crew-3'] as const;

/** Size of a seated back on stage: the 256 x 320 picture, shoulders on the seat line. */
export const BACK_SIZE = { width: 160, height: 200, seat: 70 } as const;

/** A seated back picture at seat (x, y), or null while it loads or when it failed. */
function seatedBack(name: keyof typeof CROWD_ART, x: number, y: number): string | null {
  const url = pictureUrl(CROWD_ART[name]);
  if (!url) return null;
  const { width, height, seat } = BACK_SIZE;
  return (
    `<image href="${url}" x="${x - width / 2}" y="${y + seat - height}" width="${width}" ` +
    `height="${height}" mask="url(#li-back-fade)"/>`
  );
}

/**
 * With the audience picture, the flatmates sit in its front row over the people painted there:
 * back picture, centre x, scale of BACK_SIZE. Each covers one painted person whole; BrainOrb's
 * glass head takes the aisle seat at the right, so the wall shows through it, not a stranger.
 */
export const FRONT_ROW: readonly (readonly [keyof typeof CROWD_ART, number, number])[] = [
  ['bitblitboi', 465, 1.4],
  ['shadrach', 650, 1.35],
  ['franchovy', 860, 1.4],
  ['brainorb', 1485, 1.4],
];

/** The cut lower edge of the audience picture and of the back pictures (0.96 of their height). */
export const FRONT_EDGE = { y: 886, back: 0.96 } as const;

/** A flatmate in the front row of the audience picture; null while the back loads. */
function frontBack(name: keyof typeof CROWD_ART, x: number, scale: number): string | null {
  const url = pictureUrl(CROWD_ART[name]);
  if (!url) return null;
  const width = r1(BACK_SIZE.width * scale);
  const height = r1(BACK_SIZE.height * scale);
  const top = r1(FRONT_EDGE.y - FRONT_EDGE.back * height);
  return (
    `<image href="${url}" x="${r1(x - width / 2)}" y="${top}" width="${width}" ` +
    `height="${height}"/>`
  );
}

/** The seated backs fade out at their cut lower edge, into the row in front of them. */
const BACK_FADE =
  '<defs><linearGradient id="li-back-fade-g" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0.8" stop-color="#fff"/><stop offset="0.95" stop-color="#000"/>' +
  '</linearGradient><mask id="li-back-fade" maskContentUnits="objectBoundingBox">' +
  '<rect width="1" height="1" fill="url(#li-back-fade-g)"/></mask></defs>';

/**
 * Friday's stage: the annex, the audience seen from behind, the four flatmates among them. The
 * audience picture seats the cohort and the flatmates sit in its front row (FRONT_ROW); until it
 * loads, each of the 21 seats takes a crew back picture, the flatmates in row two, and a flat
 * silhouette until that loads.
 */
export function stageSvg(screen: string): string {
  const crowd = pictureUrl(CROWD_ART.audience);
  const people: string[] = [];
  if (crowd) {
    for (const [name, x, scale] of FRONT_ROW) people.push(frontBack(name, x, scale) ?? '');
  }
  for (let i = 0; i < 21 && !crowd; i += 1) {
    const row = Math.floor(i / 7);
    const x = 170 + (i % 7) * 210 + row * 30;
    const y = 640 + row * 85;
    const flatmate = row === 1 ? FLATMATE_SEATS[i % 7] : undefined;
    const back = seatedBack(flatmate ? flatmate[0] : CREW_BACKS[(i + row) % 3], x, y);
    const colour = flatmate ? flatmate[1] : '#2b2f36';
    people.push(
      back ??
        `<circle cx="${x}" cy="${y - 50}" r="26" fill="${colour}"/>` +
          `<path d="M${x - 46} ${y + 40}q0-80 46-80q46 0 46 80z" fill="${colour}"/>`,
    );
  }
  return (
    `<svg class="li-wall" viewBox="0 0 1600 900" ${FIT}>${BACK_FADE}` +
    // The stage backplate paints the banner and the screen frame; the game writes on both.
    (backplate('stage') ??
      shell(false) +
        `<rect x="300" y="110" width="1000" height="70" fill="#f7931a" ${STROKE}/>` +
        `<rect x="420" y="210" width="760" height="360" fill="#fbf6e9" ${STROKE}/>`) +
    txt(800, 158, 'li-svg-small', 'TALKS · DEMO DAY · FRIDAY BBQ') +
    '<foreignObject x="440" y="230" width="720" height="320">' +
    `<div xmlns="http://www.w3.org/1999/xhtml" class="li-screen">${screen}</div></foreignObject>` +
    (crowd ? `<image href="${crowd}" x="0" y="533" width="1600" height="367"/>` : '') +
    people.join('') +
    '</svg>'
  );
}
