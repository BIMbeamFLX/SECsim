/**
 * What the quest log adds to the bottom of the phone's Settings page. So far the "New game"
 * row: one button, then a question, then the store moves the save into a backup and reloads.
 */
import { icon } from '../ui/icons';
import { LOGBOOK } from './logbook.data';
import type { QuestStore } from './store';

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
  name.prepend(icon('resume', { lead: true }));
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
