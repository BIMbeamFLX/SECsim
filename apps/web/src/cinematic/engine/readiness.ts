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
   * Nothing loads any more: the world is attached, its sets are built and the warm-up views
   * are drawn. A minigame takes input only then, so a load stall never costs the player a card.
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
 * a minigame holds until loading is quiet (INTRO.md section 5.1).
 */
export function canRunShot(
  shot: Pick<ShotSpec, 'stage' | 'waitAll' | 'kind'>,
  ready: LoadReadiness,
): boolean {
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
