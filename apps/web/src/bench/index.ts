/**
 * Bench Day (docs/FIPS-RADIO-MISSION.md, Part A): E at the long table in the cowork's hacker
 * corner opens the bench over the dimmed world, like the minigames. The crawl keeps running
 * while the player walks the cowork or plays table tennis; a chip in the HUD shows it. The game
 * asks update() each frame whether the bench takes the input. ?bench=0 leaves it out.
 */
import { readStored, writeStored } from '../collectibles/store';
import { CLAIM_ROWS, type Claim, type ClaimRow } from '../mesh/bench.data';
import { FEEL } from './feel.data';
import { createGate, createGateBot, type GateInput, type GateOver, playGate, warningNow } from './gate';
import { chipText, createBenchHud } from './hud';
import { fill, type SpokenLine, spoken, UI } from './lines.data';
import {
  type BenchAction,
  type BenchState,
  createBench as freshBench,
  demandS,
  isDry,
  type Lane,
  measuredHere,
  minMutes,
  minutesLeft,
  progress,
  reduce,
  spentS,
  STEPS,
  tick,
} from './logic';
import {
  announceDue,
  BENCH_ANNOUNCED_KEY,
  BENCH_KEY,
  hasProgress,
  parseBench,
  toSave,
} from './store';
import { createBenchView, type BenchView, type Hint } from './view';

/** Where the bench stands: the hacker corner, 9.4 m from the cowork point (survey r17). */
export const BENCH_SPOT = { x: 167.6, z: 734.8 } as const;
/** Reach from the spot, metres. */
export const BENCH_REACH_M = 2;

/** What the bench needs from the game. */
export interface BenchPorts {
  /** HUD container with the slots of ui/slots.ts. */
  container: HTMLElement;
  /** The story's subtitle panel, for lines while the overlay is closed. */
  say(speaker: string, text: string): void;
  /** True while a cinematic, a minigame, the lock-in or the menu has the keys. */
  blocked(): boolean;
  /** Query string; default the page's. */
  search?: string;
  /** Wall clock in ms; default performance.now. The bench's timers are honest real time. */
  now?: () => number;
}

/** Snapshot for tests and the debug API. */
export interface BenchDebugState {
  enabled: true;
  open: boolean;
  step: BenchState['step'];
  chip: string | null;
  prompt: string | null;
  file: BenchState['file'];
  menuDone: boolean;
  pct: number;
  minutesLeft: number;
  dry: boolean;
  measuredHere: boolean;
  lanes: BenchState['lanes'];
  muted: number;
  minMutes: number;
  spent: Record<Lane, number>;
  demand: Record<Lane, number>;
  ssh: BenchState['ssh'];
  typed: string;
  gate: {
    seed: string;
    sent: number;
    holdsLeft: number;
    over: GateOver | null;
    senderError: number;
    receiverError: number;
    warning: string | null;
  } | null;
  lastGate: GateOver | null;
  bestGate: number;
  gamePassed: boolean;
  card: BenchState['card'];
  filledBy: BenchState['filledBy'];
  shortcuts: BenchState['shortcuts'];
  footFile: boolean;
  lines: string[];
  notebook: boolean;
}

/** Debug and test access, window.__secsim.bench. */
export interface BenchDebugApi {
  /** Open the bench wherever the player is. */
  start(): BenchDebugState | { enabled: false };
  /** Jump to step 1 to 7 with what the earlier steps leave behind. */
  step(n: number): BenchDebugState | { enabled: false };
  /** Finish the crawl at once (the beanbag). */
  skipCrawl(): BenchDebugState | { enabled: false };
  lane(which: 'link' | 'chat', lane: Lane): BenchDebugState | { enabled: false };
  mute(n: number): BenchDebugState | { enabled: false };
  /** Start a live run with this seed; with bot, play the whole run at once with the fair bot. */
  gate(seed?: string, bot?: boolean): GateOver | null;
  claim(row: ClaimRow, sticker: Claim): BenchDebugState | { enabled: false };
  /** Run one hint action by its id, as a click would. */
  act(id: string): BenchDebugState | { enabled: false };
  state(): BenchDebugState | { enabled: false };
  /** Close, forget the save, start fresh. */
  reset(): void;
}

/** The bench of the running game. */
export interface Bench {
  /** One frame; true while the bench overlay takes the input. */
  update(dt: number, player: { x: number; z: number }, interact: boolean, riding: boolean): boolean;
  /** HUD hint at the bench; null if none. */
  prompt(): string | null;
  readonly active: boolean;
  /** True if the save held progress when the game loaded (week gates, quests/gates.ts). */
  readonly started: boolean;
  readonly debug: BenchDebugApi;
  dispose(): void;
}

/** False for ?bench=0. */
export function benchEnabled(search: string): boolean {
  return new URLSearchParams(search).get('bench') !== '0';
}

/** True within reach of the bench spot. */
export function nearBench(x: number, z: number): boolean {
  return Math.hypot(x - BENCH_SPOT.x, z - BENCH_SPOT.z) <= BENCH_REACH_M;
}

const OFF = { enabled: false } as const;
const DISABLED: Bench = {
  update: () => false,
  prompt: () => null,
  active: false,
  started: false,
  debug: {
    start: () => OFF,
    step: () => OFF,
    skipCrawl: () => OFF,
    lane: () => OFF,
    mute: () => OFF,
    gate: () => null,
    claim: () => OFF,
    act: () => OFF,
    state: () => OFF,
    reset: () => undefined,
  },
  dispose: () => undefined,
};

/** Keys the overlay owns while it is open. */
const GATE_KEYS = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']);
/** Seconds between saves while a crawl ticks. */
const SAVE_EVERY_S = 2;
/** Away from an open crawl longer than this: the feed reports the percent on return. */
const AWAY_S = 4;
/**
 * Longest real step of one frame, seconds. The engine clamps its dt for physics; the bench
 * uses the wall clock instead, so a slow frame rate does not stretch the honest timers, and a
 * pause (menu, cinematic) costs at most this much.
 */
const WALL_CAP_S = 0.25;
/** Seconds between redraws of the overlay without new input. */
const RENDER_EVERY_S = 1 / 12;

/** The hints of a state: label and action id, recommendation first. */
export function hintsFor(state: BenchState): Hint[] {
  const d = UI.do;
  const h = (label: string, act: string): Hint => ({ label, act });
  switch (state.step) {
    case 'antenna':
      return [
        ...(state.antennaL ? [] : [h(d.antennaL, 'antenna:L')]),
        ...(state.antennaR ? [] : [h(d.antennaR, 'antenna:R')]),
        ...(state.spareFound ? [] : [h(d.crate, 'crate')]),
        h(d.power, 'power'),
        h(d.plug, 'plug'),
        h(UI.beanbag, 'beanbag'),
      ];
    case 'handshake':
      return [h(d.call, 'call'), h(d.answer, 'answer'), h(UI.beanbag, 'beanbag')];
    case 'ping':
      return state.pingS === null ? [h(d.ping, 'ping'), h(UI.beanbag, 'beanbag')] : [];
    case 'crawl': {
      if (state.sneakernetS !== null || state.waitS !== null) return [];
      const out: Hint[] = [];
      if (state.file === null) out.push(h(state.menuDone ? d.sendDeck : d.sendMenu, 'send'));
      // Dry: the three fixes and the trap, the right answer not first.
      if (isDry(state)) out.push(h(d.wait, 'wait'), h(d.mute, 'mute+'));
      if (state.muted > 0) out.push(h(d.unmute, 'mute-'));
      out.push(h(state.lanes.chat === 'island' ? d.chatBench : d.chatIsland, 'chat'));
      out.push(h(measuredHere(state.lanes.link) ? d.linkIsland : fill(d.linkBench), 'link'));
      out.push(h(d.sneakernet, 'sneakernet'), h(UI.sleep, 'beanbag'));
      return out;
    }
    case 'ssh':
      return [];
    case 'hundred': {
      if (state.gate && !state.gate.over) return [];
      const out: Hint[] = [h(state.lastGate ? d.again : d.gate, 'gate')];
      if (state.lastGate) out.push(h(d.whiteboard, 'whiteboard'));
      else out.push(h(d.shipProven, 'shipProven'));
      if (!state.microwaveAsked) out.push(h(d.microwave, 'microwave'));
      out.push(h(d.certificate, 'certificate'), h(d.logOffer, 'logOffer'));
      return out;
    }
    default:
      return [];
  }
}

/** The action of a hint id, or null for ids the view handles itself. */
export function actionOf(id: string, state: BenchState): BenchAction | null {
  const [name, a, b] = id.split(':');
  switch (name) {
    case 'antenna':
      return { type: 'antenna', board: a === 'R' ? 'R' : 'L' };
    case 'crate':
    case 'power':
    case 'plug':
    case 'call':
    case 'answer':
    case 'ping':
    case 'send':
    case 'sneakernet':
    case 'wait':
    case 'beanbag':
    case 'gate':
    case 'certificate':
    case 'logOffer':
    case 'shipProven':
    case 'whiteboard':
      return { type: name };
    case 'microwave':
      return { type: 'microwaveOff' };
    case 'chat':
      return { type: 'chatLane', lane: state.lanes.chat === 'bench' ? 'island' : 'bench' };
    case 'link':
      return { type: 'linkLane', lane: state.lanes.link === 'bench' ? 'island' : 'bench' };
    case 'mute+':
      return { type: 'mute', n: state.muted + 1 };
    case 'mute-':
      return { type: 'mute', n: state.muted - 1 };
    case 'sticker': {
      const row = CLAIM_ROWS.find((r) => r.id === a)?.id;
      const sticker = (['running', 'not-yet', 'predicted'] as const).find((s) => s === b);
      return row && sticker ? { type: 'sticker', row, sticker } : null;
    }
    default:
      return null;
  }
}

/** Create the bench; nothing shows until the player sits down. */
export function createBench(ports: BenchPorts): Bench {
  const search = ports.search ?? (typeof window === 'undefined' ? '' : window.location.search);
  if (!benchEnabled(search)) return DISABLED;

  let state = parseBench(readStored(BENCH_KEY));
  const started = hasProgress(state);
  /** The opening line of week 5 waits for the first frame the bench is open (week gate). */
  let announce = announceDue(readStored(BENCH_ANNOUNCED_KEY), started);
  let view: BenchView | null = null;
  const hud = createBenchHud(ports.container);
  let near = false;
  let notebook = false;
  let lines: SpokenLine[] = [];
  let feed: SpokenLine[] = [];
  let smokeAgeS = 99;
  let timeS = 0;
  let saveS = 0;
  let savedText = '';
  let awayS = 0;
  let cardRow: ClaimRow = 'fips868';
  let peel: { row: ClaimRow; sticker: Claim; ageS: number } | null = null;
  let holdQueued = false;
  let dirty = true;
  let renderS = 0;
  const held = new Set<string>();
  const now = ports.now ?? (() => performance.now());
  let lastWall: number | null = null;
  // The chip is rebuilt only when the state or the blocked flag changed.
  let chipState: BenchState | null = null;
  let chipBlocked = false;

  function save(force = false): void {
    const text = JSON.stringify(toSave(state));
    if (!force && text === savedText) return;
    savedText = text;
    writeStored(BENCH_KEY, text);
  }

  function hear(said: readonly SpokenLine[]): void {
    if (said.length > 0) dirty = true;
    for (const line of said) {
      // Withhold drafts from the feed, overlay and subtitles.
      if (line.who === 'Gigi') continue;
      if (line.id === 'sys.smoke') smokeAgeS = 0;
      if (line.id.startsWith('peel.')) {
        const [, row, sticker] = line.id.split('.');
        peel = { row: row as ClaimRow, sticker: sticker as Claim, ageS: 0 };
      }
      if (line.kind === 'feed') {
        feed = [...feed, line].slice(-4);
        if (!view) ports.say(line.who ?? 'Bay', line.text);
        continue;
      }
      lines = [...lines, line].slice(-6);
      // Closed overlay: the crawl still talks through the story's subtitles.
      if (!view) ports.say(line.who ?? 'Bench', line.text);
    }
  }

  function apply(action: BenchAction | null): void {
    if (!action) return;
    const before = state.step;
    const out = reduce(state, action);
    state = out.state;
    hear(out.lines);
    if (state.step !== before) {
      // The mesh feed belongs to the crawl; it does not follow the player to the gate.
      feed = [];
      if (state.step === 'card') cardRow = 'fips868';
      save(true);
    }
  }

  function onAct(id: string): void {
    dirty = true;
    if (id === 'notebook') notebook = !notebook;
    else if (id === 'leave') close();
    else apply(actionOf(id, state));
  }

  function aimNext(): void {
    const free = CLAIM_ROWS.find((r) => state.card[r.id] === null);
    if (free) cardRow = free.id;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The world, the HUD and the NPCs must not see a key that belongs to the bench.
    event.preventDefault();
    event.stopImmediatePropagation();
    const code = event.code;
    held.add(code);
    dirty = true;
    if (event.repeat && !GATE_KEYS.has(code)) return;
    if (code === 'Escape') {
      if (notebook) notebook = false;
      else close();
      return;
    }
    const typing = state.step === 'ssh' && (state.ssh === 'prompt' || state.ssh === 'uptime');
    if (typing) {
      if (code === 'Enter') apply({ type: 'enter' });
      else if (code === 'Backspace') apply({ type: 'key', char: '\b' });
      else if (event.key.length === 1) apply({ type: 'key', char: event.key.toLowerCase() });
      return;
    }
    if (code === 'KeyN') {
      notebook = !notebook;
      return;
    }
    if (notebook) return;
    const map: Record<string, string> = {};
    switch (state.step) {
      case 'antenna':
        Object.assign(map, { Digit1: 'antenna:L', Digit2: 'antenna:R', KeyC: 'crate', KeyP: 'power', KeyB: 'plug', KeyZ: 'beanbag' });
        break;
      case 'handshake':
        Object.assign(map, { KeyL: 'call', KeyR: 'answer', KeyZ: 'beanbag' });
        break;
      case 'ping':
        Object.assign(map, { Space: 'ping', KeyZ: 'beanbag' });
        break;
      case 'crawl':
        Object.assign(map, { Space: 'send', KeyU: 'sneakernet', KeyI: 'chat', KeyK: 'link', KeyM: 'mute+', KeyJ: 'mute-', KeyW: 'wait', KeyZ: 'beanbag' });
        break;
      case 'hundred': {
        const running = state.gate !== null && state.gate.over === null;
        if (running) {
          if (code === 'Space') holdQueued = true;
          return;
        }
        Object.assign(map, {
          Space: 'gate',
          KeyO: 'microwave',
          KeyT: 'certificate',
          KeyX: 'logOffer',
          Enter: state.lastGate ? 'whiteboard' : 'shipProven',
        });
        break;
      }
      case 'card': {
        const at = CLAIM_ROWS.findIndex((r) => r.id === cardRow);
        if (code === 'ArrowUp' || code === 'ArrowDown') {
          const step = code === 'ArrowUp' ? -1 : 1;
          cardRow = CLAIM_ROWS[(at + step + CLAIM_ROWS.length) % CLAIM_ROWS.length].id;
          return;
        }
        const sticker = ({ Digit1: 'running', Digit2: 'not-yet', Digit3: 'predicted' } as const)[code as 'Digit1'];
        if (sticker) {
          apply({ type: 'sticker', row: cardRow, sticker });
          aimNext();
        }
        return;
      }
      default:
        break;
    }
    const id = map[code];
    if (id) onAct(id);
  }

  function onKeyUp(event: KeyboardEvent): void {
    held.delete(event.code);
  }

  function onBlur(): void {
    held.clear();
  }

  function gateInput(): GateInput {
    const axis = (minus: string, plus: string): number => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0);
    const hold = holdQueued;
    holdQueued = false;
    return { sender: axis('KeyA', 'KeyD'), receiver: axis('ArrowLeft', 'ArrowRight'), hold };
  }

  function open(): boolean {
    if (view) return false;
    if (document.pointerLockElement) document.exitPointerLock();
    view = createBenchView(ports.container, onAct);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    if (state.step === 'antenna' && lines.length === 0) hear([spoken('L1')]);
    if (state.step === 'crawl' && state.file === 'deck' && awayS > AWAY_S) {
      hear([spoken('sys.away', { pct: Math.floor(progress(state) * 100) })]);
    }
    if (state.step === 'done') hear([spoken('L18')]);
    awayS = 0;
    hud.set(null);
    chipState = null;
    render();
    return true;
  }

  function close(): void {
    if (!view) return;
    save(true);
    notebook = false;
    held.clear();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', onBlur);
    view.dispose();
    view = null;
    chipState = null;
  }

  function render(): void {
    dirty = false;
    renderS = 0;
    view?.render({
      state,
      lines,
      hints: [...hintsFor(state), { label: UI.notebook.open, act: 'notebook' }],
      notebook,
      smokeAgeS,
      timeS,
      cardRow,
      peel,
      feed,
    });
  }

  /** The crawl runs on while the overlay is closed; nothing else does. */
  function runsAlone(s: BenchState): boolean {
    return s.step === 'crawl' && (s.file !== null || s.sneakernetS !== null || s.waitS !== null);
  }

  function advance(dt: number, input?: GateInput): void {
    const out = tick(state, dt, input);
    const before = state.step;
    state = out.state;
    hear(out.lines);
    saveS += dt;
    // The mesh feed belongs to the crawl, also when the crawl ends on its own.
    if (state.step !== before && before === 'crawl') feed = [];
    if (state.step !== before || saveS > SAVE_EVERY_S) {
      saveS = 0;
      save();
    }
  }

  function update(dt: number, player: { x: number; z: number }, interact: boolean, riding: boolean): boolean {
    const wall = now();
    const wallS = lastWall === null ? dt : (wall - lastWall) / 1000;
    lastWall = wall;
    const step = Math.min(Math.max(dt, wallS, 0), WALL_CAP_S);
    if (!view) {
      near = !riding && nearBench(player.x, player.z);
      if (runsAlone(state)) {
        awayS += step;
        advance(step);
      }
      const started = state.step !== 'antenna' && state.step !== 'done';
      let blocked: boolean | null = null;
      const isBlocked = (): boolean => (blocked ??= ports.blocked());
      if (announce && !isBlocked()) {
        announce = false;
        writeStored(BENCH_ANNOUNCED_KEY, '1');
        ports.say(UI.announce.who, UI.announce.text);
      }
      if (!started) hud.set(null);
      else if (state !== chipState || isBlocked() !== chipBlocked) {
        chipState = state;
        chipBlocked = isBlocked();
        hud.set(chipBlocked ? null : chipText(state));
      }
      if (interact && near && !isBlocked()) {
        open();
        return true;
      }
      return false;
    }
    timeS += step;
    smokeAgeS += step;
    if (peel) peel.ageS += step;
    advance(step, state.step === 'hundred' ? gateInput() : undefined);
    // The DOM is redrawn at a calm rate; input and new lines redraw at once.
    renderS += step;
    const live = state.step === 'hundred' && state.gate !== null && state.gate.over === null;
    if (dirty || renderS >= (live ? RENDER_EVERY_S / 2.5 : RENDER_EVERY_S)) render();
    return true;
  }

  function snapshot(): BenchDebugState {
    return {
      enabled: true,
      open: view !== null,
      step: state.step,
      chip: hud.text,
      prompt: !view && near && !ports.blocked() ? UI.prompt : null,
      file: state.file,
      menuDone: state.menuDone,
      pct: Math.floor(progress(state) * 100),
      minutesLeft: minutesLeft(state),
      dry: isDry(state),
      measuredHere: measuredHere(state.lanes.link),
      lanes: { ...state.lanes },
      muted: state.muted,
      minMutes: minMutes(),
      spent: { bench: spentS(state, 'bench'), island: spentS(state, 'island') },
      demand: { bench: demandS(state, 'bench'), island: demandS(state, 'island') },
      ssh: state.ssh,
      typed: state.typed,
      gate: state.gate
        ? {
            seed: state.gate.seed,
            sent: state.gate.sent,
            holdsLeft: state.gate.holdsLeft,
            over: state.gate.over,
            senderError: state.gate.sender.drift - state.gate.sender.trim,
            receiverError: state.gate.receiver.drift - state.gate.receiver.trim,
            warning: warningNow(state.gate)?.kind ?? null,
          }
        : null,
      lastGate: state.lastGate,
      bestGate: state.bestGate,
      gamePassed: state.gamePassed,
      card: { ...state.card },
      filledBy: state.filledBy,
      shortcuts: [...state.shortcuts],
      footFile: state.footFile,
      lines: lines.map((l) => (l.who ? `${l.who}: ${l.text}` : l.text)),
      notebook,
    };
  }

  const after = (): BenchDebugState => {
    render();
    save();
    return snapshot();
  };

  const debug: BenchDebugApi = {
    start(): BenchDebugState {
      open();
      return snapshot();
    },
    step(n): BenchDebugState {
      const index = Math.min(Math.max(Math.round(Number(n)), 1), 7) - 1;
      const s = freshBench();
      s.antennaL = true;
      s.antennaR = true;
      s.spareFound = true;
      s.called = index >= 1;
      s.step = STEPS[index];
      if (index >= 4) {
        s.menuDone = true;
        s.rekeyed = true;
      }
      if (index >= 5) s.ssh = 'done';
      state = s;
      lines = [];
      feed = [];
      if (s.step === 'ssh') hear([spoken('sys.sshLogin')]);
      if (s.step === 'hundred') hear([spoken('L11'), spoken('L12')]);
      if (s.step === 'card') hear([spoken('L17')]);
      return after();
    },
    skipCrawl(): BenchDebugState {
      if (state.step === 'crawl') apply({ type: 'beanbag' });
      return after();
    },
    lane(which, lane): BenchDebugState {
      apply(which === 'link' ? { type: 'linkLane', lane } : { type: 'chatLane', lane });
      return after();
    },
    mute(n): BenchDebugState {
      apply({ type: 'mute', n: Number(n) });
      return after();
    },
    gate(seed, bot): GateOver | null {
      if (state.step !== 'hundred') return null;
      if (bot) {
        const name = seed ?? `bot-${state.gateRuns}`;
        const over = playGate(name, createGateBot(FEEL.gate.botReactionS.value), { microwaveOff: state.microwaveAsked });
        const gate = createGate(name, state.microwaveAsked);
        state = { ...state, gateRuns: state.gateRuns + 1, gate: { ...gate, sent: over.sent, over }, lastGate: over };
        state.bestGate = Math.max(state.bestGate, over.sent);
        if (over.passed) state.gamePassed = true;
        after();
        return over;
      }
      apply({ type: 'gate' });
      if (seed && state.gate) state = { ...state, gate: createGate(seed, state.microwaveAsked) };
      after();
      return null;
    },
    claim(row, sticker): BenchDebugState {
      apply({ type: 'sticker', row, sticker });
      aimNext();
      return after();
    },
    act(id): BenchDebugState {
      onAct(String(id));
      return after();
    },
    state: () => snapshot(),
    reset(): void {
      close();
      state = freshBench();
      lines = [];
      feed = [];
      notebook = false;
      save(true);
    },
  };

  return {
    update,
    prompt: () => (!view && near && !ports.blocked() ? UI.prompt : null),
    get active(): boolean {
      return view !== null;
    },
    started,
    debug,
    dispose(): void {
      close();
      hud.dispose();
    },
  };
}
