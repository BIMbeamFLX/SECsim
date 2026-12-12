/**
 * What the figure files skin to a thigh behind the hips, by NPC id: tails, a coat's tails, a
 * robe. Seated, the thigh's turn would swing it forward through the seat, so the seated pose
 * carries it with the pelvis instead (npc/seatPose.ts): a tail turns backwards and up over the
 * seat as one piece; cloth goes over from the thigh's turn to the pelvis across SIT.tail.bandM
 * behind its depth and drapes over the seat. Depths measured on the files in the standing
 * pose, model frame (+z ahead of the figure, the hip joints at 0).
 */
import type { SeatTail } from './seatPose';

export const SEAT_TAILS: Readonly<Partial<Record<string, SeatTail>>> = {
  // The fox's tail hangs from the left thigh, its root 0.11 m behind the hip joints.
  franchovy: { behindM: -0.11 },
  // The coat's back panels reach 0.12 to 0.33 m behind the hip joints; the thin tail, skinned
  // to the right thigh, hangs down to the floor 0.37 m behind them.
  shadrach: { behindM: -0.12, drape: true },
  // The robe's back hangs 0.12 to 0.30 m behind the hip joints, down to above the knees.
  flx600: { behindM: -0.12, drape: true },
};
