/**
 * CDE view 'open', the start page: what is open and what has to be discussed. Route
 * '#/open/<filter?>': discuss, todo, note or done filter the board; any other arg is a section
 * (board, canon, checks, github, pending) or a check id (voice, dirty, todos, ...) to jump to.
 */
import './open.css';
import {
  PR_URL, boardItem, getIndex, pending, submit, type BoardItem, type CdeIndex, type Change,
} from '../api';
import { fmtInt, h } from '../dom';
import { dropDraft, writeDraft } from '../recovery';
import { href, parseRoute } from '../router';
import { loadGame, people, type Person } from '../sources';
import { buildStory, refHref, type Story } from '../story';
import { readEdit, readPoint } from '../widgets';
import { runChecks, type Check } from './open-checks';
import {
  loadPlaces, refKind, refLabel, refLink, type RefContext,
} from './open-refs';

type Kind = BoardItem['kind'];
const KINDS: readonly Kind[] = ['discuss', 'todo', 'note'];

/** Board filters; kept across re-renders. */
const filter = {
  kind: 'all' as 'all' | Kind,
  status: 'all' as 'all' | 'open' | 'done',
  refType: 'all',
  author: 'all',
  text: '',
};
let doneOpen = false;
let editingId: string | null = null;
let canonForm: number | null = null;
let lastArg: string | undefined;
let savedScroll = 0;
const openChecks = new Set<string>();
const ADD_KEY = 'open:add';
const SECTIONS = ['board', 'canon', 'checks', 'github', 'pending', 'issues'];

/** A route arg that filters the board: a kind or 'done'. */
function isFilterArg(arg: string | undefined): boolean {
  return arg === 'done' || (KINDS as readonly string[]).includes(arg ?? '');
}

/** Element id a route arg scrolls to: board filters jump to the board. */
function anchorId(arg: string): string {
  return `cde-open-${isFilterArg(arg) ? 'board' : arg}`;
}

/** Render the open view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  let alive = true;
  let drawn = false;
  const arg = args[0];
  const jump = arg !== lastArg ? arg : undefined;
  // Leaving a filter route (e.g. the 'to discuss' tile) drops the filter it set.
  if (arg !== lastArg && isFilterArg(lastArg)) {
    filter.kind = 'all';
    filter.status = 'all';
  }
  lastArg = arg;
  if (jump && (KINDS as readonly string[]).includes(jump)) {
    filter.kind = jump as Kind;
    filter.status = 'open';
  } else if (jump === 'done') {
    filter.status = 'done';
    doneOpen = true;
  }
  if (jump && !isFilterArg(jump) && !SECTIONS.includes(jump)) openChecks.add(jump);
  // Scroll events before the first draw come from the emptied root: ignore them.
  const onScroll = () => {
    if (drawn) savedScroll = root.scrollTop;
  };
  root.addEventListener('scroll', onScroll);
  root.append(h('p', { class: 'cde-muted', text: 'loading story model…' }));

  void (async () => {
    const index = getIndex();
    let story: Story | null = null;
    let ps: Person[] = [];
    try {
      const game = await loadGame();
      ps = people(game, index);
      story = await buildStory(game, index, ps);
    } catch (error) {
      console.error('cde open: story model failed', error);
    }
    const places = await loadPlaces();
    if (!alive) return;
    const ctx: RefContext = { index, story, people: ps, places };
    draw(root, ctx);
    const target = jump ? document.getElementById(anchorId(jump)) : null;
    if (target) target.scrollIntoView({ block: 'start' });
    else root.scrollTop = savedScroll;
    drawn = true;
  })();

  return () => {
    alive = false;
    if (drawn) savedScroll = root.scrollTop;
    root.removeEventListener('scroll', onScroll);
    // A tab switch is a fresh visit: the next '#/open/<arg>' jumps again, from the top.
    if (parseRoute(location.hash).view !== 'open') {
      lastArg = undefined;
      savedScroll = 0;
      if (isFilterArg(arg)) {
        filter.kind = 'all';
        filter.status = 'all';
      }
    }
  };
}

function draw(root: HTMLElement, ctx: RefContext): void {
  root.replaceChildren(
    tiles(ctx),
    boardPanel(ctx),
    canonPanel(ctx),
    checksPanel(ctx),
    githubPanel(ctx.index),
    pendingPanel(),
  );
}

// ---------------------------------------------------------------------------------- tiles

function tile(n: number | string, label: string, sub: string, to: string, warn = false) {
  const go = () => {
    // Same hash twice fires no hashchange: scroll here then.
    const arg = to.slice(to.lastIndexOf('/') + 1);
    if (location.hash === to) document.getElementById(anchorId(arg))?.scrollIntoView();
  };
  return h('a', { class: 'cde-card cde-open-tile', href: to, onclick: go },
    h('span', {
      class: `cde-open-tile__n${warn && n !== 0 ? ' cde-warn' : ''}`,
      text: typeof n === 'number' ? fmtInt(n) : n,
    }),
    h('span', { class: 'cde-open-tile__label', text: label }),
    h('span', { class: 'cde-open-tile__sub cde-muted', text: sub }));
}

function tiles(ctx: RefContext): HTMLElement {
  const { index, story } = ctx;
  const open = (kind: Kind) => index.board.filter((it) => it.kind === kind && it.status === 'open');
  const prs = index.git.prs;
  const issues = index.git.issues;
  const voice = story?.voice;
  return h('div', { class: 'cde-grid cde-open-tiles' },
    tile(open('discuss').length, 'to discuss', 'open board items', href('open', 'discuss')),
    tile(open('todo').length, 'todos', 'open board items', href('open', 'todo')),
    tile(open('note').length, 'notes', 'open board items', href('open', 'note')),
    tile(prs ? prs.length : '?', 'pull requests',
      prs ? 'open on GitHub' : issues ? 'no answer from GitHub' : 'GitHub not reachable',
      href('open', 'github')),
    tile(issues ? issues.length : '?', 'issues',
      issues ? 'open on GitHub' : prs ? 'no answer from GitHub' : 'GitHub not reachable',
      href('open', 'issues')),
    tile(index.git.dirty.length, 'uncommitted', 'files in git status', href('open', 'dirty'),
      true),
    tile(pending().length, 'pending',
      'review local proposals',
      href('open', 'pending'), true),
    tile(voice ? voice.total - voice.voiced : '?', 'lines without voice',
      voice ? `of ${fmtInt(voice.total)} spoken lines` : 'story model missing',
      href('open', 'voice')),
  );
}

// ---------------------------------------------------------------------------------- board

function run(change: Change, error: HTMLElement, after?: () => void): void {
  error.textContent = '';
  submit(change).then(() => after?.(), (err: unknown) => {
    error.textContent = (err as Error).message;
  });
}

function itemRow(item: BoardItem, ctx: RefContext, error: HTMLElement, redraw: () => void) {
  const put = (next: BoardItem) => run({ type: 'board', op: 'put', item: next }, error, redraw);
  const toggle = () => put({
    ...item, status: item.status === 'open' ? 'done' : 'open', at: new Date().toISOString(),
  });
  const remove = () => {
    if (window.confirm(`Remove this ${item.kind}?\n\n${item.text}`)) {
      run({ type: 'board', op: 'remove', item }, error, redraw);
    }
  };
  const key = 'board:' + item.id;
  const draft = readEdit(key);
  let body: HTMLElement;
  if (editingId === item.id) {
    const original = draft?.original ?? item.text;
    const area = h('textarea', {
      class: 'cde-input cde-open-edit', value: draft?.value ?? item.text, rows: 2,
    });
    const finish = () => {
      dropDraft(key);
      editingId = null;
      redraw();
    };
    area.addEventListener('input', () => writeDraft(key, { original, value: area.value }));
    area.addEventListener('keydown', (e) => {
      if (e.isComposing || e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const text = area.value.trim();
        if (!text) return;
        const current = getIndex().board.find(b => b.id === item.id);
        if (!current || original !== current.text) {
          error.textContent = 'This item changed. Copy your draft before pressing Esc to discard it.';
          return;
        }
        if (text === original) return finish();
        run({ type: 'board', op: 'put', item: { ...current, text } }, error, finish);
      }
    });
    body = h('span', { class: 'cde-board-text' }, area,
      h('span', {
        class: 'cde-muted cde-open-hint', text: (draft ? 'Recovered draft · ' : '')
          + 'Enter queues · Shift+Enter new line · Esc discards',
      }));
    requestAnimationFrame(() => area.focus());
  } else {
    body = h('span', { class: 'cde-board-text cde-prose', text: item.text });
  }
  const cls = `cde-board-item cde-board-item--${item.status}`;
  return h('li', { class: cls, dataset: { id: item.id } },
    h('span', { class: `cde-badge cde-badge--${item.kind}`, text: item.kind }),
    body,
    item.ref ? refLink(item.ref, ctx) : '',
    h('span', { class: 'cde-muted cde-open-meta', text: `${item.by} · ${item.at.slice(0, 10)}` }),
    h('span', { class: 'cde-open-actions' },
      h('button', {
        class: 'cde-btn cde-btn--small', type: 'button', text: draft ? 'Resume draft' : 'Edit',
        disabled: editingId === item.id,
        onclick: () => {
          editingId = item.id;
          redraw();
        },
      }),
      h('button', {
        class: 'cde-btn cde-btn--small', type: 'button',
        text: item.status === 'open' ? 'Done' : 'Reopen', onclick: toggle,
      }),
      h('button', {
        class: 'cde-btn cde-btn--small', type: 'button', text: 'Remove', onclick: remove,
      })),
  );
}

function matches(item: BoardItem, ctx: RefContext): boolean {
  if (filter.kind !== 'all' && item.kind !== filter.kind) return false;
  if (filter.status !== 'all' && item.status !== filter.status) return false;
  if (filter.refType === '(none)' && item.ref) return false;
  if (filter.refType !== 'all' && filter.refType !== '(none)'
    && (!item.ref || refKind(item.ref) !== filter.refType)) return false;
  if (filter.author !== 'all' && item.by !== filter.author) return false;
  const q = filter.text.trim().toLowerCase();
  if (!q) return true;
  const ref = item.ref ? `${item.ref} ${refLabel(item.ref, ctx)}` : '';
  return `${item.text} ${ref} ${item.by}`.toLowerCase().includes(q);
}

function select(value: string, options: [string, string][], set: (v: string) => void) {
  const el = h('select', { class: 'cde-input' },
    ...options.map(([v, label]) => h('option', { value: v, text: label, selected: v === value })));
  el.addEventListener('change', () => set(el.value));
  return el;
}

/** Ref suggestions for the quick-add form: units, characters, places, docs. */
function refOptions(ctx: RefContext): HTMLDataListElement {
  const list = h('datalist', { id: 'cde-open-refs' });
  const add = (ref: string) => list.append(h('option', { value: ref, text: refLabel(ref, ctx) }));
  for (const u of ctx.story?.units ?? []) add(u.ref);
  for (const p of ctx.people) add(`npc:${p.id}`);
  for (const nr of ctx.places.keys()) add(`place:${nr}`);
  for (const d of ctx.index.docs) add(`doc:${d.path}`);
  return list;
}

function addForm(ctx: RefContext, error: HTMLElement, redraw: () => void): HTMLElement {
  const draft = readPoint(ADD_KEY);
  const kind = select(draft?.kind ?? 'todo', KINDS.map((k) => [k, k]), () => track());
  const text = h('input', {
    class: 'cde-input cde-open-add__text', type: 'text', value: draft?.text ?? '',
    placeholder: 'What is open? e.g. Who drives Gigi in week 2?', 'aria-label': 'Text',
  });
  const ref = h('input', {
    class: 'cde-input cde-open-add__ref', type: 'text', value: draft?.ref ?? '',
    placeholder: 'ref (optional): npc:gigi, place:5…',
    'aria-label': 'Ref',
  });
  ref.setAttribute('list', 'cde-open-refs');
  const hint = h('span', { class: 'cde-muted', text: 'Recovered draft', hidden: !draft });
  const track = () => writeDraft(ADD_KEY, { kind: kind.value, text: text.value, ref: ref.value });
  text.addEventListener('input', track);
  ref.addEventListener('input', track);
  const clear = () => {
    dropDraft(ADD_KEY);
    text.value = ref.value = '';
    hint.hidden = true;
  };
  const add = (e: Event) => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value) return text.focus();
    const item = boardItem(kind.value as Kind, value, ref.value.trim() || undefined);
    run({ type: 'board', op: 'put', item }, error, () => {
      clear();
      redraw();
    });
  };
  return h('form', { class: 'cde-open-add', onsubmit: add },
    h('span', { class: 'cde-accent cde-open-prompt', text: '$ add' }),
    kind, text, ref, refOptions(ctx), hint,
    h('button', { class: 'cde-btn', type: 'button', text: 'Cancel', onclick: clear }),
    h('button', { class: 'cde-btn cde-btn--primary', type: 'submit', text: 'Add' }));
}

function boardPanel(ctx: RefContext): HTMLElement {
  const error = h('div', { class: 'cde-edit-error' });
  const groups = h('div', { class: 'cde-open-groups' });
  const counter = h('span', { class: 'cde-muted' });
  const items = () => getIndex().board;

  const drawGroups = () => {
    const shown = items().filter((it) => matches(it, ctx))
      .sort((a, b) => b.at.localeCompare(a.at));
    counter.textContent = `${shown.length} of ${items().length} items`;
    const out: HTMLElement[] = [];
    const row = (it: BoardItem) => itemRow(it, ctx, error, drawGroups);
    if (filter.status !== 'done') {
      for (const kind of KINDS) {
        const list = shown.filter((it) => it.kind === kind && it.status === 'open');
        if (filter.kind !== 'all' && filter.kind !== kind) continue;
        const hidden = items().some((it) => it.kind === kind && it.status === 'open');
        out.push(h('section', { class: 'cde-open-group', id: `cde-open-group-${kind}` },
          h('h3', {}, kind, h('span', { class: 'cde-muted', text: ` ${list.length}` })),
          list.length
            ? h('ul', { class: 'cde-board-list' }, ...list.map(row))
            : h('p', {
              class: 'cde-muted',
              text: hidden ? `No open ${kind} item matches the filter.` : `No open ${kind} items.`,
            })));
      }
    }
    if (filter.status !== 'open') {
      const done = shown.filter((it) => it.status === 'done');
      const box = h('details', { class: 'cde-open-group cde-open-done', open: doneOpen },
        h('summary', {}, h('span', { class: 'cde-section-title', text: 'done' }),
          h('span', { class: 'cde-muted', text: ` ${done.length}` })),
        done.length
          ? h('ul', { class: 'cde-board-list' }, ...done.map(row))
          : h('p', { class: 'cde-muted', text: 'Nothing done yet.' }));
      box.addEventListener('toggle', () => (doneOpen = box.open));
      out.push(box);
    }
    groups.replaceChildren(...out);
    clearBtn.hidden = filter.kind === 'all' && filter.status === 'all' && filter.refType === 'all'
      && filter.author === 'all' && filter.text.trim() === '';
  };
  const clearBtn = h('button', {
    class: 'cde-btn cde-btn--small', type: 'button', text: 'Clear filters',
    onclick: () => {
      Object.assign(filter, { kind: 'all', status: 'all', refType: 'all', author: 'all' });
      filter.text = '';
      // A filter route would set the filter again: leave it for the plain board.
      if (isFilterArg(lastArg)) location.hash = href('open', 'board');
      else clearBtn.closest('.cde-panel')?.replaceWith(boardPanel(ctx));
    },
  });

  const all = items();
  const refTypes = [...new Set(all.map((it) => (it.ref ? refKind(it.ref) : '')).filter((k) => k))];
  const authors = [...new Set(all.map((it) => it.by))].sort();
  const textFilter = h('input', {
    class: 'cde-input', type: 'search', value: filter.text, placeholder: 'filter text…',
    'aria-label': 'Filter text',
  });
  textFilter.addEventListener('input', () => {
    filter.text = textFilter.value;
    drawGroups();
  });
  const set = (key: 'kind' | 'status' | 'refType' | 'author') => (v: string) => {
    (filter as Record<string, string>)[key] = v;
    drawGroups();
  };
  const toolbar = h('div', { class: 'cde-toolbar' },
    h('span', { class: 'cde-copper', text: 'filter' }),
    select(filter.kind, [['all', 'all kinds'], ...KINDS.map((k): [string, string] => [k, k])],
      set('kind')),
    select(filter.status, [['all', 'open + done'], ['open', 'open'], ['done', 'done']],
      set('status')),
    select(filter.refType, [['all', 'any ref'], ['(none)', 'no ref'],
      ...refTypes.map((k): [string, string] => [k, `${k}:`])], set('refType')),
    select(filter.author, [['all', 'any author'], ...authors.map((a): [string, string] => [a, a])],
      set('author')),
    textFilter,
    counter,
    clearBtn,
  );
  drawGroups();
  return h('section', { class: 'cde-panel', id: 'cde-open-board' },
    h('div', { class: 'cde-panel__title', text: '~/secsim/docs/cde/board.json $ cat' }),
    addForm(ctx, error, drawGroups), error, toolbar, groups);
}

// ---------------------------------------------------------------------------------- canon

/** scripts/cde.ts openInCanon cuts the bullet to 320 chars: mark the cut end like the start. */
const CANON_CUT = 320;

function canonText(text: string): string {
  const body = text.startsWith('… ') ? text.slice(2) : text;
  const plain = text.replace(/\*\*/g, '');
  return body.length >= CANON_CUT ? `${plain} …` : plain;
}

function canonPanel(ctx: RefContext): HTMLElement {
  const error = h('div', { class: 'cde-edit-error' });
  const list = h('ol', { class: 'cde-open-canon' });
  const redraw = () => list.replaceChildren(...ctx.index.openInCanon.map(row));
  const row = (c: CdeIndex['openInCanon'][number]): HTMLElement => {
    const ref = `canon:${c.line}`;
    const draft = readEdit(ref);
    const items = getIndex().board.filter((it) => it.ref === ref);
    let side: HTMLElement;
    if (canonForm === c.line) {
      const original = draft?.original ?? c.text;
      const input = h('input', {
        class: 'cde-input', type: 'text', placeholder: 'What to discuss…', 'aria-label': 'Text',
        value: draft?.value ?? '',
      });
      input.addEventListener('input', () => writeDraft(ref, { original, value: input.value }));
      const add = (e: Event) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return input.focus();
        if (original !== c.text) {
          error.textContent = 'This statement changed. Copy your draft before cancelling.';
          return;
        }
        run({ type: 'board', op: 'put', item: boardItem('discuss', text, ref) }, error, () => {
          dropDraft(ref);
          canonForm = null;
          redraw();
        });
      };
      side = h('form', { class: 'cde-board-form', onsubmit: add }, input,
        draft ? h('span', { class: 'cde-muted', text: 'Recovered draft' }) : null,
        h('button', { class: 'cde-btn cde-btn--primary', type: 'submit', text: 'Add' }),
        h('button', {
          class: 'cde-btn', type: 'button', text: 'Cancel',
          onclick: () => {
            dropDraft(ref);
            canonForm = null;
            redraw();
          },
        }));
      requestAnimationFrame(() => input.focus());
    } else {
      side = h('button', {
        class: 'cde-btn cde-btn--small', type: 'button', text: draft ? 'Resume draft' : '+ discuss',
        onclick: () => {
          canonForm = c.line;
          redraw();
        },
      });
    }
    return h('li', { class: 'cde-open-canon__row' },
      h('a', {
        class: 'cde-mono cde-open-canon__line', href: refHref(ref), text: `CLAUDE.md:${c.line}`,
      }),
      h('span', { class: 'cde-prose cde-open-canon__text', text: canonText(c.text) }),
      h('div', { class: 'cde-open-canon__side' },
        items.length ? h('ul', { class: 'cde-board-list' },
          ...items.map((it) => itemRow(it, ctx, error, redraw))) : null,
        !items.length || draft ? side : null));
  };
  redraw();
  const discussed = ctx.index.openInCanon
    .filter((c) => ctx.index.board.some((it) => it.ref === `canon:${c.line}`)).length;
  return h('section', { class: 'cde-panel', id: 'cde-open-canon' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ grep -n open CLAUDE.md' }),
    h('p', { class: 'cde-muted' },
      `${ctx.index.openInCanon.length} statements marked open or unconfirmed · `
      + `${discussed} with a board item`),
    error,
    ctx.index.openInCanon.length ? list : h('p', { class: 'cde-muted', text: 'None.' }));
}

// --------------------------------------------------------------------------------- checks

function checkRow(c: Check): HTMLElement {
  const box = h('details', {
    class: 'cde-open-check', id: `cde-open-${c.id}`, open: openChecks.has(c.id),
  },
  h('summary', {},
    h('span', {
      class: `cde-open-check__n${c.count ? ' cde-warn' : ' cde-ok'}`, text: fmtInt(c.count),
    }),
    h('span', { class: 'cde-open-check__label', text: c.label }),
    c.of !== undefined ? h('span', { class: 'cde-muted', text: ` of ${fmtInt(c.of)}` }) : '',
    h('span', { class: 'cde-muted cde-open-check__rule', text: c.rule })),
  c.items.length
    ? h('ul', { class: 'cde-open-check__items' }, ...c.items.map((it) => h('li', {},
      it.href
        ? h('a', { href: it.href, text: it.label })
        : h('span', { class: 'cde-mono', text: it.label }),
      it.note ? h('span', { class: 'cde-muted', text: ` ${it.note}` }) : '')))
    : h('p', { class: 'cde-muted', text: 'Nothing found.' }));
  box.addEventListener('toggle', () => {
    if (box.open) openChecks.add(c.id);
    else openChecks.delete(c.id);
  });
  return box;
}

function checksPanel(ctx: RefContext): HTMLElement {
  const checks = runChecks(ctx);
  return h('section', { class: 'cde-panel cde-open-checks', id: 'cde-open-checks' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ cde check' }),
    ctx.story ? '' : h('p', {
      class: 'cde-warn', text: 'Story model failed to load: unit checks missing.',
    }),
    ...checks.map(checkRow));
}

// --------------------------------------------------------------------------------- github

function githubPanel(index: CdeIndex): HTMLElement {
  const { prs, issues } = index.git;
  // gh answered one list but not the other: say so instead of 'not reachable'.
  const offline = () => h('p', {
    class: 'cde-muted',
    text: prs || issues ? 'GitHub gave no answer for this list when the index was built.'
      : 'GitHub not reachable when the index was built.',
  });
  const count = (list: unknown[] | null) =>
    h('span', { class: 'cde-muted', text: list ? ` ${list.length}` : '' });
  return h('section', { class: 'cde-panel', id: 'cde-open-github' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ gh pr list; gh issue list' }),
    h('h3', {}, 'pull requests', count(prs)),
    !prs ? offline()
      : prs.length === 0 ? h('p', { class: 'cde-muted', text: 'No open pull requests.' })
      : h('table', { class: 'cde-table' },
        h('thead', {}, h('tr', {}, h('th', { text: '#' }), h('th', { text: 'title' }),
          h('th', { text: 'branch' }))),
        h('tbody', {}, ...prs.map((p) => h('tr', {},
          h('td', { text: `#${p.number}` }),
          h('td', {}, h('a', { href: p.url, target: '_blank', rel: 'noopener', text: p.title }),
            p.draft ? h('span', { class: 'cde-badge', text: 'draft' }) : ''),
          h('td', { class: 'cde-mono', text: p.branch }))))),
    h('h3', { id: 'cde-open-issues' }, 'issues', count(issues)),
    !issues ? offline()
      : issues.length === 0 ? h('p', { class: 'cde-muted', text: 'No open issues.' })
        : h('table', { class: 'cde-table' },
          h('tbody', {}, ...issues.map((i) => h('tr', {},
            h('td', { text: `#${i.number}` }),
            h('td', {},
              h('a', { href: i.url, target: '_blank', rel: 'noopener', text: i.title })))))),
  );
}

// -------------------------------------------------------------------------------- pending

function pendingPanel(): HTMLElement {
  const queue = pending();
  const what = (c: Change) => c.type === 'board'
    ? `board ${c.op} ${c.item.kind} (${c.item.status}): ${c.item.text}`
    : c.type === 'string' ? `${c.file}:${c.line} → ${c.text}` : `${c.file} (whole document)`;
  return h('section', { class: 'cde-panel', id: 'cde-open-pending' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ cde pending' }),
    h('h3', { text: 'Propose a change on GitHub' }),
    h('ol', { class: 'cde-prose' },
      h('li', {}, 'Choose Agent review, then Copy agent task. Paste the task into your agent.'),
      h('li', {}, 'Ask for a draft PR only after the offline check, diff review and tests pass.'),
      h('li', {}, h('a', { href: PR_URL, target: '_blank', rel: 'noopener noreferrer',
        text: 'Compare branches and open a GitHub pull request ↗' }))),
    queue.length === 0
      ? h('p', { class: 'cde-muted', text: 'No pending changes in this browser.' })
      : h('ul', { class: 'cde-open-check__items' }, ...queue.map((c) => h('li', {},
        h('span', { class: 'cde-badge', text: c.type }), ' ', what(c)))),
  );
}
