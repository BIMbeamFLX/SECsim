/**
 * WEB5 FM, the scooter radio, San Andreas style: the station plays while riding, V turns it off
 * and on, U skips to the next track, it fades when you get off. On foot there is no music: the
 * island has its own sound. Every ride opens with the theme: the first one of a session on the
 * theme deck, where the intro left it, every later one as a new play on the station deck. Then
 * the rotation (rotation.ts) plays the week's playlist of Zazawowow's soundtrack
 * (soundtrack.data.ts) on the station deck, at night only its night tracks, and brings the theme
 * back after every fourth pick; every track there is a new stream play that counts for the
 * artist. Between two tracks the station is off air for a moment, and a DJ line from the cohort
 * names the next track and its artist. The pause menu plays the theme on its own deck, so a
 * soundtrack track waits for the menu to close. While the music is off in the settings the
 * station holds still: no track starts, loads or moves on, and the chip says the music is off.
 */
import { icon } from '../ui/icons';
import { RADIO_ICONS } from '../ui/iconSlots';
import { keyCaps } from '../ui/keycaps';
import { hudSlot } from '../ui/slots';
import './radio.css';
import { lampsOn } from '../world/layers/sky/lighting';
import { DJ_LINES, type DjLine, RADIO, ROTATION } from './radio.data';
import { createRotation, playlist, type RadioTime, type RotationState } from './rotation';
import { SOUNDTRACK, type SoundtrackTrack } from './soundtrack.data';
import type { Claim, DeckName, MusicStorage, ThemePlayer } from './theme';
import { MUSIC_FADES, MUSIC_KEYS, MUSIC_LEVELS, THEME } from './theme.data';

/** What the game tells the radio each frame. */
export interface RadioFrame {
  riding: boolean;
  menuOpen: boolean;
  /** The intro or another cinematic runs: it owns the music. */
  cinematic: boolean;
  /** Someone speaks: a subtitle, an NPC line, a fresh feed line. */
  speech: boolean;
  /** A minigame, the lock-in or another scene with its own sounds runs. */
  scene: boolean;
  /** The cohort week the station plays (radioWeek): its playlist. */
  week: number;
  /** Night (radioNight): only the week's night tracks play. */
  night: boolean;
}

/** The cohort week the station plays: weeks done plus one, at most the last week. */
export function radioWeek(weeksDone: number): number {
  if (!Number.isFinite(weeksDone)) return 1;
  return Math.min(Math.max(Math.floor(weeksDone), 0) + 1, RADIO.lastWeek);
}

/** Night on the station: the town's lamps burn (the street lights' and the sky's window). */
export function radioNight(daylight: number): boolean {
  return lampsOn(daylight) >= RADIO.nightLamps;
}

/**
 * The claims of the menu and the radio for a frame. The menu always plays the theme; the radio
 * plays the deck of the track on air.
 */
export function gameClaims(
  frame: Pick<RadioFrame, 'riding' | 'menuOpen' | 'cinematic'>,
  radioOn: boolean,
  offAir: boolean,
  quiet = false,
  deck: DeckName = 'theme',
): { menu: Claim | null; radio: Claim | null } {
  if (frame.cinematic) return { menu: null, radio: null };
  return {
    menu: frame.menuOpen
      ? { level: MUSIC_LEVELS.menu, fadeS: MUSIC_FADES.menuIn, deck: 'theme' }
      : null,
    radio:
      frame.riding && radioOn && !offAir && !quiet
        ? { level: MUSIC_LEVELS.radio, fadeS: MUSIC_FADES.radioIn, deck }
        : null,
  };
}

/**
 * The quiet after a cinematic: it starts when the cinematic hands over (the intro ends on the
 * scooter), counts down outside cinematics and ends early on a fresh mount. A mount in the same
 * frame as the handover (skip intro places the rider) belongs to the intro and does not count.
 */
export function stepQuiet(
  quietS: number,
  last: Pick<RadioFrame, 'riding' | 'cinematic'>,
  frame: Pick<RadioFrame, 'riding' | 'cinematic'>,
  dt: number,
): { quietS: number; mounted: boolean; ended: boolean } {
  const mounted = frame.riding && !last.riding && !last.cinematic && !frame.cinematic;
  let next = last.cinematic && !frame.cinematic ? RADIO.quietAfterCinematicS : quietS;
  const was = next > 0;
  if (mounted) next = 0;
  else if (next > 0 && !frame.cinematic) next = Math.max(next - dt, 0);
  return { quietS: next, mounted, ended: was && next <= 0 };
}

/** The soundtrack track with this id; the theme for an id that is not on air. */
export function soundtrackTrack(id: string): SoundtrackTrack {
  return SOUNDTRACK.find((track) => track.id === id) ?? SOUNDTRACK[0];
}

/** A DJ line's text with the next track's title and artist filled in. */
export function fillDjLine(text: string, track: Pick<SoundtrackTrack, 'title' | 'artist'>): string {
  return text.replaceAll('{title}', track.title).replaceAll('{artist}', track.artist);
}

/**
 * The DJ line that names the next track: the track's own line if it has one, else the nth
 * general line (0-based, in turn). A silent speaker's lines are left out (FLX600 while he is
 * muted): the turn goes round the others, and his track line gives way to the turn.
 */
export function djLine(
  next: SoundtrackTrack,
  n: number,
  lines: readonly DjLine[] = DJ_LINES,
  silent: (by: string) => boolean = () => false,
): { by: string; text: string } {
  const heard = lines.filter((line) => !silent(line.by));
  const general = heard.filter((line) => line.track === undefined);
  const own = heard.find((line) => line.track === next.id);
  const pick = own ?? general.at(n % Math.max(general.length, 1));
  if (!pick) return { by: RADIO.station, text: fillDjLine(RADIO.plainLine, next) };
  return { by: pick.by, text: fillDjLine(pick.text, next) };
}

/** The radio switch as stored; on unless the player turned it off. */
export function readRadioOn(storage: MusicStorage | null): boolean {
  try {
    return storage?.getItem(MUSIC_KEYS.radio) !== '0';
  } catch {
    return true;
  }
}

/** What the debug handle reports about the station. */
export interface RadioDebugState {
  on: boolean;
  offAir: boolean;
  /** Seconds left off air. */
  offAirS: number;
  /** Soundtrack id of the track on air (the last one while off air). */
  track: string;
  /** The deck that plays it: the theme deck for the opener, else the station deck. */
  deck: DeckName;
  /** The track the DJ line named, while off air. */
  next: string | null;
  /** Soundtrack tracks started this session after the opener. */
  started: number;
  /** The tracks that went on air this session, in order, the first opener included. */
  played: string[];
  /** The week and the night of the last frame. */
  week: number;
  night: boolean;
  /** Ids that may play now, the theme included (rotation.ts playlist). */
  playlist: string[];
  /** Picks since the theme played; it comes back at ROTATION.themeAfter. */
  picks: number;
  /** Tracks in a row that could not play. */
  failures: number;
  rotation: RotationState;
  chip: { shown: boolean; text: string };
}

/** Debug access to WEB5 FM (window.__secsim.radio). */
export interface RadioDebugApi {
  state(): RadioDebugState;
  /** Jump to leftS seconds before the end of the track on air (QA: reach the off-air moment). */
  skipToEnd(leftS?: number): boolean;
  /** The next track now, as U does while riding; its id, or null while the radio is off. */
  next(): string | null;
}

/** The radio of the running game. */
export interface Radio {
  readonly on: boolean;
  readonly offAir: boolean;
  /** Soundtrack id of the track on air. */
  readonly track: string;
  /** Turn the station off or on (the V key while riding); returns the new state. */
  toggle(): boolean;
  /** Skip to the next track (the U key while riding); its id, or null while the radio is off. */
  next(): string | null;
  update(dt: number, frame: RadioFrame): void;
  /** What the station chip shows, for tests and the debug handle. */
  chip(): { shown: boolean; text: string };
  readonly debug: RadioDebugApi;
  dispose(): void;
}

/** The chip's line when no track could play (no stream, no copy). */
export const NO_SIGNAL = 'No signal. The station tries again on your next ride.';

/** The chip's line while the music is off: nothing plays, loads or moves on. */
export const MUSIC_OFF = 'Music is off. Esc > Settings > Music turns it on.';

/** A seed for a new shuffle bag. */
function randomSeed(): number {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

/** What the game (or a test) tells the radio once, at creation. */
export interface RadioOptions {
  /** Shuffles a new bag when the storage holds none; tests pass a fixed one. */
  seed?: number;
  /** True for a DJ who must say nothing now (FLX600 while muted); asked at every off air. */
  silent?: (by: string) => boolean;
}

/** Create the radio in the HUD container. */
export function createRadio(
  container: HTMLElement,
  theme: ThemePlayer,
  storage: MusicStorage | null,
  options: RadioOptions = {},
): Radio {
  const silent = options.silent ?? ((): boolean => false);
  const rotation = createRotation(
    SOUNDTRACK,
    THEME.id,
    ROTATION,
    storage,
    options.seed ?? randomSeed(),
  );
  let on = readRadioOn(storage);
  /** The deck of the track on air: the theme deck for the opener, then the station deck. */
  let deck: DeckName = 'theme';
  let current = soundtrackTrack(rotation.current);
  /** A ride opened with the theme: it starts on the station deck once the radio may play. */
  let fresh = false;
  /** The tracks that went on air this session (the debug handle), the opener first. */
  const played: string[] = [current.id];
  /** The track the DJ line named, and the line, while off air. */
  let upNext: SoundtrackTrack | null = null;
  let dj: { by: string; text: string } | null = null;
  /** The opener reached its end (the menu may start the theme deck again later). */
  let openerDone = false;
  let offAirS = 0;
  let started = 0;
  let failures = 0;
  /** The turn of the general DJ lines: it goes on with the bag, so sessions differ. */
  let lines = rotation.state().next;
  let chipS = 0;
  /**
   * Seconds of quiet left after a cinematic: the intro hands over on the scooter, and the
   * handover stays quiet; a fresh mount or the V and U keys end the quiet early.
   */
  let quietS = 0;
  /** The music was on when the station last had the ride: the chip speaks up when it changed. */
  let heard = theme.audible;
  let last: RadioFrame = {
    riding: false,
    menuOpen: false,
    cinematic: true,
    speech: false,
    scene: false,
    week: 1,
    night: false,
  };

  /** The week and the night of the last frame: what the rotation plays for. */
  function time(): RadioTime {
    return { week: last.week, night: last.night };
  }

  const chip = document.createElement('div');
  chip.className = 'hud-panel hud-radio';
  chip.hidden = true;
  chip.setAttribute('role', 'status');
  const station = document.createElement('div');
  station.className = 'hud-radio-station';
  const line = document.createElement('div');
  line.className = 'hud-radio-line';
  const link = document.createElement('a');
  link.className = 'hud-radio-link';
  link.href = current.pageUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(icon('link', { size: 's', lead: true }), THEME.supportLabel);
  const hint = document.createElement('div');
  hint.className = 'hud-radio-hint';
  hint.hidden = true;
  hint.append(...keyCaps([RADIO.nextKeyLabel]), ' next track');
  chip.append(station, line, link, hint);
  hudSlot(container, 'top').append(chip);

  function show(
    text: string,
    stationText: string,
    seconds: number,
    track: SoundtrackTrack,
    nextHint = false,
    linkLabel: string = THEME.supportLabel,
  ): void {
    station.replaceChildren(
      icon(on ? RADIO_ICONS.on : RADIO_ICONS.muted, { lead: true }),
      stationText,
    );
    line.textContent = text;
    link.href = track.pageUrl;
    link.replaceChildren(icon('link', { size: 's', lead: true }), linkLabel);
    hint.hidden = !nextHint;
    chip.hidden = false;
    chipS = seconds;
  }

  function nowPlaying(): void {
    show(`${current.title} · ${current.artist}`, RADIO.station, RADIO.chipS, current, true);
  }

  /** The music is off in the settings: the chip says so instead of naming a track. */
  function musicOff(): void {
    show(MUSIC_OFF, RADIO.station, RADIO.chipS, current);
  }

  /** Off air: the DJ names the next track; the link stays with the track that just played. */
  function showOffAir(): void {
    if (!upNext || !dj) return;
    const seconds = Math.max(offAirS, 0.5);
    const support = fillDjLine(RADIO.supportPlayed, current);
    show(`${dj.by}: ${dj.text}`, `${RADIO.station} · off air`, seconds, current, false, support);
  }

  /**
   * The track on air is over: off air, and the DJ names the next one. A track that cannot play
   * (no stream, no copy) is skipped at once, without off air, and goes back to the end of the
   * bag, so a dead connection does not use the bag up. After maxFailures tracks in a row that
   * could not play the station gives up until the next ride.
   */
  function trackOver(failed: boolean): void {
    failures = failed ? failures + 1 : 0;
    if (failed && deck === 'station') rotation.putBack(current.id);
    if (failures >= RADIO.maxFailures) {
      show(NO_SIGNAL, RADIO.station, RADIO.chipS, current);
      return;
    }
    upNext = soundtrackTrack(rotation.next(time()));
    if (failed) {
      startNext();
      return;
    }
    dj = djLine(upNext, lines, DJ_LINES, silent);
    lines += 1;
    offAirS = RADIO.offAirS;
    showOffAir();
  }

  /** The track on air starts on the station deck: a new stream play. */
  function startCurrent(): void {
    fresh = false;
    deck = 'station';
    started += 1;
    played.push(current.id);
    if (played.length > 200) played.shift();
    theme.station.play(current);
    nowPlaying();
  }

  /** The named track goes on air. */
  function startNext(): void {
    if (!upNext) return;
    current = upNext;
    upNext = null;
    dj = null;
    offAirS = 0;
    startCurrent();
  }

  /**
   * A fresh mount opens the ride with the theme, a new play from the top on the station deck.
   * The theme on air, or just played, goes on instead: never the theme twice in a row. A track
   * the DJ line already named goes back into the bag.
   */
  function openRide(): void {
    if (current.id === THEME.id) return;
    if (upNext) rotation.putBack(upNext.id);
    rotation.open();
    upNext = null;
    dj = null;
    offAirS = 0;
    current = soundtrackTrack(rotation.current);
    fresh = true;
  }

  function skip(): string | null {
    if (!on) return null;
    // Music off: no track to skip, and none is drawn that nobody would hear.
    if (!theme.audible) {
      musicOff();
      return null;
    }
    quietS = 0;
    failures = 0;
    if (!upNext) upNext = soundtrackTrack(rotation.next(time()));
    startNext();
    return current.id;
  }

  const stopEnded = theme.onEnded(() => {
    if (deck === 'theme') openerDone = true;
  });

  const onKey = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey) return;
    if (event.code !== RADIO.key && event.code !== RADIO.nextKey) return;
    if (!last.riding || last.menuOpen || last.cinematic || last.scene) return;
    if (event.code === RADIO.key) radio.toggle();
    else radio.next();
  };
  window.addEventListener('keydown', onKey);
  // Without the intro (seen before, ?intro=0) the first key or click of the game unlocks sound.
  const unlock = (): void => theme.unlock();
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('pointerdown', unlock, { once: true });

  const debug: RadioDebugApi = {
    state(): RadioDebugState {
      return {
        on,
        offAir: offAirS > 0,
        offAirS,
        track: current.id,
        deck,
        next: upNext?.id ?? null,
        started,
        played: [...played],
        week: last.week,
        night: last.night,
        playlist: playlist(SOUNDTRACK, time()),
        picks: rotation.picks,
        failures,
        rotation: rotation.state(),
        chip: radio.chip(),
      };
    },
    skipToEnd(leftS = 1.5): boolean {
      if (offAirS > 0 || fresh || !Number.isFinite(leftS)) return false;
      if (deck === 'theme') theme.seek(THEME.durationS - leftS);
      else theme.station.seek(current.durationS - leftS);
      return true;
    },
    next: () => radio.next(),
  };

  const radio: Radio = {
    get on(): boolean {
      return on;
    },
    get offAir(): boolean {
      return offAirS > 0;
    },
    get track(): string {
      return current.id;
    },
    debug,
    toggle(): boolean {
      on = !on;
      quietS = 0;
      failures = 0;
      try {
        storage?.setItem(MUSIC_KEYS.radio, on ? '1' : '0');
      } catch {
        // The switch then lasts this session only.
      }
      if (on && !theme.audible) musicOff();
      else if (on && offAirS > 0) showOffAir();
      else if (on) nowPlaying();
      else show('Radio off', RADIO.station, 2.5, current);
      return on;
    },
    next: skip,
    update(dt: number, frame: RadioFrame): void {
      const step = stepQuiet(quietS, last, frame, dt);
      quietS = step.quietS;
      last = frame;
      if (step.mounted) {
        failures = 0;
        openRide();
      }
      const tunedIn = step.ended && frame.riding && on;
      // Music off: the station holds still (no start, no off air, no next track) until it is on.
      const audible = theme.audible;
      const ready = frame.riding && on && !frame.menuOpen && !frame.cinematic && quietS <= 0;
      const owns = ready && audible;
      // The music came on or went off (in the menu) since the station last had the ride.
      const switched = ready && audible !== heard;
      if (ready) heard = audible;
      const signal = failures < RADIO.maxFailures;
      if (owns && signal && fresh) {
        startCurrent();
      } else if (owns && signal && offAirS <= 0) {
        const failed = deck === 'theme' ? theme.failed : theme.station.failed;
        // The opener may have ended before the radio existed (under the intro): move on too.
        const ended = deck === 'theme' ? openerDone || theme.ended : theme.station.ended;
        if (failed || ended) trackOver(failed);
      }
      if (owns && offAirS > 0) {
        offAirS = Math.max(offAirS - dt, 0);
        if (offAirS <= 0) startNext();
      }
      const claims = gameClaims(frame, on && signal, offAirS > 0, quietS > 0, deck);
      // The theme under the menu starts again once it ended: a stream reloads, a new play.
      if (claims.menu && theme.ended) theme.restart();
      theme.claim('menu', claims.menu, MUSIC_FADES.menuOut);
      theme.claim('radio', claims.radio, MUSIC_FADES.radioOut);
      if (!frame.cinematic) {
        theme.setSpeech(frame.speech);
        theme.setScene(frame.scene);
      }
      theme.update();
      if ((step.mounted || tunedIn || switched) && on && !frame.cinematic) {
        if (!audible) musicOff();
        else if (offAirS > 0) showOffAir();
        else nowPlaying();
      }
      if (chipS > 0) {
        chipS -= dt;
        // On foot the radio is quiet, so its chip goes too (off air included).
        if (chipS <= 0 || frame.cinematic || !frame.riding) {
          chipS = 0;
          chip.hidden = true;
        }
      }
    },
    chip(): { shown: boolean; text: string } {
      return { shown: !chip.hidden, text: `${station.textContent} ${line.textContent}` };
    },
    dispose(): void {
      stopEnded();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('pointerdown', unlock);
      chip.remove();
    },
  };
  return radio;
}
