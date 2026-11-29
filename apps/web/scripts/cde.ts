/**
 * Node side of the development CDE (docs/CDE.md): one index of the repo for the page and for
 * bots, and the only code that writes. `node scripts/cde.ts index` prints the index as JSON;
 * `node scripts/cde.ts apply changes.json` applies changes exported from a hosted CDE.
 *
 * One file without relative imports, so plain Node 24 runs it and Vite and the tests import it.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------------- types

/** A prose string literal in a lore file. */
export interface LoreString {
  /** 1-based line of the opening quote. */
  line: number;
  /** Offsets of the literal in the file, quotes included. */
  start: number;
  end: number;
  text: string;
  /** Code before the literal on its line, e.g. `speaker: 'GIGI', text:`. */
  ctx: string;
}

export interface LoreFile {
  /** Repo-relative path, forward slashes. */
  file: string;
  /** First sentence of the file's header comment. */
  doc: string;
  strings: LoreString[];
}

export interface GlbInfo {
  triangles: number;
  meshes: number;
  materials: number;
  textures: number;
  /** Joints of the largest skin; 0 means not rigged. */
  joints: number;
  clips: string[];
  copyright: string;
  extensions: string[];
}

export interface AssetFile {
  /** Path below the public folder, e.g. `assets/models/roster/jin.glb`. */
  path: string;
  kind: 'model' | 'texture' | 'hdri' | 'audio' | 'font' | 'other';
  bytes: number;
  glb?: GlbInfo;
}

export interface ModuleInfo {
  area: 'client' | 'tools';
  path: string;
  files: number;
  lines: number;
  doc: string;
  tests: string[];
}

export interface DocInfo {
  path: string;
  title: string;
  lines: number;
  bytes: number;
  /** Date of the last commit that touched it, or '' when never committed. */
  updated: string;
  headings: { level: number; text: string; line: number }[];
}

/** One entry of the board (docs/cde/board.json): a todo, a point to discuss, or a note. */
export interface BoardItem {
  id: string;
  kind: 'todo' | 'discuss' | 'note';
  text: string;
  /** What it is about: `mission:w1`, `npc:gigi`, `asset:<path>`, `place:5`, `doc:<path>#<heading>`. */
  ref?: string;
  status: 'open' | 'done';
  /** Who wrote it: `user:felix`, `auto:<tool>`. */
  by: string;
  /** ISO time of the last change. */
  at: string;
}

export interface GitInfo {
  branch: string;
  head: string;
  dirty: string[];
  commits: { hash: string; date: string; author: string; subject: string }[];
  branches: { name: string; date: string; subject: string; ahead: number; behind: number }[];
  tags: string[];
  /** Open pull requests and issues from `gh`; null when `gh` is missing or offline. */
  prs: { number: number; title: string; branch: string; url: string; draft: boolean }[] | null;
  issues: { number: number; title: string; url: string }[] | null;
}

export interface CdeIndex {
  generatedAt: string;
  /** True when this server applies changes; a hosted build exports them instead. */
  writable: boolean;
  git: GitInfo;
  modules: ModuleInfo[];
  docs: DocInfo[];
  assets: AssetFile[];
  /** World folders below public that hold a meta.json. */
  worlds: string[];
  lore: LoreFile[];
  board: BoardItem[];
  /** Lines of CLAUDE.md that mark something as open or unconfirmed. */
  openInCanon: { line: number; text: string }[];
  codeTodos: { file: string; line: number; text: string }[];
}

/** A change the page asks for. Git is the audit trail; board items carry `by` and `at`. */
export type Change =
  | { type: 'string'; file: string; line: number; old: string; text: string }
  | { type: 'doc'; file: string; base: string; text: string }
  | { type: 'board'; op: 'put' | 'remove'; item: BoardItem };

// --------------------------------------------------------------------------- lore strings

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };

/** Every string literal of a TypeScript source: quoted ones and templates without `${`. */
export function scanStrings(source: string): LoreString[] {
  const found: LoreString[] = [];
  let line = 1;
  let lineStart = 0;

  function quoted(at: number): number {
    const quote = source[at];
    const startLine = line;
    const startCol = lineStart;
    let text = '';
    let plain = true;
    let i = at + 1;
    for (; i < source.length; i++) {
      const ch = source[i];
      if (ch === quote) break;
      if (ch === '\n') {
        if (quote !== '`') return at + 1;
        line++;
        lineStart = i + 1;
      }
      if (quote === '`' && ch === '$' && source[i + 1] === '{') {
        plain = false;
        i = code(i + 2, true);
        continue;
      }
      if (ch !== '\\') {
        text += ch;
        continue;
      }
      const next = source[++i];
      if (next === 'u' || next === 'x') {
        const braced = next === 'u' && source[i + 1] === '{';
        const close = braced ? source.indexOf('}', i) : i + (next === 'u' ? 4 : 2);
        text += String.fromCodePoint(parseInt(source.slice(i + (braced ? 2 : 1), close + (braced ? 0 : 1)), 16));
        i = close;
      } else if (next === '\n') {
        line++;
        lineStart = i + 1;
      } else text += ESCAPES[next] ?? next;
    }
    if (plain) {
      const ctx = source.slice(startCol, at).trim().slice(-80);
      found.push({ line: startLine, start: at, end: i + 1, text, ctx });
    }
    return i + 1;
  }

  /** Scan code from `i`; inside `${ }` stop at the matching brace and return its index. */
  function code(i: number, inTemplate: boolean): number {
    let depth = 0;
    while (i < source.length) {
      const ch = source[i];
      if (ch === '\n') {
        line++;
        lineStart = i + 1;
      } else if (ch === '/' && source[i + 1] === '/') {
        i = source.indexOf('\n', i);
        if (i < 0) return source.length;
        continue;
      } else if (ch === '/' && source[i + 1] === '*') {
        const close = source.indexOf('*/', i + 2);
        const stop = close < 0 ? source.length : close + 2;
        for (let k = i; k < stop; k++) {
          if (source[k] === '\n') {
            line++;
            lineStart = k + 1;
          }
        }
        i = stop;
        continue;
      } else if (ch === "'" || ch === '"' || ch === '`') {
        i = quoted(i);
        continue;
      } else if (inTemplate && ch === '{') depth++;
      else if (inTemplate && ch === '}') {
        if (depth === 0) return i;
        depth--;
      }
      i++;
    }
    return i;
  }

  code(0, false);
  return found;
}

/** Text a writer would edit: several words, or one that ends a sentence. Ids and paths are not. */
export function isProse(text: string): boolean {
  const t = text.trim();
  if (!/[A-Za-zÀ-ɏ]{2}/.test(t)) return false;
  if (/\s/.test(t)) return !/^(\.{0,2}\/|[a-z-]+:\/\/)/.test(t);
  return /[.!?…]$/.test(t) && !/[/@:_\\]|\.\w/.test(t);
}

/** The literal for `text` in the quote style of the original. */
export function encodeLiteral(text: string, quote: string): string {
  let body = text.replace(/\\/g, '\\\\').split(quote).join(`\\${quote}`);
  if (quote === '`') body = body.replace(/\$\{/g, '\\${');
  else body = body.replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
  return quote + body + quote;
}

/**
 * Replace the literal with the value `old` on `line` by `text`. If the file moved since the
 * index was built, the one literal with that value anywhere in the file is taken; anything
 * ambiguous throws, so an edit never lands on the wrong line.
 */
export function replaceString(source: string, line: number, old: string, text: string): string {
  const same = scanStrings(source).filter((s) => s.text === old);
  const onLine = same.filter((s) => s.line === line);
  const hits = onLine.length > 0 ? onLine : same;
  if (hits.length === 0) throw new Error('Text not found: the file changed, reload the index');
  if (hits.length > 1) throw new Error('Text is not unique here: edit it in the file');
  const hit = hits[0];
  return source.slice(0, hit.start) + encodeLiteral(text, source[hit.start]) + source.slice(hit.end);
}

// ------------------------------------------------------------------------------ file tree

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '__pycache__', '.cache', '.claude']);

/** All files below `dir`, as paths relative to it with forward slashes. */
export function walk(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...walk(join(dir, entry.name), `${prefix}${entry.name}/`));
    } else out.push(prefix + entry.name);
  }
  return out;
}

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

function countLines(text: string): number {
  return text.length === 0 ? 0 : text.split('\n').length;
}

/** First sentence of the first block comment or Python docstring of a source text. */
export function headerDoc(text: string): string {
  const block = /^\s*(?:\/\*\*([\s\S]*?)\*\/|"""([\s\S]*?)""")/.exec(text);
  if (!block) return '';
  const body = (block[1] ?? block[2]).replace(/^\s*\* ?/gm, '').replace(/\s+/g, ' ').trim();
  return (/^(.*?[.!?])(\s|$)/.exec(body)?.[1] ?? body).slice(0, 220);
}

const LORE_FILE = /(\.data|\.words)\.ts$|(^|\/)(lines|quotes|data|rules)\.ts$/;

/** Is `file` (repo-relative) a lore file the page may edit string by string? */
export function isLoreFile(file: string): boolean {
  return file.startsWith('apps/web/src/') && !file.startsWith('apps/web/src/cde/') && LORE_FILE.test(file);
}

/** Is `file` (repo-relative) a document the page may save as a whole? */
export function isLoreDoc(file: string): boolean {
  return /^docs\/[\w./ -]+\.md$/.test(file) && !file.includes('..');
}

function loreFiles(repo: string): LoreFile[] {
  const out: LoreFile[] = [];
  for (const rel of walk(join(repo, 'apps/web/src'))) {
    const file = `apps/web/src/${rel}`;
    if (!isLoreFile(file)) continue;
    const text = read(join(repo, file));
    const strings = scanStrings(text).filter((s) => isProse(s.text) && !/^\s*import\b/.test(s.ctx));
    if (strings.length > 0) out.push({ file, doc: headerDoc(text), strings });
  }
  return out;
}

function modules(repo: string): ModuleInfo[] {
  const tests = walk(join(repo, 'apps/web/tests')).filter((f) => f.endsWith('.test.ts'))
    .map((f) => ({ name: f, text: read(join(repo, 'apps/web/tests', f)) }));
  const pyTests = walk(join(repo, 'tests')).filter((f) => f.endsWith('.py'))
    .map((f) => ({ name: f, text: read(join(repo, 'tests', f)) }));
  const out: ModuleInfo[] = [];
  const areas = [
    { area: 'client' as const, root: 'apps/web/src', ext: /\.(ts|css)$/ },
    { area: 'tools' as const, root: 'tools', ext: /\.(py|mjs|ts)$/ },
  ];
  for (const { area, root, ext } of areas) {
    const groups = new Map<string, string[]>();
    for (const rel of walk(join(repo, root))) {
      if (!ext.test(rel)) continue;
      const top = rel.includes('/') ? rel.slice(0, rel.indexOf('/')) : '(root)';
      groups.set(top, [...(groups.get(top) ?? []), rel]);
    }
    for (const [name, files] of [...groups].sort()) {
      const texts = files.map((f) => read(join(repo, root, f)));
      const lead = files.findIndex((f) => /(^|\/)(index\.ts|__init__\.py|__main__\.py)$/.test(f));
      const docs = [texts[lead], ...texts].map((t) => (t ? headerDoc(t) : ''));
      const used = area === 'client'
        ? tests.filter((t) => t.text.includes(`/src/${name}/`) || t.text.includes(`/src/${name}'`))
        : pyTests.filter((t) => new RegExp(`tools\\.${name}\\b`).test(t.text));
      out.push({
        area,
        path: name === '(root)' ? root : `${root}/${name}`,
        files: files.length,
        lines: texts.reduce((sum, t) => sum + countLines(t), 0),
        doc: docs.find((d) => d) ?? '',
        tests: used.map((t) => t.name),
      });
    }
  }
  return out;
}

function docs(repo: string): DocInfo[] {
  const paths = [
    'README.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'apps/web/ARCHITECTURE.md',
    ...walk(join(repo, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
  ].filter((p) => existsSync(join(repo, p)));
  const updated = new Map<string, string>();
  let date = '';
  for (const row of git(repo, ['log', '--format=@%cs', '--name-only', '--', ...paths]).split('\n')) {
    if (row.startsWith('@')) date = row.slice(1);
    else if (row && !updated.has(row)) updated.set(row, date);
  }
  return paths.map((path) => {
    const text = read(join(repo, path));
    const headings: DocInfo['headings'] = [];
    let fenced = false;
    text.split('\n').forEach((row, i) => {
      if (row.startsWith('```')) fenced = !fenced;
      const m = fenced ? null : /^(#{1,3})\s+(.*\S)/.exec(row);
      if (m) headings.push({ level: m[1].length, text: m[2], line: i + 1 });
    });
    return {
      path,
      title: headings.find((h) => h.level === 1)?.text ?? path,
      lines: countLines(text),
      bytes: Buffer.byteLength(text),
      updated: updated.get(path) ?? '',
      headings,
    };
  });
}

// --------------------------------------------------------------------------------- assets

/** Counts from the JSON chunk of a GLB; null when the file is not a readable GLB. */
export function readGlbInfo(path: string): GlbInfo | null {
  let json: Record<string, unknown>;
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(20);
    if (readSync(fd, head, 0, 20, 0) < 20 || head.toString('latin1', 0, 4) !== 'glTF') return null;
    const length = head.readUInt32LE(12);
    const chunk = Buffer.alloc(length);
    readSync(fd, chunk, 0, length, 20);
    json = JSON.parse(chunk.toString('utf8'));
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
  const list = <T>(key: string): T[] => (Array.isArray(json[key]) ? (json[key] as T[]) : []);
  const accessors = list<{ count: number }>('accessors');
  type Primitive = { mode?: number; indices?: number; attributes: Record<string, number> };
  let triangles = 0;
  for (const mesh of list<{ primitives: Primitive[] }>('meshes')) {
    for (const p of mesh.primitives ?? []) {
      if ((p.mode ?? 4) !== 4) continue;
      triangles += (accessors[p.indices ?? p.attributes.POSITION]?.count ?? 0) / 3;
    }
  }
  const asset = (json.asset ?? {}) as { copyright?: string };
  return {
    triangles: Math.round(triangles),
    meshes: list('meshes').length,
    materials: list('materials').length,
    textures: list('images').length,
    joints: Math.max(0, ...list<{ joints: number[] }>('skins').map((s) => s.joints.length)),
    clips: list<{ name?: string }>('animations').map((a, i) => a.name ?? `clip ${i}`),
    copyright: asset.copyright ?? '',
    extensions: list<string>('extensionsUsed'),
  };
}

const KINDS: [AssetFile['kind'], RegExp][] = [
  ['model', /\.glb$/],
  ['hdri', /\.(hdr|exr)$|(^|\/)hdri\//],
  ['audio', /\.(ogg|opus|mp3|wav|m4a)$/],
  ['font', /\.(woff2?|ttf|otf)$/],
  ['texture', /\.(jpe?g|png|webp|ktx2|avif)$/],
];

const glbCache = new Map<string, GlbInfo | null>();

function assets(publicDir: string): AssetFile[] {
  const out: AssetFile[] = [];
  for (const root of ['assets', 'models']) {
    for (const rel of walk(join(publicDir, root))) {
      const path = `${root}/${rel}`;
      const full = join(publicDir, path);
      const stat = statSync(full);
      const kind = KINDS.find(([, test]) => test.test(path.toLowerCase()))?.[0] ?? 'other';
      const file: AssetFile = { path, kind, bytes: stat.size };
      if (kind === 'model') {
        const key = `${full}|${stat.size}|${stat.mtimeMs}`;
        if (!glbCache.has(key)) glbCache.set(key, readGlbInfo(full));
        const info = glbCache.get(key);
        if (info) file.glb = info;
      }
      out.push(file);
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------ git

function git(repo: string, args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 }).trimEnd();
  } catch {
    return '';
  }
}

let ghCache: { at: number; prs: GitInfo['prs']; issues: GitInfo['issues'] } | null = null;

function gh<T>(repo: string, args: string[]): T | null {
  try {
    const text = execFileSync('gh', args, { cwd: repo, encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function gitInfo(repo: string, withGh: boolean): GitInfo {
  const rows = (text: string) => (text ? text.split('\n') : []);
  if (withGh && (!ghCache || Date.now() - ghCache.at > 300_000)) {
    type Pr = { number: number; title: string; headRefName: string; url: string; isDraft: boolean };
    const prs = gh<Pr[]>(repo, ['pr', 'list', '--state', 'open', '--limit', '50', '--json', 'number,title,headRefName,url,isDraft']);
    const issues = gh<GitInfo['issues']>(repo, ['issue', 'list', '--state', 'open', '--limit', '100', '--json', 'number,title,url']);
    ghCache = {
      at: Date.now(),
      prs: prs?.map((p) => ({ number: p.number, title: p.title, branch: p.headRefName, url: p.url, draft: p.isDraft })) ?? null,
      issues,
    };
  }
  return {
    branch: git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']),
    head: git(repo, ['log', '-1', '--format=%h %s']),
    dirty: rows(git(repo, ['status', '--porcelain'])),
    commits: rows(git(repo, ['log', '-20', '--format=%h\t%cs\t%an\t%s'])).map((row) => {
      const [hash, date, author, ...subject] = row.split('\t');
      return { hash, date, author, subject: subject.join('\t') };
    }),
    branches: rows(git(repo, ['for-each-ref', 'refs/heads', '--sort=-committerdate',
      '--format=%(refname:short)\t%(committerdate:short)\t%(ahead-behind:main)\t%(subject)'])).map((row) => {
      const [name, date, counts, ...subject] = row.split('\t');
      const [ahead, behind] = counts.split(' ').map(Number);
      return { name, date, subject: subject.join('\t'), ahead: ahead || 0, behind: behind || 0 };
    }),
    tags: rows(git(repo, ['tag', '--sort=-creatordate'])).slice(0, 30),
    prs: withGh ? ghCache?.prs ?? null : null,
    issues: withGh ? ghCache?.issues ?? null : null,
  };
}

// ---------------------------------------------------------------------------------- board

const BOARD = 'docs/cde/board.json';

function readBoard(repo: string): BoardItem[] {
  const path = join(repo, BOARD);
  if (!existsSync(path)) return [];
  return (JSON.parse(read(path)) as { items: BoardItem[] }).items;
}

const OPEN_MARK = /not yet confirmed|to be confirmed|to confirm\b|\bOpen:|\bis (still )?open\b(?! world)|opt-in (is )?(still )?open|\(open\)/i;

/** Lines of CLAUDE.md that say something is open, and the bullets of its assumptions section. */
export function openInCanon(text: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  let assumptions = false;
  text.split('\n').forEach((row, i) => {
    if (row.startsWith('## ')) assumptions = /assumptions/i.test(row);
    else if (row.trim().startsWith('- ') && (assumptions || OPEN_MARK.test(row))) {
      const body = row.trim().slice(2);
      const at = assumptions ? 0 : Math.max(0, body.search(OPEN_MARK) - 160);
      out.push({ line: i + 1, text: (at > 0 ? '… ' : '') + body.slice(at, at + 320) });
    }
  });
  return out;
}

function codeTodos(repo: string): CdeIndex['codeTodos'] {
  const out: CdeIndex['codeTodos'] = [];
  for (const root of ['apps/web/src', 'tools']) {
    for (const rel of walk(join(repo, root))) {
      if (!/\.(ts|py|mjs)$/.test(rel) || rel.startsWith('cde/')) continue;
      read(join(repo, root, rel)).split('\n').forEach((row, i) => {
        const m = /(?:\/\/|#|\*)\s*(TODO|FIXME)\b[:\s]*(.*)/.exec(row);
        if (m) out.push({ file: `${root}/${rel}`, line: i + 1, text: m[2].trim().slice(0, 200) });
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------- index

export interface IndexOptions {
  repo: string;
  /** Folder that holds `assets/`, `models/` and the baked worlds. */
  publicDir: string;
  writable?: boolean;
  /** Ask GitHub for open pull requests and issues (needs `gh` and network). */
  github?: boolean;
}

/** Build the index of the repo. */
export function buildIndex({ repo, publicDir, writable = false, github = true }: IndexOptions): CdeIndex {
  const claude = join(repo, 'CLAUDE.md');
  return {
    generatedAt: new Date().toISOString(),
    writable,
    git: gitInfo(repo, github),
    modules: modules(repo),
    docs: docs(repo),
    assets: assets(publicDir),
    worlds: ['world', 'world-collage', 'world-airport', 'world-fixture']
      .filter((name) => existsSync(join(publicDir, name, 'meta.json'))),
    lore: loreFiles(repo),
    board: readBoard(repo),
    openInCanon: existsSync(claude) ? openInCanon(read(claude)) : [],
    codeTodos: codeTodos(repo),
  };
}

// ---------------------------------------------------------------------------------- write

/** Hash a document is saved against, so a save never overwrites someone else's edit. */
export function textHash(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 12);
}

/** The board after a change: `put` adds or replaces by id, `remove` drops. */
export function changeBoard(items: BoardItem[], op: 'put' | 'remove', item: BoardItem): BoardItem[] {
  const rest = items.filter((it) => it.id !== item.id);
  if (op === 'remove') return rest;
  if (!/^[\w-]{4,40}$/.test(item.id) || !item.text.trim() || !/^[\w-]+:[\w .-]+$/.test(item.by)) {
    throw new Error('Board item needs an id, a text and an author like user:felix');
  }
  const at = items.findIndex((it) => it.id === item.id);
  return at < 0 ? [...items, item] : items.map((it) => (it.id === item.id ? item : it));
}

/** Apply one change to the working tree and return the path it wrote. Throws on any doubt. */
export function applyChange(repo: string, change: Change): string {
  if (change.type === 'board') {
    const items = changeBoard(readBoard(repo), change.op, change.item);
    mkdirSync(dirname(join(repo, BOARD)), { recursive: true });
    writeFileSync(join(repo, BOARD), `${JSON.stringify({ items }, null, 1)}\n`);
    return BOARD;
  }
  const file = change.file.replace(/\\/g, '/');
  const path = resolve(repo, file);
  if (change.type === 'string') {
    if (!isLoreFile(file) || !existsSync(path)) throw new Error(`Not an editable lore file: ${file}`);
    if (!change.text.trim()) throw new Error('Empty text: delete the line in the file instead');
    writeFileSync(path, replaceString(read(path), change.line, change.old, change.text));
    return file;
  }
  if (!isLoreDoc(file) || !existsSync(path)) throw new Error(`Not an editable document: ${file}`);
  if (textHash(read(path)) !== change.base) throw new Error('Document changed on disk: reload it first');
  writeFileSync(path, change.text.replace(/\r\n/g, '\n'));
  return file;
}

// ------------------------------------------------------------------------------------ cli

/** Repo root and public folder for this checkout; CDE_PUBLIC points at another asset folder. */
export function defaultOptions(): IndexOptions {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  return { repo, publicDir: process.env.CDE_PUBLIC ?? join(repo, 'apps/web/public') };
}

if (import.meta.main) {
  const [command, arg] = process.argv.slice(2);
  const options = defaultOptions();
  if (command === 'index') {
    process.stdout.write(`${JSON.stringify(buildIndex(options), null, 1)}\n`);
  } else if (command === 'apply' && arg) {
    let failed = 0;
    for (const change of JSON.parse(read(arg)) as Change[]) {
      try {
        process.stdout.write(`ok    ${applyChange(options.repo, change)}\n`);
      } catch (error) {
        failed++;
        process.stdout.write(`skip  ${change.type}: ${(error as Error).message}\n`);
      }
    }
    process.exitCode = failed > 0 ? 1 : 0;
  } else {
    process.stdout.write('usage: node scripts/cde.ts index | apply <changes.json>\n');
    process.exitCode = 2;
  }
}
