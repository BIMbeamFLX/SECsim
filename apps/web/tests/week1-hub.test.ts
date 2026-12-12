/**
 * The week 1 hub (src/week1, docs/W1-DEMO-SPEC.md 6.1 and 6.2): every action reaches every
 * part, the day cut lands at the flat door in the evening and plays out even when the Space
 * that skipped its beat started it, each step's help line shows once after the player was free
 * that long, the arrival's swap is booked once the ride is passed, the kick-off is staged while
 * its step runs, and P1's placeholder parts play the beats' actions plainly until Wave 2 fills
 * them.
 */
import { Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CUT } from '../src/calendar/cut';
import { EVENING } from '../src/calendar/days';
import { KICKOFF_PLACES } from '../src/kickoff/stage';
import { KICKOFF_SEATS } from '../src/npc/seats.data';
import type { NpcSystem } from '../src/npc/system';
import { OBJECTIVES } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import type { PhysicsWorld } from '../src/physics/world';
import { createWeek1, HELP_AFTER_S, type Week1, type Week1Ports } from '../src/week1';
import { BBQ_PLACES } from '../src/week1/friday/bbq';
import { createW1Flags } from '../src/week1/flags';
import { stageNpcs } from './stage-npcs';

/** While on, the heist's placeholder holds the input, as a filled part does with its panel. */
const heistHolds = vi.hoisted(() => ({ on: false }));
vi.mock('../src/week1/heist', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/week1/heist')>();
  return {
    ...real,
    createHeist: (ctx: Parameters<typeof real.createHeist>[0]) => {
      const part = real.createHeist(ctx);
      const update = part.update.bind(part);
      part.update = (dt, interact) => heistHolds.on || update(dt, interact);
      return part;
    },
  };
});

const DOOR = { x: 1, z: 885, yaw: Math.PI };
const def = (id: string) => OBJECTIVES.find((entry) => entry.id === id);

/** A key press as the window hears it. */
function keydown(code: string, repeat = false): Event {
  return Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
}

/**
 * A hub over recording ports: the story is a step id and a set of passed steps, unless a real
 * one is given; a step it completes is logged. Keys go to `keys`, where a listener added before
 * the hub hears them first. The NPCs log what they are told, unless others are given.
 */
function hub(
  options: {
    flags?: string[];
    door?: boolean;
    keys?: EventTarget;
    story?: Week1Ports['story'];
    npcs?: NpcSystem;
  } = {},
) {
  const log: string[] = [];
  const times: number[] = [];
  const placed: { x: number; z: number; yaw: number }[] = [];
  const blacks: number[] = [];
  const captions: (string | null)[] = [];
  const help: string[] = [];
  const arrived: string[] = [];
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null, day: 'monday', passed: new Set<string>() };
  let scripted = false;
  const keys = options.keys ?? new EventTarget();
  const npcs = options.npcs ?? ({
    setHidden: (id: string, hidden: boolean) => (log.push(`hide ${id} ${hidden}`), true),
    moveTo: (id: string) => (log.push(`move ${id}`), true),
    home: (id: string) => (log.push(`home ${id}`), true),
    list: () => [],
  } as unknown as NpcSystem);
  const flags = createW1Flags(null);
  const week1: Week1 = createWeek1(
    {
      scene: new Scene(),
      container: {} as HTMLElement,
      heightAt: () => 0,
      physics: {} as PhysicsWorld,
      npcs,
      story: options.story ?? {
        objective: () => story.objective,
        complete: (id) => (log.push(`complete ${id}`), false),
        passed: (id) => story.passed.has(id),
        day: () => story.day,
        onStart(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      flags,
      wallet: { pay: () => 'paid' },
      taxi: { know: () => {} },
      player: () => ({ x: 0, z: 0, riding: false }),
      placePlayer: (x, z, yaw) => placed.push({ x, z, yaw }),
      setTime: (hours) => times.push(hours),
      say: (speaker, text) => log.push(`say ${speaker}: ${text}`),
      toast: (item) => log.push(`toast ${item}`),
      award: () => false,
      enterInterior: () => false,
      flatDoor: () => (options.door === false ? null : DOOR),
    },
    {
      arrive: (day) => arrived.push(day),
      help: (by, line) => help.push(`${by}: ${line}`),
      scripted: () => scripted,
      flags: options.flags,
      screen: {
        setBlack: (value) => blacks.push(value),
        setCaption: (title) => captions.push(title),
      },
      keys,
    },
  );
  return {
    week1,
    story,
    flags,
    log,
    times,
    placed,
    blacks,
    captions,
    help,
    arrived,
    start(id: string): void {
      story.objective = id;
      for (const listener of [...listeners]) listener(id);
    },
    setScripted(value: boolean): void {
      scripted = value;
    },
    /** A key event as the window hears it. */
    press(event: Event): void {
      keys.dispatchEvent(event);
    },
    /** Space as the window hears it; a held key repeats. */
    pressSpace(repeat = false): void {
      keys.dispatchEvent(keydown('Space', repeat));
    },
    /** Frames of dt seconds, without E; `held`: something outside week 1 holds the input. */
    run(seconds: number, dt = 0.1, held = false): boolean[] {
      const holds: boolean[] = [];
      for (let t = 0; t < seconds - 1e-9; t += dt) holds.push(week1.update(dt, false, held));
      return holds;
    },
  };
}

let open: Week1[] = [];
afterEach(() => {
  for (const week1 of open) week1.dispose();
  open = [];
});
function made(world: ReturnType<typeof hub>): ReturnType<typeof hub> {
  open.push(world.week1);
  return world;
}

describe('the week 1 hub', () => {
  it('cuts to the flat door in the evening of the step day, holding the input meanwhile', () => {
    const world = made(hub());
    world.story.day = 'tuesday';
    expect(world.week1.act('day-cut')).toBe(true);
    expect(world.week1.prompt()).toBeNull();
    const held = world.run(2 * CUT.fadeS + CUT.holdS + 0.2);
    expect(held[0]).toBe(true);
    expect(held.at(-1)).toBe(false);
    expect(world.times).toEqual([EVENING.hours]);
    expect(world.placed).toEqual([DOOR]);
    expect(world.captions).toContain(EVENING.caption('tuesday'));
    expect(world.week1.debug.state().cutting).toBe(false);
  });

  it('ends a cut at once on Space, still setting the hour and the place', () => {
    const world = made(hub());
    world.week1.act('day-cut');
    world.run(0.1);
    world.pressSpace();
    expect(world.week1.update(0.1, false, false)).toBe(true);
    expect(world.week1.update(0.1, false, false)).toBe(false);
    expect(world.times).toEqual([EVENING.hours]);
    expect(world.placed).toHaveLength(1);
  });

  it('plays out a cut that the Space skipping its beat started, fade and caption', () => {
    // The story's listener is on the window first (objectives/index.ts): Space skips the beat,
    // whose last action starts the cut on the same press, before the hub hears that press.
    const keys = new EventTarget();
    let late: Week1 | null = null;
    keys.addEventListener('keydown', (event) => {
      if (late?.act('day-cut')) event.preventDefault();
    });
    const world = made(hub({ keys }));
    late = world.week1;
    world.story.day = 'tuesday';
    world.pressSpace();
    expect(world.week1.debug.state().cutting).toBe(true);
    const held = world.run(2 * CUT.fadeS + CUT.holdS + 0.2);
    expect(held.slice(0, 20).every(Boolean)).toBe(true);
    expect(Math.max(...world.blacks)).toBe(1);
    expect(world.captions).toContain(EVENING.caption('tuesday'));
    expect(world.week1.debug.state().cutting).toBe(false);
    expect(world.times).toEqual([EVENING.hours]);
    expect(world.placed).toEqual([DOOR]);
  });

  it('ends a cut on a fresh Space only: not on a held one, not with a modifier', () => {
    const world = made(hub());
    world.week1.act('day-cut');
    world.run(0.1);
    world.pressSpace(true);
    world.press(Object.assign(keydown('Space'), { ctrlKey: true }));
    world.run(0.2);
    expect(world.week1.debug.state().cutting).toBe(true);
    world.pressSpace();
    world.run(0.1);
    expect(world.week1.debug.state().cutting).toBe(false);
    expect(world.times).toEqual([EVENING.hours]);
  });

  it("keeps the cut of a beat that Space skipped: the director's skip starts it", () => {
    const keys = new EventTarget();
    let late: Week1 | null = null;
    const ports: StoryPorts = {
      npcs: { setHidden: () => true, moveTo: () => true, home: () => true, position: () => null },
      ui: { say: () => {}, toast: () => {}, setCompact: () => {} },
      arrivalOf: (nr) => (nr === 6 ? { x: 1051, z: 918 } : null),
      spot: () => null,
      dropPassenger: () => null,
      door: { spot: { x: 1, z: 885, yaw: Math.PI, distance: 5 }, open: () => {} },
      beacon: { show: () => {}, hide: () => {} },
      suppressLabels: () => {},
      load: () => 'go-to-cowork',
      save: () => {},
      act: (action) => {
        late?.act(action);
      },
    };
    const director = createStoryDirector(ports);
    for (let t = 0; t < 1; t += 0.1) {
      director.update(0.1, { x: 0, z: 0, speed: 0, riding: false }, false);
    }
    expect(director.jump('market-coffee')).toBe(true);
    expect(director.complete('market-coffee')).toBe(true);
    expect(director.state().beat).toBe('coffee');
    // As objectives/index.ts: Space skips the rest of a beat, its actions run.
    keys.addEventListener('keydown', (event) => {
      if (director.scripted() && director.skipBeat()) event.preventDefault();
    });
    const world = made(
      hub({
        keys,
        story: {
          objective: () => director.objective()?.id ?? null,
          complete: (id) => director.complete(id),
          passed: (id) => director.passed(id),
          day: () => director.day(),
          onStart: (listener) => director.onStart(listener),
        },
      }),
    );
    late = world.week1;
    world.pressSpace();
    expect(director.state().objective).toBe('sleep-tue');
    expect(world.week1.debug.state().cutting).toBe(true);
    // The next frame still cuts: the press that skipped the beat does not end the cut.
    expect(world.week1.update(0.1, false, false)).toBe(true);
    expect(world.week1.debug.state().cutting).toBe(true);
    world.run(2 * CUT.fadeS + CUT.holdS);
    expect(Math.max(...world.blacks)).toBe(1);
    expect(world.captions).toContain(EVENING.caption('tuesday'));
    expect(world.week1.debug.state().cutting).toBe(false);
  });

  it('only turns the sky without a flat door to land at', () => {
    const world = made(hub({ door: false }));
    expect(world.week1.act('day-cut')).toBe(true);
    expect(world.times).toEqual([EVENING.hours]);
    expect(world.week1.debug.state().cutting).toBe(false);
  });

  it('gives every action to every part: the Monday cuts and the barbecue beats', () => {
    const world = made(hub());
    expect(world.week1.act('lido-cut')).toBe(true);
    world.run(3);
    const kick = def('rent-kick');
    expect(world.times.at(-1)).toBe(kick?.hours);
    expect(world.placed.at(-1)).toEqual(kick?.startAt);
    expect(world.week1.act('camara-cut')).toBe(true);
    const before = world.blacks.length;
    world.run(4);
    // The tunnel's 3 s of black reach the hub's day cut with the barbecue's shot.
    const black = world.blacks.slice(before).filter((value) => value === 1).length;
    expect(black * 0.1).toBeCloseTo(3, 0);
    expect(world.times.at(-1)).toBe(def('follow-smoke')?.hours);
    expect(world.placed.at(-1)).toEqual(def('follow-smoke')?.startAt);
    // The slip's toast is the director's (an ITEMS key); the photo leaves the grey flyer.
    expect(world.week1.act('slip')).toBe(true);
    expect(world.week1.act('photo')).toBe(true);
    expect(world.flags.list()).toEqual(['slip', 'photo']);
    expect(world.log).toContain('toast flyer');
    // Three skewers later: the evening cuts to the taxi lane at eight.
    expect(world.week1.act('evening')).toBe(true);
    world.run(3);
    expect(world.times.at(-1)).toBe(20);
    expect(world.placed.at(-1)).toEqual(def('taxi-home')?.startAt);
    expect(world.week1.act('no-such-action')).toBe(false);
  });

  it('takes the player home late on Friday', () => {
    const world = made(hub());
    expect(world.week1.act('friday-cut')).toBe(true);
    world.run(3);
    expect(world.times).toEqual([def('bedside-notes')?.hours]);
    expect(world.placed).toEqual([DOOR]);
  });

  it('stages the Friday barbecue at the grill, and the next step puts back what it holds', () => {
    const npcs = stageNpcs(['ze', 'pablo', 'gigi', 'sandwich']);
    const world = made(hub({ npcs: npcs.npcs as unknown as NpcSystem }));
    const before = ['ze', 'pablo', 'gigi', 'sandwich'].map(npcs.at);
    world.start('bedside-notes');
    expect(npcs.calls).toEqual([]);
    world.start('bbq-friday');
    expect(npcs.at('ze').visible).toBe(true);
    for (const place of BBQ_PLACES) {
      expect(npcs.at(place.id)).toEqual({ ...place, visible: true, seat: null });
    }
    world.start('bedside-notes');
    expect(['ze', 'pablo', 'gigi', 'sandwich'].map(npcs.at)).toEqual(before);
    npcs.calls.length = 0;
    world.start('week-end');
    expect(npcs.calls).toEqual([]);
  });

  it('keeps the courtyard in place across the annex welcome and clears it at the coffee cut', () => {
    const cast = [...KICKOFF_PLACES.map((place) => place.id), ...Object.keys(KICKOFF_SEATS)];
    const npcs = stageNpcs(cast);
    const world = made(hub({ npcs: npcs.npcs as unknown as NpcSystem }));
    world.start('go-to-cowork');
    world.run(0.1);
    expect(npcs.seated()).toEqual(Object.keys(KICKOFF_SEATS).sort());
    npcs.calls.length = 0;
    world.start('hear-kickoff');
    expect(npcs.calls.filter((c) => !c.startsWith('hide '))).toEqual([]);
    expect(world.week1.act('annex-cut')).toBe(true);
    world.run(0.7);
    expect(world.blacks.at(-1)).toBe(1);
    world.start('to-lido');
    expect(npcs.seated()).toEqual([]);
    expect(world.placed.at(-1)).toEqual(def('to-lido')?.startAt);
    world.run(2);
    expect(world.blacks.at(-1)).toBe(0);
  });

  it('stages the kick-off during its step: the cohort seated, Gigi, Jin, Pablo standing', () => {
    const cast = [...KICKOFF_PLACES.map((place) => place.id), ...Object.keys(KICKOFF_SEATS)];
    const npcs = stageNpcs([...cast, 'ze']);
    const world = made(hub({ npcs: npcs.npcs as unknown as NpcSystem }));
    const before = cast.map(npcs.at);
    // Direct resume bypasses the walk and seats everyone immediately.
    world.start('hear-kickoff');
    expect(npcs.seated()).toEqual(Object.keys(KICKOFF_SEATS).sort());
    for (const place of KICKOFF_PLACES) {
      expect(npcs.at(place.id)).toEqual({ ...place, visible: true, seat: null });
    }
    // A listener moves figures only, never the story.
    expect(world.log.filter((line) => line.startsWith('complete '))).toEqual([]);
    // The next step releases them: everyone stands where they stood before, as they were.
    npcs.calls.length = 0;
    world.start('play-match');
    expect(npcs.seated()).toEqual([]);
    expect(cast.map(npcs.at)).toEqual(before);
    for (const id of Object.keys(KICKOFF_SEATS)) expect(npcs.calls).toContain(`stand ${id}`);
    expect(npcs.calls.some((call) => call.endsWith(' ze'))).toBe(false);
    // Later steps find nothing held.
    npcs.calls.length = 0;
    world.start('to-lido');
    expect(npcs.calls).toEqual([]);
  });

  it('stops staging once disposed', () => {
    const npcs = stageNpcs(Object.keys(KICKOFF_SEATS));
    const world = hub({ npcs: npcs.npcs as unknown as NpcSystem });
    world.week1.dispose();
    world.start('hear-kickoff');
    expect(npcs.seated()).toEqual([]);
    expect(npcs.calls).toEqual([]);
  });

  it("shows a step's help line once, after its wait on that step, never during a beat", () => {
    const world = made(hub());
    const help = def('to-lido')?.help;
    world.start('to-lido');
    world.run(HELP_AFTER_S - 1);
    expect(world.help).toEqual([]);
    world.setScripted(true);
    world.run(5);
    expect(world.help).toEqual([]);
    world.setScripted(false);
    world.run(1.5);
    expect(world.help).toEqual([`${help?.by}: ${help?.line}`]);
    world.run(HELP_AFTER_S * 2);
    expect(world.help).toHaveLength(1);
    expect(world.week1.debug.state().helped).toEqual(['to-lido']);
    // A new step starts its own clock.
    world.start('rent-kick');
    world.run(HELP_AFTER_S + 0.5);
    expect(world.help).toHaveLength(2);
  });

  it('counts the help wait only while the player is free: no help over the room or a part', () => {
    const world = made(hub());
    const help = def('lock-in')?.help;
    world.start('lock-in');
    // The lock-in room holds the input (game.ts passes `held`): the line is not used up there.
    world.run(HELP_AFTER_S + 1, 0.1, true);
    expect(world.help).toEqual([]);
    // A part of week 1 holding the input (a panel of its own) stops the clock too.
    heistHolds.on = true;
    try {
      world.run(HELP_AFTER_S + 1);
    } finally {
      heistHolds.on = false;
    }
    expect(world.help).toEqual([]);
    world.run(HELP_AFTER_S + 1);
    expect(world.help).toEqual([`${help?.by}: ${help?.line}`]);
    world.run(HELP_AFTER_S + 1);
    expect(world.help).toHaveLength(1);
  });

  it('books the arrival swap once, as soon as the story is past the ride', () => {
    const world = made(hub());
    world.run(1);
    expect(world.arrived).toEqual([]);
    world.story.passed.add('ride-to-flat');
    world.run(1);
    world.run(1);
    expect(world.arrived).toEqual(['sunday']);
  });

  it('sets the flags of ?flags= at boot and ignores unknown names', () => {
    const world = made(hub({ flags: ['coffee', 'coffee-box', 'rocket'] }));
    expect(world.week1.debug.flags()).toEqual(['coffee', 'coffee-box']);
    expect(world.week1.debug.set('rocket')).toBe(false);
    expect(world.week1.debug.set('ticket')).toBe(true);
    expect(world.week1.debug.clear('coffee')).toBe(true);
    expect(world.week1.debug.flags()).toEqual(['coffee-box', 'ticket']);
    world.week1.debug.reset();
    expect(world.week1.debug.flags()).toEqual([]);
  });

  it("lists P1's placeholder parts, whose debug calls answer false or null", () => {
    const world = made(hub());
    const { monday, heist, friday } = world.week1.debug;
    // Every part is built: the Walk (P3b), the barbecue (P3a), the heist (P4) and Friday (P5).
    // Away from their steps their debug calls answer false or null all the same.
    expect(world.week1.debug.state().stubs).toEqual([]);
    expect([monday.toLido(), monday.unlock(), monday.bell(), monday.finishRide()]).toEqual(
      [false, false, false, false],
    );
    expect([monday.meet(), monday.poncha('sats')]).toEqual([false, false]);
    expect([heist.buyCoffee(), heist.notice('gigi'), heist.dial('21'), heist.bica()]).toEqual(
      [false, false, false, false],
    );
    expect([heist.takeNumber(), heist.leave()]).toEqual([false, false]);
    expect([friday.bbq('skewer'), friday.seal(0), friday.sleepOnIt(), friday.endCard()]).toEqual(
      [false, false, false, null],
    );
    expect([friday.continue(), friday.stay()]).toEqual([false, false]);
    expect(world.week1.prompt()).toBeNull();
    expect(world.week1.chip()).toBeNull();
  });
});
