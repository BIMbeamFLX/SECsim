/**
 * Shell of the CDE page: header, tabs, hash router. Contract for view authors:
 *
 * - One view per file `views/<name>.ts` (names in router.ts VIEW_NAMES), loaded on demand:
 *     export function render(root: HTMLElement, args: string[]): void | (() => void)
 *   `root` is empty and owned by the view; `args` are the decoded hash parts after the view
 *   name ('#/npcs/gigi' -> ['gigi']). Return a dispose function when the view holds WebGL
 *   contexts, timers or global listeners; main calls it before the next render.
 * - main re-renders the current view on every hashchange and after every index change
 *   (api.onChange). After an index change it waits while an input, textarea or select in the
 *   view has focus, so typing is never cut off. Keep UI state (selection, filters, scroll)
 *   in module variables so a re-render restores it.
 * - The shell wraps `root` in a `.cde-panel` titled `~/secsim/<view>/<args> $`; views add
 *   their own `.cde-panel`s inside. Keys 1-9 switch tabs while no input has focus.
 * - Each view imports only its own stylesheet `./<name>.css`; shared classes and tokens are
 *   listed at the top of cde.css: use them, do not invent new colours or panel looks.
 * - Link between views with router.ts (`go`, `href`), never by importing main.
 * - Data: api.ts (index, submit), sources.ts (game data, people), widgets.ts (edit, board).
 */
import './cde.css';
import { fontFaceCss } from '../fonts';
import {
  GAME, clearPending, exportPending, getIndex, loadIndex, onChange, pending, queueWarning,
} from './api';
import { clear, h } from './dom';
import { reviewControls } from './review';
import { VIEW_NAMES, href, parseRoute, type ViewName } from './router';

type Dispose = void | (() => void);
type View = { render(root: HTMLElement, args: string[]): Dispose };

const VIEWS: Record<ViewName, () => Promise<View>> = {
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
  open: 'Open',
  map: 'Map',
  missions: 'Missions',
  npcs: 'NPCs',
  assets: 'Assets',
  lore: 'Lore',
  media: 'Media',
  structure: 'Structure',
  screenplay: 'Screenplay',
};

const app = document.getElementById('cde') ?? document.body.appendChild(h('div', { id: 'cde' }));
app.classList.add('cde');
const header = h('header', { class: 'cde-header' });
const tabs = h('nav', { class: 'cde-tabs', 'aria-label': 'Views' });
const viewTitle = h('div', { class: 'cde-panel__title' });
const viewRoot = h('main', { class: 'cde-view' });
const status = h('footer', { class: 'cde-status' });
const warning = h('div', { class: 'cde-warn', role: 'alert', hidden: true });
app.replaceChildren(
  header,
  warning,
  tabs,
  h('section', { class: 'cde-panel cde-shell' }, viewTitle, viewRoot),
  status,
);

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
  class: 'cde-badge', href: href('open', 'pending'),
  title: 'Review local proposals and see how to submit a pull request',
  onclick: () => document.getElementById('cde-open-pending')?.scrollIntoView(),
});
const download = h('button', {
  class: 'cde-btn cde-btn--small', type: 'button', text: 'Export',
  title: 'Download cde-changes.json for your local feature branch',
  onclick: exportPending,
});
const discard = h('button', {
  class: 'cde-btn cde-btn--small', type: 'button', text: 'Clear',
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
  header.replaceChildren(
    h('h1', { class: 'cde-title' },
      h('span', { class: 'cde-title__mark', text: 'SECsim' }),
      h('span', { class: 'cde-title__slash', text: '//' }),
      'CDE',
      h('span', { class: 'cde-cursor', 'aria-hidden': 'true' })),
    h('span', {
      class: 'cde-muted cde-header-sub', text: 'sovereign engineering cohort · dev console',
    }),
    h('span', { class: 'cde-header-gap' }),
    h('span', { class: 'cde-pending' }, badge, download, discard),
    reviewControls(),
    h('button', {
      class: 'cde-btn', type: 'button', text: 'Reload', title: 'Rebuild the index',
      onclick: () => reload(),
    }),
    h('a', { class: 'cde-btn', href: `${GAME}?theme=local`, target: '_blank', text: 'Game' }),
  );
}

function renderHeader(): void {
  const count = pending().length;
  badge.textContent = `${count} pending`;
  badge.classList.toggle('cde-badge--warn', count > 0);
  discard.disabled = download.disabled = !count;
  warning.textContent = queueWarning();
  warning.hidden = !warning.textContent;
  renderStatus();
}

function renderStatus(): void {
  const index = getIndex();
  const count = pending().length;
  const time = new Date(index.generatedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} `
    + `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;
  status.replaceChildren(
    h('span', { class: 'cde-status__seg cde-status__branch', title: 'Branch' },
      index.git.branch || '(no git)'),
    h('span', { class: 'cde-status__seg cde-status__head', title: 'Head', text: index.git.head }),
    h('span', { class: 'cde-status__gap' }),
    h('span', { class: 'cde-status__seg', title: index.generatedAt, text: `idx ${stamp}` }),
    h('span', { class: 'cde-status__seg', text: 'GitHub pull requests only' }),
    h('span', {
      class: count ? 'cde-status__seg cde-status__warn' : 'cde-status__seg',
      text: `${count} pending`,
    }),
  );
}

function renderTabs(current: ViewName): void {
  tabs.replaceChildren(...VIEW_NAMES.map((name, i) => h('a', {
    class: name === current ? 'cde-tab cde-tab--active' : 'cde-tab',
    href: href(name),
    title: `${LABELS[name]} (key ${i + 1})`,
    'aria-current': name === current ? 'page' : null,
  }, h('span', { class: 'cde-tab__key', text: `[${i + 1}]` }), ` ${LABELS[name]}`)));
}

/** Is the user typing (any input, textarea, select or editable element on the page)? */
function typing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
}

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing()) return;
  if (app.querySelector('dialog[open]')) return;
  const n = Number(e.key);
  if (!Number.isInteger(n) || n < 1 || n > VIEW_NAMES.length) return;
  e.preventDefault();
  location.hash = href(VIEW_NAMES[n - 1]);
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
  renderTabs(view);
  viewTitle.textContent = `~/secsim/${[view, ...args].join('/')} $`;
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
function renderWhenIdle(): void {
  renderHeader();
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
if (!location.hash) history.replaceState(null, '', href('open'));
void reload();
