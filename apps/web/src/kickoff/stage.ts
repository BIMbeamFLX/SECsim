/**
 * The staging of Gigi's week 1 kick-off (docs/WEEK-PLAN.md 1.1, docs/talks/kickoff.md) in the
 * cowork courtyard, by the annex wall: Gigi at KICKOFF_STAGE at the head of the aisle between the
 * long tables, the Demo Day screen behind him; the cohort seated on KICKOFF_SEATS
 * (npc/seats.data.ts; Felix, 2026-12-09: the cohort sits), every head turned to him; Jin and Pablo
 * standing as hosts at the west heads of the tables, facing him. The week 1 hub (week1/index.ts)
 * sets the courtyard up on the way in. A direct load of the talk starts with everyone seated.
 * The next step releases the cast. The aisle between the tables stays free, so the player walks in from its
 * east end to Gigi; every place stays out of the lock-in strip along the annex wall.
 *
 * Release rule: off releases only the figures this staging placed, and only while they are
 * still where it put them, shown: a standing figure at its place, a seated one on its seat. It
 * stands every figure it seated up (NpcSystem.stand), then puts each back where it stood before.
 * A figure another part has moved, seated elsewhere or hidden since stays with that part.
 */
import type { SeatArrival } from '../npc/seatArrival';
import { KICKOFF_SEATS } from '../npc/seats.data';
import type { Seat } from '../npc/sit';
import { KICKOFF_STAGE } from '../talks/gigi.data';

/** One NPC as the staging reads it; NpcSystem.list() gives these fields and more. */
export interface StageNpc {
  id: string;
  x: number;
  z: number;
  visible: boolean;
  /** Rest facing, radians, 0 looks +z. */
  facing?: number;
  /** Id of the seat the figure takes, or null; while seated, x, z and facing are the seat's. */
  seat?: string | null;
}

/** The NPC control the staging needs; the game's NpcSystem fits it. */
export interface StageNpcs {
  list(): readonly StageNpc[];
  /** To the nearest free ground at (x, z), resting towards facing; false if it cannot. */
  moveTo(id: string, x: number, z: number, facing?: number): boolean;
  setHidden(id: string, hidden: boolean): boolean;
  /** Seat a figure on a seat; false if it cannot. */
  sit(id: string, seat: Seat, arrival?: SeatArrival): boolean;
  /** Stand a seated figure up at its seat's stand spot; false if it is not seated. */
  stand(id: string): boolean;
}

/** One place of the staging: an NPC id, a ground point and the facing there. */
export interface KickoffPlace {
  id: string;
  x: number;
  z: number;
  /** Radians, 0 looks +z. */
  facing: number;
}

/** A place whose figure faces Gigi's spot. */
const facingGigi = (id: string, x: number, z: number): KickoffPlace => ({
  id,
  x,
  z,
  facing: Math.atan2(KICKOFF_STAGE.x - x, KICKOFF_STAGE.z - z),
});

/**
 * The places of the figures who stand, Gigi first. The long tables span x 152 to 160 at z 734.6
 * and 738.6, each with its benches in a solid from z -1.0 to +1.0 (landmarks.ts siteSolids); Jin
 * and Pablo stand at their west heads, beside the screen. The cohort sits on KICKOFF_SEATS.
 */
export const KICKOFF_PLACES: readonly KickoffPlace[] = [
  { id: 'gigi', x: KICKOFF_STAGE.x, z: KICKOFF_STAGE.z, facing: KICKOFF_STAGE.facing },
  facingGigi('jin', 151.5, 734.6),
  facingGigi('pablo', 151.5, 738.6),
];

/** The aisle is about two metres wide. Approach along its south edge, with the
 * furthest seat first. The other table is already occupied when the player arrives. */
const doorway = { trigger: { x: 159.25, z: 740 }, rangeM: 8.1 };
const aisle = KICKOFF_SEATS.bitblitboi.stand.z;
const ARRIVALS: Readonly<Record<string, SeatArrival>> = {
  secrab: { ...doorway, from: { x: 154.8, z: aisle }, speed: 0.72, delayS: 0.64 },
  mapsky: { ...doorway, from: { x: 159, z: aisle }, speed: 1.39, delayS: 0.05 },
  bitblitboi: { ...doorway, from: { x: 160.45, z: aisle }, speed: 1.44, delayS: 0.28 },
  shadrach: { ...doorway, from: { x: 161.9, z: aisle }, speed: 1.35, delayS: 0.52 },
  brainorb: { ...doorway, from: { x: 154.6, z: 731.6 }, speed: 1.26, delayS: 0.95 },
};

/** A standing figure counts as still held within this distance of its place, metres. */
const HOLD_M = 0.05;

/** A figure the staging placed or seated. */
interface Hold {
  /** Where it stands after the move (the NPC system may shift it to free ground). */
  x: number;
  z: number;
  /** Id of the seat it was given; null for a standing place. */
  seat: string | null;
  /** Its state before the staging, put back on release. */
  before: StageNpc;
}

/** The figures each NPC system's staging holds now, by id. */
const holds = new WeakMap<StageNpcs, Map<string, Hold>>();

/** True while the figure is shown and still on its seat, or still at its standing place. */
function stillHeld(npc: StageNpc | undefined, hold: Hold): npc is StageNpc {
  if (npc === undefined || !npc.visible) return false;
  const seat = npc.seat ?? null;
  if (hold.seat !== null) return seat === hold.seat;
  return seat === null && Math.hypot(npc.x - hold.x, npc.z - hold.z) <= HOLD_M;
}

/** The fields of a figure the release puts back. */
const stateOf = (npc: StageNpc): StageNpc => ({
  id: npc.id,
  x: npc.x,
  z: npc.z,
  visible: npc.visible,
  facing: npc.facing,
});

/**
 * Stage the kick-off (on) or release it (off). On places and shows Gigi, Jin and Pablo
 * (KICKOFF_PLACES) and seats and shows the cohort (KICKOFF_SEATS), every figure that exists, again
 * on a repeat call; off stands each seated figure it still holds up and puts every figure it still
 * holds back where it stood before, with its facing and visibility. Returns the ids it placed or
 * seated, or released.
 */
export function stageKickoff(npcs: StageNpcs, on: boolean, assemble = false): string[] {
  const held = holds.get(npcs) ?? new Map<string, Hold>();
  holds.set(npcs, held);
  const byId = (): Map<string, StageNpc> => new Map(npcs.list().map((npc) => [npc.id, npc]));
  const now = byId();
  const done: string[] = [];
  if (!on) {
    for (const [id, hold] of held) {
      if (!stillHeld(now.get(id), hold)) continue;
      const { before } = hold;
      // Up from the seat first: if the move fails, the figure stands at the seat's stand spot.
      if (hold.seat !== null) npcs.stand(id);
      npcs.moveTo(id, before.x, before.z, before.facing);
      npcs.setHidden(id, !before.visible);
      done.push(id);
    }
    held.clear();
    return done;
  }
  /** A repeat call keeps the state from before the first one while the figure is still held. */
  const beforeOf = (npc: StageNpc): StageNpc => {
    const hold = held.get(npc.id);
    return hold && stillHeld(npc, hold) ? hold.before : stateOf(npc);
  };
  for (const place of KICKOFF_PLACES) {
    const npc = now.get(place.id);
    if (!npc) continue;
    const before = beforeOf(npc);
    if (!npcs.moveTo(place.id, place.x, place.z, place.facing)) continue;
    npcs.setHidden(place.id, false);
    done.push(place.id);
    held.set(place.id, { x: place.x, z: place.z, seat: null, before });
  }
  for (const [id, seat] of Object.entries(KICKOFF_SEATS)) {
    const npc = now.get(id);
    if (!npc) continue;
    const before = beforeOf(npc);
    if (!npcs.sit(id, seat, assemble ? ARRIVALS[id] : undefined)) continue;
    npcs.setHidden(id, false);
    done.push(id);
    held.set(id, { x: seat.x, z: seat.z, seat: seat.id, before });
  }
  // Where the standing figures are now: the NPC system may have shifted them to free ground.
  const placed = byId();
  for (const id of done) {
    const npc = placed.get(id);
    const hold = held.get(id);
    if (npc && hold && hold.seat === null) held.set(id, { ...hold, x: npc.x, z: npc.z });
  }
  return done;
}
