import { Object3D, PerspectiveCamera, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { gamesReadyFor } from '../src/cinematic/engine/director';
import {
  createWorldPass,
  dehaze,
  WORLD_WARMTH,
  worldGrade,
  worldStep,
} from '../src/cinematic/engine/worldpass';
import {
  buildTimeline,
  cuesAt,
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
import { INTRO_SHOTS, printedPageS } from '../src/cinematic/shots';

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

afterEach(() => {
  const slots = QUOTES as Record<QuoteSlotId, QuoteSlot>;
  for (const [id, slot] of saved) slots[id] = slot;
  saved.clear();
});

describe('quote slots carry their source wherever their line shows (jury T-M4)', () => {
  it('gives a slotted line the source of its filled quote, in its words and its timing', () => {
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
    const before = resolveCues(spec('c00'), 7).map((cue) => cue.key);
    expect(before).toEqual(
      expect.arrayContaining(['card.c00.riddle.2', 'card.c00.riddle.3', 'card.c00.credit']),
    );
    fillForTest('quote.momo.q2', 'A test riddle quote. With two sentences.');
    for (const key of ['card.c00.riddle.2', 'card.c00.riddle.3', 'card.c00.credit']) {
      expect(lineYields(key), key).toBe(true);
    }
    const after = resolveCues(spec('c00'), 7);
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
    for (const item of timeline.shots) {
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

  it('says what the biscuits are before the first one swings, and names the relays', () => {
    const pre = shot('mg3').cues.find((cue) => cue.key === 'mg3.pre.ledger');
    expect(pre?.phase).toBe('pre');
    expect(line('mg3.pre.ledger').text).toMatch(/payments/);
    const relay = shot('mg4').cues.find((cue) => cue.key === 'mg4.route.relay');
    expect(relay?.prop).toBe(true);
    expect(line('mg4.route.relay').text).toBe('RELAY');
    expect(line('zine.z5.colours').text).toMatch(/orange.*purple/);
    expect(line('zine.z4.margin').text).toMatch(/sats/);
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

  it('keeps the lines the jury missed: gm with its thought, the ring and the seal labels', () => {
    const at = (id: string, key: string) => {
      const item = shot(id);
      const cue = item.cues.find((entry) => entry.key === key);
      return item.startS + (cue?.atS ?? 0) + 0.2;
    };
    const gm = subtitleAt(timeline, at('s11b', 'cabin.s11b.gm'), false);
    expect(gm?.text).toContain('gm!');
    expect(gm?.text).toContain("It's 4 pm.");
    const ring = subtitleAt(timeline, at('s14a', 'cabin.s14a.ring'), false);
    expect(ring?.text).toContain('RING = your secret key. Keep it.');
    expect(ring?.text).toContain('SEAL = your npub. Show it.');
    // Zine words stay on their pages, which ?comic=0 shows as DOM: no double subtitle.
    expect(subtitleAt(timeline, at('z1', 'zine.z1.text'), false)).toBeNull();
    expect(shot('z1').panels?.some((panel) => panel.content === 'dom')).toBe(true);
    expect(shot('s09b').panels?.every((panel) => panel.content === 'dom')).toBe(true);
  });
});

describe('the comic pass of the world shots (jury: Madeira read as a grey photo)', () => {
  it('warms greys and haze, keeps strong colours in their hue, prints the light in steps', () => {
    const grey = worldGrade([0.3, 0.3, 0.3], WORLD_WARMTH.madeira ?? 0);
    expect(grey[0]).toBeGreaterThan(grey[2]);
    // Bitcoin orange stays orange (the shader then keeps it almost as rendered).
    const orange = [0.86, 0.29, 0.03] as const;
    const kept = worldGrade(orange, 1);
    expect(kept[1] / kept[0]).toBeGreaterThan(0.16);
    expect(kept[1] / kept[0]).toBeLessThan(0.6);
    expect(kept[2]).toBeLessThan(kept[1]);
    expect(worldGrade([0.4, 0.5, 0.6], 0)).toEqual([0.4, 0.5, 0.6]);
    expect(worldStep(0, 4)).toBe(0);
    expect(worldStep(1, 4)).toBe(1);
    // Inside one step the light holds still; it rises only between the steps.
    expect(Math.abs(worldStep(0.3, 4) - worldStep(0.32, 4))).toBeLessThan(1e-9);
    for (let x = 0; x < 1; x += 0.05) {
      expect(worldStep(x + 0.05, 4)).toBeGreaterThanOrEqual(worldStep(x, 4));
    }
  });

  it('lifts the sea haze off the long lens of s15 and turns it warm', () => {
    const hazy = [0.19, 0.3, 0.35] as const;
    expect(dehaze(hazy, 0)).toEqual([0.19, 0.3, 0.35]);
    const clear = dehaze(hazy, 0.3);
    expect(clear[0] / clear[2]).toBeGreaterThan(hazy[0] / hazy[2]);
    expect(shot('s15').comicHaze ?? 0).toBeGreaterThan(0);
  });

  it('wraps the game renderer only while it lives: the game draws as with ?intro=0 after', () => {
    const calls: string[] = [];
    const fake = {
      autoClear: true,
      render(target: Object3D) {
        calls.push(`render ${target.type}`);
      },
      getRenderTarget: () => null,
      getDrawingBufferSize: (v: { set(x: number, y: number): unknown }) => v.set(64, 36),
      copyFramebufferToTexture: () => calls.push('copy'),
      getPixelRatio: () => 1,
      setScissorTest: () => undefined,
      setViewport: () => undefined,
      compileAsync: () => Promise.resolve(),
    };
    const original = fake.render;
    const renderer = fake as unknown as WebGLRenderer;
    const pass = createWorldPass(renderer, { steps: 3 });
    const scene = new Object3D();
    const camera = new PerspectiveCamera();
    renderer.render(scene, camera);
    expect(calls).toEqual(['render Object3D']);
    pass.set(1, 'madeira');
    calls.length = 0;
    renderer.render(scene, camera);
    // The game's frame, the copy, and the comic redraw of the canvas.
    expect(calls).toEqual(['render Object3D', 'copy', 'render Scene']);
    expect(pass.drew).toBe(true);
    pass.set(0, 'madeira');
    calls.length = 0;
    renderer.render(scene, camera);
    expect(calls).toEqual(['render Object3D']);
    pass.dispose();
    expect(fake.render).toBe(original);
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
