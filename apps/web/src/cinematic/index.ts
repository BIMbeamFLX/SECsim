/**
 * Opening cinematic: public entry. main.ts calls startIntro() before the world loads and
 * attachWorld() once the game runs; the intro doubles as the loading screen.
 *
 * Sets register themselves by file: every module matching ./scenes/*.ts or
 * ./scenes/<name>/index.ts that exports `createScene(): CinematicScene` (or a default factory)
 * is filmed for the shots whose `scene` equals the set's id. Ids in the shot list: office,
 * packing, cabin, approach, arrival. Missing sets play as placeholders.
 *
 * Office frame assumed by the default tracks (metres, y up, floor at 0): the floor spans
 * x -10..10 (aisle along x at z 0) and z -6..6; windows on the north wall (z -6); meeting room
 * behind glass at the east end (x 6..10, z -6..-1); wall clock on the west wall at
 * (-9.95, 2.5, 0); the player's desk at (-2, 0, 2.2) with the phone at (-1.6, 0.76, 2); coffee
 * machine near (-9, 0, -4); lift doors in the south wall near x 8. Packing: bed centred at the
 * origin, suitcase top about 0.5 m high.
 */
import type { Quality } from '../config';
import { createIntro, type Intro } from './engine/director';
import { safeStorage, shouldPlayIntro } from './engine/storage';
import type { SceneFactory } from './engine/types';
import { arrivalHooks } from './scenes/arrival/plan';
import { INTRO_HANDOVER, INTRO_SHOTS, INTRO_WARM_VIEWS } from './shots';

export { createIntro, type Intro, type IntroOptions } from './engine/director';
export {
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
    shots: INTRO_SHOTS,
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
  });
  intro.start();
  return intro;
}
