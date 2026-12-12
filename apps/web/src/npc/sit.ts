/**
 * Seats for NPCs as pure math, without three.js or the DOM: which way a figure takes a seat,
 * where a seat's surface is, how a look splits between trunk and head, and how a seated leg
 * reaches the floor. npc/seatPose.ts turns the solution into bones, npc/system.ts into places.
 * Local frame: x east, y up, z south, metres; a yaw of 0 looks +z, PI / 2 looks +x.
 */
import { wrapAngle } from '../player/avatar/locomotion';

/** A point on the ground, local metres. */
export interface SeatPoint {
  readonly x: number;
  readonly z: number;
}

/**
 * Where a seat's surface is: aboveM over the highest ground of `over`. A long table's bench is
 * built level on the higher ground of the table's two ends (world/layers/landmarks/furniture.ts).
 */
export interface SeatSurface {
  readonly aboveM: number;
  readonly over: readonly SeatPoint[];
}

/** A table in front of a seat; the hands rest on it, a little in from its near edge. */
export interface SeatTable {
  /** From the middle of the seat to the table's near edge, along the seat's yaw, metres. */
  readonly edgeM: number;
  /** Height of the table top above the seat surface, metres. */
  readonly aboveM: number;
}

/** One seat, as data. */
export interface Seat {
  readonly id: string;
  /** Middle of the seat, where the pelvis rests, local metres. */
  readonly x: number;
  readonly z: number;
  readonly surface: SeatSurface;
  /** From the middle of the seat to its front edge, along yaw, metres. */
  readonly edgeM: number;
  /** Direction the body faces, radians. */
  readonly yaw: number;
  /** What the head turns to, e.g. the speaker. */
  readonly look: SeatPoint;
  /** Where the figure stands up, and where a figure that cannot sit stands instead. */
  readonly stand: SeatPoint;
  /** Floor above the ground under the feet, e.g. paving, metres; default 0. */
  readonly floorM?: number;
  /** Table whose top the hands rest on; without one they rest on the thighs. */
  readonly table?: SeatTable;
  /**
   * Direction the seat's front faces, radians, where the body sits turned on it; its edges
   * run square to it. Default: yaw.
   */
  readonly frontYaw?: number;
}

/**
 * How a figure takes a seat: 'sit' on a rig with legs, 'perch' a short body on the surface
 * itself (SECrab), 'hover' a floating body at seat height (BrainOrb), 'stand' at the seat's
 * stand spot for any other figure.
 */
export type SitMode = 'sit' | 'perch' | 'hover' | 'stand';

/** A leg as measured on the standing figure, metres. */
export interface LegMeasure {
  /** Hip joint to knee. */
  thighM: number;
  /** Knee to ankle. */
  shinM: number;
  /** Ankle above the sole. */
  ankleM: number;
  /** Ankle to the ball of the foot (the toe joint). */
  footM: number;
  /** Ball of the foot above the sole. */
  ballM: number;
}

/** Limits of a seated leg, radians. */
export interface LegLimits {
  /** Steepest the thigh may drop towards the knee on a seat higher than the knees. */
  thighDropMaxRad: number;
  /** Steepest the thigh may rise on a seat lower than the knees. */
  thighRiseMaxRad: number;
  /** Furthest the shin may lean forwards before the knee rises. */
  shinLeanMaxRad: number;
  /** Furthest the foot may point down to keep the ball of the foot on the floor. */
  toePointMaxRad: number;
}

/** A seated leg in the plane of the body: forward from the hip joint, up from the floor. */
export interface LegSolution {
  /** Slope of the thigh; positive drops towards the knee. */
  thighRad: number;
  /** Lean of the shin from the vertical; positive puts the ankle ahead of the knee. */
  shinRad: number;
  /** How far the foot points down from its standing angle. */
  toeRad: number;
  knee: { forward: number; up: number };
  ankle: { forward: number; up: number };
  /** False if the feet hang above the floor. */
  grounded: boolean;
}

/** Tunables of seated figures. */
export const SIT = {
  /** A body without legs at most this tall perches on the seat surface (SECrab), metres. */
  perchMaxM: 0.7,
  /** Gap between a floating body and the seat surface (BrainOrb), metres. */
  hoverGapM: 0.08,
  /** A perched or floating body keeps this far back from a table ahead, metres. */
  bodyBackM: 0.06,
  /** Thigh joints above the seat surface, as a share of the thigh length. */
  hipLiftShare: 0.25,
  /**
   * Deepest the thighs may sink into the seat, metres; the pelvis rises for more. A bench plank
   * is about 5 cm thick.
   */
  thighSinkM: 0.04,
  /** Deepest the underside of a dropping thigh may dip into the seat's front edge, metres. */
  edgeDipM: 0.015,
  /** The hip joints stay at least this far behind the seat's front edge, metres. */
  edgeKeepM: 0.05,
  /** Outward lean of the knees per metre of thigh. */
  kneeSpread: 0.08,
  leg: {
    thighDropMaxRad: 0.5,
    thighRiseMaxRad: 0.5,
    shinLeanMaxRad: 0.5,
    toePointMaxRad: 0.6,
  } satisfies LegLimits,
  /** Forward lean of the trunk, radians: on a bare seat, and with the hands on a table. */
  leanRad: 0.08,
  leanAtTableRad: 0.14,
  /** Share of a look the trunk turns, and the turn limits of trunk and head, radians. */
  look: { trunkShare: 0.35, trunkMaxRad: 0.35, headMaxRad: 0.9 },
  /**
   * Hands on a table: each hand's middle tableApartM out from the body's middle line and
   * middleInM in from the near edge, its lowest vertex over the board clearM above the top. A
   * rig without hand vertices puts the wrist tableUpM above the top and tableInM in from the
   * edge instead. Hands on the thighs: lapAlong of the way from hip to knee, lapUpM above the
   * bone.
   */
  hands: {
    tableApartM: 0.17,
    middleInM: 0.12,
    clearM: 0.006,
    tableUpM: 0.035,
    tableInM: 0.04,
    lapAlong: 0.55,
    lapUpM: 0.09,
  },
  /** Length of the breathing loop, seconds. */
  breathS: 4.6,
  /**
   * Lift of a tail over the seat (npc/seatPose.ts): steps and limit of its turn backwards and
   * up about its root, radians, and its clearance from seat and floor, metres. Cloth drapes
   * over bandM behind its depth (SeatTail.behindM): from turning with the thigh to moving with
   * the pelvis, metres.
   */
  tail: { stepRad: 0.05, maxRad: Math.PI / 2, clearM: 0.01, bandM: 0.35 },
} as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** How a figure takes a seat. legs: whether the loaded rig has leg joints; null while loading. */
export function sitMode(body: { heightM: number; hoverM?: number }, legs: boolean | null): SitMode {
  if ((body.hoverM ?? 0) > 0) return 'hover';
  if (body.heightM <= SIT.perchMaxM) return 'perch';
  return legs === true ? 'sit' : 'stand';
}

/** Height of a seat's surface over the ground sampler. */
export function seatSurfaceY(seat: Seat, groundAt: (x: number, z: number) => number): number {
  let ground = -Infinity;
  for (const point of seat.surface.over) ground = Math.max(ground, groundAt(point.x, point.z));
  if (!Number.isFinite(ground)) ground = groundAt(seat.x, seat.z);
  return ground + seat.surface.aboveM;
}

/** The ground point `along` metres ahead of (x, z) for yaw, and `aside` metres to its +x side. */
export function aheadOf(
  at: SeatPoint,
  yaw: number,
  along: number,
  aside = 0,
): SeatPoint {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: at.x + sin * along + cos * aside, z: at.z + cos * along - sin * aside };
}

/** Yaw that looks from one ground point to another. */
export function yawTo(from: SeatPoint, to: SeatPoint): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/**
 * Split a look from the body's yaw to a target yaw between trunk and head: the trunk takes its
 * share, the head the rest, each within its limit. Positive turns towards +x of the body.
 */
export function splitLook(
  bodyYaw: number,
  targetYaw: number,
  limits: { trunkShare: number; trunkMaxRad: number; headMaxRad: number } = SIT.look,
): { trunkRad: number; headRad: number } {
  const turn = wrapAngle(targetYaw - bodyYaw);
  const trunkRad = clamp(turn * limits.trunkShare, -limits.trunkMaxRad, limits.trunkMaxRad);
  const headRad = clamp(turn - trunkRad, -limits.headMaxRad, limits.headMaxRad);
  return { trunkRad, headRad };
}

/** Downward angle of the line from the ankle to the ball of the foot while standing. */
function footAngle(leg: LegMeasure): number {
  return Math.asin(clamp((leg.ankleM - leg.ballM) / leg.footM, -1, 1));
}

/** Ankle height that keeps the ball of the foot on the floor with the foot pointed by toeRad. */
export function ankleOnBall(leg: LegMeasure, toeRad: number): number {
  return leg.ballM + leg.footM * Math.sin(footAngle(leg) + toeRad);
}

/**
 * Solve a seated leg whose hip joint is hipM above the floor under the foot. A seat that fits
 * keeps the thigh level and leans the shin; a low seat raises the knee; a high seat drops the
 * thigh, then points the toes; beyond that the feet hang (grounded false).
 */
export function solveLeg(hipM: number, leg: LegMeasure, limits: LegLimits = SIT.leg): LegSolution {
  const build = (thigh: number, shin: number, toe: number, grounded: boolean): LegSolution => {
    const knee = { forward: leg.thighM * Math.cos(thigh), up: hipM - leg.thighM * Math.sin(thigh) };
    const ankle = {
      forward: knee.forward + leg.shinM * Math.sin(shin),
      up: knee.up - leg.shinM * Math.cos(shin),
    };
    return { thighRad: thigh, shinRad: shin, toeRad: toe, knee, ankle, grounded };
  };
  const drop = hipM - leg.ankleM;
  if (drop <= leg.shinM) {
    const lean = Math.acos(clamp(drop / leg.shinM, -1, 1));
    if (lean <= limits.shinLeanMaxRad) return build(0, lean, 0, true);
    const rise = Math.asin(
      clamp((drop - leg.shinM * Math.cos(limits.shinLeanMaxRad)) / leg.thighM, -1, 1),
    );
    const thigh = Math.max(rise, -limits.thighRiseMaxRad);
    const shin = Math.acos(clamp((drop + leg.thighM * Math.sin(-thigh)) / leg.shinM, -1, 1));
    return build(thigh, shin, 0, true);
  }
  const slope = Math.asin(Math.min((drop - leg.shinM) / leg.thighM, 1));
  if (slope <= limits.thighDropMaxRad) return build(slope, 0, 0, true);
  const thigh = limits.thighDropMaxRad;
  const ankleUp = hipM - leg.thighM * Math.sin(thigh) - leg.shinM;
  const toeMax = limits.toePointMaxRad;
  if (ankleUp > ankleOnBall(leg, toeMax) + 1e-9) return build(thigh, 0, toeMax, false);
  const toe = Math.asin(clamp((ankleUp - leg.ballM) / leg.footM, -1, 1)) - footAngle(leg);
  return build(thigh, 0, clamp(toe, 0, toeMax), true);
}

/**
 * How far the pelvis moves forward towards the seat's front edge, so a dropping thigh dips at
 * most SIT.edgeDipM into the edge; the hip joints stay SIT.edgeKeepM behind it.
 */
export function edgeShiftM(thighRad: number, edgeM: number): number {
  if (thighRad <= 1e-3) return 0;
  const behind = SIT.edgeDipM / Math.tan(thighRad);
  return clamp(edgeM - behind, 0, Math.max(edgeM - SIT.edgeKeepM, 0));
}

/** One leg for solveSeat: its hip joint while standing, in the model frame, and its measure. */
export interface SeatLeg {
  /** Hip joint: x to the side, z forward, metres. */
  x: number;
  z: number;
  leg: LegMeasure;
}

/** A seated pair of legs: the pelvis shift and each leg with the floor under its foot. */
export interface SeatSolution {
  /** Height of the hip joints in the model frame, metres. */
  hipY: number;
  /** How far the pelvis moves forward from the middle of the seat, metres. */
  shiftM: number;
  legs: { solution: LegSolution; floorY: number; slopeRad: number }[];
}

/**
 * Solve both legs on a seat in the model frame (origin under the middle of the seat, z
 * forward): hip joints at the seat surface plus the lift, each foot on the floor beneath it
 * (floorAt in the same frame), the pelvis moved forward if the thighs drop over the edge.
 */
export function solveSeat(input: {
  seatY: number;
  edgeM: number;
  liftM: number;
  legs: readonly SeatLeg[];
  floorAt: (x: number, z: number) => number;
}): SeatSolution {
  const hipY = input.seatY + input.liftM;
  let shiftM = 0;
  let legs: SeatSolution['legs'] = [];
  for (let round = 0; round < 4; round += 1) {
    legs = input.legs.map(({ x, z, leg }) => {
      let footZ = z + shiftM + leg.thighM;
      let floorY = input.floorAt(x, footZ);
      let solution = solveLeg(hipY - floorY, leg);
      for (let k = 0; k < 2; k += 1) {
        footZ = z + shiftM + solution.ankle.forward;
        floorY = input.floorAt(x, footZ);
        solution = solveLeg(hipY - floorY, leg);
      }
      const rise = input.floorAt(x, footZ + 0.1) - input.floorAt(x, footZ - 0.1);
      return { solution, floorY, slopeRad: Math.atan2(rise, 0.2) };
    });
    const thigh = Math.max(0, ...legs.map((item) => item.solution.thighRad));
    const next = edgeShiftM(thigh, input.edgeM);
    if (Math.abs(next - shiftM) < 1e-4) break;
    shiftM = next;
  }
  return { hipY, shiftM, legs };
}
