import {
  ACESFilmicToneMapping,
  DirectionalLight,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CONFIG, type Quality } from './config';
import { createPhysicsWorld, initRapier } from './physics/world';
import { createPlaceholderAvatar } from './player/avatar';
import { createCameraRig } from './player/camera';
import { createPlayerController } from './player/controller';
import { createInput } from './player/input';
import { resolveArrival } from './player/shore';
import { createHud } from './ui/hud';
import type { Layer, WorldContext } from './world/context';
import { createFootprintIndex } from './world/footprints';
import type { WorldData, WorldLocation } from './world/format';
import { gridFromWorld, heightAt } from './world/heightfield';
import { createLayers } from './world/layers';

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
}

/** The running game. */
export interface Game {
  readonly data: WorldData;
  getState(): GameState;
  /** Teleport to a location by number or (part of its) name. */
  teleport(nameOrNr: string | number): boolean;
  teleportTo(x: number, z: number): boolean;
  setTime(hours: number): void;
  /** Switch the quality tier; rebuilds all layers. */
  setQuality(quality: Quality): Promise<void>;
  dispose(): void;
}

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
): Promise<Game> {
  await initRapier();
  const grid = gridFromWorld(data);
  const physics = createPhysicsWorld(grid, data.buildings);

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
    time: { hours: CONFIG.time.startHours, elapsed: 0 },
    focus: new Vector3(),
  };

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
  const player = createPlayerController(physics, grid, spawn.x, spawn.z, isBlocked);
  const avatar = createPlaceholderAvatar();
  scene.add(avatar.object);
  const rig = createCameraRig(camera, physics, grid, player.collider);
  const input = createInput(canvas);
  const hud = createHud(hudContainer, data);
  ctx.focus.set(player.state.x, player.state.y, player.state.z);

  let layers: Layer[] = [];
  let rebuilding: Promise<void> = Promise.resolve();
  async function buildLayers(): Promise<void> {
    const next = createLayers();
    for (const layer of next) await layer.init(ctx);
    layers = next;
  }
  await buildLayers();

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
    const forward = rig.forward();
    const moveX = forward.x * state.moveY - forward.z * state.moveX;
    const moveZ = forward.z * state.moveY + forward.x * state.moveX;
    const length = Math.hypot(moveX, moveZ) || 1;
    if (dt > 0) {
      player.update(dt, { x: moveX / length, z: moveZ / length, sprint: state.sprint });
      physics.step(dt);
    }

    ctx.time.elapsed += dt;
    ctx.focus.set(player.state.x, player.state.y, player.state.z);
    avatar.update(dt, { ...player.state });
    rig.update(dt, player.state);
    for (const layer of layers) layer.update?.(dt, ctx);

    renderer.render(scene, camera);
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    hud.update({ ...player.state, fps, seaLevel: data.meta.sea_level_m });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const game: Game = {
    data,
    getState(): GameState {
      const { x, y, z, speed, onGround } = player.state;
      return { x, y, z, speed, fps, drawCalls, triangles, onGround };
    },
    teleport(nameOrNr: string | number): boolean {
      const location = findLocation(data.locations, nameOrNr);
      if (!location) return false;
      const target = arrivalAt(location);
      return player.teleport(target.x, target.z);
    },
    teleportTo(x: number, z: number): boolean {
      return player.teleport(x, z);
    },
    setTime(hours: number): void {
      if (Number.isFinite(hours)) ctx.time.hours = ((hours % 24) + 24) % 24;
    },
    setQuality(quality: Quality): Promise<void> {
      rebuilding = rebuilding.then(async () => {
        if (quality === ctx.quality) return;
        ctx.quality = quality;
        ctx.settings = CONFIG.quality[quality];
        const old = layers;
        layers = [];
        for (const layer of old) layer.dispose();
        resize();
        await buildLayers();
      });
      return rebuilding;
    },
    dispose(): void {
      running = false;
      window.removeEventListener('resize', resize);
      for (const layer of layers) layer.dispose();
      layers = [];
      input.dispose();
      hud.dispose();
      avatar.dispose();
      player.dispose();
      physics.dispose();
      renderer.dispose();
    },
  };
  return game;
}
