/**
 * One distant island under one root: the coarse terrain in merged tile blocks, the apron on
 * the bay edge, the suburb houses, the cloud bank on its slopes and, for the collage, the far
 * road network and the night lights. The backdrop layer builds the collage for play and, while
 * the intro flies over it, the real island (see switch.ts).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  type DataTexture,
} from 'three';
import type { Quality } from '../../../config';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, insertBefore, replaceChunk } from '../../../render/shader';
import type { WorldContext } from '../../context';
import { litWindowShare } from '../buildings';
import { buildApron } from './apron';
import { cloudCover, placePuffs, rawHeight, type CloudParams } from './cloudfield';
import { createCloudBank, createPuffAtlas, type CloudBank } from './clouds';
import { createCloudSheet, SHEET_STEPS, sheetFade, type CloudSheet } from './cloudsheet';
import type { CollageMaps, CollageRoads } from './collage';
import { buildCoverPixels } from './cover';
import { planWithRoads } from './expressway';
import type { BackdropGrid, TownGrid } from './format';
import { farFogFragment } from './haze';
import {
  createHouses,
  HOUSE_RING_M,
  HOUSE_STRIDE,
  HOUSE_TRIANGLES,
  placeFillerHouses,
  placeHouses,
  placeTownHouses,
} from './houses';
import { createLightPoints, placeLights, type LightUniforms } from './lights';
import {
  createBackdropMaterial,
  createBackdropUniforms,
  createCoverTexture,
  createReliefTexture,
  createTownTexture,
  FAR_CLAMP_GLSL,
  MIST_GLSL,
  nodeMapBox,
  type BackdropDetail,
  type BackdropUniforms,
} from './material';
import { buildReliefPixels } from './relief';
import { buildShadePixels, createHeightTexture, createShadeTexture } from './shade';
import { prepareSurface, sampleBackdrop, type Bay } from './surface';
import { buildTiles, mergeTiles, planTiles } from './tiles';

/** Which island: the real Madeira of backdrop.json or the compact collage. */
export type IslandKind = 'real' | 'collage';

/** Inputs of buildIsland. */
export interface IslandInput {
  kind: IslandKind;
  grid: BackdropGrid;
  town: TownGrid | null;
  /** Landcover per node of grid (collage only). */
  cover: Uint8Array | null;
  roads: CollageRoads | null;
  /** Baked shading maps on the nodes of grid (collage only). */
  maps?: CollageMaps | null;
  /** Core rectangles [x0, z0, x1, z1] where the town raster is complete (collage only). */
  cores?: readonly Rect[];
}

/** Axis-aligned rectangle [x0, z0, x1, z1] in metres. */
export type Rect = readonly [number, number, number, number];

/**
 * Per-tier counts of the backdrop: houses, cloud puffs, the puff atlas size, night lights and
 * the main road ranks drawn. Its triangle budget (island, apron, houses, roads together) is
 * CONFIG.quality[tier].layerTriangles.backdrop.
 */
export const BACKDROP_TIERS: Record<
  Quality,
  {
    houses: number;
    puffs: number;
    atlas: number;
    /** Samples per sight line through the cloud deck (cloudsheet.ts). */
    sheetSteps: number;
    lights: number;
    localRank: number;
    detail: BackdropDetail;
  }
> = {
  low: { houses: 1100, puffs: 260, atlas: 256, sheetSteps: SHEET_STEPS.low, lights: 6000,
    localRank: 0, detail: { shadowSteps: 0, fineGullies: false } },
  medium: { houses: 4200, puffs: 620, atlas: 512, sheetSteps: SHEET_STEPS.medium, lights: 16000,
    localRank: 2, detail: { shadowSteps: 6, fineGullies: true } },
  high: { houses: 9000, puffs: 1000, atlas: 512, sheetSteps: SHEET_STEPS.high, lights: 30000,
    localRank: 3, detail: { shadowSteps: 8, fineGullies: true } },
};

/** Height band of the cloud bank above sea level, metres (Felix 2026-11-21: 800 to 1600 m). */
export const CLOUD_BAND_M = { base: 800, top: 1600 } as const;
/** Puff lattice and size: the compact island takes more, smaller puffs for the same cover. */
const PUFFS: Record<IslandKind, { latticeM: number; sizeScale: number }> = {
  real: { latticeM: 520, sizeScale: 1 },
  collage: { latticeM: 300, sizeScale: 0.6 },
};
/** Share of the sun and sky light the cloud bank reflects. */
const CLOUD_ALBEDO = { sun: 0.95 / Math.PI, sky: 0.62 } as const;
/** How much the cloud bank whitens the ground inside it, 0..1. */
const MIST_STRENGTH = 0.6;
const NIGHT_GLOW = new Color(0.012, 0.014, 0.022);
/** Light of the towns on the underside of the clouds at night, linear. */
const TOWN_GLOW = new Color(0.05, 0.028, 0.012);
/** Drawn after the sky dome, which does not write depth. */
const RENDER_ORDER = { island: 1, clouds: 2, puffs: 3 } as const;
/** Tiles per side of one merged terrain block. */
const BLOCK_TILES = 3;
/** Share of the houses that go to the filler around the bay when the raster has cores. */
const FILLER_HOUSE_SHARE = 0.35;

function concat(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

function geometryOf(positions: Float32Array, indices: Uint16Array | Uint32Array): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  // The material shades from the relief map; these normals serve passes that override it.
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** Coordinates of the detailed terrain's vertices along one axis for a node stride. */
export function terrainEdge(nodes: number, cell: number, size: number, stride: number): number[] {
  const edge: number[] = [];
  for (let i = 0; i < nodes - 1; i += stride) edge.push(-size / 2 + i * cell);
  edge.push(size / 2);
  return edge;
}

/**
 * Vertex-coloured, far-clamped and far-fogged material of the road structures. Inside the
 * cloud band it takes the same mist as the ground under it, so a road does not run through
 * the cloud as a dark line.
 */
function createRoadMaterial(ground: BackdropUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -8;
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: 'backdrop-roads',
    uniforms: {
      uBdReliefMap: ground.uBdReliefMap,
      uBdRelief: ground.uBdRelief,
      uBdCloud: ground.uBdCloud,
      uBdCloudColor: ground.uBdCloudColor,
    },
    edit(shader) {
      shader.vertexShader = insertAfter(
        `varying vec3 vRdWorld;
${shader.vertexShader}`,
        'project_vertex',
        `${FAR_CLAMP_GLSL}
vRdWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
      const pars = /* glsl */ `
varying vec3 vRdWorld;
uniform sampler2D uBdReliefMap;
uniform vec4 uBdRelief;
uniform vec4 uBdCloud;
uniform vec3 uBdCloudColor;
${NOISE_GLSL}
${MIST_GLSL}
`;
      const mist = /* glsl */ `
{
  float cover = texture2D(uBdReliefMap, (vRdWorld.xz - uBdRelief.xy) * uBdRelief.zw).g;
  float footprint = sqrt(length(dFdx(vRdWorld.xz)) * length(dFdy(vRdWorld.xz)));
  float roadMist = bdMist(vRdWorld, bdMistBand(vRdWorld, footprint), cover);
  outgoingLight = mix(outgoingLight, uBdCloudColor, roadMist);
}
`;
      // Worn and patched asphalt: a few tones instead of one flat grey.
      const wear = /* glsl */ `
diffuseColor.rgb *= 0.78 + 0.3 * secFbm2(vRdWorld.xz / 7.0 + 3.0) +
  0.14 * smoothstep(0.55, 0.8, secFbm2(vRdWorld.xz / 41.0 + 17.0));
`;
      shader.fragmentShader = insertAfter(
        insertBefore(`${pars}${shader.fragmentShader}`, 'opaque_fragment', mist),
        'color_fragment',
        wear,
      );
      shader.fragmentShader = replaceChunk(shader.fragmentShader, 'fog_fragment', fog);
    },
  });
}

/** Cloud cover share by time of day: thin at night, building up through the afternoon. */
export function cloudShareAt(hours: number): number {
  const h = ((hours % 24) + 24) % 24;
  const day = Math.sin(((h - 7) / 14) * Math.PI);
  return 0.72 + 0.28 * Math.max(day, 0) + (h > 13 && h < 20 ? 0.08 : 0);
}

/** A built island. */
export interface BackdropIsland {
  readonly kind: IslandKind;
  readonly root: Group;
  readonly grid: BackdropGrid;
  /** Ground height of the island at (x, z), the sea sunk below 0. */
  groundAt(x: number, z: number): number;
  /** Light, cloud drift and sorting, night lights; call every frame while it is shown. */
  update(ctx: WorldContext): void;
  dispose(): void;
}

/** Build an island from loaded backdrop or collage data. */
export function buildIsland(ctx: WorldContext, input: IslandInput): BackdropIsland {
  const { grid, town, kind } = input;
  const tier = BACKDROP_TIERS[ctx.quality];
  const bay: Bay = { halfX: ctx.grid.sizeX / 2, halfZ: ctx.grid.sizeZ / 2, heightAt: ctx.heightAt };
  const cloudParams: CloudParams = {
    baseM: CLOUD_BAND_M.base,
    topM: CLOUD_BAND_M.top,
    cover: ctx.weather.cloudCover,
    wind: ctx.weather.windDirection,
    seed: ctx.rng('backdrop:cloud-field').int(1 << 30),
    ...PUFFS[kind],
  };
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    owned.push(item);
    return item;
  };
  const relief: DataTexture = own(
    createReliefTexture(
      // The cover only matters in the cloud band: skip the noise far below it (and at sea).
      buildReliefPixels(grid, (x, z) =>
        rawHeight(grid, x, z) > cloudParams.baseM - 500 ? cloudCover(grid, x, z, cloudParams) : 0,
      ),
      grid,
    ),
  );
  const cores = input.cores ?? [];
  const townMap = own(createTownTexture(town, cores));
  const coverMap = input.cover
    ? own(createCoverTexture(buildCoverPixels(input.cover, grid.cols, grid.rows), grid.cols,
      grid.rows))
    : null;
  const shading = {
    shade: own(createShadeTexture(buildShadePixels(grid.cols * grid.rows, input.maps ?? null),
      grid)),
    height: own(createHeightTexture(grid)),
  };
  const uniforms: BackdropUniforms = createBackdropUniforms(
    relief,
    grid,
    townMap,
    town,
    coverMap,
    shading,
  );
  if (!coverMap) own(uniforms.uBdCoverMap.value);
  uniforms.uBdBay.value.set(bay.halfX, bay.halfZ, HOUSE_RING_M.full, HOUSE_RING_M.end);
  uniforms.uBdCloud.value.set(cloudParams.baseM, cloudParams.topM, MIST_STRENGTH, 0);
  const material = own(createBackdropMaterial(uniforms, tier.detail));

  const root = new Group();
  root.name = `backdrop-${kind}`;
  const meshes: Object3D[] = [];
  const add = (object: Object3D, order: number): void => {
    object.renderOrder = order;
    object.matrixAutoUpdate = false;
    root.add(object);
    meshes.push(object);
  };

  const stride = ctx.settings.terrainStride;
  const apron = buildApron(
    grid,
    bay,
    terrainEdge(ctx.grid.cols, ctx.grid.cellX, ctx.grid.sizeX, stride),
    terrainEdge(ctx.grid.rows, ctx.grid.cellZ, ctx.grid.sizeZ, stride),
  );
  const surface = prepareSurface(grid, bay);
  const rng = ctx.rng('backdrop:houses');
  let houses: Float32Array;
  uniforms.uBdCoreMask.value = town && cores.length > 0 ? 1 : 0;
  if (town) {
    // With cores, the raster is complete only inside them; the ring of filler around the bay
    // gets lattice houses so the town does not stop at the edge of the detailed world.
    const filler = cores.length > 0 ? Math.round(tier.houses * FILLER_HOUSE_SHARE) : 0;
    const placed = placeTownHouses(town, grid, bay, rng.int(0x7fffffff), tier.houses - filler);
    houses = placed.houses;
    if (filler > 0) {
      houses = concat(houses, placeFillerHouses(grid, bay, cores, rng.int(0x7fffffff), filler));
    }
    const reach = Math.max(placed.reachM, HOUSE_RING_M.full);
    uniforms.uBdBay.value.set(bay.halfX, bay.halfZ, reach * 0.8, reach);
  } else {
    houses = placeHouses(grid, bay, rng, tier.houses);
  }
  const spent = apron.indices.length / 3 + (houses.length / HOUSE_STRIDE) * HOUSE_TRIANGLES;
  const budget = ctx.settings.layerTriangles.backdrop - spent;
  // Roads first: their triangles come off the terrain budget, and they sit on the terrain as
  // it is rendered with the planned strides.
  const planned = input.roads
    ? planWithRoads(input.roads, grid, surface, bay, budget, tier.localRank,
      ctx.quality !== 'low')
    : null;
  const plan = planned ? planned.plan : planTiles(grid, surface, bay, budget);
  if (planned) {
    const arrays = planned.roads;
    if (arrays.indices.length > 0) {
      const geometry = own(new BufferGeometry());
      geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
      geometry.setAttribute('color', new BufferAttribute(arrays.colors, 3));
      geometry.setIndex(new BufferAttribute(arrays.indices, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, own(createRoadMaterial(uniforms)));
      mesh.name = 'backdrop-roads';
      add(mesh, RENDER_ORDER.island);
    }
  }
  for (const block of mergeTiles(buildTiles(grid, surface, plan), BLOCK_TILES)) {
    const mesh = new Mesh(own(geometryOf(block.positions, block.indices)), material);
    mesh.name = `backdrop-${kind}-block-${block.bx}-${block.bz}`;
    add(mesh, RENDER_ORDER.island);
  }
  const apronMesh = new Mesh(own(geometryOf(apron.positions, apron.indices)), material);
  apronMesh.name = `backdrop-${kind}-apron`;
  add(apronMesh, RENDER_ORDER.island);
  const suburb: InstancedMesh[] = createHouses(houses, uniforms.uBdLit);
  for (const mesh of suburb) add(mesh, RENDER_ORDER.island);

  let lights: LightUniforms | null = null;
  if (kind === 'collage') {
    const placed = placeLights(town, input.roads, {
      bay,
      groundAt: (x, z) => sampleBackdrop(grid, x, z),
      maxLights: tier.lights,
      seed: ctx.rng('backdrop:lights').int(0x7fffffff),
    });
    if (placed.length > 0) {
      const built = createLightPoints(placed);
      own(built.points.geometry);
      own(built.material);
      lights = built.uniforms;
      add(built.points, RENDER_ORDER.clouds);
    }
  }

  let clouds: CloudBank | null = null;
  const puffs = placePuffs(grid, bay, cloudParams, ctx.rng('backdrop:puffs'), tier.puffs);
  if (puffs.length > 0) {
    const atlas = own(createPuffAtlas(tier.atlas, 'backdrop:puff-atlas'));
    clouds = own(createCloudBank(puffs, atlas, { map: shading.height, box: nodeMapBox(grid) }));
    clouds.uniforms.uWind.value.set(ctx.weather.windDirection.x, ctx.weather.windDirection.z);
    clouds.mesh.renderOrder = RENDER_ORDER.puffs;
    root.add(clouds.mesh);
  }
  // The sea of cloud from above: only on the collage, the island the player can climb.
  let sheet: CloudSheet | null = null;
  if (kind === 'collage' && puffs.length > 0) {
    const x1 = grid.x0 + (grid.cols - 1) * grid.cellM;
    const z1 = grid.z0 + (grid.rows - 1) * grid.cellM;
    sheet = own(createCloudSheet([grid.x0, grid.z0, x1, z1], relief, shading.height,
      nodeMapBox(grid), bay, tier.sheetSteps));
    sheet.uniforms.uWind.value.set(ctx.weather.windDirection.x, ctx.weather.windDirection.z);
    sheet.mesh.renderOrder = RENDER_ORDER.clouds;
    root.add(sheet.mesh);
  }

  const sunLight = new Color();
  const skyLight = new Color();
  const mistLight = new Color();
  return {
    kind,
    root,
    grid,
    groundAt: (x, z) => sampleBackdrop(grid, x, z),
    update(world: WorldContext): void {
      uniforms.uBdLit.value = litWindowShare(world.time.hours, world.env.daylight);
      uniforms.uBdKeyDir.value
        .copy(world.sun.position)
        .sub(world.sun.target.position)
        .normalize();
      const haze = world.scene.fog ? world.scene.fog.color : world.env.horizonColor;
      sunLight.copy(world.sun.color).multiplyScalar(world.sun.intensity * CLOUD_ALBEDO.sun);
      skyLight.copy(haze).multiplyScalar(CLOUD_ALBEDO.sky).add(NIGHT_GLOW);
      mistLight.copy(sunLight).multiplyScalar(0.5);
      uniforms.uBdCloudColor.value.copy(skyLight).multiplyScalar(0.9).add(mistLight);
      const night = 1 - Math.min(Math.max((world.env.daylight - 0.05) / 0.35, 0), 1);
      if (lights) {
        lights.uNight.value = night;
        lights.uPixel.value = world.renderer.getPixelRatio();
      }
      if (sheet) {
        sheet.update(world.camera.position.y, cloudShareAt(world.time.hours));
        sheet.uniforms.uSunDir.value.copy(world.env.sunDirection);
        sheet.uniforms.uSunLight.value.copy(sunLight);
        sheet.uniforms.uSkyLight.value.copy(skyLight);
        sheet.uniforms.uTime.value = world.time.elapsed;
      }
      if (!clouds) return;
      clouds.uniforms.uSunDir.value.copy(world.env.sunDirection);
      clouds.uniforms.uSunLight.value.copy(sunLight);
      clouds.uniforms.uSkyLight.value.copy(skyLight);
      clouds.uniforms.uGlow.value.copy(TOWN_GLOW).multiplyScalar(night);
      clouds.uniforms.uTime.value = world.time.elapsed;
      clouds.uniforms.uOpacity.value = cloudShareAt(world.time.hours);
      clouds.uniforms.uAbove.value = sheet ? sheetFade(world.camera.position.y) : 0;
      clouds.sort(world.camera.position);
    },
    dispose(): void {
      root.removeFromParent();
      for (const mesh of suburb) {
        (mesh.material as MeshLambertMaterial).dispose();
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const item of owned) item.dispose();
      owned.length = 0;
      meshes.length = 0;
    },
  };
}
