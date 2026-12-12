/**
 * The cast of week 1's staged scenes (docs/W1-DEMO-SPEC.md 6.1). Zé Espetada, the barbecue
 * chef, is one NPC def `ze` (npc/data.ts) that stands hidden from the start; Monday's barbecue
 * (P3a) and Friday's (P5) show him through here.
 *
 * Monday's barbecue at Câmara de Lobos (stageBarbecue): Franchovy at the grill table, Zé behind
 * the grill and the crew around the long tables, every face turned to the grill (STAGE_SPOTS).
 * BitBlitBoi, Shadrach and Gigi rode the Walk with the player; FLX600 came for the food.
 * BrainOrb stays home with LGTM: he waits at the flat for the "home" beat.
 *
 * Release rule, as the kick-off's (kickoff/stage.ts): a release puts back only the figures this
 * cast placed, and only while each still stands where it was put, shown. It goes back where it
 * stood before, with its facing and visibility; a figure that already stood at Câmara (another
 * part brought it there, e.g. the Walk's riders) goes home instead, so nobody stays behind.
 */
import type { Object3D } from 'three';
import { makeCastIllustration } from '../npc/castIllustration';
import type { NpcSystem } from '../npc/system';
import { inRect } from '../world/heightfield';
import { STAGE, STAGE_SPOTS } from '../world/stage/data';

/** The NPC id of Zé. */
export const ZE_ID = 'ze';
/** Zé's body height, metres: his NPC def's (npc/data.ts), so the cutout stands as tall. */
export const ZE_HEIGHT_M = 1.72;
/** Colour of his cutout at full evening lamps: the unlit art greys with the dusk, like the set. */
export const ZE_CUTOUT_NIGHT = 0.5;

/** Zé's world cutout in place of his stand-in figure, while a staged scene shows him. */
export interface ZeCutout {
  /** Show the cutout and hide the stand-in figure (on), or the other way round. */
  wear(on: boolean): void;
  /** The lamps' level, 0 to 1: the cutout darkens with the evening. */
  shade(level: number): void;
  dispose(): void;
}

/**
 * Zé wears his cutout (npc/cutouts/ze.webp, from the concept b3-ze-apose-v2; W1 spec 5.1: a
 * cutout beats a tinted crowd figure). His NPC keeps its stand-in figure for the collider, the
 * name tag and the talk; only the figure is swapped for the cutout, and only once the cutout's
 * picture has loaded, so he never stands there as nobody. Without a document (tests) it does
 * nothing. Exported for Friday's barbecue, which shows him too.
 */
export function createZeCutout(scene: Object3D): ZeCutout {
  let wearing = false;
  let loaded = false;
  const cutout = makeCastIllustration(ZE_ID, ZE_HEIGHT_M, undefined, () => {
    loaded = true;
    apply();
  });
  function apply(): void {
    const root = scene.getObjectByName(`npc:${ZE_ID}`);
    const figure = scene.getObjectByName(`npc-figure:${ZE_ID}`);
    if (!cutout || !root || !figure) return;
    const swap = wearing && loaded;
    figure.visible = !swap;
    if (swap && cutout.object.parent !== root) root.add(cutout.object);
    if (!swap) cutout.object.removeFromParent();
  }
  return {
    wear(on: boolean): void {
      wearing = on;
      apply();
    },
    shade(level: number): void {
      const on = Math.min(Math.max(level, 0), 1);
      const material = cutout?.object.material;
      material?.color.setScalar(1 - (1 - ZE_CUTOUT_NIGHT) * on * on);
    },
    dispose(): void {
      wearing = false;
      apply();
      cutout?.dispose();
    },
  };
}

/** One place of a staging: an NPC id, a ground point and the facing there (0 looks +z). */
export interface CastPlace {
  id: string;
  x: number;
  z: number;
  facing: number;
}

/** The crew at the long tables, one per STAGE_SPOTS.crew entry, in that order. */
export const BBQ_CREW = ['gigi', 'bitblitboi', 'shadrach', 'flx600'] as const;

/** Where the barbecue's cast stands: Franchovy, Zé, then the crew. */
export const BBQ_PLACES: readonly CastPlace[] = [
  { id: 'franchovy', ...STAGE_SPOTS.franchovy },
  { id: ZE_ID, ...STAGE_SPOTS.ze },
  ...BBQ_CREW.map((id, i) => ({ id, ...STAGE_SPOTS.crew[i] })),
];

/** The NPC control the cast needs; the game's NpcSystem fits it. */
export type CastNpcs = Pick<NpcSystem, 'moveTo' | 'setHidden' | 'home'> & {
  list(): readonly CastNpc[];
};

/** One NPC as the cast reads it; NpcSystem.list() gives these fields and more. */
export interface CastNpc {
  id: string;
  x: number;
  z: number;
  visible: boolean;
  facing?: number;
  seat?: string | null;
}

/** Showing and hiding the cast of week 1. */
export interface Week1Cast {
  /** Put Zé at the point, looking towards facing (radians, 0 looks +z), and show him. */
  showZe(at: { x: number; z: number }, facing: number): boolean;
  hideZe(): void;
  /**
   * Stage Monday's barbecue (on) or release it (off). On places and shows every figure of
   * BBQ_PLACES that exists, again on a repeat call; off releases what it still holds (see the
   * rule above). Returns the ids it placed, or released.
   */
  stageBarbecue(on: boolean): string[];
  /** True while the barbecue holds at least one figure. */
  readonly holding: boolean;
}

/** A held figure counts as moved away beyond this distance from its place, metres. */
const HOLD_M = 0.05;

/** A figure the cast placed: where it stands after the move, and its state before. */
interface Hold {
  x: number;
  z: number;
  before: CastNpc;
}

/** True while the figure is shown, standing, and still at the place the cast gave it. */
function stillHeld(npc: CastNpc | undefined, hold: Hold): npc is CastNpc {
  if (npc === undefined || !npc.visible || (npc.seat ?? null) !== null) return false;
  return Math.hypot(npc.x - hold.x, npc.z - hold.z) <= HOLD_M;
}

/** True for a point at the Câmara stage or around it. */
function atCamara(npc: CastNpc): boolean {
  const [x0, z0, x1, z1] = STAGE.rect;
  const m = STAGE.reachM;
  return inRect([x0 - m, z0 - m, x1 + m, z1 + m], npc.x, npc.z);
}

/** The cast over the game's NPCs. */
export function createCast(npcs: CastNpcs): Week1Cast {
  const held = new Map<string, Hold>();
  const byId = (): Map<string, CastNpc> => new Map(npcs.list().map((npc) => [npc.id, npc]));

  function release(): string[] {
    const now = byId();
    const done: string[] = [];
    for (const [id, hold] of held) {
      if (!stillHeld(now.get(id), hold)) continue;
      const { before } = hold;
      if (atCamara(before)) npcs.home(id);
      else npcs.moveTo(id, before.x, before.z, before.facing);
      npcs.setHidden(id, !before.visible);
      done.push(id);
    }
    held.clear();
    return done;
  }

  function stage(): string[] {
    const now = byId();
    const done: string[] = [];
    for (const place of BBQ_PLACES) {
      const npc = now.get(place.id);
      if (!npc) continue;
      const hold = held.get(place.id);
      // A repeat call keeps the state from before the first one while the figure is held.
      const before = hold && stillHeld(npc, hold) ? hold.before : { ...npc };
      if (!npcs.moveTo(place.id, place.x, place.z, place.facing)) continue;
      npcs.setHidden(place.id, false);
      held.set(place.id, { x: place.x, z: place.z, before });
      done.push(place.id);
    }
    // Where the figures stand now: the NPC system may have shifted them to free ground.
    const placed = byId();
    for (const id of done) {
      const npc = placed.get(id);
      const hold = held.get(id);
      if (npc && hold) held.set(id, { ...hold, x: npc.x, z: npc.z });
    }
    return done;
  }

  return {
    showZe(at, facing): boolean {
      const placed = npcs.moveTo(ZE_ID, at.x, at.z, facing);
      if (placed) npcs.setHidden(ZE_ID, false);
      return placed;
    },
    hideZe(): void {
      npcs.setHidden(ZE_ID, true);
    },
    stageBarbecue: (on) => (on ? stage() : release()),
    get holding(): boolean {
      return held.size > 0;
    },
  };
}
