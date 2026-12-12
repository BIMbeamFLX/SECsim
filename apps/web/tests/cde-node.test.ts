/**
 * Node side of the development CDE (scripts/cde.ts): the string scanner, the literal encoder,
 * the path normaliser, the GLB header reader, the index against a temporary repo, and
 * applyChange, applyChanges and the check/apply CLI against a temporary repo.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyChange,
  applyChanges,
  type BoardItem,
  buildIndex,
  type Change,
  changeBoard,
  encodeLiteral,
  headerDoc,
  isLoreDoc,
  isLoreFile,
  isProse,
  loreStrings,
  mediaIndex,
  moduleConsts,
  normalizePath,
  openInCanon,
  readGlbInfo,
  refreshGitHub,
  replaceString,
  scanStrings,
  setSpeakers,
  setStages,
  textHash,
} from '../scripts/cde';

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), '../scripts/cde.ts');
const temps: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cde-node-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function put(root: string, file: string, text: string | Buffer): string {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

function texts(source: string): string[] {
  return scanStrings(source).map((s) => s.text);
}

/** A minimal GLB: 12-byte header plus one JSON chunk padded with spaces. */
function glb(json: unknown): Buffer {
  let body = JSON.stringify(json);
  while (body.length % 4 !== 0) body += ' ';
  const chunk = Buffer.from(body, 'utf8');
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + chunk.length, 8);
  head.writeUInt32LE(chunk.length, 12);
  head.write('JSON', 16, 'latin1');
  return Buffer.concat([head, chunk]);
}

function item(over: Partial<BoardItem> = {}): BoardItem {
  return {
    id: 'abcd1', kind: 'todo', text: 'Model the bar.', status: 'open', by: 'user:felix',
    at: '2026-11-29T10:00:00.000Z', ...over,
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

/** A git repo with one commit on `trunk`, so there is no 'main' branch. */
function gitRepo(root: string): void {
  git(root, 'init', '-q', '-b', 'trunk');
  git(root, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m',
    'one');
  git(root, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m',
    'two');
  git(root, 'branch', 'feat');
}

describe('scanStrings', () => {
  it('finds single, double and backtick literals with offsets and context', () => {
    const source = `const a = 'one';\nconst b = { text: "two" };\nconst c = \`three\`;\n`;
    const found = scanStrings(source);
    expect(found.map((s) => s.text)).toEqual(['one', 'two', 'three']);
    expect(found.map((s) => s.line)).toEqual([1, 2, 3]);
    expect(source.slice(found[1].start, found[1].end)).toBe('"two"');
    expect(found[0].ctx).toBe('const a =');
    expect(found[1].ctx).toBe('const b = { text:');
  });

  it('decodes escapes', () => {
    const source = String.raw`x('it\'s', "a \"b\"", 'tab\there', 'nl\n',`
      + String.raw` '\u00e9\x41\u{1F600}', 'back\\');`;
    expect(texts(source)).toEqual(['it\'s', 'a "b"', 'tab\there', 'nl\n', 'éA😀', 'back\\']);
  });

  it('skips line and block comments, quotes inside them included', () => {
    const source = [
      "// don't count 'this'",
      "/* nor 'this'",
      " or \"that\" */ const a = 'kept';",
      "const b = 'also'; // it's fine",
    ].join('\n');
    const found = scanStrings(source);
    expect(found.map((s) => s.text)).toEqual(['kept', 'also']);
    expect(found.map((s) => s.line)).toEqual([3, 4]);
  });

  it('keeps templates without ${ and drops those with one', () => {
    const source = 'const a = `plain\ntwo lines`;\nconst b = `has ${a} inside`;\n'
      + "const c = 'after';";
    const found = scanStrings(source);
    expect(found.map((s) => s.text)).toEqual(['plain\ntwo lines', 'after']);
    expect(found.map((s) => s.line)).toEqual([1, 4]);
  });

  it('finds the quoted literals inside ${ } and counts lines through it', () => {
    const source = [
      'const a = `x ${f({ k: \'inner one\' })}',
      '${`nested ${deep} tpl`} ${`clean nested`}`;',
      "const b = 'last';",
    ].join('\n');
    const found = scanStrings(source);
    expect(found.map((s) => s.text)).toEqual(['inner one', 'clean nested', 'last']);
    expect(found.map((s) => s.line)).toEqual([1, 2, 3]);
  });

  it('counts lines across line continuations and multi-line templates', () => {
    const source = "const a = 'one \\\ntwo';\nconst b = `x\ny\nz`;\nconst c = 'c';";
    const found = scanStrings(source);
    expect(found.map((s) => s.text)).toEqual(['one two', 'x\ny\nz', 'c']);
    expect(found.map((s) => s.line)).toEqual([1, 3, 6]);
  });

  it('gives up on an unterminated quote at the line end and goes on', () => {
    const found = scanStrings("const a = 'open\nconst b = 'closed';");
    expect(found.map((s) => s.text)).toEqual(['closed']);
    expect(found[0].line).toBe(2);
  });

  it('treats a regex literal as code', () => {
    expect(texts("const re = /'/g; const s = 'Hello there.';")).toEqual(['Hello there.']);
    expect(texts("s.replace(/'/g, 'x')")).toEqual(['x']);
    expect(texts("if (/'/.test(x)) y = 'Hello there.';")).toEqual(['Hello there.']);
    expect(texts("const r = /a\\/*b/; const s = 'Hello there.';")).toEqual(['Hello there.']);
    expect(texts("const r = /[/']/g; const s = 'Hi there.';")).toEqual(['Hi there.']);
    expect(texts("function f(s) { return /\"/.test(s) ? 'Yes it is.' : 'No.'; }"))
      .toEqual(['Yes it is.', 'No.']);
    expect(texts(".replace(/[&<>\"']/g, (c) => ({ '&': '&amp;' })[c])")).toEqual(['&', '&amp;']);
  });

  it('keeps divisions as divisions', () => {
    expect(texts("const a = b / 2 / c; const s = 'one';")).toEqual(['one']);
    expect(texts("const a = (x) / 3; const t = arr[1] / 'x'.length;")).toEqual(['x']);
  });

  it('gives a CRLF template its JavaScript value', () => {
    expect(texts('const a = `one\r\ntwo`;')).toEqual(['one\ntwo']);
  });

  it('reads a line continuation in a CRLF file and counts its line', () => {
    const found = scanStrings("const a = ['one \\\r\ntwo', 'Next one.'];\r\nconst b = 'x';");
    expect(found.map((s) => s.text)).toEqual(['one two', 'Next one.', 'x']);
    expect(found.map((s) => s.line)).toEqual([1, 2, 3]);
  });

  it('does not throw on String.raw with a backslash-u path or an open \\u{', () => {
    expect(() => scanStrings('const p = String.raw`C:\\users\\felix`;')).not.toThrow();
    expect(() => scanStrings('const p = String.raw`\\u{12`;')).not.toThrow();
    expect(texts("const q = 'after';")).toEqual(['after']);
  });
});

describe('isProse and loreStrings', () => {
  it('accepts sentences and exclamations', () => {
    expect(isProse('Hello there, crew.')).toBe(true);
    expect(isProse('Davai!')).toBe(true);
    expect(isProse('Questions?')).toBe(true);
    expect(isProse('Olá Madeira')).toBe(true);
  });

  it('rejects ids, paths, urls, numbers and MIME types', () => {
    for (const text of ['gigi', 'npc:gigi', 'assets/models/x.glb', './lines.data', '../a b',
      'https://wavlake.com/x y', 'file.glb.', '42', '1 000', '', 'e.g.',
        'audio/ogg; codecs=opus', '(prefers-reduced-motion: reduce)']) {
      expect(isProse(text), text).toBe(false);
    }
  });

  it('leaves out type-union members, the same text used as an id, and import specifiers', () => {
    const source = [
      "import { say } from './say words';",
      "export type Speaker = 'Avó Lurdes' | 'Dona Graça';",
      "say('Avó Lurdes', 'Bom dia, menino.');",
      "say('Dona Graça', 'Fresh bread today.');",
      "const x = await import('./dynamic words');",
    ].join('\n');
    expect(loreStrings(source).map((s) => s.text)).toEqual(['Bom dia, menino.',
      'Fresh bread today.']);
  });
});

describe('encodeLiteral', () => {
  it('escapes the quote, backslashes and control characters per style', () => {
    expect(encodeLiteral("it's", "'")).toBe("'it\\'s'");
    expect(encodeLiteral('say "hi"', '"')).toBe('"say \\"hi\\""');
    expect(encodeLiteral("it's", '"')).toBe('"it\'s"');
    expect(encodeLiteral('a\\b', "'")).toBe("'a\\\\b'");
    expect(encodeLiteral('a\nb\tc\r', "'")).toBe("'a\\nb\\tc\\r'");
    expect(encodeLiteral('a\nb `c` ${d}', '`')).toBe('`a\nb \\`c\\` \\${d}`');
  });

  it('round-trips through the scanner and through JavaScript', () => {
    const samples = ["it's \"quoted\"", 'back\\slash', 'two\nlines\ttab', '`tick` ${x} $', 'é 😀'];
    for (const quote of ["'", '"', '`']) {
      for (const text of samples) {
        const literal = encodeLiteral(text, quote);
        expect(scanStrings(`const a = ${literal};`)[0].text).toBe(text);
        expect(new Function(`return ${literal};`)()).toBe(text);
      }
    }
  });
});

describe('normalizePath', () => {
  it('keeps clean repo paths and turns backslashes into slashes', () => {
    expect(normalizePath('apps/web/src/npc/flx.data.ts')).toBe('apps/web/src/npc/flx.data.ts');
    expect(normalizePath('docs\\cde\\notes on it.md')).toBe('docs/cde/notes on it.md');
  });

  it('refuses dot, empty, absolute, drive, colon, trailing dot or space and odd characters', () => {
    for (const file of ['', '.', 'a/./b.ts', 'a/../b.ts', '../b.ts', 'a//b.ts', '/a/b.ts', 'a/b/',
      'C:/a.ts', 'C:a.ts', 'docs/a.md::$DATA', 'docs/a.md.', 'docs/a.md ', 'docs /a.md',
      'docs/a*.md', 'docs/a?.md', 'docs/a\u0000.md', '\\\\server\\share\\a.md', 7, null]) {
      expect(normalizePath(file), String(file)).toBeNull();
    }
  });
});

describe('replaceString', () => {
  const source = [
    "export const A = { text: 'Hello there.' };",
    'export const B = "Same words.";',
    "export const C = 'Same words.';",
    'export const D = `Tick tock.`;',
  ].join('\n');
  const base = textHash(source);

  it('replaces the literal on its line and keeps its quote style', () => {
    const next = replaceString(source, 1, 'Hello there.', "It's me.");
    expect(next.split('\n')[0]).toBe("export const A = { text: 'It\\'s me.' };");
    expect(replaceString(source, 2, 'Same words.', 'New.', base).split('\n')[1])
      .toBe('export const B = "New.";');
    expect(replaceString(source, 3, 'Same words.', 'New.', base).split('\n')[2])
      .toBe("export const C = 'New.';");
    expect(replaceString(source, 4, 'Tick tock.', 'a `b`').split('\n')[3])
      .toBe('export const D = `a \\`b\\``;');
  });

  it('finds a unique literal when the line is stale and holds no literal now', () => {
    const moved = `// a new first line\n${source}`;
    expect(replaceString(moved, 1, 'Hello there.', 'Moved.').split('\n')[1]).toContain("'Moved.'");
  });

  it('refuses a repeated text without a matching base, and a missing one', () => {
    expect(() => replaceString(source, 2, 'Same words.', 'x')).toThrow(/repeats/);
    expect(() => replaceString(source, 3, 'Same words.', 'x', 'stale0000000'))
      .toThrow(/changed on disk/);
    expect(() => replaceString(source, 9, 'Same words.', 'x',
      base)).toThrow(/not found on its line/);
    expect(() => replaceString(source, 1, 'Gone.', 'x')).toThrow(/not found/);
  });

  it('never moves a stale edit onto another copy of a repeated text', () => {
    const file = "const a = [\n  'New line.',\n  'Ok then.',\n  'Ok then.',\n];\n";
    expect(() => replaceString(file, 3, 'Ok then.', 'EDIT')).toThrow(/repeats/);
    expect(replaceString(file, 4, 'Ok then.', 'EDIT', textHash(file)))
      .toBe("const a = [\n  'New line.',\n  'Ok then.',\n  'EDIT',\n];\n");
  });

  it('refuses a stale edit whose line now holds another literal', () => {
    // The user meant line 5; someone edited it already, the same text is left on line 6.
    const file = "const a = 1;\n\nconst b = 2;\n\nconst x = 'Yes.';\nconst y = 'Yes, sure.';\n";
    expect(() => replaceString(file, 5, 'Yes, sure.', 'EDIT')).toThrow(/holds other text/);
  });

  it('never relocates a unique literal when the supplied file hash is stale', () => {
    const stale = textHash('// Previous revision\n' + source);
    for (const line of [1, 999999]) {
      expect(() => replaceString(source, line, 'Hello there.', 'Moved.', stale))
        .toThrow(/changed on disk/);
    }
  });

  it('refuses a replay: the new text is in the file already', () => {
    const file = "const a = 'Aye, captain.';\nconst b = 'Yes, sure.';\n";
    expect(() => replaceString(file, 2, 'Yes, sure.',
      'Aye, captain.')).toThrow(/already in the file/);
  });

  it('refuses a literal that is not prose and a type-union id', () => {
    const file = "import { x } from '../util/random';\n"
      + "type S = 'Avó Lurdes' | 'B';\nsay('Avó Lurdes');\n";
    expect(() => replaceString(file, 1, '../util/random', 'Broken import.',
      textHash(file))).toThrow();
    expect(() => replaceString(file, 3, 'Avó Lurdes', 'Renamed one', textHash(file))).toThrow();
  });

  it('writes a multi-line template with the line ends of a CRLF file', () => {
    const file = 'const a = `uno\r\ndos`;\r\nconst b = 1;\r\n';
    expect(scanStrings(file)[0].text).toBe('uno\ndos');
    expect(replaceString(file, 1, 'uno\ndos', 'tres\ncuatro'))
      .toBe('const a = `tres\r\ncuatro`;\r\nconst b = 1;\r\n');
    expect(() => replaceString(file, 1, 'uno\ndos', 'x',
      textHash('const a = `uno\ndos`;\nconst b = 1;\n')))
      .not.toThrow();
  });
});

describe('headerDoc', () => {
  it('takes the first sentence of the leading block comment', () => {
    expect(headerDoc('/**\n * Lines of Gigi. More later.\n */\nexport {};')).toBe('Lines of Gigi.');
    expect(headerDoc('\n/** One line only */')).toBe('One line only');
    expect(headerDoc('"""Python tool. Second."""\n')).toBe('Python tool.');
  });

  it('is empty without a leading block comment', () => {
    expect(headerDoc("import x from 'y';\n/** Late. */")).toBe('');
    expect(headerDoc('// line comment.\n')).toBe('');
  });

  it('caps the length at 220 characters', () => {
    expect(headerDoc(`/** ${'word '.repeat(100)} */`).length).toBe(220);
  });

  it('does not cut at an exclamation-mark game name', () => {
    expect(headerDoc('/** The flat (3.2): CATCH! at the door, and the day card. More. */'))
      .toBe('The flat (3.2): CATCH! at the door, and the day card.');
    expect(headerDoc('/** Done! Next part. */')).toBe('Done!');
  });

  it('reads a docstring after leading # or // comment lines', () => {
    expect(headerDoc('# /// script\n# deps = []\n# ///\n"""Measure rides. More."""\n'))
      .toBe('Measure rides.');
    expect(headerDoc('// @ts-nocheck\n/** Typed later. */\n')).toBe('Typed later.');
  });
});

describe('readGlbInfo', () => {
  it('counts triangles, parts, joints and clips from the JSON chunk', () => {
    const dir = tempDir();
    const path = put(dir, 'a.glb', glb({
      asset: { version: '2.0', copyright: 'CC0 test' },
      accessors: [{ count: 36 }, { count: 24 }, { count: 9 }],
      meshes: [
        { primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] },
        { primitives: [{ attributes: { POSITION: 2 } }, { attributes: { POSITION: 1 }, mode: 1 }] },
      ],
      materials: [{}, {}],
      images: [{}],
      skins: [{ joints: [0, 1, 2] }, { joints: [0, 1, 2, 3, 4] }],
      animations: [{ name: 'idle' }, {}],
      extensionsUsed: ['EXT_meshopt_compression'],
    }));
    expect(readGlbInfo(path)).toEqual({
      triangles: 15, meshes: 2, materials: 2, textures: 1, joints: 5, clips: ['idle', 'clip 1'],
      copyright: 'CC0 test', extensions: ['EXT_meshopt_compression'],
    });
  });

  it('counts strip and fan primitives', () => {
    const dir = tempDir();
    for (const mode of [5, 6]) {
      const path = put(dir, `m${mode}.glb`, glb({
        accessors: [{ count: 4 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 },
          mode }] }],
      }));
      expect(readGlbInfo(path)?.triangles).toBe(2);
    }
  });

  it('reads an empty scene as zeros', () => {
    const path = put(tempDir(), 'e.glb', glb({ asset: { version: '2.0' } }));
    expect(readGlbInfo(path)).toEqual({
      triangles: 0, meshes: 0, materials: 0, textures: 0, joints: 0, clips: [], copyright: '',
      extensions: [],
    });
  });

  it('returns null for files that are not a GLB', () => {
    const dir = tempDir();
    expect(readGlbInfo(put(dir, 'short.glb', 'glTF'))).toBeNull();
    expect(readGlbInfo(put(dir, 'text.glb', 'not a binary gltf file at all'))).toBeNull();
    const broken = glb({ asset: {} });
    broken.write('{{{{', 20, 'latin1');
    expect(readGlbInfo(put(dir, 'broken.glb', broken))).toBeNull();
    expect(readGlbInfo(put(dir, 'null.glb', glb(null)))).toBeNull();
    expect(readGlbInfo(join(dir, 'missing.glb'))).toBeNull();
  });

  it('does not throw on malformed primitives, skins and names', () => {
    const dir = tempDir();
    for (const json of [{ meshes: [{ primitives: [{}] }] }, { skins: [{}] }, { meshes: [null, 4] },
      { meshes: [{ primitives: 'x' }], animations: [{ name: 5 }], asset: 'x' }]) {
      const path = put(dir, 'bad.glb', glb(json));
      expect(() => readGlbInfo(path)).not.toThrow();
      expect(readGlbInfo(path)?.triangles).toBe(0);
    }
  });

  it('refuses a JSON chunk that claims more bytes than the file has, without allocating', () => {
    const head = glb({});
    head.writeUInt32LE(0x7ff00000, 12);
    const before = process.memoryUsage().rss;
    expect(readGlbInfo(put(tempDir(), 'huge.glb', head))).toBeNull();
    expect(process.memoryUsage().rss - before).toBeLessThan(200 << 20);
  });
});

describe('openInCanon', () => {
  const canon = [
    '# CLAUDE.md',
    '## Fixed decisions',
    '- Name: Felix decides. Clarification is still open.',
    '- Everything is settled here.',
    '- The open world comes first, this is open world work.',
    '- Pablo has no avatar yet and his opt-in is still open.',
    '## Assumptions by Claude, not yet confirmed',
    '- Day plan Mon kick-off.',
    '  - Nested assumption.',
    '## Language',
    '- Talk in German. Open: the ship name.',
  ].join('\n');

  it('lists open markers and every assumption bullet with its line', () => {
    expect(openInCanon(canon)).toEqual([
      { line: 3, text: 'Name: Felix decides. Clarification is still open.' },
      { line: 6, text: 'Pablo has no avatar yet and his opt-in is still open.' },
      { line: 8, text: 'Day plan Mon kick-off.' },
      { line: 9, text: 'Nested assumption.' },
      { line: 11, text: 'Talk in German. Open: the ship name.' },
    ]);
  });

  it('cuts long lines around the marker', () => {
    const row = `- ${'x'.repeat(400)} is still open ${'y'.repeat(400)}`;
    const [hit] = openInCanon(`## A\n${row}`);
    expect(hit.text.startsWith('… ')).toBe(true);
    expect(hit.text).toContain('is still open');
    expect(hit.text.length).toBe(322);
  });

  it('does not list "is open-source" as an open point', () => {
    expect(openInCanon('## A\n- The engine is open-source.')).toEqual([]);
  });

  it('lists "stays open", "server: open.", clarifications and things Felix still delivers', () => {
    const text = [
      '## A',
      '- Scale: island scale stays open.',
      '- Which server: open.',
      '- Name and brand: clarification with Gigi open.',
      '- Hosts: a Captain (name still to come from Felix).',
      '- Rudi: nothing is written until Felix delivers details.',
    ].join('\n');
    expect(openInCanon(text).map((o) => o.line)).toEqual([2, 3, 4, 5, 6]);
  });
});

describe('changeBoard', () => {
  it('adds, replaces in place and removes by id', () => {
    const one = changeBoard([], 'put', item());
    expect(one).toEqual([item()]);
    const two = changeBoard(one, 'put', item({ id: 'efgh2', text: 'Second.' }));
    const edited = changeBoard(two, 'put', item({ text: 'Edited.', status: 'done' }));
    expect(edited.map((it) => [it.id, it.text, it.status])).toEqual([
      ['abcd1', 'Edited.', 'done'], ['efgh2', 'Second.', 'open'],
    ]);
    expect(changeBoard(edited, 'remove', item()).map((it) => it.id)).toEqual(['efgh2']);
    expect(changeBoard(edited, 'remove', item({ id: 'zzzz9' }))).toHaveLength(2);
  });

  it('refuses a bad id, an empty text or an author without a prefix', () => {
    expect(() => changeBoard([], 'put', item({ id: 'ab' }))).toThrow(/needs an id/);
    expect(() => changeBoard([], 'put', item({ id: 'a/b/c/d' }))).toThrow(/needs an id/);
    expect(() => changeBoard([], 'put', item({ text: '  ' }))).toThrow(/needs an id/);
    expect(() => changeBoard([], 'put', item({ by: 'felix' }))).toThrow(/needs an id/);
    expect(changeBoard([], 'put', item({ by: 'auto:scanner' }))).toHaveLength(1);
  });

  it('accepts an LLM author with the model in its name', () => {
    expect(changeBoard([], 'put', item({ by: 'auto:llm:qwen3' }))).toHaveLength(1);
  });

  it('refuses an unknown op, kind, status, time or a non-string id and ref', () => {
    const op = 'delete' as unknown as 'put';
    expect(() => changeBoard([], op, item())).toThrow(/put or remove/);
    expect(() => changeBoard([], 'put', item({ kind: 'evil' as 'todo' }))).toThrow(/kind/);
    expect(() => changeBoard([], 'put', item({ status: 'wip' as 'open' }))).toThrow(/kind/);
    expect(() => changeBoard([], 'put', item({ at: 'yesterday' }))).toThrow(/ISO/);
    expect(() => changeBoard([], 'put', item({ at: 7 as unknown as string }))).toThrow(/ISO/);
    expect(() => changeBoard([], 'put', item({ ref: 5 as unknown as string }))).toThrow(/ISO/);
    expect(() => changeBoard([], 'put',
      item({ id: 12345 as unknown as string }))).toThrow(/needs an id/);
  });

  it('stores known fields only', () => {
    const extra = { ...item({ ref: 'npc:gigi' }), extra: 'xxxx' } as BoardItem;
    expect(Object.keys(changeBoard([], 'put', extra)[0]).sort())
      .toEqual(['at', 'by', 'id', 'kind', 'ref', 'status', 'text']);
  });
});

describe('isLoreFile and isLoreDoc', () => {
  it('allows data files below apps/web/src except the CDE itself', () => {
    for (const file of ['apps/web/src/npc/flx.data.ts', 'apps/web/src/lockin/rooms/w1.words.ts',
      'apps/web/src/cinematic/script/lines.ts', 'apps/web/src/missions/rules.ts',
      'apps/web/src/collectibles/data.ts', 'apps/web/src/missions/games.ts']) {
      expect(isLoreFile(file), file).toBe(true);
    }
    expect(isLoreFile('apps/web/src/missions/page.ts')).toBe(false);
    for (const file of ['apps/web/src/cde/people.data.ts', 'apps/web/src/npc/npc.ts',
      'apps/web/scripts/x.data.ts', 'src/npc/flx.data.ts', 'apps/web/src/npc/outlines.ts']) {
      expect(isLoreFile(file), file).toBe(false);
    }
  });

  it('allows markdown below docs only', () => {
    expect(isLoreDoc('docs/STORY-BIBLE.md')).toBe(true);
    expect(isLoreDoc('docs/cde/notes on it.md')).toBe(true);
    for (const file of ['CLAUDE.md', 'docs/../CLAUDE.md', 'docs/a.txt', '/docs/a.md',
      'docs/cde/board.json', 'docs\\a.md', 'docs//a.md', 'docs/./a.md']) {
      expect(isLoreDoc(file), file).toBe(false);
    }
  });

  it('rejects dot segments, empty segments and case variants of the CDE folder', () => {
    for (const file of ['apps/web/src/../../../../outside.data.ts',
      'apps/web/src/./cde/people.data.ts',
      'apps/web/src//cde/people.data.ts', 'apps/web/src/x/../cde/people.data.ts',
      'apps/web/src/CDE/people.data.ts', 'apps/web/src/npc/flx.data.ts.',
        'apps\\web\\src\\a.data.ts']) {
      expect(isLoreFile(file), file).toBe(false);
    }
  });
});

describe('textHash', () => {
  it('is the first 12 hex chars of sha1', () => {
    expect(textHash('')).toBe('da39a3ee5e6b');
    expect(textHash('abc')).toBe('a9993e364706');
    expect(textHash('a\r\nb')).not.toBe(textHash('a\nb'));
  });
});

describe('applyChange', () => {
  const LORE = 'apps/web/src/npc/gigi.data.ts';
  const loreText = [
    '/** Lines of Gigi. */',
    "import { x } from '../util/random';",
    "export const LINES = [{ speaker: 'GIGI', text: 'Welcome aboard, crew.' },",
    "  { speaker: 'GIGI', text: 'Same again.' }, { text: 'Same again.' }];",
    '',
  ].join('\n');
  const DOC = 'docs/STORY.md';
  const docText = '# Story\r\n\r\nOld text.\r\n';

  function repo(): string {
    const root = join(tempDir(), 'repo');
    put(root, LORE, loreText);
    put(root, DOC, docText);
    return root;
  }

  it('edits one string literal in a lore file', () => {
    const root = repo();
    const wrote = applyChange(root, {
      type: 'string', file: LORE, line: 3, old: 'Welcome aboard, crew.',
      text: "Welcome, it's Gigi.",
    });
    expect(wrote).toBe(LORE);
    const next = readFileSync(join(root, LORE), 'utf8');
    expect(next).toBe(loreText.replace("'Welcome aboard, crew.'", "'Welcome, it\\'s Gigi.'"));
  });

  it('accepts a Windows path for the lore file', () => {
    const root = repo();
    expect(applyChange(root, {
      type: 'string', file: LORE.replace(/\//g, '\\'), line: 3, old: 'Welcome aboard, crew.',
      text: 'Hi.',
    })).toBe(LORE);
  });

  it('refuses strings outside lore files, empty texts and ambiguous literals', () => {
    const root = repo();
    put(root, 'apps/web/src/npc/npc.ts', "export const A = 'Hello there.';\n");
    put(root, 'apps/web/src/cde/people.data.ts', "export const A = 'Hello there.';\n");
    const base = { type: 'string' as const, line: 1, old: 'Hello there.', text: 'Changed.' };
    expect(() => applyChange(root, { ...base, file: 'apps/web/src/npc/npc.ts' }))
      .toThrow(/Not an editable lore file/);
    expect(() => applyChange(root, { ...base, file: 'apps/web/src/cde/people.data.ts' }))
      .toThrow(/Not an editable lore file/);
    expect(() => applyChange(root, { ...base, file: 'apps/web/src/npc/missing.data.ts' }))
      .toThrow(/Not an editable lore file/);
    expect(() => applyChange(root, {
      type: 'string', file: LORE, line: 3, old: 'Welcome aboard, crew.', text: '  \n ',
    })).toThrow(/Empty text/);
    expect(() => applyChange(root, {
      type: 'string', file: LORE, line: 9, old: 'Same again.', text: 'Once.',
    })).toThrow(/repeats/);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(loreText);
  });

  const twice = "export const A = [\n  'Same again.',\n  'Same again.',\n];\n";

  it('edits one copy of a repeated text when the base matches, never two on one line', () => {
    const root = repo();
    put(root, LORE, twice);
    applyChange(root, {
      type: 'string', file: LORE, line: 3, old: 'Same again.', text: 'Once.', base: textHash(twice),
    });
    expect(readFileSync(join(root, LORE), 'utf8'))
      .toBe("export const A = [\n  'Same again.',\n  'Once.',\n];\n");
    put(root, LORE, loreText);
    expect(() => applyChange(root, {
      type: 'string', file: LORE, line: 4, old: 'Same again.', text: 'Once.',
        base: textHash(loreText),
    })).toThrow(/not unique on its line/);
  });

  it('accepts the LF base of a CRLF lore file and keeps its line ends', () => {
    const root = repo();
    put(root, LORE, twice.replace(/\n/g, '\r\n'));
    applyChange(root, {
      type: 'string', file: LORE, line: 2, old: 'Same again.', text: 'Once.', base: textHash(twice),
    });
    expect(readFileSync(join(root, LORE), 'utf8'))
      .toBe("export const A = [\r\n  'Once.',\r\n  'Same again.',\r\n];\r\n");
  });

  it('refuses a lore path that leaves the repo or enters the CDE by dots, slashes or case', () => {
    const root = repo();
    const outside = put(dirname(root), 'outside.data.ts', "export const A = 'Hello there.';\n");
    const cde = put(root, 'apps/web/src/cde/people.data.ts', "export const A = 'Hello there.';\n");
    for (const file of ['apps/web/src/../../outside.data.ts', 'apps/web/src/./cde/people.data.ts',
      'apps/web/src//cde/people.data.ts', 'apps/web/src/x/../cde/people.data.ts',
      'apps/web/src/CDE/people.data.ts', 'apps/web/src/npc/GIGI.data.ts', `${root}/${LORE}`]) {
      expect(() => applyChange(root, {
        type: 'string', file, line: 1, old: 'Hello there.', text: 'Owned.',
      }), file).toThrow(/Not an editable lore file/);
    }
    expect(readFileSync(outside, 'utf8')).toContain('Hello there.');
    expect(readFileSync(cde, 'utf8')).toContain('Hello there.');
  });

  it('refuses to rewrite a literal that is not prose', () => {
    const root = repo();
    expect(() => applyChange(root, {
      type: 'string', file: LORE, line: 2, old: '../util/random', text: 'Broken import.',
    })).toThrow();
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(loreText);
  });

  it('refuses a replay of an applied string change', () => {
    const root = repo();
    const change: Change = {
      type: 'string', file: LORE, line: 3, old: 'Welcome aboard, crew.', text: 'Ahoy.',
      base: textHash(loreText),
    };
    applyChange(root, change);
    const after = readFileSync(join(root, LORE), 'utf8');
    expect(() => applyChange(root, change)).toThrow();
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(after);
  });

  it('saves a document against its hash and keeps its CRLF line ends', () => {
    const root = repo();
    const wrote = applyChange(root, {
      type: 'doc', file: DOC, base: textHash(docText), text: '# Story\r\n\r\nNew text.\r\n',
    });
    expect(wrote).toBe(DOC);
    expect(readFileSync(join(root, DOC), 'utf8')).toBe('# Story\r\n\r\nNew text.\r\n');
  });

  it('accepts the LF base of a CRLF document and LF text, and keeps a BOM', () => {
    const root = repo();
    applyChange(root, {
      type: 'doc', file: DOC, base: textHash(docText.replace(/\r\n/g, '\n')),
        text: '# Story\n\nB.\n',
    });
    expect(readFileSync(join(root, DOC), 'utf8')).toBe('# Story\r\n\r\nB.\r\n');
    put(root, 'docs/bom.md', '\uFEFF# Bom\n');
    applyChange(root, { type: 'doc', file: 'docs/bom.md', base: textHash('# Bom\n'),
      text: '# Bom 2\n' });
    expect(readFileSync(join(root, 'docs/bom.md'), 'utf8')).toBe('\uFEFF# Bom 2\n');
    put(root, 'docs/lf.md', '# Lf\n');
    applyChange(root, { type: 'doc', file: 'docs/lf.md', base: textHash('# Lf\n'),
      text: '# A\r\nb\r\n' });
    expect(readFileSync(join(root, 'docs/lf.md'), 'utf8')).toBe('# A\nb\n');
  });

  it('refuses a stale hash and paths outside docs', () => {
    const root = repo();
    put(root, 'CLAUDE.md', '# Canon\n');
    expect(() => applyChange(root, { type: 'doc', file: DOC, base: textHash('older'), text: 'x' }))
      .toThrow(/changed on disk/);
    for (const file of ['CLAUDE.md', 'docs/../CLAUDE.md', 'docs/missing.md', 'docs/a.txt',
      'docs/story.md', 'docs/STORY.md.']) {
      expect(() => applyChange(root, { type: 'doc', file, base: textHash('# Canon\n'), text: 'x' }),
        file).toThrow(/Not an editable document/);
    }
    expect(readFileSync(join(root, DOC), 'utf8')).toBe(docText);
    expect(readFileSync(join(root, 'CLAUDE.md'), 'utf8')).toBe('# Canon\n');
  });

  it('refuses to save an empty document', () => {
    const root = repo();
    expect(() => applyChange(root, { type: 'doc', file: DOC, base: textHash(docText), text: '' }))
      .toThrow(/Empty document/);
    expect(readFileSync(join(root, DOC), 'utf8')).toBe(docText);
  });

  it('refuses unknown change types, non-objects and malformed fields', () => {
    const root = repo();
    const bad = [
      { type: 'nope', file: DOC, base: textHash(docText), text: 'bogus\n' },
      null, 'string', [],
      { type: 'string', file: LORE, line: '3', old: 'Welcome aboard, crew.', text: 'x' },
      { type: 'string', file: LORE, line: 3, old: 'Welcome aboard, crew.', text: 5 },
      { type: 'doc', file: DOC, text: 'no base\n' },
      { type: 'board', op: 'delete', item: item() },
      { type: 'board', op: 'put', item: null },
    ];
    for (const change of bad) {
      expect(() => applyChange(root, change as unknown as Change),
        JSON.stringify(change)).toThrow();
    }
    expect(readFileSync(join(root, DOC), 'utf8')).toBe(docText);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(loreText);
    expect(existsSync(join(root, 'docs/cde/board.json'))).toBe(false);
  });

  it('creates, edits and removes board items in docs/cde/board.json', () => {
    const root = repo();
    const board = join(root, 'docs/cde/board.json');
    expect(existsSync(board)).toBe(false);
    applyChange(root, { type: 'board', op: 'remove', item: item() });
    expect(existsSync(board)).toBe(false);
    expect(applyChange(root, { type: 'board', op: 'put',
      item: item() })).toBe('docs/cde/board.json');
    applyChange(root, { type: 'board', op: 'put', item: item({ id: 'efgh2', kind: 'note' }) });
    applyChange(root, { type: 'board', op: 'put', item: item({ status: 'done' }) });
    let saved = JSON.parse(readFileSync(board, 'utf8')) as { items: BoardItem[] };
    expect(saved.items.map((it) => [it.id, it.status])).toEqual([['abcd1', 'done'], ['efgh2',
      'open']]);
    applyChange(root, { type: 'board', op: 'remove', item: item() });
    saved = JSON.parse(readFileSync(board, 'utf8')) as { items: BoardItem[] };
    expect(saved.items.map((it) => it.id)).toEqual(['efgh2']);
    expect(readFileSync(board, 'utf8').endsWith('}\n')).toBe(true);
  });

  it('refuses a board item without an author and leaves the board as it was', () => {
    const root = repo();
    applyChange(root, { type: 'board', op: 'put', item: item() });
    const before = readFileSync(join(root, 'docs/cde/board.json'), 'utf8');
    expect(() => applyChange(root, { type: 'board', op: 'put', item: item({ id: 'x2y3',
      by: '' }) }))
      .toThrow(/needs an id/);
    expect(readFileSync(join(root, 'docs/cde/board.json'), 'utf8')).toBe(before);
  });

  it('never overwrites a board.json that does not parse', () => {
    const root = repo();
    const board = put(root, 'docs/cde/board.json', '<<<<<<< HEAD\n{"items": []}\n');
    expect(() => applyChange(root, { type: 'board', op: 'put', item: item() })).toThrow();
    expect(readFileSync(board, 'utf8')).toBe('<<<<<<< HEAD\n{"items": []}\n');
  });
});

describe('applyChanges', () => {
  const LORE = 'apps/web/src/npc/talk.data.ts';
  const loreText = [
    'export const T = {',
    '  a: `one',
    'two`,',
    "  b: 'Yes, sure.',",
    "  c: 'Yes, sure.',",
    "  d: 'Fine then.',",
    '};',
    '',
  ].join('\n');
  const base = textHash(loreText);

  function repo(): string {
    const root = join(tempDir(), 'repo');
    put(root, LORE, loreText);
    return root;
  }

  it('lands every queued edit of one file on the literal the user saw', () => {
    const root = repo();
    const queue: Change[] = [
      { type: 'string', file: LORE, line: 2, old: 'one\ntwo', text: 'one two', base },
      { type: 'string', file: LORE, line: 5, old: 'Yes, sure.', text: 'EDIT-FOR-C', base },
      { type: 'string', file: LORE, line: 4, old: 'Yes, sure.', text: 'EDIT-FOR-B', base },
    ];
    expect(applyChanges(root, queue).map((r) => r.ok)).toEqual([true, true, true]);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe([
      'export const T = {', "  a: 'one two',".replace(/'/g, '`'), "  b: 'EDIT-FOR-B',",
      "  c: 'EDIT-FOR-C',", "  d: 'Fine then.',", '};', '',
    ].join('\n'));
  });

  it('applies nothing a second time', () => {
    const root = repo();
    put(root, 'docs/a.md', '# A\n');
    const queue: unknown[] = [
      { type: 'string', file: LORE, line: 2, old: 'one\ntwo', text: 'one two', base },
      { type: 'string', file: LORE, line: 4, old: 'Yes, sure.', text: 'Aye, captain.', base },
      { type: 'string', file: LORE, line: 6, old: 'Fine then.', text: 'Fine.' },
      { type: 'doc', file: 'docs/a.md', base: textHash('# A\n'), text: '# A2\n' },
      { type: 'board', op: 'put', item: item() },
    ];
    expect(applyChanges(root, queue).every((r) => r.ok)).toBe(true);
    const lore = readFileSync(join(root, LORE), 'utf8');
    const board = readFileSync(join(root, 'docs/cde/board.json'), 'utf8');
    const again = applyChanges(root, queue);
    expect(again.slice(0, 3).map((r) => r.ok)).toEqual([false, false, false]);
    expect(again[0].message).toMatch(/^Already applied/);
    expect(again[2].message).toMatch(/^Already applied/);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(lore);
    expect(readFileSync(join(root, 'docs/a.md'), 'utf8')).toBe('# A2\n');
    expect(readFileSync(join(root, 'docs/cde/board.json'), 'utf8')).toBe(board);
  });

  it('goes on after a bad entry and re-running after a partial failure edits nothing twice', () => {
    const root = repo();
    const queue: unknown[] = [
      { type: 'string', file: LORE, line: 4, old: 'Yes, sure.', text: 'Aye, captain.', base },
      null,
      { type: 'string', file: LORE, line: 6, old: 'Gone.', text: 'x', base },
      { type: 'board', op: 'put', item: item() },
    ];
    expect(applyChanges(root, queue).map((r) => r.ok)).toEqual([true, false, false, true]);
    const lore = readFileSync(join(root, LORE), 'utf8');
    expect(lore).toContain("b: 'Aye, captain.'");
    expect(lore).toContain("c: 'Yes, sure.'");
    applyChanges(root, queue);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(lore);
  });

  it('refuses the same literal edited twice in one batch', () => {
    const root = repo();
    const results = applyChanges(root, [
      { type: 'string', file: LORE, line: 6, old: 'Fine then.', text: 'One.', base },
      { type: 'string', file: LORE, line: 6, old: 'Fine then.', text: 'Two.', base },
    ]);
    expect(results.map((r) => r.ok)).toEqual([true, false]);
    expect(results[1].message).toMatch(/twice/);
  });
});

describe('check and apply CLI', () => {
  function run(root: string, args: string[]) {
    const out = spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8', env: { ...process.env, CDE_REPO: root },
    });
    return { code: out.status, lines: out.stdout.trim().split('\n') };
  }

  it('checks a batch in memory without Git or creating a board directory', () => {
    const root = tempDir();
    const file = 'apps/web/src/npc/cli.data.ts';
    const source = "export const A = 'Yes, sure.';\nexport const B = 'Yes, sure.';\n";
    const lore = put(root, file, source);
    const doc = put(root, 'docs/story.md', '# Story\r\n');
    const base = textHash(source);
    const changes = put(root, 'changes.json', JSON.stringify([
      { type: 'string', file, line: 1, old: 'Yes, sure.', text: 'First reply.', base },
      { type: 'string', file, line: 2, old: 'Yes, sure.', text: 'Second reply.', base },
      // This edit can only succeed if the preview includes the grouped edits above.
      { type: 'string', file, line: 1, old: 'First reply.', text: 'Updated reply.' },
      { type: 'doc', file: 'docs/story.md', base: textHash('# Story\n'), text: '# New\n' },
      { type: 'doc', file: 'docs/story.md', base: textHash('# New\n'), text: '# Final\n' },
      { type: 'board', op: 'put', item: item() },
    ]));
    expect(run(root, ['check', changes])).toEqual({
      code: 0, lines: [file, file, file, 'docs/story.md', 'docs/story.md', 'docs/cde/board.json']
        .map(path => 'ok    ' + path),
    });
    expect(readFileSync(lore, 'utf8')).toBe(source);
    expect(readFileSync(doc, 'utf8')).toBe('# Story\r\n');
    expect(existsSync(join(root, 'docs/cde'))).toBe(false);
  });

  it('checks stale and duplicate edits like apply and reports every target in order', () => {
    const root = tempDir();
    const file = 'apps/web/src/npc/cli.data.ts';
    const source = "export const A = 'Welcome home.';\n";
    const lore = put(root, file, source);
    const doc = put(root, 'docs/story.md', '# Story\n');
    const board = put(root, 'docs/cde/board.json', '[]');
    const edit = { type: 'string', file, line: 1, old: 'Welcome home.', text: 'Hi there.',
      base: textHash(source) };
    const queue = [
      edit, { ...edit, text: 'Duplicate.' },
      { type: 'doc', file: 'docs/story.md', base: 'stale', text: '# Outdated\n' },
      { ...edit, old: 'Old greeting.', text: 'Another greeting.', base: 'stale' },
      { ...edit, base: 'stale' },
      { type: 'board', op: 'put', item: item({ by: '' }) },
      { type: 'board', op: 'put', item: item() },
    ];
    const changes = put(root, 'mixed.json', JSON.stringify(queue));
    const result = run(root, ['check', changes]);
    expect(result.code).toBe(1);
    expect(result.lines).toEqual([
      'ok    ' + file, expect.stringContaining('skip  string ' + file + ': Same text edited twice'),
      expect.stringContaining('skip  doc docs/story.md: Document changed'),
      expect.stringContaining('skip  string ' + file + ': Lore file changed on disk'),
      expect.stringContaining('skip  string ' + file + ': Lore file changed on disk'),
      expect.stringContaining('skip  board docs/cde/board.json: Board item needs'),
      'ok    docs/cde/board.json',
    ]);
    expect(readFileSync(lore, 'utf8')).toBe(source);
    expect(readFileSync(doc, 'utf8')).toBe('# Story\n');
    expect(readFileSync(board, 'utf8')).toBe('[]');
    const checked = applyChanges(root, queue, 'check');
    expect(checked).toEqual(applyChanges(root, queue));
  });

  it('checks input format before processing any changes', () => {
    const root = tempDir();
    for (const path of [put(root, 'obj.json', '{}'), put(root, 'bad.json', '['),
      join(root, 'missing.json')]) {
      const result = run(root, ['check', path]);
      expect(result.code).toBe(2);
      expect(result.lines[0]).toContain('error ' + path + ':');
    }
    expect(run(root, ['check']).code).toBe(2);
  });

  it('checks every string base against the original file and validates removals', () => {
    const root = tempDir();
    const file = 'apps/web/src/npc/cli.data.ts';
    const source = "export const A = 'First reply.';\nexport const B = 'Second reply.';\n";
    const lore = put(root, file, source);
    const board = put(root, 'docs/cde/board.json', JSON.stringify({ items: [item()] }));
    const base = textHash(source);
    const edited = source.replace('First reply.', 'Updated.').replace('Second reply.', 'Correct.');
    const changes = put(root, 'changes.json', JSON.stringify([
      { type: 'string', file, base, line: 1, old: 'First reply.', text: 'Updated.' },
      { type: 'string', file, base: textHash(edited), line: 2, old: 'Correct.', text: 'Wrong.' },
      { type: 'string', file, base, line: 2, old: 'Second reply.', text: 'Correct.' },
      { type: 'board', op: 'remove', item: { id: item().id } },
      { type: 'board', op: 'remove', item: item({ id: '' }) },
    ]));
    gitRepo(root);
    for (const command of ['check', 'apply']) {
      const result = run(root, [command, changes]);
      expect(result.code).toBe(1);
      expect(result.lines).toEqual([
        'ok    ' + file, expect.stringContaining('Lore file changed on disk'), 'ok    ' + file,
        expect.stringContaining('Board item needs'), expect.stringContaining('Board item needs'),
      ]);
      expect(readFileSync(lore, 'utf8')).toBe(command === 'check' ? source : edited);
      expect(JSON.parse(readFileSync(board, 'utf8'))).toEqual({ items: [item()] });
    }
  });

  it('rejects an empty export for both commands', () => {
    const root = tempDir();
    gitRepo(root);
    const empty = put(root, 'empty.json', '[]');
    for (const command of ['check', 'apply']) {
      expect(run(root, [command, empty])).toEqual({
        code: 2, lines: ['error ' + empty + ': expected at least one change'],
      });
    }
  });

  it('prints one line per change, exits 0, 1 or 2, and edits nothing on a second run', () => {
    const root = join(tempDir(), 'repo');
    const LORE = 'apps/web/src/npc/cli.data.ts';
    const text = "export const A = 'Yes, sure.';\nexport const B = 'Yes, sure.';\n";
    put(root, LORE, text);
    const changes = put(root, 'changes.json', JSON.stringify([
      { type: 'string', file: LORE, line: 2, old: 'Yes, sure.', text: 'Aye.',
        base: textHash(text) },
      { type: 'board', op: 'put', item: item() },
    ]));
    gitRepo(root);
    git(root, 'switch', '-q', '-c', 'main');
    expect(run(root, ['apply', changes]).code).toBe(2);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(text);
    expect(existsSync(join(root, 'docs/cde/board.json'))).toBe(false);
    git(root, 'switch', '-q', 'feat');
    const first = run(root, ['apply', changes]);
    expect(first).toEqual({ code: 0, lines: [`ok    ${LORE}`, 'ok    docs/cde/board.json'] });
    const lore = readFileSync(join(root, LORE), 'utf8');
    expect(lore).toBe("export const A = 'Yes, sure.';\nexport const B = 'Aye.';\n");
    const second = run(root, ['apply', changes]);
    expect(second.code).toBe(1);
    expect(second.lines).toHaveLength(2);
    expect(second.lines[0]).toMatch(/^skip {2}string /);
    expect(readFileSync(join(root, LORE), 'utf8')).toBe(lore);

    const mixed = put(root, 'mixed.json', JSON.stringify([null, { type: 'board', op: 'remove',
      item: item() }]));
    expect(run(root, ['apply', mixed])).toEqual({
      code: 1, lines: ['skip  ?: A change must be an object', 'ok    docs/cde/board.json'],
    });
    expect(run(root, ['apply', put(root, 'obj.json', '{"changes": []}')]).code).toBe(2);
    expect(run(root, ['apply', put(root, 'bad.json', '[{')]).code).toBe(2);
    expect(run(root, ['apply', join(root, 'missing.json')]).code).toBe(2);
    expect(run(root, ['nothing']).code).toBe(2);
  });
});

describe('buildIndex', () => {
  function repo(): { root: string; pub: string } {
    const root = join(tempDir(), 'repo');
    const pub = join(root, 'apps/web/public');
    put(root, 'CLAUDE.md', '# Canon\n## A\n- Island scale stays open.\n');
    put(root, 'docs/x.md', [
      '# Title', '~~~', '# tilde fenced', '~~~', '````md', '```', '## inside four ticks', '```',
        '````',
      '## Real', '',
    ].join('\n'));
    put(root, 'apps/web/src/game.ts', '/** The game. */\nexport const A = 1;\n');
    put(root, 'apps/web/src/npc/a.ts', 'export const B = 2;\n');
    put(root, 'apps/web/src/npc/lines.data.ts',
      "/** Lines. */\nexport const L = 'Hello there.';\n");
    put(root, 'apps/web/tests/a.test.ts', 'import { x } from "../src/npc";\n');
    put(root, 'apps/web/tests/b.test.ts',
      "// see /src/npc/ and '/src/npc'\nimport '../src/game';\n");
    put(pub, 'assets/bad.glb', glb({ skins: [{}], meshes: [{ primitives: [{}] }] }));
    put(pub, 'assets/null.glb', glb(null));
    gitRepo(root);
    return { root, pub };
  }

  it('survives malformed GLBs, a board that does not parse and a repo without main', () => {
    const { root, pub } = repo();
    put(root, 'docs/cde/board.json', '<<<<<<< HEAD\n');
    const index = buildIndex({ repo: root, publicDir: pub, github: false });
    expect(index.assets.map((a) => [a.path, a.glb?.triangles ?? null])).toEqual([
      ['assets/bad.glb', 0], ['assets/null.glb', null],
    ]);
    expect(index.board.map((b) => b.id)).toEqual(['board-unreadable']);
    expect(index.git.branch).toBe('trunk');
    expect(index.git.branches.map((b) => b.name).sort()).toEqual(['feat', 'trunk']);
    expect(index.openInCanon.map((o) => o.line)).toEqual([3]);
  });

  it('reads a board of [] as empty and names a detached HEAD', () => {
    const { root, pub } = repo();
    put(root, 'docs/cde/board.json', '[]');
    git(root, 'checkout', '-q', '--detach', 'HEAD~1');
    const index = buildIndex({ repo: root, publicDir: pub, github: false });
    expect(index.board).toEqual([]);
    expect(index.git.branch).toMatch(/^\(detached [0-9a-f]{7,}\)$/);
  });

  it('counts lines, skips fenced headings and matches tests by their imports', () => {
    const { root, pub } = repo();
    const index = buildIndex({ repo: root, publicDir: pub, github: false });
    const doc = index.docs.find((d) => d.path === 'docs/x.md');
    expect(doc?.lines).toBe(10);
    expect(doc?.headings.map((h) => h.text)).toEqual(['Title', 'Real']);
    expect(index.docs.find((d) => d.path === 'CLAUDE.md')?.lines).toBe(3);
    const mod = (path: string) => index.modules.find((m) => m.path === path);
    expect(mod('apps/web/src')?.tests).toEqual(['b.test.ts']);
    expect(mod('apps/web/src/npc')?.tests).toEqual(['a.test.ts']);
    expect(mod('apps/web/src')?.lines).toBe(2);
    const lore = index.lore.find((f) => f.file === 'apps/web/src/npc/lines.data.ts');
    expect(lore?.hash).toBe(textHash("/** Lines. */\nexport const L = 'Hello there.';\n"));
  });

  it('never waits for GitHub', async () => {
    const { root, pub } = repo();
    const proxy = process.env.HTTPS_PROXY;
    process.env.HTTPS_PROXY = 'http://10.255.255.1:9';
    try {
      const started = Date.now();
      buildIndex({ repo: root, publicDir: pub, github: true });
      expect(Date.now() - started).toBeLessThan(3000);
      const waited = Date.now();
      await refreshGitHub(root);
      expect(Date.now() - waited).toBeLessThan(6000);
    } finally {
      if (proxy === undefined) delete process.env.HTTPS_PROXY;
      else process.env.HTTPS_PROXY = proxy;
    }
  }, 15000);
});

describe('setSpeakers', () => {
  /** Speaker of each offered lore string, by its text. */
  function speakers(source: string, resolve?: Parameters<typeof setSpeakers>[2]) {
    const strings = loreStrings(source);
    setSpeakers(source, strings, resolve);
    return Object.fromEntries(strings.map((s) => [s.text, s.speaker]));
  }

  it('reads a speaker, who or by key of the same object, also on another line', () => {
    const got = speakers([
      "const A = [{ speaker: 'GIGI', text: 'Hello there.' }, { who: 'you', text: 'Hi, you.' },",
      '  {',
      "    by: 'Pablo',",
      "    // a comment with speaker: 'NOPE'",
      "    text: 'He said it twice.',",
      '  },',
      "  { speaker: null, text: 'A caption box.', note: 'Context for Felix, not spoken.' }];",
    ].join('\n'));
    expect(got).toEqual({
      'Hello there.': 'GIGI', 'Hi, you.': 'you', 'He said it twice.': 'Pablo',
      'A caption box.': null, 'Context for Felix, not spoken.': undefined,
    });
  });

  it('gives a speaker without text key to spoken keys only, and by only next to a text', () => {
    const got = speakers([
      "const K = { speaker: 'Dona Graça', title: 'Sats and stamps here', offer: 'Card? Cut.',",
      "  after: 'Nobody prints these.' };",
      "const F = { by: 'felix-bot', basis: 'measured on the bench' };",
      "const W = { speaker: 'The speaker starts the soundtrack', cat: 'The cat sits down.' };",
    ].join('\n'));
    expect(got).toEqual({
      'Dona Graça': undefined, 'Sats and stamps here': undefined,
      'Card? Cut.': 'Dona Graça', 'Nobody prints these.': 'Dona Graça',
      'measured on the bench': undefined, 'The speaker starts the soundtrack': undefined,
      'The cat sits down.': undefined,
    });
  });

  it('resolves names from constants of the file and from imports', () => {
    const got = speakers([
      "import { DRIVER, OTHER as O } from './data';",
      "import type { T } from './types';",
      "const YOU = 'YOU';",
      "const L = [{ speaker: DRIVER, text: 'Card or cash.' }, { speaker: YOU, text: 'Sats, ok?' },",
      "  { speaker: O, text: 'Who is that?' }, { speaker: UNKNOWN, text: 'Nobody knows me.' }];",
    ].join('\n'), (spec) => (spec === './data'
      ? moduleConsts("export const DRIVER = 'Senhor Tó';\nexport const OTHER = 'Zé';\n") : null));
    expect(got).toEqual({
      'Card or cash.': 'Senhor Tó', 'Sats, ok?': 'YOU', 'Who is that?': 'Zé',
      'Nobody knows me.': undefined,
    });
  });

  it('reads an array under lines in an object with a name or id', () => {
    const got = speakers([
      "const NPCS = [{ id: 'jin', name: 'Jin', lines: ['One fan. Write that down.'] },",
      "  { id: 'secrab', lines: [",
      "    'Not related. Please stop asking.',",
      '  ] },',
      "  { strayM: 25, lines: ['The rabbit went the other way.'] },",
      "  { name: 'Jo', other: ['Not a line list here.'] }];",
    ].join('\n'));
    expect(got).toEqual({
      'One fan. Write that down.': 'Jin', 'Not related. Please stop asking.': 'secrab',
      'The rabbit went the other way.': undefined, 'Not a line list here.': undefined,
    });
  });

  it('reads helper calls whose result names the speaker', () => {
    const got = speakers([
      "const M = 'Mapsky';",
      "const say = (who: Speaker, text: string): LineDef => ({ who, kind: 'say', text });",
      "const cap = (text: string): LineDef => ({ who: null, kind: 'caption', text });",
      'const stage = (text: string, screen?: S): B =>',
      '  screen ? { speaker: null, text, screen } : { speaker: null, text };',
      'function line(id: string, text: string) { return { id, text }; }',
      "const A = [say(M, 'Good afternoon, all.'), say('BitBlitBoi', \"He's going to.\"),",
      "  cap('The room laughs.'), stage('(Long pause, the fan hums.)'),",
      "  line('d01', 'Welcome to the cowork.'), other('Me', 'Not a helper call.')];",
    ].join('\n'));
    expect(got).toEqual({
      'Good afternoon, all.': 'Mapsky', "He's going to.": 'BitBlitBoi',
      'The room laughs.': null, '(Long pause, the fan hums.)': null,
      'Welcome to the cowork.': undefined, 'Not a helper call.': undefined,
    });
  });

  it('reads keys of the SPEAKERS map and ignores look-alikes inside strings', () => {
    const got = speakers([
      "export const SPEAKERS = { gigi: 'GIGI', builder: 'YOU' } as const;",
      "const B = [{ id: 'jar', gigi: 'Say it and a sat goes in.', builder: 'Uh, two sats.' }];",
      "const S = 'speaker: \"GIGI\", text: fake one.';",
      "const T = `{ who: 'x', text: 'in a template' }`;",
    ].join('\n'));
    expect(got).toEqual({
      'Say it and a sat goes in.': 'GIGI', 'Uh, two sats.': 'YOU',
      'speaker: "GIGI", text: fake one.': undefined,
      "{ who: 'x', text: 'in a template' }": undefined,
    });
  });

  it('names the speaker of unset texts by field rules, under a const or a property', () => {
    const source = [
      "const FLX_NAME = 'FLX600';",
      "export const FLX = { quips: [{ id: 'a', line: 'Six weeks, no salary.', note: 'Not this.',",
      "  reaction: { by: 'Pablo', text: 'True.' } }], other: [{ line: 'Not a quip at all.' }] };",
      "const line = (id: string, text: string) => ({ id, text });",
      "export const DAILY: readonly X[] = [line('d01', 'Welcome to the cowork, all.')];",
    ].join('\n');
    const strings = loreStrings(source);
    setSpeakers(source, strings, undefined, [
      { under: 'quips', key: 'line', speaker: 'FLX_NAME' },
      { under: 'DAILY', key: null, speaker: 'Mapsky' },
    ]);
    expect(Object.fromEntries(strings.map((s) => [s.text, s.speaker]))).toEqual({
      'Six weeks, no salary.': 'FLX600', 'Not this.': undefined, 'True.': 'Pablo',
      'Not a quip at all.': undefined, 'Welcome to the cowork, all.': 'Mapsky',
    });
  });
});

describe('setStages', () => {
  it('maps each GAMES entry to the functions it calls and tags texts with their function', () => {
    const source = [
      "export function node<K extends keyof M>(tag: K, text = '') { return text; }",
      'function invite({ tell }: Stage) {',
      "  tell('Same invitation. Same signature.');",
      '}',
      'function relay({ tell }: Stage) {',
      "  node('strong', 'Match point at the Lido.');",
      '  invite({ tell });',
      '}',
      "export function cards() { return 'Buy a coffee, please.'; }",
      'export const GAMES = [relay, cards] as const;',
    ].join('\n');
    const strings = loreStrings(source);
    expect(setStages(source, strings)).toEqual([
      { name: 'relay', fns: ['relay', 'node', 'invite'] }, { name: 'cards', fns: ['cards'] },
    ]);
    expect(strings.map((s) => [s.text, s.fn])).toEqual([
      ['Same invitation. Same signature.', 'invite'], ['Match point at the Lido.', 'relay'],
      ['Buy a coffee, please.', 'cards'],
    ]);
    expect(setStages("const A = ['No games here.'];", [])).toBeNull();
  });
});

describe('mediaIndex', () => {
  it('splits public media by convention and finds audio and video under src and docs', () => {
    const root = tempDir();
    put(root, 'docs/playtests/ride.webm', 'x'.repeat(5));
    put(root, 'docs/readme.md', '# not media\n');
    put(root, 'apps/web/src/audio/beep.wav', 'xx');
    put(root, 'apps/web/src/audio/beep.ts', 'export {};\n');
    const pub = join(root, 'apps/web/public');
    put(pub, 'assets/audio/voice/gigi/0123456789ab.ogg', 'abc');
    put(pub, 'assets/audio/voice/gigi/deep/0123456789ab.ogg', 'abc');
    put(pub, 'assets/audio/theme/song.mp3', 'abcd');
    put(pub, 'assets/video/obj-dinner/take1.webm', 'abcdef');
    put(pub, 'assets/video/obj-dinner/take1.mov', 'abcdef');
    put(pub, 'assets/models/a.glb', glb({}));
    const index = buildIndex({ repo: root, publicDir: pub, github: false });
    expect(index.assets.find((a) => a.path.endsWith('take1.webm'))?.kind).toBe('video');
    expect(index.media.voice).toEqual([{
      path: 'assets/audio/voice/gigi/0123456789ab.ogg', speaker: 'gigi', hash: '0123456789ab',
      bytes: 3,
    }]);
    expect(index.media.videos).toEqual([
      { path: 'assets/video/obj-dinner/take1.webm', unit: 'obj-dinner', name: 'take1', bytes: 6 },
    ]);
    expect(index.media.other.map((m) => [m.path, m.where, m.bytes]).sort()).toEqual([
      ['apps/web/src/audio/beep.wav', 'src', 2],
      ['assets/audio/theme/song.mp3', 'public', 4],
      ['assets/audio/voice/gigi/deep/0123456789ab.ogg', 'public', 3],
      ['assets/video/obj-dinner/take1.mov', 'public', 6],
      ['docs/playtests/ride.webm', 'docs', 5],
    ]);
    expect(mediaIndex(root, []).voice).toEqual([]);
  });

  it('puts speakers into the lore index, resolving an imported constant', () => {
    const root = tempDir();
    put(root, 'apps/web/src/taxi/data.ts', "export const DRIVER = 'Senhor Tó';\n");
    put(root, 'apps/web/src/taxi/talk.data.ts', [
      "import { DRIVER } from './data';",
      "export const T = [{ speaker: DRIVER, text: 'Card or cash.' }];",
      "export const U = 'No speaker known here.';",
    ].join('\n'));
    const index = buildIndex({ repo: root, publicDir: join(root, 'pub'), github: false });
    const lore = index.lore.find((f) => f.file === 'apps/web/src/taxi/talk.data.ts');
    expect(lore?.strings.map((s) => [s.text, s.speaker])).toEqual([
      ['Card or cash.', 'Senhor Tó'], ['No speaker known here.', undefined],
    ]);
  });
});
