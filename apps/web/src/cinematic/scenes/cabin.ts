/**
 * Cabin set: window seat in a passenger plane (chapters 3 to 6 of `docs/INTRO.md`). Own scene
 * and light. The view outside comes from the approach set, registered with provideWindowView()
 * (cabin/window.ts) or set directly with setWindowView(); without it painted plates stand in.
 * v1 storyboard numbers pose the light, plates and crowd; the v2 shots (gate, zine, flight,
 * crosswind, clap) pose cameras, figures and props by shot id. Every pose is a function of
 * (shot, t), so the director can seek and skip.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  Group,
  DoubleSide,
  HalfFloatType,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  Shape,
  ShapeGeometry,
  type SkinnedMesh,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createBrochure,
  createSafetyCard,
  createSocks,
} from '../art/insets';
import { adaptSeekSet } from '../engine/adapters';
import { cuesAt } from '../engine/timeline';
import type { Anchor, CinematicContext as EngineContext, SceneFactory } from '../engine/types';
import { lineText } from '../script/text';
import { createZinePage, ZINE_PAGES, type ZinePage, type ZinePageId } from '../zine/pages';
import { BUILDER_FILE } from '../../assets';
import type { StackState } from '../minigames/stack';
import { simplifyGeometry, triangleCount } from '../../render/simplify';
import { BISCUIT_LAYERS, BISCUIT_MAX, buildCabin, type CabinParts, LID_MAX } from './cabin/build';
import {
  biscuitCount,
  bowlerOnSeat,
  CABIN_CAMERA,
  CABIN_PANEL_CAMERA,
  CABIN_PANEL_MOVES,
  CABIN_SHOTS,
  clapEnvelope,
  copyHold,
  copyHolders,
  crosswind,
  lidPasser,
  type Passenger,
  panelMoveAt,
  GREY_SEAT,
  greyPassenger,
  handsUp,
  moodAt,
  neighbourHead,
  neighbourSeated,
  neighbourVisible,
  type Plate,
  panelRoll,
  plateAt,
  playerHead,
  POV_SHOTS,
  playerVisible,
  ROW_Z,
  rainAt,
  SEAT,
  SEAT_X,
  SPEAKER_GRILLE,
  shadeOpen,
  storyBiscuits,
  storyShade,
  WINDOW_VIEW,
  zineOnLap,
} from './cabin/layout';
import { CAST, castLod2File } from '../../npc/cast';
import {
  buildPassengers,
  CABIN_FIGURE_COUNT,
  FACE_LOD,
  faceLevels,
  loadFaceSources,
  loadPassengerSources,
  type PassengerMesh,
  seatedPassengers,
} from './cabin/people';
import { paintPlate } from './cabin/plates';
import {
  arcPoint,
  BISCUIT,
  BISCUIT_H,
  type BiscuitPose,
  DOUGH,
  icingOf,
  JAR,
  LID_M,
  COPY_SCALE,
  STACK_FULL,
  type StackPose,
  stackPose,
} from './cabin/stack-pose';
import { buildSitPose } from './cabin/sit';
import { windowViewProvider } from './cabin/window';
import { disposeTree } from './office/build';
import type { CinematicContext, CinematicSet } from './office/contract';
import { type Figure, FIGURE_HEIGHT_M, loadFigure } from './office/figure';
import { rainUniforms } from './office/glass';
import { createGreyGentlemen, type GreyGentlemen, leftBehindGeometry } from './office/grey';
import { placeMatrix } from './office/kit';
import type { CameraMove } from './office/layout';
import { toTexture } from './office/screens';

export { WINDOW_VIEW } from './cabin/layout';
export { provideWindowView, type WindowViewRenderer } from './cabin/window';

/** Exposure the cabin is lit for. */
export const CABIN_EXPOSURE = 0.85;

/** Direction the sunlight travels in the cabin: in through the port windows, down and aft. */
const SUN_DIRECTION = new Vector3(0.8, -0.46, 0.16).normalize();
/** Side of the sun's shadow map, pixels (the texture limit of the sets). */
export const CABIN_SHADOW_MAP_PX = 1024;
/** Hip joint of a seated figure above the seat reference, metres. */
const SEAT_HIP_LIFT_M = 0.07;

/** The cabin set; create with createCabinSet(). */
export interface CabinSet extends CinematicSet {
  /** Fixed view outside the window (wins over a registered provider); null to release it. */
  setWindowView(texture: Texture | null): void;
  /**
   * The intro v2 shot being filmed (its id and local time), the rebuilt tower's height, the
   * invitations declined in the office (the paler the Grey Gentleman in 2C) and the state of
   * STACK (the game the cabin films in 3D), if it runs or ran.
   */
  setStory(
    shotId: string,
    t: number,
    towerHeight: number,
    declined?: number,
    game?: Readonly<StackState> | null,
  ): void;
  /** Camera of a v2 panel ('shot.panel') at a local time, posed, or null for the v1 camera. */
  panelCamera(
    shotId: string,
    panelId: string,
    aspect: number,
    localS?: number,
  ): PerspectiveCamera | null;
  /**
   * Head or prop for lettering: NEIGHBOUR, NEIGHBOUR_CHEST, PLAYER, GRILLE, BROCHURE, and the
   * STACK props STACK_HELD, STACK_TOP, STACK_BASE, STACK_GOLD.
   */
  anchor(id: string): Anchor | null;
}

/**
 * The neighbour (round 20): his own cast figure with a face, an invented returning alumnus in an
 * open orange jacket and glasses (`cast/passengers/pax_neighbour.glb`, MakeHuman CC0). Until
 * then he was the player's figure tinted orange: a second hooded void. No likeness.
 */
const NEIGHBOUR = CAST.pax_neighbour;
/**
 * Shots that see the seated neighbour only from metres away: there he is his light build
 * (castLod2File, about 3.4k triangles instead of 12k), which keeps the clap under 60k on medium.
 */
const NEIGHBOUR_FAR_SHOTS: ReadonlySet<string> = new Set(['s19']);

/**
 * In the same shots the player sits four rows back, a few dozen pixels tall: on medium and low
 * his meshes swap to a quarter of their triangles (index only, same skin and atlas), which pays
 * for the faces of the front rows.
 */
const PLAYER_FAR = { ratio: 0.25, error: 0.02, minTriangles: 1500 } as const;

/** Room the bounds of a seated figure keep for the head turn and the breathing, metres. */
const FIGURE_BOUNDS_MARGIN_M = 0.15;

/**
 * Let a seated figure be culled like the room: bounds of its posed meshes plus a margin, so a
 * close camera that does not see him (an inset, the tray) skips his 12k triangles.
 */
function fitBounds(figure: Figure): void {
  figure.update(0);
  figure.object.updateMatrixWorld(true);
  figure.object.traverse((child) => {
    const mesh = child as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.computeBoundingSphere();
    const scale = mesh.matrixWorld.getMaxScaleOnAxis() || 1;
    if (mesh.boundingSphere) mesh.boundingSphere.radius += FIGURE_BOUNDS_MARGIN_M / scale;
    mesh.frustumCulled = true;
  });
}

/**
 * Size of the folded paper hat, metres: tip to tip, crest height, brim band, crown opening
 * (front to back at the brim), and how far the brim sits below the top of the hair. The opening
 * clears a head with hair (about 0.22 m front to back) at the top of the forehead, and the
 * crests meet about 0.16 m above the brim, over the top of the hair, so the flaps no longer cut
 * into the hair as white shards and stand up like a bicorne (audit 2026-11-26, s11b to s19b).
 */
export const PAPER_HAT = {
  spanM: 0.34,
  crestM: 0.2,
  brimM: 0.03,
  openM: 0.25,
  sinkM: 0.085,
  /**
   * Forward tip of the hat on the standing neighbour, radians, about the middle of its brim. s19b
   * films him from below: level, the back brim showed under the front one beside his head and
   * the front flap, leaning back, read as a flat disc over the hairline. Tipped forward, the
   * front flap stands up to the camera, its brim on the forehead, and the back brim rises behind.
   */
  standTiltRad: (22 * Math.PI) / 180,
  /** And a little forward on him, so the hair over his forehead stays under the front flap. */
  standAheadM: 0.015,
} as const;

/** Print of the old zine the hat is folded from: toner text, a headline, orange highlighter. */
function hatPrint(): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ede7d7';
  g.fillRect(0, 0, 256, 128);
  // Toner grain.
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 97) % 256;
    const y = (i * 61 + (i >> 3) * 7) % 128;
    g.fillStyle = `rgba(40,36,30,${0.04 + ((i * 13) % 7) * 0.012})`;
    g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = '#f7931a';
  g.globalAlpha = 0.55;
  g.fillRect(30, 50, 120, 11);
  g.globalAlpha = 1;
  g.fillStyle = '#1d1b18';
  g.fillRect(24, 26, 96, 12);
  // Columns of text lines, ragged right.
  for (let col = 0; col < 2; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const w = 92 - ((row * 37 + col * 23) % 30);
      g.fillStyle = 'rgba(30,28,24,0.78)';
      g.fillRect(20 + col * 118, 52 + row * 9, w, 3);
    }
  }
  // The fold of the brim.
  g.fillStyle = 'rgba(60,52,40,0.35)';
  g.fillRect(0, 110, 256, 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The paper pirate hat folded from an old zine: a bicorne, points left and right. Two printed
 * flaps with a curved crest lean together over the head, each with its brim folded up outside;
 * the crown is open underneath so it sits on the hair. About 120 triangles, one canvas print.
 */
function paperHat(): Mesh {
  const { spanM, crestM, brimM, openM } = PAPER_HAT;
  const half = spanM / 2;
  const flap = new Shape();
  flap.moveTo(-half, 0);
  flap.lineTo(half, 0);
  flap.bezierCurveTo(half * 0.55, crestM * 0.35, half * 0.35, crestM, 0, crestM);
  flap.bezierCurveTo(-half * 0.35, crestM, -half * 0.55, crestM * 0.35, -half, 0);
  const brim = new Shape();
  brim.moveTo(-half * 0.92, 0);
  brim.lineTo(half * 0.92, 0);
  brim.lineTo(half * 0.78, brimM);
  brim.quadraticCurveTo(0, brimM * 1.25, -half * 0.78, brimM);
  const parts: BufferGeometry[] = [];
  // Leaned so the two crests meet over the head (the flap is crestM long): with atan2 they
  // stopped centimetres apart and read as two loose sheets.
  const lean = Math.asin(Math.min(openM / 2 / crestM, 1));
  for (const side of [-1, 1] as const) {
    const f = new ShapeGeometry(flap, 10);
    // rotateX turns +y towards +z: the flap on +z leans back over the head with -lean.
    f.rotateX(-side * lean);
    f.translate(0, 0, side * openM / 2);
    parts.push(f);
    const b = new ShapeGeometry(brim, 4);
    b.rotateX(-side * lean * 0.4);
    b.translate(0, 0.004, side * (openM / 2 + 0.008));
    parts.push(b);
  }
  // One geometry: positions, normals and a print UV from the flat shape coordinates.
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const part of parts) {
    const first = position.length / 3;
    const pos = part.getAttribute('position');
    const flat = part.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 1) {
      position.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      uv.push((flat.getX(i) + half) / spanM, flat.getY(i) / crestM);
    }
    const idx = part.getIndex();
    if (idx) for (let i = 0; i < idx.count; i += 1) index.push(first + idx.getX(i));
    part.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const map = hatPrint();
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ color: map ? 0xffffff : 0xe9e4d8, map, roughness: 0.92,
      side: DoubleSide }),
  );
  mesh.name = 'cabin-paper-hat';
  mesh.castShadow = true;
  return mesh;
}

/**
 * Top of a posed figure's head over its head joint, metres: `lift` up, and where the middle of
 * the top of the hair is (`side` to the figure's left, `ahead` to its front). The hat sits on
 * that middle, not on the joint (which is at the neck: a hat centred there sat on the face and
 * buried its back flap in the hair).
 */
function crownLift(figure: Figure): { lift: number; side: number; ahead: number } {
  const head = figure.model.joints.head;
  if (!head) return { lift: 0.2, side: 0, ahead: 0.03 };
  figure.object.updateMatrixWorld(true);
  const at = head.getWorldPosition(new Vector3());
  const points: Vector3[] = [];
  let top = at.y;
  figure.object.traverse((child) => {
    const mesh = child as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const count = mesh.geometry.attributes.position.count;
    for (let i = 0; i < count; i += 1) {
      const v = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
      if (Math.hypot(v.x - at.x, v.z - at.z) < 0.14 && v.y > at.y) {
        points.push(v);
        top = Math.max(top, v.y);
      }
    }
  });
  // The middle of the head at brim height: halfway between its front and back, left and right.
  const brimY = top - PAPER_HAT.sinkM;
  const brim = points.filter((v) => Math.abs(v.y - brimY) < 0.02);
  if (brim.length === 0) return { lift: top - at.y, side: 0, ahead: 0.03 };
  const yaw = figure.object.rotation.y;
  const fwd = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const left = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const along = (axis: Vector3) => brim.map((v) => v.clone().sub(at).dot(axis));
  const mid = (list: number[]) => (Math.min(...list) + Math.max(...list)) / 2;
  return { lift: top - at.y, side: mid(along(left)), ahead: mid(along(fwd)) };
}

/** The neighbour's orange biscuit tin with its label (lines.ts). */
function biscuitTin(): Mesh {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  let map: Texture | null = null;
  if (canvas) {
    canvas.width = 512;
    canvas.height = 96;
    const g = canvas.getContext('2d');
    if (g) {
      g.fillStyle = '#f7931a';
      g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#141414';
      g.font = '700 40px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(lineText('cabin.s13.tin'), 256, 50, 480);
      map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
    }
  }
  const mesh = new Mesh(
    new CylinderGeometry(0.06, 0.06, 0.075, 28),
    new MeshStandardMaterial({ color: map ? 0xffffff : 0xf7931a, map, roughness: 0.4 }),
  );
  mesh.name = 'cabin-biscuit-tin';
  return mesh;
}

/** The b-word jar (STACK pre-roll): a glass with a grey lid; the biscuit inside is an instance. */
function bWordJar(): Group {
  const group = new Group();
  group.name = 'cabin-bword-jar';
  const glass = new Mesh(
    new CylinderGeometry(JAR.radiusM, JAR.radiusM, JAR.heightM, 24, 1, true),
    new MeshStandardMaterial({
      color: 0xdcebf5,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  glass.position.y = JAR.heightM / 2;
  glass.renderOrder = 2;
  const lid = new Mesh(
    new CylinderGeometry(JAR.radiusM * 0.92, JAR.radiusM * 0.92, 0.018, 24),
    new MeshStandardMaterial({ color: 0x85827c, roughness: 0.5, metalness: 0.4 }),
  );
  lid.position.set(JAR.radiusM * 0.9, JAR.heightM * 0.35, 0);
  lid.rotation.z = Math.PI / 2.4;
  group.add(glass, lid);
  return group;
}

/**
 * Put a camera where the passenger in the hero window seat looks out. planeWorld is the world
 * matrix of the plane in the approach scene, in the cabin frame: x starboard, y up, nose -z.
 * Render the approach scene with this camera into a WINDOW_VIEW.width x height target.
 */
export function placeWindowCamera(camera: PerspectiveCamera, planeWorld: Matrix4): void {
  const eye = new Vector3(...WINDOW_VIEW.eye);
  const target = eye.clone().add(new Vector3(...WINDOW_VIEW.forward));
  camera.position.copy(eye.applyMatrix4(planeWorld));
  camera.up.set(0, 1, 0).transformDirection(planeWorld);
  camera.lookAt(target.applyMatrix4(planeWorld));
  camera.fov = WINDOW_VIEW.fovDeg;
  camera.aspect = WINDOW_VIEW.aspect;
  camera.updateProjectionMatrix();
}

/** Smooth 0..1. */
function smoothK(x: number): number {
  const k = Math.min(Math.max(x, 0), 1);
  return k * k * (3 - 2 * k);
}

function poseCamera(camera: PerspectiveCamera, move: CameraMove, t: number): void {
  const x = Math.min(1, Math.max(0, (t - move.start) / Math.max(move.end - move.start, 1e-6)));
  const k = move.ease === 'inOut' ? x * x * (3 - 2 * x) : x;
  const mix = (a: readonly number[], b: readonly number[]): [number, number, number] => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  camera.position.set(...mix(move.from.pos, move.to.pos));
  camera.lookAt(...mix(move.from.target, move.to.target));
  const fov = move.from.fov + (move.to.fov - move.from.fov) * k;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

/** Create the cabin set; call load() before the first render. */
export function createCabinSet(): CabinSet {
  const scene = new Scene();
  scene.name = 'intro-cabin';
  scene.background = new Color(0x101114);
  const camera = new PerspectiveCamera(45, 16 / 9, 0.03, 60);
  let parts: CabinParts | null = null;
  let ctx: CinematicContext | null = null;
  let player: Figure | null = null;
  let neighbour: Figure | null = null;
  /** The neighbour's light build for the far shots; null when it did not load. */
  let neighbourFar: Figure | null = null;
  /** The player's meshes with their far level (medium and low only). */
  const playerFar: { mesh: Mesh; full: BufferGeometry; simple: BufferGeometry }[] = [];
  let playerFarShown = false;
  /** Medium and low: the clap leaves out the player (see poseStory). */
  let lowCost = false;
  let env: WebGLRenderTarget | null = null;
  let fixed: Texture | null = null;
  let provided: Texture | null = null;
  let target: WebGLRenderTarget | null = null;
  const plates = new Map<Plate, Texture>();
  const cursor = { shot: 11, t: 0 };
  const story: {
    shot: string;
    t: number;
    tower: number;
    declined: number;
    game: Readonly<StackState> | null;
  } = { shot: '', t: 0, tower: 10, declined: 0, game: null };
  /** STACK in 3D this frame (cabin/stack-pose.ts); anchors read it. */
  let stack: StackPose | null = null;
  /** Passengers who hold a copy of the tower, and the one who passes hers forward. */
  let holders: Passenger[] = [];
  let passer: Passenger | null = null;
  const turn = new Euler();
  const spin = new Quaternion();
  const place = new Matrix4();
  const layer = new Matrix4();
  const spot = new Vector3();
  const one = new Vector3(1, 1, 1);
  const size = new Vector3(1, 1, 1);
  const still = new Quaternion();
  /**
   * Lids are drawn at 70 % of their mesh (0.21 m under the player's tower): a full 0.30 m lid
   * reached into the neighbour's hands on the tray (s16, QA round 22 fix).
   */
  const LID_DRAW = 0.7;
  const tint = new Color();
  let grey: GreyGentlemen | null = null;
  let people: PassengerMesh | null = null;
  /** What the sun's shadow map was last drawn for. */
  let shadowKey = '';
  let leftBehind: Mesh | null = null;
  let lapZine: Mesh | null = null;
  let tin: Mesh | null = null;
  let jar: Group | null = null;
  let hat: Mesh | null = null;
  let standing: Figure | null = null;
  /** Top of the head over the head joint per figure, for the hat (crownLift). */
  const crowns = new Map<Figure, { lift: number; side: number; ahead: number }>();
  const measureCrown = (figure: Figure): void => {
    crowns.set(figure, crownLift(figure));
  };
  /** The seated neighbour's head turn this frame (setHeadTurn): the hat turns, rolls and nods
   * with it, so it never cuts into the hair. */
  let neighbourTurn = { yaw: 0, roll: 0, pitch: 0 };
  const panelCameras = new Map<string, PerspectiveCamera>();
  let clock = 0;
  const hemi = new HemisphereLight(0xeef2f8, 0xb3aa9a, 0.9);
  const sun = new DirectionalLight(0xffffff, 1.5);
  const m = new Matrix4();
  const cold = new Color(0xc8d4e2);
  const warm = new Color(0xffe2b8);

  function plateTexture(plate: Plate): Texture {
    let texture = plates.get(plate);
    if (!texture) {
      texture = toTexture(paintPlate(plate, ctx?.quality === 'low' ? 0.5 : 1));
      plates.set(plate, texture);
    }
    return texture;
  }

  function applyView(shot: number, t: number): void {
    if (!parts) return;
    const hero = rainUniforms(parts.heroGlass);
    const side = rainUniforms(parts.sideGlass);
    const rain = rainAt(shot);
    hero.uRain.value = rain;
    side.uRain.value = rain;
    hero.uHaze.value = rain > 0 ? 0.3 : 0.04;
    side.uHaze.value = rain > 0 ? 0.35 : 0.1;
    const live = fixed ?? provided;
    if (live) {
      hero.uView.value = live;
      side.uView.value = live;
      hero.uUvXform.value.set(1, 1, 0, 0);
      side.uUvXform.value.set(1, 1, 0, 0);
      return;
    }
    const { plate, xform } = plateAt(shot, t);
    const texture = plateTexture(plate);
    hero.uView.value = texture;
    side.uView.value = texture;
    hero.uUvXform.value.set(...xform);
    side.uUvXform.value.set(xform[0], 1, xform[2], 0);
  }

  /** Let the approach set draw the outside, if it registered itself. */
  function drawOutside(): void {
    const draw = windowViewProvider();
    const renderer = ctx?.renderer;
    let drew = false;
    if (draw && renderer) {
      target ??= new WebGLRenderTarget(WINDOW_VIEW.width, WINDOW_VIEW.height, {
        type: HalfFloatType,
      });
      const previous = renderer.getRenderTarget();
      try {
        drew = draw(renderer, target, cursor.shot, cursor.t);
      } finally {
        renderer.setRenderTarget(previous);
      }
    }
    const next = drew && target ? target.texture : null;
    if (next !== provided) {
      provided = next;
      applyView(cursor.shot, cursor.t);
    }
  }

  function posePassengers(shot: number, t: number): void {
    // STACK: the whole cabin raises its lids together (the copy wave runs in the towers).
    const arms = stack?.arms ?? null;
    if (arms !== null) people?.setApplause(arms, 0, t);
    else people?.setApplause(handsUp(shot, t), clapEnvelope(shot, t), t);
  }

  /**
   * The sun's shadow map is drawn only when something that throws a shadow changes (who sits
   * where, the shade), not at every cut and never on a timer: a redraw nearly doubles the cost
   * of its frame on an integrated GPU. The sun's colour and strength change per shot without a
   * redraw (the map holds depth only). What moves inside a shot throws no shadow: the crowd
   * (people.ts), the biscuit tower and the cups that lean in the crosswind.
   */
  function refreshShadow(key: string): void {
    if (!sun.castShadow || key === shadowKey) return;
    shadowKey = key;
    sun.shadow.needsUpdate = true;
  }

  /** Grey passenger, what he leaves behind, the zine on the lap, the tin (v2 shots). */
  function poseStory(): void {
    const id = story.shot;
    const fade = id ? greyPassenger(id, story.declined) : null;
    if (grey) {
      grey.seat(fade === null ? null : { x: SEAT_X[GREY_SEAT.col], z: ROW_Z[GREY_SEAT.row] + 0.04,
        yaw: Math.PI });
      if (fade !== null) grey.setFade(fade);
    }
    if (leftBehind) leftBehind.visible = bowlerOnSeat(id);
    if (lapZine) lapZine.visible = zineOnLap(id);
    // STACK films the tower from the aisle side, where the tin stands: it is put away then.
    const stacking = id === 'mg3' || id === 'mg3r';
    if (tin) tin.visible = id.length > 0 && !zineOnLap(id) && !stacking;
    if (jar) jar.visible = id === 'mg3';
  }

  /** The paper hat sits on the neighbour who is on screen, seated or standing. */
  function placeHat(): void {
    if (!hat) return;
    const seated = neighbour?.object.visible
      ? neighbour
      : neighbourFar?.object.visible
        ? neighbourFar
        : null;
    const figure = standing?.object.visible ? standing : seated;
    const head = figure?.model.joints.head;
    hat.visible = !!head && story.shot.length > 0;
    if (!head || !figure || !hat.visible) return;
    figure.object.updateMatrixWorld(true);
    head.getWorldPosition(hat.position);
    parts?.root.worldToLocal(hat.position);
    // The head turn as figure.ts applies it to the head joint: yaw about up, roll about the
    // figure's forward, nod about its right.
    const yaw = figure.object.rotation.y;
    const h = figure === standing ? { yaw: 0, roll: 0, pitch: 0 } : neighbourTurn;
    const up = new Vector3(0, 1, 0);
    const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new Vector3().crossVectors(up, forward).normalize();
    const turn = new Quaternion().setFromAxisAngle(up, h.yaw)
      .multiply(new Quaternion().setFromAxisAngle(forward, h.roll))
      .multiply(new Quaternion().setFromAxisAngle(right, h.pitch));
    // On top of the hair, a little towards the face (the head joint sits at the neck); the brim
    // rests just below the top of the hair, the crown open over it.
    const crown = crowns.get(figure) ?? { lift: 0.2, side: 0, ahead: 0.03 };
    const offset = new Vector3(0, crown.lift - PAPER_HAT.sinkM, 0)
      .addScaledVector(forward, crown.ahead)
      .addScaledVector(new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), crown.side)
      .applyQuaternion(turn);
    if (figure === standing) offset.addScaledVector(forward, PAPER_HAT.standAheadM);
    hat.position.add(offset);
    hat.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw).premultiply(turn);
    // The hat's +z is the figure's front: a turn about its own x tips the front down.
    if (figure === standing) {
      hat.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0),
        PAPER_HAT.standTiltRad));
    }
  }

  /**
   * Write one biscuit (jam, dough, icing) at a world point with its turn, at a scale (the
   * cabin's copies are smaller than the player's tower); returns the next slot.
   */
  function putBiscuit(
    slot: number,
    at: { x: number; y: number; z: number },
    b: Pick<BiscuitPose, 'roll' | 'yaw' | 'jam' | 'icing' | 'dough'>,
    scale = 1,
  ): number {
    if (!parts || slot + 3 > BISCUIT_LAYERS) return slot;
    const { biscuits } = parts;
    turn.set(0, b.yaw, b.roll, 'YXZ');
    spin.setFromEuler(turn);
    place.compose(spot.set(at.x, at.y, at.z), spin, scale === 1 ? one : size.setScalar(scale));
    const layers = [
      [0, BISCUIT.jamM, b.jam],
      [BISCUIT.jamM, BISCUIT.doughM, b.dough ?? DOUGH],
      [BISCUIT.jamM + BISCUIT.doughM, BISCUIT.icingM, b.icing],
    ] as const;
    for (const [y0, h, colour] of layers) {
      layer.makeScale(BISCUIT.widthM, h, BISCUIT.widthM).setPosition(0, y0, 0);
      biscuits.setMatrixAt(slot, m.multiplyMatrices(place, layer));
      biscuits.setColorAt(slot, tint.setHex(colour));
      slot += 1;
    }
    return slot;
  }

  function poseProps(shot: number, t: number, lean: number): void {
    if (!parts) return;
    const { cups, biscuits, lids, biscuitBase: base } = parts;
    parts.cupBase.forEach((c, i) => {
      cups.setMatrixAt(i, placeMatrix({ ...c, roll: lean }, m));
    });
    cups.instanceMatrix.needsUpdate = true;
    const v2 = storyBiscuits(story.shot, story.t, story.tower);
    const later = shot > 13 ? story.tower : null;
    const count = Math.min(v2 ?? later ?? biscuitCount(shot, t), BISCUIT_MAX);
    const own = parts.ownCup;
    const pose = stackPose(story.shot || 'v1', story.t, story.game, count, {
      reduced: ctx?.reducedMotion ?? false,
      lean: story.shot === 's16' ? lean : 0,
      cup: { x: own.x - base.x, y: 0.074, z: own.z - base.z },
    });
    stack = pose;
    let slot = 0;
    let lid = 0;
    // The tower sways with the gust but never falls: the one stable thing on board.
    const sway = (y: number): number => -Math.sin(lean * 1.2) * y * 0.6;
    for (const b of [...pose.player, ...pose.extra]) {
      slot = putBiscuit(slot, { x: base.x + b.x + sway(b.y), y: base.y + b.y, z: base.z + b.z }, b);
    }
    if (pose.onLid) {
      lids.setMatrixAt(lid, m.compose(spot.set(base.x + sway(0), base.y, base.z), still,
        size.set(LID_DRAW, 1, LID_DRAW)));
      lid += 1;
    }
    // The cabin's copies: a lid with the same tower in every holder's hands.
    const arms = pose.arms ?? 0;
    if (pose.copies.length > 0 && arms > 0.02) {
      for (const p of holders) {
        const row = pose.copies.find((item) => item.row === p.row);
        if (!row) continue;
        const passing = p === passer && pose.lidPass !== null;
        // Passed forward: after the pass her lid is the one under the rebuilt tower.
        if (p === passer && pose.onLid && story.shot === 'mg3r') continue;
        // In the hands: the lid rises with them and never leaves the palms (a row's lift is a
        // small push of the hands, not a lid floating over the heads).
        const hold = copyHold(p, arms, row.lift, people?.hands.get(`${p.row}:${p.col}`));
        let at = { x: hold[0], y: hold[1], z: hold[2] };
        // A copy is smaller than the player's own tower, so the eye finds the one being built.
        let k = COPY_SCALE;
        if (passing) {
          const to = { x: base.x, y: base.y, z: base.z };
          const pass = smoothK(pose.lidPass ?? 0);
          at = arcPoint(at, to, pass, 0.25);
          k = COPY_SCALE + (1 - COPY_SCALE) * pass;
        }
        if (lid < LID_MAX) {
          lids.setMatrixAt(lid, m.compose(spot.set(at.x, at.y, at.z), still,
            size.set(k * LID_DRAW, k, k * LID_DRAW)));
          lid += 1;
        }
        const n = passing ? STACK_FULL : row.count;
        for (let i = 0; i < n; i += 1) {
          const hop = i === n - 1 && !passing ? 0.012 * row.hop : 0;
          const y = at.y + (LID_M + i * BISCUIT_H) * k + hop;
          slot = putBiscuit(slot, { x: at.x, y, z: at.z }, {
            roll: 0,
            yaw: 0,
            jam: i === 0 ? DOUGH : icingOf(i - 1),
            icing: icingOf(i),
          }, k);
        }
      }
    }
    biscuits.count = slot;
    biscuits.instanceMatrix.needsUpdate = true;
    if (biscuits.instanceColor) biscuits.instanceColor.needsUpdate = true;
    lids.count = lid;
    lids.instanceMatrix.needsUpdate = true;
  }

  const set: CabinSet = {
    name: 'cabin',
    scene,
    camera,
    shots: CABIN_SHOTS,
    exposure: CABIN_EXPOSURE,

    async load(context: CinematicContext): Promise<void> {
      ctx = context;
      parts = buildCabin(plateTexture('apron'), context.quality);
      lowCost = context.quality !== 'high';
      scene.add(parts.root);
      grey = createGreyGentlemen(1);
      parts.root.add(grey.seated);
      leftBehind = new Mesh(
        leftBehindGeometry(),
        new MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 }),
      );
      leftBehind.name = 'cabin-left-behind';
      leftBehind.position.set(SEAT_X[GREY_SEAT.col] - 0.04, SEAT.panY + 0.06,
        ROW_Z[GREY_SEAT.row] + 0.02);
      leftBehind.rotation.y = 0.4;
      leftBehind.visible = false;
      parts.root.add(leftBehind);
      lapZine = new Mesh(
        new BoxGeometry(0.15, 0.008, 0.21),
        new MeshStandardMaterial({ color: 0xf7931a, roughness: 0.7 }),
      );
      lapZine.name = 'cabin-lap-zine';
      lapZine.position.set(parts.playerSeat.x + 0.06, 0.66, parts.playerSeat.z - 0.3);
      lapZine.rotation.set(-0.5, 0.25, 0);
      parts.root.add(lapZine);
      tin = biscuitTin();
      tin.position.set(parts.biscuitBase.x + 0.13, parts.biscuitBase.y + 0.0375,
        parts.biscuitBase.z - 0.02);
      tin.visible = false;
      parts.root.add(tin);
      jar = bWordJar();
      jar.position.set(parts.biscuitBase.x + JAR.x, parts.biscuitBase.y, parts.biscuitBase.z + JAR.z);
      jar.visible = false;
      parts.root.add(jar);
      hat = paperHat();
      hat.visible = false;
      parts.root.add(hat);
      const pmrem = new PMREMGenerator(context.renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.04);
      room.dispose();
      pmrem.dispose();
      scene.environment = env.texture;
      // The sun stands on the player's side and reaches the cabin only through the windows:
      // the lining throws the shadow, each open window lays a patch of light over its row
      // (no shadow map on the low tier: there the sun is a soft side light).
      sun.target.position.set(0, 0.9, 0);
      sun.position.copy(sun.target.position).addScaledVector(SUN_DIRECTION, -9);
      if (context.quality !== 'low') {
        context.renderer.shadowMap.enabled = true;
        sun.castShadow = true;
        sun.shadow.mapSize.set(CABIN_SHADOW_MAP_PX, CABIN_SHADOW_MAP_PX);
        sun.shadow.autoUpdate = false;
        const cam = sun.shadow.camera;
        cam.left = -5;
        cam.right = 5;
        cam.top = 2.6;
        cam.bottom = -2.6;
        cam.near = 1;
        cam.far = 18;
        sun.shadow.bias = -0.0006;
        sun.shadow.normalBias = 0.02;
      }
      scene.add(hemi, sun, sun.target);
      // The neighbour keeps his knees close together: spread, the inner one showed on the
      // player's side of the armrest in the tray close-ups (s16, mg3).
      const sit = (hands: 'lap' | 'tray', kneeSpread?: number) =>
        (model: Parameters<typeof buildSitPose>[0]) => buildSitPose(model, { hands, kneeSpread });
      const [p, n, up, nFar, crowd, faced] = await Promise.allSettled([
        loadFigure(context.baseUrl, BUILDER_FILE, FIGURE_HEIGHT_M, sit('lap')),
        loadFigure(context.baseUrl, NEIGHBOUR.file, NEIGHBOUR.heightM, sit('tray', -0.12),
          undefined, 0.4),
        loadFigure(context.baseUrl, NEIGHBOUR.file, NEIGHBOUR.heightM, 'stand', undefined, 0.8),
        loadFigure(context.baseUrl, castLod2File('pax_neighbour'), NEIGHBOUR.heightM,
          sit('tray', -0.12), undefined, 0.4),
        loadPassengerSources(context.baseUrl, CABIN_FIGURE_COUNT[context.quality]),
        loadFaceSources(context.baseUrl, faceLevels(context.quality)),
      ]);
      const sources = crowd.status === 'fulfilled' ? crowd.value : [];
      const faces = faced.status === 'fulfilled' ? faced.value : [];
      // Full crowd meshes near the cameras on high only; the front rows and the seats around
      // the two-shot take cast figures with faces, each a level of detail by its distance to the
      // camera (people.ts FACE_LOD): medium stays under 60k triangles.
      const seated = seatedPassengers(context.quality);
      holders = copyHolders(seated);
      passer = lidPasser(holders);
      people = buildPassengers(sources, seated, context.quality === 'high', faces,
        FACE_LOD[context.quality]);
      for (const source of sources) source.dispose();
      for (const source of faces) source.dispose();
      parts.root.add(people.mesh);
      const seatFigure = (f: Figure, seat: { x: number; y: number; z: number }): void => {
        f.object.position.set(seat.x, seat.y - f.hipHeightM + SEAT_HIP_LIFT_M, seat.z + 0.03);
        f.object.rotation.y = Math.PI;
        parts?.root.add(f.object);
      };
      if (p.status === 'fulfilled') {
        player = p.value;
        seatFigure(player, parts.playerSeat);
        fitBounds(player);
        if (context.quality !== 'high') {
          player.object.traverse((node) => {
            const mesh = node as Mesh;
            if (!mesh.isMesh || Array.isArray(mesh.material)) return;
            if (triangleCount(mesh.geometry) < PLAYER_FAR.minTriangles) return;
            const full = mesh.geometry;
            void simplifyGeometry(full, PLAYER_FAR).then(
              (simple) => {
                if (simple) playerFar.push({ mesh, full, simple });
              },
              () => undefined,
            );
          });
        }
      }
      if (n.status === 'fulfilled') {
        neighbour = n.value;
        seatFigure(neighbour, parts.neighbourSeat);
        fitBounds(neighbour);
        measureCrown(neighbour);
      }
      if (nFar.status === 'fulfilled') {
        neighbourFar = nFar.value;
        seatFigure(neighbourFar, parts.neighbourSeat);
        fitBounds(neighbourFar);
        measureCrown(neighbourFar);
        neighbourFar.object.visible = false;
      }
      if (up.status === 'fulfilled') {
        // s19b: he stands in the aisle beside row 4, facing the player at the window.
        standing = up.value;
        standing.update(0);
        standing.object.position.set(-0.14, 0, ROW_Z[4] - 0.04);
        standing.object.rotation.y = -Math.PI / 2;
        measureCrown(standing);
        standing.object.visible = false;
        parts.root.add(standing.object);
      }
      set.seek(cursor.shot, cursor.t);
    },

    seek(shot: number, t: number): void {
      cursor.shot = shot;
      cursor.t = t;
      poseCamera(camera, CABIN_CAMERA[shot] ?? CABIN_CAMERA[11], t);
      const wind = crosswind(shot, t, ctx?.reducedMotion ?? false);
      camera.position.x += wind.shakeX;
      camera.position.y += wind.shakeY;
      if (!parts) return;
      const mood = moodAt(shot);
      sun.intensity = mood.sun;
      sun.color.copy(cold).lerp(warm, mood.warm);
      hemi.intensity = mood.ambient;
      scene.environmentIntensity = 0.35 * mood.ambient;
      parts.strips.color.setRGB(1, 0.95, 0.86).multiplyScalar(shot === 11 ? 0.7 : 1.1);
      applyView(shot, t);
      const shade = storyShade(story.shot, story.t) ?? shadeOpen(shot, t);
      parts.heroShade.scale.y = Math.max(0.03, 1 - shade);
      poseProps(shot, t, wind.lean);
      posePassengers(shot, t);
      poseStory();
      if (player) {
        // In the clap the player sits four rows back behind the seat backs, a few pixels of
        // him at most: on medium and low he is not drawn there, which pays for the faces.
        player.object.visible = playerVisible(shot) && !POV_SHOTS.has(story.shot) &&
          !(lowCost && NEIGHBOUR_FAR_SHOTS.has(story.shot));
        // In the v2 shots of chapter 4 the player is awake and talks to the neighbour.
        const awake = { yaw: -0.35, roll: 0, pitch: 0.12 };
        const h = story.shot.length > 0 ? awake : playerHead(shot);
        player.setHeadTurn(h.yaw, h.roll, h.pitch);
      }
      if (neighbour) {
        const v2 = story.shot.length > 0;
        neighbour.object.visible = v2
          ? neighbourSeated(story.shot, story.t)
          : neighbourVisible(shot);
        const h = v2 && story.shot.startsWith('s11') ? { yaw: 0.3, roll: 0, pitch: 0.05 }
          : neighbourHead(shot, t);
        neighbour.setHeadTurn(h.yaw, h.roll, h.pitch);
        neighbourTurn = h;
        if (neighbourFar) {
          const far = NEIGHBOUR_FAR_SHOTS.has(story.shot) && neighbour.object.visible;
          neighbourFar.object.visible = far;
          neighbourFar.setHeadTurn(h.yaw, h.roll, h.pitch);
          if (far) neighbour.object.visible = false;
        }
      }
      if (standing) standing.object.visible = story.shot === 's19b';
      playerFarShown = NEIGHBOUR_FAR_SHOTS.has(story.shot);
      for (const d of playerFar) d.mesh.geometry = playerFarShown ? d.simple : d.full;
      refreshShadow(
        [player?.object.visible, neighbour?.object.visible, neighbourFar?.object.visible,
          standing?.object.visible, playerFarShown,
          Math.round(parts.heroShade.scale.y * 10)].join('|'),
      );
    },

    update(dt: number): void {
      clock += dt;
      if (!parts) return;
      rainUniforms(parts.heroGlass).uTime.value = clock;
      rainUniforms(parts.sideGlass).uTime.value = clock;
      people?.setTime(clock);
      player?.update(dt);
      neighbour?.update(dt);
      if (neighbourFar?.object.visible) neighbourFar.update(dt);
      if (standing?.object.visible) standing.update(dt);
      placeHat();
      drawOutside();
    },

    setAspect(aspect: number): void {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },

    setWindowView(texture: Texture | null): void {
      fixed = texture;
      applyView(cursor.shot, cursor.t);
    },

    setStory(
      shotId: string,
      t: number,
      towerHeight: number,
      declined = 0,
      game: Readonly<StackState> | null = null,
    ): void {
      const v2 = Object.keys(CABIN_PANEL_CAMERA).some((key) => key.startsWith(`${shotId}.`));
      story.shot = v2 ? shotId : '';
      story.t = t;
      story.tower = towerHeight;
      story.declined = declined;
      story.game = game;
    },

    panelCamera(
      shotId: string,
      panelId: string,
      aspect: number,
      localS = 0,
    ): PerspectiveCamera | null {
      const key = `${shotId}.${panelId}`;
      const moves = CABIN_PANEL_MOVES[key];
      const pose = moves
        ? panelMoveAt(moves, localS, ctx?.reducedMotion ?? false)
        : CABIN_PANEL_CAMERA[key];
      if (!pose) return null;
      let cam = panelCameras.get(key);
      if (!cam) {
        cam = new PerspectiveCamera(pose.fov, aspect, 0.03, 60);
        panelCameras.set(key, cam);
      }
      cam.position.set(...pose.pos);
      cam.up.set(0, 1, 0);
      cam.lookAt(...pose.target);
      const roll = panelRoll(shotId, panelId, ctx?.reducedMotion ?? false);
      if (roll !== 0) cam.rotateZ(roll);
      if (cam.fov !== pose.fov || Math.abs(cam.aspect - aspect) > 1e-4) {
        cam.fov = pose.fov;
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
      return cam;
    },

    anchor(id: string): Anchor | null {
      const head = (figure: Figure | null): Anchor | null => {
        const bone = figure?.model.joints.head;
        if (!bone || !figure?.object.visible) return null;
        const p = bone.getWorldPosition(new Vector3());
        p.y += 0.06;
        return { position: p, radiusM: 0.13, face: true };
      };
      const seatedNeighbour = neighbourFar?.object.visible ? neighbourFar : neighbour;
      if (id === 'NEIGHBOUR') {
        return head(standing?.object.visible ? standing : seatedNeighbour);
      }
      if (id === 'PLAYER') {
        // Seen through the player's eyes (s19b): the voice comes from below the panel.
        if (story.shot === 's19b') {
          return { position: new Vector3(-1.06, 0.74, ROW_Z[4] - 0.22), radiusM: 0.02 };
        }
        return head(player);
      }
      if (id === 'GRILLE') return { position: new Vector3(...SPEAKER_GRILLE), radiusM: 0.05 };
      if (id === 'NEIGHBOUR_CHEST') {
        const at = head(seatedNeighbour);
        if (!at) return null;
        const chest = at.position.clone().add(new Vector3(0.02, -0.42, -0.12));
        return { position: chest, radiusM: 0.05 };
      }
      if (id.startsWith('STACK_') && stack && parts) {
        const base = parts.biscuitBase;
        const at =
          id === 'STACK_HELD' ? stack.held
            : id === 'STACK_GOLD' ? stack.gold
              : id === 'STACK_TOP' ? stack.top
                : id === 'STACK_BASE' ? { x: 0, y: 0, z: 0 }
                  : id === 'STACK_JAR' ? { x: JAR.x, y: JAR.heightM, z: JAR.z }
                    : null;
        if (!at) return null;
        return {
          position: new Vector3(base.x + at.x, base.y + at.y, base.z + at.z),
          radiusM: BISCUIT.widthM / 2,
        };
      }
      if (id === 'BROCHURE') {
        const x = SEAT_X[GREY_SEAT.col];
        const z = ROW_Z[GREY_SEAT.row] - 0.32;
        return { position: new Vector3(x, SEAT.panY + 0.2, z), radiusM: 0.06 };
      }
      return null;
    },

    dispose(): void {
      for (const d of playerFar) {
        d.mesh.geometry = d.full;
        d.simple.dispose();
      }
      playerFar.length = 0;
      player?.dispose();
      neighbour?.dispose();
      neighbourFar?.dispose();
      neighbourFar = null;
      standing?.dispose();
      grey?.dispose();
      player = null;
      neighbour = null;
      standing = null;
      grey = null;
      people?.dispose();
      people = null;
      leftBehind = null;
      lapZine = null;
      tin = null;
      jar = null;
      hat = null;
      // Uniform textures are not freed by disposeTree: a fixed view stays with its owner.
      if (parts) disposeTree(parts.root, [...plates.values()]);
      plates.clear();
      target?.dispose();
      target = null;
      fixed = null;
      provided = null;
      env?.dispose();
      env = null;
      sun.shadow.dispose();
      scene.environment = null;
      scene.clear();
      parts = null;
    },
  };
  return set;
}

/** Faces each v2 panel keeps free of balloons. */
const CABIN_FACES: Readonly<Record<string, readonly string[]>> = {
  's11.main': ['PLAYER'],
  's11b.left': ['PLAYER'],
  's11b.right': ['PLAYER', 'NEIGHBOUR'],
  's11c.main': ['PLAYER', 'NEIGHBOUR'],
  's13.main': ['PLAYER', 'NEIGHBOUR'],
  'mg4r.cabin': ['PLAYER', 'NEIGHBOUR'],
  'mg3.main': ['NEIGHBOUR'],
  'mg3r.main': ['NEIGHBOUR'],
  's19.main': ['PLAYER', 'NEIGHBOUR'],
  's19b.top': ['NEIGHBOUR'],
};

/** True for a zine page id. */
function isZinePage(id: string): id is ZinePageId {
  return (ZINE_PAGES as readonly string[]).includes(id);
}

/**
 * Engine entry: the cabin as a studio CinematicScene. The v1 shots (11, 14, 16, 19) pose by
 * storyboard number; the v2 pages of chapter 4 (s13, STACK, s14a, SEAL) by shot id and panel.
 */
export const createScene: SceneFactory = () => {
  const set = createCabinSet();
  const base = adaptSeekSet('cabin', () => set)();
  let ctx: EngineContext | null = null;
  const zines = new Map<ZinePageId, ZinePage>();
  const drawn = new Map<string, HTMLElement>();
  /** A drawn DOM panel, built once. */
  const once = (key: string, build: () => HTMLElement): HTMLElement => {
    let node = drawn.get(key);
    if (!node) {
      node = build();
      drawn.set(key, node);
    }
    return node;
  };
  return {
    ...base,
    id: 'cabin',
    async init(context: EngineContext): Promise<void> {
      ctx = context;
      await base.init(context);
    },
    update(timeS: number, dt: number): void {
      if (ctx) {
        const { shot, localS } = ctx.locate(timeS);
        const results = ctx.results();
        const game = (ctx.game?.('stack') ?? null) as Readonly<StackState> | null;
        set.setStory(shot.id, localS, results.towerHeight, results.declined, game);
      }
      base.update(timeS, dt);
    },
    panelCamera: (shotId, panelId, localS, aspect) =>
      set.panelCamera(shotId, panelId, aspect, localS),
    anchor: (id) => set.anchor(id),
    faces: (shotId, panelId) => CABIN_FACES[`${shotId}.${panelId}`] ?? [],
    page(shotId, panelId, localS): HTMLElement | null {
      if (isZinePage(shotId) && panelId === 'sheet') {
        let page = zines.get(shotId);
        if (!page) {
          page = createZinePage(shotId, { thumb: true, hint: true });
          zines.set(shotId, page);
        }
        const timed = ctx?.shots.find((item) => item.id === shotId);
        page.update(new Set(timed ? cuesAt(timed, localS, null).map((cue) => cue.key) : []));
        return page.element;
      }
      const key = `${shotId}.${panelId}`;
      if (key === 's11p.brochure') return once(key, createBrochure);
      if (key === 's11p.safety') return once(key, createSafetyCard);
      if (key === 's19b.socks') return once(key, () => createSocks(ctx?.reducedMotion ?? false));
      return null;
    },
    pageAnchor(shotId, panelId, id): { x: number; y: number; r: number } | null {
      if (!isZinePage(shotId) || panelId !== 'sheet') return null;
      return zines.get(shotId)?.anchor(id) ?? null;
    },
    dispose(): void {
      for (const page of zines.values()) page.element.remove();
      for (const node of drawn.values()) node.remove();
      zines.clear();
      drawn.clear();
      base.dispose();
    },
  };
};
