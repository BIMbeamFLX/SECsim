/**
 * One distant island under one root: the coarse terrain in merged tile blocks, the apron on
 * the bay edge, the suburb houses, the cloud bank on its slopes and, for the collage, the far
 * road network and the night lights. The backdrop layer builds the collage for play and, while
 * the intro flies over it, the real island (see switch.ts).
 */
import { ringIndex, ringRange } from '../../mesh/geometry';
import { drawingHeightPx, steadyViewScale, viewScale } from '../../../render/screenLod';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Frustum,
  Group,
  type InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  type DataTexture,
  Vector3,
} from 'three';
import type { Quality } from '../../../config';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, insertBefore, replaceChunk } from '../../../render/shader';
import type { WorldContext } from '../../context';
import { litWindowShare } from '../buildings';
import { APRON_RINGS, buildApron } from './apron';
import { cloudCover, placePuffs, rawHeight, type CloudParams } from './cloudfield';
import { createCloudBank, createPuffAtlas, type CloudBank } from './clouds';
import { createCloudSheet, SHEET_STEPS, sheetFade, type CloudSheet } from './cloudsheet';
import type { CollageMaps, CollageRoads } from './collage';
import { buildCoverPixels } from './cover';
import { createNearClumps, type NearClumps } from './clumps';
import { EXPRESSWAY, LOCAL_ROAD_WIDTH_M, planWithRoads, type RoadFurniture } from './expressway';
import type { BackdropGrid, TownGrid } from './format';
import { farFogFragment } from './haze';
import {
  createHouses,
  HOUSE,
  HOUSE_FAR_M,
  updateHouseLevels,
  type HouseLevels,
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
import { clumpKindAt, roadClearance } from './scatter';
import { buildShadePixels, createHeightTexture, createShadeTexture } from './shade';
import { distanceToBay, prepareSurface, sampleBackdrop, type Bay } from './surface';
import { buildTiles, mergeTiles, planTiles, renderedHeight } from './tiles';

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
    /** Ground clumps near the camera: at most max within radiusM, one chance per cellM. */
    clumps: { max: number; radiusM: number; cellM: number };
    /** Guard walls and rock cuts of the far roads; none on low keeps its road triangles. */
    furniture: RoadFurniture;
  }
> = {
  low: { houses: 1100, puffs: 260, atlas: 256, sheetSteps: SHEET_STEPS.low, lights: 6000,
    localRank: 0, detail: { shadowSteps: 0, fineGullies: false },
    clumps: { max: 0, radiusM: 0, cellM: 8 }, furniture: 'none' },
  medium: { houses: 4200, puffs: 620, atlas: 512, sheetSteps: SHEET_STEPS.medium, lights: 16000,
    localRank: 2, detail: { shadowSteps: 6, fineGullies: true },
    clumps: { max: 1200, radiusM: 200, cellM: 7.5 }, furniture: 'lite' },
  high: { houses: 9000, puffs: 1000, atlas: 512, sheetSteps: SHEET_STEPS.high, lights: 30000,
    localRank: 3, detail: { shadowSteps: 8, fineGullies: true },
    clumps: { max: 2600, radiusM: 280, cellM: 7 }, furniture: 'full' },
};
/** Clumps keep this far from the bay edge, and from road edges (the rock cuts lie there). */
const CLUMP_CLEAR_M = { bay: 120, road: 7 } as const;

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
/** Compass sectors around the bay the far roads are sorted into for culling. */
export const ROAD_SECTORS = 48;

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

/**
 * Triangles of the backdrop budget left for the far roads and the terrain tiles once the apron
 * and the houses are paid for (planWithRoads splits it between the two).
 */
export function terrainBudget(
  layerTriangles: number,
  apronTriangles: number,
  houses: number,
): number {
  return layerTriangles - apronTriangles - houses * HOUSE_TRIANGLES;
}

/** Coordinates of the detailed terrain's vertices along one axis for a node stride. */
export function terrainEdge(nodes: number, cell: number, size: number, stride: number): number[] {
  const edge: number[] = [];
  for (let i = 0; i < nodes - 1; i += stride) edge.push(-size / 2 + i * cell);
  edge.push(size / 2);
  return edge;
}

/** GLSL: anti-aliased line of half width w at distance d, and a dash of share duty per period. */
const ROAD_LINES_GLSL = /* glsl */ `
float rdLine(float d, float w, float fw) {
  return clamp((w - d) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fw);
}
float rdDash(float s, float period, float duty, float fw) {
  float t = fract(s / period);
  float f = max(fw / period, 1e-4);
  float on = clamp((duty - t) / f + 0.5, 0.0, 1.0) * clamp(t / f + 0.5, 0.0, 1.0);
  return mix(on, duty, smoothstep(0.08, 0.35, f));
}
`;

/** Guard rail and parapet as the road material draws them, metres (GLSL float literals). */
const RAIL = {
  topM: EXPRESSWAY.railM.toFixed(3),
  /** The beam reaches from here to the top of the strip. */
  beamFromM: (EXPRESSWAY.railM - 0.31).toFixed(3),
  postEveryM: '2.0',
  postHalfM: '0.06',
  postTopM: (EXPRESSWAY.railM - 0.04).toFixed(3),
  parapetM: EXPRESSWAY.parapetM.toFixed(3),
} as const;

/**
 * GLSL after color_fragment: asphalt (vRoad.z = half width > 0) gets aggregate, patches, tyre
 * tracks, dusty edges and worn paint: edge lines, and a dashed centre line on two-lane roads
 * (a double solid one on the wide expressway). Rock cuts (vRoad.z < 0) get broken basalt
 * blocks, fractures, scoria beds, stains and moss, and set rdTilt (a tilt of the normal, world
 * space, per block and for the rough surface); guard rails (ROAD_KIND.rail) a steel beam on
 * posts with the rest of the strip cut away; parapets (ROAD_KIND.parapet) worn whitewash;
 * concrete and walls stains. Detail fades with the pixel size.
 */
const ROAD_SURFACE_GLSL = /* glsl */ `
vec3 rdTilt = vec3(0.0);
{
  vec3 rp = vRdWorld;
  float kind = vRoad.z;
  if (kind > 0.5) {
    float hw = kind;
    float a = vRoad.y;
    float s = vRoad.x;
    float fwA = max(fwidth(a), 1e-4);
    float fwS = max(fwidth(s), 1e-4);
    float near = 1.0 - smoothstep(0.04, 0.3, fwA);
    float tone = 0.8 + 0.3 * secFbm2(rp.xz / 7.0 + 3.0) +
      0.12 * smoothstep(0.55, 0.8, secFbm2(rp.xz / 41.0 + 17.0));
    tone *= mix(1.0, 0.8 + 0.4 * secNoise2(rp.xz / 0.16), near * 0.5);
    // Patches of newer, darker asphalt across a lane.
    float lane = sign(a + 1e-4);
    float patchy = smoothstep(0.66, 0.7, secNoise2(vec2(s / 13.0, lane * 3.1) + 9.0));
    tone *= 1.0 - 0.22 * patchy;
    // Polished tyre tracks in each lane, dust and grit towards the edges.
    float inLane = abs(abs(a) - hw * 0.5);
    float track = 1.0 - smoothstep(0.2, 0.55, abs(inLane - 0.85));
    tone *= 1.0 - 0.1 * track * (1.0 - smoothstep(0.3, 0.8, fwA));
    float edgeDust = smoothstep(hw - 1.1, hw, abs(a)) * (0.6 + 0.4 * secNoise2(rp.xz / 1.3));
    diffuseColor.rgb *= tone;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.1, 0.085), edgeDust * 0.45);
    // Paint, worn in patches along the road.
    float fresh = smoothstep(0.2, 0.62, secFbm2(vec2(s / 3.0, a * 1.3) + 5.0));
    float lineEdge = rdLine(abs(abs(a) - (hw - 0.5)), 0.07, fwA);
    float centre = hw > 4.5
      ? max(rdLine(abs(a - 0.13), 0.06, fwA), rdLine(abs(a + 0.13), 0.06, fwA))
      : rdLine(abs(a), 0.06, fwA) * rdDash(s, 9.0, 0.38, fwS) * step(2.9, hw);
    float paint = max(lineEdge, centre) * (0.3 + 0.7 * fresh);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.55, 0.5), paint * 0.85);
  } else if (kind < -2.5) {
    // Whitewashed parapet (vRoad.y = height above the road): lime wash that has gone patchy,
    // splash dirt and bare stone at the foot, flaked patches, dark runs below the cap and a
    // joint every few metres.
    float h = vRoad.y;
    float s = vRoad.x;
    float fwS = max(fwidth(s), 1e-4);
    float near = 1.0 - smoothstep(0.05, 0.4, fwS);
    float worn = secFbm2(vec2(s / 2.3, h * 2.5) + 4.0);
    vec3 lime = diffuseColor.rgb * (0.84 + 0.26 * worn);
    float foot = 1.0 - smoothstep(0.02, 0.3, h + (worn - 0.5) * 0.22);
    float flake = smoothstep(0.6, 0.74, secFbm2(vec2(s / 0.9, h * 3.5) + 9.0)) * near;
    vec3 stone = vec3(0.13, 0.125, 0.115) * (0.7 + 0.6 * secNoise2(vec2(s / 0.4, h / 0.18)));
    lime = mix(lime, stone, max(foot * 0.7, flake * 0.75));
    float run = smoothstep(0.55, 0.85, secNoise2(vec2(s / 0.3, 1.7))) *
      smoothstep(0.0, ${RAIL.parapetM}, h) * (1.0 - step(${RAIL.parapetM} - 0.005, h));
    lime *= 1.0 - 0.22 * run * near;
    lime *= 1.0 - 0.45 * rdLine(abs(fract(s / 4.0 + 0.5) - 0.5) * 4.0, 0.02, fwS);
    diffuseColor.rgb = lime;
  } else if (kind < -1.5) {
    // Guard rail (vRoad.y = height above the road): a corrugated steel beam on posts, drawn
    // into one upright strip; between the posts and under the beam the strip is open, so the
    // valley shows through. The two ridges of the beam tilt the normal (rdTilt).
    float h = vRoad.y;
    float s = vRoad.x;
    float fwH = max(fwidth(h), 1e-4);
    float fwS = max(fwidth(s), 1e-4);
    float beam = clamp((h - ${RAIL.beamFromM}) / fwH + 0.5, 0.0, 1.0);
    float toPost = abs(fract(s / ${RAIL.postEveryM} + 0.5) - 0.5) * ${RAIL.postEveryM};
    float post = clamp((${RAIL.postHalfM} - toPost) / fwS + 0.5, 0.0, 1.0) *
      min(1.0, ${RAIL.postHalfM} * 2.0 / fwS) * step(h, ${RAIL.postTopM});
    if (max(beam, post) < 0.5) discard;
    float sharp = 1.0 - smoothstep(0.05, 0.3, fwH);
    float across = (h - ${RAIL.beamFromM}) / (${RAIL.topM} - ${RAIL.beamFromM});
    float ridges = across * 12.566;
    float grime = secFbm2(vec2(s / 1.7, h * 2.0) + 2.0);
    vec3 steel = diffuseColor.rgb * (0.82 + 0.3 * grime);
    steel *= mix(0.62, 0.9 - 0.16 * cos(ridges), step(0.5, beam));
    float rust = smoothstep(0.6, 0.8, secFbm2(vec2(s / 0.9, h * 3.0) + 6.0)) *
      (0.4 + 0.6 * (1.0 - smoothstep(0.0, 0.5, h)));
    steel = mix(steel, vec3(0.12, 0.062, 0.035) * (0.7 + 0.6 * grime), rust * 0.55);
    // Bolt plate where the beam is fixed to a post.
    steel *= 1.0 - 0.25 * step(0.5, beam) * step(toPost, ${RAIL.postHalfM} * 1.4) * sharp;
    diffuseColor.rgb = steel;
    rdTilt = vec3(0.0, sin(ridges) * 0.8 * step(0.5, beam) * sharp, 0.0);
  } else if (kind < -0.5) {
    // Basalt cut, laid out along the road (vRoad.x) and up the face, so nothing smears where
    // the cut turns: broken columns and blocks (Voronoi cells, taller than wide, strongly
    // warped), each its own tone and facet tilt (rdTilt) so the face catches the light like
    // broken rock; only some cell edges open as dark fractures, so it never reads as a laid
    // wall. Lava beds with thin red-brown scoria between some of them, pitted grain, dark water
    // stains running down, moss and ferns in places.
    float fw = length(fwidth(rp));
    float sharp = 1.0 - smoothstep(0.05, 0.3, fw);
    float s = vRoad.x;
    float lift = rp.y + (secNoise2(vec2(s / 23.0, 0.5)) - 0.5) * 3.0;
    vec2 q = vec2(s / 0.8, lift / 1.5);
    q += (vec2(secNoise2(q * 0.6 + 3.0), secNoise2(q * 0.6 + 7.0)) - 0.5) * 1.4;
    vec2 ip = floor(q);
    vec2 fp = fract(q);
    float d1 = 8.0;
    float d2 = 8.0;
    vec2 id = ip;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = vec2(secHash12(ip + g), secHash12(ip + g + 19.7)) * 0.8 + 0.1;
        vec2 r = g + o - fp;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = ip + g;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    float block = secHash12(id + 3.1);
    float edge = sqrt(d2) - sqrt(d1);
    float crack = (1.0 - smoothstep(0.0, 0.05, edge)) * step(0.55, secHash12(id + 11.3)) *
      sharp;
    float fineGrain = secNoise3(rp / 0.22);
    float pits = smoothstep(0.62, 0.78, fineGrain) - smoothstep(0.2, 0.32, fineGrain) * 0.6;
    float lump = secNoise3(rp / 0.8 + 2.0);
    vec3 rock = diffuseColor.rgb * (0.6 + 0.8 * block) * (0.75 + 0.5 * lump) *
      (1.0 - 0.12 * pits * sharp);
    float bedPos = (lift + (lump - 0.5) * 0.8) / 3.4;
    float bed = fract(bedPos);
    float scoria = smoothstep(0.78, 0.86, bed) * (1.0 - smoothstep(0.92, 0.99, bed)) *
      smoothstep(0.45, 0.65, secNoise2(vec2(s / 25.0, floor(bedPos)) + 2.0)) *
      smoothstep(0.3, 0.6, secNoise2(vec2(s / 5.0, lift / 2.0) + 6.0));
    rock = mix(rock, vec3(0.06, 0.034, 0.024) * (0.75 + 0.5 * lump), scoria * 0.6);
    float stain = smoothstep(0.55, 0.8, secNoise2(vec2(s / 0.9, lift / 7.0) + 11.0));
    rock *= 1.0 - 0.35 * stain;
    float green = smoothstep(0.62, 0.8, secNoise3(rp / 1.7 + 4.0) + crack * 0.2);
    rock = mix(rock, vec3(0.022, 0.05, 0.016) * (0.7 + 0.6 * lump), green * 0.7);
    diffuseColor.rgb = rock * (1.0 - 0.65 * crack);
    rdTilt = (vec3(secHash12(id + 7.7) - 0.5, (secHash12(id + 1.3) - 0.5) * 0.5,
      secHash12(id + 5.9) - 0.5) * 1.3 + vec3(lump - 0.5, 0.0, fineGrain - 0.5) * 0.5) * sharp;
  } else {
    // Concrete and stone: weathering stains, darker at the foot.
    float stain = secNoise3(rp / 2.2 + 1.7);
    diffuseColor.rgb *= 0.78 + 0.34 * stain;
  }
}
`;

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
attribute vec3 aRoad;
varying vec3 vRoad;
${shader.vertexShader}`,
        'project_vertex',
        `${FAR_CLAMP_GLSL}
vRdWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRoad = aRoad;`,
      );
      const pars = /* glsl */ `
varying vec3 vRdWorld;
varying vec3 vRoad;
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
      const wear = ROAD_SURFACE_GLSL;
      shader.fragmentShader = insertAfter(
        insertBefore(`${pars}${ROAD_LINES_GLSL}${shader.fragmentShader}`, 'opaque_fragment',
          mist),
        'color_fragment',
        wear,
      );
      // Facets of the rock cut tilt the normal per block.
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'normal_fragment_maps',
        'normal = normalize(normal + (viewMatrix * vec4(rdTilt, 0.0)).xyz);');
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
  /** The far roads and their index by compass sector. */
  let roads: { mesh: Mesh; offsets: number[]; boxes: (Box3 | null)[] } | null = null;
  const budget = terrainBudget(ctx.settings.layerTriangles.backdrop, apron.indices.length / 3,
    houses.length / HOUSE_STRIDE);
  // Roads first: their triangles come off the terrain budget, and they sit on the terrain as
  // it is rendered with the planned strides.
  const planned = input.roads
    ? planWithRoads(input.roads, grid, surface, bay, budget, tier.localRank, tier.furniture)
    : null;
  const plan = planned ? planned.plan : planTiles(grid, surface, bay, budget);
  // Beyond the bay apron the planned triangles are the visible ground. On a ridge their
  // elevation can differ from the settlement raster by several storeys.
  const apronReach = APRON_RINGS[APRON_RINGS.length - 1].distanceM;
  for (let i = 0; i < houses.length; i += HOUSE_STRIDE) {
    const x = houses[i + HOUSE.x], z = houses[i + HOUSE.z];
    if (distanceToBay(bay, x, z) > apronReach) {
      houses[i + HOUSE.y] = renderedHeight(grid, surface, plan, x, z);
    }
  }
  if (planned) {
    const arrays = planned.roads;
    if (arrays.indices.length > 0) {
      const geometry = own(new BufferGeometry());
      geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
      geometry.setAttribute('color', new BufferAttribute(arrays.colors, 3));
      geometry.setAttribute('aRoad', new BufferAttribute(arrays.road, 3));
      geometry.setIndex(new BufferAttribute(arrays.indices, 1));
      geometry.computeVertexNormals();
      // Sorted by compass sector around the bay: the roads of an island 20 km long leave
      // out what is out of view (update) and stay one draw call.
      const ring = ringIndex(arrays.positions, arrays.indices, ROAD_SECTORS);
      geometry.setIndex(new BufferAttribute(ring.indices, 1));
      geometry.setDrawRange(0, ring.offsets[ROAD_SECTORS]);
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, own(createRoadMaterial(uniforms)));
      mesh.name = 'backdrop-roads';
      add(mesh, RENDER_ORDER.island);
      roads = {
        mesh,
        offsets: ring.offsets,
        boxes: ring.boxes.map((box) =>
          box ? new Box3(new Vector3(box[0], box[1], box[2]), new Vector3(box[3], box[4], box[5])) : null,
        ),
      };
    }
  }
  for (const block of mergeTiles(buildTiles(grid, surface, plan), BLOCK_TILES)) {
    const mesh = new Mesh(own(geometryOf(block.positions, block.indices)), material);
    mesh.name = `backdrop-${kind}-block-${block.bx}-${block.bz}`;
    add(mesh, RENDER_ORDER.island);
  }
  let clumps: NearClumps | null = null;
  if (kind === 'collage' && input.cover && tier.clumps.max > 0) {
    const cover = input.cover;
    const nearRoad = input.roads
      ? roadClearance(input.roads, tier.localRank, {
        link: (k) => (k === 'mountain' ? EXPRESSWAY.mountainWidthM : EXPRESSWAY.widthM),
        local: (rank) => LOCAL_ROAD_WIDTH_M[Math.min(rank, LOCAL_ROAD_WIDTH_M.length - 1)],
      }, CLUMP_CLEAR_M.road)
      : () => false;
    clumps = own(createNearClumps(tier.clumps.max, {
      cellM: tier.clumps.cellM,
      radiusM: tier.clumps.radiusM,
      heightAt: (x, z) => renderedHeight(grid, surface, plan, x, z),
      kindAt: clumpKindAt(grid, cover, town, bay, CLUMP_CLEAR_M.bay, nearRoad),
    }));
    for (const mesh of clumps.meshes) add(mesh, RENDER_ORDER.island);
  }
  const apronMesh = new Mesh(own(geometryOf(apron.positions, apron.indices)), material);
  apronMesh.name = `backdrop-${kind}-apron`;
  add(apronMesh, RENDER_ORDER.island);
  const houseFarM = { value: HOUSE_FAR_M };
  const suburb: InstancedMesh[] = createHouses(houses, uniforms.uBdLit, houseFarM);
  /** Factor of the view on HOUSE_FAR_M, 1 in the reference view. */
  let houseView = 0;
  const clumpDir = new Vector3();
  const roadFrustum = new Frustum();
  const roadMatrix = new Matrix4();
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
      const eye = world.camera.position;
      if (clumps) {
        // The view on the ground plane: a camera that looks down or up sees a wider wedge
        // than its lens, and looking steeply none at all (then all clumps are drawn).
        world.camera.getWorldDirection(clumpDir);
        const flat = Math.hypot(clumpDir.x, clumpDir.z);
        const tanV = Math.tan((world.camera.fov * Math.PI) / 360);
        const level = flat - tanV * Math.abs(clumpDir.y);
        clumps.update(
          eye.x,
          eye.y,
          eye.z,
          level > 0.25
            ? {
                dirX: clumpDir.x / flat,
                dirZ: clumpDir.z / flat,
                halfAngle: Math.atan((tanV * world.camera.aspect) / level),
              }
            : undefined,
        );
      }
      houseView = steadyViewScale(
        houseView,
        viewScale(drawingHeightPx(world.renderer, world.renderScale), world.camera.fov),
      );
      houseFarM.value = HOUSE_FAR_M * houseView;
      updateHouseLevels(suburb, eye, houseFarM.value);
      if (roads) {
        world.camera.updateMatrixWorld();
        roadFrustum.setFromProjectionMatrix(
          roadMatrix.multiplyMatrices(
            world.camera.projectionMatrix,
            world.camera.matrixWorldInverse,
          ),
        );
        const range = ringRange(
          roads.offsets,
          roads.boxes.map((box) => box !== null && roadFrustum.intersectsBox(box)),
        );
        roads.mesh.visible = range !== null;
        if (range) roads.mesh.geometry.setDrawRange(range.start, range.count);
      }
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
        lights.uPixel.value = world.renderer.getPixelRatio() * (world.renderScale ?? 1);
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
        const levels = mesh.userData.levels as HouseLevels | undefined;
        levels?.full.dispose();
        levels?.far.dispose();
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const item of owned) item.dispose();
      owned.length = 0;
      meshes.length = 0;
    },
  };
}
