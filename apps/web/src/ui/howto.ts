/**
 * The how-to-play card every game shows before its first play, in the HUD style: one sentence
 * goal, three numbered steps with key caps, one tiny animated picture of the idea. Enter, Space,
 * E or a click on "Got it" plays on; K ("Skip, OG") turns every card off; Esc closes. While a
 * card is open it owns the keyboard: its listener is registered when this module loads, before
 * any game's, so no game sees a key meant for the card. The menu's Games tab builds the same
 * body with howtoBody(). Texts: howto.data.ts. State: howto-state.ts.
 *
 * Also the coach panel of a guided first run (mesh/tutorial.ts): one line, who says it, the
 * keys of the step, and the step count.
 */
import './howto.css';
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';
import { readStored, writeStored } from '../collectibles/store';
import { diagramSvg } from './howto-diagrams';
import { HOWTO, HOWTO_UI, type HowtoId, GUIDE_UI } from './howto.data';
import {
  closeHowto,
  type HowtoChoice,
  type HowtoState,
  HOWTO_KEY,
  howtoEnabled,
  needsHowto,
  parseHowto,
} from './howto-state';
import { icon } from './icons';
import { LOOK_ICON } from './iconSlots';
import { keyCaps } from './keycaps';
import { hudSlot } from './slots';

/** Seconds of one loop of a card's picture. */
export const DIAGRAM_LOOP_S = 4.8;

/**
 * The painted still under a card's loop (batch 2 and First Light from batch 3, 480x224, the
 * loop's 240x112 shape). The loop and its labels stay on top; bench has no still yet and keeps
 * the plain panel.
 */
export const HOWTO_ART: Readonly<Partial<Record<HowtoId, Art2dKey>>> = {
  levada: 'howto-levada',
  pingpong: 'howto-pingpong',
  lockin: 'howto-lockin',
  decline: 'howto-decline',
  seal: 'howto-seal',
  catch: 'howto-catch',
  convince: 'howto-convince',
  mesh: 'howto-firstlight',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The stored state; a fresh player where storage is missing. */
export function readHowto(): HowtoState {
  return parseHowto(readStored(HOWTO_KEY));
}

/** Store the state. */
export function writeHowto(state: HowtoState): void {
  writeStored(HOWTO_KEY, JSON.stringify(state));
}

/** True if the card of a wired game should show before this play (cards on, not seen). */
export function howtoNeeded(id: HowtoId, search?: string): boolean {
  const query = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  return HOWTO[id].wired && howtoEnabled(query) && needsHowto(readHowto(), id);
}

/**
 * Play the loop of a picture: parts with data-at turn on at their second, moves restart each
 * loop. Returns a function that stops it. Reduced motion: everything on, nothing moves.
 */
export function playDiagram(svg: Element): () => void {
  const parts = [...svg.querySelectorAll<SVGElement>('[data-at]')];
  const on = (part: SVGElement, value: boolean): void => {
    part.classList.toggle('is-on', value);
  };
  if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
    for (const part of parts) on(part, true);
    svg.classList.add('is-still');
    return () => undefined;
  }
  let start = performance.now();
  let frame = 0;
  let stopped = false;
  const restart = (): void => {
    svg.classList.remove('is-run');
    void (svg as SVGSVGElement).getBoundingClientRect();
    svg.classList.add('is-run');
  };
  restart();
  const tick = (now: number): void => {
    if (stopped) return;
    let t = (now - start) / 1000;
    if (t >= DIAGRAM_LOOP_S) {
      start = now;
      t = 0;
      for (const part of parts) on(part, false);
      restart();
    }
    for (const part of parts) {
      const at = Number(part.dataset.at);
      if (t >= at && !part.classList.contains('is-on')) on(part, true);
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}

/** The body of a card: where, goal, three steps, the picture and its idea. */
export function howtoBody(id: HowtoId): { element: HTMLElement; stop: () => void } {
  const entry = HOWTO[id];
  const body = el('div', 'howto-body');
  body.dataset.howto = id;
  el('p', 'howto-goal', body, entry.goal);
  const row = el('div', 'howto-row', body);
  const steps = el('ol', 'howto-steps', row);
  entry.steps.forEach((step, index) => {
    const item = el('li', '', steps);
    el('span', 'howto-n', item, String(index + 1));
    const keys = el('span', 'howto-keys', item);
    if (step.keys.length > 0) keys.append(...keyCaps(step.keys));
    else keys.append(icon(LOOK_ICON, { size: 's' }));
    el('span', 'howto-text', item, step.text);
  });
  const figure = el('figure', 'howto-figure', row);
  const stage = el('div', 'howto-stage', figure);
  stage.innerHTML = diagramSvg(id, entry.diagram);
  el('figcaption', '', figure, entry.idea);
  const still = HOWTO_ART[id];
  if (still) {
    // Under the loop once loaded; without it the stage keeps the panel's plain ground.
    void withArt2d(still, (url) => {
      stage.style.setProperty('--howto-art', cssUrl(url));
      stage.classList.add('has-art');
    });
  }
  const svg = figure.querySelector('svg');
  const stop = svg ? playDiagram(svg) : () => undefined;
  return { element: body, stop };
}

/** How to open a card. */
export interface HowtoOpenOptions {
  /** Element the card goes into (the HUD, or the intro's overlay). */
  container: HTMLElement;
  /** In the intro: the card says the film waits. */
  intro?: boolean;
  /** Reopened from the menu: no Skip button, closing changes nothing. */
  reopen?: boolean;
  /** Called once when the card closes, with how. */
  onClose?(choice: HowtoChoice): void;
}

interface OpenCard {
  id: HowtoId;
  root: HTMLElement;
  stop: () => void;
  options: HowtoOpenOptions;
}

let current: OpenCard | null = null;

/** True while a how-to card is open (it owns the keys). */
export function howtoOpen(): boolean {
  return current !== null;
}

/** Id of the open card, or null. */
export function openHowtoId(): HowtoId | null {
  return current?.id ?? null;
}

/** Close the open card with a choice; it is stored as seen (unless reopened from the menu). */
export function closeHowtoCard(choice: HowtoChoice = 'close'): void {
  const card = current;
  if (!card) return;
  current = null;
  card.stop();
  card.root.remove();
  if (!card.options.reopen) writeHowto(closeHowto(readHowto(), card.id, choice));
  card.options.onClose?.(choice);
}

/** Open the card of a game; false if another card is open. */
export function openHowtoCard(id: HowtoId, options: HowtoOpenOptions): boolean {
  if (current) return false;
  if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
  const entry = HOWTO[id];
  const root = el('div', 'howto-root');
  root.dataset.howto = id;
  const panel = el('div', 'hud-panel howto-card', root);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `${HOWTO_UI.kicker}: ${entry.title}`);
  const head = el('div', 'howto-head', panel);
  head.append(icon(entry.icon, { size: 'l' }));
  const titles = el('div', '', head);
  el('div', 'howto-kicker', titles, `${HOWTO_UI.kicker} · ${entry.where}`);
  el('h2', 'howto-title', titles, entry.title);
  const { element, stop } = howtoBody(id);
  panel.append(element);
  const foot = el('div', 'howto-foot', panel);
  const note = el('span', 'howto-note', foot, options.reopen ? '' : HOWTO_UI.skipNote);
  if (options.intro && !options.reopen) el('span', 'howto-note-film', note, HOWTO_UI.paused);
  const buttons = el('div', 'howto-buttons', foot);
  if (!options.reopen) {
    const skip = el('button', 'ui-button howto-skip', buttons);
    skip.type = 'button';
    skip.append(...keyCaps(['K']), ` ${HOWTO_UI.skip}`);
    skip.addEventListener('click', () => closeHowtoCard('skip'));
  }
  const play = el('button', 'ui-button is-primary howto-play', buttons);
  play.type = 'button';
  play.append(...keyCaps(['Enter']), ` ${options.reopen ? HOWTO_UI.close : HOWTO_UI.play}`);
  play.addEventListener('click', () => closeHowtoCard('play'));
  // Clicks stay on the card: nothing under it reacts.
  root.addEventListener('pointerdown', (event) => event.stopPropagation());
  options.container.append(root);
  current = { id, root, stop, options };
  return true;
}

/**
 * Before the first play of a game: open its card and run `then` when it closes, or run it at
 * once if no card is due. Returns true if a card opened.
 */
export function howtoGate(
  id: HowtoId,
  container: HTMLElement,
  then: (choice: HowtoChoice | null) => void,
  extra: Omit<HowtoOpenOptions, 'container' | 'onClose'> = {},
): boolean {
  if (!howtoNeeded(id) || current) {
    then(null);
    return false;
  }
  return openHowtoCard(id, { ...extra, container, onClose: then });
}

/** Keys of the intro that close its card and then still reach the film: skip, hold to skip, next. */
export const INTRO_PASS_KEYS: readonly string[] = ['Escape', 'Space', 'KeyN'];

function onKeyDown(event: KeyboardEvent): void {
  if (!current || event.ctrlKey || event.metaKey || event.altKey) return;
  const code = event.code;
  // In the intro, Esc (skip), Space (hold to skip) and N (next chapter) close the card and go on
  // to the film, so skipping takes one key, as the Controls tab says.
  const passes = current.options.intro === true && INTRO_PASS_KEYS.includes(code);
  // Otherwise the card owns the keyboard: no game, no intro, no menu sees this key.
  if (!passes) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  if (event.repeat) return;
  if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || code === 'KeyE' || (passes && code === 'KeyN')) {
    closeHowtoCard('play');
  } else if (code === 'KeyK' && !current.options.reopen) {
    closeHowtoCard('skip');
  } else if (code === 'Escape') {
    closeHowtoCard('close');
  }
}

// Key-ups pass: a key held when the card opened must not stay held in the game.
if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown, true);

// --- coach of a guided first run ---------------------------------------------------------

/** What the coach panel shows. */
export interface CoachModel {
  who: string;
  text: string;
  keys: readonly string[];
  step: number;
  total: number;
  /** An extra line under the main one (a correction), or null. */
  note: string | null;
  /** A read-only step: Enter moves on. */
  next: boolean;
}

/** The coach panel in the HUD's top slot. */
export interface Coach {
  show(model: CoachModel | null): void;
  /** A short last line that fades by itself. */
  farewell(text: string): void;
  update(dt: number): void;
  readonly text: string | null;
  dispose(): void;
}

/** Build the coach panel inside the game's HUD container. */
export function createCoach(container: HTMLElement): Coach {
  const top = hudSlot(container, 'top');
  const panel = el('div', 'hud-panel howto-coach', top);
  panel.hidden = true;
  let key = '';
  let shown: string | null = null;
  let byeS = 0;

  function draw(model: CoachModel): void {
    panel.replaceChildren();
    const head = el('div', 'howto-coach-head', panel);
    el('span', 'howto-coach-who', head, model.who);
    el('span', 'howto-coach-step', head, `${GUIDE_UI.kicker} · ${GUIDE_UI.step.replace('{n}', String(model.step)).replace('{total}', String(model.total))}`);
    const line = el('div', 'howto-coach-line', panel);
    if (model.keys.length > 0) {
      const caps = el('span', 'howto-coach-keys', line);
      caps.append(...keyCaps(model.keys));
    }
    el('span', '', line, model.text);
    if (model.note) el('div', 'howto-coach-note', panel, model.note);
    const foot = el('div', 'howto-coach-foot', panel);
    if (model.next) el('span', '', foot, GUIDE_UI.next);
    el('span', '', foot, GUIDE_UI.skip);
  }

  return {
    show(model): void {
      if (!model) {
        if (byeS <= 0 && !panel.hidden) panel.hidden = true;
        key = '';
        shown = byeS > 0 ? shown : null;
        return;
      }
      byeS = 0;
      const next = JSON.stringify(model);
      if (next !== key) {
        key = next;
        draw(model);
        panel.classList.remove('is-bump');
        void panel.offsetWidth;
        panel.classList.add('is-bump');
      }
      shown = model.text;
      if (panel.hidden) panel.hidden = false;
    },
    farewell(text): void {
      panel.replaceChildren();
      el('div', 'howto-coach-line', panel, text);
      panel.hidden = false;
      key = '';
      shown = text;
      byeS = 4;
    },
    update(dt): void {
      if (byeS <= 0) return;
      byeS -= dt;
      if (byeS <= 0) {
        panel.hidden = true;
        shown = null;
      }
    },
    get text(): string | null {
      return panel.hidden ? null : shown;
    },
    dispose(): void {
      panel.remove();
    },
  };
}
