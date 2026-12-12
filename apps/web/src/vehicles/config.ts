/** All tunables of the scooter in one place. */
export const SCOOTER = {
  /** File below the app base URL. */
  modelPath: 'models/scooter.glb',
  /** Real length of the scooter, metres; the model is scaled to it. */
  lengthM: 1.8,
  /** Distance between the wheel contact points, metres. */
  wheelbaseM: 1.25,
  /** Beyond this camera distance a scooter (and its rider) is not drawn, metres. */
  cullDistanceM: 300,
  drive: {
    maxSpeedMps: 16,
    boostSpeedMps: 22,
    reverseSpeedMps: 3,
    accelMps2: 5.5,
    /** Factor on the acceleration while boosting. */
    boostAccelFactor: 1.35,
    /** Enough to back up the slopes the scooter climbs forwards (about 24 degrees). */
    reverseAccelMps2: 6,
    brakeMps2: 11,
    /** Rolling resistance while coasting, m/s2. */
    rollMps2: 1.1,
    /** Engine braking while coasting, 1/s. */
    engineBrakeRate: 0.18,
    /** Share of the top speed over which the acceleration fades out. */
    taper: 0.35,
    /** Below this speed a coasting scooter stops and holds, m/s. */
    holdSpeedMps: 0.35,
    gravityMps2: 9.81,
    /** Exaggeration of the slope force along the heading. */
    slopeGain: 1.5,
    /** Top speed factor away from roads. */
    offRoadSpeedFactor: 0.55,
    /** Factor on the rolling resistance away from roads. */
    offRoadRollFactor: 3,
    /** Largest steering angle at walking pace, radians. */
    steerMaxRad: 0.6,
    /** Lateral acceleration the steering may ask for, m/s2. */
    lateralAccelMps2: 9,
    /** Response rate of the steering angle, 1/s. */
    steerRate: 7,
    leanGain: 0.7,
    leanMaxRad: 0.55,
    leanRate: 6,
    pitchMaxRad: 0.7,
    pitchRate: 8,
    /** Look this far ahead for water, metres plus seconds of travel. */
    shoreLookM: 1.1,
    shoreLookS: 0.5,
    shoreBrakeMps2: 18,
    /** Speed left near water and at the world edge, so the scooter can still turn away, m/s. */
    shoreCreepMps: 1.5,
    /** Rate that pulls the speed back to the limit when a slope pushes beyond it, 1/s. */
    overspeedRate: 4,
    /** Deceleration a coasting scooter keeps at least, whatever the slope, m/s2. */
    coastMinDecelMps2: 0.8,
    /** Longest time step integrated at once, seconds. */
    maxDtS: 0.1,
  },
  collision: {
    /** Radius of the collision ball, metres. */
    radiusM: 0.42,
    /** Gap the character controller keeps to obstacles, metres. */
    skinM: 0.05,
    /** Distance from the centre to the nose and to the tail, metres. */
    noseM: 0.95,
    /** Height of the nose probes above the ground, metres. */
    probeHeightM: 0.5,
    /** Sideways offset of the outer nose probes, metres. */
    probeSideM: 0.25,
    /** Share of the wanted travel below which a step counts as an impact. */
    impactRatio: 0.75,
    /**
     * Below this cosine between travel and wall normal a contact counts as glancing: the
     * scooter slides along the wall instead of stopping (0.85 = more than 32 deg off square).
     */
    glanceCos: 0.85,
    /** Rate at which a glancing scooter turns parallel to the wall, rad/s. */
    glanceTurnRate: 2.5,
    /**
     * A contact counts as a post or a corner when one side probe sees this much further than
     * the other, metres; the scooter then slips round it at slipAngleRad off its course.
     */
    slipMinM: 0.3,
    slipAngleRad: 0.6,
    /**
     * Highest a surface may lie above the wheels and still carry them, metres: above a kerb
     * and the climb of one long time step, below the parapet of a bridge.
     */
    stepUpM: 0.85,
    /**
     * Deepest a wheel may drop in one step on top of the grade of the ground it rolls over,
     * metres: down a kerb, never off a quay wall into the strip of sea below it.
     */
    stepDownM: 0.6,
    /** Largest gap between the scooter and the ground below it that counts as contact, metres. */
    groundContactM: 0.1,
  },
  rider: {
    /** Largest distance between figure and scooter for mounting, metres. */
    mountRadiusM: 2.5,
    /** Distance of the dismount spots from the scooter centre, metres. */
    dismountSideM: 1.05,
    /** Height of the hip joint of a rigged figure above the seat surface, metres. */
    hipAboveSeatM: 0.2,
    /** Offset of a rigged figure behind the seat point, metres, and its forward lean, radians. */
    seatBackM: 0.1,
    seatLeanRad: 0.2,
    /** Vertical scale of the placeholder figure while seated. */
    seatedScaleY: 0.5,
    /** Free height difference a dismount spot may have to the scooter, metres. */
    dismountStepM: 1.5,
    /** Fastest speed at which the rider gets off; above it the scooter brakes first, m/s. */
    dismountMaxSpeedMps: 2,
    /** Seconds a scooter pushes against an obstacle before the HUD suggests backing out. */
    stuckHintS: 1.5,
    /** Height of the ankle joint above the footboard, metres. */
    ankleHeightM: 0.1,
    /** Offset of the wrist joint from the middle of a grip: up and towards the rider, metres. */
    wristAboveGripM: 0.05,
    wristBehindGripM: 0.06,
  },
  park: {
    /** Lean on the stand, radians; positive leans to the right of the rider. */
    leanRad: -0.13,
    /** Steering angle on the stand, radians. */
    steerRad: -0.35,
    /** Minimum distance between the arrival player and their scooter, metres. */
    spawnMinM: 2,
    /** Covers the parked body from its centre in every direction, metres. */
    clearanceM: 1.25,
    /** Numbers of the locations that get a parked scooter. */
    locationNrs: [4, 7],
    /** Distance kept to the light pillar of a location, metres. */
    markerClearM: 4,
    /** Search radius for a road near a location, metres. */
    roadRadiusM: 150,
  },
  camera: {
    /** Extra orbit distance while riding, metres, plus metres per m/s. */
    distanceM: 2.2,
    distancePerMps: 0.09,
    /** Change of the look-at height while riding, metres. */
    targetHeightM: -0.35,
    /** Change of the camera elevation while riding, radians. */
    pitchRad: -0.07,
    /** Widening of the field of view per m/s, degrees, and its limit. */
    fovPerMps: 0.4,
    fovMaxDeg: 8,
    /** Rate at which the camera swings behind the scooter, 1/s. */
    followRate: 2.6,
    /** Pause of the swing after a manual look, seconds. */
    lookPauseS: 1.5,
    /** Rate at which the camera settings blend, 1/s. */
    blendRate: 3,
    /** Rate at which the view moves over when getting on or off, 1/s. */
    handoverRate: 9,
  },
  decal: {
    textureSize: 512,
    /** Diameter of the logo on the side panels and on the leg shield, metres. */
    sideLogoM: 0.19,
    frontLogoM: 0.14,
    /** Height of the middle of the front and of the rear logo above the ground, metres. */
    frontLogoHeightM: 0.805,
    rearLogoHeightM: 0.66,
    /** Diameter of the logo on the tail, metres. */
    rearLogoM: 0.105,
    plateWidthM: 0.2,
    plateHeightM: 0.13,
    /** Depth of the projection box, metres. */
    depthM: 0.08,
    /** Smallest cosine between a decal triangle and the viewing side; drops back faces. */
    minFacing: 0.15,
  },
  /** Height the model is drawn above the computed ground, so tyres do not sink in, metres. */
  groundClearanceM: 0.02,
  /** Margin added to the road half width when testing for road, metres. */
  roadMarginM: 1.2,
} as const;

/** Key that unhitches or hitches the trailer (H belongs to the HUD help). */
export const TRAILER_KEY = 'KeyG';
/** How hints name TRAILER_KEY. */
export const TRAILER_KEY_LABEL = 'G';

/**
 * Light rideables for the old town (CLAUDE.md: skateboard or kick scooter, good in a group):
 * faster than sprinting, slower than the scooter. Models in assets/models/monte-mercado/;
 * the props layer parks one of each at the cowork and the flat. The kick rides as KICK (the
 * Monday Walk's rental); the skateboard is not wired yet.
 */
export const RIDEABLES = {
  kickScooter: {
    model: 'kick_scooter',
    maxSpeedMps: 10,
    accelMps2: 3,
    brakeMps2: 6,
    /** Height of the deck the rider stands on, metres. */
    deckM: 0.1,
  },
  skateboard: {
    model: 'skateboard',
    maxSpeedMps: 11,
    accelMps2: 3.5,
    brakeMps2: 4,
    deckM: 0.13,
  },
} as const;

/** A config with its literal numbers widened, so a second kind can hold other values. */
type Widen<T> = T extends number
  ? number
  : T extends string
    ? string
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : { readonly [K in keyof T]: Widen<T[K]> };

/** What the dynamics and a scooter body read of a kind: SCOOTER or KICK. */
export type VehicleTuning = Widen<
  Pick<typeof SCOOTER, 'wheelbaseM' | 'groundClearanceM' | 'drive' | 'collision' | 'park'>
>;

/** How a figure stands on a kick: the deck, the feet along it and the lean into the bar. */
export interface KickStance {
  /** Height of the deck above the ground, metres. */
  readonly deckM: number;
  /** The front foot ahead of the deck's middle, the rear foot behind it, metres. */
  readonly footFrontM: number;
  readonly footRearM: number;
  /** The feet this far apart sideways, metres. */
  readonly footSideM: number;
  /** Lean forward into the bar, radians. */
  readonly leanRad: number;
  /** The figure sways into a turn by this much of the kick's lean. */
  readonly leanShare: number;
}

/**
 * The rental kick e-scooter of the Monday Walk (TECH-WALK section 3): RIDEABLES.kickScooter's
 * 10 m/s and accelerations, no boost, and the same top speed up the Passeio's 20 % ramps (the
 * motor holds it: no slope pull) and on footways. 100 s for the 997 m route.
 */
export const KICK = {
  wheelbaseM: 0.78,
  groundClearanceM: 0.02,
  drive: {
    ...SCOOTER.drive,
    maxSpeedMps: RIDEABLES.kickScooter.maxSpeedMps,
    boostSpeedMps: RIDEABLES.kickScooter.maxSpeedMps,
    reverseSpeedMps: 1.5,
    accelMps2: RIDEABLES.kickScooter.accelMps2,
    boostAccelFactor: 1,
    brakeMps2: RIDEABLES.kickScooter.brakeMps2,
    slopeGain: 0,
    offRoadSpeedFactor: 1,
    offRoadRollFactor: 1,
    steerMaxRad: 0.7,
    leanGain: 0.5,
    leanMaxRad: 0.35,
  },
  collision: { ...SCOOTER.collision, radiusM: 0.3, noseM: 0.55 },
  park: { ...SCOOTER.park, leanRad: -0.06, steerRad: -0.25 },
  stance: {
    deckM: RIDEABLES.kickScooter.deckM,
    footFrontM: 0.1,
    footRearM: -0.16,
    // Keep the staggered soles inside the 15 cm deck.
    footSideM: 0.022,
    leanRad: 0.1,
    leanShare: 0.6,
  },
} as const satisfies VehicleTuning & { stance: KickStance };
