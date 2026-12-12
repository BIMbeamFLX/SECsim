/**
 * Friday's mini-show (docs/DEMO-DAY.md §7): the solved room is the demo. A pure reducer over
 * the room's result, the seed and the player's choices; the same inputs give the same show,
 * at most two glitches, and only the zap total.
 */
import type { Lamp, Puzzle, Solver } from './engine';
import { HELP, ICONS, type Line, SHOW } from './rooms/w1';
import { createRng } from '../util/random';

/** What the room hands to Friday. */
export interface ShowInput {
  solved: Record<Puzzle, Solver>;
  drawer: boolean;
  /** The crate adapters of the heist are on the bench (spec 3.2): READY runs smooth. */
  adapters?: boolean;
  /** A clanker side effect that waits for the stage. */
  clanker: Lamp | null;
  seed: string;
}

/** The show's steps in order; extra runs only with a pending clanker. */
export type ShowStepId =
  | 'order'
  | 'ready'
  | 'timer'
  | 'pitch'
  | 'beat-key'
  | 'beat-ledger'
  | 'beat-coins'
  | 'glitch'
  | 'extra'
  | 'question'
  | 'brew'
  | 'result';

/** The question asked after the glitch. */
export type QuestionId = keyof typeof SHOW.questions;
/** The result card's stamp, never a grade. */
export type Stamp = keyof typeof SHOW.stamps;

/** The running show. Plain data. */
export interface ShowState {
  input: ShowInput;
  step: ShowStepId;
  /** The lamp the lesson glitch hits. */
  lesson: Lamp;
  question: QuestionId;
  /** Answers in the order the buttons show them. */
  answers: string[];
  /** Button of the principle fix at the glitch (0 or 1); the wrong fix takes the other. */
  fixAt: 0 | 1;
  /** Wrong fixes tried at the glitch. */
  wrongs: number;
  outcome: 'fixed' | 'bitblitboi' | 'own' | null;
  /** What the room said to the last choice. */
  said: Line[];
  zaps: number;
  /** Glitches staged so far: the lesson glitch plus at most one more. */
  glitches: number;
  /** Set on the result card: what the player picked there. */
  done: 'again' | 'bbq' | null;
}

/** The result card. */
export interface ShowResult {
  stamp: Stamp;
  zaps: number;
  notes: string[];
  lines: Line[];
}

const LAMPS: readonly Lamp[] = ['key', 'ledger', 'coins'];
const ORDER: readonly ShowStepId[] = [
  'order',
  'ready',
  'timer',
  'pitch',
  'beat-key',
  'beat-ledger',
  'beat-coins',
  'glitch',
  'extra',
  'question',
  'brew',
  'result',
];
const BEAT_ZAPS: Record<Solver, number> = {
  self: 21, sandwich: 13, bitblitboi: 13, clanker: 5, bank: 0,
};

/** The icon names in the order a seed shows them; "w1" keeps the room's order. */
export function showIcons(seed: string): string[] {
  const icons = [...ICONS];
  if (seed === 'w1') return icons;
  const rng = createRng(`lockin:icons:${seed}`);
  for (let i = icons.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [icons[i], icons[j]] = [icons[j], icons[i]];
  }
  return icons;
}

/** Start the show: the lesson glitch hits a lamp you lit, else one BitBlitBoi lit, else any. */
export function createShow(input: ShowInput): ShowState {
  const rng = createRng(`lockin:show:${input.seed}`);
  const by = (solver: Solver): Lamp[] => LAMPS.filter((lamp) => input.solved[lamp] === solver);
  const pool =
    [by('self'), by('bitblitboi'), [...LAMPS]].find((lamps) => lamps.length > 0) ?? LAMPS;
  const lesson = rng.pick(pool);
  const question: QuestionId = input.clanker ? 'clanker' : rng.pick(['rules', 'fob'] as const);
  const q = SHOW.questions[question];
  const answers: string[] = [q.right, ...q.wrong];
  for (let i = answers.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [answers[i], answers[j]] = [answers[j], answers[i]];
  }
  answers.push(SHOW.goodQuestion);
  const fixAt = rng.int(2) === 0 ? 0 : 1;
  return {
    input: { ...input, solved: { ...input.solved } },
    step: 'order',
    lesson,
    question,
    answers,
    fixAt,
    wrongs: 0,
    outcome: null,
    said: [],
    zaps: 0,
    glitches: 0,
    done: null,
  };
}

function beatLines(input: ShowInput, lamp: Lamp): Line[] {
  const solver = input.solved[lamp];
  if (solver === 'bank') return [SHOW.bankBeat];
  if (solver === 'clanker') return [SHOW.clankerBeat];
  return solver === 'bitblitboi' ? [SHOW.beats[lamp], SHOW.withBit] : [SHOW.beats[lamp]];
}

/** What the stage shows at this step, before the player picks. */
export function showLines(state: ShowState): Line[] {
  const { input } = state;
  switch (state.step) {
    case 'order':
      return [...SHOW.montage, SHOW.order];
    case 'ready':
      if (input.drawer) return [SHOW.go, SHOW.adapter];
      if (input.adapters) return [SHOW.go, SHOW.crate];
      return input.clanker ? [SHOW.go] : [SHOW.go, SHOW.zoom];
    case 'timer':
      return [SHOW.timer, { speaker: null, text: SHOW.name }];
    case 'pitch':
      return [{ speaker: null, text: 'Pitch it in one line.' }];
    case 'beat-key':
      return beatLines(input, 'key');
    case 'beat-ledger':
      return beatLines(input, 'ledger');
    case 'beat-coins':
      return beatLines(input, 'coins');
    case 'glitch':
      return state.wrongs === 0
        ? [SHOW.dare, SHOW.glitch[state.lesson].setup]
        : [SHOW.glitch[state.lesson].setup];
    case 'extra':
      return [HELP.ledger.clanker.friday];
    case 'question':
      return [SHOW.questions[state.question].ask];
    case 'brew':
      return [SHOW.brewAsk];
    case 'result':
      return showResult(state)?.lines ?? [];
  }
}

/** The buttons of this step, at most four. */
export function showChoices(state: ShowState): string[] {
  switch (state.step) {
    case 'pitch':
      return SHOW.pitch.map((option) => option.label);
    case 'beat-key':
    case 'beat-ledger':
    case 'beat-coins':
      return [SHOW.showIt];
    case 'glitch': {
      const glitch = SHOW.glitch[state.lesson];
      const pair = [glitch.fix.label, glitch.wrong.label];
      if (state.fixAt === 1) pair.reverse();
      return [...pair, SHOW.askBit.label, SHOW.ownIt.label];
    }
    case 'question':
      return [...state.answers];
    case 'brew':
      return ['Brew'];
    case 'result':
      return [SHOW.again, SHOW.bbq];
    default:
      return ['Go on'];
  }
}

/** True if this step stages a glitch (the READY gag counts when it shows). */
function stagesGlitch(state: ShowState, step: ShowStepId): boolean {
  if (step === 'glitch' || step === 'extra') return true;
  const { drawer, adapters, clanker } = state.input;
  return step === 'ready' && !drawer && !adapters && !clanker;
}

function nextStep(state: ShowState): ShowStepId {
  let index = ORDER.indexOf(state.step) + 1;
  if (ORDER[index] === 'extra' && !state.input.clanker) index += 1;
  return ORDER[Math.min(index, ORDER.length - 1)];
}

/** Pick a button (0 first); a step without a decision just moves on. */
export function advanceShow(state: ShowState, choice = 0): ShowState {
  const s: ShowState = { ...state, answers: [...state.answers], said: [] };
  const rng = createRng(`lockin:zaps:${state.input.seed}:${state.step}:${state.wrongs}`);
  const jitter = (): number => rng.int(4);
  switch (state.step) {
    case 'pitch': {
      const option = SHOW.pitch[Math.min(Math.max(choice, 0), SHOW.pitch.length - 1)];
      s.said = [option.reply];
      s.zaps += [8, 5, 3][SHOW.pitch.indexOf(option)] + jitter();
      break;
    }
    case 'beat-key':
    case 'beat-ledger':
    case 'beat-coins': {
      const lamp = state.step.slice(5) as Lamp;
      s.zaps += BEAT_ZAPS[state.input.solved[lamp]] + jitter();
      break;
    }
    case 'glitch': {
      const glitch = SHOW.glitch[state.lesson];
      const solver = state.input.solved[state.lesson];
      const { askBit } = SHOW;
      const bitReply =
        solver === 'bitblitboi' ? askBit.reply : solver === 'self' ? askBit.self : askBit.other;
      if (choice === state.fixAt) {
        s.outcome = state.wrongs > 0 ? 'bitblitboi' : 'fixed';
        s.said = [glitch.fix.reply];
        s.zaps += 21 + jitter();
      } else if (choice === 1 - state.fixAt) {
        s.wrongs += 1;
        s.said = [glitch.wrong.reply];
        if (s.wrongs >= 2) {
          s.outcome = 'bitblitboi';
          s.said.push(SHOW.bitSteps, glitch.fix.reply);
          s.zaps += 8 + jitter();
        }
      } else if (choice === 2) {
        s.outcome = 'bitblitboi';
        s.said = [bitReply, glitch.fix.reply];
        s.zaps += 13 + jitter();
      } else if (choice === 3) {
        s.outcome = 'own';
        s.said = [SHOW.ownIt.reply];
        s.zaps += 13 + jitter();
      }
      if (s.outcome === null) return s;
      break;
    }
    case 'question': {
      const q = SHOW.questions[state.question];
      const answer = state.answers[Math.min(Math.max(choice, 0), state.answers.length - 1)];
      s.said = answer === q.right ? [SHOW.thanks] : [SHOW.explains(q.right)];
      if (answer === q.right) s.zaps += 8 + jitter();
      break;
    }
    case 'brew':
      s.said = [...SHOW.brew];
      break;
    case 'result':
      s.done = choice === 0 ? 'again' : 'bbq';
      return s;
    default:
      break;
  }
  if (stagesGlitch(s, state.step)) s.glitches += 1;
  s.step = nextStep(state);
  return s;
}

/** The result card once the show reached it, else null. */
export function showResult(state: ShowState): ShowResult | null {
  if (state.step !== 'result') return null;
  const solvers = Object.values(state.input.solved);
  let stamp: Stamp = 'smooth';
  if (solvers.includes('bank') || state.outcome === 'own') stamp = 'glorious';
  else if (solvers.some((by) => by !== 'self') || state.outcome !== 'fixed') stamp = 'wobbly';
  const notes = [SHOW.liked[stamp], SHOW.learned[state.lesson]];
  const lines: Line[] = [{ speaker: null, text: SHOW.stamps[stamp] }];
  if (solvers.includes('bank')) lines.push(SHOW.digest);
  lines.push(SHOW.pirate);
  return { stamp, zaps: state.zaps, notes, lines };
}

/** A few ticker comments for a step, seeded; only the total is ever shown as a number. */
export function zapTicker(state: ShowState): string[] {
  const rng = createRng(`lockin:ticker:${state.input.seed}:${state.step}`);
  return [rng.pick(SHOW.zapComments), rng.pick(SHOW.zapComments)];
}
