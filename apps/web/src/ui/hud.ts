import './hud.css';
import { readStored, writeStored } from '../collectibles/store';
import type { WorldData, WorldLocation } from '../world/format';
import {
  type HintClock,
  HINTS_SHOW_S,
  hintsVisible,
  keyHints,
  parseHints,
  reshowHints,
  toggleHints,
  UI_KEYS,
} from './controls';
import {
  createMenu,
  keyCaps,
  type MenuSettings,
  type MenuState,
  type MenuTab,
  STATS_KEY,
} from './menu';
import type { HudSlot } from './slots';

/** A point on the ground, local metres. */
interface GroundPoint {
  x: number;
  z: number;
}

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
  /** Active objective; replaces the nearest place in the goal chip. x, z: where it is. */
  objective?: { text: string; distanceM: number; x?: number; z?: number } | null;
  /** Horizontal view direction of the camera (unit vector); turns the compass needle. */
  heading?: GroundPoint | null;
}

/** Heads-up display: goal chip, key hints, prompts, the map attribution and the menu. */
export interface Hud {
  update(state: HudState): void;
  /** Open or close the credits page of the menu; without an argument it toggles. */
  toggleCredits(open?: boolean): void;
  /**
   * Compact: quietS seconds of nothing, then the goal chip and the key hints for a while.
   * Not compact: the hints show again for a while at once. The hints key overrides both.
   */
  setCompact(compact: boolean, quietS?: number): void;
  /** Open the menu on a page (default: the last one); false while it is blocked. */
  openMenu(tab?: MenuTab): boolean;
  closeMenu(): void;
  /** True while the menu is open: the game stands still. */
  readonly menuOpen: boolean;
  readonly menu: MenuState;
  dispose(): void;
}

/** Optional behaviour of the HUD. */
export interface HudOptions {
  /** Called on the clock key (N): move the time of day on by one hour. */
  onSkipHour?: () => void;
  /** True while the menu must stay closed: intro, minigame, lock-in, hidden HUD. */
  menuBlocked?: () => boolean;
  /** What the Settings page controls (quality, sound). */
  settings?: Omit<MenuSettings, 'stats' | 'setStats'>;
  /** Show FPS and altitude from the start (?debug=1); default: the remembered switch. */
  stats?: boolean;
}

/** Keys the HUD listens to. */
export const HUD_KEYS = {
  details: UI_KEYS.hints,
  detailsLabel: UI_KEYS.hintsLabel,
  skipHour: UI_KEYS.skipHour,
} as const;

const OSM_CREDIT = '© OpenStreetMap contributors';
const UPDATE_INTERVAL_MS = 200;

/** Compass needle, pointing up; the chip turns it towards the goal. */
const NEEDLE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 17 17l-5-2.6L7 17z" ' +
  'fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';

const MENU_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16' +
  'M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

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

/** Distance for the HUD: metres up to a kilometre, then kilometres. */
export function formatDistance(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${Math.round(metres)} m`;
}

/** Two HUD hints on one line; null when both are missing. */
export function joinHints(first: string | null, second: string | null): string | null {
  const parts = [first, second].filter((part): part is string => part !== null && part !== '');
  return parts.length > 0 ? parts.join('   ') : null;
}

/** What the goal chip says. */
export interface GoalChip {
  /** Small caption: "Goal" for an objective, "Nearby" for the nearest place. */
  label: string;
  text: string;
  /** Formatted distance, or null when it is unknown. */
  distance: string | null;
  /** Where the needle points, or null (then it rests pointing up). */
  target: GroundPoint | null;
}

/** The goal chip: the active objective, otherwise the nearest place; null without either. */
export function goalChip(
  state: Pick<HudState, 'objective'>,
  nearest: { location: WorldLocation; distance: number } | null,
): GoalChip | null {
  const objective = state.objective;
  if (objective) {
    const hasTarget = typeof objective.x === 'number' && typeof objective.z === 'number';
    return {
      label: 'Goal',
      text: objective.text,
      distance: Number.isFinite(objective.distanceM) ? formatDistance(objective.distanceM) : null,
      target: hasTarget ? { x: objective.x as number, z: objective.z as number } : null,
    };
  }
  if (!nearest) return null;
  return {
    label: 'Nearby',
    text: `${nearest.location.nr} · ${nearest.location.name}`,
    distance: formatDistance(nearest.distance),
    target: { x: nearest.location.x, z: nearest.location.z },
  };
}

/**
 * Angle of the compass needle in degrees: 0 straight ahead of the camera, 90 to the right,
 * -90 to the left, 180 behind. heading is the camera's horizontal view direction.
 */
export function needleDeg(from: GroundPoint, to: GroundPoint, heading: GroundPoint): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.hypot(dx, dz) < 1e-6 || Math.hypot(heading.x, heading.z) < 1e-6) return 0;
  const ahead = dx * heading.x + dz * heading.z;
  const right = dx * -heading.z + dz * heading.x;
  const degrees = (Math.atan2(right, ahead) * 180) / Math.PI;
  return Object.is(degrees, -0) ? 0 : degrees;
}

/** The debug readout: frames per second and altitude over the sea. */
export function statsLine(state: Pick<HudState, 'fps' | 'y' | 'seaLevel' | 'speed'>): string {
  const altitude = (state.y - state.seaLevel).toFixed(1);
  return `${Math.round(state.fps)} FPS · ${altitude} m · ${state.speed.toFixed(1)} m/s`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

/** Create the HUD inside the given container element; creditsUrl points at credits.json. */
export function createHud(
  container: HTMLElement,
  data: WorldData,
  creditsUrl = './credits.json',
  options: HudOptions = {},
): Hud {
  container.replaceChildren();
  const slot = (name: string, share?: HudSlot): HTMLDivElement => {
    const node = el('div', `hud-slot hud-${name}`, container);
    if (share) node.dataset.hudSlot = share;
    return node;
  };
  const topLeft = slot('top-left', 'notice');
  const topRight = slot('top-right');
  slot('top', 'top');
  const bottom = slot('bottom', 'bottom');

  const goal = el('div', 'hud-panel hud-goal', topLeft);
  const compass = el('div', 'hud-compass', goal);
  compass.innerHTML = NEEDLE_ICON;
  const needle = compass.firstElementChild as SVGElement;
  const goalBody = el('div', '', goal);
  const goalLabel = el('div', 'hud-goal-label', goalBody);
  const goalLine = el('div', 'hud-goal-text', goalBody);
  const goalText = el('span', '', goalLine);
  const goalDistance = el('span', 'hud-goal-distance', goalLine);
  const speed = el('div', 'hud-panel hud-speed', topLeft);
  const speedValue = el('span', '', speed);
  el('small', '', speed).textContent = 'km/h';
  speed.hidden = true;
  const stats = el('div', 'hud-panel hud-stats', topLeft);

  const menuButton = el('button', 'hud-panel hud-menu-button', topRight);
  menuButton.type = 'button';
  menuButton.title = `Menu (${UI_KEYS.menuLabel})`;
  menuButton.setAttribute('aria-label', 'Menu');
  menuButton.innerHTML = MENU_ICON;
  const hints = el('div', 'hud-panel hud-hints', topRight);

  const prompt = el('div', 'hud-panel hud-prompt', bottom);
  prompt.hidden = true;

  const attribution = el('button', 'hud-attrib', container);
  attribution.type = 'button';
  attribution.textContent = OSM_CREDIT;
  attribution.title = 'Credits and data sources';

  let statsShown = options.stats ?? readStored(STATS_KEY) === '1';
  stats.hidden = !statsShown;
  const blocked = (): boolean => options.menuBlocked?.() === true;
  const menu = createMenu(container, {
    creditsUrl,
    attribution: creditLine(data),
    settings: {
      ...options.settings,
      stats: () => statsShown,
      setStats(shown: boolean): void {
        statsShown = shown;
        stats.hidden = !shown;
        writeStored(STATS_KEY, shown ? '1' : '0');
        lastUpdate = -Infinity;
      },
    },
  });
  menuButton.addEventListener('click', () => {
    if (!blocked()) menu.dispatch({ type: 'toggle' });
    menuButton.blur();
  });
  attribution.addEventListener('click', () => {
    if (!blocked()) menu.dispatch({ type: 'show', tab: 'credits' });
    attribution.blur();
  });

  let lastUpdate = -Infinity;
  let shownPrompt = '';
  let shownRiding: boolean | null = null;
  let quietUntil = 0;
  let clock: HintClock = { mode: 'auto', untilMs: performance.now() + HINTS_SHOW_S * 1000 };

  function drawHints(riding: boolean): void {
    hints.replaceChildren(
      ...keyHints(riding).map((hint) => {
        const item = el('span', 'hud-hint');
        item.append(...keyCaps(hint.keys), hint.label);
        return item;
      }),
    );
  }

  function drawPrompt(text: string): void {
    prompt.replaceChildren(
      ...parseHints(text).map((part) => {
        const item = el('span', 'hud-hint');
        if (part.key !== null) item.append(...keyCaps(part.key.split(' / ')));
        item.append(part.text);
        return item;
      }),
    );
    prompt.hidden = text === '';
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === UI_KEYS.menu) {
      if (menu.state.open || !blocked()) menu.dispatch({ type: 'toggle' });
    } else if (event.code === UI_KEYS.credits) {
      if (menu.state.open || !blocked()) menu.dispatch({ type: 'credits' });
    } else if (menu.state.open) {
      return;
    } else if (event.code === UI_KEYS.hints) {
      clock = toggleHints(clock, performance.now());
      lastUpdate = -Infinity;
    } else if (event.code === UI_KEYS.skipHour) options.onSkipHour?.();
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    update(state: HudState): void {
      const text = state.prompt ?? '';
      if (text !== shownPrompt) {
        shownPrompt = text;
        drawPrompt(text);
      }
      const now = performance.now();
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return;
      lastUpdate = now;

      const riding = typeof state.vehicleKmh === 'number';
      // The hints start their time when the HUD first shows (after the intro), and get a
      // second showing whenever the way of moving changes.
      if (container.style.visibility === 'hidden') clock = reshowHints(clock, now, HINTS_SHOW_S);
      if (riding !== shownRiding) {
        if (shownRiding !== null) clock = reshowHints(clock, now);
        shownRiding = riding;
        drawHints(riding);
      }
      if (quietUntil > 0 && now >= quietUntil) {
        // The quiet after a handover is over: the first moment the keys matter.
        quietUntil = 0;
        clock = reshowHints(clock, now, HINTS_SHOW_S);
      }
      hints.classList.toggle('is-faded', !hintsVisible(clock, now));

      const nearest = state.objective ? null : nearestLocation(data.locations, state.x, state.z);
      const chip = goalChip(state, nearest);
      goal.hidden = chip === null || now < quietUntil;
      if (chip) {
        goalLabel.textContent = chip.label;
        goalText.textContent = chip.text;
        goalDistance.textContent = chip.distance ?? '';
        const degrees =
          chip.target && state.heading ? needleDeg(state, chip.target, state.heading) : 0;
        needle.style.transform = `rotate(${degrees.toFixed(1)}deg)`;
      }
      speed.hidden = !riding;
      if (riding) speedValue.textContent = String(Math.round(state.vehicleKmh as number));
      if (statsShown) stats.textContent = statsLine(state);
    },
    toggleCredits(open?: boolean): void {
      if (open === undefined) menu.dispatch({ type: 'credits' });
      else if (open) menu.dispatch({ type: 'show', tab: 'credits' });
      else menu.dispatch({ type: 'close' });
    },
    setCompact(next: boolean, quietS = 0): void {
      const now = performance.now();
      quietUntil = next ? now + quietS * 1000 : 0;
      clock = next
        ? { mode: 'auto', untilMs: 0 }
        : { mode: 'auto', untilMs: now + HINTS_SHOW_S * 1000 };
      lastUpdate = -Infinity;
      if (next && container.style.visibility === 'hidden') {
        // Still behind a cinematic: the hints start faded, so they fade in after the quiet
        // instead of showing for a moment and fading out (a pop at the intro's handover).
        hints.style.transition = 'none';
        hints.classList.add('is-faded');
        void hints.offsetWidth;
        hints.style.transition = '';
      }
    },
    openMenu(tab?: MenuTab): boolean {
      if (blocked() && !menu.state.open) return false;
      menu.dispatch({ type: 'show', tab: tab ?? menu.state.tab });
      return true;
    },
    closeMenu(): void {
      menu.dispatch({ type: 'close' });
    },
    get menuOpen(): boolean {
      return menu.state.open;
    },
    get menu(): MenuState {
      return menu.state;
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      menu.dispose();
      container.replaceChildren();
    },
  };
}
