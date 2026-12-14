/**
 * Act 1 set: Floor 4, Branch 384 of the Time-Savings Bank (INTRO.md chapter 1, s01 to s09c).
 * Own scene, own cold light, rain on the windows, the Grey Gentlemen (after Michael Ende's
 * Momo) among the desks. Everything that moves is a function of (shot id, t), so the director
 * can seek, skip, replay and render several panels of one page; only rain and idle motion run
 * free in update(). Panels have their own cameras (office/layout.ts), heads and props are
 * anchors for the lettering, and the zine and calendar pages are DOM.
 */
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  type Texture,
  TorusGeometry,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAST, castLodFile, OFFICE_CAST } from '../../npc/cast';
import { createRng, hash2 } from '../../util/random';
import type {
  Anchor,
  CinematicContext as EngineContext,
  CinematicScene,
  SceneFactory,
  TimedShot,
} from '../engine/types';
import { buildOffice, disposeTree, type OfficeParts } from './office/build';
import { officeChairGeometry } from './office/chair';
import type { CinematicContext } from './office/contract';
import { buildDressing, type OfficeDressing } from './office/dressing';
import { type Figure, loadBuilder, loadCastFigure, loadFigure } from './office/figure';
// Round 20: manager and scarf colleague are cast figures with faces (MakeHuman CC0); until then
// both were grey tinted copies of the player's hooded figure.
import { rainUniforms } from './office/glass';
import { createGreyGentlemen, type GreyGentlemen } from './office/grey';
import { instances, type Place, placeMatrix } from './office/kit';
import {
  BADGE,
  badgeState,
  cameraAt,
  cameraKey,
  chairSpin,
  chartProgress,
  clockHands,
  clockMinutes,
  clockSeconds,
  deskFlowers,
  deskPlaces,
  deskShake,
  GREY_SEATED,
  greyFade,
  greyGentlemen,
  hazeDensity,
  headLift,
  liftOpen,
  lightLevel,
  monitorPage,
  OFFICE_CAMERA,
  OFFICE_SHOT_SECONDS,
  OFFICE_SHOTS,
  PIZZA,
  PLANT,
  PLAYER_DESK,
  PRINTER,
  phoneBuzz,
  phoneGlow,
  pizzaCut,
  playerHeadTurn,
  playerSeated,
  SCARF_DESK,
  scarfHand,
  seatOf,
  SWITCH,
  sleeveReach,
  switchOff,
  zineOut,
} from './office/layout';
import { createFieldGuide, createZineCover } from './office/pages';
import { buildProps, type OfficeProps } from './office/props';
import {
  autoReplyScreen,
  calendarScreen,
  drawWhiteboard,
  itNoticeScreen,
  OFFICE_ART,
  suspendedScreen,
  swapInPicture,
  toTexture,
} from './office/screens';

export type { CinematicContext } from './office/contract';

/** Exposure the office is lit for. */
export const OFFICE_EXPOSURE = 0.9;

const LEAF_COUNT = 14;
/**
 * The colleague's scarf (s05b), metres: a chunky knitted loop around the collar, one end down
 * the chest and one down the back, so the hero of the panel is the man with the scarf from
 * behind too (the box loop of the first round hid under his collar; audit 2026-11-26).
 */
export const SCARF = {
  ringM: 0.1,
  thickM: 0.04,
  dropM: 0.06,
  endM: 0.32,
  widthM: 0.11,
} as const;

/** The scarf, around the neck at the origin, the figure looking to +z. */
function scarfMesh(): Group {
  const wool = new MeshStandardMaterial({ color: 0x34363a, roughness: 1 });
  const stripe = new MeshStandardMaterial({ color: 0xb9b6b0, roughness: 1 });
  const group = new Group();
  group.name = 'office-scarf';
  const ring = new Mesh(new TorusGeometry(SCARF.ringM, SCARF.thickM, 8, 18), wool);
  ring.rotation.x = Math.PI / 2 + 0.25;
  ring.scale.set(1.12, 1, 1);
  group.add(ring);
  // The two ends: one hangs down the chest a little to one side, one down the back.
  for (const [z, x, tilt, len] of [
    [0.1, 0.05, 0.12, SCARF.endM * 0.8],
    [-0.13, -0.04, -0.3, SCARF.endM],
  ] as const) {
    const end = new Group();
    end.position.set(x, -0.02, z);
    end.rotation.x = tilt;
    const cloth = new Mesh(new BoxGeometry(SCARF.widthM, len, 0.026), wool);
    cloth.position.y = -len / 2;
    const band = new Mesh(new BoxGeometry(SCARF.widthM + 0.004, 0.02, 0.03), stripe);
    band.position.y = -len + 0.05;
    end.add(cloth, band);
    group.add(end);
  }
  group.traverse((child) => {
    child.castShadow = true;
  });
  return group;
}

/**
 * Colleagues nearest the player's desk drawn as seated cast figures typing (the others stay
 * grey busts), by quality tier. Their hip joint sits at the chair height the player's does.
 */
export const DESK_WORKERS = { low: 2, medium: 5, high: 5, hipM: 0.6, towardDeskM: 0.08 } as const;
/**
 * The next colleagues out, and the two meeting attendees, as light cast builds (`cast/face/mid/`,
 * about 3k triangles, with faces) instead of faceless capsule busts (round 20). The busts stay
 * for the far desks, where the comic panel reads them as silhouettes.
 */
export const DESK_LOD_WORKERS = { low: 0, medium: 8, high: 12 } as const;
/** Light intensities at full level. */
const HEMI = 0.55;
const SUN = 1.3;
const ENV = 0.3;

/** Panel whose camera is the set's main camera in a shot of several panels (v1 look). */
const MAIN_PANEL: Readonly<Record<string, string>> = { s03: 'floor', s05b: 'left' };

/** Faces each panel keeps free of balloons. */
const FACES: Readonly<Record<string, readonly string[]>> = {
  s05: ['MANAGER', 'COLLEAGUE', 'COLLEAGUE_2', 'GREY_SEATED'],
  's05b.left': ['SCARF'],
  's03.floor': ['PLAYER'],
};

/** The office set; create with createOfficeSet(). */
export interface OfficeSet {
  readonly scene: Scene;
  /** Camera of the lone panel of a shot (and of the v1 look). */
  readonly camera: PerspectiveCamera;
  readonly exposure: number;
  /** Shot ids this set films. */
  readonly shots: readonly string[];
  /** Current shot and time, as last passed to seek(). */
  readonly cursor: { shot: string; t: number };
  load(ctx: CinematicContext): Promise<void>;
  /** Pose props for a shot, t seconds after its start; any order, any t (seekable). */
  seek(shot: string, t: number, durationS?: number): void;
  /** Free-running motion that needs no seeking (rain, breathing), dt in seconds. */
  update(dt: number): void;
  /** Camera of one panel, posed for the shot at t with an aspect. */
  panelCamera(shot: string, panel: string, t: number, aspect: number): PerspectiveCamera;
  /** Head or prop position by id for the lettering, or null. */
  anchor(id: string, shot: string, panel: string): Anchor | null;
  /** Faces a panel keeps free. */
  faces(shot: string, panel: string): readonly string[];
  /** DOM content of a panel, or null. */
  page(shot: string, panel: string, t: number, timed?: TimedShot): HTMLElement | null;
  /** DECLINE!'s result: cards declined (paler Grey Gentlemen, flowers by the phone). */
  setDeclined(count: number): void;
  dispose(): void;
}

/** Create the office set; call load() before the first render. */
export function createOfficeSet(): OfficeSet {
  const scene = new Scene();
  scene.name = 'intro-office';
  scene.background = new Color(0x0b0c0d);
  const camera = new PerspectiveCamera(50, 16 / 9, 0.05, 80);
  const panelCameras = new Map<string, PerspectiveCamera>();
  const cursor = { shot: 's01', t: 0 };
  let parts: OfficeParts | null = null;
  let props: OfficeProps | null = null;
  let dressing: OfficeDressing | null = null;
  let greys: GreyGentlemen | null = null;
  let ctx: CinematicContext | null = null;
  let player: Figure | null = null;
  let manager: Figure | null = null;
  let scarf: Figure | null = null;
  /** Seated cast figures that replace the busts of some colleagues. */
  let workers: { figure: Figure; index: number; y: number; delay: number }[] = [];
  const replaced = new Set<number>();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  let chairs: InstancedMesh | null = null;
  let env: WebGLRenderTarget | null = null;
  type ScreenName = 'calendar' | 'itnotice' | 'autoreply' | 'suspended';
  const screens: Partial<Record<ScreenName, Texture>> = {};
  let scarfWork: Texture | null = null;
  let boardStep = -1;
  /** The painted board the whiteboard was last drawn on (it may load after the first draw). */
  let boardBase: CanvasImageSource | null = null;
  let clock = 0;
  let declined = 0;
  let level = 1;
  const field = { current: null as TimedShot | null };
  let guide: ReturnType<typeof createFieldGuide> | null = null;
  let cover: HTMLElement | null = null;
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

  function poseColleagues(shot: string, t: number, idle: number): void {
    if (!parts) return;
    const { torsos, heads, hair, colleagueBase } = parts;
    colleagueBase.forEach((b, i) => {
      if (replaced.has(i)) {
        torsos.setMatrixAt(i, hidden);
        heads.setMatrixAt(i, hidden);
        hair.setMatrixAt(i, hidden);
        return;
      }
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
    // Keep seated hips anchored. A glance towards the lift leads the rows behind them.
    for (const w of workers) {
      const turn = headLift(shot, t, w.delay);
      w.figure.setHeadTurn(-1.35 * turn, 0.28 * turn);
    }
  }

  /** Colleague indices nearest the player's seat, nearest first. */
  function nearestColleagues(count: number): number[] {
    if (!parts) return [];
    const seat = parts.playerSeat;
    return parts.colleagueBase
      .map((b, i) => ({ i, d: Math.hypot(b.torso.x - seat.x, b.torso.z - seat.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, count)
      .map((c) => c.i);
  }

  /** Seat a cast figure at a colleague's desk: hips at chair height, a little towards the desk. */
  function seatWorker(figure: Figure, index: number): { y: number; delay: number } {
    const base = parts?.colleagueBase[index];
    if (!base) return { y: 0, delay: 0 };
    const yaw = base.torso.yaw ?? 0;
    const toward = DESK_WORKERS.towardDeskM;
    const hip = figure.hip.clone().applyAxisAngle(new Vector3(0, 1, 0), yaw);
    const x = base.torso.x + Math.sin(yaw) * toward - hip.x;
    const z = base.torso.z + Math.cos(yaw) * toward - hip.z;
    const y = DESK_WORKERS.hipM - figure.hipHeightM;
    figure.object.position.set(x, y, z);
    figure.object.rotation.y = yaw;
    return { y, delay: base.delay };
  }

  /** How far the window plant has given up: a little more after every meeting. */
  function plantWilt(shot: string): number {
    const index = (OFFICE_SHOTS as readonly string[]).indexOf(shot);
    return Math.min(0.25 + Math.max(index, 0) * 0.07, 1);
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
    if (step === boardStep && parts.whiteboard.base === boardBase) return;
    boardStep = step;
    boardBase = parts.whiteboard.base;
    drawWhiteboard(parts.whiteboard.paint, step / 40, parts.whiteboard.base);
    parts.whiteboard.texture.needsUpdate = true;
  }

  function poseProps(shot: string, t: number): void {
    if (!props || !parts) return;
    props.hazeMaterial.opacity = hazeDensity(shot);
    // Grey Gentlemen: in the lift and among the desks in s03, writing in s09.
    if (greys) {
      const spots = shot === 's03'
        ? [...greyGentlemen('s03', 'lift'), ...greyGentlemen('s03', 'floor')]
        : greyGentlemen(shot, 'main');
      greys.place(spots);
      greys.seat(shot === 's05' ? GREY_SEATED : null);
      greys.setFade(greyFade(shot, declined));
    }
    props.liftLight.intensity = shot === 's03' ? 2.4 : 0.6;
    // The voice switch and the grey sleeve.
    const reach = sleeveReach(shot, t);
    props.sleeve.visible = shot === 's05b';
    const away = 1 - reach;
    props.sleeve.position.set(
      SWITCH.x - 0.06 - away * 0.25,
      SWITCH.y - 0.02,
      SWITCH.z + 0.04 + away * 0.35,
    );
    props.sleeve.rotation.set(0, Math.PI / 2 + 0.5 * (1 - reach), 0.12);
    props.switchToggle.rotation.z = switchOff(shot, t) ? -0.5 : 0.5;
    // Pizza: whole until the press has passed the middle, then in 64 slices.
    const cut = pizzaCut(shot, t);
    props.pizzaWhole.visible = cut.roller < 0.5;
    props.pizzaSliced.visible = cut.roller >= 0.5;
    props.press.visible = shot === 's05c';
    props.hands.visible = shot === 's05c';
    const pressX = PIZZA.x + 0.32 - 0.64 * cut.roller;
    props.press.rotation.y = Math.PI / 2;
    props.press.position.set(pressX + 0.05, PIZZA.y + 0.005, PIZZA.z);
    props.hands.position.set(pressX, PIZZA.y, PIZZA.z + 0.05);
    props.insert.visible = shot === 's05c';
    // Zine out of the printer and into the player's hand.
    const z = zineOut(shot, t);
    props.zine.visible = z.out > 0 || shot === 's09';
    props.zine.position.set(
      PRINTER.x,
      PRINTER.cabinetY + 0.09 + z.lift * 0.12,
      PRINTER.z - 0.16 - 0.16 * z.out - z.lift * 0.1,
    );
    props.zine.rotation.x = -0.25 * z.lift;
    props.zineHand.visible = shot === 's09' && t > 0.4;
    props.zineHand.position.copy(props.zine.position).add(new Vector3(0.1, 0.01, -0.02));
    props.badgeDisplay.color.setHex(badgeState(shot, t) === 'red' ? 0xd03a2a : 0x8fa38f);
    // The kept hours of DECLINE! stand by the phone, the only colour next to its glow.
    const flowers = deskFlowers(shot, declined);
    props.flowers.count = flowers;
    props.stems.count = flowers;
    // The scarf colleague raises his hand; his screen goes dark at the click.
    scarf?.setArmRaise('right', scarfHand(shot, t));
    const screen = switchOff(shot, t) ? screens.suspended : scarfWork;
    if (screen && parts.scarfScreen.map !== screen) {
      parts.scarfScreen.map = screen;
      parts.scarfScreen.needsUpdate = true;
    }
  }

  const set: OfficeSet = {
    scene,
    camera,
    shots: OFFICE_SHOTS,
    exposure: OFFICE_EXPOSURE,
    cursor,

    async load(context: CinematicContext): Promise<void> {
      ctx = context;
      parts = buildOffice(context.quality);
      // Small unnamed set pieces (kitchen, lift, frames, rails) cast no shadow: 17 shadow
      // draws for about 700 triangles that only land against walls or under the desks.
      parts.root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && !(m as InstancedMesh).isInstancedMesh && !m.name) m.castShadow = false;
      });
      scene.add(parts.root);
      props = buildProps(parts.root, context.quality);
      dressing = buildDressing(parts.root, context.quality, [
        parts.panels,
        parts.brokenPanel.material as MeshBasicMaterial,
      ]);
      greys = createGreyGentlemen(6);
      parts.root.add(greys.standing, greys.seated);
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
      const scale = context.quality === 'low' ? 0.5 : 1;
      const w = Math.round(640 * scale);
      const h = Math.round(400 * scale);
      screens.calendar = parts.playerScreen.map ?? toTexture(calendarScreen(w, h));
      const itnotice = toTexture(itNoticeScreen(w, h));
      const autoreply = toTexture(autoReplyScreen(w, h));
      const [sw, sh] = [Math.round(512 * scale), Math.round(320 * scale)];
      const suspended = toTexture(suspendedScreen(sw, sh));
      // The painted screens replace the code ones once they load; the words stay code.
      swapInPicture(OFFICE_ART.it, itnotice, (image) => itNoticeScreen(w, h, image));
      swapInPicture(OFFICE_ART.chrome, autoreply, (image) => autoReplyScreen(w, h, image));
      swapInPicture(OFFICE_ART.suspended, suspended, (image) => suspendedScreen(sw, sh, image));
      screens.itnotice = itnotice;
      screens.autoreply = autoreply;
      screens.suspended = suspended;
      scarfWork = parts.scarfScreen.map;

      const full = DESK_WORKERS[context.quality];
      const near = nearestColleagues(full + DESK_LOD_WORKERS[context.quality]);
      const attendees = context.quality === 'low' ? [] : parts.meetingIndices;
      const seats = [...near, ...attendees];
      const idAt = (k: number) => OFFICE_CAST[k % OFFICE_CAST.length];
      const memberAt = (k: number) => CAST[idAt(k)];
      const [playerResult, managerResult, scarfResult, ...workerResults] =
        await Promise.allSettled([
          loadBuilder(context.baseUrl, true),
          loadCastFigure(context.baseUrl, CAST.office_suit, 'stand', 0.7),
          loadCastFigure(context.baseUrl, CAST.office_scarf, 'sit', 1.3),
          ...seats.map((_, k) =>
            k < full
              ? loadCastFigure(context.baseUrl, memberAt(k), 'sit', k)
              : loadFigure(context.baseUrl, castLodFile(idAt(k + 2)), memberAt(k + 2).heightM,
                'sit', undefined, k),
          ),
        ]);
      {
        // Round 20: the chair is built in code (office/chair.ts, about 600 triangles, flat
        // colours) instead of the 1,781-triangle Meshy chair with its blotchy texture.
        const geometry = officeChairGeometry();
        const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75,
          metalness: 0 });
        material.name = 'office-chair';
        chairs = instances(geometry, material, parts.chairSlots, 'office-chairs');
        parts.root.add(chairs);
        const single = new InstancedMesh(geometry, material, 1);
        single.setMatrixAt(0, new Matrix4());
        single.castShadow = true;
        single.receiveShadow = true;
        single.name = 'office-chair-player';
        parts.playerChair.add(single);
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
      if (scarfResult.status === 'fulfilled') {
        scarf = scarfResult.value;
        const seat = seatOf(deskPlaces()[SCARF_DESK]);
        // Hips over the seat point, as the desk workers sit (seatWorker).
        const hip = scarf.hip.clone().applyAxisAngle(new Vector3(0, 1, 0), seat.yaw);
        scarf.object.position.set(seat.x - hip.x, DESK_WORKERS.hipM - scarf.hipHeightM,
          seat.z - 0.02 - hip.z);
        scarf.object.rotation.y = seat.yaw;
        parts.root.add(scarf.object);
        scarf.update(0);
        const neck = scarf.model.joints.head?.getWorldPosition(new Vector3());
        if (neck) {
          const knit = scarfMesh();
          knit.position.set(neck.x, neck.y - SCARF.dropM, neck.z);
          // The seated cast figures look to -z of their seat yaw (seatOf).
          knit.rotation.y = seat.yaw + Math.PI;
          parts.root.add(knit);
        }
      }
      workerResults.forEach((result, k) => {
        if (result.status !== 'fulfilled' || !parts) return;
        const figure = result.value;
        const index = seats[k];
        replaced.add(index);
        workers.push({ figure, index, ...seatWorker(figure, index) });
        parts.root.add(figure.object);
      });
      set.seek(cursor.shot, cursor.t);
    },

    seek(shot: string, t: number, durationS?: number): void {
      cursor.shot = shot;
      cursor.t = t;
      const reduced = ctx?.reducedMotion ?? false;
      const planned = OFFICE_SHOT_SECONDS[shot as keyof typeof OFFICE_SHOT_SECONDS] ?? 5;
      const length = durationS ?? planned;
      const key = cameraKey(shot, MAIN_PANEL[shot] ?? 'main');
      if (OFFICE_CAMERA[key]) {
        const pose = cameraAt(key, t, reduced);
        const shake = reduced ? 0 : deskShake(shot, t);
        camera.position.set(pose.pos[0] + shake * 0.4, pose.pos[1] + shake, pose.pos[2]);
        camera.up.set(...(pose.up ?? [0, 1, 0]));
        camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
        if (camera.fov !== pose.fov) {
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
        }
      }
      if (!parts) return;
      setLights(lightLevel(shot, t, reduced));
      const hands = clockHands(clockMinutes(shot, t));
      parts.hourHand.rotation.z = -hands.hour;
      parts.minuteHand.rotation.z = -hands.minute;
      if (dressing) {
        dressing.secondHand.rotation.z = -(clockSeconds(shot, t) / 60) * Math.PI * 2;
      }
      poseColleagues(shot, t, clock);
      posePlant(plantWilt(shot));
      const page = monitorPage(shot);
      const map = screens[page];
      if (map && parts.playerScreen.map !== map) {
        parts.playerScreen.map = map;
        parts.playerScreen.needsUpdate = true;
      }
      if (player) {
        player.object.visible = playerSeated(shot);
        player.setHeadTurn(playerHeadTurn(shot, t), 0);
      }
      parts.playerChair.rotation.y = (shot === 's09' ? Math.PI * 0.15 : 0) + chairSpin(shot, t);
      const open = liftOpen(shot, t, length);
      parts.liftLeft.position.x = -4.5 - 0.275 - open * 0.5;
      parts.liftRight.position.x = -4.5 + 0.275 + open * 0.5;
      const glow = phoneGlow(shot, t);
      parts.glow.visible = glow > 0.001;
      (parts.glow.material as MeshBasicMaterial).opacity = glow;
      const buzz = phoneBuzz(shot, t);
      parts.phone.position.x = parts.glow.position.x + buzz;
      parts.mug.position.y = 0.74 + Math.abs(deskShake(shot, t)) * 0.6;
      updateWhiteboard(chartProgress(shot, t));
      poseProps(shot, t);
    },

    update(dt: number): void {
      clock += dt;
      if (!parts) return;
      for (const g of parts.glass) rainUniforms(g).uTime.value = clock;
      player?.update(dt);
      manager?.update(dt);
      scarf?.update(dt);
      for (const w of workers) w.figure.update(dt);
      greys?.update(clock);
      poseColleagues(cursor.shot, cursor.t, clock);
      // One tube is dying: it drops out at most once in 1.25 s (never with reduced motion).
      const beat = Math.floor(clock / 1.25);
      const flick = !ctx?.reducedMotion && hash2(beat, 7, 3) > 0.6 && clock % 1.25 < 0.06;
      const broken = parts.brokenPanel.material as MeshBasicMaterial;
      broken.color.copy(parts.panels.color).multiplyScalar(flick && level > 0.5 ? 0.25 : 1);
    },

    panelCamera(shot: string, panel: string, t: number, aspect: number): PerspectiveCamera {
      const key = cameraKey(shot, panel);
      let cam = panelCameras.get(key);
      if (!cam) {
        cam = new PerspectiveCamera(50, aspect, 0.05, 80);
        panelCameras.set(key, cam);
      }
      const pose = cameraAt(key, t, ctx?.reducedMotion ?? false);
      const shake = ctx?.reducedMotion ? 0 : deskShake(shot, t);
      cam.position.set(pose.pos[0] + shake * 0.4, pose.pos[1] + shake, pose.pos[2]);
      cam.up.set(...(pose.up ?? [0, 1, 0]));
      cam.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      if (cam.fov !== pose.fov || Math.abs(cam.aspect - aspect) > 1e-4) {
        cam.fov = pose.fov;
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
      return cam;
    },

    anchor(id: string, shot: string, panel: string): Anchor | null {
      if (!parts) return null;
      const head = (figure: Figure | null, lift = 0.05): Anchor | null => {
        const bone = figure?.model.joints.head;
        if (!bone || !figure?.object.visible) return null;
        const p = bone.getWorldPosition(new Vector3());
        p.y += lift;
        return { position: p, radiusM: 0.14, face: true };
      };
      switch (id) {
        case 'MANAGER':
          if (shot === 's05c') {
            const hands = new Vector3(PIZZA.x, PIZZA.y + 0.12, PIZZA.z - 0.28);
            return { position: hands, radiusM: 0.05 };
          }
          return head(manager);
        case 'COLLEAGUE':
          if (shot === 's05c' && panel === 'insert') {
            const p = props?.insert.position.clone() ?? new Vector3();
            return { position: p.add(new Vector3(0, -0.22, 0)), radiusM: 0.06 };
          }
          return { position: parts.meetingHeads[0].clone(), radiusM: 0.13, face: true };
        case 'COLLEAGUE_2':
          return { position: parts.meetingHeads[1].clone(), radiusM: 0.13, face: true };
        case 'GREY_SEATED':
          return {
            position: new Vector3(GREY_SEATED.x, 1.36, GREY_SEATED.z),
            radiusM: 0.16,
            face: true,
          };
        case 'LEDGER': {
          // The ledger on his knee (office/grey.ts): 0.36 m in front of him, 0.59 m high.
          const x = GREY_SEATED.x + Math.sin(GREY_SEATED.yaw) * 0.36;
          const z = GREY_SEATED.z + Math.cos(GREY_SEATED.yaw) * 0.36;
          return { position: new Vector3(x, 0.62, z), radiusM: 0.08 };
        }
        case 'SCARF':
          return head(scarf, 0.08);
        case 'SCARF_SCREEN': {
          const top = parts.scarfScreenAt.clone().add(new Vector3(0, 0.18, 0));
          return { position: top, radiusM: 0.05 };
        }
        case 'PLAYER':
          return head(player);
        case 'MONITOR': {
          const d = deskPlaces()[PLAYER_DESK];
          const z = d.rowZ + d.side * 0.191;
          return { position: new Vector3(d.x + 0.12, 1.07, z), radiusM: 0.12 };
        }
        case 'BADGE':
          return { position: new Vector3(BADGE.x, BADGE.y, BADGE.z), radiusM: 0.05 };
        case 'MANAGER_EXIT':
          // Off the left edge of s09: the tail leaves the panel towards the meeting room.
          return { position: new Vector3(-0.5, 2.55, 5.4), radiusM: 0.1 };
        default:
          return null;
      }
    },

    faces(shot: string, panel: string): readonly string[] {
      return FACES[cameraKey(shot, panel)] ?? [];
    },

    setDeclined(count: number): void {
      declined = count;
    },

    page(shot: string, panel: string, t: number, timed?: TimedShot): HTMLElement | null {
      if (shot === 's09b') {
        field.current = timed ?? null;
        guide ??= createFieldGuide(() => field.current ?? undefined);
        guide.update(t);
        return panel === 'strip' ? guide.strip : guide.back;
      }
      if (shot === 's09c') {
        cover ??= createZineCover();
        return cover;
      }
      return null;
    },

    dispose(): void {
      player?.dispose();
      manager?.dispose();
      scarf?.dispose();
      for (const w of workers) w.figure.dispose();
      player = null;
      manager = null;
      scarf = null;
      workers = [];
      replaced.clear();
      greys?.dispose();
      greys = null;
      if (parts) {
        const extra = [
          ...Object.values(screens),
          ...parts.textures,
          ...(props?.textures ?? []),
          ...(dressing?.textures ?? []),
        ].filter((x): x is Texture => !!x);
        disposeTree(parts.root, extra);
      }
      chairs = null;
      props = null;
      dressing = null;
      env?.dispose();
      env = null;
      // The shadow map's depth texture is not freed with its render target.
      sun.shadow.map?.depthTexture?.dispose();
      sun.shadow.dispose();
      scene.environment = null;
      scene.clear();
      parts = null;
      guide?.strip.remove();
      guide?.back.remove();
      cover?.remove();
      guide = null;
      cover = null;
    },
  };
  return set;
}

/** Engine entry: the office as a studio CinematicScene (chapter 1 of intro v2). */
export const createScene: SceneFactory = (): CinematicScene => {
  const set = createOfficeSet();
  let ctx: EngineContext | null = null;
  return {
    id: 'office',
    camera: set.camera,
    scene: set.scene,
    exposure: set.exposure,
    async init(context: EngineContext): Promise<void> {
      ctx = context;
      await set.load({
        renderer: context.renderer,
        baseUrl: context.assetBaseUrl,
        quality: context.quality,
        reducedMotion: context.reducedMotion,
      });
    },
    update(timeS: number, dt: number): void {
      if (!ctx) return;
      const { shot, localS } = ctx.locate(timeS);
      set.setDeclined(ctx.results().declined);
      set.seek(shot.id, localS, shot.durationS);
      set.update(dt);
    },
    panelCamera(shotId, panelId, localS, aspect): PerspectiveCamera | null {
      try {
        return set.panelCamera(shotId, panelId, localS, aspect);
      } catch {
        return null;
      }
    },
    anchor: (id, shotId, panelId) => set.anchor(id, shotId, panelId),
    faces: (shotId, panelId) => set.faces(shotId, panelId),
    page(shotId, panelId, localS): HTMLElement | null {
      const timed = ctx?.shots.find((shot) => shot.id === shotId);
      return set.page(shotId, panelId, localS, timed);
    },
    dispose(): void {
      set.dispose();
    },
  };
};
