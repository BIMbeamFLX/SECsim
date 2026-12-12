/**
 * FLX600's timing: which quip a moment gets, cooldown, caps, chance, mute and who reacts.
 * Systems only report a moment (flx.moment('tt-loss')); the caller shows the result in its own
 * channel (subtitle, Bay channel feed, lock-in lines). No strings here: npc/flx.data.ts.
 */
import { readStored, type StorageLike, safeStorage, writeStored } from '../collectibles/store';
import { createRng, type Rng } from '../util/random';
import {
  FLX,
  FLX_CHANNEL_VOICES,
  FLX_COHORT,
  FLX_NEAR_SKIP,
  FLX_PLAYER,
  type FlxMomentId,
  type FlxQuip,
  type FlxReaction,
} from './flx.data';
import type { Dialog } from './logic';

/** Saved quips that already fired, per browser. */
export const FLX_SAVE_KEY = 'secsim.flx.v1';
/** '1' while FLX600 is muted ("FLX, no."). */
export const FLX_MUTED_KEY = 'secsim.flx.muted';
/** Wall-clock milliseconds when the mute was switched on. */
export const FLX_MUTED_AT_KEY = 'secsim.flx.mutedAt';

/**
 * Where a quip is shown. 'world': a subtitle next to the figures, reactors must stand near;
 * 'feed' and 'lockin': everyone of the cohort hears it, plus the channel voices.
 */
export type FlxChannel = 'world' | 'feed' | 'lockin';

/** A quip ready to show: his line, then the reaction after reactS. */
export interface FlxShot {
  id: string;
  line: string;
  reaction: FlxReaction | null;
  /** Silence before his line, seconds (bad timing needs a beat). */
  delayS: number;
  /** From his line to the reaction, seconds. */
  reactS: number;
}

export interface FlxContext {
  channel?: FlxChannel;
  /** Names of the figures standing near FLX600 (world channel). */
  near?: readonly string[];
}

export interface FlxOptions {
  /** False while a story beat, the intro or the menu owns the screen; his timers hold then. */
  canSpeak?: () => boolean;
  rng?: Rng;
  storage?: StorageLike | null;
  /** URL search; ?flx=0 mutes him for this session. */
  search?: string;
  /** Wall clock, milliseconds; default Date.now. */
  wallMs?: () => number;
}

export interface FlxDebugState {
  muted: boolean;
  clockS: number;
  fired: string[];
  lastAt: number | null;
  recent: number[];
  eager: boolean;
}

export interface Flx {
  /** Advance the game clock and run due timers. */
  update(dt: number): void;
  /** Run fn after seconds of game time in which he may speak (canSpeak). */
  later(seconds: number, fn: () => void): void;
  /** The quip for an unprompted moment, or null (cooldown, cap, chance, mute, used up). */
  moment(id: FlxMomentId, ctx?: FlxContext): FlxShot | null;
  /** The talk dialog for the NPC system; onLine gets each shown quip (for its reaction). */
  dialog(onLine: (shot: FlxShot) => void, near?: () => readonly string[]): Dialog;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  readonly debug: {
    state(): FlxDebugState;
    /** True: skip chance, cooldown, caps and the quiet start; one quip per burst stays. */
    eager(on: boolean): void;
    /** Forget fired quips and the clock caps; the session's running-gag caps stay. */
    reset(): void;
  };
}

const TALK = FLX.quips.filter((quip) => quip.moment === 'talk');

/** True for ?flx=0. */
export function flxMutedBySearch(search: string): boolean {
  return new URLSearchParams(search).get('flx') === '0';
}

function parseFired(raw: string | null): string[] {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (value && typeof value === 'object' && Array.isArray((value as { fired?: unknown }).fired)) {
      return (value as { fired: unknown[] }).fired.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // A broken save starts fresh.
  }
  return [];
}

/** Create FLX600's voice. */
export function createFlx(options: FlxOptions = {}): Flx {
  const storage = options.storage === undefined ? safeStorage() : options.storage;
  const rng = options.rng ?? createRng('flx600');
  const wallMs = options.wallMs ?? (() => Date.now());
  const canSpeak = options.canSpeak ?? (() => true);
  const t = FLX.timing;
  const fired = parseFired(readStored(FLX_SAVE_KEY, storage));
  const forced = flxMutedBySearch(options.search ?? '');
  let muted = forced || readStored(FLX_MUTED_KEY, storage) === '1';
  /** Minutes of the last mute, said once by the first talk line after it ends. */
  let backMinutes: number | null = null;
  let clockS = 0;
  let lastAt: number | null = null;
  let recent: number[] = [];
  let eager = false;
  let lastFallback: string | null = null;
  let plates = 0;
  /** Game seconds in which he could speak; timers run on it, so a beat holds a waiting line. */
  let speakS = 0;
  const timers: { at: number; run: () => void }[] = [];

  function save(): void {
    writeStored(FLX_SAVE_KEY, JSON.stringify({ fired }), storage);
  }

  function present(name: string, channel: FlxChannel, near: readonly string[]): boolean {
    // His draft reactions stay in the editor. Only his kick-off has a release.
    if (name === 'Gigi') return false;
    // He always says it to the player, so the player is always there to answer.
    if (name === FLX_PLAYER || channel !== 'world') return true;
    // LGTM is BrainOrb's agent: it speaks where BrainOrb is.
    if (name === 'LGTM') return near.includes('BrainOrb');
    if ((FLX_CHANNEL_VOICES as readonly string[]).includes(name)) return false;
    return near.includes(name);
  }

  /** The named reaction if its speaker is there, else one from the fallback pool. */
  function react(quip: FlxQuip, channel: FlxChannel, near: readonly string[]): FlxReaction | null {
    const own = quip.reaction;
    if (own && !quip.needsRelease && present(own.by, channel, near)) return own;
    // In the world a 'near' fallback goes to the nearest figure it may speak for (FLX_NEAR_SKIP):
    // Neither Gigi nor Pablo may be assigned a generic reaction.
    const speakers = near.filter((name) => !FLX_NEAR_SKIP.includes(name));
    const pool = FLX.reactions.filter((item) => {
      if (item.id === lastFallback) return false;
      if (item.id === 'plate' && plates >= t.platePerSession) return false;
      if (item.by === 'near') return channel !== 'world' || speakers.length > 0;
      return present(item.by, channel, near);
    });
    if (pool.length === 0) return null;
    const pick = rng.pick(pool);
    lastFallback = pick.id;
    if (pick.id === 'plate') plates += 1;
    const by = pick.by === 'near' ? (channel === 'world' ? speakers[0] : FLX_COHORT) : pick.by;
    return { by, text: pick.text };
  }

  function shot(quip: FlxQuip, channel: FlxChannel, near: readonly string[]): FlxShot {
    return {
      id: quip.id,
      line: quip.line,
      reaction: react(quip, channel, near),
      delayS: t.delayS,
      reactS: t.reactS,
    };
  }

  function moment(id: FlxMomentId, ctx: FlxContext = {}): FlxShot | null {
    if (muted || id === 'talk' || !canSpeak()) return null;
    const quip = FLX.quips.find((item) => item.moment === id && !fired.includes(item.id));
    if (!quip) return null;
    // One quip per event burst (one plant, one solved room step), also when eager.
    if (lastAt !== null && clockS === lastAt) return null;
    if (!eager) {
      if (clockS < t.quietStartS) return null;
      if (lastAt !== null && clockS - lastAt < t.cooldownS) return null;
      recent = recent.filter((at) => clockS - at < 600);
      if (recent.length >= t.maxPer10Min) return null;
      if (!rng.chance(t.chance)) return null;
    }
    fired.push(quip.id);
    lastAt = clockS;
    recent.push(clockS);
    save();
    return shot(quip, ctx.channel ?? 'world', ctx.near ?? []);
  }

  function dialog(onLine: (shot: FlxShot) => void, near: () => readonly string[] = () => []): Dialog {
    let index = -1;
    let current: string | null = null;
    return {
      next(): string | null {
        if (muted) {
          // One line, then silence; the next conversation says it again.
          current = current === null ? FLX.mute.off : null;
          return current;
        }
        if (backMinutes !== null && current === null && index < 0) {
          current = FLX.mute.back.replace('{minutes}', String(backMinutes));
          backMinutes = null;
          return current;
        }
        index = index + 1 >= TALK.length ? -1 : index + 1;
        if (index < 0) {
          current = null;
          return null;
        }
        const quip = TALK[index];
        current = quip.line;
        onLine(shot(quip, 'world', near()));
        return current;
      },
      reset(): void {
        index = -1;
        current = null;
      },
      get current(): string | null {
        return current;
      },
    };
  }

  return {
    update(dt: number): void {
      clockS += Math.max(dt, 0);
      // His line never lands on top of a beat's line: it waits, then keeps its own delay.
      if (timers.length === 0 || !canSpeak()) return;
      speakS += Math.max(dt, 0);
      while (timers.length > 0 && timers[0].at <= speakS) timers.shift()?.run();
    },
    later(seconds: number, fn: () => void): void {
      timers.push({ at: speakS + seconds, run: fn });
      timers.sort((p, q) => p.at - q.at);
    },
    moment,
    dialog,
    get muted(): boolean {
      return muted;
    },
    setMuted(on: boolean): void {
      if (on === muted) return;
      muted = on;
      if (forced) return;
      if (on) {
        writeStored(FLX_MUTED_KEY, '1', storage);
        writeStored(FLX_MUTED_AT_KEY, String(wallMs()), storage);
      } else {
        const since = Number(readStored(FLX_MUTED_AT_KEY, storage));
        backMinutes = Number.isFinite(since) && since > 0
          ? Math.max(1, Math.round((wallMs() - since) / 60000))
          : 1;
        writeStored(FLX_MUTED_KEY, '0', storage);
      }
    },
    debug: {
      state: () => ({ muted, clockS, fired: [...fired], lastAt, recent: [...recent], eager }),
      eager(on: boolean): void {
        eager = on;
      },
      reset(): void {
        fired.length = 0;
        lastAt = null;
        recent = [];
        save();
      },
    },
  };
}
