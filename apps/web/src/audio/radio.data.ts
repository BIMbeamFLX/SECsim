/**
 * WEB5 FM as data: the scooter radio's keys and timing, its running order, and the cohort's DJ
 * lines between two tracks. The tracks themselves, with the weeks and the night each one plays
 * in, are the soundtrack (soundtrack.data.ts, from music.json).
 */
import { FLX, FLX_NAME } from '../npc/flx.data';
import type { RotationRules } from './rotation';

/** The scooter radio, San Andreas style. */
export const RADIO = {
  station: 'WEB5 FM',
  /** KeyV: free in the game (E/F interact, G trailer, Q R X B mesh, M table sound). */
  key: 'KeyV',
  keyLabel: 'V',
  /**
   * KeyU: the next track. Free in the world and on the scooter (I, J, O and U are bound only
   * inside Bench Day, a scene that holds the radio keys); the HUD hint bar is full while riding,
   * so the key shows in the station chip and the Controls tab.
   */
  nextKey: 'KeyU',
  nextKeyLabel: 'U',
  /** Seconds the radio stays quiet after a cinematic hands over on the scooter. */
  quietAfterCinematicS: 20,
  /** Seconds the station chip shows after tuning in. */
  chipS: 6,
  /** Seconds off air between two tracks, with a DJ line that names the next one. */
  offAirS: 7,
  /** Tracks in a row that cannot play (no stream, no copy) before the station gives up. */
  maxFailures: 3,
  /** The station's own line between two tracks when no DJ may speak. */
  plainLine: 'Next: {title} by {artist}.',
  /**
   * The chip's link while off air: the DJ line names the next track, the link supports the one
   * that just played.
   */
  supportPlayed: 'Support {title} on Wavlake',
  /** The cohort's last week: the station plays week weeks-done + 1, at most this one. */
  lastWeek: 6,
  /**
   * Night on the station: at least this share of the town's lamps burn (lampsOn of
   * world/layers/sky/lighting.ts, the window of the street lights and the sky). By the game's
   * sun that is solar 18:52 to 05:08, the sun below about 1.1 degrees.
   */
  nightLamps: 0.5,
} as const;

/**
 * The running order (rotation.ts; SOUNDTRACK-LORE.md §5.1): the theme opens every ride and comes
 * back after every fourth pick; a pair plays as one pick, its second track straight after the
 * first. 110 is held (music.json), so its pair sleeps until Felix clears it.
 */
export const ROTATION: RotationRules = {
  themeAfter: 4,
  pairs: [{ first: 'stacks-or-shackles', then: '110' }],
};

/**
 * A DJ line between two tracks, said by a roster character already in the game. `{title}` and
 * `{artist}` become the next track's title and artist. A line with `track` is only for that
 * track (by soundtrack id) and wins over the general ones.
 */
export interface DjLine {
  by: string;
  text: string;
  track?: string;
}

/** FLX600's nth radio line: his words live in npc/flx.data.ts, where his mute covers them. */
function flx(n: number): DjLine {
  return { by: FLX_NAME, ...FLX.radio[n] };
}

/**
 * The DJ lines, general ones in turn, a track's own line when that track is next. Every line
 * says "next" before the title, and the filled line with its speaker reads within the off air
 * (tests). The speakers are the flatmates, SECrab and FLX600, in their canon voices; the hosts
 * and Jin say only what they released.
 */
export const DJ_LINES: readonly DjLine[] = [
  { by: 'BrainOrb', text: 'LGTM merged the playlist unreviewed. Next: {title} by {artist}.' },
  { by: 'Franchovy', text: 'Picked by hand, not by an agent. Next: {title} by {artist}.' },
  { by: 'BitBlitBoi', text: 'Next one checks out. I tested it twice: {title} by {artist}.' },
  { by: 'Shadrach', text: 'Stream it. I keep a copy anyway. Next: {title} by {artist}.' },
  flx(0),
  { by: 'SECrab', text: 'Scuttling sideways into the next one: {title} by {artist}.' },
  { by: 'Shadrach', text: 'One station. No ads. No landlord. Next: {title} by {artist}.' },
  flx(1),
  { by: 'BitBlitBoi', text: 'Good song? Zap the artist. Next: {title} by {artist}.' },
  { by: 'Franchovy', text: 'No ads, no tracking, no shitcoins. Next: {title} by {artist}.' },
  // The theme comes back after every fourth pick: the old one-song joke is true again.
  {
    by: 'Shadrach',
    track: 'webfivefourthreetwoone',
    text: 'Same banger again. web1 to web4 were remixes. Next: {title} by {artist}.',
  },
  {
    by: 'BitBlitBoi',
    track: 'proof-of-fear',
    text: 'Fear is cheap to fake. Proof is not. Next: {title} by {artist}.',
  },
  {
    by: 'Franchovy',
    track: 'sound-money',
    text: 'Sound money, sound grill. I verify every sausage. Next: {title} by {artist}.',
  },
  {
    by: 'Shadrach',
    track: 'whos-garden',
    text: 'I remember the net before the walled gardens. Next: {title} by {artist}.',
  },
  {
    by: 'BrainOrb',
    track: 'chaos-reigns',
    text: 'Up next: {title} by {artist}. Also the name of our merge queue.',
  },
  flx(2),
];
