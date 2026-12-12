import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Only the editable line widget's DOM surface. Events and the draft / proposal APIs are real.
class Field extends EventTarget {
  isConnected = true;
  children: Field[] = [];
  value = '';
  textContent = '';
  focus() {}
  setSelectionRange() {}
  setAttribute() {}
  replaceChildren(...children: Field[]) { this.children = children; }
  key(key: string) {
    this.dispatchEvent(Object.assign(new Event('keydown'), { key, ctrlKey: true }));
  }
}

const file = 'story.ts';
const line = { line: 4, start: 25, end: 32, text: 'Hello', ctx: '' };
const key = 'string:story.ts:4:25';
const draft = { original: line.text, value: 'New line', base: 'hash' };

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
  });
  vi.stubGlobal('document', { createElement: () => new Field() });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function openLine(hash = 'hash') {
  vi.stubGlobal('fetch', async () => Response.json({ lore: [{ file, hash, strings: [line] }] }));
  const api = await import('../src/cde/api');
  const widgets = await import('../src/cde/widgets');
  await api.loadIndex();
  const root = widgets.editable(file, line) as unknown as Field;
  const resume = root.children[2]?.textContent;
  root.children[0].dispatchEvent(new Event('click'));
  return { api, widgets, root, area: root.children[0], resume };
}

it('restores a torn-down inline edit and requires a decision before queuing', async () => {
  const first = await openLine();
  first.area.value = draft.value;
  first.area.dispatchEvent(new Event('input'));
  first.root.isConnected = false;
  first.area.dispatchEvent(new Event('blur'));
  expect(first.api.pending()).toHaveLength(0);
  vi.resetModules();
  const { api, area, widgets, resume } = await openLine();
  expect(resume).toBe('Resume draft');
  expect(area.value).toBe(draft.value);
  area.dispatchEvent(new Event('blur'));
  expect(api.pending()).toHaveLength(0);
  expect(widgets.readEdit(key)).toEqual(draft);
  area.key('Enter');
  area.dispatchEvent(new Event('blur'));
  await Promise.resolve();
  expect(api.pending()).toEqual([
    { type: 'string', file, line: 4, old: line.text, text: draft.value, base: 'hash' },
  ]);
  expect(widgets.readEdit(key)).toBeUndefined();
});

it('retains stale text on conflict and drops it on explicit cancellation', async () => {
  const { writeDraft } = await import('../src/cde/recovery');
  writeDraft(key, draft);
  const { api, area, widgets, root } = await openLine('updated');
  area.key('Enter');
  expect(root.children[2].textContent).toMatch(/changed/);
  expect(widgets.readEdit(key)).toEqual(draft);
  area.key('Escape');
  area.dispatchEvent(new Event('blur'));
  expect(widgets.readEdit(key)).toBeUndefined();
  expect(api.pending()).toHaveLength(0);
});

it('validates the restored editor and board fields before rendering', async () => {
  const { writeDraft } = await import('../src/cde/recovery');
  const { readEdit, readPoint } = await import('../src/cde/widgets');
  writeDraft('scene:01', { original: 'Intro', value: false });
  writeDraft('open:add', { kind: 'other', text: 'draft' });
  expect(readEdit('scene:01')).toBeUndefined();
  expect(readPoint('open:add')).toBeUndefined();
});
