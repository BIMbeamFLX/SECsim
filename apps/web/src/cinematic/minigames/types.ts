/**
 * Contract of the intro minigames (INTRO.md section 5): pure rules that run in Node, a DOM view
 * per game, and the definition that ties both to the results. The rules know nothing about the
 * DOM, the clock or Math.random: time comes in as dt (capped by the director), randomness from
 * ctx.rng, input as plain records. Same seed and same inputs give the same run.
 */
import type { Rng } from '../../util/random';
import type { IntroResults } from '../engine/results';
import type { MinigameId, SfxName } from '../engine/types';

/**
 * One input of the player. 'press': a click on a named target, or Enter (target 'enter');
 * 'hover': the pointer entered a target; 'drop': a dragged item let go at a point of the panel
 * (x, y from 0 to 1). Space and the arrow keys never reach a game.
 */
export interface MinigameInput {
  kind: 'press' | 'hover' | 'drop';
  target: string;
  x?: number;
  y?: number;
}

/** Something that happened in a game: the view draws it, the frame plays its sound. */
export interface GameEvent {
  /** Running number within the game, from 1. */
  n: number;
  kind: string;
  /** Play seconds of the event. */
  at: number;
  /** What it happened to (card index, item id ...), if anything. */
  target?: string;
}

/** Fields every game state has. */
export interface GameStateBase {
  /** Play seconds (input open). */
  t: number;
  /** Seconds since the player's last input that changed something. */
  idleS: number;
  /** Events so far, oldest first. */
  events: GameEvent[];
  /** Inputs the game took. */
  inputs: number;
  readonly reduced: boolean;
}

/** Pure rules of one minigame. */
export interface MinigameRules<S extends GameStateBase, R> {
  readonly id: MinigameId;
  /** Seconds of play before the game ends by itself at the latest (the play window). */
  readonly windowS: number;
  init(rng: Rng, reducedMotion: boolean): S;
  /** Advance by dt play seconds with this frame's inputs; may reuse the state object. */
  step(state: S, dt: number, inputs: readonly MinigameInput[]): S;
  /** Solved, with its last animation played: the play shot may end now. */
  done(state: S): boolean;
  /** Resolve at once along the automatic path (the timeout); never a failure. */
  finish(state: S): S;
  result(state: S): R;
  /** What a skip or a chapter jump leaves behind. */
  readonly defaultResult: R;
  /** Keys of the lines the game shows now (shot cues marked byGame). */
  lines(state: S): readonly string[];
}

/** What a view needs each frame besides the game state. */
export interface ViewFrame {
  /** Seconds into the shot. */
  localS: number;
  /** Seconds into the shot when input opens (end of the pre-roll). */
  preRollS: number;
  /** Shot length. */
  durationS: number;
  /** True while the play shot holds for loading (frozen, no input). */
  holding: boolean;
  reducedMotion: boolean;
  /** Results of the play so far (result shots draw them). */
  results: Readonly<IntroResults>;
  /** Size of the view's main panel in CSS pixels. */
  width: number;
  height: number;
  /** Where an anchor of the set (a hand, a suitcase corner) is in the main panel, or null. */
  project(id: string): { x: number; y: number; r: number } | null;
}

/** The DOM of a game: one element per panel it draws. */
export interface GameView<S> {
  /** Element of a panel of the page, or null if the view does not draw that panel. */
  element(panelId: string): HTMLElement | null;
  /** Draw the game (setup, play or the final state of a result shot). */
  draw(state: S, frame: ViewFrame, role: 'setup' | 'play' | 'result'): void;
  /** A point of a drawn prop for balloons and labels, in panel pixels (0,0 top left). */
  anchor?(panelId: string, id: string): { x: number; y: number; r: number } | null;
  /** Hit boxes of the named targets in CSS pixels of the viewport, for QA and automation. */
  targets(): Record<string, { x: number; y: number; width: number; height: number }>;
  dispose(): void;
}

/** Everything about one minigame: rules, view, sounds and how its result is kept. */
export interface MinigameDef<S extends GameStateBase, R> {
  readonly rules: MinigameRules<S, R>;
  /** Build the view; send() queues an input for the next step. */
  createView(send: (input: MinigameInput) => void, reducedMotion: boolean): GameView<S>;
  /** Write a result into the play's results. */
  apply(results: IntroResults, result: R): IntroResults;
  /** Variant of the result shot's lines ('none', 'some' ...), or null. */
  variant?(results: Readonly<IntroResults>): string | null;
  /** Template values of the result shot's lines. */
  values?(results: Readonly<IntroResults>): Readonly<Record<string, string>>;
  /** Sound of an event, if any: a name, or a name pitched by semitones and scaled in gain. */
  sound(event: GameEvent): SfxName | SfxPlay | null;
  /**
   * Keys of the byGame lines of a result shot at its local time, from the final state (a result
   * whose words depend on how the play went, e.g. who cheated). None without it.
   */
  resultLines?(final: S, localS: number): readonly string[];
}

/** A one-shot sound with its pitch and level (engine/audio.ts). */
export interface SfxPlay {
  name: SfxName;
  /** Pitch shift in semitones (frequency times 2^(n/12)); 0 by default. */
  semitones?: number;
  /** Gain factor; 1 by default. */
  gain?: number;
}

/** Append an event to a state and return it. */
export function emit<S extends GameStateBase>(state: S, kind: string, target?: string): GameEvent {
  const event: GameEvent = { n: state.events.length + 1, kind, at: state.t };
  if (target !== undefined) event.target = target;
  state.events.push(event);
  return event;
}

/** The common fields of a fresh state. */
export function baseState(reducedMotion: boolean): GameStateBase {
  return { t: 0, idleS: 0, events: [], inputs: 0, reduced: reducedMotion };
}
