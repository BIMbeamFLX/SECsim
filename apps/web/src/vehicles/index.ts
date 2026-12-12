/** The scooters of the world: where they stand, who rides, camera and HUD hints. */
import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
  type Scene,
} from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import type { Avatar } from '../player/avatar';
import type { PlayerController, PlayerState } from '../player/controller';
import { nearestWalkable, type BlockedTest } from '../player/shore';
import type { Rng } from '../util/random';
import type { Road, WorldLocation } from '../world/format';
import { heightAt, isInside, isWalkable, type HeightGrid } from '../world/heightfield';
import { POST_GROUP_BIT } from '../world/layers/props/posts';
import { KICK, SCOOTER, TRAILER_KEY, TRAILER_KEY_LABEL } from './config';
import { createKickModel, KICK_ZONE, type KickRental, provideKickRental } from './kick';
import type { ScooterEnv, ScooterInput, ScooterState } from './dynamics';
import { loadScooterModel, SCOOTER_NODES } from './model';
import { createRoofHop, HOP } from './roofHop';
import { installRoofRamp } from './roofRamp';
import { createRiderRig } from './rider';
import { createRiderMotion } from './riderMotion';
import { createRoadIndex, type RoadIndex } from './roadIndex';
import { createScooter, type Scooter } from './scooter';
import {
  blockDepth,
  followHitch,
  hitchPoint,
  pullToHitch,
  restingTow,
  settleLeastBlocked,
  straightBehind,
  TRAILER,
  tonguePoint,
  trailerBox,
  trailerCorners,
  type TowPose,
  type TrailerState,
  wrapAngle as wrapTrailerAngle,
} from './trailer';

/** Camera adjustments the vehicles ask for; all zero on foot. */
export interface CameraBias {
  /** Added to the orbit distance, metres. */
  distanceM: number;
  /** Added to the height of the look-at point, metres. */
  targetHeightM: number;
  /** Added to the camera elevation, radians. */
  pitchRad: number;
  /** Added to the field of view, degrees. */
  fovDeg: number;
}

/** The part of the camera rig the vehicles steer. */
export interface CameraHandle {
  yaw: number;
  bias: CameraBias;
}

/** Scooter state reported by the debug API. */
export interface ScooterDebugState {
  x: number;
  y: number;
  z: number;
  /** Signed speed along the heading, m/s. */
  speed: number;
  /** Radians; 0 looks towards +z, PI / 2 towards +x. */
  heading: number;
  mounted: boolean;
  onGround: boolean;
  steer: number;
  lean: number;
  pitch: number;
  /** Whether the spot under the scooter counts as road. */
  onRoad: boolean;
  /** "gltf", or "fallback" if the model file could not be loaded. */
  model: 'gltf' | 'fallback';
  /** Number of decals on the model (three logos and the plate). */
  decals: number;
  /** Positions of all scooters. */
  fleet: { x: number; z: number; heading: number }[];
}

/** window.__secsim.scooter */
export interface ScooterDebugApi {
  /** Get on the nearest scooter, whatever the distance. */
  mount(): boolean;
  dismount(): boolean;
  /** The ridden scooter, otherwise the one nearest to the figure. */
  getState(): ScooterDebugState;
  /** Move that scooter to the free point nearest to (x, z), facing heading if given. */
  teleportTo(x: number, z: number, heading?: number): boolean;
  /** Hold these controls instead of the keyboard while riding; null releases them. */
  drive(input: Partial<ScooterInput> | null): void;
  /** The trailer: axle pose, whether it is hitched and the bend to the scooter, or null. */
  trailer?(): TrailerDebugState | null;
  /** Unhitch or hitch the trailer like the key does; false if nothing happened. */
  toggleTrailer?(): boolean;
}

/** Trailer state reported by the debug API. */
export interface TrailerDebugState extends TrailerState {
  hitched: boolean;
  /** Angle between drawbar and scooter heading while hitched, radians; 0 when unhitched. */
  bendRad: number;
  /** Whether the collision box overlaps a wall or building right now. */
  blocked: boolean;
  /** 0 when free; how many shrink steps the box needs to be free (see blockDepth). */
  depth: number;
  /** True while the trailer is pulled softly onto the hitch after hitching up. */
  pulling: boolean;
  /** Whether the unhitched trailer stands as a solid body in the world. */
  solid: boolean;
}

/** Tow pose of the vehicles: the scooter, or the resting tongue of an unhitched trailer. */
export interface VehicleTowPose extends TowPose {
  /** Speed of the towing scooter, m/s; 0 while unhitched. */
  speed: number;
  trailer: TrailerState;
  hitched: boolean;
}

/** The figure that rides: any avatar; a rigged one also offers a seated pose. */
export interface RiderAvatar extends Avatar {
  /** Standing, seated or standing on a kick's deck (soles on y = 0 of the object). */
  setPose?(stance: 'stand' | 'ride' | 'kick', immediate?: boolean): void;
  info?(): { loaded: boolean; rideHipHeightM: number };
}

/** The hint on a stalled climb; the kick has no boost to offer. */
export function stallHint(kick: boolean): string {
  return kick ? 'Too steep for a kick? S: roll back' : 'Too steep? Shift: boost · S: roll back';
}

/** What the HUD shows for the vehicles. */
export interface VehicleHud {
  /** Hint such as "E: ride scooter", or null. */
  prompt: string | null;
  /** Speed while riding, km/h, otherwise null. */
  kmh: number | null;
}

/** All scooters plus mounting, driving and camera behaviour. */
export interface Vehicles {
  readonly riding: boolean;
  readonly debug: ScooterDebugApi;
  /** The rental kick of the Monday Walk, also registered for week 1 (vehicles/kick.ts). */
  readonly kick: KickRental;
  /** Pose for navigation, interactions and framing; null on foot. */
  riderPose(): Omit<PlayerState, 'onGround'> | null;
  /** Current pose with a ground contact check for animation and debug reads. */
  riderState(): PlayerState | null;
  /**
   * Get on the scooter in reach, or off the ridden one; a fast scooter brakes first and the
   * rider gets off once it is slow. False if nothing happened.
   */
  toggle(): boolean;
  /** Pull off the street with the trailer for the scripted arrival, then get off. */
  parkAtArrival(): void;
  /** Move the ridden scooter and its rider near (x, z); false on foot or without a free spot. */
  teleportRider(x: number, z: number, heading?: number): boolean;
  /** Seat the player on a scooter at (x, z) facing heading; mounts the nearest one first. */
  placeRider(x: number, z: number, heading: number): boolean;
  /**
   * Pose of the scooter the trailer hangs on, with the trailer pose the vehicles computed;
   * while unhitched a pose whose hitch sits on the resting tongue (hitched false, speed 0).
   * Null before placeRider brought a trailer into the game.
   */
  towPose(): VehicleTowPose | null;
  /** Unhitch the trailer, or hitch it to the scooter in reach; false if nothing happened. */
  toggleTrailer(): boolean;
  /** Horizontal distance from the walking figure to the nearest scooter, metres. */
  nearestScooterM(): number;
  /**
   * Where cargo rides (the week 1 heist's box and coffee bag): the rear rack of the scooter
   * nearest to (x, z) within maxM, or the box of the trailer it tows; null if none is in reach.
   * The same scooter always gives the same object, which moves and leans with it.
   */
  cargoAnchor(x: number, z: number, maxM: number): Object3D | null;
  /**
   * Park the player's own scooter on the free spot nearest to (x, z), facing heading if given,
   * clear of the other scooters: the one the trailer hangs on, else the fleet scooter the player
   * last got off, else the one from the airport. Its trailer and its cargo come along; the
   * scooters at the locations stay. False while riding or without a free spot.
   */
  parkOwn(x: number, z: number, heading?: number): boolean;
  /** Let the trailer key act, or ignore it while a cinematic or a minigame runs. */
  setKeysEnabled(enabled: boolean): void;
  /** Offset the camera adds to its subject while the view moves over after getting on or off. */
  viewOffset(): { x: number; y: number; z: number };
  /** Drive the ridden scooter. Call before physics.step(). */
  drive(dt: number, input: ScooterInput): void;
  /** Animate the scooters and steer the camera. */
  update(dt: number, camera: CameraHandle, lookActive: boolean): void;
  hud(): VehicleHud;
  dispose(): void;
}

/** What createVehicles needs from the game. */
export interface VehiclesOptions {
  scene: Scene;
  physics: PhysicsWorld;
  grid: HeightGrid;
  roads: readonly Road[];
  locations: readonly WorldLocation[];
  player: PlayerController;
  avatar: RiderAvatar;
  /** Building interiors and similar spots nobody may stand on. */
  isBlocked: BlockedTest;
  /** URL of the scooter model. */
  modelUrl: string;
  /** Listen for the trailer key (H) on window; default true when a window exists. */
  trailerKey?: boolean;
  /** Where the figure starts. */
  spawn: { x: number; z: number };
  /** Install the optional Beco da Levada ramp only in the bay with its tiled house. */
  roofHop?: boolean;
  /** Authored parking bay at the arrival landmark. */
  arrivalParking?: Spot;
  rng: Rng;
}

interface Spot {
  x: number;
  z: number;
  heading: number;
}

const UP = new Vector3(0, 1, 0);
/** Hint next to a loose trailer when the scooter faces it instead of backing up to it. */
const BACK_UP_HINT = 'Back up to the trailer to hitch it';

/** Capsule between two points, for the limbs of the seated placeholder figure. */
function limb(from: Vector3, to: Vector3, radius: number, material: MeshStandardMaterial): Mesh {
  const length = from.distanceTo(to);
  const mesh = new Mesh(new CapsuleGeometry(radius, length, 4, 10), material);
  mesh.position.copy(from).lerp(to, 0.5);
  mesh.quaternion.copy(
    new Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Legs and arms of the seated figure in the vehicle frame, around the seat point. */
function createRiderLimbs(): { group: Group; dispose(): void } {
  const group = new Group();
  group.name = 'rider-limbs';
  const legs = new MeshStandardMaterial({ color: 0x27364f, roughness: 0.85 });
  const arms = new MeshStandardMaterial({ color: 0xf7931a, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const hip = new Vector3(side * 0.13, 0.1, 0.02);
    const knee = new Vector3(side * 0.19, 0.08, 0.4);
    const foot = new Vector3(side * 0.16, -0.36, 0.42);
    const toe = new Vector3(side * 0.17, -0.38, 0.6);
    const shoulder = new Vector3(side * 0.21, 0.56, 0.03);
    const elbow = new Vector3(side * 0.3, 0.34, 0.22);
    const hand = new Vector3(side * 0.3, 0.27, 0.5);
    group.add(
      limb(hip, knee, 0.085, legs),
      limb(knee, foot, 0.07, legs),
      limb(foot, toe, 0.055, legs),
      limb(shoulder, elbow, 0.055, arms),
      limb(elbow, hand, 0.05, arms),
    );
  }
  return {
    group,
    dispose(): void {
      group.removeFromParent();
      for (const child of group.children) (child as Mesh).geometry.dispose();
      legs.dispose();
      arms.dispose();
    },
  };
}

function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  return angle - turn * Math.floor((angle + Math.PI) / turn);
}

/** Load the model, park the scooters and return the system. */
export async function createVehicles(options: VehiclesOptions): Promise<Vehicles> {
  const { scene, physics, grid, player, avatar, isBlocked } = options;
  const roads: RoadIndex = createRoadIndex(options.roads);
  /** Ground for the wheels: terrain, decks and piers, no stairs, at most a kerb above yHint. */
  const groundAt = (x: number, z: number, yHint?: number): number =>
    physics.groundBelow(x, z, yHint, { reachM: SCOOTER.collision.stepUpM, stairs: false });
  /**
   * Land, or a deck or pier over the water: the highest one, or the one below yHint. Low
   * rubble is sea, as for the figure on foot (CONFIG.shore.rubbleMinHeightM).
   */
  const canStand = (x: number, z: number, yHint?: number): boolean =>
    isWalkable(grid, x, z) ||
    (isInside(grid, x, z, CONFIG.shore.worldEdgeMarginM) &&
      physics.onStructure(x, z, yHint, { reachM: SCOOTER.collision.stepUpM, stairs: false }) &&
      groundAt(x, z, yHint) >= grid.seaLevel + CONFIG.shore.rubbleMinHeightM);
  const env: ScooterEnv = {
    heightAt: groundAt,
    isWalkable: canStand,
    isRoad: (x, z) => roads.isRoad(x, z, SCOOTER.roadMarginM),
  };
  const terrain = (x: number, z: number) => heightAt(grid, x, z);
  const hop = options.roofHop ? createRoofHop(terrain, () => {
    for (let x = HOP.landX + 2; x >= HOP.landX - 4; x -= 1) {
      if (!isFree(x, HOP.z) || physics.blockedAt(x, groundAt(x, HOP.z) + 0.6, HOP.z, 0.8)) {
        return false;
      }
    }
    return fleet.every(s => Math.hypot(s.state.x - HOP.landX, s.state.z - HOP.z) > 3);
  }) : null;
  const model = await loadScooterModel(options.modelUrl);
  let notice: string | null = null;
  let noticeS = 0;
  if (model.fallback) {
    notice = `Scooter model not loaded (${model.error ?? 'unknown error'}): using a box`;
    noticeS = 12;
    console.warn(notice);
  }

  /** Whether a scooter fits at (x, z): free ground under both wheels and beside it. */
  function isFree(x: number, z: number): boolean {
    const reach = SCOOTER.wheelbaseM / 2;
    for (const [dx, dz] of [
      [0, 0],
      [reach, 0],
      [-reach, 0],
      [0, reach],
      [0, -reach],
    ]) {
      if (!canStand(x + dx, z + dz) || isBlocked(x + dx, z + dz)) return false;
    }
    return true;
  }

  function roadHeading(x: number, z: number): number {
    return roads.nearest(x, z, 30)?.heading ?? options.rng.range(-Math.PI, Math.PI);
  }

  /** Keep the entire parked scooter clear of every street, including adjoining lanes. */
  function parkingSpot(x: number, z: number, markerClearM: number): Spot | null {
    const point = nearestWalkable(grid, x, z, SCOOTER.park.roadRadiusM, (px, pz) =>
      Math.hypot(px - x, pz - z) < markerClearM ||
      roads.isRoad(px, pz, SCOOTER.park.clearanceM) || !isFree(px, pz));
    return point && { ...point, heading: roadHeading(point.x, point.z) };
  }

  const bay = options.arrivalParking;
  const first = bay && isFree(bay.x, bay.z) && !roads.isRoad(bay.x, bay.z, SCOOTER.park.clearanceM)
    ? bay : parkingSpot(options.spawn.x, options.spawn.z, SCOOTER.park.spawnMinM);
  if (!first) throw new Error('No accessible scooter parking near the arrival point');
  const spots = [first];
  for (const nr of SCOOTER.park.locationNrs) {
    const location = options.locations.find((candidate) => candidate.nr === nr);
    if (!location) continue;
    const spot = parkingSpot(location.x, location.z, SCOOTER.park.markerClearM);
    if (spot) spots.push(spot);
  }
  const context = { physics, grid, env, model, ignore: [player.collider] };
  const fleet: Scooter[] = spots.map((spot) => {
    const scooter = createScooter(context, spot.x, spot.z, spot.heading);
    scene.add(scooter.object);
    return scooter;
  });
  const removeRamp = hop ? installRoofRamp(scene, physics, terrain) : null;
  /** The rental kick (the Monday Walk): made when rented, gone when given back. */
  const kickModel = createKickModel();
  let kick: Scooter | null = null;
  /** The rental's slow zone, m/s, or null (KickRental.limit). */
  let kickZoneMps: number | null = null;
  /** Everything E can get on: the fleet and the rental kick while it stands in the world. */
  const rideable = (): readonly Scooter[] => (kick ? [...fleet, kick] : fleet);

  const limbs = createRiderLimbs();
  const rig = createRiderRig(avatar.object);
  const riderMotion = createRiderMotion();
  const handover = new Vector3();
  let braking = false;

  let ridden: Scooter | null = null;
  /** The fleet scooter the player last got off: their own until they ride another one. */
  let lastRidden: Scooter | null = null;
  let override: Partial<ScooterInput> | null = null;
  let cameraWeight = 0;
  let cameraSpeed = 0;
  let lookPauseS = 0;

  /**
   * The arrival trailer: axle pose, the scooter it hangs on (null while unhitched) and whether
   * it is still being pulled onto the hitch after hitching up.
   */
  let trailer: {
    state: TrailerState;
    scooter: Scooter | null;
    y: number;
    pulling: boolean;
  } | null = null;
  /** Pose of the towing scooter at the last trailer update; null forces an update. */
  let lastTow: { x: number; z: number; heading: number } | null = null;
  let trailerKeyPressed = false;
  /** Seconds left of the hint that the trailer jammed its scooter. */
  let jammedS = 0;
  /** Net seconds the trailer has held its scooter (free steps count down). */
  let jamHoldS = 0;
  /** Whether the last hold stopped the scooter driving forwards (the way out is backing up). */
  let jamForward = false;
  /** Net seconds the trailer has held its scooter driving forwards. */
  let dragHoldS = 0;
  /** Metres the scooter may still drive on dragging a stuck box along (see limitByTrailer). */
  let dragLeftM = 0;
  type Cuboid = InstanceType<typeof physics.rapier.Cuboid>;
  const boxHalfHeight = (TRAILER.box.topM - TRAILER.box.bottomM) / 2;
  const boxShapes = new Map<number, Cuboid>();
  /** Collision box of the trailer, shrunk by scale. */
  function boxShape(scale: number): Cuboid {
    let shape = boxShapes.get(scale);
    if (!shape) {
      const box = trailerBox({ x: 0, z: 0, yaw: 0 }, scale);
      shape = new physics.rapier.Cuboid(box.halfWidthM, boxHalfHeight * scale, box.halfLengthM);
      boxShapes.set(scale, shape);
    }
    return shape;
  }
  /**
   * The unhitched trailer as a solid body: scooters and the figure stop at it. In the lamp-post
   * group, so the camera does not pull in for it; disabled while hitched, so it never holds the
   * scooter that tows it.
   */
  const restCollider = physics.world.createCollider(
    physics.rapier.ColliderDesc.cuboid(
      TRAILER.box.halfWidthM,
      boxHalfHeight,
      (TRAILER.box.frontZ - TRAILER.box.rearZ) / 2,
    ).setCollisionGroups((POST_GROUP_BIT << 16) | 0xffff),
  );
  restCollider.setEnabled(false);
  /** Surfaces the trailer rolls on, never against: terrain, decks, bridges and stairs. */
  const rollable = new Set<number>(
    [
      physics.terrainCollider,
      ...physics.pierColliders,
      ...physics.bridgeColliders,
      ...physics.stairColliders,
    ].map((collider) => collider.handle),
  );
  const trailerFlags =
    physics.rapier.QueryFilterFlags.EXCLUDE_SENSORS |
    physics.rapier.QueryFilterFlags.EXCLUDE_KINEMATIC |
    physics.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC;

  /**
   * Whether the trailer at state overlaps a wall, a building or a post (its box, shrunk by
   * scale, against the colliders, its centre against the footprints) or stands over the sea
   * (its corners).
   */
  function trailerBlocked(state: TrailerState, scale = 1): boolean {
    const hint = trailer?.y;
    const box = trailerBox(state, scale);
    const { bottomM, topM } = TRAILER.box;
    const ground = groundAt(box.x, box.z, hint);
    const hit = physics.world.intersectionWithShape(
      { x: box.x, y: ground + (bottomM + topM) / 2, z: box.z },
      { x: 0, y: Math.sin(box.yaw / 2), z: 0, w: Math.cos(box.yaw / 2) },
      boxShape(scale),
      trailerFlags,
      undefined,
      undefined,
      undefined,
      (collider) => !rollable.has(collider.handle) && collider.handle !== restCollider.handle,
    );
    if (hit || isBlocked(box.x, box.z)) return true;
    return trailerCorners(state, scale).some((corner) => !canStand(corner.x, corner.z, hint));
  }

  /** Last settledFor call: the trailer limit and the trailer update ask the same question. */
  let settledMemo: {
    from: TrailerState;
    tow: TowPose;
    hint: number | undefined;
    result: TrailerState;
  } | null = null;

  /** Where the trailer goes for a tow pose: followHitch, then clear of walls if it can be. */
  function settledFor(state: TrailerState, tow: TowPose): TrailerState {
    const memo = settledMemo;
    if (
      memo &&
      memo.from.x === state.x &&
      memo.from.z === state.z &&
      memo.from.yaw === state.yaw &&
      memo.tow.x === tow.x &&
      memo.tow.y === tow.y &&
      memo.tow.z === tow.z &&
      memo.tow.heading === tow.heading &&
      memo.hint === trailer?.y
    ) {
      return memo.result;
    }
    const result = settleLeastBlocked(followHitch(state, tow), tow, trailerBlocked);
    settledMemo = { from: { ...state }, tow: { ...tow }, hint: trailer?.y, result };
    return result;
  }

  /** Put the solid body on the trailer while it stands unhitched; off while it is towed. */
  function syncRestBody(): void {
    const loose = trailer !== null && trailer.scooter === null;
    restCollider.setEnabled(loose);
    if (!trailer || !loose) return;
    const box = trailerBox(trailer.state);
    const ground = groundAt(box.x, box.z, trailer.y);
    const { bottomM, topM } = TRAILER.box;
    restCollider.setTranslation({ x: box.x, y: ground + (bottomM + topM) / 2, z: box.z });
    restCollider.setRotation({ x: 0, y: Math.sin(box.yaw / 2), z: 0, w: Math.cos(box.yaw / 2) });
  }

  function towOf(scooter: Scooter): TowPose {
    const { x, y, z, heading } = scooter.state;
    return { x, y, z, heading };
  }

  /**
   * Pull the trailer after its scooter, swinging it clear of walls; only when it moved. Just
   * after hitching up, the trailer closes the gap to the hitch softly over dt instead.
   */
  function updateTrailer(dt: number, force = false): void {
    const towing = trailer?.scooter;
    if (!trailer || !towing) return;
    const { x, z, heading } = towing.state;
    const same = lastTow && lastTow.x === x && lastTow.z === z && lastTow.heading === heading;
    if (same && !force && !trailer.pulling) return;
    const tow = towOf(towing);
    trailer.y = tow.y;
    const rigid = settledFor(trailer.state, tow);
    if (trailer.pulling) {
      const pulled = pullToHitch(trailer.state, rigid, dt);
      trailer.state = pulled.state;
      trailer.pulling = !pulled.done;
    } else {
      trailer.state = rigid;
    }
    lastTow = { x, z, heading };
  }

  /**
   * Scooter whose hitch reaches the resting tongue while it faces away from the trailer: the
   * ridden one, or on foot any nearby. misaligned: none qualifies, but one is in reach facing
   * the wrong way. The rental kick has no hitch: it never tows.
   */
  function hitchSearch(): { scooter: Scooter | null; misaligned: boolean } {
    if (!trailer || trailer.scooter) return { scooter: null, misaligned: false };
    if (ridden && ridden === kick) return { scooter: null, misaligned: false };
    const tongue = tonguePoint(trailer.state);
    const walker = Math.hypot(player.state.x - tongue.x, player.state.z - tongue.z);
    if (!ridden && walker > SCOOTER.rider.mountRadiusM) return { scooter: null, misaligned: false };
    let best: Scooter | null = null;
    let bestDistance: number = TRAILER.hitchReachM;
    let wrongWay = false;
    for (const scooter of ridden ? [ridden] : fleet) {
      const tow = towOf(scooter);
      const hitch = hitchPoint(tow);
      const distance = Math.hypot(hitch.x - tongue.x, hitch.z - tongue.z);
      const turn = Math.abs(wrapTrailerAngle(tow.heading - trailer.state.yaw));
      if (turn > TRAILER.hitchAlignRad) {
        const centre = Math.hypot(tow.x - tongue.x, tow.z - tongue.z);
        wrongWay ||= Math.min(distance, centre) <= TRAILER.hitchReachM;
      } else if (distance <= bestDistance) {
        best = scooter;
        bestDistance = distance;
      }
    }
    return { scooter: best, misaligned: best === null && wrongWay };
  }

  function hitchCandidate(): Scooter | null {
    return hitchSearch().scooter;
  }

  /** Whether the trailer may be unhitched now: slow, and the figure at the hitch if on foot. */
  function canUnhitch(): boolean {
    const towing = trailer?.scooter;
    if (!towing) return false;
    if (Math.abs(towing.state.speed) > SCOOTER.rider.dismountMaxSpeedMps) return false;
    if (towing === ridden) return true;
    if (ridden) return false;
    const hitch = hitchPoint(towOf(towing));
    const walker = Math.hypot(player.state.x - hitch.x, player.state.z - hitch.z);
    return walker <= SCOOTER.rider.mountRadiusM;
  }

  /**
   * The trailer limits its scooter like a real one: where a step (backing up, pivoting under
   * reverse throttle or turning while driving on) would put the trailer deeper into a wall, the
   * scooter keeps its old heading instead, and where even that is blocked it does not move (a
   * jammed trailer). Only a net hold of TRAILER.jamHintAfterS brings up the jam hint, which
   * names the way out. Held driving on for TRAILER.dragAfterS, the scooter drags the box along
   * for TRAILER.dragM (it scrapes the wall instead): where every pose around is blocked (a wall
   * on each side, a step under a corner) the rig would otherwise not move at all. The key
   * unhitches a standing trailer too, so the trailer never traps anybody.
   */
  function limitByTrailer(towing: Scooter, before: ScooterState, dt: number): void {
    const after = towing.state;
    const moved = after.x !== before.x || after.z !== before.z || after.heading !== before.heading;
    if (!trailer || trailer.scooter !== towing || trailer.pulling || !moved) {
      jamHoldS = Math.max(jamHoldS - dt, 0);
      return;
    }
    const forward = after.speed > 0 || (after.speed === 0 && before.speed > 0);
    if (forward && dragLeftM > 0) {
      dragLeftM = Math.max(dragLeftM - Math.hypot(after.x - before.x, after.z - before.z), 0);
      jamHoldS = Math.max(jamHoldS - dt, 0);
      return;
    }
    const current = trailer.state;
    const now = blockDepth(current, trailerBlocked);
    const fits = (state: ScooterState): boolean => {
      const tow = { x: state.x, y: state.y, z: state.z, heading: state.heading };
      const depth = blockDepth(settledFor(current, tow), trailerBlocked);
      return depth <= now;
    };
    if (fits(after)) {
      jamHoldS = Math.max(jamHoldS - dt, 0);
      dragHoldS = Math.max(dragHoldS - dt, 0);
      return;
    }
    const straight = { ...after, heading: before.heading };
    if (after.heading !== before.heading && fits(straight)) {
      towing.restore(straight);
      jamHoldS = Math.max(jamHoldS - dt, 0);
      dragHoldS = Math.max(dragHoldS - dt, 0);
      return;
    }
    towing.restore({ ...before, speed: 0 });
    jamForward = forward;
    jamHoldS += dt;
    if (jamHoldS >= TRAILER.jamHintAfterS) jammedS = TRAILER.jamHintS;
    if (!forward) return;
    dragHoldS += dt;
    if (dragHoldS >= TRAILER.dragAfterS) {
      dragHoldS = 0;
      dragLeftM = TRAILER.dragM;
    }
  }

  /** Unhitch the trailer where it stands, or hitch it to the scooter in reach. */
  function toggleTrailer(): boolean {
    if (!trailer || hop?.active) return false;
    if (trailer.scooter) {
      if (!canUnhitch()) return false;
      if (!trailer.pulling) updateTrailer(0, true);
      trailer.scooter = null;
      trailer.pulling = false;
      jammedS = 0;
      jamHoldS = 0;
      dragHoldS = 0;
      dragLeftM = 0;
      syncRestBody();
      return true;
    }
    const candidate = hitchCandidate();
    if (!candidate) return false;
    trailer.scooter = candidate;
    trailer.pulling = true;
    lastTow = null;
    syncRestBody();
    return true;
  }

  /** False while a cinematic or a minigame owns the keyboard. */
  let keysEnabled = true;
  const onTrailerKey = (event: KeyboardEvent): void => {
    if (event.code !== TRAILER_KEY || event.repeat || !keysEnabled) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    trailerKeyPressed = true;
  };
  const listenKey = options.trailerKey ?? typeof window !== 'undefined';
  if (listenKey) window.addEventListener('keydown', onTrailerKey);

  /** Whether the scooter stands on what is below it, measured at its centre. */
  function onGround(scooter: Scooter): boolean {
    const { x, y, z } = scooter.state;
    return Math.abs(groundAt(x, z, y) - y) < SCOOTER.collision.groundContactM;
  }

  function poseOf(scooter: Scooter): Omit<PlayerState, 'onGround'> {
    const { x, y, z, speed, heading } = scooter.state;
    return { x, y, z, speed: Math.abs(speed), heading };
  }

  function nearestScooter(maxDistance = Infinity): Scooter | null {
    let best: Scooter | null = null;
    let bestDistance = maxDistance;
    for (const scooter of rideable()) {
      const distance = Math.hypot(
        scooter.state.x - player.state.x,
        scooter.state.z - player.state.z,
      );
      if (distance <= bestDistance) {
        best = scooter;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Rear racks of the fleet's scooters and the trailer's box, made when first asked for. */
  const racks = new Map<Scooter, Object3D>();
  let trailerCargo: Group | null = null;

  /**
   * The rear rack: above the rear axle at the height of the seat, on the scooter's root, which
   * moves and leans with it (the seat and the wheels hang on the same root).
   */
  function rackOf(scooter: Scooter): Object3D {
    const kept = racks.get(scooter);
    if (kept) return kept;
    const rear = scooter.object.getObjectByName(SCOOTER_NODES.rearWheel);
    const seat = scooter.seat === scooter.object ? null : scooter.seat;
    const rack = new Group();
    rack.name = 'cargo-rack';
    rack.position.set(0, seat?.position.y ?? 0, rear?.position.z ?? seat?.position.z ?? 0);
    scooter.object.add(rack);
    racks.set(scooter, rack);
    return rack;
  }

  /** Put the trailer's cargo anchor on its bed: the middle of the box, at the bed's height. */
  function syncTrailerCargo(): void {
    if (!trailerCargo || !trailer) return;
    const box = trailerBox(trailer.state);
    trailerCargo.position.set(box.x, trailer.y + TRAILER.box.bottomM, box.z);
    trailerCargo.rotation.set(0, box.yaw, 0);
  }

  /** Keep the figure on the seat: a rigged model by its hip, the placeholder squashed. */
  function seatRider(scooter: Scooter, dt: number): void {
    const info = avatar.info?.();
    const rigged = !!avatar.setPose && !!info?.loaded && info.rideHipHeightM > 0;
    if (avatar.object.parent !== scooter.seat) scooter.seat.add(avatar.object);
    const motion = riderMotion.update(
      dt, scooter.state, scooter === kick, !!hop?.active, scooter.barAngle,
    );
    avatar.object.rotation.set(0, 0, 0);
    if (scooter === kick) {
      // Standing on the deck (the seat node), leaning into the bar; the rig finds the grips.
      if (rigged) avatar.object.position.set(motion.hipX, motion.hipY, motion.hipZ);
      else avatar.object.position.set(0, 0, 0);
      avatar.object.rotation.x = KICK.stance.leanRad;
      avatar.object.scale.set(1, 1, 1);
      limbs.group.removeFromParent();
      if (rigged) rig.apply(scooter.object, motion);
      return;
    }
    if (rigged && info) {
      const { hipAboveSeatM, seatBackM, seatLeanRad } = SCOOTER.rider;
      avatar.object.position.set(
        motion.hipX, hipAboveSeatM - info.rideHipHeightM + motion.hipY, motion.hipZ - seatBackM,
      );
      avatar.object.rotation.x = seatLeanRad;
      avatar.object.scale.set(1, 1, 1);
      limbs.group.removeFromParent();
      rig.apply(scooter.object, motion);
    } else {
      avatar.object.position.set(0, -0.04, -0.02);
      avatar.object.scale.set(1, SCOOTER.rider.seatedScaleY, 1);
      if (limbs.group.parent !== scooter.seat) scooter.seat.add(limbs.group);
    }
  }

  function mount(scooter: Scooter | null): boolean {
    if (ridden || !scooter) return false;
    handover.set(
      handover.x + player.state.x - scooter.state.x,
      handover.y + player.state.y - scooter.state.y,
      handover.z + player.state.z - scooter.state.z,
    );
    ridden = scooter;
    scooter.mounted = true;
    // The bike already owns the root here. A walking stride would lift the hips off the seat.
    avatar.setPose?.(scooter === kick ? 'kick' : 'ride', true);
    riderMotion.reset();
    seatRider(scooter, 0);
    return true;
  }

  function dismount(): boolean {
    const scooter = ridden;
    if (!scooter || hop?.active) return false;
    hop?.reset();
    const { x, y, z, heading } = scooter.state;
    const side = SCOOTER.rider.dismountSideM;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const offsets: [number, number][] = [
      [side, 0],
      [-side, 0],
      [side, -side],
      [-side, -side],
      [0, -side * 1.5],
      [side, side],
      [-side, side],
      [side * 2, 0],
      [-side * 2, 0],
    ];
    let placed = false;
    for (const [lx, lz] of offsets) {
      const px = x + lx * cos + lz * sin;
      const pz = z - lx * sin + lz * cos;
      if (!canStand(px, pz, y) || isBlocked(px, pz)) continue;
      const ground = physics.groundBelow(px, pz, y, { reachM: SCOOTER.rider.dismountStepM });
      if (Math.abs(ground - y) > SCOOTER.rider.dismountStepM) continue;
      if (!scooter.hasClearLine(px, pz)) continue;
      placed = player.teleport(px, pz, y);
      if (placed) break;
    }
    if (!placed && !player.teleport(x, z, y)) return false;
    handover.set(
      handover.x + x - player.state.x,
      handover.y + y - player.state.y,
      handover.z + z - player.state.z,
    );
    rig.restore();
    ridden = null;
    // Only a scooter of the fleet becomes the player's own: it stays in the world.
    if (fleet.includes(scooter)) lastRidden = scooter;
    braking = false;
    override = null;
    scooter.mounted = false;
    scooter.state = { ...scooter.state, speed: 0, steer: 0, lean: 0 };
    limbs.group.removeFromParent();
    avatar.setPose?.('stand');
    scene.add(avatar.object);
    avatar.object.scale.set(1, 1, 1);
    avatar.object.rotation.set(0, heading, 0);
    avatar.object.position.set(player.state.x, player.state.y, player.state.z);
    return true;
  }

  /**
   * Move a scooter to the free point nearest to (x, z), facing heading if given, past the points
   * taken() marks; a trailer on it comes along. False without a scooter or a spot.
   */
  function placeScooter(
    scooter: Scooter | null,
    x: number,
    z: number,
    heading?: number,
    taken: (px: number, pz: number) => boolean = () => false,
  ): boolean {
    if (!scooter || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const target = nearestWalkable(
      grid,
      x,
      z,
      undefined,
      (px, pz) => !isFree(px, pz) || taken(px, pz),
      (px, pz) => canStand(px, pz),
    );
    if (!target) return false;
    hop?.reset();
    scooter.place(target.x, target.z, heading);
    if (scooter === ridden) riderMotion.reset();
    handover.set(0, 0, 0);
    if (trailer && trailer.scooter === scooter) {
      // The rig moves as a whole: the trailer lands straight behind, then clear of walls.
      trailer.state = straightBehind(towOf(scooter));
      trailer.pulling = false;
      jammedS = 0;
      jamHoldS = 0;
      dragHoldS = 0;
      dragLeftM = 0;
      updateTrailer(0, true);
    }
    return true;
  }

  const debug: ScooterDebugApi = {
    mount: () => mount(nearestScooter()),
    dismount,
    getState(): ScooterDebugState {
      const scooter = ridden ?? nearestScooter() ?? fleet[0];
      const { x, y, z, speed, heading, steer, lean, pitch } = scooter.state;
      return {
        x,
        y,
        z,
        speed,
        heading,
        mounted: scooter.mounted,
        onGround: onGround(scooter),
        steer,
        lean,
        pitch,
        onRoad: roads.isRoad(x, z, SCOOTER.roadMarginM),
        model: model.fallback ? 'fallback' : 'gltf',
        decals: model.decalCount,
        fleet: fleet.map((item) => ({
          x: item.state.x,
          z: item.state.z,
          heading: item.state.heading,
        })),
      };
    },
    teleportTo(x: number, z: number, heading?: number): boolean {
      return placeScooter(ridden ?? nearestScooter(), x, z, heading);
    },
    drive(input: Partial<ScooterInput> | null): void {
      override = input
        ? {
            throttle: input.throttle === undefined ? undefined : Number(input.throttle),
            steer: input.steer === undefined ? undefined : Number(input.steer),
            boost: input.boost === undefined ? undefined : Boolean(input.boost),
          }
        : null;
    },
    trailer(): TrailerDebugState | null {
      if (!trailer) return null;
      const towing = trailer.scooter;
      return {
        ...trailer.state,
        hitched: towing !== null,
        bendRad: towing ? wrapTrailerAngle(trailer.state.yaw - towing.state.heading) : 0,
        blocked: trailerBlocked(trailer.state),
        depth: blockDepth(trailer.state, trailerBlocked),
        pulling: trailer.pulling,
        solid: restCollider.isEnabled(),
      };
    },
    toggleTrailer,
  };

  const rental: KickRental = {
    ride(x: number, z: number, heading: number): boolean {
      if (ridden && ridden === kick) return true;
      if (ridden && !dismount()) return false;
      if (kick) kick.place(x, z, heading);
      else {
        kick = createScooter({ ...context, model: kickModel, tuning: KICK }, x, z, heading);
        // The rider stands on its deck: a kick outside the scene takes the player out of view.
        scene.add(kick.object);
      }
      return mount(kick);
    },
    giveBack(): void {
      kickZoneMps = null;
      if (!kick || (ridden === kick && !dismount())) return;
      kick.dispose();
      kick = null;
    },
    get riding(): boolean {
      return ridden !== null && ridden === kick;
    },
    limit(mps: number | null): void {
      kickZoneMps = mps;
    },
  };
  // The week 1 context has no vehicles: the Walk finds the rental through vehicles/kick.ts.
  const unprovideKick = provideKickRental(rental);

  return {
    get riding(): boolean {
      return ridden !== null;
    },
    debug,
    kick: rental,
    riderPose() {
      return ridden ? poseOf(ridden) : null;
    },
    riderState(): PlayerState | null {
      return ridden ? { ...poseOf(ridden), onGround: onGround(ridden) } : null;
    },
    toggle(): boolean {
      if (!ridden) return mount(nearestScooter(SCOOTER.rider.mountRadiusM));
      if (hop?.active) return false;
      if (Math.abs(ridden.state.speed) <= SCOOTER.rider.dismountMaxSpeedMps) return dismount();
      braking = true;
      return true;
    },
    teleportRider(x: number, z: number, heading?: number): boolean {
      return ridden !== null && debug.teleportTo(x, z, heading);
    },
    parkAtArrival(): void {
      const scooter = ridden;
      if (!scooter) return;
      const { x, y, z, heading } = scooter.state;
      const towing = trailer?.scooter === scooter;
      const blocksRoad = (state: TrailerState): boolean => {
        const box = trailerBox(state);
        return roads.isRoad(box.x, box.z, Math.hypot(box.halfLengthM, box.halfWidthM));
      };
      if (roads.isRoad(x, z, SCOOTER.park.clearanceM) || (trailer && towing && blocksRoad(trailer.state))) {
        const facing = roads.nearest(x, z, 30)?.heading ?? heading;
        const yaw = Math.cos(facing - heading) >= 0 ? facing : facing + Math.PI;
        const bay = nearestWalkable(grid, x, z, 16, (px, pz) => {
          if (roads.isRoad(px, pz, SCOOTER.park.clearanceM) || !isFree(px, pz)) return true;
          if (Math.abs(groundAt(px, pz, y) - y) > SCOOTER.rider.dismountStepM ||
              !scooter.hasClearLine(px, pz)) return true;
          const behind = straightBehind({ x: px, y, z: pz, heading: yaw });
          return towing && (blocksRoad(behind) || trailerBlocked(behind));
        });
        if (bay) debug.teleportTo(bay.x, bay.z, yaw);
      }
      dismount();
    },
    placeRider(x: number, z: number, heading: number): boolean {
      if (!ridden) mount(nearestScooter());
      if (!ridden || !debug.teleportTo(x, z, heading)) return false;
      const tow = towOf(ridden);
      trailer = { state: straightBehind(tow), scooter: ridden, y: tow.y, pulling: false };
      lastTow = null;
      jammedS = 0;
      jamHoldS = 0;
      dragHoldS = 0;
      dragLeftM = 0;
      updateTrailer(0, true);
      syncRestBody();
      return true;
    },
    towPose(): VehicleTowPose | null {
      if (!trailer) return null;
      const state = { ...trailer.state };
      if (trailer.scooter) {
        const { x, y, z, heading, speed } = trailer.scooter.state;
        return { x, y, z, heading, speed, trailer: state, hitched: true };
      }
      const tongue = tonguePoint(state);
      const rest = restingTow(state, groundAt(tongue.x, tongue.z, trailer.y));
      return { ...rest, speed: 0, trailer: state, hitched: false };
    },
    toggleTrailer,
    nearestScooterM(): number {
      const scooter = nearestScooter();
      if (!scooter) return Infinity;
      return Math.hypot(scooter.state.x - player.state.x, scooter.state.z - player.state.z);
    },
    cargoAnchor(x: number, z: number, maxM: number): Object3D | null {
      let best: Scooter | null = null;
      let bestM = maxM;
      for (const scooter of fleet) {
        const distance = Math.hypot(scooter.state.x - x, scooter.state.z - z);
        if (distance <= bestM) {
          best = scooter;
          bestM = distance;
        }
      }
      if (!best) return null;
      if (!trailer || trailer.scooter !== best) return rackOf(best);
      if (!trailerCargo) {
        trailerCargo = new Group();
        trailerCargo.name = 'cargo-trailer';
        scene.add(trailerCargo);
      }
      syncTrailerCargo();
      return trailerCargo;
    },
    parkOwn(x: number, z: number, heading?: number): boolean {
      if (ridden) return false;
      const own = trailer?.scooter ?? lastRidden ?? fleet[0];
      // A scooter that waits there already keeps its spot; the own one stands beside it.
      const apartM = 2 * SCOOTER.park.clearanceM;
      const taken = (px: number, pz: number): boolean => fleet.some((other) =>
        other !== own && Math.hypot(other.state.x - px, other.state.z - pz) < apartM);
      return placeScooter(own, x, z, heading, taken);
    },
    setKeysEnabled(enabled: boolean): void {
      keysEnabled = enabled;
      if (!enabled) trailerKeyPressed = false;
    },
    viewOffset(): { x: number; y: number; z: number } {
      return { x: handover.x, y: handover.y, z: handover.z };
    },
    drive(dt: number, input: ScooterInput): void {
      if (!ridden) return;
      rig.restore();
      const speed = ridden.state.speed;
      if (braking && Math.abs(speed) <= SCOOTER.rider.dismountMaxSpeedMps && dismount()) return;
      const before = ridden.state;
      const throttle = braking ? -Math.sign(speed) : (override?.throttle ?? input.throttle);
      const controls = {
        throttle,
        steer: override?.steer ?? input.steer,
        boost: braking ? false : (override?.boost ?? input.boost),
      };
      const jump = ridden !== kick && hop?.step(before, controls, dt, trailer?.scooter === ridden);
      if (jump) {
        ridden.restore(jump);
        return;
      }
      ridden.drive(dt, controls);
      limitByTrailer(ridden, before, dt);
      if (ridden === kick && kickZoneMps !== null && ridden.state.speed > kickZoneMps) {
        const speed = Math.max(kickZoneMps, ridden.state.speed - KICK_ZONE.decelMps2 * dt);
        ridden.state = { ...ridden.state, speed };
      }
    },
    update(dt: number, camera: CameraHandle, lookActive: boolean): void {
      if (trailerKeyPressed) {
        trailerKeyPressed = false;
        toggleTrailer();
      }
      updateTrailer(dt);
      syncTrailerCargo();
      if (jamHoldS < TRAILER.jamHintAfterS) jammedS = Math.max(jammedS - dt, 0);
      for (const scooter of fleet) scooter.animate(dt);
      kick?.animate(dt);
      if (ridden && hop?.active) ridden.object.rotation.y += hop.twist;
      if (ridden) seatRider(ridden, dt);
      noticeS = Math.max(noticeS - dt, 0);
      handover.multiplyScalar(Math.exp(-SCOOTER.camera.handoverRate * Math.max(dt, 0)));
      if (handover.lengthSq() < 1e-6) handover.set(0, 0, 0);

      const cfg = SCOOTER.camera;
      const blend = 1 - Math.exp(-cfg.blendRate * Math.max(dt, 0));
      const speed = ridden ? Math.abs(ridden.state.speed) : 0;
      cameraWeight += ((ridden ? 1 : 0) - cameraWeight) * blend;
      cameraSpeed += (speed - cameraSpeed) * blend;
      camera.bias.distanceM = cameraWeight * (cfg.distanceM + cameraSpeed * cfg.distancePerMps);
      camera.bias.targetHeightM = cameraWeight * cfg.targetHeightM;
      camera.bias.pitchRad = cameraWeight * cfg.pitchRad;
      camera.bias.fovDeg = cameraWeight * Math.min(cameraSpeed * cfg.fovPerMps, cfg.fovMaxDeg);

      lookPauseS = lookActive ? cfg.lookPauseS : Math.max(lookPauseS - dt, 0);
      if (ridden && lookPauseS <= 0 && ridden.state.speed > 0.5) {
        const pull = cfg.followRate * Math.min(ridden.state.speed / 5, 1);
        const arc = hop?.cameraLift ?? 0;
        camera.bias.distanceM += arc * 3;
        camera.bias.pitchRad += arc * 0.37;
        camera.bias.targetHeightM -= arc * 1.2;
        const delta = wrapAngle(ridden.state.heading + Math.PI + arc * 1.2 - camera.yaw);
        camera.yaw += delta * (1 - Math.exp(-pull * dt));
      }
    },
    hud(): VehicleHud {
      const unhitch = `${TRAILER_KEY_LABEL}: unhitch trailer`;
      const search = hitchSearch();
      const hitchHint = search.scooter
        ? `${TRAILER_KEY_LABEL}: hitch trailer`
        : search.misaligned
          ? BACK_UP_HINT
          : null;
      if (ridden) {
        const kmh = Math.abs(ridden.state.speed) * 3.6;
        const stunt = ridden !== kick && hop?.prompt(ridden.state, trailer?.scooter === ridden);
        if (stunt) return { prompt: stunt, kmh };
        // Next to the loose trailer, hitching up is the hint that matters, even when stuck.
        if (hitchHint) return { prompt: hitchHint, kmh };
        if (ridden.blockedS > SCOOTER.rider.stuckHintS) {
          const towing = trailer?.scooter === ridden;
          const prompt = `Stuck? S + steer: back out${towing ? ` · ${unhitch}` : ''}`;
          return { prompt, kmh };
        }
        if (jammedS > 0 && trailer?.scooter === ridden) {
          const way = jamForward ? 'S to back out' : 'W to straighten it';
          return { prompt: `Trailer jammed: ${way} · ${unhitch}`, kmh };
        }
        if (ridden.stalledS > SCOOTER.rider.stuckHintS) {
          return { prompt: stallHint(ridden === kick), kmh };
        }
        return { prompt: null, kmh };
      }
      if (noticeS > 0) return { prompt: notice, kmh: null };
      const near = nearestScooter(SCOOTER.rider.mountRadiusM);
      const hints = [
        near === null ? null : near === kick ? 'E: ride kick scooter' : 'E: ride scooter',
        hitchHint ?? (canUnhitch() ? unhitch : null),
      ].filter((hint): hint is string => hint !== null);
      return { prompt: hints.length > 0 ? hints.join(' · ') : null, kmh: null };
    },
    dispose(): void {
      removeRamp?.();
      if (listenKey) window.removeEventListener('keydown', onTrailerKey);
      if (ridden) {
        rig.restore();
        avatar.setPose?.('stand');
        scene.add(avatar.object);
        avatar.object.scale.set(1, 1, 1);
        ridden = null;
      }
      limbs.dispose();
      trailerCargo?.removeFromParent();
      for (const rack of racks.values()) rack.removeFromParent();
      racks.clear();
      for (const scooter of fleet) scooter.dispose();
      unprovideKick();
      kick?.dispose();
      kick = null;
      kickModel.dispose();
      physics.world.removeCollider(restCollider, false);
      model.dispose();
    },
  };
}
