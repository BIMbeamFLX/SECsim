/**
 * Seats of the cowork courtyard for Gigi's week 1 kick-off (Felix, 2026-12-09: the cohort sits).
 * Gigi stands at KICKOFF_STAGE at the head of the aisle between the two long tables; the cohort
 * sits on the north benches, on the tables' east halves.
 *
 * The courtyard slopes about 15 % down to the south and 7 % down to the west, while each bench
 * is built level on the higher ground of its table's two ends (furniture.ts longTable): towards
 * the west and on the south benches the seat is too high for the feet to reach the paving. So
 * on table A (north) the figures face the table, the aisle beyond it, and rest their hands on
 * the board; on table B they sit on its north bench turned round, their backs to the board,
 * facing the aisle and a little towards Gigi, their feet uphill on the aisle's edge. The aisle
 * stays free. Who sits where (npc/sit.ts sitMode): BrainOrb hovers and SECrab perches on the
 * higher western seats, the five with legs sit where the bench is lowest.
 */
import { wrapAngle } from '../player/avatar/locomotion';
import { KICKOFF_STAGE } from '../talks/gigi.data';
import { LONG_TABLES } from '../world/layers/landmarks/coworkTech';
import { PAVING_LIFT_M } from '../world/layers/landmarks/furniture';
import { type Seat, type SeatPoint, yawTo } from './sit';

/** A long table's benches and board (furniture.ts longTable), metres. */
export const LONG_TABLE_BENCH = {
  /** Bench middles at the table's z plus and minus this. */
  offsetM: 0.85,
  /** Half the bench depth: from its middle to either edge. */
  halfDepthM: 0.17,
  /** Bench top and board top above the higher ground of the table's two ends. */
  topM: 0.47,
  boardTopM: 0.78,
  /** Half the board depth. */
  boardHalfDepthM: 0.45,
} as const;

/** What the kick-off audience looks at: Gigi. */
const SPEAKER: SeatPoint = { x: KICKOFF_STAGE.x, z: KICKOFF_STAGE.z };

/** Extra body turn of a seat without a table in front, towards the speaker, radians. */
const TURN_RAD = 0.3;

/**
 * A seat on the north bench of a long table at x. 'table' faces the board (+z) with the hands
 * on it and stands up behind the bench; 'out' faces away from the board (-z), turned towards
 * the speaker on the bench that still faces -z, and stands up where its feet were, at the
 * aisle's edge.
 */
function northBench(
  id: string,
  table: keyof typeof LONG_TABLES,
  x: number,
  facing: 'table' | 'out',
): Seat {
  const { x0, x1, z: tableZ } = LONG_TABLES[table];
  const b = LONG_TABLE_BENCH;
  const z = tableZ - b.offsetM;
  const surface = { aboveM: b.topM, over: [{ x: x0, z: tableZ }, { x: x1, z: tableZ }] };
  const common = { id, x, z, surface, edgeM: b.halfDepthM, look: SPEAKER, floorM: PAVING_LIFT_M };
  if (facing === 'table') {
    return {
      ...common,
      yaw: 0,
      stand: { x, z: z - 0.65 },
      table: { edgeM: b.offsetM - b.boardHalfDepthM, aboveM: b.boardTopM - b.topM },
    };
  }
  const turn = wrapAngle(yawTo({ x, z }, SPEAKER) - Math.PI);
  const yaw = Math.PI + Math.min(Math.max(turn, -TURN_RAD), TURN_RAD);
  return { ...common, yaw, frontYaw: Math.PI, stand: { x, z: z - 0.6 } };
}

/** Kick-off seat of each seated cast member, by NPC id. Jin and Pablo stand as hosts. */
export const KICKOFF_SEATS = {
  secrab: northBench('kickoff-b1', 'longTableB', 155.4, 'out'),
  mapsky: northBench('kickoff-b2', 'longTableB', 156.2, 'out'),
  bitblitboi: northBench('kickoff-b3', 'longTableB', 156.95, 'out'),
  shadrach: northBench('kickoff-b4', 'longTableB', 157.7, 'out'),
  brainorb: northBench('kickoff-a1', 'longTableA', 157.65, 'table'),
  franchovy: northBench('kickoff-a2', 'longTableA', 158.4, 'table'),
  flx600: northBench('kickoff-a3', 'longTableA', 159.15, 'table'),
} as const satisfies Record<string, Seat>;
