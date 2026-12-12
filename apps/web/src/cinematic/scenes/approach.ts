/**
 * Act 3 set "approach" (docs/INTRO.md shots 12, 15, 17, 18): the airport patch on its columns,
 * the procedural airliner on the staged route of approach/flight.ts and the set's own cameras.
 *
 * The airport patch and the backdrop hole stay in the world from init until dispose, also
 * while the cabin set films (shots 14, 16, 19 look out of the window at the airport) and the
 * arrival set uses the terminal. The plane is under ctx.root and shows only in this set's shots.
 * The cabin set reads the flight through whenApproachReady() or createFlight().
 *
 * Island switch (approach/island.ts): up to shot 15 the backdrop shows the real island and
 * everything lies at the real airport; from shot 16 on the backdrop shows the collage island
 * and patch, plane and cameras move by the airport's collage offset. The flight itself is
 * computed in the real frame. whenApproachReady() hands out the patch in the collage frame.
 */
import {
  CanvasTexture,
  MathUtils,
  type Object3D,
  PerspectiveCamera,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
} from 'three';
import { SHIP_REVEAL_S } from '../shots';
import { textures } from '../../render/textures';
import { islandControl, type IslandControl } from '../../world/layers/backdrop/switch';
import { createLens, createWindowSpeakers, WINDOW_ART, WINDOW_HEADS } from '../art/insets';
import { AIRLINER, type Airliner, createAirliner } from '../assets/airliner';
import type { Anchor, CinematicContext, CinematicScene } from '../engine/types';
import { type AirportPatch, loadAirportPatch } from './approach/airport';
import {
  CLIMB,
  createFlight,
  type Flight,
  type FlightPose,
  runwayAxes,
} from './approach/flight';
import { AIRPORT_PATCH, afterIslandSwitch, shiftedPatch } from './approach/island';
import { type BackdropCut, type CloudDeck, createCloudDeck, cutBackdrop } from './approach/sky';

/** Time of day of act 3, hours (solar, as World.setTime): low warm sun from the west. */
export const APPROACH_HOURS = 17.5;

/** What the cabin and arrival sets may use once the approach set is built. */
export interface ApproachShared {
  flight: Flight;
  patch: AirportPatch;
}

let shared: (ApproachShared & { useFrame(collage: boolean): void }) | null = null;

/** A chapter skip can bypass the approach shots that move the airport onto the collage. */
export function ensureArrivalIsland(): void {
  shared?.useFrame(true);
}

let failed = false;
const waiting: ((value: ApproachShared) => void)[] = [];
const settling: ((value: ApproachShared | null) => void)[] = [];

/** Resolves with the flight on the real runway and the airport patch once they are built. */
export function whenApproachReady(): Promise<ApproachShared> {
  if (shared) return Promise.resolve(shared);
  return new Promise((resolve) => waiting.push(resolve));
}

/** Like whenApproachReady, but resolves null if the set could not be built (no airport bake). */
export function whenApproachSettled(): Promise<ApproachShared | null> {
  if (shared || failed) return Promise.resolve(shared);
  return new Promise((resolve) => settling.push(resolve));
}

function smokeTexture(): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.5, 'rgba(240,240,240,0.45)');
  gradient.addColorStop(1, 'rgba(230,230,230,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Points on the airliner the balloons of the world shots point at, plane frame (nose -z): the
 * pilot speaks from the cockpit, the passengers from a window ahead of the wing.
 */
export const PLANE_ANCHORS: Readonly<Record<string, readonly [number, number, number]>> = {
  PILOT: [0, 1.1, -AIRLINER.lengthM / 2 + 2.6],
  NEIGHBOUR: [AIRLINER.fuselageRadiusM, 0.45, -6.5],
  PASSENGER: [AIRLINER.fuselageRadiusM, 0.45, -3.5],
  PLANE: [0, 0, -2],
};

/** Tyre smoke sprites at touchdown, two trails. */
const SMOKE_PUFFS = 24;

/** One camera pose of the set. */
interface Shot {
  position: Vector3;
  look: Vector3;
  fov: number;
  up?: Vector3;
}

/** Create the approach set. */
export function createScene(): CinematicScene {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.5, 40000);
  camera.name = 'approach-camera';
  let ctx: CinematicContext | null = null;
  let patch: AirportPatch | null = null;
  let flight: Flight | null = null;
  let plane: Airliner | null = null;
  let deck: CloudDeck | null = null;
  let cut: BackdropCut | null = null;
  let smoke: Sprite[] = [];
  let smokeMap: Texture | null = null;
  let lastShot = '';
  let touchdownAt: Vector3[] | null = null;
  let trackAtTouchdown = 0;
  let windX = 0;
  let windZ = 0;
  let control: IslandControl | null = null;
  /** Set by dispose: a build still awaiting its loads must undo itself (early skip). */
  let disposed = false;
  let patchLoad: AbortController | null = null;
  /** Airport offset from the real into the collage frame; (0, 0) without a collage. */
  let offsetX = 0;
  let offsetZ = 0;
  /** Frame the set is in: null before the first update. */
  let collageFrame: boolean | null = null;
  const smokeJitter: { x: number; y: number; z: number; w: number }[] = [];
  let current: FlightPose | null = null;
  let carrack: Object3D | undefined;
  let lens: HTMLElement | null = null;
  /** The window inset with the two speakers (s12, s15). */
  let speakers: HTMLElement | null = null;
  const shot: Shot = { position: new Vector3(), look: new Vector3(), fov: 50 };
  const tmp = new Vector3();
  const tmp2 = new Vector3();

  /** Camera of each shot from the plane pose; positions in the bay frame. */
  function frame(id: string, localS: number, p: FlightPose): void {
    if (!patch || !flight) return;
    const runway = flight.runway;
    const { u, left } = runwayAxes(runway);
    const at = (s: number, d: number): Vector3 =>
      new Vector3(
        runway.start[0] + u[0] * s + left[0] * d,
        0,
        runway.start[1] + u[1] * s + left[1] * d,
      );
    shot.up = undefined;
    switch (id) {
      case 's12': {
        // Chase camera behind the right wing, drifting slowly outwards.
        tmp.set(16 + localS * 0.4, 4.5, 30).applyQuaternion(p.quaternion).add(p.position);
        shot.position.copy(tmp);
        shot.look.set(-3, 1, -14).applyQuaternion(p.quaternion).add(p.position);
        shot.fov = 46;
        break;
      }
      case 's15': {
        // Cut on the passenger's question. Frame the actual berth even if its yaw changes.
        if (localS >= SHIP_REVEAL_S) {
          carrack ??= ctx?.stageScene.getObjectByName('three-master');
          if (carrack) {
            const t = MathUtils.smoothstep(localS, SHIP_REVEAL_S, 8.5);
            // From the stern quarter the painted sail faces the lens above the sunlit water.
            carrack.localToWorld(shot.position.set(41 - 4 * t, 4 + t, -31 - 4 * t));
            carrack.localToWorld(shot.look.set(0, 11, 0));
            shot.fov = 46;
            break;
          }
        }
        // Pan from a boat under the approach. Give the nose room and clear the ridge line.
        const middle = flight.poseForShot('s15', 5);
        if (!middle) break;
        shot.position.set(middle.contact.x + 120, 3.2, middle.contact.z + 1000);
        shot.look.set(p.position.x + Math.sin(p.trackRad) * 30, p.position.y - 72, p.position.z);
        shot.fov = 14;
        break;
      }
      case 's17': {
        // From the rocks off the seaward end of the deck, low and against the sun: the plane
        // crosses from the right over the hill and the columns on short final.
        const base = at(runway.deckEndM + 150, -260);
        const ground = Math.max(patch.groundAt(base.x, base.z), 0.6);
        shot.position.set(base.x, ground + 1.6, base.z);
        const edge = at(runway.deckEndM + 40, 0);
        edge.y = 62;
        const w = 0.45 + 0.4 * MathUtils.smoothstep(localS, 0, 5);
        shot.look.copy(edge).lerp(p.position, w);
        shot.fov = 52;
        break;
      }
      case 's18': {
        // Tracking shot level with the main gear from the sunny side, a little ahead of it,
        // so the tyre smoke trails behind the wheels.
        const right: [number, number] = [left[0], left[1]];
        tmp.set(p.contact.x + right[0] * 15, 0, p.contact.z + right[1] * 15);
        tmp.addScaledVector(tmp2.set(-u[0], 0, -u[1]), 7);
        const surface = patch.pavementAt(tmp.x, tmp.z) ?? patch.groundAt(tmp.x, tmp.z);
        tmp.y = surface + 0.9;
        shot.position.copy(tmp);
        shot.look.set(p.contact.x, p.contact.y + 1.2, p.contact.z);
        shot.look.addScaledVector(tmp2.set(u[0], 0, u[1]), 3);
        shot.fov = 34;
        break;
      }
      default: {
        // Fallback for any other shot of this set: an outside view beside the plane.
        tmp.set(-40, 6, 25).applyQuaternion(p.quaternion).add(p.position);
        shot.position.copy(tmp);
        shot.look.copy(p.position);
        shot.fov = 45;
      }
    }
    camera.position.copy(shot.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(shot.look);
    if (Math.abs(camera.fov - shot.fov) > 1e-3) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }
  }

  /** Show the island of a shot and put the patch into its frame; idempotent. */
  function useFrame(collage: boolean): void {
    if (collage === collageFrame || !patch) return;
    collageFrame = collage;
    control?.select(collage ? 'collage' : 'real');
    const dx = collage ? offsetX : 0;
    const dz = collage ? offsetZ : 0;
    patch.place(dx, dz);
    const [west, north, east, south] = patch.bounds;
    cut?.move([west + dx, north + dz, east + dx, south + dz]);
  }

  /** Tyre smoke at touchdown, a pure function of the path time (seekable). */
  function updateSmoke(id: string, localS: number): void {
    const pathTime = flight?.pathTimeForShot(id, localS) ?? null;
    const age =
      flight && pathTime !== null && id === 's18' ? pathTime - flight.marks.touchdownS : -1;
    if (flight && age >= 0 && !touchdownAt) {
      const td = flight.poseAt(flight.marks.touchdownS);
      const right = runwayAxes(flight.runway).left;
      touchdownAt = [-3.8, 3.8].map(
        (side) =>
          new Vector3(td.contact.x + right[0] * side, td.contact.y, td.contact.z + right[1] * side),
      );
    }
    smoke.forEach((sprite, i) => {
      const k = Math.floor(i / 2);
      const t = age - k * 0.05;
      sprite.visible = touchdownAt !== null && t > 0 && t < 2.6;
      if (!sprite.visible || !touchdownAt) return;
      const source = touchdownAt[i % 2];
      // Puff k leaves the tyres 0.05 s after puff k - 1 and drifts with the crosswind.
      const along = k * 0.05 * 68;
      const jitter = smokeJitter[i];
      sprite.position.set(
        source.x - Math.sin(trackAtTouchdown) * along + windX * t + jitter.x,
        source.y + 0.4 + t * 0.6 + jitter.y,
        source.z + Math.cos(trackAtTouchdown) * along + windZ * t + jitter.z,
      );
      sprite.scale.setScalar((2.2 + t * 4.5) * (0.7 + 0.6 * jitter.w));
      (sprite.material as SpriteMaterial).opacity = 0.38 * (1 - t / 2.6) ** 1.5;
    });
  }

  /** Load the airport patch, cut the backdrop, build plane, clouds and smoke. */
  async function build(context: CinematicContext): Promise<void> {
    ctx = context;
    const world = context.world;
    if (!world) throw new Error('approach: needs the world stage');
    patchLoad = new AbortController();
    patch = await loadAirportPatch({
      signal: patchLoad.signal,
      baseUrl: context.assetBaseUrl,
      renderer: context.renderer,
      textures,
      quality: context.quality,
      rng: context.rng('airport'),
    });
    patchLoad = null;
    if (disposed) {
      patch.dispose();
      patch = null;
      for (const resolve of settling.splice(0)) resolve(null);
      return;
    }
    context.stageScene.add(patch.object);
    // Fly over the real island first; the collage takes over at the switch (approach/island.ts).
    const island = islandControl(context.stageScene);
    control = island;
    const real = island?.kinds.includes('collage') ? await island.show('real') : false;
    if (disposed) {
      // Skipped while the real island was building: the game plays on the collage.
      if (island && (await island.show('collage'))) island.release('real');
      for (const resolve of settling.splice(0)) resolve(null);
      return;
    }
    if (island && real) [offsetX, offsetZ] = island.patchOffset(AIRPORT_PATCH);
    cut = cutBackdrop(context.stageScene, context.renderer, patch.bounds);
    flight = createFlight(patch.runway);
    trackAtTouchdown = flight.poseAt(flight.marks.touchdownS).trackRad;
    // The crosswind blows from the sea towards the hill (north-west), metres per second.
    const inland = runwayAxes(flight.runway).left;
    windX = inland[0] * 3;
    windZ = inland[1] * 3;
    plane = createAirliner();
    context.root.add(plane.object);
    deck = createCloudDeck(CLIMB.start, context.rng('cloud-deck'));
    context.root.add(deck.mesh);
    smokeMap = smokeTexture();
    const jitterRng = context.rng('smoke');
    for (let i = 0; i < SMOKE_PUFFS; i += 1) {
      smokeJitter.push({
        x: jitterRng.range(-1.4, 1.4),
        y: jitterRng.range(-0.2, 0.8),
        z: jitterRng.range(-1.4, 1.4),
        w: jitterRng.next(),
      });
    }
    for (let i = 0; i < SMOKE_PUFFS; i += 1) {
      const material = new SpriteMaterial({
        map: smokeMap,
        color: '#d8d6d2',
        transparent: true,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      context.root.add(sprite);
      smoke.push(sprite);
    }
    shared = { flight, patch: shiftedPatch(patch, offsetX, offsetZ), useFrame };
    for (const resolve of waiting.splice(0)) resolve(shared);
    for (const resolve of settling.splice(0)) resolve(shared);
  }

  const scene: CinematicScene = {
    id: 'approach',
    camera,
    async init(context: CinematicContext): Promise<void> {
      failed = false;
      disposed = false;
      try {
        await build(context);
      } catch (error) {
        if (disposed) return;
        failed = true;
        for (const resolve of settling.splice(0)) resolve(null);
        throw error;
      }
    },
    update(timeS: number): void {
      if (!ctx || !flight || !plane) return;
      const { shot: timed, localS } = ctx.locate(timeS);
      if (timed.id !== lastShot) {
        lastShot = timed.id;
        ctx.world?.setTime(APPROACH_HOURS);
      }
      const collage = afterIslandSwitch(timed.id);
      useFrame(collage);
      current = flight.poseForShot(timed.id, localS, current ?? undefined);
      if (!current) current = flight.poseAt(flight.marks.coastPassS, current ?? undefined);
      plane.object.position.copy(current.position);
      plane.object.quaternion.copy(current.quaternion);
      plane.setGear(current.gear);
      plane.setWheelSpin(current.wheelSpinRad);
      plane.setLights({ landing: current.landingLights });
      plane.update(timeS);
      if (deck) {
        deck.mesh.visible = timed.id === 's12';
        if (deck.mesh.visible) deck.update(ctx.stageScene, camera.position, timeS);
      }
      frame(timed.id, localS, current);
      updateSmoke(timed.id, localS);
      if (collage) {
        // Everything above is computed in the real frame; move it onto the collage airport.
        plane.object.position.x += offsetX;
        plane.object.position.z += offsetZ;
        camera.position.x += offsetX;
        camera.position.z += offsetZ;
        for (const sprite of smoke) {
          sprite.position.x += offsetX;
          sprite.position.z += offsetZ;
        }
      }
      plane.object.updateMatrixWorld(true);
    },
    anchor(id: string): Anchor | null {
      const local = PLANE_ANCHORS[id] ?? PLANE_ANCHORS.PLANE;
      if (!plane || !plane.object.visible) return null;
      const position = new Vector3(...local).applyMatrix4(plane.object.matrixWorld);
      return { position, radiusM: id === 'PLANE' ? AIRLINER.lengthM * 0.2 : 2.2 };
    },
    page(shotId: string, panelId: string): HTMLElement | null {
      if (shotId === 's15' && panelId === 'lens') return (lens ??= createLens());
      if (panelId === 'window') return (speakers ??= createWindowSpeakers());
      return null;
    },
    pageAnchor(_shotId: string, panelId: string, id: string) {
      const head = WINDOW_HEADS[id];
      if (panelId !== 'window' || !speakers || !head) return null;
      const box = speakers.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return null;
      // The drawing covers the inset (slice): map its box onto the panel.
      const scale = Math.max(box.width / WINDOW_ART.width, box.height / WINDOW_ART.height);
      const offX = (box.width - WINDOW_ART.width * scale) / 2;
      const offY = (box.height - WINDOW_ART.height * scale) / 2;
      return {
        x: offX + head[0] * WINDOW_ART.width * scale,
        y: offY + head[1] * WINDOW_ART.height * scale,
        r: head[2] * WINDOW_ART.width * scale,
      };
    },
    // The two faces at the window stay free of the balloons they speak.
    faces: (_shotId: string, panelId: string): readonly string[] =>
      panelId === 'window' ? Object.keys(WINDOW_HEADS) : [],
    dispose(): void {
      disposed = true;
      patchLoad?.abort();
      patchLoad = null;
      for (const resolve of settling.splice(0)) resolve(null);
      carrack = undefined;
      lens?.remove();
      lens = null;
      speakers?.remove();
      speakers = null;
      // The game plays on the collage: show it and free the real island.
      if (control?.select('collage')) control.release('real');
      control = null;
      collageFrame = null;
      cut?.restore();
      patch?.dispose();
      plane?.dispose();
      deck?.dispose();
      for (const sprite of smoke) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
      smokeMap?.dispose();
      smoke = [];
      cut = null;
      patch = null;
      plane = null;
      deck = null;
      flight = null;
      ctx = null;
      shared = null;
    },
  };
  return scene;
}
