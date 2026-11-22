import type { WorldData, WorldLocation } from '../world/format';
import { TRAILER_KEY_LABEL } from '../vehicles/config';
import { createCreditsView } from './credits';

/** Values shown in the HUD each frame. */
export interface HudState {
  x: number;
  y: number;
  z: number;
  speed: number;
  fps: number;
  seaLevel: number;
  /** Speed of the ridden vehicle, km/h; null or absent on foot. */
  vehicleKmh?: number | null;
  /** Hint shown at the bottom centre, e.g. "E: ride scooter". */
  prompt?: string | null;
  /** Active objective; replaces the nearest place in the first line. */
  objective?: { text: string; distanceM: number } | null;
}

/** Heads-up display: goal or nearest location, altitude, FPS, controls and data credits. */
export interface Hud {
  update(state: HudState): void;
  /** Open or close the credits view; without an argument it toggles. */
  toggleCredits(open?: boolean): void;
  /**
   * Compact: only the goal line (after quietS seconds of nothing); the details key brings the
   * rest back. Not compact: everything shows.
   */
  setCompact(compact: boolean, quietS?: number): void;
  dispose(): void;
}

/** Optional behaviour of the HUD. */
export interface HudOptions {
  /** Called on the clock key (N): move the time of day on by one hour. */
  onSkipHour?: () => void;
}

/** Keys the HUD listens to. */
export const HUD_KEYS = { details: 'KeyH', detailsLabel: 'H', skipHour: 'KeyN' } as const;

const OSM_CREDIT = '© OpenStreetMap contributors';
const UPDATE_INTERVAL_MS = 200;

/** Nearest location to (x, z) with its distance in metres, or null without locations. */
export function nearestLocation(
  locations: readonly WorldLocation[],
  x: number,
  z: number,
): { location: WorldLocation; distance: number } | null {
  let best: { location: WorldLocation; distance: number } | null = null;
  for (const location of locations) {
    const distance = Math.hypot(location.x - x, location.z - z);
    if (!best || distance < best.distance) best = { location, distance };
  }
  return best;
}

/** Credit line: OpenStreetMap first, then every other source of meta.sources. */
export function creditLine(data: WorldData): string {
  const others = data.meta.sources
    .filter((source) => !/openstreetmap/i.test(`${source.name} ${source.attribution}`))
    .map((source) => `${source.attribution || source.name} (${source.license})`);
  return [OSM_CREDIT, ...new Set(others)].join(' · ');
}

function formatDistance(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${Math.round(metres)} m`;
}

/** Two HUD hints on one line; null when both are missing. */
export function joinHints(first: string | null, second: string | null): string | null {
  const parts = [first, second].filter((part): part is string => part !== null && part !== '');
  return parts.length > 0 ? parts.join('   ') : null;
}

/** Controls for the current way of moving: riding a scooter or on foot. */
export function helpText(riding: boolean): string {
  const move = riding
    ? 'W / S: throttle, brake · A / D: steer · Shift: boost'
    : 'WASD / arrows: walk · Shift: sprint';
  const leave = riding ? 'E: get off' : 'E: ride scooter';
  return [
    move,
    'Drag or L: look · Wheel: zoom',
    `${leave} · ${TRAILER_KEY_LABEL}: trailer · T: talk · N: +1 hour (hyperfocus)`,
    `C: credits · ${HUD_KEYS.detailsLabel}: hide this`,
  ].join('\n');
}

/** Lines of the status panel: the goal (or the nearest place) first, the rest unless compact. */
export function statusLines(
  state: HudState,
  nearest: { location: WorldLocation; distance: number } | null,
  compact: boolean,
): string[] {
  const objective = state.objective;
  let first: string;
  if (objective) {
    const distance = Number.isFinite(objective.distanceM)
      ? ` · ${formatDistance(objective.distanceM)}`
      : '';
    first = `Goal: ${objective.text}${distance}`;
  } else {
    first = nearest
      ? `Nearest: ${nearest.location.nr} ${nearest.location.name} · ` +
        formatDistance(nearest.distance)
      : 'Nearest: no locations';
  }
  if (compact) return [`${first}   ${HUD_KEYS.detailsLabel}: help`];
  return [
    first,
    `Altitude: ${(state.y - state.seaLevel).toFixed(1)} m`,
    typeof state.vehicleKmh === 'number'
      ? `Scooter: ${Math.round(state.vehicleKmh)} km/h`
      : `Speed: ${state.speed.toFixed(1)} m/s`,
    `FPS: ${Math.round(state.fps)}`,
  ];
}

/** Create the HUD inside the given container element; creditsUrl points at credits.json. */
export function createHud(
  container: HTMLElement,
  data: WorldData,
  creditsUrl = './credits.json',
  options: HudOptions = {},
): Hud {
  const status = document.createElement('div');
  status.className = 'hud-panel hud-status';
  const help = document.createElement('div');
  help.className = 'hud-panel hud-help';
  let shownHelp = helpText(false);
  help.textContent = shownHelp;
  const prompt = document.createElement('div');
  prompt.className = 'hud-panel';
  Object.assign(prompt.style, {
    left: '50%',
    bottom: '14%',
    transform: 'translateX(-50%)',
    fontSize: '15px',
    display: 'none',
  });
  const credits = document.createElement('div');
  credits.className = 'hud-panel hud-credits';
  const creditsButton = document.createElement('button');
  creditsButton.type = 'button';
  creditsButton.className = 'hud-credits-button';
  creditsButton.textContent = 'Credits (C)';
  credits.append(creditLine(data), ' · ', creditsButton);
  container.replaceChildren(status, help, credits, prompt);
  const creditsView = createCreditsView(container, creditsUrl, creditLine(data));
  creditsButton.addEventListener('click', () => creditsView.toggle());
  let lastUpdate = -Infinity;
  let shownPrompt = '';
  let compact = false;
  let quietUntil = 0;

  function applyCompact(): void {
    help.style.display = compact ? 'none' : '';
    status.style.display = compact && performance.now() < quietUntil ? 'none' : '';
    lastUpdate = -Infinity;
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === HUD_KEYS.details) {
      compact = !compact;
      quietUntil = 0;
      applyCompact();
    } else if (event.code === HUD_KEYS.skipHour) options.onSkipHour?.();
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    update(state: HudState): void {
      const text = state.prompt ?? '';
      if (text !== shownPrompt) {
        shownPrompt = text;
        prompt.textContent = text;
        prompt.style.display = text === '' ? 'none' : '';
      }
      const now = performance.now();
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return;
      lastUpdate = now;
      if (status.style.display === 'none' && now >= quietUntil) status.style.display = '';
      const nextHelp = helpText(typeof state.vehicleKmh === 'number');
      if (nextHelp !== shownHelp) {
        shownHelp = nextHelp;
        help.textContent = nextHelp;
      }
      const nearest = state.objective ? null : nearestLocation(data.locations, state.x, state.z);
      status.textContent = statusLines(state, nearest, compact).join('\n');
    },
    toggleCredits(open?: boolean): void {
      creditsView.toggle(open);
    },
    setCompact(next: boolean, quietS = 0): void {
      compact = next;
      quietUntil = next ? performance.now() + quietS * 1000 : 0;
      applyCompact();
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      creditsView.dispose();
      container.replaceChildren();
    },
  };
}
