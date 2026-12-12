/**
 * Gigi's lines and the tag each carries in the talk data (CLAUDE.md "Gigi's release"), and the
 * walks over a talk the tests share: every line, every path through its cards, a line's seconds.
 * The comment lines right above a line hold its tag:
 * - `// cut: <clip id>`: his own words, cut from his Riga talk and never rewritten; released,
 *   and voiced by that clip of his reading (the clip ids of tools/assets/voice.json), which the
 *   line names as its voice too (tests/gigi-voice.test.ts);
 * - `// filler: Gigi checks it in the beta`: connective tissue, never content; released by his
 *   word while it fits his talk, text without voice;
 * - `// needs Gigi's release`: his words or acts outside the kick-off, invented; text only. The
 *   kick-off has none (tests/gigi-release.test.ts holds every talk data file to these rules).
 * A line written as an object (a beat that swaps the projector) carries its tag above its `{`;
 * a text a constant holds for two places (GROUP_REMOVAL in talks/mapsky.data.ts) carries it
 * once, above the constant's declaration.
 * A slide title or sub that repeats one of his lines is no place of that line.
 */
import { readFileSync } from 'node:fs';
import { isChoice } from '../src/talks/engine';
import type { Beat, LineBeat, TalkDef } from '../src/talks/types';
import { VOICE_CLIPS } from '../src/talks/voice.data';

/** The speaker name of Gigi's lines in the talk data. */
export const GIGI = 'Gigi';
export const FILLER_TAG = '// filler: Gigi checks it in the beta';
export const RELEASE_TAG = "// needs Gigi's release";
/** A cut line's tag; the clip id has the voice manifest's form (kebab case). */
export const CUT_TAG = /^\/\/ cut: ([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** One filler of the list, as docs/talks/kickoff/fillers.json records it. */
export interface FillerEntry {
  text: string;
  /** Where it stands in the kick-off, and why his talk has no sentence for it. */
  where: string;
  why: string;
  /** Felix's and Gigi's sign-off: "yes, <date> ..." or "open: ...". */
  felix: string;
  gigi: string;
}

/**
 * The filler list beside the locked deck, docs/talks/kickoff/fillers.json, where Felix and Gigi
 * sign each one off; until Gigi records one, it plays as text.
 */
export const FILLER_LIST: readonly FillerEntry[] = (
  JSON.parse(
    readFileSync(new URL('../../../docs/talks/kickoff/fillers.json', import.meta.url), 'utf8'),
  ) as { fillers: FillerEntry[] }
).fillers;

/** A filler in the kick-off says one of these, character for character. */
export const GIGI_FILLERS: readonly string[] = FILLER_LIST.map((filler) => filler.text);

export type GigiTag = { kind: 'cut'; clip: string } | { kind: 'filler' } | { kind: 'release' };

/** One place of a line in a data file, with the tags right above it. */
export interface GigiSite {
  /** Line number in the file, from 1. */
  row: number;
  tags: GigiTag[];
}

/** A data file, one string per row. */
export const rowsOf = (url: URL): string[] => readFileSync(url, 'utf8').split(/\r?\n/);

/** talks/gigi.data.ts, one string per row. */
export const GIGI_ROWS: readonly string[] = rowsOf(
  new URL('../src/talks/gigi.data.ts', import.meta.url),
);

const ESCAPES: Readonly<Record<string, string>> = { n: '\n', r: '\r', t: '\t' };

/** The string literals of one row of TypeScript, unescaped, left to right. */
function literals(row: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < row.length; i += 1) {
    const quote = row[i];
    if (quote !== "'" && quote !== '"') continue;
    let body = '';
    let j = i + 1;
    for (; j < row.length && row[j] !== quote; j += 1) {
      if (row[j] === '\\') {
        j += 1;
        body += ESCAPES[row[j]] ?? row[j];
      } else body += row[j];
    }
    out.push(body);
    i = j;
  }
  return out;
}

const isComment = (row: string): boolean => row.trim().startsWith('//');
/** A row of a doc comment: prose, never a line. */
const isDoc = (row: string): boolean => /^(\/\*|\*)/.test(row.trim());
/** A row of the projector (a slide's screen, or a beat's swap): its words are shown, not said. */
const isProjector = (row: string): boolean => /^(screen|title|sub|art):/.test(row.trim());

/** Rows of a generated block: from the first row after its start marker, to its end marker. */
export interface Block {
  from: number;
  to: number;
}

/**
 * A generated block of a file as row indices, markers excluded; null without one. "deck" is a
 * talk's deck (scripts/deck2ts.mjs), "voice" the clip table (tools/assets/voice.py).
 */
export function generatedBlock(rows: readonly string[], marker: 'deck' | 'voice'): Block | null {
  const start = rows.findIndex((row) => row.trim().startsWith(`// ${marker}:start`));
  const end = rows.findIndex((row) => row.trim().startsWith(`// ${marker}:end`));
  return start >= 0 && end > start ? { from: start + 1, to: end } : null;
}

/**
 * Each text in rows from..to (exclusive) with the rows it stands on; a split `text:` joins its
 * parts. Comments and projector rows hold no line: "Moral code confirmed." is a slide title and
 * his line too.
 */
function textsIn(rows: readonly string[], from: number, to: number): Map<string, number[]> {
  const found = new Map<string, number[]>();
  const add = (text: string, row: number): void => {
    found.set(text, [...(found.get(text) ?? []), row]);
  };
  for (let i = from; i < to; i += 1) {
    const row = rows[i];
    if (isComment(row) || isDoc(row) || isProjector(row)) continue;
    if (!/^\s*text:\s*$/.test(row)) {
      for (const text of literals(row)) add(text, i);
      continue;
    }
    // deck2ts.mjs breaks a long text into 'part ' + chunks; the last one ends in a comma.
    let text = '';
    let j = i + 1;
    for (; j < to; j += 1) {
      text += literals(rows[j]).join('');
      if (!rows[j].trim().endsWith('+')) break;
    }
    add(text, i);
    i = j;
  }
  return found;
}

/**
 * The comment lines right above a line (above its `{` if it is an object, above its declaration
 * if a constant holds it), in file order.
 */
function notesAbove(rows: readonly string[], index: number): string[] {
  let top = index;
  const opener = /^(\{|speaker: .*,|(?:export )?const [\w$]+(?:: [^=]+)? =)$/;
  while (top > 0 && opener.test(rows[top - 1].trim())) top -= 1;
  const notes: string[] = [];
  for (let k = top - 1; k >= 0 && isComment(rows[k]); k -= 1) notes.unshift(rows[k].trim());
  return notes;
}

/** The tags in the comment lines right above a line (above its `{` if it is an object). */
function tagsAt(rows: readonly string[], index: number): GigiTag[] {
  return notesAbove(rows, index).flatMap((note): GigiTag[] => {
    const cut = CUT_TAG.exec(note);
    if (cut) return [{ kind: 'cut', clip: cut[1] }];
    if (note === FILLER_TAG) return [{ kind: 'filler' }];
    return note === RELEASE_TAG ? [{ kind: 'release' }] : [];
  });
}

/** The tag deck2ts.mjs writes above a verbatim quote: `// quote: <its source>`. */
export const QUOTE_TAG = /^\/\/ quote: https:\/\/\S+$/;

/**
 * The texts of a talk's room lines and stage directions that stand in the deck block only as
 * verbatim quotes: a `// quote: <https source>` tag right above every place of the line.
 */
export function quotedLines(talk: TalkDef, rows = GIGI_ROWS): Set<string> {
  const block = generatedBlock(rows, 'deck');
  const texts = block ? textsIn(rows, block.from, block.to) : new Map<string, number[]>();
  const quoted = new Set<string>();
  for (const { speaker, text } of allLines(talk)) {
    const at = speaker === GIGI ? [] : (texts.get(text) ?? []);
    const sourced = (index: number): boolean =>
      notesAbove(rows, index).some((note) => QUOTE_TAG.test(note));
    if (at.length > 0 && at.every(sourced)) quoted.add(text);
  }
  return quoted;
}

/** Every text of a file (doc comments aside) with its places and their tags. */
export function fileSites(rows: readonly string[]): Map<string, GigiSite[]> {
  const sites = new Map<string, GigiSite[]>();
  for (const [text, at] of textsIn(rows, 0, rows.length)) {
    sites.set(text, at.map((index) => ({ row: index + 1, tags: tagsAt(rows, index) })));
  }
  return sites;
}

/** Every line beat of a talk, choice answers and the skip card included, in data order. */
export function allLines(talk: TalkDef): LineBeat[] {
  const out: LineBeat[] = [];
  const walk = (beats: readonly Beat[]): void => {
    for (const beat of beats) {
      if (isChoice(beat)) for (const option of beat.choice.options) walk(option.beats);
      else out.push(beat);
    }
  };
  for (const slide of talk.slides) walk(slide.beats);
  walk(talk.best);
  return out;
}

/** Where each of Gigi's lines stands in the deck block of the file, with its tags. */
export function gigiSites(talk: TalkDef, rows = GIGI_ROWS): Map<string, GigiSite[]> {
  const block = generatedBlock(rows, 'deck');
  const texts = block ? textsIn(rows, block.from, block.to) : new Map<string, number[]>();
  const sites = new Map<string, GigiSite[]>();
  for (const { speaker, text } of allLines(talk)) {
    if (speaker !== GIGI || sites.has(text)) continue;
    const at = texts.get(text) ?? [];
    sites.set(text, at.map((index) => ({ row: index + 1, tags: tagsAt(rows, index) })));
  }
  return sites;
}

/** The one tag a line carries at every place it stands, or null if that is not so. */
export function tagOf(sites: readonly GigiSite[]): GigiTag | null {
  const first = sites[0]?.tags;
  if (!first || first.length !== 1) return null;
  const key = JSON.stringify(first[0]);
  const same = (site: GigiSite): boolean =>
    site.tags.length === 1 && JSON.stringify(site.tags[0]) === key;
  return sites.every(same) ? first[0] : null;
}

/** Each of Gigi's lines with its one tag (null: untagged, found nowhere or tagged twice). */
export function gigiTags(talk: TalkDef, rows = GIGI_ROWS): Map<string, GigiTag | null> {
  return new Map([...gigiSites(talk, rows)].map(([text, sites]) => [text, tagOf(sites)]));
}

/**
 * One way through a talk's cards: the answer taken on each card (from 0), and the beats a player
 * sees in order, where null marks a card (the player's turn).
 */
export interface CardPath {
  picks: number[];
  beats: (LineBeat | null)[];
}

/** Every way through the cards, each card answered each way; the skip card is no path. */
export function cardPaths(talk: TalkDef): CardPath[] {
  let paths: CardPath[] = [{ picks: [], beats: [] }];
  for (const slide of talk.slides) {
    for (const beat of slide.beats) {
      if (isChoice(beat)) {
        const { options } = beat.choice;
        paths = paths.flatMap(({ picks, beats }) =>
          options.map((option, i) => ({
            picks: [...picks, i],
            beats: [...beats, null, ...option.beats],
          })),
        );
      } else {
        paths = paths.map(({ picks, beats }) => ({ picks, beats: [...beats, beat] }));
      }
    }
  }
  return paths;
}

/** The lines of a path, its cards left out. */
export const linesOn = (path: CardPath): LineBeat[] =>
  path.beats.filter((beat): beat is LineBeat => beat !== null);

/** Every run of lines a player can see: one per combination of answers, and the skip card. */
export function talkPaths(talk: TalkDef): LineBeat[][] {
  return [...cardPaths(talk).map(linesOn), [...talk.best]];
}

/**
 * The most lines Gigi says in a row: a room line or a card (the player's turn) ends a run, a
 * stage direction sits inside it (the content team's validator counts the same way).
 */
export function longestGigiRun(beats: readonly (LineBeat | null)[]): number {
  let run = 0;
  let most = 0;
  for (const beat of beats) {
    if (beat?.speaker === GIGI) run += 1;
    else if (beat === null || beat.speaker !== null) run = 0;
    most = Math.max(most, run);
  }
  return most;
}

/**
 * Seconds a line takes, as the content team's validator models a read-through (not a runtime
 * timer: the talk never moves on by itself): a voiced line its clip of Gigi's reading plus
 * 0.3 s, any other line max(1.5, 0.4 + characters / 15).
 */
export function lineS(
  line: LineBeat,
  clips: Readonly<Record<string, { durationS: number }>> = VOICE_CLIPS,
): number {
  if (line.voice === undefined) return Math.max(1.5, 0.4 + line.text.length / 15);
  const clip = clips[line.voice];
  if (!clip) throw new Error(`no clip ${line.voice} for "${line.text}"`);
  return clip.durationS + 0.3;
}

/**
 * Gigi's fillers: how many the talk holds (every answer and the skip card), and the most in a
 * row on any run a player sees. A row counts his lines only; the room's lines and the cards
 * between two fillers do not break it (stricter than the content team's validator).
 */
export function fillerCounts(
  talk: TalkDef,
  tags: ReadonlyMap<string, GigiTag | null>,
): { count: number; inARow: number } {
  const filler = (beat: LineBeat): boolean =>
    beat.speaker === GIGI && tags.get(beat.text)?.kind === 'filler';
  let inARow = 0;
  for (const path of talkPaths(talk)) {
    let run = 0;
    for (const beat of path) {
      if (beat.speaker !== GIGI) continue;
      run = filler(beat) ? run + 1 : 0;
      inARow = Math.max(inARow, run);
    }
  }
  return { count: allLines(talk).filter(filler).length, inARow };
}

/** Who may speak in the kick-off (validate_riga.py CAST): the cast and the hosts. */
export const KICKOFF_CAST: readonly string[] = [
  'Gigi',
  'BrainOrb',
  'LGTM',
  'BitBlitBoi',
  'Shadrach',
  'Franchovy',
  'SECrab',
  'Mapsky',
  'FLX600',
  'Jin',
  'Pablo',
];

/*
 * The validator's real-name rule (validate_riga.py; CLAUDE.md Caution: people from outside
 * appear only through their own words, 1:1 with a source). A real name or brand stands in no
 * game string of the deck but a room line that is a verbatim quote with its source (Builder
 * notes and sources aside: there the validator only warns or looks away). Inverted: a room line,
 * a stage direction, a card text or a filler names only the cast, the game's own names
 * (ROOM_NAMES_OK) and common words. Inside a sentence a capital marks a name, so there only the
 * cast and ROOM_NAMES_OK pass; at a sentence start a common word passes too.
 */

/** People from outside: the ones his talk names, then public figures a joke might reach for. */
export const REAL_NAMES: readonly RegExp[] = [
  'Satoshi',
  'Nakamoto',
  'Szabo',
  'Adam Back',
  'Adam.s back',
  'Hobbes',
  'Cason',
  'Kaysen',
  'Novak',
  'Rodolfo',
  'Farrington',
  'Gwern',
  'Gibson',
  'Ben Gunn',
  'Twain',
  String.raw`\bNVK\b`,
  'Saylor',
  'Dorsey',
  'Finney',
  'Antonopoulos',
  String.raw`\bLopp\b`,
  String.raw`\bOdell\b`,
  'Ammous',
  String.raw`\bMusk\b`,
  String.raw`\bElon\b`,
  'Bukele',
  String.raw`\bSchiff\b`,
  'Buterin',
  'Vitalik',
  'Bankman',
  String.raw`\bSBF\b`,
  'Do Kwon',
  'Craig Wright',
  'Faketoshi',
  'Lagarde',
  'Snowden',
  'Assange',
  'Ulbricht',
  'Ronaldo',
  'Cristiano',
  'Michael Ende',
].map((source) => new RegExp(source, 'i'));

/** Real brands: never on screen or in dialogue. */
export const REAL_BRANDS: readonly RegExp[] = [
  'blue ?wallet',
  'coin ?market ?cap',
  'twitter',
  String.raw`\btweet`,
  'youtube',
].map((source) => new RegExp(source, 'i'));

/** The game's own names, terms and places the room may name; a reviewer adds one. */
export const ROOM_NAMES_OK: ReadonlySet<string> = new Set([
  'I',
  'OK',
  'TL',
  'DR',
  'SEC',
  'GM',
  'Bitcoin',
  'Timechain',
  'Nostr',
  'Lightning',
  'Testnet',
  'Walk',
  'Lido',
  'Time-Savings',
  'Bank',
  'Maps',
  'Territory',
  'E-scooters',
  'Madeira',
  'Funchal',
  'India',
  'Monday',
]);

/** Common words that start a sentence and stand nowhere else in lower case, each checked. */
export const COMMON_OK: ReadonlySet<string> = new Set([
  'everybody',
  'hey',
  'nah',
  'nobody',
  'lend',
  'moved',
  'overdue',
  'renaming',
  'swept',
  'sixty-four',
  'thank',
  'wait',
  'bring',
  'coffee',
  'eighteen',
  'finally',
  'follow',
  'lead',
  'noted',
  'ran',
  'ready',
  'somebody',
  'twice',
]);

/**
 * The validator also counts every word Gigi's essay writes in lower case as common, and the
 * essay is not in the repo. These are the deck's sentence-initial words found in lower case only
 * there, each checked: no name. A new one fails the repo's test until it is listed here or
 * written in lower case somewhere in the deck.
 */
export const ESSAY_WORDS: ReadonlySet<string> = new Set([
  'each',
  'everyone',
  'how',
  'mining',
  'nodes',
  'our',
  'see',
  'show',
  'writing',
]);

/** A name-like token, and a word in lower case (validate_riga.py NAME_TOKEN, LOWER_WORD). */
const NAME_TOKEN = /[A-Za-z][A-Za-z0-9'’-]*/g;
const LOWER_WORD = /(?<![A-Za-z0-9'’-])[a-z][a-z'’-]*/g;
/** What ends a sentence or opens a quote: the next word starts a sentence. */
const SENTENCE_START = new Set([...'.!?:;("“‘\'—…']);
/** A link in a text: not words. */
const LINK = /https?:\/\/\S+/g;

/** Every string of a talk with its path, e.g. `.slides[0].beats[2].text`. */
export function talkStrings(talk: TalkDef): [path: string, text: string][] {
  const out: [string, string][] = [];
  const walk = (node: unknown, path: string): void => {
    if (typeof node === 'string') out.push([path, node]);
    else if (Array.isArray(node)) node.forEach((item, i) => walk(item, `${path}[${i}]`));
    else if (node !== null && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
    }
  };
  walk(talk, '');
  return out;
}

/** The words a text writes in lower case (straight apostrophes, possessive 's dropped). */
export function lowerWords(text: string): Set<string> {
  return new Set(
    [...text.matchAll(LOWER_WORD)].map((m) => m[0].replace(/’/g, "'").replace(/'s$/, '')),
  );
}

/** The common words of a talk: its strings' lower-case words (sources and URLs aside). */
export function commonWords(talk: TalkDef): Set<string> {
  const texts = talkStrings(talk)
    .filter(([path]) => !path.endsWith('.source'))
    .map(([, text]) => text.replace(LINK, ' '));
  return new Set([...lowerWords(texts.join(' ')), ...ESSAY_WORDS]);
}

/** The REAL_NAMES and REAL_BRANDS a text names, as their patterns' sources. */
export function realNames(text: string): string[] {
  return [...REAL_NAMES, ...REAL_BRANDS]
    .filter((pattern) => pattern.test(text))
    .map((pattern) => pattern.source);
}

/**
 * True if a capitalised token is the cast, one of ROOM_NAMES_OK, or a common word at the start
 * of a sentence; a hyphenated token is fine if each capitalised part is.
 */
function nameOk(token: string, initial: boolean, common: ReadonlySet<string>): boolean {
  if (KICKOFF_CAST.includes(token) || ROOM_NAMES_OK.has(token)) return true;
  const lower = token.toLowerCase();
  if (initial && (common.has(lower) || COMMON_OK.has(lower))) return true;
  const parts = token.split('-');
  return (
    parts.length > 1 &&
    parts.every(
      (part, k) => !part || !/^[A-Z]/.test(part) || nameOk(part, initial && k === 0, common),
    )
  );
}

/**
 * The name-like tokens of a room text that are not the cast, ROOM_NAMES_OK or a sentence-initial
 * common word, in order (validate_riga.py odd_names): each is a name the room may not use.
 */
export function oddNames(text: string, common: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(NAME_TOKEN)) {
    const token = m[0].replace(/['’-]+$/, '').replace(/['’]s$/, '');
    if (!/^[A-Z]/.test(token)) continue;
    const before = text.slice(0, m.index).trimEnd();
    const initial = before === '' || SENTENCE_START.has(before.at(-1) ?? '');
    if (!nameOk(token, initial, common)) out.push(token);
  }
  return out;
}
