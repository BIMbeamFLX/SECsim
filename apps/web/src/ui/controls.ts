/** Every key of the game in one place: the short hints on screen and the full list in the menu. */
import { RADIO } from '../audio/radio.data';
import { TRAILER_KEY_LABEL } from '../vehicles/config';
import { HOWTO, HOWTO_IDS, type HowtoId } from './howto.data';
import type { IconName } from './icons';
import { MENU_ROW_ICONS } from './iconSlots';

/** One control: the key caps to press and what they do. */
export interface KeyHint {
  keys: string[];
  label: string;
}

/** A headed group of controls on the menu's Controls page. */
export interface ControlGroup {
  heading: string;
  icon: IconName;
  hints: KeyHint[];
}

/** Keys the HUD and the menu listen to. */
export const UI_KEYS = {
  menu: 'Escape',
  map: 'KeyM',
  messages: 'KeyJ',
  menuLabel: 'Esc',
  credits: 'KeyC',
  creditsLabel: 'C',
  hints: 'KeyH',
  hintsLabel: 'H',
  skipHour: 'KeyN',
  skipHourLabel: 'N',
} as const;

/** What the player rides: the scooter, or the Walk's rental kick (no boost, no hitch). */
export type RideKind = 'scooter' | 'kick';

/**
 * The few keys worth showing while playing: how to move right now, and where the rest is.
 * `antennas` is false while First Light waits for its week (quests/gates.ts).
 */
export function keyHints(riding: boolean, antennas = true, kind: RideKind = 'scooter'): KeyHint[] {
  const scooter = kind === 'scooter';
  const move: KeyHint[] = riding
    ? [
        { keys: ['W', 'A', 'S', 'D'], label: 'ride and steer' },
        ...(scooter ? [{ keys: ['Shift'], label: 'boost' }] : []),
        ...(scooter ? [{ keys: [TRAILER_KEY_LABEL], label: 'trailer' }] : []),
        { keys: [RADIO.keyLabel], label: 'radio' },
      ]
    : [
        { keys: ['W', 'A', 'S', 'D'], label: 'walk' },
        { keys: ['Shift'], label: 'sprint' },
        { keys: ['Drag'], label: 'look' },
        // mesh hook: the survey card is where a new player finds the antenna loop.
        ...(antennas ? [{ keys: ['Tab'], label: 'antennas' }] : []),
      ];
  return [...move, { keys: [UI_KEYS.menuLabel], label: 'phone' }];
}

/** The complete list of controls, grouped for the menu. */
export function controlGroups(): ControlGroup[] {
  return [
    {
      heading: 'On foot',
      icon: 'on-foot',
      hints: [
        { keys: ['W', 'A', 'S', 'D'], label: 'Walk (arrow keys work too)' },
        { keys: ['Shift'], label: 'Sprint' },
        { keys: ['E'], label: 'Ride the scooter, play, enter' },
        { keys: ['T'], label: 'Talk to whoever is near' },
      ],
    },
    {
      heading: 'On the scooter',
      icon: 'scooter',
      hints: [
        { keys: ['W', 'S'], label: 'Throttle and brake' },
        { keys: ['A', 'D'], label: 'Steer' },
        { keys: ['Shift'], label: 'Boost' },
        { keys: ['E'], label: 'Get off' },
        { keys: [TRAILER_KEY_LABEL], label: 'Hitch or drop the trailer' },
        { keys: [RADIO.keyLabel], label: `Radio ${RADIO.station} on or off` },
        { keys: [RADIO.nextKeyLabel], label: `Next track on ${RADIO.station}` },
      ],
    },
    // mesh hook: the antenna keys of src/mesh, from the how-to data like every game below.
    gameGroup('mesh', 'Antennas'),
    {
      heading: 'Camera',
      icon: 'camera',
      hints: [
        { keys: ['Drag'], label: 'Look around' },
        { keys: ['L'], label: 'Lock the mouse to look' },
        { keys: ['Wheel'], label: 'Zoom' },
      ],
    },
    {
      heading: 'Everywhere',
      icon: 'everywhere',
      hints: [
        { keys: [UI_KEYS.menuLabel], label: 'Take out or put away the phone' },
        { keys: ['M'], label: 'Open or close the map in the world' },
        { keys: ['J'], label: 'Read messages while exploring' },
        { keys: [UI_KEYS.hintsLabel], label: 'Show or hide the key hints' },
        { keys: [UI_KEYS.creditsLabel], label: 'Credits and data sources' },
        { keys: [UI_KEYS.skipHourLabel], label: 'Hyperfocus: skip one hour' },
        { keys: ['M'], label: 'Sound on or off (at the table)' },
      ],
    },
    {
      heading: 'How-to cards',
      icon: MENU_ROW_ICONS.howtoCards,
      hints: [
        { keys: ['Enter'], label: 'Got it, play (Space and E too)' },
        { keys: ['K'], label: 'Skip: I am an OG (every card, and the guided run)' },
        { keys: ['Esc'], label: 'Close the card' },
      ],
    },
    ...HOWTO_IDS.filter((id) => id !== 'mesh' && !HOWTO[id].intro).map((id) =>
      gameGroup(id, HOWTO[id].wired ? undefined : `${HOWTO[id].title} (coming soon)`),
    ),
    {
      heading: 'Intro',
      icon: MENU_ROW_ICONS.intro,
      hints: [
        { keys: ['Click'], label: 'Play the intro games (Enter works too)' },
        ...HOWTO_IDS.filter((id) => HOWTO[id].intro).map((id) => ({
          keys: [...HOWTO[id].controls[0].keys],
          label: `${HOWTO[id].title} ${HOWTO[id].controls[0].label.toLowerCase()}`,
        })),
        { keys: ['N'], label: 'Next chapter' },
        { keys: ['Space'], label: 'Hold to skip the intro' },
        { keys: [UI_KEYS.menuLabel], label: 'Skip the intro' },
      ],
    },
  ];
}

/** The Controls group of a game, from its how-to data. */
export function gameGroup(id: HowtoId, heading?: string): ControlGroup {
  const entry = HOWTO[id];
  return {
    heading: heading ?? entry.title,
    icon: entry.icon,
    hints: entry.controls.map((control) => ({ keys: [...control.keys], label: control.label })),
  };
}

/** A hint line split into its key and its text; key is null for a plain sentence. */
export interface HintPart {
  key: string | null;
  text: string;
}

const KEY_PREFIX = /^([A-Z0-9]|Space|Esc|Shift|Enter|Tab)(?: \/ ([A-Z0-9]))?:\s+(.+)$/;

/**
 * Split a prompt line such as "E: ride scooter   T: talk to Gigi" into its hints, each with
 * the key it names ("E", "T"); text without a leading key stays whole.
 */
export function parseHints(line: string): HintPart[] {
  return line
    .split(/\s{3,}/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => {
      const match = KEY_PREFIX.exec(part);
      if (!match) return { key: null, text: part };
      const key = match[2] ? `${match[1]} / ${match[2]}` : match[1];
      return { key, text: match[3] };
    });
}

/** Where the key hints stand: timed, pinned by the player or hidden by the player. */
export interface HintClock {
  mode: 'auto' | 'pinned' | 'hidden';
  /** In auto mode the hints show until this time, milliseconds. */
  untilMs: number;
}

/** Seconds the hints show at the start and after the way of moving changes. */
export const HINTS_SHOW_S = 14;
export const HINTS_RESHOW_S = 8;

/** True while the key hints show. */
export function hintsVisible(clock: HintClock, nowMs: number): boolean {
  if (clock.mode === 'pinned') return true;
  return clock.mode === 'auto' && nowMs < clock.untilMs;
}

/** The hints key: hide them if they show, otherwise pin them. */
export function toggleHints(clock: HintClock, nowMs: number): HintClock {
  return { mode: hintsVisible(clock, nowMs) ? 'hidden' : 'pinned', untilMs: 0 };
}

/** Show the hints again for a while (new way of moving); a player's own choice stays. */
export function reshowHints(clock: HintClock, nowMs: number, seconds = HINTS_RESHOW_S): HintClock {
  if (clock.mode !== 'auto') return clock;
  return { mode: 'auto', untilMs: Math.max(clock.untilMs, nowMs + seconds * 1000) };
}
