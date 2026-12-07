/**
 * SEAL! view: the tray close up with the die, the seal stone with its blank stamp face
 * (art/stone.ts: "600 000 000 000" and "www.600.wtf" engraved), the ink pad, the keyring
 * from packing and the gm napkin; the bank's napkin with its OK box sliding over from seat 2C;
 * below, three small panels for the routes of the sealed napkin: the trolley that refuses it,
 * the middle seats where a forger turns it into "gn", the window seats that pass it on to the
 * cockpit. The setup shot (s14a) draws the props with a sample print; the result (mg4r) the
 * sealed napkin with its check mark. The seal is a glyph from a seed, never a key.
 */
import './seal.css';
import { type Art2dKey, art2dUrl, cssUrl, loadArt2d, withArt2d } from '../../art2d';
import keyringUrl from '../art/keyring.webp';
import {
  INK_PAD_ART,
  loadStoneArt,
  NO_STONE_ART,
  SEAL_INK,
  type SealSigns,
  type StoneArt,
  stoneSvg,
} from '../art/stone';
import { sealGlyph, sealSvg } from '../engine/glyph';
import { PLAYER_DEFAULT_SEED } from '../engine/results';
import type { SfxName } from '../engine/types';
import { lineText } from '../script/text';
import {
  art,
  el,
  flag,
  INK,
  PAPER,
  PURPLE,
  ramp,
  recent,
  show,
  target,
  targetBoxes,
  tilt,
  type Word,
  wordLayer,
} from './draw';
import {
  bankIn,
  SEAL_RELAY,
  SEAL_ROLL_S,
  SEAL_RULES,
  SEAL_SLIDE_S,
  type SealResult,
  type SealState,
} from './seal';
import { markEl, setMark, useMarkArt } from './marks';
import type { GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** SEAL! seals the gm napkin, a Nostr note: the pad and the stamp are purple. */
export const SEAL_SIGNS: SealSigns = 'nostr';

/** Painted art of SEAL! below the asset base (art2d.ts); CSS and code draw until it loads. */
export const SEAL_ART = {
  tray: 'intro-cabin-tray',
  /** The lone trolley: only when the painted aisle (which shows its own trolley) fails. */
  trolley: 'intro-trolley',
  pad: INK_PAD_ART[SEAL_SIGNS],
  hand: 'seal-hand',
  pen: 'seal-pen',
  napkin: 'seal-napkin',
  bankNapkin: 'seal-bank-napkin',
} as const satisfies Record<string, Art2dKey>;

/** The six painted die faces, one to six pips; the roll and the rattle stay code. */
export const SEAL_DIE_ART = [
  'seal-die-1',
  'seal-die-2',
  'seal-die-3',
  'seal-die-4',
  'seal-die-5',
  'seal-die-6',
] as const satisfies readonly Art2dKey[];

/** The cabin behind each route panel: aisle (with the bank's trolley), middle, window seats. */
export const SEAL_ROUTE_ART = {
  r1: 'seal-routes-aisle',
  r2: 'seal-routes-middle',
  r3: 'seal-routes-window',
} as const satisfies Record<string, Art2dKey>;

/** A painted prop as an image, or its code drawing while there is none. */
export function pictureOr(url: string | null, fallback: string): string {
  return url ? `<img src="${url.replace(/"/g, '&quot;')}" alt="">` : fallback;
}

/** The ink pad: the painting, or a code tin of ink in the seal's colour. */
export function padArt(url: string | null): string {
  if (url) return `<img src="${url.replace(/"/g, '&quot;')}" alt="">`;
  return (
    '<svg viewBox="0 0 256 128" aria-hidden="true">' +
    `<ellipse cx="128" cy="72" rx="116" ry="44" fill="#8c8478" stroke="${INK}" stroke-width="5"/>` +
    `<ellipse cx="128" cy="64" rx="100" ry="34" fill="${SEAL_INK[SEAL_SIGNS]}" stroke="${INK}" ` +
    'stroke-width="3"/></svg>'
  );
}

/** Route panels of the napkin's three copies. */
export const ROUTE_PANELS = ['r1', 'r2', 'r3'] as const;

const DIE_FACES = [
  [[50, 50]],
  [[28, 28], [72, 72]],
  [[26, 26], [50, 50], [74, 74]],
  [[28, 28], [72, 28], [28, 72], [72, 72]],
  [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
] as const;

/** The die showing face (0 is one pip): the painted face once all six loaded, else code. */
export function dieArt(face: number, pictures: readonly string[] | null): string {
  return pictureOr(pictures?.[face % 6] ?? null, dieSvg(face));
}

function dieSvg(face: number): string {
  const pips = DIE_FACES[face % 6]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${INK}"/>`)
    .join('');
  return (
    `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="6" y="6" width="88" height="88" ` +
    `rx="16" fill="${PAPER}" stroke="${INK}" stroke-width="6"/>${pips}</svg>`
  );
}

function handSvg(): string {
  return (
    `<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M2 46q30-6 50-4l40-18q10-4 12 4t-10 ` +
    `12l-22 10h30q10 0 10 8t-10 8H66q-30 6-64 0z" fill="#e0b48c" stroke="${INK}" ` +
    'stroke-width="4" stroke-linejoin="round"/></svg>'
  );
}

/** The forger's pen in code, until the painting loads. */
const PEN_SVG =
  `<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M8 40l70-26 12 10-70 26z" ` +
  `fill="#2b2d31" stroke="${INK}" stroke-width="3"/><path d="M8 40l-6 10 12-2" ` +
  `fill="${INK}"/></svg>`;

/** One route panel: seats, the napkin copy and what happens to it. */
interface RouteView {
  root: HTMLDivElement;
  napkin: HTMLDivElement;
  text: HTMLSpanElement;
  seal: HTMLDivElement;
  mark: HTMLDivElement;
  ink: HTMLSpanElement;
  extra: HTMLDivElement;
}

/** Build the SEAL! view. */
export function createSealView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<SealState> {
  const root = el('div', 'mg-view mg-veil mg-seal');
  root.classList.toggle('mg-reduced', reducedMotion);
  const tray = el('div', 'sl-tray', root);
  const keyring = art('sl-keyring', root, `<img src="${keyringUrl}" alt="">`);
  let diePictures: readonly string[] | null = null;
  const die = art('sl-die', root, dieArt(4, null));
  target(die, 'die', send);
  let stoneArt: StoneArt = NO_STONE_ART;
  const stone = art('sl-stone', root, stoneSvg(null, 0));
  const pad = art('sl-pad', root, padArt(null));
  const print = el('div', 'sl-print', root);
  art('sl-print-seal', print,
    `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" ` +
    `stroke="${PURPLE}" stroke-width="5" stroke-dasharray="6 6"/></svg>`);
  const napkin = el('div', 'sl-napkin', root);
  el('span', 'sl-napkin-text', napkin, lineText('mg4.napkin'));
  const stampMark = art('sl-stamp', napkin, '');
  target(napkin, 'napkin', send);
  const bank = el('div', 'sl-bank', root);
  el('span', 'sl-bank-text', bank, lineText('mg4.bank'));
  el('span', 'sl-bank-from', bank, lineText('mg4.bank.from'));
  const ok = el('span', 'sl-bank-ok', bank, lineText('mg4.bank.ok'));
  target(ok, 'ok', send);
  const hand = art('sl-hand', root, handSvg());
  void withArt2d(SEAL_ART.hand, (url) => {
    hand.innerHTML = pictureOr(url, handSvg());
  });
  const words = wordLayer(root);
  const routes = new Map<string, RouteView>();
  ROUTE_PANELS.forEach((id) => {
    const panel = el('div', `mg-view sl-route sl-${id}`);
    el('div', 'sl-seats', panel);
    // The painted cabin replaces the CSS seats (and the lone trolley, see below).
    const painted = withArt2d(SEAL_ROUTE_ART[id], (url) => {
      panel.style.backgroundImage = cssUrl(url);
      panel.classList.add('sl-painted');
    });
    // Each route is a relay: hands that only pass the note on (the word of zine page Z5).
    el('span', 'mg-sign sl-relay', panel, lineText('mg4.route.relay'));
    const extra = el('div', 'sl-extra', panel);
    if (id === 'r1') {
      // The trolley that refuses the note belongs to the bank, and orange never marks a bank
      // item. The painted aisle shows the trolley itself, so its copy is a cut of the aisle,
      // graded grey (seal.css); the lone trolley, painted grey, loads only when the aisle fails.
      const trolley = el('div', 'sl-trolley', extra);
      const picture = el('div', 'sl-trolley-art', trolley);
      void painted.then((shown) => {
        if (shown) {
          picture.style.backgroundImage = cssUrl(art2dUrl(SEAL_ROUTE_ART.r1));
          return;
        }
        void withArt2d(SEAL_ART.trolley, (url) => {
          picture.style.backgroundImage = cssUrl(url);
        });
      });
      el('span', 'mg-sign sl-trolley-sign', trolley, lineText('mg4.route.trolley'));
      el('span', 'mg-tag sl-bank-tag', trolley, lineText('mg4.route.trolley.bank'));
    } else if (id === 'r2') {
      const pen = art('sl-pen', extra, PEN_SVG);
      void withArt2d(SEAL_ART.pen, (url) => {
        pen.innerHTML = pictureOr(url, PEN_SVG);
      });
      el('span', 'mg-tag sl-broken', extra, lineText('mg4.route.broken'));
    } else {
      // The cockpit door; the crew member who passes the note on wears Master Hora's name.
      el('div', 'sl-door', extra);
      el('span', 'mg-tag sl-name', extra, lineText('mg4.tag'));
    }
    const copy = el('div', 'sl-copy', panel);
    const text = el('span', 'sl-copy-text', copy, lineText('mg4.napkin'));
    const seal = art('sl-copy-seal', copy, '');
    const mark = el('div', 'sl-mark', panel);
    routes.set(id, { root: panel, napkin: copy, text, seal, mark, ink: markEl(mark, null), extra });
  });
  let shownSeed = '';
  let engraved = -1;
  let face = -1;
  const sealResult = el('div', 'mg-view sl-result');
  const resultNapkin = el('div', 'sl-napkin sl-result-napkin', sealResult);
  el('span', 'sl-napkin-text', resultNapkin, lineText('mg4.napkin'));
  const resultSeal = art('sl-stamp', resultNapkin, '');
  markEl(el('div', 'sl-result-check', sealResult), 'tick');
  // The painted tray, pad and stone replace the CSS and code drawings once they have loaded.
  void withArt2d(SEAL_ART.tray, (url) => {
    tray.style.backgroundImage = cssUrl(url);
  });
  void withArt2d(SEAL_ART.pad, (url) => {
    pad.innerHTML = padArt(url);
  });
  // The painted napkin under every gm (tray, route copies, result); the words stay code.
  void withArt2d(SEAL_ART.napkin, (url) => {
    const copies = [...routes.values()].map((route) => route.napkin);
    for (const node of [napkin, resultNapkin, ...copies]) {
      node.style.setProperty('--sl-napkin-art', cssUrl(url));
      node.classList.add('sl-napkin-art');
    }
  });
  void withArt2d(SEAL_ART.bankNapkin, (url) => {
    bank.style.setProperty('--sl-bank-art', cssUrl(url));
    bank.classList.add('sl-bank-art');
  });
  // The die switches to its paintings only with all six faces, never half painted.
  void Promise.all(SEAL_DIE_ART.map((key) => loadArt2d(key))).then((images) => {
    if (!images.every((image) => image !== null)) return;
    diePictures = SEAL_DIE_ART.map((key) => art2dUrl(key));
    die.innerHTML = dieArt(Math.max(face, 0), diePictures);
  });
  void loadStoneArt().then((loaded) => {
    stoneArt = loaded;
    stone.innerHTML = stoneSvg(shownSeed || null, Math.max(engraved, 0), loaded);
  });
  useMarkArt([...[...routes.values()].map((route) => route.root), sealResult]);

  function placeAt(node: HTMLElement, x: number, y: number, rot = 0): void {
    node.style.left = `${x.toFixed(2)}%`;
    node.style.top = `${y.toFixed(2)}%`;
    const transform = rot === 0 ? '' : `rotate(${rot.toFixed(1)}deg)`;
    if (node.style.transform !== transform) node.style.transform = transform;
  }

  function drawRoutes(state: SealState, role: string): void {
    const s = state.stampAt === null ? -1 : state.t - state.stampAt;
    const seed = state.glyphSeed ?? PLAYER_DEFAULT_SEED;
    for (const [id, route] of routes) {
      const going = role === 'play' && s >= 0;
      show(route.napkin, going);
      if (!going) {
        show(route.mark, false);
        flag(route.root, 'sl-done', false);
        continue;
      }
      if (route.seal.dataset.seed !== seed) {
        route.seal.dataset.seed = seed;
        route.seal.innerHTML = sealSvg(sealGlyph(seed), SEAL_INK[SEAL_SIGNS]);
      }
      const times: Record<string, number> = {
        r1: SEAL_RELAY.refused,
        r2: SEAL_RELAY.forged,
        r3: SEAL_RELAY.delivered,
      };
      const reach = times[id];
      const k = reducedMotion ? (s >= reach ? 1 : 0) : ramp(0, reach, s);
      const end = s >= reach;
      flag(route.root, 'sl-done', end);
      if (id === 'r1') {
        placeAt(route.napkin, 6 + 44 * k, 44);
        setMark(route.ink, 'cross');
      } else if (id === 'r2') {
        // Out to the forger and back as "gn" with a cracked seal.
        const back = reducedMotion ? (end ? 1 : 0) : ramp(reach, reach + 0.5, s);
        placeAt(route.napkin, 6 + 40 * k - 30 * back, 44, end ? -8 : 0);
        route.text.textContent = lineText(end ? 'mg4.route.fake' : 'mg4.napkin');
        setMark(route.ink, null);
      } else {
        placeAt(route.napkin, 6 + 62 * k, 40 - 6 * Math.sin(Math.PI * k));
        setMark(route.ink, 'tick');
      }
      flag(route.napkin, 'sl-cracked', id === 'r2' && end);
      show(route.mark, end && id !== 'r2');
    }
  }

  return {
    element(panelId: string): HTMLElement | null {
      if (panelId === 'main') return root;
      if (panelId === 'seal') return sealResult;
      return routes.get(panelId)?.root ?? null;
    },
    anchor(panelId: string, id: string): { x: number; y: number; r: number } | null {
      if (panelId !== 'main') return null;
      const node = id === 'STONE' ? stone : id === 'PRINT' ? print : null;
      if (!node) return null;
      const box = node.getBoundingClientRect();
      const frame = root.getBoundingClientRect();
      return {
        x: box.left - frame.left + box.width / 2,
        y: box.top - frame.top + box.height / 2,
        r: box.width / 2,
      };
    },
    draw(state: SealState, frame: ViewFrame, role): void {
      const t = state.t;
      const setup = role === 'setup';
      const result = role === 'result';
      const playing = role === 'play' && !frame.holding;
      flag(root, 'sl-live', playing);
      show(print, setup);
      show(keyring, true);
      // The die rattles while rolling, then shows its face.
      const rolling = state.phase === 'rolling' && state.rollAt !== null;
      const shake = rolling && !reducedMotion ? Math.sin(t * 60) * 8 : 0;
      const nextFace = rolling ? Math.floor(t * 18) % 6 : state.rolledAt !== null ? 2 : 4;
      if (nextFace !== face) {
        face = nextFace;
        die.innerHTML = dieArt(face, diePictures);
      }
      die.style.transform = shake === 0 ? '' : `rotate(${shake.toFixed(1)}deg)`;
      flag(die, 'sl-glow', playing && state.phase === 'roll');
      const seed = state.glyphSeed ?? (result ? PLAYER_DEFAULT_SEED : null);
      const since = state.rolledAt === null ? -1 : t - state.rolledAt;
      const engrave = since < 0 ? 0 : reducedMotion ? 1 : ramp(0, 0.35, since);
      const level = Math.round(engrave * 10) / 10;
      if (seed !== shownSeed || level !== engraved) {
        shownSeed = seed ?? '';
        engraved = level;
        stone.innerHTML = stoneSvg(seed, level, stoneArt);
      }
      // The bank napkin: slides in from seat 2C, then a slap (OK) or a flick (ignored).
      const bankAt = state.bankAt;
      const slide = bankAt === null ? 0 : ramp(bankAt, bankAt + SEAL_SLIDE_S, t);
      const arrived = bankAt !== null && t >= bankAt ? 1 : 0;
      const inK = reducedMotion ? arrived : slide;
      const goneAt = state.bankGoneAt;
      const gone = goneAt === null ? 0 : reducedMotion ? 1 : ramp(goneAt, goneAt + 0.3, t);
      show(bank, playing && bankAt !== null && t >= bankAt && gone < 1);
      const tiltDeg = reducedMotion ? 0 : -4 - 30 * gone;
      placeAt(bank, -30 + 34 * inK - 40 * gone, 8 - 20 * gone, tiltDeg);
      flag(ok, 'mg-hit', playing && state.phase === 'bank' && bankIn(state));
      // The napkin to seal, and the purple seal once stamped.
      flag(napkin, 'sl-glow', playing && state.phase === 'seal');
      const stamped = state.stampAt !== null || result;
      if (stampMark.dataset.seed !== `${stamped}:${seed}`) {
        stampMark.dataset.seed = `${stamped}:${seed}`;
        stampMark.innerHTML = stamped && seed ? sealSvg(sealGlyph(seed), SEAL_INK[SEAL_SIGNS]) : '';
      }
      // The neighbour's hand: rolls and stamps for idle players, slaps or flicks the bank.
      let handAt: [number, number] | null = null;
      if (state.rollAuto && state.rollAt !== null && t < state.rollAt + SEAL_ROLL_S + 0.2) {
        handAt = [17, 58];
      } else if (state.bankGoneAt !== null && t < state.bankGoneAt + 0.4) {
        handAt = [10, 20];
      } else if (state.stampAuto && state.stampAt !== null && t < state.stampAt + 0.5) {
        handAt = [62, 50];
      }
      show(hand, playing && handAt !== null);
      if (handAt) placeAt(hand, handAt[0], handAt[1], state.bankGoneAt !== null ? -20 : 0);
      drawRoutes(state, role);
      if (resultSeal.dataset.seed !== seed) {
        resultSeal.dataset.seed = seed ?? '';
        resultSeal.innerHTML = sealSvg(sealGlyph(seed ?? PLAYER_DEFAULT_SEED), SEAL_INK[SEAL_SIGNS]);
      }
      const list: Word[] = [];
      if (role === 'play') {
        for (const event of recent(state.events, t, 0.9, ['roll', 'nope', 'stamp', 'forged'])) {
          const id = `e${event.n}`;
          if (event.kind === 'roll') {
            const text = lineText('mg4.sfx.dice');
            list.push({ id, text, x: 28, y: 60, className: 'mg-sfx-small', rotateDeg: tilt(id) });
          } else if (event.kind === 'nope') {
            list.push({ id, text: lineText('mg4.sfx.nope'), x: 22, y: 30,
              className: 'mg-sfx-orange', rotateDeg: tilt(id) });
          } else if (event.kind === 'stamp') {
            list.push({ id, text: lineText('mg4.sfx.stamp'), x: 72, y: 50,
              className: 'mg-sfx-purple', rotateDeg: tilt(id) });
          }
        }
      }
      words.set(list);
      for (const [id, route] of routes) {
        const cracked = recent(state.events, t, 0.8, ['forged']).length > 0;
        flag(route.root, 'sl-krrk', role === 'play' && id === 'r2' && cracked);
      }
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      words.clear();
      root.remove();
      sealResult.remove();
      for (const route of routes.values()) route.root.remove();
    },
  };
}

/** SEAL! as the frame runs it. */
export const SEAL_GAME: MinigameDef<SealState, SealResult> = {
  rules: SEAL_RULES,
  createView: createSealView,
  apply: (results, result) => ({
    ...results,
    glyphSeed: result.glyphSeed,
    gmDelivered: result.gmDelivered,
  }),
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'roll':
        return 'rattle';
      case 'slap':
        return 'slap';
      case 'flick':
        return 'fwip';
      case 'nope':
        return 'nope';
      case 'stamp':
        return 'stamp';
      case 'refused':
        return 'bonk';
      case 'forged':
        return 'krrk';
      case 'delivered':
        return 'ding';
      default:
        return null;
    }
  },
};
