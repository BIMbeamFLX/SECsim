/**
 * Sunday evening at the Old Town flat in the game (docs/ARRIVAL-V3.md 3.2): CATCH! at the door,
 * the dinner table, and the sleep card with the day card. The story (src/objectives) owns the
 * order; this module draws and plays. Every hook in game.ts is marked "// flat hook".
 */

import { STORY } from '../objectives/data';
import { doorOffset, type WallSpot } from '../objectives/logic';
import type { DayTally } from '../wallet/logic';
import type { CatchState } from '../cinematic/minigames/catch';
import { createFlatCatch } from './catch';
import { dayCardLines } from './logic';
import { createSleepCard, morningAfter } from './sleep';
import { openHome } from './home';
import { NIGHTS } from './evening';

/** Seconds of calm after the catch objective starts before the fob flies. */
const CATCH_DELAY_S = 0.4;

/** What the flat needs from the game. */
export interface FlatOptions {
  dinnerPlaying(): boolean;
  hasOfen?(): boolean;
  goToBed(step: string): void;
  cue(speaker: string): void;
  atBedDoor(): boolean;
  container: HTMLElement;
  /** The flat's door on its wall, or null when no wall was found. */
  door: WallSpot | null;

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
  /** Park a scooter on foot's reach of the door for the morning; optional. */
  parkScooter?(x: number, z: number, heading: number): void;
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
  /** Visit the table on the way to the two bedside messages. */
  beforeNotes(read: () => boolean): boolean;
  indoorLine(by: string, text: string): boolean;
  /** A beat action of the story ("sleep", "wake"). */
  act(action: string): void;
  readonly debug: FlatDebugApi;
  dispose(): void;
}

/** Build the flat's evening: the courtyard opens after the catch. */
export function createFlat(options: FlatOptions): Flat {
  let home: ReturnType<typeof openHome> | undefined;
  let talking = false;
  let visiting = '';
  let readTonight = false;
  function closeHome() {
    home?.dispose();
    home = undefined;
    visiting = '';
    talking = false;
  }
  function visit(step: string, finish: () => void, dinner = false): boolean {
    const day = NIGHTS.get(step);
    if (!day || home) return false;
    try {
      home = openHome(options.container, () => {
        closeHome();
        if (options.objective() === step) finish();
      }, true, undefined, { day, cue: options.cue, ofen: options.hasOfen?.() });
      visiting = step;
      talking = dinner;
      if (!dinner) home.ready();
      return true;
    } catch (error) {
      closeHome();
      console.warn('Could not open the flat', error);
      return false;
    }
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
  /** The story day the player went to bed on; the morning after it follows. */
  let night = '';

  function wake(): void {
    if (!sleep.open) return;
    options.setTime(morningAfter(night).hours);
    const door = options.door;
    if (door) {
      // The day starts outside, the view to the street; the scooter waits beside the door.
      const at = doorOffset(door, STORY.resumeFrontM);
      options.placePlayer(at.x, at.z, door.yaw + Math.PI);
      const park = doorOffset(door, STORY.parkFrontM, -STORY.parkSideM);
      options.parkScooter?.(park.x, park.z, door.yaw);
    }
    sleep.hide();
  }

  return {
    beforeNotes(read) {
      if (readTonight || options.objective() !== 'bedside-notes') return read();
      return visit('bedside-notes', () => { readTonight = read(); }) || read();
    },
    update(dt: number, interact: boolean): boolean {
      const step = options.objective();
      if (step !== 'bedside-notes') readTonight = false;
      if (home) {
        if (options.dinnerPlaying()) return true;
        if (step === visiting) {
          if (talking) home.ready();
          talking = false;
          return true;
        }
        closeHome();
      }
      if (interact && step && step !== 'bedside-notes' && NIGHTS.has(step)
          && options.atBedDoor() && !options.blocked()
          && visit(step, () => options.goToBed(step))) return true;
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
      return !!home || game.active || sleep.open;
    },
    indoorLine(by, text) {
      if (!home) return false;
      home.say(by, text);
      return true;
    },
    act(action: string): void {
      if (action === 'housewarming' && !home) {
        visit('sleep', () => options.goToBed('sleep'), true);
      }
      if (action === 'sleep') {
        night = options.day();
        sleep.show(dayCardLines(night, options.tally(night)), night);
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
      closeHome();
      game.dispose();
      sleep.dispose();
    },
  };
}
