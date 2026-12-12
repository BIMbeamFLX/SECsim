/**
 * Slide art: small inline SVGs. Mapsky's talks use a clean pitch-deck style (black line, grey
 * fill, one orange accent); Gigi's kick-off uses notebook sketches (ink on ruled paper, orange
 * only for what a hand holds). Not comic: the comic look belongs to the intro office only
 * (CLAUDE.md, 2026-11-26). The pitch's ten pictures (batch 2), the W2 talk's ten (batch 3) and
 * the kick-off's ten (batch 10) replace their SVG once loaded; the SVG stays the fallback.
 * Pictures carry no words: SLIDE_ART sets them in HTML.
 */
import type { Art2dKey } from '../art2d';
import type { ArtId, TalkId } from './types';

/** A word the game sets over a slide picture: centre (or left edge) at x, y in % of it. */
export interface SlideLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** ink on light ground, light on the black crash screen. */
  readonly tone: 'ink' | 'light';
  /** start: the label begins at x instead of being centred on it. */
  readonly align?: 'start';
  /**
   * big: a sign in a pin or on a tile; field: a number filling a blank field of the picture;
   * small: a long caption line.
   */
  readonly size?: 'big' | 'field' | 'small';
}

/** A painted slide picture (4:3, 512x384) and the words that used to be in its SVG. */
export interface SlidePicture {
  readonly key: Art2dKey;
  readonly labels: readonly SlideLabel[];
}

/** A talk's painted pictures by art id; an art id without one keeps its SVG. */
type TalkPictures = Readonly<Partial<Record<ArtId, SlidePicture>>>;

/** Pictures of the pitch that the W2 talk shows too. */
const SERVER: SlidePicture = { key: 'talks-w1-server', labels: [] };
const MESH: SlidePicture = { key: 'talks-w1-mesh', labels: [] };

/**
 * The painted pictures of Mapsky's pitch. Label points are measured on the 512x384 pictures:
 * the orange app tile, the TAM and SAM rings, the hole of the revenue pin, the dot at the
 * origin, the empty band under the card and the chart.
 */
const PITCH_ART: TalkPictures = {
  title: { key: 'talks-w1-title', labels: [] },
  apps: {
    key: 'talks-w1-apps',
    labels: [{ text: '+1', x: 49.8, y: 36.2, tone: 'ink', size: 'big' }],
  },
  server: SERVER,
  tam: {
    key: 'talks-w1-tam',
    labels: [
      { text: 'TAM', x: 50, y: 13, tone: 'ink' },
      { text: 'SAM', x: 50, y: 22.4, tone: 'ink' },
    ],
  },
  data: { key: 'talks-w1-data', labels: [] },
  revenue: {
    key: 'talks-w1-revenue',
    labels: [{ text: '€', x: 65.2, y: 37.2, tone: 'ink', size: 'big' }],
  },
  pay: { key: 'talks-w1-pay', labels: [{ text: 'ALL OF IT', x: 50, y: 86, tone: 'ink' }] },
  ask: {
    key: 'talks-w1-ask',
    labels: [{ text: '50 % server · 30 % backup · 20 % fan', x: 50, y: 83, tone: 'ink', size: 'small' }],
  },
  crash: {
    key: 'talks-w1-crash',
    labels: [{ text: '0, 0', x: 52.5, y: 46, tone: 'light', align: 'start' }],
  },
  mesh: MESH,
};

/**
 * "X Marks the Money" (W2): its ten pictures and the pitch's server and mesh. Points measured on
 * the 512x384 pictures: the fake town dot, the free band under the ruler, the screen under the
 * stuck bar, under the first and last block.
 */
const MONEY_ART: TalkPictures = {
  server: SERVER,
  mesh: MESH,
  tablet: { key: 'talks-w2-tablet', labels: [] },
  cantino: { key: 'talks-w2-cantino', labels: [] },
  agloe: {
    key: 'talks-w2-agloe',
    labels: [{ text: 'AGLOE', x: 52.5, y: 33, tone: 'ink', align: 'start' }],
  },
  datum: {
    key: 'talks-w2-datum',
    labels: [{ text: '32.649218', x: 50, y: 72, tone: 'ink', size: 'big' }],
  },
  tiles: { key: 'talks-w2-tiles', labels: [] },
  gateway: {
    key: 'talks-w2-gateway',
    labels: [{ text: '502', x: 50, y: 52, tone: 'ink', size: 'big' }],
  },
  osm: { key: 'talks-w2-osm', labels: [] },
  timechain: {
    key: 'talks-w2-timechain',
    labels: [
      { text: '0', x: 10, y: 50, tone: 'ink' },
      { text: 'now', x: 88.5, y: 50, tone: 'ink' },
    ],
  },
  nostr: { key: 'talks-w2-nostr', labels: [] },
  summary: { key: 'talks-w2-summary', labels: [] },
};

/**
 * Gigi's kick-off (batch 10): art id kickoff-<name> shows talks-kickoff-<name>. Two pictures
 * keep a blank field for a number, measured on the 512x384 pictures: the counter window of the
 * rule (x 22.7 to 77 %, y 26 to 43.5 %) and the empty top-left quarter of the rice.
 */
const KICKOFF_ART: TalkPictures = {
  'kickoff-title': { key: 'talks-kickoff-title', labels: [] },
  'kickoff-fish': { key: 'talks-kickoff-fish', labels: [] },
  'kickoff-language': { key: 'talks-kickoff-language', labels: [] },
  'kickoff-rule': {
    key: 'talks-kickoff-rule',
    labels: [{ text: '21 000 000', x: 49.8, y: 34.8, tone: 'ink', size: 'field' }],
  },
  'kickoff-rice': {
    key: 'talks-kickoff-rice',
    // 'big' from x 4 ends near x 48 %, inside the empty quarter; 'field' would run to x 60 %.
    labels: [{ text: '18 quintillion', x: 4, y: 20, tone: 'ink', align: 'start', size: 'big' }],
  },
  'kickoff-seal': { key: 'talks-kickoff-seal', labels: [] },
  'kickoff-time': { key: 'talks-kickoff-time', labels: [] },
  'kickoff-clock': { key: 'talks-kickoff-clock', labels: [] },
  'kickoff-where': { key: 'talks-kickoff-where', labels: [] },
  'kickoff-rabbit': { key: 'talks-kickoff-rabbit', labels: [] },
};

/** Painted slide pictures per talk. A talk without an entry shows its SVGs. */
export const SLIDE_ART: Readonly<Partial<Record<TalkId, TalkPictures>>> = {
  pitch: PITCH_ART,
  money: MONEY_ART,
  kickoff: KICKOFF_ART,
};

/** The painted picture of an art id in a talk, or null: the SVG stays. */
export function slideArt(talk: TalkId, id: ArtId): SlidePicture | null {
  return SLIDE_ART[talk]?.[id] ?? null;
}

const O = '#f7931a';
const K = '#15171c';
const G = '#d6d8dd';

const svg = (body: string): string =>
  `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" ` +
  `fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ` +
  `font-family="Inter, system-ui, sans-serif">${body}</svg>`;

const pin = (x: number, y: number, s: number, fill: string): string =>
  `<path d="M${x} ${y + 22 * s} C${x - 14 * s} ${y + 4 * s} ${x - 14 * s} ${y - 14 * s} ${x} ` +
  `${y - 14 * s} C${x + 14 * s} ${y - 14 * s} ${x + 14 * s} ${y + 4 * s} ${x} ${y + 22 * s}Z" ` +
  `fill="${fill}"/><circle cx="${x}" cy="${y - 3 * s}" r="${4.5 * s}" fill="#fff"/>`;

const laptop = (x: number, y: number): string =>
  `<rect x="${x - 14}" y="${y - 10}" width="28" height="18" rx="2" fill="${G}"/>` +
  `<path d="M${x - 18} ${y + 10}h36"/>`;

function grid(x: number, y: number, size: number, n: number, accent = -1): string {
  let out = '';
  const step = size / n;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const fill = i * n + j === accent ? O : G;
      out += `<rect x="${x + j * step}" y="${y + i * step}" width="${step}" height="${step}" fill="${fill}" stroke-width="1"/>`;
    }
  }
  return out;
}

/*
 * Gigi's kick-off: notebook sketches, the notes taken down the rabbit hole. Ink on ruled paper;
 * orange marks only what a hand holds (cards, key, hourglass, coin, grain, seal stone, copy,
 * thread).
 */
const PAPER = '#f4ecd9';
const INK = '#2a2b33';
const RULES = `${Array.from({ length: 8 }, (_, i) => `M0 ${24 + i * 16}h200`).join('')}M24 0v150`;
const n1 = (value: number): string => value.toFixed(1);

/** A notebook page: paper, rule lines and the margin, then the ink sketch. */
const sketch = (body: string): string =>
  `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" fill="none" ` +
  `stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ` +
  `font-family="'Segoe Print', 'Bradley Hand', cursive">` +
  `<rect width="200" height="150" fill="${PAPER}" stroke="none"/>` +
  `<path d="${RULES}" stroke="#d6c7a8" stroke-width="0.7"/>${body}</svg>`;

/** Handwriting on the page, centred on x. */
const scrawl = (x: number, y: number, size: number, text: string): string =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${INK}" stroke="none">${text}</text>`;

/**
 * A fist closed round the point x, y, its sleeve running off the bottom of the page. Draw the
 * held thing first: the fist covers its lower end.
 */
const fist = (x: number, y: number): string =>
  `<path d="M${x - 7} ${y + 14}L${x - 11} 150M${x + 7} ${y + 14}L${x + 11} 150M${x - 9} ${y + 24}q9 4 18 0"/>` +
  `<rect x="${x - 9}" y="${y}" width="18" height="15" rx="6" fill="${PAPER}"/>` +
  `<path d="M${x + 1} ${y + 5}h6M${x + 1} ${y + 10}h6M${x - 9} ${y + 6}q5-6 11-2" stroke-width="1.1"/>`;

/** An open book from above: spine at x, each page w wide and h tall below y, three lines each. */
const openBook = (x: number, y: number, w: number, h: number): string =>
  `<path d="M${x} ${y}q${-w / 2}-6 ${-w} 0v${h}q${w / 2}-6 ${w} 0q${w / 2}-6 ${w} 0v${-h}` +
  `q${-w / 2}-6 ${-w} 0v${h}" fill="${PAPER}"/><path d="${[10, 17, 24]
    .map((d) => `M${x - w + 5} ${y + d}h${w - 10}M${x + 5} ${y + d}h${w - 10}`)
    .join('')}" stroke-width="0.8"/>`;

/** A head and shoulders, from the front. */
const talker = (x: number, y: number): string =>
  `<circle cx="${x}" cy="${y}" r="8" fill="${PAPER}"/><path d="M${x - 13} ${y + 25}c0-9 5-14 13-14s13 5 13 14"/>`;

/** A speech bubble over a head, its tail pointing down-left, the same scribble in each. */
const bubble = (x: number, y: number): string =>
  `<path d="M${x - 5} ${y + 8}l-4 9 10-7" fill="${PAPER}"/>` +
  `<ellipse cx="${x}" cy="${y}" rx="14" ry="10" fill="${PAPER}"/>` +
  `<path d="M${x - 7} ${y}q2-4 4 0t4 0 4 0" stroke-width="1.2"/>`;

/** A banknote: paper with an oval portrait window. */
const note = (x: number, y: number): string =>
  `<rect x="${x - 12}" y="${y - 8}" width="24" height="16" rx="1" fill="${PAPER}"/>` +
  `<ellipse cx="${x}" cy="${y}" rx="4" ry="5" stroke-width="1"/>`;

/** A grey gentleman behind something: a grey head under a bowler hat. */
const bowler = (x: number, y: number): string =>
  `<circle cx="${x}" cy="${y + 5}" r="6" fill="#8f9198"/>` +
  `<path d="M${x - 12} ${y}h24M${x - 8} ${y}q0-13 8-13t8 13" fill="#8f9198"/>`;

const ART: Record<ArtId, string> = {
  // Twenty-one notes spiral down the rabbit hole; a hand keeps seven of them.
  'kickoff-title': sketch(
    `<ellipse cx="82" cy="66" rx="52" ry="34"/><ellipse cx="82" cy="68" rx="36" ry="23" stroke-width="1.2"/>` +
      `<ellipse cx="82" cy="70" rx="21" ry="12" stroke-width="1"/><ellipse cx="82" cy="71" rx="9" ry="5" fill="${INK}"/>` +
      `<g fill="${PAPER}" stroke-width="1">${Array.from({ length: 14 }, (_, i) => {
        const a = 0.4 + i * 0.6;
        const r = 48 - i * 2.9;
        const at = `${n1(82 + Math.cos(a) * r)} ${n1(67 + Math.sin(a) * r * 0.64)}`;
        return `<rect x="-4" y="-3" width="8" height="6" transform="translate(${at}) rotate(${Math.round(a * 57)})"/>`;
      }).join('')}</g>` +
      `<g fill="${O}" stroke-width="1">${Array.from(
        { length: 7 },
        (_, i) =>
          `<rect x="-5" y="-30" width="10" height="26" rx="1" transform="translate(162 106) rotate(${-33 + i * 11})"/>`,
      ).join('')}</g>${fist(162, 100)}`,
  ),
  // Everyone says the same word; the new word on the held card nobody repeats.
  'kickoff-language': sketch(
    talker(46, 112) + talker(84, 116) + talker(122, 112) +
      bubble(52, 82) + bubble(90, 84) + bubble(128, 80) +
      `<g transform="rotate(6 167 74)"><rect x="152" y="52" width="30" height="44" rx="2" fill="${O}"/>` +
      `<path d="M156 70q2-7 5 0t5 0 5 0 5 0M157 80h15" stroke-width="1.6"/></g>${fist(168, 92)}`,
  ),
  // A map with no pin to stick, a logbook with its copies, and the key in a hand.
  'kickoff-where': sketch(
    `<path d="M30 36l30-5 30 6 30-6v68l-30 6-30-6-30 5z" fill="${PAPER}"/><path d="M60 31v68M90 37v68" stroke-width="0.9"/>` +
      `<path d="M38 72c6-12 26-16 46-13s32 0 30 9-16 12-36 12-42 2-40-8z"/>` +
      `<path d="M70 50q0-9 8-9t8 8c0 6-8 6-8 13M78 70v.5" stroke-dasharray="2.5 3"/>` +
      openBook(160, 14, 24, 30) + openBook(154, 20, 24, 30) + openBook(148, 26, 24, 30) +
      `<path d="M158 94V70h4v24zM162 72h5v3h-5zM162 78h4v3h-4z" fill="${O}"/>` +
      `<circle cx="160" cy="100" r="7" fill="${O}"/>${fist(160, 100)}`,
  ),
  // The hourglass in a hand runs down while the printer feeds the grey gentlemen.
  'kickoff-time': sketch(
    `<path d="M48 36q12 18 12 28t-12 28h24q-12-18-12-28t12-28z" fill="${PAPER}"/>` +
      `<path d="M53 44h14q-3 9-7 13-4-4-7-13zM52 92q8-14 16 0z" fill="${O}"/><path d="M60 64v24" stroke="${O}"/>` +
      `<rect x="44" y="30" width="32" height="6" rx="2" fill="${O}"/><rect x="44" y="92" width="32" height="6" rx="2" fill="${O}"/>` +
      fist(60, 95) + bowler(124, 54) + bowler(146, 50) + bowler(168, 54) +
      // A time cigar, as the grey gentlemen smoke.
      `<path d="M173 56h9" stroke-width="2"/><path d="M184 53q3-4 0-8t0-8" stroke-width="1"/>` +
      `<rect x="106" y="58" width="76" height="40" rx="4" fill="${PAPER}"/><path d="M114 68h60"/><circle cx="170" cy="84" r="6"/>` +
      `<g transform="rotate(-14 100 112)">${note(100, 112)}</g><g transform="rotate(9 128 128)">${note(128, 128)}</g>`,
  ),
  // A scale that will not settle between a fish and a shoe; the coin in a hand ends the haggle.
  'kickoff-fish': sketch(
    `<path d="M60 132h40M80 132V44M74 44h12M36 54l88-10M36 54l-12 26M36 54l12 26M124 44l-12 26M124 44l12 26"/>` +
      `<path d="M22 80q14 9 28 0zM110 70q14 9 28 0z" fill="${PAPER}"/>` +
      `<path d="M28 75q9-8 18 0-9 8-18 0zM46 75l6-4v8z" fill="${PAPER}"/><circle cx="32" cy="74" r="0.8" fill="${INK}"/>` +
      `<path d="M113 68v-10q5 0 7 4h5l9 3q3 1 3 3z" fill="${PAPER}"/><path d="M121 62l1-3M124 62l1-3M18 46q-4 6 0 12M142 36q4 6 0 12" stroke-width="1"/>` +
      `<circle cx="168" cy="96" r="10" fill="${O}"/><circle cx="168" cy="96" r="6" stroke-width="1"/>${fist(168, 102)}`,
  ),
  // The printer is unplugged, the count stops at 21 million, and the held coin splits into sats.
  'kickoff-rule': sketch(
    [40, 54, 68, 82]
      .map(
        (x, i) =>
          `<rect x="${x - 5}" y="26" width="10" height="8" rx="2" fill="${PAPER}"/>` +
          `<path d="M${x} 26v-4M${x + 5} 30l5 ${i === 3 ? 5 : -6}M${x - 2} 30h.1M${x + 2} 30h.1"/>`,
      )
      .join('') +
      note(60, 52) +
      `<rect x="34" y="56" width="52" height="40" rx="4" fill="${PAPER}"/><path d="M42 66h36M86 90q12 0 12 14t-2 14"/>` +
      `<path d="M92 118h8v8h-8zM114 114h12v16h-12z" fill="${PAPER}"/><path d="M100 120h4M100 124h4M118 120v4M122 120v4" stroke-width="1"/>` +
      `<rect x="104" y="22" width="84" height="26" rx="3" fill="${PAPER}"/>${scrawl(146, 40, 12, '21 000 000')}` +
      `<circle cx="150" cy="84" r="13" fill="${O}"/><g fill="${INK}" stroke="none">${Array.from({ length: 25 }, (_, i) => [
        150 + ((i % 5) - 2) * 4.5,
        76 + Math.floor(i / 5) * 4,
      ])
        .filter(([x, y]) => Math.hypot(x - 150, y - 84) < 10)
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9"/>`)
        .join('')}</g>${fist(150, 92)}`,
  ),
  // One grain in a hand for square one; doubled square by square, the rice outgrows the board
  // and piles up over the king who agreed to it.
  'kickoff-rice': sketch(
    `<rect x="26" y="28" width="80" height="80" fill="${PAPER}"/><path d="${Array.from(
      { length: 64 },
      (_, i) => i,
    )
      .filter((i) => (Math.floor(i / 8) + (i % 8)) % 2 === 1)
      .map((i) => `M${26 + (i % 8) * 10} ${28 + Math.floor(i / 8) * 10}h10v10h-10z`)
      .join('')}" fill="#cbbd9e" stroke="none"/>` +
      // Squares two to four: 2, 4 and 8 grains; then heaps that spill over their squares.
      `<g fill="${INK}" stroke="none">${[1, 2, 3]
        .flatMap((k) => {
          const cols = k === 3 ? 4 : 2;
          return Array.from({ length: 2 ** k }, (_, j) => {
            const x = 31 + k * 10 + ((j % cols) - (cols - 1) / 2) * 2.2;
            const y = 103 + (Math.floor(j / cols) - (2 ** k / cols - 1) / 2) * 2.6;
            return `<circle cx="${n1(x)}" cy="${n1(y)}" r="0.9"/>`;
          });
        })
        .join('')}</g>` +
      [2, 3.5, 5.5, 9]
        .map((h, i) => `<path d="M${67 + i * 10} 107q4-${h * 2} 8 0z" fill="${PAPER}"/>`)
        .join('') +
      `<path d="M106 92q6-22 22-30m-6-1 6 1-2 6"/>` +
      `<path d="M112 132C128 118 142 40 158 34S188 118 198 132z" fill="${PAPER}"/>` +
      `<g class="tk-rice-answer">${scrawl(160, 22, 9, '18 quintillion')}</g>` +
      talker(184, 118) +
      `<path d="M177 110l1-7 3 4 3-5 3 5 3-4 1 7z" fill="${PAPER}"/>` +
      `<ellipse cx="31" cy="111" rx="3.5" ry="6.5" fill="${O}"/>${fist(31, 115)}`,
  ),
  // The die rolled the key; the stone in a hand says whose it is, the print shows the pattern.
  'kickoff-seal': sketch(
    `<path d="M14 40h10M10 48h12M16 56h8" stroke-width="1"/><g transform="rotate(-16 50 48)">` +
      `<path d="M36 38l8-8h26v26l-8 8M62 38l8-8" fill="${PAPER}"/><rect x="36" y="38" width="26" height="26" rx="3" fill="${PAPER}"/>` +
      `<g fill="${INK}" stroke="none"><circle cx="43" cy="45" r="2"/><circle cx="55" cy="45" r="2"/><circle cx="49" cy="51" r="2"/>` +
      `<circle cx="43" cy="57" r="2"/><circle cx="55" cy="57" r="2"/></g></g>` +
      `<rect x="34" y="96" width="46" height="30" rx="8"/><g fill="${INK}" stroke="none">${[...'110100101101011010']
        .map((bit, i) => (bit === '1' ? `<circle cx="${42 + (i % 6) * 6}" cy="${104 + Math.floor(i / 6) * 7}" r="1.8"/>` : ''))
        .join('')}</g>` +
      `<path d="M168 14l24 3-2 16-23-3z" fill="${PAPER}" stroke-width="1"/><path d="M172 21l15 2M172 26l11 1.5" stroke-width="0.8"/>` +
      `<path d="M114 84q2-18 34-20t34 16q0 12-32 14t-36-10z" fill="${O}"/>` +
      `<path d="M132 77h32M138 84h20" stroke-width="1"/>${fist(148, 90)}`,
  ),
  // A clock nobody owns: ten minutes a page, no eraser, a copy in every hand.
  'kickoff-clock': sketch(
    `<circle cx="54" cy="40" r="20" fill="${PAPER}"/><path d="M54 22v4M72 40h-4M54 58v-4M36 40h4M54 40v-12M54 40l11.3-6.5"/>` +
      `<path d="M54 25a15 15 0 0 1 13 7.5" stroke-dasharray="2 2.5" stroke-width="1"/>` +
      `<rect x="128" y="22" width="30" height="13" rx="2" fill="${PAPER}" transform="rotate(-14 143 28)"/>` +
      `<path d="M126 14l34 28M160 14l-34 28" stroke-width="2"/>` +
      openBook(106, 58, 30, 34) + openBook(100, 64, 30, 34) + openBook(94, 70, 30, 34) +
      `<rect x="156" y="70" width="22" height="30" rx="2" fill="${O}"/><path d="M160 70v30M164 80h10M164 86h10" stroke-width="1"/>` +
      fist(167, 98),
  ),
  // The thread in a hand runs over the table to the white rabbit at the gate, looking back.
  'kickoff-rabbit': sketch(
    `<path d="M36 100C50 50 120 44 140 62S160 104 170 104" stroke="${O}" stroke-width="2"/>` +
      `<path d="M70 92l12-10h60l-12 10z" fill="${PAPER}"/><path d="M74 92v14M126 92v14M140 84v14M112 82l-12 10M112 77l-12 10M112 77v5M100 87v5"/>` +
      `<path d="M156 110V56M192 110V56M156 56q18-20 36 0M152 110h44"/>` +
      `<circle cx="189" cy="98" r="3" fill="#fff"/><ellipse cx="178" cy="100" rx="11" ry="9" fill="#fff"/>` +
      `<path d="M164 84q-4-14 0-16 4 2 2 16M168 84q2-14 6-15 3 3-2 15" fill="#fff"/><circle cx="166" cy="90" r="6.5" fill="#fff"/>` +
      `<circle cx="164" cy="89" r="0.9" fill="${INK}" stroke="none"/><path d="M170 108h8" stroke-width="1"/>${fist(36, 100)}`,
  ),
  title: svg(
    `<circle cx="100" cy="80" r="50" fill="${G}" stroke="none"/>` +
      `<path d="M100 20v120M40 80h120" stroke-dasharray="3 4" stroke-width="1.2"/>${pin(100, 70, 2.2, O)}`,
  ),
  apps: svg(
    Array.from({ length: 12 }, (_, i) => {
      const x = 28 + (i % 4) * 38;
      const y = 22 + Math.floor(i / 4) * 38;
      const fill = i === 11 ? O : G;
      return `<rect x="${x}" y="${y}" width="28" height="28" rx="7" fill="${fill}"/>`;
    }).join('') + `<text x="151" y="128" font-size="12" font-weight="800" fill="${K}" stroke="none" text-anchor="middle">+1</text>`,
  ),
  server: svg(
    `<rect x="72" y="45" width="56" height="70" rx="4" fill="${G}"/>` +
      `<circle cx="100" cy="72" r="13"/><path d="M100 59v26M87 72h26" stroke-width="1.5"/>` +
      `<circle cx="84" cy="104" r="3" fill="${O}" stroke="none"/>` +
      `<path d="M20 20l45 30M180 20l-45 30M20 130l45-25M180 130l-45-25M100 5v32" stroke="${O}"/>`,
  ),
  tam: svg(
    `<circle cx="100" cy="78" r="62" fill="${G}"/><circle cx="100" cy="92" r="34" fill="#fff"/>` +
      `<circle cx="100" cy="112" r="5" fill="${O}" stroke="none"/>` +
      `<text x="100" y="30" font-size="10" text-anchor="middle" fill="${K}" stroke="none">TAM</text>` +
      `<text x="100" y="72" font-size="10" text-anchor="middle" fill="${K}" stroke="none">SAM</text>`,
  ),
  data: svg(
    grid(25, 35, 80, 4) +
      `<path d="M115 75h20" stroke="${O}"/><rect x="140" y="62" width="40" height="34" rx="4" fill="${O}" stroke="none"/>` +
      `<path d="M148 62v-10a12 12 0 0 1 24 0v10"/>`,
  ),
  revenue: svg(
    pin(45, 95, 1, G) + pin(75, 95, 1, G) + pin(150, 85, 2.2, O) +
      `<text x="150" y="86" font-size="14" font-weight="800" text-anchor="middle" fill="${K}" stroke="none">€</text>` +
      `<path d="M95 70l20 20M115 70l-20 20" stroke-width="2.5"/>${pin(105, 95, 1, '#fff')}`,
  ),
  pay: svg(
    `<rect x="20" y="30" width="160" height="100" rx="6" fill="${G}"/>${pin(100, 75, 2.4, O)}` +
      `<text x="100" y="140" font-size="11" font-weight="800" text-anchor="middle" fill="${K}" stroke="none">ALL OF IT</text>`,
  ),
  ask: svg(
    `<rect x="30" y="30" width="140" height="22" fill="${K}" stroke="none"/>` +
      `<rect x="30" y="62" width="84" height="22" fill="${G}"/>` +
      `<rect x="30" y="94" width="56" height="22" fill="${O}" stroke="none"/>` +
      `<text x="122" y="78" font-size="10" fill="${K}" stroke="none">30 % backup</text>` +
      `<text x="94" y="110" font-size="10" fill="${K}" stroke="none">20 % fan</text>` +
      `<text x="36" y="45" font-size="10" fill="#fff" stroke="none">50 % server</text>`,
  ),
  crash: svg(
    `<rect x="45" y="20" width="110" height="110" fill="${K}"/>` +
      `<path d="M45 75h110M100 20v110" stroke="#555" stroke-width="1"/>` +
      `<circle cx="100" cy="75" r="4" fill="${O}" stroke="none"/>` +
      `<text x="106" y="70" font-size="9" fill="#ccc" stroke="none">0, 0</text>`,
  ),
  mesh: svg(
    `<path d="M45 40L155 40L155 115L45 115Z M45 40L155 115M155 40L45 115" stroke="${O}" stroke-width="1.6"/>` +
      laptop(45, 40) + laptop(155, 40) + laptop(45, 115) + laptop(155, 115),
  ),
  tablet: svg(
    `<rect x="40" y="20" width="120" height="110" rx="14" fill="#cdb79a" stroke="#6b5640"/>` +
      `<path d="M55 45h65M55 65h65M55 85h65M55 105h65M125 35v80" stroke="#6b5640" stroke-width="1.5"/>` +
      `<path d="M132 50l8 8M140 50l-8 8" stroke="${O}" stroke-width="2.5"/>`,
  ),
  cantino: svg(
    `<ellipse cx="100" cy="75" rx="88" ry="55" fill="${G}"/>` +
      `<path d="M40 50c15-10 25 5 35-5s20 20 15 35-25 10-30 25M120 40c10 15 30 0 40 20s-20 35-30 30" stroke-width="1.5"/>` +
      `<path d="M30 75h140M100 22v106" stroke-width="0.8" stroke-dasharray="2 3"/>` +
      `<circle cx="111" cy="60" r="7" stroke="${O}" stroke-width="2.5"/>`,
  ),
  agloe: svg(
    `<path d="M10 120C60 100 80 60 190 40M30 20c20 40 60 70 150 110M100 140V10" stroke="${G}" stroke-width="6"/>` +
      `<circle cx="112" cy="68" r="3.5" fill="${O}" stroke="none"/>` +
      `<text x="119" y="64" font-size="10" font-weight="700" fill="${K}" stroke="none">AGLOE</text>`,
  ),
  datum: svg(
    `<rect x="15" y="62" width="170" height="28" fill="${G}"/>` +
      Array.from({ length: 18 }, (_, i) => `<path d="M${22 + i * 9.5} 62v${i % 5 === 0 ? 14 : 7}" stroke-width="1"/>`).join('') +
      `<text x="100" y="115" font-size="12" text-anchor="middle" fill="${K}" stroke="none">32.649<tspan fill="${O}" font-weight="800">218</tspan></text>` +
      `<path d="M150 40l20 0M164 34l6 6-6 6" stroke="${O}"/>`,
  ),
  tiles: svg(grid(15, 55, 40, 1) + grid(75, 45, 50, 2) + grid(140, 35, 60, 4, 6)),
  gateway: svg(
    `<rect x="20" y="25" width="160" height="100" rx="4" fill="#9a9ca1"/>` +
      `<text x="100" y="85" font-size="34" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">502</text>` +
      `<rect x="40" y="105" width="48" height="6" fill="${O}" stroke="none"/><rect x="40" y="105" width="120" height="6" stroke-width="1"/>`,
  ),
  osm: svg(
    `<path d="M20 130h30v-20h30v-20h30v-20h30v-20h30" stroke-width="2.5"/>` +
      `<path d="M20 130h30v-20h30v-20h30v-20h30v-20h30" stroke="${O}" stroke-width="1" stroke-dasharray="2 4" transform="translate(0 -8)"/>` +
      `<rect x="150" y="104" width="24" height="6" fill="${G}"/><rect x="40" y="62" width="24" height="6" fill="${G}"/>`,
  ),
  timechain: svg(
    Array.from({ length: 6 }, (_, i) => {
      const fill = i === 0 ? O : G;
      return `<rect x="${12 + i * 30}" y="58" width="22" height="22" fill="${fill}"/><path d="M${34 + i * 30} 69h8"/>`;
    }).join('') +
      `<text x="23" y="98" font-size="10" text-anchor="middle" fill="${K}" stroke="none">0</text>` +
      `<text x="170" y="98" font-size="10" text-anchor="middle" fill="${K}" stroke="none">now</text>`,
  ),
  nostr: svg(
    `<path d="M30 40L80 30L130 55L175 35M80 30L70 90L130 55L150 115M30 40L70 90L35 125M70 90L150 115M175 35L150 115" stroke-width="1.3"/>` +
      [
        [30, 40],
        [80, 30],
        [130, 55],
        [175, 35],
        [70, 90],
        [150, 115],
        [35, 125],
      ]
        .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" fill="${i === 2 ? O : G}"/>`)
        .join(''),
  ),
  summary: svg(
    `<ellipse cx="45" cy="45" rx="30" ry="20" fill="${G}"/>` +
      `<rect x="85" y="35" width="14" height="14" fill="${G}"/><rect x="103" y="35" width="14" height="14" fill="${G}"/>` +
      `<circle cx="150" cy="40" r="6" fill="${G}"/><circle cx="175" cy="55" r="6" fill="${G}"/><path d="M150 40l25 15"/>` +
      `<path d="M70 80l60 55M130 80l-60 55" stroke="${O}" stroke-width="9"/>`,
  ),
};

/** The SVG markup of an art id. */
export function artSvg(id: ArtId): string {
  return ART[id];
}

/** Every art id with markup, for tests. */
export const ART_IDS = Object.keys(ART) as ArtId[];
