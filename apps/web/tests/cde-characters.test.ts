import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { applyChanges, textHash } from '../scripts/cde';
import {
  CHARACTER_BOOK, characterLore, reviseLore, selectCharacter, writerCast,
} from '../src/cde/characters';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const path = join(repo, CHARACTER_BOOK);
const book = readFileSync(path, 'utf8');

it('opens registered handles and dialogue links without falling back for broken links', () => {
  const cast = writerCast([
    { id: 'handpacker', name: 'handpacker', consent: '', def: null },
    { id: 'lgtm', name: 'LGTM', consent: '', def: null },
    { id: 'coffee-vendor', name: 'Coffee vendor', consent: '', def: null },
    { id: 'unused-model', name: 'unused-model', consent: '', def: null },
  ]);
  expect(selectCharacter(cast)?.name).toBe('Scarf');
  expect(selectCharacter(cast, 'scarf')?.name).toBe('Scarf');
  expect(selectCharacter(cast, 'lgtm')?.name).toBe('LGTM');
  expect(selectCharacter(cast, 'handpacker')?.name).toBe('handpacker');
  expect(selectCharacter(cast, 'coffee-vendor')?.name).toBe('Coffee vendor');
  expect(selectCharacter(cast, 'vendor')?.name).toBe('Coffee vendor');
  expect(selectCharacter(cast, 'unused-model')).toBeUndefined();
  expect(selectCharacter(cast, 'missing')).toBeUndefined();
});

it('previews a character edit through the CLI without writing the book', () => {
  const original = characterLore(book, 'Scarf');
  expect(original.length).toBeGreaterThan(0);
  expect(characterLore(book, 'LGTM').length).toBeGreaterThan(0);
  const text = reviseLore(book, 'Scarf', original, 'A revised note.');
  const change = { type: 'doc', file: CHARACTER_BOOK, text, base: textHash(book) };
  expect(applyChanges(repo, [change], 'check')[0].ok).toBe(true);
  expect(readFileSync(path, 'utf8')).toBe(book);
});

it('merges drafts for different characters and keeps CRLF and other sections intact', () => {
  const start = '# Characters\r\n\r\n## Scarf\r\n\r\nA\r\n\r\n## LGTM\r\n\r\nB\r\n';
  const first = reviseLore(start, 'LGTM', 'B', 'New B');
  const second = reviseLore(first, 'Scarf', 'A', 'New A\n\nMore.');
  expect(second).toBe(start.replace('A', 'New A\r\n\r\nMore.').replace('B', 'New B'));
  expect(() => reviseLore(second, 'LGTM', 'B', 'Stale')).toThrow(/changed/);
});

it('appends new profiles once and refuses conflicting or malformed notes', () => {
  const initial = '# Characters\n';
  const name = 'Zé Espetada';
  const added = reviseLore(initial, name, '', 'A note.');
  expect(characterLore(added, name)).toBe('A note.');
  expect(() => reviseLore(added, name, '', 'Other note.')).toThrow(/changed/);
  expect(() => characterLore(added + added, name)).toThrow(/twice/);
  for (const value of [' ', '# Title', 'A note.\n\n## A different character']) {
    expect(() => reviseLore(initial, name, '', value)).toThrow();
  }
});

it('keeps separate notes in one export with the original book hash', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('index.json') ? Response.json({}) : new Response(book));
  try {
    const { fileText, loadIndex, pending, submit } = await import('../src/cde/api');
    await loadIndex();
    for (const name of ['Scarf', 'LGTM']) {
      const latest = await fileText(CHARACTER_BOOK);
      const text = reviseLore(latest, name, characterLore(book, name), name + ' revised');
      await submit({ type: 'doc', file: CHARACTER_BOOK, text, base: textHash(latest) });
    }
    const text = await fileText(CHARACTER_BOOK);
    expect(characterLore(text, 'Scarf')).toBe('Scarf revised');
    expect(characterLore(text, 'LGTM')).toBe('LGTM revised');
    expect(pending()).toEqual([{ type: 'doc', file: CHARACTER_BOOK, text, base: textHash(book) }]);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
