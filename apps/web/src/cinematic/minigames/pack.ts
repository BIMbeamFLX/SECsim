/**
 * PACK! (mg2, INTRO.md section 5.2), pure rules. The suitcase is a 6 x 4 grid; eight things lie
 * on the bed. Drag one into the grid, click it (it jumps into the first free place) or press
 * Enter (the next one). Two laptops, a shirt, an adapter tower and the MANDATORY bat fit; the
 * knot of 14 cables springs open over four cells; the keyring hops back out: the badge drops
 * into the bin, the keys go into the pocket ("Some things you don't check in."); the antenna
 * is too long, gets a FOR LATER note and leans by the door. Then the lid tries to close:
 * KA-CHUNK... NOPE. Idle players get a hand that packs for them. Teaches: your keys stay with
 * you; the case has a fixed size (and the cohort laughs at its own cables).
 */
import type { Rng } from '../../util/random';
import {
  baseState,
  emit,
  type GameStateBase,
  type MinigameInput,
  type MinigameRules,
} from './types';

/** Grid of the suitcase: columns and rows. */
export const PACK_COLS = 6;
export const PACK_ROWS = 4;
/** Play window, seconds (mg2 is 11.5 s). */
export const PACK_WINDOW_S = 11.5;
/**
 * The helping hand waits this long before the player's first own move: a newcomer looks at the
 * bed first (jury 2026-11-22: after 2 s the hand took every thing the player reached for) ...
 */
export const PACK_FIRST_IDLE_S = 4;
/** ... and this long without input after a move of the player's ... */
export const PACK_IDLE_S = 2.5;
/** ... and then packs one more every this many seconds. */
export const PACK_AUTO_EVERY_S = 0.75;
/** The knot springs open this long after it lands. */
export const PACK_SPRING_S = 0.3;
/** The keys hop out this long after they land; the badge drops and the keys fly after it. */
export const PACK_HOP_S = 0.35;
/** The keys caption shows from the hop for this long (its reading time and a little). */
export const PACK_CAPTION_S = 2.6;
/** The lid tries to close this long after the last item. */
export const PACK_LID_DELAY_S = 0.35;
/** The play may end this long after the lid said NOPE. */
export const PACK_LID_S = 1.1;

/** The things on the bed. */
export type PackItemId =
  | 'laptop'
  | 'keys'
  | 'shirt'
  | 'laptop2'
  | 'cables'
  | 'antenna'
  | 'adapter'
  | 'bat';

/** Order in which Enter and the helping hand pack: keys early, so their line can be read. */
export const PACK_ORDER: readonly PackItemId[] = [
  'laptop',
  'keys',
  'shirt',
  'laptop2',
  'cables',
  'antenna',
  'adapter',
  'bat',
];

/** Footprints in cells (the knot lands as one cell and springs to its full size). */
export const PACK_SIZE: Readonly<Record<PackItemId, { w: number; h: number }>> = {
  laptop: { w: 3, h: 2 },
  keys: { w: 1, h: 1 },
  shirt: { w: 2, h: 2 },
  laptop2: { w: 3, h: 2 },
  cables: { w: 2, h: 2 },
  antenna: { w: 7, h: 1 },
  adapter: { w: 1, h: 2 },
  bat: { w: 1, h: 2 },
};

/** Where an item ends up. */
export type PackFate = 'bed' | 'case' | 'pocket' | 'door';

/** One item. */
export interface PackItem {
  id: PackItemId;
  fate: PackFate;
  /** Top left cell in the case (case items, and where the keys and antenna landed first). */
  col: number;
  row: number;
  /** Play seconds it was handled. */
  at: number;
  /** Packed by the helping hand. */
  auto: boolean;
  /** Did not fit anywhere and sits on top of the others. */
  squeezed: boolean;
}

/** State of PACK. */
export interface PackState extends GameStateBase {
  items: PackItem[];
  /** Play seconds the helping hand packed last. */
  autoAt: number;
  /** The thing under the pointer or in the hand of the player: the helping hand leaves it. */
  held: PackItemId | null;
  /** When the keys hopped out, the badge landed, the lid tried. */
  keysAt: number | null;
  badgeAt: number | null;
  knotAt: number | null;
  lidAt: number | null;
  doneAt: number | null;
}

/** PACK has one outcome: everything packed the cohort way. */
export interface PackResult {
  packed: true;
}

/** True if the cells of a footprint at (col, row) are inside the grid and free. */
export function fits(
  state: PackState,
  w: number,
  h: number,
  col: number,
  row: number,
  ignore?: PackItemId,
): boolean {
  if (col < 0 || row < 0 || col + w > PACK_COLS || row + h > PACK_ROWS) return false;
  for (const item of state.items) {
    if (item.fate !== 'case' || item.id === ignore || item.squeezed) continue;
    const size = PACK_SIZE[item.id];
    const overlapX = col < item.col + size.w && item.col < col + w;
    const overlapY = row < item.row + size.h && item.row < row + h;
    if (overlapX && overlapY) return false;
  }
  return true;
}

/** First free place of a footprint, reading order; null if it fits nowhere. */
export function firstFit(state: PackState, w: number, h: number): [number, number] | null {
  for (let row = 0; row <= PACK_ROWS - h; row += 1) {
    for (let col = 0; col <= PACK_COLS - w; col += 1) {
      if (fits(state, w, h, col, row)) return [col, row];
    }
  }
  return null;
}

/** Free place of a footprint nearest to a cell; null if it fits nowhere. */
export function nearestFit(
  state: PackState,
  w: number,
  h: number,
  col: number,
  row: number,
): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= PACK_ROWS - h; r += 1) {
    for (let c = 0; c <= PACK_COLS - w; c += 1) {
      if (!fits(state, w, h, c, r)) continue;
      const d = (c - col) ** 2 + (r - row) ** 2;
      if (d < bestD) {
        bestD = d;
        best = [c, r];
      }
    }
  }
  return best;
}

function item(state: PackState, id: PackItemId): PackItem {
  return state.items.find((entry) => entry.id === id) as PackItem;
}

/** Pack one item: into the grid (at a cell if given), or its own way for keys and antenna. */
function handle(
  state: PackState,
  id: PackItemId,
  auto: boolean,
  cell?: [number, number],
): boolean {
  const entry = item(state, id);
  if (entry.fate !== 'bed') return false;
  entry.at = state.t;
  entry.auto = auto;
  const at = cell ?? [0, 0];
  entry.col = Math.min(Math.max(at[0], 0), PACK_COLS - 1);
  entry.row = Math.min(Math.max(at[1], 0), PACK_ROWS - 1);
  if (id === 'keys') {
    // They go in for a moment, then hop out again (the rest follows in step()).
    entry.fate = 'pocket';
    state.keysAt = state.t;
    emit(state, 'pack', id);
    return true;
  }
  if (id === 'antenna') {
    entry.fate = 'door';
    emit(state, 'slap', id);
    return true;
  }
  const { w, h } = PACK_SIZE[id];
  const place = cell ? nearestFit(state, w, h, cell[0], cell[1]) : firstFit(state, w, h);
  entry.fate = 'case';
  if (place) {
    [entry.col, entry.row] = place;
  } else {
    // Full: it goes on top anyway. The lid will have an opinion.
    entry.squeezed = true;
    emit(state, 'squeeze', id);
  }
  if (id === 'cables') state.knotAt = state.t;
  emit(state, 'pack', id);
  return true;
}

/** Next thing still on the bed in packing order, never the one the player holds. */
function nextOnBed(state: PackState, skip: PackItemId | null = null): PackItemId | null {
  return PACK_ORDER.find((id) => id !== skip && item(state, id).fate === 'bed') ?? null;
}

/** True if a footprint at (col, row) lies at least partly over the case. */
export function overCase(id: PackItemId, col: number, row: number): boolean {
  const { w, h } = PACK_SIZE[id];
  return col + w > 0 && col < PACK_COLS && row + h > 0 && row < PACK_ROWS;
}

function input(state: PackState, event: MinigameInput): boolean {
  if (event.kind === 'press' && event.target === 'enter') {
    const next = nextOnBed(state);
    return next !== null && handle(state, next, false);
  }
  const [kind, raw] = event.target.split(':');
  if (kind !== 'item' || !(PACK_ORDER as readonly string[]).includes(raw)) return false;
  const id = raw as PackItemId;
  if (event.kind === 'press') return handle(state, id, false);
  if (event.kind === 'drop') {
    const col = Math.floor(event.x ?? -100);
    const row = Math.floor(event.y ?? -100);
    // Let go beside the case: it goes back to the bed (nothing happens). Any part over the case
    // counts as in it: the seven-cell antenna held by its middle still gets its note.
    if (!overCase(id, col, row)) {
      emit(state, 'return', id);
      return false;
    }
    const cell: [number, number] = [
      Math.min(Math.max(col, 0), PACK_COLS - 1),
      Math.min(Math.max(row, 0), PACK_ROWS - 1),
    ];
    return handle(state, id, false, cell);
  }
  return false;
}

/** The pointer is over a thing on the bed (or drags it), or over none ('item:'). */
function hover(state: PackState, event: MinigameInput): void {
  const raw = event.target.split(':')[1] ?? '';
  state.held = (PACK_ORDER as readonly string[]).includes(raw) ? (raw as PackItemId) : null;
}

/** The rules of PACK. */
export const PACK_RULES: MinigameRules<PackState, PackResult> = {
  id: 'pack',
  windowS: PACK_WINDOW_S,
  defaultResult: { packed: true },

  init(_rng: Rng, reducedMotion: boolean): PackState {
    return {
      ...baseState(reducedMotion),
      items: PACK_ORDER.map((id) => ({
        id,
        fate: 'bed' as PackFate,
        col: 0,
        row: 0,
        at: 0,
        auto: false,
        squeezed: false,
      })),
      autoAt: -1,
      held: null,
      keysAt: null,
      badgeAt: null,
      knotAt: null,
      lidAt: null,
      doneAt: null,
    };
  },

  step(state, dt, inputs): PackState {
    for (const event of inputs) {
      if (state.lidAt !== null) break;
      if (event.kind === 'hover') {
        hover(state, event);
        continue;
      }
      if (input(state, event)) {
        state.inputs += 1;
        state.idleS = 0;
      }
      if (event.kind === 'drop') state.held = null;
    }
    state.t += dt;
    state.idleS += dt;
    // The helping hand: after a pause, one item, then the next while the player waits. It never
    // takes the thing the player is reaching for.
    const patience = state.inputs === 0 ? PACK_FIRST_IDLE_S : PACK_IDLE_S;
    if (state.lidAt === null && state.idleS >= patience) {
      const due = state.autoAt < 0 || state.t - state.autoAt >= PACK_AUTO_EVERY_S;
      const next = nextOnBed(state, state.held);
      if (due && next) {
        handle(state, next, true);
        state.autoAt = state.t;
      }
    }
    if (state.knotAt !== null && state.t >= state.knotAt + PACK_SPRING_S && !knotSprung(state)) {
      emit(state, 'sproing', 'cables');
    }
    const hop = state.keysAt !== null && state.t >= state.keysAt + PACK_HOP_S;
    if (hop && state.badgeAt === null) {
      state.badgeAt = state.t;
      emit(state, 'boing', 'keys');
      emit(state, 'bonk', 'badge');
    }
    const handled = state.items.every((entry) => entry.fate !== 'bed');
    if (handled && state.lidAt === null) {
      const last = Math.max(...state.items.map((entry) => entry.at));
      if (state.t >= last + PACK_LID_DELAY_S) {
        state.lidAt = state.t;
        emit(state, 'lid');
      }
    }
    if (state.lidAt !== null && state.t >= state.lidAt + 0.3) {
      if (!state.events.some((event) => event.kind === 'nope')) emit(state, 'nope');
    }
    if (state.lidAt !== null && state.doneAt === null) {
      const read = state.badgeAt === null || state.t >= state.badgeAt + PACK_CAPTION_S;
      if (state.t >= state.lidAt + PACK_LID_S && read) state.doneAt = state.t;
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): PackState {
    for (const id of PACK_ORDER) {
      if (item(state, id).fate === 'bed') handle(state, id, true);
    }
    if (state.keysAt !== null && state.badgeAt === null) {
      state.badgeAt = state.t;
      emit(state, 'boing', 'keys');
      emit(state, 'bonk', 'badge');
    }
    if (state.knotAt !== null && !knotSprung(state)) emit(state, 'sproing', 'cables');
    if (state.lidAt === null) {
      state.lidAt = state.t;
      emit(state, 'lid');
    }
    state.doneAt ??= state.t;
    return state;
  },

  result(): PackResult {
    return { packed: true };
  },

  lines(state): readonly string[] {
    const at = state.badgeAt;
    return at !== null && state.t < at + PACK_CAPTION_S ? ['mg2.cap.keys'] : [];
  },
};

/** True once the knot of cables has sprung open. */
export function knotSprung(state: PackState): boolean {
  return state.events.some((event) => event.kind === 'sproing');
}
