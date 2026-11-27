/**
 * Game feel of the mesh gameplay: timings, sizes, caps and colours. Nothing here is physics;
 * radio numbers live in rules.data.ts and level numbers in puzzles.data.ts.
 */
export const FEEL = {
  /** Preview strings are recomputed this often while aiming, 1/s. */
  previewHz: 5,
  /** ... and only after the ghost moved this far, metres. */
  previewMoveM: 1,
  /** Nearest nodes a preview tests. */
  previewCandidates: 8,
  /** Next to working strings a broken one is drawn only if it breaks this near, metres. */
  previewBreakM: 150,
  /** A pair further apart than this many reaches is "too far" without marching the line. */
  farSkipFactor: 1.5,
  /** Caps of the instanced buffers. */
  nodeCap: 64,
  stringCap: 256,
  /** Dashes of a shaky string. */
  shakyDashes: 9,
  /** How near the figure must stand, metres: crate, perch foot, planted node. */
  crateReachM: 2.4,
  perchReachM: 7,
  nodeReachM: 5,
  /** The trailer crate is reached from behind the trailer: this far behind its axle, metres. */
  trailerRearM: 0.6,
  /** A scooter this near takes the E key itself, metres (its mount radius). */
  scooterKeepM: 2.5,
  /** The trailer crate refills this near the cowork crate, metres. */
  refillReachM: 25,
  /** Seconds X is held to pick a node up. */
  pickupHoldS: 1,
  /** Releasing faster than this plants the antenna upside down, m/s (a walk is 4). */
  flipSpeedMps: 5.5,
  /** Street-level nodes in a row that make Shadrach speak. */
  streetRun: 3,
  /** Channel feed: lines shown and how long one stays, seconds. */
  feedLines: 3,
  feedLineS: 9,
  /** Ping ring: seconds to roll out and how far, metres; the payoff ring covers the bay. */
  ringS: 1.2,
  ringM: 260,
  payoffRingS: 3.2,
  payoffRingM: 4200,
  /** Glow of a node on air: a small halo at the tip and a thin beacon above it, metres. */
  glowRadiusM: 3.2,
  glowMinM: 0.8,
  glowOpacity: 0.34,
  beaconM: 46,
  beaconWidthM: 0.6,
  /** Beacon over the cowork crate until the first antenna is planted, metres. */
  crateBeaconM: 34,
  crateBeaconWidthM: 0.7,
  /** New strings show through roofs this long after a plant, seconds, and this wide, pixels. */
  flashS: 3.2,
  flashPx: 5,
  /** A stake goes into the ground this far ahead of the feet, away from the camera, metres. */
  stakeAheadM: 2.4,
  /** The First Light brief goes to the feed once the player has walked this far, metres. */
  introAfterM: 2.5,
  /** The figure counts as standing on the terrain within this height, metres ... */
  onTerrainM: 0.6,
  /** ... and a stake ahead stays at the feet if the ground there steps more than this, metres. */
  stakeStepM: 1.2,
  /** A working plant on a perch shows its sign this high over the planter's head, metres. */
  perchSignM: 3.2,
  /** Arpeggio: seconds between notes, most notes, and the short form after many plants. */
  arpeggioGapS: 0.06,
  arpeggioCap: 12,
  arpeggioShort: 4,
  arpeggioShortAfter: 3,
  /** Seconds a gm dot takes per hop, and its size in metres (seen across the bay). */
  gmDotM: 2.6,
  gmHopS: 0.45,
  /** Seconds a why-not sign stays after a plant. */
  signS: 7,
  /** Signs shown at once. */
  signCap: 4,
  /** A why-not sign closer than this to its antenna stands over the antenna, not in the wall. */
  signNearM: 12,
  /** Sign height over the antenna head when it stands there, metres. */
  signOverM: 0.4,
  /** Shot while aiming at a perch or in the guided run: eye distance and height, metres. */
  aimShotM: 14,
  aimShotUpM: 3,
  /** The shot frames at most this much of the string, metres. */
  aimShotReachM: 30,
  /** String width on screen, pixels. */
  stringPx: 4,
  previewPx: 3.5,
  /** Visible antenna: mast length on a perch and head size, metres. */
  mastM: 2.2,
  mastWidthM: 0.13,
  headM: 0.6,
  stakeHeadM: 0.42,
  /** Stake masts longer than this get a thicker pole, a band per section and tripod feet. */
  mastBandFromM: 3,
  mastTallWidthM: 0.2,
  /** Pluck pitch: the longest string plays the lowest note. */
  pluckLongM: 3400,
  pluckShortM: 40,
  colours: {
    good: 0xf7931a,
    shaky: 0xffd23f,
    none: 0xe5484d,
    idle: 0x8a8f98,
    bakery: 0x9a8f80,
    ghost: 0xfff1d6,
    riser: 0xd8d2c4,
    perch: 0xffb65c,
    gateway: 0xfff1d6,
    crate: 0x9a6a3a,
    crateDark: 0x6d4528,
    gm: 0xffffff,
  },
} as const;

/** Storage key of the planted network. */
export const MESH_SAVE_KEY = 'secsim.mesh.v1';
/** Storage key of the notebook numbers toggle. */
export const MESH_NUMBERS_KEY = 'secsim.mesh.numbers.v1';
