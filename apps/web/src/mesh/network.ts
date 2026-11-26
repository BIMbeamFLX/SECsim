/**
 * The planted network of one hole: nodes, their links, who is on air and which places that
 * brings on air. Pure model without rendering; the sight test runs only when a node is
 * planted, turned or previewed, never per frame.
 */
import { FEEL } from './feel.data';
import { floodOrder, type GraphLink, hopsFrom, islands } from './graph';
import { judge, type LinkRules, linkRules, withRealism } from './link';
import { type Hole, type Perch, perchById } from './puzzles.data';
import { type ReachClass, REALISM, type Realism, reachOf, RULES } from './rules.data';
import {
  type Sight,
  sightBetween,
  type SightCause,
  type SightEnd,
  type SightRules,
  sightRules,
  type SightWorld,
  type Vec3,
} from './sight';

/**
 * gateway: the seed. onAir: reaches the gateway inside the hop budget. outOfHops: connected,
 * but too many hops away. island: linked, but not to the gateway. alone: no link. bakery: no
 * link because the neighbours' roofs are in the way. flipped: planted upside down.
 */
export type NodeStatus =
  | 'gateway'
  | 'onAir'
  | 'outOfHops'
  | 'island'
  | 'alone'
  | 'bakery'
  | 'flipped';

/** One antenna in the world. */
export interface MeshNode {
  id: string;
  x: number;
  z: number;
  /** Antenna tip, absolute height. */
  y: number;
  /** Ground or roof edge the mount stands on, absolute height. */
  groundY: number;
  sections: number;
  perchId: string | null;
  reachClass: ReachClass;
  flipped: boolean;
  /** Which carrier brought it: foot, trailer, later drone and boat. */
  carrierId: string;
  /** True for a node that moves with its mount (scooter, ship); none in the slice. */
  mobile: boolean;
  seed: boolean;
}

/** A link with what the sight test said about it. */
export interface NetLink extends GraphLink {
  distanceM: number;
  clearance: number;
  cause: SightCause;
  /** What the link budget leaves over, dB. */
  marginDb: number;
}

/** A line that did not become a link, seen from the node `from`. */
export interface Fail {
  from: string;
  to: string;
  cause: SightCause;
  blockAt: Vec3;
  distanceM: number;
  /** Distance from `from` to the break point, metres. */
  nearM: number;
}

/** Where a carrier wants to put an antenna. */
export interface PlantPoint {
  x: number;
  z: number;
  /** Plant on this perch instead of the open ground at (x, z). */
  perchId?: string;
  /** Height the carrier stands on, if it is not the terrain (a pier, a bridge). */
  groundY?: number;
}

/** A resolved mount: where the tip ends up and how far it reaches. */
export interface Mount {
  x: number;
  z: number;
  y: number;
  groundY: number;
  reachClass: ReachClass;
  perch: Perch | null;
  sections: number;
}

/** One preview string from a ghost antenna. */
export interface PreviewString {
  to: string;
  toTip: Vec3;
  sight: Sight;
}

/** What planting or turning a node changed. */
export interface PlantResult {
  node: MeshNode;
  status: NodeStatus;
  links: NetLink[];
  fails: Fail[];
  /** The failure worth telling, if the node got no link: the line that breaks nearest. */
  why: Fail | null;
  /** Places this change brought on air. */
  newPlaces: string[];
  /** True when this change completed the hole. */
  completed: boolean;
}

/** Snapshot for the HUD, the save and the debug API. */
export interface NetState {
  hole: string;
  nodes: (MeshNode & { status: NodeStatus; hops: number | null; links: number })[];
  links: NetLink[];
  islands: string[][];
  targets: { id: string; onAir: boolean }[];
  placesOnAir: number;
  complete: boolean;
  /** Antennas the player planted (the gateway does not count). */
  planted: number;
  par: number;
}

/** The network model. */
export interface Network {
  readonly hole: Hole;
  readonly nodes: readonly MeshNode[];
  readonly links: readonly NetLink[];
  mountAt(point: PlantPoint, sections: number): Mount;
  preview(point: PlantPoint, sections: number, limit?: number): PreviewString[];
  /** THE one way a node enters the world. Null when the node cap is reached. */
  plantNode(
    point: PlantPoint,
    sections: number,
    carrierId: string,
    options?: { flipped?: boolean },
  ): PlantResult | null;
  pickUp(id: string): MeshNode | null;
  /** Turn a flipped node the right way up. */
  turn(id: string): PlantResult | null;
  statusOf(id: string): NodeStatus;
  hopsOf(id: string): number | null;
  failsOf(id: string): readonly Fail[];
  tipOf(id: string): Vec3 | null;
  /** Who a message sent from this node reaches inside the hop budget. */
  flood(from: string): { order: { id: string; hop: number; from: string | null }[]; total: number };
  /** Antenna ends of the nodes on air, for coverage questions. */
  onAirEnds(): { id: string; end: SightEnd }[];
  sight(a: SightEnd, b: SightEnd): Sight;
  state(): NetState;
  reset(): void;
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Create the network of a hole with its gateway on air. */
export function createNetwork(
  hole: Hole,
  world: SightWorld,
  base: SightRules = sightRules(),
  hopBudget: number = RULES['hops.budget'].value,
  budget: LinkRules = linkRules(),
  realism: Realism = REALISM[RULES['realism.preset'].value],
): Network {
  const rules = withRealism(base, realism);
  const nodes: MeshNode[] = [];
  const pairs = new Map<string, Sight>();
  const fails = new Map<string, Fail[]>();
  const bakery = new Set<string>();
  let links: NetLink[] = [];
  let hops = new Map<string, number>();
  let connected = new Map<string, number>();
  let linked = new Set<string>();
  let serial = 0;

  const endOf = (node: MeshNode): SightEnd => ({
    x: node.x,
    y: node.y,
    z: node.z,
    reachM: reachOf(node.reachClass),
  });

  /** Sight test with the cheap "far" answer for pairs way out of reach. */
  function sight(a: SightEnd, b: SightEnd): Sight {
    const distanceM = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const reachM = rules.weakerEnd ? Math.min(a.reachM, b.reachM) : Math.max(a.reachM, b.reachM);
    if (distanceM > reachM * FEEL.farSkipFactor) {
      const t = reachM / distanceM;
      // The line dies at the first thing it meets: a hill inside the reach is the answer,
      // not the distance. Only the reachable part is marched, so this stays cheap.
      const end = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
      const near = sightBetween(a, { ...end, reachM: Infinity }, world, rules);
      if (near.state === 'none' && near.blockAt) return { ...near, distanceM, reachM, clearance: 0 };
      return {
        state: 'none',
        cause: 'far',
        blockAt: {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
        },
        blockRoof: null,
        distanceM,
        clearance: Infinity,
        fresnelRoom: Infinity,
        worstAt: null,
        reachM,
      };
    }
    // The range caps decide first; the link budget can only make a string worse.
    return judge(sightBetween(a, b, world, rules), a, b, budget);
  }

  function mountAt(point: PlantPoint, sections: number): Mount {
    const perch = point.perchId ? perchById(hole, point.perchId) : null;
    if (perch) {
      const groundY = world.groundAt(perch.x, perch.z);
      return {
        x: perch.x,
        z: perch.z,
        y: groundY + perch.tipM,
        groundY,
        reachClass: perch.reachClass,
        perch,
        sections: 0,
      };
    }
    const count = Math.min(Math.max(Math.round(sections), 0), RULES['mount.maxSections'].value);
    const groundY = point.groundY ?? world.groundAt(point.x, point.z);
    const tip = RULES['mount.stakeM'].value + count * RULES['mount.mastSectionM'].value;
    return {
      x: point.x,
      z: point.z,
      y: groundY + tip,
      groundY,
      reachClass: 'street',
      perch: null,
      sections: count,
    };
  }

  function recompute(): void {
    links = [];
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.flipped || b.flipped) continue;
        const found = pairs.get(pairKey(a.id, b.id));
        if (!found || found.state === 'none') continue;
        links.push({
          a: a.id,
          b: b.id,
          state: found.state,
          distanceM: found.distanceM,
          clearance: found.clearance,
          cause: found.cause,
          marginDb: found.marginDb ?? 0,
        });
      }
    }
    const root = hole.gateway.id;
    hops = hopsFrom(root, links, hopBudget);
    connected = hopsFrom(root, links);
    linked = new Set(links.flatMap((link) => [link.a, link.b]));
  }

  function statusOf(id: string): NodeStatus {
    const node = nodes.find((item) => item.id === id);
    if (!node) return 'alone';
    if (node.seed) return 'gateway';
    if (node.flipped) return 'flipped';
    if (hops.has(id)) return 'onAir';
    if (connected.has(id)) return 'outOfHops';
    if (linked.has(id)) return 'island';
    return bakery.has(id) ? 'bakery' : 'alone';
  }

  function placesOnAir(): string[] {
    return hole.targets
      .filter((target) =>
        nodes.some(
          (node) =>
            statusOf(node.id) === 'onAir' &&
            Math.hypot(node.x - target.x, node.z - target.z) <= hole.targetRadiusM,
        ),
      )
      .map((target) => target.id);
  }

  /** Test a node against all others, as on the day it was planted. */
  function connect(node: MeshNode, before: readonly string[]): PlantResult {
    const mine: Fail[] = [];
    const from = endOf(node);
    for (const other of nodes) {
      if (other === node || other.flipped) continue;
      const found = sight(from, endOf(other));
      pairs.set(pairKey(node.id, other.id), found);
      if (found.state !== 'none' || !found.blockAt) continue;
      mine.push({
        from: node.id,
        to: other.id,
        cause: found.cause,
        blockAt: found.blockAt,
        distanceM: found.distanceM,
        nearM: Math.hypot(found.blockAt.x - node.x, found.blockAt.z - node.z),
      });
    }
    fails.set(node.id, mine);
    recompute();
    // Bakery Net is the joke of the two trap perches only; a plain stake behind a roof is
    // told "That roof." so the joke keeps its surprise.
    const perch = node.perchId ? perchById(hole, node.perchId) : null;
    if (!linked.has(node.id) && perch?.trap === true) bakery.add(node.id);
    else bakery.delete(node.id);
    return result(node, before);
  }

  function result(node: MeshNode, before: readonly string[]): PlantResult {
    const mine = fails.get(node.id) ?? [];
    const own = links.filter((link) => link.a === node.id || link.b === node.id);
    const now = placesOnAir();
    // The reason worth telling is where a line dies closest to the node.
    const nearest = [...mine].sort((p, q) => p.nearM - q.nearM || p.distanceM - q.distanceM)[0] ?? null;
    return {
      node,
      status: statusOf(node.id),
      links: own,
      fails: mine,
      why: own.length === 0 ? nearest : null,
      newPlaces: now.filter((id) => !before.includes(id)),
      completed: now.length === hole.targets.length && before.length < hole.targets.length,
    };
  }

  function seed(): void {
    const { id, x, z, tipM, reachClass } = hole.gateway;
    const groundY = world.groundAt(x, z);
    nodes.push({
      id,
      x,
      z,
      y: groundY + tipM,
      groundY,
      sections: 0,
      perchId: null,
      reachClass,
      flipped: false,
      carrierId: 'seed',
      mobile: false,
      seed: true,
    });
    recompute();
  }
  seed();

  return {
    hole,
    get nodes(): readonly MeshNode[] {
      return nodes;
    },
    get links(): readonly NetLink[] {
      return links;
    },
    mountAt,
    sight,
    preview(point, sections, limit = FEEL.previewCandidates): PreviewString[] {
      const mount = mountAt(point, sections);
      const from: SightEnd = { x: mount.x, y: mount.y, z: mount.z, reachM: reachOf(mount.reachClass) };
      return nodes
        .filter((node) => !node.flipped && node.perchId !== (mount.perch?.id ?? ''))
        .map((node) => ({ node, d: Math.hypot(node.x - mount.x, node.z - mount.z) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, limit)
        .map(({ node }) => ({
          to: node.id,
          toTip: { x: node.x, y: node.y, z: node.z },
          sight: sight(from, endOf(node)),
        }));
    },
    plantNode(point, sections, carrierId, options = {}): PlantResult | null {
      if (nodes.length > FEEL.nodeCap) return null;
      const mount = mountAt(point, sections);
      if (mount.perch && nodes.some((node) => node.perchId === mount.perch?.id)) return null;
      const before = placesOnAir();
      serial += 1;
      const node: MeshNode = {
        id: `n${serial}`,
        x: mount.x,
        z: mount.z,
        y: mount.y,
        groundY: mount.groundY,
        sections: mount.sections,
        perchId: mount.perch?.id ?? null,
        reachClass: mount.reachClass,
        flipped: options.flipped === true,
        carrierId,
        mobile: false,
        seed: false,
      };
      nodes.push(node);
      if (node.flipped) {
        fails.set(node.id, []);
        recompute();
        return result(node, before);
      }
      return connect(node, before);
    },
    pickUp(id): MeshNode | null {
      const index = nodes.findIndex((node) => node.id === id && !node.seed);
      if (index < 0) return null;
      const [node] = nodes.splice(index, 1);
      for (const key of [...pairs.keys()]) {
        const [a, b] = key.split('|');
        if (a === id || b === id) pairs.delete(key);
      }
      fails.delete(id);
      bakery.delete(id);
      recompute();
      return node;
    },
    turn(id): PlantResult | null {
      const node = nodes.find((item) => item.id === id);
      if (!node || !node.flipped) return null;
      const before = placesOnAir();
      node.flipped = false;
      return connect(node, before);
    },
    statusOf,
    hopsOf: (id) => hops.get(id) ?? null,
    failsOf: (id) => fails.get(id) ?? [],
    tipOf(id): Vec3 | null {
      const node = nodes.find((item) => item.id === id);
      return node ? { x: node.x, y: node.y, z: node.z } : null;
    },
    flood(from) {
      return {
        order: floodOrder(from, links, hopBudget),
        total: nodes.length,
      };
    },
    onAirEnds() {
      return nodes
        .filter((node) => hops.has(node.id))
        .map((node) => ({ id: node.id, end: endOf(node) }));
    },
    state(): NetState {
      const onAir = placesOnAir();
      return {
        hole: hole.id,
        nodes: nodes.map((node) => ({
          ...node,
          status: statusOf(node.id),
          hops: hops.get(node.id) ?? null,
          links: links.filter((link) => link.a === node.id || link.b === node.id).length,
        })),
        links: links.map((link) => ({ ...link })),
        islands: islands(
          nodes.map((node) => node.id),
          links,
        ),
        targets: hole.targets.map((target) => ({
          id: target.id,
          onAir: onAir.includes(target.id),
        })),
        placesOnAir: onAir.length,
        complete: onAir.length === hole.targets.length,
        planted: nodes.filter((node) => !node.seed).length,
        par: hole.par,
      };
    },
    reset(): void {
      nodes.length = 0;
      pairs.clear();
      fails.clear();
      bakery.clear();
      serial = 0;
      seed();
    },
  };
}
