import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  MathUtils,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CONFIG, type Quality } from './config';
import { createNpcSystem, type NpcInfo } from './npc/system';
import { createPhysicsWorld, initRapier } from './physics/world';
import { type AvatarInfo, createBuilderAvatar } from './player/avatar';
import { showHudWarning } from './player/avatar/warning';
import {
  createCameraRig,
  isValidPhotoPose,
  type OrbitView,
  type PhotoPose,
} from './player/camera';
import { createPlayerController, type PlayerState } from './player/controller';
import { createInput } from './player/input';
import { nearestWalkable, resolveArrival } from './player/shore';
import { createPostPipeline, POST_TIERS, type PostSettings } from './render/post';
import { measureObjects, type RenderStats } from './render/stats';
import { textures } from './render/textures';
import { createHud } from './ui/hud';
import { createRng } from './util/random';
import { createVehicles, type ScooterDebugApi } from './vehicles';
import { SCOOTER } from './vehicles/config';
import type { Layer, WorldContext } from './world/context';
import { createFootprintIndex } from './world/footprints';
import type { WorldData, WorldLocation } from './world/format';
import { gridFromWorld, heightAt } from './world/heightfield';
import { createLayers } from './world/layers';
import { buildPierColliders, createPierIndex, planWorldPiers } from './world/mesh/piers';
import { sunDirection } from './world/sun';

/** Snapshot of the running game for tests and the HUD. */
export interface GameState {
  x: number;
  y: number;
  z: number;
  speed: number;
  fps: number;
  drawCalls: number;
  triangles: number;
  onGround: boolean;
  /** Time of day, hours. */
  hours: number;
  quality: Quality;
  /** Names of the layers that are loaded, in update order. */
  activeLayers: string[];
  /** Main pass share per layer, plus "other" for objects no layer claimed during init. */
  layers: Record<string, RenderStats>;
  camera: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    distance: number;
    fov: number;
    /** True while the camera is detached by photo(). */
    photo: boolean;
  };
}

/** What a layer reports about one of its root objects. */
export interface LayerInfo {
  name: string;
  /** Free-form facts the layer left in Object3D.userData. */
  data: Record<string, unknown>;
}

/** Optional start-up settings of createGame. */
export interface GameOptions {
  /** Load only these layers; default all. */
  layers?: readonly string[];
  /** Time of day at start, hours. */
  hours?: number;
  /** Start with a detached camera. */
  photo?: PhotoPose;
  /** False renders directly, without bloom, grading and ambient occlusion; default true. */
  post?: boolean;
  /** App base URL for optional assets (texture overrides); default "./". */
  assetBaseUrl?: string;
}

/** The running game. */
export interface Game {
  readonly data: WorldData;
  /** Debug access to the scooters. */
  readonly scooter: ScooterDebugApi;
  getState(): GameState;
  /** Teleport to a location by number or (part of its) name. */
  teleport(nameOrNr: string | number): boolean;
  teleportTo(x: number, z: number): boolean;
  setTime(hours: number): void;
  /** Set yaw, pitch and distance of the follow camera. */
  setView(view: OrbitView): void;
  /** Detach the camera to a fixed pose; null follows the player again. False if invalid. */
  photo(pose: PhotoPose | null): boolean;
  /** Hide or show the HUD. */
  hideHud(hidden: boolean): void;
  /** Switch the quality tier; rebuilds all layers. */
  setQuality(quality: Quality): Promise<void>;
  /** Name and userData of the root objects a layer added, e.g. placement figures. */
  layerInfo(name: string): LayerInfo[];
  /** Positions of all NPCs and their distance to the player. */
  npcs(): NpcInfo[];
  /** Model, clip and loading state of the player figure. */
  avatar(): AvatarInfo;
  dispose(): void;
}

/** Post settings of the tier that renders directly. */
const POST_OFF = POST_TIERS.low;

/** Find a location by number, exact name or name fragment (case-insensitive). */
export function findLocation(
  locations: readonly WorldLocation[],
  nameOrNr: string | number,
): WorldLocation | null {
  const text = String(nameOrNr).trim().toLowerCase();
  if (text === '') return null;
  const nr = Number(text);
  if (Number.isFinite(nr)) return locations.find((l) => l.nr === nr) ?? null;
  return (
    locations.find((l) => l.name.toLowerCase() === text) ??
    locations.find((l) => l.name.toLowerCase().includes(text)) ??
    null
  );
}

/** Create the renderer, physics, layers and player, then start the frame loop. */
export async function createGame(
  canvas: HTMLCanvasElement,
  hudContainer: HTMLElement,
  data: WorldData,
  initialQuality: Quality = CONFIG.defaultQuality,
  options: GameOptions = {},
): Promise<Game> {
  await initRapier();
  const grid = gridFromWorld(data);
  const physics = createPhysicsWorld(
    grid,
    data.buildings,
    buildPierColliders(data, grid),
    data.roads,
  );

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.render.toneMappingExposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(
    CONFIG.camera.fovDeg,
    1,
    CONFIG.camera.nearM,
    CONFIG.camera.farM,
  );
  const sun = new DirectionalLight(0xffffff, 3);
  sun.name = 'sun';
  sun.castShadow = true;
  scene.add(sun, sun.target);

  const assetBase = options.assetBaseUrl ?? './';
  textures.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  textures.setDefaultQuality(initialQuality);
  await textures.loadOverrides(`${assetBase}${CONFIG.world.textureDir}`);
  const windTo = MathUtils.degToRad(CONFIG.weather.windFromDeg + 180);
  const startHours = options.hours ?? CONFIG.time.startHours;

  const ctx: WorldContext = {
    scene,
    camera,
    renderer,
    physics,
    data,
    grid,
    heightAt: (x, z) => heightAt(grid, x, z),
    quality: initialQuality,
    settings: CONFIG.quality[initialQuality],
    sun,
    time: { hours: Number.isFinite(startHours) ? ((startHours % 24) + 24) % 24 : 0, elapsed: 0 },
    focus: new Vector3(),
    textures,
    rng: (seedName) => createRng(`${CONFIG.world.seed}:${seedName}`),
    env: {
      sunDirection: new Vector3(0, 1, 0),
      daylight: 1,
      sunColor: new Color(0xffffff),
      horizonColor: new Color(0xb9cfe3),
      envMap: null,
    },
    weather: {
      windDirection: { x: Math.sin(windTo), z: -Math.cos(windTo) },
      windSpeedMps: CONFIG.weather.windSpeedMps,
      cloudCover: CONFIG.weather.cloudCover,
      haze: CONFIG.weather.haze,
    },
    assetBaseUrl: assetBase,
  };

  /** Sun direction and daylight for the current time; colours are left to the sky layer. */
  function updateEnv(): void {
    const dir = sunDirection(ctx.time.hours, data.meta.origin.lat, CONFIG.time.declinationDeg);
    ctx.env.sunDirection.set(dir.x, dir.y, dir.z).normalize();
    ctx.env.daylight = MathUtils.smoothstep(ctx.env.sunDirection.y, -0.08, 0.18);
  }
  updateEnv();

  function resize(): void {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ctx.settings.pixelRatioMax));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const footprints = createFootprintIndex(data.buildings);
  const isBlocked = (x: number, z: number): boolean =>
    footprints.blocks(x, z, CONFIG.player.radiusM * 2);
  /** Arrival point just south of a location; moved onto a road if that spot is not free. */
  function arrivalAt(location: WorldLocation): { x: number; z: number } {
    const x = location.x;
    const z = location.z + CONFIG.player.spawnOffsetM;
    const point = resolveArrival(
      grid,
      data.roads,
      x,
      z,
      CONFIG.player.arrivalRoadRadiusM,
      isBlocked,
    );
    return point ?? { x, z };
  }
  const spawnLocation = findLocation(data.locations, CONFIG.player.spawnLocationNr);
  const spawn = spawnLocation ? arrivalAt(spawnLocation) : { x: 0, z: 0 };
  const piers = createPierIndex(planWorldPiers(data, grid), (x, z) => heightAt(grid, x, z));
  const player = createPlayerController(physics, grid, spawn.x, spawn.z, isBlocked, piers);
  const warn = (message: string): void => showHudWarning(hudContainer, message);
  const avatar = createBuilderAvatar(assetBase, warn);
  scene.add(avatar.object);
  const rig = createCameraRig(camera, physics, grid, player.collider);
  const input = createInput(canvas);
  const hud = createHud(hudContainer, data, `${assetBase}credits.json`);
  const npcs = createNpcSystem({
    scene,
    physics,
    hudContainer,
    baseUrl: assetBase,
    heightAt: ctx.heightAt,
    arrivalOf: (nr) => {
      const location = findLocation(data.locations, nr);
      return location ? arrivalAt(location) : null;
    },
    nearestFree: (x, z) => nearestWalkable(grid, x, z, undefined, isBlocked),
    onError: warn,
  });
  const vehicles = await createVehicles({
    scene,
    physics,
    grid,
    roads: data.roads,
    locations: data.locations,
    player,
    avatar,
    isBlocked,
    modelUrl: `${assetBase}${SCOOTER.modelPath}`,
    spawn,
    rng: ctx.rng('vehicles'),
  });
  /** Who the camera, the HUD and the shadows follow: the rider or the walking figure. */
  const subject = (): PlayerState => vehicles.riderState() ?? player.state;
  if (options.photo) rig.setPhoto(options.photo);
  const viewDirection = new Vector3();

  /** Centre of the shadow area: the player, or what a detached camera looks at. */
  function updateFocus(): void {
    const pose = rig.getPhoto();
    if (!pose) {
      const { x, y, z } = subject();
      ctx.focus.set(x, y, z);
      return;
    }
    viewDirection.set(pose.lookX - pose.x, pose.lookY - pose.y, pose.lookZ - pose.z);
    const reach = Math.min(viewDirection.length(), ctx.settings.shadowRangeM * 3);
    ctx.focus.set(pose.x, pose.y, pose.z).addScaledVector(viewDirection.normalize(), reach);
  }
  updateFocus();
  rig.update(0, player.state);

  let layers: Layer[] = [];
  const layerRoots = new Map<string, Object3D[]>();
  let rebuilding: Promise<void> = Promise.resolve();
  async function buildLayers(): Promise<void> {
    const next = await createLayers(options.layers);
    layerRoots.clear();
    for (const layer of next) {
      const before = new Set(scene.children);
      await layer.init(ctx);
      layerRoots.set(
        layer.name,
        scene.children.filter((child) => !before.has(child)),
      );
    }
    layers = next;
  }
  await buildLayers();
  const postTier = (quality: Quality): Quality | PostSettings =>
    options.post === false ? POST_OFF : quality;
  let post = createPostPipeline(renderer, scene, camera, postTier(ctx.quality));

  /** Main pass statistics per layer; objects added to the scene after init count as "other". */
  function layerStats(): Record<string, RenderStats> {
    const stats: Record<string, RenderStats> = {};
    const claimed = new Set<Object3D>([sun, sun.target, avatar.object]);
    for (const [name, roots] of layerRoots) {
      const alive = roots.filter((root) => root.parent === scene);
      for (const root of alive) claimed.add(root);
      stats[name] = measureObjects(alive, camera);
    }
    const rest = scene.children.filter((child) => !claimed.has(child));
    stats.other = measureObjects([avatar.object, ...rest], camera);
    return stats;
  }

  let fps = 60;
  let drawCalls = 0;
  let triangles = 0;
  let last = performance.now();
  let running = true;

  function frame(now: number): void {
    if (!running) return;
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.render.maxFrameDtS);
    if (rawDt > 0) fps += (1 / rawDt - fps) * 0.05;

    const state = input.consume();
    rig.applyInput(state.lookX, state.lookY, state.zoom);
    if (state.interact) vehicles.toggle();
    const forward = rig.forward();
    const moveX = forward.x * state.moveY - forward.z * state.moveX;
    const moveZ = forward.z * state.moveY + forward.x * state.moveX;
    const length = Math.hypot(moveX, moveZ) || 1;
    if (dt > 0) {
      if (vehicles.riding) {
        vehicles.drive(dt, { throttle: state.moveY, steer: state.moveX, boost: state.sprint });
      } else {
        player.update(dt, { x: moveX / length, z: moveZ / length, sprint: state.sprint });
      }
      physics.step(dt);
    }

    ctx.time.elapsed += dt;
    updateEnv();
    avatar.update(dt, { ...subject() });
    vehicles.update(dt, rig, state.lookX !== 0 || state.lookY !== 0);
    npcs.update(dt, subject());
    const followed = subject();
    const shift = vehicles.viewOffset();
    rig.update(dt, { x: followed.x + shift.x, y: followed.y + shift.y, z: followed.z + shift.z });
    updateFocus();
    for (const layer of layers) layer.update?.(dt, ctx);

    post.render(dt);
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    const vehicleHud = vehicles.hud();
    hud.update({
      ...subject(),
      fps,
      seaLevel: data.meta.sea_level_m,
      vehicleKmh: vehicleHud.kmh,
      prompt: vehicleHud.prompt,
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const game: Game = {
    data,
    scooter: vehicles.debug,
    getState(): GameState {
      const { x, y, z, speed, onGround } = subject();
      return {
        x,
        y,
        z,
        speed,
        fps,
        drawCalls,
        triangles,
        onGround,
        hours: ctx.time.hours,
        quality: ctx.quality,
        activeLayers: layers.map((layer) => layer.name),
        layers: layerStats(),
        camera: {
          x: camera.position.x,
          y: camera.position.y,
          z: camera.position.z,
          yaw: rig.yaw,
          pitch: rig.pitch,
          distance: rig.distance,
          fov: camera.fov,
          photo: rig.getPhoto() !== null,
        },
      };
    },
    teleport(nameOrNr: string | number): boolean {
      const location = findLocation(data.locations, nameOrNr);
      if (!location) return false;
      const target = arrivalAt(location);
      if (vehicles.riding) return vehicles.teleportRider(target.x, target.z);
      return player.teleport(target.x, target.z);
    },
    teleportTo(x: number, z: number): boolean {
      if (vehicles.riding) return vehicles.teleportRider(x, z);
      return player.teleport(x, z);
    },
    setTime(hours: number): void {
      if (Number.isFinite(hours)) ctx.time.hours = ((hours % 24) + 24) % 24;
    },
    setView(view: OrbitView): void {
      rig.setView(view);
    },
    photo(pose: PhotoPose | null): boolean {
      if (pose && !isValidPhotoPose(pose)) return false;
      rig.setPhoto(pose);
      return true;
    },
    hideHud(hidden: boolean): void {
      hudContainer.style.visibility = hidden ? 'hidden' : '';
    },
    setQuality(quality: Quality): Promise<void> {
      rebuilding = rebuilding.then(async () => {
        if (quality === ctx.quality) return;
        ctx.quality = quality;
        ctx.settings = CONFIG.quality[quality];
        const old = layers;
        layers = [];
        for (const layer of old) layer.dispose();
        textures.setDefaultQuality(quality);
        textures.releaseExcept(quality);
        resize();
        await buildLayers();
        post.dispose();
        post = createPostPipeline(renderer, scene, camera, postTier(quality));
      });
      return rebuilding;
    },
    layerInfo(name: string): LayerInfo[] {
      const roots = layerRoots.get(name) ?? [];
      return roots.map((root) => ({ name: root.name, data: { ...root.userData } }));
    },
    npcs: () => npcs.list(),
    avatar: () => avatar.info(),
    dispose(): void {
      running = false;
      window.removeEventListener('resize', resize);
      for (const layer of layers) layer.dispose();
      layers = [];
      post.dispose();
      input.dispose();
      npcs.dispose();
      hud.dispose();
      vehicles.dispose();
      avatar.dispose();
      player.dispose();
      physics.dispose();
      textures.dispose();
      renderer.dispose();
    },
  };
  return game;
}
