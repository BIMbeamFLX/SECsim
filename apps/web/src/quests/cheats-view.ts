/**
 * What the quest log adds to the bottom of the phone's Settings page: the "New game" row (one
 * button, then a question, then the store moves the save into a backup and reloads) and the
 * Cheats section (cheats.ts is its pure model), closed until a tester opens it.
 */
import { cheatsEnabled } from '../buildFlags';
import type { BayOuting } from '../missions/bayOutings';
import { icon } from '../ui/icons';
import { CHEAT_ICON, MENU_ROW_ICONS } from '../ui/iconSlots';
import { type CheatExtra, type CheatsModel, type CheatWeek, cheatsModel } from './cheats';
import { LOGBOOK } from './logbook.data';
import type { QuestStore } from './store';
import './cheats.css';

/** A button in the menu's style. */
function button(label: string, primary = false): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = primary ? 'ui-button is-primary' : 'ui-button';
  node.textContent = label;
  return node;
}

/** A div with a class and, if given, a text. */
function div(className: string, text?: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The "New game" row; refresh() puts it back to its first state (the page is shown again). */
export function newGameRow(store: Pick<QuestStore, 'newGame'>): {
  row: HTMLElement;
  refresh: () => void;
} {
  const texts = LOGBOOK.newGame;
  const row = div('menu-row');
  row.dataset.row = 'new-game';
  const name = div('menu-row-name', texts.name);
  name.prepend(icon(MENU_ROW_ICONS.newGame, { lead: true }));
  const note = div('menu-row-note', texts.note);
  note.setAttribute('aria-live', 'polite');
  const text = div('menu-row-text');
  text.append(name, note);
  const control = div('menu-choice');
  row.append(text, control);

  /** The first state: the note and one button. */
  function offer(line: string = texts.note): void {
    note.textContent = line;
    const start = button(texts.start);
    start.dataset.action = 'new-game';
    start.addEventListener('click', ask);
    control.replaceChildren(start);
  }

  /** The question; "Keep playing" has the focus, so a second Enter changes nothing. */
  function ask(): void {
    note.textContent = texts.confirm;
    const yes = button(texts.start, true);
    yes.dataset.action = 'new-game-confirm';
    const no = button(texts.keep);
    no.dataset.action = 'new-game-keep';
    yes.addEventListener('click', () => {
      // On success the page reloads; false means the backup could not be written.
      if (!store.newGame()) offer(texts.failed);
    });
    no.addEventListener('click', () => {
      offer();
      control.querySelector('button')?.focus({ preventScroll: true });
    });
    control.replaceChildren(yes, no);
    no.focus({ preventScroll: true });
  }

  offer();
  return { row, refresh: () => offer() };
}

/** What the Cheats section asks of the phone; weeks count from 1. */
export interface CheatsHost {
  /** Show the Logbook app and run the phone game of a week as a cheat. */
  play(week: number): void;
  /** Show the Logbook app on the rooms (or, outdoors, the island scenes) of a week. */
  visit(week: number, outdoors: boolean): void;
  /** Show the Logbook app on the card table of the harbour bar. */
  cards(): void;
  /** Put the phone away and start an outing in the world; missing where the world has none. */
  outing?: ((kind: BayOuting) => void) | undefined;
  /** Runs after a cheat has changed the log. */
  changed?: () => void;
}

/** A button of the model: its label and whether it can be pressed. */
type Item = { label: string; disabled: boolean };

/**
 * The Cheats section over the quest log; refresh() redraws labels and locks from the log (the
 * page is shown again, or a cheat has changed it). Null when the build has no cheats
 * (buildFlags.ts: a dev build or VITE_CHEATS=1 only).
 */
export function cheatsSection(
  store: Pick<QuestStore, 'state' | 'cheatFinishQuest' | 'cheatJumpToWeek'>,
  host: CheatsHost,
  enabled: boolean = cheatsEnabled(),
): { section: HTMLElement; refresh: () => void } | null {
  if (!enabled) return null;
  const texts = LOGBOOK.cheats;
  const section = document.createElement('details');
  section.className = 'cheats';
  section.dataset.section = 'cheats';
  const summary = document.createElement('summary');
  // The parrot marks cheats here and a cheated week in the logbook: one bird for both.
  summary.append(icon(CHEAT_ICON, { lead: true }), texts.heading);
  const now = document.createElement('p');
  now.className = 'cheats-now';
  now.setAttribute('aria-live', 'polite');
  section.append(summary, div('menu-row-note', texts.note), now);

  const model = (): CheatsModel => cheatsModel(store.state, host.outing !== undefined);
  const redraws: ((next: CheatsModel) => void)[] = [];
  /** Redraw every button; a button that was just locked hands the focus to the heading. */
  function refresh(): void {
    const next = model();
    now.textContent = next.current === null
      ? texts.ended
      : texts.now.replace('{line}', () => next.current ?? '');
    for (const redraw of redraws) redraw(next);
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement && focused.disabled && section.contains(focused)) {
      summary.focus({ preventScroll: true });
    }
  }
  /** A group of buttons under a name; `pick` reads the group from a model, `act` presses one. */
  function group<T extends Item>(
    id: string,
    name: string | null,
    pick: (from: CheatsModel) => readonly T[],
    key: (item: T) => string,
    act: (item: T) => void,
  ): void {
    const box = div('cheats-group');
    box.dataset.cheat = id;
    if (name !== null) box.append(div('cheats-name', name));
    const row = div('cheats-buttons');
    pick(model()).forEach((first, index) => {
      const node = button(first.label);
      node.dataset.item = key(first);
      node.addEventListener('click', () => {
        const item = pick(model())[index];
        if (item && !item.disabled) act(item);
      });
      redraws.push((next) => {
        const item = pick(next)[index];
        node.textContent = item?.label ?? '';
        node.disabled = item?.disabled ?? true;
      });
      row.append(node);
    });
    box.append(row);
    section.append(box);
  }
  /** A cheat that changes the log: apply it, then show what the log says now. */
  function log(change: () => void): void {
    change();
    host.changed?.();
    refresh();
  }
  /** A group with one button per week. */
  function weeks(
    id: string,
    name: string,
    pick: (from: CheatsModel) => readonly CheatWeek[],
    act: (week: number) => void,
  ): void {
    group<CheatWeek>(id, name, pick, (item) => String(item.week), (item) => act(item.week));
  }

  group<Item>('finish', null, (from) => [from.finish], () => 'finish', () =>
    log(() => store.cheatFinishQuest()),
  );
  weeks('jump', texts.jump, (from) => from.jump, (week) =>
    log(() => store.cheatJumpToWeek(week)),
  );
  weeks('game', texts.game, (from) => from.games, (week) => host.play(week));
  weeks('rooms', texts.rooms, (from) => from.rooms, (week) => host.visit(week, false));
  weeks('scenes', texts.scenes, (from) => from.scenes, (week) => host.visit(week, true));
  group<CheatExtra>('outings', texts.outings, (from) => from.extras, (item) => item.id, (item) => {
    if (item.id === 'cards') host.cards();
    else host.outing?.(item.id);
  });
  refresh();
  return { section, refresh };
}
