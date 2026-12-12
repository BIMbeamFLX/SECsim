/**
 * Act 4 of the intro (docs/INTRO.md chapter 7, arrival v3 in docs/ARRIVAL-V3.md 3.1): baggage
 * hall, terminal exit on a Sunday, an empty forecourt where a tour bus swallows a cruise group,
 * the seal sign on an easel that nobody holds, the note from yo, the swap at Dona Graça's
 * kiosk, the orange scooter with the trailer and a note on the seat, the coast road alone, then
 * the bay world and the handover to play. The sets stand in a host scene (the game world, for
 * real backdrop and light) or in an own scene with own lights. update(t) poses everything for
 * act time t; the engine entry maps each timeline shot onto act time (arrival/script.ts) and
 * draws the insets of the chapter (art/insets.ts).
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
import { CAST } from '../../npc/cast';
import { STORY_HEIGHTS, storyFigureFile } from '../../npc/storyFigures';
import { type CharacterAvatar, createBuilderAvatar } from '../../player/avatar';
import { turnTowards } from '../../player/avatar/locomotion';
import type { PhotoPose } from '../../player/camera';
import { createRng, type Rng } from '../../util/random';
import { SCOOTER } from '../../vehicles/config';
import { loadScooterModel, SCOOTER_NODES, type ScooterModel } from '../../vehicles/model';
import { createRiderRig, type RiderRig } from '../../vehicles/rider';
import { createTrailerFollower, type TowPose, type TrailerFollower } from '../../vehicles/trailer';
import {
  createDoorBreak,
  createPhoneNote,
  createSeatNote as createSeatNoteInset,
  createSign,
  createStone,
} from '../art/insets';
import { createTrailerModel, TRAILER_NODES, type TrailerModel } from '../assets/trailer';
import type { Anchor, CinematicContext, CinematicScene } from '../engine/types';
import { dressExtra } from '../extras';
import { lineText } from '../script/text';
import { ensureArrivalIsland, whenApproachSettled } from './approach';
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
import { createEasel, createKiosk, createSeatNote, createTourBus, KIOSK, TOUR_BUS }
  from './arrival/kiosk';
import { createKit, type Kit } from './arrival/kit';
import { arrivalPlan } from './arrival/plan';
import { createSuitcase, type Suitcase } from './arrival/props';
import {
  ARRIVAL_END_S,
  ARRIVAL_PLAYABLE_S,
  ARRIVAL_SHOTS,
  ARRIVAL_WORLD_S,
  arrivalActRate,
  arrivalActTime,
  COAST_START_S,
  doorsOpenAt,
  fadeAt,
  KIOSK_END_S,
  shotAt,
} from './arrival/script';
import { type Figure, loadCastFigure, loadFigure } from './office/figure';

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
  /** World position for lettering: PLAYER, BOWLER, SIGN, KIOSK, BUS. */
  anchor(id: string): Vector3 | null;
  /** Put a seal on the sign (the player's, from SEAL!, or the default). */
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

/** Camera keys per set camera, in the frame of the forecourt. */
const CAMERA: Record<'belt' | 'doors' | 'forecourt' | 'note' | 'kiosk' | 'scooter',
  readonly Key3[]> = {
  belt: [
    { t: 0, pos: [1.6, 0.72, -16.95], look: [7, 0.55, -16.15], fov: 34 },
    { t: 5, pos: [2.0, 0.7, -16.95], look: [6.4, 0.55, -16.15], fov: 32 },
  ],
  doors: [
    { t: 5, pos: [0.55, 1.75, -13.2], look: [0, 1.4, -2], fov: 50 },
    { t: 9, pos: [0.4, 1.7, -10.6], look: [0, 1.3, -2], fov: 50 },
  ],
  // From the kerb: the empty forecourt, the bus leaving to the left, the sign by the trailer.
  forecourt: [
    { t: 9, pos: [4.8, 1.7, 3.4], look: [-3.4, 1.1, -0.9], fov: 52 },
    { t: 16, pos: [3.4, 1.6, 2.6], look: [-2.4, 1.0, -1.4], fov: 46 },
  ],
  note: [
    { t: 16, pos: [0.75, 1.5, -4.0], look: [-0.6, 1.2, -2.5], fov: 40 },
    { t: 19, pos: [0.6, 1.5, -3.8], look: [-0.6, 1.2, -2.5], fov: 38 },
  ],
  // From the front left of the kiosk: Dona Graça at her window, the player at the counter.
  kiosk: [
    { t: 19, pos: [0.1, 1.7, -0.9], look: [3.2, 1.95, -3.0], fov: 46 },
    { t: KIOSK_END_S, pos: [0.4, 1.65, -1.1], look: [3.2, 1.95, -3.0], fov: 42 },
  ],
  scooter: [
    { t: KIOSK_END_S, pos: [1.6, 1.7, -4.6], look: [-1.5, 0.8, -0.8], fov: 46 },
    { t: COAST_START_S, pos: [0.4, 1.5, -3.7], look: [-2.3, 0.85, -0.5], fov: 42 },
  ],
};

/** The set camera at act time t. */
function cameraKeysAt(t: number): readonly Key3[] {
  const nr = shotAt(t).nr;
  if (nr === 20) return CAMERA.belt;
  if (nr === 21) return CAMERA.doors;
  if (nr === 22) return CAMERA.forecourt;
  if (nr === 23) return CAMERA.note;
  return t < KIOSK_END_S ? CAMERA.kiosk : CAMERA.scooter;
}

/** Marks of the forecourt choreography, set frame. */
const MARK = {
  scooter: { x: -2.6, z: -0.3, heading: -Math.PI / 2 },
  /** Where the player reads the note (out of the doors, left of the path). */
  builderEnd: { x: -0.55, z: -2.55 },
  /** The kiosk, its counter facing -x, and where the player and Dona Graça stand at it. */
  kiosk: { x: 3.4, z: -2.9 },
  counter: { x: 3.4 - KIOSK.widthM / 2 - 0.45, z: -2.85 },
  graca: { x: 3.2, z: -2.95 },
  /** Beside the trailer, where the case goes in. */
  load: { x: -0.75, z: -1.55 },
  /** Beside the scooter, reading the seat note. */
  seat: { x: -2.5, z: -1.15 },
  /** The easel with the seal sign at the tail of the trailer, facing the doors. */
  easel: { x: 0.55, z: -1.25 },
  /** The tour bus at the kerb, its door near the nose, and where the cruise group waits. */
  bus: { x: -11.5, z: 3.4 },
} as const;

/** Act times of the player's beats. */
const BEAT = {
  /** Lifts the case into the trailer. */
  loadFrom: 23.1,
  loadTo: 24.2,
  /** Sits on the scooter. */
  mount: 25.9,
  /** The bus starts and is gone. */
  busGo: 12.6,
  busGone: 16,
} as const;

/** Player walk: [t, x, z]. */
const BUILDER_PATH: readonly Vec3[] = [
  [5, 0.15, -10.2],
  [9, 0.12, -6.4],
  [12.6, MARK.builderEnd.x, MARK.builderEnd.z],
  [19, MARK.builderEnd.x, MARK.builderEnd.z],
  [20.4, MARK.counter.x, MARK.counter.z],
  [21.7, MARK.counter.x, MARK.counter.z],
  [23.0, MARK.load.x, MARK.load.z],
  [24.3, MARK.load.x, MARK.load.z],
  [25.2, MARK.seat.x, MARK.seat.z],
];

/**
 * The cruise group: [x, z] beside the bus door, when each one gets in, and which intro figure
 * it is: the last one in is the guide who herds them (speaker GUIDE, keeps colour), the rest
 * are grey extras (cinematic/extras.ts).
 */
const TOURISTS: readonly { x: number; z: number; inS: number; yaw: number; figure: string }[] = [
  { x: MARK.bus.x + TOUR_BUS.doorX + 0.6, z: 1.15, inS: 10.4, yaw: -2.4, figure: 'tourist' },
  { x: MARK.bus.x + TOUR_BUS.doorX + 1.5, z: 0.65, inS: 11.2, yaw: -2.0, figure: 'tourist' },
  { x: MARK.bus.x + TOUR_BUS.doorX + 2.3, z: 1.35, inS: 12.0, yaw: -1.7, figure: 'cruise-guide' },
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

/** Where the bus nose has moved to at act time t: it pulls away along -x. */
export function busOffsetX(t: number): number {
  const s = Math.max(t - BEAT.busGo, 0);
  return -0.5 * 2.2 * s * s;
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
  return COAST_START_X - COAST_SPEED_MPS * (t - COAST_START_S);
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

  // Props of the empty forecourt: the kiosk, the tour bus, the easel with the seal sign.
  const kiosk = createKiosk(kit, lineText('arrival.s23.kiosk'));
  kiosk.position.set(MARK.kiosk.x, 0, MARK.kiosk.z);
  const bus = createTourBus(kit, lineText('arrival.s22.bus'));
  const easel = createEasel(kit);
  easel.position.set(MARK.easel.x, 0, MARK.easel.z);
  easel.rotation.y = Math.PI - 0.2;
  forecourtAnchor.add(kiosk, bus, easel);

  // Actors.
  const scooterHolder = new Group();
  scooterHolder.name = 'arrival-scooter';
  const trailer: TrailerModel = createTrailerModel();
  const suitcase: Suitcase = createSuitcase(kit);
  const dressed: DressedSuitcase = dressSuitcase(kit, suitcase);
  const bowler = createBeltBowler(kit);
  const sign: SealSign = createSealSign(kit);
  sign.mesh.name = 'arrival-seal-sign';
  sign.mesh.visible = true;
  sign.mesh.position.set(0, 1.12, 0.03);
  sign.mesh.rotation.set(-0.12, 0, 0);
  easel.add(sign.mesh);
  forecourtAnchor.add(scooterHolder, trailer.object, suitcase.object, bowler);
  const nodeBox = createNodeBox(kit);
  nodeBox.position.set(-0.06, 0.365, 0.02);
  nodeBox.rotation.y = 0.25;
  trailer.node(TRAILER_NODES.crate).add(nodeBox);
  const seatNote = createSeatNote(kit);
  const builder: CharacterAvatar = createBuilderAvatar(baseUrl);
  builder.object.name = 'arrival-builder';
  forecourtAnchor.add(builder.object);
  const builderArms: ArmGestures = createArmGestures(builder.object);
  const riderRig: RiderRig = createRiderRig(builder.object);
  let scooterModel: ScooterModel | null = null;
  let bystanders: Bystanders | null = null;
  let scooter: Group | null = null;
  let disposed = false;
  /** Dona Graça behind the counter and the cruise group by the bus (invented cast figures). */
  let graca: Figure | null = null;
  const tourists: (Figure | null)[] = TOURISTS.map(() => null);
  const figures: Figure[] = [];
  const keepFigure = (figure: Figure): Figure | null => {
    if (disposed) {
      figure.dispose();
      return null;
    }
    figures.push(figure);
    forecourtAnchor.add(figure.object);
    return figure;
  };
  const optional = <T>(promise: Promise<T>): Promise<T | null> =>
    promise.catch((error: unknown) => {
      console.warn('arrival figure skipped:', error);
      return null;
    });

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
      const seat = scooter.getObjectByName(SCOOTER_NODES.seat) ?? scooter;
      seat.add(seatNote);
      seatNote.position.set(0, 0.04, 0.02);
      seatNote.rotation.y = 0.4;
    }),
    builder.ready,
    loadBystanders(baseUrl, forecourtAnchor).then((people) => {
      if (disposed) people.dispose();
      else bystanders = people;
    }),
    optional(loadFigure(baseUrl, storyFigureFile('graca'), STORY_HEIGHTS.graca, 'stand')).then((figure) => {
      graca = figure ? keepFigure(figure) : null;
    }),
    ...TOURISTS.map((spot, i) =>
      optional(loadCastFigure(baseUrl, CAST.tourist, 'stand', i + 2)).then((figure) => {
        if (figure) dressExtra(figure.object, spot.figure, 'arrival', `cruise:${i}`);
        tourists[i] = figure ? keepFigure(figure) : null;
      }),
    ),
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
  let builderYaw = 0;
  let wheelSpin = 0;
  let lastT = -1;
  /** Where the case stood when the player let go of it (it rolls behind him until then). */
  const caseRest = new Vector3();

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

  /** The bus and its cruise group: they get in one by one, then the bus pulls away. */
  function updateBus(t: number, dt: number): void {
    const dx = busOffsetX(t);
    bus.position.set(MARK.bus.x + dx, FORECOURT.roadY, MARK.bus.z);
    bus.visible = t >= 5 && t < BEAT.busGone;
    TOURISTS.forEach((spot, i) => {
      const figure = tourists[i];
      if (!figure) return;
      const k = smooth((t - (spot.inS - 0.7)) / 0.7);
      const doorX = MARK.bus.x + TOUR_BUS.doorX;
      figure.object.visible = t >= 5 && t < spot.inS;
      figure.object.position.set(spot.x + (doorX - spot.x) * k, 0,
        spot.z + (MARK.bus.z - TOUR_BUS.widthM / 2 + 0.2 - spot.z) * k);
      figure.object.rotation.y = spot.yaw;
      figure.update(dt);
    });
  }

  function updateForecourt(t: number, dt: number): PhotoPose {
    const slow = t > 21.8 && t < 24.4 ? 0.45 : 1;
    const animDt = dt * slow;
    bystanders?.update(animDt);
    // Scooter and trailer parked at the kerb; the note on the seat until the player sits.
    poseScooter(MARK.scooter.x, 0, MARK.scooter.z, MARK.scooter.heading, t >= BEAT.mount);
    follower.place(towPose(MARK.scooter.x, MARK.scooter.z, MARK.scooter.heading));
    trailer.object.updateMatrixWorld(true);
    seatNote.visible = t < BEAT.mount - 0.3;
    updateBus(t, dt);

    // Dona Graça behind her counter, facing out.
    if (graca) {
      graca.object.position.set(MARK.graca.x, 0, MARK.graca.z);
      graca.object.rotation.y = -Math.PI / 2;
      graca.update(dt);
    }

    // Doors open when the player comes near.
    const walk = samplePath(BUILDER_PATH, t);
    forecourt.setDoors(doorsOpenAt(t));

    // The player: walks out, reads the note, swaps at the kiosk, loads the case, gets on.
    builderArms.restore();
    riderRig.restore();
    if (t >= BEAT.mount) {
      builder.setPose('ride', true);
      seatBuilder();
      builder.tick(dt, 0);
      if (scooter) riderRig.apply(scooter);
    } else {
      standIn(builder, forecourtAnchor);
      builder.setPose('stand', true);
      if (walk.heading !== null) builderYaw = turnTowards(builderYaw, walk.heading, 8, dt);
      else {
        // Standing: face the phone's direction, the counter or the seat.
        let face: number | null = null;
        // The note: phone in hand, half turned to the doors (the camera of s23).
        if (t > 12.6 && t < 19) face = Math.atan2(1, -1.45);
        else if (t >= 20.4 && t < 21.7) face = Math.PI / 2;
        else if (t >= 23 && t < 24.3) face = Math.atan2(MARK.load.x - walk.x, 1);
        else if (t >= 25.2) face = Math.atan2(MARK.scooter.x - walk.x, MARK.scooter.z - walk.z);
        if (face !== null) builderYaw = turnTowards(builderYaw, face, 3, dt);
      }
      builder.object.position.set(walk.x, 0, walk.z);
      builder.object.rotation.y = builderYaw;
      builder.tick(dt, walk.speed);
    }

    // The case: on the belt, rolled behind the player, then lifted into the trailer.
    suitcase.object.visible = true;
    const slotNode = trailer.node(TRAILER_NODES.suitcaseSlot);
    const slot = slotNode.getWorldPosition(world);
    forecourtAnchor.worldToLocal(local.copy(slot));
    dressed.wag(t, t < 5 || t > BEAT.loadTo ? 1 : 0.3);
    bowler.visible = t < 5;
    if (suitcase.object.parent !== forecourtAnchor) forecourtAnchor.add(suitcase.object);
    if (t < 5) {
      const total = forecourt.beltLengthM;
      const travelled = t * FORECOURT.beltMps;
      forecourt.moveBelt(travelled);
      const u = 0.5 + (1.5 + travelled) / total;
      const point = forecourt.beltPoint(u);
      suitcase.object.position.set(point.x, point.y, point.z);
      suitcase.object.rotation.set(0, point.heading + Math.PI / 2, 0);
      suitcase.setHandle(0);
      // A lone bowler circles on the belt ahead of it (nearer the camera), unclaimed.
      const hat = forecourt.beltPoint(u + 1.3 / total);
      bowler.position.set(hat.x, hat.y + 0.005, hat.z);
      bowler.rotation.set(0, hat.heading + 0.6, 0);
    } else if (t < BEAT.loadFrom) {
      const right = { x: -Math.cos(builderYaw), z: Math.sin(builderYaw) };
      const back = { x: -Math.sin(builderYaw), z: -Math.cos(builderYaw) };
      suitcase.object.position.set(
        walk.x + right.x * 0.3 + back.x * 0.42,
        0,
        walk.z + right.z * 0.3 + back.z * 0.42,
      );
      suitcase.object.rotation.order = 'YXZ';
      suitcase.object.rotation.set(0, builderYaw + Math.PI / 2, walk.speed > 0.1 ? 0.38 : 0);
      suitcase.setHandle(1);
      caseRest.copy(suitcase.object.position);
    } else {
      const k = smooth((t - BEAT.loadFrom) / (BEAT.loadTo - BEAT.loadFrom));
      suitcase.object.position.set(
        caseRest.x + (local.x - caseRest.x) * k,
        local.y * k + Math.sin(Math.PI * k) * 0.6,
        caseRest.z + (local.z - caseRest.z) * k,
      );
      suitcase.object.rotation.set(0, MARK.scooter.heading * k, 0);
      suitcase.setHandle(0);
    }
    // Both hands on the case while it goes up.
    if (t > BEAT.loadFrom - 0.2 && t < BEAT.loadTo + 0.2) {
      const w = smooth((t - BEAT.loadFrom + 0.2) / 0.3) * (1 - smooth((t - BEAT.loadTo) / 0.3));
      for (const side of [-1, 1] as const) {
        toWorld(suitcase.object, side * 0.24, 0.5, 0, temp);
        builderArms.reach(side > 0 ? 'left' : 'right', temp, w);
      }
    }
    // The phone in the right hand while the note is read.
    if (t > 16 && t < 19.2) {
      const w = smooth((t - 16) / 0.4) * (1 - smooth((t - 18.8) / 0.4));
      if (builderArms.shoulder('right', temp)) {
        forecourtAnchor.getWorldQuaternion(quat);
        world.set(Math.sin(builderYaw), 0, Math.cos(builderYaw)).applyQuaternion(quat);
        temp.addScaledVector(world, 0.32);
        temp.y -= 0.12;
        builderArms.reach('right', temp, w);
      }
    }

    return frameCamera(forecourtAnchor, cameraFromKeys(cameraKeysAt(t), t));
  }

  function updateCoast(t: number, dt: number): PhotoPose {
    const sx = coastScooterX(t);
    const bumpK = Math.exp(-(((sx - COAST.bumpX) / 0.8) ** 2));
    const lift = bumpK * 0.06;
    wheelSpin = (wheelSpin + (COAST_SPEED_MPS * Math.max(dt, 0)) / 0.27) % (Math.PI * 2);
    if (scooterHolder.parent !== coastAnchor) {
      coastAnchor.add(scooterHolder, trailer.object);
      follower.place(towPose(sx, COAST_LANE_Z, -Math.PI / 2));
    }
    builderArms.restore();
    riderRig.restore();
    poseScooter(sx, lift, COAST_LANE_Z, -Math.PI / 2, true, bumpK * 0.05);
    if (t < lastT || lastT < COAST_START_S) {
      follower.place(towPose(sx, COAST_LANE_Z, -Math.PI / 2));
    }
    follower.update(towPose(sx, COAST_LANE_Z, -Math.PI / 2, lift));
    // The case rides in its slot.
    const slot = trailer.node(TRAILER_NODES.suitcaseSlot);
    if (suitcase.object.parent !== slot) slot.add(suitcase.object);
    suitcase.object.position.set(0, 0, 0);
    suitcase.object.rotation.set(0, 0, 0);
    suitcase.setHandle(0);
    seatNote.visible = false;

    builder.setPose('ride', true);
    seatBuilder();
    builder.tick(dt, 0);
    if (scooter) riderRig.apply(scooter);
    return frameCamera(coastAnchor, coastCamera(t, sx));
  }

  /** Back to the forecourt after a seek into it: the rig leaves the coast road. */
  function backToForecourt(): void {
    if (scooterHolder.parent === forecourtAnchor) return;
    forecourtAnchor.add(scooterHolder, trailer.object);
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
        forecourtAnchor.visible = t < COAST_START_S;
        coastAnchor.visible = !forecourtAnchor.visible;
        if (forecourtAnchor.visible) backToForecourt();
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
      if (id === 'BOWLER') return bowler.visible ? bowler.getWorldPosition(new Vector3()) : null;
      if (id === 'SIGN') return sign.mesh.getWorldPosition(new Vector3());
      if (id === 'KIOSK') return toWorld(kiosk, 0, KIOSK.heightM, 0, new Vector3());
      if (id === 'BUS') return bus.visible ? toWorld(bus, 0, 2, 0, new Vector3()) : null;
      if (id !== 'PLAYER') return null;
      const head = builder.object.getWorldPosition(new Vector3());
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
      builder.dispose();
      bystanders?.dispose();
      for (const figure of figures) figure.dispose();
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
      // Only switch when filming. This scene also loads during the real-island flyover.
      ensureArrivalIsland();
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
      if (id === 'BOWLER' || id === 'SIGN') return { position, radiusM: 0.12 };
      if (id === 'KIOSK' || id === 'BUS') return { position, radiusM: 0.4 };
      return { position, radiusM: 0.16, face: true };
    },
    faces: (): readonly string[] => ['PLAYER'],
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
        case 's23.phone':
          return inset(key, () => createPhoneNote(['arrival.s23.note', 'arrival.s23.note2']));
        case 's24.note':
          return inset(key, createSeatNoteInset);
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
