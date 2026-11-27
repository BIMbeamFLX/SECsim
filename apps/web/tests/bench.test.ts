import { describe, expect, it } from 'vitest';
import { FEEL } from '../src/bench/feel.data';
import { createGate, createGateBot, eventAt, FREE_PACKETS, type GateInput, gateRng, IDLE, playGate, stepGate, warningNow } from '../src/bench/gate';
import { chipText, NOTEBOOK_GROUPS, notebookRows } from '../src/bench/hud';
import { BANTER, fill, LINES, NOTEBOOK_WORDS, spoken, UI, VALUES } from '../src/bench/lines.data';
import {
  actionsFor,
  budgetS,
  type BenchAction,
  type BenchState,
  chatS,
  createBench,
  createHourglass,
  isDry,
  linkTotalS,
  measuredHere,
  minMutes,
  reduce,
  tick,
  transferS,
} from '../src/bench/logic';
import { BENCH_KEY, parseBench, toSave } from '../src/bench/store';
import { BENCH, BENCH_DAY, BENCH_KEYS, CLAIM_ROWS, claimOf, PENDING } from '../src/mesh/bench.data';
import { RULES } from '../src/mesh/rules.data';
import { createRng } from '../src/util/random';

const KIB = 1024;

/** Every visible string of the bench, filled: lines, UI labels, notebook words and rows. */
function allStrings(): string[] {
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.push(fill(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const id of Object.keys(LINES) as (keyof typeof LINES)[]) out.push(spoken(id).text);
  walk(UI);
  walk(NOTEBOOK_WORDS);
  for (const group of NOTEBOOK_GROUPS) {
    for (const row of notebookRows(group)) out.push([row.say, row.term, row.value, row.source].join(' | '));
  }
  return out;
}

/** Drive a state with actions and ticks. */
function run(state: BenchState, ...steps: (BenchAction | number)[]): BenchState {
  let s = state;
  for (const step of steps) {
    if (typeof step === 'number') {
      for (let left = step; left > 0; left -= 0.25) s = tick(s, Math.min(0.25, left)).state;
    } else s = reduce(s, step).state;
  }
  return s;
}

/** A bench at the start of the crawl, the honest way. */
function atCrawl(): BenchState {
  return run(
    createBench(),
    { type: 'antenna', board: 'L' },
    { type: 'crate' },
    { type: 'antenna', board: 'R' },
    { type: 'power' },
    { type: 'call' },
    { type: 'answer' },
    { type: 'ping' },
    FEEL.pingRoundS.value + 0.5,
  );
}

describe('bench: the crawl', () => {
  it('1 transfer times come from the data', () => {
    expect(Math.abs(transferS(1024 * KIB) - 1198)).toBeLessThanOrEqual(1);
    expect(Math.abs(transferS(128 * KIB) - 150)).toBeLessThanOrEqual(1);
    const [menu, deck] = BENCH['fips868.httpSizesB'].value;
    expect(menu).toBe(128 * KIB);
    expect(deck).toBe(1024 * KIB);
  });

  it('runs menu, rekey, standup and runs dry on the bench lane', () => {
    let s = atCrawl();
    expect(s.step).toBe('crawl');
    s = run(s, { type: 'send' }, transferS(128 * KIB) + 1);
    expect(s.menuDone).toBe(true);
    s = run(s, { type: 'send' }, 40);
    expect(s.rekeyed).toBe(true);
    expect(s.standup).toBe(true);
    expect(isDry(s)).toBe(true);
    expect(chipText(s)).toMatch(/^Out of air\. Back in \d+ min$/);
    const frozen = s.bytes;
    s = run(s, 20);
    expect(s.bytes).toBe(frozen);
    // The right fix: the chat moves, the link stays where it was measured.
    s = run(s, { type: 'chatLane', lane: 'island' }, 33);
    expect(s.step).toBe('ssh');
    expect(s.lanes.link).toBe('bench');
  });
});

describe('bench: the hourglass', () => {
  it('2 holds 36 s an hour on the bench lane and 360 s on the island lane', () => {
    expect(budgetS('bench')).toBeCloseTo((RULES['airtime.busyBandPct'].value / 100) * 3600, 9);
    expect(budgetS('bench')).toBeCloseTo(36, 9);
    expect(budgetS('island')).toBeCloseTo(360, 9);
    const msg = RULES['airtime.messageS'].value;
    for (const [lane, fit] of [['bench', 24], ['island', 240]] as const) {
      const glass = createHourglass(lane);
      for (let i = 0; i < fit; i += 1) expect(glass.spend(i * 10, msg)).toBe(true);
      expect(glass.spend(fit * 10, msg)).toBe(false);
      // An hour after the first message the window has room again.
      expect(glass.fits(3600 + 1, msg)).toBe(true);
    }
  });

  it('3 the standup runs dry; moving the chat fits; minMutes fits and one fewer runs dry', () => {
    const plan = (chat: 'bench' | 'island', muted: number) =>
      isDry({ ...createBench(), standup: true, lanes: { link: 'bench', chat }, muted });
    expect(chatS(0)).toBeCloseTo(FEEL.agents.value * FEEL.messagesPerAgent.value * RULES['airtime.messageS'].value, 9);
    expect(plan('bench', 0)).toBe(true);
    expect(plan('island', 0)).toBe(false);
    const n = minMutes();
    expect(linkTotalS() + chatS(n)).toBeLessThanOrEqual(budgetS('bench'));
    expect(plan('bench', n)).toBe(false);
    expect(plan('bench', n - 1)).toBe(true);
    // With today's data: link 15.2 s, mute 8 fits, mute 7 runs dry.
    expect(linkTotalS()).toBeCloseTo(15.2, 1);
    expect(n).toBe(8);
  });

  it('the trap is no fix: an over-full bench lane silences board R wherever the link is', () => {
    const s = { ...createBench(), standup: true, lanes: { link: 'island' as const, chat: 'bench' as const }, muted: 0 };
    expect(isDry(s)).toBe(true);
    expect(isDry({ ...s, lanes: { link: 'island', chat: 'island' } })).toBe(false);
    expect(isDry({ ...s, muted: FEEL.agents.value })).toBe(false);
  });

  it('4 the link on the island lane is not measured and never shows running', () => {
    expect(measuredHere('bench')).toBe(true);
    expect(measuredHere('island')).toBe(false);
    let s = run(atCrawl(), { type: 'send' }, 10, { type: 'linkLane', lane: 'island' });
    expect(chipText(s)).toBe(fill(UI.chip.notMeasured));
    expect(chipText(s)).not.toMatch(/running/i);
    s = run(s, { type: 'linkLane', lane: 'bench' });
    expect(chipText(s)).toMatch(/^Menu/);
  });
});

describe('bench: the Hundred', () => {
  it('5 packets 1 to 20 never fail idle; the bot is fair; every failure is named', () => {
    const N = 1000;
    let reach50 = 0;
    let pass = 0;
    for (let i = 0; i < N; i += 1) {
      const idle = playGate(`t${i}`, () => IDLE, { dtS: 1 / 30 });
      expect(idle.sent).toBeGreaterThanOrEqual(FREE_PACKETS);
      expect(idle.passed).toBe(false);
      expect(idle.packet).not.toBeNull();
      expect(idle.cause).not.toBeNull();
      const bot = playGate(`t${i}`, createGateBot(0.25), { dtS: 1 / 60 });
      if (bot.sent >= 50) reach50 += 1;
      if (bot.passed) pass += 1;
      else {
        expect(bot.packet).toBeGreaterThan(FREE_PACKETS);
        expect(bot.cause).not.toBeNull();
      }
    }
    expect(reach50 / N).toBeGreaterThanOrEqual(0.5);
    expect(pass / N).toBeGreaterThanOrEqual(0.02);
    expect(pass / N).toBeLessThanOrEqual(0.08);
  });

  it('the gate is the same on fast screens and stays reachable on slow ones', () => {
    const rates = (hz: number, n: number) => {
      let reach50 = 0;
      let pass = 0;
      for (let i = 0; i < n; i += 1) {
        const bot = playGate(`t${i}`, createGateBot(0.25), { dtS: 1 / hz });
        if (bot.sent >= 50) reach50 += 1;
        if (bot.passed) pass += 1;
      }
      return { reach50: reach50 / n, pass: pass / n };
    };
    for (const hz of [120, 144]) {
      const r = rates(hz, 800);
      expect(r.reach50, `${hz} Hz`).toBeGreaterThanOrEqual(0.5);
      expect(r.pass, `${hz} Hz`).toBeGreaterThanOrEqual(0.02);
      expect(r.pass, `${hz} Hz`).toBeLessThanOrEqual(0.08);
    }
    // 30 Hz is harder (one input per two ticks) but far from hopeless.
    expect(rates(30, 500).reach50).toBeGreaterThanOrEqual(0.5);
    // The gap is only the bot's own sampling: half a frame more latency. With it taken out,
    // 30 Hz plays the same gate.
    let pass30 = 0;
    for (let i = 0; i < 800; i += 1) if (playGate(`t${i}`, createGateBot(0.25 - 1 / 60), { dtS: 1 / 30 }).passed) pass30 += 1;
    expect(pass30 / 800).toBeGreaterThanOrEqual(0.02);
    expect(pass30 / 800).toBeLessThanOrEqual(0.08);
  });

  it('fiddling cannot fail the clean run; the key swings its arrow its way', () => {
    // Hold D for the first 1.2 s, then mash both axes for the rest of the clean run.
    const mash = (state: { beat: number; t: number }): GateInput => {
      const at = state.beat * FEEL.gate.beatS.value + state.t;
      if (at < 1.2) return { sender: 1, receiver: 0, hold: false };
      return { sender: Math.sin(at * 7) > 0 ? 1 : -1, receiver: Math.cos(at * 5) > 0 ? -1 : 1, hold: Math.floor(at * 3) % 4 === 0 };
    };
    for (let i = 0; i < 200; i += 1) {
      const over = playGate(`f${i}`, (state) => (state.sent < FREE_PACKETS ? mash(state) : IDLE), { dtS: 1 / 60 });
      expect(over.sent, `f${i}`).toBeGreaterThanOrEqual(FREE_PACKETS);
    }
    // Once the boards are warm, D swings the sender arrow to the right (positive error).
    const rng = gateRng('dir');
    let g = createGate('dir');
    g = { ...g, sent: FREE_PACKETS };
    g = stepGate(g, { sender: 1, receiver: -1, hold: false }, 0.1, rng);
    expect(g.sender.drift - g.sender.trim).toBeGreaterThan(g.sender.drift);
    expect(g.receiver.drift - g.receiver.trim).toBeLessThan(g.receiver.drift);
    // Oversteering is blamed on the player's trim, not on drift.
    let o = createGate('over');
    o = { ...o, sent: FREE_PACKETS };
    const orng = gateRng('over');
    while (!o.over) o = stepGate(o, { sender: 1, receiver: 0, hold: false }, 1 / 60, orng);
    expect(o.over.cause).toBe('sender');
    expect(o.over.trimmed).toBe(true);
    const text = spoken('sys.gateDrift', { packet: 1, by: 1, side: 'your own sender trim' }).text;
    expect(text).toMatch(/your own sender trim/);
  });

  it('Space during a warning arms the hold instead of spending it on a clean beat', () => {
    const rng = gateRng('arm');
    let g = createGate('arm');
    const first = g.events[0];
    // Run idle with perfect trims up to the first warning.
    while (!g.over && !warningNow(g)) {
      g = stepGate(g, IDLE, 1 / 60, rng);
      g.sender.trim = g.sender.drift;
      g.receiver.trim = g.receiver.drift;
    }
    expect(g.over).toBeNull();
    expect(eventAt(g, g.beat)).toBeNull();
    const holds = g.holdsLeft;
    g = stepGate(g, { sender: 0, receiver: 0, hold: true }, 1 / 60, rng);
    expect(g.holdsLeft).toBe(holds);
    expect(g.armed).toBe(true);
    while (!g.over && g.beat < first.beat) {
      g = stepGate(g, IDLE, 1 / 60, rng);
      g.sender.trim = g.sender.drift;
      g.receiver.trim = g.receiver.drift;
    }
    expect(g.over).toBeNull();
    expect(g.holding).toBe(true);
    expect(g.holdsLeft).toBe(holds - 1);
  });

  it('a seed that needs more holds than it has points at the microwave', () => {
    let seen = 0;
    for (let i = 0; i < 400 && seen === 0; i += 1) {
      const g = createGate(`m${i}`);
      const beats = g.events.reduce((sum, e) => sum + e.beats, 0);
      if (beats <= FEEL.gate.holds.value) continue;
      seen += 1;
      // Without the microwave the same seed fits the holds.
      const off = createGate(`m${i}`, true);
      expect(off.events.reduce((sum, e) => sum + e.beats, 0)).toBeLessThanOrEqual(FEEL.gate.holds.value);
    }
    expect(seen).toBe(1);
    expect(fill(UI.gate.tooMuch)).toMatch(/\bO\b/);
    expect(spoken('sys.askMicrowave').text).toMatch(/Press O/);
  });

  it('a seed replays the same run', () => {
    const a = playGate('same', createGateBot(), { dtS: 1 / 60 });
    const b = playGate('same', createGateBot(), { dtS: 1 / 60 });
    expect(a).toEqual(b);
  });
});

describe('bench: honesty and house words', () => {
  const strings = allStrings();

  it('6 nothing pairs 2.4 with a running claim; 2.6 is only a raw air rate', () => {
    const banned = /\b(running|session|ipv6|mb\/s|mbps|speed|throughput)\b/i;
    for (const s of strings) {
      if (s.includes('2.4') && !/in a game/i.test(s)) expect(s, s).not.toMatch(banned);
      if (s.includes('2.6')) expect(s, s).toMatch(/raw air rate/i);
    }
    for (const key of BENCH_KEYS) {
      const fact = BENCH[key];
      if (fact.confidence === 'measured') {
        expect(fact.measuredOn, key).toBe(BENCH_DAY);
        expect(fact.by, key).toBe('felix-bot');
        expect(fact.review, key).toBe(PENDING);
      }
    }
    expect(BENCH['fips24.rawAirMbps'].isThroughput).toBe(false);
    // The bench rate is what arrived end to end; it is never called a raw air rate.
    const rate = notebookRows('fips868').find((r) => r.key === 'fips868.rateMbps');
    expect(rate?.value).toBe('0.007 Mb/s');
    expect(claimOf('fips868')).toBe(BENCH['fips868.claim'].value);
    expect(claimOf('fips24')).toBe(BENCH['fips24.claim'].value);
    expect(claimOf('testBalloon')).toBe(BENCH['testBalloon.claim'].value);
    expect(CLAIM_ROWS.map((r) => claimOf(r.id))).toEqual(['running', 'not-yet', 'predicted']);
  });

  it('7 no bench string leaks the last week or uses banned words', () => {
    const banned = /submarine|rudi|ransom|global|worldwide|balloons|\bhops?\b|chain|week 6|\bW6\b|blockchain|crypto|next week/i;
    for (const s of strings) expect(s, s).not.toMatch(banned);
  });

  it('the crawl tags its running claim with where and how fast it was measured', () => {
    let s = run(atCrawl(), { type: 'send' }, 5);
    for (const text of [chipText(s), fill(UI.view.benchTag)]) {
      expect(text).toContain('lab bench');
      expect(text).toContain(String(BENCH['fips868.rateMbps'].value));
    }
    s = run(s, transferS(128 * KIB), { type: 'send' }, 5);
    expect(chipText(s)).toMatch(/^Deck .*lab bench/);
  });

  it('numbers the data holds are never spelled out in a line', () => {
    const spelled = /\b(zero|one|two|five|seven|fourteen|twenty|thirty|thirty-six|fifty|hundred)\b/i;
    const dataLines = ['L3', 'L4', 'L5', 'L6', 'L10', 'L14', 'L16', 'L19', 'feed.L19', 'sys.deckDone'] as const;
    // 'The Hundred' is the name of the gate, not a count.
    for (const id of dataLines) expect(LINES[id].text.replace('the Hundred', ''), id).not.toMatch(spelled);
    expect(UI.gate.certificate).not.toMatch(spelled);
    expect(VALUES.deckMin).toBe(Math.round(transferS(BENCH['fips868.httpSizesB'].value[1]) / 60));
    expect(spoken('L4').text).toContain(`${BENCH['fips868.rateMbps'].value * 1000} kilobits`);
  });

  it('waiting is never silent: every room gag of the crawl plays once', () => {
    expect(BANTER.menu.length).toBe(FEEL.banter.menu.value.length);
    expect(BANTER.deck.length).toBe(FEEL.banter.deck.value.length);
    let s = reduce(atCrawl(), { type: 'send' }).state;
    const heard: string[] = [];
    for (let t = 0; t < transferS(128 * KIB) + 1; t += 0.25) {
      const out = tick(s, 0.25);
      s = out.state;
      heard.push(...out.lines.map((l) => l.id));
    }
    for (const id of BANTER.menu) expect(heard.filter((h) => h === id)).toHaveLength(1);
    s = run(s, { type: 'send' }, 40, { type: 'chatLane', lane: 'island' });
    const deck: string[] = [];
    for (let t = 0; t < 40 && s.step === 'crawl'; t += 0.25) {
      const out = tick(s, 0.25);
      s = out.state;
      deck.push(...out.lines.map((l) => l.id));
    }
    expect(deck).toContain('wait.deck.3');
  });

  it('Franchovy praises typing only when the player typed', () => {
    let s = run(atCrawl(), { type: 'beanbag' }, FEEL.sshS.value + 1);
    expect(s.ssh).toBe('prompt');
    const lines = (st: BenchState, secs: number): string[] => {
      const ids: string[] = [];
      for (let t = 0; t < secs; t += 0.25) {
        const out = tick(st, 0.25);
        st = out.state;
        ids.push(...out.lines.map((l) => l.id));
      }
      return ids;
    };
    const auto = lines(s, FEEL.idleTypeS.value + 2);
    expect(auto).toContain('L15.auto');
    expect(auto).not.toContain('L15');
    for (const c of 'uptime') s = reduce(s, { type: 'key', char: c }).state;
    const typed = reduce(s, { type: 'enter' }).lines.map((l) => l.id);
    expect(typed).toContain('L15');
  });

  it('9 every line fits 90 characters', () => {
    for (const id of Object.keys(LINES) as (keyof typeof LINES)[]) {
      const text = spoken(id, { min: 59, pct: 99, packet: 100, by: 99, sent: 100, side: 'your own receiver trim' }).text;
      expect(text.length, `${id}: ${text}`).toBeLessThanOrEqual(90);
    }
  });
});

describe('bench: every path reaches the claim card', () => {
  it('8 random walks over every action and tick end at the card', () => {
    const rng = createRng('bench:walks');
    for (let walk = 0; walk < 300; walk += 1) {
      let s = createBench();
      for (let i = 0; i < 4000 && s.step !== 'done'; i += 1) {
        if (s.step === 'card' && rng.chance(0.4)) {
          const actions = actionsFor(s);
          s = reduce(s, rng.pick(actions)).state;
          continue;
        }
        let out;
        if (rng.chance(0.35)) out = tick(s, rng.range(0.2, 30));
        else {
          const actions = actionsFor(s);
          // The beanbag ends a walk early; keep it rare so the long paths get walked too.
          const pool = rng.chance(0.97) ? actions.filter((a) => a.type !== 'beanbag') : actions;
          out = reduce(s, rng.pick(pool));
        }
        s = out.state;
        // Every line the machine says is filled in.
        for (const line of out.lines) expect(line.text, line.id).not.toMatch(/\{\w+\}/);
      }
      expect(s.step, `walk ${walk}`).toBe('done');
      expect(CLAIM_ROWS.every((r) => s.card[r.id] === claimOf(r.id))).toBe(true);
    }
  });

  it('every shortcut on its own leads to the card', () => {
    // Shortcuts on: beanbag at the boards, Shadrach fills the card.
    const skipped = reduce(createBench(), { type: 'beanbag' }).state;
    expect(skipped.step).toBe('done');
    expect(skipped.filledBy).toBe('shadrach');
    // Every helper: BitBlitBoi plugs, the hands meet alone, sneakernet, uptime types itself,
    // Shadrach ships what is proven, two wrong stickers.
    let s = run(createBench(), { type: 'plug' }, FEEL.autoHandshakeS.value + 1, { type: 'ping' }, 6);
    expect(s.step).toBe('crawl');
    s = run(s, { type: 'sneakernet' }, FEEL.sneakernetS.value + 1);
    expect(s.footFile).toBe(true);
    s = run(s, FEEL.sshS.value + 1, FEEL.idleTypeS.value + 2, FEEL.idleTypeS.value + 2, FEEL.exitStampS.value + 0.5);
    expect(s.step).toBe('hundred');
    s = run(s, { type: 'certificate' }, { type: 'logOffer' }, { type: 'shipProven' });
    expect(s.step).toBe('card');
    s = run(s, { type: 'sticker', row: 'fips24', sticker: 'running' }, { type: 'sticker', row: 'testBalloon', sticker: 'running' });
    expect(s.step).toBe('done');
    expect(s.filledBy).toBe('shadrach');
    for (const k of ['plug', 'autoHands', 'sneakernet', 'autoType', 'certificate', 'logOffer', 'shipProven', 'shadrachCard']) {
      expect(s.shortcuts).toContain(k);
    }
  });

  it('the long way: mute, unmute, wait, type by hand and a wrong sticker', () => {
    let s = run(atCrawl(), { type: 'send' }, transferS(128 * KIB) + 1, { type: 'send' }, 40);
    expect(isDry(s)).toBe(true);
    s = run(s, { type: 'mute', n: minMutes() - 1 });
    expect(isDry(s)).toBe(true);
    s = run(s, { type: 'mute', n: minMutes() });
    expect(isDry(s)).toBe(false);
    s = run(s, { type: 'mute', n: 0 });
    expect(isDry(s)).toBe(true);
    s = run(s, { type: 'wait' });
    expect(s.waitS).toBeGreaterThan(0);
    s = run(s, (s.waitS ?? 0) + 0.3);
    expect(s.hourRolled).toBe(true);
    s = run(s, 33);
    expect(s.step).toBe('ssh');
    s = run(s, FEEL.sshS.value + 1);
    expect(s.ssh).toBe('prompt');
    for (const c of 'uptime') s = reduce(s, { type: 'key', char: c }).state;
    s = run(s, { type: 'enter' });
    for (const c of 'exit') s = reduce(s, { type: 'key', char: c }).state;
    s = run(s, { type: 'enter' });
    expect(s.ssh).toBe('done');
    expect(s.step).toBe('ssh');
    s = run(s, FEEL.exitStampS.value + 0.5, { type: 'gate' }, 90, { type: 'whiteboard' });
    expect(s.step).toBe('card');
    s = run(
      s,
      { type: 'sticker', row: 'fips868', sticker: 'not-yet' },
      { type: 'sticker', row: 'fips868', sticker: 'running' },
      { type: 'sticker', row: 'fips24', sticker: 'not-yet' },
      { type: 'sticker', row: 'testBalloon', sticker: 'predicted' },
    );
    expect(s.step).toBe('done');
    expect(s.filledBy).toBe('player');
  });
});

describe('bench: save', () => {
  it('9 round trip; garbage falls back', () => {
    let s = run(atCrawl(), { type: 'send' }, 30, { type: 'chatLane', lane: 'island' }, { type: 'mute', n: 3 });
    const back = parseBench(JSON.stringify(toSave(s)));
    expect(toSave(back)).toEqual(toSave(s));
    s = run(createBench(), { type: 'beanbag' });
    expect(toSave(parseBench(JSON.stringify(toSave(s))))).toEqual(toSave(s));
    for (const junk of [null, '', 'nope', '{', '[]', '{"v":2}', '{"v":1,"step":"moon","lanes":7,"muted":-4,"card":{"fips868":"maybe"}}']) {
      const parsed = parseBench(junk);
      expect(['antenna', 'crawl', 'ssh', 'hundred', 'card', 'done']).toContain(parsed.step);
      expect(parsed.muted).toBeGreaterThanOrEqual(0);
      expect(parsed.card.fips868).toBeNull();
    }
    expect(BENCH_KEY).toBe('secsim.bench.v1');
  });
});
