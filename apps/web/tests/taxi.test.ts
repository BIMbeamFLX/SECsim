import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OBJECTIVES } from '../src/objectives/data';
import { holdsAtFlat } from '../src/objectives/logic';
import { TAXI, TAXI_LINES, TAXI_UI } from '../src/taxi/data';
import {
  approachPath,
  atLastDrop,
  createRide,
  type DestinationInput,
  nearestPickup,
  parseTaxiSave,
  pickerKeys,
  pickupStop,
  rankCallOffered,
  refusal,
  type TaxiPlace,
  taxiDestinations,
  visit,
} from '../src/taxi/logic';
import { FrontSide, type Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import {
  createRankSigns,
  createTaxiGeometry,
  parkedTaxiMatrix,
  TAXI_SIZE,
} from '../src/taxi/model';

const FLAT: TaxiPlace = { nr: 3, name: 'Flat', x: 0, z: 890 };
const COWORK: TaxiPlace = { nr: 2, name: 'Coworking', x: 174, z: 733 };
const BAR: TaxiPlace = { nr: 5, name: 'Barreirinha', x: 1640, z: 1080 };
const LIDO: TaxiPlace = { nr: 9, name: 'Lido', x: -1800, z: 1300 };

function input(extra: Partial<DestinationInput> = {}): DestinationInput {
  return {
    goal: null,
    known: [FLAT, COWORK, BAR, LIDO],
    home: FLAT,
    here: { x: 600, z: 1100 },
    hereM: TAXI.hereM,
    max: TAXI.maxDestinations,
    ...extra,
  };
}

describe('taxi destinations', () => {
  it('puts the current goal first, then known places by distance, home last', () => {
    const list = taxiDestinations(input({ goal: { ...COWORK, name: 'Cowork' } }));
    expect(list.map((d) => [d.name, d.tag])).toEqual([
      ['Cowork', 'goal'],
      ['Barreirinha', null],
      ['Lido', null],
      ['Flat', 'home'],
    ]);
  });

  it('names a place the same in every list: the picker name wins over the world name', () => {
    const names = TAXI_UI.placeNames;
    const world = { ...COWORK, name: 'Coworking' };
    // Monday: the story goal says "Cowork"; week 4: the known place from locations.json.
    const monday = taxiDestinations(input({ goal: { ...COWORK, name: 'Cowork' }, names }));
    const week4 = taxiDestinations(input({ goal: null, known: [world], names }));
    expect(monday.find((d) => d.nr === 2)?.name).toBe('Cowork');
    expect(week4.find((d) => d.nr === 2)?.name).toBe('Cowork');
    expect(taxiDestinations(input({ goal: world, names }))[0].name).toBe('Cowork');
    const src = readFileSync(new URL('../src/taxi/index.ts', import.meta.url), 'utf8');
    expect(src).toContain('names: TAXI_UI.placeNames,');
  });

  it('never offers where the player stands, nor a place twice', () => {
    const list = taxiDestinations(input({ here: { x: 170, z: 735 }, goal: COWORK }));
    expect(list.some((d) => d.nr === 2)).toBe(false);
    const names = list.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps a seat for home when the list is full and knows nothing unknown', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      nr: 100 + i,
      name: `Place ${i}`,
      x: 1000 + i * 100,
      z: 0,
    }));
    const list = taxiDestinations(input({ known: [FLAT, ...many], max: 7 }));
    expect(list).toHaveLength(7);
    expect(list.at(-1)?.tag).toBe('home');
    expect(taxiDestinations(input({ known: [], home: null }))).toEqual([]);
  });

  it('offers a goal without a location number, e.g. Mapsky in the courtyard', () => {
    const goal = { nr: null, name: 'Mapsky', x: 161.5, z: 739.4 };
    const list = taxiDestinations(input({ goal, known: [], home: FLAT }));
    expect(list.map((d) => d.name)).toEqual(['Mapsky', 'Flat']);
  });
});

describe('what the taxi knows', () => {
  it('learns places the player visited, once, and survives bad storage', () => {
    const save = parseTaxiSave(null);
    expect(visit(save, [FLAT, COWORK], { x: 10, z: 890 }, TAXI.visitM)).toBe(true);
    expect(visit(save, [FLAT, COWORK], { x: 10, z: 890 }, TAXI.visitM)).toBe(false);
    expect(save.known).toEqual([3]);
    const back = parseTaxiSave(JSON.stringify({ ...save, rides: 2 }));
    expect(back).toEqual({ known: [3], rides: 2, talked: false, paid: 0 });
    expect(parseTaxiSave('{"known":[1,1,"x"],"rides":-3}')).toEqual({ known: [1], rides: 0, talked: false, paid: 0 });
    expect(parseTaxiSave('nope')).toEqual({ known: [], rides: 0, talked: false, paid: 0 });
  });

  it('refuses with a reason: locked first, then busy, scooter, stairs, nowhere', () => {
    const ok = { unlocked: true, riding: false, busy: false, roadNear: true, destinations: 2 };
    expect(refusal(ok)).toBeNull();
    expect(refusal({ ...ok, unlocked: false, riding: true })).toBe('locked');
    expect(refusal({ ...ok, busy: true })).toBe('busy');
    expect(refusal({ ...ok, riding: true })).toBe('riding');
    expect(refusal({ ...ok, roadNear: false })).toBe('noRoad');
    expect(refusal({ ...ok, destinations: 0 })).toBe('nowhere');
    for (const key of ['locked', 'riding', 'noRoad', 'busy', 'nowhere'] as const) {
      expect(TAXI_LINES[key].length).toBeGreaterThan(3);
    }
  });
});

describe('taxi pickup', () => {
  const reach = { roadM: TAXI.pickupRoadM, dropM: TAXI.dropPickupM };
  // The Lido's arrival point lies further from the road than a pickup allows.
  const road = { x: LIDO.x, z: LIDO.z - (TAXI.pickupRoadM + 15) };

  it('picks up where it last dropped the player, also without a road in pickup reach', () => {
    const ok = { unlocked: true, riding: false, busy: false, destinations: 2 };
    const steps = { x: LIDO.x + 10, z: LIDO.z + 10 };
    expect(atLastDrop(steps, null, TAXI.dropPickupM)).toBe(false);
    expect(refusal({ ...ok, roadNear: atLastDrop(steps, null, TAXI.dropPickupM) })).toBe('noRoad');
    expect(atLastDrop(steps, LIDO, TAXI.dropPickupM)).toBe(true);
    expect(refusal({ ...ok, roadNear: atLastDrop(steps, LIDO, TAXI.dropPickupM) })).toBeNull();
    // Walked off: the drop-off no longer counts, the road rule decides again.
    const pool = { x: LIDO.x, z: LIDO.z + TAXI.dropPickupM + 1 };
    expect(atLastDrop(pool, LIDO, TAXI.dropPickupM)).toBe(false);
  });

  it('points a refused call at the nearest pickup spot: the street or the last drop-off', () => {
    const pool = { x: LIDO.x, z: LIDO.z + 120 };
    expect(nearestPickup(pool, null, null, reach)).toBeNull();
    expect(nearestPickup(pool, road, null, reach)).toEqual({ ...road, reachM: TAXI.pickupRoadM });
    // The drop-off is nearer than the street behind it.
    expect(nearestPickup(pool, road, LIDO, reach)).toEqual({
      x: LIDO.x,
      z: LIDO.z,
      reachM: TAXI.dropPickupM,
    });
    // Up the hill the street is nearer than the drop-off.
    const hill = { x: LIDO.x, z: LIDO.z - 200 };
    expect(nearestPickup(hill, road, LIDO, reach)?.z).toBe(road.z);
    expect(TAXI.pickupSearchM).toBeGreaterThan(TAXI.pickupRoadM);
    // The chip names the step and the call key, as the refusal line names the street.
    expect(TAXI_UI.streetChip).toContain(`${TAXI.callLabel}: taxi`);
    expect(TAXI_UI.streetChip).toMatch(/street/);
    expect(TAXI_LINES.noRoad).toMatch(/street/);
    // At a rank the prompt names the chip's key as well, so one step has one key in both.
    expect(TAXI_UI.rankPrompt).toContain(`${TAXI.callLabel} · call a taxi`);
  });

  it('stops on a staged lane first, then a road in reach, then the last drop-off', () => {
    const lane = { x: -20, z: 40, dx: 1, dz: 0 };
    const street = { x: 5, z: 0, dx: 0, dz: 1 };
    const atDrop = { x: LIDO.x, z: LIDO.z, dx: 1, dz: 0 };
    const base = {
      at: { x: 0, z: 0 },
      lane: null,
      road: null,
      lastDrop: null,
      dropM: TAXI.dropPickupM,
      roadAt: () => atDrop,
    };
    expect(pickupStop({ ...base, lane, road: street })).toEqual({ ...lane, staged: true });
    expect(pickupStop({ ...base, road: street })).toEqual(street);
    expect(pickupStop(base)).toBeNull();
    // Still at the Lido, where no road is in reach: the taxi comes to the drop-off's road.
    expect(pickupStop({ ...base, at: LIDO, lastDrop: LIDO })).toEqual(atDrop);
    const away = { x: LIDO.x, z: LIDO.z + TAXI.dropPickupM + 1 };
    expect(pickupStop({ ...base, at: away, lastDrop: LIDO })).toBeNull();
  });

  it('pulls up along the streets to a road stop, but straight down a staged lane', () => {
    const m = TAXI.approachM;
    const streets = [{ x: 0, z: -200 }, { x: 0, z: -100 }, { x: 0, z: 0 }];
    const road = { x: 0, z: 0, dx: 1, dz: 0 };
    const viaStreets = approachPath(road, streets, m);
    expect(viaStreets[0]).toEqual({ x: 0, z: -m });
    expect(viaStreets.at(-1)).toEqual({ x: 0, z: 0 });
    // No usable streets: straight in from behind, in the direction of the segment.
    expect(approachPath(road, null, m)).toEqual([{ x: -m, z: 0 }, { x: 0, z: 0 }]);
    expect(approachPath(road, [{ x: 0, z: 0 }], m)).toEqual([{ x: -m, z: 0 }, { x: 0, z: 0 }]);
    // A staged lane lies off the street graph: whatever the router finds, the taxi comes in
    // along the lane.
    const lane = { x: 0, z: 0, dx: 0, dz: -1, staged: true };
    expect(approachPath(lane, streets, m)).toEqual([{ x: 0, z: m }, { x: 0, z: 0 }]);
  });

  it('offers the rank call only when nothing holds the player (one clear next step)', () => {
    const free = { idle: true, nearRank: true, riding: false, held: false };
    expect(rankCallOffered(free)).toBe(true);
    // The move-in beat at the flat door: BrainOrb talks, dinner is next, no taxi on offer.
    expect(rankCallOffered({ ...free, held: true })).toBe(false);
    expect(rankCallOffered({ ...free, nearRank: false })).toBe(false);
    expect(rankCallOffered({ ...free, riding: true })).toBe(false);
    expect(rankCallOffered({ ...free, idle: false })).toBe(false);
    // The prompt asks the same hold the call does.
    const source = readFileSync(new URL('../src/taxi/index.ts', import.meta.url), 'utf8');
    expect(source).toContain('held: options.blocked(),');
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const blocked = game.slice(game.indexOf("unlocked: () => story.passed('ride-to-flat'),"));
    const held = blocked.slice(0, blocked.indexOf('riding: () =>'));
    expect(held).toContain('story.scripted()');
    expect(held).toContain('holdsAtFlat(OBJECTIVES, story.objective()?.id)');
    // The evenings at the flat hold the player: dinner and every bed, not the day's ways out.
    expect(holdsAtFlat(OBJECTIVES, 'dinner')).toBe(true);
    for (const id of ['sleep', 'sleep-mon', 'sleep-tue', 'sleep-wed', 'sleep-thu']) {
      expect(holdsAtFlat(OBJECTIVES, id), id).toBe(true);
    }
    expect(holdsAtFlat(OBJECTIVES, 'go-to-cowork')).toBe(false);
    expect(holdsAtFlat(OBJECTIVES, 'market-coffee')).toBe(false);
    expect(holdsAtFlat(OBJECTIVES, 'ride-to-flat')).toBe(false);
    expect(holdsAtFlat(OBJECTIVES, null)).toBe(false);
  });
});

describe('the ride', () => {
  const timing = { waitS: 4, fadeS: 0.5, rideS: 2.5, leaveS: 3 };

  it('waits, fades out, rides, drops, fades in and leaves; Space skips the ride', () => {
    const ride = createRide(timing);
    expect(ride.choose({ ...COWORK, tag: null })).toBe(false);
    expect(ride.pick()).toBe(true);
    expect(ride.pick()).toBe(false);
    expect(ride.choose({ ...COWORK, tag: 'goal' })).toBe(true);
    const events: string[] = [];
    let t = 0;
    const run = (seconds: number): void => {
      for (let s = 0; s < seconds; s += 0.05) {
        t += 0.05;
        for (const event of ride.step(0.05)) events.push(event.type);
      }
    };
    run(4.1);
    expect(events).toEqual(['pulled-up']);
    run(0.6);
    expect(ride.phase).toBe('ride');
    expect(ride.black).toBe(1);
    ride.skip();
    run(0.1);
    expect(events).toEqual(['pulled-up', 'black', 'drop']);
    run(0.6);
    expect(ride.black).toBe(0);
    run(3.1);
    expect(events).toEqual(['pulled-up', 'black', 'drop', 'clear', 'gone']);
    expect(ride.phase).toBe('idle');
    expect(ride.destination).toBeNull();
    // Wait plus fades plus the skipped cut: well under ten seconds of the player's time.
    expect(t).toBeLessThan(10);
  });

  it('can be cancelled in the picker', () => {
    const ride = createRide(timing);
    ride.pick();
    ride.cancel();
    expect(ride.phase).toBe('idle');
    expect(ride.step(1)).toEqual([]);
  });
});

describe('the taxi model and its hooks', () => {
  it('stays low poly: one geometry with vertex colours, a few hundred triangles', () => {
    const geometry = createTaxiGeometry();
    const triangles = geometry.getAttribute('position').count / 3;
    expect(triangles).toBeGreaterThan(80);
    expect(triangles).toBeLessThan(400);
    expect(geometry.getAttribute('color')).toBeDefined();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const length = (box?.max.z ?? 0) - (box?.min.z ?? 0);
    expect(length).toBeGreaterThanOrEqual(TAXI_SIZE.lengthM);
    expect(length).toBeLessThan(TAXI_SIZE.lengthM + 0.1);
    expect(box?.min.y ?? -1).toBeGreaterThanOrEqual(-1e-6);
  });

  it('has sloping front and rear glass above the beltline', () => {
    const geometry = createTaxiGeometry();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const slopes = new Set<number>();
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 1.4 || normal.getY(i) < 0.3 || Math.abs(normal.getZ(i)) < 0.4) continue;
      slopes.add(Math.sign(normal.getZ(i)));
    }
    expect(slopes).toEqual(new Set([-1, 1]));
    geometry.dispose();
  });

  it('reserves the call key in the open world and marks every hook in game.ts', () => {
    const src = (path: string): string =>
      readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
    const files = ['game.ts', 'mesh/index.ts', 'player/input.ts', 'ui/controls.ts',
      'vehicles/config.ts', 'npc/data.ts'];
    for (const file of files) {
      expect(src(file).includes(`'${TAXI.callKey}'`), file).toBe(false);
    }
    // P controls playback inside the two overlays. Capture must stop it before the taxi
    // can queue a ride, then release it when the overlay closes.
    expect(src('taxi/index.ts')).toContain("window.addEventListener('keydown', onCallKey)");
    for (const file of ['lockin/index.ts', 'talks/index.ts']) {
      const overlay = src(file);
      expect(overlay, file).toContain("window.addEventListener('keydown', onKeyDown, true)");
      expect(overlay, file).toContain("window.removeEventListener('keydown', onKeyDown, true)");
      const handler = overlay.slice(overlay.indexOf('function onKeyDown('));
      expect(handler.split(`'${TAXI.callKey}'`)[0], file).toContain('event.stopImmediatePropagation()');
    }
    // The taxi's calls in the frame loop, the prompt line and the menu carry the mark.
    const game = src('game.ts');
    const calls = game
      .split('\n')
      .filter((line) => /\btaxi\.(update|prompt|active|dispose|debug)\b/.test(line));
    expect(calls.length).toBeGreaterThan(4);
    for (const line of calls) expect(line, line).toContain('// flow hook');
    // The game shows the way to the pickup spot on the chip and the route.
    expect(game.match(/taxi\.pickupGuide\(\)/g)?.length).toBe(2);
  });

  it('hides the scooter prompt and keeps E off the scooter while the taxi talk is open', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain('(story.scripted() || taxi.active ? null : vehicleHud.prompt) ??');
    expect(game).not.toContain('(story.scripted() ? null : vehicleHud.prompt)');
    expect(game).toContain('const taxiOpen = taxi.active; // flow hook');
    expect(game).toContain('!story.scripted() && !taxiOpen) {');
    // The frame idles the input while the taxi takes it: update() is true during the talk.
    expect(game).toContain(
      'taxi.update(dt, subject(), raw.interact && !scooterAtHand && !week1Offers) || // flow hook');
  });

  it('keeps E off a rank in reach while week 1 offers its own E (Friday night at the door)', () => {
    // The Old Town rank's E reaches the spot a Friday night reload resumes at; the door's prompt
    // shows first on the line, so E must go there too, not to the taxi.
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain('const week1Offers = !story.scripted() && week1.prompt() !== null;');
    const offers = game.indexOf('const week1Offers =');
    expect(offers).toBeLessThan(game.indexOf('taxi.update(dt'));
    expect(game.indexOf('(story.scripted() ? null : week1.prompt()) ??')).toBeLessThan(
      game.indexOf('(scooterAtHand ? null : taxi.prompt()) ??'));
  });

  it('leaves E and the prompt line to a scooter at hand by a rank sign; P still calls', () => {
    // The morning's scooter stands about 2 m from the flat's rank sign: E there rides it.
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain(
      '!vehicles.riding && vehicles.nearestScooterM() <= SCOOTER.rider.mountRadiusM;');
    expect(game).toContain('(scooterAtHand ? null : taxi.prompt()) ?? // flow hook');
    expect(game.indexOf('const scooterAtHand =')).toBeLessThan(game.indexOf('taxi.update(dt'));
    // P queues the call on its own key, whatever E does.
    const taxi = readFileSync(new URL('../src/taxi/index.ts', import.meta.url), 'utf8');
    expect(taxi).toContain(
      'const asked = callQueued || (interact && nearRank && !options.riding());');
  });
});

describe('taxi picker keys', () => {
  it('shows only the number keys that pick a place', () => {
    expect(pickerKeys(1)).toBe('1');
    expect(pickerKeys(3)).toBe('1–3');
    expect(pickerKeys(0)).toBe('');
    expect(TAXI_UI.keys).toContain('{keys}');
    expect(TAXI_UI.keys.replace('{keys}', pickerKeys(1))).toBe('1 · pick   Esc · cancel');
  });
});

describe('parked rank taxi', () => {
  it('sits on a sloping street with every wheel on the paving', () => {
    // A street climbing 12 % along x and 4 % along z; the rank taxi parks heading along x.
    const heightAt = (x: number, z: number): number => 36 + 0.12 * x + 0.04 * z;
    const pose = { x: 10, y: heightAt(10, 5), z: 5, heading: Math.PI / 2 };
    const matrix = parkedTaxiMatrix(pose, heightAt);
    const halfL = TAXI_SIZE.lengthM * 0.35;
    const halfW = TAXI_SIZE.widthM * 0.4;
    for (const [side, along] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const wheel = new Vector3(side * halfW, 0, along * halfL).applyMatrix4(matrix);
      expect(Math.abs(wheel.y - heightAt(wheel.x, wheel.z))).toBeLessThan(0.03);
    }
    // Without a sampler it stays level, as before.
    const level = new Vector3(0, 0, halfL).applyMatrix4(parkedTaxiMatrix(pose));
    expect(level.y).toBeCloseTo(pose.y, 6);
  });
});

describe('taxi rank sign', () => {
  it('shows the plate the right way round from both sides: two front-side boards back to back', () => {
    const signs = createRankSigns([{ x: 3, y: 1, z: -2, yaw: 0.4 }]);
    const boards = signs.object.children.filter((child) => child.position.y > 3) as Mesh[];
    expect(boards).toHaveLength(2);
    for (const board of boards) {
      expect((board.material as MeshStandardMaterial).side).toBe(FrontSide);
    }
    expect(boards[1].rotation.y - boards[0].rotation.y).toBeCloseTo(Math.PI, 6);
    expect(boards[0].position.equals(boards[1].position)).toBe(true);
    signs.dispose();
  });
});
