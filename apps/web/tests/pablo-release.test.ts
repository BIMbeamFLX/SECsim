/**
 * Pablo's release (CLAUDE.md, "Gigi and Pablo"; fixtures/pablo-release.txt): every string the code puts
 * in his mouth or that names him is, as a whole, a line of the list he released, word for word,
 * or carries `// needs Pablo's release` on its row or above it (above its object, or above its
 * `text:` row). The scan reads every source file, the talks and the kick-off included, a row at
 * a time as the house style writes strings; 'a ' + 'b' is one string, also across rows.
 *
 * Said by him: the text of an object whose speaker, by or who is him (his name, or a constant
 * holding it), say('Pablo', '…'), a "Pablo: …" label and his NPC's T lines. Naming him: any
 * other string with "Pablo" in it. His bare name (a label, a speaker value, "Pablo: ${line}") is
 * no line. FLX600's joke about him after a lost match of his stays out of the game.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RELEASES_MD, releasedLines } from './releases';

const MARKER = "// needs Pablo's release";
const SRC = fileURLToPath(new URL('../src/', import.meta.url));

/** A released line as a whole-string pattern: "..." in the list stands for any text. */
function linePattern(line: string): RegExp {
  const escaped = line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(?:\\\.){3}/g, '.*');
  return new RegExp(`^${escaped}$`);
}

/** One string of the code: its text (`${…}` read as …), its row and the columns it spans. */
interface Str {
  readonly text: string;
  readonly row: number;
  readonly at: number;
  readonly end: number;
}

/** One row: its code without the trailing comment, and its strings in order. */
interface Lexed {
  readonly code: string;
  readonly strs: readonly Str[];
}

/** A string said by Pablo or naming him, and whether it may stand. */
interface Hit {
  readonly file: string;
  readonly line: number;
  readonly kind: 'said' | 'named';
  readonly text: string;
  readonly released: boolean;
  readonly marked: boolean;
}

const NAME = /\bPablo\b|\bPABLO\b/;
const LABEL = /^(?:Pablo|PABLO):\s*/;
/** A row that opens an object or a list: `{`, `help: {`, `lines: [`. */
const OPENER = /^(?:[\w$.]+\s*[:=]\s*)?[{[(]$/;
/** A row the tag may stand above without being its line: a speaker, an id, a number. */
const KEY_ROW =
  /^(?:(?:speaker|by|who|id|look|kind)\s*:\s*\S+|\w+\s*:\s*(?:-?[\d.]+|[A-Za-z_$][\w.$]*))\s*,$/;
const PLUS = /^\s*\+\s*$/;

const isComment = (text: string): boolean =>
  text.startsWith('//') || text.startsWith('*') || text.startsWith('/*');

/** Split one row into its code and its strings. */
function lex(row: string, index: number): Lexed {
  if (isComment(row.trim())) return { code: '', strs: [] };
  const strs: Str[] = [];
  let i = 0;
  while (i < row.length) {
    const c = row[i];
    if (c === '/' && row[i + 1] === '/') return { code: row.slice(0, i), strs };
    if (c !== "'" && c !== '"' && c !== '`') {
      i += 1;
      continue;
    }
    let j = i + 1;
    let text = '';
    while (j < row.length && row[j] !== c) {
      if (row[j] === '\\') {
        text += row[j + 1] ?? '';
        j += 2;
      } else if (c === '`' && row.startsWith('${', j)) {
        const close = row.indexOf('}', j);
        text += '…';
        j = close < 0 ? row.length : close + 1;
      } else {
        text += row[j];
        j += 1;
      }
    }
    strs.push({ text, row: index, at: i, end: j + 1 });
    i = j + 1;
  }
  return { code: row, strs };
}

/** Every string of a file, each joined with what a + adds to it on its row or the next. */
function strings(lexed: readonly Lexed[]): Str[] {
  const out: Str[] = [];
  const joined = new Set<Str>();
  for (const { strs } of lexed) {
    for (const first of strs) {
      if (joined.has(first)) continue;
      let text = first.text;
      let current = first;
      for (;;) {
        const { code, strs: own } = lexed[current.row];
        const beside = own[own.indexOf(current) + 1];
        const below = lexed[current.row + 1];
        let next: Str | undefined;
        if (beside && PLUS.test(code.slice(current.end, beside.at))) next = beside;
        else if (!beside && PLUS.test(code.slice(current.end)) && below?.strs[0]) {
          const cont = below.strs[0];
          if (below.code.slice(0, cont.at).trim() === '') next = cont;
        }
        if (!next) break;
        text += next.text;
        joined.add(next);
        current = next;
      }
      out.push({ ...first, text });
    }
  }
  return out;
}

/** Names that hold Pablo in this file: its own constants, and those exported elsewhere. */
function pabloNames(source: string, exported: ReadonlySet<string>): Set<string> {
  const names = new Set(exported);
  for (;;) {
    const size = names.size;
    for (const m of source.matchAll(/\bconst\s+(\w+)\s*(?::\s*\w+\s*)?=\s*([^;\r\n]+);/g)) {
      const value = m[2].trim();
      if (/^(['"`])pablo\1$/i.test(value) || names.has(value)) names.add(m[1]);
    }
    if (names.size === size) return names;
  }
}

/** True if the tag is on the row, or above it over comments, openers and key rows. */
function marked(rows: readonly string[], row: number): boolean {
  if (rows[row].includes(MARKER)) return true;
  for (let k = row - 1; k >= 0; k -= 1) {
    const text = rows[k].trim();
    if (text === MARKER) return true;
    if (!(isComment(text) || OPENER.test(text) || KEY_ROW.test(text))) return false;
  }
  return false;
}

/** The strings said by Pablo in a file: speaker fields, calls and his NPC's T lines. */
function saidStrings(
  rows: readonly string[],
  lexed: readonly Lexed[],
  all: readonly Str[],
  names: ReadonlySet<string>,
): Set<Str> {
  const said = new Set<Str>();
  const isPablo = (token: string): boolean => /^(['"`])pablo\1$/i.test(token) || names.has(token);
  const first = (row: number, after = -1): Str | undefined =>
    all.find((s) => s.row === row && s.at > after);
  const add = (s: Str | undefined): void => {
    if (s) said.add(s);
  };
  let npc = false;
  lexed.forEach(({ code }, r) => {
    const text = code.trim();
    if (/^id:\s*'/.test(text)) npc = /^id:\s*'pablo'/.test(text);
    if (npc && /^lines:\s*\[/.test(text)) {
      for (let k = r + 1; k < rows.length && !/^\s*\]/.test(rows[k]); k += 1) add(first(k));
    }
    const token = String.raw`((['"\`])\w+\2|[A-Za-z_$][\w$]*)`;
    const field = new RegExp(String.raw`\b(?:speaker|by|who)\s*:\s*${token}`).exec(code);
    if (field && isPablo(field[1])) {
      const end = field.index + field[0].length;
      const key = /\b(?:text|line)\s*:\s*/.exec(code.slice(end));
      if (key) add(first(r, end + key.index));
      for (let k = r + 1; !key && k < Math.min(rows.length, r + 6); k += 1) {
        const next = lexed[k].code.trim();
        if (/^(?:text|line)\s*:/.test(next)) {
          add(first(k));
          break;
        }
        if (next !== '' && !KEY_ROW.test(next)) break;
      }
    }
    const call = new RegExp(String.raw`\b(?:say|line|feed)\(\s*${token}\s*,`).exec(code);
    if (call && isPablo(call[1])) add(first(r, call.index + call[0].length - 1));
  });
  return said;
}

/** Every string said by Pablo or naming him in one file (1-based lines). */
function scan(
  file: string,
  source: string,
  released: readonly RegExp[],
  exported: ReadonlySet<string> = new Set(),
): Hit[] {
  const rows = source.replace(/\r\n/g, '\n').split('\n');
  const lexed = rows.map(lex);
  const all = strings(lexed);
  const said = saidStrings(rows, lexed, all, pabloNames(source, exported));
  const hits: Hit[] = [];
  for (const s of all) {
    const label = LABEL.exec(s.text);
    const rest = label ? s.text.slice(label[0].length) : '';
    const bare = /^(?:Pablo|PABLO)$/.test(s.text.trim()) || (label !== null && rest === '…');
    let kind: Hit['kind'] | null = null;
    let text = s.text;
    if (said.has(s)) kind = 'said';
    else if (label && !bare) {
      kind = 'said';
      text = rest.replace(/^["“](.*)["”]$/, '$1');
    } else if (!bare && NAME.test(s.text)) kind = 'named';
    if (!kind) continue;
    const ok = released.some((re) => re.test(text));
    hits.push({ file, line: s.row + 1, kind, text, released: ok, marked: marked(rows, s.row) });
  }
  return hits;
}

/** Source files of the game, as paths relative to src with forward slashes. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [relative(SRC, path).replace(/\\/g, '/')] : [];
  });
}

/** An exception: a file and the strings in it, and why. */
interface Allow {
  readonly file: string;
  readonly match: RegExp;
  readonly reason: string;
}

/** Every entry names its reason; an entry that no longer matches anything fails the test. */
const ALLOW: readonly Allow[] = [
  {
    file: 'npc/flx.data.ts',
    match: /^his line said "a Notion template"|^new line: the released one/,
    reason: "FlxQuip.note: the reviewers' note on a quip's history, never shown or said",
  },
];

const LIST = releasedLines(RELEASES_MD);
const RELEASED = LIST.map(linePattern);
const files = sourceFiles(SRC);
const sources = new Map(files.map((file) => [file, readFileSync(join(SRC, file), 'utf-8')]));
const EXPORTED = new Set(
  [...sources.values()].flatMap((source) =>
    [...source.matchAll(/\bexport const (\w+) = (['"`])Pablo\2;/g)].map((m) => m[1]),
  ),
);
const hits = files.flatMap((file) => scan(file, sources.get(file) ?? '', RELEASED, EXPORTED));
const allows = (entry: Allow, hit: Hit): boolean =>
  entry.file === hit.file && entry.match.test(hit.text);

describe("Pablo's released list (fixtures/pablo-release.txt)", () => {
  it('reads every quote of the list as sent and leaves out the lines of FLX600', () => {
    expect(LIST.length).toBeGreaterThan(55);
    expect(LIST).toContain('The Time-Savings Bank encrypts too. It keeps the keys.');
    expect(LIST).toContain('Best of three. Best of five. Shut up, FLX.');
    expect(LIST).toContain('Win it and Pablo hands over something for your tech stack.');
    expect(LIST.some((line) => line.startsWith('Welcome to SEC!'))).toBe(false);
    expect(LIST.some((line) => line.startsWith('Pablo lost at his own table!'))).toBe(false);
    // The list's "..." stands for the numbers the screen fills in.
    expect(RELEASED.some((re) => re.test('Your record against Pablo: … won, … lost.'))).toBe(true);
  });

  it('reads one section of the list, up to the next heading', () => {
    const list = [
      '```text',
      'MONDAY (annex)',
      '- "One."',
      'YOUR REPLIES TO FLX600 (his line first)',
      '- FLX: "His joke."',
      '  You: "Two."',
      'Start:',
      '- "Three."',
      'FRIDAY',
      '- "Four."',
      '```',
    ].join('\n');
    expect(releasedLines(list)).toEqual(['One.', 'Two.', 'Three.', 'Four.']);
    expect(releasedLines(list, 'YOUR REPLIES TO FLX600')).toEqual(['Two.', 'Three.']);
    expect(releasedLines(list, 'SUNDAY')).toEqual([]);
    const replies = releasedLines(RELEASES_MD, 'YOUR REPLIES TO FLX600');
    expect(replies).toHaveLength(6);
    expect(replies).toContain('So you built a bank.');
    expect(replies.every((line) => LIST.includes(line))).toBe(true);
  });
});

describe('the Pablo scan', () => {
  const scanned = (source: string): Hit[] =>
    scan('fixture.ts', `const P = 'Pablo';\n${source}`, RELEASED);

  it('finds what he says: speaker fields, constants, calls, labels and T lines', () => {
    const found = scanned(
      [
        'const HOSTED = P;',
        "{ speaker: P, text: 'An invented line.' },",
        "{ speaker: HOSTED, text: 'Another one.' },",
        "{ who: 'pablo', id: 'x', text: 'A third.' },",
        '{',
        "  speaker: 'PABLO',",
        '  // a comment between',
        "  text: 'A fourth, one row down.',",
        '},',
        "help: { by: 'PABLO', line: 'A fifth.' },",
        "say('Pablo', 'A sixth.'),",
        'return `Pablo: "A seventh."`;',
        "id: 'pablo',",
        'lines: [',
        "  'An eighth.',",
        '],',
      ].join('\n'),
    );
    expect(found.map((hit) => hit.text)).toEqual([
      'An invented line.',
      'Another one.',
      'A third.',
      'A fourth, one row down.',
      'A fifth.',
      'A sixth.',
      'A seventh.',
      'An eighth.',
    ]);
    expect(found.every((hit) => hit.kind === 'said' && !hit.released && !hit.marked)).toBe(true);
  });

  it('finds what names him and joins a string split by +, also across rows', () => {
    const found = scanned(
      [
        "const a = 'Pablo waves from the door.';",
        "const b = 'Win once and Pablo ' +",
        "  'hands over something for your tech stack.';",
        "const c = 'Win it and Pablo ' + 'hands over something for your tech stack.';",
        'const d = `Your record against Pablo: ${w} won, ${l} lost.`;',
        'const e = `First to ${n}. Win it and Pablo hands over something for your tech stack.`;',
      ].join('\n'),
    );
    expect(found.map((hit) => [hit.line, hit.kind, hit.released])).toEqual([
      [2, 'named', false],
      [3, 'named', false],
      [5, 'named', true],
      [6, 'named', true],
      // A released line inside a longer string is not the released line.
      [7, 'named', false],
    ]);
    expect(found[1].text).toBe('Win once and Pablo hands over something for your tech stack.');
  });

  it('passes his released lines word for word, and only those', () => {
    const found = scanned(
      [
        "{ speaker: P, text: 'Works on my machine.' },",
        "{ speaker: P, text: 'Works on my machine. Space.' },",
        "{ speaker: P, text: '{n} in a row. My arm is now a distributed system.' },",
        "return 'Pablo switches to his coffee hand.';",
        "return 'Pablo switches to his coffee hand. Space.';",
      ].join('\n'),
    );
    expect(found.map((hit) => hit.released)).toEqual([true, false, true, true, false]);
  });

  it('takes the tag on the row, above it or above its object, not past a blank row', () => {
    const found = scanned(
      [
        `{ speaker: P, text: 'A.' }, ${MARKER}`,
        MARKER,
        "{ speaker: P, text: 'B.' },",
        MARKER,
        '{',
        '  atS: 0.4,',
        '  speaker: P,',
        "  text: 'C.',",
        '},',
        'help: {',
        "  by: 'PABLO',",
        `  ${MARKER}`,
        "  line: 'D.',",
        '},',
        MARKER,
        '',
        "{ speaker: P, text: 'E.' },",
        MARKER,
        "title: 'Table tennis with Pablo',",
        "text: 'Pablo invents a line.',",
      ].join('\n'),
    );
    expect(found.map((hit) => [hit.text, hit.marked])).toEqual([
      ['A.', true],
      ['B.', true],
      ['C.', true],
      ['D.', true],
      ['E.', false],
      ['Table tennis with Pablo', true],
      ['Pablo invents a line.', false],
    ]);
  });

  it('skips his bare name, ids, paths, comments and the speaker of a line held elsewhere', () => {
    const plain = [
      "export const HOST = 'Pablo';",
      "name: 'Pablo',",
      "diagram: { you: 'you', pablo: 'Pablo' },",
      "const cards = (['You', 'Pablo'] as const);",
      'farewell = `Pablo: ${text}`;',
      "options.say('PABLO', text);",
      "leash: 'pablo',",
      "import figure from './pablo-forehand.webp?url';",
      "// say('Pablo', 'a comment')",
      " * { speaker: 'PABLO', text: 'in a doc comment' }",
      "{ id: 'pablo', x: 1 }, // Pablo waits here",
    ];
    expect(scanned(plain.join('\n'))).toEqual([]);
  });
});

describe("the game's Pablo strings (CLAUDE.md, Pablo's release)", () => {
  it('reads the whole game, the talks and the kick-off included', () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files).toContain('talks/gigi.data.ts');
    expect(files.some((file) => file.startsWith('kickoff/'))).toBe(true);
    const said = hits.filter((hit) => hit.kind === 'said').map((hit) => hit.text);
    // Enough to show it sees his lines wherever they stand, not an empty pattern.
    expect(said.length).toBeGreaterThan(55);
    for (const line of [
      'The Time-Savings Bank encrypts too. It keeps the keys.',
      'Works on my machine.',
      'Hola! Coffee on the third floor. Chaos on all four.',
      'Gigi. Door. E. The rabbit hates waiting.',
      'Best of three. Best of five. Shut up, FLX.',
      "You're in. Walk at 16:30 from the Lido. Gigi leads.",
      'Table tennis is mandatory. Even at a barbecue. First to 3.',
    ]) {
      expect(said, line).toContain(line);
    }
    const named = hits.filter((hit) => hit.kind === 'named').map((hit) => hit.text);
    expect(named).toContain('Pablo wins');
    expect(named).toContain('Join Pablo at the hand press');
  });

  it('finds every string said by him or naming him released, or tagged', () => {
    const missing = hits
      .filter((hit) => !hit.released && !hit.marked && !ALLOW.some((entry) => allows(entry, hit)))
      .map((hit) => `${hit.file}:${hit.line} (${hit.kind}) ${hit.text}`);
    expect(missing, `released word for word, or "${MARKER}" above it`).toEqual([]);
  });

  it('keeps every allowlist entry live and reasoned', () => {
    for (const entry of ALLOW) {
      expect(entry.reason.length, entry.file).toBeGreaterThan(10);
      const used = hits.some((hit) => !hit.released && !hit.marked && allows(entry, hit));
      expect(used, `stale allowlist entry ${entry.file}`).toBe(true);
    }
  });

  it("keeps FLX600's joke about Pablo losing at his own table out of the game", () => {
    for (const [file, source] of sources) {
      expect(source.includes('lost at his own table'), file).toBe(false);
    }
  });
});
