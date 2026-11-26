/** The mesh as a graph, and the network model on a hand-built world. */
import { describe, expect, it } from 'vitest';
import { reactions, createMemory, whyOf, gmLine, formatFeed, nodeName, firstBreak } from '../src/mesh/explain';
import {
  coverageAt,
  floodOrder,
  type GraphLink,
  hopsFrom,
  islands,
  survivesLossOfAny,
} from '../src/mesh/graph';
import { LINES } from '../src/mesh/lines.data';
import { createNetwork } from '../src/mesh/network';
import type { Hole } from '../src/mesh/puzzles.data';
import { createRoofIndex } from '../src/mesh/roofs';
import { sightBetween, sightRules, type SightEnd, type SightWorld } from '../src/mesh/sight';
import { emptySave, parseSave, restoreNodes, savedNodes } from '../src/mesh/store';

const link = (a: string, b: string, state: 'good' | 'shaky' = 'good'): GraphLink => ({ a, b, state });
const chain = [link('g', 'a'), link('a', 'b'), link('b', 'c'), link('c', 'd')];

describe('graph', () => {
  it('counts hops along a chain', () => {
    const hops = hopsFrom('g', chain);
    expect([...hops.entries()]).toEqual([
      ['g', 0],
      ['a', 1],
      ['b', 2],
      ['c', 3],
      ['d', 4],
    ]);
  });

  it('cuts the flood at the hop budget', () => {
    const hops = hopsFrom('g', chain, 3);
    expect(hops.has('c')).toBe(true);
    expect(hops.has('d')).toBe(false);
    expect(floodOrder('g', chain, 3).map((step) => step.id)).toEqual(['g', 'a', 'b', 'c']);
    expect(floodOrder('g', chain, 3)[2]).toEqual({ id: 'b', hop: 2, from: 'a' });
  });

  it('takes the shortest way when there are two', () => {
    const hops = hopsFrom('g', [...chain, link('g', 'c', 'shaky')], 3);
    expect(hops.get('c')).toBe(1);
    expect(hops.get('d')).toBe(2);
  });

  it('finds islands, largest first, lonely nodes included', () => {
    const groups = islands(['g', 'a', 'b', 'x', 'y', 'z'], [link('g', 'a'), link('a', 'b'), link('x', 'y')]);
    expect(groups).toEqual([['g', 'a', 'b'], ['x', 'y'], ['z']]);
  });

  it('a chain dies with any one node, a ring does not', () => {
    const ids = ['g', 'a', 'b', 'c'];
    const line = [link('g', 'a'), link('a', 'b'), link('b', 'c')];
    expect(survivesLossOfAny('g', ids, line)).toBe(false);
    const ring = [...line, link('c', 'g')];
    expect(survivesLossOfAny('g', ids, ring)).toBe(true);
    // The ring survives, but not inside a budget of one hop.
    expect(survivesLossOfAny('g', ids, ring, 1)).toBe(false);
  });

  it('a bridge node is the one way out', () => {
    const ids = ['g', 'a', 'bridge', 'x', 'y'];
    const links = [link('g', 'a'), link('a', 'bridge'), link('g', 'bridge'), link('bridge', 'x'), link('bridge', 'y'), link('x', 'y')];
    expect(survivesLossOfAny('g', ids, links)).toBe(false);
    expect(survivesLossOfAny('g', ids, [...links, link('a', 'x')])).toBe(true);
  });

  it('coverage is the best link from a point to the nodes on air', () => {
    const rules = sightRules();
    const world: SightWorld = { groundAt: (x) => (x > 400 && x < 460 ? 80 : 0) };
    const test = (a: SightEnd, b: SightEnd) => sightBetween(a, b, world, rules);
    const nodes = [{ id: 'roof', end: { x: 0, y: 40, z: 0, reachM: 4000 } }];
    expect(coverageAt({ x: 200, y: 60, z: 0, reachM: 4000 }, nodes, test)).toEqual({ state: 'good', via: 'roof' });
    expect(coverageAt({ x: 900, y: 30, z: 0, reachM: 4000 }, nodes, test)).toEqual({ state: 'none', via: null });
  });
});

/** A toy hole: gateway on a tower at x 0, two places east, a hill at x 1500, a walled yard. */
const TOY: Hole = {
  id: 'toy',
  gateway: { id: 'gateway', x: 0, z: 0, tipM: 30, reachClass: 'roof' },
  targets: [
    { id: 'east', nr: 1, x: 1000, z: 0 },
    { id: 'behind', nr: 2, x: 2000, z: 0 },
  ],
  targetRadiusM: 60,
  crate: 4,
  par: 3,
  crateAt: { x: 5, z: 5 },
  perches: [
    { id: 'east-roof', x: 1000, z: 0, tipM: 25, reachClass: 'roof', reach: 'foot', foot: { x: 1000, z: 12 } },
    { id: 'hill-top', x: 1500, z: 0, tipM: 4, reachClass: 'peak', reach: 'foot', foot: { x: 1500, z: 0 } },
    { id: 'behind-roof', x: 2000, z: 0, tipM: 12, reachClass: 'roof', reach: 'foot', foot: { x: 2000, z: 12 } },
    { id: 'yard', x: 600, z: 300, tipM: 2, reachClass: 'street', reach: 'foot', foot: { x: 600, z: 300 }, trap: true },
  ],
  parSolution: ['east-roof', 'hill-top', 'behind-roof'],
  probes: {},
};
const wall = (x0: number, x1: number, z0: number, z1: number) => ({
  id: `w${x0}${z0}`,
  ring: [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as [number, number][],
  height_m: 14,
  kind: 'yes',
});
const yardWalls = createRoofIndex([wall(580, 620, 280, 292), wall(580, 620, 308, 320), wall(580, 592, 280, 320), wall(608, 620, 280, 320)]);
const toyWorld: SightWorld = {
  groundAt: (x) => Math.max(0, 120 * (1 - Math.abs(x - 1500) / 200)),
  roofsAlong: yardWalls.roofsAlong,
};

describe('network', () => {
  it('starts with the gateway alone', () => {
    const net = createNetwork(TOY, toyWorld);
    const state = net.state();
    expect(state.nodes.map((node) => node.status)).toEqual(['gateway']);
    expect(state.planted).toBe(0);
    expect(state.complete).toBe(false);
    expect(net.flood('gateway')).toMatchObject({ total: 1 });
  });

  it('plants the par solution and completes the hole on the last node', () => {
    const net = createNetwork(TOY, toyWorld);
    const first = net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot');
    expect(first?.status).toBe('onAir');
    expect(first?.newPlaces).toEqual(['east']);
    expect(first?.completed).toBe(false);
    // The roof behind the hill hears nobody yet: the hill is in the way.
    const behind = net.plantNode({ x: 0, z: 0, perchId: 'behind-roof' }, 0, 'foot');
    expect(behind?.status).toBe('alone');
    expect(behind?.why?.cause).toBe('hill');
    expect(behind?.why?.blockAt.x).toBeGreaterThan(1300);
    expect(whyOf(behind!)).toBe('hill');
    const top = net.plantNode({ x: 0, z: 0, perchId: 'hill-top' }, 0, 'foot');
    expect(top?.status).toBe('onAir');
    expect(top?.newPlaces).toEqual(['behind']);
    expect(top?.completed).toBe(true);
    const state = net.state();
    expect(state.complete).toBe(true);
    expect(state.islands).toHaveLength(1);
    expect(state.planted).toBe(3);
    expect(net.hopsOf(behind!.node.id)).toBe(2);
  });

  it('a trap perch becomes a Bakery Net; a stake walled in by roofs is told "That roof."', () => {
    const net = createNetwork(TOY, toyWorld);
    net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot');
    const trap = net.plantNode({ x: 0, z: 0, perchId: 'yard' }, 0, 'foot');
    expect(trap?.status).toBe('bakery');
    expect(trap?.why?.cause).toBe('roof');
    expect(whyOf(trap!)).toBe('low');
    expect(nodeName(trap!.node, true)).toBe(LINES.bakeryName);
    net.pickUp(trap!.node.id);
    const stake = net.plantNode({ x: 602, z: 301 }, 0, 'foot');
    expect(stake?.status).toBe('alone');
    expect(whyOf(stake!)).toBe('roof');
  });

  it('a flipped node links to nothing until it is turned', () => {
    const net = createNetwork(TOY, toyWorld);
    const flipped = net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot', { flipped: true });
    expect(flipped?.status).toBe('flipped');
    expect(flipped?.links).toHaveLength(0);
    expect(whyOf(flipped!)).toBe('flipped');
    expect(net.state().placesOnAir).toBe(0);
    const turned = net.turn(flipped!.node.id);
    expect(turned?.status).toBe('onAir');
    expect(turned?.links).toHaveLength(1);
    expect(turned?.newPlaces).toEqual(['east']);
    expect(net.turn(flipped!.node.id)).toBeNull();
  });

  it('picking a node up takes its links and its place off air; the gateway stays', () => {
    const net = createNetwork(TOY, toyWorld);
    const node = net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot');
    expect(net.pickUp('gateway')).toBeNull();
    expect(net.pickUp(node!.node.id)?.perchId).toBe('east-roof');
    expect(net.state().links).toHaveLength(0);
    expect(net.state().placesOnAir).toBe(0);
    // The perch is free again.
    expect(net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot')).not.toBeNull();
    expect(net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot')).toBeNull();
  });

  it('street stakes reach 500 m; a chain of them runs out of hops', () => {
    const flatNet = createNetwork({ ...TOY, perches: [], targets: [{ id: 'far', nr: 1, x: 1600, z: 0 }] }, { groundAt: () => 0 });
    const ids = [400, 800, 1200, 1600].map((x) => flatNet.plantNode({ x, z: 0 }, 3, 'foot')!.node.id);
    expect(flatNet.statusOf(ids[2])).toBe('onAir');
    expect(flatNet.statusOf(ids[3])).toBe('outOfHops');
    expect(flatNet.state().complete).toBe(false);
    const flood = flatNet.flood('gateway');
    expect(flood.order).toHaveLength(4);
    expect(flood.total).toBe(5);
    expect(gmLine(4, 5, true)).toBe('gm reached 4 of 5 nodes. Three friends passed it along. The fourth refuses.');
  });

  it('previews strings from a ghost without planting anything', () => {
    const net = createNetwork(TOY, toyWorld);
    net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot');
    const strings = net.preview({ x: 0, z: 0, perchId: 'behind-roof' }, 0);
    expect(strings).toHaveLength(2);
    expect(strings.every((s) => s.sight.state === 'none' && s.sight.cause === 'hill')).toBe(true);
    expect(net.nodes).toHaveLength(2);
    // A mast section buys height: 2 m stake, 2 m per section, three at most.
    expect(net.mountAt({ x: 100, z: 50 }, 0).y).toBeCloseTo(2, 6);
    expect(net.mountAt({ x: 100, z: 50 }, 2).y).toBeCloseTo(6, 6);
    expect(net.mountAt({ x: 100, z: 50 }, 9).y).toBeCloseTo(8, 6);
  });
});

describe('reactions', () => {
  it('fires each character line once, at its trigger', () => {
    const net = createNetwork({ ...TOY, perches: [...TOY.perches, { id: 'lurdes-balcony', x: 300, z: 0, tipM: 20, reachClass: 'balcony', reach: 'foot', foot: { x: 300, z: 5 } }] }, toyWorld);
    const memory = createMemory();
    const balcony = net.plantNode({ x: 0, z: 0, perchId: 'lurdes-balcony' }, 0, 'foot')!;
    const lines = reactions(balcony, memory, net.hopsOf(balcony.node.id)).map(formatFeed);
    expect(lines).toContain(LINES.feed.gatewayAnswered);
    expect(lines).toContain("Avó Lurdes's balcony, via 1: “gm.”");
    expect(lines).toContain('Avó Lurdes, via 1: “Forty years, no battery, no update. You call it a mesh. I call it Tuesday.”');
    const trap = net.plantNode({ x: 0, z: 0, perchId: 'yard' }, 0, 'foot')!;
    const failLines = reactions(trap, memory, null).map(formatFeed);
    expect(failLines[0]).toBe('It hears the bakery. Only the bakery.');
    expect(failLines).toContain('BitBlitBoi: “It is not the antenna. It is never the antenna. ... It was the antenna.”');
    // Street stakes that get no string make no cord.
    const lonely = [1, 2, 3].map((i) => reactions(net.plantNode({ x: 100 * i, z: 900 + 900 * i }, 0, 'foot')!, memory, null).map(formatFeed));
    expect(lonely.flat().join(' ')).not.toMatch(/Shadrach/);
    // Three street stakes in a row, each with a string: an extension cord.
    const street = [1, 2, 3].map((i) => reactions(net.plantNode({ x: 100 * i, z: 300 }, 0, 'foot')!, memory, net.hopsOf('n1')).map(formatFeed));
    expect(street[1].join(' ')).not.toMatch(/Shadrach/);
    expect(street[2]).toContain('Shadrach: “You built a very long extension cord.”');
    // Nothing fires twice.
    const again = reactions(net.plantNode({ x: 400, z: 300 }, 0, 'foot')!, memory, null).map(formatFeed);
    expect(again.join(' ')).not.toMatch(/Shadrach|BitBlitBoi|Lurdes/);
  });

  it('a lonely gm is a network of one', () => {
    expect(gmLine(1, 1, false)).toBe('gm. Nobody answers. A network of one. Very sovereign.');
    // Also next to other nodes: a lone Bakery Net hears only itself.
    expect(gmLine(1, 7, false)).toBe(LINES.gm.one);
    expect(gmLine(5, 6, false)).toBe('gm reached 5 of 6 nodes.');
  });
});

describe('save', () => {
  it('round-trips a network through text', () => {
    const net = createNetwork(TOY, toyWorld);
    net.plantNode({ x: 0, z: 0, perchId: 'east-roof' }, 0, 'foot');
    net.plantNode({ x: 0, z: 0, perchId: 'hill-top' }, 0, 'trailer', { flipped: true });
    net.plantNode({ x: 123.5, z: -40, groundY: 3 }, 2, 'foot');
    const save = { ...emptySave('toy'), nodes: savedNodes(net), done: true, sticker: 'par' as const, fired: ['a'], hands: 1, stock: { cowork: 4 } };
    const loaded = parseSave(JSON.stringify(save), 'toy');
    expect(loaded).toEqual(save);
    const copy = createNetwork(TOY, toyWorld);
    expect(restoreNodes(copy, loaded.nodes)).toBe(3);
    const strip = (state: ReturnType<typeof net.state>) => state.nodes.map(({ id, status, hops, x, y, z, flipped, carrierId }) => ({ id, status, hops, x, y, z, flipped, carrierId }));
    expect(strip(copy.state())).toEqual(strip(net.state()));
    expect(copy.state().links).toEqual(net.state().links);
  });

  it('tolerates junk, other holes and half-broken entries', () => {
    expect(parseSave(null, 'toy')).toEqual(emptySave('toy'));
    expect(parseSave('{{{', 'toy')).toEqual(emptySave('toy'));
    expect(parseSave('[1,2]', 'toy')).toEqual(emptySave('toy'));
    expect(parseSave(JSON.stringify({ v: 2, hole: 'toy', nodes: [] }), 'toy')).toEqual(emptySave('toy'));
    expect(parseSave(JSON.stringify({ ...emptySave('other') }), 'toy')).toEqual(emptySave('toy'));
    const messy = parseSave(JSON.stringify({ v: 1, hole: 'toy', nodes: [{ x: 1, z: 2 }, { x: 'no' }, null, 7], sticker: 'gold', hands: 9, stock: { cowork: -1, trailer: 2.7 } }), 'toy');
    expect(messy.nodes).toEqual([{ x: 1, z: 2, sections: 0, perchId: null, flipped: false, carrierId: 'foot', groundY: null }]);
    expect(messy.sticker).toBeNull();
    expect(messy.hands).toBe(1);
    expect(messy.stock).toEqual({ trailer: 2 });
  });
});

describe('firstBreak (idea from felix-bot PR #5)', () => {
  const fail = (from: string, to: string, distanceM: number, cause: 'hill' | 'far' = 'hill') => ({
    from,
    to,
    cause,
    blockAt: { x: 0, y: 0, z: 0 },
    distanceM,
    nearM: distanceM / 2,
  });
  const order = [
    { id: 'g', hop: 0 },
    { id: 'a', hop: 1 },
    { id: 'b', hop: 2 },
  ];

  it('names the reached node fewest hops out whose line to an unreached node failed', () => {
    const fails = [fail('b', 'x', 300), fail('y', 'a', 900, 'far'), fail('a', 'b', 50)];
    expect(firstBreak(order, fails)).toEqual({ after: 'a', to: 'y', cause: 'far' });
  });

  it('is null when every failed line stays inside the reached set or outside it', () => {
    expect(firstBreak(order, [fail('a', 'b', 50), fail('x', 'y', 10)])).toBeNull();
  });

  it('puts the name in the gm line, but the hop budget joke wins', () => {
    expect(gmLine(4, 5, false, 'Lurdes')).toBe('gm reached 4 of 5 nodes. First break after Lurdes.');
    expect(gmLine(4, 5, true, 'Lurdes')).toBe(gmLine(4, 5, true));
    expect(gmLine(5, 5, false, 'Lurdes')).toBe(gmLine(5, 5, false));
  });
});
