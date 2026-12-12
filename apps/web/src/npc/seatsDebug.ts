/** The seats in the debug API (window.__secsim.seats): sit and stand NPCs on the kick-off seats. */
import { KICKOFF_SEATS } from './seats.data';
import type { Seat } from './sit';
import type { NpcSystem, SeatedInfo } from './system';

/** Seats in the debug API. */
export interface SeatsDebugApi {
  /** Seat an NPC on a kick-off seat by seat id, by default its own; false if either is unknown. */
  sit(id: string, seat?: string): boolean;
  /** Stand a seated NPC up at its seat's stand spot; false if it is not seated. */
  stand(id: string): boolean;
  /** How an NPC is seated, or null. */
  seated(id: string): SeatedInfo | null;
  /** NpcSystem.moveTo: stands a seated NPC up first, then moves it; false if it cannot. */
  move(id: string, x: number, z: number, facing?: number): boolean;
  /** Seat the whole kick-off audience (default) or stand it up; the ids it moved. */
  kickoff(on?: boolean): string[];
  /** The kick-off seats by NPC id. */
  seats(): Record<string, Seat>;
}

/** The seats' debug entry over an NPC system. */
export function createSeatsDebug(
  npcs: Pick<NpcSystem, 'sit' | 'stand' | 'seated' | 'moveTo'>,
): SeatsDebugApi {
  const own: Readonly<Record<string, Seat>> = KICKOFF_SEATS;
  const seatById = (id: string): Seat | null =>
    Object.values(own).find((seat) => seat.id === id) ?? null;
  return {
    sit(id: string, seat?: string): boolean {
      const chosen = seat === undefined ? (own[String(id)] ?? null) : seatById(String(seat));
      return chosen !== null && npcs.sit(String(id), chosen);
    },
    stand: (id) => npcs.stand(String(id)),
    seated: (id) => npcs.seated(String(id)),
    move: (id, x, z, facing) =>
      npcs.moveTo(
        String(id),
        Number(x),
        Number(z),
        facing === undefined ? undefined : Number(facing),
      ),
    kickoff(on = true): string[] {
      return Object.entries(own)
        .filter(([id, seat]) => (on === false ? npcs.stand(id) : npcs.sit(id, seat)))
        .map(([id]) => id);
    },
    seats: () => ({ ...own }),
  };
}
