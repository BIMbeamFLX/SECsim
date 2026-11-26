/**
 * THE DELIVERY RUN: a timed antenna delivery that keeps the player moving instead of stopping
 * them at a menu. The GTA shape, not the GTA crime: a scooter, a stack of antennas on the
 * trailer, a clock, and a map marker that keeps moving because the customer keeps moving.
 *
 * Why this and not another puzzle. Every existing game in SECsim stops the world: table tennis
 * opens an overlay, the intro minigames run on rails inside a shot. A filler that stops the
 * world costs flow, and flow is the thing that is short. So this one is played with the controls
 * the player already has, over the world that is already there, and it ends when the last
 * antenna is planted or the clock runs out. There is no failure screen: a late delivery pays
 * less and the customer says something about it, and the player is already riding again.
 *
 * Pure rules, no DOM, no clock, no Math.random: dt in, seeded rng, plain inputs. A run replays
 * identically from the same seed and the same inputs, which is what makes it testable.
 */
import type { Rng } from '../util/random';

/** How a run ended. 'delivered' is the good one; the others still pay something. */
export type RunEnd = 'delivered' | 'late' | 'dropped' | 'abandoned';

/** A customer: where they wait, how long they tolerate, what they pay. */
export interface Customer {
  readonly id: string;
  /** Distance from the start point along the route, metres. */
  readonly atM: number;
  /** Seconds after the run starts at which they stop waiting. */
  readonly patienceS: number;
  /** Pay for an on-time delivery, in the game's money unit. */
  readonly pay: number;
  /** A line the player hears when they arrive, keyed into the dialogue data. */
  readonly lineKey: string;
}

/** One delivery job: an ordered list of customers reachable within the clock. */
export interface DeliveryJob {
  readonly id: string;
  /** Total seconds on the clock from the first push-off. */
  readonly clockS: number;
  /** Top speed of the vehicle, m/s. */
  readonly topSpeedMps: number;
  /** Metres per second the vehicle loses when the player brakes or turns hard. */
  readonly gripMps: number;
  readonly customers: readonly Customer[];
}

/** What the run needs to know about the ground under the player, from the world. */
export interface RunGround {
  /** Height of the ground at a route distance, metres. Steep ground slows the rider. */
  heightAt(distanceM: number): number;
}

/** Inputs the run takes, folded to one per frame by the caller. */
export interface RunInput {
  /** Throttle 0..1 and brake 0..1. */
  readonly throttle: number;
  readonly brake: number;
  /** Steering -1..1, positive right. Only matters for the wobble, not the route distance. */
  readonly steer: number;
  /** Space: hop off briefly. Keeps the bike but stops the clock for a moment. */
  readonly hop: boolean;
  /** E: plant the antenna at the customer in reach. */
  readonly plant: boolean;
}

/** Per-customer progress inside a run. */
export interface CustomerState {
  readonly id: string;
  /** Delivered on time. */
  done: boolean;
  /** Seconds late; 0 when on time. */
  lateByS: number;
  /** Paid, after the late deduction. */
  paid: number;
}

/** State of one delivery run. */
export interface RunState {
  /** Seconds since push-off. */
  t: number;
  /** Distance along the route, metres. */
  s: number;
  /** Current speed, m/s. */
  v: number;
  /** What the player is carrying. */
  load: number;
  customers: CustomerState[];
  /** Seconds the run has been stopped by a hop, for the "you can breathe" beat. */
  hopS: number;
  /** Set once the run is over. */
  end: RunEnd | null;
  /** Total paid. */
  paidTotal: number;
  /** Events in order, for the view and the sound. */
  events: RunEvent[];
}

/** Something that happened, for the view. */
export type RunEvent =
  | { at: number; kind: 'push-off' }
  | { at: number; kind: 'arrive'; customer: string }
  | { at: number; kind: 'plant'; customer: string; load: number }
  | { at: number; kind: 'late'; customer: string; lateByS: number }
  | { at: number; kind: 'missed'; customer: string }
  | { at: number; kind: 'drop' }
  | { at: number; kind: 'hop' }
  | { at: number; kind: 'end'; end: RunEnd; paid: number };

/** Top speed on the flat, m/s, and how much a 10 % grade takes off it. */
export const GRADE_LOSS_PER_TENTH = 0.35;

/** How close the rider must be to a customer to hand over, along the route, metres. */
export const REACH_M = 25;

/** Fraction of the pay kept when a delivery is late, by lateness in seconds. */
export function latePayFactor(lateByS: number): number {
  if (lateByS <= 0) return 1;
  // Half pay at 30 s late, nothing at 90 s: late is a discount, not a punishment.
  return Math.max(0, 1 - lateByS / 90);
}

/** Pay for one customer, rounded to the money unit. */
export function payFor(customer: Customer, lateByS: number): number {
  return Math.round(customer.pay * latePayFactor(lateByS));
}

/** Seconds left on the clock, given the distance still to ride. */
export function clockLeftS(state: RunState, job: DeliveryJob): number {
  return job.clockS - state.t;
}

/**
 * The undelivered customer the rider is standing at right now, or null.
 *
 * Deliberately not "the next one in the list": a route that forces order turns one missed stop
 * into a dead run. Whoever the player stands at is the one they can serve, which is also how a
 * real delivery works.
 */
export function customerInReach(state: RunState, job: DeliveryJob): Customer | null {
  let best: Customer | null = null;
  let bestGap = Infinity;
  for (let i = 0; i < job.customers.length; i += 1) {
    if (state.customers[i].done) continue;
    const gap = state.s - job.customers[i].atM;
    if (gap < 0) continue;
    if (gap < bestGap) {
      bestGap = gap;
      best = job.customers[i];
    }
  }
  // Reaching a customer means being near them, not being anywhere past them.
  return bestGap <= REACH_M ? best : null;
}

/** Undelivered customer furthest behind the rider, for the marker. */
export function nextCustomer(state: RunState, job: DeliveryJob): Customer | null {
  for (let i = 0; i < job.customers.length; i += 1) {
    if (!state.customers[i].done) return job.customers[i];
  }
  return null;
}

/** Start a run. The rng is used for the traffic wobble only, never for the route. */
export function startRun(job: DeliveryJob, load: number): RunState {
  return {
    t: 0,
    s: 0,
    v: 0,
    load,
    customers: job.customers.map((c) => ({ id: c.id, done: false, lateByS: 0, paid: 0 })),
    hopS: 0,
    end: null,
    paidTotal: 0,
    events: [{ at: 0, kind: 'push-off' }],
  };
}

/**
 * Advance one frame. Speed follows the throttle against the grade; arriving at a customer stops
 * the clock for that beat so the player can plant without losing time for the animation.
 */
export function stepRun(
  state: RunState,
  job: DeliveryJob,
  input: RunInput,
  dt: number,
  ground: RunGround,
  rng: Rng,
): RunState {
  if (state.end !== null) return state;
  state.t += dt;

  if (input.hop && state.hopS <= 0) {
    state.hopS = 0.4;
    state.events.push({ at: state.t, kind: 'hop' });
  }
  state.hopS = Math.max(0, state.hopS - dt);

  // A hop is the only thing that stops the ride: the clock keeps running, the bike does not.
  if (state.hopS > 0) return state;

  const grade = (ground.heightAt(state.s + 10) - ground.heightAt(state.s)) / 10;
  const loss = Math.max(0, grade) * 10 * GRADE_LOSS_PER_TENTH;
  const target = Math.max(0, job.topSpeedMps * input.throttle - loss);
  const grip = input.brake > 0 ? job.gripMps : job.gripMps * 0.4;
  const wobble = (rng.next() - 0.5) * 0.2 * Math.abs(input.steer);
  state.v = Math.max(0, Math.min(job.topSpeedMps, state.v + (target - state.v) * Math.min(1, dt * grip) + wobble));
  state.s += state.v * dt;

  // Handing over: whoever the rider is standing at, not whoever is next in the list.
  const here = customerInReach(state, job);
  if (here !== null && input.plant) {
    const idx = job.customers.indexOf(here);
    const cs = state.customers[idx];
    if (!cs.done) {
      const lateByS = Math.max(0, state.t - here.patienceS);
      cs.lateByS = lateByS;
      cs.paid = payFor(here, lateByS);
      cs.done = true;
      state.load = Math.max(0, state.load - 1);
      state.paidTotal += cs.paid;
      state.events.push({ at: state.t, kind: 'arrive', customer: here.id });
      state.events.push({ at: state.t, kind: 'plant', customer: here.id, load: state.load });
      if (lateByS > 0) state.events.push({ at: state.t, kind: 'late', customer: here.id, lateByS });
    }
  }

  const all = state.customers.every((cs) => cs.done);
  if (all) {
    state.end = 'delivered';
    state.events.push({ at: state.t, kind: 'end', end: 'delivered', paid: state.paidTotal });
  } else if (state.t > job.clockS) {
    // Past the clock: everyone left is marked missed, and the run ends late rather than failed.
    for (let i = 0; i < job.customers.length; i += 1) {
      if (!state.customers[i].done) {
        state.events.push({ at: state.t, kind: 'missed', customer: job.customers[i].id });
      }
    }
    state.end = 'late';
    state.events.push({ at: state.t, kind: 'end', end: 'late', paid: state.paidTotal });
  }
  return state;
}

/** Abandon the run where it stands: the player got off and walked away. */
export function abandonRun(state: RunState): RunState {
  if (state.end !== null) return state;
  state.end = 'abandoned';
  state.events.push({ at: state.t, kind: 'end', end: 'abandoned', paid: state.paidTotal });
  return state;
}
