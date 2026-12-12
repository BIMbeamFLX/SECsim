/** The writer's desk and the technical views share one queue, recovery system and router. */
import './cde.css';
import './views/screenplay.css';
import { fontFaceCss } from '../fonts';
import {
  GAME, clearPending, exportPending, loadIndex, onChange, pending, queueWarning, type Change,
} from './api';
import { clear, h } from './dom';
import { reviewControls } from './review';
import { DESK, TOOLS, href, parseRoute, type ViewName } from './router';

type Dispose = void | (() => void);
type View = { render(root: HTMLElement, args: string[]): Dispose };

const VIEWS: Record<ViewName, () => Promise<View>> = {
  characters: () => import('./views/characters'),
  dialogue: async () => ({ render: (await import('./views/screenplay')).renderDialogue }),
  open: () => import('./views/open'),
  map: () => import('./views/map'),
  missions: () => import('./views/missions'),
  npcs: () => import('./views/npcs'),
  assets: () => import('./views/assets'),
  lore: () => import('./views/lore'),
  media: () => import('./views/media'),
  structure: () => import('./views/structure'),
  screenplay: () => import('./views/screenplay'),
};

const LABELS: Record<ViewName, string> = {
  characters: 'Characters',
  dialogue: 'Dialogue',
  open: 'Review board',
  map: 'Map',
  missions: 'Missions',
  npcs: 'Cast & models',
  assets: 'Assets',
  lore: 'All text',
  media: 'Media',
  structure: 'Structure',
  screenplay: 'Story',
};

const app = document.getElementById('cde') ?? document.body.appendChild(h('div', { id: 'cde' }));
app.classList.add('cde');
const header = h('header', { class: 'cde-header' });
const tabs = h('nav', { class: 'cde-tabs', 'aria-label': 'Writing' });
const viewRoot = h('main', { class: 'cde-view' });
const warning = h('div', { class: 'cde-warn', role: 'alert', hidden: true });
const details = h('details', { class: 'cde-tools' });
const menuLabel = h('summary', { text: 'Details' });
app.replaceChildren(header, warning, viewRoot);
let lastScene = '01';

let dispose: Dispose;
let renderSeq = 0;
let deferred = false;

function installFonts(): void {
  const style = document.createElement('style');
  style.dataset.cdeFonts = '';
  style.textContent = fontFaceCss(GAME);
  document.head.append(style);
}

// Keep the buttons mounted. An inline editor queues on blur, before the header click.
const badge = h('a', {
  class: 'cde-changes', href: href('open', 'pending'),
  title: 'Review local proposals and see how to submit a pull request',
  onclick: () => document.getElementById('cde-open-pending')?.scrollIntoView(),
});
const download = h('button', {
  class: 'cde-btn cde-btn--small', type: 'button', text: 'Export JSON',
  title: 'Download cde-changes.json for your local feature branch',
  onclick: exportPending,
});
const discard = h('button', {
  class: 'cde-btn cde-btn--small', type: 'button', text: 'Clear queue',
  onclick: () => {
    if (!window.confirm(`Drop ${pending().length} pending change(s) from this browser?`)) return;
    try {
      clearPending();
    } catch (error) {
      window.alert((error as Error).message);
    }
  },
});

function installHeader(): void {
  const menu = h('div', { class: 'cde-menu' },
    h('a', { href: `${GAME}?theme=local`, target: '_blank', rel: 'noopener', text: 'Play game ↗' }),
    ...TOOLS.map(name => h('a', { href: href(name), text: LABELS[name] })),
    h('hr'),
    h('button', { type: 'button', text: 'Reload', onclick: reload }),
    download, discard);
  details.append(menuLabel, menu);
  menu.addEventListener('click', () => { details.open = false; });
  document.addEventListener('click', e => {
    if (!details.contains(e.target as Node)) details.open = false;
  });
  header.replaceChildren(
    h('a', { class: 'cde-brand', href: href('screenplay'), 'aria-label': 'SECsim home' },
      h('span', { class: 'cde-clock', 'aria-hidden': 'true' }), 'SECsim'),
    tabs, details, h('div', { class: 'cde-actions' }, badge, reviewControls()));
}

function renderHeader(): void {
  const count = pending().length;
  badge.hidden = !count;
  badge.textContent = count === 1 ? '1 change' : `${count} changes`;
  discard.disabled = download.disabled = !count;
  warning.textContent = queueWarning();
  warning.hidden = !warning.textContent;
}

function renderTabs(current: ViewName, args: string[]): void {
  if (current === 'screenplay' || current === 'dialogue') lastScene = args[0] || '01';
  const advanced = TOOLS.some(name => name === current);
  menuLabel.textContent = advanced ? LABELS[current] : 'Details';
  menuLabel.classList.toggle('is-active', advanced);
  details.open = false;
  app.classList.toggle('is-writing', !advanced);
  tabs.replaceChildren(...DESK.map(name => h('a', {
    class: 'cde-tab', href: name === 'characters' ? href(name) : href(name, lastScene),
    'aria-current': name === current ? 'page' : null, text: LABELS[name],
  })));
}

/** Is the user typing (any input, textarea, select or editable element on the page)? */
function typing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
}

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing()) return;
  if (app.querySelector('dialog[open]')) return;
  if (details.open && e.key === 'Escape') {
    details.open = false;
    menuLabel.focus();
    return;
  }
  const n = Number(e.key);
  if (!Number.isInteger(n) || n < 1 || n > DESK.length) return;
  e.preventDefault();
  tabs.querySelectorAll('a')[n - 1]?.click();
}

function focusInView(): boolean {
  const el = document.activeElement;
  return !!el && viewRoot.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

function showError(message: string): void {
  clear(viewRoot);
  viewRoot.append(h('div', { class: 'cde-card cde-error' },
    h('strong', { text: 'Could not load the CDE index. ' }), message, ' ',
    h('button', { class: 'cde-btn', type: 'button', text: 'Retry', onclick: () => reload() })));
}

async function renderView(): Promise<void> {
  const seq = ++renderSeq;
  deferred = false;
  const { view, args } = parseRoute(location.hash);
  renderTabs(view, args);
  let mod: View;
  try {
    mod = await VIEWS[view]();
  } catch (error) {
    if (seq === renderSeq) showError(`View ${view}: ${(error as Error).message}`);
    return;
  }
  if (seq !== renderSeq) return;
  if (typeof dispose === 'function') dispose();
  dispose = undefined;
  clear(viewRoot);
  try {
    dispose = mod.render(viewRoot, args);
  } catch (error) {
    console.error(error);
    const text = `View ${view} failed: ${error}`;
    viewRoot.append(h('div', { class: 'cde-card cde-error', text }));
  }
}

/** Re-render after an index change, or once focus leaves the view's inputs. */
function renderWhenIdle(change?: Change): void {
  renderHeader();
  // The inline editor updates its own line. Replacing the tabs or list on blur eats the next click.
  if (change?.type === 'string' && viewRoot.querySelector('.sc-dialogue')) return;
  if (focusInView()) deferred = true;
  else void renderView();
}

function flushDeferred(): void {
  if (deferred && !focusInView()) void renderView();
}

async function reload(): Promise<void> {
  try {
    await loadIndex();
  } catch (error) {
    showError((error as Error).message);
  }
}

installFonts();
installHeader();
window.addEventListener('beforeunload', (event) => {
  if (!queueWarning() || !pending().length) return;
  event.preventDefault();
  event.returnValue = true;
});
viewRoot.addEventListener('focusout', () => setTimeout(flushDeferred, 0));
// A focused element that a widget removes fires no focusout in every browser.
setInterval(flushDeferred, 500);
window.addEventListener('hashchange', () => void renderView());
window.addEventListener('keydown', onKey);
onChange(renderWhenIdle);
if (!location.hash) history.replaceState(null, '', href('screenplay', '01'));
void reload();
