/**
 * A stand-in NPC system for the kick-off's staging (src/kickoff/stage.ts), as NpcSystem behaves:
 * list() reports a seated figure at its seat's middle, with the seat's id and yaw; moveTo stands a
 * seated figure up first and puts it on the "nearest free ground" (shiftM off the point); stand
 * puts a seated figure at its seat's stand spot, facing the seat's look target. Every call that
 * changes a figure is logged as "<call> <id>".
 */
import type { StageNpc, StageNpcs } from '../src/kickoff/stage';
import type { Seat } from '../src/npc/sit';

/** A figure of the stand-in: where it stands and the seat it takes, if any. */
interface Figure {
  id: string;
  x: number;
  z: number;
  visible: boolean;
  facing: number;
  taken: Seat | null;
}

/** The figure as list() reports it. */
function info({ taken, ...npc }: Figure): StageNpc {
  if (!taken) return { ...npc, seat: null };
  return { ...npc, x: taken.x, z: taken.z, facing: taken.yaw, seat: taken.id };
}

/**
 * The stand-in over these ids: figure i stands at (10 i, -50), facing 0.25 i, shown for even i.
 * shiftM stands for the free ground the NPC system picks next to a point.
 */
export function stageNpcs(ids: readonly string[], shiftM = 0) {
  const figures = new Map<string, Figure>(
    ids.map((id, i) => [
      id,
      { id, x: 10 * i, z: -50, visible: i % 2 === 0, facing: 0.25 * i, taken: null },
    ]),
  );
  const calls: string[] = [];
  const npcs = {
    list: () => [...figures.values()].map(info),
    moveTo(id: string, x: number, z: number, facing?: number): boolean {
      const npc = figures.get(id);
      if (!npc) return false;
      calls.push(`move ${id}`);
      npc.taken = null;
      npc.x = x + shiftM;
      npc.z = z;
      if (facing !== undefined) npc.facing = facing;
      return true;
    },
    setHidden(id: string, hidden: boolean): boolean {
      const npc = figures.get(id);
      if (!npc) return false;
      calls.push(`hide ${id} ${hidden}`);
      npc.visible = !hidden;
      return true;
    },
    sit(id: string, seat: Seat): boolean {
      const npc = figures.get(id);
      if (!npc) return false;
      calls.push(`sit ${id}`);
      npc.taken = seat;
      return true;
    },
    stand(id: string): boolean {
      const npc = figures.get(id);
      if (!npc?.taken) return false;
      calls.push(`stand ${id}`);
      const { stand, look } = npc.taken;
      npc.taken = null;
      npc.x = stand.x;
      npc.z = stand.z;
      npc.facing = Math.atan2(look.x - stand.x, look.z - stand.z);
      return true;
    },
    /** Not used by the staging; the week 1 hub's parts call it. */
    home: (id: string): boolean => figures.has(id),
  } satisfies StageNpcs & { home(id: string): boolean };
  /** A figure as list() reports it now. */
  const at = (id: string): StageNpc => {
    const npc = figures.get(id);
    if (!npc) throw new Error(`no figure ${id}`);
    return info(npc);
  };
  /** Ids of the seated figures, sorted. */
  const seated = (): string[] =>
    npcs
      .list()
      .filter((npc) => npc.seat !== null)
      .map((npc) => npc.id)
      .sort();
  return { npcs, calls, at, seated };
}
