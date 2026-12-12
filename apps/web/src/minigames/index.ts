/**
 * Minigames in the world. For now one: table tennis against Pablo at the cowork table.
 * E at the table opens the lobby, the match runs in an overlay over the dimmed world, and a
 * first win gives the first collectible. The game asks update() each frame whether the
 * minigame takes the input.
 */
import { readStored, writeStored } from '../collectibles/store';
import { createRng } from '../util/random';
import { createSfx, type SfxPlayer } from './audio';
import {
  commentKeyFor,
  type CommentKey,
  createCommentator,
  type Line,
  LINES,
  startKey,
} from './pingpong/commentary';
import {
  botInput,
  createMatch,
  type Difficulty,
  DIFFICULTIES,
  type Match,
  type MatchEvent,
  type MatchInput,
  type Phase,
  type Side,
} from './pingpong/logic';
import { createPingPongView, type PingPongView } from './pingpong/view';
import { parseWelcome, WELCOME, type WelcomePlan, welcomeNote, welcomePlan } from './pingpong/welcome';
import { canReachTable, distanceToTable, type TablePose } from './table';

import type { TapeSlot } from './pingpong/tape';

/** What the minigames need from the game. */
export interface MinigamesOptions {
  /** HUD element the overlay is added to. */
  container: HTMLElement;
  /** Pose of the table tennis table, or null while the props layer has none. */
  tablePose(): TablePose | null;
  /** Give a collectible; true if it is new. */
  award(id: string): boolean;
  /** Called when a match ends; won is true for a player win. */
  onMatchEnd?(won: boolean, info?: { welcome: boolean; lgtm: boolean }): void;
  /**
   * True while the story wants the welcome match (src/minigames/pingpong/welcome.ts): E at the
   * table starts it at once, without the lobby, and a rematch stays a welcome match.
   */
  welcome?(): boolean;
  /**
   * Story gate: the table offers itself (prompt, E, lobby) only while true; default open. The
   * debug open(), start() and welcome() ignore it.
   */
  allowed?(): boolean;
  /** Start muted (?audio=0); default: the remembered switch. */
  muted?: boolean;
  /**
   * Show a line in the story's subtitle panel, e.g. Pablo's farewell after Esc. Without it the
   * farewell takes the prompt line for a moment.
   */
  say?(speaker: string, text: string): void;
}

/** Collectible a first win gives. */
export const PINGPONG_REWARD = 'meshtastic';

/** Storage key of the chosen difficulty and the record. */
export const PINGPONG_KEY = 'secsim.pingpong.v1';

/** Prompt at the table. */
export const PINGPONG_PROMPT = 'E: play table tennis with Pablo';

/** Seconds a subtitle stays up. */
const SUBTITLE_S = 3.4;
/** Longest physics step of the rally, seconds. */
const MAX_STEP_S = 1 / 120;

/** Where the table tennis session stands. */
export type SessionPhase = 'closed' | 'lobby' | Phase;

/** Snapshot for the debug API. */
export interface PingPongDebugState {
  tape?: TapeSlot;
  phase: SessionPhase;
  difficulty: Difficulty;
  score: Record<Side, number> | null;
  server: Side | null;
  /** True while the first serve waits for the player's first input. */
  waiting: boolean;
  rally: number;
  winner: Side | null;
  ball: { x: number; y: number; vx: number; vy: number } | null;
  paddles: { player: number; pablo: number } | null;
  subtitle: string | null;
  muted: boolean;
  record: { wins: number; losses: number };
  autoplay: boolean;
  /**
   * The story's welcome match: losses so far, whether the running match is one and LGTM plays
   * it, and whether LGTM won one in this session (only then the log writes its line).
   */
  welcome: { losses: number; running: boolean; lgtm: boolean; lgtmWon: boolean };
}

/** Debug and test access, window.__secsim.pingpong. */
export interface PingPongDebugApi {
  state(): PingPongDebugState;
  /** Open the lobby wherever the player is. */
  open(): boolean;
  /** Start a match at once; default the remembered difficulty. */
  start(difficulty?: Difficulty): boolean;
  /** Start the story's welcome match at once (as E at the table does while the story asks). */
  welcome(): boolean;
  /** Let a bot play the player's side. */
  autoplay(on?: boolean): void;
  /** End the running match with this winner. */
  finish(winner: Side): boolean;
  /** Leave the table. */
  close(): void;
}

/** The minigames of the running game. */
export interface Minigames {
  /**
   * One frame. True while a minigame takes the input, so the world input must idle. scooterM is
   * the distance to the nearest scooter: a scooter nearer than the table edge gets E instead.
   */
  update(
    dt: number,
    player: { x: number; z: number },
    interact: boolean,
    riding: boolean,
    scooterM?: number,
  ): boolean;
  /** HUD hint while nothing is open, e.g. at the table; null if none. */
  prompt(): string | null;
  readonly active: boolean;
  /** Sound effects off; the menu's switch and the M key at the table share it. */
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  readonly debug: PingPongDebugApi;
  dispose(): void;
}

/** True while a match is being played (not in the lobby, not over). */
function isLive(phase: SessionPhase): boolean {
  return phase === 'serve' || phase === 'rally' || phase === 'point';
}

interface Saved {
  difficulty: Difficulty;
  wins: number;
  losses: number;
}

/** Saved difficulty and record from storage text; defaults for anything unreadable. */
export function parseSaved(text: string | null): Saved {
  const fallback: Saved = { difficulty: 'chill', wins: 0, losses: 0 };
  if (!text) return fallback;
  try {
    const value = JSON.parse(text) as Partial<Record<keyof Saved, unknown>>;
    const count = (n: unknown): number =>
      typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    const difficulty = DIFFICULTIES.find((d) => d === value?.difficulty) ?? fallback.difficulty;
    return { difficulty, wins: count(value?.wins), losses: count(value?.losses) };
  } catch {
    return fallback;
  }
}

const MOVE_LEFT = new Set(['KeyA', 'ArrowLeft']);
const MOVE_RIGHT = new Set(['KeyD', 'ArrowRight']);
const HANDLED = new Set([
  ...MOVE_LEFT,
  ...MOVE_RIGHT,
  'Space',
  'Escape',
  'KeyM',
  'Digit1',
  'Digit2',
  'Digit3',
  'KeyW',
  'KeyS',
  'ArrowUp',
  'ArrowDown',
]);

/** Create the minigames; nothing shows until the player asks at the table. */
export function createMinigames(options: MinigamesOptions): Minigames {
  const saved = parseSaved(readStored(PINGPONG_KEY));
  const sfx: SfxPlayer = createSfx(options.muted === true ? true : undefined);
  const commentator = createCommentator(createRng('pingpong:lines'));
  let phase: SessionPhase = 'closed';
  let view: PingPongView | null = null;
  let match: Match | null = null;
  let matches = 0;
  let autoplay = false;
  let subtitle: Line | null = null;
  let subtitleS = 0;
  /** Welcome intro lines still to show, one after the other; commentary meanwhile is skipped. */
  let introLeft: Line[] = [];
  let introShowing = false;
  let farewell: string | null = null;
  let farewellS = 0;
  let flash = 0;
  let pointerX: number | null = null;
  let serveQueued = false;
  let startQueued = false;
  let leaveQueued = false;
  let nearTable = false;
  const held = new Set<string>();
  /** Welcome match: the plan of the running one (null for a normal match) and the losses. */
  let welcomeLosses = parseWelcome(readStored(WELCOME.storageKey));
  let welcoming: WelcomePlan | null = null;
  /** LGTM played a welcome match for the player and won it, in this session. */
  let lgtmWon = false;

  function save(): void {
    writeStored(PINGPONG_KEY, JSON.stringify(saved));
  }

  function say(key: CommentKey, rally = 0, force = false): void {
    if (introShowing && !force) return;
    introLeft = [];
    introShowing = false;
    subtitle = commentator.say(key, rally);
    subtitleS = SUBTITLE_S;
    view?.setSubtitle(subtitle);
  }

  function pick(difficulty: Difficulty): void {
    saved.difficulty = difficulty;
    save();
    sfx.play('click');
    startNext(difficulty);
  }

  function ensureView(): PingPongView {
    if (view) return view;
    view = createPingPongView(options.container, {
      onPick: pick,
      onLeave: () => {
        leaveQueued = true;
      },
      onRematch: () => {
        startQueued = true;
      },
      onToggleSound: toggleSound,
      onPointer: (screenX) => {
        pointerX = screenX;
      },
      onServe: () => {
        serveQueued = true;
      },
    });
    view.setSoundLabel(sfx.muted);
    return view;
  }

  function toggleSound(): void {
    sfx.setMuted(!sfx.muted);
    view?.setSoundLabel(sfx.muted);
    sfx.play('click');
  }

  /** Show the next welcome intro line, if one is left. */
  function nextIntro(): void {
    const line = introLeft.shift();
    introShowing = line !== undefined;
    if (!line) return;
    subtitle = line;
    subtitleS = SUBTITLE_S + 1;
    view?.setSubtitle(line);
  }

  function open(): boolean {
    if (phase !== 'closed') return false;
    const v = ensureView();
    // While the story's welcome match is pending, the lobby states its rule, not the rematch one.
    const pending = options.welcome?.() === true;
    v.setWelcome(false);
    match = createMatch({
      tape: pending ? WELCOME.tape : undefined,
      difficulty: pending ? 'chill' : saved.difficulty,
      pointsToWin: pending ? WELCOME.pointsToWin : undefined,
      seed: 'pingpong:preview',
    });
    phase = 'lobby';
    v.showLobby(saved.difficulty, saved, pending);
    v.setSubtitle(null);
    v.draw(match.state, 0);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return true;
  }

  function start(difficulty: Difficulty = saved.difficulty): boolean {
    if (phase === 'closed' && !open()) return false;
    matches += 1;
    welcoming = null;
    match = createMatch({
      difficulty,
      seed: `pingpong:${matches}`,
      firstServer: matches % 2 === 1 ? 'player' : 'pablo',
    });
    serveQueued = false;
    phase = 'serve';
    view?.hideCards();
    view?.setWelcome(false);
    say(startKey(difficulty), 0, true);
    return true;
  }

  /** The welcome match: no lobby, the player serves, Pablo per welcomePlan. */
  function startWelcome(): boolean {
    if (phase === 'closed' && !open()) return false;
    matches += 1;
    const plan = welcomePlan(welcomeLosses);
    welcoming = plan;
    match = createMatch({
      tape: WELCOME.tape,
      difficulty: 'chill',
      profile: plan.profile,
      pointsToWin: plan.pointsToWin,
      seed: `pingpong:welcome:${welcomeLosses}`,
      firstServer: 'player',
    });
    serveQueued = false;
    phase = 'serve';
    view?.hideCards();
    // No lobby before it: the board's rule line carries its rule and the tech stack promise.
    view?.setWelcome(true);
    // Its lines play in turn (LGTM answers BrainOrb); rally comments meanwhile are skipped.
    introLeft = [...plan.intro];
    nextIntro();
    return true;
  }

  /** Start what the table offers now: the welcome match while the story asks, else this one. */
  function startNext(difficulty: Difficulty): void {
    if (options.welcome?.()) startWelcome();
    else start(difficulty);
  }

  function close(): void {
    if (phase === 'closed') return;
    if (isLive(phase)) {
      const text = LINES.quit[matches % LINES.quit.length].text;
      if (options.say) options.say('PABLO', text);
      else {
        farewell = `Pablo: ${text}`;
        farewellS = SUBTITLE_S;
      }
    }
    phase = 'closed';
    match = null;
    introLeft = [];
    introShowing = false;
    held.clear();
    pointerX = null;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', onBlur);
    view?.dispose();
    view = null;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!HANDLED.has(event.code)) return;
    // The world input must not see a key that belongs to the match.
    event.preventDefault();
    event.stopPropagation();
    held.add(event.code);
    if (event.repeat) return;
    if (event.code === 'Escape') leaveQueued = true;
    else if (event.code === 'KeyM') toggleSound();
    else if (event.code === 'Space') {
      // A story win has already unlocked Demo Day. Leave replay to the explicit button.
      if (phase === 'over' && welcoming && match?.state.winner === 'player') leaveQueued = true;
      else if (phase === 'lobby' || phase === 'over') startQueued = true;
      else serveQueued = true;
    } else if (phase === 'lobby' && event.code.startsWith('Digit')) {
      const difficulty = DIFFICULTIES[Number(event.code.slice(5)) - 1];
      if (difficulty) pick(difficulty);
    }
  }
  function onKeyUp(event: KeyboardEvent): void {
    held.delete(event.code);
  }
  function onBlur(): void {
    held.clear();
  }

  function input(): MatchInput {
    if ((autoplay || welcoming?.lgtm) && match) return botInput(match.state);
    let move = 0;
    for (const code of held) {
      if (MOVE_LEFT.has(code)) move -= 1;
      if (MOVE_RIGHT.has(code)) move += 1;
    }
    const targetX = pointerX !== null && view ? view.paddleX(pointerX) : null;
    const serve = serveQueued;
    serveQueued = false;
    return { move: Math.sign(move), targetX, serve };
  }

  function handle(events: readonly MatchEvent[]): void {
    let comment: CommentKey | null = null;
    let rally = 0;
    for (const event of events) {
      if (!match) return;
      if (event.type === 'hit') {
        flash = 1;
        sfx.play('paddle', 0.9 + event.speedMps / 30);
      } else if (event.type === 'bounce') {
        sfx.play('table');
      } else if (event.type === 'tape') {
        sfx.play('tape');
      } else if (event.type === 'point') {
        sfx.play(event.winner === 'player' ? 'point' : 'lost');
        rally = event.rally;
      } else if (event.type === 'over') {
        finishMatch(event.winner);
        return;
      }
      comment = commentKeyFor(event, match.state) ?? comment;
    }
    if (comment) say(comment, rally);
  }

  function finishMatch(winner: Side): void {
    if (!match) return;
    phase = 'over';
    const won = winner === 'player';
    if (won) saved.wins += 1;
    else saved.losses += 1;
    save();
    const plan = welcoming;
    if (plan?.lgtm && won) lgtmWon = true;
    if (plan && !won) {
      welcomeLosses += 1;
      writeStored(WELCOME.storageKey, String(welcomeLosses));
    }
    const fresh = won && options.award(PINGPONG_REWARD);
    options.onMatchEnd?.(won, { welcome: plan !== null, lgtm: plan?.lgtm === true });
    sfx.play(won ? 'win' : 'lose');
    say(won ? (fresh ? 'youWin' : 'rewardAgain') : 'youLose', 0, true);
    const { score, longestRally } = match.state;
    view?.showResult({
      won,
      score: `${score.player} : ${score.pablo}`,
      longestRally,
      reward: fresh ? 'Meshtastic radio' : null,
      consoleSync: won && plan ? WELCOME.consoleSync : null,
      note: plan ? welcomeNote(won, plan, welcomeLosses) : undefined,
    });
  }

  function update(
    dt: number,
    player: { x: number; z: number },
    interact: boolean,
    riding: boolean,
    scooterM = Infinity,
  ): boolean {
    farewellS = Math.max(farewellS - dt, 0);
    if (farewellS === 0) farewell = null;
    if (phase === 'closed') {
      const table = options.tablePose();
      nearTable =
        !riding &&
        (options.allowed?.() ?? true) &&
        canReachTable(table, player.x, player.z) &&
        table !== null &&
        distanceToTable(table, player.x, player.z) < scooterM;
      if (interact && nearTable) {
        open();
        sfx.play('click');
        if (options.welcome?.()) startWelcome();
        return true;
      }
      return false;
    }
    if (leaveQueued || (interact && phase === 'over')) {
      leaveQueued = false;
      close();
      return true;
    }
    if (startQueued || (interact && phase === 'lobby')) {
      startQueued = false;
      if (phase === 'lobby' || phase === 'over') {
        startNext(match?.state.difficulty ?? saved.difficulty);
      }
    }
    subtitleS = Math.max(subtitleS - dt, 0);
    if (subtitleS === 0 && subtitle) {
      subtitle = null;
      view?.setSubtitle(null);
      if (introShowing) nextIntro();
    }
    flash = Math.max(flash - dt / 0.18, 0);
    let left = Math.max(dt, 0);
    while (left > 1e-6 && match && isLive(phase)) {
      const step = Math.min(left, MAX_STEP_S);
      left -= step;
      handle(match.step(step, input()));
      if (match && isLive(phase)) phase = match.state.phase;
    }
    if (match) view?.draw(match.state, flash);
    return true;
  }

  const debug: PingPongDebugApi = {
    state(): PingPongDebugState {
      const s = match?.state ?? null;
      const live = phase !== 'closed' && phase !== 'lobby';
      return {
        phase,
        tape: s?.tape,
        difficulty: s?.difficulty ?? saved.difficulty,
        score: s && live ? { ...s.score } : null,
        server: s && live ? s.server : null,
        waiting: s !== null && live && s.waiting,
        rally: s && live ? s.rally : 0,
        winner: s?.winner ?? null,
        ball: s && live ? { x: s.ball.x, y: s.ball.y, vx: s.ball.vx, vy: s.ball.vy } : null,
        paddles: s && live ? { player: s.player.x, pablo: s.pablo.x } : null,
        subtitle: subtitle ? [subtitle.speaker, subtitle.text].filter(Boolean).join(': ') : null,
        muted: sfx.muted,
        record: { wins: saved.wins, losses: saved.losses },
        autoplay,
        welcome: {
          losses: welcomeLosses,
          running: welcoming !== null,
          lgtm: welcoming?.lgtm === true,
          lgtmWon,
        },
      };
    },
    open,
    welcome: () => startWelcome(),
    start: (difficulty) => {
      const known = DIFFICULTIES.find((d) => d === difficulty);
      if (difficulty !== undefined && !known) return false;
      return start(known ?? saved.difficulty);
    },
    autoplay(on = true): void {
      autoplay = Boolean(on);
    },
    finish(winner: Side): boolean {
      if (!match || !isLive(phase)) return false;
      if (winner !== 'player' && winner !== 'pablo') return false;
      handle(match.finish(winner));
      if (match) view?.draw(match.state, 0);
      return true;
    },
    close,
  };

  return {
    update,
    prompt(): string | null {
      if (phase !== 'closed') return null;
      return farewell ?? (nearTable ? PINGPONG_PROMPT : null);
    },
    get active(): boolean {
      return phase !== 'closed';
    },
    get muted(): boolean {
      return sfx.muted;
    },
    setMuted(muted: boolean): void {
      sfx.setMuted(muted);
      view?.setSoundLabel(muted);
    },
    debug,
    dispose(): void {
      close();
      sfx.dispose();
    },
  };
}
