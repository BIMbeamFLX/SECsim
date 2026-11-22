/**
 * Cabin set: window seat in a passenger plane (shots 11, 13, 14, 16 and 19 of `docs/INTRO.md`).
 * Own scene and light. The view outside comes from the approach set, registered with
 * provideWindowView() (cabin/window.ts) or set directly with setWindowView(); without it painted
 * plates stand in. Every pose is a function of (shot, t), so the director can seek and skip.
 */
import {
  Color,
  DirectionalLight,
  HalfFloatType,
  HemisphereLight,
  Matrix4,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  type Texture,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { adaptSeekSet } from '../engine/adapters';
import type { Anchor, CinematicContext as EngineContext, SceneFactory } from '../engine/types';
import { BISCUIT_MAX, buildCabin, type CabinParts } from './cabin/build';
import {
  biscuitCount,
  CABIN_CAMERA,
  CABIN_PANEL_CAMERA,
  CABIN_SHOTS,
  clapAt,
  crosswind,
  handsUp,
  moodAt,
  neighbourHead,
  neighbourVisible,
  type Plate,
  plateAt,
  playerHead,
  POV_SHOTS,
  playerVisible,
  rainAt,
  SPEAKER_GRILLE,
  shadeOpen,
  storyBiscuits,
  WINDOW_VIEW,
} from './cabin/layout';
import { paintPlate } from './cabin/plates';
import { windowViewProvider } from './cabin/window';
import { disposeTree } from './office/build';
import type { CinematicContext, CinematicSet } from './office/contract';
import { type Figure, loadBuilder } from './office/figure';
import { rainUniforms } from './office/glass';
import { placeMatrix } from './office/kit';
import type { CameraMove } from './office/layout';
import { toTexture } from './office/screens';

export { WINDOW_VIEW } from './cabin/layout';
export { provideWindowView, type WindowViewRenderer } from './cabin/window';

/** Exposure the cabin is lit for. */
export const CABIN_EXPOSURE = 0.85;

/** The cabin set; create with createCabinSet(). */
export interface CabinSet extends CinematicSet {
  /** Fixed view outside the window (wins over a registered provider); null to release it. */
  setWindowView(texture: Texture | null): void;
  /** The intro v2 shot being filmed (its id and local time) and the rebuilt tower's height. */
  setStory(shotId: string, t: number, towerHeight: number): void;
  /** Camera of a v2 panel ('shot.panel'), posed, or null for the v1 camera. */
  panelCamera(shotId: string, panelId: string, aspect: number): PerspectiveCamera | null;
  /** Head or prop for lettering: NEIGHBOUR, PLAYER, GRILLE. */
  anchor(id: string): Anchor | null;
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
  let env: WebGLRenderTarget | null = null;
  let fixed: Texture | null = null;
  let provided: Texture | null = null;
  let target: WebGLRenderTarget | null = null;
  const plates = new Map<Plate, Texture>();
  const cursor = { shot: 11, t: 0 };
  const story = { shot: '', t: 0, tower: 10 };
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
    if (!parts) return;
    const { hands } = parts;
    const up = handsUp(shot, t);
    parts.passengerBase.forEach((b, i) => {
      const clap = clapAt(shot, t, b.phase);
      const gap = 0.09 * (1 - clap) + 0.035;
      const y = (0.66 + 0.52 * up) * b.size;
      const z = b.z - 0.16 - 0.12 * up;
      hands.setMatrixAt(2 * i, placeMatrix({ x: b.x - gap, y, z }, m));
      hands.setMatrixAt(2 * i + 1, placeMatrix({ x: b.x + gap, y, z }, m));
    });
    hands.count = up > 0.01 ? parts.passengerBase.length * 2 : 0;
    hands.instanceMatrix.needsUpdate = true;
  }

  function poseProps(shot: number, t: number, lean: number): void {
    if (!parts) return;
    const { cups, coffee, biscuits, biscuitBase: base } = parts;
    parts.cupBase.forEach((c, i) => {
      placeMatrix({ ...c, roll: lean }, m);
      cups.setMatrixAt(i, m);
      coffee.setMatrixAt(i, m);
    });
    cups.instanceMatrix.needsUpdate = true;
    coffee.instanceMatrix.needsUpdate = true;
    const v2 = storyBiscuits(story.shot, story.t, story.tower);
    const later = shot > 13 ? story.tower : null;
    const count = Math.min(v2 ?? later ?? biscuitCount(shot, t), BISCUIT_MAX);
    for (let i = 0; i < count; i += 1) {
      // The tower sways with the gust but never falls: the one stable thing on board.
      const h = i * 0.0092;
      const x = base.x - Math.sin(lean * 1.2) * h * 0.6;
      biscuits.setMatrixAt(i, placeMatrix({ x, y: base.y + h, z: base.z, yaw: (i % 3) * 0.35 }, m));
    }
    biscuits.count = count;
    biscuits.instanceMatrix.needsUpdate = true;
  }

  const set: CabinSet = {
    name: 'cabin',
    scene,
    camera,
    shots: CABIN_SHOTS,
    exposure: CABIN_EXPOSURE,

    async load(context: CinematicContext): Promise<void> {
      ctx = context;
      parts = buildCabin(plateTexture('apron'));
      scene.add(parts.root);
      const pmrem = new PMREMGenerator(context.renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.04);
      room.dispose();
      pmrem.dispose();
      scene.environment = env.texture;
      sun.position.set(-8, 3.5, -3);
      sun.target.position.set(0, 1, 0);
      scene.add(hemi, sun, sun.target);
      const [p, n] = await Promise.allSettled([
        loadBuilder(context.baseUrl, true),
        loadBuilder(context.baseUrl, true, { body: [2.6, 1.7, 1.0] }, 0.4),
      ]);
      const seatFigure = (f: Figure, seat: { x: number; y: number; z: number }): void => {
        f.object.position.set(seat.x, seat.y - f.hipHeightM + 0.07, seat.z);
        f.object.rotation.y = Math.PI;
        parts?.root.add(f.object);
      };
      if (p.status === 'fulfilled') {
        player = p.value;
        seatFigure(player, parts.playerSeat);
      }
      if (n.status === 'fulfilled') {
        neighbour = n.value;
        seatFigure(neighbour, parts.neighbourSeat);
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
      parts.heroShade.scale.y = Math.max(0.03, 1 - shadeOpen(shot, t));
      posePassengers(shot, t);
      poseProps(shot, t, wind.lean);
      if (player) {
        player.object.visible = playerVisible(shot) && !POV_SHOTS.has(story.shot);
        // In the v2 shots of chapter 4 the player is awake and talks to the neighbour.
        const awake = { yaw: -0.35, roll: 0, pitch: 0.12 };
        const h = story.shot.length > 0 ? awake : playerHead(shot);
        player.setHeadTurn(h.yaw, h.roll, h.pitch);
      }
      if (neighbour) {
        neighbour.object.visible = neighbourVisible(shot);
        const h = neighbourHead(shot, t);
        neighbour.setHeadTurn(h.yaw, h.roll, h.pitch);
      }
    },

    update(dt: number): void {
      clock += dt;
      if (!parts) return;
      rainUniforms(parts.heroGlass).uTime.value = clock;
      rainUniforms(parts.sideGlass).uTime.value = clock;
      player?.update(dt);
      neighbour?.update(dt);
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

    setStory(shotId: string, t: number, towerHeight: number): void {
      const v2 = Object.keys(CABIN_PANEL_CAMERA).some((key) => key.startsWith(`${shotId}.`));
      story.shot = v2 ? shotId : '';
      story.t = t;
      story.tower = towerHeight;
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
      if (id === 'NEIGHBOUR') return head(neighbour);
      if (id === 'PLAYER') return head(player);
      if (id === 'GRILLE') return { position: new Vector3(...SPEAKER_GRILLE), radiusM: 0.05 };
      return null;
    },

    dispose(): void {
      player?.dispose();
      neighbour?.dispose();
      player = null;
      neighbour = null;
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
  's13.main': ['PLAYER', 'NEIGHBOUR'],
  'mg4r.cabin': ['PLAYER', 'NEIGHBOUR'],
};

/**
 * Engine entry: the cabin as a studio CinematicScene. The v1 shots (11, 14, 16, 19) pose by
 * storyboard number; the v2 pages of chapter 4 (s13, STACK, s14a, SEAL) by shot id and panel.
 */
export const createScene: SceneFactory = () => {
  const set = createCabinSet();
  const base = adaptSeekSet('cabin', () => set)();
  let ctx: EngineContext | null = null;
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
        set.setStory(shot.id, localS, ctx.results().towerHeight);
      }
      base.update(timeS, dt);
    },
    panelCamera: (shotId, panelId, _localS, aspect) => set.panelCamera(shotId, panelId, aspect),
    anchor: (id) => set.anchor(id),
    faces: (shotId, panelId) => CABIN_FACES[`${shotId}.${panelId}`] ?? [],
  };
};
