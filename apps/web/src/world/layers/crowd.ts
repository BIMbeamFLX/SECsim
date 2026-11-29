import {
  type AnimationAction,
  AnimationMixer,
  BackSide,
  type Bone,
  Frustum,
  Group,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CONFIG, type Quality } from '../../config';
import { AVATAR } from '../../player/avatar/settings';
import { extendMaterial, insertAfter } from '../../render/shader';
import { toSeed } from '../../util/random';
import type { Layer, WorldContext } from '../context';
import type { WorldData } from '../format';
import { isOldTown, worldZones } from '../zones';
import {
  commitImpostors,
  createImpostorBatch,
  pushImpostor,
  type ImpostorBatch,
} from './crowd/impostor';
import { impostorColumn, loadCrowdLibrary, pickTints, type CrowdFigure } from './crowd/library';
import {
  cellKey,
  densityShare,
  indexPlan,
  pingpong,
  pingpongDirection,
  planCrowd,
  pointOnPath,
  type CrowdCells,
  type CrowdPlan,
  type SeatSpot,
} from './crowd/placement';
import { landmarkSeats } from './crowd/seats';
import { occupancyOf } from './vegetation/occupancy';

/** Crowd budget per tier; the triangle budget is CONFIG.quality[tier].layerTriangles.crowd. */
export const CROWD_SETTINGS: Record<
  Quality,
  {
    /** Figures loaded (index order of the crowd manifest). */
    figures: number;
    /** Factor on the walker densities of placement.ts. */
    density: number;
    /** Skinned (animated) people at most. */
    skinned: number;
    /** Skinned people stand within this camera distance, metres. */
    nearM: number;
    /** LOD0 within this distance, LOD1 beyond, metres. */
    lod0M: number;
    /** Far people as impostors up to this distance, metres. */
    farM: number;
    /** Impostor instances per figure. */
    capacity: number;
  }
> = {
  low: { figures: 8, density: 0.6, skinned: 12, nearM: 26, lod0M: 9, farM: 150, capacity: 400 },
  medium: { figures: 14, density: 0.85, skinned: 30, nearM: 34, lod0M: 14, farM: 200,
    capacity: 700 },
  high: { figures: 19, density: 1, skinned: 60, nearM: 44, lod0M: 20,
    farM: AVATAR.cullDistanceM * 0.9, capacity: 1000 },
};

/** Cell size of the range index, metres. */
const CELL_M = 64;
/** People within this distance of the player step aside, metres. */
const AVOID_M = 1.4;
/** Visibility of a person only flips (day/night share) when farther than this, metres. */
const SWITCH_HIDDEN_M = 70;
/** New skinned clones per frame at most (spreads the cost of cloning). */
const CLONES_PER_FRAME = 3;
/** Random size of people: scale range. */
const SCALE_RANGE: readonly [number, number] = [0.95, 1.05];

/** Circles where the crowd steps out, e.g. the route of a guided story shot. */
export interface CrowdHold {
  x: number;
  z: number;
  radiusM: number;
}
let holds: readonly CrowdHold[] = [];

/** Keep the crowd out of these circles until the next call (an empty list lifts it). */
export function setCrowdHold(zones: readonly CrowdHold[]): void {
  holds = zones;
}

/** Plans by world and tier density: survive setQuality. */
const PLANS = new WeakMap<WorldData, Map<string, { plan: CrowdPlan; cells: CrowdCells }>>();

const VERTEX_PARS = 'attribute float _region;\nuniform vec3 uSecTint[4];\nvarying vec3 vSecTint;';
const VERTEX_TINT =
  'vSecTint = uSecTint[int(clamp(floor(_region * 4.0 + 0.5), 0.0, 3.0))];';

/** Material of one skinned person: vertex colours times the tint of their region. */
function personMaterial(tints: Vector3[]): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  material.name = 'crowd-person';
  return extendMaterial(material, {
    key: 'sec-crowd-person',
    uniforms: { uSecTint: { value: tints } },
    edit(shader) {
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common', VERTEX_PARS),
        'begin_vertex',
        VERTEX_TINT,
      );
      shader.fragmentShader = insertAfter(
        insertAfter(shader.fragmentShader, 'common', 'varying vec3 vSecTint;'),
        'color_fragment',
        'diffuseColor.rgb *= vSecTint;',
      );
    },
  });
}

/** One animated person drawn up close. */
interface Slot {
  figure: number;
  root: Group;
  near: SkinnedMesh;
  far: SkinnedMesh;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  clip: string;
  tints: Vector3[];
  material: MeshStandardMaterial;
  owner: number;
}

/** A person of the plan resolved for this frame. */
interface Person {
  key: number;
  figure: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  distance: number;
  pose: 'walk' | 'idle' | 'sit' | 'wave';
  /** Walk cycle phase 0..1 (impostor column and clip time). */
  phase: number;
  rate: number;
  tint: number;
  scale: number;
}

/** Bones of a clone by name. */
function bonesByName(root: Object3D): Map<string, Bone> {
  const map = new Map<string, Bone>();
  root.traverse((child) => {
    if ((child as Bone).isBone) map.set(child.name, child as Bone);
  });
  return map;
}

function createSlot(figure: CrowdFigure, index: number): Slot {
  const root = cloneSkinned(figure.scene) as Group;
  root.name = `crowd-${figure.manifest.name}`;
  let near: SkinnedMesh | null = null;
  root.traverse((child) => {
    if (!near && (child as SkinnedMesh).isSkinnedMesh) near = child as SkinnedMesh;
  });
  if (!near) throw new Error('crowd clone without a skinned mesh');
  const nearMesh = near as SkinnedMesh;
  const bones = bonesByName(root);
  const skeleton = new Skeleton(
    figure.lod1.boneNames.map((name) => {
      const bone = bones.get(name);
      if (!bone) throw new Error(`crowd LOD1 joint ${name} missing in LOD0`);
      return bone;
    }),
    figure.lod1.boneInverses.map((m) => m.clone()),
  );
  const far = new SkinnedMesh(figure.lod1.mesh.geometry, nearMesh.material);
  far.name = `${root.name}-lod1`;
  nearMesh.parent?.add(far);
  far.bind(skeleton, figure.lod1.bindMatrix);
  const tints = [new Vector3(1, 1, 1), new Vector3(1, 1, 1), new Vector3(1, 1, 1),
    new Vector3(1, 1, 1)];
  const material = personMaterial(tints);
  for (const mesh of [nearMesh, far]) {
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Skinned bounds are those of the bind pose; the layer culls by distance itself.
    mesh.frustumCulled = false;
  }
  const mixer = new AnimationMixer(root);
  const actions = new Map<string, AnimationAction>();
  for (const [name, clip] of figure.clips) actions.set(name, mixer.clipAction(clip));
  root.visible = false;
  return { figure: index, root, near: nearMesh, far, mixer, actions, clip: '', tints, material,
    owner: -1 };
}

function seatsFromProps(scene: Object3D): SeatSpot[] {
  const props = scene.getObjectByName('props');
  const seats = props?.userData.seats as SeatSpot[] | undefined;
  return Array.isArray(seats) ? seats : [];
}

/**
 * Passers-by (crowd): people walking the pavements, footways and pedestrian streets, guests on
 * the cafe chairs and small groups at viewpoints and by the market. Up close they are skinned
 * figures with clips (LOD0, LOD1), farther out instanced impostors; fewer at night. They never
 * collide and keep clear of the place points and of setCrowdHold circles.
 */
export function createCrowdLayer(): Layer {
  let root: Group | null = null;
  let figures: CrowdFigure[] = [];
  let plan: CrowdPlan | null = null;
  let cells: CrowdCells | null = null;
  let batches: ImpostorBatch[] = [];
  let slots: Slot[] = [];
  let elapsed = 0;
  const hidden = new Set<number>();
  const owners = new Map<number, Slot>();
  const frustum = new Frustum();
  const projection = new Matrix4();
  const sphere = new Sphere();
  const scratch = new Float64Array(2);
  const ahead = new Float64Array(2);
  // Centre, unit tangent, and segment index returned by pointOnPath.
  const centre = new Float64Array(5);
  const people: Person[] = [];
  const tintCache = new Map<number, ReturnType<typeof pickTints>>();

  function tintsOf(person: Person): ReturnType<typeof pickTints> {
    const cacheKey = person.key;
    let tints = tintCache.get(cacheKey);
    if (!tints) {
      tints = pickTints(figures[person.figure].manifest, person.tint);
      if (tintCache.size > 4096) tintCache.clear();
      tintCache.set(cacheKey, tints);
    }
    return tints;
  }

  return {
    name: 'crowd',
    async init(ctx: WorldContext): Promise<void> {
      const settings = CROWD_SETTINGS[ctx.quality];
      figures = await loadCrowdLibrary({
        baseUrl: ctx.assetBaseUrl,
        quality: ctx.quality,
        anisotropy: ctx.settings.anisotropy,
        limit: settings.figures,
      });
      root = new Group();
      root.name = 'crowd';
      ctx.scene.add(root);
      if (figures.length === 0) return;
      // Include the shared skinned shader in scene warm-up before the first walker appears.
      const firstSlot = createSlot(figures[0], 0);
      firstSlot.near.customDepthMaterial = new MeshDepthMaterial({ side: BackSide });
      slots.push(firstSlot);
      root.add(firstSlot.root);
      const seats = [...seatsFromProps(ctx.scene), ...landmarkSeats(ctx.data.locations)];
      const planKey = `${settings.density}|${figures.length}|${seats.length}`;
      let byKey = PLANS.get(ctx.data);
      if (!byKey) {
        byKey = new Map();
        PLANS.set(ctx.data, byKey);
      }
      let cached = byKey.get(planKey);
      if (!cached) {
        const zones = worldZones(ctx.data.meta.origin);
        const planned = planCrowd({
          grid: ctx.grid,
          roads: ctx.data.roads,
          pois: ctx.data.features.pois,
          locations: ctx.data.locations,
          occupancy: occupancyOf(ctx.data),
          seats,
          figures: figures.map((f) => ({
            canSit: Boolean(f.manifest.clips.sit && f.manifest.seat),
            canWave: Boolean(f.manifest.clips.wave),
          })),
          density: settings.density,
          seed: toSeed(`${CONFIG.world.seed}:crowd`),
          busy: (x, z) => isOldTown(zones, x, z, ctx.heightAt(x, z)),
        });
        cached = { plan: planned, cells: indexPlan(planned, CELL_M) };
        byKey.set(planKey, cached);
      }
      plan = cached.plan;
      cells = cached.cells;
      batches = figures.map((figure) => {
        const batch = createImpostorBatch(
          figure.manifest.name,
          figure.atlas,
          figure.manifest.impostor,
          settings.capacity,
        );
        root?.add(batch.mesh);
        return batch;
      });
      root.userData.counts = {
        walkers: plan.walkers.length,
        sitters: plan.sitters.length,
        standers: plan.standers.length,
        figures: figures.length,
      };
    },
    update(dt: number, ctx: WorldContext): void {
      if (!root || !plan || !cells || figures.length === 0) return;
      const settings = CROWD_SETTINGS[ctx.quality];
      elapsed += Math.min(dt, CONFIG.render.maxFrameDtS);
      const camera = ctx.camera.position;
      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const share = densityShare(ctx.env.daylight);
      const player = ctx.focus;
      const farM = settings.farM;
      people.length = 0;

      const consider = (person: Person, keep: number): void => {
        const dx = person.x - camera.x;
        const dz = person.z - camera.z;
        person.distance = Math.hypot(dx, dz, person.y - camera.y);
        if (person.distance > farM) return;
        for (const hold of holds) {
          if ((person.x - hold.x) ** 2 + (person.z - hold.z) ** 2 < hold.radiusM ** 2) return;
        }
        sphere.center.set(person.x, person.y + 0.9, person.z);
        sphere.radius = 1.2;
        const inView = frustum.intersectsSphere(sphere);
        const out = keep >= share;
        if (out !== hidden.has(person.key) && (!inView || person.distance > SWITCH_HIDDEN_M)) {
          if (out) hidden.add(person.key);
          else hidden.delete(person.key);
        }
        if (hidden.has(person.key) || !inView) return;
        people.push(person);
      };

      const minCx = Math.floor((camera.x - farM) / CELL_M);
      const maxCx = Math.floor((camera.x + farM) / CELL_M);
      const minCz = Math.floor((camera.z - farM) / CELL_M);
      const maxCz = Math.floor((camera.z + farM) / CELL_M);
      const seenWalkers = new Set<number>();
      const walkerBase = 0;
      const sitterBase = plan.walkers.length;
      const standerBase = sitterBase + plan.sitters.length;
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        for (let cz = minCz; cz <= maxCz; cz += 1) {
          const key = cellKey(cx, cz);
          for (const i of cells.walkers.get(key) ?? []) {
            if (seenWalkers.has(i)) continue;
            seenWalkers.add(i);
            const walker = plan.walkers[i];
            if (walker.figure < 0) continue;
            const path = plan.paths[walker.path];
            const travelled = walker.s0 + walker.speedMps * elapsed;
            const s = pingpong(travelled, path.length);
            pointOnPath(path, s, centre);
            const cx = centre[0] - camera.x;
            const cz = centre[1] - camera.z;
            const reach = farM + Math.abs(walker.lane) + AVOID_M;
            if (cx * cx + cz * cz > reach * reach) continue;
            const dir = pingpongDirection(travelled, path.length);
            let fx = centre[2] * dir;
            let fz = centre[3] * dir;
            const segment = centre[4];
            // The smoothed heading equals the segment tangent until a corner enters the span.
            if (s - 0.8 < path.along[segment] || s + 0.8 > path.along[segment + 1]) {
              pointOnPath(path, s - 0.8, scratch);
              pointOnPath(path, s + 0.8, ahead);
              fx = (ahead[0] - scratch[0]) * dir;
              fz = (ahead[1] - scratch[1]) * dir;
              const length = Math.hypot(fx, fz) || 1;
              fx /= length;
              fz /= length;
            }
            let x = centre[0] - fz * walker.lane;
            let z = centre[1] + fx * walker.lane;
            const px = x - player.x;
            const pz = z - player.z;
            const near = Math.hypot(px, pz);
            if (near < AVOID_M) {
              // Step aside, away from the player, across the walking direction.
              const side = px * -fz + pz * fx >= 0 ? 1 : -1;
              x += -fz * side * (AVOID_M - near);
              z += fx * side * (AVOID_M - near);
            }
            const manifest = figures[walker.figure].manifest;
            const stride = manifest.walk_speed_mps * manifest.clips.walk.seconds;
            consider(
              {
                key: walkerBase + i,
                figure: walker.figure,
                x,
                y: ctx.heightAt(x, z) + 0.02,
                z,
                yaw: Math.atan2(fx, fz),
                distance: 0,
                pose: 'walk',
                phase: (travelled / stride) % 1,
                rate: walker.speedMps / manifest.walk_speed_mps,
                tint: walker.tint,
                scale: SCALE_RANGE[0] + walker.keep * (SCALE_RANGE[1] - SCALE_RANGE[0]),
              },
              walker.keep,
            );
          }
          for (const i of cells.sitters.get(key) ?? []) {
            const sitter = plan.sitters[i];
            const seat = figures[sitter.figure].manifest.seat;
            if (!seat) continue;
            const [px, , pz] = seat.point;
            const c = Math.cos(sitter.yaw);
            const s = Math.sin(sitter.yaw);
            const x = sitter.x - (px * c + pz * s);
            const z = sitter.z - (-px * s + pz * c);
            consider(
              { key: sitterBase + i, figure: sitter.figure, x, y: ctx.heightAt(x, z), z,
                yaw: sitter.yaw, distance: 0, pose: 'sit', phase: sitter.keep, rate: 1,
                tint: sitter.tint, scale: 1 },
              sitter.keep,
            );
          }
          for (const i of cells.standers.get(key) ?? []) {
            const stander = plan.standers[i];
            consider(
              { key: standerBase + i, figure: stander.figure, x: stander.x,
                y: ctx.heightAt(stander.x, stander.z), z: stander.z, yaw: stander.yaw,
                distance: 0, pose: stander.wave ? 'wave' : 'idle', phase: stander.keep,
                rate: 1, tint: stander.tint, scale: 0.97 + stander.keep * 0.06 },
              stander.keep,
            );
          }
        }
      }
      people.sort((a, b) => a.distance - b.distance);

      // Skinned people first, nearest first, inside the triangle budget.
      const budget = ctx.settings.layerTriangles.crowd;
      let used = 0;
      let cloned = 0;
      const taken = new Set<Slot>();
      const skinnedKeys = new Set<number>();
      const reserve = people.length * 2;
      for (const person of people) {
        if (person.distance > settings.nearM || taken.size >= settings.skinned) break;
        const manifest = figures[person.figure].manifest;
        const wantNear = person.distance < settings.lod0M;
        const cost = wantNear ? manifest.triangles.lod0 : manifest.triangles.lod1;
        const cheap = manifest.triangles.lod1;
        let near = wantNear;
        if (used + cost + reserve > budget) {
          if (used + cheap + reserve > budget) break;
          near = false;
        }
        let slot = owners.get(person.key);
        if (!slot || slot.figure !== person.figure) {
          slot = slots.find((s) => s.owner < 0 && s.figure === person.figure && !taken.has(s));
          if (!slot) {
            if (cloned >= CLONES_PER_FRAME) continue;
            slot = createSlot(figures[person.figure], person.figure);
            slots.push(slot);
            cloned += 1;
          }
          if (slot.owner >= 0) owners.delete(slot.owner);
          if (!slot.root.parent) root.add(slot.root);
          slot.owner = person.key;
          owners.set(person.key, slot);
          const tints = tintsOf(person);
          slot.tints[1].fromArray(tints.top);
          slot.tints[2].fromArray(tints.bottom);
          slot.tints[3].fromArray(tints.skin);
          slot.clip = '';
        }
        taken.add(slot);
        skinnedKeys.add(person.key);
        used += near ? manifest.triangles.lod0 : manifest.triangles.lod1;
        const clip = slot.actions.has(person.pose) ? person.pose : 'idle';
        if (slot.clip !== clip) {
          slot.mixer.stopAllAction();
          const action = slot.actions.get(clip);
          if (action) {
            action.reset().play();
            action.time = person.phase * action.getClip().duration;
          }
          slot.clip = clip;
        }
        const action = slot.actions.get(clip);
        if (action) action.timeScale = clip === 'walk' ? person.rate : 1;
        slot.root.visible = true;
        slot.near.visible = near;
        slot.far.visible = !near;
        slot.root.position.set(person.x, person.y, person.z);
        slot.root.rotation.y = person.yaw;
        slot.root.scale.setScalar(person.scale);
        slot.mixer.update(dt);
      }
      for (const slot of slots) {
        if (taken.has(slot)) continue;
        slot.root.visible = false;
        if (slot.owner >= 0) {
          owners.delete(slot.owner);
          slot.root.removeFromParent();
        }
        slot.owner = -1;
      }

      // Everyone else as an impostor.
      for (const batch of batches) batch.count = 0;
      for (const person of people) {
        if (skinnedKeys.has(person.key)) continue;
        const figure = figures[person.figure];
        const pose = person.pose === 'wave' ? 'idle' : person.pose;
        const column = impostorColumn(figure.manifest.impostor, pose, person.phase);
        pushImpostor(batches[person.figure], person.x, person.y, person.z, person.yaw, column,
          person.scale, tintsOf(person));
      }
      for (const batch of batches) commitImpostors(batch);
      root.userData.visible = { skinned: taken.size, impostors: people.length - taken.size,
        triangles: used + (people.length - taken.size) * 2 };
    },
    dispose(): void {
      for (const slot of slots) {
        slot.mixer.stopAllAction();
        slot.material.dispose();
        slot.near.customDepthMaterial?.dispose();
        slot.root.removeFromParent();
      }
      for (const batch of batches) batch.dispose();
      for (const figure of figures) figure.dispose();
      root?.removeFromParent();
      root = null;
      slots = [];
      batches = [];
      figures = [];
      plan = null;
      cells = null;
      owners.clear();
      hidden.clear();
      tintCache.clear();
    },
  };
}
