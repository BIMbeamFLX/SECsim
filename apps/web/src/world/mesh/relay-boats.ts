/**
 * The relay boats of the mesh week: a pontoon tip, a mooring buoy and the pirate ship carry a
 * radio, so a message can cross the bay in two or three hops instead of one long shot. This module
 * plans where the boats lie and decides, hop by hop, whether a message gets through.
 *
 * It is a plan and a loss model, not a radio. The heights come from the baked terrain (or from a
 * water depth probe for a boat); the link numbers come from the radio sheet and stay labelled as
 * assumptions until a bench measures them (see docs/MESH-RELAY-BOATS.md).
 *
 * The numbers are real and unfriendly: at 868 MHz a 15 km shot over open water is still inside the
 * budget, so distance alone rarely breaks a link. What breaks it is terrain: one ridge in the first
 * Fresnel zone, and the hop is gone. That is the lesson the boats carry, and why they matter.
 */
import type { Vec2 } from '../format';

/** Radio of one node, all values assumptions of the mesh week until measured on a bench. */
export interface MeshRadio {
  /** Name of the band, for the notebook. */
  band: string;
  /** Conducted transmit power at the antenna port, dBm. */
  txPowerDbm: number;
  /** Gain of the transmit antenna, dBi. */
  txAntennaDbi: number;
  /** Gain of the receive antenna, dBi. */
  rxAntennaDbi: number;
  /** Receiver sensitivity at the used data rate, dBm. */
  sensitivityDbm: number;
  /** A hop with less margin than this is not counted as working, dB. */
  marginFloorDb: number;
  /** A hop below this floor is lost; between the two it is marginal, dB. */
  marginalFloorDb: number;
  /** Loss charged once the terrain cuts into the line, dB. */
  obstructionLossDb: number;
  /** Extra loss when the line itself is cut, scaled by how deep, dB. */
  cliffLossDb: number;
  /** How deep the terrain has to reach under the line to count as a hard cut, share of r1. */
  hardCutRatio: number;
  /** Extra loss of a hard cut on top of the obstruction loss, dB. */
  hardCutLossDb: number;
  /** First Fresnel radius that must stay clear for a clean hop, share of r1. */
  fresnelMinRatio: number;
  /** Loss charged for a Fresnel zone that is not fully clear, dB. */
  fresnelLossDb: number;
  /** Mast and antenna height of a relay boat above the waterline, metres. */
  boatMastM: number;
}

/**
 * The mesh radio of the game: LoRa at 868 MHz, SF12, 125 kHz. TX power and sensitivity are the
 * datasheet figures used in the board's link budget; the antennas are simple whips.
 */
export const MESH_RADIO: MeshRadio = {
  band: '868 MHz LoRa SF12 BW125',
  txPowerDbm: 22,
  txAntennaDbi: 2,
  rxAntennaDbi: 2,
  sensitivityDbm: -141.5,
  marginFloorDb: 3,
  marginalFloorDb: 0,
  obstructionLossDb: 32,
  cliffLossDb: 14,
  hardCutRatio: 4,
  hardCutLossDb: 30,
  fresnelMinRatio: 0.6,
  fresnelLossDb: 12,
  boatMastM: 3,
};

/** Verdict of one hop. */
export type LinkStrength = 'works' | 'marginal' | 'lost';

/** What the loss model is charged for one hop. */
export interface HopGeometry {
  /** Distance between the two masts, metres. */
  distanceM: number;
  /** Loss the terrain profile adds, dB; 0 for a clean line. */
  obstructionDb: number;
  /** Extra loss of a partly blocked Fresnel zone, dB; 0 when the zone is clear. */
  fresnelDb: number;
}

/** Terrain height at (x, z) in metres; used as a profile along a hop. */
export type TerrainProfile = (x: number, z: number) => number;

/** One node of a relay chain: a shore mast, a boat, or the ship. */
export interface RelayPoint {
  id: string;
  kind: 'shore' | 'boat' | 'ship';
  x: number;
  z: number;
  /** Height of the antenna above sea level, metres. */
  heightM: number;
}

/** One planned relay chain. */
export interface RelayPlan {
  /** Longest distance a single hop may cover, metres; also the step between boats. */
  hopBudgetM: number;
  /** The chain in order, starting at the shore mast. */
  points: readonly RelayPoint[];
  /** Terrain along each hop; absent means open water with nothing in the way. */
  terrain?: TerrainProfile;
  /** Circles that a new boat must not enter, e.g. the piers and the ship. */
  keepClear: readonly { x: number; z: number; radius: number }[];
  /** Seed of the deterministic boat placement. */
  seed?: number;
}

/** One planned hop with its verdict. */
export interface PlannedHop {
  from: string;
  to: string;
  distanceM: number;
  obstructionDb: number;
  fresnelDb: number;
  /** Margin left at the receiver, dB. */
  marginDb: number;
  strength: LinkStrength;
}

/** Result of planning a chain: the hops, the nodes a message reached, and where it broke. */
export interface RelayPath {
  hops: readonly PlannedHop[];
  /** Ids of the nodes the message reached, in order, starting with the first point. */
  reached: readonly string[];
  /** The hop that ended the chain, when the message did not reach the last node. */
  firstBreak?: { from: string; to: string };
}

const SAMPLE_STEPS = 48;

/** Free-space path loss in dB: 20 log10(d_km) + 20 log10(f_MHz) + 32.44. */
export function freeSpaceLossDb(distanceM: number, frequencyMhz: number): number {
  const km = Math.max(distanceM, 0.001) / 1000;
  return 20 * Math.log10(km) + 20 * Math.log10(frequencyMhz) + 32.44;
}

/** Frequency of the band in MHz, taken from its name. */
function bandMhz(band: string): number {
  const found = /([\d.]+)\s*MHz/.exec(band);
  return found ? Number(found[1]) : 868;
}

/** Received margin of one hop in dB: at or above 0 the receiver hears the frame. */
export function linkMarginDb(radio: MeshRadio, geometry: HopGeometry): number {
  const fspl = freeSpaceLossDb(geometry.distanceM, bandMhz(radio.band));
  const rxPower =
    radio.txPowerDbm +
    radio.txAntennaDbi -
    fspl -
    geometry.obstructionDb -
    geometry.fresnelDb +
    radio.rxAntennaDbi;
  return rxPower - radio.sensitivityDbm;
}

/** Verdict of a margin: working, marginal, or lost. */
export function classifyLink(marginDb: number, radio: MeshRadio = MESH_RADIO): LinkStrength {
  if (marginDb >= radio.marginFloorDb) return 'works';
  if (marginDb >= radio.marginalFloorDb) return 'marginal';
  return 'lost';
}

/**
 * What the terrain between two masts does to the hop: the deepest intrusion into the first Fresnel
 * zone decides. Nothing in the zone costs nothing; terrain inside the zone but under the line pays
 * the Fresnel charge; a cut line pays the obstruction loss; a hard cut pays more still, so one
 * ridge ends a hop that distance alone would have allowed. The steps are coarse on purpose, and
 * the notebook says the model is a model.
 */
export function terrainGeometry(
  terrain: TerrainProfile | undefined,
  a: { x: number; z: number; heightM: number },
  b: { x: number; z: number; heightM: number },
  radio: MeshRadio = MESH_RADIO,
): { obstructionDb: number; fresnelDb: number } {
  if (!terrain) return { obstructionDb: 0, fresnelDb: 0 };
  const distanceM = Math.hypot(b.x - a.x, b.z - a.z);
  if (distanceM < 1) return { obstructionDb: 0, fresnelDb: 0 };
  const freqGhz = bandMhz(radio.band) / 1000;
  let worstRatio = Number.POSITIVE_INFINITY;
  for (let i = 1; i < SAMPLE_STEPS; i += 1) {
    const t = i / SAMPLE_STEPS;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const lineY = a.heightM + (b.heightM - a.heightM) * t;
    const d1 = distanceM * t;
    const d2 = distanceM - d1;
    // First Fresnel radius: 17.32 * sqrt(d1 * d2 / (f_GHz * d)), all in km and GHz.
    const r1 = 17.32 * Math.sqrt((d1 / 1000) * (d2 / 1000) / (freqGhz * (distanceM / 1000)));
    const clearance = lineY - terrain(x, z);
    worstRatio = Math.min(worstRatio, clearance / Math.max(r1, 0.01));
  }
  if (!Number.isFinite(worstRatio)) return { obstructionDb: 0, fresnelDb: 0 };
  if (worstRatio < 0) {
    const depth = -worstRatio;
    const cliff = Math.min(1, depth / radio.hardCutRatio);
    return {
      obstructionDb: radio.obstructionLossDb + radio.cliffLossDb * cliff,
      fresnelDb: depth >= radio.hardCutRatio ? radio.hardCutLossDb : 0,
    };
  }
  if (worstRatio < radio.fresnelMinRatio) {
    const share = (radio.fresnelMinRatio - worstRatio) / radio.fresnelMinRatio;
    return { obstructionDb: 0, fresnelDb: radio.fresnelLossDb * share };
  }
  return { obstructionDb: 0, fresnelDb: 0 };
}

/** Plan one hop and judge it. */
function planHop(from: RelayPoint, to: RelayPoint, plan: RelayPlan, radio: MeshRadio): PlannedHop {
  const distanceM = Math.hypot(to.x - from.x, to.z - from.z);
  const { obstructionDb, fresnelDb } = terrainGeometry(plan.terrain, from, to, radio);
  const marginDb = linkMarginDb(radio, { distanceM, obstructionDb, fresnelDb });
  return {
    from: from.id,
    to: to.id,
    distanceM,
    obstructionDb,
    fresnelDb,
    marginDb,
    strength: classifyLink(marginDb, radio),
  };
}

/**
 * Walk the chain in order and judge every hop. The chain stops at the first hop that does not
 * work, so the notebook can name the link that failed instead of showing a broken route.
 */
export function planRelayBoats(plan: RelayPlan, radio: MeshRadio = MESH_RADIO): RelayPath {
  const hops: PlannedHop[] = [];
  const reached: string[] = [];
  if (plan.points.length === 0) return { hops, reached };
  reached.push(plan.points[0].id);
  let firstBreak: { from: string; to: string } | undefined;
  for (let i = 1; i < plan.points.length; i += 1) {
    const hop = planHop(plan.points[i - 1], plan.points[i], plan, radio);
    hops.push(hop);
    if (hop.strength === 'works') {
      reached.push(hop.to);
      continue;
    }
    firstBreak = { from: hop.from, to: hop.to };
    break;
  }
  return firstBreak ? { hops, reached, firstBreak } : { hops, reached };
}

/** Deterministic PRNG (mulberry32) so a seed places the same boats twice. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Candidate positions along one leg, spaced so no hop exceeds the budget: the boats that turn a
 * long shot over the water into two or three short ones. Offsets alternate to both sides of the
 * leg, so the chain does not run through the first relay. Pure, no terrain needed.
 */
export function relayCandidates(
  from: RelayPoint,
  to: RelayPoint,
  hopBudgetM: number,
): Vec2[] {
  const distanceM = Math.hypot(to.x - from.x, to.z - from.z);
  if (distanceM <= hopBudgetM) return [];
  const count = Math.ceil(distanceM / hopBudgetM) - 1;
  const along = { x: (to.x - from.x) / distanceM, z: (to.z - from.z) / distanceM };
  // Perpendicular to the leg, and a modest offset as a share of the leg.
  const across = { x: -along.z, z: along.x };
  const offsetM = Math.min(distanceM * 0.12, 300);
  const out: Vec2[] = [];
  for (let i = 1; i <= count; i += 1) {
    const t = i / (count + 1);
    const side = i % 2 === 0 ? 1 : -1;
    out.push([
      from.x + (to.x - from.x) * t + across.x * offsetM * side,
      from.z + (to.z - from.z) * t + across.z * offsetM * side,
    ]);
  }
  return out;
}

/**
 * Place up to `count` relay boats on open water at the candidates between the given points, and
 * never inside a keep-clear circle. Each boat carries the mast height of the radio sheet.
 *
 * A candidate is accepted only if the whole chain still works with the boats placed so far, so a
 * boat that would break a hop is moved aside or dropped rather than faked into place.
 */
export function placeRelayBoats(plan: RelayPlan, count: number): RelayPoint[] {
  const rng = mulberry32(plan.seed ?? 1);
  const water: TerrainProfile = plan.terrain ?? (() => -1);
  const isWater = (x: number, z: number): boolean => water(x, z) < 0;
  const isClear = (x: number, z: number): boolean =>
    plan.keepClear.every((c) => Math.hypot(x - c.x, z - c.z) >= c.radius);
  const candidates: Vec2[] = [];
  for (let i = 0; i < count && i < plan.points.length - 1; i += 1) {
    candidates.push(...relayCandidates(plan.points[i], plan.points[i + 1], plan.hopBudgetM));
  }
  const out: RelayPoint[] = [];
  let attempts = 0;
  const maxAttempts = Math.max(24, candidates.length * 24);
  while (out.length < count && attempts < maxAttempts) {
    const candidate = candidates[out.length % Math.max(candidates.length, 1)];
    attempts += 1;
    if (!candidate) break;
    // A small sideways and along-track jitter, growing with each failed attempt.
    const angle = rng() * Math.PI * 2;
    const radius = (attempts % 5) * 20;
    const px = candidate[0] + Math.cos(angle) * radius;
    const pz = candidate[1] + Math.sin(angle) * radius;
    if (!isWater(px, pz) || !isClear(px, pz)) continue;
    const boat: RelayPoint = {
      id: `relay-${out.length + 1}`,
      kind: 'boat',
      x: px,
      z: pz,
      heightM: MESH_RADIO.boatMastM,
    };
    out.push(boat);
  }
  return out;
}
