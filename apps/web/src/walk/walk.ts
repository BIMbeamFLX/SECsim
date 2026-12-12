/**
 * The Monday Walk's ride, no rendering (docs/ARRIVAL-V3.md V3-5, W1-DEMO-SPEC row 10). Phases:
 * ride (west along WALK_ROUTE with the turn calls, the banter, the tourist gags and the leash),
 * tunnel (the cut into the rabbit hole at CUT_AT_M), done. The game feeds the player's progress
 * along the route, the distance beside it and the herd's cap (herd.ts); the machine returns what
 * the cohort says, whether the player strays, and when the cut starts. It never blocks: the herd
 * opens by itself, so the Walk always reaches the rabbit hole.
 */
import { CUT_AT_M, WALK_ROUTE_LENGTH_M } from './route';
import {
  BANTER_AT_M,
  LEASH,
  TOURIST_GAGS,
  TURN_CALLS,
  WALK_BANTER,
  type WalkLine,
} from './walk.data';

export type WalkPhase = 'ride' | 'tunnel' | 'done';

export interface WalkState {
  phase: WalkPhase;
  /** Best progress so far along the route, metres. */
  bestM: number;
  nextCall: number;
  nextBanter: number;
  gagsDone: Set<string>;
  leashCount: number;
  leashActive: boolean;
}

export interface WalkInput {
  /** Progress along the route, metres from the Lido gate. */
  alongM: number;
  /** Distance beside the route line, metres. */
  offsetM: number;
  /** Progress is held here: a blocking herd's front (herd.ts); default the route's end. */
  capM?: number;
}

export interface WalkOutput {
  lines: WalkLine[];
  /** Progress counted this frame: alongM held at the cap, metres. */
  alongM: number;
  /** True while the player turns back or leaves the route; the rabbit waits. */
  astray: boolean;
  /** True on the frame the tunnel cut starts. */
  enterTunnel: boolean;
}

/** Seconds a blocking herd holds before it opens by itself (herd.ts). */
export const HERD_TIMEOUT_S = 8;
/** Metres the rabbit runs ahead of the player (rabbit.ts). */
export const RABBIT_LEAD_M = 12;

/** A ride from the Lido gate, or from fromM after a reload. */
export function createWalk(fromM = 0): WalkState {
  const startM = Math.min(Math.max(fromM, 0), WALK_ROUTE_LENGTH_M);
  return {
    phase: 'ride',
    bestM: startM,
    // A resumed ride does not repeat what lies behind it.
    nextCall: TURN_CALLS.filter((call) => call.atM < startM - 1).length,
    nextBanter: BANTER_AT_M.filter((atM) => atM < startM - 1).length,
    gagsDone: new Set(
      TOURIST_GAGS.filter((gag) => gag.atM - (gag.heardM ?? 0) < startM - 1).map((gag) => gag.id),
    ),
    leashCount: 0,
    leashActive: false,
  };
}

/** Advance the Walk by one frame. */
export function stepWalk(s: WalkState, i: WalkInput): WalkOutput {
  const capM = i.capM ?? WALK_ROUTE_LENGTH_M;
  const along = Math.min(i.alongM, capM);
  const out: WalkOutput = { lines: [], alongM: along, astray: false, enterTunnel: false };
  if (s.phase !== 'ride') return out;
  s.bestM = Math.max(s.bestM, along);

  const gag = TOURIST_GAGS.find(
    (g) => !s.gagsDone.has(g.id) && along >= g.atM - (g.heardM ?? 0),
  );
  if (gag) {
    s.gagsDone.add(gag.id);
    out.lines.push(...gag.lines);
  }

  const call = TURN_CALLS[s.nextCall];
  if (call && along >= call.atM) {
    out.lines.push({ who: 'shadrach', text: call.text });
    s.nextCall += 1;
  }

  const banterAt = BANTER_AT_M[s.nextBanter];
  const banter = WALK_BANTER[s.nextBanter];
  if (banter && banterAt !== undefined && along >= banterAt && !gag) {
    out.lines.push(...banter);
    s.nextBanter += 1;
  }

  out.astray = i.offsetM > LEASH.strayM || s.bestM - along > LEASH.backM;
  if (out.astray && !s.leashActive) {
    out.lines.push({ who: LEASH.by, text: LEASH.lines[s.leashCount % LEASH.lines.length] });
    s.leashCount += 1;
  }
  s.leashActive = out.astray;

  if (along >= CUT_AT_M) {
    s.phase = 'tunnel';
    out.enterTunnel = true;
  }
  return out;
}

/** The tunnel cut finished: the Câmara stage takes over. */
export function finishTunnel(s: WalkState): void {
  if (s.phase === 'tunnel') s.phase = 'done';
}
