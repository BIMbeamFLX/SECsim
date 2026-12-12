/**
 * The game's own data, loaded lazily so the CDE shows what the game ships. A module that is
 * missing or fails to load yields null; views must handle that. Edit texts with
 * `editableText(REPO_PATH.<source>, text)`.
 *
 * Call `loadGame()` on every render: it is cached per index load. In dev a new index (after
 * an edit or Reload) re-imports the modules, so the game data matches the edited files.
 */
import { getIndex, type AssetFile, type CdeIndex } from './api';
import { PEOPLE, UNKNOWN_CONSENT } from './people.data';

type NpcDef = import('../npc/logic').NpcDef;

/** Every game source the CDE reads; null when the module is missing or failed. */
export interface Game {
  objectives: typeof import('../objectives/data') | null;
  missions: typeof import('../missions/rules') | null;
  progress: typeof import('../missions/progress') | null;
  npcs: typeof import('../npc/data') | null;
  cast: typeof import('../npc/cast') | null;
  talks: typeof import('./talks') | null;
  collectibles: typeof import('../collectibles/data') | null;
  lines: typeof import('../cinematic/script/lines') | null;
}

/** Name of one source. */
export type SourceName = keyof Game;

/** Repo-relative path of each source, for editableText and sourceLink. */
export const REPO_PATH: Readonly<Record<SourceName, string>> = {
  objectives: 'apps/web/src/objectives/data.ts',
  missions: 'apps/web/src/missions/rules.ts',
  progress: 'apps/web/src/missions/progress.ts',
  npcs: 'apps/web/src/npc/data.ts',
  cast: 'apps/web/src/npc/cast.ts',
  talks: 'apps/web/src/cde/talks.ts',
  collectibles: 'apps/web/src/collectibles/data.ts',
  lines: 'apps/web/src/cinematic/script/lines.ts',
};

const MODULES = import.meta.glob([
  '../objectives/data.ts',
  '../missions/rules.ts',
  '../missions/progress.ts',
  '../npc/data.ts',
  '../npc/cast.ts',
  '../collectibles/data.ts',
  '../cinematic/script/lines.ts',
]);

async function load<T>(name: SourceName, fresh: number): Promise<T | null> {
  const rel = REPO_PATH[name].slice('apps/web/src/'.length);
  const loader = name === 'talks' ? () => import('./talks') : MODULES[`../${rel}`];
  if (!loader) return null;
  try {
    // A new URL is a new module instance; Vite drops the 13-digit `t` from the module id.
    if (fresh) return (await import(/* @vite-ignore */ `/src/${rel}?t=${fresh}`)) as T;
    return (await loader()) as T;
  } catch (error) {
    console.error(`cde: ${rel} failed to load`, error);
    return null;
  }
}

let cached: { key: string; game: Promise<Game> } | null = null;

/** Every game source; cached per index load (re-imported in dev when the index changes). */
export function loadGame(): Promise<Game> {
  let key = '';
  try {
    key = getIndex().generatedAt;
  } catch {
    // Before the first index: load once.
  }
  if (cached && (cached.key === key || !import.meta.env.DEV)) return cached.game;
  const fresh = cached ? Date.now() : 0;
  const game = (async () => {
    const names = Object.keys(REPO_PATH) as SourceName[];
    const loaded = await Promise.all(names.map((name) => load(name, fresh)));
    return Object.fromEntries(names.map((name, i) => [name, loaded[i]])) as unknown as Game;
  })();
  cached = { key, game };
  return game;
}

/**
 * Where a named character comes from: an NPC def, a roster file, a story file, or only a row of
 * people.data.ts (a named character without a model or def).
 */
export type PersonSource = 'npc' | 'roster' | 'story' | 'listed';

/** A named character of the game. */
export interface Person {
  id: string;
  name: string;
  /** The model file in the index, or null when the asset folder lacks it. */
  model: AssetFile | null;
  /** Path below the asset base: the NPC's model, else the roster or story file; '' for none. */
  modelPath: string;
  def: NpcDef | null;
  source: PersonSource[];
  consent: string;
}

const ROSTER_DIR = 'assets/models/roster/';
const STORY_DIR = 'models/story/';

/**
 * Named characters: NPCS and MAPSKY_NPC, every roster GLB (not builder*), every story GLB and
 * every row of PEOPLE, united by id. An NPC whose own model file is missing falls back to its
 * roster/story file; a PEOPLE row with neither is 'listed' with no model.
 */
export function people(game: Game, index: CdeIndex): Person[] {
  const byPath = new Map(index.assets.map((a) => [a.path, a]));
  const found = new Map<string, Person>();
  const add = (id: string, source: PersonSource, modelPath: string, def: NpcDef | null) => {
    let person = found.get(id);
    if (!person) {
      person = {
        id,
        name: def?.name ?? PEOPLE[id]?.name ?? id,
        model: byPath.get(modelPath) ?? null,
        modelPath,
        def,
        source: [],
        consent: PEOPLE[id]?.consent ?? UNKNOWN_CONSENT,
      };
      found.set(id, person);
    } else if (!person.model && byPath.has(modelPath)) {
      person.model = byPath.get(modelPath) ?? null;
      person.modelPath = modelPath;
    }
    if (!person.source.includes(source)) person.source.push(source);
  };
  const defs: NpcDef[] = [...(game.npcs?.NPCS ?? [])];
  for (const def of game.npcs?.W1_NPCS ?? []) defs.push(def);
  if (game.talks?.MAPSKY_NPC) defs.push(game.talks.MAPSKY_NPC);
  for (const def of defs) add(def.id, 'npc', def.model, def);
  for (const asset of index.assets) {
    if (!asset.path.endsWith('.glb')) continue;
    const base = asset.path.slice(asset.path.lastIndexOf('/') + 1, -'.glb'.length);
    const dir = asset.path.slice(0, asset.path.lastIndexOf('/') + 1);
    if (dir === ROSTER_DIR && !base.startsWith('builder')) add(base, 'roster', asset.path, null);
    else if (dir === STORY_DIR) add(base, 'story', asset.path, null);
  }
  for (const id of Object.keys(PEOPLE)) if (!found.has(id)) add(id, 'listed', '', null);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}
