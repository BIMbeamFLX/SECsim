/**
 * The four walls of the annex as SVG comic panels (docs/DEMO-DAY.md §1 Look): ink outlines,
 * halftone, terracotta floor, azulejo dado, timber beams. No triangles in the world; strings
 * only. Hotspots carry data-hot; view.ts adds the state (lamps, notes, rope, icons).
 */
import type { HotspotId, Wall } from './engine';
import { ICONS } from './rooms/w1';

/** Ink colour of every outline. */
const INK = '#1b1510';
/** Shared attributes of an ink stroke. */
const STROKE = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;

/** Walls keep their aspect and fit the stage. */
const FIT = 'preserveAspectRatio="xMidYMid meet"';

/** Small icon drawings, 40 x 40, used by prints everywhere. */
const ICON_PATHS: Record<string, string> = {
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

/** SVG defs: halftone, tiles, floor, the icon symbols and the grade filters. */
export function svgDefs(): string {
  const icons = ICONS.map(
    (name) =>
      `<symbol id="li-i-${name}" viewBox="0 0 40 40"><g ${STROKE.replace('5', '3')}>` +
      `${ICON_PATHS[name]}</g></symbol>`,
  ).join('');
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

/** A centred SVG text in the comic font classes of lockin.css. */
function txt(x: number, y: number, cls: string, text: string, fill = INK): string {
  const at = `x="${x}" y="${y}" class="${cls}" text-anchor="middle"`;
  return `<text ${at} fill="${fill}">${text}</text>`;
}

/** A clickable thing: orange outline marks what can be used. */
function hot(id: HotspotId, label: string, body: string): string {
  return (
    `<g class="li-hot" data-hot="${id}" role="button" tabindex="0" aria-label="${label}">` +
    `<title>${label}</title>${body}</g>`
  );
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

/** A comic figure: Kai (hoodie, orange) or Mira (green scarf, bun). */
function figure(x: number, y: number, who: 'kai' | 'mira'): string {
  const coat = who === 'kai' ? '#3d4a63' : '#7b4f8f';
  const hair =
    who === 'kai'
      ? `<path d="M${x - 36} ${y - 120}q36-40 72 0v-10q-36-34-72 0z" fill="${INK}"/>`
      : `<circle cx="${x}" cy="${y - 168}" r="18" fill="#3a2418" ${STROKE}/>`;
  const extra =
    who === 'kai'
      ? `<rect x="${x - 26}" y="${y - 40}" width="52" height="34" rx="4" fill="#9aa3ad" ${STROKE}/>`
      : `<path d="M${x - 34} ${y - 82}h68l-12 22h-44z" fill="#3fae5a" ${STROKE}/>`;
  return (
    `<path d="M${x - 70} ${y + 140}q0-150 70-170q70 20 70 170z" fill="${coat}" ${STROKE}/>` +
    `<circle cx="${x}" cy="${y - 120}" r="44" fill="#e2b48c" ${STROKE}/>${hair}` +
    `<circle cx="${x - 15}" cy="${y - 122}" r="5" fill="${INK}"/>` +
    `<circle cx="${x + 15}" cy="${y - 122}" r="5" fill="${INK}"/>` +
    `<path d="M${x - 14} ${y - 98}q14 12 28 0" fill="none" ${STROKE}/>${extra}`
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
  miraPage: boolean;
  clock: string;
  /** Patterns: you, Kai, Mira, captain. */
  patterns: { you: string; kai: string; mira: string; captain: string };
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

function north(m: WallModel): string {
  const lamps = m.lamps
    .map((lit, i) => {
      const x = 680 + i * 120;
      const fill = lit ? '#43c463' : '#7d7d7d';
      const glyph = LAMP_GLYPH[i](x, 300);
      return (
        `<circle cx="${x}" cy="300" r="40" fill="${fill}" ${STROKE}/>` +
        `<g ${STROKE.replace('5', '4')} fill="${INK}">${glyph}</g>` +
        (lit
          ? `<circle cx="${x}" cy="300" r="52" fill="none" stroke="#43c463" stroke-width="4"/>`
          : '')
      );
    })
    .join('');
  const clock = hot(
    'clock',
    'Deadline clock',
    `<rect x="110" y="170" width="330" height="140" rx="10" fill="#2b2f36" ${STROKE}/>` +
      `${txt(275, 215, 'li-svg-small', 'DEMO DAY IN', '#f7931a')}` +
      `${txt(275, 285, 'li-svg-clock li-clock-text', m.clock, '#ff6b3d')}`,
  );
  const machine = hot(
    'machine',
    'Coffee machine',
    `<rect x="590" y="200" width="420" height="440" rx="26" fill="#c89b3c" ${STROKE}/>` +
      `<rect x="590" y="200" width="420" height="440" rx="26" fill="url(#li-dots)"/>` +
      `<path d="M650 200v-50h300v50" fill="#a87b2a" ${STROKE}/>${lamps}` +
      `${txt(800, 380, 'li-svg-small', 'KEY · LEDGER · COINS')}` +
      `<rect x="650" y="410" width="130" height="24" fill="${INK}"/>` +
      `${txt(715, 460, 'li-svg-tiny', 'SLIP SLOT')}` +
      `<rect x="820" y="410" width="130" height="24" fill="${INK}"/>` +
      `${txt(885, 460, 'li-svg-tiny', 'RULE CARD')}` +
      `<path d="M760 490h80v60h-80z" fill="#3b2a1a" ${STROKE}/>` +
      `<path d="M770 600q30 30 60 0v-30h-60z" fill="#e9e1d3" ${STROKE}/>`,
  );
  const rope = m.ropeDown
    ? `<path d="M1120 690q140 10 300 -6" fill="none" stroke="#c0392b" stroke-width="10"/>`
    : `<path d="M1110 470q155 70 320 0" fill="none" stroke="#c0392b" stroke-width="10"/>` +
      `<rect x="1230" y="490" width="90" height="40" fill="#9c9c9c" ${STROKE}/>` +
      `${txt(1275, 518, 'li-svg-tiny', 'TSB')}`;
  const cart = hot(
    'cart',
    'Demo cart',
    `<rect x="1130" y="470" width="290" height="150" rx="8" fill="#8f6a44" ${STROKE}/>` +
      `<rect x="1170" y="400" width="210" height="70" fill="#3a3f4a" ${STROKE}/>` +
      `${txt(1275, 447, 'li-svg-small', 'DEMO', '#f7931a')}` +
      `<circle cx="1180" cy="650" r="28" fill="#2b2f36" ${STROKE}/>` +
      `<circle cx="1370" cy="650" r="28" fill="#2b2f36" ${STROKE}/>${rope}` +
      `<path d="M1100 380v320M1450 380v320" ${STROKE}/>`,
  );
  // Stucco rosette with a disco ball, cables through the chandelier.
  const deco =
    `<circle cx="800" cy="92" r="40" fill="#efe6d2" ${STROKE}/>` +
    `<path d="M800 132v28M560 78q240 120 480 0" fill="none" stroke="#2b2f36" stroke-width="4"/>` +
    `<circle cx="800" cy="176" r="18" fill="#cfd8e3" ${STROKE}/>`;
  return shell() + deco + clock + machine + cart;
}

function east(m: WallModel): string {
  const notes = (['m', 'b', 'c', 'd'] as const)
    .map((id, i) => {
      if (!m.board.includes(id)) return '';
      const x = 150 + (i % 2) * 150;
      const y = 200 + Math.floor(i / 2) * 150;
      const tilt = i % 2 ? 4 : -3;
      return (
        `<g transform="rotate(${tilt} ${x + 60} ${y + 60})"><rect x="${x}" y="${y}" width="120" ` +
        `height="120" fill="#fbf6e9" ${STROKE}/><text x="${x + 60}" y="${y + 70}" ` +
        `class="li-svg-big" text-anchor="middle">${id === 'm' ? 'M' : id.toUpperCase()}</text>` +
        `<circle cx="${x + 60}" cy="${y + 10}" r="8" fill="#c0392b"/></g>`
      );
    })
    .join('');
  const board = hot(
    'board',
    'Cork board',
    `<rect x="110" y="160" width="360" height="360" fill="#b98a55" ${STROKE}/>` +
      `<rect x="110" y="160" width="360" height="360" fill="url(#li-dots)"/>${notes}`,
  );
  const checker = hot(
    'checker',
    'Verify-o-matic',
    `<path d="M560 640v-220h260v220z" fill="#b08d3c" ${STROKE}/>` +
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
  const drawer = hot(
    'drawer',
    'Adapter drawer',
    `<rect x="880" y="470" width="220" height="170" fill="#6f4a2c" ${STROKE}/>` +
      `<rect x="900" y="510" width="180" height="50" fill="#2b2f36" ${STROKE}/>` +
      `${txt(990, 545, 'li-svg-small', '_ _ _ _', '#f7931a')}` +
      `<circle cx="990" cy="600" r="12" fill="#c89b3c" ${STROKE}/>`,
  );
  const kai = hot('kai', 'Kai', figure(1220, 500, 'kai'));
  const door = hot(
    'door',
    'Courtyard door',
    `<rect x="1360" y="180" width="200" height="520" fill="#ffe39a" ${STROKE}/>` +
      `<path d="M1360 180l-70 40v520l70-40z" fill="#7a4a2a" ${STROKE}/>` +
      `${txt(1460, 260, 'li-svg-tiny', 'PIZZA AT 9')}` +
      `<path d="M1400 520q60-90 120 0" fill="#3fae5a" ${STROKE}/>`,
  );
  return shell() + board + checker + drawer + kai + door;
}

function south(m: WallModel): string {
  const glass = hot(
    'glass',
    'Rule book behind glass',
    `<rect x="100" y="200" width="300" height="300" fill="#9fd3e6" opacity="0.55" ${STROKE}/>` +
      `<rect x="170" y="290" width="160" height="120" fill="#7b2d26" ${STROKE}/>` +
      `${txt(250, 358, 'li-svg-small', 'RULES', '#f1e3c0')}` +
      `<rect x="200" y="460" width="100" height="44" fill="#2b2f36" ${STROKE}/>` +
      txt(250, 492, 'li-svg-small', m.glassOpen ? 'OPEN' : '_ _', '#f7931a'),
  );
  const nodeKai = hot(
    'node-kai',
    "Kai's node",
    `<path d="M470 560h220l30 40H440z" fill="#9aa3ad" ${STROKE}/>` +
      `<rect x="480" y="420" width="200" height="140" fill="#2b2f36" ${STROKE}/>` +
      `${txt(580, 500, 'li-svg-small', 'NODE', '#43c463')}`,
  );
  const nodeMira = hot(
    'node-mira',
    "Mira's node",
    `<path d="M790 620h120l-16 80h-88z" fill="#b5553a" ${STROKE}/>` +
      `<rect x="805" y="560" width="90" height="60" fill="#3fae5a" ${STROKE}/>` +
      `<path d="M850 560v-60M850 520q-30-20-40-50M850 520q30-20 40-50" fill="none" ${STROKE}/>`,
  );
  const cat = hot(
    'cat',
    'Router and cat',
    `<rect x="980" y="600" width="200" height="60" rx="8" fill="#2b2f36" ${STROKE}/>` +
      `<path d="M1000 600v-40M1160 600v-40" ${STROKE}/>` +
      `<path d="M1010 600q80-90 160 0z" fill="#e08a3c" ${STROKE}/>` +
      `<path d="M1150 560l10-26 10 26" fill="#e08a3c" ${STROKE}/>`,
  );
  const plates: [string, string][] = [
    ['you', m.patterns.you],
    ['Kai', m.patterns.kai],
    ['Mira', m.patterns.mira],
    ['captain', m.patterns.captain],
  ];
  const keywall = hot(
    'keywall',
    'Key wall',
    `<rect x="960" y="140" width="320" height="380" fill="#efe6d2" ${STROKE}/>` +
      plates
        .map(
          ([who, print], i) =>
            `<text x="980" y="${200 + i * 85}" class="li-svg-tiny">${who.toUpperCase()}</text>` +
            printAt(m.icons, print, 1100, 172 + i * 85, 40),
        )
        .join(''),
  );
  const mira = hot('mira', 'Mira', figure(1430, 500, 'mira'));
  return shell() + glass + nodeKai + nodeMira + cat + keywall + mira;
}

function west(m: WallModel): string {
  const box = (id: HotspotId, label: string, x: number, print: string, open: boolean): string =>
    hot(
      id,
      label,
      `<rect x="${x}" y="420" width="190" height="160" fill="#8a5a33" ${STROKE}/>` +
        (open
          ? `<path d="M${x} 420l30-70h190l-30 70z" fill="#a8703f" ${STROKE}/>`
          : `<rect x="${x}" y="400" width="190" height="30" fill="#a8703f" ${STROKE}/>`) +
        `<rect x="${x + 20}" y="470" width="150" height="70" fill="#c89b3c" ${STROKE}/>` +
        printAt(m.icons, print, x + 35, 488, 30),
    );
  const book = hot(
    'book',
    "The cohort's book",
    `<path d="M480 520l40-150h200l40 150z" fill="#5b3a22" ${STROKE}/>` +
      `<path d="M500 380q60-30 120 0q60-30 120 0v110q-60-30-120 0q-60-30-120 0z" fill="#fbf6e9" ` +
      `${STROKE}/>`,
  );
  const press = hot(
    'press',
    'The press',
    `<rect x="820" y="420" width="140" height="160" fill="#b08d3c" ${STROKE}/>` +
      `<path d="M840 420l50-90 50 90z" fill="#c89b3c" ${STROKE}/>` +
      `<path d="M890 330v-40h60" fill="none" ${STROKE}/>` +
      `<rect x="845" y="470" width="90" height="40" fill="#2b2f36" ${STROKE}/>`,
  );
  // The grey desk of the Time-Savings Bank: stays grey until the end (no grade).
  const desk =
    `<rect x="1010" y="500" width="560" height="200" fill="#8c8c8c" ${STROKE}/>` +
    `<circle cx="1500" cy="300" r="40" fill="#9c9c9c" ${STROKE}/>` +
    `<path d="M1450 260h100l-10-30h-80z" fill="#6b6b6b" ${STROKE}/>` +
    `<path d="M1440 500q60-170 120 0" fill="#7d7d7d" ${STROKE}/>`;
  const printer = hot(
    'printer',
    'Money printer',
    `<rect x="1040" y="400" width="150" height="100" fill="#9c9c9c" ${STROKE}/>` +
      (m.printerFull
        ? `<rect x="1065" y="370" width="100" height="40" fill="#fbf6e9" ${STROKE}/>`
        : ''),
  );
  const recovery = hot(
    'recovery',
    'Key recovery desk',
    `<rect x="1210" y="420" width="120" height="80" fill="#b0b0b0" ${STROKE}/>` +
      `${txt(1270, 468, 'li-svg-tiny', '24 WORDS?')}`,
  );
  const masterkey = hot(
    'masterkey',
    'Master key',
    `<circle cx="1110" cy="560" r="16" fill="none" ${STROKE}/><path d="M1126 560h60v14" ` +
      `fill="none" ${STROKE}/>`,
  );
  const ticket = hot(
    'ticket',
    'Ticket machine',
    `<rect x="1350" y="380" width="70" height="120" fill="#6b6b6b" ${STROKE}/>` +
      `${txt(1385, 430, 'li-svg-tiny', '9999', '#ddd')}`,
  );
  const bankcard = hot(
    'bankcard',
    "The bank's card",
    `<rect x="1230" y="580" width="160" height="80" fill="#d9d9d9" ${STROKE}/>` +
      `${txt(1310, 628, 'li-svg-tiny', 'TSB · FINISH')}`,
  );
  return (
    shell() +
    box('box-you', 'Your box', 70, m.patterns.you, m.boxOpen) +
    box('box-kai', "Kai's box", 280, m.patterns.kai, false) +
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

/** Friday's stage: the annex with chairs and 21 flat silhouettes, Kai and Mira in row two. */
export function stageSvg(screen: string): string {
  const people: string[] = [];
  for (let i = 0; i < 21; i += 1) {
    const row = Math.floor(i / 7);
    const x = 170 + (i % 7) * 210 + row * 30;
    const y = 640 + row * 85;
    const colour = row === 1 && (i % 7 === 2 || i % 7 === 4) ? '#7b4f8f' : '#2b2f36';
    people.push(
      `<circle cx="${x}" cy="${y - 50}" r="26" fill="${colour}"/>` +
        `<path d="M${x - 46} ${y + 40}q0-80 46-80q46 0 46 80z" fill="${colour}"/>`,
    );
  }
  return (
    `<svg class="li-wall" viewBox="0 0 1600 900" ${FIT}>` +
    shell(false) +
    `<rect x="300" y="110" width="1000" height="70" fill="#f7931a" ${STROKE}/>` +
    txt(800, 158, 'li-svg-small', 'TALKS · DEMO DAY · FRIDAY BBQ') +
    `<rect x="420" y="210" width="760" height="360" fill="#fbf6e9" ${STROKE}/>` +
    '<foreignObject x="440" y="230" width="720" height="320">' +
    `<div xmlns="http://www.w3.org/1999/xhtml" class="li-screen">${screen}</div></foreignObject>` +
    people.join('') +
    '</svg>'
  );
}
