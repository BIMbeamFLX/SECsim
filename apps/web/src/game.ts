import { lampsOn } from './world/layers/sky/lighting';
import { prepareFunchalForts } from './world/layers/landmarks/funchalForts';
import { createMadeiraDetails } from './world/layers/madeiraDetails';
import { createFortLifts } from './world/layers/landmarks/fortLifts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  type Material,
  MathUtils,
  type Mesh,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createCharacterSounds } from './audio/characters';
import { createRadio, type RadioDebugApi, radioNight, radioWeek } from './audio/radio';
import type { ThemePlayer } from './audio/theme';
import type { HandoverTarget } from './cinematic/scenes/arrival/handover';
import { type RoomDoorInfo, urlConvince, urlTalk } from './debug'; // calendar hook, talks hook
import { createArrivalTarget } from './cinematic/scenes/arrival/target';
import { chipDay, chipWithDay } from './calendar/chip'; // calendar hook
import { FOUND_GIVEN } from './collectibles/data';
import { createCollectibleShelf } from './collectibles/shelf';
import { safeStorage } from './collectibles/store';
import { CONFIG, type Quality } from './config';
import { BENCH_SPOT, type BenchDebugApi, createBench } from './bench'; // bench hook
import { createLockin, LOCKIN_PROMPT, type LockinDebugApi } from './lockin';
import { availableEntrance, locateInteriorDoors, mountDoorPlaques } from './interiors/doors';
import { createMesh, type MeshDebugApi } from './mesh'; // mesh hook
import { createMinigames, PINGPONG_PROMPT, type PingPongDebugApi } from './minigames';
import { createNavigation, type Navigation } from './navigation';
import { findRoute } from './navigation/route';
import { asTablePose } from './minigames/table';
import { HIDDEN_AT_BOOT, NPCS, W1_NPCS } from './npc/data'; // talks hook, calendar hook
import { createPassersby, type PasserInfo } from './npc/passersby';
import { createFlx, type Flx, type FlxShot } from './npc/flx'; // flx600 hook
import { FLX, FLX_NAME } from './npc/flx.data';
import { createNpcSystem, type NpcInfo } from './npc/system';
import { createAnchorLayer } from './ui/anchors';
import { createSeatsDebug, type SeatsDebugApi } from './npc/seatsDebug'; // seat hook
import { createStory, type Story } from './objectives';
import { turnTowards } from './player/avatar/locomotion';
import { headingAlongView } from './objectives/logic';
import { GUARD, ITEMS, OBJECTIVES, STORY } from './objectives/data'; // flow hook
import { doorOffset, easeYaw, holdsAtFlat, viewYawAwayFrom } from './objectives/logic';
import { createPhysicsWorld, initRapier } from './physics/world';
import { type AvatarInfo, createBuilderAvatar } from './player/avatar';
import { modelWarnings, showHudWarning } from './player/avatar/warning';
import {
  createCameraRig,
  isValidPhotoPose,
  type OrbitView,
  type PhotoPose,
} from './player/camera';
import { createPlayerController, type PlayerState } from './player/controller';
import { createInput, type InputState } from './player/input';
import { markerGround, nearestWalkable, placeArrival } from './player/shore';
import { anisotropyFor, raiseAnisotropy } from './render/anisotropy';
import {
  afterCinematicCut,
  autoQualityFor,
  createAutoQualityState,
  type AutoQualityState,
  type GpuClass,
  nextAutoTier,
  pixelRatioFor,
  stepAutoQuality,
} from './render/autoQuality';
import { gpuInfo } from './render/gpu';
import {
  createPostPipeline,
  installDarkLightSkip,
  POST_TIERS,
  type PostSettings,
  postSettingsFor,
} from './render/post';
import {
  measureByDistance,
  measureObjects,
  type DistanceStats,
  type RenderStats,
} from './render/stats';
import { drawingHeightPx, setDetailTier, setDrawingHeightPx } from './render/screenLod';
import { setBuildingLayers } from './render/slices';
import { textures } from './render/textures';
import { createTalks, type TalksDebugApi } from './talks'; // talks hook
import { voiceParam } from './talks/voice.data'; // talks hook
import { createTaxi, type TaxiDebugApi } from './taxi'; // flow hook
import { TAXI_UI } from './taxi/data'; // flow hook
import { createWallet, type WalletDebugApi } from './wallet'; // wallet hook
import { createMissionProgress, VENUES } from './missions/progress';
import { createQuests, createQuestStore, type QuestsDebugApi } from './quests';
import { questStorage } from './quests/store';
import { annexOpen, benchChip, courtOpen, firstLightHeld, gameOpen, opensInWeek } from './quests/gates';
import { rewardHeard } from './quests/log';
import { replayOpen } from './quests/replay-view';
import { replaySession } from './util/gameStorage';
import { annexPrompt } from './quests/logbook';
import { LOGBOOK } from './quests/logbook.data';
import { BANK_PHOTO, CITY_APPROACHES, hasCityStory } from './world/layers/props/cityStory';
import { mountWorkshopCohort } from './missions/workshopCohort';
import { createBayOutings, OUTING_START } from './missions/bayOutings';
import { dayTally } from './wallet/logic'; // flat hook
import { PRICES } from './wallet/prices.data'; // taxi talk hook
import { createFlat, type FlatDebugApi } from './flat'; // flat hook
import { PINGPONG_REWARD } from './minigames'; // flow hook
import { MAPSKY_NPC } from './talks/mapsky.data'; // talks hook
import {
  compileObjectAsync,
  compileScene,
  type HiddenUntilLinked,
  hideUntilLinked,
  keepShaderStages,
  type LightCounts,
  precompileForLights,
  precompileScene,
  retainPrograms,
} from './render/warmup';
import { howtoNeeded, howtoOpen, openHowtoCard } from './ui/howto';
import { createHud, type HudState, joinHints } from './ui/hud';
import type { MenuState, MenuTab } from './ui/menu';
import { type LoadProgress, stepShare, yieldToPaint } from './ui/progress';
import { createRng } from './util/random';
import { createVehicles, type ScooterDebugApi } from './vehicles';
import { SCOOTER } from './vehicles/config';
import { createWeek1, type Week1DebugApi } from './week1'; // calendar hook
import { createW1Flags } from './week1/flags';
import { createInbox } from './week1/inbox';
import { installEvidenceArt } from './week1/evidenceArt';
import { upgradeW1Save } from './week1/upgrade';
import type { Layer, WorldContext } from './world/context';
import { createFootprintIndex } from './world/footprints';
import type { Road, WorldData, WorldLocation } from './world/format';
import { loadSantaLuzia } from './world/santa-luzia';
import { installStage } from './world/stage';
import { HOP } from './vehicles/roofHop';
import { gridFromWorld, heightAt, isWalkable } from './world/heightfield';
import { createLayers } from './world/layers';
import { landmarkPointLights } from './world/layers/landmarks';
import { placeMarker } from './world/layers/landmarks/places';
import { applyLandmarkSites } from './world/layers/landmarks/sites';
import { propLampLights } from './world/layers/props';
import { SKY_POINT_LIGHTS } from './world/layers/sky';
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
  /** What the renderer runs at and who chose it. */
  render: {
    /** Same as quality. */
    tier: Quality;
    /** True while the game picks tier and render scale itself. */
    auto: boolean;
    /** Edge length of the scene image relative to the canvas, 0.5..1. */
    renderScale: number;
    /** Device pixel ratio of the canvas after the tier's and the GPU's cap. */
    pixelRatio: number;
    gpu: GpuClass;
    /** Unmasked renderer string, '' if hidden. */
    gpuName: string;
    /** Median frame interval the automatic quality sees, ms; 0 while it is off. */
    frameMs: number;
  };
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
  /** Asset base URL (models, textures, world data; see src/assets.ts); default "./". */
  assetBaseUrl?: string;
  /**
   * App base URL for code-shipped files (credits.json); default the asset base. Never for
   * `models/`: every model and texture loads from the asset base (tests/asset-bases.test.ts).
   */
  appBaseUrl?: string;
  /** False leaves out the walking locals (?passersby=0); default true. */
  passersby?: boolean;
  /** True shows FPS and altitude in the HUD (?debug=1); default: the menu's remembered switch. */
  stats?: boolean;
  /** Reports loading steps until the first frame can render without stalls. */
  onProgress?: LoadProgress;
  /**
   * True lets the game hold 60 fps itself: a dynamic render scale, and a tier step when the
   * scale runs out (src/render/autoQuality.ts). Default false: the tier is fixed, scale 1.
   */
  autoQuality?: boolean;
  /** Called when the automatic quality has switched the tier. */
  onAutoTier?: (quality: Quality) => void;
  /** Render scale while the automatic quality is off (?scale=0.75), 0.5..1; default 1. */
  renderScale?: number;
  /** The theme player (src/audio): under the pause menu and on the scooter radio. */
  theme?: ThemePlayer | null;
  /**
   * calendar hook: the story step to start at (?step=hear-kickoff). An unknown id is ignored
   * with a warning; on a profile already past the step nothing happens.
   */
  step?: string | null;
  /** calendar hook: week 1 flags to set at boot (?flags=coffee,coffee-box; QA only). */
  flags?: readonly string[];
}

/** The game's view while a cinematic plays in the world (src/cinematic). */
export interface CinematicControl {
  /** Camera whose world pose, fov, near and far the view copies; null keeps the game's. */
  camera: PerspectiveCamera | null;
  /** False skips the main render (while the intro draws its own studio canvas). */
  render: boolean;
}

/** What the intro borrows from the running game. */
export interface CinematicHost {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  heightAt(x: number, z: number): number;
  /** While set: input ignored, HUD hidden, the view follows control; null hands back. */
  setCinematic(control: CinematicControl | null): void;
  /** Put the figure on the nearest scooter, moved to (x, z), facing heading if given. */
  placeRider(x: number, z: number, heading?: number): boolean;
  setTime(hours: number): void;
  setView(view: OrbitView): void;
  /** Grade saturation of the main pass; false on the direct tier (no grade). */
  setSaturation(value: number): boolean;
  /** Roads and locations, for the handover spot and the goal. */
  readonly data: { readonly roads: readonly Road[]; readonly locations: readonly WorldLocation[] };
  /** Trailer, goal beacon and HUD line of the arrival handover. */
  readonly handoverTarget: HandoverTarget;
  /** Link the programs under object for the game's frame: post target, scene lights. */
  compile(object: Object3D): Promise<void>;
  /** True while the layers are rebuilt for another tier. */
  busy(): boolean;
}

/** The running game. */
export interface Game {
  /** Scene, renderer and controls for the opening cinematic. */
  cinematicHost(): CinematicHost;
  readonly data: WorldData;
  /** Debug access to the scooters. */
  readonly scooter: ScooterDebugApi;
  /** Objectives after the intro (src/objectives): state(), complete(id). */
  readonly story: Story;
  /** Debug access to table tennis at the cowork. */
  readonly pingpong: PingPongDebugApi;
  /** Debug access to the W1 lock-in room in the annex (src/lockin). */
  readonly lockin: LockinDebugApi;
  /** Debug access to the mesh gameplay (src/mesh). */
  readonly mesh: MeshDebugApi; // mesh hook
  /** Debug access to the slide talks (src/talks). */
  readonly talks: TalksDebugApi; // talks hook
  /** FLX600's voice (src/npc/flx.ts): debug.eager(true) skips chance and cooldown. */
  readonly flx: Flx; // flx600 hook
  /** Debug access to Bench Day, the W5 radio bench (src/bench). */
  readonly bench: BenchDebugApi; // bench hook
  /** WEB5 FM, the scooter radio (src/audio/radio.ts); null without the theme player. */
  readonly radio: RadioDebugApi | null;
  /** Route, guide and HUD chip (src/navigation): state(), routeLine. */
  readonly navigation: Navigation;
  /** The taxi (src/taxi): state(), call(), choose(i), skip(), know(nr). */
  readonly taxi: TaxiDebugApi; // flow hook
  /** The wallet (src/wallet): state(), show(), openSwap(via), press(), pay(what, sats). */
  readonly wallet: WalletDebugApi; // wallet hook
  /** The quest log (src/quests): state(), finishQuest(), jumpToWeek(n), newGame(). */
  readonly quests: QuestsDebugApi;
  /** Sunday evening at the flat (src/flat): CATCH! and the sleep card. */
  readonly flat: FlatDebugApi; // flat hook
  /** Week 1 (src/week1): the hub's debug API, one branch per part. */
  readonly w1: Week1DebugApi; // calendar hook
  /** The goal chip's text as the HUD showed it last, with the weekday; '' without a goal. */
  chip(): string; // calendar hook
  /** Street doors of the rooms: their name, room ids and where E opens them. */
  roomDoors(): RoomDoorInfo[]; // calendar hook
  /** What the door at the player offered in the last frame, or null. */
  entrance(): { name: string; ids: readonly string[] } | null; // calendar hook
  getState(): GameState;
  /** Main pass triangles and draw calls per layer by distance from the camera (slow). */
  distanceStats(bandsM?: readonly number[], objects?: number): Record<string, DistanceStats>;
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
  /** The pause menu: open(tab?) is false while the intro, a minigame or the lock-in runs. */
  menu: { open(tab?: MenuTab): boolean; close(): void; state(): MenuState };
  /** Switch the quality tier by hand; rebuilds all layers and ends the automatic quality. */
  setQuality(quality: Quality): Promise<void>;
  /** Hand tier and render scale to the automatic quality, or freeze the tier at scale 1. */
  setAutoQuality(on: boolean): void;
  /** Get a tier ready ahead while the current one renders, so setQuality to it is faster. */
  prepareQuality(quality: Quality): Promise<void>;
  /** Name and userData of the root objects a layer added, e.g. placement figures. */
  layerInfo(name: string): LayerInfo[];
  /** Positions of all NPCs and their distance to the player. */
  npcs(): NpcInfo[];
  /** Seat and stand NPCs on the kick-off seats (src/npc/seatsDebug.ts). */
  readonly seats: SeatsDebugApi; // seat hook
  /** Model, clip and loading state of the player figure. */
  avatar(): AvatarInfo;
  /** Walking locals: cast, route, position and clip; empty with ?passersby=0. */
  passersby(): PasserInfo[];
  dispose(): void;
}

/** Post settings for ?post=0: the low tier, rendered directly without any pass. */
const POST_OFF: PostSettings = { ...POST_TIERS.low, enabled: false };

/** Shares of the loading work: physics and textures, then layers, then shader programs. */
const LOAD_SHARE = { layers: 0.15, shaders: 0.7 } as const;
/**
 * Once only slow programs outside ESSENTIAL_LAYERS are left, warm-up waits this long; then the
 * frame starts and their materials stay hidden until linked (buildings: about 10 s on
 * ANGLE/D3D11). Ground, sea and sky are always awaited.
 */
const LATE_PROGRAM_BUDGET_MS = 1000;
/** Layers whose materials are always linked before the first frame. */
const ESSENTIAL_LAYERS: ReadonlySet<string> = new Set(['sky', 'terrain', 'sea']);

/** Input while a cinematic plays: nothing pressed. */
const IDLE_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  lookX: 0,
  lookY: 0,
  zoom: 0,
  interact: false,
};

/** Free the materials and geometries of a stand-in from a layer's prepare hook. */
function disposeStandIn(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Mesh & { dispose?: () => void };
    if (mesh.dispose) mesh.dispose();
    else mesh.geometry?.dispose();
    const material = mesh.material as Material | Material[] | undefined;
    if (Array.isArray(material)) for (const item of material) item.dispose();
    else material?.dispose();
  });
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
  options: GameOptions = {},
): Promise<Game> {
  const progress = options.onProgress ?? ((): void => {});
  progress('physics', 0);
  await initRapier();
  // Landmark footprints replace their OSM buildings before anything reads the outlines.
  applyLandmarkSites(data);
  const grid = gridFromWorld(data);
  // The Câmara stage's ground overlay (world/stage), before the river copies the grid and the
  // backdrop plans its tiles: Monday's barbecue deck off the grid stands figures from here on.
  installStage(grid);
  const assetBase = options.assetBaseUrl ?? './';
  const river = await loadSantaLuzia(data, grid, assetBase).catch(error => {
    console.warn('Funchal river models unavailable', error);
    return null;
  });
  const coast = data.buildings.some(b => b.id === 'w1571749618')
    ? await new GLTFLoader().loadAsync(assetBase + 'models/world/zona-velha-coast.glb')
      .catch(error => { console.warn('Waterfront artwork unavailable', error); return null; })
    : null;
  const { forts, fortLampLevel, passageMeshes, collisionBuildings } = await prepareFunchalForts(
    data, grid, coast, assetBase);
  const physics = createPhysicsWorld(
    grid,
    collisionBuildings,
    buildPierColliders(data, grid),
    data.roads,
    river,
    passageMeshes,
  );

  const renderer = new WebGLRenderer({
    canvas,
    // The post chain antialiases its own scene target and draws one triangle to the canvas:
    // a multisampled canvas would only add a resolve of the full buffer per frame.
    antialias: options.post === false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.render.toneMappingExposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Before any material compiles: dark lamps and pixels outside a light's reach cost nothing.
  installDarkLightSkip();
  const gpu = gpuInfo(renderer.getContext());
  const integrated = gpu.gpu === 'integrated' || gpu.gpu === 'software';

  const scene = new Scene();
  if (river) scene.add(river.root);
  if (coast) scene.add(coast.scene);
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

  textures.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  textures.setDefaultQuality(initialQuality);
  progress('textures', 0.1);
  await textures.loadOverrides(`${assetBase}${CONFIG.world.textureDir}`);
  river?.setBedTexture(textures.get('pebbles'));
  river?.setBasaltTexture(textures.get('basalt_rock'));
  const windTo = MathUtils.degToRad(CONFIG.weather.windFromDeg + 180);
  const startHours = options.hours ?? CONFIG.time.startHours;

  const questStore = createQuestStore();
  // A save of the Monday-only chain moves to the week 1 calendar before anything reads it.
  upgradeW1Save(questStorage(), questStore);
  // calendar hook: what the player did on each day of week 1, for a later day to read.
  const w1Flags = createW1Flags(questStorage());
  const inbox = createInbox(w1Flags, questStorage());
  installEvidenceArt(hudContainer);
  // calendar hook: ?step=<id>. The log hears every main step before it, so the director resumes
  // there; if the resume lands earlier, the frame jumps there once the director has begun.
  let pendingStep = options.step && OBJECTIVES.some((def) => def.id === options.step)
    ? options.step : null;
  if (options.step && pendingStep === null) {
    console.warn(`?step=${options.step}: no story step has this id; ignored.`);
  }
  if (pendingStep !== null) questStore.cheatTo(pendingStep);
  const missionProgress = createMissionProgress(questStore);
  const ctx: WorldContext = {
    chapter: () => Math.min(6, missionProgress.done + 1),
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
      moonDirection: new Vector3(0, -1, 0),
      moonVisibility: 0,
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
    fortLampLevel.value = lampsOn(ctx.env.daylight);
  }
  updateEnv();

  let pauseFrameDrawn = false;
  function resize(): void {
    pauseFrameDrawn = false;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(
      pixelRatioFor(
        window.devicePixelRatio || 1,
        ctx.settings.pixelRatioMax,
        width,
        height,
        integrated ? CONFIG.render.integratedMaxPixels : null,
      ),
    );
    renderer.setSize(width, height, false);
    setDrawingHeightPx(drawingHeightPx(renderer, ctx.renderScale));
    setDetailTier(ctx.quality);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('webglcontextrestored', resize);

  const footprints = createFootprintIndex(data.buildings);
  const isBlocked = (x: number, z: number): boolean =>
    footprints.blocks(x, z, CONFIG.player.radiusM * 2);
  const placeGround = markerGround(grid, data.buildings, data.features.trees);
  /** Arrival point of a place, next to its marker on free ground (see placeArrival). */
  function arrivalAt(location: WorldLocation): { x: number; z: number } {
    return placeArrival(grid, data.roads, placeGround, location, isBlocked);
  }
  const coworkGate = data.roads.find(road => road.id === 'cowork-courtyard')?.points.at(-1);
  const spawnLocation = findLocation(data.locations, CONFIG.player.spawnLocationNr);
  const spawn = spawnLocation ? arrivalAt(spawnLocation) : { x: 0, z: 0 };
  const piers = createPierIndex(planWorldPiers(data, grid), (x, z) => heightAt(grid, x, z));
  const player = createPlayerController(physics, grid, spawn.x, spawn.z, isBlocked, piers);
  const streetDetails = data.buildings.some(b => b.id === 'w1571749618')
    ? await createMadeiraDetails(assetBase, (x, z) => heightAt(grid, x, z), physics)
      .catch(error => { console.warn('Street details unavailable', error); return null; })
    : null;
  if (streetDetails) scene.add(streetDetails.root);
  const lifts = forts ? createFortLifts(physics, player, (x, z) => heightAt(grid, x, z)) : null;
  if (forts && lifts) { scene.add(forts.scene, lifts.root); }
  const fixture = new URLSearchParams(window.location.search).get('world') === 'fixture';
  const warn = modelWarnings(fixture, (message) => showHudWarning(hudContainer, message));
  const theme = options.theme ?? null;
  const avatar = createBuilderAvatar(assetBase, warn);
  scene.add(avatar.object);
  const rig = createCameraRig(camera, physics, grid, player.collider, scene, data.buildings);
  const input = createInput(canvas, () => !hud.menuOpen);
  // The HUD names the nearest place by the distance to its marker, not to its OSM point.
  const markedPlaces = data.locations.map((l) => ({ ...l, ...placeMarker(l, placeGround) }));
  const cityVenues = hasCityStory(data.locations);
  const weeklyVenues = VENUES.map((nr, index) => {
    if (cityVenues && index === 1) return CITY_APPROACHES.lido;
    if (cityVenues && index === 2) return CITY_APPROACHES.bank;
    if (cityVenues && index === 3) return CITY_APPROACHES.harbourBar;
    return markedPlaces.find(p => p.nr === nr);
  });
  const hudData = { ...data, locations: markedPlaces };
  /** False until the world stands: the menu stays shut while the intro covers the loading. */
  let ready = false;
  let prePhotoHour: number | undefined;
  // flx600 hook: FLX600's voice; ?flx=0 mutes him. canSpeak reads the story and menu later.
  let flxCanSpeak = (): boolean => false;
  const flx = createFlx({
    search: typeof window === 'undefined' ? '' : window.location.search,
    rng: ctx.rng('flx600'),
    canSpeak: () => flxCanSpeak(),
  });
  const hud = createHud(hudContainer, hudData, `${options.appBaseUrl ?? assetBase}credits.json`, {
    missionProgress,
    inbox,
    messagesBlocked: () => !ready || story.scripted() || document.hidden,
    onOuting: cityVenues ? kind => {
      const p = OUTING_START[kind];
      if (vehicles.riding) vehicles.toggle();
      if (player.teleport(p.x,p.z)) {
        if(kind==='photo' && prePhotoHour===undefined) {
          prePhotoHour=ctx.time.hours;
          game.setTime(19.75);
        }
        const look = kind === 'photo' ? BANK_PHOTO.table : kind === 'walk' ? {x:1365.68,z:1129.02} : {x:155.1,z:739.9};
        rig.setView({yaw:viewYawAwayFrom(look,p), ...(kind==='photo' ? {pitch:0.39} : {})});
        outings.start(kind);
      }
    } : undefined,
    onSkipHour: () => {
      if (!cinematic) game.setTime(ctx.time.hours + 1);
    },
    // Esc belongs to the intro, the table and the lock-in while they run.
    menuBlocked: () =>
      !ready ||
      cinematic !== null ||
      hudHidden ||
      minigames.active ||
      lockin.active ||
      taxi.active || // flow hook
      wallet.active || // wallet hook
      flat.active || // flat hook
      talks.active || // talks hook
      bench.active || // bench hook
      howtoOpen(),
    settings: {
      quality: () => ctx.quality,
      setQuality: (quality) => game.setQuality(quality),
      autoQuality: () => auto,
      setAutoQuality: (on) => game.setAutoQuality(on),
      sfxMuted: () => minigames.muted,
      setSfxMuted: (muted) => minigames.setMuted(muted),
      ...(theme
        ? {
            music: () => theme.settings,
            setMusic: (value: { on: boolean; volume: number }) => theme.setSettings(value),
          }
        : {}),
      flxMuted: () => flx.muted, // flx600 hook
      setFlxMuted: (muted) => flx.setMuted(muted),
      routeLine: () => navigation.routeLine,
      setRouteLine: (on) => {
        navigation.routeLine = on;
      },
    },
    stats: options.stats,
    // The Games tab starts the antenna game's guided first run again.
    onGuide: () => {
      hud.closeMenu();
      if (!meshHeld) mesh.guide(); // quest hook: week gate
    },
    // quest hook: week gate. The Games tab says when First Light and Bench Day open.
    opensIn: (id) =>
      id === 'mesh' ? opensInWeek('firstLight', questStore.week(), mesh.started)
        : id === 'bench' ? opensInWeek('benchDay', questStore.week(), bench.started)
          : null,
  });
  // The 2D tags over world points (goal plate, speech bubbles): no building hides them.
  const anchors = createAnchorLayer(hudContainer);
  const characterSounds = createCharacterSounds(theme, (): boolean =>
    !ready || sessionMuted || minigames.muted || paused || hud.menuOpen || howtoOpen() ||
    document.hidden || cinematic !== null || talks.active || lockin.active || minigames.active);
  const npcs = createNpcSystem({
    onLine: characterSounds.cue,
    scene,
    physics,
    hudContainer,
    anchors,
    baseUrl: assetBase,
    heightAt: ctx.heightAt,
    arrivalOf: (nr) => {
      const location = findLocation(data.locations, nr);
      return location ? arrivalAt(location) : null;
    },
    nearestFree: (x, z) => nearestWalkable(grid, x, z, undefined, isBlocked),
    // talks hook: Mapsky joins from src/talks, so npc/data.ts stays untouched.
    // calendar hook: the locals of week 1 (Zé, the coffee vendor), hidden until their day.
    defs: [...NPCS, MAPSKY_NPC, ...W1_NPCS],
    onError: warn,
    labelsHidden: () => ctx.labelsHidden === true,
    ownHint: false,
    // While a story beat plays the cast speaks: T opens no bubble (no hint shows either).
    canTalk: () => !story.scripted() && !hud.menuOpen,
    // flx600 hook: his talk lines come with a reaction in the subtitles.
    dialogFor: (def) =>
      def.id === 'flx600'
        ? flx.dialog(
            (shot) => sayFlxReaction(shot),
            () => nearFlx(),
          )
        : null,
  });
  for (const id of HIDDEN_AT_BOOT) npcs.setHidden(id, true); // calendar hook
  const photoSubject = new Vector3();
  const outings = createBayOutings(npcs, () => {
    const y = ctx.heightAt(BANK_PHOTO.table.x, BANK_PHOTO.table.z);
    return [BANK_PHOTO.parcel, BANK_PHOTO.cash].every(([x,z])=>{
      photoSubject.set(x, y+0.9,z).project(camera);
      return Math.abs(photoSubject.x)<0.86 && Math.abs(photoSubject.y)<0.86 && Math.abs(photoSubject.z)<1;
    });
  }, () => missionProgress.hasReplacementPhone, () => mountWorkshopCohort(scene, ctx.heightAt));
  /** flx600 hook: a table tennis quip waiting for the table to close. */
  let flxAfterTable: FlxShot | null = null;
  /** flx600 hook: names of the figures within FLX.timing.presentM of FLX600. */
  function nearFlx(): string[] {
    const all = npcs.list();
    const me = all.find((npc) => npc.id === 'flx600');
    if (!me) return [];
    return all
      .filter((npc) => npc.id !== 'flx600' && npc.visible)
      .map((npc) => ({ npc, d: Math.hypot(npc.x - me.x, npc.z - me.z) }))
      .filter((item) => item.d <= FLX.timing.presentM)
      .sort((p, q) => p.d - q.d)
      .map((item) =>
        [...NPCS, ...W1_NPCS].find((def) => def.id === item.npc.id)?.name ?? item.npc.id);
  }
  /** flx600 hook: counts his lines; a reaction still waiting when the next line comes is dropped. */
  let flxLineNr = 0;
  /** flx600 hook: the reaction to a talk line, in the subtitles after reactS. */
  function sayFlxReaction(shot: FlxShot): void {
    const nr = ++flxLineNr;
    const { reaction } = shot;
    if (!reaction) return;
    flx.later(shot.reactS, () => {
      if (nr === flxLineNr) story.arrival.say(reaction.by, reaction.text);
    });
  }
  /** flx600 hook: an unprompted quip and its reaction in the subtitles. */
  function sayFlx(shot: FlxShot | null): void {
    if (!shot) return;
    flx.later(shot.delayS, () => {
      story.arrival.say(FLX.name, shot.line);
      sayFlxReaction(shot);
    });
  }
  const passersby =
    options.passersby === false
      ? null
      : createPassersby({
          scene,
          baseUrl: assetBase,
          roads: data.roads,
          quality: initialQuality,
          groundAt: (x, z, yHint) => physics.groundBelow(x, z, yHint),
          isBlocked,
          onError: warn,
        });
  const vehicles = await createVehicles({
    scene,
    physics,
    grid,
    roads: data.roads,
    locations: data.locations,
    roofHop: data.buildings.some(b => b.id === HOP.house),
    player,
    avatar,
    isBlocked,
    modelUrl: `${assetBase}${SCOOTER.modelPath}`,
    spawn,
    // Leave the table-tennis corner free. The scooter faces the lane back to the south gate.
    arrivalParking: spawnLocation?.nr === 2 && coworkGate
      ? { x: coworkGate[0] + 3.6, z: coworkGate[1], heading: -Math.PI / 2 }
      : undefined,
    rng: ctx.rng('vehicles'),
  });
  /** Who the camera, the HUD and the shadows follow: the rider or the walking figure. */
  const subject = () => vehicles.riderPose() ?? player.state;
  const subjectState = (): PlayerState => vehicles.riderState() ?? player.state;
  const story = createStory({
    onLine: characterSounds.cue,
    memory: w1Flags,
    inputBlocked: () => hud.menuOpen || howtoOpen() || cinematic !== null || talks.active,
    scene,
    camera,
    hudContainer,
    data,
    heightAt: ctx.heightAt,
    arrivalOf: (nr) => {
      const location = findLocation(data.locations, nr);
      return location ? arrivalAt(location) : null;
    },
    npcs,
    hud,
    spot: (name) => {
      const at = layerRoots.get('props')?.find((child) => child.userData[name])?.userData[name];
      return typeof at?.x === 'number' && typeof at.z === 'number' ? { x: at.x, z: at.z } : null;
    },
    dropPassenger: () => arrival.dropPassenger(),
    // flow hook: after the move-in the scooter stays at the flat; the cowork is a taxi away.
    park: () => vehicles.parkAtArrival(),
    // Beats frame the speaker; look or move input hands the view straight back.
    guide: (pose) => rig.setGuide(pose),
    face: (heading, dt) => {
      const body = avatar.object.rotation;
      body.y = turnTowards(body.y, heading, 5, dt);
    },
    anchors,
    labelsHidden: () => ctx.labelsHidden === true,
    // flow hook: the guard's leash goes through the navigation's subtitle queue and puts "back
    // on track" on the route, so the guard and the reroute agree on where the goal is.
    indoorLine: (by, text) => flat.indoorLine(by, text),
    guardVoice: (speaker, text) => navigation.storyLine(speaker, text),
    respawnAt: (id, beforeM) => navigation.pointBefore(id, beforeM),
    // flat hook: the sleep card and a reload on Sunday evening at the flat door.
    // calendar hook: every action reaches the flat and every part of week 1 (spec 6.1).
    act: (action) => {
      flat.act(action); // flat hook
      week1.act(action);
    },
    placePlayer: (x, z, yaw) => placeOnFoot(x, z, yaw),
    // The sky hour of a resumed or jumped-to step of week 1 (calendar: each step has its hour).
    setTime: (hours) => game.setTime(hours),
    resume: () => questStore.resumeId(),
  });
  const roomDoors = locateInteriorDoors(data.buildings, story.door,
    (x, z) => isWalkable(grid, x, z) && !isBlocked(x, z));
  const doorPlaques = mountDoorPlaques(roomDoors, ctx.heightAt);
  scene.add(doorPlaques.root);
  // Route to the goal along the streets, the chevron and route line, the chip's next turn.
  // Built before the shader warm-up, so its two programs link with the scene.
  const navigation = createNavigation({
    scene,
    roads: data.roads,
    groundAt: (x, z, yHint) => physics.groundBelow(x, z, yHint, { reachM: 6 }),
    say: (speaker, text, seconds) => story.sayFor(speaker, text, seconds),
    speakingS: () => story.speakingS(),
    // A prop, wall or building on the road centre at scooter height: routes go round it.
    obstacleAt: (x, z) => physics.blockedAt(x, ctx.heightAt(x, z) + 0.65, z, 0.5),
  });
  const arrival = createArrivalTarget({
    scene,
    story: story.arrival,
    baseUrl: assetBase,
    heightAt: ctx.heightAt,
    setTime: (hours) => game.setTime(hours),
    setView: (view) => rig.setView(view),
    photo: (pose) => rig.setPhoto(pose),
    placeRider: (x, z, heading) => vehicles.placeRider(x, z, heading),
    towPose: () => vehicles.towPose(),
    setNpcHidden: (id, hidden) => {
      npcs.setHidden(id, hidden);
    },
    setLabelsHidden: (hidden) => {
      markersHidden = hidden;
      showMarkers();
    },
    // wallet hook: the swap at the kiosk is booked at the handover (played or skipped).
    onPlay: () => {
      wallet.arrive('sunday');
    },
    onError: warn,
  });
  // Table tennis at the cowork table; a first win fills the HUD shelf (src/minigames).
  // quest hook: a reward a cheat handed out says so on its card, not "won at table tennis".
  const shelf = createCollectibleShelf(hudContainer, undefined, (item) =>
    rewardHeard(questStore.state, item.id) ? FOUND_GIVEN : item.foundAt);
  const sessionMuted = new URLSearchParams(window.location.search).get('audio') === '0';
  const minigames = createMinigames({
    muted: sessionMuted,
    container: hudContainer,
    tablePose: () => {
      const root = layerRoots.get('props')?.find((child) => child.userData.tableTennis);
      return asTablePose(root?.userData.tableTennis);
    },
    award: (id) => shelf.award(id),
    // flow hook: while "Beat Pablo once" runs, the table plays the welcome match; only a win
    // ends it (after three losses BrainOrb's agent LGTM wins it for you). syncStory completes
    // the objective once the table is closed, so Pablo's lines are not under the overlay.
    welcome: () =>
      story.objective()?.id === 'play-match' && !shelf.owned().includes(PINGPONG_REWARD),
    // Reserve the first radio win for Friday. After that the table is open for rematches.
    allowed: () => courtOpen(
      story.objective()?.id, story.passed('play-match'), story.usePrompt() !== null,
    ),
    onMatchEnd: (won) => {
      // flx600 hook: the table's overlay covers the subtitles; he speaks once the player leaves.
      flxAfterTable = flx.moment(won ? 'tt-win' : 'tt-loss', { near: nearFlx() }) ?? flxAfterTable;
    },
    // Pablo's farewell after Esc goes to the subtitles, the prompt line keeps the E hint.
    say: (speaker, text) => story.arrival.say(speaker, text),
  });
  // Brew in the annex, play Pablo in the courtyard, then show that same brew.
  const lockin = createLockin({
    container: hudContainer,
    award: (id) => shelf.award(id),
    setTime: (hours) => game.setTime(hours),
    // The show plays on Friday: the story's day follows the clock (repair round 1).
    setDay: (day) => story.setDay(day),
    // calendar hook: the room opens on Friday morning, after the last night of the heist.
    allowed: () => annexOpen(story.objective()?.id, story.passed('lock-in')),
    matchDue: () => !story.passed('demo-w1') && !questStore.state.finished.includes('play-match'),
    // calendar hook: what the heist brought, from the week 1 flags (spec 3.2).
    heist: () => ({
      coffee: w1Flags.has('coffee-nephew') ? 'nephew'
        : w1Flags.has('coffee') || w1Flags.has('coffee-box') ? 'box' : null,
      adapters: w1Flags.has('adapters'),
      ticket: w1Flags.has('ticket'),
    }),
    // calendar hook: Demo Day is due while the story's step is the show.
    demoDue: () => story.objective()?.id === 'demo-w1',
    // flx600 hook: his line and its answer join the room's lines.
    moment: (id) => {
      const shot = flx.moment(id as Parameters<Flx['moment']>[0], { channel: 'lockin' });
      if (!shot) return null;
      const said = [{ speaker: FLX.name, text: shot.line }];
      return shot.reaction ? [...said, { speaker: shot.reaction.by, text: shot.reaction.text }] : said;
    },
  });
  // talks hook: E near a speaker opens their next talk (src/talks): Gigi's kick-off; Mapsky's
  // pitch, then his talk.
  const talks = createTalks({
    container: hudContainer,
    // A speaker is the NPC of the same id; only a figure on show offers a talk.
    speakerAt: (id) => {
      const at = npcs.list().find((npc) => npc.id === id);
      return at?.visible ? { x: at.x, z: at.z } : null;
    },
    setLines: (id, lines) => npcs.setLines(id, lines),
    // No offer in a beat, the menu or a bay outing. The bench and a taxi rank sign take E
    // before the talks (their update runs first): there the prompt line names them, not a talk.
    blocked: () => story.scripted() || hud.menuOpen || outings.active !== null ||
      bench.prompt() !== null || // bench hook
      taxi.prompt() !== null, // flow hook
    // flow hook: the kick-off only during its story step; Mapsky's pitch and his talk wait for
    // week 2 (src/talks/gates.ts). calendar hook: so E at Gigi on the Walk's step starts the
    // Walk (spec 2.6), also on a save whose talks never saw the kick-off.
    progress: () => ({
      objective: story.objective()?.id ?? null,
      weeksDone: questStore.weeksDone(),
    }),
    // The recorded pitch and the voice clips keep the session mute (?audio=0) and the
    // sound-effects switch.
    muted: () => sessionMuted || minigames.muted,
    // Gigi's own recorded voice under his lines (src/talks/voice.ts): ?voice=0 keeps it silent,
    // and the clips load from the asset base. None plays under the menu: menuBlocked keeps the
    // menu shut while a talk is open.
    voice: voiceParam(window.location.search),
    assetBaseUrl: assetBase,
  });
  /** ?talk=<talk id> opens that talk on the first free frame, with cheats only (debug.ts). */
  let pendingTalk = urlTalk(window.location.search); // talks hook
  // bench hook: Bench Day at the cowork's hacker corner (src/bench); ?bench=0 leaves it out.
  const bench = createBench({
    container: hudContainer,
    say: (speaker, text) => story.arrival.say(speaker, text),
    blocked: () => cinematic !== null || minigames.active || lockin.active || talks.active ||
      hud.menuOpen ||
      // quest hook: week gate. Bench Day opens in week 5; a save that played it keeps it.
      !gameOpen('benchDay', questStore.week(), bench.started),
  });
  // mesh hook: antennas, strings and the Bay channel (src/mesh); ?mesh=0 leaves it out.
  /** flow hook: the mesh's Bay channel chip, feed and prompt stay quiet until the radio is won. */
  let meshQuiet: boolean | undefined;
  /**
   * flow hook: the antenna game's card, guided run and keys wait for free time (after the
   * lock-in), so its run never takes the goal chip from the story's next step.
   */
  let meshHeld = true;
  /** True once the player sat at the bench (or the save played it): its chip steps back. */
  let benchVisited = false;
  /** The quest week the last frame saw; a change hands the goal chip to the new week. */
  let lastMeshWeek: number | null = null;
  const mesh = createMesh({
    grid,
    buildings: data.buildings,
    scene,
    container: hudContainer,
    riding: () => vehicles.riding,
    scooterM: () => vehicles.nearestScooterM(),
    trailerPose: () => vehicles.towPose(),
    // Every mesh sound asks muted() just before it plays: the theme dips under it.
    muted: () => {
      const off = minigames.muted;
      if (!off) theme?.sfx();
      return off;
    },
    blocked: () =>
      cinematic !== null ||
      minigames.active ||
      lockin.active ||
      talks.active ||
      bench.active || // bench hook
      taxi.active || // flow hook
      wallet.active || // wallet hook
      meshHeld || // flow hook: no card, tour or keys before free time
      hud.menuOpen ||
      howtoOpen(),
    // quest hook: week gate. No goal beam on the crate while First Light is held.
    held: () => meshHeld,
    // The antenna how-to card waits until no story beat speaks.
    quiet: () => !story.scripted(),
    // quest hook: one goal. The channel box names no next step of its own while it is held,
    // and none that leads away from the quest on the goal chip.
    next: () => (meshHeld ? 'none' : questStore.cursor() ? 'play' : 'all'),
    hidden: () => cinematic !== null,
    viewForward: () => rig.forward(),
    // The aim shot: the camera steps aside so the preview line is on screen (round 25).
    frame: (pose) => rig.setGuide(pose),
    // flx600 hook: his line and its answer in the Bay channel feed.
    onMoment: (id, sayAt) => {
      const shot = flx.moment(id as Parameters<Flx['moment']>[0], { channel: 'feed' });
      if (!shot) return;
      // One entry pair: the plant's own lines (gm, on air) never land between quip and answer.
      const { reaction } = shot;
      sayAt(shot.delayS, [
        { who: FLX.name, hops: null, text: shot.line },
        ...(reaction ? [{ who: reaction.by, hops: null, text: reaction.text }] : []),
      ]);
    },
  });
  // flow hook: the taxi (src/taxi) between places the player knows; P or E at a rank sign.
  const taxi = createTaxi({
    scene,
    container: hudContainer,
    roads: data.roads,
    heightAt: ctx.heightAt,
    places: data.locations.map((location) => ({
      nr: location.nr,
      name: location.name,
      ...arrivalAt(location),
    })),
    goal: () => {
      const goal = story.objective();
      // quest hook: after the story chain the taxi drives to the venue of the Demo Day.
      if (!goal || typeof goal.x !== 'number' || typeof goal.z !== 'number') {
        return quests.taxiGoal();
      }
      const target = OBJECTIVES.find((def) => def.id === goal.id)?.target;
      const nr = target?.kind === 'location' ? target.nr : null;
      return { nr, name: goal.label, x: goal.x, z: goal.z };
    },
    unlocked: () => story.passed('ride-to-flat'),
    blocked: () =>
      cinematic !== null ||
      minigames.active ||
      lockin.active ||
      talks.active ||
      bench.active || // bench hook
      wallet.active || // wallet hook
      flat.active || // flat hook
      hud.menuOpen ||
      howtoOpen() ||
      // flow hook: a beat or a dialogue holds the player, and so does Sunday evening at the
      // flat (dinner, bed): no taxi call and no "call a taxi" prompt then (one next step).
      story.scripted() ||
      holdsAtFlat(OBJECTIVES, story.objective()?.id),
    riding: () => vehicles.riding,
    place: (x, z, yaw) => {
      if (vehicles.riding || !player.teleport(x, z)) return false;
      rig.setView({ yaw });
      navigation.jumped();
      return true;
    },
    addMinutes: (minutes) => game.setTime(ctx.time.hours + minutes / 60),
    say: (speaker, text) => story.arrival.say(speaker, text),
    notice: (text) => story.arrival.hint(text, 3.5),
    // flow hook: pull up and drive off along the navigation's scooter streets.
    route: (from, to) => findRoute(navigation.graph, { from, to, mode: 'ride' })?.points ?? null,
    // taxi talk hook: CONVINCE! before the first ride, then fares in sats from the wallet.
    fareSats: PRICES.taxiBay.value,
    feeSats: PRICES.lightningFee.value,
    pay: (sats) => wallet.pay('taxi', sats),
    howto: (done) => {
      if (!howtoNeeded('convince')) return false;
      return openHowtoCard('convince', { container: hudContainer, onClose: () => done() });
    },
    toast: (title, note) => story.toast(title, note, 'taxiUnlocked'),
  });
  /** ?talk=1 opens CONVINCE! on the first free frame, cheats only (taxi talk hook). */
  let pendingConvince = urlConvince(window.location.search);
  // wallet hook: the euro and sats strip and the swap overlay (src/wallet); ?wallet=1 shows the
  // strip, ?swap=kiosk|phone opens the swap on the first free frame.
  const wallet = createWallet({
    container: hudContainer,
    search: window.location.search,
    // flat hook: the day card counts by the story's day.
    day: () => story.day(),
    blocked: () =>
      cinematic !== null ||
      minigames.active ||
      lockin.active ||
      talks.active ||
      bench.active ||
      taxi.active || // flow hook
      hud.menuOpen ||
      howtoOpen(),
  });
  /** flat hook: put the player on foot at (x, z), the camera at yaw. */
  function placeOnFoot(x: number, z: number, yaw: number): void {
    if (vehicles.riding) vehicles.toggle();
    if (!player.teleport(x, z)) return;
    rig.setView({ yaw });
    navigation.jumped();
  }
  const handAt = new Vector3(); // flat hook
  // flat hook: CATCH! at the door, the dinner table and the sleep card (src/flat).
  const flat = createFlat({
    hasOfen: () => w1Flags.has('ofen'),
    dinnerPlaying: () => story.state().beat === 'dinner',
    goToBed: step => { story.complete(step); },
    cue: characterSounds.cue,
    atBedDoor: () => story.usePrompt() !== null,
    container: hudContainer,
    door: story.door,
    objective: () => story.objective()?.id ?? null,
    blocked: () =>
      cinematic !== null ||
      vehicles.riding ||
      story.scripted() ||
      minigames.active ||
      taxi.active || // flow hook
      wallet.active || // wallet hook
      hud.menuOpen ||
      howtoOpen(),
    day: () => story.day(),
    tally: (day) => dayTally(wallet.state, day),
    setTime: (hours) => game.setTime(hours),
    placePlayer: (x, z, yaw) => placeOnFoot(x, z, yaw),
    hand: () => {
      const at = subject();
      handAt.set(at.x, at.y + 1.05, at.z).project(camera);
      if (handAt.z > 1) return null;
      const box = hudContainer.getBoundingClientRect();
      return { x: ((handAt.x + 1) / 2) * box.width, y: ((1 - handAt.y) / 2) * box.height };
    },
    say: (speaker, text) => story.arrival.say(speaker, text),
    caught: () => {
      story.complete('catch-key');
    },
    // calendar hook: each morning the player's own scooter waits at the flat door, unless it is
    // ridden (Vehicles.parkOwn): what rides on it comes along, the location scooters stay.
    parkScooter: (x, z, heading) => {
      if (!vehicles.riding) vehicles.parkOwn(x, z, heading);
    },
  });
  /** flow hook: Backspace takes "back on track" while the story offers it. */
  let respawnQueued = false;
  const onRespawnKey = (event: KeyboardEvent): void => {
    if (event.code === GUARD.respawnKey && !event.repeat && story.lost()) respawnQueued = true;
  };
  window.addEventListener('keydown', onRespawnKey);
  /** flow hook: the leash's camera turn: yaw target, seconds left; look input cancels it. */
  let turn: { yaw: number; leftS: number } | null = null;
  let lookIdleS = 0;
  let storySyncS = 0;
  const quests = createQuests({ store: questStore, story, shelf, talks, minigames, lockin,
    venue: (week) => weeklyVenues[week - 1] ?? null });
  // calendar hook: week 1's hub and its parts (src/week1, spec 6.1): Monday, the heist, Friday.
  // Its story listeners join after the quest log's, before the story begins in a frame.
  const week1 = createWeek1(
    {
      scene,
      container: hudContainer,
      heightAt: ctx.heightAt,
      physics,
      npcs,
      story: {
        objective: () => story.objective()?.id ?? null,
        complete: (id) => story.complete(id),
        passed: (id) => story.passed(id),
        day: () => story.day(),
        onStart: (listener) => story.onStart(listener),
      },
      flags: w1Flags,
      wallet: {
        pay: (what, sats) => wallet.pay(what, sats),
        exchange: () => wallet.exchange(),
      },
      taxi: { know: (nr) => taxi.know(nr) },
      player: () => {
        const at = subject();
        return { x: at.x, z: at.z, riding: vehicles.riding };
      },
      placePlayer: (x, z, yaw) => placeOnFoot(x, z, yaw),
      setTime: (hours) => game.setTime(hours),
      say: (speaker, text) => story.arrival.say(speaker, text),
      toast: (item) => {
        const entry = ITEMS[item];
        if (entry) story.toast(entry.title, entry.note, 'newItem');
      },
      award: (id) => shelf.award(id),
      enterInterior: (entrance) => entrance.ids.includes('friday-bedroom')
        ? flat.beforeNotes(() => hud.enterInterior(entrance))
        : hud.enterInterior(entrance),
      cargoAnchor: (x, z, maxM) => vehicles.cargoAnchor(x, z, maxM),
      flatDoor: () => {
        const door = story.door;
        if (!door) return null;
        const at = doorOffset(door, STORY.resumeFrontM);
        return { x: at.x, z: at.z, yaw: door.yaw };
      },
    },
    {
      // Without the intro nobody booked the swap at the kiosk: a save past the ride gets it.
      arrive: (day) => {
        wallet.arrive(day);
      },
      help: (by, line) => story.toast(by, line),
      scripted: () => story.scripted(),
      flags: options.flags,
    },
  );
  /** calendar hook: the goal chip's text in the last frame, for the debug API. */
  let chipText = '';
  /** calendar hook: what the door at the player offered in the last frame. */
  let offered: { name: string; ids: readonly string[] } | null = null;
  /**
   * calendar hook: one try at the ?step= target. Returns the id while it still waits (the
   * director has not begun, or a beat plays), null once the story is there or past it.
   */
  function stepTowards(id: string): string | null {
    const state = story.state();
    if (id === 'ride-to-flat') {
      // The ride starts the story, as the intro's handover does: only before anything else,
      // and a save past the ride refuses it (Story.arrival.beginRide).
      if (state.phase !== 'idle') return null;
      story.arrival.beginRide(false);
      if (story.state().phase === 'idle') return null;
      wallet.arrive('sunday');
      const hours = OBJECTIVES.find((def) => def.id === id)?.hours;
      if (hours !== undefined) game.setTime(hours);
      return null;
    }
    if (state.phase === 'idle') return id;
    if (state.objective === id || state.phase === 'done' || story.passed(id)) return null;
    return story.jump(id) ? null : id;
  }
  // quest hook: during a beat the logbook shows the step that beat ends as done, as the chip.
  missionProgress.showLog(() => quests.shown());
  if (replaySession) story.onStart(replaySession.onStep);
  const stopInbox = story.onStart(inbox.start);
  /** flow hook: progress made elsewhere (or before a reload) ends the matching quest step. */
  function syncStory(dt: number): void {
    storySyncS -= dt;
    if (storySyncS > 0) return;
    storySyncS = 0.5;
    quests.sync();
    if (story.passed('ride-to-flat')) taxi.know(3);
    if (story.passed('go-to-cowork')) taxi.know(2);
    // calendar hook: each evening the taxi learns the next morning's stop of the heist.
    if (story.passed('sleep-mon')) taxi.know(6); // the Market Hall
    if (story.passed('sleep-tue')) taxi.know(4); // the harbour
    if (story.passed('sleep-wed')) taxi.know(7); // the centre, near the bank
    // The taxi knows the place of the current Demo Day (weeks 2 to 6): the Lido is 2.4 km away.
    const venueNr = quests.venueNr();
    if (venueNr !== null) taxi.know(venueNr);
  }
  /** flow hook: "back on track" and the leash's gentle camera turn. */
  function updateGuard(dt: number, looking: boolean): void {
    const lost = story.lost();
    if (respawnQueued && lost) {
      // The camera yaw looks along the route (forward = -sin, -cos); the scooter faces it too,
      // so "back on track" never lands the rider facing the way he came.
      const heading = headingAlongView(lost.yaw);
      const moved = vehicles.riding
        ? vehicles.teleportRider(lost.x, lost.z, heading)
        : player.teleport(lost.x, lost.z);
      if (moved) {
        rig.setView({ yaw: lost.yaw });
        story.respawned();
        navigation.jumped();
      }
    }
    respawnQueued = false;
    lookIdleS = looking ? 0 : lookIdleS + dt;
    const at = story.takeTurn();
    if (at && !vehicles.riding) {
      const from = subject();
      turn = { yaw: Math.atan2(-(at.x - from.x), -(at.z - from.z)), leftS: GUARD.turnS };
    }
    if (!turn) return;
    if (looking || vehicles.riding) {
      turn = null;
      return;
    }
    if (lookIdleS < GUARD.calmS) return;
    rig.yaw = easeYaw(rig.yaw, turn.yaw, Math.min(dt / Math.max(turn.leftS, dt), 1));
    turn.leftS -= dt;
    if (turn.leftS <= 0) turn = null;
  }
  // WEB5 FM on the scooter and the theme under the menu; no music on foot (src/audio). A muted
  // FLX600 ("FLX, no." or ?flx=0) says no DJ line either: the next speaker in turn takes it.
  const radio = theme
    ? createRadio(hudContainer, theme, safeStorage(), {
        silent: (by) => by === FLX_NAME && flx.muted,
      })
    : null;
  /** Someone speaks on screen: a subtitle of the story, an NPC line, a fresh feed line. */
  function speaking(): boolean {
    if (npcs.speaking()) return true;
    return (
      hudContainer.querySelector('.hud-say:not([hidden]), .mesh-feed-line:not(.is-old)') !== null
    );
  }
  function updateRadio(dt: number): void {
    characterSounds.update();
    radio?.update(dt, {
      riding: vehicles.riding,
      menuOpen: hud.menuOpen,
      cinematic: cinematic !== null || replayOpen,
      speech: speaking(),
      scene: minigames.active || lockin.active,
      // The week's playlist (weeks done + 1: week 1 until Friday night's end card) and, while
      // the town's lamps burn (the street lights' window), only its night tracks.
      week: radioWeek(questStore.weeksDone()),
      night: radioNight(ctx.env.daylight),
    });
  }
  flxCanSpeak = () => cinematic === null && !story.scripted() && !hud.menuOpen; // flx600 hook
  if (options.photo) rig.setPhoto(options.photo);
  const viewDirection = new Vector3();
  let cinematic: CinematicControl | null = null;
  /** A how-to card closed with play: replay the E that opened it next frame. */
  let howtoReplay = false;
  /** Location markers stay off after the intro until the player rides off. */
  let markersHidden = false;
  let hudHidden = false;
  const cinematicScale = new Vector3();
  const previousFilmPosition = new Vector3();
  let hasFilmPosition = false;

  /** Copy the cinematic camera into the main camera. */
  function followCinematic(view: PerspectiveCamera): void {
    view.updateMatrixWorld();
    view.matrixWorld.decompose(camera.position, camera.quaternion, cinematicScale);
    if (camera.fov !== view.fov || camera.near !== view.near || camera.far !== view.far) {
      camera.fov = view.fov;
      camera.near = view.near;
      camera.far = view.far;
      camera.updateProjectionMatrix();
    }
  }

  /** Centre of the shadow area: the player, or what a detached camera looks at. */
  function updateFocus(): void {
    if (cinematic?.camera) {
      camera.getWorldDirection(viewDirection);
      ctx.focus.copy(camera.position).addScaledVector(viewDirection, ctx.settings.shadowRangeM);
      return;
    }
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
  /** Markers show unless a cinematic plays or the intro handover hides them. */
  function showMarkers(): void {
    const visible = cinematic === null && !markersHidden;
    for (const root of layerRoots.get('markers') ?? []) root.visible = visible;
  }
  let rebuilding: Promise<void> = Promise.resolve();
  /** Tier changes asked for and not yet built (the intro holds on them). */
  let rebuildsPending = 0;
  /** True when the frame draws the scene into a post target (programs without tone mapping). */
  const offscreen = (quality: Quality): boolean =>
    options.post !== false && POST_TIERS[quality].enabled;
  /**
   * Start linking the programs of a layer right after it is built, with dark stand-ins for the
   * lights later layers add (street lamps, the landmark light), so the slow programs (terrain,
   * buildings) link while the next layers build. warmUp() then waits only for what is left.
   */
  function compileEarly(layer: Layer, expected: LightCounts): void {
    layer.update?.(0, ctx);
    camera.updateMatrixWorld();
    compileScene(renderer, scene, camera, offscreen(ctx.quality), { expected });
  }
  /** Spot and point lights of the finished scene with these layers. */
  function finalLights(names: ReadonlySet<string>, quality = ctx.quality): LightCounts {
    const landmarkLights = names.has('landmarks') ? landmarkPointLights(data.locations) : 0;
    return {
      spot: names.has('props') ? propLampLights(quality) : 0,
      point: (names.has('sky') ? SKY_POINT_LIGHTS : 0) + landmarkLights,
    };
  }
  async function buildLayers(): Promise<void> {
    setBuildingLayers(true);
    try {
      await initLayers();
    } finally {
      setBuildingLayers(false);
    }
  }
  async function initLayers(): Promise<void> {
    const next = await createLayers(options.layers);
    const expected = finalLights(new Set(next.map((layer) => layer.name)));
    layerRoots.clear();
    for (const [index, layer] of next.entries()) {
      const done = index / Math.max(next.length, 1);
      progress(layer.name, stepShare(LOAD_SHARE.layers, LOAD_SHARE.shaders, done));
      await yieldToPaint();
      const before = new Set(scene.children);
      await layer.init(ctx);
      layerRoots.set(
        layer.name,
        scene.children.filter((child) => !before.has(child)),
      );
      compileEarly(layer, expected);
    }
    layers = next;
  }
  await buildLayers();
  // A start without the intro faces away from the table tennis table next to the spawn.
  const table = layerRoots.get('props')?.find((child) => child.userData.tableTennis)?.userData
    .tableTennis as { x: number; z: number } | undefined;
  if (table) rig.setView({ yaw: viewYawAwayFrom(spawn, table) });
  const postTier = (quality: Quality): PostSettings =>
    options.post === false ? POST_OFF : postSettingsFor(quality, gpu.gpu);
  let post = createPostPipeline(renderer, scene, camera, postTier(ctx.quality));

  /** True while the game picks tier and render scale itself. */
  let auto = options.autoQuality === true;
  const startScale = (): number => (integrated ? CONFIG.render.integratedStartScale : 1);
  /** Scale of a fixed tier: 1 unless the address asked for another. */
  const fixedScale = Number.isFinite(options.renderScale) ? (options.renderScale ?? 1) : 1;
  /** Tunables of the automatic quality for this class of GPU. */
  const autoConfig = autoQualityFor(gpu.gpu);
  /** Fresh controller state: the class's floor in auto, any ?scale for a fixed tier. */
  const freshAutoState = (): AutoQualityState =>
    auto ? createAutoQualityState(startScale(), autoConfig) : createAutoQualityState(fixedScale);
  let autoState = freshAutoState();
  function applySceneScale(): void {
    pauseFrameDrawn = false;
    post.setRenderScale(autoState.scale);
    ctx.renderScale = post.renderScale;
    setDrawingHeightPx(drawingHeightPx(renderer, ctx.renderScale));
  }
  /** Tiers the automatic quality left because they were too slow here. */
  const tooSlow = new Set<Quality>();
  applySceneScale();

  /** Materials under the roots of the named layers, or of all other layers (except true). */
  function layerMaterials(names: ReadonlySet<string>, except: boolean): Set<Material> {
    const found = new Set<Material>();
    for (const [name, roots] of layerRoots) {
      if (names.has(name) === except) continue;
      for (const root of roots) {
        root.traverse((object) => {
          const material = (object as Mesh).material as Material | Material[] | undefined;
          if (Array.isArray(material)) for (const item of material) found.add(item);
          else if (material) found.add(material);
        });
      }
    }
    return found;
  }

  /** Materials hidden until their programs link (see LATE_PROGRAM_BUDGET_MS). */
  let lateMaterials: HiddenUntilLinked | null = null;

  /** Link the shader programs of the scene; no frame renders meanwhile. */
  async function warmUp(): Promise<void> {
    progress('shaders', LOAD_SHARE.shaders);
    await yieldToPaint();
    updateFocus();
    for (const layer of layers) layer.update?.(0, ctx);
    camera.updateMatrixWorld();
    raiseAnisotropy(
      renderer,
      scene,
      anisotropyFor(ctx.settings.anisotropy, renderer.capabilities.getMaxAnisotropy()),
    );
    lateMaterials?.dispose();
    const essential = layerMaterials(ESSENTIAL_LAYERS, false);
    const optional = layerMaterials(ESSENTIAL_LAYERS, true);
    const { linking } = await precompileScene(
      renderer,
      scene,
      camera,
      post.enabled,
      (step, done, total) =>
        progress(`${step} ${done}/${total}`, stepShare(LOAD_SHARE.shaders, 1, done / total)),
      {
        budgetMs: LATE_PROGRAM_BUDGET_MS,
        canDefer: (material) => optional.has(material) && !essential.has(material),
      },
    );
    lateMaterials = linking.length > 0 ? hideUntilLinked(renderer, linking) : null;
  }
  await warmUp();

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

  /** Like layerStats, sorted by distance from the camera. */
  function distanceStats(
    bandsM?: readonly number[],
    objects = 0,
  ): Record<string, DistanceStats> {
    const stats: Record<string, DistanceStats> = {};
    const claimed = new Set<Object3D>([sun, sun.target, avatar.object]);
    for (const [name, roots] of layerRoots) {
      const alive = roots.filter((root) => root.parent === scene);
      for (const root of alive) claimed.add(root);
      stats[name] = measureByDistance(alive, camera, bandsM, objects);
    }
    const rest = scene.children.filter((child) => !claimed.has(child));
    stats.other = measureByDistance([avatar.object, ...rest], camera, bandsM, objects);
    return stats;
  }

  let fps = 60;
  let drawCalls = 0;
  let triangles = 0;
  let last = performance.now();
  let running = true;
  /** True while setQuality rebuilds the layers: frames skip all work until shaders are linked. */
  let paused = false;
  /** Programs kept across setQuality, so a tier visited before links nothing again. */
  const keptPrograms = new WeakSet<object>();
  /** A tier prepared since the last rebuild: progress, how to stop it, its stand-ins. */
  interface Prepared {
    done: Promise<void>;
    stop: AbortController;
    standIns: Object3D[];
  }
  const prepared = new Map<Quality, Prepared>();
  /** Stop every preparation and free its stand-ins (their programs stay retained). */
  function dropPrepared(): void {
    for (const { stop, standIns } of prepared.values()) {
      stop.abort();
      for (const standIn of standIns) disposeStandIn(standIn);
    }
    prepared.clear();
  }

  /**
   * Get a tier ready while the current one keeps rendering: the layers' prepare hooks (plans,
   * placements, stand-ins) and the programs of the current materials and the stand-ins under
   * that tier's lights, in slices between frames. setQuality then mostly builds. Nothing calls
   * it on its own: preparing costs single frames of 200 to 350 ms on an iGPU, so a settings
   * menu calls it when it opens (and the debug API on request).
   */
  function prepareQuality(quality: Quality): Promise<void> {
    if (quality === ctx.quality || !running) return Promise.resolve();
    const known = prepared.get(quality);
    if (known) return known.done;
    const entry: Prepared = { done: Promise.resolve(), stop: new AbortController(), standIns: [] };
    const { signal } = entry.stop;
    entry.done = (async (): Promise<void> => {
      const view: WorldContext = { ...ctx, quality, settings: CONFIG.quality[quality] };
      const next = await createLayers(options.layers);
      for (const layer of next) {
        if (signal.aborted) return;
        entry.standIns.push(...((await layer.prepare?.(view)) ?? []));
      }
      const expected = finalLights(new Set(next.map((layer) => layer.name)), quality);
      const target = offscreen(quality);
      await precompileForLights(renderer, scene, camera, target, expected, entry.standIns, signal);
    })();
    prepared.set(quality, entry);
    return entry.done;
  }

  /** Feed one frame interval to the automatic quality and apply what it decides. */
  function adaptQuality(frameMs: number): void {
    const step = stepAutoQuality(autoState, { frameMs }, autoConfig);
    autoState = step.state;
    if (step.scaleChanged) applySceneScale();
    if (!step.tier) return;
    const next = nextAutoTier(ctx.quality, step.tier, tooSlow);
    if (!next) return;
    if (step.tier === 'down') tooSlow.add(ctx.quality);
    void applyQuality(next).then(() => options.onAutoTier?.(next));
  }

  /** Rebuild all layers for a tier; setQuality without the change of who decides. */
  function applyQuality(quality: Quality): Promise<void> {
    rebuildsPending += 1;
    rebuilding = rebuilding.then(async () => {
      if (quality === ctx.quality) return;
      // A preparation under way finishes first, while the current tier keeps rendering.
      // Without one the build does the same work at once: slices would only add time.
      await prepared.get(quality)?.done;
      for (const { stop } of prepared.values()) stop.abort();
      paused = true;
      try {
        keepShaderStages(renderer, scene, camera, offscreen(ctx.quality), scene);
        ctx.quality = quality;
        ctx.settings = CONFIG.quality[quality];
        passersby?.setQuality(quality);
        // Start linking the scene's programs under the new tier's lamp count now: every lit
        // program relinks when it changes, and the rebuild below reuses them by key.
        camera.updateMatrixWorld();
        compileScene(renderer, scene, camera, offscreen(quality), {
          expected: finalLights(new Set(layers.map((layer) => layer.name)), quality),
        });
        const old = layers;
        layers = [];
        retainPrograms(renderer, keptPrograms);
        dropPrepared();
        for (const layer of old) layer.dispose();
        textures.setDefaultQuality(quality);
        river?.setBedTexture(textures.get('pebbles'));
        river?.setBasaltTexture(textures.get('basalt_rock'));
        textures.releaseExcept(quality);
        resize();
        await buildLayers();
        post.dispose();
        post = createPostPipeline(renderer, scene, camera, postTier(quality));
        autoState = freshAutoState();
        applySceneScale();
        await warmUp();
      } finally {
        paused = false;
      }
    }).finally(() => {
      rebuildsPending -= 1;
    });
    return rebuilding;
  }

  /**
   * calendar hook: the short weekday of the step the goal chip names, while week 1 runs. The
   * HUD's chip goes through here once a frame; its text is kept for the debug API.
   */
  function withDay(objective: HudState['objective']): HudState['objective'] {
    chipText = objective?.text ?? '';
    if (!objective) return objective;
    const day = chipDay(story.state(), (id) => OBJECTIVES.find((def) => def.id === id)?.day);
    const text = chipWithDay(objective.text, day, questStore.weeksDone());
    chipText = text;
    return text === objective.text ? objective : { ...objective, text };
  }
  /** The story's objective for the HUD, with the route's distance, next turn and aim. */
  function routedObjective(): HudState['objective'] {
    const goal = story.objective();
    // After a refused taxi call the chip leads to the street, the nearest pickup spot.
    const street = taxi.pickupGuide(); // flow hook
    const at = subject();
    // calendar hook: a part of week 1 may name the step its own way ("Follow the white rabbit").
    const partChip = goal ? week1.chip() : null;
    const objective: HudState['objective'] = street
      ? {
          text: TAXI_UI.streetChip,
          distanceM: Math.hypot(at.x - street.x, at.z - street.z),
          x: street.x,
          z: street.z,
        }
      : goal && partChip !== null ? { ...goal, text: partChip } : goal;
    if (!objective) return null;
    const chip = navigation.chip();
    // flow hook: a goal the taxi drives to (ObjectiveDef.taxi) shows no turns on foot, nor one
    // someone leads the way to (ObjectiveDef.guide 'beacon': the rabbit, the smoke).
    if (!chip || (!street && (goal?.byTaxi || goal?.guide === 'beacon'))) return objective;
    return {
      ...objective,
      distanceM: chip.remainingM,
      next: chip.next,
      nextKind: chip.kind,
      aim: chip.aim,
    };
  }

  function frame(now: number): void {
    if (!running) return;
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.render.maxFrameDtS);
    if (rawDt > 0) fps += (1 / rawDt - fps) * 0.05;
    if (paused) {
      // The rebuild owns the main thread; nothing is drawn, so nothing moves either.
      input.consume();
      requestAnimationFrame(frame);
      return;
    }

    if (hud.menuOpen || replayOpen || howtoOpen()) {
      // The menu and a how-to card pause the island: the last view stays, keys and time stand still.
      input.consume();
      vehicles.setKeysEnabled(false);
      if (!pauseFrameDrawn) {
        post.render(0);
        pauseFrameDrawn = true;
      }
      updateRadio(dt);
      requestAnimationFrame(frame);
      return;
    }

    pauseFrameDrawn = false;
    let raw = input.consume();
    if (howtoReplay) {
      // A how-to card closed with play: the E that opened it reaches its game now.
      raw = { ...raw, interact: true };
      howtoReplay = false;
    }
    if (
      raw.interact &&
      !cinematic &&
      !minigames.active &&
      !lockin.active &&
      !talks.active &&
      !wallet.active && // wallet hook: E belongs to the swap overlay
      !vehicles.riding
    ) {
      // Before the first play of a game its how-to card: E opens the card, the card the game.
      // flow hook: no card at the table while a story beat plays (Pablo asks first).
      const gated =
        minigames.prompt() === PINGPONG_PROMPT && !story.scripted()
          ? 'pingpong'
          : lockin.prompt() === LOCKIN_PROMPT
            ? 'lockin'
            : bench.prompt() !== null
              ? 'bench' // bench hook
              : null;
      if (gated && howtoNeeded(gated)) {
        openHowtoCard(gated, {
          container: hudContainer,
          onClose: (choice) => {
            howtoReplay = choice !== 'close';
          },
        });
        raw = { ...raw, interact: false };
      }
    }
    // talks hook: ?talk= waits for the first frame without the intro.
    if (pendingConvince && !cinematic && !story.scripted()) {
      pendingConvince = !taxi.debug.talk(); // flow hook: taxi talk
    }
    if (pendingTalk && !cinematic) {
      talks.debug.start(pendingTalk);
      pendingTalk = null;
    }
    // flow hook: no table prompt and no E at the table while a story beat plays (Pablo asks first).
    outings.update(subject());
    const outingUsed = !cinematic && !story.scripted() && raw.interact && outings.use();
    if (outingUsed) raw.interact = false;
    const storyInteract = raw.interact && (minigames.active || !story.scripted());
    // flow hook: a scooter at hand gets E before a taxi rank's sign, as before the table; P still
    // calls the taxi there. The morning's scooter stands a step from the flat's rank.
    const scooterAtHand =
      !vehicles.riding && vehicles.nearestScooterM() <= SCOOTER.rider.mountRadiusM;
    // calendar hook: a week 1 prompt (Friday night's door, say) keeps E from a taxi rank in reach,
    // as the prompt line already shows it first; the rank's sign answers E only when it is alone.
    // Like the line, it ignores week 1's prompt while a beat plays.
    const week1Offers = !story.scripted() && week1.prompt() !== null;
    const held =
      !cinematic &&
      // bench hook: first, so its crawl keeps ticking while a match is played.
      (        bench.update(dt, subject(), raw.interact, vehicles.riding) ||
        flat.update(dt, raw.interact) || // flat hook
        wallet.update(dt, raw.interact) || // wallet hook
        taxi.update(dt, subject(), raw.interact && !scooterAtHand && !week1Offers) || // flow hook
        minigames.update(dt, subject(), storyInteract, vehicles.riding, vehicles.nearestScooterM()) ||
        lockin.update(dt, subject(), raw.interact, vehicles.riding) ||
        talks.update(dt, subject(), raw.interact, vehicles.riding)); // talks hook
    // calendar hook: week 1's hub ticks every frame (its cuts, the help, the parts); it gets E
    // only when nothing above took it, and never while a beat plays. Its help clock waits while
    // anything above holds the input.
    const busy =
      (!cinematic && week1.update(dt, raw.interact && !held && !story.scripted(), held)) || held;
    // The shelf toast and badge would cover the lock-in and its Friday show; hold them.
    // Keep item cards clear of the dialogue and its clickable replies.
    shelf.setHeld(minigames.active || lockin.active || talks.active || story.scripted());
    // flat hook: E at the bed ends Sunday; it never mounts the scooter parked at the door.
    const used = !cinematic && !busy && raw.interact && !vehicles.riding && story.use();
    const nextWeek = missionProgress.done;
    // The phone game of the current Demo Day opens only at its venue in the world.
    const week = quests.venueWeek();
    const venue = week === null ? null : weeklyVenues[week];
    const distance = venue ? Math.hypot(subject().x - venue.x, subject().z - venue.z) : Infinity;
    const atMission = week !== null && distance <= 12 && !cinematic && !busy &&
      !story.scripted() && !vehicles.riding && !lifts?.prompt() && !vehicles.hud().prompt;
    const entrance = !cinematic && !busy && !story.scripted() && !vehicles.riding &&
      !story.usePrompt() && !vehicles.hud().prompt && !lifts?.prompt() && !outings.prompt &&
      !(atMission && distance < 2.5)
      // calendar hook: a room of week 1 opens on its day; `passed` alone is false during it.
      ? availableEntrance(roomDoors, subject(), nextWeek,
        (id) => story.state().objective === id || story.passed(id)) : null;
    offered = entrance; // calendar hook
    let enteredMission = false;
    if (entrance && !used && raw.interact) {
      enteredMission = hud.enterInterior(entrance);
    } else if (atMission && week !== null && !used && raw.interact) {
      missionProgress.track(week);
      enteredMission = hud.openMenu('missions');
      // Tracked only for a phone that really opened: anywhere else the app is the logbook.
      if (!enteredMission) missionProgress.track(null);
    }
    const state = cinematic || busy || used || enteredMission ? IDLE_INPUT : raw;
    vehicles.setKeysEnabled(!cinematic && !busy);
    rig.applyInput(state.lookX, state.lookY, state.zoom);
    const liftAvailable = !vehicles.riding && !cinematic && !busy && lifts?.prompt();
    const onLift = lifts?.update(dt, !!liftAvailable && state.interact);
    // flat hook: one press, one action. While a beat plays (the fob just caught, a scene) E
    // never mounts or leaves the scooter parked beside the player.
    // flow hook: nor while the taxi talk or its picker is open (busy idles the input too).
    const taxiOpen = taxi.active; // flow hook
    if (state.interact && !liftAvailable && !onLift && !story.scripted() && !taxiOpen) {
      vehicles.toggle();
    }
    const forward = rig.forward();
    const moveX = forward.x * state.moveY - forward.z * state.moveX;
    const moveZ = forward.z * state.moveY + forward.x * state.moveX;
    const length = Math.hypot(moveX, moveZ) || 1;
    if (dt > 0) {
      if (vehicles.riding) {
        vehicles.drive(dt, { throttle: state.moveY, steer: state.moveX, boost: state.sprint });
      } else if (!onLift) {
        player.update(dt, { x: moveX / length, z: moveZ / length, sprint: state.sprint });
      }
      physics.step(dt);
    }

    ctx.time.elapsed += dt;
    updateEnv();
    avatar.update(dt, { ...subjectState() });
    vehicles.update(dt, rig, state.lookX !== 0 || state.lookY !== 0);
    npcs.update(dt, subject());
    flx.update(dt); // flx600 hook
    if (flxAfterTable && !minigames.active) {
      sayFlx(flxAfterTable);
      flxAfterTable = null;
    }
    passersby?.update(dt);
    arrival.update(dt, subject());
    const cameraPhone = outings.active === 'photo' && !cinematic;
    // An outing mutes the story's guidance: no beacon, no route line, no leash line.
    const muted = outings.active !== null;
    const hideWaypoint = hudHidden || cameraPhone || muted;
    if (pendingStep !== null && !cinematic) pendingStep = stepTowards(pendingStep); // calendar hook
    story.update(dt, {
      ...subject(),
      riding: vehicles.riding,
      cinematic: cinematic !== null,
      muted,
      hideWaypoint,
      throttle: state.moveY, // flow hook
    });
    // flow hook: one goal at a time; the Bay channel chip and feed wait for the radio (Pablo).
    // quest hook: week gate. First Light opens in week 4; a save that played it keeps it.
    const meshWeek = questStore.week();
    // A new week leads with its own goal (Bench Day in week 5): First Light's guided run steps
    // back until the player picks it again (repair round 1).
    if (lastMeshWeek !== null && meshWeek !== lastMeshWeek) mesh.release();
    benchVisited ||= bench.started || bench.active;
    lastMeshWeek = meshWeek;
    meshHeld = firstLightHeld(story.passed('lock-in'), meshWeek, mesh.started);
    const hideChannel =
      !story.passed('play-match') || !gameOpen('firstLight', meshWeek, mesh.started);
    if (meshQuiet !== hideChannel) {
      meshQuiet = hideChannel;
      for (const node of hudContainer.querySelectorAll<HTMLElement>('.mesh-chip, .mesh-feed')) {
        node.style.display = hideChannel ? 'none' : '';
      }
    }
    const goal = story.objective();
    // Ride through the SEC gate. The story marker is deeper inside, beyond the house wall.
    const gate = goal?.id === 'go-to-cowork' ? coworkGate : null;
    // After a refused taxi call the route leads to the street first.
    const street = cinematic === null ? taxi.pickupGuide() : null; // flow hook
    const mover = subject();
    navigation.update(dt, {
      x: mover.x,
      y: mover.y,
      z: mover.z,
      heading: mover.heading,
      speed: mover.speed,
      riding: vehicles.riding,
      // No route while the intro stages the scooter: the first one is planned from the pose the
      // player gets at the handover, so the chip never opens with "Turn around".
      goal: street
        ? { id: 'taxi-pickup', label: TAXI_UI.streetLabel, x: street.x, z: street.z }
        : cinematic === null && goal && typeof goal.x === 'number' && typeof goal.z === 'number'
          ? { id: goal.id, label: goal.label, x: gate?.[0] ?? goal.x, z: gate?.[1] ?? goal.z }
          : null,
      // flow hook: no way on foot is drawn to a goal the taxi drives to (ObjectiveDef.taxi),
      // nor to one someone leads the way to (ObjectiveDef.guide 'beacon'); the beacon stays.
      visible:
        cinematic === null &&
        !story.scripted() &&
        !hideWaypoint &&
        (street !== null || (goal?.byTaxi !== true && goal?.guide !== 'beacon')),
      daylight: ctx.env.daylight,
    });
    if (!cinematic) {
      syncStory(dt); // flow hook
      updateGuard(dt, raw.lookX !== 0 || raw.lookY !== 0); // flow hook
    }
    mesh.update(dt, subject()); // mesh hook
    updateRadio(dt);
    const followed = subject();
    const shift = vehicles.viewOffset();
    rig.update(dt, { x: followed.x + shift.x, y: followed.y + shift.y, z: followed.z + shift.z });
    if (!cameraPhone && prePhotoHour!==undefined) {
      game.setTime(prePhotoHour);
      prePhotoHour=undefined;
    }
    if (cameraPhone) {
      const forward=rig.forward();
      camera.position.set(followed.x,followed.y+1.62,followed.z);
      camera.lookAt(followed.x+forward.x, camera.position.y-Math.tan(rig.pitch), followed.z+forward.z);
      camera.updateMatrixWorld();
    }
    if (cinematic?.camera) followCinematic(cinematic.camera);
    if (auto && integrated && cinematic?.camera && cinematic.render && post.enabled) {
      if (hasFilmPosition) {
        const distanceSq = camera.position.distanceToSquared(previousFilmPosition);
        const next = afterCinematicCut(autoState, distanceSq, autoConfig);
        if (next !== autoState) {
          autoState = next;
          applySceneScale();
        }
      }
      previousFilmPosition.copy(camera.position);
      hasFilmPosition = true;
    } else if (!cinematic?.camera || !auto) {
      hasFilmPosition = false;
    }
    updateFocus();
    river?.update(dt);
    streetDetails?.update(camera);
    for (const layer of layers) layer.update?.(dt, ctx);

    if (lateMaterials?.update()) lateMaterials = null;
    // After the phone view and the cinematic moved the camera: the tags use the frame's matrices.
    anchors.update(camera);
    if (!paused && (!cinematic || cinematic.render)) {
      // Programs still linking stall single frames; the scale waits until the scene is whole.
      const showAvatar=avatar.object.visible;
      if(cameraPhone) avatar.object.visible=false;
      post.render(dt);
      avatar.object.visible=showAvatar;
      // Film uploads and decoded video are not samples of riding performance.
      if (auto && !cinematic && post.enabled && !lateMaterials) {
        adaptQuality(rawDt * 1000);
      }
    }
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    const vehicleHud = vehicles.hud();
    hud.update({
      ...subject(),
      fps,
      seaLevel: data.meta.sea_level_m,
      vehicleKmh: vehicleHud.kmh,
      vehicleKind: vehicles.kick.riding ? 'kick' : 'scooter',
      // One prompt line: what E does here, then whom T talks to (nobody while a beat plays).
      // wallet hook: the swap overlay has its own keys; no world prompt under it.
      // flat hook: CATCH! and the sleep card show their own keys.
      prompt: wallet.active || flat.active ? null : joinHints( // flat hook
        // mesh hook: last, so it never takes the line from the scooter or the story.
        (story.scripted() ? null : outings.prompt ?? minigames.prompt()) ?? // flow hook
          annexPrompt(lockin.prompt(), questStore.state) ?? // quest hook: Demo Day words
          talks.prompt() ?? // talks hook
          (story.scripted() ? null : week1.prompt()) ?? // calendar hook
          bench.prompt() ?? // bench hook
          story.usePrompt() ?? // flat hook: "E: go to bed" before "E: ride"
          (scooterAtHand ? null : taxi.prompt()) ?? // flow hook: E rides the scooter at hand
          (!vehicles.riding ? lifts?.prompt() : null) ??
          // flat hook: no ride prompt in a beat, nor under the taxi talk (newcomer check 2).
          (story.scripted() || taxi.active ? null : vehicleHud.prompt) ?? // flow hook
          (entrance ? 'E: enter ' + entrance.name : null) ??
          (atMission ? LOGBOOK.venuePrompt : null) ?? // quest hook: Demo Day words
          story.prompt() ??
          (meshHeld ? null : mesh.prompt()), // flow hook
        story.talkHint(npcs.hint()),
      ),
      // The antenna game's guided run points the goal chip at its step first.
      // flat hook: while a beat plays the chip already shows the next step (never empty).
      // quest hook: one goal. After the story chain it names the current Demo Day.
      antennas: !meshHeld, // quest hook: week gate
      objective: withDay(
        (meshHeld ? null : mesh.objective()) ??
        // Bench Day leads the chip in its week until the player sat there (repair round 1).
        (street === null && !muted && story.passed('lock-in')
          ? benchChip(questStore.week(), benchVisited, BENCH_SPOT, subject())
          : null) ??
        quests.chip(routedObjective(), subject(), muted, street !== null) ??
        story.upcoming(),
      ),
      heading: rig.forward(),
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  ready = true;
  // The key hints count their seconds from now, not from the start of the loading.
  hud.setCompact(false);

  const cinematicHost: CinematicHost = {
    scene,
    camera,
    renderer,
    canvas,
    heightAt: ctx.heightAt,
    setCinematic(control: CinematicControl | null): void {
      cinematic = control;
      if (control) hud.closeMenu();
      hudContainer.style.visibility = control || hudHidden ? 'hidden' : '';
      showMarkers();
      if (control) return;
      camera.near = CONFIG.camera.nearM;
      camera.far = CONFIG.camera.farM;
      camera.updateProjectionMatrix();
    },
    placeRider(x: number, z: number, heading?: number): boolean {
      if (heading !== undefined) return vehicles.placeRider(x, z, heading);
      if (vehicles.riding) return vehicles.teleportRider(x, z);
      if (!player.teleport(x, z) || !vehicles.debug.teleportTo(x, z)) return false;
      return vehicles.debug.mount();
    },
    setTime: (hours) => game.setTime(hours),
    setView: (view) => rig.setView(view),
    setSaturation: (value) => post.setSaturation(value),
    data,
    handoverTarget: arrival.target,
    compile: (object) => compileObjectAsync(renderer, object, camera, post.enabled, scene),
    busy: () => rebuildsPending > 0,
  };

  const game: Game = {
    data,
    scooter: vehicles.debug,
    story,
    pingpong: minigames.debug,
    lockin: lockin.debug,
    mesh: mesh.debug, // mesh hook
    talks: talks.debug, // talks hook
    flx, // flx600 hook
    bench: bench.debug, // bench hook
    radio: radio?.debug ?? null,
    navigation,
    taxi: taxi.debug, // flow hook
    wallet: wallet.debug, // wallet hook
    quests: quests.debug,
    flat: flat.debug, // flat hook
    w1: week1.debug, // calendar hook
    chip: () => chipText, // calendar hook
    roomDoors: () => // calendar hook
      roomDoors.map((door) => ({ name: door.name, ids: door.ids, x: door.at.x, z: door.at.z })),
    entrance: () => offered, // calendar hook
    cinematicHost: () => cinematicHost,
    distanceStats,
    getState(): GameState {
      const { x, y, z, speed, onGround } = subjectState();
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
        render: {
          tier: ctx.quality,
          auto,
          renderScale: post.renderScale,
          pixelRatio: renderer.getPixelRatio(),
          gpu: gpu.gpu,
          gpuName: gpu.renderer,
          frameMs: auto ? autoState.frameMs : 0,
        },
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
      const target = placeArrival(grid, data.roads, placeGround, location, isBlocked);
      // At home the entrance is placed against the available facade in this world bake.
      const look = location.nr === 3 && story.door ? story.door : target.look;
      rig.setView({ yaw: viewYawAwayFrom(look, target) });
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
    menu: {
      open: (tab) => hud.openMenu(tab),
      close: () => hud.closeMenu(),
      state: () => ({ ...hud.menu }),
    },
    hideHud(hidden: boolean): void {
      hudHidden = hidden;
      if (hidden) hud.closeMenu();
      ctx.labelsHidden = hidden;
      hudContainer.style.visibility = hidden || cinematic ? 'hidden' : '';
    },
    setQuality(quality: Quality): Promise<void> {
      game.setAutoQuality(false);
      return applyQuality(quality);
    },
    setAutoQuality(on: boolean): void {
      if (on === auto) return;
      auto = on;
      tooSlow.clear();
      autoState = freshAutoState();
      applySceneScale();
    },
    prepareQuality,
    layerInfo(name: string): LayerInfo[] {
      const roots = layerRoots.get(name) ?? [];
      return roots.map((root) => ({ name: root.name, data: { ...root.userData } }));
    },
    npcs: () => npcs.list(),
    seats: createSeatsDebug(npcs), // seat hook
    avatar: () => avatar.info(),
    passersby: () => passersby?.list() ?? [],
    dispose(): void {
      running = false;
      dropPrepared();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextrestored', resize);
      for (const layer of layers) layer.dispose();
      layers = [];
      post.dispose();
      input.dispose();
      arrival.dispose();
      navigation.dispose();
      stopInbox();
      story.dispose();
      outings.finish();
      npcs.dispose();
      anchors.dispose();
      characterSounds.dispose();
      radio?.dispose();
      passersby?.dispose();
      minigames.dispose();
      lockin.dispose();
      talks.dispose(); // talks hook
      taxi.dispose(); // flow hook
      wallet.dispose(); // wallet hook
      flat.dispose(); // flat hook
      week1.dispose(); // calendar hook
      window.removeEventListener('keydown', onRespawnKey); // flow hook
      mesh.dispose(); // mesh hook
      bench.dispose(); // bench hook
      shelf.dispose();
      hud.dispose();
      vehicles.dispose();
      avatar.dispose();
      player.dispose();
      river?.dispose();
      streetDetails?.dispose();
      lifts?.dispose();
      doorPlaques.dispose();
      for (const art of [coast, forts]) art?.scene.traverse(node => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of [mesh.material].flat()) {
          (material as import('three').MeshStandardMaterial).map?.dispose();
          material.dispose();
        }
      });
      physics.dispose();
      textures.dispose();
      renderer.dispose();
    },
  };
  return game;
}
