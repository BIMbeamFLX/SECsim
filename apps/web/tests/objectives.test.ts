import { readFileSync } from 'node:fs';
import { type Material, type Mesh, Scene, Sprite, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { createKit } from '../src/cinematic/scenes/arrival/kit';
import {
  beaconFade,
  beaconRangeFade,
  createBeacon,
  SPOT_BEACON_RANGE,
} from '../src/cinematic/scenes/arrival/props';
import { BEATS, OBJECTIVES, RIDE_LINES, STORY } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import { createFlatDoor } from '../src/objectives/door';
import {
  createObjectiveChain,
  dueRideLines,
  type GroundPoint,
  lineSeconds,
  nearestWallSpot,
  type ObjectiveDef,
  parseStoredObjective,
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

describe('beats and ride lines', () => {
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

  it('makes ride lines due by distance travelled or to the target, once', () => {
    const due = (travelledM: number, toTargetM: number, played: string[] = []) =>
      dueRideLines(RIDE_LINES, 'ride-to-flat', new Set(played), { travelledM, toTargetM })
        .map((line) => line.id);
    expect(due(10, 2200)).toEqual([]);
    expect(due(320, 2000)).toEqual(['uptime']);
    expect(due(320, 2000, ['uptime'])).toEqual([]);
    expect(due(1000, 1200, ['uptime'])).toEqual(['stairs']);
    // The door line waits until the flat is the next thing, not 365 m and a junction away.
    expect(due(2000, 300, ['uptime', 'stairs'])).toEqual([]);
    expect(due(2000, 120, ['uptime', 'stairs'])).toEqual(['door']);
    expect(dueRideLines(RIDE_LINES, 'go-to-cowork', new Set(), { travelledM: 9e3, toTargetM: 0 }))
      .toEqual([]);
  });

  it('keeps subtitles readable', () => {
    expect(lineSeconds('Hi')).toBe(2.6);
    expect(lineSeconds('x'.repeat(400))).toBe(6);
  });
});

describe('story content', () => {
  const lines = [
    ...BEATS.flatMap((beat) => beat.steps.filter((step) => step.text !== undefined)),
    ...RIDE_LINES,
  ];
  const source = readFileSync(new URL('../src/objectives/data.ts', import.meta.url), 'utf8');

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

  it('marks every line of Gigi as needing his release', () => {
    const gigi = lines.filter((line) => line.speaker === 'GIGI');
    expect(gigi.length).toBeGreaterThanOrEqual(5);
    for (const line of gigi) {
      const at = source.indexOf(line.text ?? '');
      expect(at, line.text).toBeGreaterThan(0);
      expect(source.slice(Math.max(0, at - 220), at), line.text).toContain("needs Gigi's release");
    }
  });

  it('chains the objectives in story order with existing beats', () => {
    expect(OBJECTIVES.map((def) => def.id)).toEqual(['ride-to-flat', 'go-to-cowork', 'play-match']);
    const beatIds = new Set(BEATS.map((beat) => beat.id));
    for (const def of OBJECTIVES) {
      if (def.beat !== undefined) expect(beatIds.has(def.beat)).toBe(true);
      const next = def.next;
      if (next !== undefined) expect(OBJECTIVES.some((other) => other.id === next)).toBe(true);
    }
    expect(OBJECTIVES.find((def) => def.id === 'go-to-cowork')?.text).toBe('Go to the cowork');
    expect(OBJECTIVES.find((def) => def.id === 'play-match')?.text).toBe('Play a match');
    for (const beat of BEATS) {
      for (const step of beat.steps) expect(step.atS).toBeLessThan(beat.endS);
    }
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

  it('keeps a spot beacon local: its label never floats over the bay from the sea', () => {
    const table = OBJECTIVES.find((def) => def.id === 'play-match');
    const flat = OBJECTIVES.find((def) => def.id === 'ride-to-flat');
    expect(beaconRangeFade(30, table?.beaconM ?? 0)).toBe(1);
    expect(beaconRangeFade(SPOT_BEACON_RANGE.farM + 1, table?.beaconM ?? 0)).toBe(0);
    expect(beaconRangeFade(4000, flat?.beaconM ?? 0)).toBe(1);
    // A kit whose canvas works without a DOM, so the label sprite exists.
    const kit = { ...createKit(), canvas: () => new Texture() };
    const beacon = createBeacon(kit, 'Table tennis', table?.beaconM, table?.ringM);
    const label = beacon.object.children.find((child) => child instanceof Sprite);
    expect(label).toBeDefined();
    beacon.update(1, 3000);
    expect(label?.visible).toBe(false);
    expect(beacon.object.children.filter((child) => child.visible)).toHaveLength(0);
    beacon.update(1, 60);
    expect(label?.visible).toBe(true);
    const town = createBeacon(kit, 'Cowork', flat?.beaconM, flat?.ringM);
    town.update(1, 3000);
    expect(town.object.children.every((child) => child.visible)).toBe(true);
  });

  it('draws no goal label through walls: every beacon label is depth-tested', () => {
    const kit = { ...createKit(), canvas: () => new Texture() };
    for (const def of OBJECTIVES) {
      const beacon = createBeacon(kit, def.label, def.beaconM, def.ringM);
      const label = beacon.object.children.find((child) => child instanceof Sprite) as Sprite;
      expect(label.material.depthTest, def.id).toBe(true);
      expect(label.material.depthWrite, def.id).toBe(false);
      expect(label.position.y, def.id).toBeCloseTo(beacon.plateHeightM);
      beacon.object.traverse((child) => {
        const material = (child as Mesh).material as Material | undefined;
        if (material) expect(material.depthTest, `${def.id} ${child.name}`).toBe(true);
      });
    }
  });

  it('hides the goal label while its line of sight is blocked, the column stays', () => {
    const kit = { ...createKit(), canvas: () => new Texture() };
    const flat = OBJECTIVES.find((def) => def.id === 'ride-to-flat');
    const beacon = createBeacon(kit, 'Your flat', flat?.beaconM, flat?.ringM);
    const label = beacon.object.children.find((child) => child instanceof Sprite) as Sprite;
    const column = beacon.object.children.find((child) => child.name === 'goal-beacon-column');
    beacon.update(1, 800, 0);
    expect(label.visible).toBe(false);
    expect(column?.visible).toBe(true);
    beacon.update(1, 800, 0.5);
    expect(label.visible).toBe(true);
    expect(label.material.opacity).toBeCloseTo(0.5);
    beacon.update(1, 800);
    expect(label.material.opacity).toBe(1);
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
  ]);
  const homes = new Map(where);
  const log: string[] = [];
  const said: string[] = [];
  const stored: { value: string | null } = { value: null };
  let seated = true;
  let doorOpen = false;
  let beacon: string | null = null;
  let suppressed: readonly number[] = [];
  const arrivals: Record<number, GroundPoint> = { 2: { x: 174, z: 733 }, 3: { x: 0, z: 890 } };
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
  };
  return {
    ports,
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

  it('runs trailer, arrival, flatmates, cowork and Pablo in order; Gigi ends up visible', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    // Handover: the intro stages the ride while the cinematic still runs.
    world.hidden.set('gigi', true);
    story.beginRide();
    story.beginPlay();
    expect(story.state()).toMatchObject({ objective: 'ride-to-flat', gigiInTrailer: true });
    expect(world.hidden.get('brainorb')).toBe(true);
    expect(world.hidden.get('franchovy')).toBe(true);
    expect(world.log).toContain('compact true');
    expect(world.suppressed).toEqual([3]);
    run(story, 3, { x: 2200, z: 938, speed: 0, riding: true }, true);
    expect(world.beacon).toBeNull();
    run(story, 0.2, { x: 2200, z: 938, speed: 0, riding: true });
    expect(world.beacon).toBe('Your flat');
    expect(story.objective()?.text).toBe('Ride to your flat');

    // The ride: x falls by 10 m per tick at 16 m/s; Gigi talks three times on the way.
    for (let x = 2200; x > 20; x -= 10) story.update(0.6, { x, z: 900, speed: 16, riding: true },
      false);
    expect(world.said.filter((line) => line.startsWith('GIGI')).length).toBe(3);
    expect(story.state().objective).toBe('ride-to-flat');

    // Rolling through the goal does not count; stopping does.
    run(story, 0.5, { x: 5, z: 892, speed: 9, riding: true });
    expect(story.state().beat).toBeNull();
    run(story, 0.3, { x: 5, z: 892, speed: 0.3, riding: true });
    expect(story.state().beat).toBe('move-in');
    // The cast speaks: no "T: talk to Gigi" next to BrainOrb's and Franchovy's lines.
    expect(story.scripted()).toBe(true);
    expect(world.hidden.get('gigi')).toBe(false);
    expect(world.seated).toBe(false);
    expect(world.where.get('gigi')).toEqual({ x: 3, z: 892 });
    expect(world.beacon).toBeNull();
    expect(story.shot()).toBe('gigi');
    run(story, 23, { x: 5, z: 892, speed: 0, riding: false });
    expect(story.shot()).toBeNull();
    expect(world.log).toContain('toast New item: flat key');
    expect(world.doorOpen).toBe(true);
    expect(world.hidden.get('brainorb')).toBe(false);
    expect(world.hidden.get('franchovy')).toBe(false);
    expect(world.said.some((line) => line.startsWith('BRAINORB: '))).toBe(true);
    expect(world.said.some((line) => line.startsWith('FRANCHOVY: '))).toBe(true);
    expect(world.log).toContain('compact false');
    expect(story.state().objective).toBe('go-to-cowork');
    expect(story.scripted()).toBe(false);
    expect(world.beacon).toBe('Cowork');
    expect(world.suppressed).toEqual([2]);
    expect(story.objective()?.text).toBe('Go to the cowork');

    // Walking off: Gigi takes his shortcut home to the cowork once out of sight.
    run(story, 0.2, { x: 120, z: 800, speed: 4, riding: false });
    expect(world.log).toContain('home gigi');
    expect(world.hidden.get('gigi')).toBe(false);

    // At the cowork Pablo takes over and points at the table.
    run(story, 0.2, { x: 174, z: 736, speed: 3, riding: false });
    expect(story.state().beat).toBe('pablo');
    run(story, 19, { x: 174, z: 736, speed: 0, riding: false });
    const shortcut = "GIGI: Shortcut. It's on a map you don't have.";
    expect(world.said.some((line) => line === shortcut)).toBe(true);
    expect(world.said.some((line) => line.startsWith('PABLO: '))).toBe(true);
    expect(story.state().objective).toBe('play-match');
    expect(world.beacon).toBe('Table tennis');
    expect(world.suppressed).toEqual([]);
    expect(story.objective()?.distanceM).toBeCloseTo(Math.hypot(4, 8));
    expect(world.stored.value).toBe('play-match');

    // The match package ends the objective.
    expect(story.complete('go-to-cowork')).toBe(false);
    expect(story.complete('play-match')).toBe(true);
    expect(story.objective()).toBeNull();
    expect(world.stored.value).toBe('done');
  });

  it('starts by itself without the intro: Pablo greets, stored progress resumes', () => {
    const fresh = fakeWorld();
    const story = createStoryDirector(fresh.ports);
    run(story, 2, { x: 174, z: 733, speed: 0, riding: false }, true);
    expect(story.state().phase).toBe('idle');
    run(story, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(story.state().beat).toBe('pablo');
    expect(fresh.said.some((line) => line.startsWith('GIGI'))).toBe(false);
    expect(fresh.hidden.get('brainorb')).toBeUndefined();

    const back = fakeWorld();
    back.stored.value = 'play-match';
    const resumed = createStoryDirector(back.ports);
    run(resumed, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(resumed.state().objective).toBe('play-match');

    const done = fakeWorld();
    done.stored.value = 'done';
    const finished = createStoryDirector(done.ports);
    run(finished, 1, { x: 174, z: 733, speed: 0, riding: false });
    expect(finished.state().phase).toBe('idle');
    expect(finished.objective()).toBeNull();

    const early = fakeWorld();
    early.stored.value = 'ride-to-flat';
    const restarted = createStoryDirector(early.ports);
    run(restarted, 1, { x: 0, z: 0, speed: 0, riding: false });
    expect(restarted.state().objective).toBe('go-to-cowork');
  });

  it('shows the handover hint for a few seconds', () => {
    const world = fakeWorld();
    const story = createStoryDirector(world.ports);
    story.hint('W A S D to ride', 2);
    expect(story.prompt()).toBe('W A S D to ride');
    run(story, 2.2, { x: 0, z: 0, speed: 0, riding: true }, true);
    expect(story.prompt()).toBeNull();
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
    expect(labels(false)).toContain('menu');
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
