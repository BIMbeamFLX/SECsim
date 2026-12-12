/**
 * scripts/deck2ts.mjs, the one way a talk deck enters the game: it writes the deck block of
 * talks/gigi.data.ts with a tag right above each of Gigi's lines, where tests/gigi-lines.ts reads
 * it, and fails on a line that breaks his release (CLAUDE.md "Gigi's release"). Made-up decks run
 * through the real script (Node, the deck on stdin); its block runs in Node too (types stripped),
 * so the data it defines is checked, not only its text. The committed block is what the script
 * writes from the committed deck (docs/talks/kickoff/deck-final.json), row for row: an edit by
 * hand, or a deck changed without writing the block again, fails here. The kick-off's own data,
 * turned back into a deck, writes the block again too: it is in the script's canonical form, and
 * the tags agree with the data.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isChoice } from '../src/talks/engine';
import { KICKOFF } from '../src/talks/gigi.data';
import type { Beat, LineBeat, SlideDef, TalkDef } from '../src/talks/types';
import { FILLER_LIST, GIGI, GIGI_FILLERS, GIGI_ROWS, gigiTags } from './gigi-lines';

const SCRIPT = fileURLToPath(new URL('../scripts/deck2ts.mjs', import.meta.url));
/** The made-up decks' own voice manifest: their four clips, whatever the real one says. */
const VOICE = fileURLToPath(new URL('./fixtures/deck2ts-voice.json', import.meta.url));
/** The locked kick-off deck, committed beside its doc (docs/talks/kickoff.md). */
const KICKOFF_DECK = fileURLToPath(
  new URL('../../../docs/talks/kickoff/deck-final.json', import.meta.url),
);

/** What a run of the script gives back: its exit code, the block and its messages. */
interface Run {
  status: number | null;
  out: string;
  err: string;
}

/**
 * Runs deck2ts.mjs on a deck given on stdin, printing the block; a made-up deck checks its cuts
 * against the made-up manifest, the kick-off (voice null) against tools/assets/voice.json.
 */
function run(deck: unknown, voice: string | null = VOICE): Run {
  const args = voice === null ? [SCRIPT, '-'] : [SCRIPT, '-', '--voice', voice];
  const res = spawnSync(process.execPath, args, { input: JSON.stringify(deck), encoding: 'utf8' });
  return { status: res.status, out: res.stdout, err: res.stderr };
}

/** The data a block defines, as Node runs it. */
interface Block {
  TITLE: string;
  CARD: string;
  SLIDES: SlideDef[];
  BEST: LineBeat[];
}

/** Runs a block in Node with its types stripped and returns what it defines. */
function evaluate(block: string): Block {
  const res = spawnSync(process.execPath, ['--input-type=module-typescript', '-'], {
    input: `${block}\nconsole.log(JSON.stringify({ TITLE, CARD, SLIDES, BEST }));\n`,
    encoding: 'utf8',
  });
  expect(res.status, res.stderr).toBe(0);
  return JSON.parse(res.stdout) as Block;
}

/** A line of a deck JSON, with the fields only the deck has. */
type DeckLine = LineBeat & { released?: string; filler?: boolean; needsRelease?: boolean };
/** A card of a deck JSON: the game's card plus who answers when nobody does. */
interface DeckCard {
  choice: {
    prompt: string;
    options: { label: string; beats: DeckLine[] }[];
    autoAfterS: number;
    autoPick: number;
    picker?: string;
  };
}
type DeckBeat = DeckLine | DeckCard;
interface Deck {
  title: string;
  card: string;
  slides: { screen: SlideDef['screen']; beats: DeckBeat[]; builder?: SlideDef['builder'] }[];
  best: DeckLine[];
}

const cut = (voice: string, text: string, more: Partial<DeckLine> = {}): DeckLine => ({
  speaker: GIGI,
  text,
  released: 'original-talk',
  voice,
  ...more,
});
const filler = (text: string): DeckLine => ({
  speaker: GIGI,
  text,
  released: 'filler',
  filler: true,
});
const room = (speaker: string, text: string): DeckLine => ({ speaker, text });
/** His words outside the talk: allowed only in a deck that voices none of his lines. */
const outside = (text: string): DeckLine => ({ speaker: GIGI, text, needsRelease: true });

const STEAL = 'In short, you shall not steal.';
const SEPARATION = 'Bitcoin is about the separation of money and state.';
// Too long for one row of 100 characters: an object with a split text, its voice after it.
const LONG =
  "And that's why we know in the year approximately 2140, all 21 million Bitcoin will be mined.";
const MAP = 'In Bitcoin, truly, the map is the territory.';

/** A made-up kick-off with every form the script writes. */
function deck(): Deck {
  return {
    title: 'A made-up kick-off',
    card: 'MAPS · TEST',
    slides: [
      {
        screen: { title: 'Moral Code', sub: 'Act 1', art: 'kickoff-fish' },
        beats: [
          { speaker: null, text: '(The projector hums.)' },
          cut('gigi-not-steal', STEAL),
          room('Jin', 'Coffee is self-serve.'),
          filler('Good morning.'),
          cut('gigi-year-2140', LONG),
          cut('gigi-map-territory', MAP, {
            screen: { title: 'The map', sub: 'Act 3', art: 'kickoff-where' },
          }),
          {
            choice: {
              prompt: 'Who keeps your keys?',
              options: [
                { label: 'Me', beats: [cut('gigi-separation', SEPARATION)] },
                { label: 'The bank', beats: [room('Pablo', 'It keeps them.'), filler('Next.')] },
              ],
              autoAfterS: 12,
              autoPick: 1,
              picker: 'LGTM',
            },
          },
        ],
        builder: { text: 'A note.', confidence: 'high', source: 'https://dergigi.com/' },
      },
      {
        // A projector title that repeats his line is no place of that line.
        screen: { title: STEAL, art: 'kickoff-rabbit' },
        beats: [room('Jin', 'At 16:30, follow the white rabbit.')],
      },
    ],
    best: [cut('gigi-not-steal', STEAL), cut('gigi-separation', SEPARATION), filler('Bye.')],
  };
}

/** The fields only a deck has: the tags carry them in the game. */
const DECK_ONLY = new Set(['released', 'filler', 'needsRelease', 'picker']);
const gameOf = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !DECK_ONLY.has(key))) as T;

/** The deck as the game holds it. */
function asGame(source: Deck): { slides: SlideDef[]; best: LineBeat[] } {
  const beat = (item: DeckBeat): Beat => {
    if (!('choice' in item)) return gameOf(item);
    const options = item.choice.options.map((o) => ({ ...o, beats: o.beats.map(gameOf) }));
    return { choice: { ...gameOf(item.choice), options } };
  };
  return {
    slides: source.slides.map((slide) => ({ ...slide, beats: slide.beats.map(beat) })),
    best: source.best.map(gameOf),
  };
}

/** A talk around a block's data, for the tag reader. */
const talkOf = (block: Block): TalkDef => ({ ...KICKOFF, slides: block.SLIDES, best: block.BEST });

describe('deck2ts.mjs on a made-up deck', () => {
  const result = run(deck());
  const rows = result.out.split('\n');

  it('writes the block, which defines the deck as the game holds it', () => {
    expect(result.status, result.err).toBe(0);
    expect(result.err).not.toMatch(/warning|error/);
    expect(rows[0]).toMatch(/^\/\/ deck:start · generated from stdin by scripts\/deck2ts\.mjs/);
    expect(rows.filter((row) => row !== '').at(-1)).toBe('// deck:end');
    const block = evaluate(result.out);
    expect(block.TITLE).toBe('A made-up kick-off');
    expect(block.CARD).toBe('MAPS · TEST');
    const game = asGame(deck());
    expect(block.SLIDES).toEqual(game.slides);
    expect(block.BEST).toEqual(game.best);
  });

  it('tags each of his lines where the tag reader finds it: a cut with its clip, a filler', () => {
    const tags = gigiTags(talkOf(evaluate(result.out)), rows);
    expect(Object.fromEntries(tags)).toEqual({
      [STEAL]: { kind: 'cut', clip: 'gigi-not-steal' },
      'Good morning.': { kind: 'filler' },
      [LONG]: { kind: 'cut', clip: 'gigi-year-2140' },
      [MAP]: { kind: 'cut', clip: 'gigi-map-territory' },
      [SEPARATION]: { kind: 'cut', clip: 'gigi-separation' },
      'Next.': { kind: 'filler' },
      'Bye.': { kind: 'filler' },
    });
    // A cut names its clip right under its tag; a filler is text only.
    expect(rows).toContain("      cut('gigi-not-steal', 'In short, you shall not steal.'),");
    expect(rows).toContain("      fill('Good morning.'),");
    // In an object the voice follows the text, so the tag above the "{" still holds.
    const object = rows.indexOf('      // cut: gigi-map-territory');
    expect(rows.slice(object + 1, object + 5).map((row) => row.trim())).toEqual([
      '{',
      'speaker: G,',
      `text: '${MAP}',`,
      "voice: 'gigi-map-territory',",
    ]);
  });

  it("keeps the picker as a comment, the beat's screen and the Builder source", () => {
    expect(result.out).toContain('// Nobody answers for 12 s: LGTM picks "The bank".');
    const screen = "screen: { title: 'The map', sub: 'Act 3', art: 'kickoff-where' },";
    expect(rows.map((row) => row.trim())).toContain(screen);
    expect(result.out).toContain("source: 'https://dergigi.com/',");
    // The deck's own fields stay in the deck.
    const code = rows.filter((row) => !row.trim().startsWith('//')).join('\n');
    expect(code).not.toMatch(/released|filler|picker/);
  });

  it('tags his words outside the talk as needing his release, in a deck with no cut', () => {
    const GM = 'GM.';
    const quiet: Deck = {
      ...deck(),
      slides: [
        {
          screen: { title: 'Welcome', art: 'kickoff-title' },
          beats: [outside(GM), room('Jin', 'Coffee is self-serve.'), filler('Good morning.')],
        },
      ],
      best: [outside(GM), room('Jin', 'Coffee is self-serve.'), filler('Good morning.')],
    };
    const result = run(quiet);
    expect(result.status, result.err).toBe(0);
    const lines = result.out.split('\n');
    const block = evaluate(result.out);
    expect(block.SLIDES).toEqual(asGame(quiet).slides);
    expect(Object.fromEntries(gigiTags(talkOf(block), lines))).toEqual({
      [GM]: { kind: 'release' },
      'Good morning.': { kind: 'filler' },
    });
    // Text only, said in the room's form; the note above the lines names the release tag.
    expect(lines).toContain("      say(G, 'GM.'),");
    expect(result.out).toContain('// his words outside the talk that need his release;');
  });

  it('warns about a clip the voice manifest lacks or words differently, and still writes', () => {
    const odd = deck();
    odd.slides[0].beats[1] = cut('gigi-not-steal', 'In short, do not steal.');
    odd.best[1] = cut('gigi-nowhere', SEPARATION);
    const warned = run(odd);
    expect(warned.status).toBe(0);
    expect(warned.err).toMatch(/clip gigi-not-steal says "In short, you shall not steal\."/);
    expect(warned.err).toMatch(/clip gigi-nowhere is not in \S*deck2ts-voice\.json/);
    // Without --voice the repo's own manifest is the one the cuts are checked against.
    expect(run(odd, null).err).toMatch(/clip gigi-nowhere is not in tools\/assets\/voice\.json/);
  });
});

describe("deck2ts.mjs refuses a deck that breaks Gigi's release", () => {
  /** Changes one line of a fresh deck, runs the script and returns what it said. */
  const broken = (change: (d: Deck) => void): Run => {
    const d = deck();
    change(d);
    return run(d);
  };
  /** The first line Gigi says on slide one, and the filler on the skip card. */
  const steal = (d: Deck): DeckLine => d.slides[0].beats[1] as DeckLine;
  const bye = (d: Deck): DeckLine => d.best[2];
  const LONG_FILLER = 'Thank you, all of you, and see you all at the Walk this afternoon.';
  const cases: [string, (d: Deck) => void, RegExp][] = [
    ['his line without released', (d) => delete steal(d).released, /"original-talk" or "filler"/],
    ['his line released otherwise', (d) => (steal(d).released = 'yes'), /not yes/],
    ['a cut without its clip', (d) => delete steal(d).voice, /names its clip as voice/],
    ['a clip id not in kebab case', (d) => (steal(d).voice = 'Gigi Steal'), /kebab case/],
    ['a filler with a voice', (d) => (bye(d).voice = 'gigi-bye'), /a filler stays text/],
    ['a filler over 60 characters', (d) => (bye(d).text = LONG_FILLER), /66 characters \(max 60\)/],
    ['a filler without filler true', (d) => delete bye(d).filler, /a filler has filler true/],
    ['filler true on a cut', (d) => (steal(d).filler = true), /a filler has filler true/],
    [
      'a voice in the room',
      (d) => (d.slides[1].beats[0] = { ...room('Jin', 'Hi.'), voice: 'gigi-x' }),
      /only Gigi's cut lines have a voice/,
    ],
    [
      'his words outside the talk beside his cut lines',
      (d) => (d.best[2] = outside('GM.')),
      /best 3: beside his cut lines a Gigi line is a cut or a filler, not needsRelease/,
    ],
    [
      'a voice on his words outside the talk',
      (d) => (d.best[2] = { ...outside('GM.'), voice: 'gigi-gm' }),
      /a line that needs his release stays text/,
    ],
    [
      'a screen on an answer, which the projector never shows',
      (d) => {
        const card = d.slides[0].beats[6] as DeckCard;
        card.choice.options[1].beats[0].screen = { title: 'Banks', art: 'kickoff-rule' };
      },
      /slide 1 beat 7 option 2 beat 1: a screen on an answer or the skip card never shows/,
    ],
    [
      'a screen on the skip card',
      (d) => (d.best[0].screen = { title: 'Best', art: 'kickoff-title' }),
      /best 1: a screen on an answer or the skip card never shows/,
    ],
  ];

  for (const [what, change, message] of cases) {
    it(`fails on ${what}`, () => {
      const result = broken(change);
      expect(result.status).toBe(1);
      expect(result.err).toMatch(message);
      expect(result.out).toBe('');
    });
  }

  it('fails on more than 12 fillers, even with cuts between them', () => {
    const result = broken((d) => {
      const many = Array.from({ length: 12 }, (_, i) => [filler(`F${i}.`), cut('gigi-x', 'X.')]);
      d.slides[1].beats.unshift(...many.flat());
    });
    expect(result.err).toMatch(/15 fillers \(max 12\)/);
    expect(result.err).not.toMatch(/in a row/);
    expect(result.status).toBe(1);
  });

  it("fails on three fillers in a row: the room's lines stay in the run, a card leads on", () => {
    // "Good morning.", then answer 2's "Next." after Pablo's line, then a filler on slide two.
    const result = broken((d) => {
      d.slides[0].beats.splice(4, 2);
      d.slides[1].beats.unshift(filler('Then the Walk.'));
    });
    expect(result.err).toMatch(/3 fillers in a row on a path \(max 2\)/);
    expect(result.status).toBe(1);
  });

  it('fails on three fillers in a row on the skip card', () => {
    const result = broken((d) => (d.best = [filler('One.'), filler('Two.'), filler('Three.')]));
    expect(result.err).toMatch(/3 fillers in a row on a path/);
    expect(result.status).toBe(1);
  });

  it('fails when --voice names no file, rather than check nothing', () => {
    const result = run(deck(), `${VOICE}.missing`);
    expect(result.err).toMatch(/--voice \S+\.missing: no such file/);
    expect(result.status).toBe(1);
  });
});

/** The kick-off as a deck again: its data, the tags of gigi.data.ts and its picker comments. */
function deckOfKickoff(): Deck {
  const tags = gigiTags(KICKOFF);
  const pickers = GIGI_ROWS.flatMap((row) => {
    const found = /^\s*\/\/ Nobody answers for [\d.]+ s: (.+?) picks "/.exec(row);
    return found ? [found[1]] : [];
  });
  const line = (beat: LineBeat): DeckLine => {
    if (beat.speaker !== GIGI) return { ...beat };
    return tags.get(beat.text)?.kind === 'cut'
      ? { ...beat, released: 'original-talk' }
      : { ...beat, released: 'filler', filler: true };
  };
  let card = 0;
  const beats = (list: readonly Beat[]): DeckBeat[] =>
    list.map((beat) => {
      if (!isChoice(beat)) return line(beat);
      const options = beat.choice.options.map((o) => ({ ...o, beats: o.beats.map(line) }));
      const picker = pickers[card];
      card += 1;
      return { choice: { ...beat.choice, options, ...(picker ? { picker } : {}) } };
    });
  return {
    title: KICKOFF.title,
    card: KICKOFF.card,
    slides: KICKOFF.slides.map((slide) => ({ ...slide, beats: beats(slide.beats) })),
    best: KICKOFF.best.map(line),
  };
}

describe('the deck block of gigi.data.ts', () => {
  const start = GIGI_ROWS.findIndex((row) => row.startsWith('// deck:start'));
  const end = GIGI_ROWS.findIndex((row) => row.startsWith('// deck:end'));

  it('is what deck2ts.mjs writes from the committed deck, row for row', () => {
    // The deck as a file, as docs/talks/kickoff.md runs it: the first row names it.
    const res = spawnSync(process.execPath, [SCRIPT, KICKOFF_DECK], { encoding: 'utf8' });
    expect(res.status, res.stderr).toBe(0);
    // Every cut says what its clip in tools/assets/voice.json says.
    expect(res.stderr).not.toMatch(/warning/);
    expect(res.stdout.split(/\r?\n/).slice(0, -1)).toEqual(GIGI_ROWS.slice(start, end + 1));
  });

  it("is in deck2ts.mjs's canonical form: the kick-off's own data writes it again", () => {
    expect(GIGI_ROWS[start]).toMatch(/generated from \S+\.json by scripts\/deck2ts\.mjs/);
    const result = run(deckOfKickoff(), null);
    expect(result.status, result.err).toBe(0);
    // Every cut says what its clip in tools/assets/voice.json says.
    expect(result.err).not.toMatch(/warning/);
    // The first row names the deck file; this run read stdin.
    expect(result.out.split('\n').slice(1, end - start + 1)).toEqual(
      GIGI_ROWS.slice(start + 1, end + 1),
    );
  });
});

describe('the committed filler list', () => {
  it('signs off every filler of the committed deck: at most 12, each at most 60 characters', () => {
    const deck = JSON.parse(readFileSync(KICKOFF_DECK, 'utf8')) as Deck;
    const lines = (beats: readonly DeckBeat[]): DeckLine[] =>
      beats.flatMap((beat) =>
        'choice' in beat ? beat.choice.options.flatMap((option) => option.beats) : [beat],
      );
    const said = [...deck.slides.flatMap((slide) => lines(slide.beats)), ...deck.best];
    const fillers = said.filter((line) => line.filler === true).map((line) => line.text);
    expect(fillers).toEqual([]);
    for (const text of fillers) expect(GIGI_FILLERS).toContain(text);
    expect(FILLER_LIST.length).toBeLessThanOrEqual(12);
    for (const { text, where, why, felix, gigi } of FILLER_LIST) {
      expect(text.length, text).toBeLessThanOrEqual(60);
      for (const note of [where, why, felix, gigi]) expect(note, text).toMatch(/\S/);
    }
  });
});
