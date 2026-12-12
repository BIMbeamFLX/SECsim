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
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  HalfFloatType,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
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
import { withArt2d } from '../../art2d';
import { BUILDER_FILE } from '../../assets';
import { simplifyGeometry, triangleCount } from '../../render/simplify';
import { buildCabin, type CabinParts } from './cabin/build';
import { paperHatMaterial, wearPaperHat } from './cabin/hat';
import {
  bowlerOnSeat,
  CABIN_CAMERA,
  CABIN_PANEL_CAMERA,
  CABIN_SHOTS,
  clapEnvelope,
  crosswind,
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
import { buildSitPose } from './cabin/sit';
import { windowViewProvider } from './cabin/window';
import { disposeTree } from './office/build';
import type { CinematicContext, CinematicSet } from './office/contract';
import { type Figure, FIGURE_HEIGHT_M, loadFigure } from './office/figure';
import { rainUniforms } from './office/glass';
import { createGreyGentlemen, type GreyGentlemen, leftBehindGeometry } from './office/grey';
import { placeMatrix } from './office/kit';
import type { CameraMove } from './office/layout';
import { OFFICE_PRINT_ART, toTexture, zineCover } from './office/screens';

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
   * The intro v2 shot being filmed (its id and local time) and the invitations declined in the
   * office (the paler the Grey Gentleman in 2C).
   */
  setStory(shotId: string, t: number, declined?: number): void;
  /** Camera of a v2 panel ('shot.panel'), posed, or null for the v1 camera. */
  panelCamera(shotId: string, panelId: string, aspect: number): PerspectiveCamera | null;
  /** Head or prop for lettering: NEIGHBOUR, NEIGHBOUR_CHEST, PLAYER, GRILLE, BROCHURE. */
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

/** The neighbour's orange biscuit tin with its label (lines.ts): the cap gag of s13. */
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
  const story = { shot: '', t: 0, declined: 0 };
  let grey: GreyGentlemen | null = null;
  let people: PassengerMesh | null = null;
  /** What the sun's shadow map was last drawn for. */
  let shadowKey = '';
  let leftBehind: Mesh | null = null;
  let lapZine: Mesh | null = null;
  let tin: Mesh | null = null;
  /** The paper hats, one fitted to each build of the neighbour (cabin/hat.ts). */
  const hats: Mesh[] = [];
  let hatMaterial: MeshStandardMaterial | null = null;
  let standing: Figure | null = null;
  /** Fit a paper hat to a posed build of the neighbour and put it on his head. */
  const wearHat = (figure: Figure): void => {
    hatMaterial ??= paperHatMaterial();
    const hat = wearPaperHat(figure, hatMaterial);
    if (hat) hats.push(hat);
  };
  const panelCameras = new Map<string, PerspectiveCamera>();
  let clock = 0;
  // Cool sky above the seats, a warmer diffuse bounce under the bins.
  const hemi = new HemisphereLight(0xe4efff, 0xe2c9ac, 0.9);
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
    people?.setApplause(handsUp(shot, t), clapEnvelope(shot, t), t);
  }

  /**
   * The sun's shadow map is drawn only when something that throws a shadow changes (who sits
   * where, the shade), not at every cut and never on a timer: a redraw nearly doubles the cost
   * of its frame on an integrated GPU. The sun's colour and strength change per shot without a
   * redraw (the map holds depth only). What moves inside a shot throws no shadow: the crowd
   * (people.ts) and the cups that lean in the crosswind.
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
    if (tin) tin.visible = id.length > 0 && !zineOnLap(id);
  }

  function poseProps(lean: number): void {
    if (!parts) return;
    const { cups } = parts;
    parts.cupBase.forEach((c, i) => {
      cups.setMatrixAt(i, placeMatrix({ ...c, roll: lean }, m));
    });
    cups.instanceMatrix.needsUpdate = true;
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
      const zinePaper = new MeshStandardMaterial({ color: 0xf7931a, roughness: 0.7 });
      const zine = new Mesh(new BoxGeometry(0.15, 0.008, 0.21), Array(6).fill(zinePaper));
      lapZine = zine;
      // The office's painted zine (ORDERS-b4.md: also the lap zine) on the cover face, with the
      // title and ring the printer prop shows; the plain orange box stays until it loads.
      void withArt2d(OFFICE_PRINT_ART.zine, (_url, image) => {
        const cover = toTexture(zineCover(256, 360, image));
        const faces = [...(zine.material as MeshStandardMaterial[])];
        faces[2] = new MeshStandardMaterial({ map: cover, roughness: 0.7 });
        zine.material = faces;
      });
      lapZine.name = 'cabin-lap-zine';
      lapZine.position.set(parts.playerSeat.x + 0.06, 0.66, parts.playerSeat.z - 0.3);
      lapZine.rotation.set(-0.5, 0.25, 0);
      parts.root.add(lapZine);
      tin = biscuitTin();
      tin.position.set(parts.trayBase.x + 0.13, parts.trayBase.y + 0.0375,
        parts.trayBase.z - 0.02);
      tin.visible = false;
      parts.root.add(tin);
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
      // player's side of the armrest in the tray close-ups (s16, s14a).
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
        wearHat(neighbour);
      }
      if (nFar.status === 'fulfilled') {
        neighbourFar = nFar.value;
        seatFigure(neighbourFar, parts.neighbourSeat);
        fitBounds(neighbourFar);
        wearHat(neighbourFar);
        neighbourFar.object.visible = false;
      }
      if (up.status === 'fulfilled') {
        // s19b: he stands in the aisle beside row 4, facing the player at the window.
        standing = up.value;
        standing.update(0);
        standing.object.position.set(-0.14, 0, ROW_Z[4] - 0.04);
        standing.object.rotation.y = -Math.PI / 2;
        wearHat(standing);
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
      // A gentle lift in the unlit half of faces and the gate shot. No extra light pass.
      hemi.intensity = mood.ambient * (shot === 11 ? 1.26 : 1.12);
      scene.environmentIntensity = 0.35 * mood.ambient;
      parts.strips.color.setRGB(1, 0.95, 0.86).multiplyScalar(shot === 11 ? 0.7 : 1.1);
      applyView(shot, t);
      const shade = storyShade(story.shot, story.t) ?? shadeOpen(shot, t);
      parts.heroShade.scale.y = Math.max(0.03, 1 - shade);
      poseProps(wind.lean);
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
        if (neighbourFar) {
          const far = NEIGHBOUR_FAR_SHOTS.has(story.shot) && neighbour.object.visible;
          neighbourFar.object.visible = far;
          neighbourFar.setHeadTurn(h.yaw, h.roll, h.pitch);
          if (far) neighbour.object.visible = false;
        }
      }
      if (standing) standing.object.visible = story.shot === 's19b';
      // The hat is a gag of the v2 shots; it rides on whichever build is on screen.
      for (const hat of hats) hat.visible = story.shot.length > 0;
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

    setStory(shotId: string, t: number, declined = 0): void {
      const v2 = Object.keys(CABIN_PANEL_CAMERA).some((key) => key.startsWith(`${shotId}.`));
      story.shot = v2 ? shotId : '';
      story.t = t;
      story.declined = declined;
    },

    panelCamera(shotId: string, panelId: string, aspect: number): PerspectiveCamera | null {
      const key = `${shotId}.${panelId}`;
      const pose = CABIN_PANEL_CAMERA[key];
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
      for (const hat of hats) hat.geometry.dispose();
      hats.length = 0;
      hatMaterial?.map?.dispose();
      hatMaterial?.dispose();
      hatMaterial = null;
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
  's19.main': ['PLAYER', 'NEIGHBOUR'],
  's19b.top': ['NEIGHBOUR'],
};

/** True for a zine page id. */
function isZinePage(id: string): id is ZinePageId {
  return (ZINE_PAGES as readonly string[]).includes(id);
}

/**
 * Engine entry: the cabin as a studio CinematicScene. The v1 shots (11, 14, 16, 19) pose by
 * storyboard number; the v2 pages of chapter 4 (s13, s14a, SEAL) by shot id and panel.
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
        set.setStory(shot.id, localS, ctx.results().declined);
      }
      base.update(timeS, dt);
    },
    panelCamera: (shotId, panelId, _localS, aspect) => set.panelCamera(shotId, panelId, aspect),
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
