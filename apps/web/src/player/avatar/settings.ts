import { CONFIG } from '../../config';

/** Tunables of animated characters; speeds and body height come from CONFIG.player. */
export const AVATAR = {
  heightM: CONFIG.player.heightM,
  walkSpeedMps: CONFIG.player.walkSpeedMps,
  sprintSpeedMps: CONFIG.player.sprintSpeedMps,
  /** Below this speed the figure stands, m/s. */
  idleSpeedMps: 0.15,
  /** Beyond this camera distance the figure is not drawn (about 6 px tall), metres. */
  cullDistanceM: 250,
  /**
   * A figure shorter than belowPx on screen draws a level reduced at load time to `ratio` of
   * its triangles, at most `error` of its height off; meshes under minTriangles stay as they
   * are. belowPx is per quality tier: on a 1300 px high canvas a figure of 1.8 m is 110 px
   * tall at 23 m, 90 px at 28 m and 45 px at 56 m, so on high every figure within 50 m of the
   * camera keeps its full mesh.
   */
  simple: {
    belowPx: { low: 110, medium: 90, high: 45 },
    ratio: 0.25,
    error: 0.02,
    minTriangles: 1500,
  },
  /** Across the harbour a figure under 20 pixels tall keeps its rig, colours and silhouette. */
  distant: { belowPx: 20, ratio: 0.25, error: 0.05, permissive: true },
  /**
   * What picks the clip for a speed. 'natural': the measured ground speed of the clips, so a
   * 4 m/s "walk" is shown as the jog it is. 'config': walk clip at walkSpeedMps, run clip at
   * sprintSpeedMps, whatever playback rate that takes.
   */
  blendBy: 'natural' as 'natural' | 'config',
  /** 'config' only: share of the walk speed at which the walk clip has replaced idle. */
  walkFullFraction: 0.4,
  /** Rate at which clip weights follow their targets, 1/s. */
  blendRate: 10,
  /** Limits of the playback rate relative to the natural speed of the clips. */
  rateMin: 0.4,
  rateMax: 3.5,
  /** Poses sampled per clip to measure its natural ground speed. */
  gaitSamples: 48,
  /** Natural clip speeds assumed when the feet cannot be found, m/s. */
  fallbackWalkMps: 1.5,
  fallbackRunMps: 4,
  /** Seated pose: rotations about the left-right axis, degrees; negative lifts forwards. */
  ride: {
    thighDeg: -86,
    shinDeg: -22,
    /** Counters the forward lean a vehicle gives the seated figure, so the soles lie flat. */
    footDeg: -10,
    spineDeg: 6,
    upperArmDeg: -48,
    foreArmDeg: -78,
  },
} as const;
