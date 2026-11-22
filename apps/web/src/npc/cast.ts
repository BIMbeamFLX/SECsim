/**
 * Cast register: the rigged figures below `assets/models/cast/` (installed by
 * tools/assets/own.json, served from the asset base). Bodies, skins, hair and
 * clothes are MakeHuman CC0 assets, the clips (idle, walk, run, sit, talk) are retargeted from
 * the Quaternius Universal Animation Library (CC0); sources and changes in
 * `public/models/CREDITS.md`, build scripts in `tools/blender/char_*.py`. Every figure is
 * invented and resembles no real person; Pablo is a placeholder host without likeness.
 */

/** Folder of the cast files below the asset base. */
export const CAST_DIR = 'assets/models/cast/';

/** What a figure is for. */
export type CastRole = 'cohort' | 'office' | 'local';

/** One figure file of the cast. */
export interface CastMember {
  id: string;
  /** File, a path below the asset base. */
  file: string;
  /** Body height the file was built for and is scaled to, metres. */
  heightM: number;
  role: CastRole;
  /** Short description, for debugging and the credits. */
  label: string;
}

function member(
  set: string,
  id: string,
  heightM: number,
  role: CastRole,
  label: string,
): CastMember {
  return { id, file: `${CAST_DIR}${set}/${id}.glb`, heightM, role, label };
}

/** Every figure of the cast by id. */
export const CAST = {
  pablo: member('cohort-flat', 'pablo', 1.78, 'cohort', 'host placeholder, no likeness'),
  office_suit: member('workers-locals', 'office_suit', 1.8, 'office', 'grey suit, glasses'),
  office_shirt: member('workers-locals', 'office_shirt', 1.86, 'office', 'light blue shirt'),
  office_blouse: member('workers-locals', 'office_blouse', 1.62, 'office', 'striped blouse'),
  office_cardigan: member(
    'workers-locals',
    'office_cardigan',
    1.72,
    'office',
    'knit-ribbed jacket',
  ),
  office_blazer: member('workers-locals', 'office_blazer', 1.7, 'office', 'blazer suit'),
  office_knit: member('workers-locals', 'office_knit', 1.66, 'office', 'grey knit pullover'),
  fisherman: member('workers-locals', 'fisherman', 1.7, 'local', 'fisherman, cap, beard'),
  market_woman: member('workers-locals', 'market_woman', 1.58, 'local', 'Madeiran striped skirt'),
  elder_black: member('workers-locals', 'elder_black', 1.53, 'local', 'elderly lady in black'),
  tourist: member('workers-locals', 'tourist', 1.81, 'local', 'tourist, straw hat'),
  waiter: member('workers-locals', 'waiter', 1.77, 'local', 'waiter, white jacket'),
  jogger: member('workers-locals', 'jogger', 1.68, 'local', 'jogger'),
} as const satisfies Record<string, CastMember>;

/** Id of a cast figure. */
export type CastId = keyof typeof CAST;

/** Office workers of the intro, in the order the desks near the player take them. */
export const OFFICE_CAST: readonly CastId[] = [
  'office_shirt',
  'office_blouse',
  'office_cardigan',
  'office_knit',
  'office_blazer',
];

/** The cast figure of an id, or null. */
export function castMember(id: string): CastMember | null {
  return Object.hasOwn(CAST, id) ? CAST[id as CastId] : null;
}
