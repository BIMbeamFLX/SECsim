import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Frustum,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type IUniform,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG, type Quality } from '../../config';
import type { PhysicsWorld } from '../../physics/world';
import { NOISE_GLSL } from '../../render/noise.glsl';
import { passengerWakeFor } from './sea/passengerWake';
import { extendMaterial, insertAfter } from '../../render/shader';
import type { TextureSet } from '../../render/textures';
import type { Rng } from '../../util/random';
import { ChunkGroup, groupByChunk } from '../chunks';
import type { Layer, WorldContext } from '../context';
import type { Vec2 } from '../format';
import {
  buildCrownPaving,
  buildFoamSkirt,
  buildPierMeshes,
  buildPierSolid,
  createPierIndex,
  lineLength,
  PIER,
  type PierArrays,
  type PierIndex,
  type PierInput,
  type PierMaterial,
  type PierPlan,
  type PierSolid,
  pierSurfaceHeight,
  planPiers,
  quaySiteOf,
} from '../mesh/piers';
import { type ApronStrip, buildApronMesh, planAprons } from '../mesh/apron';
import { buildQuayMeshes, buildQuays, type QuaySolid, splitQuaySolid } from '../mesh/quay';
import { planArmour } from './harbour/armour';
import { placeBoats } from './harbour/berths';
import {
  BOAT_TYPES,
  type BoatPlacement,
  buildBoatModel,
  createBoatInstances,
  createBoatMaterial,
} from './harbour/boats';
import { pickYachts, YACHT_SHARE } from './harbour/coast';
import {
  type ArmourMesh,
  COAST_KIT_SETS,
  type CoastKit,
  createCoastKit,
} from './harbour/coastKit';
import { BOAT_PROPS, BoatFleet, extendBoatMaterial } from './harbour/fleet';
import { passengerTraffic } from './harbour/passengers';
import { addMolheFenders } from './harbour/fenders';
import { ModelBuilder, rgb } from './harbour/model';
import { createShipAccess } from './harbour/boarding';
import { createFlag, disposeFlag } from './harbour/flag';
import { loadKit } from './harbour/kit';
import {
  BERTH_SEARCHES,
  berthDiscs,
  createRealShip,
  createShip,
  disposeShip,
  findAnchorage,
  findQuayBerth,
  PROCEDURAL_SHIP_SHAPE,
  SHIP,
  type ShipBerth,
  shipFlagAnchor,
  shipHullPoints,
} from './harbour/ship';
import { loadPropFolder, loadPropAssets, type PropAsset, type PropName } from './props/library';
import { loadFeatureExtras } from './sea/extras';
import { buildShelter, SHELTER, shelterAt } from './sea/shelter';
import {
  FLOAT_WAVE_COUNT,
  swellAtDepth,
  waveHeightAt,
  waveSlopeAt,
  wavesGlsl,
} from './sea/waves';

/** Amount of harbour furniture per quality tier. */
const DETAIL: Record<
  Quality,
  { boats: number; rocks: number; tetrapods: number; posts: boolean; aprons: boolean }
> = {
  low: { boats: 60, rocks: 250, tetrapods: 0, posts: false, aprons: false },
  medium: { boats: 190, rocks: 700, tetrapods: 240, posts: true, aprons: true },
  high: { boats: 320, rocks: 1800, tetrapods: 700, posts: true, aprons: true },
};

/** Single boulders and armour units hide beyond this; the rubble mound stays, metres. */
const ARMOUR_FAR_M = 500;

/** Location number of "Funchal Harbour and Marina", where the ship lies. */
const HARBOUR_LOCATION_NR = 4;

/** Distances of the real models: detailed boats and the detailed ship, metres. */
export const REAL_DETAIL: Record<
  Quality,
  { boatNearM: number; fineBoats: number; shipNearM: number }
> = {
  low: { boatNearM: 16, fineBoats: 3, shipNearM: 15 },
  medium: { boatNearM: 26, fineBoats: 4, shipNearM: 110 },
  high: { boatNearM: 50, fineBoats: 16, shipNearM: 240 },
};

/** Share of the swell that moves the ship: less alongside a quay than at anchor. */
const SHIP_SWELL_GAIN = { berthed: 0.22, anchored: 0.45 } as const;

/** Prop sets the harbour draws when they are present. */
const HARBOUR_PROPS = Object.values(BOAT_PROPS);

function geometryFromPier(arrays: PierArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(arrays.uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(arrays.colors, 3));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function surfaceMaterial(set: TextureSet, colour: number, flat = false): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    aoMap: set.aoMap,
    color: colour,
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    flatShading: flat,
  });
}

/** Cast slabs along the marina, with joints that fade below a pixel at long range. */
function quayPaving(set: TextureSet, basalt: TextureSet): MeshStandardMaterial {
  return extendMaterial(surfaceMaterial(set, 0xcad1ee), {
    key: 'quay-paving-bank',
    uniforms: { uBankRock: { value: basalt.map }, uRockTileM: { value: basalt.repeatMeters } },
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'common',
        'varying vec3 vQuayMetres; varying vec3 vQuayNormal;');
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', `
        vQuayMetres = position;
        vQuayNormal = normal;
      `);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common',
        'varying vec3 vQuayMetres; varying vec3 vQuayNormal; uniform sampler2D uBankRock; uniform float uRockTileM;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
        vec2 vSlab = mat2(0.95, -0.31, 0.31, 0.95) * vQuayMetres.xz / vec2(4.2, 2.8);
        vec2 span = max(fwidth(vSlab), vec2(0.0001));
        vec2 cell = floor(vSlab);
        vec2 edge = 0.5 - abs(fract(vSlab) - 0.5);
        vec2 joint = (1.0 - smoothstep(vec2(0.0), span + 0.006, edge))
          * min(vec2(1.0), 0.010 / span);
        float tone = fract(dot(cell, vec2(0.413, 0.655)));
        float readable = 1.0 - smoothstep(0.08, 0.40, max(span.x, span.y));
        diffuseColor.rgb *= 1.0 + readable * (0.13 * (tone - 0.5)
          - 0.50 * max(joint.x, joint.y));
        vec3 bankNormal = normalize(vQuayNormal);
        float up = abs(bankNormal.y);
        float bank = smoothstep(0.06, 0.22, up) * (1.0 - smoothstep(0.82, 0.97, up));
        vec2 rockUV = vQuayMetres.xz / uRockTileM;
        vec2 rockDx = dFdx(rockUV), rockDy = dFdy(rockUV);
        vec2 aa = max(fwidth(vQuayMetres.xz / 0.95), vec2(0.001));
        float wy = max(fwidth(vQuayMetres.y / 0.48), 0.001);
        if (bank > 0.0) {
          vec3 rock = textureGrad(uBankRock, rockUV, rockDx, rockDy).rgb;
          mat2 turn = mat2(0.65, -0.41, 0.41, 0.65);
          vec3 crossing = textureGrad(uBankRock, turn * rockUV, turn * rockDx, turn * rockDy).rgb;
          float band = sin(dot(vQuayMetres.xz, vec2(0.19, 0.37)) + 0.8 * vQuayMetres.y);
          rock = mix(rock, crossing, smoothstep(-0.75, 0.75, band));
          float dry = smoothstep(0.3, 1.6, vQuayMetres.y);
          // Steep retaining banks have staggered beds of dressed basalt. Project vertically
          // so horizontal water-side views retain the stone courses up the slope.
          float row = vQuayMetres.y / 0.48;
          vec2 along = vQuayMetres.xz / 0.95 + 0.5 * mod(floor(row), 2.0);
          vec2 ends = 0.5 - abs(fract(along) - 0.5);
          vec2 seams = (1.0 - smoothstep(vec2(0.0), aa + 0.028, ends)) * min(vec2(1.0), 0.045 / aa);
          float bed = (1.0 - smoothstep(0.0, wy + 0.035, 0.5 - abs(fract(row) - 0.5))) * min(1.0, 0.06 / wy);
          float axis = smoothstep(0.40, 0.75, abs(bankNormal.x));
          float vertical = mix(seams.x, seams.y, axis);
          vec2 blockTone = fract(floor(along) * 0.618 + floor(row) * 0.382);
          float dressed = 1.0 - smoothstep(0.55, 0.83, up);
          vec3 basaltColour = (rock * 0.78 + vec3(0.035, 0.038, 0.042)) * mix(0.58, 1.0, dry);
          float blocks = (mix(blockTone.x, blockTone.y, axis) - 0.5)
            * (1.0 - smoothstep(0.12, 0.45, max(wy, max(aa.x, aa.y))));
          basaltColour *= 1.0 + (0.45 * blocks - 0.55 * max(bed, vertical)) * dressed;
          diffuseColor.rgb = mix(diffuseColor.rgb, basaltColour, bank);
        }
      `);
    },
  });
}

function ringCentre(ring: readonly Vec2[]): { x: number; z: number } {
  let x = 0;
  let z = 0;
  for (const point of ring) {
    x += point[0];
    z += point[1];
  }
  return { x: x / ring.length, z: z / ring.length };
}

/** Foam lapping at walls and pontoons: a strip that rides the swell and fades outwards. */
function foamMaterial(time: IUniform<number>, light: IUniform<number>): ShaderMaterial {
  const uniforms = UniformsUtils.merge([UniformsLib.fog]);
  uniforms.uSecTime = time;
  uniforms.uLight = light;
  return new ShaderMaterial({
    name: 'pier-foam',
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uSecTime;
attribute float fade;
attribute float swell;
varying float vFade;
varying float vSwell;
varying vec2 vPlace;
${wavesGlsl()}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.xyz += secWaveDisplace(world.xz, uSecTime, 0.0) * swell;
  vFade = fade;
  vSwell = swell;
  vPlace = world.xz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uSecTime;
uniform float uLight;
varying float vFade;
varying float vSwell;
varying vec2 vPlace;
${NOISE_GLSL}
void main() {
  float near = 1.0 - vFade;
  float breath = 0.5 + 0.5 * sin(uSecTime * 0.9 + secNoise2(vPlace * 0.1) * 6.2832);
  float cells = secNoise2(vPlace * 1.5 + uSecTime * 0.25) * 0.6
    + secNoise2(vPlace * 4.3 - uSecTime * 0.4) * 0.4;
  float reach = near * (0.55 + 0.45 * breath);
  float foam = smoothstep(0.8 - reach * 0.75, 1.0 - reach * 0.6, cells + reach * 0.3);
  float calm = smoothstep(0.02, 0.35, vSwell);
  gl_FragColor = vec4(vec3(0.9, 0.94, 0.95) * uLight, foam * near * 0.85 * calm);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

/** Four-legged concrete armour unit, about 2.4 m across. */
function tetrapodGeometry(): BufferGeometry {
  const legs: BufferGeometry[] = [];
  const directions = [
    new Vector3(0, 1, 0),
    new Vector3(0.9428, -0.3333, 0),
    new Vector3(-0.4714, -0.3333, 0.8165),
    new Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const up = new Vector3(0, 1, 0);
  for (const direction of directions) {
    const leg = new CylinderGeometry(0.24, 0.44, 1.3, 5, 1, true);
    leg.translate(0, 0.6, 0);
    leg.applyQuaternion(new Quaternion().setFromUnitVectors(up, direction));
    legs.push(leg);
  }
  const merged = mergeGeometries(legs);
  for (const leg of legs) leg.dispose();
  return merged;
}

/** Angular boulder with unit radius. */
function boulderGeometry(rng: Rng): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0);
  const position = geometry.getAttribute('position');
  const moved = new Map<string, number>();
  for (let i = 0; i < position.count; i += 1) {
    const key = `${position.getX(i).toFixed(3)}:${position.getY(i).toFixed(3)}:${position
      .getZ(i)
      .toFixed(3)}`;
    let factor = moved.get(key);
    if (factor === undefined) {
      factor = rng.range(0.72, 1.18);
      moved.set(key, factor);
    }
    position.setXYZ(
      i,
      position.getX(i) * factor,
      position.getY(i) * factor * 0.8,
      position.getZ(i) * factor,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Pier plans and the solids built from them. They depend on the world data only, so they are
 * planned once per world and survive setQuality (planning took 0.5 to 0.9 s per switch).
 */
interface PlannedHarbour {
  plans: PierPlan[];
  solids: PierSolid[];
  index: PierIndex;
  /** Coarse solids of rubble pieces for the far level, by plan. */
  far: Map<PierPlan, PierSolid>;
  aprons: ApronStrip[] | null;
  /** Quays with and without the armour aprons. */
  quays: Map<boolean, QuaySolid>;
}

const HARBOURS = new WeakMap<object, PlannedHarbour>();

async function plannedHarbour(ctx: WorldContext): Promise<PlannedHarbour> {
  const cached = HARBOURS.get(ctx.data);
  if (cached) return cached;
  const extras = await loadFeatureExtras(ctx.data);
  const known = HARBOURS.get(ctx.data);
  if (known) return known;
  const piers: PierInput[] = ctx.data.features.piers.map((pier, i) => ({
    ...pier,
    kind: (pier as PierInput).kind ?? extras.pierKinds[i],
  }));
  const plans = planPiers(piers, ctx.grid);
  const planned: PlannedHarbour = {
    plans,
    solids: plans.map((plan) => buildPierSolid(plan, ctx.heightAt, ctx.grid)),
    index: createPierIndex(plans, ctx.heightAt),
    far: new Map(),
    aprons: null,
    quays: new Map(),
  };
  HARBOURS.set(ctx.data, planned);
  return planned;
}

/** Coarse solid of a rubble piece for the far level; other pieces keep their near solid. */
function farSolid(ctx: WorldContext, planned: PlannedHarbour, solid: PierSolid): PierSolid {
  if (solid.plan.kind !== 'breakwater' && solid.plan.kind !== 'groyne') return solid;
  let far = planned.far.get(solid.plan);
  if (!far) {
    far = buildPierSolid(solid.plan, ctx.heightAt, ctx.grid, true);
    planned.far.set(solid.plan, far);
  }
  return far;
}

/** Harbour: quays, jetties, pontoons, breakwaters, moored boats and the three-master. */
export function createHarbourLayer(): Layer {
  let root: Group | null = null;
  let chunks: ChunkGroup | null = null;
  let ship: Group | null = null;
  /** Hull collider of the ship and the physics world it lives in. */
  let hull: { collider: RAPIER.Collider; physics: PhysicsWorld } | null = null;
  let shipSwell = 1;
  let shipYaw = 0;
  let passengers: ReturnType<typeof passengerTraffic> | null = null;
  let boarding: ReturnType<typeof createShipAccess> = null;
  let shipGain: number = SHIP_SWELL_GAIN.anchored;
  let flag: Mesh | null = null;
  let fleets: BoatFleet[] = [];
  let assets = new Map<PropName, PropAsset>();
  /** Models of the harbour and coast kit (harbour/coastKit.ts), or null before init. */
  let coast: CoastKit | null = null;
  /** Armour stand-ins with their pieces; the kit draws them from its models when loaded. */
  const armourMeshes: ArmourMesh[] = [];
  let quaySolid: ReturnType<typeof buildQuays> | null = null;
  const flagSpeed: IUniform<number> = { value: 6 };
  const time: IUniform<number> = { value: 0 };
  const foamLight: IUniform<number> = { value: 1 };
  const frustum = new Frustum();
  const projection = new Matrix4();

  /**
   * Jetties, decks, pontoons and rubble, one piece per chunk. Beyond the near range a piece
   * draws its rubble on a coarser grid and leaves out the kerbs.
   */
  function addStructures(
    ctx: WorldContext,
    group: ChunkGroup,
    planned: PlannedHarbour,
    materials: Record<PierMaterial, Material>,
  ): void {
    const solids = planned.solids;
    const tiles = {
      concrete: ctx.textures.get('concrete').repeatMeters,
      wall: ctx.textures.get('concrete').repeatMeters,
      wood: ctx.textures.get('wood').repeatMeters,
      rock: ctx.textures.get('basalt_rock').repeatMeters * 2,
    };
    const buckets = groupByChunk(solids, (solid) => ringCentre(solid.plan.ring));
    for (const bucket of buckets) {
      const far = bucket.items.map((solid) => farSolid(ctx, planned, solid));
      const levels = [
        buildPierMeshes(bucket.items, ctx.heightAt, tiles),
        buildPierMeshes(far, ctx.heightAt, tiles, false),
      ].map((meshes, level) => {
        const holder = new Group();
        for (const name of Object.keys(meshes) as PierMaterial[]) {
          const arrays = meshes[name];
          if (!arrays) continue;
          const mesh = new Mesh(geometryFromPier(arrays), materials[name]);
          mesh.name = level === 0 ? `piers-${name}` : `piers-${name}-far`;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          holder.add(mesh);
        }
        return holder;
      });
      group.add(`piers:${bucket.key}`, [
        { object: levels[0], maxDistance: ctx.settings.lod.nearM },
        { object: levels[1], maxDistance: Infinity },
      ]);
    }
  }

  /**
   * Quay walls where the town meets the water: a masonry face on the waterline and a paved
   * cap over the slope behind it, the same surfaces the physics world collides with. One piece
   * per chunk, culled on its own; beyond the near range the faces lose coping and wet band.
   * Without aprons (low tier) the quays stay along the breakwaters too.
   */
  function addQuays(
    ctx: WorldContext,
    group: ChunkGroup,
    planned: PlannedHarbour,
    capMaterial: Material,
    wallMaterial: Material,
    aprons: boolean,
  ): void {
    let solid = planned.quays.get(aprons);
    if (!solid) {
      solid = buildQuays(quaySiteOf(planned.plans, ctx.grid, aprons));
      planned.quays.set(aprons, solid);
    }
    quaySolid = solid;
    const tiles = {
      cap: ctx.textures.get('concrete').repeatMeters,
      wall: ctx.textures.get('cobble_basalt').repeatMeters,
    };
    const seaY = ctx.data.meta.sea_level_m;
    for (const piece of splitQuaySolid(solid, CONFIG.world.chunkSizeM)) {
      const levels = [false, true].map((simple) => {
        const meshes = buildQuayMeshes(piece.solid, seaY, tiles, simple);
        const holder = new Group();
        for (const [name, arrays, material] of [
          ['quay-cap', meshes.cap, capMaterial],
          ['quay-wall', meshes.wall, wallMaterial],
        ] as const) {
          if (arrays.indices.length === 0) continue;
          const mesh = new Mesh(geometryFromPier(arrays), material);
          mesh.name = simple ? `${name}-far` : name;
          mesh.castShadow = name === 'quay-wall';
          mesh.receiveShadow = true;
          holder.add(mesh);
        }
        return holder;
      });
      group.add(`quay:${piece.key}`, [
        { object: levels[0], maxDistance: ctx.settings.lod.nearM },
        { object: levels[1], maxDistance: ctx.settings.lod.farM },
      ]);
    }
  }

  /**
   * Armour aprons: the rubble slope from each breakwater down into the sea, one mesh per
   * chunk, drawn as far as the quays. Render only; the shore lock keeps people off it.
   */
  function addAprons(
    ctx: WorldContext,
    group: ChunkGroup,
    strips: readonly ApronStrip[],
    material: Material,
  ): void {
    const tile = ctx.textures.get('basalt_rock').repeatMeters * 2;
    const buckets = groupByChunk(strips, (strip) => {
      const middle = strip.columns[strip.columns.length >> 1];
      return { x: middle.x, z: middle.z };
    });
    for (const bucket of buckets) {
      const arrays = buildApronMesh(bucket.items, tile);
      if (arrays.indices.length === 0) continue;
      const mesh = new Mesh(geometryFromPier(arrays), material);
      mesh.name = 'armour-apron';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(`apron:${bucket.key}`, mesh, { maxDistance: ctx.settings.lod.farM });
    }
  }

  function addArmour(
    ctx: WorldContext,
    group: ChunkGroup,
    plans: readonly PierPlan[],
    aprons: readonly ApronStrip[],
    rockMaterial: Material,
    concreteMaterial: Material,
  ): void {
    const detail = DETAIL[ctx.quality];
    const rng = ctx.rng('harbour:armour');
    const boulder = boulderGeometry(rng.fork('boulder'));
    const tetrapod = tetrapodGeometry();
    const sets = planArmour(plans, ctx.grid, ctx.heightAt, detail, rng, aprons);
    const matrix = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    const axis = new Vector3();
    const tint = new Color();
    const far = Math.min(ctx.settings.lod.midM * 1.4, ARMOUR_FAR_M);
    const used = new Set<BufferGeometry>();
    for (const set of sets) {
      const geometry = set.unit ? tetrapod : boulder;
      const mesh = new InstancedMesh(
        geometry,
        set.unit ? concreteMaterial : rockMaterial,
        set.pieces.length,
      );
      set.pieces.forEach((piece, i) => {
        position.set(piece.x, piece.y, piece.z);
        rotation.setFromAxisAngle(axis.set(...piece.axis).normalize(), piece.angle);
        scale.set(...piece.scale);
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
        mesh.setColorAt(i, tint.setScalar(piece.shade));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      used.add(geometry);
      group.add(`armour:${set.planId}:${set.unit ? 'unit' : 'rock'}`, mesh, { maxDistance: far });
      armourMeshes.push({ set, mesh });
    }
    for (const geometry of [boulder, tetrapod]) if (!used.has(geometry)) geometry.dispose();
  }

  function addPosts(
    ctx: WorldContext,
    group: ChunkGroup,
    plans: readonly PierPlan[],
    index: PierIndex,
  ): void {
    if (!DETAIL[ctx.quality].posts) return;
    const bollards: Vector3[] = [];
    const piles: Vector3[] = [];
    for (const plan of plans) {
      if (plan.kind === 'deck' || plan.kind === 'jetty') {
        let carried = 9;
        for (let i = 0; i < plan.ring.length; i += 1) {
          const [ax, az] = plan.ring[i];
          const [bx, bz] = plan.ring[(i + 1) % plan.ring.length];
          const length = Math.hypot(bx - ax, bz - az);
          if (length < 1e-3) continue;
          const dx = (bx - ax) / length;
          const dz = (bz - az) / length;
          for (let s = 18 - carried; s < length; s += 18) {
            const px = ax + dx * s;
            const pz = az + dz * s;
            for (const side of [-1, 1]) {
              const qx = px - dz * side * 0.85;
              const qz = pz + dx * side * 0.85;
              if (index.planAt(qx, qz) !== plan) continue;
              const top = pierSurfaceHeight(plan, ctx.heightAt, qx, qz);
              if (ctx.heightAt(px + dz * side * 0.5, pz - dx * side * 0.5) > top - 0.8) continue;
              bollards.push(new Vector3(qx, top, qz));
              break;
            }
          }
          carried = (carried + length) % 18;
        }
      } else if (plan.kind === 'pontoon' && plan.line && plan.widthM) {
        if (lineLength(plan.line) < PIER.fingerMaxLengthM) continue;
        let side = 1;
        for (let i = 1; i < plan.line.length; i += 1) {
          const [ax, az] = plan.line[i - 1];
          const [bx, bz] = plan.line[i];
          const length = Math.hypot(bx - ax, bz - az);
          if (length < 1) continue;
          const dx = (bx - ax) / length;
          const dz = (bz - az) / length;
          for (let s = 3; s < length; s += 13) {
            const off = (plan.widthM / 2 + 0.2) * side;
            piles.push(new Vector3(ax + dx * s - dz * off, plan.seaY, az + dz * s + dx * off));
            side = -side;
          }
        }
      }
    }
    const matrix = new Matrix4();
    const far = ctx.settings.lod.midM;
    const sets: [Vector3[], BufferGeometry, Material, string][] = [];
    if (bollards.length > 0) {
      const body = new CylinderGeometry(0.2, 0.26, 0.5, 7);
      body.translate(0, 0.25, 0);
      const cap = new CylinderGeometry(0.32, 0.22, 0.14, 7);
      cap.translate(0, 0.57, 0);
      const geometry = mergeGeometries([body, cap]);
      body.dispose();
      cap.dispose();
      sets.push([
        bollards,
        geometry,
        new MeshStandardMaterial({ color: 0x23252a, roughness: 0.7, metalness: 0.2 }),
        'bollards',
      ]);
    }
    if (piles.length > 0) {
      const geometry = new CylinderGeometry(0.2, 0.2, 4.4, 7);
      geometry.translate(0, 0.6, 0);
      sets.push([
        piles,
        geometry,
        new MeshStandardMaterial({ color: 0x4b4640, roughness: 0.85 }),
        'piles',
      ]);
    }
    for (const [points, geometry, material, name] of sets) {
      const buckets = groupByChunk(points, (point) => ({ x: point.x, z: point.z }));
      buckets.forEach((bucket, b) => {
        const mesh = new InstancedMesh(
          b === 0 ? geometry : geometry.clone(),
          material,
          bucket.items.length,
        );
        bucket.items.forEach((point, i) => {
          mesh.setMatrixAt(i, matrix.makeTranslation(point.x, point.y, point.z));
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.computeBoundingBox();
        mesh.castShadow = true;
        group.add(`${name}:${bucket.key}`, mesh, { maxDistance: far });
      });
    }
  }

  function addBoats(ctx: WorldContext, group: ChunkGroup, boats: readonly BoatPlacement[]): void {
    const material = createBoatMaterial(time);
    const seaY = ctx.data.meta.sea_level_m;
    const phases = ctx.rng('harbour:boat-motion');
    for (const type of BOAT_TYPES) {
      const ofType = boats.filter((boat) => boat.type === type);
      if (ofType.length === 0) continue;
      const asset = assets.get(BOAT_PROPS[type]);
      if (asset && root) {
        const offsets = ofType.map(() => phases.next());
        const shared = extendBoatMaterial(
          asset.lods[0][0].material,
          time,
          asset.manifest.paintLuminance ?? 1,
        );
        const levels = asset.lods.map((parts, lod) => ({
          geometry: parts[0].geometry,
          material: shared,
          triangles: asset.manifest.triangles[lod],
        }));
        const fleet = new BoatFleet(ofType, [levels[0], levels[1]], seaY, (i) => offsets[i], {
          name: `boats-${type}`,
          nearM: REAL_DETAIL[ctx.quality].boatNearM,
          farM: ctx.settings.lod.farM,
          radiusM: asset.manifest.sizeM.y,
          maxFine: REAL_DETAIL[ctx.quality].fineBoats,
        });
        fleets.push(fleet);
        root.add(fleet.object);
        continue;
      }
      const fine = buildBoatModel(type, true).geometry();
      const coarse = buildBoatModel(type, false).geometry();
      for (const bucket of groupByChunk(ofType, (boat) => ({ x: boat.x, z: boat.z }))) {
        const offsets = bucket.items.map(() => phases.next());
        const levels = [fine, coarse].map((geometry, lod) => {
          const mesh = createBoatInstances(
            geometry.clone(),
            material,
            bucket.items,
            seaY,
            (i) => offsets[i],
          );
          mesh.name = `boats-${type}-${lod === 0 ? 'fine' : 'coarse'}`;
          return mesh;
        });
        const bounds = new Box3();
        for (const boat of bucket.items) {
          bounds.expandByPoint(new Vector3(boat.x - 8, seaY - 2, boat.z - 8));
          bounds.expandByPoint(new Vector3(boat.x + 8, seaY + 16, boat.z + 8));
        }
        group.add(
          `boats:${type}:${bucket.key}`,
          [
            { object: levels[0], maxDistance: ctx.settings.lod.nearM },
            { object: levels[1], maxDistance: ctx.settings.lod.farM },
          ],
          { bounds },
        );
      }
      fine.dispose();
      coarse.dispose();
    }
  }

  return {
    name: 'harbour',
    async init(ctx: WorldContext): Promise<void> {
      const planned = await plannedHarbour(ctx);
      const { plans, solids, index } = planned;

      root = new Group();
      root.name = 'harbour';
      chunks = new ChunkGroup({ name: 'harbour-chunks', cullMarginM: 60 });
      root.add(chunks.object);

      const concrete = ctx.textures.get('concrete');
      const materials: Record<PierMaterial, Material> = {
        // Cool tint against the khaki texture: mole crowns, decks and quay caps read as grey.
        concrete: quayPaving(concrete, ctx.textures.get('basalt_rock')),
        wall: surfaceMaterial(concrete, 0xa39f96),
        wood: surfaceMaterial(ctx.textures.get('wood'), 0xc9b596),
        rock: surfaceMaterial(ctx.textures.get('basalt_rock'), 0x868786, true),
      };
      addStructures(ctx, chunks, planned, materials);
      const boulderMaterial = surfaceMaterial(ctx.textures.get('basalt_rock'), 0x8d8882, true);
      boulderMaterial.vertexColors = false;
      const unitMaterial = new MeshStandardMaterial({
        map: concrete.map,
        normalMap: concrete.normalMap,
        color: 0x8f8c84,
        roughness: 0.95,
      });
      const crown = buildCrownPaving(plans, ctx.grid, concrete.repeatMeters);
      if (crown.indices.length > 0) {
        const paving = new Mesh(geometryFromPier(crown), materials.concrete);
        paving.name = 'mole-crown';
        paving.receiveShadow = true;
        chunks.add('mole-crown', paving, { maxDistance: ctx.settings.lod.farM });
      }
      // The low tier's coarse terrain covers the apron, so it keeps the quay walls instead.
      if (DETAIL[ctx.quality].aprons && !planned.aprons) {
        planned.aprons = planAprons(plans, ctx.heightAt);
      }
      const aprons = DETAIL[ctx.quality].aprons ? (planned.aprons ?? []) : [];
      addAprons(ctx, chunks, aprons, materials.rock);
      addArmour(ctx, chunks, plans, aprons, boulderMaterial, unitMaterial);
      addPosts(ctx, chunks, plans, index);
      const quayWall = surfaceMaterial(ctx.textures.get('cobble_basalt'), 0xdce6f3);
      addQuays(ctx, chunks, planned, materials.concrete, quayWall, aprons.length > 0);
      chunks.batch(mesh => mesh.name.startsWith('piers-') || mesh.name.startsWith('quay-'));
      if (ctx.data.buildings.some(b => b.id === 'w165551867')) {
        const fittings = new ModelBuilder();
        const steel = rgb('#737b7a'), housing = rgb('#3f4748'), lens = rgb('#dcdbce');
        // Twin floodlight heads along the working quay in front of Forte do Ilhéu.
        for (const [x, z] of [[-76, 1741], [-9, 1730], [46, 1720]]) {
          const base = index.surfaceAt(x, z);
          if (base === null) continue;
          const top = base + 10.8;
          fittings.tube([x, base, z], [x, top, z], .17, .10, 8, steel);
          for (const side of [-1, 1]) {
            const tip = x + side * .92;
            fittings.tube([x, top - .24, z], [tip, top, z], .08, .07, 6, steel);
            fittings.box(tip, top, z, .83, .25, .62, housing);
            fittings.box(tip, top - .045, z, .70, .045, .49, lens);
          }
        }
        if (quaySolid) addMolheFenders(fittings, quaySolid.faces);
        if (fittings.triangleCount) {
          const fixtures = new Mesh(fittings.geometry(), new MeshStandardMaterial({ vertexColors: true }));
          fixtures.name = 'molhe-quay-fixtures';
          chunks.add(fixtures.name, fixtures, { maxDistance: ctx.settings.lod.farM });
        }
      }

      const sea = ctx.data.meta.sea_level_m;
      const shelter = buildShelter(ctx.grid, plans);
      const skirt = buildFoamSkirt(
        solids,
        ctx.heightAt,
        (x, z) =>
          swellAtDepth(sea - ctx.heightAt(x, z)) *
          (1 - SHELTER.swellCut * shelterAt(ctx.grid, shelter, x, z)),
        ctx.quality === 'low' ? 0 : 1.5,
      );
      if (skirt.indices.length > 0 && ctx.quality !== 'low') {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(skirt.positions, 3));
        geometry.setAttribute('fade', new BufferAttribute(skirt.fade, 1));
        geometry.setAttribute('swell', new BufferAttribute(skirt.swell, 1));
        geometry.setIndex(new BufferAttribute(skirt.indices, 1));
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        const foam = new Mesh(geometry, foamMaterial(time, foamLight));
        foam.name = 'pier-foam';
        foam.renderOrder = 3;
        chunks.add('pier-foam', foam, { maxDistance: ctx.settings.lod.midM * 1.5 });
      }

      const kitLoading = loadKit(COAST_KIT_SETS, {
        baseUrl: ctx.assetBaseUrl,
        textureSize: ctx.settings.textureSize,
        anisotropy: ctx.settings.anisotropy,
      });
      const propOptions = {
        baseUrl: ctx.assetBaseUrl,
        quality: ctx.quality,
        anisotropy: ctx.settings.anisotropy,
      };
      const hasPassengers = ctx.data.buildings.some(b => b.id === 'w165551867');
      const [boatsAtHarbour, shipAsset, liner] = await Promise.all([
        loadPropAssets(HARBOUR_PROPS, propOptions),
        loadPropFolder(`${ctx.assetBaseUrl}models/world/funchal-carrack/`, propOptions),
        hasPassengers ? loadPropFolder(`${ctx.assetBaseUrl}models/world/funchal-liner/`, propOptions) : null,
      ]);
      assets = boatsAtHarbour;
      if (shipAsset) assets.set('ship', shipAsset);
      const keepClear: { x: number; z: number; radius: number }[] = [];
      const harbour = ctx.data.locations.find((location) => location.nr === HARBOUR_LOCATION_NR);
      const shape = shipAsset ? { foreM: 17, aftM: 15.2, beamM: 9.5 } : PROCEDURAL_SHIP_SHAPE;
      const wind = ctx.weather.windDirection;
      let berth: ShipBerth | null = null;
      for (const search of BERTH_SEARCHES) {
        if (!harbour || berth) break;
        berth = findQuayBerth(ctx.grid, index, harbour.x, harbour.z, shape, search);
      }
      const anchorage =
        harbour && !berth ? findAnchorage(ctx.grid, index, harbour.x, harbour.z) : null;
      const place = berth ?? (anchorage && { ...anchorage, yaw: Math.atan2(-wind.x, -wind.z) });
      if (place) {
        ship = shipAsset ? createRealShip(shipAsset, time, flagSpeed) : createShip();
        shipYaw = place.yaw;
        shipGain = berth ? SHIP_SWELL_GAIN.berthed : SHIP_SWELL_GAIN.anchored;
        ship.position.set(place.x, sea, place.z);
        ship.rotation.set(0, shipYaw, 0, 'YXZ');
        shipSwell = swellAtDepth(sea - ctx.heightAt(place.x, place.z));
        flag = createFlag(time, flagSpeed);
        const top = shipAsset ? shipAsset.manifest.apex : shipFlagAnchor();
        flag.position.set(top[0], top[1] - 0.15, top[2]);
        flag.rotation.y = Math.atan2(-wind.z, wind.x) - shipYaw;
        flagSpeed.value = 3 + ctx.weather.windSpeedMps * 0.6;
        ship.add(flag);
        ship.userData.berthed = berth !== null;
        root.userData.ship = { x: place.x, z: place.z, yaw: shipYaw, berthed: berth !== null };
        root.add(ship);
        if (berth) keepClear.push(...berthDiscs(berth, shape));
        else keepClear.push({ x: place.x, z: place.z, radius: SHIP.swingRadiusM });
        const { rapier, world } = ctx.physics;
        boarding = berth && shipAsset ? createShipAccess(berth, sea, index, ctx.physics, shipAsset.lods[1]) : null;
        if (boarding) ship.add(boarding.mesh);
        const desc = boarding ? null : rapier.ColliderDesc.convexHull(shipHullPoints(shape));
        if (desc) {
          desc.setTranslation(place.x, sea, place.z);
          desc.setRotation({ x: 0, y: Math.sin(shipYaw / 2), z: 0, w: Math.cos(shipYaw / 2) });
          hull = { collider: world.createCollider(desc), physics: ctx.physics };
        }
      }

      const boats = placeBoats({
        grid: ctx.grid,
        piers: index,
        areas: ctx.data.features.areas,
        rng: ctx.rng('harbour:boats'),
        maxBoats: DETAIL[ctx.quality].boats,
        windDirection: ctx.weather.windDirection,
        keepClear,
      });
      const kit = await kitLoading;
      const share = kit.has('yacht_cruiser') ? YACHT_SHARE : 0;
      const picked = pickYachts(boats, share, ctx.rng('harbour:yachts'));
      addBoats(ctx, chunks, picked.others);
      coast = createCoastKit(ctx, kit, {
        plans,
        index,
        quays: quaySolid,
        shelter,
        armour: armourMeshes,
        boats,
        yachts: picked.yachts,
        keepClear,
        time,
        boatNearM: REAL_DETAIL[ctx.quality].boatNearM,
        fineBoats: REAL_DETAIL[ctx.quality].fineBoats,
      });
      root.add(coast.object);
      root.userData.kit = coast.info;
      if (coast.yachts) {
        fleets.push(coast.yachts);
        root.add(coast.yachts.object);
      }

      if (hasPassengers) {
        passengers = passengerTraffic(passengerWakeFor(ctx.scene), liner);
        root.add(...passengers.ships);
        passengers.update(ctx.time.elapsed, sea, ctx.env.daylight);
      }
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!chunks) return;
      time.value = ctx.time.elapsed;
      passengers?.update(time.value, ctx.data.meta.sea_level_m, ctx.env.daylight);
      foamLight.value = 0.02 + 0.78 * ctx.env.daylight;
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      chunks.update(ctx.camera.position, frustum);
      const shadowRadius = Math.min(ctx.settings.shadowRangeM, 60);
      for (const fleet of fleets) {
        fleet.update(ctx.camera.position, frustum, ctx.focus, shadowRadius);
      }
      coast?.update(ctx, frustum);
      if (ship) {
        const { x, z } = ship.position;
        const t = ctx.time.elapsed;
        const gain = shipSwell * shipGain;
        const fine = ship.getObjectByName('fine');
        const coarse = ship.getObjectByName('coarse');
        if (fine && coarse) {
          const near =
            ctx.camera.position.distanceTo(ship.position) < REAL_DETAIL[ctx.quality].shipNearM;
          fine.visible = near;
          coarse.visible = !near;
        }
        if (boarding) return; // A ship secured to its boarding gangway stays on the deck collider.
        const slope = waveSlopeAt(x, z, t, FLOAT_WAVE_COUNT);
        const cos = Math.cos(shipYaw);
        const sin = Math.sin(shipYaw);
        ship.position.y =
          ctx.data.meta.sea_level_m + waveHeightAt(x, z, t, FLOAT_WAVE_COUNT) * gain;
        ship.rotation.set(
          -(slope.x * sin + slope.z * cos) * gain,
          shipYaw,
          (slope.x * cos - slope.z * sin) * gain + Math.sin(t * 0.5) * 0.012,
          'YXZ',
        );
      }
    },
    dispose(): void {
      if (flag) disposeFlag(flag);
      flag = null;
      for (const fleet of fleets) fleet.dispose();
      fleets = [];
      coast?.dispose();
      coast = null;
      armourMeshes.length = 0;
      quaySolid = null;
      passengers?.dispose();
      passengers = null;
      boarding?.release();
      boarding = null;
      if (ship) disposeShip(ship);
      ship = null;
      if (hull) hull.physics.world.removeCollider(hull.collider, false);
      hull = null;
      for (const asset of assets.values()) asset.dispose();
      assets = new Map();
      chunks?.dispose();
      chunks = null;
      root?.removeFromParent();
      root = null;
    },
  };
}
