/**
 * The bench overlay: a 2D DOM and SVG panel over the dimmed cowork in the game's HUD look
 * (subtitle box, key hints; no comic filter). The table seen from above with boards L and R,
 * the hands, the ping dots, the crawl bars and the two hourglasses, the terminal, the gate
 * needle with its two arrows, the claim card, and the bench notebook. It draws what index.ts
 * hands it and reports clicks back; it holds no game state of its own.
 */
import './bench.css';
import { ART2D, cssUrl, withArt2d } from '../art2d';
import { BENCH, type Claim, CLAIM_ROWS, type ClaimRow, groupPending } from '../mesh/bench.data';
import { iconSvg } from '../ui/icons';
import { CHECK_ICON } from '../ui/iconSlots';
import { benchArt, benchArtSize, loadBenchArt, RACOODNI_URL, svgImage } from './art';
import { AGENT_IDS, FEEL } from './feel.data';
import { coldBoards, eventAt, eventBeats, FREE_PACKETS, GATE_PACKETS, needle, warningNow } from './gate';
import { chipText, NOTEBOOK_GROUPS, notebookRows, pingsDone } from './hud';
import { fill, rowLabel, type SpokenLine, spoken, STICKERS, UI } from './lines.data';
import {
  type BenchState,
  budgetS,
  chatS,
  demandS,
  fileBytes,
  isDry,
  type Lane,
  laneBand,
  linkTotalS,
  measuredHere,
  minutesLeft,
  minutesToRefill,
  spentS,
  type Step,
} from './logic';

/** One key hint with the action it stands for. */
export interface Hint {
  label: string;
  act: string;
}

/** What the view draws in a frame. */
export interface ViewModel {
  state: BenchState;
  /** Newest last; the last one is the big subtitle. */
  lines: SpokenLine[];
  hints: Hint[];
  notebook: boolean;
  /** Seconds since the last smoke puff; large when none. */
  smokeAgeS: number;
  /** Running clock for small loops, seconds. */
  timeS: number;
  /** Card row the keys aim at. */
  cardRow: ClaimRow;
  /** Rows whose sticker just peeled off, with the age of the peel. */
  peel: { row: ClaimRow; sticker: Claim; ageS: number } | null;
  /** Mesh feed lines of the bench, newest last. */
  feed: SpokenLine[];
}

/** The overlay. */
export interface BenchView {
  readonly root: HTMLElement;
  render(model: ViewModel): void;
  dispose(): void;
}

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const STEP_ORDER: readonly Step[] = ['antenna', 'handshake', 'ping', 'crawl', 'ssh', 'hundred', 'card'];

// ------------------------------------------------------------------ the table, from above

/**
 * Spots on the painted dev board, in scene units from its centre (b4-bn-board, 256x168 at half
 * size): the chip's centre, the LED spot and the antenna socket. The code draws on them.
 */
export const BOARD_SPOTS = { chipY: 3.5, led: [41, -23], socketY: -26 } as const;

/** The stub antenna's foot stands this far above the bottom of its picture (b4-bn-antenna). */
const ANTENNA_FOOT = 3.5;

/** A stub antenna standing on a socket at y (scene units); the code stick until it loads. */
function stubAntenna(socketY: number): string {
  const art = benchArt('antenna');
  if (!art) {
    const top = socketY - 64;
    return `<line x1="0" y1="${socketY}" x2="0" y2="${top}" stroke="#111" stroke-width="6" stroke-linecap="round"/><circle cx="0" cy="${top - 2}" r="6" fill="#222"/>`;
  }
  const [w, h] = benchArtSize('antenna');
  return svgImage(art, -w / 2, socketY - h + ANTENNA_FOOT, w, h);
}

function board(x: number, label: string, on: boolean, antenna: boolean, fast: boolean): string {
  const led = on ? (fast ? '#5ac8ff' : '#7dff8a') : '#33402f';
  const chip = fast ? UI.view.chip.fast : UI.view.chip.fips;
  const art = benchArt(fast ? 'boardFast' : 'boardFips');
  let body: string;
  let socketY: number;
  if (art) {
    const [w, h] = benchArtSize('boardFips');
    const [lx, ly] = BOARD_SPOTS.led;
    socketY = BOARD_SPOTS.socketY;
    body = `${svgImage(art, -w / 2, -h / 2, w, h)}
    <text x="0" y="${BOARD_SPOTS.chipY + 3.5}" class="bn-chiptext">${chip}</text>
    <circle cx="${lx}" cy="${ly}" r="4" fill="${led}" ${on ? 'class="bn-led"' : ''}/>`;
  } else {
    socketY = -48;
    body = `<rect x="-62" y="-40" width="124" height="80" rx="6" fill="${fast ? '#1c3a5a' : '#1f5a35'}" stroke="#0d2416" stroke-width="2"/>
    <rect x="-20" y="-14" width="40" height="28" rx="3" fill="#111" />
    <text x="0" y="5" class="bn-chiptext">${chip}</text>
    <circle cx="44" cy="-26" r="5" fill="${led}" ${on ? 'class="bn-led"' : ''}/>
    <rect x="-8" y="-48" width="16" height="10" rx="2" fill="#c9a34a"/>`;
  }
  return `<g transform="translate(${x} 150)">
    ${body}
    ${antenna ? stubAntenna(socketY) : ''}
    <text x="0" y="62" class="bn-label">${esc(label)}</text>
  </g>`;
}

function hands(state: BenchState): string {
  if (state.step !== 'handshake' && !(state.step === 'ping' && state.pingS === null)) return '';
  const met = state.step === 'ping';
  const reachL = state.called || met ? 300 : 250;
  const reachR = met ? 460 : state.missed > 0 ? 430 : 510;
  const art = benchArt('hand');
  const [w, h] = benchArtSize('hand');
  // The painted hand reaches in from the left; its fingertips end where the code palm did.
  const palm = art
    ? svgImage(art, -66, -h / 2, w, h)
    : '<ellipse cx="0" cy="0" rx="26" ry="18" fill="#f0c9a0" stroke="#7a5236" stroke-width="2"/><rect x="-70" y="-10" width="50" height="20" rx="8" fill="#3a6ea5"/>';
  const hand = (x: number, flip: boolean): string =>
    `<g transform="translate(${x} 150) scale(${flip ? -1 : 1} 1)">${palm}</g>`;
  return `<g class="bn-hands">${hand(reachL, false)}${hand(reachR, true)}${met ? `<text x="380" y="112" class="bn-tag">${esc(UI.view.session)}</text>` : ''}</g>`;
}

function dots(state: BenchState, timeS: number): string {
  // Pings fly both ways; the crawl drips file packets from R to L.
  if (state.pingS !== null) {
    const p = (state.pingS / FEEL.pingRoundS.value) * 2;
    const items: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const t = (p * 3 + i / 6) % 1;
      const outward = p < 1;
      const x = outward ? 212 + t * 336 : 548 - t * 336;
      const back = outward ? 548 - t * 336 : 212 + t * 336;
      items.push(`<circle cx="${x}" cy="138" r="5" fill="#f7931a"/><circle cx="${back}" cy="162" r="5" fill="#ffd28a"/>`);
    }
    return items.join('');
  }
  if (state.step === 'crawl' && state.file) {
    const dry = isDry(state);
    const items: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const t = dry ? 0.5 + i * 0.03 : (timeS * 0.25 + i / 4) % 1;
      items.push(`<rect x="${548 - t * 336}" y="146" width="10" height="8" rx="2" fill="${dry ? '#e5484d' : '#f7931a'}"/>`);
    }
    return items.join('');
  }
  return '';
}

/**
 * The router with the cowork cat reuses the lock-in picture (lockin-objects-cat, 240x132) at
 * 0.4 of its pixels; its five LED dots sit at y 106 px, from x 93 px in 13 px steps.
 */
export const ROUTER_CAT = { key: 'lockin-objects-cat', scale: 0.4, x: -48, y: -32, ledX: 93, ledY: 106 } as const;

let routerCat: string | null = null;
let routerCatAsked = false;

function crate(state: BenchState): string {
  const spare = state.spareFound ? '' : UI.view.spare;
  const art = benchArt('crate');
  if (!art) {
    return `<g transform="translate(66 252)"><rect x="-44" y="-26" width="88" height="52" rx="4" fill="#8a5a2b" stroke="#4a2f14" stroke-width="2"/>
    <line x1="-44" y1="0" x2="44" y2="0" stroke="#4a2f14"/><rect x="-30" y="-40" width="56" height="26" fill="#ffe66b" transform="rotate(-6)"/>
    <text x="-2" y="-24" class="bn-note" transform="rotate(-6)">${esc(UI.view.toddler)}</text>${spare ? `<text x="0" y="18" class="bn-mini">${esc(spare)}</text>` : ''}</g>`;
  }
  const [w, h] = benchArtSize('crate');
  // The painted note is too small for the words: the code note covers it, a little larger.
  return `<g transform="translate(66 252)">${svgImage(art, -w / 2, -h / 2, w, h)}
    <g transform="translate(-24 -14) rotate(-6)"><rect x="-24" y="-11" width="48" height="22" rx="1" fill="#ffe66b"/><text x="0" y="4" class="bn-note">${esc(UI.view.toddler)}</text></g>
    ${spare ? `<text x="0" y="18" class="bn-mini is-ink">${esc(spare)}</text>` : ''}</g>`;
}

function router(model: ViewModel): string {
  if (!routerCatAsked) {
    routerCatAsked = true;
    void withArt2d(ROUTER_CAT.key, (url) => (routerCat = url));
  }
  const blink = Math.floor(model.timeS * 3) % 2 ? '#7dff8a' : '#2f5';
  const label = `<text x="0" y="28" class="bn-mini">${esc(UI.view.router)}</text>`;
  if (!routerCat) {
    return `<g transform="translate(694 258)"><rect x="-34" y="-12" width="68" height="24" rx="4" fill="#2b2f36"/>
    <circle cx="-20" cy="0" r="3" fill="${blink}"/><circle cx="-10" cy="0" r="3" fill="#7dff8a"/>
    <ellipse cx="6" cy="-20" rx="26" ry="12" fill="#e89a3c"/><circle cx="26" cy="-28" r="9" fill="#e89a3c"/>
    <path d="M20 -36 l3 -8 l4 7 M28 -36 l4 -7 l2 8" fill="#e89a3c" stroke="#b86a1c"/>${label}</g>`;
  }
  const { scale, x, y, ledX, ledY } = ROUTER_CAT;
  const file = ART2D[ROUTER_CAT.key];
  const led = (i: number, colour: string): string =>
    `<circle cx="${x + (ledX + i * 13) * scale}" cy="${y + ledY * scale}" r="1.6" fill="${colour}"/>`;
  return `<g transform="translate(688 258)">${svgImage(routerCat, x, y, file.width * scale, file.height * scale)}
    ${led(0, blink)}${led(1, '#7dff8a')}${label}</g>`;
}

/**
 * The laptop picture at 0.75 of its pixels (the set's other props sit at 0.5): at 0.5 its lid,
 * seen from above, is too thin a strip for the terminal line. `screen` is the dark lid in units.
 */
export const LAPTOP_ART = { scale: 0.75, x: -69, y: -32, screen: [-47.25, -26.75, 93.75, 16.5] } as const;

function laptop(state: BenchState): string {
  const art = benchArt('laptop');
  const text = esc(laptopText(state));
  if (!art) {
    return `<g transform="translate(380 262)"><rect x="-46" y="-22" width="92" height="40" rx="3" fill="#222"/><rect x="-40" y="-17" width="80" height="28" fill="#0e1a12"/>
    <text x="0" y="1" class="bn-term">${text}</text></g>`;
  }
  const file = ART2D['bench-laptop'];
  const [sx, sy, sw, sh] = LAPTOP_ART.screen;
  return `<g transform="translate(380 262)">${svgImage(art, LAPTOP_ART.x, LAPTOP_ART.y, file.width * LAPTOP_ART.scale, file.height * LAPTOP_ART.scale)}
    <text x="${sx + sw / 2}" y="${sy + sh / 2 + 3.5}" class="bn-term is-lid">${text}</text></g>`;
}

function smoke(model: ViewModel): string {
  if (model.smokeAgeS >= 2.2) return '';
  const a = model.smokeAgeS;
  const art = benchArt('smoke');
  const puffs: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const cx = 150 + Math.sin(i * 2 + a) * 18;
    const cy = 110 - a * 40 - i * 14;
    const r = 12 + a * 10 + i * 3;
    const opacity = Math.max(0.7 - a * 0.3, 0);
    puffs.push(
      art
        ? svgImage(art, cx - r, cy - r, 2 * r, 2 * r, `opacity="${opacity}"`)
        : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#9aa" opacity="${opacity}"/>`,
    );
  }
  return puffs.join('');
}

function props(state: BenchState, model: ViewModel): string {
  // felix-bot's crate bottom left, the router with the cowork cat bottom right, the laptop with
  // the current step between them, and smoke after power without antennas.
  return crate(state) + router(model) + laptop(state) + smoke(model);
}

function laptopText(state: BenchState): string {
  switch (state.step) {
    case 'crawl':
      return state.file ? `${Math.floor((state.bytes / fileBytes(state.file)) * 100)} %` : UI.view.laptopReady;
    case 'ssh':
      return `$ ${UI.terminal.login}`;
    case 'hundred':
      return state.gate ? `${state.gate.sent}/${GATE_PACKETS}` : UI.view.laptopGate;
    default:
      return UI.view.laptopBench;
  }
}

/** Racoodni on the ledge: his cast cutout, head and shoulders over the sill (y 34 down). */
function racoodniOnLedge(): string {
  if (!RACOODNI_URL) {
    return '<g transform="translate(620 20)"><circle r="13" fill="#7c7f86"/><rect x="-11" y="-5" width="22" height="7" rx="3" fill="#222"/><circle cx="-5" cy="-2" r="2" fill="#fff"/><circle cx="5" cy="-2" r="2" fill="#fff"/><line x1="16" y1="0" x2="60" y2="-6" stroke="#111" stroke-width="4"/></g>';
  }
  const stub = benchArt('antenna');
  const antenna = stub
    ? `<g transform="translate(626 26) rotate(80)">${svgImage(stub, -4, -36, 8, 36)}</g>`
    : '<line x1="636" y1="20" x2="680" y2="14" stroke="#111" stroke-width="4"/>';
  return `<clipPath id="bn-sill"><rect x="20" y="0" width="720" height="34"/></clipPath>
    <g clip-path="url(#bn-sill)">${svgImage(RACOODNI_URL, 597, 3, 33, 47.5)}</g>${antenna}`;
}

function windowStrip(model: ViewModel, painted: boolean): string {
  const raccoon = model.lines.some((l) => l.id === 'cap.racoodni') ? racoodniOnLedge() : '';
  if (painted) return raccoon;
  return `<rect x="20" y="4" width="720" height="22" rx="4" fill="#9fd3ef" opacity="0.75"/>
    <line x1="260" y1="4" x2="260" y2="26" stroke="#e9eef2" stroke-width="3"/><line x1="500" y1="4" x2="500" y2="26" stroke="#e9eef2" stroke-width="3"/>
    ${raccoon}`;
}

/** The table from above as SVG markup (exported for tests). */
export function scene(model: ViewModel): string {
  const s = model.state;
  const fast = s.step === 'hundred';
  const on = s.step !== 'antenna';
  // The painted bench (window strip and table top) is the SVG's background: it stays put while
  // the parts above it redraw.
  const art = benchArt('scene');
  const body = [
    windowStrip(model, art !== null),
    art ? '' : '<rect x="20" y="34" width="720" height="262" rx="14" fill="#6b4a2f"/><path d="M40 80 h680 M40 140 h680 M40 220 h680" stroke="#5a3d26" stroke-width="2"/>',
    fast ? gateScene(model) : '',
    board(150, fast ? `${UI.boards.L} · ${BENCH['fips24.bandLabel'].value}` : UI.boards.L, on, s.antennaL || on, fast),
    board(610, fast ? `${UI.boards.R} · ${BENCH['fips24.bandLabel'].value}` : UI.boards.R, on, s.antennaR || on, fast),
    hands(s),
    fast ? '' : dots(s, model.timeS),
    props(s, model),
  ];
  const painted = art ? ` has-art" style="background-image:${esc(cssUrl(art))}` : '';
  return `<svg class="bn-scene${painted}" viewBox="0 0 760 300" role="img" aria-label="${esc(UI.view.scene)}">${body.join('')}</svg>`;
}

// ------------------------------------------------------------------ the Hundred

function gateScene(model: ViewModel): string {
  const s = model.state;
  const g = s.gate;
  const parts: string[] = [];
  // The poster on the wall: big number, fine print, the sticky note after the first run. Both
  // halves come from one string, so the number never travels without its fine print.
  const poster = fill(UI.poster.claim);
  const cut = poster.indexOf(' (');
  const big = cut < 0 ? poster : poster.slice(0, cut);
  const fine = cut < 0 ? '' : poster.slice(cut + 2).replace(/\)$/, '');
  const [stickyA, stickyB] = UI.poster.sticky.replace(/^Sticky note: /, '').replace(/\.$/, '').split(', ');
  const posterArt = benchArt('poster');
  const stickyArt = benchArt('sticky');
  const [pw, ph] = benchArtSize('poster');
  const [kw, kh] = benchArtSize('sticky');
  const paper = posterArt
    ? svgImage(posterArt, -pw / 2, -26, pw, ph)
    : '<rect x="-120" y="-26" width="240" height="62" rx="4" fill="#fff8e0" stroke="#d8c58a"/>';
  const note = stickyArt
    ? svgImage(stickyArt, -kw / 2, -13, kw, kh)
    : '<rect x="-64" y="-12" width="128" height="30" fill="#ffe66b"/>';
  parts.push(`<g transform="translate(380 58)">${paper}
    <text x="0" y="-6" class="bn-poster">${esc(fill(UI.poster.band))}</text><text x="0" y="${posterArt ? 14 : 16}" class="bn-poster-big">${esc(big)}</text>
    <text x="${posterArt ? 102 : 114}" y="${posterArt ? 27 : 31}" class="bn-fine">${esc(fine)}</text>
    ${s.gateRuns > 1 || s.lastGate ? `<g transform="translate(96 -30) rotate(8)">${note}<text x="0" y="0" class="bn-note">${esc(stickyA)},</text><text x="0" y="12" class="bn-note">${esc(stickyB)}</text></g>` : ''}</g>`);
  if (!g) return parts.join('');
  const errS = g.sender.drift - g.sender.trim;
  const errR = g.receiver.drift - g.receiver.trim;
  const n = needle(g);
  const W = FEEL.gate.windowU.value;
  const scale = 2.2;
  const arrow = (x: number, err: number, label: string): string => {
    const angle = Math.max(Math.min(err * scale, 80), -80);
    return `<g transform="translate(${x} 160)"><circle r="30" fill="rgb(0 0 0 / 35%)"/><g transform="rotate(${angle})"><line x1="0" y1="12" x2="0" y2="-16" stroke="#ffd28a" stroke-width="5"/><path d="M-9 -14 L0 -28 L9 -14 Z" fill="#ffd28a"/></g><text x="0" y="46" class="bn-mini">${esc(label)} ${err >= 0 ? '+' : ''}${err.toFixed(0)}</text></g>`;
  };
  parts.push(arrow(248, errS, UI.gate.sender), arrow(512, errR, UI.gate.receiver));
  // The needle: the sum of both, with the green window.
  const angle = Math.max(Math.min(n * scale, 85), -85);
  const out = Math.abs(n) > W;
  parts.push(`<g transform="translate(380 200)">
    <path d="M-96 0 A96 96 0 0 1 96 0" fill="none" stroke="#2a2f38" stroke-width="18"/>
    <path d="${arcPath(96, -W * scale, W * scale)}" fill="none" stroke="#3fbf6a" stroke-width="18"/>
    <g transform="rotate(${angle})"><line x1="0" y1="0" x2="0" y2="-90" stroke="${out ? '#e5484d' : '#fff'}" stroke-width="4"/></g>
    <circle r="8" fill="#fff"/><text x="0" y="28" class="bn-label">${esc(UI.view.needle)}</text></g>`);
  // LGTM's code comment, struck out by BitBlitBoi.
  parts.push(`<g transform="translate(548 270)"><text class="bn-code">${esc(UI.gate.comment)}</text><line x1="-74" y1="-4" x2="74" y2="-4" stroke="#e5484d" stroke-width="2"/></g>`);
  const warn = warningNow(g);
  if (warn) {
    const hit = eventAt(g, g.beat) !== null;
    const note = g.holding ? UI.view.hold : g.armed ? UI.view.armed : g.holdsLeft === 0 ? UI.view.noHolds : hit ? UI.view.hold : '';
    parts.push(`<g transform="translate(380 172)"><rect x="-170" y="-14" width="340" height="24" rx="6" fill="${hit ? '#e5484d' : '#f7931a'}"/><text y="3" class="bn-warn">${esc(UI.gate.warn[warn.kind])}${note ? ` · ${esc(note)}` : ''}</text></g>`);
  }
  return parts.join('');
}

function arcPath(r: number, fromDeg: number, toDeg: number): string {
  const p = (deg: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  };
  return `M${p(fromDeg)} A${r} ${r} 0 0 1 ${p(toDeg)}`;
}

function packetsRow(state: BenchState): string {
  const g = state.gate;
  const sent = g?.sent ?? 0;
  const failed = g?.over && !g.over.passed ? g.over.packet : null;
  const cells: string[] = [];
  for (let i = 1; i <= GATE_PACKETS; i += 1) {
    const cls = i <= sent ? (i <= FREE_PACKETS ? 'is-free' : 'is-ok') : i === failed ? 'is-bad' : '';
    cells.push(`<i class="${cls}"></i>`);
  }
  return `<div class="bn-packets" aria-label="${sent} of ${GATE_PACKETS}">${cells.join('')}</div>`;
}

// ------------------------------------------------------------------ side panels

function hourglass(state: BenchState, lane: Lane): string {
  const budget = budgetS(lane);
  const spent = spentS(state, lane);
  const plan = demandS(state, lane);
  const share = Math.min(Math.max(spent, plan) / budget, 1);
  const over = plan > budget + 1e-9 && state.standup && !state.hourRolled;
  const label = lane === 'bench' ? fill(UI.hourglass.bench) : fill(UI.hourglass.island);
  const here = [state.lanes.link === lane ? UI.hourglass.link : '', state.lanes.chat === lane && state.standup ? UI.hourglass.chat : '']
    .filter(Boolean)
    .join(' + ');
  const top = 60 * share;
  return `<div class="bn-glass ${over ? 'is-dry' : ''} ${lane === state.lanes.link ? 'is-link' : ''}">
    <svg viewBox="0 0 60 100" aria-hidden="true"><path d="M8 4 H52 L32 50 L52 96 H8 L28 50 Z" fill="none" stroke="#c9d1db" stroke-width="3"/>
    <path d="M${12 + top * 0.33} ${6 + top * 0.7} H${48 - top * 0.33} L32 46 Z" fill="${over ? '#333' : '#f2c46b'}"/>
    <path d="M12 94 H48 L${40 - share * 4} ${94 - share * 38} H${20 + share * 4} Z" fill="${over ? '#e5484d' : '#f2c46b'}"/></svg>
    <div><b>${esc(label)}</b><small>${esc(fill(UI.hourglass.sand, { used: Math.min(Math.round(Math.max(spent, plan) * 10) / 10, 999), budget }))}</small><small>${esc(here || '—')}</small></div></div>`;
}

function agentsRow(state: BenchState): string {
  if (!state.standup && state.muted === 0) return '';
  const cells = AGENT_IDS.map((id, i) => `<i class="${i < state.muted ? 'is-muted' : ''}" title="${esc(id)}"></i>`).join('');
  return `<div class="bn-agents"><span>${esc(fill(UI.hourglass.agents, { talking: FEEL.agents.value - state.muted }))}</span><div>${cells}</div></div>`;
}

function crawlPanel(state: BenchState): string {
  const bar = (file: 'menu' | 'deck', label: string): string => {
    const done = file === 'menu' ? state.menuDone : state.step !== 'crawl';
    const now = state.file === file;
    const pct = done ? 100 : now ? Math.floor((state.bytes / fileBytes(file)) * 100) : 0;
    const dry = now && isDry(state);
    const text = done
      ? UI.view.arrived
      : now
        ? fill(UI.view.crawling, { pct, min: minutesLeft(state) })
        : UI.view.waiting;
    return `<div class="bn-file ${dry ? 'is-dry' : ''}"><span>${esc(label)}</span><div class="bn-bar"><i style="width:${pct}%"></i></div><small>${esc(text)}</small></div>`;
  };
  const status = isDry(state)
    ? fill(UI.chip.dry, { min: minutesToRefill(state) })
    : !measuredHere(state.lanes.link)
      ? fill(UI.chip.notMeasured)
      : chipText(state, false);
  return `<div class="bn-side">
    ${bar('menu', fill(UI.view.menuFile))}${bar('deck', fill(UI.view.deckFile))}
    <p class="bn-status ${isDry(state) ? 'is-bad' : ''}">${esc(status)}</p>
    <p class="bn-honest ${measuredHere(state.lanes.link) ? '' : 'is-off'}">${esc(fill(measuredHere(state.lanes.link) ? UI.view.benchTag : UI.view.notMeasuredTag))}</p>
    <h4>${esc(UI.hourglass.title)}</h4>${hourglass(state, 'bench')}${hourglass(state, 'island')}${agentsRow(state)}
    <p class="bn-dim">${esc(fill(UI.view.linkLine, { link: linkTotalS().toFixed(1), chat: chatS(state.muted).toFixed(1), band: laneBand(state.lanes.link) }))}</p>
  </div>`;
}

function terminal(state: BenchState, timeS: number): string {
  const t = UI.terminal;
  const rows: string[] = [`${t.host}:~$ ${t.login}`];
  if (state.ssh === 'login') rows.push('.'.repeat(1 + (Math.floor(timeS * 2) % 4)));
  else rows.push(t.auth);
  const prompt = `${t.remote}:~$ `;
  const cursor = Math.floor(timeS * 2) % 2 ? '█' : ' ';
  if (state.ssh === 'prompt') rows.push(prompt + state.typed + cursor);
  if (state.ssh === 'uptime' || state.ssh === 'done') {
    rows.push(`${prompt}uptime`, spoken('sys.uptime').text);
    if (state.ssh === 'uptime') rows.push(prompt + state.typed + cursor);
  }
  if (state.ssh === 'done') rows.push(`${prompt}exit`, t.logout);
  const stamp = state.ssh === 'done' ? `<p class="bn-exit">${esc(spoken('sys.exit0').text)}</p>` : '';
  // After exit the typing hint is stale; the stamp stands alone.
  const hint = state.ssh === 'done' ? '' : `<p class="bn-dim">${esc(fill(UI.view.terminal))}</p>`;
  return `<div class="bn-side"><pre class="bn-terminal">${esc(rows.join('\n'))}</pre>${stamp}${hint}</div>`;
}

function gatePanel(state: BenchState): string {
  const g = state.gate;
  const last = state.lastGate;
  const result = last
    ? last.passed
      ? `<p class="bn-status is-good">${esc(spoken('sys.gamePass').text)}</p><p class="bn-sticker">${esc(UI.gate.passSticker)}</p>`
      : `<p class="bn-status is-bad">${esc(spoken('sys.gateFail', { sent: last.sent }).text)}</p>`
    : '';
  return `<div class="bn-side">
    <p>${esc(fill(UI.gate.rules))}</p>
    <p class="bn-dim">${esc(UI.gate.keys)}</p>
    <p class="bn-dim">${esc(UI.gate.aim)}</p>
    ${g ? `<p><b>${esc(fill(UI.gate.packet, { packet: Math.min(g.sent + 1, GATE_PACKETS) }))}</b> · ${esc(fill(UI.gate.holds, { holds: g.holdsLeft }))}</p>` : ''}
    ${g && !g.over && coldBoards(g) ? `<p class="bn-dim">${esc(fill(UI.gate.cold))}</p>` : ''}
    ${g ? `<p class="bn-dim">${esc(fill(UI.gate.noise, { beats: eventBeats(g), holds: FEEL.gate.holds.value }))}</p>` : ''}
    ${g && !state.microwaveAsked && eventBeats(g) > FEEL.gate.holds.value ? `<p class="bn-status is-bad">${esc(UI.gate.tooMuch)}</p>` : ''}
    ${packetsRow(state)}
    ${result}
    ${g ? `<p class="bn-dim">${esc(fill(UI.gate.seed, { seed: g.seed }))}${state.microwaveAsked ? ` · ${esc(UI.view.microwaveOff)}` : ''}</p>` : ''}
    ${state.bestGate > 0 ? `<p class="bn-dim">${esc(fill(UI.view.best, { best: state.bestGate }))}</p>` : ''}
  </div>`;
}

/** The mark of a check list row: the registry check when done, a dot while open. */
function checkMark(ok: boolean): string {
  return ok ? iconSvg(CHECK_ICON, { size: 's' }) : '·';
}

function antennaPanel(state: BenchState): string {
  const row = (ok: boolean, text: string): string => `<li class="${ok ? 'is-ok' : ''}">${checkMark(ok)} ${esc(text)}</li>`;
  return `<div class="bn-side"><p>${esc(fill(UI.credit))}</p><ul class="bn-check">
    ${row(state.antennaL, UI.view.antennaL)}${row(state.antennaR, UI.view.antennaR)}${row(state.step !== 'antenna', UI.view.power)}
  </ul>${state.smoked > 0 ? `<p class="bn-dim">${esc(fill(UI.view.smoke, { n: state.smoked }))}</p>` : ''}</div>`;
}

function handshakePanel(state: BenchState): string {
  if (state.step === 'ping') {
    const done = state.pingS === null ? 0 : pingsDone(state.pingS);
    return `<div class="bn-side"><p><b>${esc(UI.view.session)}</b></p><p>${esc(fill(UI.view.pings, { done }))}</p></div>`;
  }
  return `<div class="bn-side"><p>${esc(UI.view.handshake)}</p>
    <ul class="bn-check"><li class="${state.called ? 'is-ok' : ''}">${checkMark(state.called)} ${esc(UI.view.called)}</li><li>· ${esc(UI.view.answers)}</li></ul></div>`;
}

function cardView(model: ViewModel): string {
  const s = model.state;
  const notes: Record<ClaimRow, string> = {
    fips868: s.lanes.link === 'island' ? fill(UI.card.notes.fips868Island) : fill(UI.card.notes.fips868),
    fips24: fill(UI.card.notes.fips24),
    testBalloon: fill(UI.card.notes.testBalloon),
  };
  const rows = CLAIM_ROWS.map((row) => {
    const stuck = s.card[row.id];
    const peel = model.peel?.row === row.id && model.peel.ageS < 2.4 ? model.peel : null;
    const pending = groupPending(row.id);
    const buttons = STICKERS.map(
      (sticker, i) =>
        `<button type="button" data-act="sticker:${row.id}:${sticker}" class="bn-stk is-${sticker} ${stuck === sticker ? 'is-on' : ''} ${peel?.sticker === sticker ? 'is-peel' : ''}" ${stuck ? 'disabled' : ''}>${i + 1} ${esc(UI.card.stickers[sticker])}</button>`,
    ).join('');
    return `<div class="bn-row ${model.cardRow === row.id && !stuck ? 'is-aim' : ''} ${stuck ? 'is-done' : ''}">
      <div class="bn-rowname">${esc(rowLabel(row.id))}</div>
      <div class="bn-rowstk">${stuck ? `<span class="bn-stk is-${stuck} is-on">${esc(UI.card.stickers[stuck])}</span><small>${esc(notes[row.id])}</small>` : buttons}</div>
      ${pending ? `<div class="bn-pending">${esc(UI.card.pending)}</div>` : ''}
    </div>`;
  }).join('');
  const done = s.step === 'done';
  return `<div class="bn-card">
    <h3>${esc(UI.card.title)}</h3>${rows}
    ${done ? `<p class="bn-status is-good">${esc(UI.card.done)}</p><p class="bn-dim">${esc(UI.card.filledBy[s.filledBy ?? 'player'])}</p>` : `<p class="bn-dim">${esc(UI.view.cardKeys)}</p>`}
  </div>`;
}

function notebookView(): string {
  const table = (group: (typeof NOTEBOOK_GROUPS)[number]): string => {
    const rows = notebookRows(group)
      .map(
        (r) =>
          `<tr><td>${esc(r.say)}</td><td>${esc(r.term)}</td><td>${esc(r.value)}</td><td>${esc(r.source)}</td><td class="${r.confidence === 'placeholder' ? 'is-placeholder' : ''}">${esc(r.confidence)}${r.review ? `<br><small class="bn-pending">${esc(r.review)}</small>` : ''}</td></tr>`,
      )
      .join('');
    const head = UI.notebook.columns.map((c) => `<th>${esc(c)}</th>`).join('');
    return `<h4>${esc(fill(UI.notebook.sections[group]))}</h4><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  };
  const links = UI.notebook.links
    .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`)
    .join(' · ');
  return `<div class="bn-notebook" role="dialog" aria-label="${esc(UI.notebook.title)}">
    <h3>${esc(UI.notebook.title)}</h3><p>${esc(fill(UI.notebook.lead))}</p>
    ${table('fips868')}${table('fips24')}<p>${esc(UI.notebook.therefore)}</p>
    ${table('rules')}<p>${esc(fill(UI.notebook.rules))}</p>
    ${table('testBalloon')}<p>${esc(fill(UI.notebook.balloon))}</p>
    <p>${esc(UI.notebook.lesson)}</p>${table('open')}<p>${esc(fill(UI.notebook.question))}</p>
    <p class="bn-dim">${esc(UI.notebook.game)}</p><p class="bn-dim">${esc(UI.notebook.words)}</p>
    <p>${links}</p><p class="bn-dim">${esc(UI.notebook.linkNote)}</p>
    <p class="bn-dim">${esc(UI.view.notebookClose)}</p></div>`;
}

function sidePanel(model: ViewModel): string {
  const s = model.state;
  switch (s.step) {
    case 'antenna':
      return antennaPanel(s);
    case 'handshake':
    case 'ping':
      return handshakePanel(s);
    case 'crawl':
      return crawlPanel(s);
    case 'ssh':
      return terminal(s, model.timeS);
    case 'hundred':
      return gatePanel(s);
    default:
      return '';
  }
}

function subtitles(model: ViewModel): string {
  const shown = model.lines.slice(-3);
  return shown
    .map((line, i) => {
      const last = i === shown.length - 1;
      const who = line.who ? `<span class="bn-speaker">${esc(line.who)}</span>` : '';
      return `<p class="bn-line is-${line.kind} ${last ? 'is-last' : ''}">${who}${esc(line.text)}</p>`;
    })
    .join('');
}

function steps(state: BenchState): string {
  const at = STEP_ORDER.indexOf(state.step === 'done' ? 'card' : state.step);
  return STEP_ORDER.map((step, i) => `<li class="${i < at || state.step === 'done' ? 'is-done' : i === at ? 'is-now' : ''}">${i + 1} ${esc(UI.steps[step])}</li>`).join('');
}

/** Build the overlay in the HUD container; clicks on [data-act] go to onAct. */
export function createBenchView(container: HTMLElement, onAct: (act: string) => void): BenchView {
  const root = document.createElement('div');
  root.className = 'bn-root';
  root.innerHTML = `<div class="bn-panel hud-panel">
      <header><div class="bn-kicker"></div><h2 class="bn-title"></h2><ol class="bn-steps"></ol></header>
      <div class="bn-main"><div class="bn-stage"></div><div class="bn-aside"></div></div>
      <div class="bn-feed"></div>
      <div class="bn-subs"></div>
      <div class="bn-hints"></div>
    </div><div class="bn-nb"></div>`;
  container.append(root);
  container.classList.add('bn-open');
  loadBenchArt(root);
  const q = (sel: string): HTMLElement => root.querySelector<HTMLElement>(sel) as HTMLElement;
  const parts = {
    kicker: q('.bn-kicker'),
    title: q('.bn-title'),
    steps: q('.bn-steps'),
    stage: q('.bn-stage'),
    aside: q('.bn-aside'),
    feed: q('.bn-feed'),
    subs: q('.bn-subs'),
    hints: q('.bn-hints'),
    nb: q('.bn-nb'),
  };
  const last: Record<string, string> = {};
  const put = (key: keyof typeof parts, html: string): void => {
    if (last[key] === html) return;
    last[key] = html;
    parts[key].innerHTML = html;
  };
  root.addEventListener('click', (event) => {
    const target = (event.target as Element | null)?.closest<HTMLElement>('[data-act]');
    if (!target || !root.contains(target)) return;
    event.stopPropagation();
    onAct(target.dataset.act ?? '');
  });
  parts.kicker.textContent = UI.kicker;

  return {
    root,
    render(model): void {
      const s = model.state;
      const card = s.step === 'card' || s.step === 'done';
      put('title', esc(s.step === 'done' ? UI.done.stamp : UI.steps[s.step]));
      put('steps', steps(s));
      put('stage', card ? cardView(model) : scene(model));
      put('aside', card ? '' : sidePanel(model));
      put('feed', model.feed.slice(-2).map((l) => `<p><b>${esc(l.who ?? '')}</b> ${esc(l.text)}</p>`).join(''));
      put('subs', subtitles(model));
      put(
        'hints',
        model.hints.map((h) => `<button type="button" class="bn-hint" data-act="${esc(h.act)}">${esc(h.label)}</button>`).join('') +
          `<button type="button" class="bn-hint is-quiet" data-act="leave">${esc(s.step === 'done' ? UI.done.close : UI.leave)}</button>`,
      );
      put('nb', model.notebook ? notebookView() : '');
      root.dataset.step = s.step;
    },
    dispose(): void {
      container.classList.remove('bn-open');
      root.remove();
    },
  };
}
