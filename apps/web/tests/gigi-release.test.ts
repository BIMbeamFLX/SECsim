/**
 * Gigi's release over every talk data file, a new one included (src/talks/*.data.ts; CLAUDE.md
 * "Gigi's release"). Each Gigi beat carries exactly one tag in the comment rows right above its
 * text (tests/gigi-lines.ts reads them). In the kick-off's generated block a beat is a cut of his
 * Riga talk, voiced by that clip of his own reading, or a filler, text only; everywhere else it
 * carries "// needs Gigi's release" and stays text. A stage direction that names him puts him on
 * stage: it needs his release too, and the kick-off has none. No talk recording speaks for him,
 * and every clip that does is cut from his own reading. A line is found by its words: another
 * speaker who repeats a Gigi line word for word needs other words. Outside the talks every .ts
 * file below src/ is read row by row: a row that gives Gigi words carries his release tag too, and
 * so do the words code says, signs or shows in his name (sourceProblems, SAID_AS_GIGI). The
 * made-up files below show that each rule bites.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NOTES, SHOW } from '../src/lockin/rooms/w1';
import { KICKOFF } from '../src/talks/gigi.data';
import { GROUP_REMOVAL, MONEY } from '../src/talks/mapsky.data';
import { VOICE_CLIPS } from '../src/talks/voice.data';
import { SHIPPING } from '../src/week1/heist/lines.data';
import {
  allLines,
  type Block,
  CUT_TAG,
  FILLER_TAG,
  fileSites,
  generatedBlock,
  RELEASE_TAG,
  rowsOf,
  tagOf,
} from './gigi-lines';

/** A talk data file: its name below src/, its rows and its module's exports. */
interface DataFile {
  name: string;
  rows: readonly string[];
  exports: Readonly<Record<string, unknown>>;
}

/** Words with a speaker the exports reach: a line, a stage direction (null), a reaction. */
interface Said {
  speaker: string | null;
  text: string;
  voice: unknown;
  /** The object in the data: a line of the kick-off is one of its beats. */
  source: object;
}

/** The parts of tools/assets/voice.json this guard reads. */
interface Manifest {
  sources: {
    source: string;
    speaker: string;
    author: string;
    media_url: string;
    release: string;
    source_sha256: string;
  }[];
  clips: { clip: string; source: string }[];
}

/** The file whose generated block holds the kick-off, the only place for cuts and fillers. */
const KICKOFF_FILE = 'talks/gigi.data.ts';
/** His own reading of "Cryptography is Not Enough": the one recording his voice comes from. */
const READING = {
  author: 'Gigi',
  media_url: 'https://dergigi.com/assets/audio/cryptography-is-not-enough.ogg',
  source_sha256: 'f8ea3804b8e4cf21f3d8225b38460aeee76583313493d1dffc645c671de88294',
};

const isGigi = (who: unknown): boolean => typeof who === 'string' && /^gigi$/i.test(who);
/** A stage direction that names him: it puts him on stage. */
const stagesHim = (said: Said): boolean => said.speaker === null && /\bGigi\b/i.test(said.text);

const MODULES = import.meta.glob<Record<string, unknown>>('../src/talks/*.data.ts', {
  eager: true,
});
const FILES: DataFile[] = Object.entries(MODULES).map(([path, exports]) => ({
  name: path.replace('../src/', ''),
  rows: rowsOf(new URL(path, import.meta.url)),
  exports,
}));
const MANIFEST = JSON.parse(
  readFileSync(new URL('../../../tools/assets/voice.json', import.meta.url), 'utf8'),
) as Manifest;

/**
 * Every beat with words and every recording the exports reach. A beat names its speaker
 * (`speaker`, or `by` for a daily line's reaction); a recording has a URL and a slide. The clip
 * table holds no beats: its words are the clips'.
 */
function reach(files: readonly DataFile[]): { beats: Said[]; recordings: object[] } {
  const beats: Said[] = [];
  const recordings: object[] = [];
  const seen = new Set<unknown>([VOICE_CLIPS]);
  const walk = (value: unknown): void => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    const item = value as Record<string, unknown>;
    const who = 'speaker' in item ? item.speaker : item.by;
    if (typeof item.text === 'string' && (who === null || typeof who === 'string')) {
      beats.push({ speaker: who, text: item.text, voice: item.voice, source: item });
    }
    if (typeof item.url === 'string' && typeof item.slide === 'number') recordings.push(item);
    for (const child of Object.values(item)) walk(child);
  };
  for (const file of files) walk(file.exports);
  return { beats, recordings };
}

/** Where the talk data breaks Gigi's release; empty when every file keeps it. */
function releaseProblems(files: readonly DataFile[], kickoff: ReadonlySet<object>): string[] {
  const problems: string[] = [];
  const { beats, recordings } = reach(files);
  const inBlock = (block: Block | null, row: number): boolean =>
    block !== null && row - 1 >= block.from && row - 1 < block.to;
  // The clip table holds the clips' words, no line: its rows are no place of one.
  const read = files.map((file) => {
    const clips = generatedBlock(file.rows, 'voice');
    const sites = new Map(
      [...fileSites(file.rows)].map(([text, at]) => [
        text,
        at.filter((site) => !inBlock(clips, site.row)),
      ]),
    );
    const block = file.name === KICKOFF_FILE ? generatedBlock(file.rows, 'deck') : null;
    return { file, sites, block };
  });

  for (const said of beats) {
    const at = `"${said.text}"`;
    const clip = typeof said.voice === 'string' ? VOICE_CLIPS[said.voice] : undefined;
    const his = isGigi(said.speaker) && kickoff.has(said.source);
    if (said.voice !== undefined && (isGigi(said.speaker) || isGigi(clip?.speaker)) && !his) {
      problems.push(`${at}: voice ${String(said.voice)} outside his kick-off`);
    }
    if (!isGigi(said.speaker) && !stagesHim(said)) continue;
    const places = read.flatMap(({ file, sites, block }) =>
      (sites.get(said.text) ?? []).map((site) => ({
        file,
        site,
        kickoffRow: inBlock(block, site.row),
      })),
    );
    if (places.length === 0) problems.push(`${at}: in no talk data file`);
    for (const { file, site, kickoffRow } of places) {
      const where = `${file.name}:${site.row} ${at}`;
      const kinds = site.tags.map((tag) => tag.kind);
      if (kinds.length !== 1) problems.push(`${where}: ${kinds.length} tags, not 1`);
      else if (kickoffRow && !isGigi(said.speaker)) problems.push(`${where}: stages him`);
      else if (kickoffRow && kinds[0] === 'release') problems.push(`${where}: invented`);
      else if (!kickoffRow && kinds[0] !== 'release') {
        problems.push(`${where}: a ${kinds[0]} outside the kick-off`);
      }
    }
  }
  // Cut and filler tags stand only in the kick-off's block, above any line.
  for (const { file, block } of read) {
    file.rows.forEach((row, i) => {
      const note = row.trim();
      if ((CUT_TAG.test(note) || note === FILLER_TAG) && !inBlock(block, i + 1)) {
        problems.push(`${file.name}:${i + 1}: "${note}" outside the kick-off`);
      }
    });
  }
  for (const recording of recordings) {
    const { speakers, url } = recording as { speakers?: unknown; url: string };
    if (!Array.isArray(speakers) || speakers.length === 0 || speakers.some(isGigi)) {
      problems.push(`recording ${url}: speakers ${JSON.stringify(speakers)}, never Gigi`);
    }
  }
  return problems;
}

/** A source file outside the talks: its path below src/ and its rows. */
interface SourceFile {
  name: string;
  rows: readonly string[];
}

/** A row that names Gigi as the speaker of its words, or of the words below it. */
const GIGI_SPEAKER = /\b(who|by|speaker)\s*:\s*['"`]gigi['"`]/i;
/** A row where a helper gives him words: say('Gigi', ...), feed('Gigi', ...). */
const GIGI_CALL = /\b(say|feed)\(\s*['"`]gigi['"`]/i;
/** An NPC named Gigi: the `lines:` of its object are his. */
const GIGI_NPC = /\bname\s*:\s*['"`]gigi['"`]/i;
/**
 * A name set to his: `speaker: G` or say(G, ...) would give him words this guard cannot see, as
 * it reads a speaker only as his quoted name. Outside the talks no name may hold it.
 */
const GIGI_NAMED = /\b(?:const|let|var)\s+[\w$]+\s*(?::[^=]+)?=\s*['"`]gigi['"`]/i;
/**
 * Words code says, signs or shows in his name, by the file that holds them, where no row names him
 * as their speaker. Every note on the lock-in's cork board shows
 * "Signed: Captain" (lockin/view.ts), and the captain is Captain Gigi of its running order: his
 * orders and the forgeries in his name, and his handover line. The courtyard notices show under
 * his name and picture (week1/heist/notices.ts), the shipping notice carries his seal
 * (week1/heist/lines.data.ts), and the checker says what his seal holds. The workshop prompt
 * speaks as him. The group chat shows his act from the money talk's one tagged source
 * (GROUP_REMOVAL), held below.
 */
const SAID_AS_GIGI: readonly { file: string; texts: readonly string[] }[] = [
  {
    file: 'lockin/rooms/w1.ts',
    texts: [...Object.values(NOTES).map((note) => note.text), SHOW.handover[0].text],
  },
  {
    file: 'interiors/courier.ts',
    texts: [
      'Mandatory table tennis at 06:00. Attendance will be checked.',
      'Gigi’s seal matches these words. Table tennis at 18:00.',
    ],
  },
  {
    file: 'week1/heist/notices.ts',
    texts: [
      'Monday · Gigi',
      'New notice · Gigi',
      'Replacement · Gigi',
      'Both match Gigi. At 06:00 the cat is your only opponent.',
    ],
  },
  { file: 'week1/heist/lines.data.ts', texts: Object.values(SHIPPING) },
  { file: 'missions/bayOutings.ts', texts: ['Captain Gigi · Choose a workshop table'] },
];

const SOURCES: SourceFile[] = readdirSync(fileURLToPath(new URL('../src/', import.meta.url)), {
  recursive: true,
  encoding: 'utf8',
})
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path.endsWith('.ts') && !path.startsWith('talks/'))
  .sort()
  .map((name) => ({ name, rows: rowsOf(new URL(`../src/${name}`, import.meta.url)) }));

/** A comment or doc row: it gives nobody words. */
const isNote = (row: string): boolean => /^\s*(\/\/|\/\*|\*)/.test(row);
/**
 * A row of an object that holds one plain value: no object, list or call on it, so it is no
 * line of its own (`L17: say('Gigi', ...)` is one, and a tag above it is not the next row's).
 */
const isPlainKey = (row: string): boolean => /^[\w$]+\s*:\s*[^{[(]*,$/.test(row.trim());

/**
 * True when "// needs Gigi's release" stands in the comment rows right above a row, after
 * climbing over the `{` and the plain `key: value,` rows of its object; or, when the words
 * follow on a `text:` row of the same object, right above that row (objectives/data.ts).
 */
function releasedAt(rows: readonly string[], index: number): boolean {
  const tagged = (at: number): boolean => {
    let top = at;
    while (top > 0 && (rows[top - 1].trim() === '{' || isPlainKey(rows[top - 1]))) top -= 1;
    for (let k = top - 1; k >= 0 && rows[k].trim().startsWith('//'); k -= 1) {
      if (rows[k].trim() === RELEASE_TAG) return true;
    }
    return false;
  };
  if (tagged(index)) return true;
  for (let k = index + 1; k < Math.min(rows.length, index + 8); k += 1) {
    const row = rows[k].trim();
    if (row.startsWith('}')) return false;
    if (/^text\s*:/.test(row)) return tagged(k);
  }
  return false;
}

/** The `lines:` row of the object a row opens, or -1 if it has none. */
function linesRow(rows: readonly string[], index: number): number {
  for (let k = index + 1; k < Math.min(rows.length, index + 16); k += 1) {
    const row = rows[k].trim();
    if (row.startsWith('}')) return -1;
    if (/^lines\s*:/.test(row)) return k;
  }
  return -1;
}

/**
 * The rows that hold an NPC's lines: each entry of a `lines: [` list that runs over several rows
 * (one tag per line, npc/data.ts), or the `lines:` row itself when the list fits on it.
 */
function lineRows(rows: readonly string[], at: number): number[] {
  if (!/\[\s*$/.test(rows[at])) return [at];
  const entries: number[] = [];
  for (let k = at + 1; k < rows.length && !/^\s*\]/.test(rows[k]); k += 1) {
    if (!isNote(rows[k]) && rows[k].trim() !== '') entries.push(k);
  }
  return entries;
}

/** The rows of a source file that give Gigi words, from 0; comments and docs give none. */
function gigiRows(rows: readonly string[]): number[] {
  return rows.flatMap((row, i) => {
    if (isNote(row)) return [];
    if (GIGI_SPEAKER.test(row) || GIGI_CALL.test(row)) return [i];
    const lines = GIGI_NPC.test(row) ? linesRow(rows, i) : -1;
    return lines >= 0 ? lineRows(rows, lines) : [];
  });
}

/** Where a source file outside the talks gives Gigi words without his release tag. */
function sourceProblems(
  files: readonly SourceFile[],
  said: readonly { file: string; texts: readonly string[] }[] = SAID_AS_GIGI,
): string[] {
  const problems: string[] = [];
  for (const { name, rows } of files) {
    for (const at of gigiRows(rows)) {
      if (!releasedAt(rows, at)) problems.push(`${name}:${at + 1}: Gigi's words, no release tag`);
    }
    rows.forEach((row, i) => {
      if (!isNote(row) && GIGI_NAMED.test(row)) {
        problems.push(`${name}:${i + 1}: a name holds Gigi's; write 'Gigi' where he speaks`);
      }
    });
  }
  for (const { file, texts } of said) {
    const rows = files.find((item) => item.name === file)?.rows ?? [];
    const sites = fileSites(rows);
    for (const text of texts) {
      const at = sites.get(text) ?? [];
      if (at.length === 0) problems.push(`${file} "${text}": in no row`);
      for (const { row } of at) {
        if (!releasedAt(rows, row - 1)) problems.push(`${file}:${row} "${text}": no release tag`);
      }
    }
  }
  return problems;
}

/** Where a clip speaks for Gigi without being cut from his own reading; empty when none. */
function clipProblems(
  clips: Readonly<Record<string, { speaker: string }>>,
  manifest: Manifest,
): string[] {
  const problems: string[] = [];
  const his = manifest.sources.filter((source) => isGigi(source.speaker));
  const reading = new Set<string>();
  for (const source of his) {
    const own =
      source.author === READING.author &&
      source.media_url === READING.media_url &&
      source.source_sha256 === READING.source_sha256 &&
      /his original talk/.test(source.release);
    if (own) reading.add(source.source);
    else problems.push(`source ${source.source}: not his own reading`);
  }
  if (his.length !== 1) problems.push(`${his.length} sources of his voice, not 1`);
  const from = new Map(manifest.clips.map((clip) => [clip.clip, clip.source]));
  for (const [id, clip] of Object.entries(clips)) {
    if (!isGigi(clip.speaker)) continue;
    if (!reading.has(from.get(id) ?? '')) problems.push(`${id}: not cut from his reading`);
  }
  return problems;
}

describe("Gigi's release in every talk data file", () => {
  it('reads every talk data file, the kick-off and Mapsky among them', () => {
    const names = FILES.map((file) => file.name);
    expect(names).toEqual(expect.arrayContaining([KICKOFF_FILE, 'talks/mapsky.data.ts']));
    const gigi = reach(FILES).beats.filter((said) => isGigi(said.speaker) || stagesHim(said));
    // 42 lines in the kick-off (39 distinct); in Mapsky's talks and daily lines 8 of his lines
    // and 3 stage directions with him.
    expect(gigi.length).toBeGreaterThan(40);
  });

  it('tags each Gigi beat once: cut or filler in the kick-off, his release elsewhere', () => {
    expect(releaseProblems(FILES, new Set(allLines(KICKOFF)))).toEqual([]);
  });

  it('takes his voice only from his own reading', () => {
    expect(clipProblems(VOICE_CLIPS, MANIFEST)).toEqual([]);
    expect(Object.values(VOICE_CLIPS).some((clip) => isGigi(clip.speaker))).toBe(true);
  });
});

describe("Gigi's release in every source file outside the talks", () => {
  it('reads every source file and finds his lines: Walk, bench, FLX600, his NPC', () => {
    const names = SOURCES.map((file) => file.name);
    expect(names).toEqual(
      expect.arrayContaining(['navigation/lines.data.ts', 'game.ts', 'walk/walk.ts']),
    );
    expect(names.some((name) => name.startsWith('talks/'))).toBe(false);
    const found = new Map(SOURCES.map((file) => [file.name, gigiRows(file.rows).length]));
    // Today: the bench 3, FLX600 6, his NPC's 5 lines, one tag each. The Walk has none:
    // Shadrach calls its turns. The mesh guide is BitBlitBoi's now. The navigator's set and the
    // story's guard and ride lines of his are cut (F11): no file tags his lines in its header.
    expect(found.get('walk/walk.data.ts')).toBe(0);
    expect(found.get('walk/walk.ts')).toBe(0);
    expect(found.get('bench/lines.data.ts')).toBe(3);
    expect(found.get('ui/howto.data.ts')).toBe(0);
    expect(found.get('npc/flx.data.ts')).toBe(6);
    expect(found.get('objectives/data.ts')).toBe(0);
    expect(found.get('navigation/lines.data.ts')).toBe(0);
    expect(found.get('npc/data.ts')).toBe(5);
    // An avatar named gigi has no lines.
    expect(found.get('player/avatar.ts')).toBe(0);
  });

  it('tags each of his lines with his release, and the words shown in his name too', () => {
    expect(sourceProblems(SOURCES)).toEqual([]);
  });

  it("shows his act in the group chat from the money talk's one tagged source", () => {
    const page = SOURCES.find((file) => file.name === 'missions/page.ts')?.rows ?? [];
    const mapsky = FILES.find((file) => file.name === 'talks/mapsky.data.ts')?.rows ?? [];
    // The chat shows the constant without its brackets and has no words in his name.
    expect(page.some((row) => row.includes('GROUP_REMOVAL.slice(1, -1)'))).toBe(true);
    // slice(1, -1) cuts by position: the constant must stay a bracketed stage direction.
    expect(GROUP_REMOVAL).toMatch(/^\(.*\)$/);
    expect([...fileSites(page).keys()].filter((said) => /\bgigi\b/i.test(said))).toEqual([]);
    // One place, one tag: his release, above the constant.
    const sites = fileSites(mapsky).get(GROUP_REMOVAL) ?? [];
    expect(sites).toHaveLength(1);
    expect(tagOf(sites)).toEqual({ kind: 'release' });
    expect(MONEY.slides.at(-1)?.beats.at(-1)).toEqual({ speaker: null, text: GROUP_REMOVAL });
  });
});

describe('the source guard, on made-up files', () => {
  const source = (rows: string[], name = 'made/up.data.ts'): SourceFile => ({ name, rows });

  it('passes his lines tagged above the row, above their object or above their text', () => {
    const file = source([
      RELEASE_TAG,
      "{ who: 'gigi', text: 'GM.' },",
      RELEASE_TAG,
      "L1: say('Gigi', 'Ship one thing.'),",
      RELEASE_TAG,
      '{',
      "  id: 'deny',",
      "  by: 'Gigi',",
      "  text: 'I do not know him.',",
      '},',
      '{',
      "  speaker: 'GIGI',",
      `  ${RELEASE_TAG}`,
      "  text: 'Trust the arrow.',",
      '},',
      '{',
      "  name: 'Gigi',",
      "  model: 'models/gigi.glb',",
      `  ${RELEASE_TAG}`,
      "  lines: ['gm.'],",
      '},',
      '{',
      "  name: 'Gigi',",
      '  lines: [',
      `    ${RELEASE_TAG}`,
      "    'gm.',",
      `    ${RELEASE_TAG}`,
      "    'Ship one thing.',",
      '  ],',
      '},',
      "{ name: 'gigi', url: 'models/gigi.glb' },",
      "// { who: 'gigi', text: 'A comment gives nobody words.' },",
      "{ who: 'shadrach', text: 'West, through the rock.' },",
    ]);
    expect(sourceProblems([file], [])).toEqual([]);
  });

  it('bites on his line, his call, his object, his NPC lines and his text left untagged', () => {
    const file = source([
      "{ who: 'gigi', text: 'GM.' },",
      "L1: say('Gigi', 'Ship one thing.'),",
      "feed('Gigi', 'On air.'),",
      '{',
      "  speaker: 'GIGI',",
      "  text: 'Trust the arrow.',",
      '},',
      '{',
      "  name: 'Gigi',",
      "  lines: ['gm.'],",
      '},',
      // A tag for the line above does not carry over to the next one.
      RELEASE_TAG,
      "{ who: 'gigi', text: 'Lobster by dinner.' },",
      "{ who: 'gigi', text: 'Fish and fire.' },",
      RELEASE_TAG,
      "L17: say('Gigi', 'Slowly on stage.'),",
      "L18: say('Gigi', 'Not yet.'),",
      // In a list over several rows, each line needs its own tag.
      '{',
      "  name: 'Gigi',",
      '  lines: [',
      `    ${RELEASE_TAG}`,
      "    'gm.',",
      "    'Ship one thing.',",
      '  ],',
      '},',
    ]);
    expect(sourceProblems([file], [])).toEqual([
      "made/up.data.ts:1: Gigi's words, no release tag",
      "made/up.data.ts:2: Gigi's words, no release tag",
      "made/up.data.ts:3: Gigi's words, no release tag",
      "made/up.data.ts:5: Gigi's words, no release tag",
      "made/up.data.ts:10: Gigi's words, no release tag",
      "made/up.data.ts:14: Gigi's words, no release tag",
      "made/up.data.ts:17: Gigi's words, no release tag",
      "made/up.data.ts:23: Gigi's words, no release tag",
    ]);
  });

  it('bites on a name that holds his, which would hide his lines; a comparison passes', () => {
    const file = source([
      "const G = 'Gigi';",
      RELEASE_TAG,
      "{ speaker: G, text: 'Tagged, but the guard cannot see who speaks.' },",
      "export const HOST: string = 'GIGI';",
      "let who = 'gigi';",
      "const passenger = state.passenger === 'gigi';",
      "// const G = 'Gigi';",
      "{ id: 'gigi', x: 1 },",
    ]);
    expect(sourceProblems([file], [])).toEqual([
      "made/up.data.ts:1: a name holds Gigi's; write 'Gigi' where he speaks",
      "made/up.data.ts:4: a name holds Gigi's; write 'Gigi' where he speaks",
      "made/up.data.ts:5: a name holds Gigi's; write 'Gigi' where he speaks",
    ]);
  });

  it('bites on a line code says in his name, untagged or in no row', () => {
    const walk = source(
      [RELEASE_TAG, "{ atM: 0, text: 'West.' },", "{ atM: 180, text: 'Bend left.' },"],
      'walk/walk.data.ts',
    );
    const said = [{ file: 'walk/walk.data.ts', texts: ['West.', 'Bend left.', 'Gone.'] }];
    expect(sourceProblems([walk], said)).toEqual([
      'walk/walk.data.ts:3 "Bend left.": no release tag',
      'walk/walk.data.ts "Gone.": in no row',
    ]);
  });
});

describe('the release guard, on made-up files', () => {
  const gigi = (text: string, voice?: string): Record<string, unknown> =>
    voice === undefined ? { speaker: 'Gigi', text } : { speaker: 'Gigi', text, voice };
  const stage = (text: string): Record<string, unknown> => ({ speaker: null, text });
  const file = (name: string, rows: string[], exports: Record<string, unknown>): DataFile => ({
    name,
    rows,
    exports,
  });
  const cut = gigi('In short, you shall not steal.', 'gigi-not-steal');
  const filler = gigi('Thank you. See you at the Walk.');
  const kickoff = file(
    KICKOFF_FILE,
    [
      '// deck:start',
      '// cut: gigi-not-steal',
      "cut('gigi-not-steal', 'In short, you shall not steal.'),",
      FILLER_TAG,
      "fill('Thank you. See you at the Walk.'),",
      "stage('(A white rabbit hops past the door.)'),",
      '// deck:end',
    ],
    { SLIDES: [cut, filler, stage('(A white rabbit hops past the door.)')] },
  );
  const lines = new Set<object>([cut, filler]);
  const talk = (rows: string[], beats: Record<string, unknown>[]): DataFile =>
    file('talks/other.data.ts', rows, { BEATS: beats });

  it('passes a kick-off of cuts and fillers and a talk whose Gigi beats need his release', () => {
    const other = talk(
      [
        RELEASE_TAG,
        "say('Gigi', 'Five minutes, Mapsky.'),",
        RELEASE_TAG,
        "stage('(Gigi raises a glass.)'),",
        "say('Jin', 'Coffee is self-serve.'),",
      ],
      [gigi('Five minutes, Mapsky.'), stage('(Gigi raises a glass.)')],
    );
    expect(releaseProblems([kickoff, other], lines)).toEqual([]);
  });

  it('bites on an untagged line, a reaction and a stage direction outside the kick-off', () => {
    const other = talk(
      [
        "say('Gigi', 'Who is hosting the answer?'),",
        '{',
        'by: null,',
        "text: '(Gigi writes it on the board.)',",
        '},',
        '{',
        "by: 'Gigi',",
        "text: 'To uptime.',",
        '},',
      ],
      [
        gigi('Who is hosting the answer?'),
        { by: null, text: '(Gigi writes it on the board.)' },
        { by: 'Gigi', text: 'To uptime.' },
      ],
    );
    expect(releaseProblems([kickoff, other], lines)).toEqual([
      'talks/other.data.ts:1 "Who is hosting the answer?": 0 tags, not 1',
      'talks/other.data.ts:4 "(Gigi writes it on the board.)": 0 tags, not 1',
      'talks/other.data.ts:8 "To uptime.": 0 tags, not 1',
    ]);
  });

  it('bites on a cut, a filler or a voice outside the kick-off, and on two tags', () => {
    const other = talk(
      [
        '// cut: gigi-not-steal',
        "say('Gigi', 'Not your keys.'),",
        FILLER_TAG,
        "say('Jin', 'Coffee is self-serve.'),",
        RELEASE_TAG,
        "say('Gigi', 'In short, you shall not steal.', 'gigi-not-steal'),",
        RELEASE_TAG,
        RELEASE_TAG,
        "say('Gigi', 'Five minutes.'),",
      ],
      [
        gigi('Not your keys.'),
        { speaker: 'Jin', text: 'Coffee is self-serve.' },
        { ...cut },
        gigi('Five minutes.'),
      ],
    );
    expect(releaseProblems([kickoff, other], lines)).toEqual([
      'talks/other.data.ts:2 "Not your keys.": a cut outside the kick-off',
      '"In short, you shall not steal.": voice gigi-not-steal outside his kick-off',
      'talks/other.data.ts:9 "Five minutes.": 2 tags, not 1',
      'talks/other.data.ts:1: "// cut: gigi-not-steal" outside the kick-off',
      `talks/other.data.ts:3: "${FILLER_TAG}" outside the kick-off`,
    ]);
  });

  it('bites on an invented line or a stage direction with him in the kick-off', () => {
    const invented = gigi('Welcome to the annex.');
    const staged = stage('(Gigi bows.)');
    const deck = file(
      KICKOFF_FILE,
      [
        '// deck:start',
        RELEASE_TAG,
        "say(G, 'Welcome to the annex.'),",
        RELEASE_TAG,
        "stage('(Gigi bows.)'),",
        '// deck:end',
      ],
      { SLIDES: [invented, staged] },
    );
    expect(releaseProblems([deck], new Set<object>([invented, staged]))).toEqual([
      'talks/gigi.data.ts:3 "Welcome to the annex.": invented',
      'talks/gigi.data.ts:5 "(Gigi bows.)": stages him',
    ]);
  });

  it('bites on a recording that names Gigi among its speakers, or names nobody', () => {
    const pitch = { url: 'pitch.ogg', slide: 0, speakers: ['mapsky', 'gigi'], label: {} };
    const bare = { url: 'bare.ogg', slide: 1, label: {} };
    const other = file('talks/other.data.ts', [], {
      PITCH: { audio: pitch },
      BARE: { audio: bare },
    });
    expect(releaseProblems([other], lines)).toEqual([
      'recording pitch.ogg: speakers ["mapsky","gigi"], never Gigi',
      'recording bare.ogg: speakers undefined, never Gigi',
    ]);
  });

  it('bites on a clip of his voice from any other recording', () => {
    const reading = MANIFEST.sources[0];
    const clone = { ...reading, source: 'gigi-clone', media_url: 'https://example.org/tts.ogg' };
    const manifest: Manifest = {
      sources: [reading, clone],
      clips: [
        { clip: 'gigi-not-steal', source: reading.source },
        { clip: 'gigi-new-words', source: 'gigi-clone' },
      ],
    };
    const clips = {
      'gigi-not-steal': { speaker: 'gigi' },
      'gigi-new-words': { speaker: 'gigi' },
      'mapsky-hello': { speaker: 'mapsky' },
    };
    expect(clipProblems(clips, manifest)).toEqual([
      'source gigi-clone: not his own reading',
      '2 sources of his voice, not 1',
      'gigi-new-words: not cut from his reading',
    ]);
  });
});
