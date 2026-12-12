import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const file = 'docs/TEST.md';
const draft = { type: 'doc', file, text: 'Draft', base: 'first' } as const;
const key = 'secsim.cde.pending.v1';
const values = new Map<string, string>();
const fetchFile = vi.fn(async (url: string, _options?: RequestInit) =>
  url.endsWith('index.json') ? Response.json({
    writable: true, board: [], lore: [
      { file: 'story.ts', hash: 'base', strings: [{ line: 3, text: 'original' }] },
    ],
  }) : new Response('Published'));

beforeEach(() => {
  values.clear();
  fetchFile.mockClear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  vi.stubGlobal('fetch', fetchFile);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('keeps every proposal local even with a legacy writable snapshot', async () => {
  const api = await import('../src/cde/api');
  await api.loadIndex();
  expect(await api.fileText(file)).toBe('Published');
  const edit = { type: 'string', file: 'story.ts', line: 3, old: 'original', text: 'one' } as const;
  await api.submit(edit);
  await api.submit({ ...edit, old: 'one', text: 'two' });
  await api.submit(draft);
  const item = { id: '1', kind: 'note', text: 'Note', by: 'user:a', at: 'now', status: 'open' } as const;
  const board = { type: 'board', op: 'put', item } as const;
  await api.submit(board);
  expect(api.pending()).toEqual([{ ...edit, text: 'two', base: 'base' }, draft, board]);
  await api.loadIndex();
  expect(api.findString('story.ts', 'two')).toBeTruthy();
  expect(api.getIndex().board).toEqual([item]);
  expect(await api.fileText(file)).toBe('Draft');
  api.clearPending();
  expect(api.getIndex().board).toEqual([]);
  expect(api.findString('story.ts', 'original')).toBeTruthy();
  expect(fetchFile.mock.calls.map(([url, opts]) => [url, opts?.method ?? 'GET'])).toEqual([
    ['./__cde/index.json', 'GET'], ['./__cde/file/docs/TEST.md', 'GET'], ['./__cde/index.json', 'GET'],
  ]);
});

it('prevents a second editor from silently replacing a more recent draft', async () => {
  const api = await import('../src/cde/api');
  await api.loadIndex();
  await api.submit(draft);
  await expect(api.submit({ ...draft, text: 'Stale' })).rejects.toThrow(/Another edit/);
  const base = await api.textHash(draft.text);
  const results = await Promise.allSettled(['Lore', 'Screenplay'].map(text =>
    api.submit({ ...draft, base, text })));
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(api.pending()).toEqual([{ ...draft, text: expect.stringMatching(/^(Lore|Screenplay)$/) }]);
});

it('exports CLI input without removing pending proposals', async () => {
  const api = await import('../src/cde/api');
  await api.loadIndex();
  await api.submit(draft);
  vi.useFakeTimers();
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export');
  const a = { download: '', click: vi.fn(), remove: vi.fn() };
  vi.stubGlobal('document', { createElement: () => a, body: { append: vi.fn() } });
  api.exportPending();
  expect(a.download).toBe('cde-changes.json');
  expect(a.click).toHaveBeenCalledOnce();
  expect(JSON.parse(await (create.mock.calls[0][0] as Blob).text())).toEqual([draft]);
  expect(api.pending()).toEqual([draft]);
});

it('warns about blocked browser storage and keeps proposals available for export', async () => {
  vi.stubGlobal('localStorage', { setItem: () => { throw new Error('blocked'); } });
  const api = await import('../src/cde/api');
  await api.loadIndex();
  await api.submit(draft);
  expect(api.queueWarning()).toMatch(/Export/);
  expect(api.pending()).toEqual([draft]);
});

it('never overwrites proposals from a different tab', async () => {
  const api = await import('../src/cde/api');
  await api.loadIndex();
  const other = JSON.stringify([{ ...draft, text: 'Other tab' }]);
  values.set(key, other);
  await api.submit(draft);
  expect(api.queueWarning()).toMatch(/Another tab/);
  expect(() => api.clearPending()).toThrow(/Another tab/);
  expect(values.get(key)).toBe(other);
  expect(api.pending()).toEqual([draft]);
});

it('recovers readable proposals without overwriting a damaged browser queue', async () => {
  const damaged = JSON.stringify([null, { type: 'board' }, draft]);
  values.set(key, damaged);
  const api = await import('../src/cde/api');
  await api.loadIndex();
  expect(api.pending()).toEqual([draft]);
  expect(api.queueWarning()).toMatch(/unreadable/);
  await api.submit({ ...draft, file: 'docs/ANOTHER.md' });
  expect(values.get(key)).toEqual(damaged);
});

it('protects a newer queue when restoring an older browser copy', async () => {
  values.set('secsim.cde.previous.v1', JSON.stringify({ version: 1, queue: [draft], drafts: {} }));
  const recovery = await import('../src/cde/recovery');
  const other = JSON.stringify([{ ...draft, text: 'Other tab' }]);
  values.set(key, other);
  await expect(recovery.restoreRevision(0)).rejects.toThrow(/Drafts changed/);
  expect(values.get(key)).toEqual(other);
});

it('still offers disk backups when the browser undo copy is unreadable', async () => {
  values.set('secsim.cde.previous.v1', '{');
  const row = { id: 8, createdAt: '2026-12-01', proposals: 1, drafts: 0 };
  vi.stubGlobal('location', { hostname: '127.0.0.1' });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('fetch', async () => Response.json([row]));
  const recovery = await import('../src/cde/recovery');
  recovery.startRecovery(() => {});
  expect(await recovery.revisions()).toEqual([row]);
});
