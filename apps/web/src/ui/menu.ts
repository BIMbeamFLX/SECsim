/**
 * The pause menu over the play screen: Controls, Settings, Credits and data sources. Esc or
 * the menu button opens it; the island stands still while it is open.
 */
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';
import { createPlayerPortrait } from './playerPortrait';
import { FLX } from '../npc/flx.data';
import { createLevada } from '../minigames/levada';
import { replaySession } from '../util/gameStorage';
import { createMissions } from '../missions/page';
import type { InteriorEntrance } from '../interiors/doors';
import type { MissionProgress } from '../missions/progress';
import { type CheatsHost, cheatsSection, newGameRow } from '../quests/cheats-view';
import './menu.css';
import { readStored, writeStored } from '../collectibles/store';
import { isQuality, type Quality } from '../config';
import { controlGroups, UI_KEYS } from './controls';
import { createCreditsBody, linkedText } from './credits';
import { howtoBody, howtoNeeded, openHowtoCard, readHowto, writeHowto } from './howto';
import { HOWTO, HOWTO_IDS, HOWTO_UI, type HowtoId } from './howto.data';
import { resetHowto, setHowtoOn } from './howto-state';
import { icon, type IconName } from './icons';
import { MENU_ROW_ICONS } from './iconSlots';
import { phoneAppIcon, type PhoneAppId } from './phoneAppIcons';
import { KEY_ICONS, keyCaps } from './keycaps';

/** Pages of the menu. */
export type MenuTab = 'avatar' | 'home' | PhoneAppId;

/** Whether the menu is open and which page it shows. */
export interface MenuState {
  open: boolean;
  tab: MenuTab;
}

/** What the player can do to the menu from the keyboard and the HUD. */
export type MenuAction =
  | { type: 'toggle' }
  | { type: 'close' }
  | { type: 'show'; tab: MenuTab }
  /** The credits key: open on Credits, or close if Credits already shows. */
  | { type: 'credits' };

export const MENU_TABS: readonly { id: PhoneAppId; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'messages', label: 'Messages' },
  { id: 'missions', label: 'Logbook' },
  { id: 'controls', label: 'Controls' },
  { id: 'games', label: 'Games' },
  { id: 'settings', label: 'Settings' },
  { id: 'credits', label: 'Credits & data sources' },
];

/** True for the name of a menu page. */
export function isMenuTab(value: unknown): value is MenuTab {
  return value === 'avatar' || value === 'home' || MENU_TABS.some((tab) => tab.id === value);
}

/** Esc pockets the phone from any app and brings it back on its launcher. */
export function menuReducer(state: MenuState, action: MenuAction): MenuState {
  switch (action.type) {
    case 'toggle':
      return state.open ? { ...state, open: false } : { open: true, tab: 'home' };
    case 'close':
      return { ...state, open: false };
    case 'show':
      return { open: true, tab: action.tab };
    case 'credits':
      return state.open && state.tab === 'credits'
        ? { ...state, open: false }
        : { open: true, tab: 'credits' };
    default:
      return state;
  }
}

/** Storage keys of the settings. */
/** The tier chosen in the menu, or 'auto'. */
export const QUALITY_KEY = 'secsim.quality.v2';
/**
 * The tier chosen before the automatic quality existed. Low and High there were deliberate
 * choices and still count; Medium was the old default (picked only to undo another choice),
 * so it hands over to Auto.
 */
export const LEGACY_QUALITY_KEY = 'secsim.quality.v1';
/** The tier the automatic quality settled on, so the next start begins there. */
export const AUTO_TIER_KEY = 'secsim.quality.auto.v1';
export const STATS_KEY = 'secsim.hud.stats.v1';

/** The quality tier the player chose in the menu; null for Auto, none or unreadable. */
export function storedQuality(read: (key: string) => string | null = readStored): Quality | null {
  const value = read(QUALITY_KEY);
  if (value !== null) return isQuality(value) ? value : null;
  const legacy = read(LEGACY_QUALITY_KEY);
  return legacy === 'low' || legacy === 'high' ? legacy : null;
}

/** What the automatic quality last settled on, as "gpu class:tier"; null if nothing is stored. */
export function storedAutoTier(read: (key: string) => string | null = readStored): string | null {
  return read(AUTO_TIER_KEY);
}

/** Remember what the automatic quality settled on, as "gpu class:tier". */
export function storeAutoTier(value: string): void {
  writeStored(AUTO_TIER_KEY, value);
}

/** What the Settings page reads and changes; a missing entry hides its row. */
export interface MenuSettings {
  quality?: () => Quality;
  setQuality?: (quality: Quality) => Promise<void>;
  /** True while the game picks tier and resolution itself; a missing entry hides "Auto". */
  autoQuality?: () => boolean;
  setAutoQuality?: (on: boolean) => void;
  sfxMuted?: () => boolean;
  setSfxMuted?: (muted: boolean) => void;
  /** The theme: on or off and its volume 0..1; a missing entry hides both rows. */
  music?: () => { on: boolean; volume: number };
  setMusic?: (value: { on: boolean; volume: number }) => void;
  /** FLX600's quips ("FLX, no."); a missing entry hides the row. */
  flxMuted?: () => boolean;
  setFlxMuted?: (muted: boolean) => void;
  /** The route line on the road ahead (the chevron stays either way). */
  routeLine?: () => boolean;
  setRouteLine?: (on: boolean) => void;
  stats: () => boolean;
  setStats: (shown: boolean) => void;
}

/** How to build the menu. */
export interface MenuOptions {
  progress: MissionProgress;
  /** Start an outing in the world. The logbook offers none; the Cheats section does. */
  onOuting?: (kind: import('../missions/bayOutings').BayOuting) => void;
  /** True if the world has the place with this location number (a Demo Day's venue). */
  hasVenue(nr: number): boolean;
  map: { page: HTMLElement; refresh(): void };
  messages?: { page: HTMLElement; show(): void; unread(): number };
  /** Address of credits.json. */
  creditsUrl: string;
  /** The complete attribution line of the map data. */
  attribution: string;
  settings: MenuSettings;
  /** Called after the menu opened or closed. */
  onToggle?: (open: boolean) => void;
  /** Start a game's guided first run again (Games tab); a missing entry hides the button. */
  onGuide?: (id: HowtoId) => void;
  /** The week a game opens in while it still waits for it, else null (quests/gates.ts). */
  opensIn?: (id: HowtoId) => number | null;
}

/** The menu of the running game. */
export interface Menu {
  readonly state: MenuState;
  enterInterior(entrance: InteriorEntrance): void;
  dispatch(action: MenuAction): void;
  dispose(): void;
}

const QUALITY_LABELS: readonly { id: Quality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export { KEY_ICONS, keyCaps };

function button(label: string, className = 'ui-button', lead?: IconName): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  if (lead) node.prepend(icon(lead, { lead: true }));
  return node;
}

function controlsPage(): HTMLElement {
  const page = el('div', 'menu-page menu-groups');
  for (const group of controlGroups()) {
    const section = el('section', '');
    const heading = el('h3', '', group.heading);
    heading.prepend(icon(group.icon, { lead: true }));
    section.append(heading);
    const list = el('dl', 'menu-keys');
    for (const hint of group.hints) {
      const keys = el('dt', '');
      keys.append(...keyCaps(hint.keys));
      list.append(keys, el('dd', '', hint.label));
    }
    section.append(list);
    page.append(section);
  }
  return page;
}

/**
 * Games page: every game with its how-to card to read again (a row opens it inline), the
 * switch for the cards and "Show all again". Reading a card here never marks it seen.
 */
function gamesPage(
  container: HTMLElement,
  onGuide?: (id: HowtoId) => void,
  opensIn?: (id: HowtoId) => number | null,
): { page: HTMLElement; refresh: () => void } {
  const page = el('div', 'menu-page');
  page.append(el('p', 'menu-row-note', HOWTO_UI.gamesLead));
  const list = el('div', 'games-list');
  const levada = createLevada((replay) => {
    if (replay || howtoNeeded('levada')) openHowtoCard('levada', { container, reopen: replay });
  });
  // The levada row gets the same icon and place line as the other rows.
  const levadaRow = levada.querySelector('summary');
  levadaRow?.prepend(icon(HOWTO.levada.icon));
  levadaRow?.append(el('span', 'games-where', HOWTO.levada.where));
  list.append(levada);
  const stops = new Map<HTMLDetailsElement, () => void>();
  /** The "Opens in week n" tags, redrawn whenever the tab opens. */
  const waits = new Map<HowtoId, HTMLElement>();
  const drawWaits = (): void => {
    for (const [id, tag] of waits) {
      const n = opensIn?.(id) ?? null;
      tag.hidden = n === null;
      tag.textContent = n === null ? '' : HOWTO_UI.opensIn.replace('{n}', String(n));
    }
  };
  for (const id of HOWTO_IDS) {
    if (id === 'levada') continue;
    const entry = HOWTO[id];
    const item = el('details', 'games-item');
    item.dataset.game = id;
    const summary = el('summary', '');
    summary.append(icon(entry.icon), el('span', 'games-name', entry.title));
    if (!entry.wired) summary.append(el('span', 'games-soon', HOWTO_UI.soon));
    if (opensIn) {
      const tag = el('span', 'games-soon');
      tag.hidden = true;
      waits.set(id, tag);
      summary.append(tag);
    }
    summary.append(el('span', 'games-where', entry.where));
    item.append(summary);
    item.addEventListener('toggle', () => {
      stops.get(item)?.();
      stops.delete(item);
      item.querySelector('.howto-body')?.remove();
      item.querySelector('.games-extra')?.remove();
      if (!item.open) return;
      const { element, stop } = howtoBody(id);
      item.append(element);
      stops.set(item, stop);
      if (id === 'mesh' && onGuide && (opensIn?.(id) ?? null) === null) {
        const extra = el('div', 'games-extra');
        const again = button(HOWTO_UI.replay, 'ui-button', 'resume');
        again.addEventListener('click', () => onGuide(id));
        extra.append(again);
        item.append(extra);
      }
    });
    list.append(item);
  }
  page.append(list);
  const cards = onOff(
    () => !readHowto().off,
    (on) => writeHowto(setHowtoOn(readHowto(), on)),
  );
  page.append(settingRow(MENU_ROW_ICONS.howtoCards, HOWTO_UI.cardsRow, HOWTO_UI.cardsNote, cards.control));
  const resetNote = el('div', 'menu-row-note', HOWTO_UI.resetNote);
  const reset = button(HOWTO_UI.reset);
  reset.addEventListener('click', () => {
    writeHowto(resetHowto());
    resetNote.textContent = HOWTO_UI.resetDone;
    cards.refresh();
  });
  const row = settingRow(MENU_ROW_ICONS.showCardsAgain, HOWTO_UI.resetRow, '', reset);
  row.querySelector('.menu-row-note')?.replaceWith(resetNote);
  page.append(row);
  return {
    page,
    refresh: () => {
      drawWaits();
      cards.refresh();
      resetNote.textContent = HOWTO_UI.resetNote;
    },
  };
}

function settingRow(
  lead: IconName,
  name: string,
  note: string,
  control: HTMLElement,
): HTMLElement {
  const row = el('div', 'menu-row');
  const text = el('div', 'menu-row-text');
  const title = el('div', 'menu-row-name', name);
  title.prepend(icon(lead, { lead: true }));
  text.append(title, el('div', 'menu-row-note', note));
  row.append(text, control);
  return row;
}

/** Two buttons, On and Off; returns the control and a function that redraws it. */
function onOff(
  read: () => boolean,
  write: (on: boolean) => void,
): { control: HTMLElement; refresh: () => void } {
  const control = el('div', 'menu-choice');
  const on = button('On');
  const off = button('Off');
  const refresh = (): void => {
    on.setAttribute('aria-pressed', String(read()));
    off.setAttribute('aria-pressed', String(!read()));
  };
  on.addEventListener('click', () => {
    write(true);
    refresh();
  });
  off.addEventListener('click', () => {
    write(false);
    refresh();
  });
  control.append(on, off);
  return { control, refresh };
}

/** A volume slider 0..100 %; returns the control and a function that redraws it. */
function volumeSlider(
  read: () => number,
  write: (volume: number) => void,
): { control: HTMLElement; refresh: () => void } {
  const control = el('label', 'menu-slider');
  const input = el('input', '');
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.step = '5';
  input.setAttribute('aria-label', 'Music volume');
  const value = el('span', 'menu-slider-value');
  const refresh = (): void => {
    const percent = Math.round(read() * 100);
    input.value = String(percent);
    value.textContent = `${percent} %`;
  };
  input.addEventListener('input', () => {
    write(Number(input.value) / 100);
    refresh();
  });
  control.append(input, value);
  refresh();
  return { control, refresh };
}

function settingsPage(
  settings: MenuSettings,
  quests: MissionProgress['quests'],
  cheatsHost: CheatsHost,
): { page: HTMLElement; refresh: () => void } {
  const page = el('div', 'menu-page');
  const refreshers: (() => void)[] = [];
  const { quality, setQuality, sfxMuted, setSfxMuted } = settings;

  if (quality && setQuality) {
    const { autoQuality, setAutoQuality } = settings;
    const isAuto = (): boolean => autoQuality?.() === true;
    const control = el('div', 'menu-choice');
    const buttons = QUALITY_LABELS.map(({ id, label }) => ({ id, label, node: button(label) }));
    const auto = autoQuality && setAutoQuality ? button('Auto') : null;
    let busy = false;
    const refresh = (): void => {
      if (auto) {
        auto.setAttribute('aria-pressed', String(isAuto()));
        auto.disabled = busy;
        const tier = QUALITY_LABELS.find(({ id }) => id === quality())?.label ?? '';
        auto.textContent = isAuto() ? `Auto (${tier})` : 'Auto';
      }
      for (const { id, label, node } of buttons) {
        node.setAttribute('aria-pressed', String(!isAuto() && id === quality()));
        node.disabled = busy;
        if (!busy) node.textContent = label;
      }
    };
    if (auto && setAutoQuality) {
      auto.addEventListener('click', () => {
        if (busy || isAuto()) return;
        setAutoQuality(true);
        writeStored(QUALITY_KEY, 'auto');
        refresh();
      });
      control.append(auto);
    }
    for (const entry of buttons) {
      entry.node.addEventListener('click', () => {
        if (busy || (!isAuto() && entry.id === quality())) return;
        busy = true;
        refresh();
        entry.node.textContent = 'Switching ...';
        void setQuality(entry.id)
          .then(() => writeStored(QUALITY_KEY, entry.id))
          .catch(() => undefined)
          .finally(() => {
            busy = false;
            refresh();
          });
      });
      control.append(entry.node);
    }
    refreshers.push(refresh);
    page.append(
      settingRow(
        'quality',
        'Graphics quality',
        auto
          ? 'Auto holds 60 frames per second by itself. Low for laptops and phones, ' +
            'High for a strong graphics card. Switching takes a moment.'
          : 'Low for laptops and phones, High for a strong graphics card. Switching takes a moment.',
        control,
      ),
    );
  }
  if (sfxMuted && setSfxMuted) {
    const sound = onOff(
      () => !sfxMuted(),
      (on) => setSfxMuted(!on),
    );
    refreshers.push(sound.refresh);
    page.append(
      settingRow(
        MENU_ROW_ICONS.soundEffects,
        'Sound effects',
        'The tock of the table tennis ball.',
        sound.control,
      ),
    );
  }
  const { music, setMusic } = settings;
  if (music && setMusic) {
    const toggle = onOff(
      () => music().on,
      (on) => setMusic({ ...music(), on }),
    );
    refreshers.push(toggle.refresh);
    page.append(
      settingRow(
        MENU_ROW_ICONS.music,
        'Music',
        'The theme, WEBFIVEFOURTHREETWOONE by Zazawowow: under this menu and on the scooter ' +
          'radio. On foot the island plays its own sound.',
        toggle.control,
      ),
    );
    const slider = volumeSlider(
      () => music().volume,
      (volume) => setMusic({ ...music(), volume }),
    );
    refreshers.push(slider.refresh);
    page.append(
      settingRow(MENU_ROW_ICONS.musicVolume, 'Music volume', 'Sound effects keep their own level.', slider.control),
    );
  }
  const { flxMuted, setFlxMuted } = settings;
  if (flxMuted && setFlxMuted) {
    // On means "FLX, no." is said: he is muted.
    const flx = onOff(flxMuted, setFlxMuted);
    refreshers.push(flx.refresh);
    page.append(settingRow(MENU_ROW_ICONS.flxMuted, FLX.mute.label, FLX.mute.hint, flx.control));
  }
  const { routeLine, setRouteLine } = settings;
  if (routeLine && setRouteLine) {
    const route = onOff(routeLine, setRouteLine);
    refreshers.push(route.refresh);
    page.append(
      settingRow(
        MENU_ROW_ICONS.routeLine,
        'Route line',
        'Arrows on the road ahead towards the goal. The floating arrow stays.',
        route.control,
      ),
    );
  }
  const stats = onOff(settings.stats, settings.setStats);
  refreshers.push(stats.refresh);
  page.append(
    settingRow(
      'readout',
      'Performance readout',
      'Frames per second and altitude, top left.',
      stats.control,
    ),
  );
  // Starting over or skipping weeks from a replay would leave its selected mission.
  if (replaySession) return { page, refresh: () => refreshers.forEach((refresh) => refresh()) };
  const newGame = newGameRow(quests);
  refreshers.push(newGame.refresh);
  page.append(newGame.row);
  // Null outside a dev build or VITE_CHEATS=1 (buildFlags.ts): testers never jump weeks.
  const cheats = cheatsSection(quests, cheatsHost);
  if (cheats) {
    refreshers.push(cheats.refresh);
    page.append(cheats.section);
  }
  return { page, refresh: () => refreshers.forEach((refresh) => refresh()) };
}

/** SicherPhone pictures below the asset base (art2d.ts): the bezel and the launcher wallpaper. */
export const PHONE_ART = {
  frame: 'ui-phone-frame',
  wallpaper: 'ui-phone-wallpaper',
} as const satisfies Record<string, Art2dKey>;

/** The GrapheneOS phone of week 4 (ORDERS-b4.md B2): the same geometry, so the same 9-slice. */
export const GRAPHENE_ART = {
  frame: 'phone-graphene-frame',
  wallpaper: 'phone-graphene-wallpaper',
} as const satisfies Record<string, Art2dKey>;

/**
 * Put a phone's pictures on the panel once they load: a CSS variable plus a class that switches
 * each on (menu.css), `--phone-frame` and `phone-frame-art` for the SicherPhone, `--graphene-frame`
 * and `graphene-frame-art` for the GrapheneOS phone. Until then, and when one fails, the panel
 * keeps its CSS case and paper.
 */
function usePhoneArt(panel: HTMLElement, art: typeof PHONE_ART | typeof GRAPHENE_ART,
  prefix: 'phone' | 'graphene'): void {
  for (const [name, key] of Object.entries(art)) {
    void withArt2d(key, (url) => {
      panel.style.setProperty(`--${prefix}-${name}`, cssUrl(url));
      panel.classList.add(`${prefix}-${name}-art`);
    });
  }
}

/** Create the menu inside container (the HUD); it starts closed, on Controls. */
export function createMenu(container: HTMLElement, options: MenuOptions): Menu {
  const root = el('div', 'menu-root');
  root.hidden = true;
  const panel = el('div', 'menu-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'SicherPhone');
  usePhoneArt(panel, PHONE_ART, 'phone');
  /** The GrapheneOS pictures are asked for once the replacement phone has arrived. */
  let grapheneAsked = false;

  const head = el('div', 'menu-head');
  const paused = el('span', 'menu-sub', 'Paused');
  paused.prepend(icon('pause', { size: 's', lead: true }));
  const portrait = createPlayerPortrait(() => dispatch({ type: 'show', tab: 'avatar' }));
  head.append(el('h2', 'menu-title', 'SicherPhone'), portrait.button, paused);

  const tabs = el('div', 'menu-tabs');
  tabs.setAttribute('aria-label', 'Phone apps');
  const body = el('div', 'menu-body');

  const games = gamesPage(container, options.onGuide, options.opensIn);
  const missions = createMissions(options.progress, options.hasVenue, () => refreshPhone());
  /** The Logbook app as the host of what a cheat opens: shown first, then the game or visit. */
  const openMissions = (): void => dispatch({ type: 'show', tab: 'missions' });
  const { onOuting } = options;
  const settings = settingsPage(options.settings, options.progress.quests, {
    play(week) {
      openMissions();
      missions.play(week - 1, true);
    },
    visit(week, outdoors) {
      openMissions();
      missions.visit(week - 1, outdoors);
    },
    cards() {
      openMissions();
      missions.cardTable();
    },
    outing: onOuting && ((kind) => {
      dispatch({ type: 'close' });
      onOuting(kind);
    }),
    changed: () => refreshPhone(),
  });
  const credits = createCreditsBody(options.creditsUrl);
  const creditsPage = el('div', 'menu-page');
  const attribution = el('p', 'menu-attribution');
  attribution.append(...linkedText(options.attribution));
  creditsPage.append(el('h3', '', 'Map data attribution'), attribution, credits.element);
  const pages: Record<MenuTab, HTMLElement> = {
    home: tabs,
    avatar: portrait.page,
    map: options.map.page,
    messages: options.messages?.page ?? el('div', 'menu-page', 'No messages yet.'),
    missions: missions.page,
    controls: controlsPage(),
    games: games.page,
    settings: settings.page,
    credits: creditsPage,
  };
  const badge = el('span', 'phone-app-badge');
  badge.setAttribute('role', 'img');
  MENU_TABS.forEach(({ id, label }) => {
    const node = button(label, 'menu-tab');
    node.insertAdjacentHTML('afterbegin', phoneAppIcon(id));
    if (id === 'messages') node.append(badge);
    node.dataset.tab = id;
    // Touch browsers may defer :active until the synthetic click, after the app opens.
    node.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse') node.toggleAttribute('data-pressed', true);
    });
    node.addEventListener('lostpointercapture', () => node.removeAttribute('data-pressed'));
    node.addEventListener('click', () => dispatch({ type: 'show', tab: id }));
    tabs.append(node);
    pages[id].dataset.page = id;
    body.append(pages[id]);
  });

  const foot = el('div', 'menu-foot');
  const home = button('Apps', 'ui-button', MENU_ROW_ICONS.apps);
  home.addEventListener('click', () => dispatch({ type: 'show', tab: 'home' }));
  const resume = button(`Put away (${UI_KEYS.menuLabel})`, 'ui-button is-primary', 'resume');
  resume.addEventListener('click', () => dispatch({ type: 'close' }));
  foot.append(home, resume);

  body.prepend(tabs, portrait.page);
  panel.append(head, body, foot);
  root.append(panel);
  container.append(root);
  // A click on the dimmed island closes the menu; clicks inside the panel stay there.
  root.addEventListener('pointerdown', (event) => {
    if (event.target === root) dispatch({ type: 'close' });
  });

  let state: MenuState = { open: false, tab: 'home' };
  function refreshPhone() {
    const replacement = options.progress.hasReplacementPhone;
    const name = replacement ? 'GrapheneOS' : 'SicherPhone';
    panel.dataset.phone = replacement ? 'graphene' : 'sicher';
    if (replacement && !grapheneAsked) {
      grapheneAsked = true;
      usePhoneArt(panel, GRAPHENE_ART, 'graphene');
    }
    panel.setAttribute('aria-label', name);
    const title = head.querySelector('h2');
    if (title) title.textContent = name;
  }

  function render(): void {
    refreshPhone();
    if (!state.open || state.tab !== 'missions') missions.hide();
    root.hidden = !state.open;
    tabs.hidden = state.tab !== 'home';
    portrait.button.hidden = state.tab !== 'home';
    portrait.page.hidden = state.tab !== 'avatar';
    if (state.open && state.tab === 'avatar') portrait.show();
    home.hidden = state.tab === 'home';
    for (const { id } of MENU_TABS) {
      pages[id].hidden = id !== state.tab;
    }
    // Opening a conversation can mark messages read. Refresh the count after show().
    if (state.open && state.tab === 'messages') options.messages?.show();
    const unread = options.messages?.unread() ?? 0;
    badge.hidden = unread <= 0;
    badge.textContent = unread > 0 ? String(unread) : '';
    badge.setAttribute('aria-label', `${unread} unread`);
    if (!state.open) return;
    if (state.tab === 'missions') missions.arrive();
    if (state.tab === 'map') options.map.refresh();
    if (state.tab === 'credits') credits.load();
    if (state.tab === 'settings') settings.refresh();
    if (state.tab === 'games') games.refresh();
  }

  function dispatch(action: MenuAction): void {
    const next = menuReducer(state, action);
    if (next.open === state.open && next.tab === state.tab) return;
    const toggled = next.open !== state.open;
    const turned = next.tab !== state.tab;
    state = next;
    render();
    if (turned) body.scrollTop = 0;
    if (state.open && (turned || toggled)) {
      const page = pages[state.tab];
      const target = state.tab === 'avatar'
        ? page.querySelector<HTMLInputElement>('input:checked') ?? page.querySelector('input')
        : page.querySelector<HTMLElement>('button, select, summary, a[href]');
      (target ?? home).focus({ preventScroll: true });
    }
    if (!toggled) return;
    if (state.open) {
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) {
      // Do not leave the focus on a hidden button: Space would press it again.
      document.activeElement.blur();
    }
    options.onToggle?.(state.open);
  }
  render();

  return {
    get state(): MenuState {
      return state;
    },
    enterInterior(entrance) {
      dispatch({type: 'show', tab: 'missions'});
      missions.enter(entrance, () => dispatch({type: 'close'}));
    },
    dispatch,
    dispose(): void {
      missions.hide();
      root.remove();
    },
  };
}
