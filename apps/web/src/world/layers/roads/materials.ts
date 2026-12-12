/** Materials of the roads layer: textured ground surfaces, structures and the distant ribbons. */
import { Color, MeshStandardMaterial, Vector3, type IUniform, type Texture } from 'three';
import type { Quality } from '../../../config';
import { NOISE_GLSL, TRIPLANAR_GLSL } from '../../../render/noise.glsl';
import { addWorldVaryings, extendMaterial, insertAfter } from '../../../render/shader';
import type { TextureRegistry, TextureSet } from '../../../render/textures';
import { SURFACES, type SurfaceId } from './style';
import { ALONG_UNITS_PER_M, FEATURE_BORDER, FEATURE_WAVE, FEATURE_ZEBRA, ROAD_UNITS_PER_M } from './surface';

/** Texture set per ground surface. */
export const SURFACE_TEXTURES: Record<SurfaceId, string> = {
  soil: 'soil',
  concrete: 'concrete',
  calcada: 'calcada',
  cobble: 'cobble_basalt',
  asphalt: 'asphalt',
};

/** Look of a ground surface on top of its texture. */
interface SurfaceLook {
  /** Linear RGB factor on the texture; may exceed 1 to brighten a dark texture. */
  tint: readonly [number, number, number];
  /** 1 keeps the texture as it is, lower values pull it towards its mean colour. */
  contrast: number;
  /** Share of the colour replaced by its grey value: basalt is grey, its scan is earth brown. */
  grey: number;
}

const SURFACE_LOOK: Record<SurfaceId, SurfaceLook> = {
  soil: { tint: [1, 1, 1], contrast: 1, grey: 0 },
  // Footways and promenade paths are grey concrete; the olive scan read as sand in the sun.
  concrete: { tint: [0.86, 0.86, 0.87], contrast: 1, grey: 0.75 },
  calcada: { tint: [1, 0.99, 0.96], contrast: 0.55, grey: 0 },
  // Madeira lanes are laid in dark basalt setts: grey, a step below the limestone calçada, not
  // the sandy brown a brightened scan gives (it read as a dirt track between the fans).
  cobble: { tint: [1.12, 1.14, 1.2], contrast: 0.95, grey: 0.82 },
  // Faded charcoal with a little aggregate colour. The raw scan repeats a deep brown crack.
  asphalt: { tint: [0.53, 0.58, 0.65], contrast: 0.78, grey: 0.34 },
};

/** Mean colours (linear RGB) used when a texture cannot be read back, e.g. file textures. */
const FALLBACK_COLOUR: Record<SurfaceId, readonly [number, number, number]> = {
  soil: [0.2, 0.14, 0.09],
  concrete: [0.36, 0.35, 0.33],
  calcada: [0.42, 0.41, 0.38],
  cobble: [0.09, 0.09, 0.1],
  asphalt: [0.05, 0.05, 0.055],
};

/**
 * Depth bias as a fraction of the camera distance. The base covers the error of the coarser
 * terrain levels in the distance, the step keeps the surfaces in draw order.
 */
const DEPTH_SCALE_BASE: Record<Quality, number> = { low: 0.0024, medium: 0.0007, high: 0.0005 };
const DEPTH_SCALE_STEP = 0.0004;
/** Depth bias of the distant ribbons as a fraction of the camera distance. */
const FAR_DEPTH_SCALE = 0.002;
/** Stair treads are dressed grey basalt; the dark brown rock texture is lifted to that grey. */
const STEPS_TEXTURE = 'basalt_rock';
const STEPS_TINT: readonly [number, number, number] = [2.2, 2.4, 2.75];

/** All materials of the roads layer. */
export interface RoadMaterials {
  /** Textured surfaces for close range, one per ground surface. */
  surfaces: Record<SurfaceId, MeshStandardMaterial>;
  /** Untextured stand-in for all surfaces at mid range, one draw call per tile. */
  mid: MeshStandardMaterial;
  /** Stairs: basalt stone from the texture registry. */
  steps: MeshStandardMaterial;
  structure: MeshStandardMaterial;
  /** Retaining walls: stone_wall if the registry has it, else the generated basalt. */
  walls: MeshStandardMaterial;
  far: MeshStandardMaterial;
  /** Mean colour of every surface, linear RGB, for the distant ribbons. */
  colours: Record<SurfaceId, readonly [number, number, number]>;
  /** Distance below which the distant ribbons are cut away, metres. */
  farStart: IUniform<number>;
  dispose(): void;
}

const SURFACE_VERTEX_PARS = /* glsl */ `
attribute vec4 aRoad;
uniform float secUvScale;
uniform float secDepthScale;
varying vec4 vSecRoad;
varying vec3 vSecPos;
varying float vSecOrder;
`;

const SURFACE_VERTEX_UV = /* glsl */ `
vec2 secUv = position.xz * secUvScale;
#ifdef USE_MAP
  vMapUv = secUv;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv = secUv;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = secUv;
#endif
#ifdef USE_AOMAP
  vAoMapUv = secUv;
#endif
float secOrder = floor(aRoad.w / 64.0 + 0.01);
float secRest = aRoad.w - secOrder * 64.0;
float secPrio = floor(secRest / 8.0 + 0.01);
vSecRoad = vec4(aRoad.xyz * SEC_ROAD_SCALE, secRest - secPrio * 8.0);
vSecPos = position;
vSecOrder = secOrder;
`;

/** Moves the depth towards the camera by a fraction of the distance; x and y stay put. */
const DEPTH_SCALE_GLSL = /* glsl */ `
vec4 secBiased = projectionMatrix * vec4(mvPosition.xyz * (1.0 - secDepthBias), 1.0);
gl_Position.z = secBiased.z / secBiased.w * gl_Position.w;
`;

const SURFACE_VERTEX_DEPTH = /* glsl */ `
float secDepthBias = secDepthScale + secOrder * ${DEPTH_SCALE_STEP.toFixed(6)};
${DEPTH_SCALE_GLSL}
gl_Position.z -= secPrio * 1.5e-7 * gl_Position.w;
`;

const SURFACE_FRAGMENT_PARS = /* glsl */ `
varying vec4 vSecRoad;
varying vec3 vSecPos;
varying float vSecOrder;
uniform vec3 secMean[${SURFACES.length}];
uniform float secContrast;
uniform float secGrey;
uniform float secFarStart;
${NOISE_GLSL}
const vec3 SEC_LUMA = vec3(0.2126, 0.7152, 0.0722);
float secLine(float d, float halfWidth, float aa) {
  float cover = 1.0 - smoothstep(halfWidth - aa, halfWidth + aa, abs(d));
  return cover * clamp(halfWidth / max(aa, 1e-4), 0.0, 1.0);
}
`;

const SURFACE_FRAGMENT_COLOUR = /* glsl */ `
float secPaint = 0.0;
float secFlat = 0.0;
float secBasaltInlay = 0.0;
if (distance(cameraPosition, vSecPos) >= secFarStart) discard;
{
  vec2 secP = vSecPos.xz;
  int secSurface = int(vSecOrder + 0.5);
  #ifdef USE_MAP
    #ifdef SEC_DETILE
      float secMask = smoothstep(0.3, 0.7, secNoise2(secP * 0.13));
      vec4 secAlt = texture2D(map, vMapUv * 0.619 + vec2(0.37, 0.61));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * secAlt.rgb, secMask);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, SEC_LUMA)), secGrey);
    diffuseColor.rgb = mix(secMean[secSurface], diffuseColor.rgb, secContrast);
  #else
    diffuseColor.rgb = secMean[secSurface];
  #endif
  float secMacro = secFbm2(secP * 0.031);
  float secMid = secNoise2(secP * 0.42);
  diffuseColor.rgb *= mix(0.76, 1.18, secMacro) * mix(0.93, 1.06, secMid);
  float secLat = vSecRoad.x;
  float secAlong = vSecRoad.y;
  float secHalf = vSecRoad.z;
  float secFeature = floor(vSecRoad.w + 0.5);
  float secAa = max(fwidth(secLat), 1e-4);
  float secAaAlong = max(fwidth(secAlong), 1e-4);
  if (secSurface == ${SURFACES.indexOf('asphalt')} && secFeature > 0.5) {
    bool painted = secFeature < 5.5;
    bool zebra = secFeature > 5.5 && secFeature < 6.5;
    float lanes = painted ? secFeature : max(1.0, floor(secHalf / 1.6 + 0.5));
    float laneW = 2.0 * secHalf / lanes;
    float k = (secLat + secHalf) / laneW;
    float inLane = (fract(k) - 0.5) * laneW;
    float wheelOffset = (abs(inLane) - 0.85) / 0.34;
    float wheel = exp(-wheelOffset * wheelOffset);
    diffuseColor.rgb *= 1.0 - 0.13 * wheel * secNoise2(vec2(secAlong * 0.06, k));
    float dust = smoothstep(secHalf - 0.9, secHalf, abs(secLat));
    dust *= 0.25 + 0.75 * secNoise2(secP * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.155), dust * 0.5);
    vec2 cell = floor(vec2(secAlong / 11.0, k));
    vec2 inCell = fract(vec2(secAlong / 11.0, k));
    float size = 0.2 + 0.6 * secHash12(cell + 9.1);
    float patchMask = step(0.955, secHash12(cell + 3.7))
      * step(0.1, inCell.x) * step(inCell.x, 0.1 + size)
      * step(0.1, inCell.y) * step(inCell.y, 0.9);
    diffuseColor.rgb *= 1.0 - 0.2 * patchMask;
    float paint = 0.0;
    if (zebra) {
      float bar = abs(fract(secLat) - 0.5);
      float bars = 1.0 - smoothstep(0.25 - secAa, 0.25 + secAa, bar);
      float inside = 1.0 - smoothstep(secHalf - 0.4 - secAa, secHalf - 0.4 + secAa, abs(secLat));
      paint = bars * inside;
    } else if (painted) {
      float edge = secHalf > 2.9 ? secLine(abs(secLat) - (secHalf - 0.32), 0.06, secAa) : 0.0;
      float nearest = floor(k + 0.5);
      float divider = 0.0;
      if (nearest > 0.5 && nearest < lanes - 0.5) {
        float phase = fract(secAlong / 9.0) * 9.0;
        if (phase > 6.0) phase -= 9.0;
        float dash = clamp(min(phase, 3.0 - phase) / secAaAlong + 0.5, 0.0, 1.0);
        divider = secLine((k - nearest) * laneW, 0.06, secAa) * dash;
      }
      paint = max(edge, divider);
    }
    if (paint > 0.0) {
      float grain = secNoise2(secP * 9.0);
      float worn = mix(0.5, 1.0, secNoise2(secP * 1.7)) * mix(0.75, 1.0, grain);
      if (zebra) {
        // Tyres strip flecks of paint along their two paths. Average the flecks at distance.
        float detail = 1.0 - smoothstep(0.025, 0.09, max(secAa, secAaAlong));
        float aggregate = dot(diffuseColor.rgb, SEC_LUMA) / max(dot(secMean[secSurface], SEC_LUMA), 0.001);
        float loss = mix(0.5, clamp(1.0 - aggregate * 0.6 + grain * 0.35, 0.0, 1.0), detail);
        worn *= 1.0 - 0.6 * wheel * loss;
      }
      secPaint = paint * worn;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.72, 0.68), secPaint);
      secFlat = secPaint * 0.7;
    }
  }
  bool stonePath = secSurface == ${SURFACES.indexOf('cobble')} || secSurface == ${SURFACES.indexOf('calcada')};
  if (stonePath && (secFeature == ${FEATURE_WAVE}.0 || secFeature == ${FEATURE_BORDER}.0)) {
    // Limestone set into basalt. Keep the scanned relief, the worn stone faces and the fine joints.
    float d = secHalf - abs(secLat);
    float edge = max(secLine(d - 0.16, 0.085, secAa), secLine(d - 0.38, 0.035, secAa));
    // Small limestone lozenges along the sides of lanes, with a dark setting between them.
    float diamond = abs(fract(secAlong / 0.66) - 0.5) * 0.66 + abs(d - 0.24);
    float blur = secAa + secAaAlong;
    float white = mix(1.0 - smoothstep(0.19 - blur, 0.19 + blur, diamond),
      0.24 * secLine(d - 0.24, 0.2, secAa), smoothstep(0.08, 0.33, blur));
    if (secFeature == ${FEATURE_WAVE}.0) {
      // The 5.5 m repeat closes at the ribbon's 99 m seam. Filter the crest at grazing angles.
      float curve = secLat + 0.39 * sin(secAlong * 1.1423973);
      float bands = abs(fract(curve / 1.18 + 0.5) - 0.5) * 1.18;
      float aa = secAa + 0.45 * secAaAlong;
      float wave = smoothstep(0.16 - aa, 0.16 + aa, bands);
      wave = mix(wave, 0.73, smoothstep(0.16, 0.6, aa));
      white = max(edge, wave * smoothstep(0.48 - secAa, 0.48 + secAa, d));
    }
    float face = clamp(dot(diffuseColor.rgb, SEC_LUMA) / max(0.01, dot(secMean[secSurface], SEC_LUMA)), 0.34, 1.45);
    diffuseColor.rgb = face * mix(vec3(0.065, 0.067, 0.076), vec3(0.65, 0.605, 0.51), white);
  } else if (secSurface == ${SURFACES.indexOf('calcada')} && secFeature == ${FEATURE_ZEBRA}.0) {
    // A flush stone threshold and a warning strip at either end of the painted crossing.
    float d = abs(secLat) - secHalf;
    float pad = smoothstep(0.14 - secAa, 0.14 + secAa, d)
      * (1.0 - smoothstep(0.74 - secAa, 0.74 + secAa, d));
    vec2 studs = fract(vec2(secAlong, d) / 0.055) - 0.5;
    float aa = max(secAa, secAaAlong) / 0.055;
    float dome = 1.0 - smoothstep(0.22 - aa, 0.22 + aa, length(studs));
    dome = mix(dome, 0.15, smoothstep(0.18, 0.65, aa));
    vec3 clay = vec3(0.39, 0.255, 0.135) * (0.92 + 0.12 * secMid + 0.24 * dome);
    diffuseColor.rgb = mix(diffuseColor.rgb, clay, pad);
    secFlat = pad;
  } else if (secSurface == ${SURFACES.indexOf('calcada')} && secFeature > 0.5) {
    float d = abs(secLat) - secHalf;
    float kerb = smoothstep(-secAa, secAa, d) * (1.0 - smoothstep(0.17 - secAa, 0.17 + secAa, d));
    float joint = secLine(fract(secAlong) - 0.5, 0.012, secAaAlong);
    float tone = mix(0.82, 1.08, secHash12(vec2(floor(secAlong + 0.5), 5.0)));
    vec3 stone = vec3(0.34, 0.335, 0.32) * tone * (1.0 - 0.45 * joint);
    diffuseColor.rgb = mix(diffuseColor.rgb, stone, kerb);
    diffuseColor.rgb *= 1.0 - 0.55 * secLine(d - 0.185, 0.014, secAa);
    diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - smoothstep(0.17, 0.6, d)) * step(0.17, d);
    // A basalt wave set into limestone along broad avenue kerbs. Its 4.5 m repeat
    // divides the road's 99 m UV wrap. Both colours retain the paving's own stone faces.
    if (secHalf >= 3.15 && d > 0.18 && d < 1.45) {
      float wave = 0.86 + 0.31 * cos(secAlong * 1.3962634);
      float aa = secAa + secAaAlong * 0.44;
      float inlay = secLine(d - wave, 0.18, aa);
      float border = secLine(d - 0.31, 0.06, secAa);
      vec3 basalt = diffuseColor.rgb * vec3(0.095, 0.105, 0.125);
      secBasaltInlay = max(inlay, border);
      diffuseColor.rgb = mix(diffuseColor.rgb, basalt, secBasaltInlay);
    }
    secFlat = kerb;
  }
  if (secSurface == ${SURFACES.indexOf('cobble')} && secHalf > 1.3) {
    // Setts are worn pale down the middle of a lane and stay dark where the dirt gathers along
    // its sides. Soft enough to cross the mouth of a side lane without drawing a line.
    float d = secHalf - abs(secLat);
    float grime = (1.0 - smoothstep(0.1, 1.2, d)) * (0.4 + 0.6 * secNoise2(secP * 0.9));
    diffuseColor.rgb *= 1.0 - 0.14 * grime;
  }
}
`;

const SURFACE_FRAGMENT_NORMAL = /* glsl */ `
#ifdef USE_NORMALMAP
  normal = normalize(mix(normal, nonPerturbedNormal, secFlat));
#endif
`;

const SURFACE_FRAGMENT_ROUGHNESS = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.55, secPaint);
// Split basalt setts scatter the low sun; keep the dark pattern visible against polished stone.
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.86), secBasaltInlay);
`;

interface SurfaceOptions {
  /** Texture set, or null for the untextured mid-range material. */
  set: TextureSet | null;
  tint: readonly [number, number, number];
  contrast: number;
  grey: number;
  detile: boolean;
  means: Vector3[];
  depthScale: number;
  polygonOffsetUnits: number;
  /** Distance from which the distant ribbons take over; shared with their material. */
  farStart: IUniform<number>;
}

function surfaceMaterial(options: SurfaceOptions): MeshStandardMaterial {
  const { set } = options;
  const material = new MeshStandardMaterial({
    map: set?.map ?? null,
    normalMap: set?.normalMap ?? null,
    roughnessMap: set?.roughnessMap ?? null,
    aoMap: set?.aoMap ?? null,
    color: new Color().setRGB(options.tint[0], options.tint[1], options.tint[2]),
    roughness: set ? 1 : 0.93,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: options.polygonOffsetUnits,
  });
  const lateral = (1 / ROAD_UNITS_PER_M).toFixed(6);
  const along = (1 / ALONG_UNITS_PER_M).toFixed(6);
  material.defines = {
    ...material.defines,
    SEC_ROAD_SCALE: `vec3(${lateral}, ${along}, ${lateral})`,
  };
  if (options.detile) material.defines.SEC_DETILE = '';
  return extendMaterial(material, {
    key: `roads-surface-${set ? 'textured' : 'flat'}-${options.detile}`,
    uniforms: {
      secUvScale: { value: set ? 1 / set.repeatMeters : 1 },
      secDepthScale: { value: options.depthScale },
      secMean: { value: options.means },
      secContrast: { value: options.contrast },
      secGrey: { value: options.grey },
      secFarStart: options.farStart,
    },
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'common', SURFACE_VERTEX_PARS);
      shader.vertexShader = insertAfter(shader.vertexShader, 'uv_vertex', SURFACE_VERTEX_UV);
      shader.vertexShader = insertAfter(shader.vertexShader, 'project_vertex',
        SURFACE_VERTEX_DEPTH);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', SURFACE_FRAGMENT_PARS);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'map_fragment',
        SURFACE_FRAGMENT_COLOUR);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'normal_fragment_maps',
        SURFACE_FRAGMENT_NORMAL);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'roughnessmap_fragment',
        SURFACE_FRAGMENT_ROUGHNESS);
    },
  });
}

function structureMaterial(set: TextureSet, key: string, tint: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    color: tint,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
  });
  return extendMaterial(material, {
    key: `roads-structure-${key}`,
    uniforms: { secScale: { value: 1 / set.repeatMeters } },
    edit(shader) {
      addWorldVaryings(shader);
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'common',
        `uniform float secScale;\n${NOISE_GLSL}\n${TRIPLANAR_GLSL}`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'map_fragment',
        `vec3 secN = normalize(vSecWorldNormal);
        vec3 secW = secTriplanarWeights(secN, 6.0);
        diffuseColor.rgb = diffuse * secTriplanar(map, vSecWorldPos, secW, secScale).rgb;
        diffuseColor.rgb *= 0.82 + 0.36 * secFbm3(vSecWorldPos * 0.35);
        float secStain = secFbm2(vSecWorldPos.xz * 1.3 + vSecWorldPos.y * 0.15);
        diffuseColor.rgb *= mix(1.0, 0.78, (1.0 - abs(secN.y)) * smoothstep(0.45, 0.8, secStain));`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'normal_fragment_maps',
        `vec3 secBumped = secTriplanarNormal(normalMap, vSecWorldPos, secN, secW, secScale, 1.0);
        normal = normalize((viewMatrix * vec4(secBumped, 0.0)).xyz);`,
      );
    },
  });
}

function farMaterial(farStart: IUniform<number>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  return extendMaterial(material, {
    key: 'roads-far',
    uniforms: { secFarStart: farStart, secDepthBias: { value: FAR_DEPTH_SCALE } },
    edit(shader) {
      addWorldVaryings(shader);
      shader.vertexShader = insertAfter(shader.vertexShader, 'common',
        'uniform float secDepthBias;');
      shader.vertexShader = insertAfter(shader.vertexShader, 'project_vertex', DEPTH_SCALE_GLSL);
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'common',
        `uniform float secFarStart;\n${NOISE_GLSL}`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'color_fragment',
        `if (distance(cameraPosition, vSecWorldPos) < secFarStart) discard;
        diffuseColor.rgb *= mix(0.76, 1.18, secFbm2(vSecWorldPos.xz * 0.031));`,
      );
    },
  });
}

/** Pull a linear colour towards its grey value by share 0..1. */
export function greyed(
  colour: readonly [number, number, number],
  share: number,
): [number, number, number] {
  const luma = 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2];
  return [
    colour[0] + (luma - colour[0]) * share,
    colour[1] + (luma - colour[1]) * share,
    colour[2] + (luma - colour[2]) * share,
  ];
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Mean colour of a data texture in linear RGB, times a tint; null if it has no pixel data. */
export function meanColour(texture: Texture, tint: Color): [number, number, number] | null {
  const image = texture.image as { data?: ArrayLike<number>; width?: number; height?: number };
  const data = image?.data;
  if (!data || !image.width || !image.height || data.length < image.width * image.height * 4) {
    return null;
  }
  const count = image.width * image.height;
  const stride = Math.max(1, Math.floor(count / 4096));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < count; i += stride) {
    r += srgbToLinear(data[i * 4] / 255);
    g += srgbToLinear(data[i * 4 + 1] / 255);
    b += srgbToLinear(data[i * 4 + 2] / 255);
    n += 1;
  }
  return [(r / n) * tint.r, (g / n) * tint.g, (b / n) * tint.b];
}

/** Create all materials of the roads layer. Textures stay owned by the registry. */
export function createRoadMaterials(textures: TextureRegistry, quality: Quality): RoadMaterials {
  const sets = SURFACES.map((surface) => textures.get(SURFACE_TEXTURES[surface]));
  const colours = {} as Record<SurfaceId, readonly [number, number, number]>;
  const means = SURFACES.map((surface, order) => {
    const [r, g, b] = SURFACE_LOOK[surface].tint;
    const file = sets[order].meanColor;
    const mean = file
      ? ([file[0] * r, file[1] * g, file[2] * b] as const)
      : meanColour(sets[order].map, new Color().setRGB(r, g, b));
    colours[surface] = greyed(mean ?? FALLBACK_COLOUR[surface], SURFACE_LOOK[surface].grey);
    return new Vector3(...colours[surface]);
  });
  const farStart: IUniform<number> = { value: 1e9 };
  const surfaces = {} as Record<SurfaceId, MeshStandardMaterial>;
  SURFACES.forEach((surface, order) => {
    const look = SURFACE_LOOK[surface];
    const patterned = surface === 'calcada' || surface === 'cobble';
    surfaces[surface] = surfaceMaterial({
      set: sets[order],
      tint: look.tint,
      contrast: look.contrast,
      grey: look.grey,
      detile: quality !== 'low' && !patterned,
      means,
      depthScale: DEPTH_SCALE_BASE[quality],
      polygonOffsetUnits: -2 - 2 * order,
      farStart,
    });
    surfaces[surface].name = `road-${surface}`;
  });
  const mid = surfaceMaterial({
    set: null,
    tint: [1, 1, 1],
    contrast: 1,
    grey: 0,
    detile: false,
    means,
    depthScale: DEPTH_SCALE_BASE[quality],
    polygonOffsetUnits: -2,
    farStart,
  });
  mid.name = 'road-mid';
  const steps = structureMaterial(textures.get(STEPS_TEXTURE), 'steps', 0xffffff);
  steps.color.setRGB(...STEPS_TINT);
  const structure = structureMaterial(textures.get('concrete'), 'concrete', 0xffffff);
  const wallSet = textures.get(textures.has('stone_wall') ? 'stone_wall' : 'basalt_rock');
  const walls = structureMaterial(wallSet, 'walls', 0xd8d2c8);
  const far = farMaterial(farStart);
  return {
    surfaces,
    mid,
    steps,
    structure,
    walls,
    far,
    colours,
    farStart,
    dispose(): void {
      for (const surface of SURFACES) surfaces[surface].dispose();
      mid.dispose();
      steps.dispose();
      structure.dispose();
      walls.dispose();
      far.dispose();
    },
  };
}
