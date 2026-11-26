/**
 * The Hundred: the strict 2.4 GHz gate as a pure, seeded minigame (docs/FIPS-RADIO-MISSION.md,
 * section 5.4). One packet per beat; the needle is the sum of the sender's and the receiver's
 * frequency error and must stay in the green window. Packets up to the measured clean run
 * (bench.data.ts fips24.passed) never drift and never meet an event, so they always pass.
 */
import { BENCH } from '../mesh/bench.data';
import { createRng, type Rng } from '../util/random';
import { FEEL, GATE_EVENTS, type GateEventKind } from './feel.data';

const G = FEEL.gate;

/** Packets of the gate and of the clean run, from felix-bot's data. */
export const GATE_PACKETS = BENCH['fips24.gatePackets'].value;
export const FREE_PACKETS = BENCH['fips24.passed'].value;

/** Why a packet failed. */
export type GateCause = 'sender' | 'receiver' | GateEventKind;

/** Input of one frame: trims in -1..1 (keys give -1, 0 or 1), hold asks to skip this beat. */
export interface GateInput {
  sender: number;
  receiver: number;
  hold: boolean;
}

/** An interference event on the beat timeline. */
export interface GateEvent {
  kind: GateEventKind;
  /** First beat it hits. */
  beat: number;
  beats: number;
}

/** One arrow: its drift, the player's trim against it, and where the drift is heading. */
export interface Arrow {
  drift: number;
  trim: number;
  from: number;
  to: number;
}

/** End of a run. */
export interface GateOver {
  passed: boolean;
  /** Packets sent cleanly. */
  sent: number;
  /** The packet that failed, or null for a pass. */
  packet: number | null;
  cause: GateCause | null;
  /** How far the needle was out of the window, units; 0 for events. */
  outBy: number;
}

/** State of one run. */
export interface GateState {
  seed: string;
  /** Beats begun, holds included; the current beat has this index. */
  beat: number;
  /** Seconds into the current beat. */
  t: number;
  sent: number;
  holdsLeft: number;
  /** The current beat is held. */
  holding: boolean;
  sender: Arrow;
  receiver: Arrow;
  events: GateEvent[];
  microwaveOff: boolean;
  over: GateOver | null;
}

/** Seconds of a drift ramp at the start of a beat. */
const RAMP_S = 0.3;

/** A fresh run with its events placed by the seed. */
export function createGate(seed: string, microwaveOff = false): GateState {
  const rng = createRng(`gate:${seed}`);
  const kinds: GateEventKind[] = [microwaveOff ? 'wifi' : 'microwave'];
  const extras: GateEventKind[] = ['cat', 'speaker', 'lgtm'];
  const count = 1 + rng.int(G.extraEvents.value);
  for (let i = 0; i < count && extras.length > 0; i += 1) {
    kinds.push(extras.splice(rng.int(extras.length), 1)[0]);
  }
  const events: GateEvent[] = [];
  for (const kind of kinds) {
    const beats = GATE_EVENTS[kind].beats;
    for (let tries = 0; tries < 40; tries += 1) {
      const beat = G.eventFrom.value + rng.int(G.eventTo.value - G.eventFrom.value);
      const clear = events.every((e) => beat + beats + 2 < e.beat || e.beat + e.beats + 2 < beat);
      if (clear) {
        events.push({ kind, beat, beats });
        break;
      }
    }
  }
  events.sort((a, b) => a.beat - b.beat);
  const arrow = (): Arrow => ({ drift: 0, trim: 0, from: 0, to: 0 });
  return {
    seed,
    beat: 0,
    t: 0,
    sent: 0,
    holdsLeft: G.holds.value,
    holding: false,
    sender: arrow(),
    receiver: arrow(),
    events,
    microwaveOff,
    over: null,
  };
}

/** The needle: both errors add up, neither is spared. */
export function needle(state: GateState): number {
  return state.sender.drift - state.sender.trim + (state.receiver.drift - state.receiver.trim);
}

/** The event hitting this beat, if any. */
export function eventAt(state: GateState, beat: number): GateEvent | null {
  return state.events.find((e) => beat >= e.beat && beat < e.beat + e.beats) ?? null;
}

/** The event whose warning shows now: hitting now, or within warnS. */
export function warningNow(state: GateState): GateEvent | null {
  const now = state.beat * G.beatS.value + state.t;
  return (
    state.events.find((e) => {
      const start = e.beat * G.beatS.value;
      const end = (e.beat + e.beats) * G.beatS.value;
      return now >= start - G.warnS.value && now < end;
    }) ?? null
  );
}

function startBeat(state: GateState, rng: Rng): void {
  state.t = 0;
  state.holding = false;
  const warm = state.sent - FREE_PACKETS;
  for (const arrow of [state.sender, state.receiver]) {
    arrow.from = arrow.drift;
    arrow.to = arrow.drift;
    if (warm >= 0) {
      const step = G.stepBaseU.value + G.stepGrowU.value * warm;
      arrow.to = arrow.drift + step * (2 * rng.next() - 1);
    }
  }
  // LGTM "optimises" the receiver trim the moment his beat begins.
  const hit = eventAt(state, state.beat);
  if (hit?.kind === 'lgtm' && hit.beat === state.beat) {
    state.receiver.trim += (rng.next() < 0.5 ? -1 : 1) * G.lgtmJumpU.value;
  }
}

function finishBeat(state: GateState): void {
  if (state.holding) return;
  const packet = state.sent + 1;
  const hit = eventAt(state, state.beat);
  if (hit) {
    state.over = { passed: false, sent: state.sent, packet, cause: hit.kind, outBy: 0 };
    return;
  }
  const n = needle(state);
  const window = G.windowU.value;
  if (Math.abs(n) > window) {
    const errS = state.sender.drift - state.sender.trim;
    const errR = state.receiver.drift - state.receiver.trim;
    // The arrow that pushed the needle out further gets the blame.
    const cause: GateCause = Math.sign(errS) === Math.sign(n) && Math.abs(errS) >= Math.abs(errR) ? 'sender' : 'receiver';
    state.over = { passed: false, sent: state.sent, packet, cause, outBy: Math.max(Math.ceil(Math.abs(n) - window), 1) };
    return;
  }
  state.sent = packet;
  if (state.sent >= GATE_PACKETS) {
    state.over = { passed: true, sent: state.sent, packet: null, cause: null, outBy: 0 };
  }
}

/**
 * Advance the run by dtS seconds. Pure apart from the caller's rng, which must be the same
 * stream for the whole run (createRng(`drift:${seed}`)) to replay a seed.
 */
export function stepGate(state: GateState, input: GateInput, dtS: number, rng: Rng): GateState {
  const next: GateState = {
    ...state,
    sender: { ...state.sender },
    receiver: { ...state.receiver },
  };
  if (next.over) return next;
  let left = Math.max(dtS, 0);
  const beatS = G.beatS.value;
  if (next.beat === 0 && next.t === 0) startBeat(next, rng);
  while (left > 0 && !next.over) {
    const step = Math.min(left, beatS - next.t, 1 / 60);
    left -= step;
    if (input.hold && !next.holding && next.holdsLeft > 0) {
      next.holding = true;
      next.holdsLeft -= 1;
    }
    const rate = G.trimRateU.value * step;
    next.sender.trim += clamp(input.sender, -1, 1) * rate;
    next.receiver.trim += clamp(input.receiver, -1, 1) * rate;
    next.t += step;
    const share = Math.min(next.t / RAMP_S, 1);
    for (const arrow of [next.sender, next.receiver]) arrow.drift = arrow.from + (arrow.to - arrow.from) * share;
    if (next.t >= beatS - 1e-9) {
      finishBeat(next);
      if (next.over) break;
      next.beat += 1;
      startBeat(next, rng);
    }
  }
  return next;
}

function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : 0;
}

/** The drift stream of a seed; one per run. */
export function gateRng(seed: string): Rng {
  return createRng(`drift:${seed}`);
}

/**
 * The fairness bot of the tests: it sees the arrows reactionS late, trims perfectly towards
 * what it saw and holds every beat an event warning covers, while holds last.
 */
export function createGateBot(reactionS: number = G.botReactionS.value): (state: GateState, dtS: number) => GateInput {
  const seen: { at: number; s: number; r: number }[] = [];
  let clock = 0;
  return (state, dtS) => {
    clock += dtS;
    seen.push({ at: clock, s: state.sender.drift, r: state.receiver.drift });
    while (seen.length > 1 && seen[1].at <= clock - reactionS) seen.shift();
    const view = seen[0];
    const rate = Math.max(G.trimRateU.value * dtS, 1e-9);
    const sees = clock >= reactionS;
    return {
      sender: sees ? clamp((view.s - state.sender.trim) / rate, -1, 1) : 0,
      receiver: sees ? clamp((view.r - state.receiver.trim) / rate, -1, 1) : 0,
      // Every event is warned at least warnS ahead, far longer than the reaction.
      hold: eventAt(state, state.beat) !== null,
    };
  };
}

/** Play a whole run with an input function; returns the end. For tests and the debug API. */
export function playGate(
  seed: string,
  player: (state: GateState, dtS: number) => GateInput,
  options: { dtS?: number; microwaveOff?: boolean } = {},
): GateOver {
  const dt = options.dtS ?? 1 / 60;
  const rng = gateRng(seed);
  let state = createGate(seed, options.microwaveOff ?? false);
  for (let i = 0; i < 200000 && !state.over; i += 1) state = stepGate(state, player(state, dt), dt, rng);
  return state.over ?? { passed: false, sent: state.sent, packet: state.sent + 1, cause: 'sender', outBy: 0 };
}

/** Idle input: no trim, no hold. */
export const IDLE: GateInput = { sender: 0, receiver: 0, hold: false };
