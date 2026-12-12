/** Orange tape on the far half. X is in half-widths, Y runs from the player (0) to the far end (1). */
export type TapeSlot = 'left' | 'centre' | 'right';

export const TAPE_X: Record<TapeSlot, number> = { left: -0.8, centre: 0, right: 0.8 };
export const TAPE_Y = 0.75;
export const TAPE_HALF_WIDTH = 0.19;
export const TAPE_HALF_DEPTH = 0.034;

/** Across the grain of the tape, still within reach at the far paddle line. */
export const TAPE_EXIT_X: Record<TapeSlot, number> = { left: 0.25, centre: 0.84, right: -0.25 };
