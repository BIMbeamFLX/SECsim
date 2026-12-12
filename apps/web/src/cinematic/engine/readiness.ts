/**
 * When a shot may run and which set builds next, as pure functions. The studio shots play
 * while the game world loads behind them; the world shots wait for the world.
 */
import type { ShotSpec, Stage } from './types';

/** What has finished loading. */
export interface LoadReadiness {
  /** The game world is attached. */
  host: boolean;
  /** Every studio set is built and its programs are linked. */
  studio: boolean;
  /** Every world set is built and linked and the warm-up views are rendered. */
  world: boolean;
  /** The set this shot films is built. */
  own: boolean;
  /**
   * Nothing loads any more: the world is attached, its sets are built, the warm-up views are
   * drawn and the frames were calm after it (HoldState.settled, latched). A minigame takes
   * input only then, so a load stall never costs the player a card.
   */
  quiet: boolean;
}

/** A set as the load order sees it. */
export interface LoadingSet {
  id: string;
  stage: Stage;
  status: 'new' | 'loading' | 'ready';
}

/**
 * True when the shot can run. A waitAll shot holds for the studio sets only, so the film starts
 * as soon as the office is built; the first world shot holds for the world, its sets and the
 * warm-up views, so a cold shader cache stalls behind black and not in the film. A play shot of
 * a minigame holds until loading is quiet (INTRO.md section 5.1), and so does a waitQuiet shot.
 */
export function canRunShot(
  shot: Pick<ShotSpec, 'stage' | 'waitAll' | 'kind' | 'waitQuiet'>,
  ready: LoadReadiness,
): boolean {
  if (shot.waitQuiet && !ready.quiet) return false;
  if (shot.waitAll && !ready.studio) return false;
  if (shot.stage === 'world' && !(ready.host && ready.world)) return false;
  if (shot.kind === 'play' && !ready.quiet) return false;
  return ready.own;
}

/**
 * Id of the set to build next: one at a time, in the order of first appearance, so the first
 * shot's set gets the main thread first. World sets wait for the host. Null while a set loads
 * or when nothing can start.
 */
export function nextSetToLoad(sets: readonly LoadingSet[], hostReady: boolean): string | null {
  if (sets.some((set) => set.status === 'loading')) return null;
  const next = sets.find((set) => set.status === 'new' && (set.stage === 'studio' || hostReady));
  return next ? next.id : null;
}

/** A frame slower than this breaks the calm a hold waits for after a load, seconds. */
export const CALM_FRAME_S = 0.1;
/** Calm seconds a hold waits for after a load before the film resumes. */
export const SETTLE_S = 1.5;
/** Longest wait for calm after a load, seconds (a device that never runs that fast). */
export const SETTLE_MAX_S = 8;
/** Calm seconds, and the longest wait for them, once the tier is rebuilt and its views drawn. */
export const TIER_CALM_S = 0.5;
export const TIER_SETTLE_MAX_S = 3;
/**
 * Longest tier hold once the rebuild is done, whether or not its views were drawn (a frozen
 * hold or a set that is not ready draws none), seconds.
 */
export const TIER_HOLD_MAX_S = 8;

/** The director's hold counters, seconds, and its two latches. */
export interface HoldState {
  /** Seconds since the last frame slower than CALM_FRAME_S. */
  calmS: number;
  /** Seconds loading has been quiet. */
  quietS: number;
  /** Loading was quiet and the frames calm after it (latched: a later seek never waits). */
  settled: boolean;
  /** Seconds since the game's rebuild for its tier is done. */
  tierFreeS: number;
  /** Seconds since that, and the views along the way ahead are drawn too. */
  tierViewsS: number;
  /** The rebuild is done and the frames calm after it (latched). */
  tierSettled: boolean;
}

export const HOLD_START: HoldState = {
  calmS: 0,
  quietS: 0,
  settled: false,
  tierFreeS: 0,
  tierViewsS: 0,
  tierSettled: false,
};

/** One frame as the holds see it. */
export interface HoldFrame {
  /** Raw frame time, seconds (not capped). */
  rawS: number;
  /** The world is attached, its sets are built and the warm-up views are drawn. */
  quiet: boolean;
  /** The game took its own tier. */
  tierTaken: boolean;
  /** The tier's hold picture is still being painted (the rebuild has not started). */
  tierPainting: boolean;
  /** No world attached yet, or the game is rebuilding. */
  busy: boolean;
  /** Every view along the way ahead was drawn on the new tier. */
  viewsDone: boolean;
}

/**
 * Advance the holds by one frame. The film resumes after a load once SETTLE_S of frames ran
 * faster than CALM_FRAME_S (late links, uploads and the garbage of the build land under the
 * hold, not in the next shot), or SETTLE_MAX_S after it. The tier's hold ends once the rebuild
 * is done, its views are drawn and TIER_CALM_S of frames were calm (TIER_SETTLE_MAX_S at most),
 * or TIER_HOLD_MAX_S after the rebuild whatever was drawn, so it can never stall for good.
 */
export function stepHolds(state: HoldState, frame: HoldFrame): HoldState {
  const raw = Number.isFinite(frame.rawS) ? Math.max(frame.rawS, 0) : SETTLE_MAX_S;
  const calmS = raw > CALM_FRAME_S ? 0 : state.calmS + raw;
  let { quietS, settled, tierFreeS, tierViewsS, tierSettled } = state;
  if (!settled) {
    quietS = frame.quiet ? quietS + raw : 0;
    settled = frame.quiet && (calmS >= SETTLE_S || quietS >= SETTLE_MAX_S);
  }
  if (frame.tierTaken && !tierSettled && !frame.tierPainting) {
    const free = !frame.busy;
    tierFreeS = free ? tierFreeS + raw : 0;
    tierViewsS = free && frame.viewsDone ? tierViewsS + raw : 0;
    tierSettled =
      (free && frame.viewsDone && (calmS >= TIER_CALM_S || tierViewsS >= TIER_SETTLE_MAX_S)) ||
      tierFreeS >= TIER_HOLD_MAX_S;
  }
  return { calmS, quietS, settled, tierFreeS, tierViewsS, tierSettled };
}

/**
 * True while a world shot holds for the game's tier: its picture is painted first, then the
 * game rebuilds, then (in a hold) the frames settle on the new tier.
 */
export function tierHolds(
  shot: Pick<ShotSpec, 'stage'>,
  tier: { painting: boolean; busy: boolean; taken: boolean; settled: boolean; holding: boolean },
): boolean {
  if (shot.stage !== 'world') return false;
  if (tier.painting || tier.busy) return true;
  return tier.taken && !tier.settled && tier.holding;
}
