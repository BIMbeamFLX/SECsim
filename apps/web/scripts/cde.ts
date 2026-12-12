/**
 * Node side of the development CDE (docs/CDE.md): one index of the repo for the page and for
 * bots, and the only code that writes. `node scripts/cde.ts index` prints the index as JSON;
 * `node scripts/cde.ts story` prints the story units (src/cde/story-export.ts, through Vite);
 * `node scripts/cde.ts check changes.json` validates an export in memory. Replace `check`
 * with `apply` to write the accepted changes on a local topic branch.
 *
 * One file without relative imports, so plain Node 24 runs it and Vite and the tests import it.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync,
  realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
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
  /**
   * Who says it, as the data writes the name (lore index only): null when the data says
   * nobody (a caption, a stage direction); absent when the file's shape does not tell.
   */
  speaker?: string | null;
  /** Top-level function the literal sits in (lore files with `stages` only). */
  fn?: string;
}

/** One entry of a file's `GAMES` list: its function and the file's functions it calls. */
export interface LoreStage {
  name: string;
  /** `name` first, then every function of the file it reaches by calls. */
  fns: string[];
}

export interface LoreFile {
  /** Repo-relative path, forward slashes. */
  file: string;
  /** First sentence of the file's header comment. */
  doc: string;
  /** textHash of the file with LF line ends; a string change sends it back as `base`. */
  hash: string;
  strings: LoreString[];
  /** Test files of apps/web/tests whose text names the file's path below src/ (no `.ts`). */
  tests: string[];
  /** The stages of a file that exports `GAMES`, a list of its functions (missions/games.ts). */
  stages?: LoreStage[];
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
  kind: 'model' | 'texture' | 'hdri' | 'audio' | 'video' | 'font' | 'other';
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
  /**
   * What it is about: a story unit ref (`week:1`, `obj:<id>`, ...; src/cde/story.ts),
   * `npc:gigi`, `asset:<path>`, `place:5`, `doc:<path>#<h>`, `canon:<line>`, `media:voice`.
   */
  ref?: string;
  status: 'open' | 'done';
  /** Who wrote it: `user:felix`, `auto:<tool>`, `auto:llm:<model>`. */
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
  /** Head commit of the trunk (main, else origin/main or origin/HEAD); null when none. */
  main: { ref: string; hash: string; date: string; subject: string } | null;
  tags: string[];
  /** Open pull requests and issues from `gh`; null when `gh` is missing or offline. */
  prs: { number: number; title: string; branch: string; url: string; draft: boolean }[] | null;
  issues: { number: number; title: string; url: string }[] | null;
}

/** A voice recording: assets/audio/voice/<speaker-slug>/<hash>.<ogg|mp3|opus|wav>. */
export interface VoiceFile {
  /** Path below the public folder. */
  path: string;
  /** The speaker slug folder. */
  speaker: string;
  /** File name without extension: textHash of the line it records. */
  hash: string;
  bytes: number;
}

/** A rendered video: assets/video/<unit-key>/<name>.<webm|mp4>. */
export interface VideoFile {
  /** Path below the public folder. */
  path: string;
  /** The unit-key folder: a story unit ref with ':' and '/' turned into '-'. */
  unit: string;
  /** File name without extension. */
  name: string;
  bytes: number;
}

/** Any other audio or video file. */
export interface MediaFile {
  /** Below the public folder for 'public', else repo-relative. */
  path: string;
  bytes: number;
  where: 'public' | 'src' | 'docs';
}

/** Voice recordings, videos and every other audio or video file. */
export interface MediaIndex {
  voice: VoiceFile[];
  videos: VideoFile[];
  other: MediaFile[];
}

export interface CdeIndex {
  generatedAt: string;
  /** Kept for older preview clients. All editors export proposals. */
  writable: false;
  git: GitInfo;
  modules: ModuleInfo[];
  docs: DocInfo[];
  assets: AssetFile[];
  media: MediaIndex;
  /** World folders below public that hold a meta.json. */
  worlds: string[];
  lore: LoreFile[];
  board: BoardItem[];
  /** Lines of CLAUDE.md that mark something as open or unconfirmed. */
  openInCanon: { line: number; text: string }[];
  codeTodos: { file: string; line: number; text: string }[];
}

/**
 * A change the page asks for. Git is the audit trail; board items carry `by` and `at`.
 * `base` of a string change is LoreFile.hash of the index the edit was made on.
 */
export type Change =
  | { type: 'string'; file: string; line: number; old: string; text: string; base?: string }
  | { type: 'doc'; file: string; base: string; text: string }
  | { type: 'board'; op: 'put' | 'remove'; item: BoardItem };

/** Outcome of one change of a batch. */
export interface ApplyResult {
  ok: boolean;
  /** Repo path checked or written, or the target of a refused change. */
  file: string;
  /** Empty when applied, else why it was refused. */
  message: string;
}

// --------------------------------------------------------------------------- lore strings

const ESCAPES: Record<string, string> = {
  n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0',
};

/** Keywords after which a `/` starts a regex, not a division. */
const REGEX_AFTER =
  /^(return|typeof|case|do|else|in|of|new|delete|void|throw|instanceof|yield|await)$/;

/**
 * Every string literal of a TypeScript source: quoted ones and templates without `${`.
 * `skips` collects the [start, end) spans of every literal, comment and regex.
 */
export function scanStrings(source: string, skips?: [number, number][]): LoreString[] {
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
      if (ch === '\n' || ch === '\r') {
        if (quote !== '`') return at + 1;
        // A template's value has LF line ends, whatever the file has.
        if (ch === '\r' && source[i + 1] === '\n') i++;
        if (source[i] === '\n') {
          line++;
          lineStart = i + 1;
        }
        text += '\n';
        continue;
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
        const hex = close < 0 ? '' : source.slice(i + (braced ? 2 : 1), close + (braced ? 0 : 1));
        const size = next === 'u' ? 4 : 2;
        const valid = /^[0-9a-fA-F]+$/.test(hex) && (braced || hex.length === size);
        const cp = valid ? parseInt(hex, 16) : NaN;
        // An invalid escape (String.raw`C:\users`) keeps the letter instead of throwing.
        if (cp <= 0x10ffff) {
          text += String.fromCodePoint(cp);
          i = close;
        } else text += next;
      } else if (next === '\n' || next === '\r' || next === '\u2028' || next === '\u2029') {
        if (next === '\r' && source[i + 1] === '\n') i++;
        if (source[i] === '\n') {
          line++;
          lineStart = i + 1;
        }
      } else text += ESCAPES[next] ?? next;
    }
    if (plain) {
      const ctx = source.slice(startCol, at).trim().slice(-80);
      found.push({ line: startLine, start: at, end: i + 1, text, ctx });
    }
    return i + 1;
  }

  /** Skip a regex literal at `i`; return the index after it, or the newline: no regex. */
  function regex(i: number): number {
    let cls = false;
    for (i++; i < source.length; i++) {
      const c = source[i];
      if (c === '\\' && source[i + 1] !== '\n') i++;
      else if (c === '\n') return i;
      else if (cls) cls = c !== ']';
      else if (c === '[') cls = true;
      else if (c === '/') return i + 1;
    }
    return i;
  }

  /** Scan code from `i`; inside `${ }` stop at the matching brace and return its index. */
  function code(i: number, inTemplate: boolean): number {
    let depth = 0;
    let prev = '';
    while (i < source.length) {
      const ch = source[i];
      if (ch !== '/' && ch.trim()) prev = ch;
      if (ch === '\n') {
        line++;
        lineStart = i + 1;
      } else if (ch === '/' && source[i + 1] === '/') {
        const from = i;
        i = source.indexOf('\n', i);
        skips?.push([from, i < 0 ? source.length : i]);
        if (i < 0) return source.length;
        continue;
      } else if (ch === '/' && source[i + 1] === '*') {
        const close = source.indexOf('*/', i + 2);
        const stop = close < 0 ? source.length : close + 2;
        skips?.push([i, stop]);
        for (let k = i; k < stop; k++) {
          if (source[k] === '\n') {
            line++;
            lineStart = k + 1;
          }
        }
        i = stop;
        continue;
      } else if (ch === '/') {
        const word = /[\w$]+$/.exec(source.slice(Math.max(0, i - 12), i).trimEnd())?.[0] ?? '';
        if (/[\w$)\]]/.test(prev) && !REGEX_AFTER.test(word)) prev = '/';
        else {
          const from = i;
          i = regex(i);
          skips?.push([from, i]);
          prev = ')';
          continue;
        }
      } else if (ch === "'" || ch === '"' || ch === '`') {
        const from = i;
        i = quoted(i);
        skips?.push([from, i]);
        prev = ')';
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
  if (!/[A-Za-zÀ-ɏ]{2}/.test(t) || /^[a-z]+\/[\w.+-]+(;|$)/.test(t)) return false;
  // A CSS media query, e.g. '(prefers-reduced-motion: reduce)'.
  if (/^\((prefers|min|max|any)-[\w-]+\s*:/.test(t)) return false;
  if (/\s/.test(t)) return !/^(\.{0,2}\/|[a-z-]+:\/\/)/.test(t);
  return /[.!?…]$/.test(t) && !/[/@:_\\]|\.\w/.test(t);
}

/** Code before a literal that makes it a type-union member, e.g. `type Speaker = 'A' |`. */
const TYPE_CTX = /\btype\s+[\w$]+\s*=|(^|[^|])\|\s*$/;
/** Code before a literal that makes it a module specifier. */
const IMPORT_CTX = /^\s*import\b|(^|[}\s])from$|\bimport\($/;

/**
 * The literals of a lore file the index offers and a change may edit: prose that is not a
 * module specifier and not the text of a type-union member (that text is an id).
 */
export function loreStrings(source: string, all = scanStrings(source)): LoreString[] {
  const ids = new Set(all.filter((s) => TYPE_CTX.test(s.ctx)).map((s) => s.text));
  return all.filter((s) => isProse(s.text) && !ids.has(s.text) && !IMPORT_CTX.test(s.ctx));
}

// ------------------------------------------------------------------------------- speakers

/** Keys whose value names who says the other texts of its object. */
const SPEAKER_KEYS = new Set(['speaker', 'who', 'by']);
/** Keys of texts nobody speaks, even in an object that names a speaker. */
const UNSPOKEN_KEYS = new Set([
  'id', 'key', 'name', 'title', 'sub', 'subtitle', 'label', 'button', 'note', 'keys', 'prompt',
  'card', 'sign', 'hint', 'url', 'icon', 'chip', 'head',
]);

/** String constants of a module by name, as an import of it sees them. */
export type ModuleConsts = ReadonlyMap<string, string>;
/** Constants of the module an import specifier names, or null when it cannot be read. */
export type ImportResolver = (spec: string) => ModuleConsts | null;

interface Group {
  ch: string;
  open: number;
  close: number;
  parent: Group | null;
}

/** A source with literals, comments and regexes blanked, and its bracket groups. */
interface Code {
  code: string;
  byStart: Map<number, LoreString>;
  groups: Map<number, Group>;
  /** Innermost group around each literal, by the literal's start. */
  around: Map<number, Group | null>;
}

function parseCode(source: string): Code {
  const skips: [number, number][] = [];
  const all = scanStrings(source, skips);
  const chars = source.split('');
  for (const [a, b] of skips) {
    for (let k = a; k < b; k++) if (chars[k] !== '\n' && chars[k] !== '\r') chars[k] = ' ';
  }
  const code = chars.join('');
  const groups = new Map<number, Group>();
  const around = new Map<number, Group | null>();
  const starts = all.map((s) => s.start).sort((a, b) => a - b);
  const stack: Group[] = [];
  let next = 0;
  for (let i = 0; i < code.length; i++) {
    while (starts[next] === i) {
      around.set(i, stack[stack.length - 1] ?? null);
      next++;
    }
    const ch = code[i];
    if (ch === '{' || ch === '[' || ch === '(') {
      const group = { ch, open: i, close: code.length, parent: stack[stack.length - 1] ?? null };
      groups.set(i, group);
      stack.push(group);
    } else if (ch === '}' || ch === ']' || ch === ')') {
      const group = stack.pop();
      if (group) group.close = i;
    }
  }
  return { code, byStart: new Map(all.map((s) => [s.start, s])), groups, around };
}

/** The [from, to) spans of the comma-separated items of a group; a trailing empty one is cut. */
function items(c: Code, g: Group): [number, number][] {
  const out: [number, number][] = [];
  let depth = 0;
  let from = g.open + 1;
  for (let i = from; i < g.close; i++) {
    const ch = c.code[i];
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      out.push([from, i]);
      from = i + 1;
    }
  }
  // Literals are blanked in the code, so an item is empty only without one.
  const last: [number, number] = [from, g.close];
  if (c.code.slice(from, g.close).trim() || leadLiteral(c, from, g.close)) out.push(last);
  return out;
}

/** The literal that opens the span [a, b) after blanks, if any. */
function leadLiteral(c: Code, a: number, b: number): LoreString | null {
  for (let k = a; k < b; k++) {
    const s = c.byStart.get(k);
    if (s) return s;
    if (c.code[k].trim()) return null;
  }
  return null;
}

/** One property of an object literal: its key and the span of its value. */
interface Prop {
  key: string;
  from: number;
  to: number;
}

function propOf(c: Code, a: number, b: number): Prop | null {
  const s = leadLiteral(c, a, b);
  if (s) {
    const colon = /^\s*:/.exec(c.code.slice(s.end, b));
    return colon ? { key: s.text, from: s.end + colon[0].length, to: b } : null;
  }
  const text = c.code.slice(a, b);
  const m = /^\s*([A-Za-z_$][\w$]*)\s*(\??:)?/.exec(text);
  if (!m) return null;
  if (m[2]) return { key: m[1], from: a + m[0].length, to: b };
  // Shorthand `{ who }`: the value is the identifier itself.
  return /^\s*[A-Za-z_$][\w$]*\s*$/.test(text) ? { key: m[1], from: a, to: b } : null;
}

function propsOf(c: Code, g: Group): Prop[] {
  return items(c, g).map(([a, b]) => propOf(c, a, b)).filter((p): p is Prop => p !== null);
}

/** A value as written: a literal, null, an identifier, or null for anything else. */
type Value = { lit: string } | { nul: true } | { id: string } | null;

function valueOf(c: Code, a: number, b: number): Value {
  const s = leadLiteral(c, a, b);
  if (s) return /^\s*(as\s+[\w\s.]+)?$/.test(c.code.slice(s.end, b)) ? { lit: s.text } : null;
  const t = c.code.slice(a, b).trim();
  if (t === 'null') return { nul: true };
  const id = /^([A-Za-z_$][\w$]*)(?:\s+as\s+[\w\s.]+)?$/.exec(t);
  return id ? { id: id[1] } : null;
}

/** The name a value stands for: a string, null for nobody, undefined when unknown. */
function nameOf(v: Value, consts: ModuleConsts): string | null | undefined {
  if (!v) return undefined;
  if ('lit' in v) return v.lit;
  if ('nul' in v) return null;
  return consts.get(v.id);
}

function constsOf(c: Code): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of c.byStart.values()) {
    const before = c.code.slice(Math.max(0, s.start - 160), s.start);
    const m = /(?:^|[\n;{}])\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n;]*)?=\s*$/
      .exec(before);
    if (m && /^\s*(?:as\s+const)?\s*(?:;|\n|$)/.test(c.code.slice(s.end, s.end + 40))) {
      out.set(m[1], s.text);
    }
  }
  return out;
}

/** String constants a module defines with `const NAME = '...'`, for an ImportResolver. */
export function moduleConsts(source: string): ModuleConsts {
  return constsOf(parseCode(source));
}

function importsOf(c: Code, resolve: ImportResolver | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!resolve) return out;
  for (const s of c.byStart.values()) {
    const before = c.code.slice(Math.max(0, s.start - 600), s.start);
    const m = /\bimport\s+(type\s+)?\{([^}]*)\}\s*from\s*$/.exec(before);
    if (!m || m[1]) continue;
    const mod = resolve(s.text);
    if (!mod) continue;
    for (const part of m[2].split(',')) {
      const n = /^\s*([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(part);
      const value = n ? mod.get(n[1]) : undefined;
      if (n && value !== undefined) out.set(n[2] ?? n[1], value);
    }
  }
  return out;
}

/** Where a helper's result names its speaker: one of its parameters, or a fixed name. */
type Helper = { param: number } | { fixed: string | null };

/** End of the expression that starts at `from`: a `;` or a closing bracket at depth 0. */
function expressionEnd(code: string, from: number): number {
  let depth = 0;
  const stop = Math.min(code.length, from + 4000);
  for (let i = from; i < stop; i++) {
    const c = code[i];
    if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') {
      if (--depth < 0) return i;
    } else if (c === ';' && depth === 0) return i;
  }
  return stop;
}

/** Helpers like `const say = (who, text) => ({ who, text })` and what they name as speaker. */
function helpersOf(c: Code, consts: ModuleConsts): Map<string, Helper> {
  const out = new Map<string, Helper>();
  const head = /\b(?:const\s+([A-Za-z_$][\w$]*)\s*=\s*\(|function\s+([A-Za-z_$][\w$]*)\s*\()/g;
  for (const m of c.code.matchAll(head)) {
    const params = c.groups.get(m.index + m[0].length - 1);
    if (!params) continue;
    const names = items(c, params).map(([a, b]) =>
      /^\s*(?:\.\.\.)?([A-Za-z_$][\w$]*)/.exec(c.code.slice(a, b))?.[1] ?? '');
    const rest = c.code.slice(params.close + 1, params.close + 400);
    const start = m[1] ? /^\s*(?::[^=]*?)?=>\s*/.exec(rest) : /^\s*(?::[^{]*)?(?=\{)/.exec(rest);
    if (!start) continue;
    const from = params.close + 1 + start[0].length;
    const body = c.groups.get(from);
    const to = body ? body.close : expressionEnd(c.code, from);
    const found: (Helper | undefined)[] = [];
    for (const g of c.groups.values()) {
      if (g.ch !== '{' || g.open < from || g.open >= to) continue;
      const p = speakerProp(propsOf(c, g));
      if (!p) continue;
      const v = valueOf(c, p.from, p.to);
      const param = v && 'id' in v ? names.indexOf(v.id) : -1;
      let fixed = param < 0 ? nameOf(v, consts) : undefined;
      if (fixed && !isName(fixed)) fixed = undefined;
      found.push(param >= 0 ? { param } : fixed !== undefined ? { fixed } : undefined);
    }
    // Every result object must agree, or the helper says nothing.
    const key = JSON.stringify(found[0]);
    if (found[0] && found.every((f) => f && JSON.stringify(f) === key)) {
      out.set(m[1] ?? m[2], found[0]);
    }
  }
  return out;
}

/**
 * The property that names the speaker: speaker or who; `by` only next to a `text`, since it is
 * also an author field (`by: 'felix-bot'` on a measured fact).
 */
function speakerProp(props: Prop[]): Prop | undefined {
  const text = props.some((q) => q.key === 'text');
  return props.find((q) => SPEAKER_KEYS.has(q.key) && (q.key !== 'by' || text));
}

/** Does `text` read as a speaker's name: one to three words, no sentence end? */
function isName(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t.length <= 40 && t.split(/\s+/).length <= 3 && !/[.!?:;,]$/.test(t);
}

/** A file's `SPEAKERS` map ({ gigi: 'GIGI' }): a property with such a key is that speaker's. */
function speakerMapOf(c: Code): Map<string, string> {
  const out = new Map<string, string>();
  const m = /\bconst\s+SPEAKERS\s*(?::[^=]*)?=\s*\{/.exec(c.code);
  const g = m ? c.groups.get(m.index + m[0].length - 1) : undefined;
  if (!g) return out;
  for (const p of propsOf(c, g)) {
    const v = valueOf(c, p.from, p.to);
    if (v && 'lit' in v) out.set(p.key, v.lit);
  }
  return out;
}

/**
 * Set `speaker` on each of `strings` (literals of `source`) where the data says who speaks it:
 * a speaker, who or by key in the same object literal (then only its `text` when it has one,
 * never a title, label or note); an array under `lines` in an object with a name or id; a call
 * of a helper of the file whose result object names the speaker (`say('Gigi', '...')`); or a
 * key of the file's SPEAKERS map. A name is a literal, null (nobody), a constant of the file
 * or an imported constant (`resolve`). Then `rules` (FIELD_SPEAKERS of the file) name the
 * speaker of what is still unset. Every other string keeps `speaker` unset.
 */
export function setSpeakers(
  source: string, strings: LoreString[], resolve?: ImportResolver,
  rules: readonly FieldRule[] = [],
): void {
  const c = parseCode(source);
  const consts = new Map([...importsOf(c, resolve), ...constsOf(c)]);
  const helpers = helpersOf(c, consts);
  const speakerMap = speakerMapOf(c);

  const inObject = (g: Group, s: LoreString): string | null | undefined => {
    const props = propsOf(c, g);
    const p = props.find((q) => q.from <= s.start && s.start < q.to);
    const text = props.some((q) => q.key === 'text');
    const who = speakerProp(props);
    if (!p || p === who) return undefined;
    if (who) {
      if (UNSPOKEN_KEYS.has(p.key) || (p.key !== 'text' && text)) return undefined;
      const name = nameOf(valueOf(c, who.from, who.to), consts);
      // A name, not a sentence (`speaker: 'The speaker starts the soundtrack'` is a warning).
      return name === null || (name !== undefined && isName(name)) ? name : undefined;
    }
    return speakerMap.get(p.key);
  };

  const inArray = (g: Group): string | null | undefined => {
    const before = c.code.slice(Math.max(0, g.open - 80), g.open);
    const key = /([A-Za-z_$][\w$]*)\s*\??:\s*$/.exec(before);
    if (key?.[1] !== 'lines' || g.parent?.ch !== '{') return undefined;
    const props = propsOf(c, g.parent);
    const named = (k: string) => {
      const p = props.find((q) => q.key === k);
      return p ? nameOf(valueOf(c, p.from, p.to), consts) : undefined;
    };
    return named('name') ?? named('id') ?? undefined;
  };

  const inCall = (g: Group, s: LoreString): string | null | undefined => {
    const callee = /([A-Za-z_$][\w$]*)\s*$/.exec(c.code.slice(Math.max(0, g.open - 60), g.open));
    const helper = callee ? helpers.get(callee[1]) : undefined;
    if (!helper) return undefined;
    if ('fixed' in helper) return helper.fixed;
    const args = items(c, g);
    const at = args.findIndex(([a, b]) => a <= s.start && s.start < b);
    const arg = args[helper.param];
    if (at < 0 || at === helper.param || !arg) return undefined;
    return nameOf(valueOf(c, arg[0], arg[1]), consts);
  };

  for (const s of strings) {
    const g = c.around.get(s.start) ?? null;
    let who: string | null | undefined;
    if (g?.ch === '{') who = inObject(g, s);
    else if (g?.ch === '[') who = inArray(g);
    else if (g?.ch === '(') who = inCall(g, s);
    if (who !== undefined) s.speaker = who;
  }
  if (rules.length > 0) applyFieldRules(c, strings, consts, rules);
}

/**
 * Who speaks texts whose data shape does not say: inside the value of `under` (a const or a
 * property of that name), the literal under property `key` (null: a list item or call
 * argument, not a property). `speaker` is a name, or a constant of the file or its imports.
 */
export interface FieldRule {
  under: string;
  key: string | null;
  speaker: string;
}

const NAV_POOLS = ['CALLS', 'COMBO_CALLS', 'MISSED', 'WRONG_WAY', 'TURN_AROUND', 'RECALC', 'ARRIVE'];

/**
 * FIELD_SPEAKERS by repo path. Each rule is checked against the code that plays the line:
 * npc/flx.ts (quip.line as FLX_NAME), taxi/talk-view.ts and talk.ts (ask and reply as the
 * driver, the picked answer as 'YOU'), talks/mapsky.data.ts poolLines (MAPSKY_NPC says the
 * daily lines), walk/walk.ts (turn calls as 'gigi'), navigation/index.ts (calls and event lines
 * as SPEAKERS.gigi).
 */
export const FIELD_SPEAKERS: Readonly<Record<string, readonly FieldRule[]>> = {
  'apps/web/src/npc/flx.data.ts': [{ under: 'quips', key: 'line', speaker: 'FLX_NAME' }],
  'apps/web/src/taxi/talk.data.ts': [
    { under: 'objections', key: 'ask', speaker: 'DRIVER' },
    { under: 'answers', key: 'text', speaker: 'YOU' },
    { under: 'answers', key: 'reply', speaker: 'DRIVER' },
  ],
  'apps/web/src/talks/mapsky.data.ts': [{ under: 'MAPSKY_LINES', key: null, speaker: 'Mapsky' }],
  'apps/web/src/walk/walk.data.ts': [{ under: 'TURN_CALLS', key: 'text', speaker: 'gigi' }],
  'apps/web/src/navigation/lines.data.ts':
    NAV_POOLS.map((under) => ({ under, key: 'text', speaker: 'GIGI' })),
};

/** Name of the const or property whose value a group is, else ''. */
function groupName(c: Code, g: Group): string {
  const before = c.code.slice(Math.max(0, g.open - 160), g.open);
  const m = /(?:\bconst\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]*)?=|([A-Za-z_$][\w$]*)\s*\??:)\s*$/
    .exec(before);
  return m ? (m[1] ?? m[2]) : '';
}

function applyFieldRules(
  c: Code, strings: LoreString[], consts: ModuleConsts, rules: readonly FieldRule[],
): void {
  for (const s of strings) {
    if (s.speaker !== undefined) continue;
    const inner = c.around.get(s.start) ?? null;
    const key = inner?.ch === '{'
      ? propsOf(c, inner).find((q) => q.from <= s.start && s.start < q.to)?.key ?? '' : null;
    const names = new Set<string>();
    for (let g = inner; g; g = g.parent) names.add(groupName(c, g));
    const rule = rules.find((r) => r.key === key && names.has(r.under));
    if (rule) s.speaker = consts.get(rule.speaker) ?? rule.speaker;
  }
}

/** Top-level `function name(...) { }` declarations: their body spans. */
function topFunctions(c: Code): { name: string; open: number; close: number }[] {
  const out: { name: string; open: number; close: number }[] = [];
  const head =
    /(?:^|\n)(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*(?:<[^>(]*>)?\(/g;
  for (const m of c.code.matchAll(head)) {
    const params = c.groups.get(m.index + m[0].length - 1);
    if (!params) continue;
    const brace = c.code.indexOf('{', params.close);
    const body = brace < 0 ? undefined : c.groups.get(brace);
    if (body) out.push({ name: m[1], open: body.open, close: body.close });
  }
  return out;
}

/**
 * The stages of a file whose `GAMES` const lists its functions, each with the functions it
 * reaches by calls; sets `fn` on each of `strings` inside a top-level function. Null without
 * such a list.
 */
export function setStages(source: string, strings: LoreString[]): LoreStage[] | null {
  const c = parseCode(source);
  const m = /\bconst\s+GAMES\s*(?::[^=;]*)?=\s*\[/.exec(c.code);
  const list = m ? c.groups.get(m.index + m[0].length - 1) : undefined;
  if (!list) return null;
  const fns = topFunctions(c);
  const byName = new Map(fns.map((f) => [f.name, f]));
  const calls = new Map(fns.map((f) => [f.name, [...c.code.slice(f.open, f.close)
    .matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)]
    .map((x) => x[1]).filter((n) => n !== f.name && byName.has(n))]));
  const stages: LoreStage[] = [];
  for (const [a, b] of items(c, list)) {
    const name = c.code.slice(a, b).trim();
    if (!byName.has(name)) continue;
    const reach = [name];
    for (let i = 0; i < reach.length; i++) {
      for (const n of calls.get(reach[i]) ?? []) if (!reach.includes(n)) reach.push(n);
    }
    stages.push({ name, fns: reach });
  }
  for (const s of strings) {
    const f = fns.find((x) => x.open < s.start && s.start < x.close);
    if (f) s.fn = f.name;
  }
  return stages;
}

/** The literal for `text` in the quote style of the original. */
export function encodeLiteral(text: string, quote: string): string {
  let body = text.replace(/\\/g, '\\\\').split(quote).join(`\\${quote}`);
  if (quote === '`') body = body.replace(/\$\{/g, '\\${');
  else body = body.replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
  return quote + body + quote;
}

/** Text with LF line ends: the form every hash of the CDE is taken of. */
function lf(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

/**
 * The editable literal a change means. Fresh (the file is the one the index saw): exactly one
 * literal with that text on that line. Legacy exports without a hash require a unique text
 * and either the original line or a line that no longer contains a literal.
 */
function locate(
  source: string, all: LoreString[], line: number, old: string, fresh: boolean,
): LoreString {
  const same = loreStrings(source, all).filter((s) => s.text === old);
  const onLine = same.filter((s) => s.line === line);
  if (fresh) {
    if (onLine.length > 1) throw new Error('Text is not unique on its line: edit it in the file');
    if (onLine.length === 0) throw new Error('Text not found on its line: reload the index');
    return onLine[0];
  }
  if (same.length === 0) throw new Error('Text not found: the file changed, reload the index');
  if (same.length > 1) throw new Error('Text repeats and the file changed: reload the index');
  if (same[0].line !== line && all.some((s) => s.line === line)) {
    throw new Error('Text moved and its line holds other text: reload the index');
  }
  return same[0];
}

/** `source` with each hit literal replaced, in the hit's quote style and the file's line ends. */
function splice(source: string, hits: { s: LoreString; text: string }[]): string {
  const crlf = source.includes('\r\n');
  let out = source;
  for (const { s, text } of [...hits].sort((a, b) => b.s.start - a.s.start)) {
    let literal = encodeLiteral(text, source[s.start]);
    if (source[s.start] === '`' && crlf) literal = literal.replace(/\r?\n/g, '\r\n');
    out = out.slice(0, s.start) + literal + out.slice(s.end);
  }
  return out;
}

/** A supplied hash always refers to the file before this batch started. */
function checkStringBase(
  all: LoreString[], hash: string, old: string, text: string, base?: string,
): void {
  if (base === hash) return;
  if (old !== text && !all.some((s) => s.text === old)
    && all.filter((s) => s.text === text).length === 1) {
    throw new Error('Already applied: the new text is in the file');
  }
  if (base !== undefined) throw new Error('Lore file changed on disk: reload the index');
}

/** Replace a matching line, allowing unique-text lookup only for exports without a hash. */
export function replaceString(
  source: string, line: number, old: string, text: string, base?: string,
): string {
  const all = scanStrings(source);
  checkStringBase(all, textHash(lf(source)), old, text, base);
  const s = locate(source, all, line, old, base !== undefined);
  if (base === undefined && all.some((other) => other.text === text)) {
    throw new Error('New text is already in the file: applied before? Reload the index');
  }
  return splice(source, [{ s, text }]);
}

// ------------------------------------------------------------------------------ file tree

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '__pycache__', '.cache', '.claude']);

/** All files below `dir`, as paths relative to it with forward slashes. */
export function walk(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      out.push(...walk(join(dir, entry.name), `${prefix}${entry.name}/`));
    } else out.push(prefix + entry.name);
  }
  return out;
}

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

function countLines(text: string): number {
  return text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

/**
 * A clean repo-relative path: backslashes turned into forward slashes; null for an empty, `.`
 * or `..` segment, a leading slash, a drive letter or colon, a control or wildcard character,
 * or a segment that ends in a dot or a space (Windows would drop those).
 */
export function normalizePath(file: unknown): string | null {
  if (typeof file !== 'string' || file.length === 0 || file.length > 400) return null;
  const path = file.replace(/\\/g, '/');
  const bad = (part: string) => part === '' || part === '.' || part === '..'
    || /[:*?"<>|\u0000-\u001f]/.test(part) || /[. ]$/.test(part);
  return path.split('/').some(bad) ? null : path;
}

/**
 * Absolute path of the file `rel` (a normalised path) when it exists with exactly that case,
 * is a regular file, and resolves (links followed) to a place inside the repo; else null.
 */
export function repoFile(repo: string, rel: string): string | null {
  let path = resolve(repo);
  for (const part of rel.split('/')) {
    try {
      if (!readdirSync(path).includes(part)) return null;
    } catch {
      return null;
    }
    path = join(path, part);
  }
  try {
    const back = relative(realpathSync(repo), realpathSync(path));
    if (!back || back === '..' || back.startsWith(`..${sep}`) || isAbsolute(back)) return null;
    return statSync(path).isFile() ? path : null;
  } catch {
    return null;
  }
}

/** First sentence of the first block comment or Python docstring of a source text. */
export function headerDoc(text: string): string {
  const block =
    /^\s*(?:(?:#|\/\/)[^\n]*\n\s*)*(?:\/\*\*([\s\S]*?)\*\/|"""([\s\S]*?)""")/.exec(text);
  if (!block) return '';
  const body = (block[1] ?? block[2]).replace(/^\s*\* ?/gm, '').replace(/\s+/g, ' ').trim();
  // `CATCH! at the door` is a game name, not a sentence end: ! and ? end one before a capital.
  return (/^(.*?(?:\.|[!?](?=\s+[A-Z])))(\s|$)/.exec(body)?.[1] ?? body).slice(0, 220);
}

const LORE_FILE = /(\.data|\.words)\.ts$|(^|\/)(lines|quotes|data|rules)\.ts$/;

/** Script code files whose player-facing texts are lore too: the weekly mission stages. */
export const LORE_SCRIPTS: readonly string[] = [
  'apps/web/src/missions/games.ts', 'apps/web/src/lockin/rooms/w1.ts',
  'apps/web/src/lockin/rooms/w1.heist.ts',
];

/** Is `file` (repo-relative, normalised) a lore file the page may edit string by string? */
function writableLore(file: string): boolean {
  return isLoreFile(file) && !/\/talks\/(gigi|voice)\.data\.ts$/.test(file);
}

export function isLoreFile(file: string): boolean {
  return normalizePath(file) === file && file.startsWith('apps/web/src/')
    && !/^apps\/web\/src\/cde\//i.test(file)
    && (LORE_FILE.test(file) || LORE_SCRIPTS.includes(file));
}

/** Is `file` (repo-relative, normalised) a document the page may save as a whole? */
export function isLoreDoc(file: string): boolean {
  return normalizePath(file) === file && /^docs\/[\w./ -]+\.md$/.test(file);
}

/** Resolves a relative import of `file` (repo-relative) to that module's string constants. */
function importResolver(repo: string, file: string, cache: Map<string, ModuleConsts | null>) {
  return (spec: string): ModuleConsts | null => {
    if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
    const base = normalizePath(join(dirname(file), spec).replace(/\\/g, '/'));
    if (!base || !base.startsWith('apps/web/src/')) return null;
    const rel = [`${base.replace(/\.(js|ts)$/, '')}.ts`, `${base}/index.ts`]
      .find((p) => repoFile(repo, p));
    if (!rel) return null;
    if (!cache.has(rel)) cache.set(rel, moduleConsts(read(join(repo, rel))));
    return cache.get(rel) ?? null;
  };
}

/** A test file of apps/web/tests: its name and text. */
type TestText = { name: string; text: string };

function testTexts(repo: string): TestText[] {
  return walk(join(repo, 'apps/web/tests')).filter((f) => f.endsWith('.test.ts'))
    .map((f) => ({ name: f, text: read(join(repo, 'apps/web/tests', f)) }));
}

function loreFiles(repo: string, tests: TestText[]): LoreFile[] {
  const out: LoreFile[] = [];
  const consts = new Map<string, ModuleConsts | null>();
  for (const rel of walk(join(repo, 'apps/web/src'))) {
    const file = `apps/web/src/${rel}`;
    if (!isLoreFile(file)) continue;
    const text = read(join(repo, file));
    const strings = loreStrings(text);
    if (strings.length === 0) continue;
    setSpeakers(text, strings, importResolver(repo, file, consts), FIELD_SPEAKERS[file] ?? []);
    const stages = setStages(text, strings);
    const stem = rel.replace(/\.ts$/, '');
    out.push({
      file, doc: headerDoc(text), hash: textHash(lf(text)), strings,
      tests: tests.filter((t) => t.text.includes(stem)).map((t) => t.name),
      ...(stages ? { stages } : {}),
    });
  }
  return out;
}

/** What each import, dynamic import or vi.mock of a test names below src/, e.g. `npc/gigi`. */
function importSpecs(text: string): string[] {
  return [...text.matchAll(/(?:\bfrom|\bimport|\bvi\.mock)\s*\(?\s*(['"`])([^'"`\n]+)\1/g)]
    .map((m) => /(?:^|\/)src\/(.+)$/.exec(m[2])?.[1] ?? '').filter((r) => r);
}

function modules(repo: string, testFiles: TestText[]): ModuleInfo[] {
  const tests = testFiles.map((t) => ({ name: t.name, src: importSpecs(t.text) }));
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
      const stems = files.map((f) => f.replace(/\.(ts|css)$/, ''));
      const word = name.replace(/[^\w-]/g, '\\$&');
      const py = new RegExp(
        `tools\\.${word}\\b|["']tools["']\\s*/\\s*["']${word}["']|tools/${word}\\b`);
      const used = area === 'client'
        ? tests.filter((t) => t.src.some((r) => (name === '(root)'
          ? stems.includes(r.replace(/\.(ts|css)$/, ''))
          : r === name || r.startsWith(`${name}/`))))
        : pyTests.filter((t) => name !== '(root)' && py.test(t.text));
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

/** Headings (levels 1 to 3) of a markdown text, outside ``` and ~~~ fences of any length. */
function headingsOf(text: string): DocInfo['headings'] {
  const headings: DocInfo['headings'] = [];
  let fence = '';
  text.split('\n').forEach((row, i) => {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(row);
    if (f && !fence) fence = f[1];
    else if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = '';
    const m = fence || f ? null : /^(#{1,3})\s+(.*\S)/.exec(row);
    if (m) headings.push({ level: m[1].length, text: m[2], line: i + 1 });
  });
  return headings;
}

function docs(repo: string): DocInfo[] {
  const paths = [
    'README.md', 'CLAUDE.md', 'CONTRIBUTING.md',
    ...walk(join(repo, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
  ].filter((p) => existsSync(join(repo, p)));
  const updated = new Map<string, string>();
  let date = '';
  const log = git(repo, ['log', '--format=@%cs', '--name-only', '--', ...paths]);
  for (const row of log.split('\n')) {
    if (row.startsWith('@')) date = row.slice(1);
    else if (row && !updated.has(row)) updated.set(row, date);
  }
  return paths.map((path) => {
    const text = read(join(repo, path));
    const headings = headingsOf(text);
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

/** Largest GLB JSON chunk the index reads, bytes. */
const MAX_GLB_JSON = 32 << 20;

/** Counts from the JSON chunk of a GLB; null when the file is not a readable GLB. */
export function readGlbInfo(path: string): GlbInfo | null {
  let json: Record<string, unknown>;
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return null;
  }
  try {
    const head = Buffer.alloc(20);
    if (readSync(fd, head, 0, 20, 0) < 20 || head.toString('latin1', 0, 4) !== 'glTF') return null;
    const length = head.readUInt32LE(12);
    if (head.toString('latin1', 16, 20) !== 'JSON' || length > MAX_GLB_JSON
      || length > fstatSync(fd).size - 20) return null;
    const chunk = Buffer.alloc(length);
    if (readSync(fd, chunk, 0, length, 20) < length) return null;
    const parsed: unknown = JSON.parse(chunk.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    json = parsed as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
  try {
    const list = <T>(key: string): Partial<T>[] =>
      (Array.isArray(json[key]) ? (json[key] as unknown[]) : [])
        .map((v) => (v && typeof v === 'object' ? (v as Partial<T>) : {}));
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const accessors = list<{ count: number }>('accessors');
    type Primitive = { mode: number; indices: number; attributes: Record<string, number> };
    let triangles = 0;
    for (const mesh of list<{ primitives: Primitive[] }>('meshes')) {
      for (const p of Array.isArray(mesh.primitives) ? mesh.primitives : []) {
        const at = p?.indices ?? p?.attributes?.POSITION ?? -1;
        const n = num(accessors[at]?.count);
        const mode = p?.mode ?? 4;
        if (mode === 5 || mode === 6) triangles += Math.max(0, n - 2);
        else if (mode === 4) triangles += n / 3;
      }
    }
    const asset = (json.asset && typeof json.asset === 'object' ? json.asset : {}) as {
      copyright?: unknown;
    };
    return {
      triangles: Math.round(triangles),
      meshes: list('meshes').length,
      materials: list('materials').length,
      textures: list('images').length,
      joints: Math.max(0, ...list<{ joints: unknown }>('skins')
        .map((s) => (Array.isArray(s.joints) ? s.joints.length : 0))),
      clips: list<{ name: unknown }>('animations')
        .map((a, i) => (typeof a.name === 'string' ? a.name : `clip ${i}`)),
      copyright: typeof asset.copyright === 'string' ? asset.copyright : '',
      extensions: (Array.isArray(json.extensionsUsed) ? json.extensionsUsed : [])
        .filter((e): e is string => typeof e === 'string'),
    };
  } catch {
    return null;
  }
}

const KINDS: [AssetFile['kind'], RegExp][] = [
  ['model', /\.glb$/],
  ['hdri', /\.(hdr|exr)$|(^|\/)hdri\//],
  ['audio', /\.(ogg|opus|mp3|wav|m4a)$/],
  ['video', /\.(webm|mp4|mov)$/],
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
      let stat;
      try {
        stat = statSync(full);
      } catch {
        continue;
      }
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

/** Folder of voice recordings and of rendered videos below the public folder. */
export const VOICE_DIR = 'assets/audio/voice/';
export const VIDEO_DIR = 'assets/video/';

const VOICE_FILE = /^assets\/audio\/voice\/([^/]+)\/([^/]+)\.(ogg|mp3|opus|wav)$/i;
const VIDEO_FILE = /^assets\/video\/([^/]+)\/([^/]+)\.(webm|mp4)$/i;
const MEDIA_EXT = /\.(ogg|opus|mp3|wav|m4a|webm|mp4|mov)$/i;

/**
 * Voice and video files of the public folder by the naming convention, and every other audio
 * or video file: public ones outside it, and those present under apps/web/src and docs.
 */
export function mediaIndex(repo: string, publicAssets: AssetFile[]): MediaIndex {
  const media: MediaIndex = { voice: [], videos: [], other: [] };
  for (const a of publicAssets) {
    const voice = VOICE_FILE.exec(a.path);
    const video = VIDEO_FILE.exec(a.path);
    if (voice) {
      media.voice.push({ path: a.path, speaker: voice[1], hash: voice[2], bytes: a.bytes });
    } else if (video) {
      media.videos.push({ path: a.path, unit: video[1], name: video[2], bytes: a.bytes });
    } else if (MEDIA_EXT.test(a.path)) {
      media.other.push({ path: a.path, bytes: a.bytes, where: 'public' });
    }
  }
  for (const [root, where] of [['apps/web/src', 'src'], ['docs', 'docs']] as const) {
    for (const rel of walk(join(repo, root))) {
      if (!MEDIA_EXT.test(rel)) continue;
      try {
        const bytes = statSync(join(repo, root, rel)).size;
        media.other.push({ path: `${root}/${rel}`, bytes, where });
      } catch {
        // Gone between the walk and the stat.
      }
    }
  }
  return media;
}

// ------------------------------------------------------------------------------------ git

function git(repo: string, args: string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'],
    }).trimEnd();
  } catch {
    return '';
  }
}

/** How long `gh` may take, how long an answer and a failure are reused, milliseconds. */
const GH_TIMEOUT_MS = 4000;
const GH_TTL_MS = 300_000;
const GH_RETRY_MS = 60_000;

let ghCache: { at: number; prs: GitInfo['prs']; issues: GitInfo['issues'] } | null = null;
let ghBusy: Promise<void> | null = null;

function gh<T>(repo: string, args: string[]): Promise<T | null> {
  return new Promise((done) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const child = execFile('gh', args, { cwd: repo, encoding: 'utf8', windowsHide: true },
        (error, text) => {
          settled = true;
          clearTimeout(timer);
          try {
            done(error ? null : (JSON.parse(text) as T));
          } catch {
            done(null);
          }
        });
      // A synchronous index build can block the loop past the timeout; setImmediate lets the
      // exit of a gh that already finished arrive before the kill.
      timer = setTimeout(() => setImmediate(() => settled || child.kill()), GH_TIMEOUT_MS);
    } catch {
      done(null);
    }
  });
}

/** Ask GitHub for open PRs and issues in the background; an index build never waits for it. */
export function refreshGitHub(repo: string): Promise<void> {
  if (ghBusy) return ghBusy;
  if (ghCache && Date.now() - ghCache.at < (ghCache.prs ? GH_TTL_MS : GH_RETRY_MS)) {
    return Promise.resolve();
  }
  type Pr = { number: number; title: string; headRefName: string; url: string; isDraft: boolean };
  ghBusy = Promise.all([
    gh<Pr[]>(repo, ['pr', 'list', '--state', 'open', '--limit', '50',
      '--json', 'number,title,headRefName,url,isDraft']),
    gh<GitInfo['issues']>(repo, ['issue', 'list', '--state', 'open', '--limit', '100',
      '--json', 'number,title,url']),
  ]).then(([prs, issues]) => {
    ghCache = {
      at: Date.now(),
      prs: prs?.map((p) => ({
        number: p.number, title: p.title, branch: p.headRefName, url: p.url, draft: p.isDraft,
      })) ?? null,
      issues,
    };
  }).finally(() => {
    ghBusy = null;
  });
  return ghBusy;
}

function gitInfo(repo: string, withGh: boolean): GitInfo {
  const rows = (text: string) => (text ? text.split('\n') : []);
  if (withGh) void refreshGitHub(repo);
  const trunk = ['main', 'origin/main', 'origin/HEAD']
    .find((ref) => git(repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]));
  const refs = (counts: string) => git(repo, ['for-each-ref', 'refs/heads', '--sort=-committerdate',
    `--format=%(refname:short)\t%(committerdate:short)\t${counts}\t%(subject)`]);
  const branch = git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const [mainHash, mainDate, ...mainSubject] = trunk
    ? git(repo, ['log', '-1', '--format=%h\t%cs\t%s', trunk]).split('\t') : [];
  return {
    branch: branch === 'HEAD'
      ? `(detached ${git(repo, ['rev-parse', '--short', 'HEAD'])})` : branch,
    head: git(repo, ['log', '-1', '--format=%h %s']),
    dirty: rows(git(repo, ['status', '--porcelain'])),
    commits: rows(git(repo, ['log', '-20', '--format=%h\t%cs\t%an\t%s'])).map((row) => {
      const [hash, date, author, ...subject] = row.split('\t');
      return { hash, date, author, subject: subject.join('\t') };
    }),
    branches: rows((trunk ? refs(`%(ahead-behind:${trunk})`) : '') || refs('')).map((row) => {
      const [name, date, counts = '', ...subject] = row.split('\t');
      const [ahead, behind] = counts.split(' ').map(Number);
      return { name, date, subject: subject.join('\t'), ahead: ahead || 0, behind: behind || 0 };
    }),
    main: trunk && mainHash
      ? { ref: trunk, hash: mainHash, date: mainDate ?? '', subject: mainSubject.join('\t') }
      : null,
    tags: rows(git(repo, ['tag', '--sort=-creatordate'])).slice(0, 30),
    prs: withGh ? ghCache?.prs ?? null : null,
    issues: withGh ? ghCache?.issues ?? null : null,
  };
}

// ---------------------------------------------------------------------------------- board

const BOARD = 'docs/cde/board.json';

/** The board's items; throws when board.json does not parse, so no write ever replaces it. */
function readBoard(repo: string, proposed?: string): BoardItem[] {
  const path = join(repo, BOARD);
  if (proposed === undefined && !existsSync(path)) return [];
  type Board = { items?: unknown } | unknown[] | null;
  const board = JSON.parse((proposed ?? read(path)).replace(/^\uFEFF/, '')) as Board;
  if (Array.isArray(board)) return board as BoardItem[];
  if (!board || !Array.isArray(board.items)) throw new Error(`${BOARD} holds no items list`);
  return board.items as BoardItem[];
}

/** The board for the index: unreadable items are left out, an unreadable file is one note. */
function indexBoard(repo: string): BoardItem[] {
  try {
    return readBoard(repo)
      .filter((it) => it && typeof it === 'object' && typeof it.id === 'string');
  } catch {
    return [{
      id: 'board-unreadable', kind: 'note', text: `${BOARD} does not parse; fix it in the file`,
      status: 'open', by: 'auto:cde', at: '',
    }];
  }
}

const OPEN_MARK = new RegExp([
  'not yet confirmed', 'to be confirmed', 'to confirm\\b', '\\bOpen:',
  '\\b(?:is|stays) (?:still )?open(?![-\\w])(?! world)', 'opt-in (?:is )?(?:still )?open\\b',
  '\\(open\\)', ':\\s*open\\.', '\\bopen points\\b', '\\bclarification\\b[^.]*\\bopen(?![-\\w])',
  'until (?:Felix|he) (?:delivers|confirms)', '\\bcomes? from Felix',
].join('|'), 'i');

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
  /** Ask GitHub for open pull requests and issues (needs `gh` and network). */
  github?: boolean;
}

/** Build the index of the repo; GitHub data is the last background answer (refreshGitHub). */
export function buildIndex(
  { repo, publicDir, github = true }: IndexOptions,
): CdeIndex {
  const claude = join(repo, 'CLAUDE.md');
  const files = assets(publicDir);
  const tests = testTexts(repo);
  return {
    generatedAt: new Date().toISOString(),
    writable: false,
    git: gitInfo(repo, github),
    modules: modules(repo, tests),
    docs: docs(repo),
    assets: files,
    media: mediaIndex(repo, files),
    worlds: ['world', 'world-collage', 'world-airport', 'world-fixture']
      .filter((name) => existsSync(join(publicDir, name, 'meta.json'))),
    lore: loreFiles(repo, tests),
    board: indexBoard(repo),
    openInCanon: existsSync(claude) ? openInCanon(read(claude)) : [],
    codeTodos: codeTodos(repo),
  };
}

// ---------------------------------------------------------------------------------- write

/** Hash a document is saved against, so a save never overwrites someone else's edit. */
export function textHash(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 12);
}

const ISO_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;

/** The board after a change: `put` adds or replaces by id, `remove` drops. */
export function changeBoard(
  items: BoardItem[], op: 'put' | 'remove', item: BoardItem,
): BoardItem[] {
  const refuse = 'Board item needs an id, a text and an author like user:felix';
  if (op !== 'put' && op !== 'remove') throw new Error('Board op must be put or remove');
  if (typeof item !== 'object' || item === null || typeof item.id !== 'string') {
    throw new Error(refuse);
  }
  const { id, kind, text, ref, status, by, at } = item;
  if (!/^[\w-]{4,40}$/.test(id) || typeof text !== 'string' || !text.trim() || text.length > 8000
    || typeof by !== 'string' || !/^[\w-]+(:[\w.-]+)+$/.test(by)) throw new Error(refuse);
  if (!['todo', 'discuss', 'note'].includes(kind) || !['open', 'done'].includes(status)
    || (ref !== undefined && (typeof ref !== 'string' || ref.length > 400))
    || typeof at !== 'string' || !ISO_TIME.test(at) || Number.isNaN(Date.parse(at))) {
    throw new Error('Board item needs kind todo|discuss|note, status open|done and an ISO time');
  }
  if (op === 'remove') return items.filter((it) => it.id !== id);
  const clean: BoardItem = { id, kind, text, status, by, at };
  if (ref !== undefined) clean.ref = ref;
  const found = items.findIndex((it) => it.id === id);
  return found < 0 ? [...items, clean] : items.map((it) => (it.id === id ? clean : it));
}

type StringChange = Extract<Change, { type: 'string' }>;

/** A change read from JSON, checked field by field; throws on anything else. */
function checkChange(change: unknown): Change {
  if (typeof change !== 'object' || change === null || Array.isArray(change)) {
    throw new Error('A change must be an object');
  }
  const c = change as Record<string, unknown>;
  if (c.type === 'board') {
    if (c.op !== 'put' && c.op !== 'remove') throw new Error('Board op must be put or remove');
    return { type: 'board', op: c.op, item: c.item as BoardItem };
  }
  if (c.type !== 'string' && c.type !== 'doc') {
    throw new Error(`Unknown change type: ${String(c.type)}`);
  }
  if (typeof c.file !== 'string' || typeof c.text !== 'string') {
    throw new Error('A change needs a file and a text');
  }
  if (c.type === 'doc') {
    if (typeof c.base !== 'string') throw new Error('A document change needs a base hash');
    return { type: 'doc', file: c.file, base: c.base, text: c.text };
  }
  if (!Number.isInteger(c.line) || (c.line as number) < 1 || typeof c.old !== 'string'
    || (c.base !== undefined && typeof c.base !== 'string')) {
    throw new Error('A string change needs a line, the old text and a text base');
  }
  if (!c.text.trim()) throw new Error('Empty text: delete the line in the file instead');
  const out: StringChange = {
    type: 'string', file: c.file, line: c.line as number, old: c.old, text: c.text,
  };
  if (typeof c.base === 'string') out.base = c.base;
  return out;
}

/** Normalised path and absolute file of an editable `file`; throws when it is not one. */
function editablePath(repo: string, file: string, allowed: (f: string) => boolean, what: string) {
  const rel = normalizePath(file);
  const path = rel !== null && allowed(rel) ? repoFile(repo, rel) : null;
  if (rel === null || path === null) throw new Error(`Not an editable ${what}: ${file}`);
  return { rel, path };
}

/** Keep a checked batch entirely in memory, including its first board entry. */
function saveProposal(
  path: string, text: string, preview: Map<string, string> | undefined, createParent = false,
): void {
  if (preview) {
    preview.set(path, text);
    return;
  }
  if (createParent) mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** Apply one change to the working tree or a batch preview. Return the repo-relative path. */
export function applyChange(repo: string, change: Change, preview?: Map<string, string>): string {
  const c = checkChange(change);
  if (c.type === 'board') {
    const path = join(repo, BOARD);
    const before = readBoard(repo, preview?.get(path));
    const items = changeBoard(before, c.op, c.item);
    if (JSON.stringify(items) === JSON.stringify(before)) return BOARD;
    saveProposal(path, `${JSON.stringify({ items }, null, 1)}\n`, preview, true);
    return BOARD;
  }
  if (c.type === 'string') {
    const { rel, path } = editablePath(repo, c.file, writableLore, 'lore file');
    const source = preview?.get(path) ?? read(path);
    saveProposal(path, replaceString(source, c.line, c.old, c.text, c.base), preview);
    return rel;
  }
  const { rel, path } = editablePath(repo, c.file, isLoreDoc, 'document');
  if (!c.text.trim()) throw new Error('Empty document: delete the file in git instead');
  const disk = preview?.get(path) ?? read(path);
  const bom = disk.startsWith('\uFEFF') ? '\uFEFF' : '';
  let body = lf(c.text.replace(/^\uFEFF/, ''));
  if (disk.includes('\r\n')) body = body.replace(/\n/g, '\r\n');
  if (bom + body === disk) return rel;
  // The page may hash the raw text, the LF text, or either without a BOM (fetch drops it).
  const plain = disk.slice(bom.length);
  const bases = [disk, lf(disk), plain, lf(plain)].map(textHash);
  if (!bases.includes(c.base)) throw new Error('Document changed on disk: reload it first');
  saveProposal(path, bom + body, preview);
  return rel;
}

/**
 * Apply a batch (an exported queue). String edits of one file made on the file as it is
 * (base matches) land together, located on that text, so no edit shifts another; the rest
 * go one by one through applyChange. One bad entry never stops the others. In check mode,
 * later changes see all earlier successful edits without creating any files or directories.
 */
export function applyChanges(
  repo: string, changes: unknown[], mode: 'check' | 'apply' = 'apply',
): ApplyResult[] {
  const preview = mode === 'apply' ? undefined : new Map<string, string>();
  const results: ApplyResult[] =
    changes.map(() => ({ ok: false, file: '', message: 'not applied' }));
  const named = (raw: unknown) => {
    type Named = { type?: unknown; file?: unknown };
    const r = raw && typeof raw === 'object' ? (raw as Named) : {};
    if (r.type === 'board') return BOARD;
    return typeof r.file === 'string' ? r.file : '';
  };
  const fail = (i: number, error: unknown) => {
    results[i] = { ok: false, file: named(changes[i]), message: (error as Error).message };
  };
  const groups = new Map<string, { rel: string; edits: { i: number; c: StringChange }[] }>();
  const later: number[] = [];
  changes.forEach((raw, i) => {
    try {
      const c = checkChange(raw);
      if (c.type !== 'string' || c.base === undefined) return void later.push(i);
      const { rel, path } = editablePath(repo, c.file, writableLore, 'lore file');
      const group = groups.get(path) ?? { rel, edits: [] };
      group.edits.push({ i, c });
      groups.set(path, group);
    } catch (error) {
      fail(i, error);
    }
  });
  for (const [path, { rel, edits }] of groups) {
    let source: string;
    try {
      source = read(path);
    } catch (error) {
      for (const { i } of edits) fail(i, error);
      continue;
    }
    const hash = textHash(lf(source));
    const all = scanStrings(source);
    const hits: { s: LoreString; text: string; i: number }[] = [];
    for (const { i, c } of edits) {
      try {
        checkStringBase(all, hash, c.old, c.text, c.base);
        const s = locate(source, all, c.line, c.old, true);
        if (hits.some((h) => h.s.start === s.start)) {
          throw new Error('Same text edited twice in this batch: edit it once');
        }
        hits.push({ s, text: c.text, i });
      } catch (error) {
        fail(i, error);
      }
    }
    if (hits.length === 0) continue;
    try {
      saveProposal(path, splice(source, hits), preview);
      for (const h of hits) results[h.i] = { ok: true, file: rel, message: '' };
    } catch (error) {
      for (const h of hits) fail(h.i, error);
    }
  }
  for (const i of later.sort((a, b) => a - b)) {
    try {
      const file = applyChange(repo, changes[i] as Change, preview);
      results[i] = { ok: true, file, message: '' };
    } catch (error) {
      fail(i, error);
    }
  }
  return results;
}

// ---------------------------------------------------------------------------------- story

/** What the story needs of a Vite dev server: its SSR module loader. */
export interface ModuleLoader {
  ssrLoadModule(url: string): Promise<Record<string, unknown>>;
}

/** The game sources as story-export.ts names them: repo path by source name. */
type Sources = Readonly<Record<string, string>>;
type ExportStory = (game: Record<string, unknown>, index: CdeIndex) => Promise<unknown>;

/**
 * The story (src/cde/story-export.ts) of the game data and `index`, the same units the CDE
 * pages show, loaded through Vite's SSR loader. A game module that fails to load is null.
 */
export async function storyOf(index: CdeIndex, loader: ModuleLoader): Promise<unknown> {
  const mod = await loader.ssrLoadModule('/src/cde/story-export.ts');
  const sources = mod.REPO_PATH as Sources;
  const game: Record<string, unknown> = {};
  for (const [name, path] of Object.entries(sources)) {
    try {
      game[name] = await loader.ssrLoadModule(`/${path.replace(/^apps\/web\//, '')}`);
    } catch (error) {
      process.stderr.write(`cde: ${path} failed to load: ${(error as Error).message}\n`);
      game[name] = null;
    }
  }
  return (mod.exportStory as ExportStory)(game, index);
}

/** A Vite server without a port for `storyOf` (the CLI and the build); close it after use. */
export async function storyServer(webRoot: string): Promise<ModuleLoader & {
  close(): Promise<void>;
}> {
  const { createServer } = await import('vite');
  return createServer({
    root: webRoot, configFile: false, appType: 'custom', logLevel: 'error', publicDir: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
}

// ------------------------------------------------------------------------------------ cli

/** Repo root and public folder for this checkout; CDE_REPO and CDE_PUBLIC point elsewhere. */
export function defaultOptions(): IndexOptions {
  const repo = process.env.CDE_REPO ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  return { repo, publicDir: process.env.CDE_PUBLIC ?? join(repo, 'apps/web/public') };
}

if (import.meta.main) {
  const [command, arg] = process.argv.slice(2);
  const options = defaultOptions();
  if (command === 'index') {
    if (options.github !== false) await refreshGitHub(options.repo);
    process.stdout.write(`${JSON.stringify(buildIndex(options), null, 1)}\n`);
  } else if (command === 'story') {
    const server = await storyServer(join(options.repo, 'apps/web'));
    try {
      const story = await storyOf(buildIndex({ ...options, github: false }), server);
      process.stdout.write(`${JSON.stringify(story, null, 1)}\n`);
    } finally {
      await server.close();
    }
  } else if ((command === 'check' || command === 'apply') && arg) {
    if (command === 'apply') {
      const branch = git(options.repo, ['branch', '--show-current']);
      if (!branch || branch === 'main') {
        process.stderr.write('Switch to a topic branch before applying a proposal for review.\n');
        process.exit(2);
      }
    }
    let parsed: unknown;
    let problem = '';
    try {
      parsed = JSON.parse(read(arg).replace(/^\uFEFF/, ''));
      if (!Array.isArray(parsed)) problem = 'expected a JSON array of changes';
      else if (parsed.length === 0) problem = 'expected at least one change';
    } catch (error) {
      problem = (error as Error).message;
    }
    const changes = Array.isArray(parsed) ? (parsed as unknown[]) : [];
    if (problem) {
      process.stdout.write(`error ${arg}: ${problem}\n`);
      process.exitCode = 2;
    } else {
      const results = applyChanges(options.repo, changes, command);
      results.forEach((r, i) => {
        const raw = changes[i] as { type?: unknown } | null;
        const type = raw && typeof raw === 'object' && typeof raw.type === 'string'
          ? raw.type : '?';
        process.stdout.write(r.ok ? `ok    ${r.file}\n`
          : `skip  ${type}${r.file ? ` ${r.file}` : ''}: ${r.message}\n`);
      });
      process.exitCode = results.every((r) => r.ok) ? 0 : 1;
    }
  } else {
    process.stdout.write('usage: node scripts/cde.ts index | story | '
      + 'check <changes.json> | apply <changes.json>\n');
    process.exitCode = 2;
  }
}
