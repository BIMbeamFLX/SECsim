/**
 * CDE view 'lore': every lore string, the lore data files and the documents.
 * Routes: #/lore, #/lore/file/<path>, #/lore/doc/<path>/<line|heading?>, #/lore/search/<query>.
 * Strings are edited in place (widgets.editable); docs/**\/*.md can be proposed as whole documents.
 */
import './lore.css';
import {
  fileText, getIndex, pending, submit, textHash, type CdeIndex, type DocInfo, type LoreFile,
  type LoreString,
} from '../api';
import { fmtInt, h } from '../dom';
import { dropDraft, readDraft, writeDraft } from '../recovery';
import { href } from '../router';
import { speakerSlug, voicePath } from '../story';
import { boardBadge, boardPanel, editable, sourceLink, voiceMark } from '../widgets';
import { headingSlug, renderMarkdown, resolvePath } from './lore-markdown';

type Route =
  | { kind: 'home' }
  | { kind: 'file'; path: string; line: number | null }
  | { kind: 'doc'; path: string; at: string }
  | { kind: 'search'; query: string };

// UI state that survives a re-render.
let query = '';
let fileFilter = '';
let docFilter = '';
const speakerFilter = new Map<string, string>();
const saving = new Set<string>();
function docDraft(path: string) {
  const draft = readDraft<{ base: string; value: string }>('doc:' + path);
  if (draft && typeof draft.base === 'string' && typeof draft.value === 'string') return draft;
}
/** Doc path -> base hash of the text the edit started from. */
const editing = new Map<string, string>();
const saveErrors = new Map<string, string>();
const scrollMem = new Map<string, number>();
let listScroll = 0;
let lastKey = '';
let lastJump = '';
let docCache: {
  key: string;
  queue: ReturnType<typeof pending>;
  text: Promise<string>;
} | null = null;
let refill: (() => void) | null = null;

const SEARCH_LIMIT = 250;
const SHORT = 'apps/web/src/';

function parse(args: string[]): Route {
  const [head, ...rest] = args;
  if (head === 'file' && rest.length) {
    // A trailing number is a line: #/lore/file/<path>/<line>.
    const line = rest.length > 1 && /^\d+$/.test(rest[rest.length - 1])
      ? Number(rest[rest.length - 1]) : null;
    return { kind: 'file', path: (line === null ? rest : rest.slice(0, -1)).join('/'), line };
  }
  if (head === 'search') return { kind: 'search', query: rest.join('/') };
  if (head === 'doc' && rest.length) {
    const end = rest.findIndex((p) => /\.md$/i.test(p));
    const cut = end < 0 ? rest.length : end + 1;
    return { kind: 'doc', path: rest.slice(0, cut).join('/'), at: rest.slice(cut).join('/') };
  }
  return { kind: 'home' };
}

function keyOf(r: Route): string {
  if (r.kind === 'file' || r.kind === 'doc') return `${r.kind}:${r.path}`;
  return r.kind;
}

/** Hash of a lore file route. */
function fileHref(path: string): string {
  return href('lore', 'file', ...path.split('/'));
}

/** Hash of a doc route, optionally at a line. */
function docHref(path: string, line?: number): string {
  return href('lore', 'doc', ...path.split('/'), ...(line ? [String(line)] : []));
}

function short(path: string): string {
  return path.startsWith(SHORT) ? path.slice(SHORT.length) : path;
}

function isEditableDoc(path: string): boolean {
  return /^docs\/[\w./ -]+\.md$/.test(path);
}

function openCount(index: CdeIndex, prefix: string): number {
  return index.board.filter((b) => b.status === 'open' && b.ref !== undefined
    && (b.ref === prefix || b.ref.startsWith(`${prefix}#`))).length;
}

/** Voice mark of a spoken string: filled once its hash is known. */
function loreVoiceMark(index: CdeIndex, s: LoreString): HTMLElement | string {
  if (typeof s.speaker !== 'string') return '';
  const speaker = s.speaker;
  const mark = h('span', { class: 'cde-badge', text: '…' });
  void textHash(s.text).then((hash) => {
    const slug = speakerSlug(speaker);
    const voice = index.media.voice.find((v) => v.speaker === slug && v.hash === hash) ?? null;
    mark.replaceWith(voiceMark(voice, voicePath(speaker, hash)));
  });
  return mark;
}

function who(s: LoreString): HTMLElement {
  if (typeof s.speaker === 'string') {
    return h('span', { class: 'cde-lore-speaker', text: s.speaker.toUpperCase() });
  }
  return h('span', {
    class: 'cde-muted cde-mono cde-lore-ctx', text: s.ctx.trim() || '·',
    title: s.speaker === null ? `Nobody speaks it · ${s.ctx}` : s.ctx,
  });
}

// ------------------------------------------------------------------------- left pane

function fileList(index: CdeIndex, route: Route): HTMLElement {
  const box = h('div');
  const input = h('input', {
    class: 'cde-input', type: 'search', placeholder: 'filter files', value: fileFilter,
    'aria-label': 'Filter lore files',
  });
  const items = h('div', { class: 'cde-lore-items' });
  const fill = () => {
    const f = fileFilter.toLowerCase();
    const hits = index.lore.filter((l) => !f || `${l.file} ${l.doc}`.toLowerCase().includes(f));
    items.replaceChildren(...hits.map((l) => h('a', {
      class: route.kind === 'file' && route.path === l.file
        ? 'cde-list-item cde-lore-item is-selected' : 'cde-list-item cde-lore-item',
      href: fileHref(l.file), title: l.file,
    },
    h('span', { class: 'cde-lore-item__head' },
      h('span', { class: 'cde-mono cde-lore-item__path', text: short(l.file) }),
      h('span', { class: 'cde-muted cde-mono', text: fmtInt(l.strings.length) })),
    l.doc ? h('span', { class: 'cde-muted cde-lore-item__doc', text: l.doc }) : null)));
    if (!hits.length) items.append(h('div', { class: 'cde-muted', text: 'No file matches.' }));
  };
  input.addEventListener('input', () => {
    fileFilter = input.value;
    fill();
  });
  fill();
  box.append(h('h3', { text: `Lore files (${index.lore.length})` }), input, items);
  return box;
}

function docList(index: CdeIndex, route: Route): HTMLElement {
  const box = h('div');
  const input = h('input', {
    class: 'cde-input', type: 'search', placeholder: 'filter documents', value: docFilter,
    'aria-label': 'Filter documents',
  });
  const items = h('div', { class: 'cde-lore-items' });
  const fill = () => {
    const f = docFilter.toLowerCase();
    const hits = index.docs.filter((d) => !f || `${d.path} ${d.title}`.toLowerCase().includes(f));
    items.replaceChildren(...hits.map((d) => {
      const open = openCount(index, `doc:${d.path}`);
      return h('a', {
        class: route.kind === 'doc' && route.path === d.path
          ? 'cde-list-item cde-lore-item is-selected' : 'cde-list-item cde-lore-item',
        href: docHref(d.path), title: d.path,
      },
      h('span', { class: 'cde-lore-item__head' },
        h('span', { class: 'cde-lore-item__title', text: d.title }),
        open ? h('span', {
          class: 'cde-badge cde-badge--count', text: String(open), title: `${open} open`,
        }) : null),
      h('span', { class: 'cde-muted cde-mono cde-lore-item__meta' },
        `${d.path} · ${fmtInt(d.lines)} l · ${d.updated || 'uncommitted'}`));
    }));
    if (!hits.length) items.append(h('div', { class: 'cde-muted', text: 'No document matches.' }));
  };
  input.addEventListener('input', () => {
    docFilter = input.value;
    fill();
  });
  fill();
  box.append(h('h3', { text: `Documents (${index.docs.length})` }), input, items);
  return box;
}

// ------------------------------------------------------------------------ detail panes

function searchResults(index: CdeIndex, q: string): HTMLElement {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const total = index.lore.reduce((n, f) => n + f.strings.length, 0);
  if (!terms.length) {
    return h('p', { class: 'cde-muted', text: `Type to search ${fmtInt(total)} lore strings.` });
  }
  const hits: { f: LoreFile; s: LoreString }[] = [];
  for (const f of index.lore) {
    for (const s of f.strings) {
      const hay = `${s.text} ${s.speaker ?? ''}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) hits.push({ f, s });
    }
  }
  const shown = hits.slice(0, SEARCH_LIMIT);
  return h('div', null,
    h('p', { class: 'cde-muted cde-lore-count' },
      `${fmtInt(hits.length)} of ${fmtInt(total)} strings match`,
      hits.length > SEARCH_LIMIT ? ` · first ${SEARCH_LIMIT} shown` : ''),
    hits.length ? h('table', { class: 'cde-table cde-lore-table' },
      h('thead', null, h('tr', null,
        h('th', { text: 'File' }), h('th', { text: 'Line' }), h('th', { text: 'Speaker' }),
        h('th', { text: 'Text' }))),
      h('tbody', null, shown.map(({ f, s }) => h('tr', null,
        h('td', null, h('a', {
          class: 'cde-mono', href: fileHref(f.file), text: short(f.file), title: f.file,
        })),
        h('td', { class: 'cde-mono', text: String(s.line) }),
        h('td', null, who(s)),
        h('td', null, editable(f.file, s)))))) : null);
}

function fileDetail(index: CdeIndex, path: string, line: number | null): HTMLElement {
  const f = index.lore.find((l) => l.file === path);
  if (!f) return h('div', { class: 'cde-card cde-error', text: `No lore file ${path}.` });
  const speakers = [...new Set(f.strings.map((s) => s.speaker)
    .filter((s): s is string => typeof s === 'string'))].sort();
  const current = speakerFilter.get(path) ?? '';
  const select = h('select', { class: 'cde-input', 'aria-label': 'Filter by speaker' },
    h('option', { value: '', text: `all speakers (${f.strings.length})` }),
    h('option', { value: '-', text: 'nobody / unknown' }),
    speakers.map((s) => h('option', { value: s, text: s })));
  select.value = current;
  const body = h('tbody');
  const count = h('span', { class: 'cde-muted' });
  const fill = () => {
    const want = speakerFilter.get(path) ?? '';
    const rows = f.strings.filter((s) => !want
      || (want === '-' ? typeof s.speaker !== 'string' : s.speaker === want));
    count.textContent = `${rows.length} of ${f.strings.length} strings`;
    body.replaceChildren(...rows.map((s) => h('tr', {
      class: s.line === line ? 'is-selected' : '', dataset: { line: String(s.line) },
    },
      h('td', { class: 'cde-mono', text: String(s.line) }),
      h('td', null, who(s)),
      h('td', null, editable(f.file, s)),
      h('td', null, loreVoiceMark(index, s)))));
  };
  select.addEventListener('change', () => {
    speakerFilter.set(path, select.value);
    fill();
  });
  fill();
  return h('div', null,
    h('div', { class: 'cde-lore-head' },
      h('h2', { class: 'cde-mono', text: short(f.file) }), sourceLink(f.file)),
    f.doc ? h('p', { class: 'cde-prose cde-muted', text: f.doc }) : null,
    h('div', { class: 'cde-toolbar' }, h('label', { class: 'cde-muted' }, 'speaker ', select),
      count),
    h('table', { class: 'cde-table cde-lore-table' },
      h('thead', null, h('tr', null, h('th', { text: 'Line' }),
        h('th', { text: 'Speaker / context' }), h('th', { text: 'Text' }),
        h('th', { text: 'Voice' }))),
      body));
}

/** Route for a link inside a doc: another doc, a lore file, or a heading of this doc. */
function docLink(index: CdeIndex, doc: DocInfo, target: string): string {
  const [pathPart, frag = ''] = target.split('#');
  const path = pathPart ? resolvePath(doc.path, decodeURI(pathPart)) : doc.path;
  const other = index.docs.find((d) => d.path === path);
  if (other) {
    const hd = frag ? other.headings.find((x) => headingSlug(x.text) === frag) : undefined;
    return docHref(other.path, hd?.line);
  }
  if (index.lore.some((l) => l.file === path)) return fileHref(path);
  return '';
}

function scrollToLine(content: HTMLElement, line: number): void {
  let best: HTMLElement | null = null;
  for (const el of content.querySelectorAll<HTMLElement>('[data-line]')) {
    if (Number(el.dataset.line) <= line) best = el;
    else break;
  }
  if (!best) return;
  best.scrollIntoView({ block: 'start' });
  best.classList.add('cde-lore-target');
}

function docDetail(index: CdeIndex, route: { path: string; at: string }, jump: boolean,
  alive: () => boolean, onDone: () => void): HTMLElement {
  const doc = index.docs.find((d) => d.path === route.path);
  if (!doc) return h('div', { class: 'cde-card cde-error', text: `No document ${route.path}.` });
  const canPropose = isEditableDoc(doc.path);
  const draftKey = 'doc:' + doc.path;
  const key = `${doc.path}@${index.generatedAt}`;
  // A scene edit on the Screenplay tab also changes the whole Markdown document.
  if (docCache?.key !== key || docCache.queue !== pending()) {
    docCache = { key, queue: pending(), text: fileText(doc.path) };
  }
  const textPromise = docCache.text;

  const content = h('div', { class: 'cde-lore-doc cde-prose' },
    h('p', { class: 'cde-muted', text: 'loading…' }));
  const error = h('div', { class: 'cde-edit-error' });
  const actions = h('span', { class: 'cde-lore-actions' });

  const outline = h('nav', { class: 'cde-lore-outline', 'aria-label': 'Outline' },
    h('h3', { text: 'Outline' }),
    h('ol', null, doc.headings.map((x) => h('li', { class: `cde-lore-outline__l${x.level}` },
      h('a', { href: docHref(doc.path, x.line), text: x.text }),
      boardBadge(`doc:${doc.path}#${x.text}`)))),
    h('h3', { text: 'Board' }),
    boardPanel(`doc:${doc.path}`));

  const showRendered = (text: string) => {
    content.className = 'cde-lore-doc cde-prose';
    content.replaceChildren(renderMarkdown(text, { link: (t) => docLink(index, doc, t) }));
    if (!jump) return;
    const at = route.at;
    const line = /^\d+$/.test(at) ? Number(at)
      : doc.headings.find((x) => x.text === at || headingSlug(x.text) === at)?.line;
    if (line) requestAnimationFrame(() => scrollToLine(content, line));
  };

  const showEditor = (text: string, base: string) => {
    const draft = docDraft(doc.path);
    const area = h('textarea', {
      class: 'cde-input cde-lore-area', value: draft?.value ?? text, spellcheck: true,
      'aria-label': `Edit ${doc.path}`,
    });
    const status = h('span', {
      class: 'cde-muted', role: 'status', text: draft ? 'Recovered draft · unqueued' : '',
    });
    area.addEventListener('input', () => {
      writeDraft(draftKey, { base, value: area.value });
      status.textContent = 'Unqueued';
    });
    error.textContent = saveErrors.get(doc.path) ?? '';
    const save = h('button', {
      class: 'cde-btn cde-btn--primary', type: 'button', text: 'Queue document',
    });
    const cancel = h('button', { class: 'cde-btn', type: 'button', text: 'Cancel' });
    const sync = () => {
      area.readOnly = cancel.disabled = save.disabled = saving.has(doc.path);
    };
    const close = () => {
      dropDraft(draftKey);
      editing.delete(doc.path);
      saveErrors.delete(doc.path);
      docCache = null;
      if (alive()) onDone();
      else refill?.();
    };
    save.addEventListener('click', async () => {
      if (saving.has(doc.path)) return;
      saving.add(doc.path);
      sync();
      error.textContent = '';
      try {
        if (await textHash(await fileText(doc.path)) !== base) {
          throw new Error('This document changed. Copy your draft before cancelling and reopening it.');
        }
        await submit({ type: 'doc', file: doc.path, base, text: area.value });
        saving.delete(doc.path);
        close();
      } catch (err) {
        saving.delete(doc.path);
        const message = (err as Error).message;
        saveErrors.set(doc.path, message);
        error.textContent = message;
        sync();
        if (!alive()) refill?.();
      }
    });
    cancel.addEventListener('click', () => {
      if (docDraft(doc.path) && !window.confirm('Discard your unqueued document edits?')) return;
      close();
    });
    sync();
    actions.replaceChildren(status, save, cancel);
    content.className = 'cde-lore-doc cde-lore-doc--edit';
    content.replaceChildren(area);
  };

  textPromise.then((text) => {
    if (!alive()) return;
    const base = docDraft(doc.path)?.base ?? editing.get(doc.path);
    if (canPropose && base !== undefined) {
      showEditor(text, base);
      return;
    }
    showRendered(text);
    if (!canPropose) return;
    const edit = h('button', { class: 'cde-btn', type: 'button', text: 'Edit' });
    edit.addEventListener('click', () => {
      void textHash(text).then((hash) => {
        editing.set(doc.path, hash);
        if (alive()) showEditor(text, hash);
      });
    });
    actions.replaceChildren(edit);
  }, (err: unknown) => {
    const draft = docDraft(doc.path);
    if (alive() && canPropose && draft) {
      showEditor(draft.value, draft.base);
      error.textContent = 'Could not load the source. You can still copy your draft.';
      return;
    }
    if (alive()) content.replaceChildren(h('div', { class: 'cde-card cde-error',
      text: (err as Error).message }));
  });

  return h('div', null,
    h('div', { class: 'cde-lore-head' },
      h('h2', { text: doc.title }), actions),
    h('div', { class: 'cde-toolbar cde-muted cde-mono' },
      sourceLink(doc.path),
      `${fmtInt(doc.lines)} lines · `
      + (doc.updated ? `last commit ${doc.updated}` : 'uncommitted')),
    canPropose ? null : h('p', {
      class: 'cde-warn cde-lore-ro',
      text: 'Only docs/**/*.md can be queued here. Propose other files in a GitHub pull request.',
    }),
    error,
    h('div', { class: 'cde-lore-docgrid' }, content, outline));
}

function home(index: CdeIndex): HTMLElement {
  const strings = index.lore.flatMap((f) => f.strings);
  const spoken = strings.filter((s) => typeof s.speaker === 'string').length;
  const editable = index.docs.filter((d) => isEditableDoc(d.path)).length;
  return h('div', { class: 'cde-prose' },
    h('h2', { text: 'Lore' }),
    h('p', null,
      `${fmtInt(index.lore.length)} lore files hold ${fmtInt(strings.length)} strings; `
      + `${fmtInt(spoken)} of them name a speaker. ${fmtInt(index.docs.length)} documents, `
      + `${fmtInt(editable)} of them editable here (docs/**/*.md).`),
    h('p', { class: 'cde-muted' },
      'Search by text or speaker. Click a line to edit it. '
      + 'Ctrl+Enter or leaving the field queues your proposal.'));
}

// ------------------------------------------------------------------------------ render

/** Render the lore view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const index = getIndex();
  const route = parse(args);
  if (route.kind === 'search') query = route.query;
  const key = keyOf(route);
  const at = route.kind === 'doc' ? route.at
    : route.kind === 'file' && route.line !== null ? String(route.line) : '';
  const jump = `${key}|${at}` !== lastJump;
  const sameRoute = key === lastKey;
  lastKey = key;
  lastJump = `${key}|${at}`;
  let isAlive = true;
  const alive = () => isAlive;

  const search = h('input', {
    class: 'cde-input cde-lore-search', type: 'search', value: query,
    placeholder: 'search all lore strings', 'aria-label': 'Search all lore strings',
  });
  const list = h('aside', { class: 'cde-split-list cde-lore-list' },
    h('h3', { text: 'Search' }), search, fileList(index, route), docList(index, route));
  const detail = h('section', { class: 'cde-split-detail cde-lore-detail' });

  let shown: Route = route;
  const fill = () => {
    if (!isAlive) return;
    const top = detail.scrollTop;
    const r = shown;
    let node: HTMLElement;
    if (r.kind === 'search') node = searchResults(index, r.query);
    else if (r.kind === 'file') node = fileDetail(index, r.path, r.line);
    else if (r.kind === 'doc') node = docDetail(index, r, false, alive, () => fill());
    else node = home(index);
    detail.replaceChildren(node);
    detail.scrollTop = top;
  };
  refill = fill;

  let timer = 0;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      query = search.value;
      const next = query.trim() ? href('lore', 'search', query) : href('lore');
      history.replaceState(null, '', next);
      shown = query.trim() ? { kind: 'search', query } : { kind: 'home' };
      lastKey = keyOf(shown);
      lastJump = `${lastKey}|`;
      detail.scrollTop = 0;
      fill();
    }, 160);
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && search.value) {
      search.value = '';
      search.dispatchEvent(new Event('input'));
    }
  });

  if (route.kind === 'search') detail.append(searchResults(index, route.query));
  else if (route.kind === 'file') {
    // A jump to a line shows it even when the speaker filter would hide it.
    if (jump && route.line !== null) speakerFilter.delete(route.path);
    detail.append(fileDetail(index, route.path, route.line));
  }
  else if (route.kind === 'doc') {
    detail.append(docDetail(index, route, jump, alive, () => fill()));
  } else detail.append(home(index));

  root.append(h('div', { class: 'cde-split cde-lore' }, list, detail));
  list.scrollTop = listScroll;
  if (!sameRoute) {
    // Show the selected item inside its own list box; never scroll the panes around it.
    const sel = list.querySelector<HTMLElement>('.cde-lore-items .is-selected');
    const box = sel?.parentElement;
    if (sel && box) {
      requestAnimationFrame(() => {
        const top = sel.offsetTop - box.offsetTop;
        if (top < box.scrollTop || top + sel.offsetHeight > box.scrollTop + box.clientHeight) {
          box.scrollTop = top - box.clientHeight / 3;
        }
      });
    }
  }
  if (sameRoute && !jump) {
    detail.scrollTop = scrollMem.get(key) ?? 0;
  } else if (jump && route.kind === 'file' && route.line !== null) {
    const row = detail.querySelector<HTMLElement>(`tr[data-line="${route.line}"]`);
    requestAnimationFrame(() => row?.scrollIntoView({ block: 'center' }));
  }
  const onListScroll = () => (listScroll = list.scrollTop);
  const onDetailScroll = () => scrollMem.set(keyOf(shown), detail.scrollTop);
  list.addEventListener('scroll', onListScroll, { passive: true });
  detail.addEventListener('scroll', onDetailScroll, { passive: true });
  if (route.kind === 'search' && !sameRoute) {
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  }
  return () => {
    isAlive = false;
    clearTimeout(timer);
    if (refill === fill) refill = null;
  };
}
