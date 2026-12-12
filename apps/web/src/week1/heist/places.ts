/**
 * Where the heist happens (docs/W1-DEMO-SPEC.md rows 15 to 18), in world metres. Checked against
 * the baked Funchal world (tests/heist.test.ts): free, walkable ground, clear of the place
 * markers and of the market stalls the props layer puts along the Market Hall.
 */

/** A point on the ground and the way it faces: radians, 0 looks +z (as NPC facing). */
export interface HeistSpot {
  x: number;
  z: number;
  facing: number;
}

/**
 * The coffee stall's counter against the Market Hall's north front, 5 m from place 6's arrival
 * and 6 m from its marker; it faces the street (north-west), away from the hall.
 */
export const MARKET_STALL: HeistSpot = { x: 1033, z: 903.2, facing: -2.82 };

/** The vendor stands behind his counter, between it and the hall, facing the street. */
export const VENDOR_SPOT: HeistSpot = {
  x: MARKET_STALL.x + Math.sin(MARKET_STALL.facing) * -0.75,
  z: MARKET_STALL.z + Math.cos(MARKET_STALL.facing) * -0.75,
  facing: MARKET_STALL.facing,
};

/**
 * "Coffee for tourists is over there. With the little flags.": a string of little flags over
 * the props layer's first market stall at the hall's north-west corner, 4.7 m from the counter.
 */
export const TOURIST_FLAGS: HeistSpot = { x: 1028.6, z: 904.8, facing: -2.82 };

/**
 * The crate on the mole (place 4), 3.7 m from Shadrach and 4.9 m from the marker, clear of the
 * sight line to the pirate ship's berth. Its lock faces north, where the player comes from.
 */
export const CRATE_AT: HeistSpot = { x: 467, z: 1318.6, facing: Math.PI };

/** BrainOrb at 06:00, beside the annex door's front (168, 758), waiting to see who checks. */
export const DAWN_BRAINORB: HeistSpot = { x: 170.5, z: 757.5, facing: -Math.PI / 2 };
