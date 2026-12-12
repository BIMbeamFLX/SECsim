/** Friday at the annex. The brew earns the node and sends you to the courtyard match. */
import { readStored, writeStored } from '../collectibles/store';
import { type Shot, takeover } from './sandwich';
import { workshopPartner } from '../missions/bayOutings';
import { COWORK } from '../world/layers/landmarks/sites';
import {
  type Action,
  activePuzzle,
  allLit,
  brewLines,
  createRoom,
  type HotspotId,
  helpOffer,
  type ItemId,
  type Puzzle,
  PUZZLES,
  reduce,
  replay,
  type RoomState,
  type Solver,
  stateKey,
  type Wall,
  WALL_ORDER,
  wallOf,
} from './engine';
import { HELP, type Line, SHOW, T } from './rooms/w1';
import { type HeistHaul, heistLines } from './rooms/w1.heist';
import { W1_WORDS } from './rooms/w1.words'; // flow hook
import {
  advanceShow,
  createShow,
  showChoices,
  showIcons,
  showLines,
  showResult,
  type ShowState,
  zapTicker,
} from './show';
import { type ConfirmModel, createLockinView, type LockinView, PANELS, type PanelId } from './view';

/** Storage key of the lock-in. */
export const LOCKIN_KEY = 'secsim.lockin.v1';
/** Prompt at the annex wall. */
export const LOCKIN_PROMPT = 'E · Proof of Coffee';
/** Collectible for brewing. */
export const LOCKIN_REWARD = 'bitcoin-node';
/** Friday's show starts at this hour; the BBQ after it. */
export const SHOW_HOURS = 14;
export const BBQ_HOURS = 18.5;
/** Choices of the brew card: on to the show, or stay in the room (the cart rolls later). */
export const BREW_CHOICES = ['To the stage · 14:00', 'Stay a bit'] as const;
/** Seconds without a lamp before Shadrach posts the first hint once (§5). */
export const NUDGE_S = 180;
/** Seconds after the room or the show closes in which E at the wall does nothing: a mashed E. */
export const REOPEN_S = 0.6;
/** The deadline clock starts here and runs ten times too fast (§1). */
const CLOCK_START_S = 3599;
const CLOCK_RATE = 10;
/** The wall each beat of the show draws as a panel: the room is the demo. */
const BEAT_WALL: Partial<Record<string, Wall>> = {
  'beat-key': 'east',
  'beat-ledger': 'west',
  'beat-coins': 'south',
};
/** Longest log kept in the save. */
const MAX_LOG = 4000;
/** Reach from the annex's courtyard wall, metres. */
const WALL_REACH_M = 3.5;

/** The save (§7), parsed defensively; the room state is the replayed log. */
export interface LockinSave {
  v: 1;
  week: 1;
  solved: Record<Puzzle, Solver | null>;
  drawer: boolean;
  bitaxe: boolean;
  seed: string;
  log: Action[];
  /** Shows played; "Show it again" counts up and seeds the next one. */
  shows: number;
}

/** A fresh save. */
export function emptySave(): LockinSave {
  const room = createRoom();
  return {
    v: 1,
    week: 1,
    solved: room.solved,
    drawer: false,
    bitaxe: false,
    seed: 'w1',
    log: [],
    shows: 0,
  };
}

/** Ids from saves made before the flatmates were the roster (Kai and Mira), mapped to the new. */
const LEGACY_IDS: Record<string, string> = {
  kai: 'brainorb',
  mira: 'shadrach',
  'box-kai': 'box-brainorb',
  'node-kai': 'node-bitblitboi',
  'node-mira': 'node-shadrach',
  'mira-page': 'shadrach-page',
};

/** One logged action with the old flatmate ids renamed; anything else passes unchanged. */
export function renameLegacy(entry: unknown): unknown {
  if (typeof entry !== 'object' || entry === null) return entry;
  const out: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
  if (out.type === 'kai') out.type = 'bitblitboi';
  for (const field of ['target', 'item', 'a', 'b']) {
    const value = out[field];
    if (typeof value === 'string' && Object.hasOwn(LEGACY_IDS, value)) {
      out[field] = LEGACY_IDS[value];
    }
  }
  return out;
}

/** The save from storage text; anything unreadable gives a fresh one. */
export function parseLockinSave(text: string | null): LockinSave {
  const fallback = emptySave();
  if (!text) return fallback;
  try {
    const value = JSON.parse(text) as Partial<Record<keyof LockinSave, unknown>> | null;
    if (!value || value.v !== 1 || value.week !== 1 || !Array.isArray(value.log)) return fallback;
    const { state, log } = replay(value.log.slice(0, MAX_LOG).map(renameLegacy));
    const shows =
      typeof value.shows === 'number' && Number.isFinite(value.shows) && value.shows >= 0
        ? Math.floor(value.shows)
        : 0;
    const seed = typeof value.seed === 'string' && value.seed.length < 40 ? value.seed : 'w1';
    return { ...toSave(state, log, seed, shows), bitaxe: value.bitaxe === true };
  } catch {
    return fallback;
  }
}

function toSave(state: RoomState, log: Action[], seed: string, shows: number): LockinSave {
  return {
    v: 1,
    week: 1,
    solved: { ...state.solved },
    drawer: state.drawer,
    bitaxe: false,
    seed,
    log,
    shows,
  };
}

/** True if a key press belongs to the room: everything but modifier combinations (§6). */
export function capturesKey(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  return !(event.ctrlKey || event.metaKey || event.altKey);
}

/** True at the courtyard wall of the annex, where E opens the room. */
export function nearAnnexWall(x: number, z: number): boolean {
  const { hall } = COWORK;
  return x >= hall.x1 - 0.5 && x <= hall.x1 + WALL_REACH_M && z >= hall.z0 + 0.5 && z <= 743;
}

/** What the lock-in needs from the game. */
export interface LockinOptions {
  /** HUD element the overlay is added to. */
  container: HTMLElement;
  /** Give a collectible; true if it is new. */
  award(id: string): boolean;
  /** Set the sky's time of day, hours. */
  setTime(hours: number): void;
  /**
   * Set the story's day. Not called any more: Friday's steps carry their day (spec 2.7). It
   * stays declared for the game's wiring.
   */
  setDay?(day: string): void;
  /**
   * Calendar gate (spec 2.6): the annex wall offers the room only while true; default open.
   * The debug open() ignores it.
   */
  allowed?(): boolean;
  /**
   * What the week 1 heist brought (spec 3.2, from the W1 flags): the market coffee in the cargo
   * box or by the nephew, the crate's adapters, ticket 9999. The first open says one line per
   * item (rooms/w1.heist.ts); without it the room says none.
   */
  heist?(): HeistHaul;
  /**
   * True while the story's step is Demo Day ("demo-w1"): the show is due (spec 2.7), so an
   * unbrewed room (a skip or a cheat) opens straight on stage.
   */
  demoDue?(): boolean;
  /** The first brew sends the player outside for Friday's match before the show. */
  matchDue?(): boolean;
  /**
   * flx600 hook: a moment of the room or the show ('lockin-box', 'lockin-key', 'lockin-ledger',
   * 'lockin-coins', 'show-glitch', 'show-extra', 'show-question'); the lines returned are added
   * after the room's own, so FLX600 never cuts into an instruction.
   */
  moment?(id: string): Line[] | null;
}

/** Snapshot for the debug API. */
export interface LockinDebugState {
  open: boolean;
  mode: 'closed' | 'title' | 'room' | 'show';
  wall: Wall;
  room: RoomState;
  active: Puzzle | 'brew' | 'done';
  /** The room's lines: those out and those still waiting to drip in after them. */
  lines: string[];
  show: {
    step: string;
    lines: string[];
    choices: string[];
    zaps: number;
    glitches: number;
    /** Seed of this show: "w1" keeps Thursday's icons, "Show it again" reshuffles. */
    seed: string;
    result: { stamp: string; zaps: number; notes: string[] } | null;
  } | null;
  clock: string;
  /** Shows played so far, as saved; the quest log reads it to end the Demo Day of week 1. */
  shows: number;
}

/** Debug and test access, window.__secsim.lockin. */
export interface LockinDebugApi {
  state(): LockinDebugState;
  /** Open the room wherever the player is; skips the title card. */
  open(): boolean;
  close(): void;
  examine(target: HotspotId): string[];
  use(item: ItemId, target: HotspotId): string[];
  combine(a: ItemId, b: ItemId): string[];
  dial(lock: 'drawer' | 'glass' | 'checker', code: string): string[];
  press(page: number): string[];
  hint(): string[];
  bitblitboi(): string[];
  clanker(): string[];
  bank(): string[];
  /** Brew if all lamps are green, then roll the cart to Friday's show. */
  ship(): boolean;
  /** Pick a button on stage (default the first); returns the show snapshot. */
  show(choice?: number): LockinDebugState['show'];
  /** Forget the room and the save. */
  reset(): void;
}

/** The lock-in of the running game. */
export interface Lockin {
  /** One frame; true while the room takes the input. */
  update(dt: number, player: { x: number; z: number }, interact: boolean, riding: boolean): boolean;
  /** HUD hint at the annex wall; null if none. */
  prompt(): string | null;
  readonly active: boolean;
  readonly debug: LockinDebugApi;
  dispose(): void;
}

const texts = (lines: readonly Line[]): string[] =>
  lines.map((line) => (line.speaker ? `${line.speaker}: ${line.text}` : line.text));

/** The room's instruction: the opening's last line, pinned under it while it drips in. */
const INSTRUCTION: Line = T.open[T.open.length - 1];

/** Pace of the opening lines: seconds to read a line, from its length, within min and max. */
const DRIP = { baseS: 0.6, charsPerS: 26, minS: 1.5, maxS: 3.2 } as const;

/** Seconds a line of the opening stays the newest before the next one joins: time to read it. */
export function dripSeconds(line: Line): number {
  const chars = (line.speaker?.length ?? 0) + line.text.length;
  return Math.min(Math.max(DRIP.baseS + chars / DRIP.charsPerS, DRIP.minS), DRIP.maxS);
}

/**
 * The lines of the room's first open: the flatmates' banter and the bank's takeover (T.open),
 * one line per item the heist brought (spec 3.2), the workshop partner's line, and the room's
 * instruction last. The room shows the newest three (two or one on a short window); the lines
 * drip in one by one, so each gets its turn, above the instruction, pinned from the first frame.
 */
export function openingLines(haul: HeistHaul | null, partner: 'jin' | 'pablo' | null): Line[] {
  const workshop: Line[] =
    partner === null
      ? []
      : [
          {
            speaker: null,
            text:
              partner === 'pablo'
                ? 'Pablo has set your Wednesday test slip beside the press.'
                : 'Jin has brought the café copy you filed on Wednesday.',
          },
        ];
  return [...T.open.slice(0, -1), ...(haul ? heistLines(haul) : []), ...workshop, INSTRUCTION];
}

/** Create the lock-in; nothing shows until the player asks at the annex wall. */
export function createLockin(options: LockinOptions): Lockin {
  let save = parseLockinSave(readStored(LOCKIN_KEY));
  let room = replay(save.log).state;
  let log = [...save.log];
  let mode: LockinDebugState['mode'] = 'closed';
  let view: LockinView | null = null;
  let shots: Shot[] | null = null;
  let guestS = 0;
  let manual = false;
  let wall: Wall = 'north';
  let selected: ItemId | null = null;
  let panel: PanelId | null = null;
  let confirm: { kind: 'bank' | 'friday'; model: ConfirmModel } | null = null;
  let lines: Line[] = [];
  /**
   * How many of `lines` are out: the opening drips in (dripSeconds), an answer shows at once
   * and the lines still waiting drip in after it.
   */
  let shown = 0;
  let dripS = 0;
  /** Lines of the newest answer, out at once: in full until the next waiting line drips in. */
  let fresh = 0;
  /** Seconds left in which E at the wall does nothing (REOPEN_S after a close). */
  let reopenS = 0;
  /** The show sent the crew to the barbecue: the wall waits until the player has left it. */
  let leaveFirst = false;
  let toast: Line | null = null;
  let toastS = 0;
  let reveal = false;
  let clockS = 0;
  let clockZero = false;
  let calmS = 0;
  const nudged = new Set<string>();
  let show: ShowState | null = null;
  let said: Line[] = [];
  /** "Show it again" in a row: the first show keeps Thursday's icons, a re-run reshuffles (§7). */
  let again = 0;
  let near = false;
  let paused = false;
  let dirty = true;

  function store(): void {
    save = { ...toSave(room, log, save.seed, save.shows), bitaxe: save.bitaxe };
    writeStored(LOCKIN_KEY, JSON.stringify(save));
  }

  function clockText(): string {
    const left = Math.max(CLOCK_START_S - Math.floor(clockS * CLOCK_RATE), 0);
    if (left === 0) return 'SOON';
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
  }

  /**
   * While the opening's instruction still waits to drip in, it shows last from the first frame:
   * the next step stays in view (spec 0, rule 1). A fresh answer shows in full instead.
   */
  function pinned(): boolean {
    return fresh === 0 && shown < lines.length && lines[lines.length - 1] === INSTRUCTION;
  }

  /** The newest three lines out, or the newest two above the pinned instruction. */
  function visibleLines(): Line[] {
    const out = lines.slice(0, shown);
    return pinned() ? [...out.slice(-2), INSTRUCTION] : out.slice(-3);
  }

  /**
   * An answer shows at once, in full. Lines still waiting (the opening) are not lost: they
   * drip in after it, once the answer had its reading time, the instruction still last.
   */
  function answer(reply: Line[]): void {
    if (reply.length === 0) return;
    const waiting = lines.slice(shown);
    lines = [...reply, ...waiting];
    shown = reply.length;
    dripS = reply.reduce((sum, line) => sum + dripSeconds(line), 0);
    fresh = reply.length;
  }

  function render(): void {
    if (!view || mode === 'closed') return;
    dirty = false;
    const icons = showIcons(showSeed());
    const offer = helpOffer(room);
    view.render({
      mode: mode === 'show' ? 'show' : mode === 'title' ? 'title' : 'room',
      wall,
      room,
      icons: showIcons('w1'),
      selected,
      panel,
      confirm: confirm?.model ?? null,
      shot: shots?.[0],
      paused,
      departure: room.brewed && mode === 'room'
        ? (options.matchDue?.() ? 'E · Courtyard for table tennis' : 'E · Demo Day')
        : undefined,
      lines: visibleLines(),
      pinned: pinned(),
      toast,
      clock: clockText(),
      reveal,
      // "Bit, do it" from second one (§5): no gate, no wait, like the hint.
      help: { bitblitboi: offer.bitblitboi, clanker: offer.clanker },
      show: show
        ? {
            lines: showLines(show),
            said,
            choices: showChoices(show),
            ticker: show.step === 'order' ? [] : zapTicker(show),
            zaps: show.zaps,
            result: showResult(show),
            icons,
            panel: BEAT_WALL[show.step] ?? null,
          }
        : null,
    });
  }

  function dispatch(action: Action): Line[] {
    const before = room;
    const step = reduce(room, action);
    room = step.state;
    if (step.changed) log.push(action);
    if (log.length > MAX_LOG) log = log.slice(-MAX_LOG);
    let reply = step.lines;
    // flx600 hook: the box opening and each solved lamp are FLX600's cue.
    const cues: string[] = [];
    if (!before.box && room.box) cues.push('lockin-box');
    for (const p of ['key', 'ledger', 'coins'] as const) {
      if (before.solved[p] === null && room.solved[p] !== null) cues.push(`lockin-${p}`);
    }
    // flow hook: week 1 names the words the intro only showed (rooms/w1.words.ts).
    for (const p of PUZZLES) {
      if (before.solved[p] !== null || room.solved[p] === null) continue;
      reply = [...reply, ...(W1_WORDS[p] ?? [])];
    }
    for (const cue of cues) reply = [...reply, ...(options.moment?.(cue) ?? [])];
    answer(reply);
    const lit = (s: RoomState): number => PUZZLES.filter((p) => s.solved[p] !== null).length;
    // Any progress the rules can read restarts the three quiet minutes before Shadrach's toast.
    if (lit(room) !== lit(before) || stateKey(room) !== stateKey(before)) calmS = 0;
    if (!before.brewed && room.brewed) {
      guestS = 0;
      options.award(LOCKIN_REWARD);
      if (options.matchDue?.()) options.setTime(13);
      panel = null;
      confirm = {
        kind: 'friday',
        model: {
          lines: [
            ...brewLines(room),
            { speaker: null, text: 'A Bitcoin node joins your tech stack.' },
          ],
          choices: options.matchDue?.()
            ? ['Courtyard · Table tennis at 13:00', BREW_CHOICES[1]]
            : [...BREW_CHOICES],
        },
      };
    }
    if (step.changed) store();
    dirty = true;
    return step.lines;
  }

  function showSeed(): string {
    return again === 0 ? 'w1' : `w1-${save.shows}`;
  }

  /** On stage at two (the step already says Friday); an unlit lamp counts as the bank's. */
  function startShow(): void {
    if (options.matchDue?.()) {
      close();
      return;
    }
    options.setTime(SHOW_HOURS);
    const solved = Object.fromEntries(PUZZLES.map((p) => [p, room.solved[p] ?? 'bank'])) as Record<
      Puzzle,
      Solver
    >;
    show = createShow({
      solved,
      drawer: room.drawer,
      adapters: options.heist?.().adapters ?? false,
      clanker: room.clanker,
      seed: showSeed(),
    });
    said = [];
    confirm = null;
    panel = null;
    mode = 'show';
    dirty = true;
  }

  function choose(index: number): void {
    // A key without a button on stage does nothing.
    if (!show || !Number.isInteger(index) || index < 0 || index >= showChoices(show).length) return;
    const next = advanceShow(show, index);
    said = next.said;
    if (next.done === 'again') {
      save.shows += 1;
      again += 1;
      store();
      startShow();
      return;
    }
    if (next.done === 'bbq') {
      options.setTime(BBQ_HOURS);
      save.shows += 1;
      store();
      // The barbecue's cut takes the player off the wall; until then E there opens nothing.
      leaveFirst = true;
      close();
      return;
    }
    if (next.step === 'result' && show.step !== 'result') said = [...said, ...SHOW.handover];
    // flx600 hook: the glitch, the second glitch and the question are FLX600's cue.
    const cue = { glitch: 'show-glitch', extra: 'show-extra', question: 'show-question' } as const;
    if (next.step !== show.step && next.step in cue) {
      said = [...said, ...(options.moment?.(cue[next.step as keyof typeof cue]) ?? [])];
    }
    show = next;
    dirty = true;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!capturesKey(event)) return;
    // The world, the HUD (N, H), the credits (C) and the NPCs (T) must not see this key.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat && event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return;
    const code = event.code;
    if (mode === 'title') {
      if (code === 'KeyE' || code === 'Enter' || code === 'Space') watchAgent();
      else if (code === 'KeyS') selfPlay();
      else if (code === 'Escape') close();
      return;
    }
    if (mode === 'show') {
      const result = show?.step === 'result';
      if (code === 'Escape') back();
      else if (result && (code === 'ArrowDown' || code === 'ArrowUp')) {
        view?.root.querySelector('.li-finale')?.scrollBy(0, code === 'ArrowDown' ? 80 : -80);
      } else if (result && code === 'KeyR') choose(0);
      else if (!result && code.startsWith('Digit')) choose(Number(code.slice(5)) - 1);
      else if (code === 'Space' || code === 'KeyE' || code === 'Enter') choose(result ? 1 : 0);
      return;
    }
    if (shots) {
      if (code === 'Escape') close();
      else if (code === 'KeyS') selfPlay();
      else if (code === 'KeyP') pauseAgent();
      else if (code === 'Enter' || code === 'KeyE') nextShot();
      else if (code === 'Space') fastForward();
      return;
    }
    if (confirm?.kind === 'friday' && (code === 'KeyE' || code === 'Enter')) {
      const focused = (document.activeElement as HTMLElement | null)?.dataset?.confirm;
      onConfirm(focused === '1' ? 1 : 0);
      return;
    }
    if (room.brewed && !confirm && !panel && (code === 'KeyE' || code === 'Enter')) {
      startShow();
      return;
    }
    if (code === 'KeyA' || code === 'ArrowLeft') turn(-1);
    else if (code === 'KeyD' || code === 'ArrowRight') turn(1);
    else if (code === 'Escape') back();
    else if (code === 'KeyH') help('hint');
    else if (code === 'Space') {
      reveal = true;
      dirty = true;
    } else if (/^Digit[1-6]$/.test(code)) {
      const item = room.held[Number(code.slice(5)) - 1];
      if (item) onItem(item);
    } else if (code === 'Tab') focusNext(event.shiftKey ? -1 : 1);
    else if (code === 'KeyE' || code === 'Enter') {
      const el = document.activeElement;
      if (el instanceof Element && view?.root.contains(el)) {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    } else if (code === 'ArrowUp' || code === 'ArrowDown') view?.spin(code === 'ArrowUp' ? 1 : -1);
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code === 'Space' && reveal) {
      reveal = false;
      dirty = true;
    }
  }

  function focusNext(step: 1 | -1): void {
    if (!view) return;
    const all = [
      ...view.root.querySelectorAll<HTMLElement | SVGElement>(
        '.li-panel button:not(:disabled), .li-panel [data-wheel], .li-hot, ' +
          '.li-bottom button:not(:disabled)',
      ),
    ].filter((el) => !panel || el.closest('.li-panel'));
    if (all.length === 0) return;
    const at = all.indexOf(document.activeElement as HTMLElement);
    const next = all[(at + step + all.length) % all.length];
    next.focus();
  }

  function turn(step: -1 | 1): void {
    if (panel || confirm) return;
    wall = WALL_ORDER[(WALL_ORDER.indexOf(wall) + step + 4) % 4];
    selected = selected && room.held.includes(selected) ? selected : null;
    dirty = true;
  }

  /** Back: confirm card, close-up, selection, then the courtyard (state kept). */
  function back(): void {
    // Leaving a completed result should count as having played the show.
    if (mode === 'show' && show?.step === 'result') {
      choose(1);
      return;
    }
    if (confirm) confirm = null;
    else if (panel) panel = null;
    else if (selected) selected = null;
    else {
      close();
      return;
    }
    dirty = true;
  }

  function help(kind: 'hint' | 'bitblitboi' | 'clanker' | 'back'): void {
    if (kind === 'back') back();
    else dispatch({ type: kind });
  }

  function onHot(id: HotspotId): void {
    if (confirm) return;
    if (id === 'cart' && room.brewed && !selected) {
      dispatch({ type: 'examine', target: id });
      startShow();
      return;
    }
    if (selected) {
      const item = selected;
      selected = null;
      dispatch({ type: 'use', item, target: id });
      return;
    }
    dispatch({ type: 'examine', target: id });
    wall = wallOf(id);
    if (id === 'bankcard' && !room.brewed) {
      confirm = {
        kind: 'bank',
        model: { lines: [T.bankCard], choices: ['Let the bank finish', 'Back'] },
      };
    } else if (PANELS.has(id)) panel = id as PanelId;
  }

  function onItem(id: ItemId): void {
    if (!room.held.includes(id)) return;
    if (selected === null) selected = id;
    else if (selected === id) selected = null;
    else {
      const a = selected;
      selected = null;
      dispatch({ type: 'combine', a, b: id });
    }
    dirty = true;
  }

  function onConfirm(index: number): void {
    const kind = confirm?.kind;
    confirm = null;
    dirty = true;
    if (index !== 0) return;
    if (kind === 'bank') dispatch({ type: 'bank' });
    else if (kind === 'friday') startShow();
  }

  function watchAgent(): void {
    mode = 'room';
    nextShot();
  }

  function pauseAgent(): void {
    paused = !paused;
    dirty = true;
  }

  function selfPlay(): void {
    mode = 'room';
    paused = false;
    manual = true;
    guestS = 0;
    shots = null;
    dirty = true;
  }

  function nextShot(): void {
    if (shots) shots.shift();
    else {
      panel = null;
      selected = null;
      reveal = false;
      shots = takeover(room);
    }
    const shot = shots[0];
    if (!shot) {
      shots = null;
      guestS = 0;
      return;
    }
    wall = shot.wall;
    guestS = shot.seconds;
    for (const action of shot.actions) dispatch(action);
    if (room.brewed) shots = null;
    dirty = true;
  }

  function fastForward(): void {
    while (shots) nextShot();
  }

  function open(title = true): boolean {
    if (mode !== 'closed' || (room.brewed && options.matchDue?.())) return false;
    if (document.pointerLockElement) document.exitPointerLock();
    view = createLockinView(options.container, {
      onHot,
      onItem,
      onAct: (action) => {
        dispatch(action);
      },
      onHelp: help,
      onTurn: turn,
      onConfirm,
      onChoice: choose,
      onTitle: watchAgent,
      onPause: pauseAgent,
      onNext: nextShot,
      onDepart: startShow,
      onSelf: selfPlay,
      onSkip: fastForward,
    });
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    selected = null;
    panel = null;
    confirm = null;
    calmS = 0;
    again = 0;
    // What the last visit left unsaid follows the welcome back: the haul is never lost.
    const waiting = lines.slice(shown);
    lines =
      log.length === 0
        ? openingLines(options.heist?.() ?? null, workshopPartner())
        : [T.back, ...waiting];
    shown = Math.min(lines.length, 1);
    fresh = 0;
    dripS = lines.length > 0 ? dripSeconds(lines[0]) : 0;
    // Demo Day is due with an unbrewed room (a skip or a cheat): on stage at once, never stuck.
    if (room.brewed || options.demoDue?.()) startShow();
    else {
      // Let the player decide who gets the mouse. Debug sessions keep manual control.
      mode = title && !manual ? 'title' : 'room';
      paused = false;
    }
    dirty = true;
    render();
    return true;
  }

  function close(): void {
    if (mode === 'closed') return;
    store();
    mode = 'closed';
    guestS = 0;
    shots = null;
    show = null;
    reveal = false;
    reopenS = REOPEN_S;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    view?.dispose();
    view = null;
  }

  function update(
    dt: number,
    player: { x: number; z: number },
    interact: boolean,
    riding: boolean,
  ): boolean {
    const step = Math.max(dt, 0);
    if (mode === 'closed') {
      // A held or mashed E must not open what it just closed, nor replay the show.
      reopenS = Math.max(reopenS - step, 0);
      const atWall = nearAnnexWall(player.x, player.z);
      if (!atWall) leaveFirst = false;
      near = atWall && !riding && reopenS === 0 && !leaveFirst && (options.allowed?.() ?? true);
      if (interact && near) {
        open();
        return true;
      }
      return false;
    }
    if (mode === 'room' && shots && !paused) {
      guestS -= step;
      if (guestS <= 0) nextShot();
    }
    if (mode === 'room' && !paused && !room.brewed) {
      const clockWas = clockText();
      clockS += step;
      if (clockText() !== clockWas)
        view?.root.querySelectorAll('.li-clock-text').forEach((el) => {
          el.textContent = clockText();
        });
      if (!clockZero && clockText() === 'SOON') {
        clockZero = true;
        // Out at once, after the lines out; any still waiting keep their turn after it.
        lines = [...lines.slice(0, shown), T.clockZero, ...lines.slice(shown)];
        shown += 1;
        dirty = true;
      }
      // Waiting lines drip in under the room, one at a time; a card over it pauses them.
      if (shown < lines.length && !confirm && !shots) {
        dripS -= step;
        if (dripS <= 0) {
          shown += 1;
          fresh = 0;
          dripS = dripSeconds(lines[shown - 1]);
          dirty = true;
        }
      }
      calmS += step;
      const puzzle = activePuzzle(room);
      if (calmS > NUDGE_S && puzzle !== 'brew' && puzzle !== 'done' && !nudged.has(puzzle)) {
        nudged.add(puzzle);
        toast = HELP[puzzle].hints[0];
        toastS = 8;
        dirty = true;
      }
    }
    if (toast) {
      toastS -= step;
      if (toastS <= 0) {
        toast = null;
        dirty = true;
      }
    }
    if (dirty) render();
    return true;
  }

  const debugShow = (): LockinDebugState['show'] => {
    if (!show) return null;
    const result = showResult(show);
    return {
      step: show.step,
      lines: texts([...showLines(show), ...said]),
      choices: showChoices(show),
      zaps: show.zaps,
      glitches: show.glitches,
      seed: show.input.seed,
      result: result ? { stamp: result.stamp, zaps: result.zaps, notes: result.notes } : null,
    };
  };
  const run = (action: Action): string[] => {
    const out = texts(dispatch(action));
    render();
    return out;
  };

  const debug: LockinDebugApi = {
    state: () => ({
      open: mode !== 'closed',
      mode,
      wall,
      room: structuredClone(room),
      active: activePuzzle(room),
      lines: texts(lines),
      show: debugShow(),
      clock: clockText(),
      shows: save.shows,
    }),
    open: () => open(false),
    close,
    examine: (target) => {
      wall = wallOf(target);
      return run({ type: 'examine', target });
    },
    use: (item, target) => run({ type: 'use', item, target }),
    combine: (a, b) => run({ type: 'combine', a, b }),
    dial: (lock, code) => run({ type: 'dial', lock, code: String(code) }),
    press: (page) => run({ type: 'press', page: Number(page) }),
    hint: () => run({ type: 'hint' }),
    bitblitboi: () => run({ type: 'bitblitboi' }),
    clanker: () => run({ type: 'clanker' }),
    bank: () => run({ type: 'bank' }),
    ship(): boolean {
      if (!room.brewed) {
        if (!allLit(room)) return false;
        run({ type: 'brew' });
      }
      if (mode === 'closed' && !options.matchDue?.()) open(false);
      if (mode !== 'show') startShow();
      render();
      return true;
    },
    show(choice = 0): LockinDebugState['show'] {
      if (show) choose(Number(choice));
      render();
      return debugShow();
    },
    reset(): void {
      close();
      room = createRoom();
      log = [];
      lines = [];
      shown = 0;
      fresh = 0;
      // A fresh lock-in: the wall answers E at once.
      reopenS = 0;
      leaveFirst = false;
      save = emptySave();
      clockS = 0;
      clockZero = false;
      manual = false;
      nudged.clear();
      writeStored(LOCKIN_KEY, JSON.stringify(save));
    },
  };

  return {
    update,
    prompt: () => {
      if (mode !== 'closed' || !near) return null;
      return LOCKIN_PROMPT;
    },
    get active(): boolean {
      return mode !== 'closed';
    },
    debug,
    dispose(): void {
      close();
    },
  };
}
