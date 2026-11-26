/**
 * Who carries antennas. A Carrier is anything antennas are taken from or released by: the
 * crate at the cowork, the crate on the scooter trailer, the player's back. The drone (stage 2)
 * and the boat (stage 3) are further carriers; the planting gesture never changes.
 */
import type { Vec3 } from './sight';

/** Something that holds antennas. */
export interface Carrier {
  readonly id: string;
  /** Antennas it holds now. */
  stock(): number;
  /** Take one out; false when empty. */
  take(): boolean;
  /** Where it is; null while it is not in the world. */
  pose(): Vec3 | null;
  /** Whether an antenna may be released from it right now. */
  canRelease(): boolean;
}

/** A carrier antennas can also be put into. */
export interface StockCarrier extends Carrier {
  readonly capacity: number;
  /** Put antennas in, up to the capacity; returns how many fitted. */
  put(count?: number): number;
  /** Fill it up. */
  refill(): void;
  set(count: number): void;
}

/** Where an aimed antenna starts from: the player's feet now, a drone hook later. */
export interface PlacementSource {
  readonly id: string;
  /** Point on the ground under the source. */
  origin(): Vec3;
  /** Horizontal speed, m/s. */
  speed(): number;
}

/** A crate of antennas. An endless crate refills itself once it is empty. */
export function createCrate(
  id: string,
  capacity: number,
  pose: () => Vec3 | null,
  options: { endless?: boolean; start?: number; onRefill?: () => void } = {},
): StockCarrier {
  let count = Math.min(Math.max(options.start ?? capacity, 0), capacity);
  return {
    id,
    capacity,
    stock: () => count,
    take(): boolean {
      if (count <= 0) return false;
      count -= 1;
      if (count === 0 && options.endless) {
        count = capacity;
        options.onRefill?.();
      }
      return true;
    },
    pose,
    canRelease: () => false,
    put(amount = 1): number {
      const fitted = Math.min(Math.max(Math.floor(amount), 0), capacity - count);
      count += fitted;
      return fitted;
    },
    refill(): void {
      count = capacity;
    },
    set(value: number): void {
      count = Math.min(Math.max(Math.floor(value), 0), capacity);
    },
  };
}

/** The player's back: one antenna, released on foot only. */
export function createHands(
  pose: () => Vec3 | null,
  canRelease: () => boolean,
  start = 0,
): StockCarrier {
  const hands = createCrate('foot', 1, pose, { start });
  return { ...hands, canRelease };
}
