import { describe, expect, it } from 'vitest';
import { lineSeconds } from '../src/objectives/logic';
import {
  CALL_STALE_M,
  clearLines,
  createLineQueue,
  LINE_GAP_S,
  nextLine,
  queueLines,
  sayNow,
  speakerName,
} from '../src/walk/lines';
import { RIDERS } from '../src/walk/riders';
import { CUT_AT_M } from '../src/walk/route';
import { createWalk, stepWalk } from '../src/walk/walk';
import {
  BANTER_AT_M,
  LEASH,
  TOURIST_GAGS,
  TURN_CALLS,
  type WalkLine,
  WALK_BANTER,
} from '../src/walk/walk.data';

/** Every line the queue shows within `seconds`, with the time it shows. */
function drain(queue: ReturnType<typeof createLineQueue>, seconds: number, dt = 0.05) {
  const shown: { t: number; line: WalkLine }[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const line = nextLine(queue, dt);
    if (line) shown.push({ t, line });
  }
  return shown;
}

describe("the Walk's line queue", () => {
  it('shows one line at a time, each as long as the story shows it, plus a breath', () => {
    const queue = createLineQueue();
    const banter = WALK_BANTER[0];
    queueLines(queue, banter);
    const shown = drain(queue, 30);
    expect(shown.map((entry) => entry.line)).toEqual(banter);
    for (let i = 1; i < shown.length; i += 1) {
      const wait = shown[i].t - shown[i - 1].t;
      expect(wait).toBeGreaterThanOrEqual(lineSeconds(shown[i - 1].line.text) + LINE_GAP_S - 0.06);
      expect(wait).toBeLessThan(lineSeconds(shown[i - 1].line.text) + LINE_GAP_S + 0.1);
    }
  });

  it('puts a leash line before everything that waits', () => {
    const queue = createLineQueue();
    queueLines(queue, TOURIST_GAGS[0].lines);
    expect(nextLine(queue, 0.05)).toEqual(TOURIST_GAGS[0].lines[0]);
    const leash: WalkLine = { who: LEASH.by, text: LEASH.lines[0] };
    queueLines(queue, [{ who: 'shadrach', text: TURN_CALLS[1].text }, leash]);
    const order = drain(queue, 30).map((entry) => entry.line);
    expect(order[0]).toEqual(leash);
    expect(order.slice(1)).toEqual([
      TOURIST_GAGS[0].lines[1],
      { who: 'shadrach', text: TURN_CALLS[1].text },
    ]);
  });

  it("puts a turn call before the banter that waits, never before a gag's answer", () => {
    const queue = createLineQueue();
    queueLines(queue, WALK_BANTER[0]);
    expect(nextLine(queue, 0.05)).toEqual(WALK_BANTER[0][0]);
    const call: WalkLine = { who: 'shadrach', text: TURN_CALLS[1].text };
    queueLines(queue, [call]);
    expect(drain(queue, 30).map((entry) => entry.line)).toEqual([call, ...WALK_BANTER[0].slice(1)]);

    queueLines(queue, TOURIST_GAGS[1].lines);
    expect(nextLine(queue, 0.05)).toEqual(TOURIST_GAGS[1].lines[0]);
    queueLines(queue, [call]);
    expect(drain(queue, 30).map((entry) => entry.line)).toEqual([TOURIST_GAGS[1].lines[1], call]);
  });

  it('drops a turn call whose bend lies far behind, and shows the bell at once', () => {
    const queue = createLineQueue();
    const call: WalkLine = { who: 'shadrach', text: TURN_CALLS[0].text };
    queueLines(queue, [call, WALK_BANTER[1][0]]);
    expect(nextLine(queue, 0.05, TURN_CALLS[0].atM + CALL_STALE_M + 1)).toEqual(WALK_BANTER[1][0]);
    queueLines(queue, [call]);
    const bell: WalkLine = { who: 'sound', text: 'TRING! TRING!' };
    sayNow(queue, bell);
    expect(nextLine(queue, 0.05, 0)).toEqual(bell);
    expect(speakerName('sound')).toBe('');
  });

  it('says every call before its bend at the kick top speed, banter and gags in between', () => {
    // A rider at the riders' pace from the gate, its lines shown as the box frees.
    const walk = createWalk();
    const queue = createLineQueue();
    const mps = RIDERS.maxSpeedMps - 2;
    const shownAt = new Map<string, number>();
    const dt = 1 / 30;
    for (let alongM = 0; alongM < CUT_AT_M; alongM += mps * dt) {
      queueLines(queue, stepWalk(walk, { alongM, offsetM: 0 }).lines);
      const line = nextLine(queue, dt, alongM);
      if (line) shownAt.set(line.text, alongM);
    }
    for (const call of TURN_CALLS) {
      expect(shownAt.get(call.text)).toBeDefined();
      // At its spot, before its bend: never half a second late at 10 m/s.
      expect((shownAt.get(call.text) ?? Infinity) - call.atM).toBeLessThan(5);
    }
    for (const [i, atM] of BANTER_AT_M.entries()) {
      expect(shownAt.get(WALK_BANTER[i][0].text)).toBeGreaterThanOrEqual(atM - 1);
    }
    // Even at speed the player hears the whole market clue before the tunnel cut.
    const walks = WALK_BANTER[1][1].text;
    const clue = WALK_BANTER[2][1].text;
    expect(walks).toMatch(/compound walks/i);
    expect(clue).toMatch(/sardine tin.*flowers/i);
    const clueAtM = shownAt.get(clue) ?? Infinity;
    expect(shownAt.get(walks)).toBeLessThan(clueAtM);
    expect(clueAtM + lineSeconds(clue) * mps).toBeLessThan(CUT_AT_M);
  });

  it('drops what waits on clear, and names speakers as the beats do', () => {
    const queue = createLineQueue();
    queueLines(queue, WALK_BANTER[1]);
    expect(nextLine(queue, 0.05)).toEqual(WALK_BANTER[1][0]);
    clearLines(queue);
    expect(drain(queue, 20)).toEqual([]);
    expect(speakerName('bitblitboi')).toBe('BITBLITBOI');
    expect(speakerName('you')).toBe('YOU');
  });

  it('keeps every line of the ride within 100 characters', () => {
    const texts = [
      ...TURN_CALLS.map((call) => call.text),
      ...WALK_BANTER.flat().map((line) => line.text),
      ...TOURIST_GAGS.flatMap((gag) => gag.lines.map((line) => line.text)),
      ...LEASH.lines,
    ];
    for (const text of texts) expect(text.length).toBeLessThanOrEqual(100);
    // Week 1 words only: no "crypto", no "blockchain".
    for (const text of texts) expect(text).not.toMatch(/crypto|blockchain/i);
  });
});
