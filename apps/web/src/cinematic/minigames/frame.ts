/**
 * The frame of the interactive panels (INTRO.md section 5.1): runs the game of a play shot on
 * the shot's capped frame time, routes clicks and Enter to it (never Space or the arrows), plays
 * the sounds of its events, draws the sand timer and, on the world stage, the orange frame. It
 * keeps the results of the play: solved, solved at the timeout, or the default after a skip or
 * a chapter jump. Pages and lettering stay with the director; the frame hands it the view's
 * elements per panel and the keys of the lines the game shows.
 */
import './frame.css';
import type { Rng } from '../../util/random';
import { DEFAULT_RESULTS, type IntroResults, withPlayed } from '../engine/results';
import type { GameStatus, MinigameId, SfxName, SfxOptions, TimedShot } from '../engine/types';
import { preRollS } from '../script/text';
import { createSession, type EndReason, MAX_STEP_S, type Session } from './session';
import type { GameStateBase, GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** Any game's definition, for the registry. */
export type AnyMinigame = MinigameDef<GameStateBase, unknown>;

/** The games of the intro by id. */
export type MinigameRegistry = Partial<Record<MinigameId, AnyMinigame>>;

/** What the director tells the frame each frame. */
export interface FrameInput {
  /** The play shot holds for loading: frozen, no input. */
  holding: boolean;
  /** Draw the main view in the frame's own layer (world stage, or no comic page). */
  layer: boolean;
  /** Size of the game's main panel in CSS pixels (the viewport on the world stage). */
  width: number;
  height: number;
  /** A set anchor projected into the main panel, or null. */
  project(id: string): { x: number; y: number; r: number } | null;
}

/** The minigame frame of one intro. */
export interface MinigameHost {
  /** Layer for the sand timer, the world frame and world-stage views. */
  readonly layer: HTMLDivElement;
  /** Results of this play so far. */
  readonly results: IntroResults;
  /** The view's element for a panel of a minigame shot, or null. */
  element(shot: TimedShot, panelId: string): HTMLElement | null;
  /** A drawn prop of a DOM panel, in panel pixels, for balloon tails and labels. */
  anchor(shot: TimedShot, panelId: string, id: string): { x: number; y: number; r: number } | null;
  /** Step and draw the game of a minigame shot; true once a play shot is solved. */
  update(shot: TimedShot, localS: number, input: FrameInput): boolean;
  /** Keys of the byGame lines to show now (a result shot's from its game's resultLines). */
  lines(shot: TimedShot): ReadonlySet<string>;
  /**
   * State of a game for the set to draw: the running session's (play shot), else the final
   * state once it has one, else null.
   */
  state(id: MinigameId): Readonly<GameStateBase> | null;
  /** Enter: true if a running game took it. */
  enter(): boolean;
  /** The playhead left a shot: ends its game with the reason ('seek' drops it unscored). */
  leave(shot: TimedShot, reason: EndReason | 'seek'): void;
  /** Variant of a result shot's lines from the results. */
  variant(shot: TimedShot): string | null;
  /** Template values of a result shot's lines. */
  values(shot: TimedShot): Readonly<Record<string, string>> | null;
  /** QA status of the game of a shot, or null. */
  status(shot: TimedShot | null): GameStatus | null;
  /** Hide the timer, the world frame and the world view (not a minigame shot). */
  hide(): void;
  /** Forget every game and result, for a replay. */
  reset(): void;
  dispose(): void;
}

interface Game {
  def: AnyMinigame;
  view: GameView<GameStateBase>;
  session: Session<GameStateBase, unknown> | null;
  /** Shot whose play the session runs. */
  playShot: string | null;
  /** State the result shot draws. */
  final: GameStateBase | null;
  /** State of the setup shot, a fresh game. */
  fresh: GameStateBase | null;
  queue: MinigameInput[];
  /** performance.now() of the first input not yet drawn. */
  inputAt: number | null;
  latencyMs: number | null;
  /** Events whose sound has played. */
  heard: number;
  /** The play shot holds for loading (QA status). */
  holding: boolean;
  /** Local seconds of the result shot last drawn (its timed lines). */
  resultS: number;
}

/** Settings of the frame. */
export interface HostOptions {
  reducedMotion: boolean;
  /** Plays a one-shot sound, optionally pitched (semitones) and scaled (gain). */
  play(name: SfxName, options?: SfxOptions): void;
  /** Deterministic randomness by name. */
  rng(name: string): Rng;
  /** Milliseconds now; performance.now() by default. */
  now?(): number;
}

function div(className: string, parent: HTMLElement): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  parent.append(node);
  return node;
}

/** Sand timer as SVG: the top bulb empties as `left` goes from 1 to 0. */
function timerSvg(left: number): string {
  const k = Math.min(Math.max(left, 0), 1);
  const f = (v: number): string => v.toFixed(1);
  const level = 25 - 19 * k;
  const half = (9 * (25 - level)) / 20;
  const gone = 1 - k;
  const sand =
    `<path d="M${f(16 - half)} ${f(level)}H${f(16 + half)}L16 25Z" fill="#f7931a"/>` +
    `<path d="M${f(16 - 9 * gone)} 47H${f(16 + 9 * gone)}L16 ${f(47 - 16 * gone)}Z" ` +
    'fill="#f7931a"/>' +
    (k > 0 && k < 1 ? '<path d="M16 25V46" stroke="#f7931a" stroke-width="1.4"/>' : '');
  return (
    '<svg viewBox="0 0 32 52" aria-hidden="true">' +
    '<path d="M7 4c0 12 8 14 8 22s-8 10-8 22h18c0-12-8-14-8-22s8-10 8-22z" fill="#efebe3" ' +
    'stroke="#141414" stroke-width="2.5"/>' +
    sand +
    '<path d="M4 3h24M4 49h24" stroke="#141414" stroke-width="3.5" stroke-linecap="round"/>' +
    '</svg>'
  );
}

/** Build the frame inside the comic stage of the overlay. */
export function createMinigameHost(
  parent: HTMLElement,
  registry: MinigameRegistry,
  options: HostOptions,
): MinigameHost {
  const now = options.now ?? (() => performance.now());
  const layer = div('mg-layer', parent);
  const world = div('mg-world', layer);
  const worldFrame = div('mg-world-frame', layer);
  const timer = div('mg-timer', layer);
  world.hidden = true;
  worldFrame.hidden = true;
  timer.hidden = true;
  let games = new Map<MinigameId, Game>();
  let results: IntroResults = { ...DEFAULT_RESULTS };
  let active: MinigameId | null = null;
  let lastTimer = '';

  function game(id: MinigameId): Game | null {
    const def = registry[id];
    if (!def) return null;
    let entry = games.get(id);
    if (!entry) {
      const created: Game = {
        def,
        view: null as unknown as GameView<GameStateBase>,
        session: null,
        playShot: null,
        final: null,
        fresh: null,
        queue: [],
        inputAt: null,
        latencyMs: null,
        heard: 0,
        holding: false,
        resultS: 0,
      };
      created.view = def.createView((input) => {
        if (active !== id || created.session?.phase !== 'play') return;
        created.queue.push(input);
        created.inputAt ??= now();
      }, options.reducedMotion);
      games.set(id, created);
      entry = created;
    }
    return entry;
  }

  function freshState(entry: Game): GameStateBase {
    entry.fresh ??= entry.def.rules.init(
      options.rng(`minigame:${entry.def.rules.id}:fresh`),
      options.reducedMotion,
    );
    return entry.fresh;
  }

  function startSession(entry: Game, shot: TimedShot, localS: number): void {
    const pre = preRollS(shot);
    const session = createSession(
      entry.def.rules,
      options.rng(`minigame:${entry.def.rules.id}`),
      options.reducedMotion,
      pre,
    );
    // Entered mid-shot (a seek): replay the automatic path up to here, no input.
    for (let t = MAX_STEP_S; t < localS; t += MAX_STEP_S) session.advance(t, []);
    entry.session = session;
    entry.playShot = shot.id;
    entry.queue = [];
    entry.inputAt = null;
    entry.heard = session.state.events.length;
  }

  function playSounds(entry: Game, state: GameStateBase): void {
    for (let i = entry.heard; i < state.events.length; i += 1) {
      const sound = entry.def.sound(state.events[i]);
      if (typeof sound === 'string') options.play(sound);
      else if (sound) options.play(sound.name, { semitones: sound.semitones, gain: sound.gain });
    }
    entry.heard = state.events.length;
  }

  function showTimer(left: number | null): void {
    timer.hidden = left === null;
    if (left === null) return;
    const key = left.toFixed(2);
    if (key === lastTimer) return;
    lastTimer = key;
    timer.innerHTML = timerSvg(left);
  }

  function mountLayer(entry: Game, layered: boolean, role: string): void {
    world.hidden = !layered;
    worldFrame.hidden = !(layered && role === 'play');
    if (!layered) return;
    const element = entry.view.element('main');
    if (element && element.parentElement !== world) world.replaceChildren(element);
  }

  return {
    layer,
    get results(): IntroResults {
      return results;
    },
    element(shot, panelId): HTMLElement | null {
      const id = shot.minigame?.id;
      if (!id || shot.stage === 'world') return null;
      return game(id)?.view.element(panelId) ?? null;
    },
    anchor(shot, panelId, id): { x: number; y: number; r: number } | null {
      const key = shot.minigame?.id;
      if (!key) return null;
      return games.get(key)?.view.anchor?.(panelId, id) ?? null;
    },
    update(shot, localS, input): boolean {
      const spec = shot.minigame;
      const entry = spec ? game(spec.id) : null;
      if (!spec || !entry) {
        this.hide();
        return false;
      }
      active = spec.id;
      mountLayer(entry, input.layer, spec.role);
      const frame: ViewFrame = {
        localS,
        preRollS: spec.role === 'play' ? preRollS(shot) : 0,
        durationS: shot.durationS,
        holding: input.holding,
        reducedMotion: options.reducedMotion,
        results,
        width: input.width,
        height: input.height,
        project: input.project,
      };
      if (spec.role === 'setup') {
        showTimer(null);
        entry.view.draw(freshState(entry), frame, 'setup');
        return false;
      }
      if (spec.role === 'result') {
        showTimer(null);
        entry.final ??= entry.def.rules.finish(
          entry.def.rules.init(options.rng(`minigame:${spec.id}`), options.reducedMotion),
        );
        entry.resultS = localS;
        entry.view.draw(entry.final, frame, 'result');
        return false;
      }
      // A new play, or the playhead went back inside it (a seek): start the game again.
      const back = entry.session !== null && localS + 1e-6 < entry.session.localS;
      if (!entry.session || entry.playShot !== shot.id || back) startSession(entry, shot, localS);
      const session = entry.session as Session<GameStateBase, unknown>;
      entry.holding = input.holding;
      if (input.holding) {
        entry.queue = [];
        showTimer(1);
        entry.view.draw(session.state, frame, 'play');
        return false;
      }
      const inputs = session.phase === 'play' ? entry.queue.splice(0) : [];
      entry.queue = [];
      const taken = session.advance(localS, inputs);
      playSounds(entry, session.state);
      entry.view.draw(session.state, frame, 'play');
      if (taken > 0 && entry.inputAt !== null) entry.latencyMs = now() - entry.inputAt;
      if (taken > 0 || session.phase !== 'play') entry.inputAt = null;
      const window = Math.max(shot.durationS - frame.preRollS, 1e-6);
      const left = session.phase === 'pre' ? 1 : 1 - (localS - frame.preRollS) / window;
      showTimer(session.phase === 'done' ? null : left);
      return session.phase === 'done';
    },
    lines(shot): ReadonlySet<string> {
      const spec = shot.minigame;
      if (spec?.role === 'result') {
        const entry = games.get(spec.id);
        const timed = entry?.def.resultLines;
        if (!entry || !entry.final || !timed) return new Set();
        return new Set(timed(entry.final, entry.resultS));
      }
      if (!spec || spec.role !== 'play') return new Set();
      const entry = games.get(spec.id);
      const session = entry?.session;
      if (!entry || !session || entry.playShot !== shot.id || session.phase === 'pre') {
        return new Set();
      }
      return new Set(entry.def.rules.lines(session.state));
    },
    state(id): Readonly<GameStateBase> | null {
      const entry = games.get(id);
      if (!entry) return null;
      return entry.session?.state ?? entry.final;
    },
    enter(): boolean {
      if (!active) return false;
      const entry = games.get(active);
      if (!entry || entry.session?.phase !== 'play') return false;
      entry.queue.push({ kind: 'press', target: 'enter' });
      entry.inputAt ??= now();
      return true;
    },
    leave(shot, reason): void {
      const spec = shot.minigame;
      if (!spec || spec.role !== 'play') return;
      const entry = games.get(spec.id);
      if (!entry?.session || entry.playShot !== shot.id) return;
      const session = entry.session;
      entry.session = null;
      entry.playShot = null;
      if (reason === 'seek') return;
      const result = session.end(reason);
      results = entry.def.apply(results, result);
      if (reason !== 'default') results = withPlayed(results, spec.id);
      entry.final = session.state;
    },
    variant(shot): string | null {
      const spec = shot.minigame;
      if (!spec || spec.role !== 'result') return null;
      return registry[spec.id]?.variant?.(results) ?? null;
    },
    values(shot): Readonly<Record<string, string>> | null {
      const spec = shot.minigame;
      if (!spec || spec.role !== 'result') return null;
      return registry[spec.id]?.values?.(results) ?? null;
    },
    status(shot): GameStatus | null {
      const spec = shot?.minigame;
      if (!shot || !spec) return null;
      const entry = games.get(spec.id);
      if (!entry) return null;
      const session = entry.playShot === shot.id ? entry.session : null;
      const state = spec.role === 'play' ? session?.state : (entry.final ?? entry.fresh);
      const phase: GameStatus['phase'] =
        spec.role !== 'play'
          ? 'result'
          : !session || entry.holding
            ? 'hold'
            : session.phase === 'ended'
              ? 'done'
              : session.phase;
      return {
        id: spec.id,
        phase,
        playS: state?.t ?? 0,
        inputs: state?.inputs ?? 0,
        events: (state?.events ?? []).map((event) => event.kind),
        latencyMs: entry.latencyMs,
        lines: [...this.lines(shot)],
        targets: entry.view.targets(),
      };
    },
    hide(): void {
      active = null;
      world.hidden = true;
      worldFrame.hidden = true;
      showTimer(null);
    },
    reset(): void {
      for (const entry of games.values()) entry.view.dispose();
      games = new Map();
      results = { ...DEFAULT_RESULTS };
      active = null;
      world.replaceChildren();
      this.hide();
    },
    dispose(): void {
      for (const entry of games.values()) entry.view.dispose();
      games.clear();
      layer.remove();
    },
  };
}
