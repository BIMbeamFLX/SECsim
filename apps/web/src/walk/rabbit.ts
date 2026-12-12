/**
 * The white rabbit, the Walk's guide (TECH-WALK section 5). It hops along the route at most
 * RABBIT.leadM ahead of the player's best progress, waits and looks back when the player falls
 * behind, holds at a blocking herd and weaves through it once it parts, and darts into the
 * portal about a second ahead of the player. On the stage it can sit by a point. Pure state and
 * one update per frame, no scene access: rabbit.model.ts puts the pose on the model.
 */
import {
  PORTAL_MOUTH_M,
  routeHeading,
  routePoint,
  routeSide,
  SLOW_ZONE,
  WALK_ROUTE,
  type WalkRoute,
  walkWidth,
} from './route';
import { RABBIT_LEAD_M } from './walk';

/** Tunables of the rabbit. */
export const RABBIT = {
  /** Most it runs ahead of the player's best progress, metres. */
  leadM: RABBIT_LEAD_M,
  /** Speed cap, so it never jumps when its spot moves at once, m/s. */
  maxSpeedMps: 14,
  /** Time constant of closing on its spot, seconds. */
  followS: 0.15,
  /** Slower than this it lands and sits, m/s. */
  sitMps: 0.4,
  /** Sitting, it stays put until its spot is this far away, so a creeping player gets hops. */
  startGapM: 0.5,
  /** Hops per second when slow and at running pace. */
  hopsSlow: 2,
  hopsRun: 4,
  /** Running pace: 4 hops a second, 2.5 m a hop, m/s. */
  runMps: 10,
  /** Hop height: base plus this per m/s, metres. */
  hopBaseM: 0.15,
  hopPerMpsM: 0.03,
  /** Nose up at take-off and down at landing on a running hop, radians. */
  pitchRad: 0.35,
  /** Landing squash: height scale and how long it holds, seconds. */
  squash: 0.85,
  squashS: 0.06,
  /** Turn rate while it runs, radians per second. */
  turnRadPerS: 7,
  /** Sitting up and crouching to run take this long, seconds. */
  sitS: 0.25,
  /** Waiting: a hop-turn towards the player every hopTurnEveryS, hopTurnS long, hopTurnM high. */
  hopTurnEveryS: 2,
  hopTurnS: 0.3,
  hopTurnM: 0.1,
  /** Turn rate of a hop-turn, radians per second: half a turn within one. */
  hopTurnRadPerS: 12,
  /** Waiting: a burst of nose twitches, twitchS long every twitchEveryS, at twitchHz. */
  twitchEveryS: 1.3,
  twitchS: 0.4,
  twitchHz: 9,
  /** Weaving through the herd: sideways amplitude and wavelength, metres. */
  weaveM: 0.6,
  weaveWaveM: 2.4,
  /** Gone once its body is this far past the portal's mouth, metres. */
  holeM: 0.6,
  /**
   * The last sharp bend (route.ts SLOW_ZONE): the rabbit runs at most mps there while it is
   * more than passM ahead of the player, so a player who follows it brakes into the bend. One
   * who passes it anyway gets the full pace back behind them.
   */
  slow: { fromM: SLOW_ZONE.fromM, toM: SLOW_ZONE.toM, mps: 4.5, passM: 2 },
  /**
   * On the ride it leads right of the line, metres: Gigi rides ahead on the left
   * (walk/riders.ts RIDER_SLOTS), and from the chase camera 12 m behind it the player's own
   * figure covers about 0.9 m either side of the line, so this keeps it in sight.
   */
  laneM: 1.4,
  /** It keeps this far inside the edge of the way, metres (the riders' edge). */
  laneEdgeM: 0.35,
} as const;

/** Height of a hop at running pace, metres: full pitch from here on. */
const RUN_HOP_M = RABBIT.hopBaseM + RABBIT.hopPerMpsM * RABBIT.runMps;

/** lead: hops along the route; wait: sits on it; perch: sits off it; gone: in the hole. */
export type RabbitMode = 'lead' | 'wait' | 'perch' | 'gone';

/** The rabbit's state; mutated by stepRabbit. */
export interface RabbitState {
  route: WalkRoute;
  mode: RabbitMode;
  /** Its distance along the route, metres. */
  alongM: number;
  /** The player's best progress it has seen, metres. */
  bestM: number;
  /** Speed along the route, m/s; negative while it hops back. */
  speed: number;
  /** Ground position, metres, and heading, radians (0 looks +z). */
  x: number;
  z: number;
  yaw: number;
  /** True in the air; hop is the phase of the current hop, 0 to 1, hopM its height. */
  hopping: boolean;
  hop: number;
  hopM: number;
  /** Seconds left of the landing squash. */
  squashS: number;
  /** 0 crouched to run, 1 sitting up. */
  sit: number;
  /** Seconds it has waited. */
  waitS: number;
  /** The portal's mouth, metres along: past it the rabbit is gone. */
  holeAtM: number;
}

/** What the rabbit needs each frame. */
export interface RabbitInput {
  /** The player's progress along the route, metres. */
  playerM: number;
  /** The player's ground position: the rabbit looks back at it. */
  playerX: number;
  playerZ: number;
  /** Progress is held here (a blocking herd's front); default open. */
  capM?: number;
  /** The player strays: the rabbit comes back to the best progress and waits there. */
  astray?: boolean;
  /** A parted herd stands here, metres along: the rabbit weaves through it. */
  weave?: { fromM: number; toM: number } | null;
  /** Its lane beside the line, metres, positive right of travel; default 0, on the line. */
  laneM?: number;
}

/** The rabbit's pose for one frame (rabbit.model.ts poseRabbit). */
export interface RabbitPose {
  visible: boolean;
  /** Ground position, metres, and heading, radians (0 looks +z). */
  x: number;
  z: number;
  yaw: number;
  /** Height above the ground, metres. */
  lift: number;
  /** Nose up positive, radians. */
  pitch: number;
  /** Height scale: 1, less on landing. */
  squash: number;
  /** Ears: 0 up, 1 laid back. */
  ears: number;
  /** 0 crouched to run, 1 sitting up. */
  sit: number;
  /** Twitch while it waits, -1 to 1 (the model flicks the ears: a nose does not read at 12 m). */
  twitch: number;
}

/** Options of createRabbit. */
export interface RabbitOptions {
  /** Default WALK_ROUTE. */
  route?: WalkRoute;
  /** The player's progress at the start, metres; default 0. */
  playerM?: number;
  /** The portal's mouth, metres along; default PORTAL_MOUTH_M. */
  holeAtM?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Angle a turned towards b by at most maxStep, radians. */
function turnToward(a: number, b: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + clamp(delta, -maxStep, maxStep);
}

/** Height of a hop at a speed, metres. */
export function hopHeight(speedMps: number): number {
  return RABBIT.hopBaseM + RABBIT.hopPerMpsM * Math.abs(speedMps);
}

/** Hops per second at a speed. */
export function hopRate(speedMps: number): number {
  const pace = Math.min(Math.abs(speedMps) / RABBIT.runMps, 1);
  return RABBIT.hopsSlow + (RABBIT.hopsRun - RABBIT.hopsSlow) * pace;
}

/** The rabbit sitting RABBIT.leadM ahead of the player, looking along the route. */
export function createRabbit(options: RabbitOptions = {}): RabbitState {
  const route = options.route ?? WALK_ROUTE;
  const playerM = clamp(options.playerM ?? 0, 0, route.length);
  const alongM = Math.min(playerM + RABBIT.leadM, route.length);
  const at = routePoint(alongM, route);
  return {
    route,
    mode: 'wait',
    alongM,
    bestM: playerM,
    speed: 0,
    x: at.x,
    z: at.z,
    yaw: routeHeading(alongM, route),
    hopping: false,
    hop: 0,
    hopM: 0,
    squashS: 0,
    sit: 1,
    waitS: 0,
    holeAtM: options.holeAtM ?? PORTAL_MOUTH_M,
  };
}

/** The rabbit's lane on the ride at alongM, metres right of the line, narrowed by the way. */
export function rabbitLane(alongM: number): number {
  return Math.min(RABBIT.laneM, Math.max(walkWidth(alongM) / 2 - RABBIT.laneEdgeM, 0));
}

/** Sideways offset while it weaves through a parted herd, metres. */
function weaveSide(alongM: number, weave: RabbitInput['weave']): number {
  if (!weave || alongM <= weave.fromM || alongM >= weave.toM) return 0;
  const into = alongM - weave.fromM;
  const envelope = Math.sin((Math.PI * into) / (weave.toM - weave.fromM));
  return RABBIT.weaveM * envelope * Math.sin((2 * Math.PI * into) / RABBIT.weaveWaveM);
}

/** Phase of the hop-turn while waiting, 0 to 1, or -1 between hop-turns. */
function hopTurnPhase(waitS: number): number {
  const k = waitS % RABBIT.hopTurnEveryS;
  return k < RABBIT.hopTurnS ? k / RABBIT.hopTurnS : -1;
}

/** Advance the hop by one frame; a landing squashes, and a slow rabbit stays down. */
function hopAlong(s: RabbitState, dt: number, running: boolean): void {
  if (!s.hopping) {
    s.hopping = true;
    s.hop = 0;
    s.hopM = hopHeight(s.speed);
  }
  s.hop += hopRate(s.speed) * dt;
  if (s.hop < 1) return;
  s.squashS = RABBIT.squashS;
  if (running) {
    s.hop -= Math.floor(s.hop);
    s.hopM = hopHeight(s.speed);
  } else {
    s.hop = 0;
    s.hopping = false;
  }
}

/** Sit and watch the player; hop-turn towards them every RABBIT.hopTurnEveryS. */
function waitInPlace(s: RabbitState, dt: number, toPlayer: number): void {
  s.hopping = false;
  s.hop = 0;
  if (hopTurnPhase(s.waitS) >= 0) s.yaw = turnToward(s.yaw, toPlayer, RABBIT.hopTurnRadPerS * dt);
  s.waitS += dt;
  s.sit = Math.min(s.sit + dt / RABBIT.sitS, 1);
}

/** The pose of the current state. */
export function rabbitPose(s: RabbitState): RabbitPose {
  let lift = 0;
  let pitch = 0;
  let sit = s.sit;
  let twitch = 0;
  if (s.hopping) {
    lift = 4 * s.hopM * s.hop * (1 - s.hop);
    pitch = RABBIT.pitchRad * Math.min(s.hopM / RUN_HOP_M, 1) * (1 - 2 * s.hop);
  } else if (s.mode === 'wait' || s.mode === 'perch') {
    const u = hopTurnPhase(s.waitS);
    if (u >= 0) {
      lift = 4 * RABBIT.hopTurnM * u * (1 - u);
      sit *= 1 - Math.sin(Math.PI * u);
    } else {
      const k = s.waitS % RABBIT.twitchEveryS;
      twitch = k < RABBIT.twitchS ? Math.sin(2 * Math.PI * RABBIT.twitchHz * k) : 0;
    }
  }
  return {
    visible: s.mode !== 'gone',
    x: s.x,
    z: s.z,
    yaw: s.yaw,
    lift,
    pitch,
    squash: s.squashS > 0 ? RABBIT.squash : 1,
    ears: s.mode === 'lead' ? Math.min(Math.abs(s.speed) / RABBIT.runMps, 1) : 0,
    sit,
    twitch,
  };
}

/** Advance the rabbit by one frame and return its pose. */
export function stepRabbit(s: RabbitState, dt: number, input: RabbitInput): RabbitPose {
  s.squashS = Math.max(s.squashS - dt, 0);
  if (s.mode === 'gone') return rabbitPose(s);
  const toPlayer = Math.atan2(input.playerX - s.x, input.playerZ - s.z);
  if (s.mode === 'perch') {
    waitInPlace(s, dt, toPlayer);
    return rabbitPose(s);
  }

  // Its spot: the lead ahead of the best progress, or the best progress for a stray player.
  const capM = Math.min(input.capM ?? s.route.length, s.route.length);
  s.bestM = Math.max(s.bestM, Math.min(input.playerM, capM));
  const target = clamp(input.astray ? s.bestM : s.bestM + RABBIT.leadM, 0, capM);
  // Close on it without overshoot and never faster than the cap, so the lead holds.
  const eased = target + (s.alongM - target) * Math.exp(-dt / RABBIT.followS);
  const { slow } = RABBIT;
  const braking =
    s.alongM >= slow.fromM && s.alongM < slow.toM && s.alongM - input.playerM > slow.passM;
  const reach = (braking ? slow.mps : RABBIT.maxSpeedMps) * dt;
  const settled = s.mode === 'wait' && Math.abs(target - s.alongM) < RABBIT.startGapM;
  const step = settled ? 0 : clamp(eased - s.alongM, -reach, reach);
  s.alongM += step;
  s.speed = dt > 0 ? step / dt : 0;
  if (s.alongM >= s.holeAtM + RABBIT.holeM) {
    s.mode = 'gone';
    return rabbitPose(s);
  }

  const side = (input.laneM ?? 0) + weaveSide(s.alongM, input.weave);
  const at = routeSide(s.alongM, side, s.route);
  const moved = Math.hypot(at.x - s.x, at.z - s.z) > 1e-4;
  const heading = moved ? Math.atan2(at.x - s.x, at.z - s.z) : s.yaw;
  s.x = at.x;
  s.z = at.z;
  const running = Math.abs(s.speed) >= RABBIT.sitMps;
  if (running || s.hopping) {
    s.mode = 'lead';
    s.waitS = 0;
    hopAlong(s, dt, running);
    s.yaw = turnToward(s.yaw, heading, RABBIT.turnRadPerS * dt);
    s.sit = Math.max(s.sit - dt / RABBIT.sitS, 0);
  } else {
    s.mode = 'wait';
    waitInPlace(s, dt, toPlayer);
  }
  return rabbitPose(s);
}

/**
 * Sit at a point off the route (by Zé's grill on the stage), facing yaw until its first
 * hop-turn towards the player.
 */
export function perchRabbit(s: RabbitState, x: number, z: number, yaw: number): void {
  s.mode = 'perch';
  s.x = x;
  s.z = z;
  s.yaw = yaw;
  s.speed = 0;
  s.hopping = false;
  s.hop = 0;
  // Past the opening hop-turn of a wait: it keeps the given facing for now.
  s.waitS = RABBIT.hopTurnS;
}

/** Take the rabbit out of the picture. */
export function hideRabbit(s: RabbitState): void {
  s.mode = 'gone';
}
