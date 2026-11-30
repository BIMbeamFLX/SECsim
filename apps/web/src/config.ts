/** Rendering quality tier. */
export type Quality = 'low' | 'medium' | 'high';

/** Names of all world layers in their fixed init and update order. */
export const LAYER_NAMES = [
  'sky',
  'terrain',
  'backdrop',
  'sea',
  'harbour',
  'buildings',
  'landmarks',
  'roads',
  'vegetation',
  'props',
  'crowd',
  'traffic',
  'markers',
] as const;

/** Name of a world layer. */
export type LayerName = (typeof LAYER_NAMES)[number];

/** Camera distances at which chunked content steps down in detail, metres. */
export interface LodDistances {
  /** Full detail inside this radius. */
  nearM: number;
  /** Simplified geometry up to this radius. */
  midM: number;
  /** Coarsest stand-ins up to this radius; small objects are dropped beyond it. */
  farM: number;
}

/** Per-tier render budget. */
export interface QualitySettings {
  /** Upper bound for the device pixel ratio. */
  pixelRatioMax: number;
  /** Radius around the focus in which small things cast shadows, metres. */
  shadowRangeM: number;
  /** Finest node stride of the terrain LOD (1 = full resolution). */
  terrainStride: number;
  /** Whether the terrain itself casts shadows. */
  terrainCastsShadow: boolean;
  /** Edge length of generated textures, texels (power of two). */
  textureSize: number;
  /** Anisotropic filtering, capped by the GPU. */
  anisotropy: number;
  /** Detail steps for chunked content. */
  lod: LodDistances;
  /** Triangles in view for the whole frame, main pass. */
  maxTriangles: number;
  /** Draw calls for the whole frame, main pass. */
  maxDrawCalls: number;
  /**
   * Share of maxTriangles each layer may put in view at once; the only budget source. Terrain,
   * vegetation and backdrop scale their detail to it, the other layers are sized to stay below.
   */
  layerTriangles: Record<LayerName, number>;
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
    /**
     * Rubble of a breakwater or groyne lower than this above sea level counts as water,
     * metres: below it the figure would stand waist-deep in the drawn sea.
     */
    rubbleMinHeightM: 0.5,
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
    /** Scene roots without colliders that can shorten the camera orbit. */
    softOccluderRoots: ['vegetation', 'harbour', 'props', 'crowd', 'traffic'],
    /** Spread of the occlusion probe rays around the camera position, metres. */
    softProbeRadiusM: 0.6,
    /** Seconds before checking foliage again when the orbit barely moves. */
    softProbeIntervalS: 0.1,
    /** Meshes with more triangles are tested by their bounding box only. */
    softMaxTriangles: 20000,
    /** Occluders wider than this are ignored (merged batches, impostors), metres. */
    softMaxSizeM: 80,
    /** Minimum orbit distance when foliage crowds the player, metres. */
    softKeepM: 1.4,
    /** Camera clearance before a soft occluder, metres. */
    softMarginM: 0.5,
  },
  render: {
    toneMappingExposure: 0.55,
    /**
     * Most pixels an integrated GPU shades per frame before the render scale; caps the device
     * pixel ratio below the tier's own limit (1334 x 1000 CSS pixels fit at ratio 1).
     */
    integratedMaxPixels: 1400000,
    /** Render scale the automatic quality starts from on an integrated GPU. */
    integratedStartScale: 0.75,
    maxFrameDtS: 0.05,
    skyDomeScaleM: 20000,
    seaSizeM: 80000,
  },
  time: {
    /** Solar time at start, hours: 16:30 on the clock in Funchal in summer time. */
    startHours: 14.4,
    /** Solar declination used for the sun path, degrees (28 May). */
    declinationDeg: 21.4,
  },
  world: {
    /** Seed all procedural content derives from; change it to get a different world. */
    seed: 'funchal-1',
    /** Edge length of one render chunk, metres. */
    chunkSizeM: 256,
    /** Folder with optional PBR texture files, relative to the app base. */
    textureDir: 'assets/textures/',
  },
  weather: {
    /** Direction the wind blows from, degrees clockwise from north (north-east trade wind). */
    windFromDeg: 40,
    windSpeedMps: 5,
    /** Sky fraction covered by clouds, 0..1. */
    cloudCover: 0.25,
    /** Atmospheric haze, 0 (crisp) .. 1 (milky). */
    haze: 0.3,
  },
  photo: {
    /** Largest orbit distance __secsim.setView accepts, metres. */
    viewDistanceMaxM: 4000,
    fovMinDeg: 5,
    fovMaxDeg: 120,
  },
  physics: {
    /** Edge length of one building collider tile, metres. */
    buildingTileM: 256,
    /** How far building walls reach below the lowest ground point, metres. */
    foundationM: 1.5,
  },
  markers: {
    /** Passive entrance marker, in metres. Active objectives supply their own beacon size. */
    pillarHeightM: 3.5,
    /** Half width of the pillar's bright core up close, metres. */
    pillarRadiusM: 0.36,
    /** The pillar never gets thinner on screen than this; it gets fainter instead, pixels. */
    pillarMinPx: 2,
    labelHeightM: 16,
    /** Pillar is gone while the camera is closer to its axis than this, metres. */
    pillarHideM: 18,
    /** Pillar is at full strength from this camera distance on, metres. */
    pillarShowM: 45,
    /** Pillar starts to fade out beyond this camera distance, metres. */
    pillarFarM: 72,
    /** Pillar is gone from this camera distance on, metres. */
    pillarGoneM: 420,
    /** Radius of the glowing ring on the ground that marks a location up close, metres. */
    ringRadiusM: 2.5,
    /** Width of that ring, metres. */
    ringWidthM: 0.7,
    /** Height of the ring above the ground, metres. */
    ringLiftM: 0.08,
  },
  defaultQuality: 'medium' as Quality,
  quality: {
    low: {
      pixelRatioMax: 1,
      shadowRangeM: 70,
      terrainStride: 2,
      terrainCastsShadow: false,
      textureSize: 256,
      anisotropy: 4,
      lod: { nearM: 120, midM: 400, farM: 1500 },
      maxTriangles: 871000,
      maxDrawCalls: 300,
      layerTriangles: {
        sky: 1000,
        terrain: 230000,
        backdrop: 40000,
        sea: 14000,
        harbour: 45000,
        buildings: 265000,
        landmarks: 15000,
        roads: 100000,
        vegetation: 130000,
        props: 15000,
        crowd: 6000,
        traffic: 8000,
        markers: 2000,
      },
    },
    medium: {
      pixelRatioMax: 1.5,
      shadowRangeM: 100,
      terrainStride: 1,
      terrainCastsShadow: false,
      textureSize: 512,
      anisotropy: 8,
      lod: { nearM: 200, midM: 700, farM: 3000 },
      maxTriangles: 1945000,
      maxDrawCalls: 600,
      layerTriangles: {
        sky: 2000,
        terrain: 450000,
        backdrop: 120000,
        sea: 40000,
        harbour: 100000,
        buildings: 370000,
        landmarks: 30000,
        roads: 250000,
        vegetation: 470000,
        props: 50000,
        crowd: 25000,
        traffic: 35000,
        markers: 3000,
      },
    },
    high: {
      pixelRatioMax: 2,
      shadowRangeM: 140,
      terrainStride: 1,
      terrainCastsShadow: true,
      textureSize: 1024,
      anisotropy: 16,
      lod: { nearM: 350, midM: 1200, farM: 6000 },
      maxTriangles: 4278000,
      maxDrawCalls: 1200,
      layerTriangles: {
        sky: 4000,
        terrain: 880000,
        backdrop: 300000,
        sea: 90000,
        harbour: 150000,
        buildings: 940000,
        landmarks: 60000,
        roads: 450000,
        vegetation: 1100000,
        props: 150000,
        crowd: 60000,
        traffic: 90000,
        markers: 4000,
      },
    },
  } satisfies Record<Quality, QualitySettings>,
} as const;

/** Type guard for layer names. */
export function isLayerName(value: unknown): value is LayerName {
  return typeof value === 'string' && (LAYER_NAMES as readonly string[]).includes(value);
}

/** Type guard for quality tier names. */
export function isQuality(value: unknown): value is Quality {
  return value === 'low' || value === 'medium' || value === 'high';
}
