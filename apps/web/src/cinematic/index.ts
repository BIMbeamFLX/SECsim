/**
 * Opening cinematic: public entry. main.ts calls startIntro() before the world loads and
 * attachWorld() once the game runs; the intro doubles as the loading screen.
 *
 * Sets register themselves by file: every module matching ./scenes/*.ts or
 * ./scenes/<name>/index.ts that exports `createScene(): CinematicScene` (or a default factory)
 * is filmed for the shots whose `scene` equals the set's id. Ids in the shot list: card,
 * office, packing, cabin, approach, arrival. Missing sets play as placeholders.
 *
 * Office frame (scenes/office/layout.ts; metres, y up, floor at 0): the floor spans x -10..10
 * and z -6..6 with the main aisle along z near x -0.4; windows on the north (z -6) and west
 * walls; meeting room behind glass in the north-east corner (x 5.6..10, z -6..-1.6); lift doors
 * in the south wall at x -4.5 with the wall clock above them (y 2.48); the player's desk at
 * x -2.6, z 3 with the phone at about (-3.05, 0.74, 3.05); kitchenette along the south wall
 * west of the lift. Packing: bed centred at the origin, suitcase top about 0.5 m high.
 */
import type { ThemePlayer } from '../audio/theme';
import type { Quality } from '../config';
import { createIntro, type Intro } from './engine/director';
import { comicEnabled, safeStorage, shouldPlayIntro } from './engine/storage';
import type { IntroDebugApi, SceneFactory } from './engine/types';
import { arrivalHooks } from './scenes/arrival/plan';
import { INTRO_SCORE } from './score';
import { INTRO_CUT, INTRO_HANDOVER, INTRO_SHOTS, INTRO_WARM_VIEWS } from './shots';

export { createIntro, type Intro, type IntroOptions } from './engine/director';
export {
  comicEnabled,
  hasSeenIntro,
  INTRO_STORAGE_KEY,
  introMode,
  markIntroSeen,
  shouldPlayIntro,
} from './engine/storage';
export type {
  CameraTrack,
  CinematicContext,
  CinematicControl,
  CinematicScene,
  IntroDebugApi,
  IntroState,
  SceneFactory,
  ShotSpec,
  WorldHost,
} from './engine/types';
export { INTRO_SCORE } from './score';
export { INTRO_HANDOVER, INTRO_SHOTS } from './shots';

interface SceneModule {
  createScene?: SceneFactory;
  default?: SceneFactory;
}

const registered = new Map<string, SceneFactory>();

/** Register a set by id; replaces one found on disk with the same id. */
export function registerScene(id: string, factory: SceneFactory): void {
  registered.set(id, factory);
}

/** Scene id of a set module path: ./scenes/office.ts and ./scenes/office/index.ts are "office". */
export function sceneIdFromPath(path: string): string | null {
  const match = /\/scenes\/([^/]+?)(?:\/index)?\.ts$/.exec(path);
  return match ? match[1] : null;
}

/** Load the set modules under ./scenes; a module that fails to load becomes a placeholder. */
async function discoverScenes(): Promise<Record<string, SceneFactory>> {
  const modules = import.meta.glob<SceneModule>(['./scenes/*.ts', './scenes/*/index.ts']);
  const found: Record<string, SceneFactory> = {};
  await Promise.all(
    Object.entries(modules).map(async ([path, load]) => {
      const id = sceneIdFromPath(path);
      if (!id) return;
      try {
        const module = await load();
        const factory = module.createScene ?? module.default;
        if (typeof factory === 'function') found[id] = factory;
      } catch {
        delete found[id];
      }
    }),
  );
  for (const [id, factory] of registered) found[id] = factory;
  return found;
}

/** Settings of startIntro. */
export interface StartIntroOptions {
  search: string;
  assetBaseUrl: string;
  quality: Quality;
  container?: HTMLElement;
  /** The game's theme player; it scores the intro (cinematic/score.ts). */
  theme?: ThemePlayer | null;
}

/** Decide whether the intro plays and start it (start screen first); null if it does not. */
export async function startIntro(options: StartIntroOptions): Promise<Intro | null> {
  const storage = safeStorage(() => window.localStorage);
  const automated = typeof navigator !== 'undefined' && navigator.webdriver === true;
  if (!shouldPlayIntro(options.search, storage, automated)) return null;
  const params = new URLSearchParams(options.search);
  let reducedMotion = false;
  try {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    reducedMotion = false;
  }
  const intro = createIntro({
    container: options.container ?? document.body,
    shots: params.get('introcut') === 'full' ? INTRO_SHOTS : INTRO_CUT,
    reels: params.get('film') !== '0' && params.get('introcut') !== 'full',
    handover: INTRO_HANDOVER,
    hooks: arrivalHooks(),
    warmViews: INTRO_WARM_VIEWS,
    scenes: await discoverScenes(),
    assetBaseUrl: options.assetBaseUrl,
    quality: options.quality,
    storage,
    gate: params.get('introgate') !== '0',
    muted: params.get('audio') === '0',
    reducedMotion,
    comic: comicEnabled(options.search),
    theme: options.theme ?? null,
    score: INTRO_SCORE,
  });
  intro.start();
  // QA handle before the game has loaded (window.__secsim.intro only exists after it).
  if (params.has('introdebug')) {
    (window as unknown as { __secsimIntro?: IntroDebugApi }).__secsimIntro = intro.api;
  }
  return intro;
}
