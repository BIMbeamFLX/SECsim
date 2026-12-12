/**
 * Shared widgets of the CDE views. Use these instead of building edit or board UI per view.
 *
 * - `editable(file, s)` / `editableText(file, text)`: lore text that a human can rewrite in
 *   place; it lands in the lore file via `submit`. Pass the repo-relative path (REPO_PATH in
 *   sources.ts) and the exact text as the game uses it.
 * - `boardPanel(ref)` / `boardBadge(ref)`: todos, points to discuss and notes about one thing.
 *   Refs: story unit refs (`week:<n>`, `obj:<id>`, ...; story.ts), `npc:<id>`, `asset:<path>`,
 *   `place:<nr>`, `doc:<path>#<heading>`, `canon:<line>`.
 * - `sourceLink(file, line)`: a `path:line` chip that copies itself to the clipboard.
 * - `voiceMark`, `personChips`, `loadPlaces` + `placeLabel`: one look and one wording for the
 *   voice state of a line, links to characters, and place names across views.
 *
 * Widgets keep their own state while edited; main re-renders the view after a change once no
 * input inside it has focus.
 */
import {
  GAME, boardItem, findString, getIndex, pending, submit, type BoardItem, type LoreString,
  type VoiceFile,
} from './api';
import { h } from './dom';
import { href } from './router';

/** Is there a queued (not yet exported) change that set this string? */
function isPending(file: string, s: LoreString): boolean {
  return pending().some((c) => c.type === 'string' && c.file === file && c.text === s.text);
}

/** Lore text that turns into a textarea on click; Ctrl+Enter or blur saves, Esc cancels. */
export function editable(file: string, s: LoreString): HTMLElement {
  if (/\/talks\/(gigi|voice)\.data\.ts$/.test(file)) {
    return h('span', { text: s.text, title: 'Locked recording or generated voice data' });
  }
  const root = h('span', { class: 'cde-edit-wrap' });
  let failedText: string | null = null;

  const show = () => {
    const text = h('span', {
      class: 'cde-edit',
      text: s.text,
      title: `Click to edit · ${file}:${s.line}`,
      tabIndex: 0,
    });
    const open = () => edit();
    text.addEventListener('click', open);
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        open();
      }
    });
    const dot = isPending(file, s)
      ? h('span', { class: 'cde-edit-dot', title: 'Pending change, not exported yet' })
      : null;
    root.replaceChildren(text, dot ?? '');
  };

  const edit = () => {
    const area = h('textarea', { class: 'cde-input cde-edit-area', value: s.text });
    area.rows = Math.min(12, Math.max(2, Math.ceil(s.text.length / 60) + 1));
    const error = h('div', { class: 'cde-edit-error' });
    let busy = false;
    let done = false;

    const cancel = () => {
      done = true;
      show();
    };
    const save = async (explicit = false) => {
      if (busy || done) return;
      const text = area.value;
      if (text === s.text) return cancel();
      // Losing focus after dismissing the signer must not immediately reopen its prompt.
      if (!explicit && text === failedText) return;
      busy = true;
      area.readOnly = true;
      error.textContent = '';
      try {
        const base = getIndex().lore.find((f) => f.file === file)?.hash;
        await submit({ type: 'string', file, line: s.line, old: s.text, text, base });
        s = findString(file, text) ?? { ...s, text };
        failedText = null;
        done = true;
        show();
      } catch (err) {
        failedText = text;
        error.textContent = (err as Error).message;
        area.readOnly = false;
      } finally {
        busy = false;
      }
    };

    area.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!e.repeat) void save(true);
      }
    });
    area.addEventListener('input', () => (failedText = null));
    area.addEventListener('blur', () => void save());
    root.replaceChildren(area, error);
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  };

  show();
  return root;
}

/** `editable` for the one matching string of a lore file, else a plain span. */
export function editableText(file: string, text: string): HTMLElement {
  const s = findString(file, text);
  return s ? editable(file, s) : h('span', { text, title: `edit in ${file}` });
}

function boardRow(item: BoardItem, refresh: () => void, error: HTMLElement): HTMLElement {
  const run = (change: Promise<void>) => {
    error.textContent = '';
    change.then(refresh, (err: unknown) => (error.textContent = (err as Error).message));
  };
  const toggle = () => {
    const status = item.status === 'open' ? 'done' : 'open';
    const next: BoardItem = { ...item, status, at: new Date().toISOString() };
    run(submit({ type: 'board', op: 'put', item: next }));
  };
  const remove = () => {
    if (window.confirm(`Remove this ${item.kind}?\n\n${item.text}`)) {
      run(submit({ type: 'board', op: 'remove', item }));
    }
  };
  return h('li', { class: `cde-board-item cde-board-item--${item.status}` },
    h('span', { class: `cde-badge cde-badge--${item.kind}`, text: item.kind }),
    h('span', { class: 'cde-board-text', text: item.text }),
    h('span', { class: 'cde-muted', text: `${item.by} · ${item.at.slice(0, 10)}` }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button',
      text: item.status === 'open' ? 'Done' : 'Reopen', onclick: toggle,
    }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: 'Remove',
      title: 'Remove from the board', onclick: remove,
    }),
  );
}

/** Board items about `ref` (open first) with done/reopen, remove, and an add form. */
export function boardPanel(ref: string): HTMLElement {
  const list = h('ul', { class: 'cde-board-list' });
  const error = h('div', { class: 'cde-edit-error' });

  const refresh = () => {
    const items = getIndex().board.filter((it) => it.ref === ref)
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')
        || b.at.localeCompare(a.at));
    list.replaceChildren(...items.map((it) => boardRow(it, refresh, error)));
    if (items.length === 0) list.append(h('li', { class: 'cde-muted', text: 'Nothing yet.' }));
  };

  const kind = h('select', { class: 'cde-input', title: 'Kind' },
    h('option', { value: 'todo', text: 'todo' }),
    h('option', { value: 'discuss', text: 'discuss' }),
    h('option', { value: 'note', text: 'note' }),
  );
  const text = h('input', { class: 'cde-input', type: 'text', placeholder: 'Add a point…' });
  const add = (e: Event) => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value) return;
    error.textContent = '';
    const item = boardItem(kind.value as BoardItem['kind'], value, ref);
    submit({ type: 'board', op: 'put', item }).then(() => {
      text.value = '';
      refresh();
    }, (err: unknown) => (error.textContent = (err as Error).message));
  };
  const form = h('form', { class: 'cde-board-form', onsubmit: add },
    kind, text, h('button', { class: 'cde-btn', type: 'submit', text: 'Add' }));

  refresh();
  return h('div', { class: 'cde-board', dataset: { ref } }, list, form, error);
}

/** Count of OPEN board items about `ref`, or null when there are none. */
export function boardBadge(ref: string): HTMLElement | null {
  const open = getIndex().board.filter((it) => it.ref === ref && it.status === 'open').length;
  if (open === 0) return null;
  return h('span', {
    class: 'cde-badge cde-badge--count',
    text: String(open),
    title: `${open} open board item${open === 1 ? '' : 's'}`,
  });
}

/**
 * Voice state of a spoken line, the same mark in every view: [VOICED] with the recording's
 * path as title, or [NO VOICE] with the path where the recording belongs.
 */
export function voiceMark(voice: VoiceFile | null, expected: string): HTMLElement {
  return h('span', {
    class: voice ? 'cde-badge cde-badge--ok cde-voice' : 'cde-badge cde-badge--warn cde-voice',
    text: voice ? 'voiced' : 'no voice',
    title: voice ? `Recorded: ${voice.path}` : `Missing: ${expected}`,
  });
}

/**
 * Links to characters, the same chips in every view. `names` maps id to display name; ids in
 * `at` stand at the place without speaking (dashed); ids in `named` are named in the texts
 * without speaking (dashed). Clicks do not reach a row behind.
 */
export function personChips(ids: readonly string[], names: ReadonlyMap<string, string>,
  at: readonly string[] = [], named: readonly string[] = []): HTMLElement | null {
  const mentioned = named.filter((id) => !at.includes(id));
  if (!ids.length && !at.length && !mentioned.length) return null;
  const chip = (id: string, title: string, dashed: boolean) => h('a', {
    class: dashed ? 'cde-chip cde-chip--at' : 'cde-chip', href: href('npcs', id),
    text: names.get(id) ?? id, title, onclick: (e: MouseEvent) => e.stopPropagation(),
  });
  return h('span', { class: 'cde-chips' },
    ids.map((id) => chip(id, 'Speaks in it', false)),
    at.length ? h('span', { class: 'cde-muted', text: 'at this place:' }) : null,
    at.map((id) => chip(id, 'Stands at this place', true)),
    mentioned.length ? h('span', { class: 'cde-muted', text: 'named:' }) : null,
    mentioned.map((id) => chip(id, 'Named in its texts, does not speak', true)));
}

let placesOnce: Promise<Map<number, string>> | null = null;

/** Place names by nr from the game's world/locations.json; empty when it does not load. */
export function loadPlaces(): Promise<Map<number, string>> {
  if (!getIndex().worlds.includes('world')) return Promise.resolve(new Map());
  placesOnce ??= (async () => {
    try {
      const res = await fetch(`${GAME}world/locations.json`, { cache: 'no-store' });
      if (!res.ok) return new Map();
      const file = (await res.json()) as { locations?: { nr: number; name: string }[] };
      return new Map((file.locations ?? []).map((l) => [l.nr, l.name]));
    } catch {
      return new Map();
    }
  })();
  return placesOnce;
}

/** '5 Barreirinha Bar Café', or 'place 5' when the name is not known (yet). */
export function placeLabel(nr: number, places: ReadonlyMap<number, string> | null): string {
  const name = places?.get(nr);
  return name ? `${nr} ${name}` : `place ${nr}`;
}

/** `file:line` link to that line in the lore view (#/lore/file/<path>/<line>). */
export function loreLink(file: string, line?: number): HTMLElement {
  const short = file.replace(/^apps\/web\/src\//, '');
  return h('a', {
    class: 'cde-source cde-mono', href: href('lore', 'file', ...file.split('/'),
      ...(line ? [String(line)] : [])),
    text: line ? `${short}:${line}` : short, title: `Open in Lore: ${file}`,
    onclick: (e: MouseEvent) => e.stopPropagation(),
  });
}

/** `path:line` chip; click copies it to the clipboard. */
export function sourceLink(file: string, line?: number): HTMLElement {
  const label = line ? `${file}:${line}` : file;
  const el = h('button', {
    class: 'cde-source cde-mono', type: 'button', text: label, title: 'Copy path',
  });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const done = (msg: string) => {
      el.textContent = msg;
      setTimeout(() => (el.textContent = label), 900);
    };
    if (!navigator.clipboard) return done(label);
    navigator.clipboard.writeText(label).then(() => done('copied'), () => done(label));
  });
  return el;
}
