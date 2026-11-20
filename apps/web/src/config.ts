/** Rendering quality tier. */
export type Quality = 'low' | 'medium' | 'high';

/** Per-tier render budget. */
export interface QualitySettings {
  /** Upper bound for the device pixel ratio. */
  pixelRatioMax: number;
  /** Edge length of the sun shadow map in texels. */
  shadowMapSize: number;
  /** Half extent of the sun shadow frustum around the player, metres. */
  shadowRangeM: number;
  /** Render every n-th height node (1 = full resolution). */
  terrainStride: number;
  /** Whether the terrain itself casts shadows. */
  terrainCastsShadow: boolean;
  /** Maximum number of tree instances. */
  maxTrees: number;
  /** Distance at which fog is fully opaque, metres. */
  viewDistanceM: number;
}

/** All tunables of the client in one place. */
export const CONFIG = {
  player: {
    walkSpeedMps: 4,
    sprintSpeedMps: 8,
    heightM: 1.75,
    radiusM: 0.3,
    /** Velocity response rate, 1/s. */
    accelerationRate: 12,
    gravityMps2: 9.81,
    terminalVelocityMps: 50,
    maxSlopeClimbDeg: 50,
    minSlopeSlideDeg: 55,
    stepHeightM: 0.4,
    stepMinWidthM: 0.2,
    snapToGroundM: 0.5,
    /** Gap the character controller keeps to obstacles, metres. */
    skinM: 0.05,
    /** Avatar turn rate towards the walking direction, 1/s. */
    turnRate: 12,
    spawnLocationNr: 2,
    /** Arrive this far south of a location, outside its light pillar, metres. */
    spawnOffsetM: 5,
    /** Search radius for a road to arrive on when the target is blocked, metres. */
    arrivalRoadRadiusM: 150,
  },
  shore: {
    /** Ground below this height above sea level counts as water, metres. */
    minLandHeightM: 0.1,
    /** Walkable margin to the edge of the world, metres. */
    worldEdgeMarginM: 4,
  },
  camera: {
    fovDeg: 50,
    nearM: 0.3,
    farM: 40000,
    distanceInitialM: 7,
    distanceMinM: 1.5,
    distanceMaxM: 60,
    zoomStep: 1.15,
    pitchInitialRad: 0.3,
    pitchMinRad: -0.35,
    pitchMaxRad: 1.45,
    /** Height of the look-at point above the feet, metres. */
    targetHeightM: 1.5,
    rotateRadPerPx: 0.005,
    /** Clearance kept to walls and ground, metres. */
    clearanceM: 0.35,
    /** Rate at which the camera eases back out after an obstruction, 1/s. */
    easeOutRate: 4,
  },
  render: {
    toneMappingExposure: 0.55,
    maxFrameDtS: 0.05,
    skyDomeScaleM: 20000,
    seaSizeM: 80000,
  },
  time: {
    startHours: 10.5,
    /** Solar declination used for the sun path, degrees (late spring). */
    declinationDeg: 15,
  },
  physics: {
    /** Edge length of one building collider tile, metres. */
    buildingTileM: 256,
    /** How far building walls reach below the lowest ground point, metres. */
    foundationM: 1.5,
  },
  roads: {
    /** Maximum spacing between ribbon cross-sections, metres. */
    sampleSpacingM: 3,
    /** Maximum width of one strip across the ribbon, metres. */
    stripWidthM: 3,
    /** Lift above the terrain to avoid z-fighting, metres. */
    liftM: 0.15,
  },
  markers: {
    pillarHeightM: 160,
    pillarRadiusM: 1.2,
    labelHeightM: 16,
  },
  defaultQuality: 'medium' as Quality,
  quality: {
    low: {
      pixelRatioMax: 1,
      shadowMapSize: 1024,
      shadowRangeM: 70,
      terrainStride: 2,
      terrainCastsShadow: false,
      maxTrees: 4000,
      viewDistanceM: 5000,
    },
    medium: {
      pixelRatioMax: 1.5,
      shadowMapSize: 2048,
      shadowRangeM: 100,
      terrainStride: 1,
      terrainCastsShadow: false,
      maxTrees: 20000,
      viewDistanceM: 9000,
    },
    high: {
      pixelRatioMax: 2,
      shadowMapSize: 4096,
      shadowRangeM: 140,
      terrainStride: 1,
      terrainCastsShadow: true,
      maxTrees: 60000,
      viewDistanceM: 14000,
    },
  } satisfies Record<Quality, QualitySettings>,
} as const;

/** Type guard for quality tier names. */
export function isQuality(value: unknown): value is Quality {
  return value === 'low' || value === 'medium' || value === 'high';
}
