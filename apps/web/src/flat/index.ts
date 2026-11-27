/**
 * Sunday evening at the Old Town flat in the game (docs/ARRIVAL-V3.md 3.2): CATCH! at the door,
 * the dinner table, and the sleep card with the day card. The story (src/objectives) owns the
 * order; this module draws and plays. Every hook in game.ts is marked "// flat hook".
 */
import type { Scene } from 'three';
import { STORY } from '../objectives/data';
import { doorOffset, type WallSpot } from '../objectives/logic';
import type { DayTally } from '../wallet/logic';
import type { CatchState } from '../cinematic/minigames/catch';
import { createFlatCatch } from './catch';
import { WAKE } from './lines.data';
import { dayCardLines } from './logic';
import { createSleepCard } from './sleep';
import { createDinnerTable } from './table';

/** Seconds of calm after the catch objective starts before the fob flies. */
const CATCH_DELAY_S = 0.4;

/** What the flat needs from the game. */
export interface FlatOptions {
  scene: Scene;
  container: HTMLElement;
  /** The flat's door on its wall, or null when no wall was found. */
  door: WallSpot | null;
  heightAt(x: number, z: number): number;
  /** Active objective id, or null (also during a beat). */
  objective(): string | null;
  /** True while something else owns the screen or the player rides. */
  blocked(): boolean;
  /** The story day and the wallet's tally of that day, for the day card. */
  day(): string;
  tally(day: string): DayTally;
  setTime(hours: number): void;
  /** Put the player on foot here, the camera at this yaw (door.yaw looks at the door). */
  placePlayer(x: number, z: number, yaw: number): void;
  /** The player's hand on screen, CSS pixels; null when off screen. */
  hand(): { x: number; y: number } | null;
  say(speaker: string, text: string): void;
  /** The fob is caught: the story moves on. */
  caught(): void;
}

/** Debug access (window.__secsim.flat). */
export interface FlatDebugApi {
  state(): { catch: CatchState | null; sleeping: boolean; hand: { x: number; y: number } | null };
  /** Press the catch key. */
  press(): void;
}

/** The running flat. */
export interface Flat {
  /** One frame; true while CATCH! or the sleep card holds the input. */
  update(dt: number, interact: boolean): boolean;
  readonly active: boolean;
  /** A beat action of the story ("sleep", "wake"). */
  act(action: string): void;
  readonly debug: FlatDebugApi;
  dispose(): void;
}

/** Build the flat's evening: the table stands at once, the rest waits for the story. */
export function createFlat(options: FlatOptions): Flat {
  const table = createDinnerTable();
  if (options.door) {
    const at = doorOffset(options.door, STORY.tableFrontM, STORY.tableSideM);
    table.object.position.set(at.x, options.heightAt(at.x, at.z), at.z);
    table.object.rotation.y = options.door.yaw;
    options.scene.add(table.object);
  }
  let pressQueued = false;
  const game = createFlatCatch({
    container: options.container,
    anchor: options.hand,
    say: options.say,
    onDone: () => options.caught(),
  });
  const sleep = createSleepCard(options.container);
  let calmS = 0;

  function wake(): void {
    if (!sleep.open) return;
    options.setTime(WAKE.hours);
    const door = options.door;
    if (door) {
      // Monday starts outside, the view to the street: the Lido is out there.
      const at = doorOffset(door, STORY.resumeFrontM);
      options.placePlayer(at.x, at.z, door.yaw + Math.PI);
    }
    sleep.hide();
  }

  return {
    update(dt: number, interact: boolean): boolean {
      sleep.update(dt);
      const press = interact || pressQueued;
      pressQueued = false;
      if (game.active) return game.update(dt, press);
      const waiting = options.objective() === 'catch-key' && !options.blocked();
      calmS = waiting ? calmS + dt : 0;
      if (waiting && calmS >= CATCH_DELAY_S) {
        game.open();
        return true;
      }
      return sleep.open;
    },
    get active(): boolean {
      return game.active || sleep.open;
    },
    act(action: string): void {
      if (action === 'sleep') {
        const day = options.day();
        sleep.show(dayCardLines(day, options.tally(day)));
      } else if (action === 'wake') {
        wake();
      }
    },
    debug: {
      state: () => ({ catch: game.state(), sleeping: sleep.open, hand: options.hand() }),
      press: () => {
        pressQueued = true;
      },
    },
    dispose(): void {
      table.dispose();
      game.dispose();
      sleep.dispose();
    },
  };
}
