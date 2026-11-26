import { describe, expect, it } from 'vitest';
import {
  classifyLink,
  freeSpaceLossDb,
  linkMarginDb,
  MESH_RADIO,
  placeRelayBoats,
  planRelayBoats,
  relayCandidates,
  type RelayPoint,
} from '../src/world/mesh/relay-boats';

/**
 * The relay boats of the mesh lesson: they lie where they lie, and a message crosses the bay only
 * when every hop of its path is inside the radio budget. These checks use the link numbers of the
 * radio sheet and synthetic water and ridges; they prove the plan and the loss model, not the
 * radio.
 */

describe('radio loss model', () => {
  it('gives the textbook free-space loss and uses it for the margin', () => {
    // 20 log10(d_km) + 20 log10(f_MHz) + 32.44, f = 868 MHz, d = 1 km -> 32.44 + 58.77
    expect(freeSpaceLossDb(1000, 868)).toBeCloseTo(91.2, 1);
    expect(freeSpaceLossDb(100, 868)).toBeLessThan(freeSpaceLossDb(1000, 868));
    const margin = linkMarginDb(MESH_RADIO, { distanceM: 1000, obstructionDb: 0, fresnelDb: 0 });
    expect(margin).toBeCloseTo(
      MESH_RADIO.txPowerDbm +
        MESH_RADIO.txAntennaDbi -
        91.2 +
        MESH_RADIO.rxAntennaDbi -
        MESH_RADIO.sensitivityDbm,
      1,
    );
  });

  it('charges the obstruction and the Fresnel clearance on top of the distance', () => {
    const open = linkMarginDb(MESH_RADIO, { distanceM: 2000, obstructionDb: 0, fresnelDb: 0 });
    const blocked = linkMarginDb(MESH_RADIO, { distanceM: 2000, obstructionDb: 12, fresnelDb: 3 });
    expect(open - blocked).toBeCloseTo(15, 6);
  });

  it('separates a working hop from a marginal one from a lost one', () => {
    expect(classifyLink(6)).toBe('works');
    expect(classifyLink(MESH_RADIO.marginFloorDb)).toBe('works');
    expect(classifyLink(MESH_RADIO.marginFloorDb - 0.1)).toBe('marginal');
    expect(classifyLink(0)).toBe('marginal');
    expect(classifyLink(-0.1)).toBe('lost');
  });
});

const HOP = 1500;

/** Shore mast on the quay, then two pontoon masts out on the water, 1.5 km apart. */
const POINTS: readonly RelayPoint[] = [
  { id: 'cowork', kind: 'shore', x: 0, z: 0, heightM: 20 },
  { id: 'pontoon-tip', kind: 'boat', x: HOP, z: 0, heightM: 3 },
  { id: 'far-pontoon-tip', kind: 'boat', x: 2 * HOP, z: 0, heightM: 3 },
];

const PLAN = { hopBudgetM: HOP, points: POINTS, keepClear: [] };

describe('relay boats of the bay', () => {
  it('chains a message across the bay with each boat as one hop', () => {
    // Open water between the masts: nothing obstructs the line, so both hops are budgeted.
    const path = planRelayBoats(PLAN);
    expect(path.hops.map((hop) => [hop.from, hop.to])).toEqual([
      ['cowork', 'pontoon-tip'],
      ['pontoon-tip', 'far-pontoon-tip'],
    ]);
    for (const hop of path.hops) expect(hop.strength).toBe('works');
    expect(path.reached).toEqual(['cowork', 'pontoon-tip', 'far-pontoon-tip']);
    expect(path.firstBreak).toBeUndefined();
  });

  it('stops at the first hop that does not work, and names it', () => {
    // The first boat sits on a ridge top, the far one does not: the chain breaks at the first hop.
    const ridge = (x: number): number => (x < HOP ? 900 : 0);
    const short = planRelayBoats({ ...PLAN, terrain: ridge });
    expect(short.hops).toHaveLength(1);
    expect(short.hops[0].to).toBe('pontoon-tip');
    expect(short.hops[0].strength).toBe('lost');
    expect(short.reached).toEqual(['cowork']);
    expect(short.firstBreak).toEqual({ from: 'cowork', to: 'pontoon-tip' });
  });

  it('loses a hop whose line runs through a ridge and charges the obstruction', () => {
    const ridge = (): number => 400;
    const path = planRelayBoats({ ...PLAN, terrain: ridge });
    expect(path.hops[0].obstructionDb).toBeGreaterThan(0);
    expect(path.hops[0].strength).toBe('lost');
    expect(path.firstBreak).toEqual({ from: 'cowork', to: 'pontoon-tip' });
  });

  it('turns a cut shot into two working hops by placing a boat where the ridge ends', () => {
    // At 868 MHz LoRa the distance alone is generous: 12 km of open water still works. What kills a
    // hop is terrain. A ridge 600 m high across the middle of the bay cuts the direct line, and the
    // boat off the ridge's end carries the message around it. That is what the boats are for.
    const long: readonly RelayPoint[] = [
      { id: 'cowork', kind: 'shore', x: 0, z: 0, heightM: 20 },
      { id: 'far-pontoon-tip', kind: 'boat', x: 12000, z: 0, heightM: 3 },
    ];
    const ridge = (x: number, z: number): number =>
      x > 4000 && x < 8000 && z < 2000 ? 600 : 0;
    const direct = planRelayBoats({ hopBudgetM: 6000, points: long, keepClear: [], terrain: ridge });
    expect(direct.hops.map((hop) => hop.strength)).toEqual(['lost']);
    expect(direct.firstBreak).toEqual({ from: 'cowork', to: 'far-pontoon-tip' });

    const lee: RelayPoint = { id: 'relay-1', kind: 'boat', x: 6000, z: 5000, heightM: MESH_RADIO.boatMastM };
    const relayed = planRelayBoats({
      hopBudgetM: 12000,
      points: [long[0], lee, long[1]],
      keepClear: [],
      terrain: ridge,
    });
    expect(relayed.reached).toHaveLength(3);
    expect(relayed.firstBreak).toBeUndefined();
  });
});

describe('placing the boats', () => {
  it('puts a boat between two points only when the shot is over budget', () => {
    expect(relayCandidates(POINTS[0], POINTS[1], HOP)).toEqual([]);
    const far = relayCandidates(POINTS[0], POINTS[2], HOP);
    expect(far).toHaveLength(1);
    expect(far[0][0]).toBeCloseTo(HOP, 6);
  });

  it('places boats on open water and out of the keep-clear circles', () => {
    const water = (): number => -30;
    const keepClear = [{ x: HOP, z: 0, radius: 200 }];
    // The shore mast stands on the quay of the bay; the candidates run along the open water.
    const plan = {
      hopBudgetM: HOP,
      points: [
        POINTS[0],
        { id: 'far-pontoon-tip', kind: 'boat' as const, x: 3 * HOP, z: 0, heightM: 3 },
      ],
      keepClear,
      terrain: water,
      seed: 7,
    };
    const placed = placeRelayBoats(plan, 2);
    expect(placed).toHaveLength(2);
    for (const boat of placed) {
      expect(boat.kind).toBe('boat');
      expect(boat.heightM).toBe(MESH_RADIO.boatMastM);
      for (const circle of keepClear) {
        expect(Math.hypot(boat.x - circle.x, boat.z - circle.z)).toBeGreaterThanOrEqual(
          circle.radius,
        );
      }
    }
    // Deterministic: the same seed places the same boats.
    expect(placeRelayBoats(plan, 2)).toEqual(placed);
  });

  it('leaves a boat out rather than place it on land', () => {
    const land = (): number => 25;
    const placed = placeRelayBoats(
      { hopBudgetM: HOP, points: POINTS, keepClear: [], terrain: land, seed: 1 },
      2,
    );
    expect(placed).toEqual([]);
  });
});
