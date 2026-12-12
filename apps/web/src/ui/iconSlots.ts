/**
 * Which icon fills which slot of the interface (ORDERS-b3.md and ORDERS-b4.md, "Icons Claude
 * takes from Lucide/Phosphor"). One table per place, so a slot asks here instead of naming a glyph.
 * The drawings live in the registry (icons.ts); a slot that paints into a canvas takes the
 * SVG from iconSvg() and draws it in the code colours.
 */
import type { IconName } from './icons';

/** HUD menu button: it opens the phone (ui/hud.ts). */
export const MENU_BUTTON_ICON: IconName = 'phone';

/** Goal chip verbs of week 1 (objectives/week1/*.data.ts); new verbs reuse existing icons. */
export const VERB_ICONS = {
  ride: 'scooter',
  catch: 'key',
  dinner: 'dinner',
  sleep: 'sleep',
  lido: 'lido',
  cowork: 'cowork',
  tableTennis: 'ping-pong',
  pitch: 'pitch',
  lockIn: 'lock-in',
  freeTime: 'free-time',
  pay: 'sats',
  taxi: 'taxi',
  coffee: 'coffee',
  seal: 'seal',
  crate: 'key',
  bank: 'euro',
  demo: 'pitch',
  notes: 'note',
  weekEnd: 'check',
} as const satisfies Record<string, IconName>;

/** A verb of the goal chip: which icon leads the goal line. */
export type GoalVerb = keyof typeof VERB_ICONS;

/** Turn arrows of the route hint (ui/hud.ts); the U-turn is undo-2 turned to point down. */
export const TURN_ICONS = {
  left: 'turn-left',
  right: 'turn-right',
  uTurn: 'u-turn',
  straight: 'straight',
  arrive: 'arrive',
} as const satisfies Record<string, IconName>;

/** Mouse hints of the key caps (ui/keycaps.ts). */
export const MOUSE_ICONS = {
  drag: 'drag',
  wheel: 'mouse',
  click: 'click',
} as const satisfies Record<string, IconName>;

/** Toast kinds of the objectives (objectives/view.ts). */
export const TOAST_ICONS = {
  newItem: 'key',
  taxiUnlocked: 'taxi',
} as const satisfies Record<string, IconName>;

/** Wallet strip (wallet/view.ts): euro grey by CSS, sats orange by CSS. */
export const WALLET_ICONS = {
  euro: 'euro',
  sats: 'sats',
} as const satisfies Record<string, IconName>;

/** Radio chip (audio/radio.ts). */
export const RADIO_ICONS = {
  on: 'radio-on',
  muted: 'radio-muted',
} as const satisfies Record<string, IconName>;

/** Beacon plate mark, drawn orange into the plate canvas (cinematic/scenes/arrival/props.ts). */
export const BEACON_ICON: IconName = 'ship-wheel';

/** Check mark of the player portrait and the missions list. */
export const CHECK_ICON: IconName = 'check';

/** Rows of the menu, the controls and the cheats (ui/menu.ts, ui/controls.ts). */
export const MENU_ROW_ICONS = {
  music: 'music',
  musicVolume: 'volume',
  soundEffects: 'sound-on',
  flxMuted: 'flx-muted',
  routeLine: 'route',
  howtoCards: 'howto',
  showCardsAgain: 'howto-again',
  newGame: 'new-game',
  apps: 'apps',
  intro: 'intro',
} as const satisfies Record<string, IconName>;

/** How-to cards and their menu rows (ui/howto.ts, ui/howto.data.ts, ui/menu.ts). */
export const HOWTO_ICONS = {
  levada: 'levada',
  pingpong: 'ping-pong',
  lockin: 'coffee',
  decline: 'decline',
  seal: 'seal',
  catch: 'key',
  convince: 'taxi',
  firstLight: 'first-light',
  bench: 'bench',
} as const satisfies Record<string, IconName>;

/** Bench Day chip (bench/hud.ts). */
export const BENCH_CHIP_ICON: IconName = 'bench';

/** A how-to step without a key: just look (ui/howto.ts). */
export const LOOK_ICON: IconName = 'look';

/** Tags of the taxi picker (taxi/view.ts). */
export const TAXI_TAG_ICONS = {
  goal: 'arrive',
  home: 'home',
} as const satisfies Record<string, IconName>;

/** First Light sign glyphs, drawn into the sign atlas in the code colours (mesh/view.ts). */
export const SIGN_GLYPH_ICONS = {
  hill: 'hill',
  roof: 'roof',
  far: 'far',
  low: 'low',
  flipped: 'flip',
  note: 'note',
} as const satisfies Record<string, IconName>;

/** Phone map marks, drawn into the map canvas in the code colours (ui/phone-map.ts). */
export const MAP_MARK_ICONS = {
  place: 'found',
  you: 'you',
  compass: 'compass',
} as const satisfies Record<string, IconName>;

/** The cheat mark: the Cheats section and a cheated week in the logbook (quests/). */
export const CHEAT_ICON: IconName = 'parrot';

/**
 * Cabin sign pictograms, drawn on the sign faces in the code colours
 * (cinematic/scenes/cabin/atlas.ts). One family, Phosphor duotone, so the four signs match;
 * the faces, "EXIT" and "WC" stay code.
 */
export const CABIN_SIGN_ICONS = {
  exitRun: 'cabin-exit-run',
  exitDoor: 'cabin-exit-door',
  lavatory: 'cabin-wc',
  fastenBelt: 'cabin-belt',
  noSmoking: 'cabin-no-smoking',
} as const satisfies Record<string, IconName>;

/** Office kitchen sign glyph, drawn by code on its plate (cinematic/scenes/office/build.ts). */
export const KITCHEN_SIGN_ICON: IconName = 'coffee';
