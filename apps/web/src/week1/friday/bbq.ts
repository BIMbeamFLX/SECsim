/**
 * Friday's barbecue in the cowork courtyard (docs/W1-DEMO-SPEC.md row 24). While "bbq-friday"
 * runs, Zé stands behind the drum grill on his own spot (npc/data.ts), Pablo and Gigi beside it,
 * so the beat's camera finds them there. The show's "To the BBQ" leaves the player at the annex
 * wall: a cut takes him to the step's start in front of the grill at 18:30 (a jump, ?step= or a
 * reload has put him there already). E at Zé takes the free skewer; 2 buys the side poncha
 * (3,000 sats, a short wallet is trusted) and takes the skewer with it. Either ends the step:
 * the beat "friday-bbq" plays and its action "friday-cut" takes the night to the flat door at
 * 23:00. Nothing to fail.
 *
 * Release rule of the hub (kickoff/stage.ts): any other step's start puts back only the figures
 * this staging still holds, where they stood before, with their facing and visibility. A start
 * during a cut waits for the black to lift, so nobody pops away on screen.
 */
import { chefStation } from '../../npc/chef';
import { COWORK_TECH, floorHeight } from '../../world/layers/landmarks/coworkTech';
import type { NpcInfo } from '../../npc/system';
import { COURTYARD_GRILL, objectives } from '../../objectives/week1/friday.data';
import { PRICES } from '../../wallet/prices.data';
import { ZE_ID } from '../cast';
import { boloBox } from '../story-props';
import type { Week1Context, Week1Cut } from '../types';
import { FRIDAY_LINES } from './lines.data';

/** The barbecue's step, and the step whose sky hour the cut sets. */
export const BBQ_STEP = 'bbq-friday';
const NIGHT_STEP = 'bedside-notes';

/** Reach of E at Zé, metres: all round the grill, and short of the lock-in strip at the annex. */
export const ZE_REACH_M = 2.4;

/**
 * Farther than this from the barbecue's start when the step begins, metres, the player comes
 * from the show at the annex wall (5 m off at the nearest): the cut takes him to the grill.
 */
export const ARRIVE_M = 3;

/** A place of the staging: an NPC id, a ground point and the facing there (0 looks +z). */
export interface BbqPlace {
  id: string;
  x: number;
  z: number;
  facing: number;
}

/** In front of the grill, where the player talks to Zé: the hosts look there. */
const FRONT = { x: COURTYARD_GRILL.x + 0.5, z: COURTYARD_GRILL.z + 1.8 } as const;

const facingFront = (id: string, x: number, z: number): BbqPlace => ({
  id,
  x,
  z,
  facing: Math.atan2(FRONT.x - x, FRONT.z - z),
});

/**
 * The hosts: Pablo east of the grill, between it and the picnic table; Gigi in the corner west
 * of it, off the way from the annex wall. Both clear of the lock-in strip (x 146.5 to 150.5).
 */
export const BBQ_PLACES: readonly BbqPlace[] = [
  facingFront('pablo', COURTYARD_GRILL.x + 1.5, COURTYARD_GRILL.z - 0.7),
  facingFront('sandwich', COURTYARD_GRILL.x + 2.25, COURTYARD_GRILL.z + 0.65),
  facingFront('gigi', COURTYARD_GRILL.x - 2.1, COURTYARD_GRILL.z),
];

/** A standing figure counts as still held within this distance of its place, metres. */
const HOLD_M = 0.05;

/** What a release puts back. */
interface Before {
  x: number;
  z: number;
  facing?: number;
  visible: boolean;
}

/** A figure the staging placed: where it stands after the move, and its state before. */
interface Hold {
  x: number;
  z: number;
  before: Before;
}

/** What the barbecue gives Friday's part. */
export interface FridayBbq {
  /** One frame: `second` is the 2 key, latched. True if it took an input. */
  update(interact: boolean, second: boolean): boolean;
  prompt(): string | null;
  /** "friday-cut"; true if handled. */
  act(action: string): boolean;
  /** Debug: the skewer, or the poncha with it; true if the step ended. */
  choose(choice: 'skewer' | 'poncha'): boolean;
  /** Ids of the figures the staging holds now. */
  held(): string[];
  dispose(): void;
}

/** True while the figure is shown, standing, at the place the staging gave it. */
function stillHeld(npc: NpcInfo | undefined, hold: Hold): npc is NpcInfo {
  if (npc === undefined || !npc.visible || npc.seat !== null) return false;
  return Math.hypot(npc.x - hold.x, npc.z - hold.z) <= HOLD_M;
}

/** The barbecue over the week 1 context. */
export function createFridayBbq(ctx: Week1Context): FridayBbq {
  const holds = new Map<string, Hold>();
  const nightHours = objectives.find((def) => def.id === NIGHT_STEP)?.hours;
  const bbq = objectives.find((def) => def.id === BBQ_STEP);
  let offer = false;
  /** Cuts running; a release waits for the last one's black to lift. */
  let cuts = 0;
  let releaseAfterCut = false;
  /** The step has just started: its next frame sees where the player stands. */
  let arriving = false;
  let bread: ReturnType<typeof boloBox> | null = null;

  function clearBread(): void {
    if (!bread) return;
    bread.removeFromParent();
    bread.geometry.dispose();
    bread.material.dispose();
    bread = null;
  }

  const byId = (): Map<string, NpcInfo> => new Map(ctx.npcs.list().map((npc) => [npc.id, npc]));

  /** Zé home behind the grill, the hosts at their places, all shown. */
  function stage(): void {
    const tray = ctx.scene?.getObjectByName('picnic-a-serving-spot');
    if (tray && !bread) {
      bread = boloBox();
      tray.add(bread);
    }
    const now = byId();
    const moves: [string, () => boolean][] = [
      [ZE_ID, () => ctx.npcs.home(ZE_ID)],
      ...BBQ_PLACES.map((p): [string, () => boolean] => [
        p.id,
        () => ctx.npcs.moveTo(p.id, p.x, p.z, p.facing),
      ]),
    ];
    const moved: [string, Before][] = [];
    for (const [id, move] of moves) {
      const npc = now.get(id);
      if (!npc) continue;
      // A repeat start keeps the state from before the first one while the figure is held.
      const hold = holds.get(id);
      const before: Before =
        hold && stillHeld(npc, hold)
          ? hold.before
          : { x: npc.x, z: npc.z, facing: npc.facing, visible: npc.visible };
      if (!move()) continue;
      ctx.npcs.setHidden(id, false);
      moved.push([id, before]);
    }
    const grill = COWORK_TECH.find((item) => item.model === 'barrel_grill');
    if (grill && ctx.scene && ctx.heightAt) {
      const y = floorHeight(ctx.heightAt, grill) + 0.95;
      chefStation(ctx.scene, { ...COURTYARD_GRILL, y, drum: true });
    }
    // Where they stand now: the NPC system may have put a figure on free ground nearby.
    const placed = byId();
    for (const [id, before] of moved) {
      const npc = placed.get(id);
      if (npc) holds.set(id, { x: npc.x, z: npc.z, before });
    }
  }

  /** Each figure still held goes back where it stood before; any other stays with its mover. */
  function release(): void {
    clearBread();
    chefStation(ctx.scene, null);
    const now = byId();
    for (const [id, hold] of holds) {
      if (!stillHeld(now.get(id), hold)) continue;
      const { before } = hold;
      ctx.npcs.moveTo(id, before.x, before.z, before.facing);
      ctx.npcs.setHidden(id, !before.visible);
    }
    holds.clear();
  }

  /** Run a cut; a release asked for meanwhile waits until the screen is clear. */
  function cut(shot: Week1Cut): void {
    cuts += 1;
    void ctx.cut(shot).then(() => {
      cuts -= 1;
      if (cuts > 0 || !releaseAfterCut) return;
      releaseAfterCut = false;
      release();
    });
  }

  /**
   * The first frame of the step: off its start (the show's end at the annex wall), a cut takes
   * the player there, facing the grill, at 18:30. True if it cut.
   */
  function arrive(): boolean {
    const at = bbq?.startAt;
    const hours = bbq?.hours;
    const me = ctx.player();
    if (!at || hours === undefined) return false;
    if (Math.hypot(me.x - at.x, me.z - at.z) <= ARRIVE_M) return false;
    cut({ caption: FRIDAY_LINES.bbqCaption, hours, ...at });
    return true;
  }

  let watching = false;
  const off = ctx.story.onStart((id) => {
    // He watches the match and stays for its result beat. The grill stages him separately.
    if (watching || id === 'play-match') {
      watching = id === 'play-match';
      ctx.npcs.setHidden('sandwich', !watching);
    }
    arriving = id === BBQ_STEP;
    if (id === BBQ_STEP) {
      releaseAfterCut = false;
      stage();
    } else if (holds.size > 0 || bread) {
      if (cuts > 0) releaseAfterCut = true;
      else release();
    }
  });

  /** Where E at Zé counts from: Zé, or the grill if he cannot be shown. */
  function zeAt(): { x: number; z: number } {
    const ze = ctx.npcs.list().find((npc) => npc.id === ZE_ID);
    return ze?.visible ? ze : COURTYARD_GRILL;
  }

  function take(choice: 'skewer' | 'poncha'): boolean {
    if (ctx.story.objective() !== BBQ_STEP || !ctx.story.complete(BBQ_STEP)) return false;
    if (choice === 'poncha') ctx.wallet.pay('poncha', PRICES.poncha.value);
    return true;
  }

  return {
    update(interact: boolean, second: boolean): boolean {
      offer = false;
      if (ctx.story.objective() !== BBQ_STEP) {
        arriving = false;
        return false;
      }
      if (arriving) {
        arriving = false;
        if (arrive()) return true;
      }
      const me = ctx.player();
      const ze = zeAt();
      offer = !me.riding && Math.hypot(me.x - ze.x, me.z - ze.z) <= ZE_REACH_M;
      if (!offer) return false;
      const took = second ? take('poncha') : interact && take('skewer');
      if (took) offer = false;
      return took;
    },
    prompt: () => (offer ? `${FRIDAY_LINES.skewer}   ${FRIDAY_LINES.poncha}` : null),
    act(action: string): boolean {
      if (action !== 'friday-cut' || nightHours === undefined) return false;
      const door = ctx.flatDoor();
      if (!door) {
        ctx.setTime(nightHours);
        return true;
      }
      cut({ caption: FRIDAY_LINES.cutCaption, hours: nightHours, ...door });
      return true;
    },
    choose: (choice) => (choice === 'skewer' || choice === 'poncha') && take(choice),
    held: () => [...holds.keys()],
    dispose(): void {
      clearBread();
      if (watching) ctx.npcs.setHidden('sandwich', true);
      if (holds.size) chefStation(ctx.scene, null);
      off();
    },
  };
}
