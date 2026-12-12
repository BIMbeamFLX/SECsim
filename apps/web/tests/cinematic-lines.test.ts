import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTimeline, formatTime } from '../src/cinematic/engine/timeline';
import type { ShotSpec, TextCue } from '../src/cinematic/engine/types';
import { fitsLimit, WRAP_LIMITS, wrapWords } from '../src/cinematic/script/layout';
import { fillTemplate, LINE_BY_KEY, LINES, line } from '../src/cinematic/script/lines';
import {
  isFilled,
  isQuoteSlot,
  QUOTES,
  quoteCredit,
  quoteText,
  sentenceCount,
} from '../src/cinematic/script/quotes';
import { blockS, readingChain, readS } from '../src/cinematic/script/reading';
import {
  checkText,
  lineCredit,
  lineText,
  lineYields,
  resolveCues,
  shotNeedS,
} from '../src/cinematic/script/text';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import { W1_WORDS } from '../src/lockin/rooms/w1.words';

/** Substrings no intro text may contain (INTRO.md section 10.1). */
const FORBIDDEN = [
  'blockchain',
  'crypto',
  'drone',
  'vespa',
  'airline',
  'autistic',
  'psychosis',
  'tsb',
  '$hour',
  'the same key',
  'ngmi',
  'nocoiner',
  'to the moon',
  'number go up',
  'staying poor',
  'red pill',
];

const TYPES = new Set(Object.keys(WRAP_LIMITS));

function cueKeys(cues: readonly TextCue[] | undefined): string[] {
  return (cues ?? []).flatMap((cue) => {
    if (typeof cue === 'string') return [cue];
    if ('pause' in cue) return [];
    return [cue.key];
  });
}

function shot(id: string, durationS: number, extra: Partial<ShotSpec> = {}): ShotSpec {
  return {
    id,
    nr: 1,
    chapter: 1,
    durationS,
    scene: 'set',
    stage: 'studio',
    place: id,
    camera: null,
    saturation: 0,
    ...extra,
  };
}

describe('intro lines (script/lines.ts)', () => {
  it('has unique keys, a known type, a speaker in capitals or none and a note', () => {
    const keys = LINES.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(LINE_BY_KEY.size).toBe(keys.length);
    for (const item of LINES) {
      expect(item.key, item.key).toMatch(/^[a-z0-9]+(\.[a-z0-9]+)+$/);
      expect(TYPES.has(item.type), item.key).toBe(true);
      if (item.speaker !== null) expect(item.speaker, item.key).toMatch(/^[A-Z][A-Z0-9 _]*$/);
      expect(item.note.length, item.key).toBeGreaterThan(10);
      expect(item.text.trim().length, item.key).toBeGreaterThan(0);
    }
  });

  it('fits every text into the layout limit of its type (rule 1.9)', () => {
    for (const item of LINES) {
      const text = checkText(item.key);
      expect(fitsLimit(text, item.type), `${item.key}: ${wrapWords(text, 99).join('|')}`).toBe(
        true,
      );
    }
  });

  it('keeps the words of the rules: no forbidden substring, English, no hex or NIP numbers', () => {
    const all = [
      ...LINES.map((item) => [item.key, checkText(item.key)] as const),
      ...Object.values(QUOTES).flatMap((slot) =>
        slot.quote ? [[slot.id, `${slot.quote.en} ${slot.quote.credit}`] as const] : [],
      ),
    ];
    for (const [key, text] of all) {
      const low = text.toLowerCase();
      for (const word of FORBIDDEN) expect(low.includes(word), `${key}: ${word}`).toBe(false);
      expect(text, key).not.toMatch(/[äöüßÄÖÜ]/);
      expect(text, key).not.toMatch(/\b(NIP|BOLT|BIP)[- ]?\d/i);
      expect(text, key).not.toMatch(/\b(0x)?[0-9a-f]{16,}\b/i);
    }
  });

  it('introduces the Timechain at the week-one ledger wall', () => {
    for (const item of LINES) expect(checkText(item.key), item.key).not.toMatch(/timechain/i);
    expect(W1_WORDS.ledger?.some(item => /\bTimechain\b/.test(item.text))).toBe(true);
  });

  it('fills templates and resolves quote slots, with their fallbacks while empty', () => {
    expect(fillTemplate('{minutes} minutes kept.', { minutes: '90' })).toBe('90 minutes kept.');
    expect(checkText('mg1.result.some')).toBe('240 minutes kept. The bank sends a survey.');
    // Q3 (Mr Fusi's shop sign) is filled: the poster shows it, its fine print gives way.
    expect(isFilled('quote.momo.q3')).toBe(true);
    expect(lineText('office.s02.poster')).toBe('Saved time is double time!');
    expect(lineCredit('office.s02.poster')).toBe('Michael Ende, Momo (1973) · own translation');
    expect(lineYields('office.s02.poster.fine')).toBe(true);
    // The manifesto is filled: the stamp and page Z2 quote it verbatim, with its author.
    const hughes = "Eric Hughes, A Cypherpunk's Manifesto (1993)";
    expect(lineText('zine.z1.stamp')).toBe('Cypherpunks write code.');
    expect(lineCredit('zine.z1.stamp')).toBe(hughes);
    expect(lineText('zine.z2.text')).toBe('Privacy is not secrecy.');
    expect(lineCredit('zine.z2.text')).toBe(hughes);
    // Q2 is open (Felix decides): the first card shows our riddle, "inspired by" Ende.
    expect(isFilled('quote.momo.q2')).toBe(false);
    expect(lineText('card.c00.riddle.1')).toBe('Everyone has some.');
    expect(lineCredit('card.c00.riddle.1')).toBeNull();
    for (const key of ['card.c00.riddle.2', 'card.c00.riddle.3', 'card.c00.credit']) {
      expect(lineYields(key), key).toBe(false);
    }
    expect(lineText('card.c00.credit')).toBe('inspired by Michael Ende, Momo (1973)');
    // Our own riddle never names Ende as its author, even as a fallback.
    expect(line('card.c00.credit').text).not.toMatch(/^after /i);
    expect(quoteText('quote.momo.q1')).toBe('For time is life. And life dwells in the heart.');
    expect(quoteCredit('quote.momo.q1')).toBe('Michael Ende, Momo (1973) · own translation');
  });

  it('names an existing quote slot in every slot field', () => {
    for (const item of LINES) {
      if ('slot' in item && item.slot) expect(QUOTES[item.slot], item.key).toBeDefined();
    }
  });
});

describe('quote slots (script/quotes.ts)', () => {
  it('fills a slot only with a checked quote: two sentences at most, every source field', () => {
    for (const slot of Object.values(QUOTES)) {
      expect(slot.copyFrom.length, slot.id).toBeGreaterThan(10);
      if (!isFilled(slot.id)) {
        expect(quoteCredit(slot.id)).toBeNull();
        continue;
      }
      const quote = slot.quote;
      expect(quote).not.toBeNull();
      if (!quote) continue;
      expect(sentenceCount(quote.en), slot.id).toBeLessThanOrEqual(2);
      if (quote.ownTranslation) {
        expect(quote.credit, slot.id).toContain('own translation');
        expect(quote.originalLanguage, slot.id).toBe('de');
        expect(quote.originalSha256, slot.id).toMatch(/^[0-9a-f]{64}$/);
        expect(quote.originalSentences, slot.id).toBe(sentenceCount(quote.en));
      } else {
        expect(quote.originalLanguage, slot.id).toBe('en');
        expect(quote.original, slot.id).toBe(quote.en);
      }
      for (const field of [
        quote.author,
        quote.work,
        quote.part,
        quote.chapter,
        quote.edition,
        quote.page,
        quote.sourceUrl,
        quote.credit,
      ]) {
        expect(field.length, slot.id).toBeGreaterThan(0);
      }
      expect(quote.checkedOn, slot.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(quote.sourceUrl, slot.id).toMatch(/^https:\/\//);
    }
  });

  it('counts sentences at their ends', () => {
    expect(sentenceCount('For time is life. And life dwells in the heart.')).toBe(2);
    expect(sentenceCount('One. Two! Three?')).toBe(3);
    expect(sentenceCount('Dr.Who stays one')).toBe(0);
  });
});

describe('reading rule (rule 1.10)', () => {
  it('gives every text at least 1.5 s and 15 characters a second', () => {
    expect(readS('gm')).toBe(1.5);
    expect(readS('x'.repeat(45))).toBeCloseTo(3.4, 9);
    for (const n of [10, 30, 60, 90]) expect(n / readS('x'.repeat(n))).toBeLessThanOrEqual(15);
    expect(blockS(['abc'])).toBe(readS('abc'));
    expect(blockS(['x'.repeat(30), 'x'.repeat(30)])).toBeCloseTo(0.4 + 4 + 0.25, 9);
  });

  it('chains lines with gaps, joins lines shown together and adds pauses', () => {
    const chain = readingChain(
      [
        { key: 'a', text: 'x'.repeat(30), mode: 'seq' },
        { key: 'b', text: 'x'.repeat(15), mode: 'seq' },
        { key: 'c', text: 'x'.repeat(15), mode: 'with-previous' },
        { pauseS: 0.5 },
        { key: 'd', text: 'x'.repeat(3), mode: 'seq' },
        { key: 'e', text: 'sign', mode: 'glance' },
      ],
      0.3,
    );
    expect(chain.items.map((item) => item.keys.join('+'))).toEqual(['a', 'b+c', 'd']);
    expect(chain.items[0].atS).toBeCloseTo(0.3, 9);
    expect(chain.items[1].atS).toBeCloseTo(0.3 + 2.4 + 0.25, 9);
    expect(chain.items[1].durationS).toBeCloseTo(0.4 + 2 + 0.25, 9);
    const afterB = chain.items[1].atS + chain.items[1].durationS;
    expect(chain.items[2].atS).toBeCloseTo(afterB + 0.5 + 0.25, 9);
  });

  it('grows a shot whose text needs longer than planned, never shrinks it', () => {
    const long = shot('a', 2, { text: ['office.s02.cap'] });
    const timeline = buildTimeline([long]);
    expect(timeline.shots[0].durationS).toBeCloseTo(shotNeedS(long), 9);
    expect(timeline.shots[0].durationS).toBeGreaterThan(2);
    const roomy = buildTimeline([shot('b', 20, { text: ['office.s02.cap'] })]);
    expect(roomy.shots[0].durationS).toBe(20);
  });

  it('times cues: chained lines stay, glance items appear at their time', () => {
    const cues = resolveCues(
      shot('s', 5, {
        textAt: 0.6,
        text: [{ key: 'office.s02.sfx', at: 1.4 }, 'office.s02.cap'],
      }),
      5,
    );
    const sfx = cues.find((cue) => cue.key === 'office.s02.sfx');
    const cap = cues.find((cue) => cue.key === 'office.s02.cap');
    expect(sfx?.atS).toBe(1.4);
    expect(sfx?.glance).toBe(true);
    expect(cap?.atS).toBeCloseTo(0.6, 9);
    expect(cap?.untilS).toBe(5);
    expect(cap?.durationS).toBeCloseTo(readS(line('office.s02.cap').text), 9);
  });
});

describe('the intro script against the shot list', () => {
  const timeline = buildTimeline(INTRO_SHOTS);

  it('names only existing lines in shots, prompts, holds and hints', () => {
    for (const item of INTRO_SHOTS) {
      for (const key of cueKeys(item.text)) {
        expect(LINE_BY_KEY.has(key) || isQuoteSlot(key), key).toBe(true);
      }
      const prompt = item.prompt;
      if (prompt) {
        const chips = prompt.chips ?? [];
        const keys = [prompt.from, prompt.text, prompt.button, prompt.seal, ...chips];
        for (const key of keys) {
          if (key) expect(LINE_BY_KEY.has(key), key).toBe(true);
        }
      }
      for (const key of [item.hold, item.holdSub, item.hint]) {
        if (key) expect(LINE_BY_KEY.has(key), key).toBe(true);
      }
    }
  });

  it('fits every reading chain into its shot with the tail', () => {
    for (const item of timeline.shots) {
      if (item.kind === 'play') continue;
      expect(item.durationS + 1e-9, item.id).toBeGreaterThanOrEqual(item.needS);
      for (const cue of item.cues) {
        if (cue.glance || cue.prop) continue;
        expect(cue.atS + cue.durationS, `${item.id} ${cue.key}`).toBeLessThanOrEqual(
          item.durationS + 1e-9,
        );
      }
    }
  });

  it('keeps chapter 1 at its planned 122.37 s with the shipped texts (c00 is 21 s)', () => {
    const chapter1 = timeline.shots.filter((item) => item.chapter === 1);
    const total = chapter1.reduce((sum, item) => sum + item.durationS, 0);
    expect(total).toBeCloseTo(122.37, 1);
    expect(formatTime(chapter1.find((item) => item.id === 'mg1')?.startS ?? 0)).toBe('1:00');
  });

  it('lists every line of chapter 1 in a shot of chapter 1', () => {
    const used = new Set(
      INTRO_SHOTS.filter((item) => item.chapter === 1).flatMap((item) => [
        ...cueKeys(item.text),
        ...(item.prompt
          ? [item.prompt.from, item.prompt.text, item.prompt.button ?? '', item.prompt.seal ?? '']
          : []),
        item.hold ?? '',
        item.holdSub ?? '',
      ]),
    );
    const chapter1 = LINES.filter((item) =>
      /^(card|office\.s\d|phone|hold\.clockin|mg1\.|zine\.back|zine\.cover)/.test(item.key),
    );
    for (const item of chapter1) {
      if (item.key === 'mg1.accept') continue;
      expect(used.has(item.key), item.key).toBe(true);
    }
  });
});

describe('no intro words outside lines.ts and quotes.ts', () => {
  const root = join(__dirname, '..', 'src', 'cinematic');
  /** Every file of the intro but the text files themselves (script/). */
  const scanned = readdirSync(root).filter((name) => name !== 'script');

  function files(path: string): string[] {
    const full = join(root, path);
    if (statSync(full).isDirectory()) {
      return readdirSync(full).flatMap((name) => files(join(path, name)));
    }
    return full.endsWith('.ts') ? [full] : [];
  }

  /** String literals that read like words for the player: several words with a capital. */
  function prose(source: string): string[] {
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/new Error\([^)]*\)/g, '')
      // Debug labels of shots (the placeholder slate), not words for the player.
      .replace(/place: '[^']*'/g, '');
    const found: string[] = [];
    for (const match of code.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)) {
      const text = match[1] ?? match[2] ?? '';
      if (/^[A-Z][a-z]+(\s+[A-Za-z',.!?]+){2,}[.!?]?$/.test(text)) found.push(text);
    }
    return found;
  }

  it('finds no sentence literal in the shot list, engine, sets, art and games', () => {
    for (const path of scanned.flatMap(files)) {
      expect(prose(readFileSync(path, 'utf8')), path).toEqual([]);
    }
  });
});
