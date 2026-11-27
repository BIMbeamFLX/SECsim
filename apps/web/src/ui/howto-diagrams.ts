/**
 * The tiny animated picture of each how-to card: the core idea of the game in one loop, drawn
 * as inline SVG in the HUD palette. Labels come from howto.data.ts. A part with data-at="s"
 * turns on (class is-on) that many seconds into the loop (howto.ts plays it); moves are CSS
 * animations under .is-run (howto.css). With reduced motion the picture shows its end state.
 */
import type { DiagramId } from './howto.data';

const W = 240;
const H = 112;

/** Escape a label for SVG text. */
function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** An antenna: a mast with a head, standing on (x, y). */
function antenna(x: number, y: number, h = 22): string {
  return (
    `<path class="hd-ink" d="M${x} ${y}V${y - h}M${x - 6} ${y}h12"/>` +
    `<circle class="hd-orange-fill" cx="${x}" cy="${y - h - 3}" r="4"/>` +
    `<path class="hd-ink hd-thin" d="M${x - 9} ${y - h - 10}a12 12 0 0 1 18 0"/>`
  );
}

/** A label on a small sign: orange text on ink for the good, paper on red for the bad. */
function sign(x: number, y: number, text: string, kind: 'good' | 'bad', delay: number): string {
  const w = Math.max(text.length * 6.2 + 12, 30);
  return (
    `<g class="hd-pop" data-at="${delay}">` +
    `<rect class="${kind === 'good' ? 'hd-sign-good' : 'hd-sign-bad'}" x="${x - w / 2}" y="${y - 10}" ` +
    `width="${w}" height="16" rx="3"/>` +
    `<text class="hd-label${kind === 'good' ? '' : ' is-on-red'}" x="${x}" y="${y + 2}">${esc(text)}</text></g>`
  );
}

function mesh(l: Readonly<Record<string, string>>): string {
  const ground = 96;
  return (
    `<path class="hd-ground" d="M6 ${ground}H124q32 -78 64 0H234"/>` +
    antenna(34, ground) +
    antenna(104, ground) +
    antenna(212, ground) +
    // A sees B: the string draws orange.
    `<path class="hd-draw hd-good" pathLength="1" d="M34 ${ground - 25}L104 ${ground - 25}" data-at="0.2"/>` +
    sign(69, ground - 38, l.see ?? '', 'good', 1.1) +
    // B towards C: red, and it stops at the hill.
    `<path class="hd-draw hd-bad" pathLength="1" d="M104 ${ground - 25}L136 ${ground - 25}" data-at="1.8"/>` +
    `<circle class="hd-pop hd-bad-fill" cx="136" cy="${ground - 25}" r="4" data-at="2.4"/>` +
    sign(156, ground - 50, l.block ?? '', 'bad', 2.5)
  );
}

function pingpong(l: Readonly<Record<string, string>>): string {
  return (
    '<rect class="hd-table" x="70" y="8" width="100" height="96" rx="3"/>' +
    '<path class="hd-ink hd-thin" d="M70 56H170M120 8V104"/>' +
    '<rect class="hd-paddle" x="96" y="96" width="30" height="7" rx="3"/>' +
    '<rect class="hd-paddle is-pablo" x="104" y="9" width="30" height="7" rx="3"/>' +
    '<path class="hd-draw hd-good hd-dash" pathLength="1" d="M124 95L162 18" data-at="0.4"/>' +
    '<circle class="hd-ball hd-move-ping" r="4" cx="0" cy="0"/>' +
    `<text class="hd-label is-dim" x="40" y="104">${esc(l.you ?? '')}</text>` +
    `<text class="hd-label is-dim" x="40" y="16">${esc(l.pablo ?? '')}</text>` +
    '<g class="hd-pop" data-at="1.6"><text class="hd-big" x="206" y="22">!</text></g>'
  );
}

function lockin(l: Readonly<Record<string, string>>): string {
  // Each word gets its fingerprint; the lamp on its row checks it: the right print lights it,
  // one changed letter leaves it dark. Three lit lamps open the coffee machine.
  const row = (y: number, word: string, print: string, good: boolean, delay: number): string =>
    `<rect class="hd-note" x="8" y="${y - 13}" width="56" height="22" rx="3"/>` +
    `<text class="hd-label is-ink" x="36" y="${y + 2}">${esc(word)}</text>` +
    `<path class="hd-draw hd-good" pathLength="1" d="M68 ${y - 2}H92" data-at="${delay}"/>` +
    `<g class="hd-pop" data-at="${delay + 0.5}"><rect class="${good ? 'hd-sign-good' : 'hd-sign-bad'}" x="96" y="${y - 13}" ` +
    `width="48" height="22" rx="3"/><text class="hd-label${good ? '' : ' is-on-red'}" x="120" y="${y + 2}">${esc(print)}</text></g>` +
    `<path class="hd-draw ${good ? 'hd-good' : 'hd-bad'}" pathLength="1" d="M148 ${y - 2}H170" data-at="${delay + 0.9}"/>` +
    `<circle class="hd-lamp" cx="184" cy="${y - 2}" r="8"/>` +
    (good ? `<circle class="hd-pop hd-orange-fill" cx="184" cy="${y - 2}" r="8" data-at="${delay + 1.3}"/>` : '') +
    (good ? '' : `<path class="hd-pop hd-ink" d="M179 ${y - 7}l10 10M189 ${y - 7}l-10 10" data-at="${delay + 1.3}"/>`);
  return (
    row(30, l.a ?? '', '0605', true, 0.2) +
    row(80, l.b ?? '', '3523', false, 2) +
    `<text class="hd-label is-dim" x="218" y="58">${esc(l.lamp ?? '')}</text>`
  );
}

function bench(l: Readonly<Record<string, string>>): string {
  return (
    '<path class="hd-ground" d="M10 92H230"/>' +
    '<rect class="hd-radio" x="22" y="60" width="34" height="30" rx="4"/>' +
    '<rect class="hd-radio" x="184" y="60" width="34" height="30" rx="4"/>' +
    antenna(39, 60, 14) +
    antenna(201, 60, 14) +
    '<path class="hd-draw hd-good hd-dash" pathLength="1" d="M39 40Q120 6 201 40" data-at="0.2"/>' +
    '<g class="hd-move-crawl"><rect class="hd-note" x="-9" y="-11" width="18" height="22" rx="2"/>' +
    '<path class="hd-ink hd-thin" d="M-5 -5h10M-5 0h10M-5 5h6"/></g>' +
    `<text class="hd-label is-dim" x="39" y="106">${esc(l.a ?? '')}</text>` +
    `<text class="hd-label is-dim" x="201" y="106">${esc(l.b ?? '')}</text>` +
    `<text class="hd-label is-dim" x="120" y="72">${esc(l.page ?? '')}</text>`
  );
}

function decline(l: Readonly<Record<string, string>>): string {
  return (
    '<g class="hd-move-slide"><rect class="hd-note" x="30" y="30" width="120" height="44" rx="4"/>' +
    `<text class="hd-label is-ink" x="84" y="56">${esc(l.card ?? '')}</text>` +
    '<circle class="hd-orange-fill" cx="140" cy="38" r="8"/>' +
    '<path class="hd-ink-white" d="M136 34l8 8M144 34l-8 8"/></g>' +
    // The declined card stays in the picture, struck out, so the flower reads as its answer.
    '<path class="hd-pop hd-ink" d="M34 52H146" data-at="1.3"/>' +
    '<path class="hd-pop hd-ink hd-thin" d="M156 56h18m-6 -5l6 5l-6 5" data-at="1.5"/>' +
    '<g class="hd-pop" data-at="1.6">' +
    '<circle class="hd-orange-fill" cx="190" cy="56" r="7"/>' +
    [0, 72, 144, 216, 288]
      .map((a) => `<ellipse class="hd-petal" cx="190" cy="44" rx="5" ry="9" transform="rotate(${a} 190 56)"/>`)
      .join('') +
    `<text class="hd-label is-dim" x="190" y="96">${esc(l.flower ?? '')}</text></g>`
  );
}

function pack(l: Readonly<Record<string, string>>): string {
  const cells: string[] = [];
  for (let c = 0; c < 6; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      cells.push(`<rect class="hd-cell" x="${20 + c * 18}" y="${16 + r * 18}" width="18" height="18"/>`);
    }
  }
  const block = (x: number, y: number, w: number, h: number, delay: number): string =>
    `<rect class="hd-pop hd-block" x="${x}" y="${y}" width="${w}" height="${h}" rx="2" data-at="${delay}"/>`;
  return (
    cells.join('') +
    '<rect class="hd-case" x="18" y="14" width="112" height="76" rx="5"/>' +
    block(22, 18, 32, 14, 0.3) +
    block(58, 18, 32, 14, 0.8) +
    block(22, 36, 14, 32, 1.3) +
    block(94, 36, 32, 32, 1.8) +
    `<text class="hd-label is-dim" x="74" y="106">${esc(l.case ?? '')}</text>` +
    '<g class="hd-move-hop"><circle class="hd-ink hd-key" cx="0" cy="0" r="6"/>' +
    '<path class="hd-ink" d="M6 0h12M14 0v5M18 0v4"/></g>' +
    sign(192, 96, l.keys ?? '', 'good', 2.6)
  );
}

function stack(l: Readonly<Record<string, string>>): string {
  const tower = (x: number, cls: string): string =>
    [0, 1, 2, 3, 4]
      .map((i) => `<rect class="${cls}" x="${x}" y="${88 - i * 14}" width="40" height="12" rx="3"/>`)
      .join('');
  return (
    '<path class="hd-ground" d="M10 100H230"/>' +
    `<g class="hd-move-topple">${tower(40, 'hd-biscuit')}</g>` +
    `<rect class="hd-pop hd-orange-fill" x="40" y="88" width="40" height="12" rx="3" data-at="1.2"/>` +
    sign(60, 18, l.swap ?? '', 'bad', 1.2) +
    tower(140, 'hd-biscuit is-copy') +
    tower(188, 'hd-biscuit is-copy') +
    `<text class="hd-label is-dim" x="184" y="18">${esc(l.copies ?? '')}</text>`
  );
}

function seal(l: Readonly<Record<string, string>>): string {
  const napkin = (x: number, word: string, broken: boolean, delay: number): string =>
    `<rect class="hd-note" x="${x}" y="22" width="70" height="66" rx="4"/>` +
    `<text class="hd-label is-ink" x="${x + 35}" y="44">${esc(word)}</text>` +
    `<g class="hd-pop" data-at="${delay}"><circle class="hd-seal" cx="${x + 35}" cy="66" r="13"/>` +
    (broken ? `<path class="hd-crack" d="M${x + 29} 54l8 10-6 4 8 10"/>` : '') +
    '</g>';
  return (
    napkin(26, l.seal ?? '', false, 0.5) +
    '<path class="hd-draw hd-good hd-dash" pathLength="1" d="M100 55H138" data-at="1.2"/>' +
    napkin(144, l.broken ?? '', true, 2)
  );
}

function catchKey(l: Readonly<Record<string, string>>): string {
  return (
    '<circle class="hd-hand" cx="170" cy="62" r="16"/>' +
    '<circle class="hd-ring hd-shrink" cx="170" cy="62" r="46"/>' +
    '<g class="hd-move-throw"><circle class="hd-ink hd-key" cx="0" cy="0" r="6"/>' +
    '<path class="hd-ink" d="M6 0h12M14 0v5M18 0v4"/></g>' +
    sign(170, 18, l.ring ?? '', 'good', 2.1)
  );
}

const DRAW: Record<DiagramId, (labels: Readonly<Record<string, string>>) => string> = {
  mesh,
  pingpong,
  lockin,
  bench,
  decline,
  pack,
  stack,
  seal,
  catch: catchKey,
};

/** The picture of a card as SVG markup. */
export function diagramSvg(id: DiagramId, labels: Readonly<Record<string, string>>): string {
  return (
    `<svg class="howto-diagram" data-diagram="${id}" viewBox="0 0 ${W} ${H}" role="img" ` +
    `aria-hidden="true" focusable="false">${DRAW[id](labels)}</svg>`
  );
}
