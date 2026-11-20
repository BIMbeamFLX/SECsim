import { isQuality, type Quality } from './config';
import type { Game, GameState } from './game';

/** Stable automation interface exposed as window.__secsim. */
export interface DebugApi {
  getState(): GameState;
  /** Teleport to a location by number or name; false if unknown. */
  teleport(nameOrNr: string | number): boolean;
  /** Teleport to the walkable point nearest to local (x, z); false if none. */
  teleportTo(x: number, z: number): boolean;
  /** Set the time of day in hours, 0..24. */
  setTime(hours: number): void;
  /** Switch quality; resolves to false for an unknown tier. */
  setQuality(quality: Quality): Promise<boolean>;
}

declare global {
  interface Window {
    __secsim?: DebugApi;
  }
}

/** Install window.__secsim for the given game. */
export function installDebugApi(game: Game): DebugApi {
  const api: DebugApi = {
    getState: () => game.getState(),
    teleport: (nameOrNr) => game.teleport(nameOrNr),
    teleportTo: (x, z) => game.teleportTo(Number(x), Number(z)),
    setTime: (hours) => game.setTime(Number(hours)),
    setQuality: async (quality) => {
      if (!isQuality(quality)) return false;
      await game.setQuality(quality);
      return true;
    },
  };
  window.__secsim = api;
  return api;
}
