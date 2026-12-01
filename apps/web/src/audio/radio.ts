/**
 * The theme in the game: quietly under the pause menu, and WEB5 FM on the scooter radio (San
 * Andreas style: the station plays while riding, V turns it off and on, it fades when you get
 * off). On foot there is no music: the island has its own sound. Between two plays the station
 * is off air for a moment with a DJ line from the cohort; then the track starts again, and a
 * stream restart counts as a new play for the artist.
 */
import { icon } from '../ui/icons';
import { RADIO_ICONS } from '../ui/iconSlots';
import { hudSlot } from '../ui/slots';
import './radio.css';
import type { Claim, MusicStorage, ThemePlayer } from './theme';
import { MUSIC_FADES, MUSIC_KEYS, MUSIC_LEVELS, RADIO, THEME } from './theme.data';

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
}

/** The claims of the menu and the radio for a frame. */
export function gameClaims(
  frame: Pick<RadioFrame, 'riding' | 'menuOpen' | 'cinematic'>,
  radioOn: boolean,
  offAir: boolean,
  quiet = false,
): { menu: Claim | null; radio: Claim | null } {
  if (frame.cinematic) return { menu: null, radio: null };
  return {
    menu: frame.menuOpen ? { level: MUSIC_LEVELS.menu, fadeS: MUSIC_FADES.menuIn } : null,
    radio:
      frame.riding && radioOn && !offAir && !quiet
        ? { level: MUSIC_LEVELS.radio, fadeS: MUSIC_FADES.radioIn }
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

/** The DJ line after the nth play (0-based), in turn. */
export function djLine(n: number): string {
  const lines = RADIO.djLines;
  return lines[((n % lines.length) + lines.length) % lines.length];
}

/** The radio switch as stored; on unless the player turned it off. */
export function readRadioOn(storage: MusicStorage | null): boolean {
  try {
    return storage?.getItem(MUSIC_KEYS.radio) !== '0';
  } catch {
    return true;
  }
}

/** The radio of the running game. */
export interface Radio {
  readonly on: boolean;
  readonly offAir: boolean;
  /** Turn the station off or on (the V key while riding); returns the new state. */
  toggle(): boolean;
  update(dt: number, frame: RadioFrame): void;
  /** What the station chip shows, for tests and the debug handle. */
  chip(): { shown: boolean; text: string };
  dispose(): void;
}

/** Create the radio in the HUD container. */
export function createRadio(
  container: HTMLElement,
  theme: ThemePlayer,
  storage: MusicStorage | null,
): Radio {
  let on = readRadioOn(storage);
  let offAirS = 0;
  let plays = 0;
  let chipS = 0;
  /**
   * Seconds of quiet left after a cinematic: the intro hands over on the scooter, and the
   * handover stays quiet; a fresh mount or the V key ends the quiet early.
   */
  let quietS = 0;
  let last: RadioFrame = {
    riding: false,
    menuOpen: false,
    cinematic: true,
    speech: false,
    scene: false,
  };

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
  link.href = THEME.pageUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(icon('link', { size: 's', lead: true }), THEME.supportLabel);
  chip.append(station, line, link);
  hudSlot(container, 'top').append(chip);

  function show(text: string, stationText: string, seconds: number): void {
    station.replaceChildren(icon(on ? RADIO_ICONS.on : RADIO_ICONS.muted, { lead: true }), stationText);
    line.textContent = text;
    chip.hidden = false;
    chipS = seconds;
  }

  function nowPlaying(): void {
    show(`${THEME.title} · ${THEME.artist}`, RADIO.station, RADIO.chipS);
  }

  const stopEnded = theme.onEnded(() => {
    const radioOwns = last.riding && on && !last.menuOpen && !last.cinematic;
    if (radioOwns) {
      offAirS = RADIO.offAirS;
      show(djLine(plays), `${RADIO.station} · off air`, RADIO.offAirS);
    }
    plays += 1;
  });

  const onKey = (event: KeyboardEvent): void => {
    if (event.code !== RADIO.key || event.repeat || event.ctrlKey || event.metaKey) return;
    if (!last.riding || last.menuOpen || last.cinematic || last.scene) return;
    radio.toggle();
  };
  window.addEventListener('keydown', onKey);
  // Without the intro (seen before, ?intro=0) the first key or click of the game unlocks sound.
  const unlock = (): void => theme.unlock();
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('pointerdown', unlock, { once: true });

  const radio: Radio = {
    get on(): boolean {
      return on;
    },
    get offAir(): boolean {
      return offAirS > 0;
    },
    toggle(): boolean {
      on = !on;
      quietS = 0;
      try {
        storage?.setItem(MUSIC_KEYS.radio, on ? '1' : '0');
      } catch {
        // The switch then lasts this session only.
      }
      if (on) nowPlaying();
      else show('Radio off', RADIO.station, 2.5);
      return on;
    },
    update(dt: number, frame: RadioFrame): void {
      const step = stepQuiet(quietS, last, frame, dt);
      quietS = step.quietS;
      const mounted = step.mounted;
      last = frame;
      const tunedIn = step.ended && frame.riding && on;
      if (offAirS > 0) {
        offAirS -= dt;
        if (offAirS <= 0) {
          offAirS = 0;
          theme.restart();
          if (frame.riding && on) nowPlaying();
        }
      }
      const claims = gameClaims(frame, on, offAirS > 0, quietS > 0);
      // A track that ended while nobody listened starts again when someone wants it.
      if ((claims.menu || claims.radio) && theme.ended && offAirS <= 0) theme.restart();
      theme.claim('menu', claims.menu, MUSIC_FADES.menuOut);
      theme.claim('radio', claims.radio, MUSIC_FADES.radioOut);
      if (!frame.cinematic) {
        theme.setSpeech(frame.speech);
        theme.setScene(frame.scene);
      }
      theme.update();
      if ((mounted || tunedIn) && on && !frame.cinematic) nowPlaying();
      if (chipS > 0) {
        chipS -= dt;
        if (chipS <= 0 || frame.cinematic || (!frame.riding && offAirS <= 0)) {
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
