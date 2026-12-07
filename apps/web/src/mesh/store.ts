/**
 * Save and load of the planted network (localStorage key secsim.mesh.v1). Only what the player
 * decided is stored: where each antenna stands and how. Links are recomputed on load, so a
 * change of the rules shows at once. Junk in the storage gives an empty network.
 */
import { FEEL } from './feel.data';
import type { Network } from './network';

/** One stored antenna. */
export interface SavedNode {
  x: number;
  z: number;
  sections: number;
  perchId: string | null;
  flipped: boolean;
  carrierId: string;
  /** Height the mount stands on when it is not the terrain. */
  groundY: number | null;
}

/** Sticker of a finished hole. */
export type Sticker = 'under' | 'par' | 'over';

/** Everything that survives a reload. */
export interface Saved {
  v: 1;
  hole: string;
  nodes: SavedNode[];
  done: boolean;
  sticker: Sticker | null;
  /** Lines that have fired once. */
  fired: string[];
  /** Antennas on the player's back. */
  hands: number;
  /** Antennas left in each crate, by carrier id. */
  stock: Record<string, number>;
}

/** An empty save for a hole. */
export function emptySave(hole: string): Saved {
  return { v: 1, hole, nodes: [], done: false, sticker: null, fired: [], hands: 0, stock: {} };
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function parseNode(value: unknown): SavedNode | null {
  if (typeof value !== 'object' || value === null) return null;
  const item = value as Record<string, unknown>;
  if (!finite(item.x) || !finite(item.z)) return null;
  return {
    x: item.x,
    z: item.z,
    sections: finite(item.sections) ? Math.min(Math.max(Math.round(item.sections), 0), 9) : 0,
    perchId: typeof item.perchId === 'string' ? item.perchId : null,
    flipped: item.flipped === true,
    carrierId: typeof item.carrierId === 'string' ? item.carrierId : 'foot',
    groundY: finite(item.groundY) ? item.groundY : null,
  };
}

/** A save from stored text; anything unreadable or for another hole gives an empty save. */
export function parseSave(text: string | null, hole: string): Saved {
  const empty = emptySave(hole);
  if (!text) return empty;
  try {
    const value = JSON.parse(text) as Record<string, unknown> | null;
    if (typeof value !== 'object' || value === null || value.v !== 1 || value.hole !== hole) {
      return empty;
    }
    const nodes = Array.isArray(value.nodes)
      ? value.nodes.map(parseNode).filter((node): node is SavedNode => node !== null)
      : [];
    const stock: Record<string, number> = {};
    if (typeof value.stock === 'object' && value.stock !== null) {
      for (const [id, count] of Object.entries(value.stock)) {
        if (finite(count) && count >= 0) stock[id] = Math.floor(count);
      }
    }
    return {
      v: 1,
      hole,
      nodes: nodes.slice(0, FEEL.nodeCap),
      done: value.done === true,
      sticker:
        value.sticker === 'under' || value.sticker === 'par' || value.sticker === 'over'
          ? value.sticker
          : null,
      fired: Array.isArray(value.fired)
        ? value.fired.filter((id): id is string => typeof id === 'string')
        : [],
      hands: finite(value.hands) && value.hands >= 1 ? 1 : 0,
      stock,
    };
  } catch {
    return empty;
  }
}

/** True if the save holds anything the player did: an antenna, a line heard, a crate opened. */
export function hasProgress(saved: Saved): boolean {
  return (
    saved.nodes.length > 0 ||
    saved.done ||
    saved.hands > 0 ||
    saved.fired.length > 0 ||
    Object.keys(saved.stock).length > 0
  );
}

/** The planted nodes of a network, ready to store. */
export function savedNodes(net: Network): SavedNode[] {
  return net.nodes
    .filter((node) => !node.seed)
    .map((node) => ({
      x: node.x,
      z: node.z,
      sections: node.sections,
      perchId: node.perchId,
      flipped: node.flipped,
      carrierId: node.carrierId,
      groundY: node.perchId ? null : node.groundY,
    }));
}

/** Plant stored nodes into a fresh network, in their order. Returns how many took. */
export function restoreNodes(net: Network, nodes: readonly SavedNode[]): number {
  let planted = 0;
  for (const node of nodes) {
    const point = {
      x: node.x,
      z: node.z,
      perchId: node.perchId ?? undefined,
      groundY: node.groundY ?? undefined,
    };
    const result = net.plantNode(point, node.sections, node.carrierId, { flipped: node.flipped });
    if (result) planted += 1;
  }
  return planted;
}
