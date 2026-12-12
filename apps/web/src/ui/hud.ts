import { createPhoneMap } from './phone-map';
import { createMessages } from './messages';
import type { createInbox } from '../week1/inbox';
import type { InteriorEntrance } from '../interiors/doors';
import type { MissionProgress } from '../missions/progress';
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
  type RideKind,
  toggleHints,
  UI_KEYS,
} from './controls';
import {
  createMenu,
  keyCaps,
  type MenuOptions,
  type MenuSettings,
  type MenuState,
  type MenuTab,
  STATS_KEY,
} from './menu';
import { icon, type IconName } from './icons';
import { type GoalVerb, MENU_BUTTON_ICON, TURN_ICONS, VERB_ICONS } from './iconSlots';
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
  /** Interaction hint above the goal on the lower right, e.g. "E: ride scooter". */
  prompt?: string | null;
  /**
   * Active objective; replaces the nearest place in the goal chip. x, z: where it is. With a
   * route: `next` is the next manoeuvre ("Left in 80 m", its kind in `nextKind`), `aim` a point on
   * the route ahead that the needle points at, and distanceM the route length left.
   */
  objective?: {
    text: string;
    distanceM: number;
    x?: number;
    z?: number;
    next?: string | null;
    nextKind?: string | null;
    aim?: GroundPoint | null;
    /** What the player does there: the icon before the goal line. */
    verb?: GoalVerb;
  } | null;
  /** Horizontal view direction of the camera (unit vector); turns the compass needle. */
  heading?: GroundPoint | null;
  /** False while First Light waits for its week: no Tab key hint. Default true. */
  antennas?: boolean;
  /** What the player rides; the kick has no boost and no trailer. Default 'scooter'. */
  vehicleKind?: RideKind;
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
  enterInterior(entrance: InteriorEntrance): boolean;
  closeMenu(): void;
  /** True while the menu is open: the game stands still. */
  readonly menuOpen: boolean;
  readonly menu: MenuState;
  dispose(): void;
}

/** Optional behaviour of the HUD. */
export interface HudOptions {
  /** The weeks over the game's one quest log; there is no second instance. */
  missionProgress: MissionProgress;
  inbox?: ReturnType<typeof createInbox>;
  messagesBlocked?: () => boolean;
  onOuting?: MenuOptions['onOuting'];
  /** Called on the clock key (N): move the time of day on by one hour. */
  onSkipHour?: () => void;
  /** True while the menu must stay closed: intro, minigame, lock-in, hidden HUD. */
  menuBlocked?: () => boolean;
  /** What the Settings page controls (quality, sound). */
  settings?: Omit<MenuSettings, 'stats' | 'setStats'>;
  /** Show FPS and altitude from the start (?debug=1); default: the remembered switch. */
  stats?: boolean;
  /** The Games tab's "guided first run again" (the antenna game). */
  onGuide?: MenuOptions['onGuide'];
  /** Games tab: the week a gated game opens in, else null. */
  opensIn?: MenuOptions['opensIn'];
}

/** Keys the HUD listens to. */
export const HUD_KEYS = {
  details: UI_KEYS.hints,
  detailsLabel: UI_KEYS.hintsLabel,
  skipHour: UI_KEYS.skipHour,
} as const;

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
  /** Next manoeuvre of the route, e.g. "Left in 80 m", and its kind; null without a route. */
  next: string | null;
  nextKind: string | null;
  /** Icon before the goal line, from the objective's verb; null for none (a nearby place). */
  verbIcon: IconName | null;
}

/** Icon of a manoeuvre kind in the goal chip: a turn arrow, the U-turn, straight on or arrive. */
export function manoeuvreIcon(kind: string | null): IconName {
  if (kind === null) return TURN_ICONS.straight;
  if (kind === 'arrive') return TURN_ICONS.arrive;
  if (kind === 'u-turn') return TURN_ICONS.uTurn;
  return kind.endsWith('left') ? TURN_ICONS.left : TURN_ICONS.right;
}

/** The goal chip: the active objective, otherwise the nearest place; null without either. */
export function goalChip(
  state: Pick<HudState, 'objective'>,
  nearest: { location: WorldLocation; distance: number } | null,
): GoalChip | null {
  const objective = state.objective;
  if (objective) {
    const hasTarget = typeof objective.x === 'number' && typeof objective.z === 'number';
    const target = hasTarget ? { x: objective.x as number, z: objective.z as number } : null;
    return {
      label: 'Goal',
      text: objective.text,
      distance: Number.isFinite(objective.distanceM) ? formatDistance(objective.distanceM) : null,
      // With a route the needle follows the streets, not the crow.
      target: objective.aim ?? target,
      next: objective.next ?? null,
      nextKind: objective.next ? (objective.nextKind ?? null) : null,
      verbIcon: objective.verb ? VERB_ICONS[objective.verb] : null,
    };
  }
  if (!nearest) return null;
  return {
    label: 'Nearby',
    text: `${nearest.location.nr} · ${nearest.location.name}`,
    distance: formatDistance(nearest.distance),
    target: { x: nearest.location.x, z: nearest.location.z },
    next: null,
    nextKind: null,
    verbIcon: null,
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

function updateText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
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
  options: HudOptions,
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

  const goal = el('div', 'hud-panel hud-goal', bottom);
  const compass = el('div', 'hud-compass', goal);
  // The needle points up; the chip turns it towards the goal.
  const needle = icon('goal');
  compass.append(needle);
  const goalBody = el('div', '', goal);
  const goalLabel = el('div', 'hud-goal-label', goalBody);
  const goalLine = el('div', 'hud-goal-text', goalBody);
  // The verb icon spot before the goal line; empty for a goal without a verb.
  const goalVerb = el('span', 'hud-goal-verb', goalLine);
  goalVerb.hidden = true;
  let shownVerb: IconName | null = null;
  const goalText = el('span', '', goalLine);
  const goalDistance = el('span', 'hud-goal-distance', goalLine);
  // The next manoeuvre of the route: "Left in 80 m" with a turn icon.
  const goalNext = el('div', 'hud-goal-next', goalBody);
  goalNext.hidden = true;
  let shownNextKind: string | null | undefined;
  const speed = el('div', 'hud-panel hud-speed', topLeft);
  speed.append(icon('speed', { lead: true }));
  const speedValue = el('span', '', speed);
  el('small', '', speed).textContent = 'km/h';
  speed.hidden = true;
  const stats = el('div', 'hud-panel hud-stats', topLeft);
  stats.append(icon('readout', { size: 's', lead: true }));
  const statsText = el('span', '', stats);

  const menuButton = el('button', 'hud-panel hud-menu-button', topRight);
  menuButton.type = 'button';
  menuButton.title = `SicherPhone (${UI_KEYS.menuLabel})`;
  menuButton.setAttribute('aria-label', 'Open phone');
  menuButton.append(icon(MENU_BUTTON_ICON, { size: 'l' }));
  const unread = el('span', 'hud-unread', menuButton);
  const preview = el('button', 'hud-panel hud-message', container);
  preview.type = 'button';
  preview.setAttribute('aria-live', 'polite');
  unread.hidden = preview.hidden = true;
  const sender = el('strong', '', preview);
  const excerpt = el('span', '', preview);
  const inbox = options.inbox;
  const messages = inbox && createMessages(inbox);
  let previewUntil = 0;
  const hints = el('div', 'hud-panel hud-hints', topRight);

  const prompt = el('div', 'hud-panel hud-prompt', bottom);
  prompt.hidden = true;

  const attribution = el('button', 'hud-panel hud-attrib', topRight);
  attribution.type = 'button';
  topRight.insertBefore(attribution, hints);
  attribution.textContent = 'ⓘ';
  attribution.title = 'Credits and data sources';
  attribution.setAttribute('aria-label', attribution.title);

  let statsShown = options.stats ?? readStored(STATS_KEY) === '1';
  stats.hidden = !statsShown;
  const blocked = (): boolean => options.menuBlocked?.() === true;
  let mapPosition = { x: 0, z: 0 };
  const menu = createMenu(container, {
    progress: options.missionProgress,
    messages,
    onToggle: () => { preview.hidden = true; },
    onOuting: options.onOuting,
    hasVenue: nr => data.locations.some(place => place.nr === nr),
    map: createPhoneMap(data, () => mapPosition),
    onGuide: options.onGuide,
    opensIn: options.opensIn,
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
  function canRead(): boolean {
    return !!inbox && !menu.state.open && !blocked() && !options.messagesBlocked?.();
  }
  function readMessages(): void {
    if (canRead()) menu.dispatch({ type: 'show', tab: 'messages' });
  }
  preview.addEventListener('click', readMessages);
  function updateMail(now: number): void {
    if (!inbox) return;
    const count = inbox.unread();
    unread.hidden = !count;
    updateText(unread, String(count));
    const incoming = inbox.preview();
    if (!incoming || !canRead() || now < quietUntil) {
      preview.hidden = true;
      previewUntil = 0;
      return;
    }
    if (!previewUntil || excerpt.textContent !== incoming.text) {
      sender.textContent = incoming.from + '   ·   J to read';
      excerpt.textContent = incoming.text;
      previewUntil = now + 4700;
    }
    preview.hidden = now >= previewUntil;
    if (preview.hidden) inbox.dismiss();
  }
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
  let shownAntennas: boolean | null = null;
  let shownKind: RideKind | null = null;
  let quietUntil = 0;
  let clock: HintClock = { mode: 'auto', untilMs: performance.now() + HINTS_SHOW_S * 1000 };

  function drawHints(riding: boolean, antennas: boolean, kind: RideKind): void {
    shownKind = kind;
    hints.replaceChildren(
      ...keyHints(riding, antennas, kind).map((hint) => {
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
    } else if (event.code === UI_KEYS.messages) {
      if (menu.state.open && menu.state.tab === 'messages') menu.dispatch({ type: 'close' });
      else readMessages();
    } else if (event.code === UI_KEYS.map) {
      if (!menu.state.open && blocked()) return;
      event.preventDefault();
      menu.dispatch(menu.state.open && menu.state.tab === 'map'
        ? { type: 'close' } : { type: 'show', tab: 'map' });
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
      mapPosition = state;
      const text = state.prompt ?? '';
      if (text !== shownPrompt) {
        shownPrompt = text;
        drawPrompt(text);
      }
      const now = performance.now();
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return;
      lastUpdate = now;
      updateMail(now);

      const riding = typeof state.vehicleKmh === 'number';
      // The hints start their time when the HUD first shows (after the intro), and get a
      // second showing whenever the way of moving changes.
      if (container.style.visibility === 'hidden') clock = reshowHints(clock, now, HINTS_SHOW_S);
      const antennas = state.antennas ?? true;
      const kind = state.vehicleKind ?? 'scooter';
      if (riding !== shownRiding) {
        if (shownRiding !== null) clock = reshowHints(clock, now);
        shownRiding = riding;
        shownAntennas = antennas;
        drawHints(riding, antennas, kind);
      } else if (antennas !== shownAntennas) {
        // First Light opened: the Tab hint joins the line, shown once more.
        clock = reshowHints(clock, now);
        shownAntennas = antennas;
        drawHints(riding, antennas, kind);
      } else if (kind !== shownKind) {
        drawHints(riding, antennas, kind);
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
        updateText(goalLabel, chip.label);
        updateText(goalText, chip.text);
        if (chip.verbIcon !== shownVerb) {
          shownVerb = chip.verbIcon;
          goalVerb.replaceChildren(...(shownVerb ? [icon(shownVerb, { size: 's', lead: true })] : []));
          goalVerb.hidden = shownVerb === null;
        }
        updateText(goalDistance, chip.distance ?? '');
        goalNext.hidden = chip.next === null;
        if (chip.next !== null) {
          if (chip.nextKind !== shownNextKind) {
            shownNextKind = chip.nextKind;
            goalNext.replaceChildren(icon(manoeuvreIcon(chip.nextKind), { size: 's', lead: true }),
              el('span', ''));
          }
          updateText(goalNext.lastElementChild!, chip.next);
        }
        const degrees =
          chip.target && state.heading ? needleDeg(state, chip.target, state.heading) : 0;
        needle.style.transform = `rotate(${degrees.toFixed(1)}deg)`;
      }
      speed.hidden = !riding;
      if (riding) updateText(speedValue, String(Math.round(state.vehicleKmh as number)));
      if (statsShown) updateText(statsText, statsLine(state));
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
    enterInterior(entrance): boolean {
      if (blocked() || menu.state.open) return false;
      menu.enterInterior(entrance);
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
