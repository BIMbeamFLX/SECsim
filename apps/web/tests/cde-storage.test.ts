import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each(['secsim.cde', 'cde.secsim-editor'])('opens and clears drafts from %s', async prefix => {
  const draft = { type: 'doc', file: 'docs/TEST.md', text: 'Saved locally', base: 'abc' };
  const values = new Map([
    [prefix + '.pending.v1', JSON.stringify([draft])],
    [prefix + '.author.v1', 'Editor'],
  ]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('fetch', async () => Response.json({ writable: false }));
  const api = await import('../src/cde/api');
  expect(api.pending()).toEqual([draft]);
  expect(api.author()).toBe('user:editor');
  await api.loadIndex();
  await api.submit({ ...draft, type: 'doc', text: 'Revised', base: await api.textHash(draft.text) });
  expect(api.pending()).toEqual([{ ...draft, text: 'Revised' }]);
  api.clearPending();
  vi.resetModules();
  const reloaded = await import('../src/cde/api');
  expect(reloaded.pending()).toEqual([]);
  expect(reloaded.author()).toBe('user:editor');
});
