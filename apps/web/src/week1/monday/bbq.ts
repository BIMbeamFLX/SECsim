/**
 * Monday's barbecue at Câmara de Lobos (docs/W1-DEMO-SPEC.md rows 11 to 14, 3.5): the stage,
 * the cast, Zé's poncha and the grey gentleman's photograph.
 *
 * The set and the cast go up as the cut to Câmara starts, 2 km from the end of the Walk: the hub
 * holds the parts while a cut runs, so they must stand before the screen clears. After a reload
 * or a jump the cast takes its places as the step starts and the set goes up once the player
 * stands at the deck. The set stands only while the player is there; the cast stays while a
 * step needs it there and goes home once the taxi has taken the player away (week1/cast.ts).
 * While the barbecue runs, the ambient crowd keeps off the deck: setCrowdHold is one global
 * list, so the barbecue sets it again as each of its steps starts (after the Walk's listener
 * lifts the herd's) and lifts it only if it set it.
 *
 * - "camara-cut": the cut from the end of the Walk to the stage exit at 17:30, 3 s of black.
 * - "follow-smoke": reach Franchovy; his beat "slip" runs "slip" (his slip for the week) and
 *   "photo" (the grey gentleman's flash and CLICK, the grey flyer's toast; he leaves).
 * - "pay-poncha": Zé calls the player over. E at the grill pays 3,000 sats (short: trusted),
 *   2 tells a story for free; Zé answers, then the beat "poncha" plays.
 * - "evening": the cut to the taxi lane at 20:00 ("taxi-home"), three skewers later, where a
 *   tourist sums up the fishing village.
 */
import { ponchaDeal, ponchaLines, ponchaPrompt, type PonchaWay } from '../../barbecue/barbecue';
import {
  BBQ_NAMES,
  type BbqLine,
  EVENING_GAG,
  GRILL_BEAT,
  PONCHA_REACH_M,
} from '../../barbecue/barbecue.data';
import { OBJECTIVES } from '../../objectives/data';
import { lineSeconds } from '../../objectives/logic';
import { inRect } from '../../world/heightfield';
import { setCrowdHold } from '../../world/layers/crowd';
import { installedStage, STAGE, STAGE_SPOTS } from '../../world/stage';
import { createCast } from '../cast';
import { chefStation } from '../../npc/chef';
import type { MondayDebug, Week1Context, Week1Cut, Week1Part } from '../types';
import { createGreyGentleman } from './grey';

/** The steps that play on the Câmara stage: the barbecue runs while one of them does. */
export const ON_STAGE: readonly string[] = ['follow-smoke', 'pay-poncha', 'taxi-home'];
/** String lights: on at dusk when the barbecue starts, full once the evening comes. */
export const BBQ_LAMPS = { dusk: 0.4, evening: 1 } as const;
/**
 * The cuts of the barbecue: the step each lands on, its caption and its seconds of black. The
 * tunnel holds 3 s (spec row 10, TECH-WALK 2: fade 0.45 s, 3 s black); 3.9 s in all fit the
 * camara beat. The evening keeps the day cut's own hold (calendar/cut.ts CUT.holdS).
 */
export const BBQ_CUTS = {
  camara: { landsOn: 'follow-smoke', caption: 'Câmara de Lobos', holdS: 3 },
  evening: { landsOn: 'taxi-home', caption: 'Three skewers later' },
} as const;
/** Passers-by keep out of this circle around the deck while the barbecue runs, metres. */
export const BBQ_CROWD_HOLD = {
  x: (STAGE.rect[0] + STAGE.rect[2]) / 2,
  z: (STAGE.rect[1] + STAGE.rect[3]) / 2,
  radiusM: 45,
} as const;
/** Pause after each line at the grill before the next, seconds. */
const LINE_GAP_S = 0.25;
/** Where meet() puts the player: this far from Franchovy towards the exit, metres. */
const MEET_M = 2;

/** True within the stage's reach: the player stands at the deck or close to it. */
function atStage(at: { x: number; z: number }): boolean {
  const [x0, z0, x1, z1] = STAGE.rect;
  const m = STAGE.reachM;
  return inRect([x0 - m, z0 - m, x1 + m, z1 + m], at.x, at.z);
}

/** Monday's barbecue. */
export function createBbq(
  ctx: Week1Context,
): Week1Part & { readonly debug: Pick<MondayDebug, 'meet' | 'poncha'> } {
  const startOf = (id: string) => OBJECTIVES.find((def) => def.id === id);
  const cast = createCast(ctx.npcs);
  const grey = createGreyGentleman(ctx.scene, ctx.container);
  /** A stage step runs, or the cut to Câmara is under way. */
  let staged = false;
  let crowdHeld = false;
  /** Lines at the grill still to say, and the seconds until the next may show. */
  let queue: BbqLine[] = [];
  let lineS = 0;
  /** The step that ends once the queue is through: the poncha is paid. */
  let completeAfter: string | null = null;
  /** 2 was pressed at the grill since the last frame. */
  let storyKey = false;

  /** Keep the crowd off the deck; again on each call, the list being shared. */
  function holdCrowd(): void {
    crowdHeld = true;
    setCrowdHold([BBQ_CROWD_HOLD]);
  }

  /** The cast at its places, the grey gentleman at his until he has left. */
  function castOn(): void {
    if (!cast.holding) {
      cast.stageBarbecue(true);
      chefStation(ctx.scene, { x: STAGE_SPOTS.ze.x, y: STAGE.deckY + 0.96, z: 819.6, drum: false });
    }
    if (!ctx.flags.has('photo')) grey.show();
  }

  /** Everyone goes home and the deck is free for the crowd again. */
  function castOff(): void {
    if (cast.holding) cast.stageBarbecue(false);
    chefStation(ctx.scene, null);
    grey.hide();
    if (crowdHeld) setCrowdHold([]);
    crowdHeld = false;
  }

  /** The string lights over the crew. */
  function lamps(level: number): void {
    installedStage()?.setLamps(level);
  }

  function mount(): void {
    const stage = installedStage();
    if (stage && !stage.mounted) stage.mount(ctx.scene, ctx.physics);
  }

  function say(lines: readonly BbqLine[]): void {
    queue.push(...lines);
  }

  /** Zé at the grill offers the poncha: his step, the player on foot within his reach. */
  function ponchaOffered(): boolean {
    if (ctx.story.objective() !== 'pay-poncha' || completeAfter !== null) return false;
    const me = ctx.player();
    const ze = STAGE_SPOTS.ze;
    return !me.riding && Math.hypot(me.x - ze.x, me.z - ze.z) <= PONCHA_REACH_M;
  }

  /** Pay for the poncha one way or the other; Zé answers, then the step ends. */
  function buy(how: PonchaWay): void {
    const deal = ponchaDeal(how);
    const outcome = deal.sats > 0 ? ctx.wallet.pay('poncha', deal.sats) : null;
    ctx.flags.set(deal.flag);
    queue = [...ponchaLines(how, outcome)];
    lineS = 0;
    completeAfter = 'pay-poncha';
  }

  /**
   * The cut to a step's start, at its hour, with a caption, and its seconds of black if given:
   * the hub hands the shot to the day cut as it is, which reads holdS (calendar/cut.ts CutShot).
   */
  function cutTo(landsOn: string, caption: string, holdS?: number): boolean {
    const lands = startOf(landsOn);
    if (!lands?.startAt || lands.hours === undefined) return false;
    const shot: Week1Cut & { holdS?: number } = { caption, hours: lands.hours, ...lands.startAt };
    if (holdS !== undefined) shot.holdS = holdS;
    void ctx.cut(shot);
    return true;
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Digit2' || event.repeat || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (ponchaOffered()) storyKey = true;
  };
  const keys = typeof window === 'undefined' ? null : window;
  keys?.addEventListener('keydown', onKey);

  const offStart = ctx.story.onStart((id) => {
    queue = [];
    completeAfter = null;
    if (!ON_STAGE.includes(id)) {
      if (staged || cast.holding || crowdHeld) {
        installedStage()?.unmount();
        castOff();
      }
      staged = false;
      return;
    }
    staged = true;
    lamps(id === 'taxi-home' ? BBQ_LAMPS.evening : BBQ_LAMPS.dusk);
    // The step's target stands on the stage (Franchovy, Zé): the cast takes its places now,
    // wherever the player is, so the beacon and the taxi point at Câmara.
    castOn();
    holdCrowd();
    if (id === 'pay-poncha') say(GRILL_BEAT);
    if (id === 'taxi-home') say(EVENING_GAG);
  });

  return {
    update(dt: number, interact: boolean): boolean {
      grey.update(dt);
      const stage = installedStage();
      if (staged) {
        if (atStage(ctx.player())) {
          mount();
          castOn();
        } else {
          // The set stands only where the player is; once the taxi has taken him home, the
          // cast goes home too.
          stage?.unmount();
          if (ctx.story.objective() === 'taxi-home' && cast.holding) castOff();
        }
      }
      stage?.update(dt);
      if (lineS > 0) lineS -= dt;
      if (lineS <= 0 && queue.length > 0) {
        const line = queue.shift() as BbqLine;
        ctx.say(BBQ_NAMES[line.who], line.text);
        lineS = lineSeconds(line.text) + LINE_GAP_S;
      } else if (lineS <= 0 && completeAfter !== null) {
        const id = completeAfter;
        completeAfter = null;
        ctx.story.complete(id);
      }
      const story = storyKey;
      storyKey = false;
      if (!ponchaOffered()) return false;
      if (interact) {
        buy('sats');
        return true;
      }
      if (story) buy('story');
      return false;
    },
    prompt: () => (ponchaOffered() ? ponchaPrompt() : null),
    act(action: string): boolean {
      if (action === 'camara-cut') {
        const { landsOn, caption, holdS } = BBQ_CUTS.camara;
        if (!cutTo(landsOn, caption, holdS)) return false;
        staged = true;
        lamps(BBQ_LAMPS.dusk);
        mount();
        castOn();
        holdCrowd();
      } else if (action === 'slip') {
        ctx.flags.set('slip');
      } else if (action === 'frame-photo') {
        grey.aim(ctx.player());
      } else if (action === 'photo') {
        grey.photo();
        ctx.flags.set('photo');
        ctx.toast('flyer');
      } else if (action === 'evening') {
        lamps(BBQ_LAMPS.evening);
        const { landsOn, caption } = BBQ_CUTS.evening;
        if (!cutTo(landsOn, caption)) ctx.setTime(startOf(landsOn)?.hours ?? 20);
      } else {
        return false;
      }
      return true;
    },
    debug: {
      meet(): boolean {
        if (ctx.story.objective() !== 'follow-smoke') return false;
        // Where a player walking up from the exit stops, looking at him.
        const spot = STAGE_SPOTS.franchovy;
        const away = Math.atan2(STAGE.exit.x - spot.x, STAGE.exit.z - spot.z);
        const x = spot.x + Math.sin(away) * MEET_M;
        const z = spot.z + Math.cos(away) * MEET_M;
        // Camera yaw: forward is (-sin yaw, -cos yaw), so looking back at him is the same angle.
        ctx.placePlayer(x, z, away);
        return ctx.story.complete('follow-smoke');
      },
      poncha(how: PonchaWay): boolean {
        if (ctx.story.objective() !== 'pay-poncha' || completeAfter !== null) return false;
        buy(how);
        return true;
      },
    },
    dispose(): void {
      offStart();
      keys?.removeEventListener('keydown', onKey);
      installedStage()?.unmount();
      castOff();
      grey.dispose();
    },
  };
}
