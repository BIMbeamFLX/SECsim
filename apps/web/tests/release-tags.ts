/**
 * The release scan's reading of the code (compliance F25; CLAUDE.md "Gigi's release"): where a
 * source file gives Gigi words or puts his name under a card, and which tags each such line
 * carries. The tags are those of tests/gigi-lines.ts: a cut or a filler inside the kick-off's
 * generated deck, "// needs Gigi's release" everywhere else.
 *
 * A tag belongs to its own line or entry, never to a neighbour's. It stands at the end of the
 * line's row, in the comment rows right above it, or right above its entry: over the entry's
 * `{`, its plain `key: value,` rows or the declaration of a constant that holds the words. An
 * entry that names its speaker on one row and has its words on a `text:` row below may carry it
 * right above that row instead. A call split over rows (`say(`, then `'Gigi',` on the next row)
 * is read at its speaker's row; its tag may also stand at the end of the call's first row or
 * right above it. The climb to the top of an entry stops at a row that is a line of its own, so
 * a tag never serves the line below its own. A tag above a blank row or a closing bracket serves
 * nothing.
 *
 * Used by tests/release-scan.test.ts on every file below src, and through textTags by the
 * story's word tests (tests/objectives.test.ts, tests/week1-chain.test.ts).
 */
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CUT_TAG, FILLER_TAG, fileSites, generatedBlock, RELEASE_TAG } from './gigi-lines';

/** The kind of a tag. */
export type TagKind = 'release' | 'cut' | 'filler';

/** A tag that serves a line: its row and its kind. */
export interface Tag {
  row: number;
  kind: TagKind;
}

/** The tag a comment is, or null. */
function tagIn(comment: string): TagKind | null {
  const note = comment.trim();
  if (note === RELEASE_TAG) return 'release';
  if (CUT_TAG.test(note)) return 'cut';
  return note === FILLER_TAG ? 'filler' : null;
}

/** True for a row that is only a `//` comment. */
const isNote = (row: string): boolean => row.trim().startsWith('//');

/** True for a row that is only a comment: `//`, or a row of a doc comment. */
const isComment = (row: string): boolean => /^(\/\/|\/\*|\*)/.test(row.trim());

/** The comment at the end of a row of code, or ''. */
const trailingNote = (row: string): string => /\s(\/\/ .*)$/.exec(row)?.[1] ?? '';

/** A row of an entry above its words: its `{`, a plain `key: value,` row, a constant's name. */
const OPENER = /^(?:\{|[\w$]+\s*:\s*[^{[(]*,|(?:export\s+)?const\s+[\w$]+\s*(?::[^=]+)?=)$/;

/** A row that holds an entry's words: `text: ...`. */
const TEXT_ROW = /^text\s*:/;

/** A row that names an entry's speaker and nothing else: `speaker: G,`. */
const SPEAKER_ROW = /^(?:speaker|who|by)\s*:\s*[^,]+,$/;

/** A row of code that ends by opening a call that gives words: `say(`, `story.line(`. */
const CALL_OPEN = /\b(?:say|line|stage|feed)\(\s*$/;

/** A row of code without the comment at its end. */
const code = (row: string): string => row.replace(/\s\/\/.*$/, '');

/** The row (from 0) of a call opened right above row i, comments between skipped; else null. */
function callAbove(rows: readonly string[], i: number): number | null {
  let k = i - 1;
  while (k >= 0 && (rows[k].trim() === '' || isNote(rows[k]))) k -= 1;
  return k >= 0 && CALL_OPEN.test(code(rows[k])) ? k : null;
}

/** True for a row (from 0) that is one of his lines. */
type IsLine = (row: number) => boolean;

/** The tags in the comment rows right above the entry of row `at`, in file order. */
function tagsAbove(rows: readonly string[], at: number, isLine: IsLine): Tag[] {
  const climbs = (row: string): boolean => OPENER.test(row.trim()) || CALL_OPEN.test(row);
  let top = at;
  while (top > 0 && climbs(rows[top - 1]) && !isLine(top - 1)) top -= 1;
  const found: Tag[] = [];
  for (let k = top - 1; k >= 0 && isNote(rows[k]); k -= 1) {
    const kind = tagIn(rows[k]);
    if (kind !== null) found.unshift({ row: k, kind });
  }
  return found;
}

/** For a row that names an entry's speaker, the entry's `text:` row below it; else null. */
function textRowBelow(rows: readonly string[], i: number): number | null {
  if (!SPEAKER_ROW.test(rows[i].trim())) return null;
  for (let k = i + 1; k < rows.length; k += 1) {
    const next = rows[k].trim();
    if (TEXT_ROW.test(next)) return k;
    if (!OPENER.test(next) && !isNote(next)) return null;
  }
  return null;
}

/**
 * The tags that serve the line at row i (rows from 0): the one at the end of its row, those
 * right above it or its entry, for a row that names the entry's speaker those right above its
 * `text:` row, and for the first argument of a split call the one at the end of the call's row.
 * Rows that are lines of their own (isLine) end the climb to an entry's top.
 */
function tagsOf(rows: readonly string[], i: number, isLine: IsLine): Tag[] {
  const text = textRowBelow(rows, i);
  const above = tagsAbove(rows, i, isLine);
  if (text !== null) above.push(...tagsAbove(rows, text, isLine));
  const found = new Map(above.map((tag) => [tag.row, tag.kind]));
  const call = callAbove(rows, i);
  const opening = call === null ? null : tagIn(trailingNote(rows[call]));
  if (call !== null && opening !== null) found.set(call, opening);
  const own = tagIn(trailingNote(rows[i]));
  if (own !== null) found.set(i, own);
  return [...found].sort(([a], [b]) => a - b).map(([row, kind]) => ({ row, kind }));
}

/** One way of giving Gigi words, or his name or seal under a text. */
interface Rule {
  readonly name: string;
  readonly re: RegExp;
}

const GIGI = String.raw`(?:gigi|Gigi|GIGI)`;

/** Past-tense verbs after his name: a text that tells what he did. */
const DEEDS = ['[a-z]+ed', 'wrote', 'took', 'sent', 'gave', 'made', 'threw', 'left', 'put', 'set',
  'cut', 'told', 'said', 'kept', 'sold', 'won', 'lost'].join('|');

/** The rules every file is read with. */
const RULES: readonly Rule[] = [
  // say('Gigi', …), line('gigi', …), feed('Gigi', …), stage('(Gigi nods)').
  { name: 'call', re: new RegExp(String.raw`\b(?:say|line|stage|feed)\(\s*['"\`]\(?${GIGI}\b`) },
  // { who: 'gigi' }, speaker: 'GIGI', reaction: { by: 'Gigi' }, speaker: SPEAKERS.gigi.
  {
    name: 'field',
    re: new RegExp(
      String.raw`\b(?:speaker|who|by)\s*:\s*(?:['"\`]${GIGI}['"\`]|SPEAKERS\.gigi\b)`,
    ),
  },
  // A line map keyed by him: gigi: 'text' or gigi: [ … ].
  { name: 'map', re: new RegExp(String.raw`^\s*['"]?${GIGI}['"]?\s*:\s*['"\`[]`) },
  // A navigator's name tag handed to a line.
  { name: 'navigator', re: /\bSPEAKERS\.gigi\b/ },
  // Notes and notices under the captain's key, cards with his name, picture or seal. "E · Gigi's
  // kick-off" names his talk: it signs nothing.
  {
    name: 'card',
    re: new RegExp(
      [
        String.raw`printed:\s*'captain'`,
        String.raw`signer:\s*KEYS\.captain\b`,
        'Signed: Captain',
        'Captain Gigi',
        String.raw`· Gigi\b(?!['’]s)`,
        "Gigi(?:'|’)s seal",
        'Picture of Gigi',
      ].join('|'),
    ),
  },
  // A narrated deed: a text that opens on him and a past-tense verb ('Gigi removed ...').
  { name: 'deed', re: new RegExp(String.raw`['"\`]${GIGI}\s+(?:${DEEDS})\b`) },
  // A stage direction that opens on him: '(Gigi raises a glass.)'.
  { name: 'staged', re: new RegExp(String.raw`['"\`]\(${GIGI}\b`) },
  // Words quoted under his name: 'Gigi: “…”', "Gigi: \"…\"", `Gigi: ${line}`, 'Gigi: ' + line.
  {
    name: 'quote',
    re: new RegExp(String.raw`['"\`]${GIGI}:\s*(?:\\?["“]|\$\{|['"\`]\s*\+)`),
  },
];

/** A constant that holds his name, as the kick-off deck's `const G = 'Gigi';`. */
const ALIAS = new RegExp(
  String.raw`^\s*(?:export\s+)?const\s+([\w$]+)\s*(?::[^=]+)?=\s*['"\`]${GIGI}['"\`];`,
);

/**
 * The rule each row of a file matches, by row (null: none, a comment, or a row that defines a
 * name for him or a helper that speaks as him). Besides the shared rules, a file is read for
 * the names that hold his (`{ speaker: G }`, `say(G, …)`), for calls of its helpers that hand
 * their line to him (`cut('gigi-title', …)`, `fill(…)`) and for a call split over rows whose
 * first argument, on the row after `say(`, is his name ('split-call').
 */
function rulesAt(rows: readonly string[]): (string | null)[] {
  const aliases = rows.flatMap((row) => ALIAS.exec(row)?.[1] ?? []);
  const names = [String.raw`['"\`]${GIGI}['"\`]`, ...aliases].join('|');
  const define = String.raw`^\s*(?:export\s+)?const\s+([\w$]+)\s*=\s*\(.*=>`;
  const helper = new RegExp(String.raw`${define}.*\bspeaker\s*:\s*(?:${names})(?![\w$])`);
  const helpers = rows.flatMap((row) => helper.exec(row)?.[1] ?? []);
  const rules = [...RULES];
  const speakers = [String.raw`['"\`]\(?${GIGI}\b`];
  if (aliases.length > 0) {
    const named = String.raw`(?:${aliases.join('|')})\b(?!\s*[.([])`;
    const field = String.raw`\b(?:speaker|who|by)\s*:\s*${named}`;
    const call = String.raw`\b(?:say|line|stage|feed)\(\s*${named}`;
    rules.push({ name: 'alias', re: new RegExp(`${field}|${call}`) });
    speakers.push(named);
  }
  if (helpers.length > 0) {
    const call = String.raw`(?<![\w$.])(?:${helpers.join('|')})\(`;
    rules.push({ name: 'helper', re: new RegExp(call) });
  }
  // The first argument of a split call: his name opens the row, `say(` ends the code above.
  const first = new RegExp(`^\\s*(?:${speakers.join('|')})`);
  return rows.map((row, i) => {
    if (isComment(row) || ALIAS.test(row) || helper.test(row)) return null;
    const rule = rules.find((each) => each.re.test(row))?.name;
    if (rule !== undefined) return rule;
    return first.test(row) && callAbove(rows, i) !== null ? 'split-call' : null;
  });
}

/** A line of Gigi's the scan found, and where; `block` is the top-level declaration it is in. */
export interface Hit {
  readonly file: string;
  /** Its row, from 1. */
  readonly line: number;
  readonly rule: string;
  readonly block: string;
  readonly text: string;
  /** The tags that serve it, their rows from 1. */
  readonly tags: readonly Tag[];
  /** In the kick-off's generated deck, where his lines are cuts or fillers. */
  readonly deck: boolean;
}

/** Rows of a source text, line ends of any kind. */
const rowsIn = (source: string): string[] => source.split(/\r?\n/);

/** Every line of Gigi's in one source text, with the tags that serve it. */
export function scanSource(file: string, source: string): Hit[] {
  const rows = rowsIn(source);
  const rules = rulesAt(rows);
  const isLine: IsLine = (row) => rules[row] !== null;
  const deck = generatedBlock(rows, 'deck');
  const hits: Hit[] = [];
  let block = '';
  rows.forEach((row, i) => {
    const top = /^(?:export\s+)?(?:const|let|function|type|interface|class)\s+(\w+)/.exec(row);
    if (top) block = top[1];
    const rule = rules[i];
    if (rule === null) return;
    hits.push({
      file,
      line: i + 1,
      rule,
      block,
      text: row.trim(),
      tags: tagsOf(rows, i, isLine).map((tag) => ({ row: tag.row + 1, kind: tag.kind })),
      deck: deck !== null && i >= deck.from && i < deck.to,
    });
  });
  return hits;
}

/** What is wrong with each line's tags: exactly one, a cut or a filler in the deck only. */
export function hitProblems(hits: readonly Hit[]): string[] {
  return hits.flatMap((hit) => {
    const where = `${hit.file}:${hit.line} (${hit.rule}) ${hit.text}`;
    if (hit.tags.length !== 1) return [`${where}: ${hit.tags.length} tags, not 1`];
    const { kind } = hit.tags[0];
    if (hit.deck && kind === 'release') return [`${where}: in the kick-off, a cut or a filler`];
    if (!hit.deck && kind !== 'release') return [`${where}: a ${kind} outside the kick-off`];
    return [];
  });
}

/**
 * Tags in one source text that serve no line: above a blank row, a closing bracket or the end
 * of the file; a second tag above the same row; a cut or a filler outside the deck.
 */
export function looseTags(file: string, source: string): string[] {
  const rows = rowsIn(source);
  const deck = generatedBlock(rows, 'deck');
  const problems: string[] = [];
  rows.forEach((row, i) => {
    const kind = isNote(row) ? tagIn(row) : null;
    if (kind === null) return;
    let next = i + 1;
    while (next < rows.length && isNote(rows[next])) next += 1;
    const below = rows[next]?.trim() ?? '';
    const more = rows.slice(i + 1, next).filter((note) => tagIn(note) !== null).length;
    const at = `${file}:${i + 1}`;
    if (below === '' || /^[\])}]/.test(below)) problems.push(`${at}: a tag above no line`);
    if (more > 0) problems.push(`${at}: ${more + 1} tags above one row`);
    const inDeck = deck !== null && i >= deck.from && i < deck.to;
    if (kind !== 'release' && !inDeck) problems.push(`${at}: a ${kind} outside the deck`);
  });
  return problems;
}

/**
 * The tags that serve each place where a text stands in a file (its rows), one list per place:
 * the story's word tests find his lines by their words and ask for each place's own tag.
 */
export function textTags(rows: readonly string[], text: string): Tag[][] {
  const rules = rulesAt(rows);
  const isLine: IsLine = (row) => rules[row] !== null;
  return (fileSites(rows).get(text) ?? []).map((site) => tagsOf(rows, site.row - 1, isLine));
}

/** The TypeScript files below a folder, as paths relative to it with forward slashes. */
export function sourceFiles(root: string, dir: string = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(root, path);
    return entry.name.endsWith('.ts') ? [relative(root, path).replace(/\\/g, '/')] : [];
  });
}
