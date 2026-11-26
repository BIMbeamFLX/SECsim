/**
 * The mesh as a graph: links, islands, hop distances and the hop-limited flood. Pure: ids and
 * links in, answers out. Missions test these predicates, never coordinates.
 */
import type { Sight, SightEnd, SightState } from './sight';

/** A working link between two nodes. */
export interface GraphLink {
  a: string;
  b: string;
  state: Exclude<SightState, 'none'>;
}

function neighbours(links: readonly GraphLink[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const add = (from: string, to: string): void => {
    const list = map.get(from);
    if (list) list.push(to);
    else map.set(from, [to]);
  };
  for (const link of links) {
    add(link.a, link.b);
    add(link.b, link.a);
  }
  return map;
}

/**
 * Hop distance from root to every node a message reaches inside the budget (the root is 0).
 * Without a budget every connected node is listed.
 */
export function hopsFrom(
  root: string,
  links: readonly GraphLink[],
  budget = Infinity,
): Map<string, number> {
  const next = neighbours(links);
  const hops = new Map<string, number>([[root, 0]]);
  let frontier = [root];
  for (let hop = 1; hop <= budget && frontier.length > 0; hop += 1) {
    const reached: string[] = [];
    for (const id of frontier) {
      for (const other of next.get(id) ?? []) {
        if (hops.has(other)) continue;
        hops.set(other, hop);
        reached.push(other);
      }
    }
    frontier = reached;
  }
  return hops;
}

/** Groups of nodes that can reach each other, largest first; a lonely node is its own group. */
export function islands(ids: readonly string[], links: readonly GraphLink[]): string[][] {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const group = [...hopsFrom(id, links).keys()].filter((member) => ids.includes(member));
    for (const member of group) seen.add(member);
    groups.push(group);
  }
  return groups.sort((p, q) => q.length - p.length);
}

/**
 * True when every node in must stays inside the hop budget of root whichever single other
 * node dies ("one way out is no way out"). The root itself never dies.
 */
export function survivesLossOfAny(
  root: string,
  ids: readonly string[],
  links: readonly GraphLink[],
  budget = Infinity,
  must: readonly string[] = ids,
): boolean {
  for (const lost of ids) {
    if (lost === root) continue;
    const rest = links.filter((link) => link.a !== lost && link.b !== lost);
    const hops = hopsFrom(root, rest, budget);
    if (must.some((id) => id !== lost && !hops.has(id))) return false;
  }
  return true;
}

/** Order in which a flood from root reaches the nodes: by hop, then as listed. */
export function floodOrder(
  root: string,
  links: readonly GraphLink[],
  budget = Infinity,
): { id: string; hop: number; from: string | null }[] {
  const next = neighbours(links);
  const order: { id: string; hop: number; from: string | null }[] = [
    { id: root, hop: 0, from: null },
  ];
  const seen = new Set([root]);
  let frontier = [root];
  for (let hop = 1; hop <= budget && frontier.length > 0; hop += 1) {
    const reached: string[] = [];
    for (const id of frontier) {
      for (const other of next.get(id) ?? []) {
        if (seen.has(other)) continue;
        seen.add(other);
        order.push({ id: other, hop, from: id });
        reached.push(other);
      }
    }
    frontier = reached;
  }
  return order;
}

/** Best link a point would get to the nodes that are on air. */
export interface Coverage {
  state: SightState;
  /** Node that hears the point best; null without any. */
  via: string | null;
}

/**
 * Whether the mesh reaches a point (an antenna tip with its reach): the control link of a
 * drone is this question. test is the sight test, nodes the antennas that are on air.
 */
export function coverageAt(
  point: SightEnd,
  nodes: readonly { id: string; end: SightEnd }[],
  test: (a: SightEnd, b: SightEnd) => Sight,
): Coverage {
  let best: Coverage = { state: 'none', via: null };
  for (const node of nodes) {
    const sight = test(point, node.end);
    if (sight.state === 'good') return { state: 'good', via: node.id };
    if (sight.state === 'shaky' && best.state === 'none') best = { state: 'shaky', via: node.id };
  }
  return best;
}
