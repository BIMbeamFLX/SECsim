import { type Material, type Mesh, Scene, Sprite } from 'three';
import { describe, expect, it } from 'vitest';
import { createKit } from '../src/cinematic/scenes/arrival/kit';
import {
  beaconFade,
  beaconPlateHeightM,
  beaconRangeFade,
  createBeacon,
  plateStrength,
  SPOT_BEACON_RANGE,
} from '../src/cinematic/scenes/arrival/props';
import { BEATS, GUARD, GUARD_LINES, OBJECTIVES, STORY } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import { createW1Flags } from '../src/week1/flags';
import { TAXI } from '../src/taxi/data';
import { createFlatDoor } from '../src/objectives/door';
import {
  createGuardState,
  createObjectiveChain,
  doorOffset,
  easeYaw,
  type GroundPoint,
  lineSeconds,
  nearestWallSpot,
  type ObjectiveDef,
  parseStoredObjective,
  headingAlongView,
  laterStored,
  respawnPoint,
  stepGuard,
  stepsBetween,
  viewYawAwayFrom,
} from '../src/objectives/logic';
import { keyHints } from '../src/ui/controls';
import { goalChip, joinHints } from '../src/ui/hud';
import { setSuppressedMarkerLabels, suppressedMarkerLabels } from '../src/world/layers/markers';

const A: ObjectiveDef = {
  id: 'a',
  text: 'Go to A',
  label: 'A',
  target: { kind: 'location', nr: 1 },
  reachM: 10,
  stopBelowMps: 1,
  beat: 'b1',
  next: 'b',
  ringM: 6,
  beaconM: 100,
};
const B: ObjectiveDef = {
  ...A,
  id: 'b',
  text: 'Go to B',
  stopBelowMps: undefined,
  beat: undefined,
  next: 'c',
};
const C: ObjectiveDef = { ...A, id: 'c', reachM: undefined, beat: undefined, next: undefined };

describe('objective chain', () => {
  it('stays idle until started and ignores unknown ids', () => {
    const chain = createObjectiveChain([A, B, C]);
    expect(chain.phase).toBe('idle');
    expect(chain.update({ x: 0, z: 0, speed: 0 }, { x: 0, z: 0 })).toEqual([]);
    expect(chain.start('nope')).toEqual([]);
    expect(chain.phase).toBe('idle');
  });

  it('needs the radius and a stop, then plays the beat before the next objective', () => {
    const chain = createObjectiveChain([A, B, C]);
    expect(chain.start('a')).toEqual([{ type: 'start', id: 'a' }]);
    expect(chain.update({ x: 20, z: 0, speed: 0 }, { x: 0, z: 0 })).toEqual([]);
    expect(chain.update({ x: 5, z: 0, speed: 8 }, { x: 0, z: 0 })).toEqual([]);
    expect(chain.update({ x: 5, z: 0, speed: 0.2 }, { x: 0, z: 0 })).toEqual([
      { type: 'reach', id: 'a' },
      { type: 'beat', id: 'b1' },
    ]);
    expect(chain.phase).toBe('beat');
    expect(chain.active).toBeNull();
    expect(chain.beatDone()).toEqual([{ type: 'start', id: 'b' }]);
    expect(chain.update({ x: 1, z: 0, speed: 3 }, { x: 0, z: 0 })).toEqual([
      { type: 'reach', id: 'b' },
      { type: 'start', id: 'c' },
    ]);
  });

  it('ends an objective without a radius only from outside, then finishes', () => {
    const chain = createObjectiveChain([A, B, C]);
    chain.start('c');
    expect(chain.update({ x: 0, z: 0, speed: 0 }, { x: 0, z: 0 })).toEqual([]);
    expect(chain.complete('b')).toEqual([]);
    expect(chain.complete('c')).toEqual([{ type: 'reach', id: 'c' }, { type: 'done' }]);
    expect(chain.phase).toBe('done');
    expect(chain.beatDone()).toEqual([]);
  });
});

describe('beats', () => {
  it('plays steps once in their time window and honours flags', () => {
    const beat = {
      id: 'x',
      endS: 5,
      steps: [
        { atS: 0, text: 'one' },
        { atS: 1, text: 'two', ifFlag: 'f' },
        { atS: 3, text: 'tri' },
      ],
    };
    expect(stepsBetween(beat, 0, 0.5, new Set()).map((s) => s.text)).toEqual(['one']);
    expect(stepsBetween(beat, 0.5, 2, new Set()).map((s) => s.text)).toEqual([]);
    expect(stepsBetween(beat, 0.5, 2, new Set(['f'])).map((s) => s.text)).toEqual(['two']);
    expect(stepsBetween(beat, 2, 5, new Set()).map((s) => s.text)).toEqual(['tri']);
  });

  it('keeps subtitles readable', () => {
    expect(lineSeconds('Hi')).toBe(2.6);
    expect(lineSeconds('x'.repeat(400))).toBe(6);
  });
});

describe('story content', () => {
  const lines = [
    ...BEATS.flatMap((beat) => beat.steps.filter((step) => step.text !== undefined)),
    ...Object.values(GUARD_LINES).flat(),
  ];

  it('has no empty, bracketed or off-tone line', () => {
    const banned = /\[|placeholder|blockchain|crypto|NIP-?\d|BOLT ?\d/i;
    expect(lines.length).toBeGreaterThan(8);
    for (const line of lines) {
      const text = line.text ?? '';
      expect(text.trim()).not.toBe('');
      expect(text.startsWith('['), text).toBe(false);
      expect(banned.test(text), text).toBe(false);
      expect(text.length, text).toBeLessThanOrEqual(90);
    }
  });

  it('keeps Gigi out of scripted story dialogue and guard lines', () => {
    expect(lines.filter((line) => line.speaker === 'GIGI')).toEqual([]);
  });

  it('chains the objectives in story order with existing beats', () => {
    expect(OBJECTIVES.map((def) => def.id)).toEqual([
      'ride-to-flat',
      'catch-key',
      'dinner',
      'sleep',
      'go-to-cowork',
      'hear-kickoff',
      'to-lido',
      'rent-kick',
      'follow-rabbit',
      'follow-smoke',
      'pay-poncha',
      'taxi-home',
      'sleep-mon',
      'market-coffee',
      'sleep-tue',
      'notices-0600',
      'harbour-crate',
      'sleep-wed',
      'bank-ticket',
      'sleep-thu',
      'lock-in',
      'play-match',
      'demo-w1',
      'bbq-friday',
      'bedside-notes',
      'week-end',
      'free-time',
    ]);
    const beatIds = new Set(BEATS.map((beat) => beat.id));
    for (const def of OBJECTIVES) {
      if (def.beat !== undefined) expect(beatIds.has(def.beat)).toBe(true);
      const next = def.next;
      if (next !== undefined) expect(OBJECTIVES.some((other) => other.id === next)).toBe(true);
    }
    expect(OBJECTIVES.find((def) => def.id === 'go-to-cowork')?.text).toMatch(/^Go to the cowork/);
    expect(OBJECTIVES.find((def) => def.id === 'play-match')?.text).toBe('Beat Pablo once');
    // Never empty: only the last objective has no next, and it never ends by itself.
    const open = OBJECTIVES.filter((def) => def.next === undefined);
    expect(open.map((def) => def.id)).toEqual([STORY.last]);
    expect(open[0].reachM).toBeUndefined();
    expect(STORY.resumable).toContain(STORY.last);
    // Every leash names a companion with lines.
    for (const def of OBJECTIVES) {
      if (def.leash) expect(GUARD_LINES[def.leash]?.length, def.id).toBeGreaterThan(0);
    }
    // Dinner gets half a minute for the taxi lesson. Space still skips every beat.
    for (const beat of BEATS) {
      expect(beat.endS, beat.id).toBeLessThanOrEqual(beat.id === 'dinner' ? 30 : 15);
      for (const step of beat.steps) expect(step.atS).toBeLessThan(beat.endS);
    }
  });
});

describe('guardrails', () => {
  const rules = { leashM: 250, lostM: 600, stuckS: 6, stuckMps: 0.5, lineGapS: 25 };
  const frame = (distanceM: number, extra: Partial<{ speed: number; throttle: number;
    riding: boolean }> = {}) => ({ distanceM, speed: 3, throttle: 0, riding: false, ...extra });

  it('measures the leash from the best distance so far', () => {
    const state = createGuardState();
    expect(stepGuard(state, rules, 0.1, frame(400)).line).toBe(false);
    expect(stepGuard(state, rules, 0.1, frame(100)).line).toBe(false);
    expect(stepGuard(state, rules, 0.1, frame(340)).line).toBe(false);
    expect(stepGuard(state, rules, 0.1, frame(360)).line).toBe(true);
    expect(stepGuard(state, rules, 0.1, frame(380)).line).toBe(false);
    expect(stepGuard(state, rules, 0.1, frame(701)).lost).toBe(true);
    expect(stepGuard(state, rules, 0.1, frame(Number.NaN))).toEqual({ line: false, lost: false });
  });

  it('calls a scooter stuck only under throttle and only after a while', () => {
    const state = createGuardState();
    const stuck = frame(50, { speed: 0.1, throttle: 1, riding: true });
    for (let t = 0; t < 5.8; t += 0.1) expect(stepGuard(state, rules, 0.1, stuck).lost).toBe(false);
    expect(stepGuard(state, rules, 0.3, stuck).lost).toBe(true);
    expect(stepGuard(state, rules, 0.1, frame(50, { riding: true, speed: 0 })).lost).toBe(false);
  });

  it('puts back on track before the goal, facing it, and eases the camera the short way', () => {
    const spot = respawnPoint({ x: 0, z: 0 }, { x: 0, z: 1000 }, 60);
    expect(spot.x).toBeCloseTo(0);
    expect(spot.z).toBeCloseTo(60);
    // Forward of the camera is (-sin yaw, -cos yaw): from the spot towards the goal.
    expect(-Math.sin(spot.yaw)).toBeCloseTo(0);
    expect(-Math.cos(spot.yaw)).toBeCloseTo(-1);
    expect(respawnPoint({ x: 0, z: 0 }, { x: 10, z: 0 }, 60).x).toBeCloseTo(10);
    expect(easeYaw(3, -3, 1)).toBeCloseTo(-3 + 2 * Math.PI);
    expect(easeYaw(0, 1, 0.5)).toBeCloseTo(0.5);
  });
});

describe('door and spawn helpers', () => {
  // A 10 x 10 m block from (0, 0) to (10, 10).
  const block: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];

  it('puts the door on the nearest wall, facing away from the building', () => {
    const south = nearestWallSpot([block], 4, 14, 30);
    expect(south?.x).toBeCloseTo(4);
    expect(south?.z).toBeCloseTo(10);
    expect(Math.sin(south?.yaw ?? 0)).toBeCloseTo(0);
    expect(Math.cos(south?.yaw ?? 0)).toBeCloseTo(1);
    const west = nearestWallSpot([block], -3, 5, 30);
    expect(west?.x).toBeCloseTo(0);
    expect(Math.sin(west?.yaw ?? 0)).toBeCloseTo(-1);
  });

  it('keeps the door off the corners and gives up when no wall is near', () => {
    const corner = nearestWallSpot([block], 11, 11, 30, 1.8, 0.8);
    expect(corner).not.toBeNull();
    expect(Math.min(corner?.x ?? 0, corner?.z ?? 0)).toBeLessThanOrEqual(9.2 + 1e-9);
    expect(nearestWallSpot([block], 80, 80, 30)).toBeNull();
    expect(nearestWallSpot([[[0, 0], [1, 0], [1, 1], [0, 1]]], 0.5, 3, 30)).toBeNull();
  });

  it('turns the spawn view away from the table', () => {
    const spawn = { x: 100, z: 200 };
    const table = { x: 103, z: 196 };
    const yaw = viewYawAwayFrom(spawn, table);
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    const away = { x: (spawn.x - table.x) / 5, z: (spawn.z - table.z) / 5 };
    expect(forward.x).toBeCloseTo(away.x);
    expect(forward.z).toBeCloseTo(away.z);
  });

  it('reads stored progress only for known ids', () => {
    expect(parseStoredObjective(null, ['a'])).toBeNull();
    expect(parseStoredObjective(' a ', ['a'])).toBe('a');
    expect(parseStoredObjective('ride', ['a'])).toBeNull();
  });

  it('picks the later of two stored ids: done is last, unknown and null are ignored', () => {
    const ids = ['a', 'b', 'c'];
    expect(laterStored('a', 'c', ids)).toBe('c');
    expect(laterStored('c', 'a', ids)).toBe('c');
    expect(laterStored('b', 'b', ids)).toBe('b');
    expect(laterStored(' b ', 'a', ids)).toBe('b');
    expect(laterStored('done', 'c', ids)).toBe('done');
    expect(laterStored('c', 'done', ids)).toBe('done');
    expect(laterStored(null, 'b', ids)).toBe('b');
    expect(laterStored('b', null, ids)).toBe('b');
    expect(laterStored('junk', 'a', ids)).toBe('a');
    expect(laterStored('a', 'junk', ids)).toBe('a');
    expect(laterStored(null, null, ids)).toBeNull();
    expect(laterStored('junk', null, ids)).toBeNull();
  });

  it('swings the door open over its time', () => {
    const door = createFlatDoor(1);
    expect(door.openness).toBe(0);
    door.update(0.5);
    expect(door.openness).toBe(0);
    door.open();
    door.update(0.5);
    expect(door.openness).toBeCloseTo(0.5);
    door.update(2);
    expect(door.openness).toBe(1);
    door.dispose();
  });

  it('fades the beacon column out close to the camera', () => {
    expect(beaconFade(20, 6)).toBe(0);
    expect(beaconFade(60, 6)).toBe(1);
    expect(beaconFade(42, 6)).toBeCloseTo(0.5);
  });

  it('keeps a spot beacon local: its plate never floats over the bay from the sea', () => {
    const table = OBJECTIVES.find((def) => def.id === 'play-match');
    const flat = OBJECTIVES.find((def) => def.id === 'ride-to-flat');
    expect(beaconRangeFade(30, table?.beaconM ?? 0)).toBe(1);
    expect(beaconRangeFade(SPOT_BEACON_RANGE.farM + 1, table?.beaconM ?? 0)).toBe(0);
    expect(beaconRangeFade(4000, flat?.beaconM ?? 0)).toBe(1);
    const kit = createKit();
    const beacon = createBeacon(kit, table?.beaconM, table?.ringM);
    beacon.update(1, 3000);
    expect(beacon.object.children.filter((child) => child.visible)).toHaveLength(0);
    const size = { heightM: table?.beaconM ?? 0, ringM: table?.ringM ?? 0 };
    expect(plateStrength(3000, 50, size)).toBe(0);
    expect(plateStrength(60, 50, size)).toBe(1);
    const town = createBeacon(kit, flat?.beaconM, flat?.ringM);
    town.update(1, 3000);
    expect(town.object.children.every((child) => child.visible)).toBe(true);
    kit.dispose();
  });

  it('keeps the pulsing arrival line on the slope along its whole perimeter', () => {
    const kit = createKit();
    const slope = (x: number, z: number) => x * 0.12 - z * 0.24;
    const beacon = createBeacon(kit, 160, 6, slope);
    const ring = beacon.object.getObjectByName('goal-beacon-ring') as Mesh;
    beacon.update(0.5, 4);
    ring.updateMatrix();
    const points = ring.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i) * ring.scale.x, z = points.getZ(i) * ring.scale.z;
      expect(Math.abs(Math.hypot(x, z) - 6)).toBeLessThan(0.08);
      expect(points.getY(i) * ring.scale.y + ring.position.y - slope(x, z)).toBeCloseTo(0.08);
    }
    kit.dispose();
  });

  it('draws the goal plate in 2D, not in the world: no building can hide it (Felix 2026-12-11)', () => {
    const kit = createKit();
    for (const def of OBJECTIVES) {
      const beacon = createBeacon(kit, def.beaconM, def.ringM);
      expect(beacon.object.children.some((child) => child instanceof Sprite), def.id).toBe(false);
      expect(beacon.plateHeightM, def.id).toBeCloseTo(beaconPlateHeightM(def.beaconM));
      // Column and ring stay in the world, depth-tested.
      beacon.object.traverse((child) => {
        const material = (child as Mesh).material as Material | undefined;
        if (material) expect(material.depthTest, `${def.id} ${child.name}`).toBe(true);
      });
    }
    kit.dispose();
  });

  it('fades the goal plate out once the player stands in the ring', () => {
    const size = { heightM: 160, ringM: 2 };
    expect(plateStrength(800, 40, size)).toBe(1);
    expect(plateStrength(800, 5, size)).toBe(1);
    expect(plateStrength(800, 2, size)).toBe(0);
    expect(plateStrength(800, 0.5, size)).toBe(0);
    const mid = plateStrength(800, 3.5, size);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

/** Fake game for the director: records what it does. */
function fakeWorld() {
  const hidden = new Map<string, boolean>();
  const where = new Map<string, GroundPoint>([
    ['gigi', { x: 174, z: 728 }],
    ['pablo', { x: 175, z: 725 }],
    ['brainorb', { x: 0, z: 880 }],
    ['franchovy', { x: 2, z: 880 }],
    ['mapsky', { x: 161.5, z: 739.4 }],
  ]);
  const homes = new Map(where);
  const log: string[] = [];
  const said: string[] = [];
  const stored: { value: string | null } = { value: null };
  let seated = true;
  let doorOpen = false;
  let beacon: string | null = null;
  let suppressed: readonly number[] = [];
  const arrivals: Record<number, GroundPoint> = {
    2: { x: 174, z: 733 },
    3: { x: 0, z: 890 },
    9: { x: 300, z: 700 },
  };
  const placed: GroundPoint[] = [];
  const ports: StoryPorts = {
    npcs: {
      setHidden: (id, value) => {
        hidden.set(id, value);
        return true;
      },
      moveTo: (id, x, z) => {
        where.set(id, { x, z });
        log.push(`move ${id}`);
        return true;
      },
      home: (id) => {
        where.set(id, homes.get(id) ?? { x: 0, z: 0 });
        log.push(`home ${id}`);
        return true;
      },
      position: (id) => where.get(id) ?? null,
    },
    ui: {
      say: (speaker, text) => said.push(`${speaker}: ${text}`),
      toast: (title) => log.push(`toast ${title}`),
      setCompact: (compact) => log.push(`compact ${compact}`),
    },
    arrivalOf: (nr) => arrivals[nr] ?? null,
    spot: (name) => (name === 'tableTennis' ? { x: 178, z: 728 } : null),
    dropPassenger: () => {
      if (!seated) return null;
      seated = false;
      return { x: 3, z: 892 };
    },
    door: {
      spot: { x: 1, z: 885, yaw: Math.PI, distance: 5 },
      open: () => {
        doorOpen = true;
      },
    },
    beacon: {
      show: (def) => {
        beacon = def.label;
      },
      hide: () => {
        beacon = null;
      },
    },
    suppressLabels: (nrs) => {
      suppressed = nrs;
    },
    load: () => stored.value,
    save: (id) => {
      stored.value = id;
    },
    act: (action) => log.push(`act ${action}`),
    placePlayer: (x, z) => {
      placed.push({ x, z });
    },
  };
  return {
    ports,
    placed,
    hidden,
    where,
    log,
    said,
    stored,
    get seated() {
      return seated;
    },
    get doorOpen() {
      return doorOpen;
    },
    get beacon() {
      return beacon;
    },
    get suppressed() {
      return suppressed;
    },
  };
}

/** Run the director for seconds at a fixed player state. */
function run(
  story: ReturnType<typeof createStoryDirector>,
  seconds: number,
  player: { x: number; z: number; speed: number; riding: boolean },
  cinematic = false,
): void {
  for (let t = 0; t < seconds; t += 0.1) story.update(0.1, player, cinematic);
}

describe('interactive exchanges', () => {
  const at = { x: 174, z: 728, speed: 0, riding: false };

  function visit(id: string, memory = createW1Flags(null)) {
    const world = fakeWorld();
    const prompts: string[] = [];
    world.ports.memory = memory;
    let time = 0;
    world.ports.setTime = (hours) => { time = hours; };
    world.ports.ui.ask = (_, text) => prompts.push(text);
    world.stored.value = id;
    const story = createStoryDirector(world.ports);
    run(story, 1, id === 'go-to-cowork' ? { ...at, x: 600 } : at);
    expect(story.complete(id)).toBe(true);
    return { ...world, prompts, story, memory, hour: () => time };
  }

  it.each([0, 1] as const)('remembers Monday reply %i when the phone rings on Friday', (index) => {
    const first = visit('hear-kickoff');
    first.story.update(60, at, false);
    expect(first.prompts).toHaveLength(1);
    expect(first.said).toEqual([]);
    expect(first.story.nextLine()).toBe(false);
    expect(first.story.reply(index)).toBe(true);
    expect(first.story.reply(index)).toBe(false);
    expect(first.said[0]).toMatch(index ? /^LGTM/ : /^SCARF/);
    expect(first.story.nextLine()).toBe(true);
    expect(first.said[1]).toMatch(/^PABLO/);
    run(first.story, 20, at);
    expect(first.story.objective()?.id).toBe('to-lido');
    const last = visit('bbq-friday', first.memory);
    last.story.update(60, at, false);
    expect(last.story.upcoming()?.id).toBe('bbq-friday');
    expect(last.prompts[0]).toMatch(index ? /entire office/ : /quick sync/);
    expect(last.story.reply(index)).toBe(true);
    run(last.story, 8, at);
    expect(last.story.upcoming()?.id).toBe('bbq-friday');
    expect(last.prompts[1]).toMatch(/One order/);
    expect(last.story.reply(index)).toBe(true);
    expect(last.said.at(-1)).toContain('Airport Wi-Fi');
    run(last.story, 15, at);
    expect(last.log.filter((line) => line === 'act friday-cut')).toHaveLength(1);
    expect(last.story.objective()?.id).toBe('bedside-notes');
  });

  it.each([0, 1] as const)('carries bakery reply %i separately from the call', (index) => {
    const first = visit('go-to-cowork');
    first.story.update(2, at, false);
    expect(first.prompts[0]).toContain('bolo');
    expect(first.story.reply(index)).toBe(true);
    expect(first.memory.has('bolo-retry')).toBe(index === 0);
    run(first.story, 15, at);
    expect(first.hour()).toBe(9);
    const last = visit('bbq-friday', first.memory);
    last.story.update(60, at, false);
    expect(last.story.reply(0)).toBe(true);
    run(last.story, 8, at);
    expect(last.prompts[1]).toMatch(index ? /One order/ : /Both vouchers/);
    expect(last.story.skipBeat()).toBe(true);
    expect(last.story.reply(1)).toBe(false);
    expect(last.log.filter(line => line === 'act friday-cut')).toHaveLength(1);
  });

  it('can skip a pending call without making a choice or leaking the reply', () => {
    const { story, memory } = visit('hear-kickoff');
    story.update(1, at, false);
    expect(story.skipBeat()).toBe(true);
    expect(story.reply(1)).toBe(false);
    expect(memory.list()).toEqual([]);
    expect(story.objective()?.id).toBe('to-lido');
  });

  it('cuts to the photographer and runs the flash once even when advancing and skipping', () => {
    const { story, prompts, log } = visit('follow-smoke');
    story.update(5.8, at, false);
    expect(story.shot()).toBe('photographer');
    expect(story.nextLine()).toBe(true);
    expect(story.nextLine()).toBe(true);
    expect(story.shot()).toBe('franchovy');
    run(story, 30, at);
    expect(prompts).toHaveLength(1);
    expect(story.skipBeat()).toBe(true);
    expect(log.filter((line) => line.startsWith('act '))).toEqual(['act slip', 'act frame-photo', 'act photo']);
    expect(story.objective()?.id).toBe('pay-poncha');
  });

  it('lets the player ask for the independent review without changing the shipping puzzle', () => {
    const { story, said } = visit('notices-0600');
    run(story, 8, at);
    expect(story.reply(0)).toBe(true);
    expect(said.at(-1)).toContain('private tab');
    run(story, 5, at);
    expect(story.objective()?.id).toBe('harbour-crate');
  });
});

describe('story director', () => {
  it('places the flatmates in front of the door at once', () => {
    const world = fakeWorld();
    createStoryDirector(world.ports);
    const orb = world.where.get('brainorb');
    const fox = world.where.get('franchovy');
    expect(orb?.z).toBeCloseTo(885 - STORY.flatmateFrontM);
    expect(Math.hypot((orb?.x ?? 0) - (fox?.x ?? 0), (orb?.z ?? 0) - (fox?.z ?? 0)))
      .toBeCloseTo(STORY.flatmateApartM);
  });

  it('runs ride, Sunday at the flat, Monday, cowork, Pablo, pitch, lock-in and free time', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    // Handover: the intro stages the ride while the cinematic still runs.
    world.hidden.set('gigi', true);
    story.beginRide();
    story.beginPlay();
    // Alone on Sunday (arrival v3): nobody in the trailer.
    expect(story.state()).toMatchObject({ objective: 'ride-to-flat', gigiInTrailer: false });
    expect(world.hidden.get('brainorb')).toBe(true);
    expect(world.hidden.get('franchovy')).toBe(true);
    expect(world.log).toContain('compact true');
    expect(world.suppressed).toEqual([3]);
    run(story, 3, { x: 612, z: 1118, speed: 0, riding: true }, true);
    expect(world.beacon).toBeNull();
    run(story, 0.2, { x: 612, z: 1118, speed: 0, riding: true });
    expect(world.beacon).toBe('Your flat');
    expect(story.objective()?.text).toBe('Ride to your flat');
    expect(story.passed('ride-to-flat')).toBe(false);

    // The ride: x falls by 10 m per tick at 16 m/s; alone, nobody talks from the trailer.
    for (let x = 612; x > 20; x -= 10) {
      story.update(0.9, { x, z: 900, speed: 16, riding: true }, false);
    }
    expect(world.said.filter((line) => line.startsWith('GIGI')).length).toBe(0);
    expect(story.state().objective).toBe('ride-to-flat');

    // Rolling through the goal does not count; stopping does.
    run(story, 0.5, { x: 5, z: 892, speed: 9, riding: true });
    expect(story.state().beat).toBeNull();
    run(story, 0.3, { x: 5, z: 892, speed: 0.3, riding: true });
    expect(story.state().beat).toBe('at-door');
    expect(story.passed('ride-to-flat')).toBe(true);
    expect(story.day()).toBe('sunday');
    // The cast speaks: no "T: talk to Gigi" next to the lines.
    expect(story.scripted()).toBe(true);
    // The chip already names the next step while the beat plays.
    expect(story.objective()).toBeNull();
    expect(story.upcoming()?.text).toMatch(/^Catch the fob/);
    // Gigi is not at the flat on Sunday: he stays hidden where the handover put him.
    expect(world.hidden.get('gigi')).toBe(true);
    expect(world.where.get('gigi')).not.toEqual({ x: 3, z: 892 });
    expect(world.beacon).toBeNull();
    expect(story.shot()).toBe('door');
    run(story, 4, { x: 5, z: 892, speed: 0, riding: false });
    expect(world.doorOpen).toBe(true);
    expect(world.hidden.get('brainorb')).toBe(false);
    expect(world.hidden.get('franchovy')).toBe(false);
    expect(world.said.some((line) => line.startsWith('FRANCHOVY: '))).toBe(true);

    // CATCH! (src/flat) ends the catch objective; then the move-in.
    expect(story.state().objective).toBe('catch-key');
    expect(story.upcoming()).toBeNull();
    expect(story.complete('catch-key')).toBe(true);
    expect(story.state().beat).toBe('move-in');
    run(story, 15, { x: 5, z: 892, speed: 0, riding: false });
    expect(story.shot()).toBeNull();
    expect(world.log).toContain('toast New item: flat key');
    expect(world.said.some((line) => line.startsWith('BRAINORB: '))).toBe(true);
    expect(world.said.some((line) => line.startsWith('LGTM: '))).toBe(true);
    expect(world.said.some((line) => line.startsWith('GIGI'))).toBe(false);
    expect(world.log).toContain('compact false');

    // Dinner is inside. The old street table cannot trigger it.
    expect(story.state().objective).toBe('dinner');
    expect(world.beacon).toBe('Dinner');
    const door = world.ports.door.spot;
    if (!door) throw new Error('no door');
    const entry = doorOffset(door, 1.55);
    for (const id of ['brainorb', 'franchovy']) expect(world.hidden.get(id), id).toBe(true);
    expect(story.objective()?.distanceM).toBeGreaterThan(5);
    const street = { ...doorOffset(door, 3.2, 2.6), speed: 0, riding: false };
    run(story, 0.2, street);
    expect(story.state().objective).toBe('dinner');
    run(story, 0.2, { ...entry, speed: 0, riding: false });
    expect(story.state().beat).toBe('dinner');
    expect(world.log).toContain('act housewarming');
    const dinner = BEATS.find(beat => beat.id === 'dinner')!;
    run(story, dinner.endS, { ...entry, speed: 0, riding: false });
    expect(world.log.filter(line => line === 'act housewarming')).toHaveLength(1);
    expect(world.said.some((line) => line.includes('Press P to call a taxi'))).toBe(true);
    expect(world.said.some((line) => line.includes('Kick-off tomorrow at nine'))).toBe(true);

    // The bed: E only works at the door, and walking up does not end the day by itself.
    expect(story.state().objective).toBe('sleep');
    expect(story.usePrompt()).toBe('E: Join the flatmates');
    run(story, 0.2, street);
    expect(story.usePrompt()).toBeNull();
    expect(story.use()).toBe(false);
    const bed = doorOffset(door, 1.2);
    run(story, 1, { ...bed, speed: 0, riding: false });
    expect(story.state().objective).toBe('sleep');
    expect(story.usePrompt()).toBe('E: Join the flatmates');
    expect(story.use()).toBe(true);
    expect(story.state().beat).toBe('sleep');
    expect(world.log).not.toContain('act sleep');
    run(story, 0.2, { ...bed, speed: 0, riding: false });
    expect(world.log).toContain('act sleep');
    // During the sleep beat the chip shows Monday's goal with the same words as on Monday.
    expect(story.upcoming()?.text).toBe('Go to the cowork · kick-off at nine');
    run(story, 8, { ...bed, speed: 0, riding: false });
    expect(world.log).toContain('act wake');

    // Monday: the cowork, a short walk from the flat.
    expect(story.state().objective).toBe('go-to-cowork');
    expect(story.day()).toBe('monday');
    expect(story.scripted()).toBe(false);
    expect(world.beacon).toBe('Cowork');
    expect(world.suppressed).toEqual([2]);
    expect(story.objective()).toMatchObject({ id: 'go-to-cowork', label: 'Cowork' });

    // Walking off: Gigi was never dropped at the flat, so nobody is sent home.
    run(story, 0.2, { x: 120, z: 800, speed: 4, riding: false });
    expect(world.log).not.toContain('home gigi');

    // At the cowork Jin points at the annex; Gigi's kick-off talk ends the next step.
    run(story, 0.2, { x: 174, z: 736, speed: 3, riding: false });
    expect(story.state().beat).toBe('annex');
    run(story, 5.4, { x: 174, z: 736, speed: 0, riding: false });
    expect(world.said.some((line) => line.startsWith('JIN: '))).toBe(true);
    expect(story.state().objective).toBe('hear-kickoff');
    expect(world.beacon).toBe('Kick-off');
    expect(story.complete('hear-kickoff')).toBe(true);
    expect(story.state().beat).toBe('pablo');
    run(story, 5.2, { x: 174, z: 736, speed: 0, riding: false });
    expect(world.said.some((line) => line.startsWith('PABLO: '))).toBe(true);
    const invitation = BEATS.find((beat) => beat.id === 'pablo')!;
    // Every line of the beat points where the chip points next: Gigi, no grill, no taxi home.
    const said = invitation.steps.flatMap((step) => (step.text ? [step.text] : []));
    expect(said.some((text) => text.includes('Gigi'))).toBe(true);
    for (const text of said) expect(text).not.toMatch(/grill|taxi|home|food/i);
    run(story, invitation.endS + 0.2, { x: 174, z: 736, speed: 0, riding: false });
    // The first ride already unlocked the taxi ("Sats only"): no second toast here.
    expect(world.log).not.toContain('toast Unlocked: taxi');
    expect(story.state().objective).toBe('to-lido');
    expect(world.beacon).toBe('Gigi');
    expect(story.objective()).toMatchObject({ x: 174, z: 728 });

    // E at Gigi: the white rabbit and LGTM hand the Walk over (no Gigi line), then the cut to
    // the Lido (src/week1 plays it).
    run(story, 0.2, { x: 174, z: 730, speed: 0, riding: false });
    expect(story.usePrompt()).toBe('E · Walk with Gigi');
    expect(story.use()).toBe(true);
    expect(story.state().beat).toBe('lido');
    run(story, 9, { x: 174, z: 730, speed: 0, riding: false });
    expect(world.log).toContain('act lido-cut');
    expect(world.said.some((line) => line.startsWith('GIGI: '))).toBe(false);
    expect(world.said.some((line) => line.includes('white rabbit'))).toBe(true);
    expect(story.state().objective).toBe('rent-kick');

    // The rest of the week runs on its parts (tests/quests-director.test.ts). Friday: the
    // lock-in, the show, the barbecue, the messages and the end card, then free time.
    expect(story.jump('lock-in')).toBe(true);
    expect(story.day()).toBe('friday');
    let hour = 8.5;
    world.ports.setTime = (hours) => { hour = hours; };
    expect(story.complete('lock-in')).toBe(true);
    expect(hour).toBe(13);
    run(story, 0.2, { x: 174, z: 736, speed: 0, riding: false });
    expect(story.state().objective).toBe('play-match');
    expect(story.objective()?.text).toBe('Beat Pablo once');
    expect(world.beacon).toBe('Table tennis');
    expect(world.suppressed).toEqual([]);
    expect(story.objective()?.distanceM).toBeCloseTo(Math.hypot(4, 8));
    expect(world.stored.value).toBe('play-match');

    // The result points back to the stage.
    expect(story.complete('go-to-cowork')).toBe(false);
    expect(story.complete('play-match')).toBe(true);
    expect(story.state().beat).toBe('won');
    const won = BEATS.find((beat) => beat.id === 'won')!;
    expect(won.steps.some((step) => step.text?.includes('stage'))).toBe(true);
    run(story, won.endS + 0.2, { x: 174, z: 736, speed: 0, riding: false });
    expect(story.state().objective).toBe('demo-w1');
    expect(hour).toBe(14);
    expect(story.complete('demo-w1')).toBe(true);
    expect(story.complete('bbq-friday')).toBe(true);
    expect(story.state().beat).toBe('friday-bbq');
    run(story, 14, { x: 174, z: 736, speed: 0, riding: false });
    expect(world.log).toContain('act friday-cut');
    expect(story.complete('bedside-notes')).toBe(true);
    run(story, 5, { x: 174, z: 736, speed: 0, riding: false });
    expect(story.state().objective).toBe('week-end');
    expect(world.beacon).toBe('Week one');
    expect(story.complete('week-end')).toBe(true);
    expect(story.state().objective).toBe('free-time');
    // Free time has no target: the last ring and label go (repair round 1).
    expect(world.beacon).toBeNull();
    expect(story.day()).toBe('friday');
    expect(story.objective()?.text).toMatch(/^Free time/);
    expect(Number.isNaN(story.objective()?.distanceM)).toBe(true);
    run(story, 5, { x: 2000, z: 0, speed: 3, riding: false });
    expect(story.state().phase).toBe('active');
    expect(world.stored.value).toBe('free-time');
  });

  it('keeps the poncha on the chip until the evening cut names the taxi', () => {
    const world = fakeWorld();
    world.stored.value = 'pay-poncha';
    const story = createStoryDirector(world.ports);
    run(story, 1, { x: 0, z: 0, speed: 0, riding: false });
    expect(story.state().objective).toBe('pay-poncha');
    expect(story.complete('pay-poncha')).toBe(true);
    expect(story.state().beat).toBe('poncha');
    expect(story.upcoming()?.id).toBe('pay-poncha');
    run(story, 5, { x: 0, z: 0, speed: 0, riding: false });
    expect(story.upcoming()?.id).toBe('pay-poncha');
    run(story, 0.6, { x: 0, z: 0, speed: 0, riding: false });
    expect(story.upcoming()?.text).toBe('Home · P: taxi');
  });

  it('starts by itself without the intro: Pablo greets, stored progress resumes', () => {
    const fresh = fakeWorld();
    const story = createStoryDirector(fresh.ports);
    run(story, 2, { x: 174, z: 733, speed: 0, riding: false }, true);
    expect(story.state().phase).toBe('idle');
    run(story, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(story.state().beat).toBe('annex');
    expect(fresh.said.some((line) => line.startsWith('GIGI'))).toBe(false);
    // Monday starts outside. The flatmates are still indoors.
    expect(fresh.hidden.get('brainorb')).toBe(true);
    expect(fresh.placed).toHaveLength(1);

    for (const id of ['hear-kickoff', 'play-match', 'to-lido', 'market-coffee', 'lock-in',
      'free-time']) {
      const back = fakeWorld();
      back.stored.value = id;
      const resumed = createStoryDirector(back.ports);
      run(resumed, 1, { x: 174, z: 733, speed: 0, riding: false });
      expect(resumed.state().objective, id).toBe(id);
      expect(resumed.passed('go-to-cowork'), id).toBe(true);
    }

    // An old "done" resumes in free time, never in an empty chip.
    const done = fakeWorld();
    done.stored.value = 'done';
    const finished = createStoryDirector(done.ports);
    run(finished, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(finished.state().objective).toBe('free-time');
    expect(finished.objective()?.text).toMatch(/^Free time/);

    // A reload during the ride or on Sunday evening starts in front of the flat's door.
    const early = fakeWorld();
    early.stored.value = 'ride-to-flat';
    const restarted = createStoryDirector(early.ports);
    run(restarted, 1, { x: 0, z: 0, speed: 0, riding: false });
    expect(restarted.state().objective).toBe('catch-key');
    expect(early.placed).toHaveLength(1);
    expect(early.placed[0].z).toBeCloseTo(885 - STORY.resumeFrontM);
    expect(early.hidden.get('franchovy')).toBe(false);
    for (const id of ['dinner', 'sleep']) {
      const evening = fakeWorld();
      evening.stored.value = id;
      const resumed = createStoryDirector(evening.ports);
      run(resumed, 1, { x: 0, z: 0, speed: 0, riding: false });
      expect(resumed.state().objective, id).toBe(id);
      expect(resumed.day(), id).toBe('sunday');
      expect(evening.placed, id).toHaveLength(1);
      expect(evening.hidden.get('brainorb')).toBe(true);
      expect(evening.hidden.get('franchovy')).toBe(true);
    }
    // Monday's way to the cowork starts at the wake, in front of the flat's door: the game's
    // spawn lies inside the cowork's reach and would end the step at once.
    const monday = fakeWorld();
    monday.stored.value = 'go-to-cowork';
    const cowork = createStoryDirector(monday.ports);
    run(cowork, 1, { x: 0, z: 0, speed: 0, riding: false });
    expect(cowork.state().objective).toBe('go-to-cowork');
    expect(cowork.day()).toBe('monday');
    expect(monday.placed).toHaveLength(1);
    expect(monday.placed[0].z).toBeCloseTo(885 - STORY.resumeFrontM);
    // A morning of the heist starts at the flat door; the Walk where it starts, by Gigi.
    for (const [id, day] of [['market-coffee', 'tuesday'], ['to-lido', 'monday']] as const) {
      const morning = fakeWorld();
      morning.stored.value = id;
      const resumed = createStoryDirector(morning.ports);
      run(resumed, 1, { x: 0, z: 0, speed: 0, riding: false });
      expect(resumed.day(), id).toBe(day);
      expect(morning.placed, id).toHaveLength(1);
    }
  });

  it('lets the incoming scene show both flatmates when resuming at the talk', () => {
    const world = fakeWorld();
    world.stored.value = 'hear-kickoff';
    const story = createStoryDirector(world.ports);
    story.onStart((step) => {
      if (step !== 'hear-kickoff') return;
      world.ports.npcs.setHidden('brainorb', false);
      world.ports.npcs.setHidden('franchovy', false);
    });
    run(story, 1, { x: 0, z: 0, speed: 0, riding: false });
    expect(world.hidden.get('brainorb')).toBe(false);
    expect(world.hidden.get('franchovy')).toBe(false);
  });

  it('looks at a resumed step from where it placed the player, not from the spawn', () => {
    // The game's spawn lies inside the cowork's reach; the resume moves the player to the flat
    // door. The frame of the resume still carries the spawn and must not end the step.
    for (const stored of ['go-to-cowork', null]) {
      const world = fakeWorld();
      world.stored.value = stored;
      const story = createStoryDirector(world.ports);
      let at = { x: 174, z: 733, speed: 0, riding: false };
      for (let t = 0; t < 2; t += 0.1) {
        story.update(0.1, at, false);
        const placed = world.placed.at(-1);
        if (placed) at = { ...at, x: placed.x, z: placed.z };
      }
      expect(world.placed, String(stored)).toHaveLength(1);
      expect(story.state(), String(stored)).toMatchObject({
        phase: 'active',
        objective: 'go-to-cowork',
      });
    }
  });

  it('names the taxi on the chip of a far goal, and draws no walking route while it is far', () => {
    const world = fakeWorld();
    world.stored.value = 'taxi-home';
    const story = createStoryDirector(world.ports);
    const def = OBJECTIVES.find((item) => item.id === 'taxi-home');
    const beyondM = def?.taxi?.beyondM ?? 0;
    expect(beyondM).toBeGreaterThan(def?.reachM ?? Infinity);
    // Far off on foot: the chip names the taxi and its call key, no way on foot.
    const chip = 'Home · P: taxi';
    run(story, 1, { x: 300, z: 1300, speed: 0, riding: false });
    expect(story.objective()).toMatchObject({ id: 'taxi-home', text: chip, byTaxi: true, x: 0,
      z: 890 });
    expect(story.objective()?.text).toContain(`${TAXI.callLabel}: taxi`);
    // On the scooter the route is the step again; the words stay the same.
    run(story, 0.1, { x: 300, z: 1300, speed: 5, riding: true });
    expect(story.objective()?.text).toBe(chip);
    expect(story.objective()?.byTaxi).toBeUndefined();
    // After the ride (a short walk left) the route is back, then home takes over.
    run(story, 0.1, { x: 0, z: 890 + beyondM - 20, speed: 0, riding: false });
    expect(story.objective()).toMatchObject({ id: 'taxi-home', text: chip });
    expect(story.objective()?.byTaxi).toBeUndefined();
    run(story, 0.2, { x: 0, z: 895, speed: 0, riding: false });
    expect(story.state().beat).toBe('home');
    // Only the far stops of the week send the player to the taxi; the cowork is a walk.
    expect(OBJECTIVES.filter((item) => item.taxi !== undefined).map((item) => item.id))
      .toEqual(['taxi-home', 'market-coffee', 'harbour-crate', 'bank-ticket']);
  });

  it('skips the rest of a beat with its actions, without its lines', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    story.beginRide();
    run(story, 0.2, { x: 612, z: 1118, speed: 0, riding: true });
    run(story, 0.3, { x: 5, z: 892, speed: 0, riding: true });
    expect(story.state().beat).toBe('at-door');
    run(story, 0.2, { x: 5, z: 892, speed: 0, riding: false });
    const said = world.said.length;
    expect(story.skipBeat()).toBe(true);
    expect(world.doorOpen).toBe(true);
    expect(world.said.length).toBe(said);
    expect(story.state().objective).toBe('catch-key');
    expect(story.skipBeat()).toBe(false);
    story.complete('catch-key');
    run(story, 0.6, { x: 5, z: 892, speed: 0, riding: false });
    expect(story.skipBeat()).toBe(true);
    expect(world.log).toContain('compact false');
    expect(world.log).toContain('toast New item: flat key');
    expect(story.state().objective).toBe('dinner');
    // The sleep card's "wake" runs on a skip too, so Space never leaves the screen dark.
    const night = fakeWorld();
    night.stored.value = 'sleep';
    const bed = createStoryDirector(night.ports);
    run(bed, 1, { x: 1, z: 884, speed: 0, riding: false });
    expect(bed.use()).toBe(true);
    run(bed, 0.2, { x: 1, z: 884, speed: 0, riding: false });
    expect(bed.skipBeat()).toBe(true);
    expect(night.log).toContain('act wake');
    expect(bed.state().objective).toBe('go-to-cowork');
  });

  it('keeps the player on track: one line past the leash, back on track when lost', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    world.stored.value = 'go-to-cowork';
    // Start next to the flat, 220 m from the cowork.
    run(story, 1, { x: 0, z: 890, speed: 0, riding: false });
    expect(story.state().objective).toBe('go-to-cowork');
    const before = world.said.length;
    // Walk away west: no line within the leash, one past it, then a pause between lines.
    run(story, 0.5, { x: -200, z: 890, speed: 4, riding: false });
    expect(world.said.length).toBe(before);
    expect(story.lost()).toBeNull();
    run(story, 0.5, { x: -300, z: 890, speed: 4, riding: false });
    expect(world.said.length).toBe(before + 1);
    expect(world.said.at(-1)).toMatch(/^BRAINORB: /);
    const turn = story.takeTurn();
    expect(turn).toEqual({ x: 174, z: 733 });
    expect(story.takeTurn()).toBeNull();
    run(story, 2, { x: -320, z: 890, speed: 4, riding: false });
    expect(world.said.length).toBe(before + 1);
    expect(story.lost()).toBeNull();
    expect(story.prompt()).toBeNull();
    // Far off: "back on track" is offered, 60 m before the goal, facing it.
    run(story, 0.2, { x: -700, z: 890, speed: 4, riding: false });
    const lost = story.lost();
    expect(lost).not.toBeNull();
    expect(Math.hypot((lost?.x ?? 0) - 174, (lost?.z ?? 0) - 733)).toBeCloseTo(GUARD.respawnBeforeM);
    expect(story.prompt()).toBe(GUARD.respawnPrompt);
    story.respawned();
    expect(story.lost()).toBeNull();
  });

  it('shows the handover hint for a few seconds', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    story.hint('W A S D to ride', 2);
    expect(story.prompt()).toBe('W A S D to ride');
    run(story, 2.2, { x: 0, z: 0, speed: 0, riding: true }, true);
    expect(story.prompt()).toBeNull();
  });

  it('jumps to a later objective from outside and hides the beacon', () => {
    const world = fakeWorld();
    world.stored.value = 'go-to-cowork';
    const story = createStoryDirector(world.ports);
    run(story, 1, { x: 0, z: 890, speed: 0, riding: false });
    expect(story.state().objective).toBe('go-to-cowork');
    expect(world.beacon).toBe('Cowork');
    expect(story.jump('free-time')).toBe(true);
    expect(world.beacon).toBeNull();
    expect(story.state()).toMatchObject({ phase: 'active', objective: 'free-time' });
    expect(story.passed('lock-in')).toBe(true);
    expect(world.stored.value).toBe('free-time');
    // Free time has no target: no beacon comes back.
    run(story, 1, { x: 0, z: 890, speed: 0, riding: false });
    expect(world.beacon).toBeNull();
    // A jump to an objective with a target shows that one's beacon on the next frame.
    const next = fakeWorld();
    next.stored.value = 'go-to-cowork';
    const kickoff = createStoryDirector(next.ports);
    run(kickoff, 1, { x: 0, z: 890, speed: 0, riding: false });
    expect(kickoff.jump('hear-kickoff')).toBe(true);
    expect(next.beacon).toBeNull();
    run(kickoff, 0.1, { x: 0, z: 890, speed: 0, riding: false });
    expect(next.beacon).toBe('Kick-off');
  });

  it('jumps off the Sunday ride into the state the skipped steps would have left', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    story.beginRide(true);
    run(story, 0.5, { x: 500, z: 500, speed: 5, riding: true });
    expect(world.hidden.get('brainorb')).toBe(true);
    expect(story.state()).toMatchObject({ objective: 'ride-to-flat', gigiInTrailer: true });
    expect(story.day()).toBe('sunday');
    world.log.length = 0;
    expect(story.jump('free-time')).toBe(true);
    // The flatmates stay inside, Gigi is off the trailer, and it is Friday night.
    expect(world.hidden.get('brainorb')).toBe(true);
    expect(world.hidden.get('franchovy')).toBe(true);
    expect(world.log).toEqual(['home gigi']);
    expect(world.seated).toBe(false);
    expect(world.hidden.get('gigi')).toBe(false);
    expect(story.state().gigiInTrailer).toBe(false);
    expect(story.day()).toBe('friday');

    // A jump to the fob keeps Sunday and leaves the flatmates at the door.
    const next = fakeWorld();
    const sunday = createStoryDirector(next.ports);
    sunday.beginRide();
    run(sunday, 0.5, { x: 500, z: 500, speed: 5, riding: true });
    next.log.length = 0;
    expect(sunday.jump('catch-key')).toBe(true);
    expect(next.hidden.get('brainorb')).toBe(false);
    expect(next.log).toEqual([]);
    expect(sunday.day()).toBe('sunday');
  });

  it('refuses a jump to an unknown id, while idle, in a beat and backwards', () => {
    const world = fakeWorld();
    world.stored.value = 'to-lido';
    const story = createStoryDirector(world.ports);
    // Before the start nothing jumps, and a refused jump leaves the auto-resume alone.
    expect(story.jump('nowhere')).toBe(false);
    expect(story.jump('lock-in')).toBe(false);
    expect(story.state().phase).toBe('idle');
    run(story, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(story.state().objective).toBe('to-lido');
    expect(story.jump('nowhere')).toBe(false);
    expect(story.jump('to-lido')).toBe(false);
    expect(story.jump('hear-kickoff')).toBe(false);
    expect(story.state().objective).toBe('to-lido');
    expect(world.stored.value).toBe('to-lido');

    const beat = fakeWorld();
    beat.stored.value = 'go-to-cowork';
    const greeting = createStoryDirector(beat.ports);
    run(greeting, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(greeting.state().beat).toBe('annex');
    expect(greeting.jump('free-time')).toBe(false);
    expect(greeting.state().beat).toBe('annex');
  });

  it('still reaches and plays beats while muted, without the leash', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    world.stored.value = 'go-to-cowork';
    const muted = (seconds: number, x: number, z: number, speed: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        story.update(0.1, { x, z, speed, riding: false }, false, true);
      }
    };
    muted(1, 0, 890, 0);
    expect(story.state().objective).toBe('go-to-cowork');
    expect(world.beacon).toBe('Cowork');
    const before = world.said.length;
    // Past the leash and far beyond "lost": no line, no camera turn, no "back on track".
    muted(0.5, -300, 890, 4);
    muted(0.5, -700, 890, 4);
    expect(world.said.length).toBe(before);
    expect(story.takeTurn()).toBeNull();
    expect(story.lost()).toBeNull();
    expect(story.prompt()).toBeNull();
    // A hint line still shows.
    story.hint('Hold still', 5);
    expect(story.prompt()).toBe('Hold still');
    // The mute ends: the leash restarts from where the player stands.
    run(story, 0.5, { x: -700, z: 890, speed: 4, riding: false });
    expect(world.said.length).toBe(before);
    expect(story.lost()).toBeNull();
    // Muted is not cinematic: the goal is still reached and its beat plays to the end.
    muted(0.2, 174, 733, 0);
    expect(story.state().beat).toBe('annex');
    muted(40, 174, 733, 0);
    expect(story.state().objective).toBe('hear-kickoff');
    expect(world.said.some((line) => line.startsWith('JIN'))).toBe(true);
  });
});

describe('HUD goal chip', () => {
  const nearest = {
    location: { nr: 5, name: 'Bar', purpose: '', lat: 0, lon: 0, x: 3, z: 4, verified: true },
    distance: 567,
  };

  it('shows the goal instead of the nearest place', () => {
    const chip = goalChip({ objective: { text: 'Go to the cowork', distanceM: 565 } }, nearest);
    expect(chip).toMatchObject({ label: 'Goal', text: 'Go to the cowork', distance: '565 m' });
    expect(goalChip({}, nearest)).toMatchObject({
      label: 'Nearby',
      text: '5 · Bar',
      distance: '567 m',
      target: { x: 3, z: 4 },
    });
    expect(goalChip({ objective: null }, null)).toBeNull();
  });

  it('gives kilometres from 1000 m on and no distance without a target', () => {
    const far = goalChip({ objective: { text: 'Ride to your flat', distanceM: 2200 } }, null);
    expect(far?.distance).toBe('2.20 km');
    const lost = goalChip({ objective: { text: 'Play a match', distanceM: NaN } }, null);
    expect(lost).toMatchObject({ distance: null, target: null });
  });

  it('names the controls of the way you move', () => {
    const labels = (riding: boolean): string =>
      keyHints(riding)
        .map((hint) => hint.label)
        .join(' ');
    expect(labels(true)).toContain('steer');
    expect(labels(true)).not.toContain('walk');
    expect(labels(false)).toContain('walk');
    expect(labels(false)).toContain('phone');
  });
});

describe('marker label suppression', () => {
  it('stores and reads the suppressed location numbers on the scene', () => {
    const scene = new Scene();
    expect(suppressedMarkerLabels(scene)).toEqual([]);
    setSuppressedMarkerLabels(scene, [3]);
    expect(suppressedMarkerLabels(scene)).toEqual([3]);
    setSuppressedMarkerLabels(scene, []);
    expect(suppressedMarkerLabels(scene)).toEqual([]);
  });
});

describe('hud prompt line', () => {
  it('puts the E hint and the talk hint on one line', () => {
    expect(joinHints('E: play table tennis with Pablo', 'T: talk to Gigi')).toBe(
      'E: play table tennis with Pablo   T: talk to Gigi',
    );
    expect(joinHints(null, 'T: talk to Gigi')).toBe('T: talk to Gigi');
    expect(joinHints('', null)).toBeNull();
  });
});

describe('ride alone (arrival v3)', () => {
  it("keeps the first ride on track with the player's own thoughts, not Gigi", () => {
    const ride = OBJECTIVES.find((item) => item.id === 'ride-to-flat');
    expect(ride?.leash).toBe('self');
    expect(GUARD_LINES.self.length).toBeGreaterThan(0);
    for (const line of GUARD_LINES.self) expect(line.speaker).toBe('YOU');
    for (const id of ['at-door', 'move-in', 'dinner', 'sleep']) {
      const beat = BEATS.find((item) => item.id === id);
      expect(beat, id).toBeDefined();
      expect(beat?.steps.some((step) => step.action === 'gigi-off'), id).toBe(false);
      expect(beat?.steps.some((step) => step.speaker === 'GIGI'), id).toBe(false);
    }
  });

  it('turns the scooter along the route on "back on track" (heading from the view yaw)', () => {
    // The yaw respawnPoint gives looks from the spot to the goal; the heading must too.
    const spot = respawnPoint({ x: 0, z: 0 }, { x: 0, z: 100 }, 60);
    const heading = headingAlongView(spot.yaw);
    // From (0, 60) towards the goal at the origin: forward is -z.
    expect(Math.sin(heading)).toBeCloseTo(0, 9);
    expect(Math.cos(heading)).toBeCloseTo(-1, 9);
    const east = headingAlongView(respawnPoint({ x: 100, z: 0 }, { x: 0, z: 0 }, 60).yaw);
    expect(Math.sin(east)).toBeCloseTo(1, 9);
  });
});
