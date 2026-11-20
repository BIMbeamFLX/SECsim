/**
 * Act 1 set: the grey open-plan office (shots 1 to 9 of `docs/INTRO.md`). Own scene, own cold
 * light, rain on the windows. Everything that moves is a function of (shot, t), so the director
 * can seek, skip and replay; only rain, typing and idle motion run free in update().
 */
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createRng, hash2 } from '../../util/random';
import { adaptSeekSet } from '../engine/adapters';
import type { SceneFactory } from '../engine/types';
import { buildOffice, disposeTree, type OfficeParts } from './office/build';
import type { CinematicContext, CinematicSet } from './office/contract';
import { type Figure, loadBuilder } from './office/figure';
import { rainUniforms } from './office/glass';
import { boxAt, instances, type Place, placeMatrix } from './office/kit';
import {
  cameraAt,
  chairSpin,
  chartProgress,
  clockHands,
  clockMinutes,
  deskShake,
  headLift,
  liftOpen,
  lightLevel,
  monitorPage,
  OFFICE_SHOTS,
  PLANT,
  phoneBuzz,
  phoneGlow,
  plantWilt,
  playerSeated,
} from './office/layout';
import { autoReplyScreen, calendarScreen, drawWhiteboard, toTexture } from './office/screens';

export type { CinematicContext, CinematicSet } from './office/contract';

/** Exposure the office is lit for. */
export const OFFICE_EXPOSURE = 0.9;
/** Chair model, shrunk from the CC0 Meshy community office chair. */
export const OFFICE_CHAIR_URL = 'models/cinematic/office-chair.glb';

const LEAF_COUNT = 14;
/** Light intensities at full level. */
const HEMI = 0.55;
const SUN = 1.3;
const ENV = 0.3;

/** The office set; create with createOfficeSet(). */
export interface OfficeSet extends CinematicSet {
  /** Current shot and time, as last passed to seek(). */
  readonly cursor: { shot: number; t: number };
}

/** Create the office set; call load() before the first render. */
export function createOfficeSet(): OfficeSet {
  const scene = new Scene();
  scene.name = 'intro-office';
  scene.background = new Color(0x0b0c0d);
  const camera = new PerspectiveCamera(50, 16 / 9, 0.05, 80);
  const cursor = { shot: 1, t: 0 };
  let parts: OfficeParts | null = null;
  let ctx: CinematicContext | null = null;
  let player: Figure | null = null;
  let manager: Figure | null = null;
  let chairs: InstancedMesh | null = null;
  let env: WebGLRenderTarget | null = null;
  let calendarTex: Texture | null = null;
  let replyTex: Texture | null = null;
  let boardStep = -1;
  let clock = 0;
  let level = 1;
  const hemi = new HemisphereLight(0xdfe7ee, 0x4d5054, HEMI);
  const sun = new DirectionalLight(0xeef3ff, SUN);
  const daylight = new DirectionalLight(0xb9c4cd, 0.45);
  const m = new Matrix4();
  const leafRng = createRng('intro:office:plant');
  const leafSeeds = Array.from({ length: LEAF_COUNT }, (_, i) => ({
    yaw: (i / LEAF_COUNT) * Math.PI * 2 * 2.4 + leafRng.range(-0.3, 0.3),
    height: 0.32 + (i / LEAF_COUNT) * 0.6,
    size: leafRng.range(0.7, 1.1),
    falls: i % 5 === 1,
    floor: { x: leafRng.range(0.3, 0.8), z: leafRng.range(-0.4, 0.3) },
  }));

  function setLights(next: number): void {
    level = next;
    if (!parts) return;
    const k = 0.04 + 0.96 * next;
    hemi.intensity = HEMI * k;
    sun.intensity = SUN * next;
    scene.environmentIntensity = ENV * k;
    parts.panels.color.setRGB(0.95, 0.97, 1).multiplyScalar(0.06 + 1.4 * next);
    for (const g of parts.glass) rainUniforms(g).uBright.value = 0.35 + 0.55 * next;
  }

  function poseColleagues(shot: number, t: number, idle: number): void {
    if (!parts) return;
    const { torsos, heads, hair, colleagueBase } = parts;
    colleagueBase.forEach((b, i) => {
      const lift = headLift(shot, t, b.delay);
      const bob = 0.006 * Math.sin(idle * 1.7 + b.phase);
      torsos.setMatrixAt(i, placeMatrix({ ...b.torso, y: b.torso.y + lift + bob }, m));
      placeMatrix({ ...b.head, y: b.head.y + lift + bob * 1.3 }, m);
      heads.setMatrixAt(i, m);
      hair.setMatrixAt(i, m);
    });
    torsos.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    hair.instanceMatrix.needsUpdate = true;
  }

  function posePlant(wilt: number): void {
    if (!parts) return;
    const leaves = parts.leaves;
    leafSeeds.forEach((s, i) => {
      // Healthy leaves point up and out; wilting bends them down along the stem.
      const fallen = s.falls && wilt > 0.85;
      const pitch = fallen ? 0 : -0.75 + wilt * 2.2;
      const place: Place = fallen
        ? { x: PLANT.x + s.floor.x, y: 0.005, z: PLANT.z + s.floor.z, yaw: s.yaw, sx: s.size }
        : {
            x: PLANT.x,
            y: PLANT.y + s.height - wilt * 0.1 * (i / LEAF_COUNT),
            z: PLANT.z,
            yaw: s.yaw,
            pitch,
            sx: s.size * (1 - 0.3 * wilt),
            sz: s.size * (1 - 0.15 * wilt),
          };
      leaves.setMatrixAt(i, placeMatrix(place, m));
    });
    leaves.count = LEAF_COUNT;
    leaves.instanceMatrix.needsUpdate = true;
    parts.leafMaterial.color.setRGB(0.44 - 0.04 * wilt, 0.54 - 0.22 * wilt, 0.33 - 0.12 * wilt);
  }

  function updateWhiteboard(progress: number): void {
    if (!parts) return;
    const step = Math.round(progress * 40);
    if (step === boardStep) return;
    boardStep = step;
    drawWhiteboard(parts.whiteboard.paint, step / 40);
    parts.whiteboard.texture.needsUpdate = true;
  }

  const set: OfficeSet = {
    name: 'office',
    scene,
    camera,
    shots: OFFICE_SHOTS,
    exposure: OFFICE_EXPOSURE,
    cursor,

    async load(context: CinematicContext): Promise<void> {
      ctx = context;
      parts = buildOffice(context.quality);
      scene.add(parts.root);
      const renderer: WebGLRenderer = context.renderer;
      const pmrem = new PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.04);
      room.dispose();
      pmrem.dispose();
      scene.environment = env.texture;
      hemi.position.set(0, 3, 0);
      sun.position.set(1.5, 9, 2.5);
      sun.target.position.set(0, 0, 0);
      daylight.position.set(-12, 6, -10);
      daylight.target.position.set(0, 0, 0);
      const shadows = context.quality !== 'low';
      sun.castShadow = shadows;
      if (shadows) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = PCFShadowMap;
        sun.shadow.mapSize.set(2048, 2048);
        const cam = sun.shadow.camera;
        cam.left = -11;
        cam.right = 11;
        cam.top = 7;
        cam.bottom = -7;
        cam.near = 1;
        cam.far = 20;
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.02;
        sun.shadow.radius = 4;
      }
      scene.add(hemi, sun, sun.target, daylight, daylight.target);
      calendarTex = parts.playerScreen.map;
      const scale = context.quality === 'low' ? 0.5 : 1;
      replyTex = toTexture(autoReplyScreen(Math.round(640 * scale), Math.round(400 * scale)));
      if (!calendarTex) calendarTex = toTexture(calendarScreen());

      const [chairResult, playerResult, managerResult] = await Promise.allSettled([
        new GLTFLoader().loadAsync(`${context.baseUrl}${OFFICE_CHAIR_URL}`),
        loadBuilder(context.baseUrl, true),
        loadBuilder(context.baseUrl, false, { body: [0.4, 0.41, 0.44], glow: 0x1a1a1a }, 0.7),
      ]);
      if (chairResult.status === 'fulfilled') {
        let source: Mesh | null = null;
        chairResult.value.scene.traverse((o) => {
          if ((o as Mesh).isMesh && !source) source = o as Mesh;
        });
        const mesh = source as Mesh | null;
        if (mesh) {
          const material = mesh.material as MeshStandardMaterial;
          material.color.setRGB(0.55, 0.56, 0.58);
          material.roughness = Math.max(material.roughness, 0.6);
          material.metalness = 0;
          chairs = instances(mesh.geometry, material, parts.chairSlots, 'office-chairs');
          parts.root.add(chairs);
          const single = new InstancedMesh(mesh.geometry, material, 1);
          single.setMatrixAt(0, new Matrix4());
          single.castShadow = true;
          single.receiveShadow = true;
          single.name = 'office-chair-player';
          parts.playerChair.add(single);
        }
      } else {
        // Fallback chair: seat and back boxes, so the floor never looks empty.
        const grey = new MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.8 });
        chairs = instances(boxAt(0.5, 0.5, 0.5), grey, parts.chairSlots, 'office-chairs-fallback');
        parts.root.add(chairs);
      }
      if (playerResult.status === 'fulfilled') {
        player = playerResult.value;
        const seat = parts.playerSeat;
        player.object.position.set(seat.x, 0.5 - player.hipHeightM + 0.1, seat.z + 0.02);
        player.object.rotation.y = seat.yaw;
        parts.root.add(player.object);
      }
      if (managerResult.status === 'fulfilled') {
        manager = managerResult.value;
        const spot = parts.managerSpot;
        manager.object.position.set(spot.x, 0, spot.z);
        manager.object.rotation.y = spot.yaw;
        parts.root.add(manager.object);
      }
      set.seek(cursor.shot, cursor.t);
    },

    seek(shot: number, t: number): void {
      cursor.shot = shot;
      cursor.t = t;
      const reduced = ctx?.reducedMotion ?? false;
      const key = cameraAt(shot, t, reduced);
      const shake = deskShake(shot, t);
      camera.position.set(key.pos[0] + shake * 0.4, key.pos[1] + shake, key.pos[2]);
      camera.lookAt(key.target[0], key.target[1], key.target[2]);
      if (camera.fov !== key.fov) {
        camera.fov = key.fov;
        camera.updateProjectionMatrix();
      }
      if (!parts) return;
      setLights(lightLevel(shot, t, reduced));
      const hands = clockHands(clockMinutes(shot, t));
      parts.hourHand.rotation.z = -hands.hour;
      parts.minuteHand.rotation.z = -hands.minute;
      poseColleagues(shot, t, clock);
      posePlant(plantWilt(shot, t));
      const page = monitorPage(shot);
      const map = page === 'calendar' ? calendarTex : replyTex;
      if (map && parts.playerScreen.map !== map) {
        parts.playerScreen.map = map;
        parts.playerScreen.needsUpdate = true;
      }
      if (player) player.object.visible = playerSeated(shot);
      parts.playerChair.rotation.y = (shot === 9 ? Math.PI * 0.15 : 0) + chairSpin(shot, t);
      const open = liftOpen(shot, t);
      parts.liftLeft.position.x = -4.5 - 0.275 - open * 0.5;
      parts.liftRight.position.x = -4.5 + 0.275 + open * 0.5;
      const glow = phoneGlow(shot, t);
      parts.glow.visible = glow > 0.001;
      (parts.glow.material as MeshBasicMaterial).opacity = glow;
      const buzz = phoneBuzz(shot, t);
      parts.phone.position.x = parts.glow.position.x + buzz;
      parts.mug.position.y = 0.74 + Math.abs(shake) * 0.6;
      updateWhiteboard(chartProgress(shot, t));
    },

    update(dt: number): void {
      clock += dt;
      if (!parts) return;
      for (const g of parts.glass) rainUniforms(g).uTime.value = clock;
      player?.update(dt);
      manager?.update(dt);
      poseColleagues(cursor.shot, cursor.t, clock);
      // One tube is dying: it drops out now and then (not with reduced motion).
      const flick = !ctx?.reducedMotion && hash2(Math.floor(clock * 12), 7, 3) > 0.93;
      const broken = parts.brokenPanel.material as MeshBasicMaterial;
      broken.color.copy(parts.panels.color).multiplyScalar(flick && level > 0.5 ? 0.25 : 1);
    },

    setAspect(aspect: number): void {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },

    dispose(): void {
      player?.dispose();
      manager?.dispose();
      player = null;
      manager = null;
      if (parts) {
        const extra = [replyTex, calendarTex, ...parts.textures].filter((x): x is Texture => !!x);
        disposeTree(parts.root, extra);
      }
      chairs = null;
      env?.dispose();
      env = null;
      // The shadow map's depth texture is not freed with its render target.
      sun.shadow.map?.depthTexture?.dispose();
      sun.shadow.dispose();
      scene.environment = null;
      scene.clear();
      parts = null;
    },
  };
  return set;
}

/** Engine entry: the office as a studio CinematicScene (shots 1 to 9). */
export const createScene: SceneFactory = adaptSeekSet('office', createOfficeSet);
