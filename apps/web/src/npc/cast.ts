/**
 * Cast register: the rigged figures below `assets/models/cast/` (installed by
 * tools/assets/own.json, served from the asset base). Bodies, skins, hair and
 * clothes are MakeHuman CC0 assets, the clips (idle, walk, run, sit, talk) are retargeted from
 * the Quaternius Universal Animation Library (CC0); sources and changes in
 * `public/models/CREDITS.md`, build scripts in `tools/blender/char_*.py`. Every figure is
 * invented. Pablo wears a bespoke café apron in the bundled models/story/pablo.glb.
 */

/** Folder of the cast files below the asset base. */
export const CAST_DIR = 'assets/models/cast/';

/** What a figure is for. */
export type CastRole = 'cohort' | 'office' | 'local' | 'passenger';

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
  pablo: {id:'pablo',file:'models/story/pablo.glb',heightM:1.78,role:'cohort',
    label:'invented cowork host in a café apron, no likeness'} satisfies CastMember,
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
  office_bun: member('workers-locals', 'office_bun', 1.66, 'office',
    'grey knit pullover, hair in a bun'),
  office_scarf: member('workers-locals', 'office_scarf', 1.76, 'office',
    'grey shirt, the scarf colleague'),
  fisherman: member('workers-locals', 'fisherman', 1.7, 'local', 'fisherman, cap, beard'),
  market_woman: member('workers-locals', 'market_woman', 1.58, 'local', 'Madeiran striped skirt'),
  elder_black: member('workers-locals', 'elder_black', 1.53, 'local', 'elderly lady in black'),
  tourist: member('workers-locals', 'tourist', 1.81, 'local', 'tourist, straw hat'),
  waiter: member('workers-locals', 'waiter', 1.77, 'local', 'waiter, white jacket'),
  jogger: member('workers-locals', 'jogger', 1.68, 'local', 'jogger'),
  pax_neighbour: member('passengers', 'pax_neighbour', 1.78, 'passenger',
    'cabin neighbour, open orange jacket, glasses (invented alumnus)'),
  pax_traveller: member('passengers', 'pax_traveller', 1.7, 'passenger', 'yellow dress, bob'),
  pax_dad: member('passengers', 'pax_dad', 1.72, 'passenger', 'polo shirt'),
  pax_student: member('passengers', 'pax_student', 1.66, 'passenger',
    'purple T-shirt, red ponytail, glasses'),
  pax_grandpa: member('passengers', 'pax_grandpa', 1.74, 'passenger',
    'older man, cream sweater, cap'),
} as const satisfies Record<string, CastMember>;

/** Id of a cast figure. */
export type CastId = keyof typeof CAST;

/**
 * Office workers of the intro, in the order the desks near the player take them. Only one of
 * them wears the long braid: the knit pullover sits there with her hair in a bun
 * (`office_bun`), so the foreground of s03 does not show the same braid twice.
 */
export const OFFICE_CAST: readonly CastId[] = [
  'office_shirt',
  'office_blouse',
  'office_cardigan',
  'office_blazer',
  'office_bun',
];

/**
 * Build of a cast figure for the intro's close cameras (char_face_lod.mjs): head (face, hair,
 * glasses, hat) and hands at full detail, skin under the clothes cut away, the clothes lighter.
 * `near` about 3.6k to 5.7k triangles, `mid` 2.2k to 4.2k, `far` 1.9k to 3.9k; same 1024 px
 * atlas, rig and clips as the full figure.
 */
export function castFaceFile(id: CastId, level: 'near' | 'mid' | 'far'): string {
  return `${CAST_DIR}face/${level}/${id}.glb`;
}

/** Light build of a cast figure (castFaceFile `mid`): office desks, the neighbour in the clap. */
export function castLodFile(id: CastId): string {
  return castFaceFile(id, 'mid');
}

/** Lighter build (castFaceFile `far`): people a camera sees at a few metres. */
export function castLod2File(id: CastId): string {
  return castFaceFile(id, 'far');
}

/** The cast figure of an id, or null. */
export function castMember(id: string): CastMember | null {
  return Object.hasOwn(CAST, id) ? CAST[id as CastId] : null;
}
