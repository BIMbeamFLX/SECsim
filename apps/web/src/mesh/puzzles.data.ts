/**
 * Level design of the mesh gameplay: holes with their gateway, the places to bring on air,
 * crate, par and perches. No physics here (rules.data.ts) and no texts (lines.data.ts).
 *
 * Coordinates are local metres of the bay world (public/world). They were fixed with a survey
 * of the real height and building data under the placeholder rules (round 14); the test
 * tests/mesh-puzzles.test.ts recomputes the hole on that data and fails by hole name when a
 * rule change breaks it. Then perches move, not the physics.
 */
import type { ReachClass } from './rules.data';

/** How a carrier gets to a perch: on foot now, by drone (air) and boat (sea) later. */
export type PerchReach = 'foot' | 'air' | 'sea';

/** A mount for one antenna that belongs to a host. */
export interface Perch {
  id: string;
  /** Where the antenna stands, local metres. */
  x: number;
  z: number;
  /** Antenna tip above the ground at (x, z), metres. */
  tipM: number;
  reachClass: ReachClass;
  reach: PerchReach;
  /** Where the carrier stands to plant and pick up. */
  foot: { x: number; z: number };
  /** The foot stands on a pier deck or a bridge, not on the terrain of the height grid. */
  onDeck?: boolean;
  /** A spot that looks handy and hears nothing: always ends as a Bakery Net. */
  trap?: boolean;
}

/** A place to bring on air. */
export interface Target {
  id: string;
  /** Number of the place in locations.json. */
  nr: number;
  x: number;
  z: number;
}

/** One hole: a gateway, places to bring on air, a crate and a par. */
export interface Hole {
  id: string;
  gateway: { id: string; x: number; z: number; tipM: number; reachClass: ReachClass };
  targets: readonly Target[];
  /** A node this near a place puts it on air, metres. */
  targetRadiusM: number;
  /** Antennas in a full crate. */
  crate: number;
  par: number;
  /** Where the antenna crate stands at the cowork. */
  crateAt: { x: number; z: number };
  perches: readonly Perch[];
  /** The shortest known solution, at or under par, as perch ids; the solvability test plants it. */
  parSolution: readonly string[];
  /** Named points of the tests and the headless checks. */
  probes: Readonly<Record<string, { x: number; z: number }>>;
}

const foot = 'foot' as const;

/** "First Light": the bay, stage 1, scooter and feet. */
export const FIRST_LIGHT: Hole = {
  id: 'first-light',
  // The existing lora_antenna prop on the cowork pergola (landmarks/coworkTech.ts).
  gateway: { id: 'gateway', x: 167.26, z: 729.76, tipM: 5, reachClass: 'roof' },
  targets: [
    { id: 'cathedral', nr: 7, x: 634.52, z: 971.23 },
    { id: 'market', nr: 6, x: 1050.88, z: 917.9 },
    { id: 'barreirinha', nr: 5, x: 1656.07, z: 1098.0 },
    { id: 'monte', nr: 8, x: 1174.18, z: -2107.5 },
  ],
  targetRadiusM: 60,
  crate: 6,
  // One antenna of slack: the five-antenna route below is one under par.
  par: 6,
  crateAt: { x: 172.2, z: 726.2 },
  perches: [
    {
      id: 'cowork-roof',
      x: 167.5,
      z: 749,
      tipM: 18,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 167.5, z: 740.6 },
    },
    {
      id: 'flat-balcony',
      x: -15.9,
      z: 837,
      tipM: 12,
      reachClass: 'balcony',
      reach: foot,
      foot: { x: -11.7, z: 832.8 },
    },
    {
      id: 'cathedral-tower',
      x: 639.9,
      z: 973.8,
      tipM: 30,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 639.9, z: 985.8 },
    },
    {
      id: 'market-roof',
      x: 1051,
      z: 911,
      tipM: 12,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 1052.5, z: 914.7 },
    },
    {
      id: 'lurdes-balcony',
      x: 1340,
      z: 1050,
      tipM: 7,
      reachClass: 'balcony',
      reach: foot,
      foot: { x: 1340, z: 1047 },
    },
    {
      id: 'socorro-gallery',
      x: 1623,
      z: 1091,
      tipM: 15,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 1625, z: 1106 },
    },
    {
      id: 'barreirinha-terrace',
      x: 1660,
      z: 1114,
      tipM: 3,
      reachClass: 'balcony',
      reach: foot,
      foot: { x: 1660, z: 1114 },
    },
    {
      id: 'fortress-wall',
      x: 1522,
      z: 1140,
      tipM: 16,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 1522, z: 1120 },
    },
    {
      id: 'mole-lamp',
      x: 767,
      z: 1281,
      tipM: 10,
      reachClass: 'balcony',
      reach: foot,
      foot: { x: 767, z: 1277 },
      onDeck: true,
    },
    {
      id: 'cablecar-roof',
      x: 1162,
      z: 1074,
      tipM: 11,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 1162, z: 1070 },
    },
    {
      id: 'monte-rail',
      x: 1210,
      z: -2070,
      tipM: 3,
      reachClass: 'roof',
      reach: foot,
      foot: { x: 1210, z: -2070 },
    },
    {
      id: 'monte-tower',
      x: 1175.4,
      z: -2109.6,
      tipM: 20,
      reachClass: 'peak',
      reach: foot,
      foot: { x: 1180, z: -2090 },
    },
    {
      id: 'oldtown-courtyard',
      x: 1470,
      z: 1057,
      tipM: 2,
      reachClass: 'street',
      reach: foot,
      foot: { x: 1467.5, z: 1055.6 },
      trap: true,
    },
    {
      id: 'bakery-alley',
      x: 1436.8,
      z: 1037,
      tipM: 2,
      reachClass: 'street',
      reach: foot,
      foot: { x: 1436.8, z: 1037 },
      trap: true,
    },
  ],
  parSolution: ['cowork-roof', 'cathedral-tower', 'market-roof', 'socorro-gallery', 'monte-tower'],
  probes: {
    // In the ravine east of Monte: the ridge hides the church and the whole bay.
    shoulder: { x: 1700, z: -2100 },
    // The street behind the cowork, 24 m north of the crate: with the cowork roof on air a stake
    // here and 3 m around hears nothing (roofs in the way), so the guided run breaks one on
    // purpose here. Checked in the game (r25): the figure can stand there.
    tourFail: { x: 172.2, z: 702.2 },
  },
};

/** All holes; the slice ships one. */
export const HOLES: readonly Hole[] = [FIRST_LIGHT];

/** A perch of a hole by id. */
export function perchById(hole: Hole, id: string): Perch | null {
  return hole.perches.find((perch) => perch.id === id) ?? null;
}

/**
 * Peak nodes for the drone stage, on the collage bake (world-collage, same bay frame, 25 m grid).
 * Perch on the bake's top node, not on the OSM point. From felix-bot's PR #4 and the round 16
 * review: Ruivo never sees Funchal (the line runs 461 m under the ground at 3.07 km); from the
 * Arieiro top a 2 m mast is blocked by its own shoulder 130 m away, while the south lip sees
 * the Cathedral, the harbour and the cowork. groundM is the bake height there.
 */
export const PEAK_NODES = {
  ruivo: { x: -2625, z: -7675, groundM: 1861.3 },
  arieiroTop: { x: -1225, z: -5075, groundM: 1815.9 },
  arieiroLip: { x: -1204, z: -5013, groundM: 1808 },
} as const;
