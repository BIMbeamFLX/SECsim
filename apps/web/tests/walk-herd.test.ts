import { describe, expect, it } from 'vitest';
import {
  createHerd,
  GAG_SLOTS,
  HERD,
  HERD_BACK_M,
  HERD_FRONT_M,
  HERD_SLOTS,
  type HerdOutput,
  type HerdState,
  herdBlock,
  stepHerd,
} from '../src/walk/herd';
import {
  HERD_AT_M,
  routeHeading,
  routeLocate,
  routePoint,
  SELFIE_AT_M,
  SUNBURN_AT_M,
  WALK_ROUTE_LENGTH_M,
} from '../src/walk/route';
import { HERD_TIMEOUT_S } from '../src/walk/walk';

const DT = 1 / 60;

/** Step the herd for a while with the player held at one progress; returns the last output. */
function hold(herd: HerdState, playerM: number, seconds: number): HerdOutput {
  let out = stepHerd(herd, DT, { playerM });
  for (let t = DT; t < seconds; t += DT) out = stepHerd(herd, DT, { playerM });
  return out;
}

/** A herd that stands and blocks, the player at its front. */
function blockingHerd(): HerdState {
  const herd = createHerd();
  stepHerd(herd, DT, { playerM: HERD.spawnM });
  return herd;
}

describe('cruise herd', () => {
  it('is twelve grey figures in a blob 6 m deep across the 5 m Passeio', () => {
    expect(HERD_SLOTS).toHaveLength(12);
    expect(new Set(HERD_SLOTS.map((s) => s.id)).size).toBe(12);
    for (const slot of HERD_SLOTS) {
      expect(Math.abs(slot.dAlongM)).toBeLessThanOrEqual(HERD.depthM / 2);
      expect(Math.abs(slot.sideM)).toBeLessThanOrEqual(2.5 - 0.5);
      expect(Math.abs(slot.partM)).toBeGreaterThanOrEqual(2.5);
      expect(Math.abs(slot.partM)).toBeLessThanOrEqual(3.5);
    }
    // One guide with a paddle and three selfie sticks; the front rows come first.
    expect(HERD_SLOTS.filter((s) => s.act === 'guide')).toHaveLength(1);
    expect(HERD_SLOTS.filter((s) => s.act === 'selfie')).toHaveLength(3);
    const front = HERD_SLOTS.slice(0, HERD.animated).map((s) => s.dAlongM);
    const back = HERD_SLOTS.slice(HERD.animated).map((s) => s.dAlongM);
    expect(Math.max(...front)).toBeLessThan(Math.min(...back));
    expect(HERD_FRONT_M).toBe(HERD_AT_M - 3);
    expect(HERD_BACK_M).toBe(HERD_AT_M + 3);
  });

  it('stands from 370 m and blocks at its front until the bell rings', () => {
    const herd = createHerd();
    const before = stepHerd(herd, DT, { playerM: 300 });
    expect(herd.phase).toBe('away');
    expect(before.figures).toHaveLength(0);
    expect(before.blocking).toBe(false);
    expect(before.capM).toBe(WALK_ROUTE_LENGTH_M);
    expect(before.holds).toHaveLength(0);

    const spawn = stepHerd(herd, DT, { playerM: HERD.spawnM });
    expect(spawn.events).toEqual(['spawn']);
    expect(spawn.blocking).toBe(true);
    expect(spawn.capM).toBe(HERD_FRONT_M);
    expect(spawn.figures).toHaveLength(12);
    expect(spawn.figures.filter((f) => f.animated)).toHaveLength(6);
    expect(spawn.figures.filter((f) => f.prop === 'paddle')).toHaveLength(1);
    const middle = routePoint(HERD_AT_M);
    expect(spawn.holds).toEqual([{ x: middle.x, z: middle.z, radiusM: HERD.holdRadiusM }]);
    // Too far for the prompt: a bell here rings for nothing.
    const far = stepHerd(herd, DT, { playerM: 400, bell: true });
    expect(far.canRing).toBe(false);
    expect(herd.phase).toBe('block');

    const near = stepHerd(herd, DT, { playerM: HERD_FRONT_M - 5 });
    expect(near.canRing).toBe(true);
    const bell = stepHerd(herd, DT, { playerM: HERD_FRONT_M - 5, bell: true });
    expect(bell.events).toEqual(['bell']);
    expect(herd.openedBy).toBe('bell');
    expect(bell.blocking).toBe(false);
    expect(bell.capM).toBe(WALK_ROUTE_LENGTH_M);
    expect(bell.span).toEqual({ fromM: HERD_FRONT_M, toM: HERD_BACK_M });
  });

  it('does not count the wait of a player who is far off the route', () => {
    const herd = blockingHerd();
    for (let t = 0; t < HERD_TIMEOUT_S + 2; t += DT) {
      stepHerd(herd, DT, { playerM: HERD_FRONT_M, offsetM: 20 });
    }
    expect(herd.phase).toBe('block');
    expect(stepHerd(herd, DT, { playerM: HERD_FRONT_M, offsetM: 20, bell: true }).canRing)
      .toBe(false);
  });

  it('opens by itself after 8 s at its front: never a hard block', () => {
    const herd = blockingHerd();
    hold(herd, HERD_FRONT_M - 1, HERD_TIMEOUT_S - 0.2);
    expect(herd.phase).toBe('block');
    const out = hold(herd, HERD_FRONT_M - 1, 0.3);
    expect(herd.phase).toBe('part');
    expect(herd.openedBy).toBe('timeout');
    expect(out.blocking).toBe(false);
    // A player who got round it opens it at once.
    const round = blockingHerd();
    const past = stepHerd(round, DT, { playerM: HERD_BACK_M + 1 });
    expect(past.events).toEqual(['timeout']);
  });

  it('parts to both sides, then turns to the path to stare or wave', () => {
    const herd = blockingHerd();
    stepHerd(herd, DT, { playerM: HERD_FRONT_M - 2, bell: true });
    const walking = hold(herd, HERD_FRONT_M - 2, HERD.partS / 2);
    expect(walking.figures.filter((f) => f.clip === 'walk')).toHaveLength(HERD.animated);
    const out = hold(herd, HERD_FRONT_M - 2, HERD.partS + HERD.turnS);
    expect(herd.phase).toBe('open');
    let left = 0;
    let right = 0;
    for (const [i, figure] of out.figures.entries()) {
      const slot = HERD_SLOTS[i];
      const fix = routeLocate(figure.x, figure.z, undefined, HERD_AT_M - 20, HERD_AT_M + 20);
      // A clear lane for the riders at 1.2 m and the rabbit between them.
      expect(fix.offsetM).toBeGreaterThan(2.5);
      expect(fix.offsetM).toBeCloseTo(Math.abs(slot.sideM + slot.partM), 1);
      if (slot.partM > 0) right += 1;
      else left += 1;
      // Facing the path: the way back to the route line.
      const on = routePoint(fix.alongM);
      const toPath = Math.atan2(on.x - figure.x, on.z - figure.z);
      expect(Math.cos(figure.yaw - toPath)).toBeGreaterThan(0.99);
      expect(figure.clip).toBe(slot.after === 'wave' ? 'wave' : 'idle');
    }
    expect(left).toBeGreaterThanOrEqual(5);
    expect(right).toBeGreaterThanOrEqual(5);
    // The herd stays until the riders are well past, then drops.
    expect(hold(herd, 500, 0.1).figures.length).toBeGreaterThanOrEqual(12);
    const gone = stepHerd(herd, DT, { playerM: HERD.dropM + 1 });
    expect(gone.events).toEqual(['gone']);
    expect(gone.holds).toHaveLength(0);
    expect(gone.span).toBeNull();
  });

  it('shows the selfie and sunburn gags near their spots, never blocking', () => {
    expect(GAG_SLOTS.filter((g) => g.atM === SELFIE_AT_M)).toHaveLength(2);
    expect(GAG_SLOTS.filter((g) => g.atM === SUNBURN_AT_M)).toHaveLength(1);
    const herd = createHerd();
    stepHerd(herd, DT, { playerM: HERD.spawnM });
    stepHerd(herd, DT, { playerM: HERD_FRONT_M - 2, bell: true });
    const selfie = stepHerd(herd, DT, { playerM: SELFIE_AT_M - 10 });
    expect(herd.phase).toBe('gone');
    expect(selfie.figures.map((f) => f.id).sort()).toEqual(['selfie-0', 'selfie-1']);
    expect(selfie.figures.some((f) => f.prop === 'selfie-stick')).toBe(true);
    expect(selfie.blocking).toBe(false);
    const sunburn = stepHerd(herd, DT, { playerM: SUNBURN_AT_M });
    expect(sunburn.figures.map((f) => f.id)).toEqual(['sunburn-0']);
    expect(stepHerd(herd, DT, { playerM: 800 }).figures).toHaveLength(0);
  });

  it('describes a 6 x 2 x 2 m block across the path on the ground at the front', () => {
    const solid = herdBlock(() => 26);
    expect(solid.half).toEqual([3, 1, 1]);
    expect(solid.centre[1]).toBe(27);
    const front = routePoint(HERD_FRONT_M);
    const centre = { x: solid.centre[0], z: solid.centre[2] };
    // Its front face stands at the herd's front, square to the path.
    expect(Math.hypot(centre.x - front.x, centre.z - front.z)).toBeCloseTo(1, 1);
    expect(Math.cos(solid.yaw - routeHeading(HERD_FRONT_M))).toBeGreaterThan(0.999);
  });
});
