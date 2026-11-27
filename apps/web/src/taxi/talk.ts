/**
 * CONVINCE!, the taxi persuasion (docs/ARRIVAL-V3.md, section 5), as a pure state machine: no
 * DOM, no clock of its own. Three objections in a fixed order, three answers each; an everyday
 * answer lights two letters of the TAXI sign, any other one. Four letters mean yes; after the
 * third objection he says yes anyway. The sticker is an instant yes, and 20 s without an answer
 * picks the everyday one. It always ends in yes.
 */
import { TALK, type TalkLine } from './talk.data';

/** Where the talk stands. */
export type TalkPhase = 'lines' | 'ask' | 'done';

/** How the yes came. */
export type TalkWay = 'answers' | 'sticker';

/** What happened in one step, for the view. */
export type TalkEvent =
  | { type: 'line'; line: TalkLine }
  | { type: 'ask'; objection: number }
  | { type: 'letters'; lit: number }
  | { type: 'done'; way: TalkWay };

/** Snapshot of the talk. */
export interface TalkState {
  phase: TalkPhase;
  /** Objection index (0 to 2) being asked or answered. */
  objection: number;
  /** Lit letters of the sign, 0 to 4. */
  lit: number;
  /** The line on screen, or null while a question waits. */
  line: TalkLine | null;
  /** Seconds left of the line, or of the answer timeout while asking. */
  leftS: number;
  /** Answer index per answered objection. */
  picks: number[];
  /** Answers the timeout picked. */
  timeouts: number;
  way: TalkWay | null;
}

/** Data the machine runs on; TALK by default, smaller sets in tests. */
export type TalkData = Pick<
  typeof TALK,
  'driver' | 'sign' | 'timeoutS' | 'lineMinS' | 'perCharS' | 'opening' | 'objections' | 'gift' | 'sticker' | 'yes'
>;

/** The running talk. */
export interface TalkMachine {
  readonly state: Readonly<TalkState>;
  /** Answer the asked objection; false if nothing is asked or the index is wrong. */
  answer(index: number): boolean;
  /** Point at the sticker: instant yes. False once the yes is under way. */
  sticker(): boolean;
  /** Skip the line on screen (Space). */
  next(): void;
  step(dt: number): TalkEvent[];
}

/** Seconds a line stays on screen. */
export function lineSeconds(line: TalkLine, data: TalkData = TALK): number {
  return data.lineMinS + line.text.length * data.perCharS;
}

/** Index of the everyday answer of an objection: the first one that lights two letters. */
export function everydayIndex(data: TalkData, objection: number): number {
  const index = data.objections[objection]?.answers.findIndex((answer) => answer.letters === 2);
  return index === undefined || index < 0 ? 0 : index;
}

/** Start the talk with the opening lines. */
export function createTalk(data: TalkData = TALK): TalkMachine {
  const letters = data.sign.length;
  const state: TalkState = {
    phase: 'lines',
    objection: 0,
    lit: 0,
    line: null,
    leftS: 0,
    picks: [],
    timeouts: 0,
    way: null,
  };
  let queue: TalkLine[] = [];
  /** What follows the queued lines. */
  let then: 'ask' | 'done' = 'ask';
  /** True once the yes lines are queued: answers and the sticker are over. */
  let yesQueued = false;
  let pending: TalkEvent[] = [];

  function play(lines: readonly TalkLine[], after: 'ask' | 'done'): void {
    queue = [...lines];
    then = after;
    state.phase = 'lines';
    state.line = null;
    state.leftS = 0;
  }

  function light(count: number): void {
    const lit = Math.min(letters, state.lit + count);
    if (lit === state.lit) return;
    state.lit = lit;
    pending.push({ type: 'letters', lit });
  }

  function yes(way: TalkWay, before: readonly TalkLine[]): void {
    yesQueued = true;
    state.way = way;
    play([...before, ...data.yes], 'done');
  }

  function answer(index: number): boolean {
    if (state.phase !== 'ask') return false;
    const objection = data.objections[state.objection];
    const picked = objection?.answers[index];
    if (!objection || !picked) return false;
    state.picks.push(index);
    light(picked.letters);
    const said: TalkLine[] = [
      { speaker: 'YOU', text: picked.text },
      { speaker: data.driver, text: picked.reply },
    ];
    if (state.lit >= letters) {
      yes('answers', said);
    } else if (state.objection >= data.objections.length - 1) {
      // The last letter is a gift: the talk never ends dark.
      light(letters);
      yes('answers', [...said, data.gift]);
    } else {
      state.objection += 1;
      play(said, 'ask');
    }
    return true;
  }

  play(data.opening, 'ask');

  return {
    state,
    answer,
    sticker(): boolean {
      if (yesQueued || state.phase === 'done') return false;
      light(letters);
      yes('sticker', data.sticker.lines);
      return true;
    },
    next(): void {
      if (state.phase === 'lines') state.leftS = 0;
    },
    step(dt: number): TalkEvent[] {
      const events = pending;
      pending = [];
      if (state.phase === 'done') return events;
      state.leftS -= Math.max(0, dt);
      if (state.phase === 'ask') {
        if (state.leftS <= 0) {
          state.timeouts += 1;
          answer(everydayIndex(data, state.objection));
          events.push(...pending);
          pending = [];
        } else {
          return events;
        }
      }
      // Lines: show the next one when the current one has run out.
      while (state.phase === 'lines' && state.leftS <= 0) {
        const line = queue.shift();
        if (line) {
          state.line = line;
          state.leftS = lineSeconds(line, data);
          events.push({ type: 'line', line });
        } else if (then === 'ask') {
          state.phase = 'ask';
          state.line = null;
          state.leftS = data.timeoutS;
          events.push({ type: 'ask', objection: state.objection });
        } else {
          state.phase = 'done';
          state.line = null;
          events.push({ type: 'done', way: state.way ?? 'answers' });
        }
      }
      return events;
    },
  };
}
