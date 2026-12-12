import { describe, expect, it } from 'vitest';
import { beats, objectives } from '../src/objectives/week1/monday-walk.data';
import { LIDO_UI } from '../src/week1/monday/lido';
import { createHerd, HERD_FRONT_M, stepHerd } from '../src/walk/herd';
import { CUT_AT_M, HERD_AT_M, SELFIE_AT_M, SUNBURN_AT_M } from '../src/walk/route';
import { createWalk, finishTunnel, HERD_TIMEOUT_S, stepWalk } from '../src/walk/walk';
import {
  BANTER_AT_M,
  LEASH,
  TOURIST_GAGS,
  TURN_CALLS,
  WALK_BANTER,
  type WalkLine,
} from '../src/walk/walk.data';

/** A ride through: every line said in order, where each was said, the cut, the time taken. */
interface Ride {
  lines: WalkLine[];
  /** Progress at each line, metres. */
  saidAtM: number[];
  cutAtM: number | null;
  seconds: number;
}

/**
 * Ride the whole route at 10 m/s and 60 Hz with the herd's cap, ringing the bell as soon as it
 * can be rung if `bell`.
 */
function rideThrough(bell = false): Ride {
  const walk = createWalk();
  const herd = createHerd();
  const ride: Ride = { lines: [], saidAtM: [], cutAtM: null, seconds: 0 };
  let playerM = 0;
  let canRing = false;
  for (let frame = 0; frame < 60 * 400; frame += 1) {
    const dt = 1 / 60;
    ride.seconds += dt;
    const herdOut = stepHerd(herd, dt, { playerM, bell: bell && canRing });
    canRing = herdOut.canRing;
    playerM = Math.min(playerM + 10 * dt, herdOut.capM);
    const out = stepWalk(walk, { alongM: playerM, offsetM: 0, capM: herdOut.capM });
    ride.lines.push(...out.lines);
    ride.saidAtM.push(...out.lines.map(() => out.alongM));
    if (out.enterTunnel) {
      ride.cutAtM = out.alongM;
      return ride;
    }
  }
  return ride;
}

describe('Monday Walk', () => {
  it('hands the Walk over at the cowork door without a word from Gigi', () => {
    const lido = beats.find((beat) => beat.id === 'lido');
    expect(lido).toBeDefined();
    const steps = lido?.steps ?? [];
    expect(steps.some((step) => step.speaker?.toUpperCase() === 'GIGI')).toBe(false);
    // A stage direction names the rabbit; the beat ends on the cut to the Lido.
    expect(steps.some((step) => step.speaker === '' && /white rabbit/i.test(step.text ?? ''))).toBe(
      true,
    );
    expect(steps[steps.length - 1]?.action).toBe('lido-cut');
    expect(beats.find((beat) => beat.id === 'camara')?.steps[0]?.action).toBe('camara-cut');
    // The door, the row, the ride: each ends on its beat; the barbecue's smoke comes next.
    expect(objectives.map((def) => [def.id, def.beat, def.next])).toEqual([
      ['to-lido', 'lido', 'rent-kick'],
      ['rent-kick', 'kick', 'follow-rabbit'],
      ['follow-rabbit', 'camara', 'follow-smoke'],
    ]);
    expect(objectives.find((def) => def.id === 'follow-rabbit')?.text).toBe(LIDO_UI.chip);
  });

  it('always reaches the rabbit hole: the herd opens by itself, the cut starts at 981 m', () => {
    const ride = rideThrough();
    expect(ride.cutAtM).not.toBeNull();
    expect(ride.cutAtM ?? 0).toBeGreaterThanOrEqual(CUT_AT_M);
    expect(ride.cutAtM ?? 0).toBeLessThan(CUT_AT_M + 1);
  });

  it('hears the herd before it holds the ride, and the bell saves its wait', () => {
    const waited = rideThrough();
    const herd = TOURIST_GAGS.find((gag) => gag.blocks);
    const heard = waited.lines.findIndex((line) => line.text === herd?.lines[0].text);
    // Its guide's call comes before the player stops at its front, not after.
    expect(waited.saidAtM[heard]).toBeLessThan(HERD_FRONT_M);
    expect(waited.saidAtM[heard]).toBeGreaterThanOrEqual(HERD_AT_M - (herd?.heardM ?? 0));
    const rang = rideThrough(true);
    expect(rang.cutAtM ?? 0).toBeGreaterThanOrEqual(CUT_AT_M);
    // Ringing at the front takes no wait; without it the herd stands its 8 s.
    expect(waited.seconds - rang.seconds).toBeGreaterThan(HERD_TIMEOUT_S - 2);
    expect(rang.seconds).toBeLessThan(CUT_AT_M / 10 + 2);
  });

  it('says every call, banter and gag once, in route order, and never as Gigi', () => {
    const { lines } = rideThrough();
    const texts = lines.map((line) => line.text);
    for (const call of TURN_CALLS) expect(texts.filter((t) => t === call.text)).toHaveLength(1);
    for (const exchange of WALK_BANTER) {
      for (const line of exchange) expect(texts.filter((t) => t === line.text)).toHaveLength(1);
    }
    for (const gag of TOURIST_GAGS) expect(texts).toContain(gag.lines[0].text);
    expect(lines.every((line) => (line.who as string) !== 'gigi')).toBe(true);
    // Shadrach, who rides along, calls the turns.
    const calls = lines.filter((line) => TURN_CALLS.some((call) => call.text === line.text));
    expect(calls.every((line) => line.who === 'shadrach')).toBe(true);
  });

  it('puts the gags where the route fits them and keeps the banter off the herd', () => {
    expect(TOURIST_GAGS.map((gag) => gag.atM)).toEqual([HERD_AT_M, SELFIE_AT_M, SUNBURN_AT_M]);
    expect(TOURIST_GAGS.find((gag) => gag.blocks)?.atM).toBe(HERD_AT_M);
    expect(HERD_FRONT_M).toBeLessThan(HERD_AT_M);
    expect(BANTER_AT_M).toHaveLength(WALK_BANTER.length);
    for (const atM of BANTER_AT_M) {
      expect(TOURIST_GAGS.every((gag) => Math.abs(gag.atM - atM) >= 60)).toBe(true);
      expect(atM).toBeLessThan(CUT_AT_M);
    }
  });

  it('plays a leash line once when the player turns back, and the rabbit waits', () => {
    const s = createWalk();
    stepWalk(s, { alongM: 200, offsetM: 0 });
    const back = stepWalk(s, { alongM: 150, offsetM: 0 });
    expect(back.astray).toBe(true);
    expect(back.lines).toContainEqual({ who: LEASH.by, text: LEASH.lines[0] });
    const again = stepWalk(s, { alongM: 140, offsetM: 0 });
    expect(again.lines.some((line) => LEASH.lines.some((text) => text === line.text))).toBe(false);
    const wide = stepWalk(s, { alongM: 205, offsetM: LEASH.strayM + 1 });
    expect(wide.astray).toBe(true);
  });

  it('resumes mid-route without repeating what lies behind', () => {
    const s = createWalk(500);
    const out = stepWalk(s, { alongM: 500, offsetM: 0 });
    expect(out.lines.map((line) => line.text)).not.toContain(TURN_CALLS[0].text);
    expect(out.lines.map((line) => line.text)).not.toContain(TOURIST_GAGS[0].lines[0].text);
    expect(s.bestM).toBe(500);
  });

  it('ends once the tunnel cut is done', () => {
    const s = createWalk(CUT_AT_M - 1);
    expect(stepWalk(s, { alongM: CUT_AT_M, offsetM: 0 }).enterTunnel).toBe(true);
    expect(stepWalk(s, { alongM: CUT_AT_M + 2, offsetM: 0 }).enterTunnel).toBe(false);
    finishTunnel(s);
    expect(s.phase).toBe('done');
  });
});
