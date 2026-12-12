/**
 * The marker scan (compliance F25; CLAUDE.md "Gigi's release"): every line the code gives Gigi,
 * and every card it signs in his name, carries exactly one tag of its own, in every .ts file
 * below src, the kick-off, the talks and week 1 included. In the kick-off's generated deck the
 * tag is a cut of his recorded talk or a filler; everywhere else it is "// needs Gigi's release".
 * tests/release-tags.ts reads the code: the kinds of attribution it finds, and which tags serve
 * which line. Ids, cast entries, model paths and plain mentions are not lines and stay out. The
 * clip table (talks/voice.data.ts) holds the transcripts of his own recording, which
 * tests/gigi-release.test.ts guards; his NPC's lines are checked on their own below (F24).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/npc/data';
import { KICKOFF } from '../src/talks/gigi.data';
import { allLines, FILLER_TAG, GIGI, RELEASE_TAG } from './gigi-lines';
import { type Hit, hitProblems, looseTags, scanSource, sourceFiles } from './release-tags';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

/** An exception: one kind of row in one block of a file, and why it holds no words of his. */
interface Allow {
  readonly file: string;
  readonly block: string;
  readonly match: RegExp;
  readonly reason: string;
}

/** Every entry names its reason; an entry that no longer matches a row fails the test. */
const ALLOW: readonly Allow[] = [
  {
    file: 'talks/gigi.data.ts',
    block: 'KICKOFF',
    match: /^speaker: 'gigi',$/,
    reason: "the kick-off's host, an NPC id: no words; his lines in it carry their own tags",
  },
];

const allows = (entry: Allow, hit: Hit): boolean =>
  entry.file === hit.file && entry.block === hit.block && entry.match.test(hit.text);

const files = sourceFiles(SRC);
const sources = files.map((file) => ({ file, text: readFileSync(join(SRC, file), 'utf-8') }));
const hits = sources.flatMap(({ file, text }) => scanSource(file, text));
const lines = hits.filter((hit) => !ALLOW.some((entry) => allows(entry, hit)));

/** Rows of a made-up file, and its scan. */
const scan = (rows: readonly string[]): Hit[] => scanSource('f.ts', rows.join('\n'));

describe('the release scan, on made-up files', () => {
  it('finds each kind of attribution and ignores ids, cast, paths, plain mentions', () => {
    const said = [
      "L17: say('Gigi', 'Slow and true.'),",
      "stage('(Gigi writes it on the board.)'),",
      "'feed.L1': feed('Gigi', 'One note.'),",
      "{ who: 'gigi', text: 'GM.' },",
      "speaker: 'GIGI',",
      "reaction: { by: 'Gigi', text: 'Sit.' },",
      "gigi: 'One house rule.',",
      'gigi: [',
      "speak('banter', line, 1, group, SPEAKERS.gigi);",
      "m: { label: 'Note', text: 'Mandatory.', printed: 'captain' },",
      '{ text: early, signedText: early, signer: KEYS.captain.print },',
      "'<p class=\"li-sign\">Signed: Captain</p>' +",
      "prompt = 'Captain Gigi · Choose a workshop table';",
      "paper(['Monday · Gigi', 'New notice · Gigi'][i], note.text);",
      "return 'Gigi’s seal matches these words.';",
      "photo.setAttribute('aria-label', 'Picture of Gigi');",
      "node('p', 'Gigi removed Mapsky from the group.'),",
      "'(Gigi removes Mapsky from the group.)';",
      // A quote under his name, the form the chat uses for Mapsky and the lobby for Pablo.
      "node('p', 'Gigi: “Slow and true.”'),",
      "const QUOTE = 'Gigi: \"Slow and true.\"';",
      'const QUOTED = "Gigi: \\"Slow and true.\\"";',
      'tell(`Gigi: ${line}`);',
      "tell('Gigi: ' + line);",
    ];
    expect(scan(said).map((hit) => hit.line)).toEqual(said.map((_, i) => i + 1));
    expect(scan(said.slice(-5)).map((hit) => hit.rule)).toEqual(Array(5).fill('quote'));
    const plain = [
      "id: 'gigi',",
      "name: 'Gigi',",
      "model: 'models/gigi.glb',",
      'export const GIGI_FILE = `${ROSTER_DIR}gigi.glb`;',
      "{ id: 'gigi', slotM: 6, sideM: -1.2 },",
      "phase: 'gigi',",
      "giver: 'gigi',",
      'gigiLeavesM: 70,',
      "export type SpeakerId = 'gigi' | 'mapsky';",
      "{ speaker: YOU, text: 'The Lido. Gigi says half four.' },",
      "line: 'Gigi waits by the cowork door. E at Gigi when you are ready.',",
      'prompt: "E · Gigi\'s kick-off",',
      "// say('Gigi', 'a comment')",
      " * reaction: { by: 'Gigi' } in a doc comment",
    ];
    expect(scan(plain)).toEqual([]);
  });

  it('reads a name that holds his and the helpers that speak as him, not their definitions', () => {
    const deck = [
      "const G = 'Gigi';",
      'const cut = (voice: string, text: string): LineBeat => ({ speaker: G, text, voice });',
      'const fill = (text: string): LineBeat => ({ speaker: G, text });',
      'const say = (speaker: string, text: string): LineBeat => ({ speaker, text });',
      "cut('gigi-title', 'Cryptography is not enough.'),",
      "fill('Thank you.'),",
      "say(G, 'Numbers.'),",
      '{',
      '  speaker: G,',
      "  text: 'Then we can easily deduce that Bitcoin is Bacon.',",
      '},',
      "say('BrainOrb', 'LGTM saved that.'),",
      'const width = G.length;',
    ];
    expect(scan(deck).map((hit) => [hit.line, hit.rule])).toEqual([
      [5, 'helper'],
      [6, 'helper'],
      [7, 'alias'],
      [9, 'alias'],
    ]);
  });

  it('reads a call split over rows at its first argument, when that names him', () => {
    const rows = [
      'say(',
      "  'Gigi',", // 2
      "  'Slow and true.',",
      '),',
      'story.line( // the host',
      '  // the speaker on its own row',
      "  'gigi',", // 7
      "  'GM.',",
      ');',
      "const G = 'Gigi';",
      'feed(',
      '  G,', // 12
      "  'One note.',",
      ');',
      'say(',
      "  'BrainOrb',",
      "  'Gigi says hi.',",
      '),',
      'tell(',
      "  'Gigi',",
      ');',
    ];
    expect(scan(rows).map((hit) => [hit.line, hit.rule])).toEqual([
      [2, 'split-call'],
      [7, 'split-call'],
      [12, 'split-call'],
    ]);
  });

  it("ties a tag to its own line or entry, never to a neighbour's", () => {
    const T = RELEASE_TAG;
    const rows = [
      T,
      "say('Gigi', 'Above its row.'),", // 2: 1
      "say('Gigi', 'Below a tagged line.'),", // 3: 0, the tag on row 1 is row 2's
      `say('Gigi', 'On its row.'), ${T}`, // 4: 1
      "say('Gigi', 'Below a line tagged on its row.'),", // 5: 0
      T,
      '{',
      "  id: 'x',",
      "  speaker: 'GIGI',", // 9: 1, above its entry
      "  text: 'Above its entry.',",
      '},',
      '{',
      "  speaker: 'GIGI',", // 13: 1, above its text
      `  ${T}`,
      "  text: 'Above its text.',",
      '},',
      T,
      'export const STAGED =',
      "  '(Gigi removes Mapsky from the group.)';", // 19: 1, above its constant
      T,
      "greet: 'Gigi removed the sign.',", // 21: 1
      "bye: 'Gigi left early.',", // 22: 0, the climb stops at row 21, a line of its own
      T,
      T,
      "say('Gigi', 'Twice.'),", // 25: 2
      T,
      '',
      "say('Gigi', 'Two rows down.'),", // 28: 0
      T,
      "label: 'Shipping notice · Gigi',", // 30: 1, the next row's tag is its text's
      T,
      "text: 'Crate on the mole.',",
      T,
      'say(',
      "  'Gigi',", // 35: 1, above its call
      "  'Above its call.',",
      '),',
      `say( ${T}`,
      "  'Gigi',", // 39: 1, at the end of its call's row
      "  'On its call.',",
      '),',
      'say(',
      "  'Gigi',", // 43: 0
      "  'Untagged.',",
      '),',
    ];
    const tags = scan(rows).map((hit) => [hit.line, hit.tags.length]);
    expect(tags).toEqual([
      [2, 1],
      [3, 0],
      [4, 1],
      [5, 0],
      [9, 1],
      [13, 1],
      [19, 1],
      [21, 1],
      [22, 0],
      [25, 2],
      [28, 0],
      [30, 1],
      [35, 1],
      [39, 1],
      [43, 0],
    ]);
  });

  it('bites on a missing tag, two tags, a release in the deck, a cut outside, a loose tag', () => {
    const rows = [
      "{ who: 'gigi', text: 'GM.' },",
      RELEASE_TAG,
      RELEASE_TAG,
      "say('Gigi', 'Twice.'),",
      '// cut: gigi-title',
      "say('Gigi', 'Cut outside.'),",
      '// deck:start',
      "const G = 'Gigi';",
      RELEASE_TAG,
      "say(G, 'Invented.'),",
      FILLER_TAG,
      "say(G, 'A filler.'),",
      '// deck:end',
      RELEASE_TAG,
      '',
    ];
    expect(hitProblems(scan(rows))).toEqual([
      "f.ts:1 (field) { who: 'gigi', text: 'GM.' },: 0 tags, not 1",
      "f.ts:4 (call) say('Gigi', 'Twice.'),: 2 tags, not 1",
      "f.ts:6 (call) say('Gigi', 'Cut outside.'),: a cut outside the kick-off",
      "f.ts:10 (alias) say(G, 'Invented.'),: in the kick-off, a cut or a filler",
    ]);
    expect(looseTags('f.ts', rows.join('\n'))).toEqual([
      'f.ts:2: 2 tags above one row',
      'f.ts:5: a cut outside the deck',
      'f.ts:14: a tag above no line',
    ]);
  });
});

describe('the release scan, on the game', () => {
  it('reads every source file: the kick-off, the talks and week 1 among them', () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files).toEqual(expect.arrayContaining(['talks/gigi.data.ts', 'talks/mapsky.data.ts']));
    for (const folder of ['kickoff/', 'talks/', 'week1/']) {
      expect(files.some((file) => file.startsWith(folder)), folder).toBe(true);
    }
    // Each of his lines in the kick-off's deck, and enough elsewhere to show the rules see them.
    const his = allLines(KICKOFF).filter((beat) => beat.speaker === GIGI);
    expect(lines.filter((hit) => hit.deck).length).toBe(his.length);
    expect(lines.filter((hit) => !hit.deck).length).toBeGreaterThan(20);
  });

  it('ties one tag to each of his lines: a cut or filler in the deck, release elsewhere', () => {
    const hint = 'tag the line on its row, or right above it or its entry';
    expect(hitProblems(lines), hint).toEqual([]);
  });

  it('leaves no tag loose', () => {
    expect(sources.flatMap(({ file, text }) => looseTags(file, text))).toEqual([]);
  });

  it('keeps every allowlist entry live and reasoned', () => {
    for (const entry of ALLOW) {
      expect(entry.reason.length, entry.file).toBeGreaterThan(10);
      const used = hits.filter((hit) => allows(entry, hit));
      expect(used.length, `stale allowlist entry ${entry.file} ${entry.block}`).toBe(1);
      expect(used[0].tags, 'an allowed row carries no tag').toEqual([]);
    }
  });

  it("marks each of Gigi's T lines on its own (F24)", () => {
    const gigi = NPCS.find((npc) => npc.id === 'gigi');
    expect(gigi).toBeDefined();
    const rows = readFileSync(join(SRC, 'npc/data.ts'), 'utf-8').split(/\r?\n/);
    const start = rows.findIndex((row) => row.includes("id: 'gigi'"));
    const open = rows.findIndex((row, i) => i > start && row.trim().startsWith('lines: ['));
    const close = rows.findIndex((row, i) => i > open && row.trim().startsWith(']'));
    expect(start).toBeGreaterThan(-1);
    const entries = rows
      .map((row, i) => ({ row, i }))
      .filter(({ row, i }) => i > open && i < close && /^\s*['"`]/.test(row));
    expect(entries.length).toBe(gigi?.lines.length);
    for (const { row, i } of entries) {
      expect(rows[i - 1].trim(), `npc/data.ts:${i + 1} ${row.trim()}`).toBe(RELEASE_TAG);
    }
  });
});
