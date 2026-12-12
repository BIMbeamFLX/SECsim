import { afterEach, describe, expect, it } from 'vitest';
import { gamesReadyFor } from '../src/cinematic/engine/director';
import {
  buildTimeline,
  cuesAt,
  isComicText,
  PAGE_DRAWN,
  shotById,
  subtitleAt,
} from '../src/cinematic/engine/timeline';
import type { ShotSpec, TimedShot } from '../src/cinematic/engine/types';
import {
  type Box,
  bodyBox,
  chainTo,
  edgePoint,
  inflate,
  LETTERED_TYPES,
  overlapArea,
  placeBalloon,
  SLOT_ORDER,
  type Segment,
  segmentHitsBox,
  TEXT_INSET_PX,
  tailSegment,
} from '../src/cinematic/engine/lettering';
import { line } from '../src/cinematic/script/lines';
import { QUOTES, type QuoteSlot, type QuoteSlotId } from '../src/cinematic/script/quotes';
import { readS } from '../src/cinematic/script/reading';
import {
  lineCredit,
  lineText,
  lineWithCredit,
  lineWords,
  lineYields,
  pageReadS,
  resolveCues,
} from '../src/cinematic/script/text';
import { CARD_S, INTRO_SHOTS, printedPageS } from '../src/cinematic/shots';

const timeline = buildTimeline(INTRO_SHOTS);
const shot = (id: string): TimedShot => shotById(timeline, id) as TimedShot;
const spec = (id: string): ShotSpec => INTRO_SHOTS.find((item) => item.id === id) as ShotSpec;

/** Fill an empty slot for one test with a made-up, clearly marked test quote. */
const saved = new Map<QuoteSlotId, QuoteSlot>();
function fillForTest(id: QuoteSlotId, en: string): void {
  const slots = QUOTES as Record<QuoteSlotId, QuoteSlot>;
  saved.set(id, slots[id]);
  slots[id] = {
    ...slots[id],
    status: 'filled',
    quote: {
      en,
      original: en,
      originalLanguage: 'en',
      ownTranslation: false,
      author: 'Test Author',
      work: 'Test Work',
      year: 2000,
      part: 'Part I',
      chapter: 'Chapter 1',
      edition: 'Test edition',
      page: '1',
      sourceUrl: 'https://example.org/test',
      checkedOn: '2026-11-22',
      credit: 'Test Author, Test Work (2000)',
    },
  };
}

/** Empty a filled slot for one test, as if its wording were still missing. */
function emptyForTest(id: QuoteSlotId): void {
  const slots = QUOTES as Record<QuoteSlotId, QuoteSlot>;
  saved.set(id, slots[id]);
  slots[id] = { ...slots[id], status: 'slot', quote: null };
}

afterEach(() => {
  const slots = QUOTES as Record<QuoteSlotId, QuoteSlot>;
  for (const [id, slot] of saved) slots[id] = slot;
  saved.clear();
});

describe('quote slots carry their source wherever their line shows (jury T-M4)', () => {
  it('gives a slotted line the source of its filled quote, in its words and its timing', () => {
    emptyForTest('quote.manifesto.motto');
    expect(lineCredit('zine.z1.stamp')).toBeNull();
    fillForTest('quote.manifesto.motto', 'A test motto.');
    expect(lineText('zine.z1.stamp')).toBe('A test motto.');
    expect(lineWords('zine.z1.stamp')).toBe('A test motto.');
    expect(lineCredit('zine.z1.stamp')).toBe('Test Author, Test Work (2000)');
    expect(lineWithCredit('zine.z1.stamp')).toBe('A test motto. Test Author, Test Work (2000)');
    const cue = resolveCues(spec('z1'), 20).find((item) => item.key === 'zine.z1.stamp');
    expect(cue?.text).toContain('Test Author, Test Work (2000)');
  });

  it('replaces the whole riddle card with Q2: the other lines and the old credit give way', () => {
    emptyForTest('quote.momo.q2');
    const before = resolveCues(spec('c00'), CARD_S).map((cue) => cue.key);
    expect(before).toEqual(
      expect.arrayContaining(['card.c00.riddle.2', 'card.c00.riddle.3', 'card.c00.credit']),
    );
    fillForTest('quote.momo.q2', 'A test riddle quote. With two sentences.');
    for (const key of ['card.c00.riddle.2', 'card.c00.riddle.3', 'card.c00.credit']) {
      expect(lineYields(key), key).toBe(true);
    }
    const after = resolveCues(spec('c00'), CARD_S);
    expect(after.map((cue) => cue.key)).not.toContain('card.c00.riddle.2');
    expect(after.map((cue) => cue.key)).not.toContain('card.c00.credit');
    const riddle = after.find((cue) => cue.key === 'card.c00.riddle.1');
    expect(riddle?.text).toBe(
      'A test riddle quote. With two sentences. Test Author, Test Work (2000)',
    );
    expect(lineCredit('card.c00.riddle.1')).toBe('Test Author, Test Work (2000)');
  });

  it('shows three checked Momo quotes: the poster, the ledger and the bay', () => {
    expect(lineText('office.s02.poster')).toBe('Saved time is double time!');
    const ledger = shot('s05').cues.find((cue) => cue.key === 'quote.momo.q4');
    expect(ledger?.anchor).toBe('LEDGER');
    expect(ledger?.durationS ?? 0).toBeGreaterThanOrEqual(readS(ledger?.text ?? '') - 1e-9);
    expect(shot('s05').durationS).toBeGreaterThanOrEqual(
      (ledger?.atS ?? 0) + (ledger?.durationS ?? 0),
    );
    expect(shot('s26').cues.some((cue) => cue.key === 'quote.momo.q1')).toBe(true);
    // The Grey Gentlemen never speak: the quote is a narrator box, never their balloon.
    expect(ledger?.type).toBe('quote');
    expect(ledger?.speaker).toBeNull();
  });
});

describe('reading time where the jury ran out of it', () => {
  it('splits the gate: announcements first, the seat pocket as a page of its own', () => {
    const gate = shot('s11');
    expect(gate.panels?.map((panel) => panel.id)).toEqual(['main']);
    const pocket = shot('s11p');
    const words = ['cabin.s11.brochure.2', 'cabin.s11.brochure.fine', 'cabin.s11.safety'];
    expect(pocket.durationS).toBeCloseTo(printedPageS(words), 9);
    expect(pocket.durationS).toBeGreaterThanOrEqual(pageReadS(words.map((key) => lineText(key))));
  });

  it('gives the npub caption its own beat: 4.5 s alone before the chips and the printer', () => {
    const s08b = shot('s08b');
    const caption = s08b.cues.find((cue) => cue.key === 'office.s08b.cap');
    const chipsAt = s08b.prompt?.chipsAtS ?? 0;
    expect(chipsAt - (caption?.atS ?? 0)).toBeGreaterThanOrEqual(4.5);
    expect(Math.min(...(s08b.sfx ?? []).map((cue) => Number(cue.at)))).toBeGreaterThanOrEqual(
      chipsAt,
    );
  });

  it('never letters more than three balloons in one panel at once (rule 6.4)', () => {
    const balloons = new Set(['balloon', 'thought', 'pa', 'whisper', 'muffled', 'napkin']);
    // Only the comic office letters balloons; after it the subtitle box says one text at a time.
    for (const item of timeline.shots.filter((entry) => isComicText(entry))) {
      for (let t = 0; t < item.durationS; t += 0.25) {
        const per = new Map<string, number>();
        for (const cue of cuesAt(item, t, null)) {
          if (!balloons.has(cue.type) || !LETTERED_TYPES.has(cue.type)) continue;
          const panel = cue.panel ?? item.panels?.[0]?.id ?? 'main';
          per.set(panel, (per.get(panel) ?? 0) + 1);
        }
        for (const [panel, count] of per) {
          expect(count, `${item.id} ${panel} at ${t}`).toBeLessThanOrEqual(3);
        }
      }
    }
    expect(shot('s11c').cues[0].key).toBe('cabin.s11b.metoo');
  });

  it('shows the relays', () => {
    const relay = shot('mg4').cues.find((cue) => cue.key === 'mg4.route.relay');
    expect(relay?.prop).toBe(true);
    expect(line('mg4.route.relay').text).toBe('RELAY');
    expect(line('zine.z5.colours').text).toMatch(/orange.*purple/);
    expect(line('zine.z4.margin').text).not.toMatch(/small change/);
  });
});

describe('balloon tails (jury: tails through the words in s23 and s11b)', () => {
  const centre = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

  it('chains stacked balloons of one speaker and never runs a tail through other words', () => {
    // s23: Gigi's head near the top of the panel, the player's head to his right, three lines.
    const panel = { x: 0, y: 0, width: 1230, height: 670 };
    const head = { x: 700, y: 110 };
    const faces = [
      { x: 700, y: 110, r: 30 },
      { x: 930, y: 80, r: 40 },
    ];
    const sizes = [
      { width: 300, height: 56 },
      { width: 310, height: 56 },
      { width: 280, height: 56 },
    ];
    const placed: Box[] = [];
    const tails: Segment[] = [];
    for (const size of sizes) {
      const box = placeBalloon(size, head, 30, panel, faces, placed, 18, 8, SLOT_ORDER, placed,
        placed, tails).box;
      const tail = tailSegment(box, head, chainTo(box, head, placed));
      placed.push(box);
      if (tail) tails.push(tail);
    }
    placed.forEach((box, i) => {
      const link = chainTo(box, head, placed.slice(0, i));
      const from = edgePoint(box, link ? centre(link) : head);
      const to = link ? edgePoint(link, centre(box)) : head;
      placed.forEach((other, j) => {
        if (j === i) return;
        expect(segmentHitsBox(from, to, other, TEXT_INSET_PX), `${i} through ${j}`).toBe(false);
      });
      // Nothing on Gigi's face, chin or chest.
      expect(overlapArea(box, bodyBox(faces[0])), `body ${i}`).toBe(0);
    });
    // The later lines chain to the first one instead of running a long tail past it.
    expect(chainTo(placed[1], head, placed.slice(0, 1))).not.toBeNull();
  });

  it('keeps an answer off a thought cloud: its bumps count as taken', () => {
    const panel = { x: 0, y: 0, width: 610, height: 670 };
    const thought = { x: 300, y: 120, width: 150, height: 40 };
    const cloud = inflate(thought, 16);
    const head = { x: 240, y: 200 };
    const box = placeBalloon({ width: 230, height: 40 }, head, 26, panel, [{ ...head, r: 26 }],
      [cloud], 18, 8, SLOT_ORDER, [cloud], []).box;
    expect(overlapArea(box, cloud)).toBe(0);
  });
});

describe('?comic=0 keeps every lesson (jury T-M3)', () => {
  it('shows every timed line as a subtitle for its reading time, blocks joined', () => {
    for (const item of timeline.shots) {
      for (const cue of item.cues) {
        if (cue.glance || cue.prop || cue.byGame) continue;
        if (cue.type === 'hold' || cue.type === 'hint' || PAGE_DRAWN.has(cue.type)) continue;
        const steps = 6;
        for (let k = 0; k < steps; k += 1) {
          const at = cue.atS + (cue.durationS * (k + 0.5)) / steps;
          const sub = subtitleAt(timeline, item.startS + at, false, cue.variant);
          expect(sub?.text ?? '', `${item.id} ${cue.key} at ${at.toFixed(2)}`).toContain(cue.text);
        }
      }
    }
  });

  it('shows the seat 4B exchange and both seal labels without comic lettering', () => {
    const at = (id: string, key: string) => {
      const item = shot(id);
      const cue = item.cues.find((entry) => entry.key === key);
      return item.startS + (cue?.atS ?? 0) + 0.2;
    };
    const gm = subtitleAt(timeline, at('s11b', 'cabin.s11b.gm'), false);
    expect(gm?.text).toContain('gm!');
    expect(gm?.parts?.map((row) => row.speaker)).toEqual(['SHADRACH', 'PLAYER']);
    expect(gm?.text).toContain('Same zine?');
    const answer = subtitleAt(timeline, at('s11b', 'cabin.s11b.state'), false);
    expect(answer?.speaker).toBe('SHADRACH');
    expect(answer?.text).toContain('spare copy');
    const stone = subtitleAt(timeline, at('s14a', 'cabin.s14a.stone'), false);
    expect(stone?.text).toContain('STONE: keep it. Never lend it.');
    expect(stone?.text).toContain('PRINT: show it to anyone.');
    // Zine words stay on their pages, which ?comic=0 shows as DOM: no double subtitle.
    expect(subtitleAt(timeline, at('z1', 'zine.z1.text'), false)).toBeNull();
    expect(shot('z1').panels?.some((panel) => panel.content === 'dom')).toBe(true);
    expect(shot('s09b').panels?.every((panel) => panel.content === 'dom')).toBe(true);
  });
});

describe('loading off the first page (jury: entry chunk, stalls)', () => {
  it('holds a minigame shot until the games have loaded; film shots never wait for them', () => {
    expect(gamesReadyFor(shot('mg1'), false)).toBe(false);
    expect(gamesReadyFor(shot('mg1r'), false)).toBe(false);
    expect(gamesReadyFor(shot('c00'), false)).toBe(true);
    expect(gamesReadyFor(shot('s01'), false)).toBe(true);
    expect(gamesReadyFor(shot('mg1'), true)).toBe(true);
  });
});
