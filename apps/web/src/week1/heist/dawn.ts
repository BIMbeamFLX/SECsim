/**
 * Wednesday 06:00 at the annex door (docs/W1-DEMO-SPEC.md row 17). BrainOrb waits beside the
 * door to see who checks his notice; the built entrance opens the dawn courtyard, whose board
 * (notices.ts) tells the heist what was found through the week's events. A forged seal found,
 * by the player or by LGTM, sets its flag; the shipping notice read sets "shipping". The step
 * ends once the player is back out of the room (the island stands still while it is open), so
 * BrainOrb's confession plays at the door. BrainOrb goes back where he was once Wednesday's
 * crate is behind the player: the evening cut hides his way home.
 */
import { NPCS } from '../../npc/data';
import type { Week1Context } from '../types';
import { DAWN } from './lines.data';
import { createDawnBoard, DAWN_CARDS, type DawnNotice, type NoticeChecked } from './notices';
import { DAWN_BRAINORB } from './places';
import type { HeistPiece } from './world';

/** The story step the board ends. */
export const DAWN_STEP = 'notices-0600';

/** Steps BrainOrb stays at the annex door for: the dawn and the crate after it. */
const AT_THE_DOOR = new Set([DAWN_STEP, 'harbour-crate']);

const BRAINORB = 'brainorb';

/** The dawn at the annex door as the heist drives it. */
export interface Dawn extends HeistPiece {
  /** Check the seal on one notice of the board, as the room does; false if not the step. */
  notice(which: DawnNotice): boolean;
  /** True while BrainOrb waits at the door. */
  staged(): boolean;
}

/** Where BrainOrb stood before he went to the door, to send him back there. */
interface Before {
  x: number;
  z: number;
  facing?: number;
  hidden: boolean;
}

/** The annex door at dawn. */
export function createDawn(ctx: Week1Context): Dawn {
  let staged = false;
  let stagedTried = false;
  let before: Before | null = null;

  const active = (): boolean => ctx.story.objective() === DAWN_STEP;
  const found = (): boolean => ctx.flags.has('notice') || ctx.flags.has('notice-lgtm');

  /** BrainOrb at the door with his 06:00 words, once a run of the step. */
  function stage(): void {
    if (stagedTried) return;
    stagedTried = true;
    if (staged) return;
    const info = ctx.npcs.list().find((npc) => npc.id === BRAINORB);
    before = info ? { x: info.x, z: info.z, facing: info.facing, hidden: !info.visible } : null;
    if (!ctx.npcs.moveTo(BRAINORB, DAWN_BRAINORB.x, DAWN_BRAINORB.z, DAWN_BRAINORB.facing)) {
      return;
    }
    staged = true;
    ctx.npcs.setHidden(BRAINORB, false);
    ctx.npcs.setLines(BRAINORB, DAWN.brainorb);
  }

  /** BrainOrb back where he stood, with his own words; only if this part moved him. */
  function release(): void {
    if (!staged) return;
    staged = false;
    if (before) {
      ctx.npcs.moveTo(BRAINORB, before.x, before.z, before.facing);
      if (before.hidden) ctx.npcs.setHidden(BRAINORB, true);
    } else {
      ctx.npcs.home(BRAINORB);
    }
    const lines = NPCS.find((def) => def.id === BRAINORB)?.lines;
    if (lines) ctx.npcs.setLines(BRAINORB, lines);
  }

  const offs = [
    ctx.events.on('notice-checked', (data) => {
      if (found()) return;
      const lgtm = (data as Partial<NoticeChecked> | undefined)?.lgtm === true;
      ctx.flags.set(lgtm ? 'notice-lgtm' : 'notice');
    }),
    ctx.events.on('shipping-read', () => {
      ctx.flags.set('shipping');
    }),
    ctx.story.onStart((id) => {
      if (id === DAWN_STEP) stagedTried = false;
      if (!AT_THE_DOOR.has(id)) release();
    }),
  ];

  return {
    update(): boolean {
      if (!active()) return false;
      stage();
      // Found in the room (or before a reload): the step ends as soon as the island runs.
      if (found()) ctx.story.complete(DAWN_STEP);
      return false;
    },
    prompt: () => null,
    notice(which: DawnNotice): boolean {
      const i = DAWN_CARDS.findIndex((card) => card.id === which);
      if (!active() || i < 0) return false;
      createDawnBoard(ctx.events.emit).seal(i);
      return true;
    },
    staged: () => staged,
    dispose(): void {
      for (const off of offs) off();
      release();
    },
  };
}
