/**
 * The zine viewer: the gate's zine (z0 to z6) and its back cover, the field guide, readable
 * again after the intro (INTRO.md section 7, learning is optional). A click or the right arrow
 * turns, the left arrow goes back, Esc or the button closes. While it is open it takes the
 * arrow keys, so the game does not walk. Opened through __secsim.intro.zine() until the game
 * has a phone or notebook for it.
 */
import './viewer.css';
import { lineText } from '../script/text';
import { createFieldGuide } from '../scenes/office/pages';
import { createZinePage, ZINE_PAGES } from './pages';

/** An open viewer. */
export interface ZineViewer {
  readonly root: HTMLElement;
  /** Index of the page on show, 0 is the cover. */
  readonly index: number;
  /** Turn by one page (-1 back); clamps at the ends. */
  turn(direction: 1 | -1): void;
  close(): void;
}

let open: ZineViewer | null = null;

/** Open the viewer (or bring back the open one); null without a DOM. */
export function openZineViewer(container?: HTMLElement): ZineViewer | null {
  if (typeof document === 'undefined') return null;
  if (open) return open;
  const parent = container ?? document.body;
  const root = document.createElement('div');
  root.className = 'zv';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', lineText('zine.z0.title'));
  const sheet = document.createElement('div');
  sheet.className = 'zv-sheet';
  root.append(sheet);
  const pages: HTMLElement[] = ZINE_PAGES.map((id) => {
    const page = createZinePage(id);
    page.update(null);
    return page.element;
  });
  const guide = createFieldGuide(() => undefined);
  const back = document.createElement('div');
  back.className = 'zv-back';
  back.append(guide.back);
  pages.push(back);
  const bar = document.createElement('div');
  bar.className = 'zv-bar';
  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'zv-button';
  prev.textContent = lineText('ui.zine.prev');
  prev.setAttribute('aria-label', lineText('ui.zine.prev.label'));
  const count = document.createElement('span');
  count.className = 'zv-count';
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'zv-button';
  next.textContent = lineText('ui.zine.next');
  next.setAttribute('aria-label', lineText('ui.zine.next.label'));
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'zv-button zv-close';
  close.textContent = lineText('ui.zine.close');
  bar.append(prev, count, next, close);
  root.append(bar);
  parent.append(root);
  let index = 0;

  function show(): void {
    sheet.replaceChildren(pages[index]);
    count.textContent = `${index + 1} / ${pages.length}`;
    prev.disabled = index === 0;
    next.disabled = index === pages.length - 1;
  }

  function onKey(event: KeyboardEvent): void {
    if (event.code === 'ArrowRight' || event.code === 'ArrowLeft' || event.code === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (event.code === 'Escape') viewer.close();
      else viewer.turn(event.code === 'ArrowRight' ? 1 : -1);
    }
  }

  const viewer: ZineViewer = {
    root,
    get index(): number {
      return index;
    },
    turn(direction): void {
      index = Math.min(Math.max(index + direction, 0), pages.length - 1);
      show();
    },
    close(): void {
      window.removeEventListener('keydown', onKey, true);
      root.remove();
      open = null;
    },
  };
  sheet.addEventListener('click', () => viewer.turn(1));
  prev.addEventListener('click', () => viewer.turn(-1));
  next.addEventListener('click', () => viewer.turn(1));
  close.addEventListener('click', () => viewer.close());
  window.addEventListener('keydown', onKey, true);
  show();
  open = viewer;
  return viewer;
}
