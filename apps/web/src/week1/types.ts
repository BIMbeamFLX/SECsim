/**
 * The contract between the week 1 hub (index.ts) and its parts (docs/W1-DEMO-SPEC.md 6.2): what
 * a part gets from the game, and what it gives back. The Wave 2 packages fill the parts against
 * it: Monday (lido.ts, bbq.ts), the heist (Tuesday to Thursday) and Friday.
 */
import type { Object3D, Scene } from 'three';
import type { NpcSystem } from '../npc/system';
import type { PhysicsWorld } from '../physics/world';
import type { PayOutcome, SwapReceipt } from '../wallet/logic';
import type { W1Flag, W1Flags } from './flags';

/** A place and a look: where a cut lands, where the flat door is. */
export interface Week1Spot {
  x: number;
  z: number;
  /** Camera yaw (forward is -sin, -cos). */
  yaw: number;
}

/** One cut: the caption over the black, the sky hour after it, and where the player lands. */
export interface Week1Cut extends Week1Spot {
  caption: string;
  hours: number;
}

/** What a part of week 1 gets from the game. */
export interface Week1Context {
  scene: Scene;
  /** The HUD root. */
  container: HTMLElement;
  heightAt(x: number, z: number): number;
  /** addWalkable (the stage deck, P3a), world (the herd's collider, P3b). */
  physics: PhysicsWorld;
  /** moveTo, setHidden, list. */
  npcs: NpcSystem;
  story: {
    /** The id of the active step; null before the start, while a beat plays and at the end. */
    objective(): string | null;
    complete(id: string): boolean;
    passed(id: string): boolean;
    day(): string;
    /** Multi-listener; returns the unsubscribe. Listeners must not move the story. */
    onStart(listener: (id: string) => void): () => void;
  };
  flags: W1Flags;
  /** Purchases use sats. Only a deliberate exchange draws on the simulated euro balance. */
  wallet: {
    pay(what: string, sats: number): PayOutcome;
    exchange?(): SwapReceipt | null;
  };
  taxi: { know(nr: number): void };
  player(): { x: number; z: number; riding: boolean };
  placePlayer(x: number, z: number, yaw: number): void;
  setTime(hours: number): void;
  say(speaker: string, text: string): void;
  /** Show the toast of an ITEMS key (objectives/data.ts). */
  toast(item: string): void;
  award(id: string): boolean;
  enterInterior(entrance: { name: string; ids: readonly string[] }): boolean;
  /** Fade out, caption, the hour and the place, fade in; resolves once the screen is clear. */
  cut(options: Week1Cut): Promise<void>;
  events: {
    emit(event: string, data?: unknown): void;
    on(event: string, fn: (data?: unknown) => void): () => void;
  };
  /**
   * In front of the Old Town flat's door, looking at it, where a day cut lands; null in a world
   * without the flat. P1's addition to 6.2, for the "friday-cut" and the hub's "day-cut".
   */
  flatDoor(): Week1Spot | null;
  /**
   * Where cargo rides near (x, z): the rear rack of the scooter nearest within maxM, or the box
   * of the trailer that scooter tows (Vehicles.cargoAnchor, spec 3.3); null if none is in reach.
   */
  cargoAnchor?(x: number, z: number, maxM: number): Object3D | null;
}

/** One part of week 1. */
export interface Week1Part {
  /** One frame; true while the part holds the input or took this E. */
  update(dt: number, interact: boolean): boolean;
  prompt(): string | null;
  /** A beat action; true if handled. */
  act(action: string): boolean;
  /** A chip line that replaces the objective's (e.g. "Follow the white rabbit"), or null. */
  chip?(): string | null;
  readonly debug: Record<string, unknown>;
  /**
   * Names of the parts in here that are still P1's placeholders ('lido', 'bbq', 'heist',
   * 'friday'): tools/qa_week1.py ends their steps with story.complete. A filled part drops it.
   */
  readonly stubs?: readonly string[];
  dispose(): void;
}

/** Debug branch of Monday: the Walk (P3b) and the barbecue (P3a). */
export type MondayDebug = {
  toLido(): boolean;
  unlock(): boolean;
  bell(): boolean;
  finishRide(): boolean;
  meet(): boolean;
  poncha(how: 'sats' | 'story'): boolean;
};

/** Debug branch of the heist, Tuesday to Thursday (P4). */
export type HeistDebug = {
  buyCoffee(how?: { fob?: boolean; box?: boolean }): boolean;
  notice(which: 'gigi' | 'brainorb' | 'replacement' | 'shipping'): boolean;
  dial(code: string): boolean;
  bica(): boolean;
  takeNumber(): boolean;
  leave(): boolean;
};

/** What the end card shows: open, and its rows. */
export interface EndCardState {
  open: boolean;
  rows: string[];
}

/** Debug branch of Friday (P5). */
export type FridayDebug = {
  bbq(choice: 'skewer' | 'poncha'): boolean;
  seal(i: 0 | 1): boolean;
  sleepOnIt(): boolean;
  endCard(): EndCardState | null;
  continue(): boolean;
  stay(): boolean;
};

/** Snapshot of the hub for the debug API and the browser checks. */
export interface Week1State {
  objective: string | null;
  day: string;
  flags: W1Flag[];
  /** True while a day cut holds the screen. */
  cutting: boolean;
  /** Steps whose help line has shown in this session. */
  helped: string[];
  /** Parts that are still P1's placeholders (Week1Part.stubs). */
  stubs: string[];
}

/** window.__secsim.w1: the hub and one branch per part (6.2). */
export interface Week1DebugApi {
  state(): Week1State;
  flags(): W1Flag[];
  /** Set a known flag; false if it is unknown or was set. */
  set(flag: string): boolean;
  /** Clear a known flag; false if it is unknown. */
  clear(flag: string): boolean;
  reset(): void;
  monday: MondayDebug;
  heist: HeistDebug;
  friday: FridayDebug;
}
