import { type InstancedMesh, type Object3D, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { NpcSystem } from '../src/npc/system';
import { OBJECTIVES } from '../src/objectives/data';
import { lineSeconds } from '../src/objectives/logic';
import type { PhysicsWorld } from '../src/physics/world';
import { type KickRental, provideKickRental } from '../src/vehicles/kick';
import { HERD, HERD_FRONT_M } from '../src/walk/herd';
import { BELL_CAPTION_S, CALL_STALE_M, LINE_GAP_S } from '../src/walk/lines';
import { RIDER_SLOTS } from '../src/walk/riders';
import {
  CUT_AT_M,
  PICKUP_M,
  rentalLimit,
  routeHeading,
  routePoint,
  SLOW_ZONE,
  WALK_ROUTE_LENGTH_M,
  WALK_START,
} from '../src/walk/route';
import {
  BANTER_AT_M, KICK_SCOOTER, RENTAL_ROW, TURN_CALLS, WALK_BANTER, WALK_CREW,
} from '../src/walk/walk.data';
import { createW1Flags } from '../src/week1/flags';
import {
  createLido,
  DOOR,
  DOOR_RUN_M,
  doorRoute,
  HERD_HOLD,
  LIDO_UI,
  PERCH,
  WALK_STEPS,
} from '../src/week1/monday/lido';
import type { Week1Context } from '../src/week1/types';
import { crowdHolds } from '../src/world/layers/crowd';
import { stageNpcs } from './stage-npcs';

/** The rental kick of the vehicles, as a log. */
function fakeRental() {
  const rides: { x: number; z: number; heading: number }[] = [];
  const limits: (number | null)[] = [];
  let backs = 0;
  let riding = false;
  const port: KickRental = {
    ride(x, z, heading) {
      rides.push({ x, z, heading });
      riding = true;
      return true;
    },
    giveBack() {
      backs += 1;
      riding = false;
    },
    get riding() {
      return riding;
    },
    limit(mps) {
      if (limits.at(-1) !== mps) limits.push(mps);
    },
  };
  return { port, rides, limits, backs: () => backs };
}

let rental = fakeRental();
let undo: () => void = () => {};
beforeEach(() => {
  rental = fakeRental();
  undo = provideKickRental(rental.port);
});
afterEach(() => undo());

/** A physics world that logs the boxes the Walk installs and removes. */
function fakePhysics() {
  interface Desc {
    half: number[];
    at: number[];
    groups?: number;
    setTranslation(x: number, y: number, z: number): Desc;
    setRotation(q: unknown): Desc;
    setCollisionGroups(groups: number): Desc;
  }
  const standing = new Set<Desc>();
  const physics = {
    rapier: {
      ColliderDesc: {
        cuboid(hx: number, hy: number, hz: number): Desc {
          const desc: Desc = {
            half: [hx, hy, hz],
            at: [0, 0, 0],
            setTranslation(x, y, z) {
              desc.at = [x, y, z];
              return desc;
            },
            setRotation: () => desc,
            setCollisionGroups(groups) {
              desc.groups = groups;
              return desc;
            },
          };
          return desc;
        },
      },
    },
    world: {
      createCollider(desc: Desc): Desc {
        standing.add(desc);
        return desc;
      },
      removeCollider(desc: Desc): void {
        standing.delete(desc);
      },
    },
  };
  /** The herd's boxes (6 x 2 x 2 m) among them; the portal's three stand for good. */
  const herd = () => new Set([...standing].filter((desc) => desc.half.join() === '3,1,1'));
  return { physics: physics as unknown as PhysicsWorld, standing, herd };
}

/**
 * The stand-in with the NPC system's ride and dismount: list() shows a rider where its last pose
 * put it; moveTo and sit take it off first, as the NPC system does.
 */
function withRides(stand: ReturnType<typeof stageNpcs>) {
  const rides = new Map<string, { x: number; z: number; vehicle: Object3D }>();
  const npcs = {
    ...stand.npcs,
    list: () =>
      stand.npcs.list().map((npc) => {
        const ride = rides.get(npc.id);
        return ride ? { ...npc, x: ride.x, z: ride.z } : npc;
      }),
    moveTo(id: string, x: number, z: number, facing?: number): boolean {
      rides.delete(id);
      return stand.npcs.moveTo(id, x, z, facing);
    },
    sit(id: string, seat: Parameters<typeof stand.npcs.sit>[1]): boolean {
      rides.delete(id);
      return stand.npcs.sit(id, seat);
    },
    ride(id: string, vehicle: Object3D, pose: { x: number; z: number }): boolean {
      const npc = stand.npcs.list().find((item) => item.id === id);
      if (!npc?.visible) return false;
      rides.set(id, { x: pose.x, z: pose.z, vehicle });
      return true;
    },
    dismount: (id: string): boolean => rides.delete(id),
  };
  return { ...stand, npcs, rides };
}

/**
 * The Walk over recording ports: a story whose `start` runs the listeners and whose complete
 * clears the step, as a beat does; the stand-in NPC system; a player the test moves.
 */
function walkPart(
  ids: readonly string[] = ['gigi', 'bitblitboi', 'shadrach', 'pablo'],
  physics = {} as PhysicsWorld,
) {
  const scene = new Scene();
  const npcs = withRides(stageNpcs(ids));
  const log: string[] = [];
  const said: { t: number; line: string }[] = [];
  const paid: [string, number][] = [];
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null };
  const player = { x: WALK_START.x, z: WALK_START.z };
  const flags = createW1Flags(null);
  let clock = 0;
  const ctx = {
    scene,
    container: {} as HTMLElement,
    heightAt: () => 0,
    physics,
    npcs: npcs.npcs as unknown as NpcSystem,
    story: {
      objective: () => story.objective,
      complete(id: string) {
        log.push(`complete ${id}`);
        story.objective = null;
        return true;
      },
      passed: () => false,
      day: () => 'monday',
      onStart(listener: (id: string) => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    flags,
    wallet: {
      pay(what: string, sats: number) {
        paid.push([what, sats]);
        return 'paid' as const;
      },
    },
    taxi: { know: () => {} },
    player: () => ({ ...player, riding: rental.port.riding }),
    placePlayer: () => {},
    setTime: () => {},
    say: (speaker: string, text: string) => said.push({ t: clock, line: `${speaker}: ${text}` }),
    toast: () => {},
    award: () => false,
    enterInterior: () => false,
    cut(shot: { caption: string }) {
      log.push(`cut ${shot.caption}`);
      return Promise.resolve();
    },
    events: { emit: () => {}, on: () => () => {} },
    flatDoor: () => null,
  } satisfies Week1Context;
  const part = createLido(ctx);
  return {
    part,
    scene,
    npcs,
    log,
    said,
    paid,
    flags,
    player,
    story,
    start(id: string): void {
      story.objective = id;
      for (const listener of [...listeners]) listener(id);
    },
    /** Frames of dt seconds; E only on the first when `press`. */
    run(seconds: number, press = false, dt = 1 / 30): boolean[] {
      const took: boolean[] = [];
      for (let t = 0; t < seconds - 1e-9; t += dt) {
        clock += dt;
        took.push(part.update(dt, press && t === 0));
      }
      return took;
    },
    /** Parked kicks of the row. */
    parked: (): number => (scene.getObjectByName('walk:rental-kicks') as InstancedMesh).count,
    /** The rabbit as it shows: the code-built model in a world without pictures. */
    rabbit: (): Object3D => scene.getObjectByName('white-rabbit') as Object3D,
  };
}

let open: ReturnType<typeof walkPart>[] = [];
afterEach(() => {
  for (const world of open) world.part.dispose();
  open = [];
});
function made(world = walkPart()): ReturnType<typeof walkPart> {
  open.push(world);
  return world;
}

describe("Monday's Walk", () => {
  it('lets the rabbit hop out from behind Gigi and sit behind him, right, looking back', () => {
    const world = made();
    // Gigi is figure 0 of the stand-in, at (0, -50); the player comes from the south-west.
    world.player.x = -4;
    world.player.z = -46;
    world.start('to-lido');
    expect(world.part.act('rabbit-door')).toBe(true);
    world.run(1);
    const route = doorRoute({ x: 0, z: -50 }, world.player);
    const end = route.points[route.points.length - 1];
    const start = route.points[1];
    expect(Math.hypot(start.x, start.z + 50)).toBeLessThan(1);
    // Away from the player and to the right: (x east, z south), looking north-east.
    const away = { x: 4 / Math.hypot(4, 4), z: -4 / Math.hypot(4, 4) };
    const right = { x: -away.z, z: away.x };
    const run = { x: end.x - start.x, z: end.z - start.z };
    expect(Math.hypot(run.x, run.z)).toBeCloseTo(DOOR_RUN_M, 9);
    expect(run.x * away.x + run.z * away.z).toBeCloseTo(DOOR.to.backM - DOOR.from.backM, 9);
    expect(run.x * right.x + run.z * right.z).toBeCloseTo(DOOR.to.sideM - DOOR.from.sideM, 9);
    // It starts behind Gigi, hidden by him, and sits beyond him: never between him and the player.
    expect(start.x * away.x + (start.z + 50) * away.z).toBeGreaterThan(0);
    expect(end.x * away.x + (end.z + 50) * away.z).toBeGreaterThan(1);
    const rabbit = world.rabbit();
    expect(rabbit.visible).toBe(true);
    expect(Math.hypot(rabbit.position.x - end.x, rabbit.position.z - end.z)).toBeLessThan(0.2);
    // Sitting, it turns to the player on its hop-turns.
    world.run(2.5);
    const toPlayer = Math.atan2(world.player.x - end.x, world.player.z - end.z);
    expect(Math.cos(world.rabbit().rotation.y - toPlayer)).toBeGreaterThan(0.9);
  });

  it('stands the crew by the full row and unlocks a kick for 500 sats with one E', () => {
    const world = made();
    world.start('rent-kick');
    for (const { id, at } of WALK_CREW) {
      expect([world.npcs.at(id).x, world.npcs.at(id).z]).toEqual([at.x, at.z]);
      expect(world.npcs.at(id).visible).toBe(true);
    }
    expect(world.parked()).toBe(RENTAL_ROW.count);
    world.player.x = WALK_START.x + 20;
    expect(world.part.prompt()).toBeNull();
    world.player.x = WALK_START.x;
    expect(world.part.prompt()).toBe(LIDO_UI.unlock);
    expect(world.part.chip?.()).toBe('Scooter pickup · Lido');

    expect(world.run(0.1, true)[0]).toBe(true);
    expect(world.paid).toEqual([['e-scooter', 500]]);
    expect(world.flags.has('kick')).toBe(true);
    expect(world.log).toContain('complete rent-kick');
    // The crew takes the row's other three kicks and rides along.
    expect(world.parked()).toBe(RENTAL_ROW.count - 1 - RIDER_SLOTS.length);
    expect([...world.npcs.rides.keys()].sort()).toEqual(RIDER_SLOTS.map((r) => r.id).sort());
    expect(rental.rides).toHaveLength(1);
    expect(rental.rides[0].x).toBe(WALK_START.x);
    expect(Math.cos(rental.rides[0].heading - routeHeading(0))).toBeGreaterThan(0.9);
    // The kick beat plays: no step, so E does nothing more.
    expect(world.run(0.1, true)[0]).toBe(false);
    expect(world.paid).toHaveLength(1);
  });

  it('offers E on the open promenade without entering the passage', () => {
    const world = made();
    world.start('rent-kick');
    world.player.z = WALK_START.z - 6;
    expect(world.part.prompt()).toBe(LIDO_UI.unlock);
    expect(world.run(0.1, true)[0]).toBe(true);
    expect(world.paid).toEqual([['e-scooter', 500]]);
    expect(world.flags.has('kick')).toBe(true);
  });

  it('never charges twice: after a reload the row says paid', () => {
    const world = made();
    world.flags.set('kick');
    world.start('rent-kick');
    expect(world.part.prompt()).toBe(LIDO_UI.unlockPaid);
    expect(world.part.debug.unlock()).toBe(true);
    expect(world.paid).toEqual([]);
    expect(rental.rides).toHaveLength(1);
  });

  it("says the ride's lines one at a time, the rabbit ahead, and ends the step at 981 m", () => {
    const world = made();
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    expect(world.part.chip?.()).toBe(LIDO_UI.chip);
    const dt = 1 / 30;
    let leadMax = -Infinity;
    for (let alongM = 0; alongM < WALK_ROUTE_LENGTH_M && world.story.objective; alongM += 10 * dt) {
      const at = routePoint(alongM);
      world.player.x = at.x;
      world.player.z = at.z;
      world.run(dt);
      const rabbit = world.rabbit();
      if (rabbit.visible && alongM > 20) {
        const ahead = Math.hypot(rabbit.position.x - at.x, rabbit.position.z - at.z);
        leadMax = Math.max(leadMax, ahead);
      }
    }
    expect(world.log.filter((entry) => entry === 'complete follow-rabbit')).toHaveLength(1);
    expect(world.said[0].line).toBe(`SHADRACH: ${TURN_CALLS[0].text}`);
    for (let i = 1; i < world.said.length; i += 1) {
      const text = world.said[i - 1].line.replace(/^[A-Z]*: /, '');
      const duration = text === LIDO_UI.ring ? BELL_CAPTION_S : lineSeconds(text) + LINE_GAP_S;
      expect(world.said[i].t - world.said[i - 1].t).toBeGreaterThan(duration - 0.05);
    }
    expect(world.said.every((entry) => !/^GIGI/.test(entry.line))).toBe(true);
    const calls = world.said.filter((entry) => entry.line.startsWith('SHADRACH: '));
    expect(calls.map((entry) => entry.line)).toEqual(
      expect.arrayContaining(TURN_CALLS.map((call) => `SHADRACH: ${call.text}`)),
    );
    // The lead is measured along the lane. Leave room for the lateral weave.
    expect(leadMax).toBeLessThan(13);
    expect(leadMax).toBeGreaterThan(9);
    expect(CUT_AT_M).toBeLessThan(WALK_ROUTE_LENGTH_M);
    // Gate hairpin, ramp, crest, then the last sharp bend. Release each time.
    expect(rental.limits).toEqual([3.5, null, 3.5, null, 3.5, null, SLOW_ZONE.kickMps, null]);
  });

  it('holds the lines through the kick beat and drops a call whose bend lies far behind', () => {
    const near = made();
    near.start('rent-kick');
    near.run(0.1, true);
    near.run(5);
    expect(near.said).toEqual([]);
    near.start('follow-rabbit');
    near.run(0.1);
    expect(near.said[0]?.line).toBe(`SHADRACH: ${TURN_CALLS[0].text}`);

    const far = made();
    far.start('rent-kick');
    far.run(0.1, true);
    const on = routePoint(BANTER_AT_M[0] + 5);
    far.player.x = on.x;
    far.player.z = on.z;
    far.run(0.1);
    expect(BANTER_AT_M[0] + 5).toBeGreaterThan(TURN_CALLS[0].atM + CALL_STALE_M);
    far.start('follow-rabbit');
    far.run(0.1);
    expect(far.said.map((entry) => entry.line)).toEqual([
      `BITBLITBOI: ${WALK_BANTER[0][0].text}`,
    ]);
  });

  it('lets a turn call go before the banter that waits', () => {
    const world = made();
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    // Banter 0 starts, then the player is at the next bend before its last line.
    const banter = routePoint(BANTER_AT_M[0] + 1);
    world.player.x = banter.x;
    world.player.z = banter.z;
    world.run(4);
    const call = routePoint(TURN_CALLS[1].atM + 1);
    world.player.x = call.x;
    world.player.z = call.z;
    world.run(12);
    const lines = world.said.map((entry) => entry.line);
    const at = lines.indexOf(`SHADRACH: ${TURN_CALLS[1].text}`);
    const last = lines.indexOf(`BITBLITBOI: ${WALK_BANTER[0][2].text}`);
    expect(at).toBeGreaterThan(0);
    expect(last).toBeGreaterThan(at);
  });

  it('puts back the crew, the kick and the rabbit once a step it does not own starts', () => {
    const world = made();
    const before = WALK_CREW.map(({ id }) => world.npcs.at(id));
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    world.run(1);
    expect(WALK_STEPS.has('follow-smoke')).toBe(false);
    world.start('follow-smoke');
    expect(WALK_CREW.map(({ id }) => world.npcs.at(id))).toEqual(before);
    expect(rental.backs()).toBe(1);
    expect(world.parked()).toBe(RENTAL_ROW.count);
    expect(world.rabbit().visible).toBe(false);
    // Nothing placed, nothing to put back.
    world.npcs.calls.length = 0;
    world.start('bedside-notes');
    expect(world.npcs.calls).toEqual([]);
    expect(rental.backs()).toBe(1);
  });

  it('leaves the figures alone on its first step, as the kick-off released them', () => {
    const world = made();
    world.start('to-lido');
    expect(world.npcs.calls).toEqual([]);
    expect(world.part.prompt()).toBeNull();
  });

  it('mounts the player at the gate when the story jumps straight into the ride', () => {
    const world = made();
    const before = WALK_CREW.map(({ id }) => world.npcs.at(id));
    world.start('follow-rabbit');
    expect(rental.rides).toEqual([]);
    world.run(0.1);
    expect(rental.rides).toHaveLength(1);
    expect([rental.rides[0].x, rental.rides[0].z]).toEqual([WALK_START.x, WALK_START.z]);
    expect(world.said[0]?.line).toBe(`SHADRACH: ${TURN_CALLS[0].text}`);
    // The riders start on their slots, far from where they stood, and go back there after.
    expect(world.npcs.rides.size).toBe(RIDER_SLOTS.length);
    expect(world.parked()).toBe(RENTAL_ROW.count - 1 - RIDER_SLOTS.length);
    world.start('follow-smoke');
    expect(world.npcs.rides.size).toBe(0);
    expect(WALK_CREW.map(({ id }) => world.npcs.at(id))).toEqual(before);
  });

  it('starts just before the tourists and rides through to the tunnel without stopping', () => {
    const { physics, herd } = fakePhysics();
    const world = made(walkPart(undefined, physics));
    const at = OBJECTIVES.find((step) => step.id === 'rent-kick')?.startAt;
    if (!at) throw new Error('missing pickup');
    Object.assign(world.player, { x: at.x, z: at.z });
    world.start('rent-kick');
    expect(world.part.prompt()).toBe(LIDO_UI.unlock);
    world.run(0.1, true);
    expect(rental.rides[0].heading).toBeCloseTo(routeHeading(PICKUP_M), 4);
    world.start('follow-rabbit');
    const dt = 1 / 30;
    let elapsed = 0;
    let alongM = PICKUP_M;
    while (alongM < CUT_AT_M + 1) {
      Object.assign(world.player, routePoint(alongM));
      world.run(dt);
      if (alongM >= HERD_FRONT_M - 8) expect(herd().size).toBe(0);
      alongM += dt * (rentalLimit(alongM) ?? KICK_SCOOTER.topSpeedMps);
      elapsed += dt;
    }
    expect(elapsed).toBeLessThan(55);
    expect(world.log).toContain('complete follow-rabbit');
    expect(world.said.map((entry) => entry.line)).toContain(`: ${LIDO_UI.ring}`);
    const guide = world.said.find(({ line }) => line.startsWith('TOURIST:'));
    expect(guide?.t).toBeLessThan(4);
    expect(world.said.some(({ line }) => line.includes('ramp'))).toBe(false);
    expect(world.said.some(({ line }) => line.includes('Sardine tin'))).toBe(true);
  });

  it('blocks at the cruise herd until the bell rings: a box, the crowd held off', () => {
    const { physics, standing, herd } = fakePhysics();
    const world = made(walkPart(undefined, physics));
    // The portal's wall and wings and the rental stand's counter stand from the start.
    expect(standing.size).toBe(4);
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    const dt = 1 / 30;
    const rideTo = (fromM: number, toM: number, speed = 10) => {
      for (let alongM = fromM; alongM < toM; alongM += speed * dt) {
        const at = routePoint(alongM);
        world.player.x = at.x;
        world.player.z = at.z;
        world.run(dt);
      }
    };
    rideTo(0, HERD.spawnM - 1);
    expect(herd().size).toBe(0);
    expect(world.part.prompt()).toBeNull();
    // Approach slowly to ring manually.
    rideTo(HERD.spawnM - 1, HERD_FRONT_M - 1, 3);
    // One box, 6 x 2 x 2 m, out of the camera's rays; the crowd keeps 60 m off.
    expect(herd().size).toBe(1);
    const [box] = herd();
    expect(box.groups).toBeDefined();
    expect(crowdHolds().some((hold) => hold.radiusM === HERD.holdRadiusM)).toBe(true);
    expect(world.part.prompt()).toBe(LIDO_UI.bell);
    expect(LIDO_UI.bell).toBe('E · Ring the bell (TRING)');
    // E rings the bell: the box goes, the bell shows, nothing else takes the E.
    expect(world.run(dt, true)).toEqual([true]);
    world.run(dt);
    expect(herd().size).toBe(0);
    expect(world.said.map((entry) => entry.line)).toContain(`: ${LIDO_UI.ring}`);
    expect(world.part.prompt()).toBeNull();
    expect(world.part.debug.bell()).toBe(false);
    // Past the herd it goes, and the crowd comes back.
    rideTo(HERD_FRONT_M - 1, HERD.dropM + 2);
    expect(crowdHolds().some((hold) => hold.radiusM === HERD.holdRadiusM)).toBe(false);
    world.part.dispose();
    expect(standing.size).toBe(0);
  });

  it('opens the herd by itself after 8 s, and takes box and hold away on release', () => {
    const { physics, herd } = fakePhysics();
    const world = made(walkPart(undefined, physics));
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    const front = routePoint(HERD_FRONT_M - 1);
    world.player.x = front.x;
    world.player.z = front.z;
    world.run(0.5);
    expect(herd().size).toBe(1);
    world.run(HERD.timeoutS - 1);
    expect(herd().size).toBe(1);
    expect(world.part.debug.bell()).toBe(true);
    world.run(1 / 30);
    expect(herd().size).toBe(0);

    const again = made(walkPart(undefined, fakePhysics().physics));
    again.start('rent-kick');
    again.run(0.1, true);
    again.start('follow-rabbit');
    const near = routePoint(HERD_FRONT_M - 1);
    again.player.x = near.x;
    again.player.z = near.z;
    again.run(HERD.timeoutS + 0.5);
    expect(again.said.map((entry) => entry.line)).not.toContain(`: ${LIDO_UI.ring}`);
    expect(again.part.prompt()).toBeNull();
    // A release while it blocks: nothing stays.
    const third = fakePhysics();
    const late = made(walkPart(undefined, third.physics));
    late.start('rent-kick');
    late.run(0.1, true);
    late.start('follow-rabbit');
    late.player.x = near.x;
    late.player.z = near.z;
    late.run(0.5);
    expect(third.herd().size).toBe(1);
    late.start('follow-smoke');
    expect(third.herd().size).toBe(0);
    expect(crowdHolds()).toEqual([]);
    expect(HERD_HOLD).toBe('walk-herd');
  });

  it('sits the rabbit by the grill on the stage, then it is gone', () => {
    // The "Follow the smoke" target: an NPC (figure 4 of the stand-in, at (40, -50)) or a point.
    const target = OBJECTIVES.find((def) => def.id === PERCH.on)?.target;
    const cook = target?.kind === 'npc' ? target.id : 'franchovy';
    const grill = target?.kind === 'point' ? { x: target.x, z: target.z } : { x: 40, z: -50 };
    const world = made(walkPart(['gigi', 'bitblitboi', 'shadrach', 'pablo', cook]));
    world.player.x = grill.x;
    world.player.z = grill.z + 30;
    world.start(PERCH.on);
    world.run(0.1);
    const rabbit = world.rabbit();
    expect(rabbit.visible).toBe(true);
    // On the player's side of the grill, 1.2 m from it.
    expect(rabbit.position.x).toBeCloseTo(grill.x, 6);
    expect(rabbit.position.z).toBeCloseTo(grill.z + PERCH.offsetM, 6);
    world.start('pay-poncha');
    world.run(0.1);
    expect(world.rabbit().visible).toBe(false);

    // A grill far from the player (the stage not built): no rabbit.
    const far = made(walkPart(['gigi', 'bitblitboi', 'shadrach', 'pablo', cook]));
    far.player.x = grill.x;
    far.player.z = grill.z + PERCH.nearM + 10;
    far.start(PERCH.on);
    far.run(PERCH.waitS + 0.5);
    expect(far.rabbit()?.visible ?? false).toBe(false);
  });

  it('answers its debug calls only on their own steps', () => {
    const world = made();
    const { toLido, unlock, bell, finishRide } = world.part.debug;
    expect([toLido(), unlock(), bell(), finishRide()]).toEqual([false, false, false, false]);
    world.start('to-lido');
    expect([unlock(), finishRide()]).toEqual([false, false]);
    expect(toLido()).toBe(true);
    world.start('follow-rabbit');
    expect(toLido()).toBe(false);
    expect(finishRide()).toBe(true);
    expect(world.log).toEqual(['complete to-lido', 'complete follow-rabbit']);
  });

  it('cuts to the Lido at half four on the beat, and takes the tunnel cut along', () => {
    const world = made();
    expect(world.part.act('lido-cut')).toBe(true);
    expect(world.log).toEqual(['cut 16:30 · Lido']);
    // No ride yet: the barbecue's cut is not the Walk's.
    expect(world.part.act('camara-cut')).toBe(false);
    world.start('rent-kick');
    world.run(0.1, true);
    world.start('follow-rabbit');
    world.run(0.1);
    const backs = rental.backs();
    // The cut places the player on foot: the Walk takes the kick back first, under the black.
    expect(world.part.act('camara-cut')).toBe(true);
    expect(rental.backs()).toBe(backs + 1);
    expect(world.part.act('unknown')).toBe(false);
  });
});
