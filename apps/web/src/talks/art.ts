/**
 * Slide art: small inline SVGs in a clean pitch-deck style (black line, grey fill, one orange
 * accent). Not comic: the comic look belongs to the intro office only (CLAUDE.md, 2026-11-26).
 * The pitch's ten pictures (batch 2) and the W2 talk's ten (batch 3) replace their SVG once
 * loaded; the SVG stays the fallback. Pictures carry no words: SLIDE_ART sets them in HTML.
 */
import type { Art2dKey } from '../art2d';
import type { ArtId } from './mapsky.data';

/** A word the game sets over a slide picture: centre (or left edge) at x, y in % of it. */
export interface SlideLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** ink on light ground, light on the black crash screen. */
  readonly tone: 'ink' | 'light';
  /** start: the label begins at x instead of being centred on it. */
  readonly align?: 'start';
  /** big: a sign in a pin or on a tile; small: a long caption line. */
  readonly size?: 'big' | 'small';
}

/** A painted slide picture (4:3, 512x384) and the words that used to be in its SVG. */
export interface SlidePicture {
  readonly key: Art2dKey;
  readonly labels: readonly SlideLabel[];
}

/**
 * The painted pictures of Mapsky's W1 pitch. server and mesh also show in the W2 talk. Label
 * points are measured on the 512x384 pictures: the orange app tile, the TAM and SAM rings, the
 * hole of the revenue pin, the dot at the origin, the empty band under the card and the chart.
 */
export const SLIDE_ART: Readonly<Partial<Record<ArtId, SlidePicture>>> = {
  title: { key: 'talks-w1-title', labels: [] },
  apps: {
    key: 'talks-w1-apps',
    labels: [{ text: '+1', x: 49.8, y: 36.2, tone: 'ink', size: 'big' }],
  },
  server: { key: 'talks-w1-server', labels: [] },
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
  mesh: { key: 'talks-w1-mesh', labels: [] },
  // "X Marks the Money" (W2). Points measured on the 512x384 pictures: the fake town dot, the
  // free band under the ruler, the screen under the stuck bar, under the first and last block.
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

const ART: Record<ArtId, string> = {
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
