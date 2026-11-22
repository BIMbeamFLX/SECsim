/**
 * DECLINE! view: the calendar of the Time-Savings Bank drawn over the frozen office panel, the
 * invitation cards with a big grey ACCEPT and a small orange cross, the wall clock inset, the
 * desk strip where kept hours land as orange flowers, and the ceiling haze that thickens with
 * every accepted card. Words from lines.ts; positions in percent of the panel.
 */
import './decline.css';
import type { SfxName } from '../engine/types';
import { lineText } from '../script/text';
import {
  acceptedCount,
  DECLINE_BLOCK_MIN,
  DECLINE_CARDS,
  DECLINE_FLOWER_S,
  DECLINE_RULES,
  DECLINE_START_MIN,
  type DeclineResult,
  type DeclineState,
  declineClock,
  LUNCH_CARD,
} from './decline';
import {
  art,
  el,
  flag,
  INK,
  ORANGE,
  PAPER,
  ramp,
  recent,
  shift,
  show,
  target,
  targetBoxes,
  tilt,
  type Word,
  wordLayer,
} from './draw';
import type { GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** Line keys of the cards in the order they arrive. */
const CARD_KEYS = [
  'mg1.card.1',
  'mg1.card.2',
  'mg1.card.3',
  'mg1.card.4',
  'mg1.card.5',
  'mg1.card.6',
  'mg1.card.7',
  'mg1.card.8',
] as const;

/** Sheet of the calendar and its rows, percent of the panel. */
const SHEET = { x: 15, y: 9, w: 56, h: 76 } as const;
const HEADER_H = 7.5;
const ROW_H = (SHEET.h - HEADER_H - 2) / DECLINE_CARDS;
/** Desk strip at the bottom where flowers land. */
const DESK_Y = 90;

/** Clock face as SVG with the hands at a time. */
export function clockFace(minutes: number): string {
  const m = ((minutes % 720) + 720) % 720;
  const hour = (m / 720) * Math.PI * 2;
  const minute = ((m % 60) / 60) * Math.PI * 2;
  const hand = (a: number, l: number, w: number): string =>
    `<line x1="50" y1="50" x2="${(50 + Math.sin(a) * l).toFixed(1)}" ` +
    `y2="${(50 - Math.cos(a) * l).toFixed(1)}" stroke="${INK}" stroke-width="${w}" ` +
    'stroke-linecap="round"/>';
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const p = (r: number): string =>
      `${(50 + Math.sin(a) * r).toFixed(1)} ${(50 - Math.cos(a) * r).toFixed(1)}`;
    return `<path d="M${p(37)}L${p(44)}" stroke="${INK}" stroke-width="3"/>`;
  }).join('');
  return (
    `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" ` +
    `fill="${PAPER}" stroke="${INK}" stroke-width="6"/>${ticks}${hand(hour, 24, 6)}` +
    `${hand(minute, 36, 4)}<circle cx="50" cy="50" r="4" fill="${INK}"/></svg>`
  );
}

/** An orange hour flower with a short stem, as SVG. */
export function flowerSvg(): string {
  const petals = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const x = 20 + Math.cos(a) * 8;
    const y = 16 + Math.sin(a) * 8;
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6.5" ry="5" ` +
      `transform="rotate(${((a * 180) / Math.PI).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" ` +
      `fill="${ORANGE}" stroke="${INK}" stroke-width="2"/>`;
  }).join('');
  return (
    '<svg viewBox="0 0 40 48" aria-hidden="true">' +
    `<path d="M20 22q-2 12 1 24" fill="none" stroke="${INK}" stroke-width="2.5"/>` +
    `<path d="M21 36q7-5 11-2q-5 5-11 4z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>` +
    `${petals}<circle cx="20" cy="16" r="4.5" fill="${INK}"/></svg>`
  );
}

/** Clock time of a slot as h:mm (the bank's half hours run 31 minutes). */
function slotTime(i: number): string {
  const minutes = Math.round(DECLINE_START_MIN + i * DECLINE_BLOCK_MIN);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Where the flower of card i rests on the desk, percent of the panel. */
function deskSpot(i: number): { x: number; y: number } {
  return { x: 6 + i * 4.6 + (i % 2) * 1.2, y: DESK_Y + (i % 3) * 1.1 };
}

/** Centre of the cross of card i, percent of the panel. */
function crossSpot(i: number, dodged: boolean): { x: number; y: number } {
  const x = SHEET.x + SHEET.w * (dodged ? 0.17 : 0.95);
  return { x, y: SHEET.y + HEADER_H + (i + 0.5) * ROW_H };
}

/** Build the DECLINE! view. */
export function createDeclineView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<DeclineState> {
  const root = el('div', 'mg-view mg-decline');
  root.classList.toggle('mg-reduced', reducedMotion);
  const haze = el('div', 'dc-haze', root);
  const sheet = el('div', 'dc-sheet', root);
  const head = el('div', 'dc-head', sheet);
  el('span', 'dc-title', head, lineText('office.screen.calendar.title'));
  el('span', 'dc-from', head, lineText('mg1.sender'));
  const rows = CARD_KEYS.map((key, i) => {
    const row = el('div', 'dc-row', sheet);
    row.style.top = `${(((HEADER_H + i * ROW_H) / SHEET.h) * 100).toFixed(2)}%`;
    row.style.height = `${((ROW_H / SHEET.h) * 100).toFixed(2)}%`;
    el('span', 'dc-time', row, slotTime(i));
    const card = el('div', 'dc-card', row);
    const text = el('div', 'dc-text', card);
    el('span', 'dc-name', text, lineText(key));
    if (key === 'mg1.card.5') el('span', 'dc-fine', text, lineText('mg1.card.5.fine'));
    const accept = el('span', 'dc-accept', card, lineText('mg1.accept'));
    target(accept, `accept:${i}`, send);
    const cross = el('span', 'dc-x', card, '✕');
    target(cross, `x:${i}`, send, i === LUNCH_CARD);
    const stamp = el('span', 'dc-stamp', card, lineText('mg1.sfx.accept'));
    const mandatory =
      i === LUNCH_CARD ? el('span', 'dc-mandatory', card, lineText('mg1.stamp.mandatory')) : null;
    row.hidden = true;
    return { row, card, accept, cross, stamp, mandatory };
  });
  const clock = art('dc-clock', root, clockFace(DECLINE_START_MIN));
  const desk = el('div', 'dc-desk', root);
  el('div', 'dc-desk-edge', desk);
  const flowers = Array.from({ length: DECLINE_CARDS }, () => {
    const node = art('dc-flower', root, flowerSvg());
    node.hidden = true;
    return node;
  });
  const words = wordLayer(root);
  let lastMinutes = -1;

  return {
    element(panelId: string): HTMLElement | null {
      return panelId === 'main' ? root : null;
    },
    draw(state: DeclineState, _frame: ViewFrame, role): void {
      const t = state.t;
      const result = role === 'result';
      const accepted = acceptedCount(state);
      haze.style.opacity = Math.min(0.12 + 0.1 * accepted, 0.92).toFixed(3);
      state.cards.forEach((card, i) => {
        const view = rows[i];
        const arrived = card.arriveAt !== null && role !== 'setup';
        show(view.row, arrived);
        if (!arrived) return;
        const age = result ? 9 : t - (card.arriveAt ?? 0);
        const slide = reducedMotion ? 0 : (1 - ramp(0, 0.2, age)) * 30;
        view.card.style.opacity = reducedMotion ? ramp(0, 0.2, age).toFixed(2) : '1';
        flag(view.card, 'dc-accepted', card.decided === 'accept');
        flag(view.card, 'dc-declined', card.decided === 'decline');
        flag(view.card, 'dc-open', card.decided === null);
        const dodged = i === LUNCH_CARD && state.lunchGag && !reducedMotion;
        flag(view.card, 'dc-dodged', dodged);
        if (view.mandatory) {
          const since = state.events.find((event) => event.kind === 'mandatory')?.at;
          show(view.mandatory, since !== undefined && card.decided === null);
        }
        if (card.decided === 'decline' && result) {
          // The result keeps the whole day readable: declined cards struck through in orange.
          view.card.style.opacity = '1';
          shift(view.card, 0);
        } else if (card.decided === 'decline') {
          const gone = ramp(0, 0.3, t - card.decidedAt);
          view.card.style.opacity = (1 - gone).toFixed(2);
          shift(view.card, slide, 0, 0, 1 + 0.06 * gone);
        } else {
          shift(view.card, slide);
        }
      });
      // Flowers: fall from the cross of the declined card to its spot on the desk.
      state.cards.forEach((card, i) => {
        const node = flowers[i];
        const declined = card.decided === 'decline' && role !== 'setup';
        show(node, declined);
        if (!declined) return;
        const from = crossSpot(i, i === LUNCH_CARD && state.lunchGag && !reducedMotion);
        const to = deskSpot(i);
        const k = result ? 1 : ramp(0, DECLINE_FLOWER_S, t - card.decidedAt);
        const x = from.x + (to.x - from.x) * k;
        const y = from.y + (to.y - from.y) * k * k;
        node.style.left = `${x.toFixed(2)}%`;
        node.style.top = `${y.toFixed(2)}%`;
        // Kept hours lean towards the phone (right) once they rest.
        shift(node, -50, -90, k >= 1 ? 8 : (1 - k) * 160);
      });
      const minutes = result
        ? DECLINE_START_MIN + DECLINE_CARDS * DECLINE_BLOCK_MIN
        : declineClock(state);
      const shown = Math.round(minutes);
      if (shown !== lastMinutes) {
        lastMinutes = shown;
        clock.innerHTML = clockFace(minutes);
      }
      const list: Word[] = [];
      if (!result && role === 'play') {
        const kinds = ['decline', 'flower', 'accept'];
        for (const event of recent(state.events, t, 0.7, kinds)) {
          const i = Number(event.target ?? 0);
          const id = `e${event.n}`;
          if (event.kind === 'decline') {
            const at = crossSpot(i, i === LUNCH_CARD && state.lunchGag && !reducedMotion);
            list.push({ id, text: lineText('mg1.sfx.decline'), x: at.x, y: at.y - 4,
              className: 'mg-sfx-orange', rotateDeg: tilt(id) });
          } else if (event.kind === 'flower') {
            const at = deskSpot(i);
            list.push({ id, text: lineText('mg1.sfx.flower'), x: at.x + 2, y: at.y - 9,
              className: 'mg-sfx-small mg-sfx-orange', rotateDeg: tilt(id) });
          } else if (event.kind === 'accept') {
            list.push({ id, text: lineText('mg1.sfx.tick'), x: 82, y: 33,
              className: 'mg-sfx-small', rotateDeg: tilt(id) });
          }
        }
      }
      words.set(list);
      const jolt = !reducedMotion && recent(state.events, t, 0.18, ['accept']).length > 0;
      flag(clock, 'dc-jolt', jolt);
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      words.clear();
      root.remove();
    },
  };
}

/** DECLINE! as the frame runs it: rules, view, sounds, result and its result-shot variant. */
export const DECLINE_GAME: MinigameDef<DeclineState, DeclineResult> = {
  rules: DECLINE_RULES,
  createView: createDeclineView,
  apply: (results, result) => ({ ...results, declined: result.declined }),
  variant: (results) => (results.declined > 0 ? 'some' : 'none'),
  values: (results) => ({ minutes: String(30 * results.declined) }),
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'decline':
        return 'fwip';
      case 'flower':
        return 'plink';
      case 'accept':
        return 'chunk';
      case 'dodge':
        return 'whoosh';
      case 'mandatory':
        return 'stamp';
      default:
        return null;
    }
  },
};
