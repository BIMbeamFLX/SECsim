/**
 * Act 4 of the intro (docs/INTRO.md chapter 7): baggage hall, terminal exit, Gigi with the
 * orange scooter, the trailer and a sign with the player's seal, key toss, coast road montage,
 * then the bay world and the handover to play. The sets stand in a host scene (the game world,
 * for real backdrop and light) or in an own scene with own lights. update(t) poses everything
 * for act time t; the engine entry maps each timeline shot onto act time (arrival/script.ts)
 * and draws the comic insets of the chapter (art/insets.ts).
 */
import {
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CONFIG } from '../../config';
import {
  type CharacterAvatar,
  createBuilderAvatar,
  createCharacterAvatar,
} from '../../player/avatar';
import { turnTowards } from '../../player/avatar/locomotion';
import type { PhotoPose } from '../../player/camera';
import { createRng, type Rng } from '../../util/random';
import { SCOOTER } from '../../vehicles/config';
import { loadScooterModel, SCOOTER_NODES, type ScooterModel } from '../../vehicles/model';
import { createRiderRig, type RiderRig } from '../../vehicles/rider';
import { createTrailerFollower, type TowPose, type TrailerFollower } from '../../vehicles/trailer';
import {
  createDoorBreak,
  createLens,
  createPhoneNote,
  createSign,
  createStone,
} from '../art/insets';
import { createTrailerModel, TRAILER_NODES, type TrailerModel } from '../assets/trailer';
import type { Anchor, CinematicContext, CinematicScene } from '../engine/types';
import { whenApproachSettled } from './approach';
import { arrivalIsland } from './approach/island';
import { COAST, createCoastRoad } from './arrival/coastroad';
import {
  createBeltBowler,
  createNodeBox,
  createSealSign,
  type DressedSuitcase,
  dressSuitcase,
  type SealSign,
} from './arrival/extras';
import { type Bystanders, loadBystanders } from './arrival/bystanders';
import { createForecourt, FORECOURT, type ForecourtSet } from './arrival/forecourt';
import { type ArmGestures, createArmGestures } from './arrival/gesture';
import { type GroundAt, loadBackdropGround } from './arrival/ground';
import { type ArrivalHandover, bayRevealPose, followCameraPose } from './arrival/handover';
import { seatPassenger } from './arrival/ingame';
import { createKit, type Kit } from './arrival/kit';
import { arrivalPlan } from './arrival/plan';
import { createKey, createSuitcase, type Suitcase } from './arrival/props';
import {
  ARRIVAL_END_S,
  ARRIVAL_PLAYABLE_S,
  ARRIVAL_SHOTS,
  ARRIVAL_WORLD_S,
  arrivalActRate,
  arrivalActTime,
  doorsOpenAt,
  fadeAt,
  shotAt,
} from './arrival/script';

export { ARRIVAL_END_S, ARRIVAL_PLAYABLE_S, ARRIVAL_SHOTS, ARRIVAL_WORLD_S };

/** The game world the sets are placed into. */
export interface ArrivalHost {
  scene: Scene;
  /** Ground height outside the bay, e.g. loadBackdropGround(worldBaseUrl). */
  groundAt: GroundAt;
  /**
   * Offsets of the forecourt and the coast road from ARRIVAL_PLACES (real island) to the
   * island the world shows: the collage patches of the airport and of Garajau.
   */
  offsets?: { forecourt: [number, number]; coast: [number, number] };
}

/** Options of createArrivalScene. */
export interface ArrivalSceneOptions {
  /** App base URL; models are read from `${baseUrl}models/`. Default "./". */
  baseUrl?: string;
  /** Place the sets into this world; without it an own scene with own lights is used. */
  host?: ArrivalHost;
  /** End state; needed for the camera of shots 26 and 27. */
  handover?: ArrivalHandover;
  rng?: Rng;
  /** Standalone only: renderer used to build an environment map for metal surfaces. */
  renderer?: WebGLRenderer;
}

/** What the director needs from one frame of the act. */
export interface ArrivalFrame {
  shot: number;
  /** True from shot 26: the bay world is on screen, the sets are hidden. */
  world: boolean;
  /** True from shot 27: the player has control. */
  playable: boolean;
  /** Camera pose in the frame of the scene; null in shot 27 (follow camera). */
  camera: PhotoPose | null;
  fade: { black: number; white: number };
}

/** Act 4 as a playable piece. */
export interface ArrivalScene {
  /** The host scene, or the own scene in standalone mode. */
  readonly scene: Scene;
  readonly root: Group;
  /** Resolves when models are loaded (a failed model leaves its placeholder). */
  readonly ready: Promise<void>;
  readonly durationS: number;
  /** Pose the sets for act time t (seconds); dt advances the animation clips. */
  update(t: number, dt: number): ArrivalFrame;
  /** World position for lettering and CATCH!: GIGI, PLAYER, HAND, BOWLER, SIGN. */
  anchor(id: string): Vector3 | null;
  /** Put a seal on Gigi's sign (the player's, from SEAL!, or the default). */
  setSeal(seed: string): void;
  dispose(): void;
}

/**
 * Where the sets stand in the local frame. The forecourt is at the airport on the north-east
 * coast (approx. 32.695 N, 16.778 W, the real terminal position, not surveyed), its facade
 * facing north-west; the coast road on the cliffs east of Funchal (approx. 32.640 N, 16.846 W).
 */
export const ARRIVAL_PLACES = {
  forecourt: { x: 12760, z: -4120, yaw: -2.356 },
  coast: { x: 6470, zFrom: 2100, zTo: 1700 },
} as const;

type Vec3 = [number, number, number];

interface Key3 {
  t: number;
  pos: Vec3;
  look: Vec3;
  fov: number;
}

/** Camera keys per set shot, in the frame of the set (forecourt or coast). */
const CAMERA: Record<number, readonly Key3[]> = {
  20: [
    { t: 0, pos: [1.6, 0.72, -16.95], look: [7, 0.55, -16.15], fov: 34 },
    { t: 5, pos: [2.0, 0.7, -16.95], look: [6.4, 0.55, -16.15], fov: 32 },
  ],
  21: [
    { t: 5, pos: [0.55, 1.75, -13.2], look: [0, 1.4, -2], fov: 50 },
    { t: 9, pos: [0.4, 1.7, -10.6], look: [0, 1.3, -2], fov: 50 },
  ],
  22: [
    { t: 9, pos: [3.6, 1.6, 2.2], look: [-2.0, 1.0, -1.5], fov: 46 },
    { t: 16, pos: [1.9, 1.6, 1.7], look: [-1.9, 1.0, -1.6], fov: 44 },
  ],
  23: [
    { t: 16, pos: [1.0, 1.45, -4.1], look: [-0.7, 0.95, -1.3], fov: 38 },
    { t: 21, pos: [0.8, 1.45, -3.9], look: [-0.7, 0.95, -1.3], fov: 37 },
  ],
  24: [
    { t: 21, pos: [3.0, 1.4, -1.9], look: [-0.65, 1.45, -2.1], fov: 36 },
    { t: 27, pos: [2.7, 1.45, -2.0], look: [-1.2, 1.0, -1.0], fov: 40 },
  ],
};

/** Marks of the forecourt choreography, set frame. */
const MARK = {
  scooter: { x: -2.6, z: -0.3, heading: -Math.PI / 2 },
  gigi: { x: -2.3, z: -1.4 },
  gigiLoad: { x: -0.75, z: -1.6 },
  builderEnd: { x: -0.55, z: -2.55 },
  suitcaseRest: { x: -0.15, z: -2.0 },
  builderScooter: { x: -2.35, z: -1.2 },
} as const;

/** Builder walk: [t, x, z]. */
const BUILDER_PATH: readonly Vec3[] = [
  [5, 0.15, -10.2],
  [9, 0.12, -6.4],
  [12.6, MARK.builderEnd.x, MARK.builderEnd.z],
  [25.1, MARK.builderEnd.x, MARK.builderEnd.z],
  [26.8, MARK.builderScooter.x, MARK.builderScooter.z],
];

const GIGI_PATH: readonly Vec3[] = [
  [0, MARK.gigi.x, MARK.gigi.z],
  [16.3, MARK.gigi.x, MARK.gigi.z],
  [17.1, MARK.gigiLoad.x, MARK.gigiLoad.z],
];

const COAST_SPEED_MPS = 14;
const COAST_START_X = 6;
const COAST_LANE_Z = -1.75;

function smooth(x: number): number {
  const k = Math.min(Math.max(x, 0), 1);
  return k * k * (3 - 2 * k);
}

/** Position, speed and heading on a timed polyline [t, x, z]. */
export function samplePath(
  path: readonly Vec3[],
  t: number,
): { x: number; z: number; speed: number; heading: number | null } {
  if (t <= path[0][0]) return { x: path[0][1], z: path[0][2], speed: 0, heading: null };
  for (let i = 0; i + 1 < path.length; i += 1) {
    const [t0, x0, z0] = path[i];
    const [t1, x1, z1] = path[i + 1];
    if (t > t1) continue;
    const k = (t - t0) / Math.max(t1 - t0, 1e-6);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const length = Math.hypot(dx, dz);
    const moving = length > 1e-3;
    return {
      x: x0 + dx * k,
      z: z0 + dz * k,
      speed: moving ? length / (t1 - t0) : 0,
      heading: moving ? Math.atan2(dx, dz) : null,
    };
  }
  const last = path[path.length - 1];
  return { x: last[1], z: last[2], speed: 0, heading: null };
}

function cameraFromKeys(keys: readonly Key3[], t: number): Key3 {
  if (t <= keys[0].t) return keys[0];
  const last = keys[keys.length - 1];
  if (t >= last.t) return last;
  let i = 0;
  while (keys[i + 1].t < t) i += 1;
  const a = keys[i];
  const b = keys[i + 1];
  const k = smooth((t - a.t) / (b.t - a.t));
  const mix = (p: Vec3, q: Vec3): Vec3 => [
    p[0] + (q[0] - p[0]) * k,
    p[1] + (q[1] - p[1]) * k,
    p[2] + (q[2] - p[2]) * k,
  ];
  return { t, pos: mix(a.pos, b.pos), look: mix(a.look, b.look), fov: a.fov + (b.fov - a.fov) * k };
}

/** Local x of the scooter on the coast road at act time t. */
export function coastScooterX(t: number): number {
  return COAST_START_X - COAST_SPEED_MPS * (t - ARRIVAL_SHOTS[5].startS);
}

/** Camera of shot 25 (three cuts), coast frame, for scooter x sx. */
function coastCamera(t: number, sx: number): Key3 {
  if (t < 30.5) {
    const k = smooth((t - 27) / 3.5);
    return {
      t,
      pos: [-14 - 14 * k, 15 + 3 * k, 17 - 3 * k],
      look: [sx - 5, 0.8, COAST_LANE_Z],
      fov: 40,
    };
  }
  if (t < 34) {
    return { t, pos: [sx + 2.6, 1.35, 2.9], look: [sx + 1.4, 0.95, COAST_LANE_Z - 1], fov: 50 };
  }
  return { t, pos: [sx + 7.2, 2.2, COAST_LANE_Z + 1.4], look: [sx - 12, 1.1, COAST_LANE_Z],
    fov: 54 };
}

/**
 * Whether the coast road at local (x, z) of its east end stays above the backdrop ground:
 * no ground higher than the deck under the road or the camera lane on the sea side.
 */
export function coastFits(groundAt: GroundAt, x: number, z: number): boolean {
  const deck = COAST.deckAboveSeaM;
  for (let dx = COAST.portalX + 8; dx <= COAST.eastX; dx += 8) {
    for (let dz = -COAST.halfWidthM - 1; dz <= COAST.halfWidthM + 4; dz += 2) {
      if (groundAt(x + dx, z + dz) > deck - 0.3) return false;
    }
  }
  return true;
}

/** Load models, build the sets and return the act. */
export function createArrivalScene(options: ArrivalSceneOptions = {}): ArrivalScene {
  const baseUrl = options.baseUrl ?? './';
  const rng = options.rng ?? createRng(`${CONFIG.world.seed}:intro-arrival`);
  const host = options.host ?? null;
  const scene = host?.scene ?? new Scene();
  const kit: Kit = createKit();
  const root = new Group();
  root.name = 'intro-arrival';
  scene.add(root);

  const forecourtAnchor = new Group();
  forecourtAnchor.name = 'arrival-forecourt-anchor';
  const coastAnchor = new Group();
  coastAnchor.name = 'arrival-coast-anchor';
  root.add(forecourtAnchor, coastAnchor);
  const forecourt: ForecourtSet = createForecourt(kit, rng.fork('forecourt'));
  forecourtAnchor.add(forecourt.root);
  const coast = createCoastRoad(kit, rng.fork('coast'));
  coastAnchor.add(coast.root);

  // Placement: on the backdrop in the world, or side by side in the own scene.
  const own: {
    lights: Object3D[];
    sun: DirectionalLight | null;
    environment: WebGLRenderTarget | null;
  } = { lights: [], sun: null, environment: null };
  if (host) {
    const place = ARRIVAL_PLACES.forecourt;
    const [fx, fz] = host.offsets?.forecourt ?? [0, 0];
    const [cx, cz] = host.offsets?.coast ?? [0, 0];
    const slab = FORECOURT.slab;
    let top = -Infinity;
    forecourtAnchor.rotation.y = place.yaw;
    forecourtAnchor.position.set(place.x + fx, 0, place.z + fz);
    forecourtAnchor.updateMatrixWorld(true);
    const probe = new Vector3();
    for (let x = slab.minX; x <= slab.maxX; x += 10) {
      for (let z = slab.minZ; z <= slab.maxZ; z += 10) {
        probe.set(x, 0, z).applyMatrix4(forecourtAnchor.matrixWorld);
        top = Math.max(top, host.groundAt(probe.x, probe.z));
      }
    }
    forecourtAnchor.position.y = top + 0.1;
    const spot = ARRIVAL_PLACES.coast;
    let roadZ: number = spot.zFrom + cz;
    for (let z = spot.zFrom + cz; z >= spot.zTo + cz; z -= 2) {
      if (!coastFits(host.groundAt, spot.x + cx, z)) break;
      roadZ = z;
    }
    coastAnchor.position.set(spot.x + cx, COAST.deckAboveSeaM, roadZ);
  } else {
    forecourtAnchor.position.set(0, 20, 0);
    coastAnchor.position.set(0, COAST.deckAboveSeaM, 3000);
    scene.background = new Color(0x9cc3e4);
    scene.fog = new Fog(0xb9d3ea, 400, 9000);
    const hemi = new HemisphereLight(0xdfeeff, 0x6d6150, 1.3);
    const sun = new DirectionalLight(0xffe2b8, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.camera.far = 200;
    sun.shadow.bias = -0.0004;
    own.sun = sun;
    own.lights.push(hemi, sun, sun.target);
    scene.add(hemi, sun, sun.target);
    if (options.renderer) {
      const pmrem = new PMREMGenerator(options.renderer);
      const room = new RoomEnvironment();
      const target = pmrem.fromScene(room, 0.04);
      scene.environment = target.texture;
      scene.environmentIntensity = 0.5;
      own.environment = target;
      room.dispose();
      pmrem.dispose();
    }
    const sea = kit.mesh(root, new PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2),
      kit.material({ color: 0x1f4f73, roughness: 0.25, metalness: 0.1 }), 0, 0, 1500);
    sea.castShadow = false;
    const land = kit.mesh(root, new PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
      kit.material({ color: 0x6f7a52, roughness: 0.95 }), 0, 19.9, 0);
    land.castShadow = false;
  }

  // Actors.
  const scooterHolder = new Group();
  scooterHolder.name = 'arrival-scooter';
  const trailer: TrailerModel = createTrailerModel();
  const suitcase: Suitcase = createSuitcase(kit);
  const dressed: DressedSuitcase = dressSuitcase(kit, suitcase);
  const key = createKey(kit);
  key.scale.setScalar(1.6);
  const bowler = createBeltBowler(kit);
  const sign: SealSign = createSealSign(kit);
  forecourtAnchor.add(scooterHolder, trailer.object, suitcase.object, key, bowler, sign.mesh);
  const nodeBox = createNodeBox(kit);
  nodeBox.position.set(-0.06, 0.365, 0.02);
  nodeBox.rotation.y = 0.25;
  trailer.node(TRAILER_NODES.crate).add(nodeBox);
  const gigi: CharacterAvatar = createCharacterAvatar({
    name: 'gigi',
    url: `${baseUrl}models/gigi.glb`,
  });
  gigi.object.name = 'arrival-gigi';
  const builder: CharacterAvatar = createBuilderAvatar(baseUrl);
  builder.object.name = 'arrival-builder';
  forecourtAnchor.add(gigi.object, builder.object);
  const gigiArms: ArmGestures = createArmGestures(gigi.object);
  const builderArms: ArmGestures = createArmGestures(builder.object);
  const riderRig: RiderRig = createRiderRig(builder.object);
  let scooterModel: ScooterModel | null = null;
  let bystanders: Bystanders | null = null;
  let scooter: Group | null = null;
  let disposed = false;

  const ready = Promise.all([
    loadScooterModel(`${baseUrl}${SCOOTER.modelPath}`).then((model) => {
      if (disposed) {
        model.dispose();
        return;
      }
      scooterModel = model;
      scooter = model.instantiate();
      scooter.rotation.order = 'YXZ';
      scooterHolder.add(scooter);
    }),
    gigi.ready,
    builder.ready,
    loadBystanders(baseUrl, forecourtAnchor).then((people) => {
      if (disposed) people.dispose();
      else bystanders = people;
    }),
  ]).then(() => undefined);

  const follower: TrailerFollower = createTrailerFollower(trailer.object, () => 0, {
    wheels: trailer.wheels,
  });
  const towPose = (x: number, z: number, heading: number, y = 0): TowPose => ({
    x,
    y,
    z,
    heading,
  });
  follower.place(towPose(MARK.scooter.x, MARK.scooter.z, MARK.scooter.heading));

  const world = new Vector3();
  const local = new Vector3();
  const temp = new Vector3();
  const quat = new Quaternion();
  let gigiYaw = 2.6;
  let builderYaw = 0;
  let wheelSpin = 0;
  let lastT = -1;
  let antennaFall: { x: number; y: number; z: number; t0: number } | null = null;
  const antenna = trailer.node(TRAILER_NODES.looseAntenna);
  const antennaHome = {
    parent: antenna.parent,
    position: antenna.position.clone(),
    quaternion: antenna.quaternion.clone(),
  };

  function poseScooter(x: number, y: number, z: number, heading: number, riding: boolean,
    pitch = 0): void {
    scooterHolder.position.set(x, y + SCOOTER.groundClearanceM, z);
    scooterHolder.rotation.set(0, 0, 0);
    if (!scooter || !scooterModel) return;
    scooter.position.set(0, 0, 0);
    scooter.rotation.set(-pitch, heading, riding ? 0 : SCOOTER.park.leanRad);
    const steer = riding ? 0 : SCOOTER.park.steerRad;
    scooter.getObjectByName(SCOOTER_NODES.steer)?.quaternion.copy(
      quat.setFromAxisAngle(scooterModel.steerAxis, -steer),
    );
    for (const name of [SCOOTER_NODES.frontWheel, SCOOTER_NODES.rearWheel]) {
      const wheel = scooter.getObjectByName(name);
      if (wheel) wheel.rotation.x = wheelSpin;
    }
    const stand = scooter.getObjectByName(SCOOTER_NODES.stand);
    if (stand) stand.visible = !riding;
  }

  /** Seat the builder on the scooter as vehicles/index.ts does for the player. */
  function seatBuilder(): void {
    if (!scooter) return;
    const seat = scooter.getObjectByName(SCOOTER_NODES.seat) ?? scooter;
    if (builder.object.parent !== seat) seat.add(builder.object);
    const info = builder.info();
    const { hipAboveSeatM, seatBackM, seatLeanRad } = SCOOTER.rider;
    builder.object.position.set(0, hipAboveSeatM - info.rideHipHeightM, -seatBackM);
    builder.object.rotation.set(seatLeanRad, 0, 0);
  }

  function standIn(figure: CharacterAvatar, parent: Object3D): void {
    if (figure.object.parent !== parent) parent.add(figure.object);
    figure.object.rotation.set(0, figure.object.rotation.y, 0);
  }

  /** World position of a point given in a parent's frame. */
  function toWorld(parent: Object3D, x: number, y: number, z: number, out: Vector3): Vector3 {
    parent.updateWorldMatrix(true, false);
    return out.set(x, y, z).applyMatrix4(parent.matrixWorld);
  }

  function frameCamera(anchor: Object3D, key3: Key3): PhotoPose {
    const pos = toWorld(anchor, ...key3.pos, world);
    const look = toWorld(anchor, ...key3.look, temp);
    return { x: pos.x, y: pos.y, z: pos.z, lookX: look.x, lookY: look.y, lookZ: look.z,
      fov: key3.fov };
  }

  function updateForecourt(t: number, dt: number): PhotoPose {
    const slow = t > 21.8 && t < 24.4 ? 0.45 : 1;
    const animDt = dt * slow;
    bystanders?.update(animDt);
    // Scooter and trailer parked at the kerb.
    poseScooter(MARK.scooter.x, 0, MARK.scooter.z, MARK.scooter.heading, false);
    follower.place(towPose(MARK.scooter.x, MARK.scooter.z, MARK.scooter.heading));
    trailer.object.updateMatrixWorld(true);

    // Doors open when the builder comes near.
    const walk = samplePath(BUILDER_PATH, t);
    forecourt.setDoors(doorsOpenAt(t));

    // Builder: walks out, waits, catches the key, walks to the scooter.
    gigiArms.restore();
    builderArms.restore();
    riderRig.restore();
    standIn(builder, forecourtAnchor);
    builder.setPose('stand', true);
    if (walk.heading !== null) builderYaw = turnTowards(builderYaw, walk.heading, 8, dt);
    else {
      const face = Math.atan2(MARK.gigiLoad.x - walk.x, MARK.gigiLoad.z - walk.z);
      if (t > 12.6 && t < 25.1) builderYaw = turnTowards(builderYaw, face, 3, dt);
    }
    builder.object.position.set(walk.x, 0, walk.z);
    builder.object.rotation.y = builderYaw;
    builder.tick(animDt, walk.speed);

    // Gigi: waits by the scooter, loads the suitcase, pats the machine, throws, climbs in.
    const climbStart = 24.9;
    const climbEnd = 26.3;
    const g = samplePath(GIGI_PATH, t);
    if (t < climbStart) {
      standIn(gigi, forecourtAnchor);
      gigi.setPose('stand', true);
      let face = Math.atan2(walk.x - g.x, walk.z - g.z);
      if (t > 18.9 && t < 20.8) {
        trailer.node(TRAILER_NODES.espresso).getWorldPosition(world);
        forecourtAnchor.worldToLocal(world);
        face = Math.atan2(world.x - g.x, world.z - g.z);
      }
      if (g.heading !== null) face = g.heading;
      gigiYaw = turnTowards(gigiYaw, face, g.heading !== null ? 8 : 3, dt);
      gigi.object.position.set(g.x, 0, g.z);
      gigi.object.rotation.y = gigiYaw;
      gigi.tick(animDt, g.speed);
    } else if (t < climbEnd) {
      standIn(gigi, forecourtAnchor);
      const k = smooth((t - climbStart) / (climbEnd - climbStart));
      const seatWorld = trailer.node(TRAILER_NODES.seat).getWorldPosition(world);
      forecourtAnchor.worldToLocal(local.copy(seatWorld));
      gigi.setPose(k > 0.55 ? 'ride' : 'stand');
      const seatedLift = k > 0.55 ? 0.1 - gigi.info().rideHipHeightM + local.y : 0;
      gigi.object.position.set(
        MARK.gigiLoad.x + (local.x - MARK.gigiLoad.x) * k,
        Math.sin(Math.PI * k) * 0.55 + seatedLift * k,
        MARK.gigiLoad.z + (local.z - MARK.gigiLoad.z) * k,
      );
      gigiYaw = turnTowards(gigiYaw, MARK.scooter.heading, 5, dt);
      gigi.object.rotation.y = gigiYaw;
      gigi.tick(animDt, 0);
    } else {
      seatPassenger(trailer, gigi);
      gigi.tick(animDt, 0);
    }

    // Gigi's sign with the player's seal, held up from the doors until he loads the case.
    const signUp = t >= 5 && t < 16.3;
    sign.mesh.visible = signUp;
    if (signUp) {
      const fx = Math.sin(gigiYaw);
      const fz = Math.cos(gigiYaw);
      sign.mesh.position.set(gigi.object.position.x + fx * 0.36, 1.22,
        gigi.object.position.z + fz * 0.36);
      sign.mesh.rotation.set(-0.12, gigiYaw, 0);
      for (const side of [-1, 1] as const) {
        toWorld(sign.mesh, side * 0.22, -0.06, 0, temp);
        gigiArms.reach(side > 0 ? 'left' : 'right', temp, 1);
      }
    }

    // Suitcase: on the belt, rolled out, parked, lifted into the trailer.
    suitcase.object.visible = true;
    const slot = trailer.node(TRAILER_NODES.suitcaseSlot).getWorldPosition(world);
    forecourtAnchor.worldToLocal(local.copy(slot));
    dressed.wag(t, t < 5 || t > 17.2 ? 1 : 0.3);
    bowler.visible = t < 5;
    if (t < 5) {
      const total = 2 * 6.4 + 2 * Math.PI * 1.15;
      const u = (6.4 + 1.15 * Math.PI + 1.5 + t * 0.55) / total;
      const point = forecourt.beltPoint(u);
      suitcase.object.position.set(point.x, point.y, point.z);
      suitcase.object.rotation.set(0, point.heading + Math.PI / 2, 0);
      suitcase.setHandle(0);
      // A lone bowler circles on the belt ahead of it (nearer the camera), unclaimed.
      const hat = forecourt.beltPoint(u + 1.3 / total);
      bowler.position.set(hat.x, hat.y + 0.005, hat.z);
      bowler.rotation.set(0, hat.heading + 0.6, 0);
    } else if (t < 12.6) {
      const right = { x: -Math.cos(builderYaw), z: Math.sin(builderYaw) };
      const back = { x: -Math.sin(builderYaw), z: -Math.cos(builderYaw) };
      suitcase.object.position.set(
        walk.x + right.x * 0.3 + back.x * 0.42,
        0,
        walk.z + right.z * 0.3 + back.z * 0.42,
      );
      suitcase.object.rotation.set(0, 0, 0);
      suitcase.object.rotation.order = 'YXZ';
      suitcase.object.rotation.y = builderYaw + Math.PI / 2;
      suitcase.object.rotation.z = walk.speed > 0.1 ? 0.38 : 0;
      suitcase.setHandle(1);
    } else if (t < 17.2) {
      const k = smooth((t - 12.6) / 0.7);
      const from = suitcase.object.position;
      suitcase.object.position.set(
        from.x + (MARK.suitcaseRest.x - from.x) * k,
        0,
        from.z + (MARK.suitcaseRest.z - from.z) * k,
      );
      suitcase.object.rotation.z *= 1 - k;
      suitcase.setHandle(1 - smooth((t - 13.5) / 0.6));
    } else {
      const k = smooth((t - 17.2) / 1.4);
      suitcase.object.position.set(
        MARK.suitcaseRest.x + (local.x - MARK.suitcaseRest.x) * k,
        local.y * k + Math.sin(Math.PI * k) * 0.75,
        MARK.suitcaseRest.z + (local.z - MARK.suitcaseRest.z) * k,
      );
      suitcase.object.rotation.set(0, MARK.scooter.heading * k, 0);
      suitcase.setHandle(0);
    }

    // Arm gestures after the clips.
    if (t > 16.9 && t < 18.9) {
      const w = smooth((t - 16.9) / 0.3) * (1 - smooth((t - 18.5) / 0.4));
      for (const side of [-1, 1] as const) {
        toWorld(suitcase.object, side * 0.24, 0.5, 0, temp);
        gigiArms.reach(side > 0 ? 'left' : 'right', temp, w);
      }
    }
    if (t > 19.2 && t < 20.9) {
      const w = smooth((t - 19.2) / 0.3) * (1 - smooth((t - 20.5) / 0.4));
      const bob = Math.max(Math.sin((t - 19.5) * 14), 0) * 0.05;
      toWorld(trailer.node(TRAILER_NODES.espresso), 0, 0.44 + bob, 0, temp);
      gigiArms.reach('right', temp, w);
    }
    // Key: in Gigi's hand, thrown in a slow arc, caught by the builder (always).
    const throwT = 22.0;
    const catchT = 24.0;
    key.visible = t > 20.6;
    if (t > 21.1 && t < 22.3) {
      const lift = smooth((t - 21.1) / 0.6) * (1 - smooth((t - 22.0) / 0.3));
      gigiArms.shoulder('right', temp);
      temp.y += 0.35 * lift + 0.05;
      forecourtAnchor.getWorldQuaternion(quat);
      world.set(Math.sin(gigiYaw), 0, Math.cos(gigiYaw)).applyQuaternion(quat);
      temp.addScaledVector(world, 0.15 + 0.3 * smooth((t - 21.7) / 0.3));
      gigiArms.reach('right', temp, smooth((t - 21.1) / 0.25) * (1 - smooth((t - 22.1) / 0.2)));
    }
    const from = gigiArms.hand('right', new Vector3());
    const to = builderArms.hand('right', new Vector3());
    if (t > catchT - 1.1 && t < catchT + 0.9 && to) {
      const w = smooth((t - (catchT - 1.1)) / 0.5) * (1 - smooth((t - catchT - 0.4) / 0.5));
      const target = t < catchT && from ? keyArc(from, t) : to.clone();
      builderArms.reach('right', target.add(temp.set(0, 0.05, 0)), w);
    }
    function keyArc(start: Vector3, now: number): Vector3 {
      const end = builderArms.shoulder('right', new Vector3()) ?? start;
      end.y -= 0.05;
      end.add(temp.set(Math.sin(builderYaw), 0, Math.cos(builderYaw)).multiplyScalar(0.45));
      const k = Math.min(Math.max((now - throwT) / (catchT - throwT), 0), 1);
      return start.clone().lerp(end, k).add(temp.set(0, Math.sin(Math.PI * k) * 0.6, 0));
    }
    if (t < throwT && from) {
      forecourtAnchor.worldToLocal(local.copy(from));
      key.position.copy(local);
      key.rotation.set(0, 0, 0);
    } else if (t < catchT && from) {
      forecourtAnchor.worldToLocal(local.copy(keyArc(from, t)));
      key.position.copy(local);
      key.rotation.set((t - throwT) * 7, (t - throwT) * 3, 0);
    } else if (to) {
      forecourtAnchor.worldToLocal(local.copy(to));
      key.position.copy(local);
      key.visible = t < 26.6;
    }

    const shot = shotAt(t).nr;
    const keys = CAMERA[shot] ?? CAMERA[24];
    const cam = cameraFromKeys(keys, t);
    if (shot === 24 && t < 24.6) {
      const k = smooth((t - 21.5) / 1);
      cam.look = [cam.look[0], cam.look[1], cam.look[2]];
      const keyLocal = key.position;
      cam.look[0] += (keyLocal.x - cam.look[0]) * k * 0.6;
      cam.look[1] += (keyLocal.y - cam.look[1]) * k * 0.6;
      cam.look[2] += (keyLocal.z - cam.look[2]) * k * 0.6;
    }
    return frameCamera(forecourtAnchor, cam);
  }

  function updateCoast(t: number, dt: number): PhotoPose {
    const sx = coastScooterX(t);
    const bumpK = Math.exp(-(((sx - COAST.bumpX) / 0.8) ** 2));
    const lift = bumpK * 0.06;
    wheelSpin = (wheelSpin + (COAST_SPEED_MPS * Math.max(dt, 0)) / 0.27) % (Math.PI * 2);
    if (scooterHolder.parent !== coastAnchor) {
      coastAnchor.add(scooterHolder, trailer.object, suitcase.object, key);
      follower.place(towPose(sx, COAST_LANE_Z, -Math.PI / 2));
    }
    key.visible = false;
    gigiArms.restore();
    builderArms.restore();
    riderRig.restore();
    poseScooter(sx, lift, COAST_LANE_Z, -Math.PI / 2, true, bumpK * 0.05);
    if (t < lastT || lastT < ARRIVAL_SHOTS[5].startS) {
      follower.place(towPose(sx, COAST_LANE_Z, -Math.PI / 2));
    }
    follower.update(towPose(sx, COAST_LANE_Z, -Math.PI / 2, lift));
    // Suitcase rides in its slot.
    const slot = trailer.node(TRAILER_NODES.suitcaseSlot);
    if (suitcase.object.parent !== slot) slot.add(suitcase.object);
    suitcase.object.position.set(0, 0, 0);
    suitcase.object.rotation.set(0, 0, 0);
    suitcase.setHandle(0);

    builder.setPose('ride', true);
    seatBuilder();
    builder.tick(dt, 0);
    if (scooter) riderRig.apply(scooter);
    seatPassenger(trailer, gigi);
    gigi.tick(dt, 0);
    if (t > 27.8 && t < 30.2) {
      const point = Math.sin((t - 27.8) * 2.2) > 0 ? 1 : -1;
      gigiArms.shoulder('right', temp);
      temp.add(world.set(0, 0.25, 0));
      temp.z += point * 0.55;
      temp.x -= 0.4;
      gigiArms.reach('right', temp, smooth((t - 27.8) / 0.3) * (1 - smooth((t - 29.9) / 0.3)));
    }

    // The loose antenna falls off at the bump and stays on the road.
    const bumpT = ARRIVAL_SHOTS[5].startS + (COAST_START_X - COAST.bumpX) / COAST_SPEED_MPS;
    if (t >= bumpT && !antennaFall) {
      const start = antenna.getWorldPosition(world);
      coastAnchor.worldToLocal(start);
      antennaFall = { x: start.x, y: start.y, z: start.z, t0: bumpT };
      coastAnchor.add(antenna);
    }
    if (t < bumpT && antennaFall) {
      antennaFall = null;
      antennaHome.parent?.add(antenna);
      antenna.position.copy(antennaHome.position);
      antenna.quaternion.copy(antennaHome.quaternion);
    }
    if (antennaFall) {
      const s = t - antennaFall.t0;
      const vx = -COAST_SPEED_MPS * 0.7;
      const vy = 2.2;
      const landS = (vy + Math.sqrt(vy * vy + 2 * 9.81 * antennaFall.y)) / 9.81;
      const air = Math.min(s, landS);
      const slide = Math.max(s - landS, 0);
      const slideS = Math.min(slide, 0.9);
      antenna.position.set(
        antennaFall.x + vx * air + vx * 0.5 * (slideS - (slideS * slideS) / 1.8),
        Math.max(antennaFall.y + vy * air - 4.905 * air * air, 0.03),
        antennaFall.z + 0.8 * air,
      );
      antenna.rotation.set(0, 0.4, Math.min(s * 9, Math.PI / 2 + 0.05) * 1);
    }
    return frameCamera(coastAnchor, coastCamera(t, sx));
  }

  const arrival: ArrivalScene = {
    scene,
    root,
    ready,
    durationS: ARRIVAL_END_S,
    update(t: number, dt: number): ArrivalFrame {
      const shot = shotAt(t);
      const fade = fadeAt(t);
      let camera: PhotoPose | null = null;
      if (!shot.world) {
        root.visible = true;
        forecourtAnchor.visible = t < ARRIVAL_SHOTS[5].startS;
        coastAnchor.visible = !forecourtAnchor.visible;
        camera = forecourtAnchor.visible ? updateForecourt(t, dt) : updateCoast(t, dt);
        if (own.sun) {
          own.sun.target.position.set(camera.lookX, camera.lookY, camera.lookZ);
          own.sun.position.set(camera.lookX - 40, camera.lookY + 60, camera.lookZ + 25);
        }
      } else {
        root.visible = false;
        if (options.handover && t < ARRIVAL_PLAYABLE_S) {
          camera = bayRevealPose(options.handover, (t - ARRIVAL_WORLD_S) / 6);
        } else if (options.handover && t < ARRIVAL_PLAYABLE_S + 1e-3) {
          camera = followCameraPose(options.handover);
        }
      }
      lastT = t;
      return { shot: shot.nr, world: shot.world, playable: t >= ARRIVAL_PLAYABLE_S, camera,
        fade };
    },
    setSeal(seed: string): void {
      sign.setSeal(seed);
    },
    anchor(id: string): Vector3 | null {
      if (!root.visible) return null;
      if (id === 'HAND') return builderArms.hand('right', new Vector3());
      if (id === 'BOWLER') return bowler.visible ? bowler.getWorldPosition(new Vector3()) : null;
      if (id === 'SIGN') {
        return sign.mesh.visible ? sign.mesh.getWorldPosition(new Vector3()) : null;
      }
      const figure = id === 'GIGI' ? gigi : id === 'PLAYER' ? builder : null;
      if (!figure) return null;
      const head = figure.object.getWorldPosition(new Vector3());
      head.y += 1.7;
      return head;
    },
    dispose(): void {
      disposed = true;
      root.removeFromParent();
      for (const light of own.lights) light.removeFromParent();
      own.sun?.dispose();
      own.environment?.dispose();
      if (own.environment) scene.environment = null;
      gigi.dispose();
      builder.dispose();
      bystanders?.dispose();
      trailer.dispose();
      scooterModel?.dispose();
      kit.dispose();
    },
  };
  return arrival;
}

/** Longest wait for the airport patch before the forecourt stands on the backdrop alone. */
const PATCH_WAIT_MS = 20000;

/**
 * Ground for the sets: the airport patch where it reaches, else the island the world shows
 * (the collage, or the 80 m real backdrop without one).
 */
async function arrivalGround(ctx: CinematicContext): Promise<GroundAt> {
  const backdrop =
    arrivalIsland(ctx.stageScene).groundAt ??
    (await loadBackdropGround(`${ctx.assetBaseUrl}world/`).catch(() => null));
  const timeout = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), PATCH_WAIT_MS);
  });
  const approach = await Promise.race([whenApproachSettled(), timeout]);
  const patch = approach?.patch ?? null;
  return (x: number, z: number): number => {
    const [west, north, east, south] = patch?.bounds ?? [0, 0, 0, 0];
    if (patch && x > west && x < east && z > north && z < south) return patch.groundAt(x, z);
    return backdrop ? backdrop(x, z) : 0;
  };
}

/** Engine entry: act 4 on the world stage (shots 20 to 27), own camera until the handover. */
export function createScene(): CinematicScene {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 40000);
  camera.name = 'arrival-camera';
  let act: ArrivalScene | null = null;
  let filming = true;
  let context: CinematicContext | null = null;
  /** Act time of the last frame, for the animation step of the next. */
  let lastActS = -1;
  /** Drawn insets of the chapter by 'shot.panel', built once (the seal ones per seed). */
  const insets = new Map<string, HTMLElement>();
  const doors = { view: null as ReturnType<typeof createDoorBreak> | null };
  let insetSeed = '';
  const inset = (key: string, build: () => HTMLElement): HTMLElement => {
    let node = insets.get(key);
    if (!node) {
      node = build();
      insets.set(key, node);
    }
    return node;
  };
  return {
    id: 'arrival',
    get camera(): PerspectiveCamera | null {
      return filming ? camera : null;
    },
    async init(ctx: CinematicContext): Promise<void> {
      if (!ctx.world) throw new Error('arrival: needs the world stage');
      context = ctx;
      const groundAt = await arrivalGround(ctx);
      const island = arrivalIsland(ctx.stageScene);
      act = createArrivalScene({
        baseUrl: ctx.assetBaseUrl,
        host: {
          scene: ctx.stageScene,
          groundAt,
          offsets: { forecourt: island.forecourt, coast: island.coast },
        },
        handover: arrivalPlan(ctx.world) ?? undefined,
        rng: ctx.rng('act'),
      });
      ctx.root.add(act.root);
      await act.ready;
    },
    update(timeS: number, dt: number): void {
      if (!act || !context) return;
      // Act time from the shot on the timeline (one table, arrival/script.ts). The clips run on
      // the frame time, slowed with the act, so a held act still breathes.
      const { shot, localS } = context.locate(timeS);
      const actS = arrivalActTime(shot.id, localS);
      const rate = Math.min(Math.max(arrivalActRate(shot.id, localS), 0.35), 1);
      const step = dt > 0 && lastActS >= 0 && actS >= lastActS ? Math.min(dt, 0.1) * rate : 0;
      lastActS = actS;
      act.setSeal(context.results().glyphSeed);
      const frame = act.update(actS, step);
      filming = frame.camera !== null && !frame.playable;
      const pose = frame.camera;
      if (!pose) return;
      camera.position.set(pose.x, pose.y, pose.z);
      camera.up.set(0, 1, 0);
      camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
      const fov = pose.fov ?? camera.fov;
      if (Math.abs(camera.fov - fov) > 1e-4) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
    anchor(id: string): Anchor | null {
      const position = act?.anchor(id) ?? null;
      if (!position) return null;
      if (id === 'HAND') return { position, radiusM: 0.06 };
      if (id === 'BOWLER' || id === 'SIGN') return { position, radiusM: 0.12 };
      return { position, radiusM: 0.16, face: true };
    },
    faces: (): readonly string[] => ['GIGI', 'PLAYER'],
    page(shotId: string, panelId: string, localS: number): HTMLElement | null {
      const key = `${shotId}.${panelId}`;
      const seed = context?.results().glyphSeed ?? '';
      if (seed !== insetSeed) {
        // The player's seal changed (SEAL! ended): draw the sign and the stone anew.
        insetSeed = seed;
        for (const id of ['s22.sign', 's22.stone']) {
          insets.get(id)?.remove();
          insets.delete(id);
        }
      }
      switch (key) {
        case 's21.break': {
          doors.view ??= createDoorBreak();
          doors.view.update(doorsOpenAt(arrivalActTime('s21', localS)));
          return doors.view.element;
        }
        case 's22.sign':
          return inset(key, () => createSign(seed));
        case 's22.stone':
          return inset(key, () => createStone(seed));
        case 's26b.phone':
          return inset(key, createPhoneNote);
        case 's26b.lens':
          return inset(key, createLens);
        default:
          return null;
      }
    },
    dispose(): void {
      act?.dispose();
      act = null;
      context = null;
      for (const node of insets.values()) node.remove();
      insets.clear();
      doors.view?.element.remove();
      doors.view = null;
    },
  };
}
