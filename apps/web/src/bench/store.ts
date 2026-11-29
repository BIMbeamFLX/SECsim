/**
 * The bench's save, secsim.bench.v1: step, shortcuts used, lane choices, mutes, the best gate
 * and the claim card. A running gate is never saved; a crawl resumes at its byte count. Anything
 * unreadable falls back to a fresh bench.
 */
import { type Claim, CLAIM_ROWS } from '../mesh/bench.data';
import { createBench, type BenchState, type Lane, type Shortcut, type SshPhase, type Step, STEPS } from './logic';

/** Storage key of the bench. */
export const BENCH_KEY = 'secsim.bench.v1';

const LANES: readonly Lane[] = ['bench', 'island'];
const CLAIMS: readonly Claim[] = ['running', 'not-yet', 'predicted'];
const SHORTCUTS: readonly Shortcut[] = [
  'plug',
  'crate',
  'autoHands',
  'beanbag',
  'skipBench',
  'sneakernet',
  'wait',
  'mute',
  'moveChat',
  'autoType',
  'shipProven',
  'certificate',
  'logOffer',
  'shadrachCard',
];

/** What goes into storage. */
export interface BenchSave {
  v: 1;
  step: Step;
  shortcuts: Shortcut[];
  lanes: { link: Lane; chat: Lane };
  muted: number;
  menuDone: boolean;
  file: 'menu' | 'deck' | null;
  bytes: number;
  rekeyed: boolean;
  standup: boolean;
  hourRolled: boolean;
  footFile: boolean;
  gateRuns: number;
  bestGate: number;
  gamePassed: boolean;
  microwaveAsked: boolean;
  card: Record<string, Claim | null>;
  wrong: number;
  filledBy: 'player' | 'shadrach' | null;
}

/** The save of a state. */
export function toSave(state: BenchState): BenchSave {
  // A step that runs on a timer resumes at its start: the hands, the ping round, the login.
  return {
    v: 1,
    step: state.step,
    shortcuts: [...state.shortcuts],
    lanes: { ...state.lanes },
    muted: state.muted,
    menuDone: state.menuDone,
    file: state.file,
    bytes: Math.floor(state.bytes),
    rekeyed: state.rekeyed,
    standup: state.standup,
    hourRolled: state.hourRolled,
    footFile: state.footFile,
    gateRuns: state.gateRuns,
    bestGate: state.bestGate,
    gamePassed: state.gamePassed,
    microwaveAsked: state.microwaveAsked,
    card: { ...state.card },
    wrong: state.wrong,
    filledBy: state.filledBy,
  };
}

const int = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : 0;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.find((x) => x === v) ?? fallback;

/** A state from storage text; garbage gives a fresh bench. */
export function parseBench(text: string | null): BenchState {
  const fresh = createBench();
  if (!text) return fresh;
  try {
    const raw = JSON.parse(text) as Partial<Record<keyof BenchSave, unknown>> | null;
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return fresh;
    const state = createBench();
    state.step = oneOf(raw.step, STEPS, 'antenna');
    // Steps 1 to 3 restart as a whole; they take seconds.
    if (state.step === 'handshake' || state.step === 'ping') state.step = 'antenna';
    state.shortcuts = Array.isArray(raw.shortcuts)
      ? [...new Set(raw.shortcuts as unknown[])].filter((s): s is Shortcut => SHORTCUTS.some((k) => k === s))
      : [];
    const lanes = (raw.lanes ?? {}) as Record<string, unknown>;
    state.lanes = { link: oneOf(lanes.link, LANES, 'bench'), chat: oneOf(lanes.chat, LANES, 'bench') };
    state.muted = int(raw.muted, 14);
    state.menuDone = raw.menuDone === true;
    state.file = raw.file === 'menu' || raw.file === 'deck' ? raw.file : null;
    state.bytes = state.file ? int(raw.bytes, 1 << 24) : 0;
    state.rekeyed = raw.rekeyed === true;
    state.standup = raw.standup === true;
    state.hourRolled = raw.hourRolled === true;
    state.footFile = raw.footFile === true;
    state.gateRuns = int(raw.gateRuns, 1e6);
    state.bestGate = int(raw.bestGate, 100);
    state.gamePassed = raw.gamePassed === true;
    state.microwaveAsked = raw.microwaveAsked === true;
    const card = (raw.card ?? {}) as Record<string, unknown>;
    for (const row of CLAIM_ROWS) {
      const v = card[row.id];
      state.card[row.id] = CLAIMS.find((c) => c === v) ?? null;
    }
    state.wrong = int(raw.wrong, 99);
    state.filledBy = raw.filledBy === 'player' || raw.filledBy === 'shadrach' ? raw.filledBy : null;
    if (state.step === 'ssh') state.ssh = 'login' satisfies SshPhase;
    return state;
  } catch {
    return fresh;
  }
}

/** True if a state differs from a fresh bench: the player has sat down and done something. */
export function hasProgress(state: BenchState): boolean {
  return JSON.stringify(toSave(state)) !== JSON.stringify(toSave(createBench()));
}

/** Storage key of the one line that says Bench Day opened ("1" once said). */
export const BENCH_ANNOUNCED_KEY = 'secsim.bench.announced.v1';

/** True if the opening line is still due: never said, and the bench never played. */
export function announceDue(stored: string | null, progress: boolean): boolean {
  return stored !== '1' && !progress;
}
