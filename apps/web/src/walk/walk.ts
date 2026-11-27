/**
 * Monday Walk state machine, no rendering (docs/ARRIVAL-V3.md V3-5). Phases: gigi (GM and the
 * rabbit), ride (promenade west with turn calls, banter, tourist gags, leash), tunnel (the
 * rabbit hole cut), done. The game feeds progress along the route and the lateral offset;
 * the machine returns what to say and where the rabbit waits. Never hard-blocks: a blocking
 * herd opens by itself after a timeout, so the Walk always reaches the tunnel.
 */
import {
  GIGI_BEAT,
  JOINS,
  LEASH,
  ROUTE_LENGTH_M,
  TOURIST_GAGS,
  TURN_CALLS,
  WALK_BANTER,
  type WalkLine,
} from './walk.data';

export type WalkPhase = 'gigi' | 'ride' | 'tunnel' | 'done';

export interface WalkState {
  phase: WalkPhase;
  /** Best progress so far along the route, metres. */
  bestM: number;
  nextCall: number;
  nextBanter: number;
  gagsDone: Set<string>;
  /** Id of the herd blocking the path, or null. */
  blockedBy: string | null;
  blockedS: number;
  leashCount: number;
  leashActive: boolean;
}

export interface WalkInput {
  /** Progress along the route, metres from the Lido rank. */
  alongM: number;
  /** Distance beside the promenade line, metres. */
  offsetM: number;
  /** Frame time, seconds. */
  dt: number;
  /** True on the frame the player rings the bell. */
  bell?: boolean;
}

export interface WalkOutput {
  lines: WalkLine[];
  /** Metres along the route where the rabbit sits. */
  rabbitAtM: number;
  /** Maximum progress the player may make (a blocking herd caps it). */
  capM: number;
  /** True on the frame the tunnel cut starts. */
  enterTunnel: boolean;
}

/** Seconds a blocking herd holds before the rabbit hops through by itself. */
export const HERD_TIMEOUT_S = 8;
/** Metres the rabbit runs ahead of the player. */
export const RABBIT_LEAD_M = 12;
/** Banter spacing along the route, metres. */
const BANTER_EVERY_M = 200;

export function createWalk(): WalkState {
  return {
    phase: 'gigi',
    bestM: 0,
    nextCall: 0,
    nextBanter: 0,
    gagsDone: new Set(),
    blockedBy: null,
    blockedS: 0,
    leashCount: 0,
    leashActive: false,
  };
}

/** Gigi's beat and the flatmates joining; moves the Walk to the ride. */
export function startRide(s: WalkState): WalkLine[] {
  if (s.phase !== 'gigi') return [];
  s.phase = 'ride';
  return [...GIGI_BEAT, ...JOINS];
}

/** Advance the Walk by one frame. */
export function stepWalk(s: WalkState, i: WalkInput): WalkOutput {
  const out: WalkOutput = { lines: [], rabbitAtM: 0, capM: ROUTE_LENGTH_M, enterTunnel: false };
  if (s.phase !== 'ride') {
    out.rabbitAtM = s.phase === 'gigi' ? 0 : ROUTE_LENGTH_M;
    return out;
  }

  if (s.blockedBy) {
    s.blockedS += i.dt;
    if (i.bell || s.blockedS >= HERD_TIMEOUT_S) {
      s.blockedBy = null;
      s.blockedS = 0;
    }
  }

  const gag = TOURIST_GAGS.find((g) => !s.gagsDone.has(g.id) && i.alongM >= g.atM);
  if (gag) {
    s.gagsDone.add(gag.id);
    out.lines.push(...gag.lines);
    if (gag.blocks) s.blockedBy = gag.id;
  }
  const herd = s.blockedBy ? TOURIST_GAGS.find((g) => g.id === s.blockedBy) : undefined;
  if (herd) out.capM = herd.atM;

  const along = Math.min(i.alongM, out.capM);
  s.bestM = Math.max(s.bestM, along);

  const call = TURN_CALLS[s.nextCall];
  if (call && along >= call.atM) {
    out.lines.push({ who: 'gigi', text: call.text });
    s.nextCall += 1;
  }

  const banterAt = (s.nextBanter + 1) * BANTER_EVERY_M - 100;
  const banter = WALK_BANTER[s.nextBanter];
  if (banter && along >= banterAt && !gag) {
    out.lines.push(...banter);
    s.nextBanter += 1;
  }

  const astray = i.offsetM > LEASH.strayM || s.bestM - along > LEASH.backM;
  if (astray && !s.leashActive) {
    out.lines.push({ who: 'rabbit', text: LEASH.lines[s.leashCount % LEASH.lines.length] ?? '' });
    s.leashCount += 1;
  }
  s.leashActive = astray;

  // The rabbit waits for a player who strays; otherwise it runs ahead.
  out.rabbitAtM = Math.min(out.capM, astray ? s.bestM : s.bestM + RABBIT_LEAD_M);

  if (along >= ROUTE_LENGTH_M) {
    s.phase = 'tunnel';
    out.enterTunnel = true;
    out.rabbitAtM = ROUTE_LENGTH_M;
  }
  return out;
}

/** The tunnel cut finished: the Câmara world takes over. */
export function finishTunnel(s: WalkState): void {
  if (s.phase === 'tunnel') s.phase = 'done';
}
