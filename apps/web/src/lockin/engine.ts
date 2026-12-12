/**
 * The W1 lock-in room as a pure reducer (docs/DEMO-DAY.md §3 to §5): items, hotspots,
 * combinations, locks, lamps and who solved what. No DOM, no clock, no randomness: the same
 * actions give the same state, so tests can search every path and the save is the action log.
 */
import {
  BANK_PAGE,
  CODES,
  FIRST_PREV,
  HELP,
  ICONS,
  KEYS,
  type Line,
  NOTES,
  PAGES,
  PRINTED_PAGE,
  T,
  WALLS,
} from './rooms/w1';
import { printOf } from './sha256';

/** The four puzzles: the tutorial and one per lamp. */
export type Puzzle = 'boxes' | 'key' | 'ledger' | 'coins';
/** The three lamps on the coffee machine. */
export type Lamp = 'key' | 'ledger' | 'coins';
/** Who solved a puzzle; anything but "self" is shared credit or a shortcut. */
export type Solver = 'self' | 'sandwich' | 'bitblitboi' | 'clanker' | 'bank';
/** The four walls; one fixed camera each. */
export type Wall = keyof typeof WALLS;
/** A note on the cork board. */
export type NoteId = keyof typeof NOTES;
/** Something the player can hold. */
export type ItemId = 'fob' | 'slip' | `note-${NoteId}` | 'printed' | 'real-card' | 'shadrach-page';
/** A thing in the room to examine or use an item on. */
export type HotspotId = (typeof WALLS)[Wall][number][0] | `note-${NoteId}` | 'running';
/** What the checker compares a note's stamp against. */
export type Against = 'printed' | 'captain';

/** Everything that can happen in the room. */
export type Action =
  | { type: 'examine'; target: HotspotId }
  | { type: 'use'; item: ItemId; target: HotspotId; by?: 'sandwich' }
  | { type: 'combine'; a: ItemId; b: ItemId }
  | { type: 'detach' }
  | { type: 'dial'; lock: 'drawer' | 'glass' | 'checker'; code: string }
  | { type: 'press'; page: number }
  | { type: 'hint'; puzzle?: Puzzle | 'brew' }
  | { type: 'bitblitboi'; puzzle?: Puzzle | 'brew' }
  | { type: 'clanker'; puzzle?: Puzzle | 'brew' }
  | { type: 'bank' }
  | { type: 'brew' };

/** A checker receipt: what the note was checked against and the result. */
export interface Receipt {
  against: Against;
  green: boolean;
}

/** The whole room. Plain data: JSON round-trips it. */
export interface RoomState {
  /** Items in hand, at most INVENTORY_SLOTS. */
  held: ItemId[];
  /** Your box is open (the coin slip came out). */
  box: boolean;
  /** The note clipped to the coin slip. */
  clip: NoteId | null;
  /** Who stamped the slip since the last clip. */
  stamp: 'you' | 'brainorb' | null;
  /** Checker receipt of the note in hand; it goes back to the board with the note. */
  noteReceipt: Receipt | null;
  /** Checker receipt of the clipped order; it travels with the note onto the slip. */
  receipt: Receipt | null;
  wheel: Against;
  drawer: boolean;
  /** Pages pressed since the last change to the book, 1 to 6. */
  pressed: number[];
  page3: 'bank' | 'shadrach';
  /** Shadrach has handed over his old copy of page 3. */
  shadrachGave: boolean;
  glass: boolean;
  /** The rule card in the coffee machine. */
  card: 'bank' | 'real';
  /** Who solved what; null while open. */
  solved: Record<Puzzle, Solver | null>;
  /** BitBlitBoi helped with this puzzle: its lamp counts as shared credit. */
  bitHelped: Record<Puzzle, boolean>;
  /** A clanker shortcut whose side effect waits for Friday. */
  clanker: Lamp | null;
  brewed: boolean;
  /** Hint tiers given per puzzle, 0 to 3. */
  hints: Record<Puzzle | 'brew', number>;
  /** The puzzle of the hotspot seen last; help goes there. */
  focus: Puzzle | null;
}

/** The result of one action: the next state and what the room says. */
export interface Step {
  state: RoomState;
  lines: Line[];
  /** False if nothing changed except what is said. */
  changed: boolean;
}

/** Inventory size (§6). */
export const INVENTORY_SLOTS = 6;
/** Order in which help moves on to the next open puzzle. */
export const PUZZLES: readonly Puzzle[] = ['boxes', 'key', 'ledger', 'coins'];
/** The lamps, left to right on the machine. */
export const LAMPS: readonly Lamp[] = ['key', 'ledger', 'coins'];
/** Walls in turning order (D turns right). */
export const WALL_ORDER: readonly Wall[] = ['north', 'east', 'south', 'west'];

/** The wall each hotspot hangs on. */
export function wallOf(target: HotspotId): Wall {
  if (target.startsWith('note-') || target === 'running') return 'east';
  for (const wall of WALL_ORDER) {
    if (WALLS[wall].some(([id]) => id === target)) return wall;
  }
  return 'north';
}

/** The puzzle a hotspot belongs to, or null for the machine, the bank and decoration. */
export function puzzleOf(target: HotspotId): Puzzle | null {
  if (target === 'box-you' || target === 'box-brainorb' || target === 'masterkey') return 'boxes';
  const ledgerSpots: HotspotId[] = ['book', 'press', 'shadrach', 'node-shadrach'];
  if (ledgerSpots.includes(target)) {
    return 'ledger';
  }
  if (target === 'glass' || target === 'printer' || target === 'node-bitblitboi') return 'coins';
  if (wallOf(target) === 'east' || target === 'keywall' || target === 'recovery') return 'key';
  return null;
}

/** A fresh room. */
export function createRoom(): RoomState {
  const none = { boxes: null, key: null, ledger: null, coins: null };
  return {
    held: ['fob'],
    box: false,
    clip: null,
    stamp: null,
    noteReceipt: null,
    receipt: null,
    wheel: 'printed',
    drawer: false,
    pressed: [],
    page3: 'bank',
    shadrachGave: false,
    glass: false,
    card: 'bank',
    solved: none,
    bitHelped: { boxes: false, key: false, ledger: false, coins: false },
    clanker: null,
    brewed: false,
    hints: { boxes: 0, key: 0, ledger: 0, coins: 0, brew: 0 },
    focus: null,
  };
}

/** True once all three lamps are green. */
export function allLit(state: RoomState): boolean {
  return LAMPS.every((lamp) => state.solved[lamp] !== null);
}

/** The puzzle help goes to: the focused one if open, else the first open one, else brewing. */
export function activePuzzle(state: RoomState): Puzzle | 'brew' | 'done' {
  if (state.brewed) return 'done';
  let focus = state.focus;
  if (focus === 'key' && !state.box) focus = 'boxes';
  if (focus && state.solved[focus] === null) return focus;
  return PUZZLES.find((puzzle) => state.solved[puzzle] === null) ?? 'brew';
}

/** Icon names of a print, e.g. "anchor star anchor parrot". */
export function iconNames(print: string): string {
  return [...print].map((digit) => ICONS[Number(digit)]).join(' ');
}

/** The text a key's pattern is printed from. */
export function keyText(who: keyof typeof KEYS): string {
  return `Key of ${KEYS[who].who}. Salt: ${KEYS[who].salt}`;
}

/** The book page n (1 to 6) as it lies in the book now, with its full printed text. */
export function pageOf(state: RoomState, n: number): { body: string; text: string; prev: string } {
  const page = n === 3 && state.page3 === 'bank' ? BANK_PAGE : PAGES[n - 1];
  // The clanker re-pressed every page after 3 onto the bank's page: a tidy book of its own.
  const resealed = state.clanker === 'ledger' && n > 3;
  const prev = n === 1 ? FIRST_PREV : resealed ? pagePrint(state, n - 1) : PAGES[n - 2].print;
  return { body: page.body, text: pageText(n, page.body, prev, page.seal), prev };
}

/** The text a page is printed from. */
export function pageText(n: number, body: string, prev: string, seal: number): string {
  return `Page ${n}\n${body}\nPage before: ${prev}\nSeal: ${seal}`;
}

/** The printer's page 7 text. */
export function printedText(): string {
  return pageText(7, PRINTED_PAGE.body, PAGES[5].print, PRINTED_PAGE.seal);
}

/** Print of page n as it lies in the book now. */
export function pagePrint(state: RoomState, n: number): string {
  return printOf(pageOf(state, n).text);
}

/** True if the checker rings green for this note against this pattern. */
export function verdict(note: NoteId, against: Against): boolean {
  if (note === 'b') return false;
  if (note === 'c') return against === 'printed';
  return true;
}

type Draft = RoomState;

const flag = (value: boolean): string => (value ? '1' : '0');
const receiptKey = (r: Receipt | null): string => (r ? `${r.against[0]}${flag(r.green)}` : '-');

/**
 * A compact key of a state. full adds hints and focus; without them the key names what the
 * rules read, so the solvability search treats states that differ only in help text as one.
 * Pages pressed count only for page 3 there: no rule reads another page's press.
 */
export function stateKey(s: RoomState, full = false): string {
  const solved = PUZZLES.map((p) =>
    s.solved[p] === 'sandwich' ? 'S' : (s.solved[p]?.[0] ?? '-'),
  ).join('');
  const helped = PUZZLES.map((p) => flag(s.bitHelped[p]));
  if (full) {
    return [
      s.held.join(','),
      flag(s.box),
      s.clip ?? '-',
      s.stamp ?? '-',
      receiptKey(s.noteReceipt),
      receiptKey(s.receipt),
      s.wheel,
      flag(s.drawer),
      s.pressed.join(''),
      s.page3,
      flag(s.shadrachGave),
      flag(s.glass),
      s.card,
      solved,
      helped.join(''),
      s.clanker ?? '-',
      flag(s.brewed),
      Object.values(s.hints).join(''),
      s.focus ?? '-',
    ].join('|');
  }
  // A green lamp locks its devices, so no rule reads what is left of its puzzle: drop it.
  const key = s.solved.key !== null;
  const ledger = s.solved.ledger !== null;
  const coins = s.solved.coins !== null;
  const held = s.held.filter(
    (item) =>
      !(key && item.startsWith('note-')) &&
      !(ledger && item === 'shadrach-page') &&
      !(coins && (item === 'printed' || item === 'real-card')),
  );
  const keyPart = [s.clip ?? '-', s.stamp ?? '-', receiptKey(s.noteReceipt)];
  keyPart.push(receiptKey(s.receipt), s.wheel, helped[1]);
  return [
    held.sort().join(','),
    flag(s.box),
    flag(s.drawer),
    solved,
    s.clanker ?? '-',
    flag(s.brewed),
    s.solved.boxes ? '*' : helped[0],
    key ? '*' : keyPart.join(''),
    ledger ? '*' : [flag(s.pressed.includes(3)), s.page3, flag(s.shadrachGave), helped[2]].join(''),
    coins ? '*' : [flag(s.glass), s.card, helped[3]].join(''),
  ].join('|');
}

function clone(state: RoomState): Draft {
  return {
    ...state,
    held: [...state.held],
    pressed: [...state.pressed],
    solved: { ...state.solved },
    bitHelped: { ...state.bitHelped },
    hints: { ...state.hints },
  };
}

function give(s: Draft, item: ItemId): boolean {
  if (s.held.includes(item)) return true;
  if (s.held.length >= INVENTORY_SLOTS) return false;
  s.held.push(item);
  return true;
}

function drop(s: Draft, item: ItemId): void {
  s.held = s.held.filter((held) => held !== item);
}

function noteOf(item: ItemId): NoteId | null {
  return item.startsWith('note-') ? (item.slice(5) as NoteId) : null;
}

function solve(s: Draft, puzzle: Puzzle, by: Solver): void {
  if (s.solved[puzzle] !== null) return;
  s.solved[puzzle] = by === 'self' && s.bitHelped[puzzle] ? 'bitblitboi' : by;
}

/** Open your box: the coin slip comes out. */
function openBox(s: Draft, by: Solver): void {
  s.box = true;
  give(s, 'slip');
  solve(s, 'boxes', by);
}

function examine(s: Draft, target: HotspotId, lines: Line[]): void {
  const note = target.startsWith('note-') ? (target.slice(5) as NoteId) : null;
  if (note) {
    const item: ItemId = `note-${note}`;
    if (s.solved.key) {
      lines.push(T.locked);
      return;
    }
    if (s.held.includes(item) || s.clip === note) {
      lines.push(T.nothing);
      return;
    }
    // One note in hand at a time: the one held goes back on the board.
    const before = s.held.find((held) => held.startsWith('note-'));
    if (before) {
      drop(s, before);
      s.noteReceipt = null;
      lines.push(T.putBack(NOTES[noteOf(before) as NoteId].label));
    }
    if (!give(s, item)) {
      lines.push(T.handsFull);
      return;
    }
    lines.push(T.take(NOTES[note].label));
    return;
  }
  switch (target) {
    case 'box-you':
      lines.push(s.box ? T.boxEmpty : T.boxPlate);
      return;
    case 'box-brainorb':
      lines.push(T.boxBrainorbPlate);
      return;
    case 'masterkey':
      lines.push(...T.masterKey);
      return;
    case 'board':
      lines.push(T.board);
      return;
    case 'running':
      lines.push(T.running);
      return;
    case 'keywall':
      lines.push(T.keyWall);
      return;
    case 'checker':
      lines.push(T.checker);
      return;
    case 'drawer':
      lines.push(s.drawer ? T.drawerOpen : T.drawer);
      return;
    case 'brainorb':
      lines.push(T.brainorbTalk);
      return;
    case 'recovery':
      lines.push(...T.recovery);
      return;
    case 'ticket':
      lines.push(T.ticket);
      return;
    case 'door':
      lines.push(T.door);
      return;
    case 'cart':
      lines.push(s.brewed ? T.cartRoll : T.cart);
      return;
    case 'cat':
      lines.push(T.cat);
      return;
    case 'clock':
      lines.push(T.clockLook);
      return;
    case 'book':
      lines.push(T.book);
      return;
    case 'press':
      lines.push(T.press);
      return;
    case 'node-shadrach':
    case 'node-bitblitboi':
      if (s.solved.ledger === 'clanker') lines.push(...T.chainAlone);
      else lines.push(s.solved.ledger ? T.chainFine : T.chainBroken);
      if (target === 'node-shadrach' && !s.solved.ledger) lines.push(T.projector);
      return;
    case 'shadrach':
      if (s.solved.ledger) lines.push(T.shadrachDone);
      else if (s.shadrachGave) lines.push(T.shadrachHas);
      else if (s.pressed.includes(3) && s.page3 === 'bank') {
        if (give(s, 'shadrach-page')) {
          s.shadrachGave = true;
          lines.push(T.shadrachGive);
        } else lines.push(T.handsFull);
      } else lines.push(T.shadrachEarly);
      return;
    case 'printer':
      if (s.solved.coins) lines.push(T.locked);
      else if (s.held.includes('printed')) {
        lines.push(T.printerEmpty);
      } else if (give(s, 'printed')) lines.push(...T.printer);
      else lines.push(T.handsFull);
      return;
    case 'glass':
      lines.push(T.glass);
      return;
    case 'machine':
      if (s.brewed) lines.push(T.cartFree);
      else if (allLit(s)) lines.push(T.brewAsk);
      else lines.push(T.machine, ...(s.card === 'bank' ? [T.machineCard] : []));
      return;
    case 'bankcard':
      lines.push(T.bankCard);
      return;
  }
}

function slot(s: Draft, lines: Line[]): void {
  if (s.solved.key) {
    lines.push(T.locked);
    return;
  }
  const receipt = s.receipt;
  if (!s.clip || s.clip === 'm') lines.push(T.slot.noClip);
  else if (!receipt) lines.push(T.slot.unchecked);
  else if (!receipt.green) lines.push(T.slot.red);
  else if (receipt.against === 'printed') lines.push(T.slot.printed);
  else if (s.stamp === null) lines.push(T.slot.noStamp);
  else if (s.stamp === 'brainorb') lines.push(T.slot.brainorbStamp);
  else {
    // Only order D, checked green against the captain's card and stamped by you, gets here.
    drop(s, 'slip');
    solve(s, 'key', 'self');
    lines.push(T.slot.green);
  }
}

function check(s: Draft, note: NoteId, clipped: boolean, lines: Line[]): void {
  const receipt = { against: s.wheel, green: verdict(note, s.wheel) };
  if (clipped) s.receipt = receipt;
  else s.noteReceipt = receipt;
  lines.push({ speaker: null, text: T.check[note][s.wheel] });
  if (note === 'c' && s.wheel === 'captain') lines.push(T.brainorbJoke);
}

function feedPrinted(s: Draft, lines: Line[]): void {
  if (s.solved.coins) {
    lines.push(T.locked);
    return;
  }
  if (s.card === 'bank') {
    lines.push(T.machineBank);
    return;
  }
  drop(s, 'printed');
  solve(s, 'coins', 'self');
  lines.push(...T.refused);
}

function use(s: Draft, item: ItemId, target: HotspotId, lines: Line[]): void {
  if (!s.held.includes(item)) {
    lines.push(T.nothing);
    return;
  }
  const note = noteOf(item);
  if (item === 'fob' && target === 'box-you') {
    if (s.box) lines.push(T.boxEmpty);
    else {
      openBox(s, 'self');
      lines.push(...T.boxOpen);
    }
  } else if (item === 'fob' && target === 'box-brainorb') lines.push(...T.boxBrainorb);
  else if (item === 'fob' && target === 'keywall') lines.push(T.fob);
  else if (note && target === 'checker') check(s, note, false, lines);
  else if (item === 'slip' && target === 'checker') {
    if (s.clip) check(s, s.clip, true, lines);
    else lines.push(T.checkerEmpty);
  } else if (item === 'slip' && target === 'machine') slot(s, lines);
  else if (item === 'slip' && target === 'brainorb') {
    if (!s.clip) lines.push(T.clipFirst);
    else {
      s.stamp = 'brainorb';
      lines.push(T.brainorbStamps);
    }
  } else if (item === 'slip' && target === 'board') detach(s, lines);
  else if (note && target === 'board') {
    drop(s, item);
    s.noteReceipt = null;
    lines.push(T.putBack(NOTES[note].label));
  } else if (item === 'printed' && (target === 'node-bitblitboi' || target === 'node-shadrach')) {
    lines.push(T.ptooey);
  } else if (item === 'printed' && target === 'machine') feedPrinted(s, lines);
  else if (
    (item === 'real-card' && s.solved.coins) ||
    (item === 'shadrach-page' && s.solved.ledger)
  ) {
    lines.push(T.locked);
  } else if (item === 'real-card' && target === 'machine') {
    drop(s, 'real-card');
    s.card = 'real';
    lines.push(T.cardSwap);
  } else if (item === 'shadrach-page' && target === 'book') {
    drop(s, 'shadrach-page');
    s.page3 = 'shadrach';
    s.pressed = [3];
    solve(s, 'ledger', 'self');
    lines.push(...T.swap, T.shadrachDone);
  } else lines.push(T.nothing);
}

function combine(s: Draft, a: ItemId, b: ItemId, lines: Line[]): void {
  if (!s.held.includes(a) || !s.held.includes(b) || a === b) {
    lines.push(T.nothing);
    return;
  }
  const pair = new Set([a, b]);
  const item = pair.has('slip') ? (a === 'slip' ? b : a) : null;
  const note = item ? noteOf(item) : null;
  if (item === 'fob') {
    if (!s.clip) lines.push(T.clipFirst);
    else {
      s.stamp = 'you';
      lines.push(T.stamp);
    }
  } else if (note === 'm') lines.push(T.clipMonday);
  else if (note && item) {
    if (s.solved.key) {
      lines.push(T.locked);
      return;
    }
    if (s.clip) lines.push(T.putBack(NOTES[s.clip].label));
    drop(s, item);
    s.clip = note;
    s.receipt = s.noteReceipt;
    s.noteReceipt = null;
    s.stamp = null;
    lines.push(T.clip);
  } else lines.push(T.nothing);
}

function detach(s: Draft, lines: Line[]): void {
  if (!s.clip || s.solved.key) {
    lines.push(T.nothing);
    return;
  }
  s.clip = null;
  s.receipt = null;
  s.stamp = null;
  lines.push(T.detach);
}

function dial(s: Draft, lock: 'drawer' | 'glass' | 'checker', code: string, lines: Line[]): void {
  if (lock === 'checker') {
    if (code !== 'printed' && code !== 'captain') {
      lines.push(T.nothing);
      return;
    }
    s.wheel = code;
    lines.push(T.wheel(code === 'captain' ? "the captain's card" : 'the pattern on the note'));
  } else if (lock === 'drawer') {
    if (s.drawer) lines.push(T.drawerOpen);
    else if (code === CODES.drawer) {
      s.drawer = true;
      lines.push(T.drawerOpen);
    } else lines.push(code === CODES.drawerDecoy ? T.drawerDecoy : T.drawerWrong);
  } else if (s.solved.coins) lines.push(T.locked);
  else if (s.glass) lines.push(T.glassOpen);
  else if (code !== CODES.glass) lines.push(T.glassWrong);
  else if (!give(s, 'real-card')) lines.push(T.handsFull);
  else {
    s.glass = true;
    lines.push(T.glassOpen);
  }
}

function press(s: Draft, page: number, lines: Line[]): void {
  if (!Number.isInteger(page) || page < 1 || page > 6) {
    lines.push(T.nothing);
    return;
  }
  if (!s.pressed.includes(page)) s.pressed = [...s.pressed, page].sort((x, y) => x - y);
  const print = pagePrint(s, page);
  lines.push(T.pressed(page, iconNames(print)));
  if (page < 6) {
    const expected = pageOf(s, page + 1).prev;
    lines.push(expected === print ? T.match(page + 1) : T.noMatch(page + 1, iconNames(expected)));
  }
  if (page === 3 && s.page3 === 'bank') lines.push(T.brainorbCoins);
}

function bitSolves(s: Draft, puzzle: Puzzle | 'brew', lines: Line[]): void {
  if (puzzle === 'brew') {
    lines.push(T.bitBrew);
    return;
  }
  if (s.solved[puzzle]) {
    lines.push(T.locked);
    return;
  }
  if (puzzle === 'boxes' || (puzzle === 'key' && !s.box)) {
    s.bitHelped.boxes = true;
    openBox(s, 'bitblitboi');
    lines.push(HELP.boxes.bitblitboi);
    if (puzzle === 'boxes') return;
  }
  if (puzzle === 'key' && s.clip === 'd' && s.receipt?.against === 'captain' && s.receipt.green) {
    // D is checked and clipped, by you or by him before: he only pushes; bitHelped keeps the lamp.
    if (s.stamp === 'you') {
      lines.push(HELP.key.bitPush);
      slot(s, lines);
    } else lines.push(HELP.key.bitStamp);
    return;
  }
  s.bitHelped[puzzle] = true;
  if (puzzle === 'key') {
    if (s.held.includes('note-d')) s.noteReceipt = null;
    drop(s, 'note-d');
    s.receipt = { against: 'captain', green: true };
    give(s, 'slip');
    s.clip = 'd';
    s.stamp = null;
  } else if (puzzle === 'ledger') {
    drop(s, 'shadrach-page');
    s.shadrachGave = true;
    s.page3 = 'shadrach';
    s.pressed = [1, 2, 3, 4, 5, 6];
    solve(s, 'ledger', 'bitblitboi');
  } else {
    drop(s, 'printed');
    drop(s, 'real-card');
    s.glass = true;
    s.card = 'real';
    solve(s, 'coins', 'bitblitboi');
  }
  lines.push(HELP[puzzle].bitblitboi);
}

function clankerSolves(s: Draft, puzzle: Puzzle | 'brew', lines: Line[]): void {
  const clanker = puzzle === 'brew' ? null : HELP[puzzle].clanker;
  if (puzzle !== 'ledger' || !clanker || s.solved.ledger) {
    lines.push(T.noClanker);
    return;
  }
  // The rewriter re-seals every page after 3 onto the bank's page: tidy, and alone.
  s.pressed = [1, 2, 3, 4, 5, 6];
  solve(s, 'ledger', 'clanker');
  s.clanker = 'ledger';
  lines.push(clanker.now, clanker.after);
}

function bankSolves(s: Draft, lines: Line[]): void {
  if (allLit(s) && s.solved.boxes) {
    lines.push(T.locked);
    return;
  }
  for (const puzzle of PUZZLES) solve(s, puzzle, 'bank');
  s.box = true;
  lines.push(T.bankCard, ...T.bankDone);
}

function hint(s: Draft, puzzle: Puzzle | 'brew' | 'done', lines: Line[]): void {
  if (puzzle === 'done') {
    lines.push(T.doneHint);
    return;
  }
  const tiers = puzzle === 'brew' ? T.brewHints : HELP[puzzle].hints;
  const tier = Math.min(s.hints[puzzle], tiers.length - 1);
  const exact = tier === tiers.length - 1 && puzzle !== 'brew' ? nextStep(s, puzzle) : null;
  lines.push(exact ?? tiers[tier]);
  s.hints[puzzle] = Math.min(s.hints[puzzle] + 1, tiers.length);
}

/**
 * The exact next step of a puzzle from the state (§5 tier 3), or null where the written tier
 * already says it. It covers the steps after the written tier ends: the stamp, the slot,
 * Shadrach's copy, the card and the feed.
 */
export function nextStep(s: RoomState, puzzle: Puzzle): Line | null {
  const steps = T.steps;
  if (puzzle === 'key') {
    if (!s.box || s.clip === null) return null;
    const r = s.receipt;
    if (!r || r.against !== 'captain') return steps.keyCheck;
    if (!r.green) return steps.keyRed;
    return s.stamp === 'you' ? steps.keySlot : steps.keyStamp;
  }
  if (puzzle === 'ledger') {
    if (s.held.includes('shadrach-page')) return steps.ledgerSwap;
    if (s.pressed.includes(3) && s.page3 === 'bank') return steps.ledgerShadrach;
    return null;
  }
  if (puzzle === 'coins') {
    if (s.card === 'real') return s.held.includes('printed') ? steps.coinsFeed : steps.coinsPrint;
    if (s.held.includes('real-card')) return steps.coinsCard;
    return null;
  }
  return null;
}

/** Apply one action. Unknown or impossible actions change nothing and say why. */
export function reduce(state: RoomState, action: Action): Step {
  const s = clone(state);
  const lines: Line[] = [];
  if (state.brewed && action.type !== 'examine' && action.type !== 'hint') {
    lines.push(T.cartFree);
    return { state, lines, changed: false };
  }
  switch (action.type) {
    case 'examine':
      s.focus = puzzleOf(action.target) ?? s.focus;
      examine(s, action.target, lines);
      break;
    case 'use':
      s.focus = puzzleOf(action.target) ?? s.focus;
      use(s, action.item, action.target, lines);
      if (action.by === 'sandwich') {
        for (const p of PUZZLES) {
          if (!state.solved[p] && s.solved[p]) s.solved[p] = 'sandwich';
        }
      }
      break;
    case 'combine':
      combine(s, action.a, action.b, lines);
      break;
    case 'detach':
      detach(s, lines);
      break;
    case 'dial':
      dial(s, action.lock, String(action.code), lines);
      break;
    case 'press':
      s.focus = 'ledger';
      press(s, Number(action.page), lines);
      break;
    case 'hint':
      hint(s, action.puzzle ?? activePuzzle(state), lines);
      break;
    case 'bitblitboi':
      bitSolves(s, puzzleOrActive(state, action.puzzle), lines);
      break;
    case 'clanker':
      clankerSolves(s, puzzleOrActive(state, action.puzzle), lines);
      break;
    case 'bank':
      bankSolves(s, lines);
      break;
    case 'brew':
      if (!allLit(s)) lines.push(T.brewNotYet);
      else {
        s.brewed = true;
        lines.push(...brewLines(s));
      }
      break;
    default:
      lines.push(T.nothing);
  }
  return { state: s, lines, changed: stateKey(s, true) !== stateKey(state, true) };
}

/** What the brew says: the bank is pleased when it finished the room itself. */
export function brewLines(s: RoomState): readonly Line[] {
  return LAMPS.some((lamp) => s.solved[lamp] === 'bank') ? T.brewBank : T.brew;
}

function puzzleOrActive(state: RoomState, puzzle: Puzzle | 'brew' | undefined): Puzzle | 'brew' {
  const active = puzzle ?? activePuzzle(state);
  return active === 'done' ? 'brew' : active;
}

/** BitBlitBoi's solve and the clanker exist for this puzzle (the slice has one clanker: LEDGER). */
export function helpOffer(state: RoomState): { bitblitboi: boolean; clanker: boolean } {
  const puzzle = activePuzzle(state);
  const open = puzzle !== 'brew' && puzzle !== 'done';
  return { bitblitboi: open, clanker: open && HELP[puzzle].clanker !== null };
}

const isAction = (value: unknown): value is Action =>
  typeof value === 'object' && value !== null && typeof (value as Action).type === 'string';

/** Replay a log of actions from a fresh room; junk entries are skipped. */
export function replay(log: readonly unknown[]): { state: RoomState; log: Action[] } {
  let state = createRoom();
  const kept: Action[] = [];
  for (const entry of log) {
    if (!isAction(entry)) continue;
    const step = reduce(state, entry);
    if (!step.changed) continue;
    state = step.state;
    kept.push(entry);
  }
  return { state, log: kept };
}

/**
 * The hotspots each item does something on (notes share a row). Every other pair only says
 * T.nothing; tests/lockin.test.ts checks that, so the search may skip those pairs.
 */
export const USES: Record<Exclude<ItemId, `note-${NoteId}`> | 'note', readonly HotspotId[]> = {
  fob: ['box-you', 'box-brainorb', 'keywall'],
  slip: ['checker', 'machine', 'brainorb', 'board'],
  note: ['checker', 'board'],
  printed: ['node-bitblitboi', 'node-shadrach', 'machine'],
  'real-card': ['machine'],
  'shadrach-page': ['book'],
};

/** The row of USES for an item. */
export function usesOf(item: ItemId): readonly HotspotId[] {
  return item.startsWith('note-') ? USES.note : USES[item as keyof typeof USES];
}

/** Every action worth trying in a state, for the solvability search and the tests. */
export function candidateActions(state: RoomState, helpers = true): Action[] {
  const actions: Action[] = [];
  const targets: HotspotId[] = [
    ...WALL_ORDER.flatMap((wall) => WALLS[wall].map(([id]) => id as HotspotId)),
    'running',
    'note-m',
    'note-b',
    'note-c',
    'note-d',
  ];
  for (const target of targets) actions.push({ type: 'examine', target });
  for (const item of state.held) {
    for (const target of usesOf(item)) {
      actions.push({ type: 'use', item, target });
    }
  }
  for (const a of state.held) {
    for (const b of state.held) if (a < b) actions.push({ type: 'combine', a, b });
  }
  actions.push({ type: 'detach' });
  actions.push({ type: 'dial', lock: 'checker', code: 'printed' });
  actions.push({ type: 'dial', lock: 'checker', code: 'captain' });
  actions.push({ type: 'dial', lock: 'drawer', code: CODES.drawer });
  actions.push({ type: 'dial', lock: 'glass', code: CODES.glass });
  for (let page = 1; page <= 6; page += 1) actions.push({ type: 'press', page });
  actions.push({ type: 'brew' });
  if (helpers) {
    for (const puzzle of PUZZLES) {
      actions.push({ type: 'bitblitboi', puzzle });
      actions.push({ type: 'clanker', puzzle });
    }
    actions.push({ type: 'bank' });
  }
  return actions;
}
