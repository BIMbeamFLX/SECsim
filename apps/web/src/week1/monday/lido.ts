/**
 * Monday's Walk (docs/W1-DEMO-SPEC.md rows 8 to 10; TECH-WALK sections 2, 3 and 5), P3b's part
 * of the week 1 hub.
 * - `to-lido`: Gigi waits by the cowork door. E at him is the director's; its beat `lido` lets
 *   the white rabbit hop out beside him and look back ("rabbit-door"), then cuts to the Lido at
 *   half four ("lido-cut").
 * - `rent-kick`: the crew waits at the promenade pickup. E rents a kick for 500 sats and
 *   mounts the player. A reload finds the kick paid (flag `kick`) so nobody pays twice.
 * - From the moment the kick rolls, the rabbit leads 12 m ahead along the measured route, and
 *   the crew takes the row's other kicks and rides along (walk/riders.ts, the NPC system's ride).
 *   The ride's lines (walk/walk.ts) count from the pickup; they show one at a time once the kick
 *   beat is over, in `follow-rabbit`, which ends at 981 m, where the beat `camara` cuts to the
 *   barbecue (P3a's "camara-cut").
 * - The cut to the barbecue shows the rabbit hole, a still inside the tunnel (world/walk/still.ts).
 * - On the stage the rabbit sits by Franchovy at the grill table, the smoke step's target, then
 *   is gone (TECH-WALK section 5).
 * Any step the Walk does not own puts back what it placed: the riders, the kick, the rabbit.
 *
 * - At 450 m the cruise herd blocks the Passeio (walk/herd.ts): a temporary box through the
 *   physics world, the ambient crowd held off, progress capped at its front. E rings the bell
 *   within 8 m. At riding speed the bell rings automatically before the rabbit reaches them.
 * The riders and the kick-off: the kick-off's staging lets go of the cohort when `to-lido`
 * starts, and the riders mount only at the rental. A jump back to `hear-kickoff` runs the
 * kick-off's staging first: its sit and moveTo take the riders off their kicks, so the Walk's
 * release finds them no longer riding and leaves them where the kick-off put them.
 */
import type { GroundPoint } from '../../objectives/logic';
import { OBJECTIVES } from '../../objectives/data';
import { kickRental } from '../../vehicles/kick';
import {
  type CrewHold,
  holdAsIs,
  releaseCrew,
  returnRiders,
  stageCrew,
} from '../../walk/crew';
import { createHerd, herdBlock, type HerdOutput, type HerdState, stepHerd } from '../../walk/herd';
import {
  clearLines,
  createLineQueue,
  nextLine,
  queueLines,
  sayNow,
  speakerName,
} from '../../walk/lines';
import { locateWalk } from '../../walk/locate';
import {
  createRabbit,
  perchRabbit,
  RABBIT,
  rabbitLane,
  type RabbitState,
  stepRabbit,
} from '../../walk/rabbit';
import { RIDER_SLOTS, type RidersState, stepRiders } from '../../walk/riders';
import { counterDistanceM } from '../../walk/rental';
import {
  makeWalkRoute, PICKUP, PICKUP_M, rentalLimit, routeHeading, WALK_START, type WalkRoute,
} from '../../walk/route';
import { createWalk, finishTunnel, stepWalk, type WalkState } from '../../walk/walk';
import { BELL, KICK_SCOOTER, RENTAL_ROW } from '../../walk/walk.data';
import { PRICES } from '../../wallet/prices.data';
import { setCrowdHold } from '../../world/layers/crowd';
import { createHerdView } from '../../world/walk/herd';
import { createPortal } from '../../world/walk/portal';
import { createWorldRabbit } from '../../world/walk/rabbit';
import { createRentalRow } from '../../world/walk/rental';
import { createRiderView } from '../../world/walk/riders';
import { installSolids } from '../../world/walk/solids';
import { createTunnelStill } from '../../world/walk/still';
import type { MondayDebug, Week1Context, Week1Part } from '../types';

/** The Walk's steps; the start of any other puts back what the Walk placed. */
export const WALK_STEPS: ReadonlySet<string> = new Set(['to-lido', 'rent-kick', 'follow-rabbit']);
/** The step the Lido cut lands on, and the cut's caption. */
const LANDS_ON = 'rent-kick';
const CAPTION = '16:30 · Lido';

/** What the Walk shows: the prompt at the row, and the chip while the rabbit leads. */
export const LIDO_UI = {
  unlock: `E · Rent scooter · ${PRICES.eScooter.value} sats`,
  /** A reload after paying: the kick flag says so. */
  unlockPaid: 'E · Take scooter · paid',
  chip: 'Follow the white rabbit',
  /** At a blocking herd, within 8 m of its front. */
  bell: `${BELL.key} · Ring the bell (${BELL.sound})`,
  /** The bell in the subtitle box, a sound word without a speaker. */
  ring: `${BELL.sound}! ${BELL.sound}!`,
} as const;

/** Owner of the herd's crowd hold (world/layers/crowd.ts setCrowdHold). */
export const HERD_HOLD = 'walk-herd';

/**
 * The rabbit on the stage: on PERCH_ON it sits offsetM from the step's target (the grill), on the
 * player's side, if the target stands within nearM of the player; the cast may take waitS to
 * stand there. The next step takes it away.
 */
export const PERCH = { on: 'follow-smoke', offsetM: 1.2, nearM: 60, waitS: 2 } as const;

/**
 * The rabbit at the cowork door, metres, seen from the player looking at Gigi: `backM` away from
 * the player, `sideM` to the player's right. It starts behind Gigi, hidden by him as if it came
 * out of the door, and hops on behind him to his right, where it sits and looks back. A camera
 * that looks at Gigi from anywhere near the player keeps it in the picture, above the subtitles.
 */
export const DOOR = {
  from: { backM: 0.6, sideM: -0.2 },
  to: { backM: 1.6, sideM: 1.1 },
} as const;

/** How far the rabbit hops out of the door, metres. */
export const DOOR_RUN_M = Math.hypot(
  DOOR.to.backM - DOOR.from.backM,
  DOOR.to.sideM - DOOR.from.sideM,
);

/**
 * The run out of the door as a route the rabbit's own logic follows: it starts RABBIT.leadM
 * along, behind Gigi, and hops DOOR_RUN_M on, where it sits and turns to the player.
 */
export function doorRoute(gigi: GroundPoint, player: GroundPoint): WalkRoute {
  const dx = gigi.x - player.x;
  const dz = gigi.z - player.z;
  const length = Math.hypot(dx, dz);
  const away = length > 0.1 ? { x: dx / length, z: dz / length } : { x: 0, z: 1 };
  // The player's right while looking at Gigi (x east, z south).
  const right = { x: -away.z, z: away.x };
  const spot = ({ backM, sideM }: { backM: number; sideM: number }): GroundPoint => ({
    x: gigi.x + away.x * backM + right.x * sideM,
    z: gigi.z + away.z * backM + right.z * sideM,
  });
  const from = spot(DOOR.from);
  const to = spot(DOOR.to);
  const run = { x: (to.x - from.x) / DOOR_RUN_M, z: (to.z - from.z) / DOOR_RUN_M };
  return makeWalkRoute([
    [from.x - run.x * RABBIT.leadM, from.z - run.z * RABBIT.leadM],
    [from.x, from.z],
    [to.x, to.z],
  ]);
}

/** Monday's Walk. */
export function createLido(
  ctx: Week1Context,
): Week1Part & { readonly debug: Pick<MondayDebug, 'toLido' | 'unlock' | 'bell' | 'finishRide'> } {
  const lands = OBJECTIVES.find((def) => def.id === LANDS_ON);
  const row = createRentalRow(ctx.heightAt);
  ctx.scene.add(row.object);
  const view = createWorldRabbit();
  ctx.scene.add(view.object);
  const lines = createLineQueue();
  /** Ground under a point: decks and stairs where the physics knows them, near a height hint. */
  const groundAt = (x: number, z: number, yHint?: number): number => {
    const hint = yHint ?? ctx.heightAt(x, z);
    return typeof ctx.physics.groundBelow === 'function'
      ? ctx.physics.groundBelow(x, z, hint)
      : ctx.heightAt(x, z);
  };
  const riderView = createRiderView(ctx.npcs, groundAt);
  const herdView = createHerdView(groundAt);
  ctx.scene.add(herdView.object);
  // The tunnel's head wall at the route's end stands for good: a place of the world.
  const portal = createPortal(ctx.heightAt);
  ctx.scene.add(portal.object);
  const removePortal = installSolids(ctx.physics, portal.solids);
  // The stand's counter: the player walks round it; the camera does not pull in for it.
  const removeStand = installSolids(ctx.physics, row.solids, false);
  const still = createTunnelStill(ctx.container);

  /** off: nothing out; door: by the cowork door; rental: waiting at the Lido; ride: leading. */
  let phase: 'off' | 'door' | 'rental' | 'ride' | 'perch' = 'off';
  /** Seconds left to find the grill for the perch; 0 when none is due. */
  let perchS = 0;
  let rabbit: RabbitState | null = null;
  /** The ride's lines and progress, from the mount on; null before. */
  let walk: WalkState | null = null;
  /** The crew on kicks, from the mount on; null before. */
  let riders: RidersState | null = null;
  /** The rabbit's last ground height, metres. */
  let rabbitY: number | undefined;
  /** The cruise herd ahead, from the mount on; its last frame; the bell rung for the next. */
  let herd: HerdState | null = null;
  let herdOut: HerdOutput | null = null;
  let bellDue = false;
  /** Removes the herd's box from the physics world; null while none stands. */
  let unblock: (() => void) | null = null;
  let crowdHeld = false;
  /** The player's last distance along the route, metres. */
  let fixM = PICKUP_M;
  let crew = new Map<string, CrewHold>();
  /** True while the rental kick this part put out stands in the world. */
  let rented = false;
  /** A jump straight into the ride: mount once the director has put the player at the pickup. */
  let mountDue = false;

  const objective = (): string | null => ctx.story.objective();
  const nearRow = (): boolean => {
    const at = ctx.player();
    // Contactless pickup on the open promenade, including the old landing point.
    if (Math.hypot(at.x - PICKUP.x, at.z - PICKUP.z) <= 8) return true;
    if (Math.hypot(at.x - WALK_START.x, at.z - WALK_START.z) <= 8) return true;
    return Math.min(row.nearestM(at.x, at.z), counterDistanceM(at.x, at.z)) <= RENTAL_ROW.reachM;
  };

  /** The rental kick under the player, pointing along the route. */
  function rideKick(): void {
    const rental = kickRental();
    if (!rental) return;
    const at = ctx.player();
    const fix = locateWalk(at.x, at.z, fixM);
    if (!rental.riding) rental.ride(at.x, at.z, routeHeading(fix.alongM));
    rented = true;
  }

  /** Take the kick back if this part put one out; the vehicles get the player off first. */
  function returnKick(): void {
    if (!rented) return;
    kickRental()?.giveBack();
    rented = false;
  }

  /**
   * The ride starts where the player is now: the rabbit leads, the ride's lines count from the
   * pickup, and the crew takes the row's other kicks and rides along.
   */
  function lead(): void {
    const at = ctx.player();
    fixM = locateWalk(at.x, at.z, fixM).alongM;
    rabbit = createRabbit({ playerM: fixM });
    phase = 'ride';
    walk = createWalk(fixM);
    clearLines(lines);
    herd ??= createHerd();
    herdView.preload();
    still.preload();
    if (riders) return;
    // A jump into the ride had no staging at the pickup: hold the riders where they are.
    holdAsIs(ctx.npcs, RIDER_SLOTS.map((slot) => slot.id), crew);
    for (const npc of ctx.npcs.list()) {
      if (crew.has(npc.id) && npc.visible) row.take(npc.x, npc.z);
    }
    riders = riderView.start(fixM);
  }

  /** The herd's box goes, and with the herd gone the crowd's hold. */
  function clearHerd(gone: boolean): void {
    unblock?.();
    unblock = null;
    if (gone && crowdHeld) {
      setCrowdHold([], HERD_HOLD);
      crowdHeld = false;
    }
  }

  /** What the herd did this frame: its box, the crowd's hold, the bell in the box. */
  function onHerd(out: HerdOutput): void {
    for (const event of out.events) {
      if (event === 'spawn') {
        if (out.blocking) {
          unblock = installSolids(ctx.physics, [herdBlock((x, z) => groundAt(x, z))], false);
        }
        setCrowdHold(out.holds, HERD_HOLD);
        crowdHeld = true;
      } else if (event === 'bell' || event === 'timeout') {
        clearHerd(false);
        if (event === 'bell') sayNow(lines, { who: 'sound', text: LIDO_UI.ring });
      } else if (event === 'gone') {
        clearHerd(true);
      }
    }
  }

  /** Take the riders off their kicks and put them back as they were before the Walk. */
  function stopRiders(): void {
    returnRiders(ctx.npcs, crew, riderView.stop());
    riders = null;
  }

  /** E at the row: pay once, take a kick out of the row, ride it, end the step. */
  function unlock(): boolean {
    if (objective() !== LANDS_ON) return false;
    if (!ctx.flags.has('kick')) {
      ctx.wallet.pay('e-scooter', PRICES.eScooter.value);
      ctx.flags.set('kick');
    }
    const at = ctx.player();
    row.take(at.x, at.z);
    // Look down the promenade on pickup, not back at the booth. Camera forward
    // is -Z, vehicle forward is +Z. Keep the player's position on the pavement.
    ctx.placePlayer(at.x, at.z, routeHeading(locateWalk(at.x, at.z, fixM).alongM) + Math.PI);
    rideKick();
    lead();
    ctx.story.complete(LANDS_ON);
    return true;
  }

  /** Beat `lido`: the rabbit hops out beside Gigi and looks back. */
  function toDoor(): void {
    const at = ctx.player();
    const gigi = ctx.npcs.list().find((npc) => npc.id === 'gigi') ?? at;
    rabbit = createRabbit({ route: doorRoute(gigi, at), playerM: 0 });
    phase = 'door';
    view.preload();
  }

  /** `rent-kick`: the row full, the crew by it, the rabbit waiting 12 m down the route. */
  function toRental(): void {
    returnKick();
    stopRiders();
    stopHerd();
    row.reset();
    releaseCrew(ctx.npcs, crew);
    crew = stageCrew(ctx.npcs);
    fixM = PICKUP_M;
    rabbit = createRabbit({ playerM: fixM });
    walk = null;
    mountDue = false;
    clearLines(lines);
    phase = 'rental';
    view.preload();
  }

  /** `follow-rabbit`: the ride's lines show; a jump mounts the player first. */
  function toRide(): void {
    // A jump: the director puts the player at the pickup, so mount on the next frame.
    if (phase !== 'ride') mountDue = true;
  }

  /** The herd goes: its box, its hold and its figures. */
  function stopHerd(): void {
    herd = null;
    herdOut = null;
    bellDue = false;
    clearHerd(true);
    herdView.hide();
  }

  /** Put back what the Walk placed; nothing to do when it placed nothing. */
  function release(): void {
    perchS = 0;
    if (phase === 'off' && crew.size === 0 && !rented && !mountDue && !riders && !herd) return;
    phase = 'off';
    rabbit = null;
    walk = null;
    mountDue = false;
    view.hide();
    clearLines(lines);
    stopRiders();
    stopHerd();
    releaseCrew(ctx.npcs, crew);
    returnKick();
    row.reset();
  }

  const offStart = ctx.story.onStart((id) => {
    if (id === 'to-lido') {
      // A jump back puts the Lido away first. Gigi's own spot by the cowork door: the kick-off
      // let go of him when the match began; this only puts him back if something moved him.
      release();
      ctx.npcs.home('gigi');
      view.preload();
    } else if (id === LANDS_ON) {
      toRental();
    } else if (id === 'follow-rabbit') {
      toRide();
    } else if (id === PERCH.on) {
      release();
      perchS = PERCH.waitS;
      view.preload();
    } else if (!WALK_STEPS.has(id)) {
      release();
    }
  });

  /** Where the perch step's target stands: an NPC shown, or a point; null if none. */
  function perchTarget(): GroundPoint | null {
    const target = OBJECTIVES.find((def) => def.id === PERCH.on)?.target;
    if (!target) return null;
    if (target.kind === 'point') return { x: target.x, z: target.z };
    if (target.kind !== 'npc') return null;
    const npc = ctx.npcs.list().find((item) => item.id === target.id && item.visible);
    return npc ? { x: npc.x, z: npc.z } : null;
  }

  /** Sit the rabbit by the grill once its target stands near the player; give up after waitS. */
  function perch(dt: number): void {
    perchS = Math.max(perchS - dt, 0);
    const target = perchTarget();
    const at = ctx.player();
    const away = target ? Math.hypot(at.x - target.x, at.z - target.z) : Infinity;
    if (!target || away > PERCH.nearM) return;
    perchS = 0;
    const k = PERCH.offsetM / Math.max(away, 1e-6);
    const x = target.x + (at.x - target.x) * k;
    const z = target.z + (at.z - target.z) * k;
    rabbit = createRabbit({ playerM: 0 });
    perchRabbit(rabbit, x, z, Math.atan2(at.x - x, at.z - z));
    rabbitY = undefined;
    phase = 'perch';
  }

  /** One frame of the rabbit, the ride and its lines. */
  function step(dt: number): void {
    if (perchS > 0 && objective() === PERCH.on) perch(dt);
    if (mountDue && objective() === 'follow-rabbit') {
      mountDue = false;
      const at = ctx.player();
      row.take(at.x, at.z);
      rideKick();
      lead();
    }
    if (phase === 'off' || !rabbit) return;
    const at = ctx.player();
    if (phase === 'perch') {
      const sitting = stepRabbit(rabbit, dt, { playerM: 0, playerX: at.x, playerZ: at.z });
      rabbitY = groundAt(sitting.x, sitting.z, rabbitY);
      view.show(sitting, rabbitY);
      return;
    }
    let playerM = phase === 'door' ? DOOR_RUN_M : PICKUP_M;
    let astray = false;
    /** A blocking herd's front holds progress; a parted herd lets the rabbit weave. */
    let capM: number | undefined;
    let weave: HerdOutput['span'] = null;
    if (phase === 'ride') {
      const fix = locateWalk(at.x, at.z, fixM);
      // A route snap or restored position is not a moving scooter.
      const advance = fix.alongM - fixM;
      const speed = dt > 0 && advance <= dt * (KICK_SCOOTER.topSpeedMps + 2) ? advance / dt : 0;
      fixM = fix.alongM;
      playerM = fix.alongM;
      if (rented) kickRental()?.limit(rentalLimit(fix.alongM));
      if (herd) {
        herdOut = stepHerd(herd, dt, {
          playerM, offsetM: fix.offsetM, bell: bellDue, speedMps: speed,
        });
        bellDue = false;
        onHerd(herdOut);
        herdView.show(herdOut.figures, dt, at);
        capM = herdOut.capM;
        weave = herdOut.span;
      }
      if (walk) {
        const out = stepWalk(walk, { alongM: fix.alongM, offsetM: fix.offsetM, capM });
        queueLines(lines, out.lines);
        playerM = out.alongM;
        astray = out.astray;
        if (out.enterTunnel) {
          clearLines(lines);
          if (objective() === 'follow-rabbit') ctx.story.complete('follow-rabbit');
        }
      }
    }
    const pose = stepRabbit(rabbit, dt, {
      playerM,
      playerX: at.x,
      playerZ: at.z,
      astray,
      capM,
      weave,
      laneM: phase === 'ride' ? rabbitLane(rabbit.alongM) : 0,
    });
    rabbitY = groundAt(pose.x, pose.z, rabbitY);
    view.show(pose, rabbitY, phase === 'ride');
    if (riders) riderView.show(stepRiders(riders, dt, { playerM, capM, astray }), at);
    // The kick beat has the box first: the ride's lines show from `follow-rabbit` on.
    const line = objective() === 'follow-rabbit' ? nextLine(lines, dt, playerM) : null;
    if (line) ctx.say(speakerName(line.who), line.text);
  }

  return {
    update(dt: number, interact: boolean): boolean {
      const ring = interact && phase === 'ride' && herdOut?.canRing === true;
      if (ring) bellDue = true;
      const took =
        ring ||
        (interact && objective() === LANDS_ON && phase === 'rental' && nearRow() && unlock());
      step(dt);
      return took;
    },
    prompt(): string | null {
      if (phase === 'ride' && herdOut?.canRing) return LIDO_UI.bell;
      if (objective() !== LANDS_ON || phase !== 'rental' || !nearRow()) return null;
      return ctx.flags.has('kick') ? LIDO_UI.unlockPaid : LIDO_UI.unlock;
    },
    act(action: string): boolean {
      if (action === 'rabbit-door') {
        toDoor();
        return true;
      }
      if (action === 'lido-cut') {
        const at = lands?.startAt;
        if (!at || lands.hours === undefined) return false;
        void ctx.cut({ caption: CAPTION, hours: lands.hours, ...at });
        return true;
      }
      if (action === 'camara-cut' && walk) {
        // Through the rock: the rabbit is in its hole, the barbecue takes over. The player
        // gets off the kick now, under the still: a rolling kick only brakes on the cut's own
        // dismount, so the cut would move the hidden walker and leave the player at the mouth.
        finishTunnel(walk);
        still.show();
        stopRiders();
        returnKick();
        return true;
      }
      return false;
    },
    chip(): string | null {
      if (objective() === LANDS_ON && phase === 'rental' && nearRow()) {
        return ctx.flags.has('kick') ? 'Your scooter is ready' : 'Scooter pickup · Lido';
      }
      return objective() === 'follow-rabbit' ? LIDO_UI.chip : null;
    },
    debug: {
      toLido: () => objective() === 'to-lido' && ctx.story.complete('to-lido'),
      unlock,
      bell(): boolean {
        if (phase !== 'ride' || !herdOut?.canRing) return false;
        bellDue = true;
        return true;
      },
      finishRide: () => objective() === 'follow-rabbit' && ctx.story.complete('follow-rabbit'),
    },
    dispose(): void {
      offStart();
      row.dispose();
      view.dispose();
      riderView.dispose();
      stopHerd();
      herdView.dispose();
      removePortal();
      removeStand();
      portal.dispose();
      still.hide();
    },
  };
}
