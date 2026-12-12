/**
 * The zine "PEOPLE WHO DIDN'T ASK" (INTRO.md, shot `zine`): seven photocopied pages, read at the
 * gate before take-off and again later in the viewer. Ink drawings in SVG (objects and people
 * with paper bags, never a face, a logo or a company name), toner grain, a staple, orange
 * highlighter, purple as a second ink only from the Nostr page (Z5) on. Every word is live text
 * from lines.ts set over the drawing in its coordinates, never baked into it, so Felix edits
 * words only there.
 */
import './pages.css';
import { type Art2dKey, cssUrl, withArt2d } from '../../art2d';
import { SENDER_SEED, sealGlyph, sealSvg } from '../engine/glyph';
import { lineCredit, lineText, lineYields } from '../script/text';

/** Ids of the zine pages read at the gate, in order. */
export const ZINE_PAGES = ['z0', 'z1', 'z2', 'z3', 'z4', 'z5', 'z6'] as const;

/** One page id. */
export type ZinePageId = (typeof ZINE_PAGES)[number];

/** Size of the drawing of a page; words are placed in these coordinates too. */
export const ZINE_ART = { width: 400, height: 280 } as const;

/**
 * The painted page of each id (ORDERS-b4.md Z): paper, staple and ink drawing in one 3:2
 * picture whose drawing box matches ZINE_ART. The words stay live text over it.
 */
export const ZINE_PAGE_ART: Readonly<Record<ZinePageId, Art2dKey>> = {
  z0: 'zine-z0',
  z1: 'zine-z1',
  z2: 'zine-z2',
  z3: 'zine-z3',
  z4: 'zine-z4',
  z5: 'zine-z5',
  z6: 'zine-z6',
};

/**
 * Width over height of the sheet (pages.css `.zn-sheet`): one aspect at the gate and in the
 * viewer, so a painted page lines up with its words wherever it is read.
 */
export const ZINE_SHEET_ASPECT = 3 / 2;

/** Ink, paper and the two highlight colours of the zine (INTRO.md section 6.2). */
const INK = '#1a1a1a';
const PAPER = '#f2efe6';
const ORANGE = '#f7931a';
const PURPLE = '#7a3ee0';

/**
 * Lines of each page: `timed` appear with their cue in the intro (all at once in the viewer),
 * `glance` stand on the page from the start (signs, small print, margin notes). Lettered
 * balloons (the pumpkin) are not listed here: the lettering draws them.
 */
export const ZINE_LINES: Readonly<
  Record<ZinePageId, { timed: readonly string[]; glance: readonly string[] }>
> = {
  z0: { timed: ['zine.z0.title'], glance: ['zine.z0.sub'] },
  z1: { timed: ['zine.z1.text', 'zine.z1.stamp'], glance: ['zine.z1.margin'] },
  z2: { timed: ['zine.z2.text', 'zine.z2.door'], glance: [] },
  z3: { timed: ['zine.z3.text', 'zine.z3.boats'], glance: ['zine.z3.doors'] },
  z4: { timed: ['zine.z4.text', 'zine.z4.answer'], glance: ['zine.z4.margin'] },
  z5: { timed: ['zine.z5.text', 'zine.z5.rule'], glance: ['zine.z5.colours', 'zine.z5.small'] },
  z6: { timed: ['zine.z6.text', 'zine.z6.stamp'], glance: ['zine.z6.margin'] },
};

/** True if a page may use the purple second ink (the Nostr page and after). */
export function usesPurple(id: ZinePageId): boolean {
  return ZINE_PAGES.indexOf(id) >= ZINE_PAGES.indexOf('z5');
}

/** Point in a drawing, as text for a path. */
function pt(x: number, y: number): string {
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}

/** A person seen from behind with a paper bag over the head: no face at all. */
function bagPerson(x: number, y: number, s: number): string {
  const p = (dx: number, dy: number): string => pt(x + dx * s, y + dy * s);
  return (
    `<path d="M${p(-22, 70)}Q${p(-24, 30)} ${p(0, 26)}Q${p(24, 30)} ${p(22, 70)}Z" ` +
    `fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M${p(-16, 26)}L${p(-13, -8)}L${p(13, -8)}L${p(16, 26)}Z" fill="#d9c9a8" ` +
    `stroke="${INK}" stroke-width="3"/>` +
    `<path d="M${p(-13, -8)}L${p(-8, -2)}L${p(0, -8)}L${p(8, -2)}L${p(13, -8)}" fill="none" ` +
    `stroke="${INK}" stroke-width="2"/>` +
    `<path d="M${p(-12, 14)}L${p(12, 12)}" stroke="${INK}" stroke-width="1.5" opacity=".5"/>`
  );
}

/** A clunky 1990s computer: a box monitor with a glowing screen and a keyboard. */
function crt(x: number, y: number): string {
  return (
    `<rect x="${x}" y="${y}" width="58" height="46" rx="5" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="3"/>' +
    `<rect x="${x + 7}" y="${y + 6}" width="44" height="30" rx="3" fill="${INK}"/>` +
    `<path d="M${x + 12} ${y + 14}h20M${x + 12} ${y + 21}h28M${x + 12} ${y + 28}h14" ` +
    `stroke="${PAPER}" stroke-width="2"/>` +
    `<rect x="${x + 4}" y="${y + 52}" width="52" height="9" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="2.5"/>'
  );
}

/** A small boat; one of them flies an orange flag (no skull). */
function boat(x: number, y: number, flag: boolean): string {
  const sail = flag
    ? `<path d="M${x} ${y - 16}l13 4-13 4z" fill="${ORANGE}" stroke="${INK}" stroke-width="1.5"/>`
    : `<path d="M${x} ${y - 15}l8 11h-8z" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>`;
  return (
    `<path d="M${x - 12} ${y}h24l-5 7h-14z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M${x} ${y}v-16" stroke="${INK}" stroke-width="2"/>${sail}`
  );
}

/** A small purple ostrich, our own drawing: the community's mascot animal, no logo. */
function ostrich(x: number, y: number, s = 1): string {
  const p = (dx: number, dy: number): string => pt(x + dx * s, y + dy * s);
  return (
    `<ellipse cx="${x}" cy="${y}" rx="${16 * s}" ry="${11 * s}" fill="${PURPLE}" ` +
    `stroke="${INK}" stroke-width="2"/>` +
    `<path d="M${p(10, -4)}Q${p(20, -20)} ${p(14, -34)}" fill="none" stroke="${INK}" ` +
    `stroke-width="${3 * s}"/>` +
    `<circle cx="${x + 15 * s}" cy="${y - 36 * s}" r="${4 * s}" fill="${PURPLE}" ` +
    `stroke="${INK}" stroke-width="1.6"/>` +
    `<path d="M${p(18, -36)}l${6 * s} 1.5" stroke="${ORANGE}" stroke-width="2"/>` +
    `<path d="M${p(-4, 10)}l-3 18M${p(4, 10)}l3 18" stroke="${INK}" stroke-width="2"/>`
  );
}

/** A noticeboard with the sealed note pinned to it (Z5). */
function noticeboard(x: number, y: number, r: number): string {
  return (
    `<g transform="rotate(${r} ${x + 46} ${y + 42})">` +
    `<rect x="${x}" y="${y}" width="92" height="84" fill="#c9a777" stroke="${INK}" ` +
    'stroke-width="3"/>' +
    `<rect x="${x + 20}" y="${y + 10}" width="52" height="64" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="2"/>' +
    `<circle cx="${x + 46}" cy="${y + 34}" r="13" fill="none" stroke="${ORANGE}" ` +
    'stroke-width="3"/>' +
    `<path d="M${x + 28} ${y + 56}h36M${x + 28} ${y + 64}h24" stroke="${PURPLE}" ` +
    'stroke-width="2.5"/>' +
    `<circle cx="${x + 46}" cy="${y + 14}" r="4" fill="${PURPLE}"/></g>`
  );
}

/** Ink drawing of each page, in ZINE_ART coordinates. */
const ART: Readonly<Record<ZinePageId, () => string>> = {
  z0: () =>
    // Cover: a stencil frame and rays of highlighter; the sealed sticker sits on top (DOM).
    `<rect x="16" y="14" width="368" height="252" fill="none" stroke="${INK}" ` +
    'stroke-width="6" stroke-dasharray="22 10"/>' +
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return `<path d="M200 140L${pt(200 + Math.cos(a) * 230, 140 + Math.sin(a) * 230)}" ` +
        `stroke="${ORANGE}" stroke-width="14" opacity=".28"/>`;
    }).join(''),
  z1: () =>
    // People with paper bags on their heads at clunky computers, seen from behind.
    `<path d="M10 246H390" stroke="${INK}" stroke-width="4"/>` +
    [30, 150, 270].map((x) => crt(x + 44, 150) + bagPerson(x + 28, 128, 1.05)).join(''),
  z2: () =>
    // A typed sheet on a cork board; a closed bathroom door with a little heart.
    `<rect x="18" y="20" width="196" height="186" fill="#c9a777" stroke="${INK}" ` +
    'stroke-width="4"/>' +
    Array.from({ length: 34 }, (_, i) =>
      `<circle cx="${30 + ((i * 37) % 180)}" cy="${32 + ((i * 53) % 166)}" r="1.6" ` +
      `fill="${INK}" opacity=".35"/>`,
    ).join('') +
    `<g transform="rotate(-3 116 113)"><rect x="52" y="34" width="128" height="160" ` +
    `fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
    Array.from({ length: 9 }, (_, i) =>
      `<path d="M66 ${58 + i * 14}h${i % 4 === 3 ? 56 : 98}" stroke="${INK}" ` +
      'stroke-width="2.4" opacity=".75"/>',
    ).join('') +
    '</g>' +
    `<circle cx="116" cy="40" r="6" fill="${ORANGE}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="256" y="20" width="118" height="186" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="4"/>' +
    `<rect x="270" y="34" width="90" height="66" fill="none" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="270" y="112" width="90" height="80" fill="none" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M315 58c-6-10-20-4-14 8l14 14 14-14c6-12-8-18-14-8z" fill="${INK}"/>` +
    `<circle cx="358" cy="122" r="6" fill="${INK}"/>`,
  z3: () =>
    // Three closed shop doors (their signs are words, DOM); an island, one bridge with its
    // barrier down, and a sea of small boats, one with an orange flag.
    [26, 150, 274]
      .map((x) =>
        `<rect x="${x}" y="8" width="100" height="112" fill="${PAPER}" stroke="${INK}" ` +
        'stroke-width="3.5"/>' +
        `<path d="M${x} 24h100" stroke="${INK}" stroke-width="3"/>` +
        `<rect x="${x + 22}" y="34" width="56" height="74" fill="none" stroke="${INK}" ` +
        'stroke-width="2"/>',
      )
      .join('') +
    `<path d="M0 208q50-10 100 0t100 0 100 0 100 0" fill="none" stroke="${INK}" ` +
    'stroke-width="2" opacity=".6"/>' +
    `<path d="M14 270q40-46 96-40 34 4 42 34z" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M150 244h76" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M156 244v14M220 244v14" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M228 234l32 12" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M234 236l6 2M244 240l6 2M254 243l6 2" stroke="${ORANGE}" stroke-width="5"/>` +
    (
      [
        [290, 222, false],
        [322, 238, true],
        [354, 220, false],
        [378, 246, false],
        [300, 262, false],
        [344, 268, false],
        [268, 252, false],
      ] as const
    )
      .map(([x, y, flag]) => boat(x, y, flag))
      .join(''),
  z4: () =>
    // A grinning pumpkin; nine stapled sheets on a doormat, signed with a question mark.
    `<ellipse cx="104" cy="150" rx="78" ry="64" fill="${ORANGE}" stroke="${INK}" ` +
    'stroke-width="4"/>' +
    `<path d="M70 96q-6 56 4 116M138 96q6 56-4 116M104 88v126" fill="none" stroke="${INK}" ` +
    'stroke-width="2.5" opacity=".6"/>' +
    `<path d="M98 88q2-22 16-26" fill="none" stroke="${INK}" stroke-width="6"/>` +
    `<path d="M62 132l18-16 14 18zM116 134l14-18 18 16z" fill="${INK}"/>` +
    `<path d="M58 168q46 40 92 0l-10 6-8-8-10 10-10-10-10 10-10-10-10 10-8-8z" fill="${INK}"/>` +
    `<path d="M222 206h170v18H222z" fill="#8a7a5c" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M230 215h154" stroke="${INK}" stroke-width="2" stroke-dasharray="4 5"/>` +
    Array.from({ length: 9 }, (_, i) =>
      `<rect x="${246 + i * 3}" y="${48 + i * 3}" width="112" height="140" fill="${PAPER}" ` +
      `stroke="${INK}" stroke-width="2"/>`,
    ).join('') +
    Array.from({ length: 8 }, (_, i) =>
      `<path d="M284 ${90 + i * 11}h${i % 3 === 2 ? 48 : 78}" stroke="${INK}" ` +
      'stroke-width="2" opacity=".7"/>',
    ).join('') +
    `<path d="M296 64l8 6M306 64l-2 8" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M338 172q2-12 10-12t8 8q0 6-8 10v8M348 194v2" fill="none" stroke="${INK}" ` +
    'stroke-width="4" stroke-linecap="round"/>',
  z5: () =>
    // The same sealed note on the noticeboards of many cafés; purple, the second ink.
    noticeboard(24, 14, -4) +
    noticeboard(154, 6, 3) +
    noticeboard(282, 18, -2) +
    noticeboard(60, 126, 2) +
    noticeboard(194, 120, -3) +
    noticeboard(306, 128, 4),
  z6: () =>
    // A flag of a key and a pencil, a sticker collage, an "under construction" stripe.
    `<path d="M50 262V36" stroke="${INK}" stroke-width="6"/>` +
    `<path d="M44 36l6-22 6 22z" fill="${ORANGE}" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M50 42h118l-20 34 20 34H50z" fill="${PAPER}" stroke="${INK}" stroke-width="3.5"/>` +
    `<circle cx="84" cy="76" r="15" fill="none" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M99 76h44M124 76v11M136 76v9" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M66 100l64-12" stroke="${INK}" stroke-width="6"/>` +
    `<path d="M130 88l12-3-9 9z" fill="${INK}"/>` +
    `<circle cx="236" cy="96" r="26" fill="${ORANGE}" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="280" y="72" width="64" height="42" rx="8" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="3" transform="rotate(8 312 93)"/>' +
    `<path d="M292 92h40" stroke="${INK}" stroke-width="3" transform="rotate(8 312 93)"/>` +
    ostrich(374, 104, 0.85) +
    `<rect x="96" y="214" width="296" height="30" fill="#f4d23c" stroke="${INK}" ` +
    'stroke-width="3"/>' +
    Array.from({ length: 10 }, (_, i) =>
      `<path d="M${104 + i * 29} 244l18-30h11l-18 30z" fill="${INK}"/>`,
    ).join(''),
};

/** A text slot in drawing coordinates: [x, y, width]; y may sit above the drawing. */
type Slot = readonly [number, number, number];

/** Where the words of every page sit, in ZINE_ART coordinates. */
const SLOTS: Readonly<Record<string, Slot>> = {
  'zine.z0.title': [40, 58, 320],
  'zine.z0.sub': [90, 232, 220],
  'zine.z1.text': [16, -30, 300],
  // High enough that the motto and its credit clear the bag heads below.
  'zine.z1.stamp': [236, 8, 150],
  'zine.z1.margin': [300, 252, 96],
  'zine.z2.text': [16, -30, 330],
  'zine.z2.door': [222, 214, 172],
  'zine.z3.text': [16, -30, 320],
  'zine.z3.boats': [178, 140, 210],
  'zine.z4.text': [16, -30, 320],
  'zine.z4.answer': [196, 230, 200],
  'zine.z4.margin': [236, 16, 150],
  'zine.z5.text': [16, -30, 320],
  'zine.z5.rule': [16, 226, 300],
  'zine.z5.colours': [330, 217, 84],
  'zine.z5.small': [210, 262, 186],
  'zine.z6.text': [176, 146, 216],
  'zine.z6.stamp': [212, 4, 170],
  'zine.z6.margin': [236, 250, 160],
};

/** Centre x of the three shop doors of Z3, under which their signs hang, and the sign row. */
const DOOR_SIGNS = { x: [76, 200, 324], y: 112 } as const;

/** Classes of the words: titles in stencil, stamps in sound-word lettering, notes by hand. */
function wordClass(key: string): string {
  if (key === 'zine.z0.title') return 'zn-word zn-title';
  if (key === 'zine.z1.stamp' || key === 'zine.z6.stamp') return 'zn-word zn-stamp';
  if (key.endsWith('.margin') || key === 'zine.z5.colours') return 'zn-word zn-margin';
  if (key === 'zine.z5.small' || key === 'zine.z0.sub') return 'zn-word zn-small';
  if (key === 'zine.z5.text' || key === 'zine.z5.rule') return 'zn-word zn-purple-rule';
  return 'zn-word';
}

/** Place an element at drawing coordinates, in percent of the drawing box. */
function placeAt(node: HTMLElement, x: number, y: number, width?: number): void {
  node.style.left = `${((x / ZINE_ART.width) * 100).toFixed(2)}%`;
  node.style.top = `${((y / ZINE_ART.height) * 100).toFixed(2)}%`;
  if (width !== undefined) node.style.width = `${((width / ZINE_ART.width) * 100).toFixed(2)}%`;
}

/** One page of the zine. */
export interface ZinePage {
  readonly id: ZinePageId;
  readonly element: HTMLElement;
  /** Show the timed lines whose cue is on screen; null shows all (the viewer). */
  update(visible: ReadonlySet<string> | null): void;
  /** Centre of a drawn prop in page pixels (PUMPKIN), for balloon tails. */
  anchor(id: string): { x: number; y: number; r: number } | null;
}

/**
 * Build a page; `thumb` adds the neighbour's thumb on the page edge and `hint` the small line
 * that says how to turn (both when read at the gate).
 */
export function createZinePage(
  id: ZinePageId,
  options: { thumb?: boolean; hint?: boolean } = {},
): ZinePage {
  const element = document.createElement('div');
  element.className = `zn-page zn-${id}`;
  element.classList.toggle('zn-purple', usesPurple(id));
  // The sheet keeps 3:2 in any panel (letterboxed on paper), so the painted page and the words
  // always share one drawing box.
  const sheet = document.createElement('div');
  sheet.className = 'zn-sheet';
  element.append(sheet);
  const staple = document.createElement('div');
  staple.className = 'zn-staple';
  sheet.append(staple);
  // The drawing box keeps the drawing's aspect, so words and drawing always line up.
  const art = document.createElement('div');
  art.className = 'zn-art';
  art.innerHTML =
    `<svg viewBox="0 0 ${ZINE_ART.width} ${ZINE_ART.height}" aria-hidden="true">` +
    `${ART[id]()}</svg>`;
  sheet.append(art);
  // The painted page replaces the ink drawing, the staple and the ostrich once it has loaded;
  // until then, and when it fails, the code drawing stays.
  void withArt2d(ZINE_PAGE_ART[id], (url) => {
    sheet.style.setProperty('--zn-art', cssUrl(url));
    element.classList.add('zn-painted');
  });
  if (id === 'z0') {
    const seal = document.createElement('div');
    seal.className = 'zn-sticker';
    placeAt(seal, 286, 136, 64);
    seal.innerHTML = sealSvg(sealGlyph(SENDER_SEED));
    art.append(seal);
  }
  if (id === 'z5') {
    const mascot = document.createElement('div');
    mascot.className = 'zn-ostrich';
    mascot.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true">${ostrich(26, 34, 0.9)}</svg>`;
    sheet.append(mascot);
  }
  if (options.thumb) {
    const thumb = document.createElement('div');
    thumb.className = 'zn-thumb';
    thumb.innerHTML =
      '<svg viewBox="0 0 80 60" aria-hidden="true">' +
      `<path d="M0 60V30q0-10 14-12l22-2q14 0 14 12v32z" fill="${ORANGE}" stroke="${INK}" ` +
      'stroke-width="3"/>' +
      `<path d="M30 20q0-16 14-18 14-1 16 12l2 18q0 8-10 8H34z" fill="#e0b48c" ` +
      `stroke="${INK}" stroke-width="3"/>` +
      `<path d="M44 6q8 0 9 8" fill="none" stroke="${INK}" stroke-width="2"/></svg>`;
    sheet.append(thumb);
  }
  if (options.hint) {
    const hint = document.createElement('div');
    hint.className = 'zn-hint';
    hint.textContent = lineText('ui.zine.hint');
    sheet.append(hint);
  }
  const words = new Map<string, HTMLElement>();
  const { timed, glance } = ZINE_LINES[id];
  for (const key of [...timed, ...glance]) {
    if (lineYields(key)) continue;
    if (key === 'zine.z3.doors') {
      // One line in lines.ts, one sign per door: split at its dots.
      const parts = lineText(key).split(' · ');
      parts.forEach((part, i) => {
        const sign = document.createElement('div');
        sign.className = 'zn-word zn-door';
        sign.textContent = part;
        placeAt(sign, DOOR_SIGNS.x[Math.min(i, DOOR_SIGNS.x.length - 1)] ?? 200, DOOR_SIGNS.y);
        art.append(sign);
      });
      continue;
    }
    const word = document.createElement('div');
    word.className = wordClass(key);
    const [x, y, width] = SLOTS[key] ?? [16, 16, 300];
    placeAt(word, x, y, width);
    word.textContent = lineText(key);
    // A filled quote slot (the manifesto) brings its source line along.
    const credit = lineCredit(key);
    if (credit) {
      const source = document.createElement('span');
      source.className = 'zn-credit';
      source.textContent = credit;
      word.append(source);
    }
    art.append(word);
    words.set(key, word);
  }
  return {
    id,
    element,
    update(visible): void {
      for (const key of timed) {
        const word = words.get(key);
        if (!word) continue;
        const on = visible === null || visible.has(key);
        if (word.classList.contains('zn-off') === on) word.classList.toggle('zn-off', !on);
      }
    },
    anchor(name): { x: number; y: number; r: number } | null {
      if (name !== 'PUMPKIN' || id !== 'z4') return null;
      // The drawing box is centred by a transform: measure it on screen, not by offsets.
      const box = art.getBoundingClientRect();
      const page = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return null;
      // The pumpkin's centre (104, 150) and radius in the drawing, in page pixels.
      const k = box.width / ZINE_ART.width;
      return { x: box.left - page.left + 104 * k, y: box.top - page.top + 150 * k, r: 50 * k };
    },
  };
}
