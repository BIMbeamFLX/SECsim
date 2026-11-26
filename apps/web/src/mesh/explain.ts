/**
 * From a result of the network model to words: which why-not applies, which sign stands at the
 * break point, which sentence goes to the feed and which character has something to say.
 * Pure; every text comes from lines.data.ts.
 */
import { FEEL } from './feel.data';
import { fill, LINES, type WhyId } from './lines.data';
import type { Fail, MeshNode, PlantResult } from './network';

/** One line of the channel feed. */
export interface FeedEntry {
  /** Sender; null for a line of the channel itself. */
  who: string | null;
  /** Hops from the gateway, shown as "via 2"; null leaves it out. */
  hops: number | null;
  text: string;
}

/** The why-not of a planted or turned node; null when it simply works. */
export function whyOf(result: PlantResult): WhyId | null {
  if (result.node.flipped) return 'flipped';
  if (result.status === 'bakery') return 'low';
  if (result.links.length === 0) {
    const cause = result.why?.cause;
    return cause === 'hill' || cause === 'roof' || cause === 'far' ? cause : 'alone';
  }
  if (result.status === 'outOfHops') return 'hops';
  if (result.status === 'island') return 'island';
  if (result.links.every((link) => link.state === 'shaky')) {
    return result.links.some((link) => link.cause === 'skim') ? 'skim' : 'edge';
  }
  return null;
}

/** Sign text of a why-not; null when it has none. */
export function signOf(why: WhyId): string | null {
  return LINES.why[why].sign;
}

/** Feed sentence of a why-not; repeat picks the next variant and stays on the last one. */
export function sentenceOf(why: WhyId, repeat = 0): string {
  const say = LINES.why[why].say;
  return say[Math.min(Math.max(repeat, 0), say.length - 1)];
}

/** The variant for this repeat, or null once every variant has been said: the feed never repeats. */
export function freshSentence(why: WhyId, repeat: number): string | null {
  const say = LINES.why[why].say;
  return repeat >= 0 && repeat < say.length ? say[repeat] : null;
}

/** "1 node", "3 nodes". */
export function nodeCount(n: number): string {
  return fill(n === 1 ? LINES.count.node : LINES.count.nodes, { n });
}

/** "1 place", "3 places". */
export function placeCount(n: number): string {
  return fill(n === 1 ? LINES.count.place : LINES.count.places, { n });
}

/** Display name of a node: its perch, its stake name, or what it became. */
export function nodeName(node: MeshNode, bakery = false): string {
  if (node.seed) return LINES.gatewayName;
  if (bakery) return LINES.bakeryName;
  if (node.perchId && Object.hasOwn(LINES.perches, node.perchId)) {
    return LINES.perches[node.perchId as keyof typeof LINES.perches].name;
  }
  const serial = Math.max(Number(node.id.replace(/\D/g, '')) || 1, 1);
  return LINES.stakeNames[(serial - 1) % LINES.stakeNames.length];
}

/** What the session remembers so that a line fires once. */
export interface Memory {
  /** Ids of lines that have fired. */
  fired: string[];
  /** Street-level nodes planted in a row that each got a string. */
  streetRun: number;
  /** How often each why-not was told, for the variants. */
  told: Partial<Record<WhyId, number>>;
}

/** Fresh memory. */
export function createMemory(fired: readonly string[] = []): Memory {
  return { fired: [...fired], streetRun: 0, told: {} };
}

function once(memory: Memory, id: string): boolean {
  if (memory.fired.includes(id)) return false;
  memory.fired.push(id);
  return true;
}

/**
 * Feed lines for a planted or turned node, in order: the why-not, the node's first packet,
 * places that came on air and the characters who have something to say. Updates memory.
 */
export function reactions(result: PlantResult, memory: Memory, hops: number | null): FeedEntry[] {
  const out: FeedEntry[] = [];
  const why = whyOf(result);
  const failed = result.links.length === 0;
  if (why) {
    const repeat = memory.told[why] ?? 0;
    memory.told[why] = repeat + 1;
    const text = freshSentence(why, repeat);
    if (text) out.push({ who: null, hops: null, text });
  }
  if (result.status === 'onAir') {
    const first = hops === 1 && once(memory, 'gateway-answered');
    if (first) out.push({ who: null, hops: null, text: LINES.feed.gatewayAnswered });
    out.push({ who: nodeName(result.node), hops, text: LINES.feed.firstPacket });
  }
  for (const place of result.newPlaces) {
    const name = LINES.targets[place as keyof typeof LINES.targets] ?? place;
    out.push({ who: null, hops: null, text: fill(LINES.feed.placeOnAir, { place: name }) });
  }
  if (failed && once(memory, 'bitblitboi-first-fail')) {
    out.push({ who: LINES.npc.bitblitboi.name, hops: null, text: LINES.npc.bitblitboi.firstFail });
  }
  if (result.node.perchId === 'lurdes-balcony' && result.status === 'onAir') {
    if (once(memory, 'lurdes-join')) {
      out.push({ who: LINES.npc.lurdes.name, hops, text: LINES.npc.lurdes.join });
    }
  }
  // An extension cord needs a cord: only street nodes that got a string count.
  if (result.node.reachClass !== 'street') memory.streetRun = 0;
  else if (!failed) memory.streetRun += 1;
  if (memory.streetRun >= FEEL.streetRun && once(memory, 'shadrach-street-run')) {
    out.push({ who: LINES.npc.shadrach.name, hops: null, text: LINES.npc.shadrach.streetRun });
  }
  return out;
}

/** A feed entry as one line of text. */
export function formatFeed(entry: FeedEntry): string {
  if (entry.who === null) return fill(LINES.feed.system, { text: entry.text });
  if (entry.hops === null || entry.hops <= 0) {
    return fill(LINES.feed.direct, { who: entry.who, text: entry.text });
  }
  return fill(LINES.feed.relayed, { who: entry.who, hops: entry.hops, text: entry.text });
}

/**
 * Where a broadcast stopped: the reached node, fewest hops out first, with a failed line to a
 * node the message never got to, and that line's cause. Null when nothing failed on the way.
 * The idea of naming the first break of a chain is felix-bot's (PR #5).
 */
export function firstBreak(
  order: readonly { id: string; hop: number }[],
  fails: readonly Fail[],
): { after: string; to: string; cause: Fail['cause'] } | null {
  const hop = new Map(order.map((step) => [step.id, step.hop]));
  const found = fails
    .map((fail) => (hop.has(fail.from) ? fail : { ...fail, from: fail.to, to: fail.from }))
    .filter((fail) => hop.has(fail.from) && !hop.has(fail.to))
    .sort((p, q) => (hop.get(p.from) ?? 0) - (hop.get(q.from) ?? 0) || p.distanceM - q.distanceM)[0];
  return found ? { after: found.from, to: found.to, cause: found.cause } : null;
}

/** The line a gm broadcast ends with; breakAfter names the node of the first break. */
export function gmLine(reached: number, total: number, cutByBudget: boolean, breakAfter?: string): string {
  if (reached <= 1) return LINES.gm.one;
  if (reached >= total) return fill(LINES.gm.all, { total });
  if (cutByBudget) return fill(LINES.gm.budget, { reached, total });
  if (breakAfter) return fill(LINES.gm.firstBreak, { reached, total, name: breakAfter });
  return fill(LINES.gm.reached, { reached, total });
}
